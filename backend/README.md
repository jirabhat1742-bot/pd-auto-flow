# PD Auto FLOW Backend

Express + TypeScript foundation for future cloud APIs.

## Current endpoints

- `GET /api/health` — service health and version information
- `GET /api/v1` — API metadata and available endpoints

## Development

From the repository root:

```bash
cp .env.example .env
npm install
npm run dev
```

The API listens on `http://localhost:8787` by default.
