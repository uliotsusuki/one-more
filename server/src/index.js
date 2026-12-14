/* One More — сервер мини-приложения (Cloudflare Worker).
   От мини-приложения (подпись Telegram initData проверяется по BOT_TOKEN):
     POST /ai       — AI-помощник по переписке (Claude, секрет ANTHROPIC_API_KEY)
     POST /report   — жалоба;  POST /support — обращение в поддержку;  POST /profile — анкета на проверку
     POST /seen     — «был в сети» для статистики;  POST /me — статус аккаунта (бан)
   Для админки (заголовок Authorization: Bearer <ключ сотрудника>; ключ владельца — секрет ADMIN_KEY):
     GET /admin/me, GET /admin/all, POST /admin/act
   По расписанию (cron) — отправка рассылок порциями. Данные — в KV (привязка DB). */
import { aiAnswer } from './ai.js';
import { checkInitData } from './tg.js';
import { userPost, staffAuth, adminAll, adminAct, runBroadcasts } from './moderation.js';

const USER_ROUTES = new Set(['/report', '/support', '/profile', '/seen', '/me']);

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), path = url.pathname.replace(/\/+$/, '') || '/';
    const admin = path.startsWith('/admin');
    const cors = corsHeaders(req, env, admin);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    try {
      if (admin) {
        if (!env.DB) return json({ error: 'KV DB is not bound' }, 500, cors);
        const me = await staffAuth(req, env);
        if (!me) return json({ error: 'unauthorized' }, 401, cors);
        if (path === '/admin/me' && req.method === 'GET') return json(me, 200, cors);
        if (path === '/admin/all' && req.method === 'GET') return json(await adminAll(env, me), 200, cors);
        if (path === '/admin/act' && req.method === 'POST') {
          const body = await req.json().catch(() => ({}));
          const r = await adminAct(env, me, body);
          if (body.kind === 'broadcasts' && body.action === 'create' && ctx) ctx.waitUntil(runBroadcasts(env));
          return json(r.data, r.status, cors);
        }
        return json({ error: 'not found' }, 404, cors);
      }
      if (req.method !== 'POST') return json({ error: 'method not allowed' }, 405, cors);
      if (!env.BOT_TOKEN) return json({ error: 'BOT_TOKEN is not set' }, 500, cors);
      const body = await req.json().catch(() => null);
      if (!body) return json({ error: 'bad json' }, 400, cors);
      const user = await checkInitData(String(body.initData || ''), env.BOT_TOKEN);
      if (!user || !user.id) return json({ error: 'unauthorized' }, 401, cors);
      if (path === '/ai' || path === '/') { const r = await aiAnswer(body, env); return json(r.data, r.status, cors); }
      if (USER_ROUTES.has(path)) {
        if (!env.DB) return json({ error: 'KV DB is not bound' }, 500, cors);
        const r = await userPost(path.slice(1), body, user, env);
        return json(r.data, r.status, cors);
      }
      return json({ error: 'not found' }, 404, cors);
    } catch (e) {
      return json({ error: 'server error' }, 500, cors);
    }
  },
  async scheduled(event, env, ctx) {
    if (env.DB) ctx.waitUntil(runBroadcasts(env));
  },
};

/* мини-приложение и админка — с адресов из ALLOWED_ORIGIN */
function corsHeaders(req, env, admin) {
  const allowed = String(env.ALLOWED_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
  const origin = req.headers.get('Origin') || '';
  return {
    'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : allowed[0] || 'null',
    'Access-Control-Allow-Methods': admin ? 'GET, POST, OPTIONS' : 'POST, OPTIONS',
    'Access-Control-Allow-Headers': admin ? 'Content-Type, Authorization' : 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}
function json(obj, status, headers) {
  return new Response(JSON.stringify(obj), { status, headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' } });
}
