# PD Auto FLOW Backend

Express + TypeScript foundation for future cloud APIs.

## Current endpoints

- `GET /api/health` — service health and version information
- `GET /api/me` — current session user
- `GET /api/v1` — API metadata and available endpoints
- `GET /auth/providers` — enabled OAuth providers
- `GET /auth/google` — start Google OAuth (when configured)
- `GET /auth/facebook` — start Facebook OAuth (when configured)
- `POST /auth/logout` — destroy the current session

## Development

From the repository root:

```bash
cp .env.example .env
npm install
npm run dev
```

The API listens on `http://localhost:8787` by default.

## OAuth setup

Copy `.env.example` to `.env`, then fill in the Google and/or Facebook credentials. Register these exact local callback URLs in each provider console:

- Google: `http://localhost:8787/auth/google/callback`
- Facebook: `http://localhost:8787/auth/facebook/callback`

The scaffold uses Passport sessions and an in-memory session store for development only. Use a persistent session store such as Redis or a database before deploying to production, and set a long random `SESSION_SECRET`.
