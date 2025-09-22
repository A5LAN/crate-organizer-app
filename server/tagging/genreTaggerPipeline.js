// server/tagging/genreTaggerPipeline.js

const path = require('path');
const { writeTags, readTags } = require('../spotify/mp3Tagger');
const { getGenresFromSpotify } = require('../spotify/spotifySearch');
const { getGenresFromLastfm } = require('../lastfm/lastFmSearch');
const { cleanArtist, cleanTitle } = require('../metadataCleaner');

/**
 * Parses filename in format "Artist - Title.mp3"
 */
function parseFileName(fileName) {
  const cleaned = fileName.replace('.mp3', '').trim();
  const parts = cleaned.split(' - ');
  if (parts.length < 2) return [null, null];
  return [parts[0].trim(), parts[1].trim()];
}

/**
 * Capitalizes genre name properly (e.g., "hip hop" → "Hip Hop")
 */
function capitalizeGenre(genre) {
  return genre
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Tags a single MP3 file with genre (Spotify → fallback to Last.fm)
 * Also updates missing artist/title tags based on filename.
 */
async function tagSingleFileWithGenre(filePath) {
  const fileName = path.basename(filePath);
  const [parsedArtistRaw, parsedTitleRaw] = parseFileName(fileName);

  if (!parsedArtistRaw || !parsedTitleRaw) {
    console.warn(`⚠️ Skipping file due to filename parse error: ${fileName}`);
    return;
  }

  const parsedArtist = cleanArtist(parsedArtistRaw);
  const parsedTitle = cleanTitle(parsedTitleRaw);

  const tags = readTags(filePath);
  if (!tags) {
    console.warn(`⚠️ Failed to read ID3 tags: ${fileName}`);
    return;
  }

  let shouldWrite = false;
  const updatedTags = { ...tags };

  // Update missing artist/title from filename
  if (!tags.artist || !tags.artist.trim()) {
    updatedTags.artist = parsedArtist;
    shouldWrite = true;
  }

  if (!tags.title || !tags.title.trim()) {
    updatedTags.title = parsedTitle;
    shouldWrite = true;
  }

  const existingGenre = (tags.genre || '').toLowerCase().trim();
  const isPlaceholderGenre = !existingGenre || ['unknown', 'other'].includes(existingGenre);

  if (isPlaceholderGenre) {
    try {
      let genres = await getGenresFromSpotify(parsedTitle, parsedArtist);
      if (!genres || genres.length === 0) {
        console.log(`⚠️ Spotify returned no genres — trying Last.fm for ${fileName}`);
        genres = await getGenresFromLastfm(parsedTitle, parsedArtist);
      }

      if (genres && genres.length > 0) {
        const topGenre = capitalizeGenre(genres[0]);
        if (topGenre.toLowerCase() !== existingGenre) {
          updatedTags.genre = topGenre;
          shouldWrite = true;
        }
      } else {
        console.log(`❌ No genre found for ${parsedTitle} - ${parsedArtist}`);
      }
    } catch (err) {
      console.error(`❌ Error fetching genre for ${fileName}:`, err);
    }
  }

  if (shouldWrite) {
    try {
      const success = writeTags(filePath, updatedTags);
      if (success) {
        console.log(`✅ Tagged ${fileName} — Updated: ${
          [
            (!tags.artist || !tags.artist.trim()) ? `Artist: ${updatedTags.artist}` : null,
            (!tags.title || !tags.title.trim()) ? `Title: ${updatedTags.title}` : null,
            (isPlaceholderGenre && updatedTags.genre) ? `Genre: ${updatedTags.genre}` : null,
          ].filter(Boolean).join(', ') || '[none]'
        }`);
      } else {
        console.log(`❌ Failed to write tags for ${fileName}`);
      }
    } catch (err) {
      console.error(`❌ Error writing tags for ${fileName}:`, err);
    }
  } else {
    console.log(`⏩ Skipped (no updates needed): ${fileName}`);
  }
}

module.exports = { tagSingleFileWithGenre };
