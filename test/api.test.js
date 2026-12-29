const test = require('node:test');
const assert = require('node:assert');
const { middleRow, sample } = require('../api/_lib/grid');
const destinations = require('../data/destinations.json');

test('reads the middle row and maps no-data to null', () => {
  const grid = 'ncols 3\nnrows 3\nxllcorner 0\nyllcorner 0\ncellsize 1\nNODATA_value -9999\n 1 2 3\n 4 -9999 6\n 7 8 9\n';
  assert.deepStrictEqual(middleRow(grid), [4, null, 6]);
});

test('sampling keeps both ends', () => {
  const out = sample([...Array(100).keys()], 10);
  assert.strictEqual(out.length, 10);
  assert.strictEqual(out[0], 0);
  assert.strictEqual(out[9], 99);
});

test('destination ids are unique', () => {
  assert.strictEqual(new Set(destinations.map((d) => d.id)).size, destinations.length);
});

const { toDestination } = require('../api/_lib/places');

test('turns a MapTiler feature into a destination', () => {
  const d = toDestination({ id: 'municipality.1', text: 'Nairobi', place_name: 'Nairobi, Kenya', center: [36.8, -1.3], context: [{ id: 'country.2', text: 'Kenya' }] });
  assert.deepStrictEqual([d.country, d.category, d.lat, d.photoQuery], ['Kenya', 'City or town', -1.3, 'Nairobi Kenya']);
});

test('a country is its own country', () => {
  assert.strictEqual(toDestination({ id: 'country.2', text: 'Kenya', center: [37, 0] }).photoQuery, 'Kenya');
});
