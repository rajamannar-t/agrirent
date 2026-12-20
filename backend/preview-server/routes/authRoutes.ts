import { Router } from 'express';
import crypto from 'node:crypto';
import { DISTRICT_OPTIONS, getDistrictCoordinates } from '../../../frontend/src/shared/locations';
import type { DistrictName, UserRole } from '../../../frontend/src/shared/types';
import { ENV } from '../config/env';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth';
import { rateLimitAuth } from '../middleware/rateLimit';
import {
  hashPassword,
  isAdminConfigured,
  loadStore,
  saveStore,
  signJwt,
  toPublicUser,
  verifyPassword,
} from '../store';

const router = Router();

function isDistrictName(value: unknown): value is DistrictName {
  return typeof value === 'string' && DISTRICT_OPTIONS.includes(value as DistrictName);
}

function timingSafeTextEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

router.get('/admin-status', (_req, res) => {
  const store = loadStore();
  res.json({
    adminConfigured: isAdminConfigured(store),
    envOverrideActive: ENV.ADMIN_PASSWORD.length > 0,
  });
});

router.post('/admin-claim', rateLimitAuth(10, 60_000), (req, res) => {
  const store = loadStore();
  if (isAdminConfigured(store)) {
    res.status(409).json({ error: 'Administrator access is already provisioned.' });
    return;
  }
  const { fullName, email, password } = req.body as {
    fullName?: string;
    email?: string;
    password?: string;
  };
  const cleanEmail = (email || 'admin@agrisync.in').trim().toLowerCase();
  const cleanName = (fullName || 'AgriSync Admin').trim();
  if (!password || password.length < 8) {
    res.status(400).json({ error: 'Admin password must be at least 8 characters.' });
    return;
  }
  if (store.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const { salt, hash } = hashPassword(password);
  const adminUser = {
    id: `u-admin-${Date.now()}`,
    fullName: cleanName,
    email: cleanEmail,
    phone: '9848000001',
    role: 'ADMIN' as const,
    district: 'Guntur' as const,
    village: 'Guntur HQ',
    lat: 16.3067,
    lng: 80.4365,
    passwordSalt: salt,
    passwordHash: hash,
    active: true,
    createdAt: new Date().toISOString(),
  };
  store.adminClaimed = true;
  store.users.push(adminUser);
  saveStore(store);
  res.status(201).json({ token: signJwt(adminUser), user: toPublicUser(adminUser) });
});

router.post('/register', rateLimitAuth(15, 60_000), (req, res) => {
  const store = loadStore();
  const { fullName, email, phone, password, role, district, village } = req.body as {
    fullName?: string;
    email?: string;
    phone?: string;
    password?: string;
    role?: string;
    district?: string;
    village?: string;
  };

  if (!fullName?.trim() || !email?.trim() || !password || !role) {
    res.status(400).json({ error: 'Full name, email, password, and role are required.' });
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  if (role === 'ADMIN' || !['FARMER', 'MACHINERY_OWNER', 'VEHICLE_OWNER'].includes(role)) {
    res.status(400).json({ error: 'Admin accounts cannot be created via public signup.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Password must be at least 8 characters.' });
    return;
  }
  const cleanEmail = email.trim().toLowerCase();
  if (store.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const chosenDistrict: DistrictName = isDistrictName(district) ? district : 'Guntur';
  const coords = getDistrictCoordinates(chosenDistrict);
  const { salt, hash } = hashPassword(password);

  const newUser = {
    id: `u-${Date.now()}`,
    fullName: fullName.trim(),
    email: cleanEmail,
    phone: (phone || '').trim(),
    role: role as UserRole,
    district: chosenDistrict,
    village: (village || chosenDistrict).trim(),
    lat: coords.lat,
    lng: coords.lng,
    passwordSalt: salt,
    passwordHash: hash,
    active: true,
    createdAt: new Date().toISOString(),
  };
  store.users.push(newUser);
  saveStore(store);

  res.status(201).json({ token: signJwt(newUser), user: toPublicUser(newUser) });
});

router.post('/login', rateLimitAuth(25, 60_000), (req, res) => {
  const store = loadStore();
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email?.trim() || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }
  const cleanEmail = email.trim().toLowerCase();

  if (ENV.ADMIN_PASSWORD && (cleanEmail === 'admin@agrisync.in' || cleanEmail === 'admin')) {
    if (!timingSafeTextEqual(password, ENV.ADMIN_PASSWORD)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    let admin = store.users.find((u) => u.role === 'ADMIN');
    if (!admin) {
      const { salt, hash } = hashPassword(ENV.ADMIN_PASSWORD);
      admin = {
        id: 'u-admin-env',
        fullName: 'AgriSync Admin',
        email: 'admin@agrisync.in',
        phone: '9848000001',
        role: 'ADMIN',
        district: 'Guntur',
        village: 'Guntur HQ',
        lat: 16.3067,
        lng: 80.4365,
        passwordSalt: salt,
        passwordHash: hash,
        active: true,
        createdAt: new Date().toISOString(),
      };
      store.users.push(admin);
      saveStore(store);
    }
    res.json({ token: signJwt(admin), user: toPublicUser(admin) });
    return;
  }

  const user = store.users.find((u) => u.email.toLowerCase() === cleanEmail);
  if (!user || !verifyPassword(password, user.passwordSalt, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (!user.active) {
    res.status(403).json({ error: 'This account has been deactivated by an administrator.' });
    return;
  }
  res.json({ token: signJwt(user), user: toPublicUser(user) });
});

router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const store = loadStore();
  const user = store.users.find((u) => u.id === req.user?.sub);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ user: toPublicUser(user) });
});

export const authRoutes = router;
