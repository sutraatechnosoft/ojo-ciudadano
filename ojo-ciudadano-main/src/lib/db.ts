import 'server-only'
import { Pool, types, type PoolClient, type QueryResultRow } from 'pg'

// La app espera fechas como texto ISO y coordenadas como número.
types.setTypeParser(types.builtins.TIMESTAMPTZ, (v) => new Date(v).toISOString())
types.setTypeParser(types.builtins.NUMERIC, Number)

const globalForPg = globalThis as unknown as { pgPool?: Pool }

export const pool =
  globalForPg.pgPool ??
  new Pool({ connectionString: process.env.DATABASE_URL, max: 10, idleTimeoutMillis: 30000 })

// Sin este manejador, un corte de una conexión inactiva tumbaría el proceso.
if (!globalForPg.pgPool) pool.on('error', (e) => console.error('Error de PostgreSQL:', e.message))
globalForPg.pgPool = pool

export async function query<T extends QueryResultRow = QueryResultRow>(
  text: string,
  params?: unknown[]
): Promise<T[]> {
  const res = await pool.query<T>(text, params)
  return res.rows
}

export async function transaccion<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect()
  try {
    await c.query('BEGIN')
    const r = await fn(c)
    await c.query('COMMIT')
    return r
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {})
    throw e
  } finally {
    c.release()
  }
}
