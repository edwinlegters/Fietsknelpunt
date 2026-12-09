# Fietsknelpunt Playwright tests

Browser tests for the login and issue workflows on `https://fietsknelpunt.nl`.

## Setup

```powershell
npm install
npx playwright install chromium
```

## Run

Create a local `.env` file from the example and fill in the credentials for a dedicated test account:

```powershell
Copy-Item .env.example .env
```

The reject test expects the login form to remain open; the accept test expects the login dialog to close. `.env` is ignored by git, so do not commit it. The credential-dependent tests are skipped unless their variables are set.

Run the tests:

```sh
npm test
```

For GitHub Actions, add repository secrets named `LOGIN_REJECT_EMAIL`, `LOGIN_REJECT_PASSWORD`, `LOGIN_ACCEPT_EMAIL`, and `LOGIN_ACCEPT_PASSWORD` under **Settings → Secrets and variables → Actions**. The workflow passes them to the tests; GitHub does not expose secrets to workflows triggered by forked pull requests, so those credential-dependent tests will be skipped there.

Set `BASE_URL` to target an authorized staging environment instead of the default site:

```powershell
$env:BASE_URL = "https://staging.example.com"
```

Other useful commands:

```powershell
npm run test:headed
npm run test:ui
npm run typecheck
```

## Issue lifecycle test

The issue lifecycle test creates a clearly labeled, temporary report at Winterswijk Markt, finds it through its map marker, verifies and edits its details, and deletes it. It deliberately adds no image. If a later test step fails after saving, the test makes a best-effort cleanup attempt.

Because this test writes to the live map, set `RUN_LIVE_ISSUE_TESTS=true` in your local environment to opt in. It is skipped otherwise, including in CI unless explicitly enabled.

```powershell
$env:RUN_LIVE_ISSUE_TESTS = "true"
npm test -- --grep "S1-S5"
```
