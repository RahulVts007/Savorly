// Run against a disposable, migrated test database, never production.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const base = process.env.TEST_API_URL || 'http://localhost:5000/api';
const seed = randomUUID().slice(0, 8);
const password = 'testing-only-123';
let token = '';

async function request(path, method = 'GET', body, status = 200, auth = token) {
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: 'Bearer ' + auth } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const result = response.status === 204 ? null : await response.json();
  assert.equal(response.status, status, path + ': ' + JSON.stringify(result));
  return result;
}
const day = (offset) => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
const account = { name: 'Test Cook', email: seed + '@example.test', password };
const rice = { name: 'Rice', quantity: 100, unit: 'g' };

await request('/health');
await request('/pantry', 'GET', undefined, 401);
const registered = await request('/register', 'POST', account);
token = registered.token;
await request('/register', 'POST', account, 409);
await request('/login', 'POST', { email: account.email, password: 'wrong-password' }, 401);
for (let i = 0; i < 16; i++) await request('/login', 'POST', account);
assert.equal((await request('/me')).name, account.name);
assert.equal(
  (await request('/me', 'PUT', { name: 'Updated Cook', diet: 'Vegetarian', allergies: '', servings: 6 }))
    .preferences.servings,
  6,
);
console.log('PASS: registration, authentication, successful-login rate limit and settings');

const pantry = await request('/pantry', 'POST', { ...rice, expiry: day(1) }, 201);
await request('/pantry/' + pantry.id, 'PUT', { ...rice, quantity: 150, expiry: day(1) });
assert.equal((await request('/pantry'))[0].quantity, 150);
const recipe = await request(
  '/recipes',
  'POST',
  { name: 'Rice bowl', servings: 4, ingredients: [rice], instructions: ['Cook rice'] },
  201,
);
await request('/recipes/' + recipe.id, 'PUT', { ...recipe, favorite: true });
assert.equal((await request('/recipes'))[0].favorite, true);
await request('/recipes', 'POST', { name: 'Bad', servings: 4, ingredients: [], instructions: ['Cook'] }, 400);
const meal = await request(
  '/meals',
  'POST',
  { date: day(5), meal: 'Lunch', recipeId: recipe.id, servings: 8 },
  201,
);
await request('/meals', 'POST', { date: day(5), meal: 'Lunch', recipeId: recipe.id, servings: 0 }, 400);
await request('/meals/' + meal.id, 'PUT', { ...meal, servings: 6 });
const range = { start: day(4), end: day(6) };
const preview = await request('/shopping/from-plan', 'POST', range);
assert.deepEqual(preview, [{ ...rice, quantity: 150 }]);
const existing = await request('/shopping', 'POST', { ...rice, quantity: 50 }, 201);
assert.deepEqual(await request('/shopping/from-plan', 'POST', range), [{ ...rice, quantity: 100 }]);
await Promise.all([
  request('/shopping/from-plan/add', 'POST', range),
  request('/shopping/from-plan/add', 'POST', range),
]);
const list = await request('/shopping');
assert.equal(list.length, 1);
assert.equal(list[0].quantity, 150);
assert.deepEqual(await request('/shopping/from-plan', 'POST', range), []);
await request('/shopping/' + existing.id, 'PUT', { ...list[0], checked: true });
assert.equal((await request('/shopping'))[0].checked, true);
assert.deepEqual(await request('/shopping/from-plan', 'POST', range), [{ ...rice, quantity: 150 }]);
console.log(
  'PASS: pantry CRUD, recipe favorites, meal scaling, expiry, shopping reconciliation and concurrent confirmation',
);

const other = await request('/register', 'POST', { ...account, email: seed + '-other@example.test' });
assert.deepEqual(await request('/pantry', 'GET', undefined, 200, other.token), []);
await request('/pantry/' + pantry.id, 'PUT', rice, 404, other.token);
await request('/recipes/' + recipe.id, 'DELETE', undefined, 404, other.token);
await request(
  '/meals',
  'POST',
  { date: day(5), meal: 'Lunch', recipeId: recipe.id, servings: 4 },
  400,
  other.token,
);
await request('/recipes/' + recipe.id, 'DELETE', undefined, 204);
assert.deepEqual(await request('/meals'), []);
await request('/shopping/' + existing.id, 'DELETE', undefined, 204);
await request('/pantry/' + pantry.id, 'DELETE', undefined, 204);
console.log('PASS: account isolation, record deletion and recipe-to-meal cleanup');

if (process.env.TEST_MOCK_GEMINI === '1') {
  for (const servings of [4, 8]) {
    const generated = await request('/generate', 'POST', { ingredients: 'Rice', servings });
    assert.equal(generated.servings, servings);
    assert.ok(generated.ingredients.length);
  }
  console.log('PASS: AI generation API with deterministic provider mock');
}
console.log('All API smoke checks passed.');
