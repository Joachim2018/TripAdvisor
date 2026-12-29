const { byId } = require('./common');

const TYPES = 'country,region,subregion,county,municipality,locality,place,major_landform';
const LABELS = {
  country: 'Country', region: 'Region', subregion: 'Region', county: 'County',
  municipality: 'City or town', locality: 'Locality', place: 'Place', major_landform: 'Landmark',
};
// MapTiler feature ids look like "municipality.46425". Anything else is rejected.
const ID = /^[a-z_]{3,30}\.[A-Za-z0-9_-]{1,40}$/;

function toDestination(feature) {
  if (!feature?.id || !Array.isArray(feature.center)) return null;
  const type = feature.id.split('.')[0];
  const context = feature.context || [];
  const country = type === 'country' ? feature.text : context.find((c) => c.id?.startsWith('country.'))?.text || '';
  const [lon, lat] = feature.center;
  return {
    id: feature.id,
    name: feature.text,
    country,
    category: LABELS[type] || 'Place',
    lat,
    lon,
    description: feature.place_name || feature.text,
    photoQuery: country && country !== feature.text ? `${feature.text} ${country}` : feature.text,
  };
}

async function geocode(path, params = {}) {
  const url = `https://api.maptiler.com/geocoding/${encodeURIComponent(path)}.json?` +
    new URLSearchParams({ key: process.env.MAPTILER_API_KEY, language: 'en', ...params });
  const r = await fetch(url);
  if (!r.ok) throw new Error(`MapTiler returned ${r.status}`);
  return (await r.json()).features || [];
}

async function search(query) {
  const features = await geocode(query, { limit: '6', types: TYPES, autocomplete: 'false' });
  return features.map(toDestination).filter(Boolean);
}

// A curated destination, or a real place looked up on MapTiler by its id.
async function resolve(id) {
  if (byId.has(id)) return byId.get(id);
  if (!ID.test(id)) return null;
  const feature = (await geocode(id)).find((f) => f.id === id);
  return toDestination(feature);
}

module.exports = { search, resolve, toDestination };
