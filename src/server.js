const http = require('http');
const pgpool = require('./pgpool');
async function main() {
  // Storage: Postgres when DATABASE_URL/PGHOST is set (RDS), else in-memory (+ optional DATA_FILE snapshot) for dev and tests.
  if (pgpool.enabled()) { await require('./persist-pg').init(await pgpool.createPool()); console.log('storage: postgres'); }
  else console.log('storage: in-memory' + (process.env.DATA_FILE ? ' + file snapshot' : ' (data is lost on restart)'));
  const { app } = require('./app'); const store = require('./store');
  const server = http.createServer(app);
  require('./ws').attach(server);
  // Health + basic runtime metrics (no secrets). Returns 503 when the database is unreachable so a load balancer drains the node.
  let lag = 0, last = Date.now(); setInterval(() => { const n = Date.now(); lag = Math.max(0, n - last - 100); last = n; }, 100).unref();
  app.get('/healthz', async (req, res) => {
    const m = process.memoryUsage(); let db = 'memory';
    try { if (await store.dbPing()) db = 'ok'; } catch { db = 'down'; }
    res.status(db === 'down' ? 503 : 200).json({ ok: db !== 'down', db, rssMB: Math.round(m.rss / 1048576), heapMB: Math.round(m.heapUsed / 1048576), lagMs: lag, uptimeSec: Math.round(process.uptime()), ws: require('./ws').count() });
  });
  const port = process.env.PORT || 3000;
  server.listen(port, () => console.log('listening on ' + port));
}
main().catch((e) => { console.error('startup failed:', e.message); process.exit(1); });
