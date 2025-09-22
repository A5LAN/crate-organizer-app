//client/preload.js

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  selectFolder: () => ipcRenderer.invoke('select-folder'),
  scanMusic: (folderPath) => ipcRenderer.invoke('scan-music', folderPath),
  createCrate: (crateName, tracks) => ipcRenderer.invoke('create-crate', crateName, tracks),

  updateGenres: (folderPath) => ipcRenderer.invoke('update-genres', folderPath),

  // New: subscribe to progress updates for update-genres
  onUpdateGenresProgress: (callback) => {
    // Listen to 'update-genres-progress' events sent from main process
    ipcRenderer.on('update-genres-progress', (event, progressInfo) => {
      callback(progressInfo); 
      // progressInfo can be an object with { current, total, filePath }
    });
  },

  // Optionally: a method to remove the listener if needed
  removeUpdateGenresProgressListener: () => {
    ipcRenderer.removeAllListeners('update-genres-progress');
  }
});
