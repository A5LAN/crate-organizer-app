//main/index.js

const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const mm = require('music-metadata');
const { buildCrate } = require('../server/crate-tools/crateEncoder');
const os = require('os');
const { updateGenresInFolder } = require('../server/batchProcessor');

function createWindow() {
  const win = new BrowserWindow({
    title: 'Crate Organizer App',
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, '../client/preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (app.isPackaged) {
    win.loadFile(path.join(__dirname, '../dist/index.html'));
  } else {
    win.loadURL('http://localhost:5173');
  }
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

ipcMain.handle('select-folder', async (event) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const result = await dialog.showOpenDialog(win, {
    properties: ['openDirectory'],
  });
  return result.canceled ? null : result.filePaths[0];
});

ipcMain.handle('scan-music', async (event, dir) => {
  const files = [];

  async function scan(folder) {
    const items = fs.readdirSync(folder);
    for (const file of items) {
      const full = path.join(folder, file);
      const stat = fs.statSync(full);
      if (stat.isDirectory()) {
        await scan(full);
      } else if (/\.(mp3|wav|aiff)$/i.test(file)) {
        try {
          const meta = await mm.parseFile(full);
          files.push({
            path: full.replace(/\\/g, '/'),
            title: meta.common.title || path.basename(full),
            artist: meta.common.artist || 'Unknown',
            bpm: meta.common.bpm || 0,
            album: meta.common.album || '',
            genre: meta.common.genre
              ? Array.isArray(meta.common.genre)
                ? meta.common.genre[0]
                : meta.common.genre
              : '',
            comment: meta.common.comment
              ? Array.isArray(meta.common.comment)
                ? meta.common.comment[0]
                : meta.common.comment
              : '',
            key: '',
            playCount: 0,
            length: meta.format.duration ? Math.round(meta.format.duration) : 0,
          });
        } catch (err) {
          console.warn(`Failed to read metadata for ${full}:`, err.message);
          files.push({
            path: full.replace(/\\/g, '/'),
            title: path.basename(full),
            artist: 'Unknown',
            bpm: 0,
            album: '',
            genre: '',
            comment: '',
            key: '',
            playCount: 0,
            length: 0,
          });
        }
      }
    }
  }

  await scan(dir);
  return files;
});

ipcMain.handle('create-crate', async (event, crateName, tracks) => {
  console.log('Creating crate:', crateName, 'with', tracks.length, 'tracks');

  try {
    if (!Array.isArray(tracks) || tracks.length === 0) {
      throw new Error('Invalid or empty track list');
    }

    crateName = crateName.replace(/[<>:"/\\|?*\x00-\x1F]/g, '').trim() || 'Untitled';

    tracks = tracks.map(track => {
      if (typeof track === 'string') {
        return { path: track, title: '', artist: '', bpm: 0 };
      }
      return track;
    });

    for (const [i, track] of tracks.entries()) {
      if (!track || typeof track.path !== 'string' || track.path.trim() === '') {
        throw new Error(`Track at index ${i} is missing a valid 'path' property: ${JSON.stringify(track)}`);
      }
    }

    const crateFolder = path.join(os.homedir(), 'Music', '_Serato_', 'Subcrates');

    if (!fs.existsSync(crateFolder)) {
      fs.mkdirSync(crateFolder, { recursive: true });
      console.log('Created crate folder:', crateFolder);
    }

    const cratePath = path.join(crateFolder, `${crateName}.crate`);
    const existsBeforeWrite = fs.existsSync(cratePath);
    console.log('File exists before write? ', existsBeforeWrite);

    const buffer = buildCrate(tracks);
    if (!Buffer.isBuffer(buffer)) {
      throw new Error('buildCrate did not return a Buffer');
    }

    fs.writeFileSync(cratePath, buffer);

    const existsAfterWrite = fs.existsSync(cratePath);
    console.log('File created:', existsAfterWrite);

    if (existsAfterWrite) {
      return {
        success: true,
        path: cratePath,
        overwritten: existsBeforeWrite,
      };
    } else {
      throw new Error('File does not exist after write');
    }
  } catch (error) {
    console.error('Error in create-crate handler:', error);
    return {
      success: false,
      error: error.message || error.toString(),
    };
  }
});

ipcMain.handle('update-genres', async (event, folderPath) => {
  try {
    const progressCallback = (current, total, filePath) => {
      event.sender.send('update-genres-progress', { current, total, filePath });
    };

    console.log(`Starting genre update in folder: ${folderPath}`);

    const results = await updateGenresInFolder(folderPath, progressCallback);

    console.log(`Completed genre update in folder: ${folderPath}`);

    return { success: true, results };
  } catch (error) {
    console.error('IPC handler update-genres failed:', error);
    return { success: false, error: error.message };
  }
});
