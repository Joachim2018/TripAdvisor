const { byId, fail } = require('./_lib/common');
const store = require('./_lib/likes');

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') return res.json((await store.read()).likes);
    if (req.method === 'POST') {
      const { id, action } = req.body || {};
      if (!byId.has(id) || !['like', 'unlike'].includes(action)) return fail(res, 400, 'Bad request');
      return res.json(await store.change(id, action === 'like' ? 1 : -1));
    }
    res.setHeader('Allow', 'GET, POST');
    fail(res, 405, 'Method not allowed');
  } catch (err) {
    console.error(err);
    fail(res, 500, 'Likes are unavailable right now');
  }
};
