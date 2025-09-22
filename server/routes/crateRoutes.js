const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { decodeCrate } = require('../crate-tools/crateParser');
const { buildCrateBuffer, setEncoderMetadata } = require('../crate-tools/crateEncoder');
const { updateGenresInFolder } = require('../batchProcessor'); // <-- add this import, adjust path as needed

const router = express.Router();
const upload = multer({ dest: 'uploads/' });

let latestParsedMetadata = null;

// POST /upload
router.post('/upload', upload.single('crateFile'), (req, res) => {
  if (!req.file) {
    console.error('No file was uploaded.');
    return res.status(400).json({ error: 'No file uploaded' });
  }

  const filePath = path.resolve(req.file.path);
  console.log('Received file:', filePath);

  try {
    const tracks = decodeCrate(filePath);
    latestParsedMetadata = { tracks, timestamp: Date.now() };

    // Remove temp file after decoding
    try {
      fs.unlinkSync(filePath);
      console.log('Deleted temp file:', filePath);
    } catch (unlinkErr) {
      console.warn('Failed to delete temp file:', unlinkErr);
    }

    res.json({ tracks });
  } catch (decodeError) {
    console.error('Error decoding crate file:', decodeError);

    try {
      fs.unlinkSync(filePath);
    } catch (unlinkErr) {
      console.warn('Failed to delete temp file:', unlinkErr);
    }

    res.status(500).json({
      error: 'Error decoding crate file',
      message: decodeError.message,
      stack: decodeError.stack,
    });
  }
});

// GET /encoder-info
router.get('/encoder-info', (req, res) => {
  if (!latestParsedMetadata) {
    return res.status(404).json({ error: 'No metadata available. Upload a crate first.' });
  }
  res.json(latestParsedMetadata);
});

// POST /create
router.post('/create', express.json(), (req, res) => {
  try {
    const { crateName, tracks } = req.body;

    if (!crateName || !Array.isArray(tracks)) {
      return res.status(400).json({ error: 'Invalid crateName or tracks' });
    }

    if (latestParsedMetadata) {
      setEncoderMetadata(latestParsedMetadata);
    }

    const buffer = buildCrateBuffer(tracks);

    res.set({
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename="${crateName}.crate"`,
      'Content-Length': buffer.length,
    });

    res.send(buffer);
  } catch (err) {
    console.error('Failed to create crate:', err);
    res.status(500).json({
      error: 'Failed to create crate file',
      message: err.message,
      stack: err.stack,
    });
  }
});

// ADD THIS NEW ROUTE for /update-genres
router.post('/update-genres', express.json(), async (req, res) => {
  try {
    const { folderPath } = req.body;
    if (!folderPath) {
      return res.status(400).json({ error: 'folderPath is required' });
    }
    const results = await updateGenresInFolder(folderPath);
    res.json({ success: true, results });
  } catch (error) {
    console.error('Error in /update-genres:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;
