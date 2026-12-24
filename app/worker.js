// Cloudflare: one Durable Object with SQLite holds everything. Free plan is enough.
import { DurableObject } from 'cloudflare:workers';
import { createApp } from './core.js';
import html from './page.html';
import guide from './guide.txt';
export class ReviewPage extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.app = createApp({ sql: (q, ...v) => ctx.storage.sql.exec(q, ...v).toArray(), tx: f => ctx.storage.transactionSync(f), env, html, guide, later: p => ctx.waitUntil(p) }); }
  fetch(req) { return this.app(req); }
}
export default { fetch: (req, env) => env.PAGE.get(env.PAGE.idFromName('page')).fetch(req) };
