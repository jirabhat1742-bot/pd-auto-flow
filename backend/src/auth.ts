import passport from 'passport';
import { Strategy as FacebookStrategy, type Profile as FacebookProfile } from 'passport-facebook';
import { Strategy as GoogleStrategy, type Profile as GoogleProfile } from 'passport-google-oauth20';
import { Router, type RequestHandler } from 'express';

declare module 'express-session' {
  interface SessionData {
    oauthReturnTo?: string;
  }
}

export interface OAuthUser {
  id: string;
  provider: 'google' | 'facebook';
  displayName: string;
  email?: string;
  avatar?: string;
}

function toUser(provider: OAuthUser['provider'], profile: GoogleProfile | FacebookProfile): OAuthUser {
  const email = profile.emails?.[0]?.value;
  const avatar = profile.photos?.[0]?.value;

  return {
    id: `${provider}:${profile.id}`,
    provider,
    displayName: profile.displayName || profile.username || profile.id,
    ...(email ? { email } : {}),
    ...(avatar ? { avatar } : {}),
  };
}

export function configurePassport(): { google: boolean; facebook: boolean } {
  const googleReady = Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_CALLBACK_URL,
  );
  const facebookReady = Boolean(
    process.env.FACEBOOK_APP_ID &&
      process.env.FACEBOOK_APP_SECRET &&
      process.env.FACEBOOK_CALLBACK_URL,
  );

  if (googleReady) {
    passport.use(
      'google',
      new GoogleStrategy(
        {
          clientID: process.env.GOOGLE_CLIENT_ID as string,
          clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
          callbackURL: process.env.GOOGLE_CALLBACK_URL as string,
        },
        (_accessToken, _refreshToken, profile, done) => {
          done(null, toUser('google', profile));
        },
      ),
    );
  }

  if (facebookReady) {
    passport.use(
      'facebook',
      new FacebookStrategy(
        {
          clientID: process.env.FACEBOOK_APP_ID as string,
          clientSecret: process.env.FACEBOOK_APP_SECRET as string,
          callbackURL: process.env.FACEBOOK_CALLBACK_URL as string,
          profileFields: ['id', 'displayName', 'email', 'photos'],
        },
        (_accessToken, _refreshToken, profile, done) => {
          done(null, toUser('facebook', profile));
        },
      ),
    );
  }

  passport.serializeUser((user, done) => done(null, user as OAuthUser));
  passport.deserializeUser<OAuthUser>((user, done) => done(null, user));

  return { google: googleReady, facebook: facebookReady };
}

function oauthFailure(provider: string, frontendUrl: string): string {
  return `${frontendUrl}/login?error=${encodeURIComponent(`${provider}_oauth_failed`)}`;
}

function safeReturnTo(candidate: unknown, frontendUrl: string): string {
  if (typeof candidate !== 'string') return frontendUrl;
  if (candidate.startsWith('pdautoflow://')) return candidate;

  try {
    const expected = new URL(frontendUrl);
    const requested = new URL(candidate);
    if (requested.origin === expected.origin) return candidate;
  } catch {
    return frontendUrl;
  }

  return frontendUrl;
}

const rememberReturnTo: RequestHandler = (req, _res, next) => {
  req.session.oauthReturnTo = safeReturnTo(req.query.returnTo, process.env.FRONTEND_URL ?? 'http://localhost:8000');
  next();
};

const finishOAuth: RequestHandler = (req, res) => {
  const returnTo = req.session.oauthReturnTo ?? process.env.FRONTEND_URL ?? 'http://localhost:8000';
  delete req.session.oauthReturnTo;
  const separator = returnTo.includes('?') ? '&' : '?';
  res.redirect(`${returnTo}${separator}authenticated=1`);
};

export function createAuthRouter(providers: { google: boolean; facebook: boolean }): Router {
  const router = Router();
  const frontendUrl = process.env.FRONTEND_URL ?? 'http://localhost:8000';

  const requireGoogle: RequestHandler = passport.authenticate('google', {
    scope: ['profile', 'email'],
  });
  const requireFacebook: RequestHandler = passport.authenticate('facebook', {
    scope: ['email'],
  });

  if (providers.google) {
    router.get('/google', rememberReturnTo, requireGoogle);
    router.get(
      '/google/callback',
      passport.authenticate('google', {
        failureRedirect: oauthFailure('google', frontendUrl),
      }),
      finishOAuth,
    );
  }

  if (providers.facebook) {
    router.get('/facebook', rememberReturnTo, requireFacebook);
    router.get(
      '/facebook/callback',
      passport.authenticate('facebook', {
        failureRedirect: oauthFailure('facebook', frontendUrl),
      }),
      finishOAuth,
    );
  }

  router.get('/providers', (_req, res) => {
    res.json({ google: providers.google, facebook: providers.facebook });
  });

  router.post('/logout', (req, res, next) => {
    req.logout((error) => {
      if (error) return next(error);
      req.session.destroy((sessionError) => {
        if (sessionError) return next(sessionError);
        res.clearCookie('connect.sid');
        res.status(204).send();
      });
    });
  });

  return router;
}
