# Testing the update

## Verification results

The application was tested on December 30, 2026 using Node.js 24, a disposable real PostgreSQL 19 test cluster, and headless Chromium at desktop (1280×900) and mobile (375×812) sizes.

| Check | Result |
| --- | --- |
| Backend unit tests | 9/9 passed |
| Backend API smoke test | Passed |
| Frontend browser smoke test | Passed |
| Frontend ESLint | Passed |
| Frontend production build | Passed |
| Backend npm audit | 0 reported vulnerabilities |
| Frontend npm audit | 0 reported vulnerabilities |

The API and browser tests used a deterministic Gemini mock, not the live provider. No real AI key, production database, or real user account was used.

## Regression checks

- Login, registration, invalid credentials, successful login rate-limit allowance, authorization and account isolation.
- Pantry creation, editing, removal while editing, date-aware dashboard warnings and expiry ordering.
- AI recipe generation for 4 and then 8 servings without saving, clearing and retyping the servings field, saving and cooking mode.
- Manual recipe creation, validation feedback for malformed ingredient lines, favorites, search and empty search state.
- Meal creation, editing, custom servings and cascade deletion when the linked recipe is deleted.
- Shopping calculation with expiring stock, existing unchecked entries, simultaneous add requests, decimal precision, checked entries and deletion.
- Settings saving feedback, sign-out, sign-in and persistence after reload.
- All seven authenticated pages fit a 375px viewport without horizontal page overflow. The navigation itself scrolls horizontally on mobile.

## Run the checks yourself

Run the unit tests and build in their respective directories:

```sh
cd backend
npm ci
npm test
```

```sh
cd frontend
npm ci
npm run lint
npm run build
```

For integration smoke checks, use a new test database with the normal migration and backend environment setup. Start a mock AI server with a dummy nonempty `GEMINI_API_KEY`:

```sh
cd backend
node --import ./scripts/mock-gemini.mjs server.js
```

Start the frontend in a separate terminal as usual, then run the API test in another terminal from the backend directory.

PowerShell:

```powershell
$env:TEST_MOCK_GEMINI = "1"
node scripts/smoke.mjs
```

Linux/macOS:

```sh
TEST_MOCK_GEMINI=1 node scripts/smoke.mjs
```

The separate optional browser QA directory is not required to run Savorly. With the mock API and frontend running, open a terminal in the project root:

```sh
cd qa
npm ci
npx playwright install chromium
npm test
```

The browser test creates a disposable user and generates two screenshots locally. Set `TEST_FRONTEND_URL` if the frontend is not at `http://localhost:5173`. API smoke tests use `TEST_API_URL` to override the default API URL.

## Remaining checks and limitations

- Verify Gemini with a real key and the configured model before a live demo.
- Test deployment-specific proxy configuration and use HTTPS in production. In-memory rate limiting is not distributed across instances.
- Shopping matches ingredient names and units without converting them. Checked items must be transferred to the pantry separately.
- Dependency audit findings may change as new advisories are published.
- Browser checks cover Chromium, not every browser or device. PostgreSQL 19 was used in this run; the app's minimum supported version was not separately tested.
