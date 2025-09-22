//server/spotify/mp3Tagger.js

// server/spotify/mp3Tagger.js

const fs = require('fs');
const NodeID3 = require('node-id3');

/**
 * Capitalizes each word in a genre string properly (e.g., "hip hop" → "Hip Hop").
 * Also trims extra spaces and normalizes multiple spaces to single space.
 */
function capitalizeGenre(genre) {
  if (!genre || typeof genre !== 'string') return '';
  return genre
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Rebuilds a GEOB frame buffer from its components.
 */
function createGEOBFrameBuffer(geob) {
  const frameId = 'GEOB';
  const encodingByte = Buffer.from([0x00]); // ISO-8859-1 encoding
  const nullByte = Buffer.from([0x00]);

  const mimeBuffer = Buffer.from(geob.mime || 'application/octet-stream', 'latin1');
  const filenameBuffer = Buffer.from(geob.filename || '', 'latin1');
  const descriptionBuffer = Buffer.from(geob.description || '', 'latin1');
  const dataBuffer = Buffer.isBuffer(geob.data) ? geob.data : Buffer.from('');

  const body = Buffer.concat([
    encodingByte,
    mimeBuffer, nullByte,
    filenameBuffer, nullByte,
    descriptionBuffer, nullByte,
    dataBuffer
  ]);

  const header = Buffer.alloc(10);
  header.write(frameId, 0, 4, 'ascii');
  header.writeUInt32BE(body.length, 4);
  header.writeUInt16BE(0, 8); // No flags

  return Buffer.concat([header, body]);
}

/**
 * Writes full tag object to MP3 file, preserving GEOB frame if present.
 * @param {string} filePath - Path to the MP3 file.
 * @param {object} newTags - New tags object (artist, title, genre, etc).
 * @returns {boolean} true if successful, false otherwise.
 */
function writeTagsPreserveGEOB(filePath, newTags) {
  try {
    if (!newTags || typeof newTags !== 'object') {
      console.warn(`No valid newTags object provided for file: ${filePath}`);
      return false;
    }

    const tags = NodeID3.read(filePath);
    if (!tags) {
      console.warn(`No existing tags found for file: ${filePath}`);
      return false;
    }

    // Don't overwrite genre if an existing one is valid
    if (tags.genre && typeof tags.genre === 'string') {
      const existingGenre = tags.genre.trim().toLowerCase();
      if (existingGenre && existingGenre !== 'unknown' && existingGenre !== 'other') {
        console.log(`Skipping genre update for ${filePath} – existing genre is '${tags.genre}'`);
        delete newTags.genre;
      }
    }

    // If genre is still present in newTags, normalize & capitalize it
    if (newTags.genre) {
      const genres = newTags.genre
        .split(',')
        .map(g => capitalizeGenre(g.trim()))
        .filter(Boolean);
      newTags.genre = [...new Set(genres)].join(', ');
    }

    const mergedTags = { ...tags, ...newTags };

    if (!tags.GEOB) {
      return NodeID3.update(mergedTags, filePath);
    }

    const geobFrame = tags.GEOB;
    delete mergedTags.GEOB;

    const newTagBuffer = NodeID3.create(mergedTags);
    const geobFrameBuffer = createGEOBFrameBuffer(geobFrame);
    const finalBuffer = Buffer.concat([newTagBuffer, geobFrameBuffer]);

    const fd = fs.openSync(filePath, 'r+');
    try {
      fs.writeSync(fd, finalBuffer, 0, finalBuffer.length, 0);
    } finally {
      fs.closeSync(fd);
    }

    return true;
  } catch (err) {
    console.error(`Failed to write tags for ${filePath}:`, err);
    return false;
  }
}

/**
 * Updates genre tag in an MP3 file, preserving GEOB frame if present.
 * @param {string} filePath - Path to the MP3 file.
 * @param {string} newGenre - New genre string to add/update.
 * @returns {boolean} true if successful, false otherwise.
 */
function writeGenreTagPreserveGEOB(filePath, newGenre) {
  if (!newGenre || typeof newGenre !== 'string' || !newGenre.trim()) {
    console.warn(`No valid newGenre provided for file: ${filePath}`);
    return false;
  }
  return writeTagsPreserveGEOB(filePath, { genre: newGenre.trim() });
}

/**
 * Reads ID3 tags from an MP3 file.
 * @param {string} filePath - Path to the MP3 file.
 * @returns {object|null} Parsed tags or null on error.
 */
function readTags(filePath) {
  try {
    return NodeID3.read(filePath);
  } catch (err) {
    console.error(`Failed to read tags from ${filePath}:`, err);
    return null;
  }
}

module.exports = {
  readTags,
  writeTags: writeTagsPreserveGEOB,
  writeGenreTag: writeGenreTagPreserveGEOB,
  capitalizeGenre,
};
