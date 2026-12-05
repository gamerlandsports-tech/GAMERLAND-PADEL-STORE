import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { dbGet, getJwtSecret } from './db.js';

export interface AuthPayload {
  userId: number;
  role: 'customer' | 'admin';
  email: string;
}

export interface SafeUser {
  id: number;
  role: 'customer' | 'admin';
  email: string;
  emailVerified: boolean;
  firstName: string;
  lastName: string;
  phone: string;
  province: string;
  city: string;
  postalCode: string;
  street: string;
  streetNumber: string;
  floorApt: string;
  addressNotes: string;
  clubName: string;
  priceAdjustmentPercent: number;
  pricingLabel: string;
  createdAt: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthPayload;
    }
  }
}

export const SESSION_COOKIE_NAME = 'gl_session';

export async function signSessionToken(payload: AuthPayload): Promise<string> {
  const secret = await getJwtSecret();
  return jwt.sign(payload, secret, { expiresIn: '7d' });
}

export async function setSessionCookie(
  req: Request,
  res: Response,
  payload: AuthPayload
): Promise<void> {
  const token = await signSessionToken(payload);
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isHttps,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
}

export async function attachUser(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = req.cookies?.[SESSION_COOKIE_NAME];
  if (!token) {
    next();
    return;
  }
  try {
    const secret = await getJwtSecret();
    const decoded = jwt.verify(token, secret) as AuthPayload;
    const row = await dbGet<{ id: number; role: 'customer' | 'admin'; email: string }>(
      'SELECT id, role, email FROM users WHERE id = ?',
      [decoded.userId]
    );
    if (row) {
      req.user = { userId: Number(row.id), role: row.role, email: String(row.email) };
    }
  } catch {
    // Invalid or expired token -> treat as anonymous
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Debés iniciar sesión para realizar esta acción.' });
    return;
  }
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Autenticación requerida.' });
    return;
  }
  if (req.user.role !== 'admin') {
    res.status(403).json({ error: 'Acceso restringido a administradores.' });
    return;
  }
  next();
}

export function mapUserRow(row: Record<string, unknown>): SafeUser {
  return {
    id: Number(row.id),
    role: row.role as 'customer' | 'admin',
    email: String(row.email),
    emailVerified: Boolean(row.email_verified),
    firstName: String(row.first_name),
    lastName: String(row.last_name),
    phone: String(row.phone),
    province: String(row.province),
    city: String(row.city),
    postalCode: String(row.postal_code),
    street: String(row.street),
    streetNumber: String(row.street_number),
    floorApt: String(row.floor_apt ?? ''),
    addressNotes: String(row.address_notes ?? ''),
    clubName: String(row.club_name ?? ''),
    priceAdjustmentPercent: Number(row.price_adjustment_percent ?? 0),
    pricingLabel: String(row.pricing_label ?? ''),
    createdAt: String(row.created_at),
  };
}

export async function getUserPriceAdjustment(req: Request): Promise<number> {
  if (!req.user) return 0;
  const row = await dbGet<{ price_adjustment_percent: number }>(
    'SELECT price_adjustment_percent FROM users WHERE id = ?',
    [req.user.userId]
  );
  return Number(row?.price_adjustment_percent ?? 0);
}
