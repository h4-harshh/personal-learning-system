import { updatePreferencesSchema, updateProfileSchema } from '@pls/shared-validation';
import { Router, type Router as ExpressRouter } from 'express';
import { userController } from '../controllers/user.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validate.js';

export const userRouter: ExpressRouter = Router();

userRouter.use(authenticate);

userRouter.get('/me', userController.getProfile);
userRouter.patch('/me', validateBody(updateProfileSchema), userController.updateProfile);

userRouter.get('/preferences', userController.getPreferences);
userRouter.patch(
  '/preferences',
  validateBody(updatePreferencesSchema),
  userController.updatePreferences,
);
