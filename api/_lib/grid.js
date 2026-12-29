// Parses an Esri ASCII grid and returns the elevations along the middle row (west to east).
function middleRow(text) {
  const header = {};
  const rows = [];
  for (const line of text.trim().split('\n')) {
    const parts = line.trim().split(/\s+/);
    if (/^[a-z_]+$/i.test(parts[0])) header[parts[0].toLowerCase()] = Number(parts[1]);
    else rows.push(parts.map(Number));
  }
  if (!rows.length) return [];
  const noData = header.nodata_value;
  return rows[Math.floor(rows.length / 2)].map((v) => (v === noData || !Number.isFinite(v) ? null : v));
}

// Thins a long series to at most `max` evenly spaced points, keeping both ends.
function sample(values, max) {
  if (values.length <= max) return values;
  return Array.from({ length: max }, (_, i) => values[Math.round((i * (values.length - 1)) / (max - 1))]);
}

module.exports = { middleRow, sample };
