import 'dotenv/config';
import cors from 'cors';
import express, { type ErrorRequestHandler, type RequestHandler } from 'express';
import session from 'express-session';
import passport from 'passport';
import { configurePassport, createAuthRouter } from './auth.js';

export const app = express();
const port = Number(process.env.PORT ?? 8787);
const corsOrigin = process.env.CORS_ORIGIN ?? 'http://localhost:8000';
const nodeEnvironment = process.env.NODE_ENV ?? 'development';
const sessionSecret = process.env.SESSION_SECRET ?? (nodeEnvironment === 'production' ? '' : 'dev-only-change-me');

if (!sessionSecret) {
  throw new Error('SESSION_SECRET must be set when NODE_ENV=production');
}

app.disable('x-powered-by');
app.use(cors({ origin: corsOrigin, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(
  session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: nodeEnvironment === 'production',
    },
  }),
);
app.use(passport.initialize());
app.use(passport.session());

const oauthProviders = configurePassport();

const healthHandler: RequestHandler = (_req, res) => {
  res.json({
    ok: true,
    service: 'pd-auto-flow-api',
    version: '7.0.0',
    environment: nodeEnvironment,
    timestamp: new Date().toISOString(),
  });
};

app.get('/api/health', healthHandler);
app.get('/api/me', (req, res) => {
  res.json({ authenticated: req.isAuthenticated(), user: req.user ?? null });
});
app.get('/api/v1', (_req, res) => {
  res.json({
    name: 'PD Auto FLOW API',
    version: 'v1',
    endpoints: ['/api/health', '/api/me', '/auth/providers'],
  });
});

app.use('/auth', createAuthRouter(oauthProviders));

app.use((_req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: 'The requested API route does not exist.',
  });
});

const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  void _next;
  console.error(error);
  res.status(500).json({
    error: 'Internal Server Error',
    message: 'The server could not complete the request.',
  });
};

app.use(errorHandler);

if (process.env.NODE_ENV !== 'test') {
  app.listen(port, () => {
    console.log(`PD Auto FLOW API listening on http://localhost:${port}`);
  });
}
