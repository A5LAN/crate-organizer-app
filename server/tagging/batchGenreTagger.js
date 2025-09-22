//server/tagging/batchGenreTagger.js

const path = require('path');
const NodeID3 = require('node-id3');
const { readTags, writeGenreTag } = require('./mp3Tagger');
const { getGenresFromSpotify } = require('../spotify/spotifySearch');
const { getGenresFromLastfm } = require('../lastfm/lastFmSearch');
const { cleanTitle, cleanArtist } = require('./metadataCleaner');

function capitalizeGenre(genre) {
  return genre
    .toLowerCase()
    .split(' ')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

async function trySpotifyThenLastfm(title, artist) {
  let genres = await getGenresFromSpotify(title, artist);
  if (!genres || genres.length === 0) {
    console.log(`⚠️ Spotify returned no genres — trying Last.fm...`);
    genres = await getGenresFromLastfm(title, artist);
  }
  return genres || [];
}

/**
 * Batch genre tagging with fallback and metadata cleaning.
 */
async function tagGenresInBatch(filePaths) {
  const results = [];

  for (const filePath of filePaths) {
    try {
      let tags = readTags(filePath);
      if (!tags) throw new Error('Failed to read tags');

      let rawTitle = (tags.title || path.basename(filePath, '.mp3')).trim();
      let rawArtist = (tags.artist || '').trim();

      if (/^(unknown|other)$/i.test(rawArtist)) rawArtist = '';
      if (/^(unknown|other)$/i.test(tags.genre)) tags.genre = '';

      const cleanedTitle = cleanTitle(rawTitle);
      const cleanedArtist = cleanArtist(rawArtist);

      console.log(`🎧 "${cleanedTitle || rawTitle}" by "${cleanedArtist || rawArtist || 'Unknown'}"`);

      let genres = await trySpotifyThenLastfm(cleanedTitle || rawTitle, cleanedArtist || rawArtist);

      const existingGenres = (tags.genre || '')
        .split(',')
        .map(g => g.trim().toLowerCase())
        .filter(Boolean);

      const newGenres = genres
        .map(g => g.toLowerCase())
        .filter(g => !existingGenres.includes(g) && !['unknown', 'other'].includes(g));

      const combinedGenres = [...existingGenres, ...newGenres];
      const capitalizedGenres = [...new Set(combinedGenres.map(capitalizeGenre))];

      const genreString = capitalizedGenres.join(', ');

      let success = false;
      if (newGenres.length > 0) {
        success = writeGenreTag(filePath, genreString);
        console.log(`${success ? '✅' : '❌'} Tagged with: "${genreString}"`);
        results.push({ filePath, genre: genreString, success, skipped: false });
      } else {
        console.log(`⏩ No new genres to add. Skipped "${cleanedTitle || rawTitle}"`);
        results.push({ filePath, genre: tags.genre || '', success: false, skipped: true });
      }

      let cleaned = false;
      if (tags.artist && /^(unknown|other)$/i.test(tags.artist)) {
        tags.artist = '';
        cleaned = true;
      }
      if (tags.genre && /^(unknown|other)$/i.test(tags.genre)) {
        tags.genre = '';
        cleaned = true;
      }

      if (cleanedArtist && cleanedArtist !== tags.artist) {
        tags.artist = cleanedArtist;
        cleaned = true;
      }
      if (cleanedTitle && cleanedTitle !== tags.title) {
        tags.title = cleanedTitle;
        cleaned = true;
      }

      if (cleaned) {
        NodeID3.update(tags, filePath);
        console.log(`🧹 Cleaned/updated metadata tags for "${cleanedTitle || rawTitle}"`);
      }

    } catch (err) {
      console.error(`⚠️ Error with file: ${filePath}`, err);
      results.push({ filePath, genre: 'Error', success: false });
    }
  }

  return results;
}

module.exports = { tagGenresInBatch };
