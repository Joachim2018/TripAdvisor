const { findDestination, cache, fail } = require('./_lib/common');

module.exports = async (req, res) => {
  const dest = findDestination(req);
  if (!dest) return fail(res, 404, 'Unknown destination');
  const key = process.env.MAPTILER_API_KEY;
  if (!key) return fail(res, 500, 'MAPTILER_API_KEY is not set');

  try {
    // Reverse geocode our coordinates, so the answer can't drift to a namesake elsewhere.
    const url = `https://api.maptiler.com/geocoding/${dest.lon},${dest.lat}.json?` +
      new URLSearchParams({ key, language: 'en', types: 'municipality,county,subregion,region' });
    const r = await fetch(url);
    if (!r.ok) return fail(res, 502, `MapTiler returned ${r.status}`);
    const features = (await r.json()).features || [];
    cache(res, 604800);
    res.json({
      address: features[0]?.place_name || `${dest.name}, ${dest.country}`,
      lat: dest.lat,
      lon: dest.lon,
    });
  } catch {
    fail(res, 502, 'Could not reach MapTiler');
  }
};
