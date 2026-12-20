import crypto from 'node:crypto';

export const ENV = {
  PORT: Number(process.env.PORT) || 3000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  IS_PROD: process.env.NODE_ENV === 'production',
  JWT_SECRET: process.env.JWT_SECRET?.trim() || crypto.randomBytes(32).toString('hex'),
  ORS_API_KEY: process.env.OPENROUTESERVICE_API_KEY?.trim() || '',
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD?.trim() || '',
  MAX_SEARCH_RADIUS_KM: 30,
};

export function hasExternalRoutingKey(): boolean {
  return ENV.ORS_API_KEY.length > 0;
}

export function hasEnvAdminPassword(): boolean {
  return ENV.ADMIN_PASSWORD.length > 0;
}
