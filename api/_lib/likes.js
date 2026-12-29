const { get, put, BlobPreconditionFailedError, BlobNotFoundError } = require('@vercel/blob');

const PATH = 'likes.json';

async function read() {
  try {
    const file = await get(PATH, { access: 'private', useCache: false });
    if (!file) return { likes: {}, etag: null };
    return { likes: await new Response(file.stream).json(), etag: file.blob.etag };
  } catch (err) {
    if (err instanceof BlobNotFoundError) return { likes: {}, etag: null };
    throw err;
  }
}

// Read-modify-write on one JSON file. ifMatch rejects the write if someone else
// saved in between, and we retry, so concurrent likes aren't lost.
async function change(id, delta, place, attempts = 5) {
  for (let i = 0; i < attempts; i++) {
    const { likes, etag } = await read();
    likes[id] = Math.max(0, (likes[id] || 0) + delta);
    if (place) {
      likes._places = likes._places || {};
      likes._places[id] = place;
      if (!likes[id]) {
        delete likes[id];
        delete likes._places[id];
      }
    }
    try {
      await put(PATH, JSON.stringify(likes), {
        access: 'private',
        contentType: 'application/json',
        ...(etag ? { ifMatch: etag } : { allowOverwrite: false }),
      });
      return likes;
    } catch (err) {
      const conflict = err instanceof BlobPreconditionFailedError || /already exists/i.test(err.message);
      if (!conflict) throw err;
      await new Promise((r) => setTimeout(r, 50 + Math.random() * 150));
    }
  }
  throw new Error('Too many concurrent likes');
}

module.exports = { read, change };
