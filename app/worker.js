// Cloudflare: one Durable Object with SQLite holds everything. Free plan is enough: 5 GB of room (MAX_GB says otherwise, on a paid plan).
import { DurableObject, WorkerEntrypoint } from 'cloudflare:workers';
import { createApp } from './core.js';
import html from './page.html';
import guide from './guide.txt';
export class ReviewPage extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.app = createApp({ sql: (q, ...v) => ctx.storage.sql.exec(q, ...v).toArray(), tx: f => ctx.storage.transactionSync(f), env, html, guide, later: p => ctx.waitUntil(p), size: () => ctx.storage.sql.databaseSize, limit: (+env.MAX_GB || 5) * 1e9 }); }
  fetch(req) { return this.app(req); }
  viaSite(req, who) { return this.app(req, who); }
}
const page = env => env.PAGE.get(env.PAGE.idFromName('page'));
// The second address (DOOR_URL): another worker of the same user, bound to this entrypoint, passes the user's own requests on after its own login.
// Nobody else can call it, and the ordinary address below never looks at this header.
export class SiteDoor extends WorkerEntrypoint {
  fetch(req) {
    let who = null; try { who = JSON.parse(req.headers.get('x-site-who')); } catch {}
    if (who?.owner !== true) return new Response('Not here', { status: 403 });
    return page(this.env).viaSite(req, { owner: true, fresh: who.fresh === true, freshAt: +who.freshAt || 0 });
  }
}
export default { fetch: (req, env) => page(env).fetch(req) };
