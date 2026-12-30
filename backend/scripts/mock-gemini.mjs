const realFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (!String(url).startsWith('https://generativelanguage.googleapis.com/')) return realFetch(url, options);
  const prompt = JSON.parse(options.body).contents[0].parts[0].text;
  const input = JSON.parse(prompt.match(/using this input: (\{.*\})\. Respect/)[1]);
  const recipe = {
    name: 'AI rice',
    servings: input.servings,
    ingredients: [{ name: 'Rice', quantity: input.servings * 50, unit: 'g' }],
    instructions: ['Wash rice', 'Cook rice'],
  };
  return new Response(
    JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(recipe) }] } }] }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  );
};
