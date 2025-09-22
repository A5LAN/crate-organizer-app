// /server/lastfm/lastfmSearch.js

const axios = require('axios');
const { cleanTitle, cleanArtist } = require('../spotify/metadataCleaner');

const LASTFM_API_KEY = process.env.LASTFM_API_KEY; // store in .env

const MAX_RETRIES = 3;
const INITIAL_BACKOFF_MS = 1000; // 1 second

async function retryWithBackoff(fn, retries = MAX_RETRIES, backoff = INITIAL_BACKOFF_MS) {
  try {
    return await fn();
  } catch (err) {
    if (retries <= 0) throw err;

    // Retry on network errors or rate limiting
    if (
      (err.response && err.response.status === 429) || // Rate limit
      err.code === 'ECONNABORTED' ||                   // Timeout
      err.code === 'ENOTFOUND' ||                       // DNS failure
      err.code === 'ECONNRESET'                         // Connection reset
    ) {
      console.warn(`[Retry] Last.fm attempt failed: ${err.message}. Retrying in ${backoff} ms...`);
      await new Promise(res => setTimeout(res, backoff));
      return retryWithBackoff(fn, retries - 1, backoff * 2);
    }

    throw err;
  }
}

/**
 * Fetch genres (tags) for a track using Last.fm API
 * @param {string} title
 * @param {string} artist
 * @returns {Promise<string[]>}
 */
async function getGenresFromLastfm(title, artist) {
  const cleanedTitle = cleanTitle(title);
  const cleanedArtist = cleanArtist(artist);

  const url = `http://ws.audioscrobbler.com/2.0/`;

  try {
    const response = await retryWithBackoff(() => axios.get(url, {
      params: {
        method: 'track.gettoptags',
        artist: cleanedArtist,
        track: cleanedTitle,
        api_key: LASTFM_API_KEY,
        format: 'json',
      },
    }));

    const tags = response.data?.toptags?.tag || [];

    const genres = tags
      .filter(tag => parseInt(tag.count) > 10)
      .map(tag => tag.name.toLowerCase());

    return genres;
  } catch (err) {
    console.error(`[Last.fm] Error fetching genres for "${title}" by "${artist}":`, err.message);
    return [];
  }
}

module.exports = { getGenresFromLastfm };
s