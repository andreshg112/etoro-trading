# eToro & Gemini AI Trading Bot

An autonomous swing-trading bot built on **Google Apps Script** that connects **eToro's Public API** with **Google Gemini AI**. The bot runs scheduled market analyses, evaluates multi-day price action and portfolio state, and executes risk-managed swing trades autonomously.

---

> [!WARNING]
> **DISCLAIMER & FINANCIAL RISK WARNING**
> This project is for **educational, experimental, and research purposes only**. Algorithmic trading and trading financial instruments carry substantial risk of loss.
>
> - Never trade with money you cannot afford to lose.
> - Always run and evaluate this bot exclusively in **DEMO / Virtual account mode** (`ACCOUNT_MODE=DEMO`).
> - The authors and contributors assume no responsibility or liability for financial losses, missed opportunities, or execution errors resulting from the use of this software.

---

## Background & Real-World Results

I built this project to test a straightforward question: *Can an LLM autonomously trade and make money on eToro?*

I started the experiment on February 23, 2026, with \$100,000 in virtual cash. During early intraday iterations, the bot lost ~\$10,000 due to broker spreads and execution friction. After pivoting to a swing-trading approach with stop-loss/take-profit guards, the account temporarily recovered near break-even (~\$99,400 in October 2026), before drifting lower again; as a point-in-time snapshot as of December 2026 (9+ months of execution, not a live tracked metric), the virtual portfolio sits around ~\$93,000 (~-7% overall).

Because the results are still "not yet" ready for real capital, the bot continues running purely in DEMO mode (which costs virtually nothing to operate on Google Apps Script). I am open-sourcing the codebase to share the setup, report honest outcomes, and show how you can wrap autonomous LLM execution in deterministic risk and engineering guardrails with zero server costs.

---

## Architecture Overview

```text
 ┌──────────────────────────────────────────────────────────────┐
 │             Google Apps Script Time-Driven Trigger           │
 └──────────────────────────────┬───────────────────────────────┘
                                │ runs main()
                                ▼
                   ┌───────────────────────────┐
                   │   isMarketOpen() Check    │
                   │ (Mon-Fri 09:30 - 16:00 ET)│
                   └────────────┬──────────────┘
                                │ Open
                                ▼
 ┌──────────────────────────────────────────────────────────────┐
 │                     eToro Public API                         │
 │  • Real-time market rates (Bid/Ask)                          │
 │  • 20 Daily OHLCV candles per asset                          │
 │  • Portfolio state, cash balance, and existing positions     │
 └──────────────────────────────┬───────────────────────────────┘
                                │
                                ▼
 ┌──────────────────────────────────────────────────────────────┐
 │                      Anti-Corruption Layer                   │
 │  • Schema validation on all incoming eToro responses         │
 │  • Position data normalization to strict camelCase           │
 └──────────────────────────────┬───────────────────────────────┘
                                │
                                ▼
 ┌──────────────────────────────────────────────────────────────┐
 │                     Google Gemini AI                         │
 │  • Structured JSON prompt with portfolio & market context     │
 │  • Evaluates multi-day price action & swing opportunities    │
 │  • Outputs structured actions (BUY with SL/TP, SELL_CLOSE)   │
 └──────────────────────────────┬───────────────────────────────┘
                                │
                                ▼
 ┌──────────────────────────────────────────────────────────────┐
 │            Deterministic Risk Guards & Execution             │
 │  • Enforces 10% single-trade & cumulative cash limits        │
 │  • Verifies WATCHLIST membership and SL < ask < TP bracket   │
 │  • Executes trades on eToro (DEMO by default) + email alerts │
 └──────────────────────────────────────────────────────────────┘
```

## Features

- **Autonomous Decision Making**: Uses Google Gemini to analyze market trends, support/resistance, and volatility.
- **Swing-Trading Focus**: Designed for multi-day holding periods (targeting 5%–10% profit margins) to overcome broker spreads.
- **Deterministic Risk Management (`validateBuyRiskGuards`)**:
  - Enforces a strict **10% single-trade allocation cap** and **cumulative cash tracking** across all `BUY` orders in a cycle (never trusting prompt compliance alone).
  - Verifies `instrumentMap` (`WATCHLIST`) membership and valid **Stop-Loss / Take-Profit** brackets (`stopLossRate < latest fetched ask < takeProfitRate`) before calling eToro.
- **Anti-Corruption Layer (`Validator.js`)**: Fail-fast schema validation inspects all third-party eToro payloads and Gemini JSON outputs before execution.
- **Market Hours Guard**: Automatically skips execution when US markets are closed (weekends and outside 09:30–16:00 ET).
- **Incident Notifications**: Automatically sends email alerts to the script owner on execution errors or API warnings using Apps Script's `MailApp`.
- **Zero-Cloud Hosting Costs**: Runs entirely inside Google Apps Script's serverless environment.
- **100% Locally Testable**: Full unit, integration, and architecture drift test suite mocking Apps Script globals (`UrlFetchApp`, `PropertiesService`, `Logger`) via Node.js.

---

## AI Engineering Harness & Quality Gates

Beyond the trading pipeline itself, this repository implements a lightweight, deterministic **AI coding & review harness**:

- **Single Source of Truth ([AGENTS.md](AGENTS.md)):** Concise operational rules (`<= 24 KB` budget) covering GAS V8 invariants, financial safety boundaries, JSDoc/TypeScript conventions, and testing workflows.
- **Domain Skills (`.agents/skills/`):** Progressive-disclosure runbooks for GAS/Clasp deployment ([gas-clasp-deployment](.agents/skills/gas-clasp-deployment/SKILL.md)) and spec-driven issue-to-PR workflows ([issue-workflow](.agents/skills/issue-workflow/SKILL.md)).
- **Actionable PR Review Instructions:** [.github/instructions/pr-review.instructions.md](.github/instructions/pr-review.instructions.md) enforces evidence-based, actionable-only reviews.
- **Permission-Contained Local OpenCode Runner ([scripts/opencode-run.mjs](scripts/opencode-run.mjs)):** Zero-dependency Node.js CLI (`npm run opencode:critique` / `npm run opencode:review`) that stages a credential-stripped temporary workspace copy, scrubs API keys from child env, and enforces a read-only OpenCode v2 permission policy.
- **Architecture & Drift Gate (`npm run test:arch`):** [tests/Arch.test.js](tests/Arch.test.js) deterministically verifies instruction budgets, Markdown link integrity, `.claspignore`/`.gitignore` secret exclusions, GAS V8 compatibility, and ACL/risk-guard wiring.

---

## Prerequisites

1. **Google Account** (to host and run Google Apps Script).
2. **eToro Account & API Keys**:
   - Register on the [eToro Developer Portal](https://api-portal.etoro.com/).
   - Obtain your Public API Key (`ETORO_API_KEY`) and User Key (`ETORO_USER_KEY`).
3. **Google AI Studio API Key**:
   - Obtain a Gemini API key from [Google AI Studio](https://aistudio.google.com/).
4. **Node.js** (v20 or higher) and npm installed locally.
5. **Google Clasp CLI**:
   ```bash
   npm install -g @google/clasp
   ```

---

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/andreshg112/etoro-trading.git
cd etoro-trading
npm install
```

### 2. Authenticate Google Clasp

Log in to your Google account from the terminal:

```bash
clasp login
```

Make sure Google Apps Script API is enabled in your Google account settings: [Apps Script User Settings](https://script.google.com/home/usersettings).

### 3. Create or Link Your Apps Script Project

**Option A: Create a new project**
```bash
clasp create --type standalone --title "eToro Gemini AI Bot"
```
This automatically generates your local `.clasp.json`.

**Option B: Link an existing Apps Script project**
Copy the sample config:
```bash
cp .clasp.json.example .clasp.json
```
Edit `.clasp.json` and replace `YOUR_APPS_SCRIPT_ID` with your project's script ID (found in Project Settings in the Apps Script editor).

### 4. Push Code to Apps Script

```bash
clasp push
```

### 5. Configure Script Properties

Open your Apps Script project in the browser:
```bash
clasp open-script
```

Navigate to **Project Settings** (gear icon) > **Script Properties**, and add the following keys:

| Property | Description | Example |
|---|---|---|
| `ETORO_API_KEY` | eToro Public API Key | `your-etoro-api-key` |
| `ETORO_USER_KEY` | eToro User-Specific Key | `your-etoro-user-key` |
| `GEMINI_API_KEY` | Google AI Studio Gemini API Key | `AIzaSy...` |
| `WATCHLIST` | Comma-separated list of symbols to trade | `TSLA,NVDA,AMD,AAPL,META,TQQQ,BTC,ETH` |
| `ACCOUNT_MODE` | Account environment (`DEMO` or `REAL`) | `DEMO` |

> [!IMPORTANT]
> Always keep `ACCOUNT_MODE` set to `DEMO` while testing or developing!

### 6. Set Up Time-Driven Triggers (Execution Cadence & Fee Strategy)

> [!TIP]
> **Why 1–2 Triggers Per Day Instead of Hourly/Minute Intervals?**
> - **Broker Spreads & Fees**: Running every minute or hour can cause frequent overtrading. Broker spreads (and overnight CFD fees) quickly eat into capital.
> - **Swing-Trading Mechanics**: The bot targets **5% to 10% multi-day price swings**. Positions need breathing room across days to develop; re-evaluating twice a day during regular market hours avoids churn.
> - **Quota Conservation**: Prevents exceeding Google Apps Script daily execution quotas (90 min/day) and Gemini API limits.

In the Apps Script editor:
1. Click **Triggers** (alarm clock icon on the left menu).
2. Click **+ Add Trigger** (bottom right).
3. Set up **two daily triggers** during US trading hours:

| Setting | Trigger 1 (Morning Check) | Trigger 2 (Afternoon Check) |
|---|---|---|
| **Function to run** | `main` | `main` |
| **Deployment** | `Head` | `Head` |
| **Event source** | `Time-driven` | `Time-driven` |
| **Type of time based trigger** | `Day timer` | `Day timer` |
| **Time of day** | `10am to 11am` (post-market open) | `2pm to 3pm` (mid/late session) |
| **Failure notification** | `Notify me immediately` | `Notify me immediately` |

*(Note: Market hours guard in `Config.js` will automatically skip execution on weekends or outside 09:30–16:00 ET.)*

---

## Deployment Workflow & Git Hooks

This repository includes a deployment script ([deploy.sh](deploy.sh)), a local Git `pre-push` hook ([.githooks/pre-push](.githooks/pre-push)), and GitHub Actions CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

### How It Works
```bash
git add -A && git commit -m "your message"
./deploy.sh
```

1. **Safety Gate (Pre-Push Hook):**
   - When `deploy.sh` runs `git push`, Git executes `.githooks/pre-push`.
   - The hook runs `npm run check` (Prettier `format:check` + TypeScript `typecheck` + ESLint) followed by `npm test` (unit, integration, and architecture drift tests).
   - If **any** check or test fails, `git push` is aborted, `deploy.sh` halts immediately, and broken code is **never pushed to Google Apps Script**.
2. **Apps Script Sync:**
   - Only after Git validations succeed does `clasp push` update your remote Apps Script files.
3. **Immutable Snapshot:**
   - `clasp version` automatically tags a versioned history snapshot in Apps Script using your latest commit message.

*(The `prepare` script in `package.json` configures `core.hooksPath` automatically during `npm install`.)*

---

## Testing & Quality Assurance

Run the test suite and quality checks locally:

```bash
# Run all unit, integration, and architecture tests
npm test

# Run only architecture & documentation drift checks
npm run test:arch

# Run tests in watch mode
npm run test:watch

# Run Prettier format check, TypeScript typecheck, and ESLint
npm run check

# Auto-format code and auto-fix lint issues before committing
npm run format && npm run lint:fix
```

---

## Project Structure

```text
├── Code.js                                      # Orchestrator: main(), executeDecision(), risk-guarded BUY/SELL
├── Config.js                                    # Configuration, script properties, headers, market hours, MailApp alerts
├── EtoroApi.js                                  # eToro API integrations (rates, candles, portfolio, orders)
├── GeminiApi.js                                 # Google AI Studio API calls & prompt generation
├── Validator.js                                 # Anti-Corruption Layer: schema validations, risk guards, normalizers
├── types.d.ts                                   # JSDoc and TypeScript definitions
├── AGENTS.md                                    # Single source of truth for AI coding & review agents
├── deploy.sh                                    # Deployment script (git push + clasp push + clasp version)
├── appsscript.json                              # Apps Script project manifest
├── .clasp.json.example                          # Clasp configuration template
├── .agents/skills/                              # Repo-native agent runbooks (gas-clasp-deployment, issue-workflow)
├── .github/
│   ├── dependabot.yml                           # Weekly dependency updates (npm & github-actions)
│   ├── instructions/pr-review.instructions.md   # Actionable-only PR code review instructions
│   └── workflows/ci.yml                         # GitHub Actions CI gate
├── .githooks/pre-push                           # Local pre-push gate (check + test)
├── scripts/opencode-run.mjs                     # Zero-dependency local OpenCode critique & review runner
└── tests/                                       # Local test suite using mocked GAS globals
    ├── Arch.test.js                             # Architecture, budget, link, secret & GAS V8 drift tests
    ├── Code.test.js
    ├── Config.test.js
    ├── EtoroApi.test.js
    ├── GeminiApi.test.js
    ├── OpencodeRun.test.js                      # Unit tests for scripts/opencode-run.mjs helpers
    ├── Validator.test.js
    ├── index.js
    └── testUtils.js
```

---

## License

This project is licensed under the [MIT License](LICENSE).
