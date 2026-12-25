import { API_ROUTES, APP_CONFIG } from '@pls/config';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { RefreshSessionModel } from './models/refresh-session.model.js';
import { UserModel } from './models/user.model.js';
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from './test/db-helper.js';
import { hashRefreshToken } from './utils/auth-tokens.js';

describe('Auth and User APIs', () => {
  const app = createApp();

  const validUser = {
    name: 'Alice Learner',
    email: 'Alice@Example.com',
    password: 'Password123',
    timezone: 'Asia/Kolkata',
  };

  beforeAll(async () => {
    await startTestDatabase();
  }, 60_000);

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  describe('Registration', () => {
    it('registers a new user, normalizes email, hashes password, and returns session', async () => {
      const response = await request(app).post(API_ROUTES.auth.register).send(validUser);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.user.email).toBe('alice@example.com');
      expect(response.body.data.user.name).toBe('Alice Learner');
      expect(response.body.data.user.passwordHash).toBeUndefined();
      expect(response.body.data.user.preferences).toEqual({
        timezone: 'Asia/Kolkata',
        theme: 'system',
        revisionIntervals: [1, 3, 7, 15, 30],
        dailySummaryEnabled: false,
        dailySummaryTime: '09:00',
        notificationsEnabled: true,
      });
      expect(typeof response.body.data.accessToken).toBe('string');
      expect(response.body.data.refreshToken).toBeUndefined();

      const setCookie = response.headers['set-cookie'];
      expect(Array.isArray(setCookie)).toBe(true);
      expect(setCookie?.[0]).toContain(`${APP_CONFIG.auth.refreshCookieName}=`);
      expect(setCookie?.[0]).toContain('HttpOnly');

      const dbUser = await UserModel.findOne({ email: 'alice@example.com' })
        .select('+passwordHash')
        .exec();
      expect(dbUser).not.toBeNull();
      expect(dbUser?.passwordHash).not.toBe(validUser.password);
    });

    it('returns refreshToken in body for mobile clients without setting cookie', async () => {
      const response = await request(app)
        .post(API_ROUTES.auth.register)
        .set('x-client-platform', 'mobile')
        .send(validUser);

      expect(response.status).toBe(201);
      expect(typeof response.body.data.refreshToken).toBe('string');
      expect(response.headers['set-cookie']).toBeUndefined();
    });

    it('rejects duplicate email registration', async () => {
      await request(app).post(API_ROUTES.auth.register).send(validUser);
      const duplicate = await request(app)
        .post(API_ROUTES.auth.register)
        .send({ ...validUser, email: 'alice@example.com' });

      expect(duplicate.status).toBe(409);
      expect(duplicate.body.success).toBe(false);
      expect(duplicate.body.error.code).toBe('EMAIL_ALREADY_EXISTS');
    });

    it('rejects invalid email', async () => {
      const response = await request(app)
        .post(API_ROUTES.auth.register)
        .send({ ...validUser, email: 'not-an-email' });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('rejects weak password', async () => {
      const response = await request(app)
        .post(API_ROUTES.auth.register)
        .send({ ...validUser, password: 'weak' });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });

    it('rejects missing required fields', async () => {
      const response = await request(app).post(API_ROUTES.auth.register).send({ email: 'a@b.com' });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    });
  });

  describe('Login', () => {
    beforeEach(async () => {
      await request(app).post(API_ROUTES.auth.register).send(validUser);
    });

    it('logs in with valid credentials for web without exposing refreshToken in body', async () => {
      const response = await request(app).post(API_ROUTES.auth.login).send({
        email: 'alice@example.com',
        password: validUser.password,
      });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.user.email).toBe('alice@example.com');
      expect(typeof response.body.data.accessToken).toBe('string');
      expect(response.body.data.refreshToken).toBeUndefined();

      const setCookie = response.headers['set-cookie'];
      expect(Array.isArray(setCookie)).toBe(true);
      expect(setCookie?.[0]).toContain(`${APP_CONFIG.auth.refreshCookieName}=`);
      expect(setCookie?.[0]).toContain('HttpOnly');
    });

    it('logs in for mobile with refreshToken in body and no Set-Cookie header', async () => {
      const response = await request(app)
        .post(API_ROUTES.auth.login)
        .set('x-client-platform', 'mobile')
        .send({
          email: 'alice@example.com',
          password: validUser.password,
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(typeof response.body.data.accessToken).toBe('string');
      expect(typeof response.body.data.refreshToken).toBe('string');
      expect(response.headers['set-cookie']).toBeUndefined();
    });

    it('rejects incorrect password', async () => {
      const response = await request(app).post(API_ROUTES.auth.login).send({
        email: 'alice@example.com',
        password: 'WrongPassword123',
      });

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('rejects unknown email', async () => {
      const response = await request(app).post(API_ROUTES.auth.login).send({
        email: 'unknown@example.com',
        password: validUser.password,
      });

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('INVALID_CREDENTIALS');
    });
  });

  describe('Authentication Middleware', () => {
    let accessToken = '';
    let userId = '';

    beforeEach(async () => {
      const reg = await request(app).post(API_ROUTES.auth.register).send(validUser);
      accessToken = reg.body.data.accessToken;
      userId = reg.body.data.user.id;
    });

    it('rejects protected route without token', async () => {
      const response = await request(app).get(API_ROUTES.auth.me);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHORIZED');
    });

    it('allows protected route with valid token', async () => {
      const response = await request(app)
        .get(API_ROUTES.auth.me)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(response.status).toBe(200);
      expect(response.body.data.email).toBe('alice@example.com');
    });

    it('rejects expired access token', async () => {
      const expiredToken = jwt.sign({ sub: userId, email: 'alice@example.com' }, env.JWT_ACCESS_SECRET, {
        expiresIn: -10,
      });

      const response = await request(app)
        .get(API_ROUTES.auth.me)
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('TOKEN_EXPIRED');
    });

    it('rejects invalid access token', async () => {
      const response = await request(app)
        .get(API_ROUTES.auth.me)
        .set('Authorization', 'Bearer not.a.valid.jwt');

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('INVALID_TOKEN');
    });

    it('rejects inactive user account', async () => {
      await UserModel.findByIdAndUpdate(userId, { isActive: false }).exec();

      const response = await request(app)
        .get(API_ROUTES.auth.me)
        .set('Authorization', `Bearer ${accessToken}`);

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('ACCOUNT_INACTIVE');
    });
  });

  describe('Refresh Token Rotation & Logout', () => {
    it('rotates refresh token on mobile token-based refresh and detects reuse', async () => {
      const reg = await request(app)
        .post(API_ROUTES.auth.register)
        .set('x-client-platform', 'mobile')
        .send(validUser);

      const firstRefreshToken = reg.body.data.refreshToken as string;

      const refreshRes = await request(app)
        .post(API_ROUTES.auth.refresh)
        .set('x-client-platform', 'mobile')
        .send({ refreshToken: firstRefreshToken });

      expect(refreshRes.status).toBe(200);
      expect(typeof refreshRes.body.data.accessToken).toBe('string');
      expect(refreshRes.headers['set-cookie']).toBeUndefined();
      const secondRefreshToken = refreshRes.body.data.refreshToken as string;
      expect(secondRefreshToken).toBeDefined();
      expect(secondRefreshToken).not.toBe(firstRefreshToken);

      // Reusing the revoked first refresh token must fail and revoke all sessions
      const reuseRes = await request(app)
        .post(API_ROUTES.auth.refresh)
        .set('x-client-platform', 'mobile')
        .send({ refreshToken: firstRefreshToken });

      expect(reuseRes.status).toBe(401);
      expect(reuseRes.body.error.code).toBe('REFRESH_TOKEN_REUSED');

      // The second refresh token should also now be revoked
      const secondAfterReuse = await request(app)
        .post(API_ROUTES.auth.refresh)
        .set('x-client-platform', 'mobile')
        .send({ refreshToken: secondRefreshToken });

      expect(secondAfterReuse.status).toBe(401);
    });

    it('supports cookie-based refresh with CSRF origin protection', async () => {
      const agent = request.agent(app);
      await agent.post(API_ROUTES.auth.register).send(validUser);

      // Missing Origin / X-Requested-With should be blocked by CSRF middleware
      const blocked = await agent.post(API_ROUTES.auth.refresh);
      expect(blocked.status).toBe(403);
      expect(blocked.body.error.code).toBe('CSRF_FORBIDDEN');

      // Including refreshToken in body must not bypass CSRF validation for cookie requests
      const blockedWithBody = await agent
        .post(API_ROUTES.auth.refresh)
        .send({ refreshToken: 'spoofed-body-token' });
      expect(blockedWithBody.status).toBe(403);
      expect(blockedWithBody.body.error.code).toBe('CSRF_FORBIDDEN');

      // Valid Origin passes, rotates cookie, and omits refreshToken from body
      const allowed = await agent
        .post(API_ROUTES.auth.refresh)
        .set('Origin', 'http://localhost:5173');
      expect(allowed.status).toBe(200);
      expect(typeof allowed.body.data.accessToken).toBe('string');
      expect(allowed.body.data.refreshToken).toBeUndefined();
      const setCookie = allowed.headers['set-cookie'];
      expect(Array.isArray(setCookie)).toBe(true);
      expect(setCookie?.[0]).toContain(`${APP_CONFIG.auth.refreshCookieName}=`);
      expect(setCookie?.[0]).toContain('HttpOnly');
    });

    it('rejects body-only refresh token for web clients', async () => {
      const reg = await request(app)
        .post(API_ROUTES.auth.register)
        .set('x-client-platform', 'mobile')
        .send(validUser);

      const refreshToken = reg.body.data.refreshToken as string;

      const response = await request(app)
        .post(API_ROUTES.auth.refresh)
        .send({ refreshToken });

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('REFRESH_TOKEN_MISSING');
    });

    it('rejects cookie-only refresh token for mobile clients', async () => {
      const agent = request.agent(app);
      await agent.post(API_ROUTES.auth.register).send(validUser);

      const response = await agent
        .post(API_ROUTES.auth.refresh)
        .set('x-client-platform', 'mobile')
        .set('Origin', 'http://localhost:5173');

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('REFRESH_TOKEN_MISSING');
    });

    it('rejects expired refresh token', async () => {
      const reg = await request(app)
        .post(API_ROUTES.auth.register)
        .set('x-client-platform', 'mobile')
        .send(validUser);

      const refreshToken = reg.body.data.refreshToken as string;
      await RefreshSessionModel.findOneAndUpdate(
        { tokenHash: hashRefreshToken(refreshToken) },
        { expiresAt: new Date(Date.now() - 60_000) },
      ).exec();

      const response = await request(app)
        .post(API_ROUTES.auth.refresh)
        .set('x-client-platform', 'mobile')
        .send({ refreshToken });

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('REFRESH_TOKEN_EXPIRED');
    });

    it('revokes session on mobile logout without sending cookie-clearing header', async () => {
      const reg = await request(app)
        .post(API_ROUTES.auth.register)
        .set('x-client-platform', 'mobile')
        .send(validUser);

      const refreshToken = reg.body.data.refreshToken as string;

      const logoutRes = await request(app)
        .post(API_ROUTES.auth.logout)
        .set('x-client-platform', 'mobile')
        .send({ refreshToken });

      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.data.loggedOut).toBe(true);
      expect(logoutRes.headers['set-cookie']).toBeUndefined();

      const refreshAfterLogout = await request(app)
        .post(API_ROUTES.auth.refresh)
        .set('x-client-platform', 'mobile')
        .send({ refreshToken });

      expect(refreshAfterLogout.status).toBe(401);
    });

    it('clears refresh cookie and revokes session on web logout', async () => {
      const agent = request.agent(app);
      await agent.post(API_ROUTES.auth.register).send(validUser);

      const logoutRes = await agent
        .post(API_ROUTES.auth.logout)
        .set('Origin', 'http://localhost:5173');

      expect(logoutRes.status).toBe(200);
      expect(logoutRes.body.data.loggedOut).toBe(true);
      const setCookie = logoutRes.headers['set-cookie'];
      expect(Array.isArray(setCookie)).toBe(true);
      expect(setCookie?.[0]).toContain(`${APP_CONFIG.auth.refreshCookieName}=;`);

      const refreshAfterLogout = await agent
        .post(API_ROUTES.auth.refresh)
        .set('Origin', 'http://localhost:5173');

      expect(refreshAfterLogout.status).toBe(401);
      expect(refreshAfterLogout.body.error.code).toBe('REFRESH_TOKEN_MISSING');
    });
  });

  describe('User Profile & Preferences', () => {
    let accessToken = '';

    beforeEach(async () => {
      const reg = await request(app).post(API_ROUTES.auth.register).send(validUser);
      accessToken = reg.body.data.accessToken;
    });

    it('gets and updates current user profile', async () => {
      const getRes = await request(app)
        .get(API_ROUTES.users.me)
        .set('Authorization', `Bearer ${accessToken}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body.data.name).toBe('Alice Learner');

      const patchRes = await request(app)
        .patch(API_ROUTES.users.me)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Alice Updated' });
      expect(patchRes.status).toBe(200);
      expect(patchRes.body.data.name).toBe('Alice Updated');
    });

    it('gets and updates user preferences', async () => {
      const getRes = await request(app)
        .get(API_ROUTES.users.preferences)
        .set('Authorization', `Bearer ${accessToken}`);
      expect(getRes.status).toBe(200);
      expect(getRes.body.data.theme).toBe('system');
      expect(getRes.body.data.revisionIntervals).toEqual([1, 3, 7, 15, 30]);

      const patchRes = await request(app)
        .patch(API_ROUTES.users.preferences)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({
          theme: 'dark',
          revisionIntervals: [1, 2, 5, 10],
          dailySummaryEnabled: true,
          dailySummaryTime: '20:30',
        });

      expect(patchRes.status).toBe(200);
      expect(patchRes.body.data).toEqual({
        timezone: 'Asia/Kolkata',
        theme: 'dark',
        revisionIntervals: [1, 2, 5, 10],
        dailySummaryEnabled: true,
        dailySummaryTime: '20:30',
        notificationsEnabled: true,
      });
    });

    it('rejects unauthorized field modifications', async () => {
      const profileRes = await request(app)
        .patch(API_ROUTES.users.me)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ name: 'Hacker', isActive: false, email: 'hacked@example.com' });

      expect(profileRes.status).toBe(400);
      expect(profileRes.body.error.code).toBe('VALIDATION_ERROR');

      const prefRes = await request(app)
        .patch(API_ROUTES.users.preferences)
        .set('Authorization', `Bearer ${accessToken}`)
        .send({ theme: 'dark', role: 'admin' });

      expect(prefRes.status).toBe(400);
      expect(prefRes.body.error.code).toBe('VALIDATION_ERROR');
    });
  });
});
