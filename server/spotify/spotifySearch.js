//server/spotify/spotifySearch.js

const axios = require('axios');
const { cleanTitle, cleanArtist } = require('./metadataCleaner');
const { getAccessToken } = require('./spotifyAuth');
const { getGenresFromLastfm } = require('../lastfm/lastFmSearch');

const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 1000; // 1 second

async function retryWithBackoff(fn, retries = MAX_RETRIES, backoff = INITIAL_BACKOFF_MS) {
  try {
    return await fn();
  } catch (err) {
    if (retries <= 0) throw err;

    // If rate limited or network error, wait and retry
    if (
      (err.response && err.response.status === 429) || // Spotify rate limit
      err.code === 'ECONNABORTED' ||                   // Timeout
      err.code === 'ENOTFOUND' ||                       // DNS lookup failure
      err.code === 'ECONNRESET'                          // Connection reset
    ) {
      console.warn(`[Retry] Attempt failed: ${err.message}. Retrying in ${backoff} ms...`);
      await new Promise(res => setTimeout(res, backoff));
      return retryWithBackoff(fn, retries - 1, backoff * 2);
    }

    // For other errors, no retry
    throw err;
  }
}

async function fetchGenresByArtistId(artistId, token) {
  return retryWithBackoff(async () => {
    const artistUrl = `https://api.spotify.com/v1/artists/${artistId}`;
    const res = await axios.get(artistUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return res.data.genres || [];
  });
}

async function getGenresFromSpotify(title, artist) {
  const token = await getAccessToken();
  if (!token) {
    console.error('No Spotify access token available.');
    return [];
  }

  const cleanedTitle = cleanTitle(title);
  const cleanedArtist = cleanArtist(artist);

  const searchVariants = [
    `track:${cleanedTitle} artist:${cleanedArtist}`, // full query
    `artist:${cleanedArtist}`,                      // fallback: artist only
    cleanedTitle.split(/[(-]/)[0]?.trim()           // fallback: partial title only
  ];

  for (let i = 0; i < searchVariants.length; i++) {
    const query = searchVariants[i];
    if (!query) continue;

    try {
      const response = await retryWithBackoff(async () => {
        return await axios.get('https://api.spotify.com/v1/search', {
          headers: { Authorization: `Bearer ${token}` },
          params: { q: query, type: 'track', limit: 1 },
        });
      });

      const track = response?.data?.tracks?.items?.[0];
      if (!track) {
        console.warn(`[Spotify] No result for variant query: "${query}"`);
        continue;
      }

      console.log(`[Spotify] Found: ${track.name} by ${track.artists.map(a => a.name).join(', ')}`);

      // Try all artists for genres (some may have empty genre arrays)
      for (const artistObj of track.artists) {
        const genres = await fetchGenresByArtistId(artistObj.id, token);
        if (genres.length > 0) return genres;
      }
    } catch (err) {
      if (err.response?.data) {
        console.error('[Spotify] API Error:', JSON.stringify(err.response.data, null, 2));
      } else {
        console.error('[Spotify] Error:', err.message);
      }
    }
  }

  console.warn(`[Spotify] All Spotify queries failed. Falling back to Last.fm for "${title}" by "${artist}"`);
  return await getGenresFromLastfm(title, artist);
}

module.exports = {
  getGenresFromSpotify,
};
