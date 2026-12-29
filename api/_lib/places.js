const { byId } = require('./common');

const TYPES = 'country,region,subregion,county,municipality,locality,place';
const FILLER = new Set(['mount', 'mt', 'lake', 'river', 'the', 'of']);
const LABELS = {
  country: 'Country', region: 'Region', subregion: 'Region', county: 'County',
  municipality: 'City or town', locality: 'Locality', place: 'Place', major_landform: 'Landmark', poi: 'Attraction',
};
const RANK = ['country', 'region', 'subregion', 'municipality', 'county', 'locality', 'place', 'poi', 'major_landform'];
const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

// Lookups by id carry no context, only a country code.
function countryFromCode(code) {
  try { return code ? regionNames.of(code.split(',')[0].toUpperCase()) : ''; } catch { return ''; }
}

// The attractions index also holds hotels, schools and cafes; keep the sights.
function isSight(feature) {
  const tags = feature.properties?.feature_tags || {};
  return ['attraction', 'museum'].includes(tags.tourism) || Boolean(tags.historic || tags.natural);
}
// MapTiler feature ids look like "municipality.46425". Anything else is rejected.
const ID = /^[a-z_]{3,30}\.[A-Za-z0-9_-]{1,40}$/;

function toDestination(feature) {
  if (!feature?.id || !Array.isArray(feature.center)) return null;
  const type = feature.id.split('.')[0];
  const context = feature.context || [];
  const country = type === 'country' ? feature.text
    : context.find((c) => c.id?.startsWith('country.'))?.text || countryFromCode(feature.properties?.country_code);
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

// Drops fuzzy matches that don't mention the search words (unless nothing does,
// e.g. a misspelling) and keeps one entry per name and country.
function tidy(query, places, max = 6) {
  const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const words = plain(query).split(/[\s,]+/).filter((w) => w && !FILLER.has(w));
  const relevant = places.filter((p) => words.every((w) => plain(p.description).includes(w)));
  // Exact name matches first, then the broader kind of place.
  const score = (p) => (plain(p.name) === plain(query) ? 0 : RANK.length) +
    RANK.indexOf(String(p.id).split('.')[0]);
  const unique = new Map();
  for (const p of [...(relevant.length ? relevant : places)].sort((a, b) => score(a) - score(b))) {
    const key = plain(`${p.name}|${p.country}`);
    if (!unique.has(key)) unique.set(key, p);
  }
  return [...unique.values()].slice(0, max);
}

async function search(query) {
  const params = { limit: '10', autocomplete: 'false' };
  // Attractions and landforms are separate MapTiler indexes, so ask for them separately.
  const [areas, sights, landforms] = await Promise.all([
    geocode(query, { ...params, types: TYPES }),
    geocode(query, { ...params, types: 'poi' }).catch(() => []),
    geocode(query, { ...params, types: 'major_landform' }).catch(() => []),
  ]);
  const features = [...areas, ...sights.filter(isSight), ...landforms];
  return tidy(query, features.map(toDestination).filter(Boolean));
}

// A curated destination, or a real place looked up on MapTiler by its id.
async function resolve(id) {
  if (byId.has(id)) return byId.get(id);
  if (!ID.test(id)) return null;
  const feature = (await geocode(id)).find((f) => f.id === id);
  return toDestination(feature);
}

module.exports = { search, resolve, toDestination, tidy };
