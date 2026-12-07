import request from 'supertest';
import { app } from '../src/server.js';

describe('OAuth API', () => {
  it('returns enabled OAuth providers', async () => {
    const response = await request(app).get('/auth/providers');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ google: false, facebook: false });
  });

  it('returns an unauthenticated session when no OAuth callback has completed', async () => {
    const response = await request(app).get('/api/me');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ authenticated: false, user: null });
  });

  it('returns API metadata including auth endpoints', async () => {
    const response = await request(app).get('/api/v1');

    expect(response.status).toBe(200);
    expect(response.body.endpoints).toEqual(
      expect.arrayContaining(['/api/me', '/auth/providers']),
    );
  });

  it('returns 404 for an unknown API route', async () => {
    const response = await request(app).get('/auth/not-a-provider');

    expect(response.status).toBe(404);
    expect(response.body.error).toBe('Not Found');
  });
});
