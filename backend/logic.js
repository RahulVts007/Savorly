export const normalize = (value) => String(value).trim().toLowerCase();
export const today = () => new Date().toISOString().slice(0, 10);
const ingredientKey = (item) => `${normalize(item.name)}|${normalize(item.unit)}`;
const rounded = (value) => Math.round(value * 1000) / 1000;

export function missingIngredients(recipes, pantry, date = today(), shopping = []) {
  const stock = new Map();
  const totals = new Map();

  // Use the stock that expires first, and never count the same stock twice.
  for (const item of [...pantry].sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'))) {
    const key = ingredientKey(item);
    if (!stock.has(key)) stock.set(key, []);
    stock.get(key).push({ ...item, quantity: Number(item.quantity) });
  }
  for (const recipe of [...recipes].sort((a, b) => (a.date || date).localeCompare(b.date || date))) {
    const mealDate = recipe.date && recipe.date > date ? recipe.date : date;
    for (const item of recipe.ingredients) {
      const key = ingredientKey(item);
      let needed = Number(item.quantity);
      for (const available of stock.get(key) || []) {
        if (available.expiry && available.expiry < mealDate) continue;
        const used = Math.min(needed, available.quantity);
        available.quantity -= used;
        needed -= used;
        if (needed <= 0) break;
      }
      const old = totals.get(key) || { ...item, quantity: 0 };
      old.quantity += needed;
      totals.set(key, old);
    }
  }

  // Unchecked shopping items represent groceries already on the list.
  for (const item of shopping) {
    const total = totals.get(ingredientKey(item));
    if (total && !item.checked) total.quantity -= Number(item.quantity);
  }
  return [...totals.values()]
    .map((item) => ({ ...item, quantity: rounded(item.quantity) }))
    .filter((item) => item.quantity > 0);
}

export function plannedRecipes(meals, recipes, start, end) {
  return meals
    .filter((meal) => meal.date >= start && meal.date <= end)
    .flatMap((meal) => {
      const recipe = recipes.find((r) => r.id === meal.recipeId);
      if (!recipe) return [];
      const scale = (meal.servings ?? recipe.servings) / recipe.servings;
      return [
        {
          date: meal.date,
          ingredients: recipe.ingredients.map((item) => ({
            ...item,
            quantity: item.quantity * scale,
          })),
        },
      ];
    });
}

export function validIngredient(x) {
  return (
    x &&
    typeof x.name === 'string' &&
    x.name.trim().length > 0 &&
    x.name.length <= 120 &&
    typeof x.unit === 'string' &&
    x.unit.trim().length > 0 &&
    x.unit.length <= 30 &&
    typeof x.quantity === 'number' &&
    Number.isFinite(x.quantity) &&
    x.quantity > 0 &&
    x.quantity <= 100000
  );
}
export const validServings = (value) => Number.isInteger(value) && value >= 1 && value <= 30;
export function validRecipe(x) {
  return (
    x &&
    typeof x.name === 'string' &&
    x.name.trim() &&
    x.name.length <= 120 &&
    Array.isArray(x.ingredients) &&
    x.ingredients.length > 0 &&
    x.ingredients.length <= 100 &&
    x.ingredients.every(validIngredient) &&
    Array.isArray(x.instructions) &&
    x.instructions.length > 0 &&
    x.instructions.length <= 50 &&
    x.instructions.every((s) => typeof s === 'string' && s.trim() && s.length <= 2000) &&
    validServings(x.servings)
  );
}
