export const normalize = value => String(value).trim().toLowerCase();
export const today = () => new Date().toISOString().slice(0, 10);
export function missingIngredients(recipes, pantry, date = today()) {
  const totals = new Map();
  for (const recipe of recipes) for (const item of recipe.ingredients) {
    const key = `${normalize(item.name)}|${normalize(item.unit)}`;
    const old = totals.get(key) || { ...item, quantity: 0 };
    old.quantity += Number(item.quantity); totals.set(key, old);
  }
  for (const item of pantry) {
    if (item.expiry && item.expiry < date) continue;
    const key = `${normalize(item.name)}|${normalize(item.unit)}`;
    if (totals.has(key)) totals.get(key).quantity -= Number(item.quantity);
  }
  return [...totals.values()].filter(x => x.quantity > 0).map(x => ({ ...x, quantity: Math.round(x.quantity * 1000) / 1000 }));
}
export function validIngredient(x) { return x && typeof x.name === 'string' && x.name.trim().length > 0 && x.name.length <= 120 && typeof x.unit === 'string' && x.unit.trim().length > 0 && x.unit.length <= 30 && typeof x.quantity === 'number' && Number.isFinite(x.quantity) && x.quantity > 0 && x.quantity <= 100000; }
export function validRecipe(x) { return x && typeof x.name === 'string' && x.name.trim() && x.name.length <= 120 && Array.isArray(x.ingredients) && x.ingredients.length > 0 && x.ingredients.length <= 100 && x.ingredients.every(validIngredient) && Array.isArray(x.instructions) && x.instructions.length > 0 && x.instructions.length <= 50 && x.instructions.every(s => typeof s === 'string' && s.trim() && s.length <= 2000) && Number.isInteger(x.servings) && x.servings >= 1 && x.servings <= 30; }
