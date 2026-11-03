import jwt from 'jsonwebtoken';
import { settings } from '../config/settings.js';

export function signSessionToken(user) {
  return jwt.sign({ tv: user.tokenVersion }, settings.jwtSecret, {
    subject: user.id,
    algorithm: 'HS256',
    expiresIn: settings.jwtExpiresIn,
  });
}

export function verifySessionToken(token) {
  return jwt.verify(token, settings.jwtSecret, { algorithms: ['HS256'] });
}
