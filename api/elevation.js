const { cache, fail } = require('./_lib/common');
const { resolve } = require('./_lib/places');
const { middleRow, sample } = require('./_lib/grid');

const HALF = 0.05; // degrees, roughly 5.5 km north-south

module.exports = async (req, res) => {
  const key = process.env.OPENTOPOGRAPHY_API_KEY;
  if (!key) return fail(res, 500, 'OPENTOPOGRAPHY_API_KEY is not set');

  try {
    const dest = await resolve(String(req.query.id || ''));
    if (!dest) return fail(res, 404, 'Unknown destination');
    const url = 'https://portal.opentopography.org/API/globaldem?' + new URLSearchParams({
      demtype: 'SRTMGL3',
      south: (dest.lat - HALF).toFixed(4),
      north: (dest.lat + HALF).toFixed(4),
      west: (dest.lon - HALF).toFixed(4),
      east: (dest.lon + HALF).toFixed(4),
      outputFormat: 'AAIGrid',
      API_Key: key,
    });
    const r = await fetch(url);
    if (!r.ok) return fail(res, 502, `OpenTopography returned ${r.status}`);
    const elevations = sample(middleRow(await r.text()), 40);
    if (!elevations.length) return fail(res, 502, 'No elevation data');
    const widthKm = 2 * HALF * 111.32 * Math.cos((dest.lat * Math.PI) / 180);
    cache(res, 2592000); // terrain doesn't change, and the free key has a daily limit
    res.json({ widthKm, elevations });
  } catch {
    fail(res, 502, 'Could not reach OpenTopography');
  }
};
