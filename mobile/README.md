# PD Auto FLOW Mobile

Expo + React Native login screen for iOS and Android.

## Run

```bash
npm install
cp .env.example .env
npm start
```

Set `EXPO_PUBLIC_API_URL` to the reachable URL of the Express API. A physical phone cannot use `localhost` to reach the computer running the API; use the computer's LAN IP or a secure development tunnel instead.

## OAuth callback

The app uses the `pdautoflow://oauth` deep link. The backend accepts this redirect target only when it starts with the `pdautoflow://` scheme or matches `FRONTEND_URL`.

Configure the provider credentials in the root `.env` and use these backend routes:

- Google: `GET /auth/google`
- Facebook: `GET /auth/facebook`

For production, use HTTPS, a persistent session store, and registered native app identifiers in the Google/Facebook developer consoles.
