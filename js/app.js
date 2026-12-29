const $ = (selector) => document.querySelector(selector);

const state = { destinations: [], likes: {}, category: 'All', query: '' };
const cards = new Map();
let likesChart, terrainChart, map, marker, openId;

// Per-browser memory of what this visitor liked.
function loadLiked() {
  try { return new Set(JSON.parse(localStorage.getItem('liked') || '[]')); } catch { return new Set(); }
}
const liked = loadLiked();
function saveLiked() {
  try { localStorage.setItem('liked', JSON.stringify([...liked])); } catch { /* storage blocked */ }
}

async function getJSON(url, options) {
  const res = await fetch(url, options);
  if (!res.ok) throw new Error(`${url} returned ${res.status}`);
  return res.json();
}

const photoRequests = new Map();
function photosFor(id) {
  if (!photoRequests.has(id)) {
    const request = getJSON(`/api/photos?id=${id}`).then((d) => d.photos);
    request.catch(() => photoRequests.delete(id));
    photoRequests.set(id, request);
  }
  return photoRequests.get(id);
}

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function buildCard(dest) {
  const figure = el('figure', { className: 'photo' });
  const likeButton = el('button', { type: 'button', className: 'like' });
  likeButton.addEventListener('click', () => toggleLike(dest.id, likeButton));
  const more = el('button', { type: 'button', textContent: 'Explore' });
  more.addEventListener('click', () => openDetails(dest));

  const card = el('article', { className: 'card' }, figure,
    el('div', { className: 'body' },
      el('span', { className: 'tag', textContent: dest.category }),
      el('h2', { textContent: dest.name }),
      el('p', { className: 'muted', textContent: `${dest.country}, ${dest.continent}` }),
      el('p', { textContent: dest.description }),
      el('div', { className: 'actions' }, likeButton, more)));
  card.figure = figure;
  card.likeButton = likeButton;
  return card;
}

async function loadCardPhoto(dest, card) {
  try {
    const [photo] = await photosFor(dest.id);
    if (!photo) return;
    card.figure.append(
      el('img', { src: photo.src, alt: photo.alt, loading: 'lazy' }),
      el('figcaption', {}, el('a', { href: photo.link, target: '_blank', rel: 'noopener', textContent: `${photo.photographer} / Pexels` })));
  } catch { /* the gradient placeholder stays */ }
}

function renderLikes() {
  for (const [id, card] of cards) {
    const on = liked.has(id);
    card.likeButton.setAttribute('aria-pressed', on);
    card.likeButton.textContent = `${on ? '♥' : '♡'} ${state.likes[id] || 0}`;
    card.likeButton.setAttribute('aria-label', `${on ? 'Unlike' : 'Like'}, ${state.likes[id] || 0} likes`);
  }

  const top = state.destinations
    .filter((d) => state.likes[d.id] > 0)
    .sort((a, b) => state.likes[b.id] - state.likes[a.id])
    .slice(0, 8);
  $('#likes-note').textContent = top.length ? '' : 'No likes yet. Be the first.';
  if (!window.Chart) return;
  const data = {
    labels: top.map((d) => d.name),
    datasets: [{ label: 'Likes', data: top.map((d) => state.likes[d.id]), backgroundColor: '#2a9d8f', borderRadius: 6 }],
  };
  if (likesChart) {
    likesChart.data = data;
    likesChart.update();
  } else {
    likesChart = new Chart($('#likes-chart'), {
      type: 'bar',
      data,
      options: {
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
      },
    });
  }
}

async function toggleLike(id, button) {
  button.disabled = true;
  const action = liked.has(id) ? 'unlike' : 'like';
  try {
    state.likes = await getJSON('/api/likes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, action }),
    });
    action === 'like' ? liked.add(id) : liked.delete(id);
    saveLiked();
    renderLikes();
  } catch {
    alert('Could not save your like. Please try again.');
  } finally {
    button.disabled = false;
  }
}

function applyFilters() {
  const q = state.query.trim().toLowerCase();
  let shown = 0;
  for (const d of state.destinations) {
    const match = (state.category === 'All' || d.category === state.category) &&
      `${d.name} ${d.country} ${d.continent}`.toLowerCase().includes(q);
    cards.get(d.id).hidden = !match;
    if (match) shown++;
  }
  $('#empty').hidden = shown > 0;
}

function buildFilters() {
  const names = ['All', ...new Set(state.destinations.map((d) => d.category))];
  for (const name of names) {
    const button = el('button', { type: 'button', textContent: name });
    button.setAttribute('aria-pressed', name === state.category);
    button.addEventListener('click', () => {
      state.category = name;
      for (const b of $('#filters').children) b.setAttribute('aria-pressed', b === button);
      applyFilters();
    });
    $('#filters').append(button);
  }
}

function showMap(dest) {
  if (!window.L) return;
  if (!map) {
    map = L.map('map', { maxZoom: 14 });
    L.tileLayer('/api/tiles?z={z}&x={x}&y={y}', {
      maxZoom: 14,
      attribution: '&copy; MapTiler &copy; OpenStreetMap contributors',
    }).addTo(map);
    marker = L.circleMarker([0, 0], { radius: 9, color: '#e76f51', fillOpacity: 0.8 }).addTo(map);
  }
  map.invalidateSize();
  map.setView([dest.lat, dest.lon], 9);
  marker.setLatLng([dest.lat, dest.lon]).bindTooltip(dest.name);
}

async function showTerrain(dest) {
  const note = $('#d-terrain');
  terrainChart?.destroy();
  terrainChart = null;
  note.textContent = 'Loading elevation…';
  try {
    const { widthKm, elevations } = await getJSON(`/api/elevation?id=${dest.id}`);
    if (openId !== dest.id || !window.Chart) return;
    const known = elevations.filter((v) => v !== null).map(Math.round);
    note.textContent = `From ${Math.min(...known)} m to ${Math.max(...known)} m above sea level across ${widthKm.toFixed(1)} km.`;
    terrainChart = new Chart($('#terrain-chart'), {
      type: 'line',
      data: {
        labels: elevations.map((_, i) => `${((i * widthKm) / (elevations.length - 1)).toFixed(1)} km`),
        datasets: [{ label: 'Elevation (m)', data: elevations, borderColor: '#264653', backgroundColor: 'rgba(244,162,97,.35)', fill: true, pointRadius: 0, tension: 0.3 }],
      },
      options: {
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: { legend: { display: false } },
        scales: { x: { ticks: { maxTicksLimit: 6 } }, y: { title: { display: true, text: 'metres' } } },
      },
    });
  } catch {
    if (openId === dest.id) note.textContent = 'Elevation data is unavailable right now.';
  }
}

async function openDetails(dest) {
  openId = dest.id;
  $('#d-title').textContent = dest.name;
  $('#d-address').textContent = `${dest.country} (${dest.lat.toFixed(3)}, ${dest.lon.toFixed(3)})`;
  $('#d-description').textContent = dest.description;
  $('#d-best').textContent = dest.bestTime;
  $('#d-gallery').replaceChildren();
  $('#details').showModal();
  showMap(dest);
  showTerrain(dest);

  getJSON(`/api/place?id=${dest.id}`).then((place) => {
    if (openId === dest.id) $('#d-address').textContent = `${place.address} (${place.lat.toFixed(3)}, ${place.lon.toFixed(3)})`;
  }).catch(() => {});

  photosFor(dest.id).then((photos) => {
    if (openId !== dest.id) return;
    $('#d-gallery').replaceChildren(...photos.map((p) =>
      el('a', { href: p.link, target: '_blank', rel: 'noopener', title: `Photo by ${p.photographer} on Pexels` },
        el('img', { src: p.src, alt: p.alt }))));
  }).catch(() => {});
}

async function init() {
  try {
    state.destinations = await getJSON('/data/destinations.json');
  } catch {
    $('#cards').textContent = 'Could not load destinations. Please refresh.';
    return;
  }
  for (const dest of state.destinations) {
    const card = buildCard(dest);
    cards.set(dest.id, card);
    $('#cards').append(card);
    loadCardPhoto(dest, card);
  }
  buildFilters();
  renderLikes();
  $('#search').addEventListener('input', (e) => { state.query = e.target.value; applyFilters(); });
  $('.close').addEventListener('click', () => $('#details').close());
  $('#details').addEventListener('close', () => { openId = null; });
  try {
    state.likes = await getJSON('/api/likes');
    renderLikes();
  } catch {
    $('#likes-note').textContent = 'Likes are unavailable right now.';
  }
}

init();
