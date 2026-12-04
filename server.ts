import express from 'express';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import cors from 'cors';
import crypto from 'crypto';

dotenv.config();

const app = express();
const PORT = 3000;

const SUPABASE_PROJECT_NAME = 'nails-by-diva';
const SUPABASE_PROJECT_REF = 'stkoctnsbmgxrvpfmozo';
const DEFAULT_SUPABASE_URL = `https://${SUPABASE_PROJECT_REF}.supabase.co`;

function normalizeServerSupabaseUrl(raw?: string): string {
  if (!raw) return DEFAULT_SUPABASE_URL;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.hostname.endsWith('.supabase.co')) {
      return parsed.origin;
    }
    return DEFAULT_SUPABASE_URL;
  } catch {
    return DEFAULT_SUPABASE_URL;
  }
}

const supabaseUrl = normalizeServerSupabaseUrl(
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
);

// Server-side Admin Passcode & Session Signing
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
let claimedAdminHash: { salt: string; hash: string } | null = null;

function hashPassword(password: string, salt?: string): { salt: string; hash: string } {
  const usedSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, usedSalt, 64).toString('hex');
  return { salt: usedSalt, hash: derived };
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function signAdminToken(): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      exp: Date.now() + 1000 * 60 * 60 * 12 // 12h
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string): boolean {
  try {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return false;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(payload)
      .digest('base64url');
    if (!safeEqual(sig, expectedSig)) return false;
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return (
      decoded.role === 'admin' &&
      typeof decoded.exp === 'number' &&
      decoded.exp > Date.now()
    );
  } catch {
    return false;
  }
}

app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '10mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    project: SUPABASE_PROJECT_NAME,
    supabaseRef: SUPABASE_PROJECT_REF,
    supabaseUrl
  });
});

// Admin Auth Routes (passcode stays exclusively on the server)
app.get('/api/admin/status', (_req, res) => {
  const usingEnv = Boolean(
    process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0
  );
  const configured = usingEnv || claimedAdminHash !== null;
  res.json({ configured, usingEnv });
});

app.post('/api/admin/claim', (req, res) => {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return res
      .status(409)
      .json({ error: 'La clave de administrador ya está configurada en el servidor.' });
  }
  if (claimedAdminHash !== null) {
    return res
      .status(409)
      .json({ error: 'La clave de administrador ya fue registrada.' });
  }
  const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
  if (password.length < 4) {
    return res
      .status(400)
      .json({ error: 'La clave debe tener al menos 4 caracteres.' });
  }
  claimedAdminHash = hashPassword(password);
  const token = signAdminToken();
  return res.json({ token });
});

app.post('/api/admin/login', (req, res) => {
  const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
  if (!password) {
    return res.status(400).json({ error: 'Ingresa tu clave de acceso.' });
  }

  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    if (!safeEqual(password, envPass)) {
      return res.status(401).json({ error: 'Clave de administrador incorrecta.' });
    }
    return res.json({ token: signAdminToken() });
  }

  if (!claimedAdminHash) {
    return res
      .status(412)
      .json({ error: 'Primero configura una clave de administrador.' });
  }

  const candidate = hashPassword(password, claimedAdminHash.salt);
  if (!safeEqual(candidate.hash, claimedAdminHash.hash)) {
    return res.status(401).json({ error: 'Clave de administrador incorrecta.' });
  }

  return res.json({ token: signAdminToken() });
});

app.post('/api/admin/verify', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : '';
  if (!token || !verifyAdminToken(token)) {
    return res.status(401).json({ valid: false });
  }
  return res.json({ valid: true });
});

// Vite middleware for development / static build serving in production
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static('dist'));
    app.get('*', (_req, res) => {
      res.sendFile('dist/index.html', { root: '.' });
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
