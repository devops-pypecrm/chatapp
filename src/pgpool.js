// Connection pool from env. Works with RDS: set DATABASE_URL (postgres://user:pass@host:5432/db) or PGHOST/PGUSER/PGPASSWORD/PGDATABASE.
//   PGSSL=require      encrypt, verify the server cert with the RDS CA bundle (set PGSSLROOTCERT=/path/global-bundle.pem)
//   PGSSL=no-verify    encrypt without verifying (quick start only)
//   PG_POOL_MAX        max connections (default 10; keep (instances x max) below the RDS max_connections)
const enabled = () => !!(process.env.DATABASE_URL || process.env.PGHOST);
async function createPool() {
  const { Pool } = require('pg');
  let ssl;
  if (process.env.PGSSL === 'require') ssl = { rejectUnauthorized: true, ...(process.env.PGSSLROOTCERT ? { ca: require('fs').readFileSync(process.env.PGSSLROOTCERT, 'utf8') } : {}) };
  else if (process.env.PGSSL === 'no-verify') ssl = { rejectUnauthorized: false };
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, ssl, max: Number(process.env.PG_POOL_MAX || 10), idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 });
  pool.on('error', (e) => console.error('pg pool error', e.message));
  return pool;
}
module.exports = { createPool, enabled };
