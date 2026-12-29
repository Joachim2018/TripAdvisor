const { cache, fail } = require('./_lib/common');
const { resolve } = require('./_lib/places');

module.exports = async (req, res) => {
  const key = process.env.PEXELS_API_KEY;
  if (!key) return fail(res, 500, 'PEXELS_API_KEY is not set');

  try {
    const dest = await resolve(String(req.query.id || ''));
    if (!dest) return fail(res, 404, 'Unknown destination');
    const url = 'https://api.pexels.com/v1/search?' +
      new URLSearchParams({ query: dest.photoQuery, per_page: '4', orientation: 'landscape' });
    const r = await fetch(url, { headers: { Authorization: key } });
    if (!r.ok) return fail(res, 502, `Pexels returned ${r.status}`);
    const data = await r.json();
    cache(res, 86400);
    res.json({
      photos: (data.photos || []).map((p) => ({
        src: p.src.large,
        alt: p.alt || dest.name,
        photographer: p.photographer,
        link: p.url,
      })),
    });
  } catch {
    fail(res, 502, 'Could not reach Pexels');
  }
};
