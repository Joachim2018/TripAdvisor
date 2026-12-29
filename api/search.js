const { cache, fail } = require('./_lib/common');
const { search } = require('./_lib/places');

module.exports = async (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  // MapTiler treats ";" as a batch separator, so it isn't allowed.
  if (q.length < 2 || q.length > 80 || q.includes(';')) return fail(res, 400, 'Enter 2 to 80 characters');
  if (!process.env.MAPTILER_API_KEY) return fail(res, 500, 'MAPTILER_API_KEY is not set');
  try {
    const places = await search(q);
    cache(res, 86400);
    res.json({ places });
  } catch (err) {
    console.error(err.message);
    fail(res, 502, 'Search is unavailable right now');
  }
};
