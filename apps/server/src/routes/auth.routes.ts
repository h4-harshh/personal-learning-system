import { loginSchema, refreshTokenSchema, registerSchema } from '@pls/shared-validation';
import { Router, type Router as ExpressRouter } from 'express';
import { authController } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { csrfProtection } from '../middleware/csrf.js';
import { authRateLimiter } from '../middleware/rate-limit.js';
import { validateBody } from '../middleware/validate.js';

export const authRouter: ExpressRouter = Router();

authRouter.post('/register', authRateLimiter, validateBody(registerSchema), authController.register);
authRouter.post('/login', authRateLimiter, validateBody(loginSchema), authController.login);
authRouter.post(
  '/refresh',
  authRateLimiter,
  csrfProtection,
  validateBody(refreshTokenSchema),
  authController.refresh,
);
authRouter.post(
  '/logout',
  csrfProtection,
  validateBody(refreshTokenSchema),
  authController.logout,
);
authRouter.get('/me', authenticate, authController.me);
