// Cloudflare: one Durable Object with SQLite holds everything. Free plan is enough: 5 GB of room (MAX_GB says otherwise, on a paid plan).
import { DurableObject } from 'cloudflare:workers';
import { createApp } from './core.js';
import html from './page.html';
import guide from './guide.txt';
export class ReviewPage extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.app = createApp({ sql: (q, ...v) => ctx.storage.sql.exec(q, ...v).toArray(), tx: f => ctx.storage.transactionSync(f), env, html, guide, later: p => ctx.waitUntil(p), size: () => ctx.storage.sql.databaseSize, limit: (+env.MAX_GB || 5) * 1e9 }); }
  fetch(req) { return this.app(req); }
}
export default { fetch: (req, env) => env.PAGE.get(env.PAGE.idFromName('page')).fetch(req) };
