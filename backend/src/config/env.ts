import dotenv from 'dotenv';
dotenv.config();

/** Validated environment configuration */
export const ENV = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '3000', 10),

  // Database
  POSTGRES_HOST: process.env.POSTGRES_HOST || 'localhost',
  POSTGRES_PORT: parseInt(process.env.POSTGRES_PORT || '5432', 10),
  POSTGRES_DB: process.env.POSTGRES_DB || 'pricing_db',
  POSTGRES_USER: process.env.POSTGRES_USER || 'pricing_user',
  POSTGRES_PASSWORD: process.env.POSTGRES_PASSWORD || 'pricing_password',

  // Auth
  JWT_SECRET: process.env.JWT_SECRET || 'changeme_jwt_secret_32chars_minimum',

  // CORS
  CORS_ORIGIN: process.env.CORS_ORIGIN || 'http://localhost:3001',

  // n8n
  N8N_WEBHOOK_SECRET: process.env.N8N_WEBHOOK_SECRET || 'changeme_n8n_secret',

  // Pagination
  PAGE_SIZE: 25,
  MAX_PAGE_SIZE: 100,
} as const;

/** Validate critical environment variables on startup */
export function validateEnv(): void {
  const required = ['POSTGRES_PASSWORD', 'JWT_SECRET'];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length > 0 && ENV.NODE_ENV === 'production') {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}
