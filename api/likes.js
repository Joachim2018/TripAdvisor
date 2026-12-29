const { byId, fail } = require('./_lib/common');
const { resolve } = require('./_lib/places');
const store = require('./_lib/likes');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') return res.json((await store.read()).likes);
    if (req.method === 'POST') {
      const { id, action } = req.body || {};
      if (typeof id !== 'string' || !['like', 'unlike'].includes(action)) return fail(res, 400, 'Bad request');
      const dest = await resolve(id);
      if (!dest) return fail(res, 400, 'Unknown destination');
      // Searched places aren't in destinations.json, so keep their names for the chart.
      const place = byId.has(id) ? null : { name: dest.name, country: dest.country };
      return res.json(await store.change(id, action === 'like' ? 1 : -1, place));
    }
    res.setHeader('Allow', 'GET, POST');
    fail(res, 405, 'Method not allowed');
  } catch (err) {
    console.error(err);
    fail(res, 500, 'Likes are unavailable right now');
  }
};
