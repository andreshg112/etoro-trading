# AGENTS.md

This file is the **single source of truth** for AI coding and review agents working in `etoro-trading`.

> **Engineering Standard:** Even though this autonomous swing-trading bot executes in a virtual/demo financial environment (`ACCOUNT_MODE=DEMO`), treat every change with **production-grade engineering discipline**—strict schema validation, deterministic risk gates, zero leaked credentials, and clean JSDoc/TypeScript typing enforced by [tests/Arch.test.js](tests/Arch.test.js).

---

## 1. Workflows: Issue-Per-Chat, GitHub Tooling & Code Review

### GitHub Issue & PR Tooling
- **Never use generic web-fetch tools on `github.com` URLs.** Fetch issue and PR details, labels, and comments via `github-mcp-server` (`issue_read`, `pull_request_read`) or `gh` CLI (`gh issue view <id> --comments`, `gh pr view <id> --comments`).
- **Branching & Session Safety:**
  - Never push directly to `main` once branch workflows are active; create `<issue-number>-<short-slug>` (e.g., `9-add-ci-workflow`, never use `/` in branch names).
  - Before creating or switching branches, run `git status` and `git branch --show-current`. If uncommitted changes exist or you are on an unmerged branch for another issue, stop and ask the user before switching.
- **PR Comment Etiquette:** When resolving or declining a human reviewer's suggestion on a PR, reply concisely explaining the decision. Automated `💡` and `🟢` bot notes do not require code churn.

### Code Review Workflow (Local Branch & Cloud PR Reviews)
When asked to review or re-review changes (`"Review current branch"`, `"Review uncommitted changes"`, `"Review PR #<id>"`, or `"Rereview"`):
1. Load [.github/instructions/pr-review.instructions.md](.github/instructions/pr-review.instructions.md) and inspect `git status` and the target diff (`git diff HEAD`, `git diff main...HEAD`, or `gh pr diff <id>`) **without modifying files** and **without running linters or test suites** (deterministic checks run via [.githooks/pre-push](.githooks/pre-push) and [.github/workflows/ci.yml](.github/workflows/ci.yml)).
2. **Actionable-Only Output (Strict Rule):** Prefix findings with `🔴 [blocking]`, `🟡 [important]`, `💡 [suggestion]`, or `🟢 [nit]` (automated/bot reviews report only `🔴` and `🟡`), citing exact file paths and line numbers. Output solely the finding bullets with zero preamble, praise, or postamble (or one sentence if no actionable issues exist).
3. **Evidence-Based Public-Repo Lens:** Because `etoro-trading` is a **public MIT repository**, verify fork/workflow security boundaries, credential exclusions, and deterministic risk guards based on real code paths rather than speculative checklists.

### AI Behavior & Harness Maintenance
- **Apply friction when appropriate.** Push back concisely if a request risks real-money execution by default, bypasses risk guards, breaks Google Apps Script V8 compatibility, or introduces unnecessary complexity.
- **Check [package.json](package.json) before changing tooling or syntax.**
- **Prevent Rule Drift & Prefer `Arch.test.js`:** Never duplicate API endpoint tables, JSON schemas, or prompt bodies inside Markdown docs—point to the live source files instead. Whenever a new deterministically verifiable rule is added here, enforce it in [tests/Arch.test.js](tests/Arch.test.js).

---

## 2. Project Skills Map (`.agents/skills/`)

Consult the matching project skill before performing tasks in its domain (`AGENTS.md` rules always take precedence):

| Domain / Task | Skill Path | Scope |
| :--- | :--- | :--- |
| GAS V8 Runtime, `clasp` Deployments & Triggers | [.agents/skills/gas-clasp-deployment/SKILL.md](.agents/skills/gas-clasp-deployment/SKILL.md) | Script Properties, `.claspignore`, `deploy.sh`, quotas, `MailApp` alerts |
| Issue Refinement, TDD Implementation & Local OpenCode Review | [.agents/skills/issue-workflow/SKILL.md](.agents/skills/issue-workflow/SKILL.md) | Spec-driven issue-to-PR loop, `opencode:critique` / `opencode:review` + fallback |

---

## 3. Domain Architecture, Financial Safety & GAS Invariants

The live codebase—[Config.js](Config.js), [Validator.js](Validator.js), [EtoroApi.js](EtoroApi.js), [GeminiApi.js](GeminiApi.js), [Code.js](Code.js), and [types.d.ts](types.d.ts)—is the **definitive source of truth** for API integrations, schemas, and prompts.

### Financial & LLM Safety Boundaries
- **`ACCOUNT_MODE=DEMO` Default Invariant:** Never hardcode `'REAL'` as a default fallback when reading `ACCOUNT_MODE`, and never bypass `ACCOUNT_MODE` checks in trading paths.
- **Credential & Secret Hygiene:** Never hardcode API keys or tokens; read secrets solely via `PropertiesService.getScriptProperties()` (`getScriptProperty()`). Keep `.clasp.json`, `.clasprc.json`, and `.env*` excluded in both [.gitignore](.gitignore) and [.claspignore](.claspignore).
- **Anti-Corruption Layer (`Validator.js`):** Every external HTTP response in [EtoroApi.js](EtoroApi.js) and AI output in [GeminiApi.js](GeminiApi.js) must pass through its `validate*` schema validator before entering orchestration logic.
- **Deterministic Risk Guards (`validateBuyRiskGuards`):** Never rely solely on LLM prompt instructions for capital safety. `executeBuy()` in [Code.js](Code.js) must enforce `validateBuyRiskGuards()` (10% single-trade `availableCash` cap, cumulative `remainingCash` limit, `instrumentMap` membership, and `stopLossRate < ask < takeProfitRate`) before placing any order.
- **OWASP LLM Untrusted-Output Boundary:** Treat all LLM JSON outputs and external market payloads as untrusted inputs validated strictly by schema, type, and numeric range checks before execution.

### Google Apps Script (V8) Runtime Invariants
- **Shared Global Namespace:** Root `*.js` files (excluding [eslint.config.js](eslint.config.js)) execute in Google Apps Script's shared global scope:
  - Never use ESM `import` / `export`, CommonJS `require()`, `process.env`, `eval()`, or `new Function()` in root runtime `*.js` files.
  - When adding or renaming cross-file globals or functions, update both [eslint.config.js](eslint.config.js) (`varsIgnorePattern` / `globals`) and [types.d.ts](types.d.ts).

---

## 4. JavaScript, JSDoc & Formatting Conventions

- **Strict JS Type Checking ([jsconfig.json](jsconfig.json)):** `checkJs: true`, `strict: true`, `noImplicitAny: true`, `strictNullChecks: true` against `@types/google-apps-script` and [types.d.ts](types.d.ts). Type every new function parameter, return value, and shared structure with JSDoc + interfaces in [types.d.ts](types.d.ts).
- **Formatting ([.prettierrc.json](.prettierrc.json)):** 4-space indentation (`tabWidth: 4`), single quotes, no semicolons, `printWidth: 100`, `endOfLine: "auto"`. Markdown files are excluded via [.prettierignore](.prettierignore).
- **ESLint ([eslint.config.js](eslint.config.js)):** Zero `no-undef` errors and zero unused symbols outside declared GAS cross-file exports.

---

## 5. Testing Strategy

- **Mandatory Coverage:** Every code, risk-guard, or harness change must include updated tests before committing.
- **Unit & Integration Tests (`tests/*.test.js`):**
  - Mirror Google Apps Script's runtime using `installGasMocks()` and `loadSourceFiles()` from [tests/testUtils.js](tests/testUtils.js).
  - Run the full suite with `npm test` or a single file with `node tests/<Name>.test.js`.
  - **Runner Constraints ([tests/index.js](tests/index.js)):** Each test file runs with `cwd = tests/` and **any output to `stderr` fails the test**. Always resolve project paths via `import.meta.url` (never `process.cwd()`) and keep test runs clean of `stderr`.
- **Architecture & Drift Gate (`npm run test:arch` / [tests/Arch.test.js](tests/Arch.test.js)):** Deterministically enforces `AGENTS.md` size limits (`<= 24,000` bytes), relative Markdown link integrity, skill/file mapping, script parity, `.claspignore`/`.gitignore` exclusions, GAS V8 invariants, ACL/risk-guard wiring, and CI workflow safety.
- **OpenCode Runner Tests ([tests/OpencodeRun.test.js](tests/OpencodeRun.test.js)):** Must remain pure unit tests without spawning `opencode` or `git` so CI runs deterministically offline.

---

## 6. Fast Pre-Push Validation & Deploy Workflow

- **Avoid Running the Full Suite Twice:** Because `git push` invokes [.githooks/pre-push](.githooks/pre-push) (`npm run check` + `npm test`), do not run the entire suite redundantly right before pushing if no files changed since your last check.
- **Before `git commit` (Fast Local Loop):**
  1. Run targeted test(s) for changed modules (e.g., `node tests/Validator.test.js`).
  2. Run `npm run format` and `npm run lint:fix`, then inspect `git status` and stage formatted files.
- **On `git push` / CI:**
  - Let `git push` run [.githooks/pre-push](.githooks/pre-push) (`npm run check` = `format:check` + `typecheck` + `lint`, followed by `npm test`).
  - If finishing locally without pushing, run `npm run check` and `npm test` manually.
- **Deployment ([deploy.sh](deploy.sh)):** Runs `git push` → `clasp push` → `clasp version` (never auto-commits). Stage and commit manually before running `./deploy.sh`.
