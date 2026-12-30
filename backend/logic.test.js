import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missingIngredients, validRecipe } from './logic.js';
const rice = { name: 'Rice', quantity: 200, unit: 'g' };
test('combines meals and subtracts pantry', () =>
  assert.deepEqual(
    missingIngredients(
      [{ ingredients: [rice] }, { ingredients: [rice] }],
      [{ ...rice, quantity: 150 }],
      '2026-01-01',
    ),
    [{ ...rice, quantity: 250 }],
  ));
test('ignores expired stock and different units', () =>
  assert.deepEqual(
    missingIngredients(
      [{ ingredients: [rice] }],
      [
        { ...rice, expiry: '2025-01-01' },
        { ...rice, unit: 'kg' },
      ],
      '2026-01-01',
    ),
    [rice],
  ));
test('fully stocked recipe needs no purchases', () =>
  assert.deepEqual(missingIngredients([{ ingredients: [rice] }], [rice]), []));
test('validates recipe structure', () => {
  const r = { name: 'Rice', servings: 2, ingredients: [rice], instructions: ['Cook rice'] };
  assert.ok(validRecipe(r));
  assert.ok(!validRecipe({ ...r, servings: 0 }));
  assert.ok(!validRecipe({ ...r, ingredients: [{ ...rice, quantity: -1 }] }));
});

test('rounds before filtering floating point leftovers', () => {
  const oil = { name: 'Oil', unit: 'l' };
  assert.deepEqual(
    missingIngredients(
      [{ ingredients: [{ ...oil, quantity: 0.1 }, { ...oil, quantity: 0.2 }, rice] }],
      [{ ...oil, quantity: 0.3 }],
    ),
    [rice],
  );
});
test('stock expiring before a later meal cannot be used for it', () => {
  assert.deepEqual(
    missingIngredients(
      [{ date: '2027-01-05', ingredients: [rice] }],
      [{ ...rice, expiry: '2027-01-02' }],
      '2027-01-01',
    ),
    [rice],
  );
});
test('consumes earliest expiry first regardless of meal order', () => {
  const meals = [
    { date: '2027-01-05', ingredients: [rice] },
    { date: '2027-01-01', ingredients: [rice] },
  ];
  assert.deepEqual(
    missingIngredients(meals, [{ ...rice }, { ...rice, expiry: '2027-01-01' }], '2027-01-01'),
    [],
  );
  assert.deepEqual(missingIngredients(meals, [{ ...rice, expiry: '2027-01-01' }], '2027-01-01'), [rice]);
});
test('existing unchecked shopping stock reduces shortages but checked stock does not', () => {
  assert.deepEqual(
    missingIngredients([{ ingredients: [rice] }], [], '2027-01-01', [
      { ...rice, quantity: 80 },
      { ...rice, checked: true },
    ]),
    [{ ...rice, quantity: 120 }],
  );
});
test('meal servings scale quantities and old meals use recipe default', async () => {
  const { plannedRecipes } = await import('./logic.js');
  const recipe = { id: 'r', servings: 4, ingredients: [rice] };
  const meals = [
    { recipeId: 'r', date: '2027-01-01', servings: 6 },
    { recipeId: 'r', date: '2027-01-02' },
  ];
  assert.deepEqual(
    missingIngredients(plannedRecipes(meals, [recipe], '2027-01-01', '2027-01-02'), [], '2027-01-01'),
    [{ ...rice, quantity: 500 }],
  );
});
