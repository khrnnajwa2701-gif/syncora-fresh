import { settings } from '../config/settings.js';
import * as authService from '../services/auth.service.js';
import * as passwordResetService from '../services/passwordReset.service.js';
import { signSessionToken } from '../utils/token.js';
import { changePasswordSchema, forgotPasswordSchema, loginSchema, registerSchema, resetPasswordSchema, updateProfileSchema } from '../validators/auth.validator.js';

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: settings.isProduction,
  path: '/',
};

function setSessionCookie(res, user) {
  res.cookie(settings.sessionCookieName, signSessionToken(user), {
    ...cookieOptions,
    maxAge: 24 * 60 * 60 * 1000,
  });
}

export async function register(req, res) {
  const user = await authService.registerBuyer(registerSchema.parse(req.body));
  setSessionCookie(res, user);
  res.status(201).json({ user: await authService.toSafeUser(user) });
}

export async function login(req, res) {
  const user = await authService.login(loginSchema.parse(req.body));
  setSessionCookie(res, user);
  res.json({ user: await authService.toSafeUser(user) });
}

export async function logout(req, res) {
  await authService.logout(req.user.id);
  res.clearCookie(settings.sessionCookieName, cookieOptions);
  res.json({ message: 'Berhasil logout' });
}

export async function me(req, res) {
  res.json({ user: await authService.toSafeUser(req.user) });
}

export async function updateProfile(req, res) {
  const user = await authService.updateProfile(req.user.id, updateProfileSchema.parse(req.body));
  res.json({ user: await authService.toSafeUser(user) });
}

export async function changePassword(req, res) {
  const user = await authService.changePassword(req.user, changePasswordSchema.parse(req.body));
  setSessionCookie(res, user);
  res.json({ message: 'Password berhasil diubah. Sesi di perangkat lain sudah keluar.' });
}

export async function forgotPassword(req, res) {
  const input = forgotPasswordSchema.parse(req.body);
  // Tidak ditunggu, supaya waktu jawaban tidak membocorkan apakah email terdaftar.
  passwordResetService.requestPasswordReset(input).catch((error) => {
    console.error('Gagal memproses reset password:', error.message);
  });
  res.json({ message: 'Kalau email terdaftar, link reset sudah dikirim. Cek kotak masuk dan folder spam.' });
}

export async function resetPassword(req, res) {
  await passwordResetService.resetPassword(resetPasswordSchema.parse(req.body));
  res.clearCookie(settings.sessionCookieName, cookieOptions);
  res.json({ message: 'Password berhasil diubah. Silakan masuk lagi.' });
}
