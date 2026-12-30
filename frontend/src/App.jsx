import { useState, useEffect } from 'react';
import {
  ChefHat,
  LayoutDashboard,
  Carrot,
  BookOpen,
  CalendarDays,
  ShoppingBasket,
  Settings,
  LogOut,
  Sparkles,
} from 'lucide-react';
const base = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
async function api(path, method = 'GET', body) {
  const response = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${sessionStorage.getItem('token') || ''}`,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    if (response.status === 401 && sessionStorage.getItem('token')) {
      sessionStorage.removeItem('token');
      location.reload();
    }
    throw new Error((await response.json()).message || 'Request failed');
  }
  return response.status === 204 ? null : response.json();
}
const date = () => new Date().toLocaleDateString('en-CA');
const blank = { name: '', quantity: 1, unit: 'g', expiry: '' };
const nav = [
  ['Dashboard', LayoutDashboard],
  ['Pantry', Carrot],
  ['Generate', Sparkles],
  ['Recipes', BookOpen],
  ['Meal planner', CalendarDays],
  ['Shopping list', ShoppingBasket],
  ['Settings', Settings],
];
function App() {
  const [user, setUser] = useState(null),
    [loading, setLoading] = useState(!!sessionStorage.getItem('token')),
    [page, setPage] = useState('Dashboard'),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [data, setData] = useState({ pantry: [], recipes: [], shopping: [], meals: [] });
  async function refresh() {
    const keys = ['pantry', 'recipes', 'shopping', 'meals'];
    const values = await Promise.all(keys.map((k) => api('/' + k)));
    setData(Object.fromEntries(keys.map((k, i) => [k, values[i]])));
  }
  useEffect(() => {
    if (sessionStorage.getItem('token'))
      api('/me')
        .then(setUser)
        .catch((e) => setError(e.message))
        .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    if (user) refresh().catch((e) => setError(e.message));
  }, [user]);
  async function run(fn) {
    setError('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function save(kind, item) {
    await api('/' + kind + (item.id ? '/' + item.id : ''), item.id ? 'PUT' : 'POST', item);
    await refresh();
  }
  async function remove(kind, id) {
    await api('/' + kind + '/' + id, 'DELETE');
    await refresh();
  }
  if (loading) return <main>Loading Savorly…</main>;
  if (!user) return <Auth error={error} busy={busy} run={run} onLogin={setUser} />;
  const expiryCutoff = new Date();
  expiryCutoff.setDate(expiryCutoff.getDate() + 3);
  const expired = data.pantry.filter((x) => x.expiry && x.expiry < date());
  const expiring = data.pantry
    .filter((x) => x.expiry && x.expiry >= date() && x.expiry <= expiryCutoff.toLocaleDateString('en-CA'))
    .sort((a, b) => a.expiry.localeCompare(b.expiry));
  return (
    <div className="shell">
      <aside>
        <div className="brand">
          <ChefHat /> Savorly
        </div>
        <small>YOUR KITCHEN COMPANION</small>
        <nav aria-label="Main navigation">
          {nav.map(([name, Icon]) => (
            <button
              key={name}
              aria-current={page === name ? 'page' : undefined}
              disabled={busy}
              className={page === name ? 'active' : ''}
              onClick={() => {
                setPage(name);
                setError('');
              }}
            >
              <Icon size={19} />
              {name}
            </button>
          ))}
        </nav>
        <button
          disabled={busy}
          onClick={() => {
            sessionStorage.removeItem('token');
            setPage('Dashboard');
            setError('');
            setUser(null);
            setData({ pantry: [], recipes: [], shopping: [], meals: [] });
          }}
        >
          <LogOut size={18} /> Sign out
        </button>
      </aside>
      <main>
        <header>
          <span>YOUR KITCHEN / {page.toUpperCase()}</span>
          <span>{user.name}</span>
        </header>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <fieldset disabled={busy} className="workspace" key={page}>
          {page === 'Dashboard' && (
            <>
              <div className="hero">
                <p>MAKE SOMETHING GOOD TODAY</p>
                <h1>Welcome, {user.name}.</h1>
                <p>Cook smarter. Waste less.</p>
                <button onClick={() => setPage('Generate')}>Find a recipe</button>
              </div>
              <div className="stats">
                {[
                  ['Pantry items', data.pantry.length],
                  ['Saved recipes', data.recipes.length],
                  ['Planned meals', data.meals.length],
                  ['Shopping items', data.shopping.filter((x) => !x.checked).length],
                ].map(([label, n]) => (
                  <section key={label}>
                    <small>{label}</small>
                    <h2>{n}</h2>
                  </section>
                ))}
              </div>
              <section>
                <h2>Use these first</h2>
                {expiring.length ? (
                  expiring.map((x) => (
                    <div className="item" key={x.id}>
                      <div>
                        <strong>{x.name}</strong>
                        <small>
                          {x.quantity} {x.unit}
                        </small>
                      </div>
                      <span className="tag soon">
                        {x.expiry === date() ? 'Expires today' : 'Expires ' + x.expiry}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="empty">No ingredients expiring soon.</p>
                )}
              </section>
              {expired.length > 0 && (
                <section>
                  <h2>Expired ingredients</h2>
                  {expired.map((x) => (
                    <div className="item" key={x.id}>
                      <div>
                        <strong>{x.name}</strong>
                        <small>
                          {x.quantity} {x.unit}
                        </small>
                      </div>
                      <span className="tag expired">Expired {x.expiry}</span>
                    </div>
                  ))}
                  <button className="secondary" onClick={() => setPage('Pantry')}>
                    Review pantry
                  </button>
                </section>
              )}
            </>
          )}
          {page === 'Pantry' && (
            <Inventory
              title="Your pantry"
              kind="pantry"
              items={data.pantry}
              save={save}
              remove={remove}
              run={run}
            />
          )}
          {page === 'Shopping list' && (
            <>
              <Inventory
                title="Shopping list"
                kind="shopping"
                items={data.shopping}
                save={save}
                remove={remove}
                run={run}
              />
              <PlanShopping run={run} refresh={refresh} />
            </>
          )}
          {page === 'Generate' && <Generate user={user} pantry={data.pantry} run={run} save={save} />}
          {page === 'Recipes' && (
            <Recipes items={data.recipes} pantry={data.pantry} run={run} save={save} remove={remove} />
          )}
          {page === 'Meal planner' && <Meals data={data} run={run} save={save} remove={remove} />}
          {page === 'Settings' && <Profile user={user} run={run} setUser={setUser} />}
        </fieldset>
        {busy && <p role="status">Working…</p>}
      </main>
    </div>
  );
}
function Auth({ error, busy, run, onLogin }) {
  const [register, setRegister] = useState(false);
  return (
    <div className="auth">
      <section>
        <div className="brand">
          <ChefHat /> Savorly
        </div>
        <h1>{register ? 'Create your kitchen' : 'Welcome back'}</h1>
        <p>Cook smarter. Waste less.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              const result = await api(register ? '/register' : '/login', 'POST', body);
              sessionStorage.setItem('token', result.token);
              onLogin(result.user);
            });
          }}
        >
          {register && (
            <label>
              Name
              <input name="name" required maxLength={100} />
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" required />
          </label>
          <label>
            Password
            <input name="password" type="password" required minLength={8} maxLength={72} />
          </label>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <button disabled={busy}>{register ? 'Create account' : 'Sign in'}</button>
        </form>
        <button className="secondary" onClick={() => setRegister(!register)}>
          {register ? 'Already registered? Sign in' : 'New here? Create account'}
        </button>
      </section>
    </div>
  );
}
function Inventory({ title, kind, items, save, remove, run }) {
  const [item, setItem] = useState(blank);
  const pantry = kind === 'pantry';
  return (
    <>
      <h1>{title}</h1>
      <section>
        <form
          className="inline"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await save(kind, { ...item, quantity: Number(item.quantity) });
              setItem(blank);
            });
          }}
        >
          <label>
            Ingredient
            <input required value={item.name} onChange={(e) => setItem({ ...item, name: e.target.value })} />
          </label>
          <label>
            Quantity
            <input
              type="number"
              min="0.001"
              step="any"
              required
              value={item.quantity}
              onChange={(e) => setItem({ ...item, quantity: e.target.value })}
            />
          </label>
          <label>
            Unit
            <input required value={item.unit} onChange={(e) => setItem({ ...item, unit: e.target.value })} />
          </label>
          {pantry && (
            <label>
              Expiry
              <input
                type="date"
                value={item.expiry || ''}
                onChange={(e) => setItem({ ...item, expiry: e.target.value })}
              />
            </label>
          )}
          <button>{item.id ? 'Update' : 'Add item'}</button>
          {item.id && (
            <button type="button" className="secondary" onClick={() => setItem(blank)}>
              Cancel
            </button>
          )}
        </form>
      </section>
      <section>
        {!items.length && <p>Nothing here yet. Add your first ingredient.</p>}
        {items.map((x) => (
          <div className="item" key={x.id}>
            {!pantry && (
              <input
                aria-label={'Check ' + x.name}
                type="checkbox"
                checked={!!x.checked}
                onChange={() => run(() => save(kind, { ...x, checked: !x.checked }))}
              />
            )}
            <div className={x.checked ? 'checked' : ''}>
              <strong>{x.name}</strong>
              <small>
                {x.quantity} {x.unit}
                {x.expiry ? ' · ' + x.expiry : ''}
              </small>
              {pantry && x.expiry && x.expiry < date() && <span className="tag expired">Expired</span>}
            </div>
            <button className="secondary" onClick={() => setItem(x)}>
              Edit
            </button>
            <button
              className="danger"
              onClick={() =>
                run(async () => {
                  await remove(kind, x.id);
                  if (item.id === x.id) setItem(blank);
                })
              }
            >
              Delete
            </button>
          </div>
        ))}
      </section>
    </>
  );
}
function Generate({ user, pantry, run, save }) {
  const [ingredients, setIngredients] = useState(''),
    [recipe, setRecipe] = useState(null),
    [generation, setGeneration] = useState(0),
    [servings, setServings] = useState(user.preferences?.servings || 4),
    [cuisine, setCuisine] = useState('');
  return (
    <>
      <h1>What's cooking?</h1>
      <section>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const next = await api('/generate', 'POST', {
                ingredients,
                servings: Number(servings),
                cuisine,
                diet: user.preferences?.diet || '',
                allergies: user.preferences?.allergies || '',
              });
              setRecipe(next);
              setGeneration((n) => n + 1);
            });
          }}
        >
          <label>
            Available ingredients
            <textarea
              required
              value={ingredients}
              onChange={(e) => setIngredients(e.target.value)}
              placeholder="Tomatoes, rice, onions…"
            />
          </label>
          <button
            type="button"
            className="secondary"
            onClick={() =>
              setIngredients(
                pantry
                  .filter((x) => !x.expiry || x.expiry >= date())
                  .sort((a, b) => (a.expiry || '9999').localeCompare(b.expiry || '9999'))
                  .map((x) => `${x.quantity} ${x.unit} ${x.name}`)
                  .join(', '),
              )
            }
          >
            Use pantry (soonest expiry first)
          </button>
          <label>
            Cuisine
            <input value={cuisine} onChange={(e) => setCuisine(e.target.value)} />
          </label>
          <label>
            Servings
            <input
              type="number"
              min="1"
              max="30"
              required
              value={servings}
              onChange={(e) => setServings(e.target.value)}
            />
          </label>
          <button>Generate recipe</button>
        </form>
        <small>
          AI recipes may contain errors. Check ingredients, allergies and cooking safety yourself.
        </small>
      </section>
      {recipe && (
        <section>
          <RecipeView key={generation} recipe={recipe} pantry={pantry} />
          <button
            onClick={() =>
              run(async () => {
                await save('recipes', recipe);
                setRecipe(null);
              })
            }
          >
            Save recipe
          </button>
        </section>
      )}
    </>
  );
}
function RecipeView({ recipe, pantry }) {
  const [servings, setServings] = useState(recipe.servings);
  const [step, setStep] = useState(-1);
  const scaledServings =
    servings !== '' && Number.isInteger(Number(servings)) && Number(servings) >= 1 && Number(servings) <= 30
      ? Number(servings)
      : recipe.servings;
  const match = recipe.ingredients.filter((i) =>
    pantry.some(
      (p) => p.name.trim().toLowerCase() === i.name.trim().toLowerCase() && (!p.expiry || p.expiry >= date()),
    ),
  ).length;
  return (
    <>
      <h2>{recipe.name}</h2>
      <small>
        {Math.round((match / recipe.ingredients.length) * 100)}% ingredient-name match (not quantity)
      </small>
      <label>
        Servings
        <input
          type="number"
          min="1"
          max="30"
          value={servings}
          onChange={(e) => setServings(e.target.value)}
          onBlur={() => setServings(scaledServings)}
        />
      </label>
      <h3>Ingredients</h3>
      <ul>
        {recipe.ingredients.map((i, n) => (
          <li key={n}>
            {Number(((i.quantity * scaledServings) / recipe.servings).toFixed(2))} {i.unit} {i.name}
          </li>
        ))}
      </ul>
      <h3>Instructions</h3>
      {step < 0 ? (
        <>
          <ol>
            {recipe.instructions.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
          <button className="secondary" onClick={() => setStep(0)}>
            Cooking mode
          </button>
        </>
      ) : (
        <>
          <p>
            Step {step + 1} of {recipe.instructions.length}: {recipe.instructions[step]}
          </p>
          <button className="secondary" onClick={() => setStep(step - 1)}>
            Back
          </button>{' '}
          <button onClick={() => setStep(step + 1 === recipe.instructions.length ? -1 : step + 1)}>
            {step + 1 === recipe.instructions.length ? 'Finish' : 'Next'}
          </button>
        </>
      )}
    </>
  );
}
function Recipes({ items, pantry, run, save, remove }) {
  const [search, setSearch] = useState(''),
    [favorites, setFavorites] = useState(false),
    [manual, setManual] = useState(false);
  const filtered = items.filter(
    (x) => x.name.toLowerCase().includes(search.trim().toLowerCase()) && (!favorites || x.favorite),
  );
  return (
    <>
      <h1>Recipe collection</h1>
      <section>
        <input
          aria-label="Search recipes"
          placeholder="Search recipes"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <label className="check">
          <input type="checkbox" checked={favorites} onChange={(e) => setFavorites(e.target.checked)} />{' '}
          Favorites only
        </label>
        <button onClick={() => setManual(!manual)}>Create recipe manually</button>
        {manual && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const f = Object.fromEntries(new FormData(e.currentTarget));
              run(async () => {
                const ingredients = f.ingredients
                  .split('\n')
                  .filter((x) => x.trim())
                  .map((line) => {
                    const parts = line.split(',').map((part) => part.trim());
                    const [name, quantity, unit] = parts;
                    if (
                      parts.length !== 3 ||
                      !name ||
                      name.length > 120 ||
                      !unit ||
                      unit.length > 30 ||
                      !Number.isFinite(Number(quantity)) ||
                      Number(quantity) <= 0 ||
                      Number(quantity) > 100000
                    )
                      throw new Error(
                        'Invalid ingredient: ' + line + '. Use name, quantity, unit (e.g. Rice, 200, g).',
                      );
                    return { name, quantity: Number(quantity), unit };
                  });
                await save('recipes', {
                  name: f.name,
                  servings: Number(f.servings),
                  ingredients,
                  instructions: f.instructions.split('\n').filter((x) => x.trim()),
                });
                setManual(false);
              });
            }}
          >
            <label>
              Name
              <input name="name" required />
            </label>
            <label>
              Servings
              <input name="servings" type="number" min="1" max="30" defaultValue="4" required />
            </label>
            <label>
              Ingredients (name, quantity, unit — one per line)
              <textarea name="ingredients" required placeholder="Rice, 200, g" />
            </label>
            <label>
              Instructions (one step per line)
              <textarea name="instructions" required />
            </label>
            <button>Save</button>
          </form>
        )}
      </section>
      {filtered.map((x) => (
        <section key={x.id}>
          <RecipeView recipe={x} pantry={pantry} />
          <div className="actions">
            <button
              className="secondary"
              onClick={() => run(() => save('recipes', { ...x, favorite: !x.favorite }))}
            >
              {x.favorite ? 'Remove favorite' : 'Favorite'}
            </button>
            <button className="danger" onClick={() => run(() => remove('recipes', x.id))}>
              Delete
            </button>
          </div>
        </section>
      ))}
      {!filtered.length && (
        <section className="empty">
          {items.length
            ? 'No matching recipes. Try another search or clear the favorites filter.'
            : 'No saved recipes yet. Generate one or create your own.'}
        </section>
      )}
    </>
  );
}
function Meals({ data, run, save, remove }) {
  const [editing, setEditing] = useState(null);
  const [recipeId, setRecipeId] = useState('');
  const [servings, setServings] = useState(4);
  const recipe = data.recipes.find((r) => r.id === recipeId);
  function reset() {
    setEditing(null);
    setRecipeId('');
    setServings(4);
  }
  function edit(meal) {
    setEditing(meal);
    setRecipeId(meal.recipeId);
    setServings(meal.servings ?? data.recipes.find((r) => r.id === meal.recipeId)?.servings ?? 4);
  }

  return (
    <>
      <h1>Meal planner</h1>
      <section>
        <h2>{editing ? 'Edit planned meal' : 'Plan a meal'}</h2>
        {!data.recipes.length && <p className="empty">Save a recipe first to start planning.</p>}
        <form
          key={editing?.id || 'new'}
          className="inline"
          onSubmit={(e) => {
            e.preventDefault();
            const item = Object.fromEntries(new FormData(e.currentTarget));
            run(async () => {
              await save('meals', {
                ...item,
                servings: Number(servings),
                ...(editing ? { id: editing.id } : {}),
              });
              reset();
            });
          }}
        >
          <label>
            Date
            <input type="date" name="date" defaultValue={editing?.date || date()} required />
          </label>
          <label>
            Meal
            <select name="meal" defaultValue={editing?.meal || 'Breakfast'}>
              {['Breakfast', 'Lunch', 'Dinner'].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Recipe
            <select
              name="recipeId"
              required
              value={recipeId}
              onChange={(e) => {
                setRecipeId(e.target.value);
                setServings(data.recipes.find((r) => r.id === e.target.value)?.servings || 4);
              }}
            >
              <option value="">Choose recipe</option>
              {data.recipes.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Servings
            <input
              name="servings"
              type="number"
              min="1"
              max="30"
              required
              value={servings}
              onChange={(e) => setServings(e.target.value)}
            />
          </label>
          <button disabled={!recipe}>{editing ? 'Update meal' : 'Plan meal'}</button>
          {editing && (
            <button type="button" className="secondary" onClick={reset}>
              Cancel
            </button>
          )}
        </form>
      </section>
      <section>
        <h2>Planned meals</h2>
        {!data.meals.length && <p className="empty">No meals planned.</p>}
        {[...data.meals]
          .sort(
            (a, b) =>
              a.date.localeCompare(b.date) ||
              ['Breakfast', 'Lunch', 'Dinner'].indexOf(a.meal) -
                ['Breakfast', 'Lunch', 'Dinner'].indexOf(b.meal),
          )
          .map((x) => {
            const saved = data.recipes.find((r) => r.id === x.recipeId);
            return (
              <div className="item" key={x.id}>
                <div>
                  <strong>{saved?.name || 'Deleted recipe'}</strong>
                  <small>
                    {x.date} · {x.meal} · {x.servings ?? saved?.servings} servings
                  </small>
                </div>
                <button className="secondary" onClick={() => edit(x)}>
                  Edit
                </button>
                <button
                  className="danger"
                  onClick={() =>
                    run(async () => {
                      await remove('meals', x.id);
                      if (editing?.id === x.id) reset();
                    })
                  }
                >
                  Remove
                </button>
              </div>
            );
          })}
      </section>
    </>
  );
}
function PlanShopping({ run, refresh }) {
  const [preview, setPreview] = useState(null);
  const [range, setRange] = useState({ start: date(), end: date() });
  const [notice, setNotice] = useState('');
  function update(field, value) {
    setRange((old) => ({ ...old, [field]: value }));
    setPreview(null);
    setNotice('');
  }
  return (
    <section>
      <h2>Build from meal plan</h2>
      <p>
        Calculate what you still need based on planned servings, usable pantry stock and unchecked shopping
        items.
      </p>
      <form
        className="inline"
        onSubmit={(e) => {
          e.preventDefault();
          setNotice('');
          run(async () => setPreview(await api('/shopping/from-plan', 'POST', range)));
        }}
      >
        <label>
          From
          <input type="date" value={range.start} required onChange={(e) => update('start', e.target.value)} />
        </label>
        <label>
          To
          <input
            type="date"
            value={range.end}
            min={range.start}
            required
            onChange={(e) => update('end', e.target.value)}
          />
        </label>
        <button>Calculate missing items</button>
      </form>
      {preview && (
        <div className="preview">
          <p>Matches ingredient names and units exactly, ignoring case. No unit conversion.</p>
          {preview.map((x, i) => (
            <div className="item" key={i}>
              <strong>{x.name}</strong>
              <span>
                {x.quantity} {x.unit}
              </span>
            </div>
          ))}
          {preview.length ? (
            <button
              onClick={() =>
                run(async () => {
                  const result = await api('/shopping/from-plan/add', 'POST', range);
                  setPreview(null);
                  setNotice(
                    result.added ? 'Shopping list updated.' : 'Your list already covers these meals.',
                  );
                  await refresh();
                })
              }
            >
              Add to shopping list
            </button>
          ) : (
            <p className="empty">No missing items.</p>
          )}
        </div>
      )}
      {notice && (
        <p role="status" className="success">
          {notice}
        </p>
      )}
    </section>
  );
}
function Profile({ user, run, setUser }) {
  const [saved, setSaved] = useState(false);
  return (
    <>
      <h1>Settings</h1>
      <section>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const body = Object.fromEntries(new FormData(e.currentTarget));
            body.servings = Number(body.servings);
            setSaved(false);
            run(async () => {
              setUser(await api('/me', 'PUT', body));
              setSaved(true);
            });
          }}
        >
          <label>
            Name
            <input name="name" defaultValue={user.name} required />
          </label>
          <label>
            Email
            <input value={user.email} readOnly />
          </label>
          <label>
            Dietary preferences
            <input name="diet" defaultValue={user.preferences?.diet || ''} />
          </label>
          <label>
            Allergies
            <input name="allergies" defaultValue={user.preferences?.allergies || ''} />
          </label>
          <label>
            Default servings
            <input
              name="servings"
              type="number"
              min="1"
              max="30"
              defaultValue={user.preferences?.servings || 4}
            />
          </label>
          <button>Save preferences</button>
        </form>
        {saved && (
          <p role="status" className="success">
            Preferences saved.
          </p>
        )}
      </section>
    </>
  );
}
export default App;
