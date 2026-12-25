// Any computer or server with Node 22 or newer: node server.mjs
// PORT (8080), DATA (./data.db), PUBLIC_URL (https://review.example.com, when it stands behind a proxy or tunnel), SETUP_CODE (made and shown when left out),
// MAX_GB (no limit: how big the data may get; new files stop at nine tenths),
// HOST (127.0.0.1 = only this computer; 0.0.0.0 = also others on the network, over http and so without a secure link)
import http from 'node:http'; import fs from 'node:fs'; import { randomBytes } from 'node:crypto'; import { lookup } from 'node:dns/promises'; import { DatabaseSync } from 'node:sqlite';
import { createApp } from './core.js';
const here = f => fs.readFileSync(new URL(f, import.meta.url), 'utf8'), env = { ...process.env }, db = new DatabaseSync(env.DATA || 'data.db'), port = +env.PORT || 8080;
db.exec('PRAGMA journal_mode=WAL'); const known = new Map(), prep = q => known.get(q) || known.set(q, db.prepare(q)).get(q);
const sql = (q, ...v) => /^\s*(SELECT)/i.test(q) ? prep(q).all(...v) : (prep(q).run(...v), []);
const tx = f => { db.exec('BEGIN IMMEDIATE'); try { const r = f(); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } };
if (!env.SETUP_CODE) { sql('CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY, v TEXT)'); const r = sql("SELECT v FROM kv WHERE k='made-code'")[0]; env.SETUP_CODE = r ? JSON.parse(r.v) : randomBytes(9).toString('base64url'); if (!r) { sql("INSERT INTO kv VALUES('made-code',?)", JSON.stringify(env.SETUP_CODE)); console.log('Setup code for the first opening: ' + env.SETUP_CODE); } }
const inner = ip => /^(0|10|127|22[4-9]|2[3-5]\d)\.|^169\.254\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|^(::1?$|f[cdef]|::ffff:)/i.test(ip);
const checkHost = async h => env.TEST_LOCAL_HOOKS ? true : (await lookup(h, { all: true })).every(a => !inner(a.address));
const app = createApp({ sql, tx, env, html: here('page.html'), guide: here('guide.txt'), checkHost, later: p => p.catch(() => {}), limit: (+env.MAX_GB || 0) * 1e9, size: () => (sql('SELECT page_count AS n FROM pragma_page_count')[0].n - sql('SELECT freelist_count AS n FROM pragma_freelist_count')[0].n) * sql('SELECT page_size AS n FROM pragma_page_size')[0].n });
http.createServer(async (q, s) => { try { const parts = []; let size = 0; for await (const c of q) { size += c.length; if (size > 36e6) { s.writeHead(413).end(); return; } parts.push(c); }
  const h = new Headers(); for (let i = 0; i < q.rawHeaders.length; i += 2) h.append(q.rawHeaders[i], q.rawHeaders[i + 1]);
  const r = await app(new Request(`http://${q.headers.host || 'localhost'}${q.url}`, { method: q.method, headers: h, body: ['GET', 'HEAD'].includes(q.method) ? undefined : Buffer.concat(parts) }));
  const c = r.headers.getSetCookie(); s.writeHead(r.status, { ...Object.fromEntries(r.headers), ...(c.length ? { 'set-cookie': c } : {}) }); s.end(Buffer.from(await r.arrayBuffer())); } catch (e) { console.error(e); if (!s.headersSent) s.writeHead(500); s.end(); } }).listen(port, env.HOST || '127.0.0.1', () => console.log(`Review page on ${process.env.PUBLIC_URL || 'http://localhost:' + port}`));
