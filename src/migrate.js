// Minimal forward-only SQL migration runner: migrations/NNN_name.sql applied in order, recorded in schema_migrations.
const fs = require('fs'); const path = require('path');
async function migrate(pool, dir = path.join(__dirname, '..', 'migrations')) {
  await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
  const done = new Set((await pool.query('SELECT name FROM schema_migrations')).rows.map(r => r.name));
  const files = fs.readdirSync(dir).filter(f => /^\d+_.+\.sql$/.test(f)).sort(); const applied = [];
  for (const f of files) {
    if (done.has(f)) continue;
    const c = await pool.connect();
    try { await c.query('BEGIN'); await c.query(fs.readFileSync(path.join(dir, f), 'utf8')); await c.query('INSERT INTO schema_migrations (name) VALUES ($1)', [f]); await c.query('COMMIT'); applied.push(f); }
    catch (e) { await c.query('ROLLBACK').catch(() => {}); throw new Error(`migration ${f} failed: ${e.message}`); }
    finally { c.release(); }
  }
  return applied;
}
module.exports = { migrate };
if (require.main === module) { // npm run migrate
  require('./pgpool').createPool().then(async (p) => { console.log('applied:', await migrate(p)); await p.end(); }).catch(e => { console.error(e.message); process.exit(1); });
}
