import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { dbGet, dbRun } from '../db.js';
import {
  clearSessionCookie,
  mapUserRow,
  requireAuth,
  setSessionCookie,
} from '../auth.js';

export const authRouter = Router();

const registerSchema = z
  .object({
    email: z.string().trim().email('Ingresá un correo electrónico válido').toLowerCase(),
    password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres'),
    confirmPassword: z.string(),
    firstName: z.string().trim().optional().default(''),
    lastName: z.string().trim().optional().default(''),
    phone: z.string().trim().optional().default(''),
    province: z.string().trim().optional().default(''),
    city: z.string().trim().optional().default(''),
    postalCode: z.string().trim().optional().default(''),
    street: z.string().trim().optional().default(''),
    streetNumber: z.string().trim().optional().default(''),
    floorApt: z.string().trim().optional().default(''),
    addressNotes: z.string().trim().optional().default(''),
    clubName: z.string().trim().optional().default(''),
    acceptedTerms: z.literal(true, {
      errorMap: () => ({ message: 'Debés aceptar los términos y la política de privacidad' }),
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Las contraseñas no coinciden',
    path: ['confirmPassword'],
  });

const profileUpdateSchema = z.object({
  email: z.string().trim().email('Ingresá un correo electrónico válido').toLowerCase().optional(),
  firstName: z.string().trim().min(2, 'Ingresá tu nombre'),
  lastName: z.string().trim().min(2, 'Ingresá tu apellido'),
  phone: z.string().trim().min(6, 'Ingresá un celular válido'),
  province: z.string().trim().min(2, 'Ingresá tu provincia'),
  city: z.string().trim().min(2, 'Ingresá tu localidad'),
  postalCode: z.string().trim().min(3, 'Ingresá el código postal'),
  street: z.string().trim().min(2, 'Ingresá la calle'),
  streetNumber: z.string().trim().min(1, 'Ingresá el número'),
  floorApt: z.string().trim().optional().default(''),
  addressNotes: z.string().trim().optional().default(''),
  clubName: z.string().trim().optional().default(''),
});

authRouter.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? 'Datos inválidos',
      issues: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const d = parsed.data;
  const existing = await dbGet('SELECT id FROM users WHERE email = ?', [d.email]);
  if (existing) {
    res.status(409).json({ error: 'Ya existe una cuenta registrada con ese correo electrónico.' });
    return;
  }

  const passwordHash = bcrypt.hashSync(d.password, 10);
  const verificationToken = crypto.randomBytes(24).toString('hex');

  const result = await dbRun(
    `INSERT INTO users (
      role, email, password_hash, email_verified, verification_token,
      first_name, last_name, phone, province, city, postal_code,
      street, street_number, floor_apt, address_notes, club_name, accepted_terms
    ) VALUES (
      'customer', ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1
    )`,
    [
      d.email,
      passwordHash,
      verificationToken,
      d.firstName,
      d.lastName,
      d.phone,
      d.province,
      d.city,
      d.postalCode,
      d.street,
      d.streetNumber,
      d.floorApt,
      d.addressNotes,
      d.clubName,
    ]
  );

  const userId = result.lastInsertRowid;
  const userRow = (await dbGet('SELECT * FROM users WHERE id = ?', [userId]))!;

  await setSessionCookie(req, res, { userId, role: 'customer', email: d.email });
  res.status(201).json({
    user: mapUserRow(userRow),
    verificationToken,
    message: 'Cuenta creada con éxito. Te enviamos un enlace de confirmación por correo.',
  });
});

authRouter.post('/login', async (req, res) => {
  const schema = z.object({
    email: z.string().trim().email('Correo inválido').toLowerCase(),
    password: z.string().min(1, 'Ingresá tu contraseña'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Credenciales inválidas' });
    return;
  }

  const row = await dbGet('SELECT * FROM users WHERE email = ?', [parsed.data.email]);

  if (!row || !bcrypt.compareSync(parsed.data.password, String(row.password_hash))) {
    res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    return;
  }

  const user = mapUserRow(row);
  await setSessionCookie(req, res, { userId: user.id, role: user.role, email: user.email });
  res.json({ user });
});

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get('/me', async (req, res) => {
  if (!req.user) {
    res.json({ user: null });
    return;
  }
  const row = await dbGet('SELECT * FROM users WHERE id = ?', [req.user.userId]);
  res.json({ user: row ? mapUserRow(row) : null });
});

authRouter.put('/profile', requireAuth, async (req, res) => {
  const parsed = profileUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message ?? 'Datos inválidos',
      issues: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const d = parsed.data;
  const nextEmail = d.email || req.user!.email;

  if (nextEmail !== req.user!.email) {
    const conflict = await dbGet('SELECT id FROM users WHERE email = ? AND id != ?', [
      nextEmail,
      req.user!.userId,
    ]);
    if (conflict) {
      res.status(409).json({ error: 'Ese correo electrónico ya está en uso por otra cuenta.' });
      return;
    }
  }

  await dbRun(
    `UPDATE users SET
      email = ?, first_name = ?, last_name = ?, phone = ?, province = ?, city = ?,
      postal_code = ?, street = ?, street_number = ?, floor_apt = ?,
      address_notes = ?, club_name = ?, updated_at = datetime('now')
    WHERE id = ?`,
    [
      nextEmail,
      d.firstName,
      d.lastName,
      d.phone,
      d.province,
      d.city,
      d.postalCode,
      d.street,
      d.streetNumber,
      d.floorApt,
      d.addressNotes,
      d.clubName,
      req.user!.userId,
    ]
  );

  const row = (await dbGet('SELECT * FROM users WHERE id = ?', [req.user!.userId]))!;
  const updatedUser = mapUserRow(row);
  if (nextEmail !== req.user!.email) {
    await setSessionCookie(req, res, {
      userId: updatedUser.id,
      role: updatedUser.role,
      email: updatedUser.email,
    });
  }
  res.json({ user: updatedUser, message: 'Perfil actualizado correctamente.' });
});

authRouter.post('/verify-email', async (req, res) => {
  const token = String(req.body?.token ?? '').trim();
  if (!token) {
    res.status(400).json({ error: 'Token de confirmación requerido.' });
    return;
  }
  const row = await dbGet<{ id: number }>('SELECT id FROM users WHERE verification_token = ?', [
    token,
  ]);
  if (!row) {
    res.status(400).json({ error: 'El enlace de confirmación es inválido o ya fue utilizado.' });
    return;
  }
  await dbRun(
    "UPDATE users SET email_verified = 1, verification_token = NULL, updated_at = datetime('now') WHERE id = ?",
    [row.id]
  );

  res.json({ ok: true, message: 'Correo electrónico confirmado correctamente.' });
});

authRouter.post('/forgot-password', async (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  if (!email) {
    res.status(400).json({ error: 'Ingresá tu correo electrónico.' });
    return;
  }

  const user = await dbGet<{ id: number }>('SELECT id FROM users WHERE email = ?', [email]);
  if (!user) {
    res.json({
      ok: true,
      message: 'Si el correo existe en nuestro sistema, recibirás instrucciones para restablecer tu contraseña.',
    });
    return;
  }

  const resetToken = crypto.randomBytes(20).toString('hex');
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  await dbRun('UPDATE users SET reset_token = ?, reset_token_expires = ? WHERE id = ?', [
    resetToken,
    expiresAt,
    user.id,
  ]);

  res.json({
    ok: true,
    resetToken,
    message: 'Generamos tu enlace de recuperación de contraseña (válido por 1 hora).',
  });
});

authRouter.post('/reset-password', async (req, res) => {
  const schema = z
    .object({
      token: z.string().trim().min(10, 'Token inválido'),
      password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres'),
      confirmPassword: z.string(),
    })
    .refine((d) => d.password === d.confirmPassword, {
      message: 'Las contraseñas no coinciden',
      path: ['confirmPassword'],
    });

  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Datos inválidos' });
    return;
  }

  const user = await dbGet<{ id: number; reset_token_expires: string }>(
    'SELECT id, reset_token_expires FROM users WHERE reset_token = ?',
    [parsed.data.token]
  );

  if (!user || new Date(user.reset_token_expires).getTime() < Date.now()) {
    res.status(400).json({ error: 'El token de recuperación es inválido o expiró.' });
    return;
  }

  const hash = bcrypt.hashSync(parsed.data.password, 10);
  await dbRun(
    "UPDATE users SET password_hash = ?, reset_token = NULL, reset_token_expires = NULL, updated_at = datetime('now') WHERE id = ?",
    [hash, user.id]
  );

  res.json({ ok: true, message: 'Contraseña restablecida con éxito. Ya podés iniciar sesión.' });
});
