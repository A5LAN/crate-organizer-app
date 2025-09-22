//server/spotify/spotifyAuth.js

const axios = require('axios');
require('dotenv').config();

const clientId = process.env.SPOTIFY_CLIENT_ID;
const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;

let cachedToken = null;
let tokenExpiresAt = 0;

/**
 * Get a valid Spotify access token using Client Credentials flow.
 * Caches token until it expires.
 * @returns {Promise<string>} access token
 */
async function getAccessToken() {
  const now = Date.now();

  if (cachedToken && now < tokenExpiresAt) {
    return cachedToken;
  }

  const tokenUrl = 'https://accounts.spotify.com/api/token';
  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');

  try {
    // Use URLSearchParams for form data encoding
    const params = new URLSearchParams();
    params.append('grant_type', 'client_credentials');

    const response = await axios.post(tokenUrl, params.toString(), {
      headers: {
        Authorization: `Basic ${credentials}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
    });

    cachedToken = response.data.access_token;
    // Token expires in seconds, convert to ms and subtract a buffer (e.g. 60s)
    tokenExpiresAt = now + (response.data.expires_in - 60) * 1000;

    return cachedToken;
  } catch (error) {
    console.error('Spotify token fetch error:', error.response?.data || error.message);
    throw new Error('Failed to get Spotify access token');
  }
}

module.exports = {
  getAccessToken,
};
