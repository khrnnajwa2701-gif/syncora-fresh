import express, { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { handleDigiflazzWebhook, handleMeloWebhook } from '../services/fulfillment.service.js';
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

webhookRouter.post(
  '/digiflazz',
  rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false }),
  express.raw({ type: 'application/json', limit: '100kb' }),
  async (req, res) => {
    const accepted = await handleDigiflazzWebhook(req.body, req.get('X-Hub-Signature'), req.get('User-Agent'));
    res.sendStatus(accepted ? 200 : 401);
  },
);

webhookRouter.post(
  '/melo',
  rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false }),
  express.raw({ type: 'application/json', limit: '100kb' }),
  async (req, res) => {
    const accepted = await handleMeloWebhook(req.body, req.get('X-H2H-Signature'));
    res.sendStatus(accepted ? 200 : 401);
  },
);
