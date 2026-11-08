import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.js';
import * as wishlist from '../services/wishlist.service.js';

const productIdParamSchema = z.object({ productId: z.uuid('Produk tidak valid') });

export const wishlistRouter = Router();
wishlistRouter.use(authenticate);

wishlistRouter.get('/', async (req, res) => {
  res.json({ items: await wishlist.listWishlist(req.user) });
});

wishlistRouter.put('/:productId', async (req, res) => {
  const { productId } = productIdParamSchema.parse(req.params);
  const result = await wishlist.addToWishlist(req.user, productId);
  res.status(result.added ? 201 : 200).json(result);
});

wishlistRouter.delete('/:productId', async (req, res) => {
  const { productId } = productIdParamSchema.parse(req.params);
  res.json(await wishlist.removeFromWishlist(req.user, productId));
});
