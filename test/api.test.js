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

const { tidy } = require('../api/_lib/places');

test('search drops duplicates and unrelated matches', () => {
  const p = (name, country) => ({ name, country, description: `${name}, ${country}` });
  const out = tidy('mount kilimanjaro', [p('Mount', 'United Kingdom'), p('Kilimanjaro', 'Tanzania'), p('Kilimanjaro', 'Tanzania')]);
  assert.deepStrictEqual(out.map((x) => x.name), ['Kilimanjaro']);
  assert.strictEqual(tidy('nairobbi', [p('Nairobi', 'Kenya')]).length, 1);
});

test('exact countries outrank same-named landmarks, and id lookups get a country', () => {
  const p = (id, name, description) => ({ id, name, country: description, description });
  const out = tidy('japan', [p('major_landform.1', 'Japan', 'Japan, Sweden'), p('country.1', 'Japan', 'Japan')]);
  assert.strictEqual(out[0].id, 'country.1');
  const d = toDestination({ id: 'county.1', text: 'Kilimanjaro', center: [37, -3], properties: { country_code: 'tz' } });
  assert.strictEqual(d.country, 'Tanzania');
});
