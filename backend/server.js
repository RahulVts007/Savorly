import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { pool } from './config/db.js';
import {
  validIngredient,
  validRecipe,
  missingIngredients,
  plannedRecipes,
  validServings,
  normalize,
  today,
} from './logic.js';
const app = express();
const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32 || !process.env.DATABASE_URL)
  throw new Error('Set DATABASE_URL and a JWT_SECRET of at least 32 characters');
// Configure only when the API sits behind a known number of trusted proxies.
const proxyHops = Number(process.env.TRUST_PROXY_HOPS || 0);
if (!Number.isInteger(proxyHops) || proxyHops < 0) throw new Error('Invalid TRUST_PROXY_HOPS');
app.set('trust proxy', proxyHops);
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:5173' }));
app.use(express.json({ limit: '100kb' }));
const fail = (res, status, message) => res.status(status).json({ message });
const attempts = new Map();
function limit(bucket, { max = 15, byUser = false, skipSuccessful = false } = {}) {
  return (req, res, next) => {
    const key = bucket + ':' + (byUser ? req.userId : req.ip);
    const now = Date.now();
    let entry = attempts.get(key);
    if (!entry || entry.until <= now) {
      entry = { count: 0, until: now + 60000 };
      attempts.set(key, entry);
    }
    if (entry.count >= max) {
      res.set('Retry-After', String(Math.ceil((entry.until - now) / 1000)));
      return fail(res, 429, 'Too many requests. Try again in a minute.');
    }
    entry.count++;
    if (skipSuccessful)
      res.on('finish', () => {
        if (res.statusCode < 400) entry.count--;
      });
    next();
  };
}
setInterval(() => {
  for (const [key, value] of attempts) if (value.until < Date.now()) attempts.delete(key);
}, 60000).unref();
const publicUser = ({ id, email, name, preferences }) => ({ id, email, name, preferences });
function session(res, user) {
  res.json({
    user: publicUser(user),
    token: jwt.sign({ id: user.id }, secret, { expiresIn: '1d', algorithm: 'HS256' }),
  });
}
app.get('/api/health', async (req, res) => {
  await pool.query('SELECT 1');
  res.json({ ok: true });
});
app.post('/api/register', limit('register'), async (req, res) => {
  const { name, email, password } = req.body;
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 100 ||
    typeof email !== 'string' ||
    email.length > 254 ||
    !/^\S+@\S+\.\S+$/.test(email) ||
    typeof password !== 'string' ||
    password.length < 8 ||
    Buffer.byteLength(password) > 72
  )
    return fail(res, 400, 'Enter a name, valid email and password of 8–72 bytes.');
  const result = await pool.query(
    'INSERT INTO savorly_users(name,email,password_hash) VALUES($1,$2,$3) ON CONFLICT(email) DO NOTHING RETURNING *',
    [name.trim(), email.trim().toLowerCase(), await bcrypt.hash(password, 12)],
  );
  if (!result.rowCount) return fail(res, 409, 'Email already registered');
  session(res, result.rows[0]);
});
app.post('/api/login', limit('login', { skipSuccessful: true }), async (req, res) => {
  const { email, password } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string' || Buffer.byteLength(password) > 72)
    return fail(res, 400, 'Invalid credentials');
  const { rows } = await pool.query('SELECT * FROM savorly_users WHERE email=$1', [
    email.trim().toLowerCase(),
  ]);
  if (!rows[0] || !(await bcrypt.compare(password, rows[0].password_hash)))
    return fail(res, 401, 'Invalid credentials');
  session(res, rows[0]);
});
app.use('/api', (req, res, next) => {
  try {
    req.userId = jwt.verify(req.headers.authorization?.split(' ')[1], secret, { algorithms: ['HS256'] }).id;
    next();
  } catch {
    return fail(res, 401, 'Please sign in');
  }
});
app.get('/api/me', async (req, res) => {
  const { rows } = await pool.query('SELECT * FROM savorly_users WHERE id=$1', [req.userId]);
  if (!rows[0]) return fail(res, 401, 'Account not found');
  res.json(publicUser(rows[0]));
});
app.put('/api/me', async (req, res) => {
  const { name, diet = '', allergies = '', servings = 4 } = req.body;
  if (
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 100 ||
    typeof diet !== 'string' ||
    diet.length > 500 ||
    typeof allergies !== 'string' ||
    allergies.length > 500 ||
    !Number.isInteger(servings) ||
    servings < 1 ||
    servings > 30
  )
    return fail(res, 400, 'Invalid preferences');
  const { rows } = await pool.query(
    'UPDATE savorly_users SET name=$1,preferences=$2 WHERE id=$3 RETURNING *',
    [name.trim(), { diet, allergies, servings }, req.userId],
  );
  res.json(publicUser(rows[0]));
});
const kinds = ['pantry', 'recipes', 'shopping', 'meals'];
const list = async (id, kind, db = pool) =>
  (
    await db.query(
      'SELECT id,data FROM savorly_items WHERE user_id=$1 AND kind=$2 ORDER BY created_at DESC',
      [id, kind],
    )
  ).rows.map((r) => ({ ...r.data, id: r.id }));
const dateOk = (x) =>
  typeof x === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(x) &&
  !isNaN(Date.parse(x)) &&
  new Date(x).toISOString().slice(0, 10) === x;
async function validate(kind, data, userId) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  if (kind === 'recipes') return validRecipe(data);
  if (kind === 'pantry' || kind === 'shopping')
    return validIngredient(data) && (!data.expiry || dateOk(data.expiry));
  if (kind === 'meals')
    return (
      (data.servings === undefined || validServings(data.servings)) &&
      dateOk(data.date) &&
      ['Breakfast', 'Lunch', 'Dinner'].includes(data.meal) &&
      (await list(userId, 'recipes')).some((r) => r.id === data.recipeId)
    );
  return false;
}
app.post('/api/generate', limit('generate', { byUser: true }), async (req, res) => {
  const { ingredients, servings = 4, cuisine = '', diet = '', allergies = '' } = req.body;
  if (
    typeof ingredients !== 'string' ||
    !ingredients.trim() ||
    ingredients.length > 4000 ||
    !Number.isInteger(servings) ||
    servings < 1 ||
    servings > 30 ||
    [cuisine, diet, allergies].some((x) => typeof x !== 'string' || x.length > 500)
  )
    return fail(res, 400, 'Invalid recipe request');
  if (!process.env.GEMINI_API_KEY)
    return fail(res, 503, 'Configure GEMINI_API_KEY on the server, or create a recipe manually.');
  const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `Create one practical recipe using this input: ${JSON.stringify({ ingredients, servings, cuisine, diet, allergies })}. Respect dietary restrictions and allergies. Return JSON only with name, servings (integer), ingredients (array of name, quantity positive number, unit), instructions (array of strings).`,
              },
            ],
          },
        ],
        generationConfig: { responseMimeType: 'application/json' },
      }),
      signal: AbortSignal.timeout(45000),
    },
  ).catch(() => null);
  if (!response?.ok) return fail(res, 502, 'AI provider unavailable. Check server configuration.');
  const result = await response.json();
  let recipe;
  try {
    recipe = JSON.parse(result.candidates[0].content.parts[0].text);
  } catch {
    return fail(res, 502, 'AI returned an unreadable recipe');
  }
  if (!validRecipe(recipe)) return fail(res, 502, 'AI returned an invalid recipe. Try again.');
  if (recipe.servings !== servings)
    return fail(res, 502, 'AI returned a different serving size. Please try again.');
  res.json(recipe);
});
const validRange = ({ start, end }) => dateOk(start) && dateOk(end) && start <= end;
async function shoppingShortages(userId, range, db = pool) {
  const meals = await list(userId, 'meals', db);
  const recipes = await list(userId, 'recipes', db);
  const pantry = await list(userId, 'pantry', db);
  const shopping = await list(userId, 'shopping', db);
  const selected = plannedRecipes(meals, recipes, range.start, range.end);
  return { shopping, missing: missingIngredients(selected, pantry, today(), shopping) };
}

app.post('/api/shopping/from-plan', async (req, res) => {
  if (!validRange(req.body || {})) return fail(res, 400, 'Invalid date range');
  const { missing } = await shoppingShortages(req.userId, req.body);
  res.json(missing);
});

// Recalculate on confirmation rather than trusting a possibly stale preview.
// Lock the account to prevent simultaneous confirmations from adding duplicates.
app.post('/api/shopping/from-plan/add', async (req, res) => {
  if (!validRange(req.body || {})) return fail(res, 400, 'Invalid date range');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT id FROM savorly_users WHERE id=$1 FOR UPDATE', [req.userId]);
    const { shopping, missing } = await shoppingShortages(req.userId, req.body, client);
    for (const item of missing) {
      let quantity = item.quantity;
      const existing = shopping.find(
        (x) =>
          !x.checked &&
          normalize(x.name) === normalize(item.name) &&
          normalize(x.unit) === normalize(item.unit) &&
          x.quantity < 100000,
      );
      if (existing) {
        const add = Math.min(quantity, 100000 - existing.quantity);
        await client.query('UPDATE savorly_items SET data=$1 WHERE id=$2 AND user_id=$3 AND kind=$4', [
          { ...existing, quantity: Math.round((existing.quantity + add) * 1000) / 1000 },
          existing.id,
          req.userId,
          'shopping',
        ]);
        quantity = Math.round((quantity - add) * 1000) / 1000;
      }
      while (quantity > 0) {
        const chunk = Math.min(quantity, 100000);
        await client.query('INSERT INTO savorly_items(user_id,kind,data) VALUES($1,$2,$3)', [
          req.userId,
          'shopping',
          { ...item, quantity: chunk },
        ]);
        quantity = Math.round((quantity - chunk) * 1000) / 1000;
      }
    }
    await client.query('COMMIT');
    res.json({ added: missing.length });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
});
app.get('/api/:kind', async (req, res) => {
  if (!kinds.includes(req.params.kind)) return fail(res, 404, 'Not found');
  res.json(await list(req.userId, req.params.kind));
});
app.post('/api/:kind', async (req, res) => {
  const { kind } = req.params;
  const data = req.body;
  if (!(await validate(kind, data, req.userId)))
    return fail(
      res,
      400,
      kind === 'recipes'
        ? 'Enter a recipe name, 1–30 servings, at least one instruction and ingredients with positive quantities and units.'
        : kind === 'meals'
          ? 'Choose a saved recipe, valid date, meal and 1–30 servings.'
          : 'Enter an ingredient name, unit and positive quantity (up to 100000).',
    );
  const { rows } = await pool.query(
    'INSERT INTO savorly_items(user_id,kind,data) VALUES($1,$2,$3) RETURNING id',
    [req.userId, kind, data],
  );
  res.status(201).json({ ...data, id: rows[0].id });
});
app.put('/api/:kind/:id', async (req, res) => {
  const { kind, id } = req.params;
  if (!(await validate(kind, req.body, req.userId)))
    return fail(
      res,
      400,
      kind === 'recipes'
        ? 'Enter a recipe name, 1–30 servings, at least one instruction and ingredients with positive quantities and units.'
        : kind === 'meals'
          ? 'Choose a saved recipe, valid date, meal and 1–30 servings.'
          : 'Enter an ingredient name, unit and positive quantity (up to 100000).',
    );
  const result = await pool.query(
    'UPDATE savorly_items SET data=$1 WHERE id=$2 AND user_id=$3 AND kind=$4 RETURNING id',
    [req.body, id, req.userId, kind],
  );
  if (!result.rowCount) return fail(res, 404, 'Item not found');
  res.json({ ...req.body, id });
});
app.delete('/api/:kind/:id', async (req, res) => {
  const { kind, id } = req.params;
  if (!kinds.includes(kind)) return fail(res, 404, 'Not found');
  const result = await pool.query('DELETE FROM savorly_items WHERE id=$1 AND user_id=$2 AND kind=$3', [
    id,
    req.userId,
    kind,
  ]);
  if (!result.rowCount) return fail(res, 404, 'Item not found');
  if (kind === 'recipes')
    await pool.query("DELETE FROM savorly_items WHERE user_id=$1 AND kind='meals' AND data->>'recipeId'=$2", [
      req.userId,
      id,
    ]);
  res.status(204).end();
});
app.use((err, req, res, next) => {
  console.error(err.message);
  fail(res, err.status === 400 || err.code === '22P02' ? 400 : 500, 'Request failed');
});
app.listen(process.env.PORT || 5000, () => console.log('Savorly API ready'));
