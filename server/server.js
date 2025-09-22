// /server/server.js

const express = require('express');
const cors = require('cors');
const multer = require('multer');
const { decodeCrate } = require('./crate-tools/crateParser');
const { updateGenresInFolder } = require('./batchProcessor'); // <-- import your batch processor

const app = express();
const port = 3000;

// Enable CORS for cross-origin requests (e.g. web preview or local dev tools)
app.use(cors());

// Enable JSON parsing for incoming request bodies
app.use(express.json());

// Setup multer to store uploaded files in memory (buffer)
const upload = multer({ storage: multer.memoryStorage() });

/**
 * POST /api/upload
 * Uploads a Serato crate file and decodes it into track info.
 */
app.post('/api/upload', upload.single('crateFile'), (req, res) => {
  try {
    if (!req.file) throw new Error('No file uploaded');

    console.log('File uploaded:', req.file.originalname);
    console.log('File size:', req.file.size);
    console.log('First bytes:', req.file.buffer.slice(0, 16));

    const tracks = decodeCrate(req.file.buffer); // Expecting a Buffer
    res.json({ tracks });
  } catch (error) {
    console.error('Error decoding crate:', error);
    res.status(400).json({ error: error.message });
  }
});

/**
 * POST /api/update-genres
 * Accepts JSON body: { folderPath: string }
 * Updates genre tags of MP3 files in the folder using Spotify genre detection.
 */
app.post('/api/update-genres', async (req, res) => {
  try {
    const { folderPath } = req.body;
    if (!folderPath) {
      return res.status(400).json({ success: false, error: 'folderPath is required' });
    }

    console.log(`Starting genre update in folder: ${folderPath}`);

    const results = await updateGenresInFolder(folderPath);

    console.log(`Genre update completed. Processed ${results.length} files.`);
    res.json({ success: true, results });
  } catch (error) {
    console.error('Error in /api/update-genres:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * Starts the Express server
 */
app.listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
