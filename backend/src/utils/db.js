import { AppError } from './AppError.js';

export function mapPrismaError(error, { conflict, notFound, inUse }) {
  if (error.code === 'P2002' && conflict) return new AppError(409, conflict);
  if (error.code === 'P2025' && notFound) return new AppError(404, notFound);
  if (error.code === 'P2003' && inUse) return new AppError(409, inUse);
  return error;
}

export function slugify(text) {
  return text.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}
