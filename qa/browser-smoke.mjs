// Run against a locally running frontend and a disposable test backend with the Gemini mock.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const btn = (name) => page.getByRole('button', { name, exact: true });
const go = async (name) => {
  console.log('Checking ' + name);
  await btn(name).click();
  await page.waitForTimeout(150);
};
const busy = async () => {
  await page.locator('fieldset.workspace:not([disabled])').waitFor();
};
const day = (offset) => new Date(Date.now() + offset * 86400000).toLocaleDateString('en-CA');
const text = async (value) => {
  await page.getByText(value, { exact: false }).first().waitFor();
};
try {
  await page.goto(process.env.TEST_FRONTEND_URL || 'http://localhost:5173');
  await btn('New here? Create account').click();
  await page.getByLabel('Name', { exact: true }).fill('Browser Cook');
  const email = randomUUID() + '@example.test';
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill('testing-only-123');
  await btn('Create account').click();
  await text('Welcome, Browser Cook.');
  await go('Pantry');
  await page.getByLabel('Ingredient', { exact: true }).fill('Rice');
  await page.getByLabel('Quantity', { exact: true }).fill('150');
  await page.getByLabel('Expiry', { exact: true }).fill(day(-1));
  await btn('Add item').click();
  await busy();
  await text('Expired');
  await btn('Edit').click();
  await btn('Delete').click();
  await busy();
  assert.equal(await btn('Add item').count(), 1);
  await page.getByLabel('Ingredient', { exact: true }).fill('Rice');
  await page.getByLabel('Quantity', { exact: true }).fill('200');
  await page.getByLabel('Expiry', { exact: true }).fill(day(1));
  await btn('Add item').click();
  await busy();
  await go('Dashboard');
  await text('Use these first');
  await go('Generate');
  await btn('Use pantry (soonest expiry first)').click();
  assert.match(await page.getByLabel('Available ingredients').inputValue(), /200 g Rice/);
  await btn('Generate recipe').click();
  await busy();
  await text('AI rice');
  const servings = page.getByLabel('Servings', { exact: true });
  assert.equal(await servings.nth(1).inputValue(), '4');
  await servings.nth(1).fill('');
  await servings.nth(1).press('6');
  assert.equal(await servings.nth(1).inputValue(), '6');
  await servings.nth(0).fill('8');
  await btn('Generate recipe').click();
  await busy();
  assert.equal(await servings.nth(1).inputValue(), '8');
  await btn('Cooking mode').click();
  await text('Step 1 of 2');
  await btn('Next').click();
  await text('Step 2 of 2');
  await btn('Finish').click();
  await btn('Save recipe').click();
  await busy();
  await go('Recipes');
  await text('AI rice');
  await btn('Favorite').click();
  await busy();
  await page.getByLabel('Favorites only').check();
  await text('AI rice');
  await page.getByLabel('Search recipes').fill('zzz-no-match');
  await text('No matching recipes');
  await page.getByLabel('Search recipes').fill('');
  await page.getByLabel('Favorites only').uncheck();
  await btn('Create recipe manually').click();
  await page.getByLabel('Name', { exact: true }).fill('Manual rice');
  await page.getByLabel('Ingredients (name, quantity, unit — one per line)').fill('Salt, to taste');
  await page.getByLabel('Instructions (one step per line)').fill('Cook rice');
  await btn('Save').click();
  await busy();
  await text('Invalid ingredient: Salt, to taste');
  await page.getByLabel('Ingredients (name, quantity, unit — one per line)').fill('Rice, 200, g');
  await btn('Save').click();
  await busy();
  await text('Manual rice');
  await go('Meal planner');
  await page.getByLabel('Date', { exact: true }).fill(day(5));
  await page.locator('select[name=recipeId]').selectOption({ label: 'Manual rice' });
  await page.getByLabel('Servings', { exact: true }).fill('6');
  await btn('Plan meal').click();
  await busy();
  await text('6 servings');
  await btn('Edit').click();
  await page.getByLabel('Servings', { exact: true }).fill('8');
  await btn('Update meal').click();
  await busy();
  await text('8 servings');
  await go('Shopping list');
  await page.getByLabel('From', { exact: true }).fill(day(4));
  await page.getByLabel('To', { exact: true }).fill(day(6));
  await btn('Calculate missing items').click();
  await busy();
  await text('400 g');
  await btn('Add to shopping list').click();
  await busy();
  await text('Shopping list updated.');
  await btn('Calculate missing items').click();
  await busy();
  await text('No missing items.');
  await page.getByLabel('Check Rice').click();
  await busy();
  assert.equal(await page.getByLabel('Check Rice').isChecked(), true);
  await go('Settings');
  await page.getByLabel('Name', { exact: true }).fill('Updated Browser Cook');
  await btn('Save preferences').click();
  await busy();
  await text('Preferences saved.');
  await go('Dashboard');
  await text('Welcome, Updated Browser Cook.');
  await page.screenshot({ path: 'dashboard-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 375, height: 812 });
  for (const name of [
    'Dashboard',
    'Pantry',
    'Generate',
    'Recipes',
    'Meal planner',
    'Shopping list',
    'Settings',
  ]) {
    await go(name);
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      name + ' overflows mobile viewport',
    );
  }
  await page.screenshot({ path: 'settings-mobile.png', fullPage: true });
  await btn('Sign out').click();
  await text('Welcome back');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill('testing-only-123');
  await btn('Sign in').click();
  await text('Welcome, Updated Browser Cook.');
  await page.reload();
  await text('Welcome, Updated Browser Cook.');
  assert.deepEqual(errors, []);
  console.log(
    'PASS: browser registration, dashboard, pantry edit/delete, AI regeneration and serving input, cooking mode, recipes, filtering, meal editing, shopping, settings, mobile overflow, logout/login and reload persistence',
  );
} finally {
  await browser.close();
}
