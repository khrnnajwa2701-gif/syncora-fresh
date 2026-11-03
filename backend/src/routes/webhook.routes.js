import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { handleNpayWebhook } from '../services/payment.service.js';

export const webhookRouter = Router();

webhookRouter.post(
  '/npay',
  rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: 'draft-8', legacyHeaders: false }),
  express.raw({ type: 'application/json', limit: '100kb' }),
  async (req, res) => {
    const accepted = await handleNpayWebhook(req.body, req.get('X-NPay-Signature'));
    res.sendStatus(accepted ? 200 : 401);
  },
);
