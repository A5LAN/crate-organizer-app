//server/tagging/metadata/Cleaner.js

/**
 * Cleans up noisy song titles or artist names to improve Spotify search accuracy,
 * and handles genre replacements or augmentations based on rules.
 */

function cleanTitle(title) {
  if (!title) return '';
  return title
    .replace(/\s*\(.*?\)/g, '')        // Remove (Remix), (Official Audio), etc.
    .replace(/\s*\[.*?\]/g, '')        // Remove [Live], [HQ], etc.
    .replace(/(feat\.|ft\.).*/i, '')   // Remove feat./ft.
    .replace(/[-_]/g, ' ')             // Normalize - and _ as spaces
    .replace(/(official\s*video|official\s*audio|music\s*video|lyrics|hd|mv|audio|video|clip|explicit)/gi, '')
    .replace(/[^a-zA-Z0-9\s']/g, '')   // Remove special characters
    .replace(/\s+/g, ' ')              // Normalize spaces
    .trim();
}

function cleanArtist(artist) {
  if (!artist) return '';
  return artist
    .replace(/\s*\(.*?\)/g, '')
    .replace(/(vevo|topic|official)/gi, '')
    .replace(/[^\p{L}\p{N}\s']/gu, '') // Unicode-safe cleanup
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanGenre(genre) {
  if (!genre) return '';
  const lower = genre.toLowerCase().trim();
  if (['unknown', 'other', ''].includes(lower)) return '';
  return genre.trim();
}

/**
 * Parses filenames like:
 * ariana-grande-we-can-t-be-friends-wait-for-your-love-official-music-video.mp3
 */
function parseFilename(filename) {
  const name = filename.replace(/\.[^/.]+$/, '');

  const cleanedName = name
    .replace(/-official-music-video/gi, '')
    .replace(/-official-audio/gi, '')
    .replace(/-lyrics/gi, '')
    .replace(/-hd/gi, '')
    .replace(/-audio/gi, '')
    .replace(/-mp3convert\.org/gi, '')
    .replace(/(vevo|topic|mv|clip|explicit)/gi, '')
    .replace(/\(.*?\)/g, '')
    .replace(/[_\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const parts = cleanedName.split(' ');
  let artist = '';
  let title = '';

  if (parts.length > 3) {
    artist = parts.slice(0, 2).join(' ');
    title = parts.slice(2).join(' ');
  } else {
    artist = parts[0];
    title = parts.slice(1).join(' ');
  }

  function capitalizeWords(str) {
    return str
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  }

  return {
    artist: capitalizeWords(artist),
    title: capitalizeWords(title),
  };
}

/**
 * Full metadata sanitation:
 * - Cleans title/artist
 * - Fills missing values using filename
 * - Applies genre overwrite logic
 */
function sanitizeMetadata({ rawTitle, rawArtist, rawGenre, filename, newGenre }) {
  let title = cleanTitle(rawTitle);
  let artist = cleanArtist(rawArtist);
  let genre = cleanGenre(rawGenre);

  // Use parsed filename if title or artist is missing
  if (!title || !artist) {
    const parsed = parseFilename(filename);
    if (!title) title = parsed.title;
    if (!artist) artist = parsed.artist;
  }

  // Handle genre logic
  if (!genre && newGenre) {
    genre = newGenre;
  } else if (genre && newGenre && genre.toLowerCase() !== newGenre.toLowerCase()) {
    genre = `${genre}, ${newGenre}`;
  }

  return {
    title,
    artist,
    genre,
  };
}

module.exports = {
  cleanTitle,
  cleanArtist,
  cleanGenre,
  parseFilename,
  sanitizeMetadata,
};
