//server/batchProcessor.js

const fs = require('fs');
const path = require('path');
const { readTags, writeGenreTag } = require('./spotify/mp3Tagger');
const { getGenresFromSpotify } = require('./spotify/spotifySearch');

/**
 * Scan a folder and return all MP3 file paths.
 * @param {string} folderPath
 * @returns {string[]}
 */
function getMP3Files(folderPath) {
  return fs.readdirSync(folderPath)
    .filter(file => file.toLowerCase().endsWith('.mp3'))
    .map(file => path.join(folderPath, file));
}

/**
 * Update genre tags for all MP3s in the folder using Spotify genre detection.
 * Cleans 'Unknown'/'Other' placeholders from artist and genre tags.
 * Optionally reports progress via callback.
 * @param {string} folderPath
 * @param {(progress: number, total: number, currentFile: string) => void} [progressCallback]
 * @returns {Promise<Array<{ filePath: string, genre: string | null, success: boolean, error?: string }>>}
 */
async function updateGenresInFolder(folderPath, progressCallback) {
  const mp3Files = getMP3Files(folderPath);
  const results = [];

  for (let i = 0; i < mp3Files.length; i++) {
    const filePath = mp3Files[i];
    try {
      let tags = readTags(filePath);

      // Clean artist tag if "Unknown" or "Other"
      let artist = (tags.artist || '').trim();
      if (/^(unknown|other)$/i.test(artist)) artist = '';

      // Clean genre tag if "Unknown" or "Other"
      let existingGenre = (tags.genre || '').trim();
      if (/^(unknown|other)$/i.test(existingGenre)) existingGenre = '';

      // Use title or fallback filename
      const title = (tags.title || path.basename(filePath, '.mp3')).trim();

      // Fetch genres from Spotify
      const genres = await getGenresFromSpotify(title, artist);

      let genreTag = '';
      if (genres.length > 0) {
        // Use first up to 3 genres from Spotify separated by slash
        genreTag = genres.slice(0, 3).join('/');
      } else if (existingGenre !== '') {
        // Keep existing genre if non-empty
        genreTag = existingGenre;
      } // else leave blank if no genres found and no existing genre

      // Write updated tags back to file (update genre and artist if cleaned)
      const updatedTags = { ...tags, genre: genreTag, artist };
      const success = writeGenreTag(filePath, updatedTags.genre);

      results.push({
        filePath,
        genre: genreTag,
        success,
      });

      console.log(`✔ ${path.basename(filePath)} → ${genreTag || '(blank)'} [${success ? 'OK' : 'FAIL'}]`);
    } catch (error) {
      console.error(`✘ Failed processing ${filePath}:`, error);
      results.push({
        filePath,
        genre: null,
        success: false,
        error: error.message,
      });
    }

    // Report progress if callback provided
    if (progressCallback) {
      progressCallback(i + 1, mp3Files.length, filePath);
    }
  }

  return results;
}

module.exports = {
  updateGenresInFolder,
};
