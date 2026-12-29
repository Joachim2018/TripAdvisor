const { fail } = require('./_lib/common');

const MAX_ZOOM = 14;

module.exports = async (req, res) => {
  const [z, x, y] = ['z', 'x', 'y'].map((k) => (/^\d{1,5}$/.test(req.query[k] || '') ? Number(req.query[k]) : NaN));
  if (!(z <= MAX_ZOOM && x < 2 ** z && y < 2 ** z)) return fail(res, 400, 'Bad tile');
  const key = process.env.MAPTILER_API_KEY;
  if (!key) return fail(res, 500, 'MAPTILER_API_KEY is not set');

  try {
    const r = await fetch(`https://api.maptiler.com/maps/outdoor-v2/256/${z}/${x}/${y}.png?key=${encodeURIComponent(key)}`);
    if (!r.ok) return fail(res, 502, `MapTiler returned ${r.status}`);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400');
    res.send(Buffer.from(await r.arrayBuffer()));
  } catch {
    fail(res, 502, 'Could not reach MapTiler');
  }
};
