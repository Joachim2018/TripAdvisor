const destinations = require('../../data/destinations.json');

const byId = new Map(destinations.map((d) => [d.id, d]));

// Endpoints only accept known destination ids, so they can't be used
// as open proxies for someone else's searches on our keys.
function findDestination(req) {
  return byId.get(String(req.query.id || ''));
}

function cache(res, seconds) {
  res.setHeader('Cache-Control', `public, max-age=300, s-maxage=${seconds}, stale-while-revalidate=${seconds}`);
}

function fail(res, status, message) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json({ error: message });
}

module.exports = { destinations, byId, findDestination, cache, fail };
