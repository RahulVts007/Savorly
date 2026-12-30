# 🍳 Savorly

**Cook smarter. Waste less.**

A full-stack kitchen management platform combining AI-powered recipe generation, pantry tracking, meal planning and intelligent grocery calculations to reduce food waste and simplify everyday cooking.

**React · Node.js · Express · PostgreSQL · Gemini AI · JWT**

## Key Features

- **AI Recipe Generation** — Personalized recipes based on available ingredients, cuisine and dietary preferences using Gemini.
- **Smart Pantry** — Ingredient inventory with quantity tracking and expiry monitoring.
- **Recipe Collection** — Create, save, search and favorite recipes with pantry compatibility scores.
- **Meal Planner** — Plan breakfast, lunch and dinner with customizable servings.
- **Intelligent Shopping List** — Automatically calculate missing ingredients based on meal plans and usable pantry stock.
- **Cooking Mode** — Step-by-step instructions and dynamic serving-size adjustments.
- **Personalized Dashboard** — Kitchen statistics, expiry tracking and dietary preferences.
- **Responsive UI** — Mobile-friendly interface with persistent, account-specific data.

## Performance & Testing

| Metric | Result |
|---|---:|
| Lighthouse Performance (Desktop & Mobile) | **100/100** |
| Lighthouse Accessibility | **97/100** |
| Lighthouse Best Practices | **100/100** |
| Core Logic Line & Function Coverage | **100%** |
| Core Logic Branch Coverage | **97.87%** |
| Backend Unit Tests | **9/9 Passed** |
| Burst Load Test | **500/500 Successful Requests** |
| Peak Observed Throughput | **909 req/sec** |
| Concurrent Client Test | **50 Virtual Clients** |
| Average Paced API Response | **102 ms** |
| Load Test Failure Rate | **0%** |
| Desktop Largest Contentful Paint | **0.36s** |
| Dependency Security Audit | **0 Known Vulnerabilities** |

> Benchmarked locally using real PostgreSQL, synthetic data and automated testing. Coverage applies to the calculation and validation module. AI integration was tested using a deterministic Gemini mock. Results do not represent guaranteed production capacity.

## Engineering Highlights

- **12 REST API route templates** supporting **24 resource-specific operations**.
- **4 database indexes** supporting account-specific data access.
- PostgreSQL JSONB storage with flexible record structures.
- Transactional shopping calculations preventing duplicate ingredient additions.
- Expiry-aware inventory allocation using earliest-expiring stock first.
- Dynamic ingredient aggregation and serving-size scaling.
- Structured AI response parsing and validation.
- JWT authentication, bcrypt hashing, parameterized SQL and rate limiting.
- Core kitchen functionality works independently of AI availability.

## Architecture

```mermaid
flowchart LR
    A[React Frontend] <-->|REST API| B[Express Backend]
    B --> C[Auth & Validation]
    C --> D[Business Logic]
    D <-->|SQL| E[(PostgreSQL)]
    D <-->|Structured JSON| F[Gemini AI]
```

Savorly uses a **client-server architecture** with reusable business logic, protected API routes and persistent database storage. AI handles recipe discovery, while deterministic algorithms handle inventory and shopping calculations.

### Smart Shopping Engine

```mermaid
flowchart LR
    A[Meal Plan] --> B[Scale Ingredients]
    B --> C[Check Pantry & Expiry]
    C --> D[Calculate Shortages]
    D --> E[Shopping List]
```

The calculation engine aggregates ingredients, accounts for planned servings, allocates usable pantry stock and subtracts existing shopping entries to avoid unnecessary purchases.

## Tech Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, CSS, Lucide React |
| Backend | Node.js, Express, REST API |
| Database | PostgreSQL, JSONB, pg |
| AI Integration | Google Gemini API |
| Authentication | JWT, bcrypt |
| Testing | Node.js Test Runner, API Smoke Tests |

## Getting Started

**Prerequisites:** Node.js 22+, PostgreSQL and npm. A Gemini API key is optional.

### 1. Create the database

```sql
CREATE DATABASE savorly;
```

### 2. Configure the backend

```bash
cd backend
npm ci
```

Copy `.env.example` to `.env` and configure:

```env
PORT=5000
DATABASE_URL=postgresql://postgres:YOUR_PASSWORD@localhost:5432/savorly
JWT_SECRET=YOUR_SECURE_SECRET
FRONTEND_URL=http://localhost:5173
GEMINI_API_KEY=
TRUST_PROXY_HOPS=0
```

Use a randomly generated JWT secret of at least 32 characters. Never commit real credentials.

```bash
npm run migrate
npm run dev
```

### 3. Start the frontend

In a separate terminal:

```bash
cd frontend
npm ci
npm run dev
```

Open **http://localhost:5173**.

## Testing

```bash
cd backend
npm test
```

Additional API smoke tests cover authentication, account isolation, CRUD operations, concurrent shopping confirmations and recipe generation with mocked AI.

See [TESTING.md](TESTING.md) for detailed test results.

## Roadmap

- [ ] Automatic ingredient unit conversion
- [ ] Nutrition tracking and ingredient substitutions
- [ ] Purchase-to-pantry automation
- [ ] Expiry notifications
- [ ] Shared household pantry
- [ ] Automated CI/CD pipeline

## Author

**Rahul Vats**

[GitHub](https://github.com/RahulVts007)