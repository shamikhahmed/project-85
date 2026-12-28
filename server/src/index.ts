import { OAuthProvider, type AuthRequest, type OAuthHelpers } from '@cloudflare/workers-oauth-provider';
import { handleApp, keyOk, page } from './app';
import { handleMcp } from './mcp';
import { Clock } from './clock';
import type { Env } from './types';

export { Clock };

type WithAuth = Env & { OAUTH_PROVIDER: OAuthHelpers };

/** Claude's own sign-in. The only account is the owner, proved with the P90 key. */
async function authorize(req: Request, env: WithAuth): Promise<Response> {
  const url = new URL(req.url);
  if (req.method === 'GET') {
    const auth = await env.OAUTH_PROVIDER.parseAuthRequest(req);
    const back = new URL(auth.redirectUri);
    if (!['claude.ai', 'claude.com', 'localhost'].includes(back.hostname)) return page('Not allowed', '<h1>Not allowed</h1><p>Only Claude can connect here.</p>', 400);
    const ticket = crypto.randomUUID();
    await env.STORE.put(`auth:${ticket}`, JSON.stringify(auth), { expirationTtl: 600 });
    return page('Connect Claude', `<h1>Let Claude read your P90 data?</h1><p>Claude can read steps, sleep, heart and workout numbers. It cannot change anything.</p><form method="post" action="/authorize"><input type="hidden" name="ticket" value="${ticket}"><input type="password" name="key" autocomplete="off" required aria-label="Your P90 key" placeholder="Your P90 key"><button>Allow</button></form>`);
  }
  if (req.method !== 'POST') return page('Not found', '<h1>Not found</h1>', 404);
  const form = await req.formData();
  const ticket = String(form.get('ticket') ?? '');
  const saved = await env.STORE.get<AuthRequest>(`auth:${ticket}`, 'json');
  if (!saved) return page('Expired', '<h1>This page has expired</h1><p>Start again from Claude.</p>', 400);
  if (!(await keyOk(env, String(form.get('key') ?? ''), req.headers.get('CF-Connecting-IP') ?? 'local'))) return page('Wrong key', '<h1>That key is not right</h1><p>Go back and try again.</p>', 401);
  await env.STORE.delete(`auth:${ticket}`);
  const { redirectTo } = await env.OAUTH_PROVIDER.completeAuthorization({ request: saved, userId: 'owner', metadata: {}, scope: ['read'], props: { owner: true } });
  return Response.redirect(new URL(redirectTo, url).toString(), 302);
}

const providers = new Map<string, OAuthProvider<Env>>();
/** The connector's address is wherever this worker lives, so build it from the request. */
function providerFor(origin: string): OAuthProvider<Env> {
  const have = providers.get(origin);
  if (have) return have;
  const made = new OAuthProvider<Env>({
    apiRoute: '/mcp',
    apiHandler: { fetch: (req: Request, env: Env) => handleMcp(req, env) } as never,
    defaultHandler: {
      fetch: (req: Request, env: WithAuth, ctx: ExecutionContext) => (new URL(req.url).pathname === '/authorize' ? authorize(req, env) : handleApp(req, env, (p) => ctx.waitUntil(p))),
    } as never,
    authorizeEndpoint: '/authorize',
    tokenEndpoint: '/token',
    clientRegistrationEndpoint: '/register',
    scopesSupported: ['read'],
    requiredScopes: ['read'],
    resourceMetadata: { resource: `${origin}/mcp`, authorization_servers: [origin] },
  });
  providers.set(origin, made);
  return made;
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const res = await providerFor(new URL(req.url).origin).fetch(req, env, ctx);
    // Any answer to the owner makes sure the clock is running.
    if (res.ok && new URL(req.url).pathname.startsWith('/v1/') && req.method !== 'OPTIONS') ctx.waitUntil(env.CLOCK?.get(env.CLOCK.idFromName('main')).start().catch(() => undefined) ?? Promise.resolve());
    return res;
  },
};
