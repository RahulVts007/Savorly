# Savorly

**Cook smarter. Waste less.**

![React](https://img.shields.io/badge/React-Frontend-61DAFB?logo=react&logoColor=black) ![Node.js](https://img.shields.io/badge/Node.js-Backend-339933?logo=nodedotjs&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Database-4169E1?logo=postgresql&logoColor=white) ![Gemini](https://img.shields.io/badge/Gemini-Optional_AI-4285F4)

Savorly is a full-stack kitchen management application that helps users organize ingredients, discover recipes, plan meals and buy only what they need. It combines optional AI-powered recipe generation with deterministic ingredient calculations and persistent, account-specific data.

## Contents

- [Motivation](#motivation)
- [Features](#features)
- [Technology stack](#technology-stack)
- [System architecture](#system-architecture)
- [Core workflows](#core-workflows)
- [Database design](#database-design)
- [Project structure](#project-structure)
- [Getting started](#getting-started)
- [REST API](#rest-api)
- [Security](#security)
- [Testing](#testing)
- [Current limitations](#current-limitations)
- [Future improvements](#future-improvements)

## Motivation

Deciding what to cook often involves checking available ingredients, finding a suitable recipe and figuring out what to buy. These activities are usually managed separately, making it easy to forget ingredients or purchase unnecessary groceries.

Savorly connects these activities in one workflow. AI helps with recipe discovery, while ordinary application logic handles inventory, meal planning and shopping calculations. Users can also create recipes manually without an AI API key.

## Features

| Module | Functionality |
| --- | --- |
| Authentication | Account registration, login and logout using JWTs |
| Dashboard | Account-specific counts, upcoming expiries and separately marked expired ingredients |
| Pantry | Add, edit and remove ingredients with quantities, units and optional expiry dates |
| Recipe generator | Generate recipes with Gemini using ingredients, cuisine, servings and dietary preferences |
| Recipe collection | Save AI-generated or manual recipes, search, favorite and delete recipes |
| Ingredient matching | Display the percentage of recipe ingredient entries whose names match non-expired pantry stock |
| Cooking mode | Step-by-step instructions, serving-size scaling and print styling |
| Meal planner | Assign saved recipes to breakfast, lunch or dinner, set servings and edit planned meals |
| Shopping list | Manage groceries, check off purchases and add only missing amounts from a meal plan |
| Settings | Update name, dietary preferences, allergies and default servings |

## Technology stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| Frontend | React, Vite | Interactive UI and development tooling |
| Styling | CSS, Lucide React | Responsive layout and icons |
| Backend | Node.js, Express | REST endpoints, authentication and business logic |
| Database | PostgreSQL, `pg` | Persistent user and kitchen records |
| Authentication | bcryptjs, jsonwebtoken | Password hashing and signed access tokens |
| AI integration | Gemini REST API | Optional structured recipe generation |
| Testing | Node.js test runner | Unit tests for ingredient calculations and validation |

## System architecture

Savorly uses a client-server architecture with a single Express backend. The frontend communicates with the server through JSON REST requests. PostgreSQL stores application data, and the backend calls Gemini only when a user requests AI generation.

```mermaid
flowchart LR
    U[User] --> F[React frontend]
    F <-->|HTTP / JSON| B[Express REST API]
    B --> A[Authentication and validation]
    A --> L[Application logic]
    L <-->|Parameterized SQL| D[(PostgreSQL)]
    L <-->|Recipe request / JSON| G[Gemini API]
```

### Frontend

The React application is organized into feature components within `App.jsx`. React state controls the selected page, account, forms and kitchen data. A shared `api()` function sends requests, attaches the session token and handles unsuccessful responses. After a successful data mutation, the frontend refreshes the four kitchen collections from the backend. CSS handles layout and responsive styling.

### Backend

The Express server in `server.js` contains the REST routes, authentication middleware, request validation and database operations. Shared ingredient calculations and recipe validation are separated into `logic.js` so they can be tested independently. The `pg` connection pool manages database access.

Public routes handle registration, login and health checks. Protected routes verify the JWT before accessing account-specific data. The Gemini API key stays on the server, not in the frontend bundle.

### Architectural decisions

- **Single backend:** Keeps setup and deployment straightforward for a project of this size.
- **REST API:** Separates UI concerns from data access and business rules.
- **JSONB storage:** Allows different kitchen record types to share a compact schema; the trade-off is that more validation and relationship enforcement happen in application code.
- **Deterministic calculations:** Shopping quantities are calculated by JavaScript rather than generated by an AI model.
- **Optional AI:** Manual recipes and the rest of the kitchen workflow do not depend on Gemini availability.

## Core workflows

### 1. Authentication

```mermaid
sequenceDiagram
    actor U as User
    participant F as React
    participant B as Express
    participant D as PostgreSQL
    U->>F: Submit login credentials
    F->>B: POST /api/login
    B->>D: Find account by email
    D-->>B: Account and password hash
    B->>B: Verify password and sign JWT
    B-->>F: User profile and token
    F->>F: Store token in sessionStorage
    F->>B: Request protected data with Bearer token
    B->>B: Verify token
    B->>D: Query records by user ID
    D-->>B: Owned records
    B-->>F: JSON response
```

Registration hashes passwords with bcrypt before inserting accounts. Tokens expire after one day. Logout removes the token from browser session storage.

### 2. AI recipe generation

```mermaid
sequenceDiagram
    participant F as React
    participant B as Express
    participant G as Gemini
    participant D as PostgreSQL
    F->>B: Ingredients, servings, cuisine and preferences
    B->>B: Validate request
    B->>G: Request structured JSON recipe
    G-->>B: Generated response
    B->>B: Parse and validate recipe
    B-->>F: Recipe or error
    opt User chooses to save
        F->>B: POST /api/recipes
        B->>D: Insert owned recipe
        B-->>F: Saved recipe
    end
```

The pantry shortcut excludes expired items and orders the remaining ingredients by expiry date. Generated recipes are validated for expected fields, ingredient quantities and instructions. They are not saved automatically. AI output must still be checked for allergies and cooking safety.

### 3. Smart shopping list

The shopping workflow connects saved recipes, meal planning and pantry inventory without requiring AI.

```mermaid
flowchart TD
    A[Select meal plan date range] --> B[Load planned recipes]
    B --> C[Scale quantities to planned servings]
    C --> D[Allocate usable pantry stock by meal date]
    D --> E[Subtract unchecked shopping items and round shortages]
    E --> F[Preview shopping suggestions]
    F --> G[User confirms and adds items]
```

For example, suppose two planned meals require 300 g and 200 g of rice, and the pantry contains 150 g of usable rice:

| Ingredient | Total required | Available | Missing |
| --- | ---: | ---: | ---: |
| Rice | 500 g | 150 g | 350 g |
| Tomatoes | 400 g | 500 g | 0 g |
| Oil | 30 ml | 0 ml | 30 ml |

The resulting suggestions are 350 g of rice and 30 ml of oil. The algorithm uses a JavaScript `Map` keyed by trimmed, case-insensitive ingredient names and units. Meals are processed in date order; the earliest-expiring usable pantry stock is allocated first and cannot be reused for another meal. Stock expired before the meal date (or today, if later) is ignored. Unchecked shopping entries reduce the remaining shortage, and quantities are rounded to three decimal places before zeros are removed. On confirmation, the server recalculates inside a database transaction and merges with matching unchecked items where possible. Repeated confirmation does not add the same shortage again.

### 4. Serving-size scaling

The recipe view recalculates displayed quantities using:

```text
new quantity = original quantity × desired servings / original servings
```

For example, a four-serving recipe requiring 200 g of rice displays 300 g for six servings. Changing the serving control in the recipe view is a display calculation only. Each planned meal has its own stored serving count; shopping quantities use that count, and old meal records without it use the recipe default.

## Database design

```mermaid
erDiagram
    savorly_users ||--o{ savorly_items : owns
    savorly_users {
        UUID id PK
        TEXT email UK
        TEXT name
        TEXT password_hash
        JSONB preferences
    }
    savorly_items {
        UUID id PK
        UUID user_id FK
        TEXT kind
        JSONB data
        TIMESTAMPTZ created_at
    }
```

The `savorly_items` table supports four record types:

| Kind | Example payload fields |
| --- | --- |
| `pantry` | name, quantity, unit, expiry |
| `recipes` | name, servings, ingredients, instructions, favorite |
| `meals` | date, meal, recipeId, servings |
| `shopping` | name, quantity, unit, checked |

The foreign key links items to accounts and cascades item deletion when an account is deleted at the database level. An index on `(user_id, kind)` supports account-specific collection queries. Meal-to-recipe references are checked in application code, not by a database foreign key. The migration creates the new tables without importing the original prototype's data.

## Project structure

```text
Savorly/
├── backend/
│   ├── config/
│   │   ├── db.js          # PostgreSQL connection pool
│   │   └── schema.sql     # Tables and index
│   ├── server.js          # REST routes and middleware
│   ├── logic.js           # Ingredient calculations and validation
│   ├── logic.test.js      # Unit tests
│   ├── migrate.js        # Database initialization
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── public/favicon.svg
│   ├── src/
│   │   ├── App.jsx        # Feature components and API helper
│   │   ├── index.css      # Application styling
│   │   └── main.jsx       # React entry point
│   ├── .env.example
│   ├── vite.config.js
│   └── package.json
├── .gitignore
└── README.md
```

## Getting started

### Prerequisites

- Node.js 22.12+ and npm
- PostgreSQL 13+
- Gemini API key (optional; required only for AI generation)

Extract the project or clone your own repository, then open two terminals in the project root.

### 1. Create the database

Create an empty PostgreSQL database using pgAdmin or the command line:

```sql
CREATE DATABASE savorly;
```

### 2. Configure the backend

```bash
cd backend
npm ci
```

Copy `.env.example` to `.env` using `cp .env.example .env` on macOS/Linux or `Copy-Item .env.example .env` in PowerShell.

Generate a random JWT secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Edit the backend `.env`:

```dotenv
PORT=5000
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/savorly
JWT_SECRET=YOUR_GENERATED_SECRET
FRONTEND_URL=http://localhost:5173
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.5-flash-lite
TRUST_PROXY_HOPS=0
```

| Variable | Purpose |
| --- | --- |
| `PORT` | API server port |
| `DATABASE_URL` | PostgreSQL connection string (required) |
| `JWT_SECRET` | Signing secret of at least 32 characters (required) |
| `FRONTEND_URL` | Allowed frontend origin |
| `GEMINI_API_KEY` | Server-side AI provider credential (optional) |
| `GEMINI_MODEL` | Configurable Gemini model identifier (default: `gemini-3.5-flash-lite`) |
| `TRUST_PROXY_HOPS` | Exact number of trusted reverse-proxy hops; leave at 0 for direct connections. Do not set this blindly. |

Initialize the schema and start the server:

```bash
npm run migrate
npm run dev
```

Check `http://localhost:5000/api/health` to verify database connectivity.

### 3. Start the frontend

In a second terminal, from the project root:

```bash
cd frontend
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) and register an account. The frontend defaults to `http://localhost:5000/api`. If the API address changes, copy the frontend `.env.example` to `.env` and set `VITE_API_URL` accordingly. Update the backend allowed origin if the frontend address changes.

Never commit real environment files or credentials.

## REST API

Base URL: `http://localhost:5000/api`

| Method | Endpoint | Description | Auth |
| --- | --- | --- | --- |
| GET | `/health` | Check database connectivity | No |
| POST | `/register` | Create account and return token | No |
| POST | `/login` | Authenticate and return token | No |
| GET | `/me` | Get profile | Yes |
| PUT | `/me` | Update profile and preferences | Yes |
| GET | `/:kind` | List owned records | Yes |
| POST | `/:kind` | Create record | Yes |
| PUT | `/:kind/:id` | Update owned record | Yes |
| DELETE | `/:kind/:id` | Delete owned record | Yes |
| POST | `/generate` | Generate a validated recipe | Yes |
| POST | `/shopping/from-plan` | Preview missing ingredients | Yes |
| POST | `/shopping/from-plan/add` | Recalculate and add missing quantities atomically | Yes |

Valid `kind` values: `pantry`, `recipes`, `meals`, `shopping`.

Protected requests require `Authorization: Bearer <token>`.

Example pantry creation request (`POST /api/pantry`):

```json
{
  "name": "Rice",
  "quantity": 500,
  "unit": "g",
  "expiry": "2027-01-15"
}
```

Example shopping preview request (`POST /api/shopping/from-plan`):

```json
{
  "start": "2027-01-01",
  "end": "2027-01-07"
}
```

The preview returns an array of missing ingredient objects. Send the same date range to `POST /api/shopping/from-plan/add` to confirm. The endpoint recalculates missing amounts and returns `{ "added": number }`, the count of ingredient/unit shortages added or increased. Checked groceries are not considered pantry stock; add purchased ingredients to the pantry separately.

## Security

- Passwords are hashed with bcrypt; plaintext passwords are not stored.
- Signed JWTs expire after one day, and protected routes verify the signature.
- Database queries use parameters and scope kitchen records by authenticated user ID.
- Registration is limited by IP, failed logins are limited by IP (successful logins do not consume the failure allowance), and generation is limited by authenticated user. Each has its own 15-per-minute bucket. Set the exact proxy hop count only for a trusted deployment topology.
- Request validation, a JSON body-size limit and configured CORS origin provide additional safeguards.
- The Gemini key is kept in backend environment variables.

These are baseline safeguards, not a production security audit. Session storage is accessible to JavaScript, and the in-memory rate limiter is not shared across server instances.

## Testing

Run the included backend unit tests:

```bash
cd backend
npm test
```

The nine unit tests cover aggregation, pantry subtraction, floating-point rounding, expiry per meal, earliest-expiry allocation, existing shopping entries, serving scaling and recipe validation. Check the frontend separately:

```bash
cd frontend
npm run lint
npm run build
```

### API smoke test

Create and migrate a disposable PostgreSQL database, point the backend environment at it, and start the server. In a separate terminal run:

```bash
cd backend
node scripts/smoke.mjs
```

The script creates test accounts and records, checks authorization, successful logins, CRUD, settings, favorites, date-aware shopping, servings, concurrent shopping confirmation and recipe deletion. Never run this against a production database. For mock AI testing, start the API with `node --import ./scripts/mock-gemini.mjs server.js` and a dummy nonempty `GEMINI_API_KEY`; set `TEST_MOCK_GEMINI=1` before running the smoke script. The mock is for tests only, not normal app startup.

### Manual integration checklist

- Register and log in; verify invalid credentials are rejected.
- Add, update and delete pantry ingredients.
- Create a manual recipe and verify it persists after reload.
- Generate a recipe with a configured Gemini key and save it.
- Plan meals and compare shopping suggestions against hand-calculated quantities.
- Check off shopping items and verify persistence.
- Update profile preferences and verify they are used in generation requests.
- Use a second account to check record isolation.
- Test the interface at mobile and desktop widths.

The updated project was checked with a temporary real PostgreSQL database and a deterministic Gemini mock. A real Gemini API key is still needed to verify live provider access and output quality. See TESTING.md for the run results.

## Current limitations

- Ingredient matching is based on exact normalized names; the recipe match percentage does not verify quantities or units.
- Shopping calculations require matching units (no conversion or synonym matching). Stock expiry is interpreted as usable through the expiry date. Purchases are not automatically moved into the pantry.
- Serving changes in the recipe view do not modify the saved recipe. Set servings in the meal planner to change shopping requirements.
- No email verification, password recovery, cooking history, nutrition estimates or substitution engine.
- AI recipes are not guaranteed accurate or safe for allergies; users must verify them independently.
- The compact JSONB schema trades database-level constraints for flexibility. Existing prototype data is not migrated.
- Production deployment requires HTTPS, stronger operational controls and additional security and integration testing.

## Future improvements

The following are proposed enhancements, not implemented features.

| Priority | Improvement | Engineering goal |
| --- | --- | --- |
| High | Unit conversion and ingredient aliases | Normalize compatible units such as kg and g, and common ingredient synonyms |
| High | Quantity-aware recipe ranking | Recommend recipes based on actual stock coverage, not name matches alone |
| High | Purchase-to-pantry workflow | Transfer checked shopping items into the pantry, with expiry dates |
| High | Transactional cooking workflow | Deduct used pantry stock and record cooking history atomically |
| High | CI | Automate the included tests and run browser workflows against a disposable database |
| Medium | Normalized relational schema | Add dedicated recipe, ingredient and meal tables with stronger foreign keys and migrations |
| Medium | Secure account recovery | Add email verification, password reset and improved session handling |
| Medium | Deployment and observability | Containerize services, configure HTTPS, add structured logs and distributed rate limiting |
| Medium | AI reliability | Add structured response schemas, bounded retries, provider mocks and usage controls |
| Later | Nutrition and substitutions | Integrate a reliable food composition source and suggest ingredient alternatives with safety caveats |
| Later | Shared household pantry | Support multiple household members with explicit roles and permissions |
| Later | Expiry notifications | Send opt-in reminders for ingredients approaching expiry |

The main priority is to improve correctness and reliability of the pantry-to-meal-to-shopping workflow before expanding the AI functionality.
