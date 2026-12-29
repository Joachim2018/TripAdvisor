const $ = (selector) => document.querySelector(selector);

const state = { destinations: [], likes: {}, category: 'All', query: '' };
const cards = new Map();
const resultCards = new Map();
let searchNumber = 0;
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
    const request = getJSON(`/api/photos?id=${encodeURIComponent(id)}`).then((d) => d.photos);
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
      el('p', { className: 'muted', textContent: [dest.country, dest.continent].filter(Boolean).join(', ') }),
      el('p', { textContent: dest.description }),
      el('div', { className: 'actions' }, likeButton, more)));
  card.figure = figure;
  card.likeButton = likeButton;
  return card;
}

async function loadCardPhoto(dest, card) {
  try {
    const [photo] = await photosFor(dest.id);
    if (!photo) {
      card.figure.append(el('figcaption', { textContent: 'No photo found' }));
      return;
    }
    card.figure.append(
      el('img', { src: photo.src, alt: photo.alt, loading: 'lazy' }),
      el('figcaption', {}, el('a', { href: photo.link, target: '_blank', rel: 'noopener', textContent: `${photo.photographer} / Pexels` })));
  } catch { /* the gradient placeholder stays */ }
}

function renderLikes() {
  for (const [id, card] of [...cards, ...resultCards]) {
    const on = liked.has(id);
    card.likeButton.setAttribute('aria-pressed', on);
    card.likeButton.textContent = `${on ? '♥' : '♡'} ${state.likes[id] || 0}`;
    card.likeButton.setAttribute('aria-label', `${on ? 'Unlike' : 'Like'}, ${state.likes[id] || 0} likes`);
  }

  const names = new Map(state.destinations.map((d) => [d.id, d.name]));
  for (const [id, place] of Object.entries(state.likes._places || {})) {
    names.set(id, [place.name, place.country].filter((v, i, all) => v && all.indexOf(v) === i).join(', '));
  }
  const top = [...names.keys()]
    .filter((id) => state.likes[id] > 0)
    .sort((a, b) => state.likes[b] - state.likes[a])
    .slice(0, 8)
    .map((id) => ({ id, name: names.get(id) }));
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
  const zoom = { Country: 5, Region: 7, County: 8 }[dest.category] || 9;
  map.setView([dest.lat, dest.lon], zoom);
  marker.setLatLng([dest.lat, dest.lon]).bindTooltip(dest.name);
}

async function showTerrain(dest) {
  const note = $('#d-terrain');
  terrainChart?.destroy();
  terrainChart = null;
  note.textContent = 'Loading elevation…';
  try {
    const { widthKm, elevations } = await getJSON(`/api/elevation?id=${encodeURIComponent(dest.id)}`);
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
  $('#d-address').textContent = `${dest.country || dest.name} (${dest.lat.toFixed(3)}, ${dest.lon.toFixed(3)})`;
  $('#d-description').textContent = dest.description;
  $('#d-best').textContent = dest.bestTime || '';
  $('#d-best-row').hidden = !dest.bestTime;
  $('#d-gallery').replaceChildren();
  $('#details').showModal();
  showMap(dest);
  showTerrain(dest);

  // Only featured places need an address lookup; search results already carry theirs.
  if (cards.has(dest.id)) getJSON(`/api/place?id=${dest.id}`).then((place) => {
    if (openId === dest.id) $('#d-address').textContent = `${place.address} (${place.lat.toFixed(3)}, ${place.lon.toFixed(3)})`;
  }).catch(() => {});

  photosFor(dest.id).then((photos) => {
    if (openId !== dest.id) return;
    $('#d-gallery').replaceChildren(...photos.map((p) =>
      el('a', { href: p.link, target: '_blank', rel: 'noopener', title: `Photo by ${p.photographer} on Pexels` },
        el('img', { src: p.src, alt: p.alt }))));
  }).catch(() => {});
}

function clearResults() {
  searchNumber++;
  resultCards.clear();
  $('#result-cards').replaceChildren();
  $('#results').hidden = true;
}

// Featured destinations keep their own card (and likes) when a search finds them.
function featuredMatch(place) {
  return state.destinations.find((d) =>
    d.name.toLowerCase() === place.name.toLowerCase() && d.country === place.country);
}

async function searchWorld(event) {
  event.preventDefault();
  const query = $('#search').value.trim();
  if (query.length < 2) return;
  clearResults();
  const mine = searchNumber;
  state.query = '';
  applyFilters();
  $('#results').hidden = false;
  $('#results-title').textContent = `Results for “${query}”`;
  $('#results-title').className = '';
  reveal($('#results-title'));
  $('#results-note').textContent = 'Searching…';
  try {
    const { places } = await getJSON(`/api/search?q=${encodeURIComponent(query)}`);
    if (mine !== searchNumber) return; // a newer search has started
    for (const place of places) {
      const dest = featuredMatch(place) || place;
      if (resultCards.has(dest.id)) continue;
      const card = buildCard(dest);
      resultCards.set(dest.id, card);
      $('#result-cards').append(card);
      loadCardPhoto(dest, card);
      reveal(card.querySelector('.body'));
    }
    $('#results-note').textContent = resultCards.size ? '' : 'No places found. Check the spelling and try again.';
    renderLikes();
    $('#results').scrollIntoView({ behavior: 'smooth' });
  } catch {
    if (mine === searchNumber) $('#results-note').textContent = 'Search is unavailable right now. Please try again.';
  }
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

// Animate text the first time it scrolls into view.
const revealer = 'IntersectionObserver' in window && new IntersectionObserver((entries) => {
  for (const { isIntersecting, target } of entries) {
    if (!isIntersecting) continue;
    target.classList.add('animate__animated', 'animate__fadeInUp');
    revealer.unobserve(target);
  }
});
function reveal(node) {
  if (revealer) revealer.observe(node);
}

async function buildSlider() {
  if (!window.bootstrap) return;
  const picks = ['murchison', 'capetown', 'santorini', 'kyoto', 'machupicchu']
    .map((id) => state.destinations.find((d) => d.id === id))
    .filter(Boolean);
  const loaded = await Promise.all(picks.map(async (dest) => {
    try { return { dest, photo: (await photosFor(dest.id))[0] }; } catch { return { dest }; }
  }));
  const slides = loaded.filter((s) => s.photo);
  if (!slides.length) return;

  const slider = $('#slider');
  slides.forEach(({ dest, photo }, i) => {
    const explore = el('button', { type: 'button', className: 'slide-button animate__animated animate__fadeInUp animate__delay-1s', textContent: `Explore ${dest.name}` });
    explore.addEventListener('click', () => openDetails(dest));
    slider.querySelector('.carousel-inner').append(
      el('div', { className: `carousel-item${i ? '' : ' active'}` },
        el('img', { src: photo.src.replace(/&h=\d+&w=\d+/, '&w=1600'), alt: photo.alt, className: 'd-block w-100' }),
        el('div', { className: 'carousel-caption' },
          el('h2', { className: 'animate__animated animate__fadeInDown', textContent: dest.name }),
          el('p', { className: 'animate__animated animate__fadeIn animate__delay-1s', textContent: dest.description }),
          explore),
        el('a', { className: 'credit', href: photo.link, target: '_blank', rel: 'noopener', textContent: `${photo.photographer} / Pexels` })));
    const dot = el('button', { type: 'button', className: i ? '' : 'active' });
    dot.dataset.bsTarget = '#slider';
    dot.dataset.bsSlideTo = i;
    dot.setAttribute('aria-label', `Slide ${i + 1}: ${dest.name}`);
    slider.querySelector('.carousel-indicators').append(dot);
  });
  slider.hidden = false;
  new bootstrap.Carousel(slider, reducedMotion.matches ? { interval: false } : { interval: 5000, ride: 'carousel' });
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
    reveal(card.querySelector('.body'));
  }
  document.querySelectorAll('.reveal').forEach(reveal);
  buildSlider();
  buildFilters();
  renderLikes();
  $('#search').addEventListener('input', (e) => {
    state.query = e.target.value;
    applyFilters();
    if (!e.target.value) clearResults();
  });
  $('#search-form').addEventListener('submit', searchWorld);
  $('#clear').addEventListener('click', () => {
    $('#search').value = '';
    state.query = '';
    applyFilters();
    clearResults();
  });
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
