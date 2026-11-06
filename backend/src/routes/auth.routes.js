import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as authController from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/auth.js';

const limiterMessage = { message: 'Terlalu banyak percobaan. Coba lagi nanti.' };

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: limiterMessage,
});

export const accountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `account:${String(req.body?.email ?? '').trim().toLowerCase()}`,
  message: limiterMessage,
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: limiterMessage,
});

const passwordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: limiterMessage,
});

const forgotIpLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: limiterMessage,
});

const forgotEmailLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 3,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => `forgot:${String(req.body?.email ?? '').trim().toLowerCase()}`,
  message: limiterMessage,
});

export const authRouter = Router();

authRouter.post('/register', registerLimiter, authController.register);
authRouter.post('/login', loginLimiter, accountLimiter, authController.login);
authRouter.post('/logout', authenticate, authController.logout);
authRouter.get('/me', authenticate, authController.me);
authRouter.patch('/profile', authenticate, authController.updateProfile);
authRouter.post('/change-password', passwordLimiter, authenticate, authController.changePassword);
authRouter.post('/forgot-password', forgotIpLimiter, forgotEmailLimiter, authController.forgotPassword);
authRouter.post('/reset-password', passwordLimiter, authController.resetPassword);


