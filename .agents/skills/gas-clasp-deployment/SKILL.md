---
name: gas-clasp-deployment
description: >-
  Google Apps Script V8 runtime constraints, Clasp deployment workflow, Script Properties,
  .claspignore credential boundaries, time-driven trigger cadence, and MailApp alerts for etoro-trading.
---

# Google Apps Script & Clasp Deployment Runbook

Use this skill when modifying GAS runtime behavior, Script Properties, [.claspignore](../../../.claspignore), [appsscript.json](../../../appsscript.json), [deploy.sh](../../../deploy.sh), or trigger/alert configuration. All work must adhere to [`AGENTS.md`](../../../AGENTS.md).

---

## 1. GAS V8 Runtime & Global Namespace Rules

- **Execution Model:** Root `*.js` files ([Config.js](../../../Config.js), [Validator.js](../../../Validator.js), [EtoroApi.js](../../../EtoroApi.js), [GeminiApi.js](../../../GeminiApi.js), [Code.js](../../../Code.js)) are concatenated by Google Apps Script into a single shared V8 global scope (`runtimeVersion: "V8"`, `timeZone: "America/Bogota"` in [appsscript.json](../../../appsscript.json)).
- **Forbidden Node/Bundler Constructs:** Never introduce ESM `import`/`export`, `require()`, `module.exports`, `process.env`, `eval()`, or `new Function()` in root runtime `*.js` files (enforced by [tests/Arch.test.js](../../../tests/Arch.test.js)).
- **Initialization Order:** Top-level `var` initializers in [Config.js](../../../Config.js) (`WATCHLIST`, `ACCOUNT_MODE`) execute during script load. Keep helper functions pure and avoid circular top-level side effects across files.
- **Syncing Lint & Types:** Any new global function or constant shared across root `*.js` files must be registered in [eslint.config.js](../../../eslint.config.js) (`varsIgnorePattern` in its source file block and `globals` in consuming file blocks) and typed in [types.d.ts](../../../types.d.ts).

---

## 2. Script Properties & Credential Boundaries

Secrets and runtime config live strictly in Apps Script `PropertiesService.getScriptProperties()` (never committed to Git or pushed in source files):
- Required keys: `ETORO_API_KEY`, `ETORO_USER_KEY`, `GEMINI_API_KEY`, `WATCHLIST`, `ACCOUNT_MODE` (`DEMO` or `REAL`).
- Cached keys written at runtime: `INSTRUMENT_ID_<SYMBOL>` in [EtoroApi.js](../../../EtoroApi.js).
- **Never default `ACCOUNT_MODE` to `'REAL'`.** Missing properties must fail fast via `getScriptProperty()`.
- **Local Clasp Files:** `.clasp.json` (project ID) and `.clasprc.json` (Google OAuth refresh token) MUST stay listed in both [.gitignore](../../../.gitignore) and [.claspignore](../../../.claspignore) so neither Git nor `clasp push` leaks local project bindings or OAuth tokens.

---

## 3. Deployment Flow & Failure Recovery (`deploy.sh`)

[deploy.sh](../../../deploy.sh) runs three steps in order (`set -e`):
1. `git push` (triggers [.githooks/pre-push](../../../.githooks/pre-push) running `npm run check && npm test`; aborts before touching Apps Script if any check fails).
2. `clasp push` (uploads only GAS-eligible files not excluded by [.claspignore](../../../.claspignore)).
3. `clasp version "$(git log -1 --pretty=%B)"` (tags an immutable Apps Script version snapshot).

**Important Operational Notes:**
- [deploy.sh](../../../deploy.sh) does **not** run `git add` or `git commit`. Stage, format (`npm run format && npm run lint:fix`), and commit all changes first.
- **Partial-Failure Recovery:** Because `git push` runs before `clasp push`, if `clasp push` fails (expired `clasp login`, Apps Script API disabled, or network error), GitHub `origin` is ahead of Apps Script. Do not rewrite Git history—re-authenticate (`clasp login`) and run `clasp push && clasp version "$(git log -1 --pretty=%B)"` to bring Apps Script into sync.

---

## 4. Triggers, Quotas & Incident Alerts

- **Market Hours Gate:** `isMarketOpen()` in [Config.js](../../../Config.js) checks `America/New_York` (`Mon–Fri 09:30–16:00 ET`) regardless of the project's `America/Bogota` manifest timezone.
- **Execution Cadence:** Configure 1–2 daily time-driven triggers on `main` during US market hours (e.g., morning post-open + afternoon check) to protect eToro spread margins on 5–10% swing targets and stay well under GAS daily runtime quotas.
- **Incident Alerts:** `logAndNotifyError` and `logAndNotifyWarning` in [Config.js](../../../Config.js) send email notifications to `Session.getEffectiveUser().getEmail()` via `MailApp.sendEmail`—do not include raw API keys or sensitive tokens in error messages.
