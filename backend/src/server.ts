import 'dotenv/config';
import cors from 'cors';
import express, { type ErrorRequestHandler, type RequestHandler } from 'express';

const app = express();
const port = Number(process.env.PORT ?? 8787);
const corsOrigin = process.env.CORS_ORIGIN ?? 'http://localhost:8000';

app.disable('x-powered-by');
app.use(cors({ origin: corsOrigin }));
app.use(express.json({ limit: '1mb' }));

const healthHandler: RequestHandler = (_req, res) => {
  res.json({
    ok: true,
    service: 'pd-auto-flow-api',
    version: '7.0.0',
    environment: process.env.NODE_ENV ?? 'development',
    timestamp: new Date().toISOString(),
  });
};

app.get('/api/health', healthHandler);
app.get('/api/v1', (_req, res) => {
  res.json({
    name: 'PD Auto FLOW API',
    version: 'v1',
    endpoints: ['/api/health'],
  });
});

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

app.listen(port, () => {
  console.log(`PD Auto FLOW API listening on http://localhost:${port}`);
});
