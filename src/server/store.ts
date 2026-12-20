import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { PublicUser, UserRole } from '../shared/types';
import {
  INITIAL_BOOKINGS,
  INITIAL_MACHINES,
  INITIAL_REVIEWS,
  INITIAL_TRANSPORT_LOADS,
  INITIAL_VEHICLES,
  type PersistedStore,
  type StoredUser,
} from './seedData';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.join(DATA_DIR, 'agrisync-store.json');

// Session signing secret: reads from process.env.JWT_SECRET or generates ephemeral key in memory
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(32).toString('hex');

export function hashPassword(password: string, existingSalt?: string): { salt: string; hash: string } {
  const salt = existingSalt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

export function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export interface TokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  fullName: string;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/g, '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replaceAll('-', '+').replaceAll('_', '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

export function signJwt(user: Pick<StoredUser, 'id' | 'email' | 'role' | 'fullName'>): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    fullName: user.fullName,
    exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24, // 24 hours
  };
  const payloadEncoded = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${payloadEncoded}`)
    .digest();
  return `${header}.${payloadEncoded}.${base64UrlEncode(signature)}`;
}

export function verifyJwt(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, payloadEncoded, sigEncoded] = parts;
  const expectedSig = base64UrlEncode(
    crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${payloadEncoded}`).digest(),
  );
  const sigBuf = Buffer.from(sigEncoded);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(base64UrlDecode(payloadEncoded)) as TokenPayload;
    if (!parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function toPublicUser(user: StoredUser): PublicUser {
  const { passwordHash: _h, passwordSalt: _s, ...pub } = user;
  return pub;
}

function buildSeedUsers(): StoredUser[] {
  const demoPass = 'AgriDemo@123';
  const mk = (
    id: string,
    fullName: string,
    email: string,
    phone: string,
    role: UserRole,
    district: StoredUser['district'],
    village: string,
    lat: number,
    lng: number,
  ): StoredUser => {
    const { salt, hash } = hashPassword(demoPass);
    return {
      id,
      fullName,
      email,
      phone,
      role,
      district,
      village,
      lat,
      lng,
      passwordSalt: salt,
      passwordHash: hash,
      active: true,
      createdAt: '2026-11-01T08:00:00Z',
    };
  };

  return [
    mk('u-farmer-1', 'Srinivasulu N.', 'farmer@agrisync.in', '9848011223', 'FARMER', 'Guntur', 'Tenali', 16.2428, 80.64),
    mk('u-farmer-2', 'Padmavathi K.', 'padma@agrisync.in', '9848022334', 'FARMER', 'Guntur', 'Mangalagiri', 16.4307, 80.568),
    mk('u-farmer-3', 'Venkateswarlu M.', 'venkat@agrisync.in', '9848033445', 'FARMER', 'Palnadu', 'Narasaraopet', 16.2359, 80.049),
    mk('u-owner-gnt', 'Ramesh Babu', 'owner@agrisync.in', '9848044556', 'MACHINERY_OWNER', 'Guntur', 'Guntur', 16.3067, 80.4365),
    mk('u-owner-pln', 'Narasimha Reddy', 'narasimha@agrisync.in', '9848055667', 'MACHINERY_OWNER', 'Palnadu', 'Narasaraopet', 16.2359, 80.049),
    mk('u-owner-kak', 'Subba Rao', 'subbarao@agrisync.in', '9848066778', 'MACHINERY_OWNER', 'Kakinada', 'Samalkota', 17.0531, 82.1763),
    mk('u-veh-gnt', 'Kiran Transport', 'vehicle@agrisync.in', '9848077889', 'VEHICLE_OWNER', 'Guntur', 'Guntur', 16.3067, 80.4365),
  ];
}

function createInitialStore(): PersistedStore {
  return {
    adminClaimed: false,
    users: buildSeedUsers(),
    machines: INITIAL_MACHINES,
    vehicles: INITIAL_VEHICLES,
    bookings: INITIAL_BOOKINGS,
    transportLoads: INITIAL_TRANSPORT_LOADS,
    reviews: INITIAL_REVIEWS,
  };
}

let memoryStore: PersistedStore | null = null;

export function loadStore(): PersistedStore {
  if (memoryStore) return memoryStore;
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      memoryStore = JSON.parse(raw) as PersistedStore;
      return memoryStore;
    }
  } catch (err) {
    console.warn('Could not read existing store, re-seeding:', err);
  }
  memoryStore = createInitialStore();
  saveStore(memoryStore);
  return memoryStore;
}

export function saveStore(store: PersistedStore): void {
  memoryStore = store;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${STORE_PATH}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(tmp, STORE_PATH);
  } catch (err) {
    console.warn('Failed to persist store file:', err);
  }
}

export function isAdminConfigured(store: PersistedStore): boolean {
  if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0) {
    return true;
  }
  return store.adminClaimed || store.users.some((u) => u.role === 'ADMIN');
}
