import { Pool, PoolConfig, QueryResultRow } from 'pg';
import { ENV } from '../config/env';
import { logger } from '../config/logger';

const poolConfig: PoolConfig = {
  host: ENV.POSTGRES_HOST,
  port: ENV.POSTGRES_PORT,
  database: ENV.POSTGRES_DB,
  user: ENV.POSTGRES_USER,
  password: ENV.POSTGRES_PASSWORD,
  max: 20,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
  statement_timeout: 30000,
};

export const pool = new Pool(poolConfig);
pool.on('error', (err: Error) => logger.error('DB pool error', { error: err.message }));

export async function testConnection(): Promise<void> {
  const client = await pool.connect();
  try { await client.query('SELECT 1'); logger.info('Database connection established'); }
  finally { client.release(); }
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<T[]> {
  const start = Date.now();
  try {
    const result = await pool.query<T>(text, params);
    const d = Date.now() - start;
    if (d > 1000) logger.warn('Slow query', { query: text.substring(0, 100), duration: d });
    return result.rows;
  } catch (error) {
    logger.error('Query error', { query: text.substring(0, 100), error });
    throw error;
  }
}
