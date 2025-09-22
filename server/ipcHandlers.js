//server/ipcHandlers.js

const { ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const { tagSingleFileWithGenre } = require('./tagging/genreTaggerPipeline');
const { readTags } = require('./spotify/mp3Tagger');

/**
 * Recursively get all .mp3 files from a directory
 */
function getAllMP3Files(dir, files = []) {
  const items = fs.readdirSync(dir);
  for (const item of items) {
    const fullPath = path.join(dir, item);
    if (fs.statSync(fullPath).isDirectory()) {
      getAllMP3Files(fullPath, files);
    } else if (fullPath.toLowerCase().endsWith('.mp3')) {
      files.push(fullPath);
    }
  }
  return files;
}

/**
 * IPC: Scan folder and return metadata of all MP3 files
 */
ipcMain.handle('scan-folder', async (_, folderPath) => {
  const mp3Files = getAllMP3Files(folderPath);
  const results = [];

  for (const filePath of mp3Files) {
    const tags = readTags(filePath);
    if (!tags) continue;

    results.push({
      path: filePath,
      fileName: path.basename(filePath),
      artist: tags.artist || '',
      title: tags.title || '',
      genre: tags.genre || '',
    });
  }

  return results;
});

/**
 * IPC: Update genres in folder (and optionally fix artist/title if missing)
 * Then re-scan and return updated metadata.
 */
ipcMain.handle('update-genres', async (_, folderPath) => {
  const mp3Files = getAllMP3Files(folderPath);
  const total = mp3Files.length;

  for (let i = 0; i < total; i++) {
    const file = mp3Files[i];
    await tagSingleFileWithGenre(file);

    // Send progress event to renderer
    const progress = Math.round(((i + 1) / total) * 100);
    const event = {
      type: 'tagging-progress',
      data: { current: i + 1, total, percent: progress },
    };
    global.mainWindow?.webContents.send('tagging-status', event);
  }

  // Auto-rescan updated metadata
  const updatedResults = [];

  for (const filePath of mp3Files) {
    const tags = readTags(filePath);
    if (!tags) continue;

    updatedResults.push({
      path: filePath,
      fileName: path.basename(filePath),
      artist: tags.artist || '',
      title: tags.title || '',
      genre: tags.genre || '',
    });
  }

  return updatedResults;
});
