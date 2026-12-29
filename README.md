# Roamboard

A card-based tourist website in HTML, CSS and JavaScript. Not affiliated with Tripadvisor LLC.

- Photos: Pexels API
- Place details and map tiles: MapTiler
- Terrain profiles: OpenTopography, charted with Chart.js
- Likes: `likes.json` in a private Vercel Blob store
- Palette: https://coolors.co/palette/264653-2a9d8f-e9c46a-f4a261-e76f51

API keys are only read by the functions in `api/`, from environment variables (see `.env.example`).

## Look and motion

The auto-advancing slider uses Bootstrap's carousel; text animations use Animate.css. Both respect the reduced-motion setting.

## Search

Type any place and press Search. MapTiler finds it, Pexels supplies photos, and it gets the same card, map, terrain chart and like button as the featured destinations.

## Run

```
npm install
npm test
npx vercel dev
```

## Add a destination

Add an entry to `data/destinations.json`.

## Limits

Likes are anonymous and limited per browser only, so they can be inflated by a script.
