import type { VercelRequest, VercelResponse } from '@vercel/node';
import { createClient, type Session, type User } from '@supabase/supabase-js';
import { recordAllUser } from '../lib/bridging.js';

const SESSION_COOKIE = 'better-auth.session_token';
const REFRESH_COOKIE = 'bridging.refresh_token';
const PKCE_COOKIE = 'bridging.pkce';

type AuthBody = {
  email?: string;
  password?: string;
  name?: string;
  displayName?: string;
  image?: string;
  callbackURL?: string;
  provider?: string;
  from?: string;
  code?: string;
  rememberMe?: boolean;
  currentPassword?: string;
  current_password?: string;
  newPassword?: string;
  token?: string;
  access_token?: string;
  refresh_token?: string;
  otp?: string;
  type?: string;
  redirectTo?: string;
};

function sendJson(res: VercelResponse, status: number, body: unknown): void {
  res.status(status).setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(body));
}

function authPath(req: VercelRequest): string {
  const q = req.query.path;
  if (Array.isArray(q)) return q.filter(Boolean).join('/');
  if (typeof q === 'string' && q.length > 0) return q;
  const url = req.url ?? '';
  const marker = '/api/auth/';
  const i = url.indexOf(marker);
  const rest = i >= 0 ? url.slice(i + marker.length) : url.replace(/^\/+/, '');
  return rest.split('?')[0].replace(/\/$/, '');
}

function readCookies(req: VercelRequest): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const out: Record<string, string> = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    out[key] = decodeURIComponent(value);
  }
  return out;
}

function requestHost(req: VercelRequest): string {
  const forwarded = String(req.headers['x-forwarded-host'] ?? '').split(',')[0].trim();
  return (forwarded || String(req.headers.host ?? 'mybridging.com')).split(':')[0].toLowerCase();
}

function publicOrigin(req: VercelRequest): string {
  const host = requestHost(req);
  if (
    !host ||
    host === 'mybridging.com' ||
    host === 'www.mybridging.com' ||
    host === 'bridging.lol' ||
    host === 'www.bridging.lol'
  ) {
    return 'https://mybridging.com';
  }
  const proto = String(req.headers['x-forwarded-proto'] ?? 'https').split(',')[0].trim() || 'https';
  return `${proto}://${host}`;
}

function cookieDomain(req: VercelRequest): string | null {
  const host = requestHost(req);
  if (host === 'mybridging.com' || host.endsWith('.mybridging.com')) return '.mybridging.com';
  if (host === 'bridging.lol' || host.endsWith('.bridging.lol')) return '.bridging.lol';
  return null;
}

function cookie(name: string, value: string, maxAge: number, domain: string | null): string {
  const bits = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (domain) bits.push(`Domain=${domain}`);
  if (process.env.VERCEL) bits.push('Secure');
  return bits.join('; ');
}

function clearCookie(name: string, domain: string | null): string {
  const bits = [`${name}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (domain) bits.push(`Domain=${domain}`);
  if (process.env.VERCEL) bits.push('Secure');
  return bits.join('; ');
}

function setSessionCookies(req: VercelRequest, res: VercelResponse, session: Session, remember: boolean): void {
  const maxAge = remember ? 60 * 60 * 24 * 30 : 60 * 60 * 24 * 7;
  const domain = cookieDomain(req);
  const jar = [cookie(SESSION_COOKIE, session.access_token, maxAge, domain)];
  if (session.refresh_token) jar.push(cookie(REFRESH_COOKIE, session.refresh_token, maxAge, domain));
  res.setHeader('Set-Cookie', jar);
}

function clearSessionCookies(req: VercelRequest, res: VercelResponse): void {
  const domain = cookieDomain(req);
  res.setHeader('Set-Cookie', [clearCookie(SESSION_COOKIE, domain), clearCookie(REFRESH_COOKIE, domain)]);
}

function jwtRole(token: string): string | null {
  const parts = token.trim().split('.');
  if (parts.length < 2) return null;
  try {
    const padded = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const json = Buffer.from(padded, 'base64').toString('utf8');
    const payload = JSON.parse(json) as { role?: string };
    return payload.role ?? null;
  } catch {
    return null;
  }
}

type PkceBag = { storage: Record<string, string>; from: 'login' | 'signup'; next: string };

function pkceStorage(initial: Record<string, string>) {
  const data: Record<string, string> = { ...initial };
  return {
    data,
    storage: {
      getItem: (key: string) => (Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null),
      setItem: (key: string, value: string) => {
        data[key] = value;
      },
      removeItem: (key: string) => {
        delete data[key];
      },
    },
  };
}

function readPkce(req: VercelRequest): PkceBag {
  const raw = readCookies(req)[PKCE_COOKIE];
  if (!raw) return { storage: {}, from: 'login', next: '/dashboard' };
  try {
    const parsed = JSON.parse(raw) as Partial<PkceBag>;
    const storage =
      parsed.storage && typeof parsed.storage === 'object' ? (parsed.storage as Record<string, string>) : {};
    return {
      storage,
      from: parsed.from === 'signup' ? 'signup' : 'login',
      next: safeNext(parsed.next),
    };
  } catch {
    return { storage: {}, from: 'login', next: '/dashboard' };
  }
}

function safeNext(value: unknown): string {
  const next = String(value ?? '').trim();
  if (next.startsWith('/') && !next.startsWith('//') && !next.includes('\\')) return next;
  return '/dashboard';
}

function verifierFromStorage(storage: Record<string, string>): string {
  const keys = Object.keys(storage);
  const legacy = keys.find((key) => key.endsWith('code-verifier') && !key.includes('-flow-') && !key.includes('-flows-'));
  const slot = keys.find((key) => key.includes('-flow-') && key.endsWith('-code-verifier'));
  const raw = (legacy && storage[legacy]) || (slot && storage[slot]) || '';
  if (!raw) return '';
  try {
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === 'string' ? parsed : '';
  } catch {
    return raw;
  }
}

async function exchangePkce(storage: Record<string, string>, code: string): Promise<{ session: Session | null; error: string | null }> {
  if (!code) return { session: null, error: 'Missing Google sign-in code' };
  if (!verifierFromStorage(storage)) return { session: null, error: 'Google sign-in verifier missing' };
  const bag = pkceStorage(storage);
  const { data, error } = await oauthClient(bag.storage).auth.exchangeCodeForSession(code);
  if (error || !data.session?.user) {
    return { session: null, error: error?.message || 'Google sign-in could not be confirmed' };
  }
  return { session: data.session, error: null };
}

async function ensureBridgingAccount(user: User): Promise<void> {
  void recordAllUser(user).catch(() => {});
  const url = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim();
  const service = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!url || jwtRole(service) !== 'service_role' || !user.id) return;
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const fullName =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    (user.email ? user.email.split('@')[0] : null);
  const admin = createClient(url, service, {
    db: { schema: 'bridging' },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  await admin.from('profiles').upsert(
    {
      id: user.id,
      full_name: fullName,
      role: String(user.email ?? '').trim().toLowerCase() === '3lijahzhou@gmail.com' ? 'admin' : 'student',
    },
    { onConflict: 'id', ignoreDuplicates: true },
  );
}

function oauthClient(storage: {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}) {
  const url = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim();
  const anon = (process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  if (!url || !anon) throw new Error('Supabase env not configured');
  return createClient(url, anon, {
    auth: {
      // persistSession must stay on, or this client ignores custom storage and
      // the PKCE verifier never reaches the cookie.
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      flowType: 'pkce',
      storage,
    },
  });
}

function appendSetCookie(res: VercelResponse, value: string): void {
  const current = res.getHeader('Set-Cookie');
  const list = current == null ? [] : Array.isArray(current) ? current.map(String) : [String(current)];
  list.push(value);
  res.setHeader('Set-Cookie', list);
}

function supabaseClients() {
  const url = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim();
  const anon = (process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
  const service = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();
  if (!url || !anon) throw new Error('Supabase env not configured');
  const anonClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
  const admin =
    jwtRole(service) === 'service_role'
      ? createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } })
      : null;
  return { anonClient, admin };
}

function toBetterUser(user: User) {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const name =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    user.email ||
    '';
  return {
    id: user.id,
    name,
    email: user.email ?? '',
    emailVerified: Boolean(user.email_confirmed_at),
    image: typeof meta.avatar_url === 'string' ? meta.avatar_url : null,
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  };
}

function toBetterSession(user: User, session: Session) {
  const expiresAt = session.expires_at
    ? new Date(session.expires_at * 1000).toISOString()
    : new Date(Date.now() + 60 * 60 * 1000).toISOString();
  return {
    session: {
      id: user.id,
      token: session.access_token.slice(0, 12),
      userId: user.id,
      expiresAt,
      createdAt: user.created_at,
      updatedAt: user.updated_at,
    },
    user: toBetterUser(user),
  };
}

function authError(res: VercelResponse, status: number, message: string, code = 'BAD_REQUEST'): void {
  sendJson(res, status, { message, code });
}

async function readBody(req: VercelRequest): Promise<AuthBody> {
  if (req.body == null || req.body === '') return {};
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as AuthBody;
    } catch {
      return {};
    }
  }
  return req.body as AuthBody;
}

async function resolveSession(req: VercelRequest) {
  const { anonClient } = supabaseClients();
  const cookies = readCookies(req);
  const header = String(req.headers.authorization ?? '');
  const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const access = cookies[SESSION_COOKIE] || bearer;
  const refresh = cookies[REFRESH_COOKIE];
  if (!access && !refresh) return { session: null as Session | null, user: null as User | null };

  if (access) {
    const { data, error } = await anonClient.auth.getUser(access);
    if (!error && data.user) {
      return {
        session: {
          access_token: access,
          refresh_token: refresh ?? '',
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: data.user,
        } as Session,
        user: data.user,
      };
    }
  }

  if (refresh) {
    const { data, error } = await anonClient.auth.refreshSession({ refresh_token: refresh });
    if (!error && data.session && data.user) {
      return { session: data.session, user: data.user };
    }
  }

  return { session: null as Session | null, user: null as User | null };
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  const path = authPath(req);

  try {
    if ((path === 'get-session' || path === 'ok') && (req.method === 'GET' || req.method === 'POST')) {
      const { session, user } = await resolveSession(req);
      if (!session || !user) {
        sendJson(res, 200, null);
        return;
      }
      setSessionCookies(req, res, session, true);
      sendJson(res, 200, toBetterSession(user, session));
      return;
    }

    if (path === 'callback' && req.method === 'GET') {
      const code = typeof req.query.code === 'string' ? req.query.code : '';
      const oauthError = typeof req.query.error === 'string' ? req.query.error : '';
      const origin = publicOrigin(req);
      const pkce = readPkce(req);
      if (oauthError || !code) {
        appendSetCookie(res, clearCookie(PKCE_COOKIE, cookieDomain(req)));
        res.redirect(302, `${origin}/${pkce.from}?error=google`);
        return;
      }
      const exchanged = await exchangePkce(pkce.storage, code);
      if (exchanged.session?.user) {
        setSessionCookies(req, res, exchanged.session, true);
        appendSetCookie(res, clearCookie(PKCE_COOKIE, cookieDomain(req)));
        await ensureBridgingAccount(exchanged.session.user);
        res.redirect(302, `${origin}${pkce.next}`);
        return;
      }
      const next = new URLSearchParams({ code });
      if (exchanged.error) next.set('reason', 'exchange');
      res.redirect(302, `${origin}/auth/callback?${next.toString()}`);
      return;
    }

    if (path === 'config' && req.method === 'GET') {
      const url = (process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '').trim();
      const anon = (process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
      if (!url || !anon) {
        authError(res, 500, 'Supabase env not configured');
        return;
      }
      sendJson(res, 200, { url, anon });
      return;
    }

    if (req.method !== 'POST') {
      authError(res, 405, 'Method not allowed');
      return;
    }

    const body = await readBody(req);
    const { anonClient, admin } = supabaseClients();

    if (path === 'sign-up/email') {
      const email = String(body.email ?? '').trim();
      const password = String(body.password ?? '');
      const name = String(body.name ?? body.displayName ?? '').trim();
      if (!email || !password) {
        authError(res, 400, 'Email and password are required');
        return;
      }

      let session: Session | null = null;
      let user: User | null = null;
      let skipPublicSignUp = false;

      if (admin) {
        const created = await admin.auth.admin.createUser({
          email,
          password,
          email_confirm: true,
          user_metadata: { full_name: name || undefined, name: name || undefined, image: body.image },
        });
        if (!created.error) {
          skipPublicSignUp = true;
        } else if (/already|registered|exists/i.test(created.error.message)) {
          skipPublicSignUp = true;
        } else if (!/invalid api key/i.test(created.error.message)) {
          authError(res, 400, created.error.message, 'SIGN_UP_FAILED');
          return;
        }
      }

      if (!skipPublicSignUp) {
        const signedUp = await anonClient.auth.signUp({
          email,
          password,
          options: { data: { full_name: name || undefined, name: name || undefined } },
        });
        if (signedUp.error) {
          authError(res, 400, signedUp.error.message, 'SIGN_UP_FAILED');
          return;
        }
        session = signedUp.data.session;
        user = signedUp.data.user;
      }

      if (!session) {
        const signedIn = await anonClient.auth.signInWithPassword({ email, password });
        if (signedIn.error || !signedIn.data.session || !signedIn.data.user) {
          authError(
            res,
            400,
            signedIn.error?.message || 'Account created. Confirm your email, then sign in.',
            'EMAIL_NOT_CONFIRMED'
          );
          return;
        }
        session = signedIn.data.session;
        user = signedIn.data.user;
      }

      setSessionCookies(req, res, session, true);
      if (user) void recordAllUser(user).catch(() => {});
      sendJson(res, 200, { token: session.access_token, user: toBetterUser(user!) });
      return;
    }

    if (path === 'sign-in/email') {
      const email = String(body.email ?? '').trim();
      const password = String(body.password ?? '');
      if (!email || !password) {
        authError(res, 400, 'Email and password are required');
        return;
      }
      const signedIn = await anonClient.auth.signInWithPassword({ email, password });
      if (signedIn.error || !signedIn.data.session || !signedIn.data.user) {
        authError(res, 401, signedIn.error?.message || 'Invalid email or password', 'INVALID_EMAIL_OR_PASSWORD');
        return;
      }
      setSessionCookies(req, res, signedIn.data.session, body.rememberMe !== false);
      sendJson(res, 200, {
        token: signedIn.data.session.access_token,
        user: toBetterUser(signedIn.data.user),
        redirect: false,
      });
      return;
    }

    if (path === 'sign-out') {
      clearSessionCookies(req, res);
      sendJson(res, 200, { success: true });
      return;
    }

    if (path === 'change-password' || path === 'update-password') {
      const { session, user } = await resolveSession(req);
      const currentPassword = String(body.currentPassword ?? body.current_password ?? '');
      const newPassword = String(body.newPassword ?? body.password ?? '');
      if (!session || !user?.email) {
        authError(res, 401, 'Sign in required', 'UNAUTHORIZED');
        return;
      }
      if (!currentPassword || !newPassword) {
        authError(res, 400, 'Current password and new password are required');
        return;
      }
      const checked = await anonClient.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      });
      if (checked.error || !checked.data.session) {
        authError(res, 401, 'Current password is incorrect', 'INVALID_PASSWORD');
        return;
      }
      const client = createClient(
        process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '',
        process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY ?? '',
        {
          auth: { persistSession: false, autoRefreshToken: false },
        },
      );
      const attached = await client.auth.setSession({
        access_token: checked.data.session.access_token,
        refresh_token: checked.data.session.refresh_token,
      });
      if (attached.error) {
        authError(res, 401, attached.error.message, 'UNAUTHORIZED');
        return;
      }
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) {
        authError(res, 400, error.message);
        return;
      }
      const refreshed = await anonClient.auth.signInWithPassword({
        email: user.email,
        password: newPassword,
      });
      if (refreshed.data.session) setSessionCookies(req, res, refreshed.data.session, true);
      else setSessionCookies(req, res, checked.data.session, true);
      sendJson(res, 200, { status: true });
      return;
    }

    if (path === 'sign-in/social') {
      const provider = body.provider === 'google' ? 'google' : null;
      if (!provider) {
        authError(res, 400, 'Only Google is enabled on this host.', 'PROVIDER_NOT_ENABLED');
        return;
      }
      const redirectTo = `${publicOrigin(req)}/api/auth/callback`;
      const bag = pkceStorage({});
      const { data, error } = await oauthClient(bag.storage).auth.signInWithOAuth({
        provider,
        options: {
          redirectTo,
          skipBrowserRedirect: true,
          queryParams: { access_type: 'offline', prompt: 'select_account' },
        },
      });
      if (error || !data.url) {
        authError(res, 400, error?.message || 'Google sign-in is not configured', 'SOCIAL_FAILED');
        return;
      }
      const from = body.from === 'signup' ? 'signup' : 'login';
      const next = safeNext(body.callbackURL || body.redirectTo);
      appendSetCookie(
        res,
        cookie(PKCE_COOKIE, JSON.stringify({ storage: bag.data, from, next }), 60 * 10, cookieDomain(req))
      );
      sendJson(res, 200, { url: data.url, redirect: true, handoff: bag.data });
      return;
    }

    if (path === 'session') {
      const access = String(body.access_token ?? '').trim();
      const refresh = String(body.refresh_token ?? '').trim();
      if (!access) {
        authError(res, 400, 'Missing session');
        return;
      }
      const checked = await anonClient.auth.getUser(access);
      if (checked.error || !checked.data.user) {
        authError(res, 401, 'Google sign-in could not be confirmed', 'SESSION_INVALID');
        return;
      }
      setSessionCookies(
        req,
        res,
        {
          access_token: access,
          refresh_token: refresh,
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: Math.floor(Date.now() / 1000) + 3600,
          user: checked.data.user,
        },
        true
      );
      await ensureBridgingAccount(checked.data.user);
      sendJson(res, 200, { ok: true, user: toBetterUser(checked.data.user) });
      return;
    }

    if (path === 'pkce') {
      const code = String(body.code ?? body.token ?? '').trim();
      const pkce = readPkce(req);
      const verifier = verifierFromStorage(pkce.storage);
      if (!code || !verifier) {
        authError(res, 400, 'Google sign-in could not be confirmed', 'PKCE_MISSING');
        return;
      }
      const exchanged = await exchangePkce(pkce.storage, code);
      if (!exchanged.session?.user) {
        authError(res, 401, exchanged.error || 'Google sign-in could not be confirmed', 'PKCE_FAILED');
        return;
      }
      setSessionCookies(req, res, exchanged.session, true);
      appendSetCookie(res, clearCookie(PKCE_COOKIE, cookieDomain(req)));
      await ensureBridgingAccount(exchanged.session.user);
      sendJson(res, 200, { ok: true, next: pkce.next, user: toBetterUser(exchanged.session.user) });
      return;
    }

    if (path === 'request-password-reset' || path === 'forget-password' || path === 'email-otp/send-verification-otp') {
      const email = String(body.email ?? '').trim();
      if (!email) {
        authError(res, 400, 'Email is required');
        return;
      }
      const { error } = await anonClient.auth.resetPasswordForEmail(email, {
        redirectTo: `${publicOrigin(req)}/forgot-password`,
      });
      if (error) {
        authError(res, 400, error.message);
        return;
      }
      sendJson(res, 200, { status: true, message: 'If that email exists, a reset link was sent.' });
      return;
    }

    if (path === 'reset-password') {
      const { session } = await resolveSession(req);
      const token = body.token;
      const newPassword = String(body.newPassword ?? body.password ?? '');
      if (!newPassword) {
        authError(res, 400, 'New password is required');
        return;
      }
      if (!session && !token) {
        authError(res, 401, 'Reset session missing. Use the link from your email.');
        return;
      }
      const client = createClient(
        process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? '',
        process.env.SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_ANON_KEY ?? '',
        {
          auth: { persistSession: false, autoRefreshToken: false },
          global: session ? { headers: { Authorization: `Bearer ${session.access_token}` } } : undefined,
        }
      );
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) {
        authError(res, 400, error.message);
        return;
      }
      sendJson(res, 200, { status: true });
      return;
    }

    authError(res, 404, `Auth route not implemented: ${path}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Something went wrong. Please try again.';
    authError(res, 500, message, 'INTERNAL');
  }
}
