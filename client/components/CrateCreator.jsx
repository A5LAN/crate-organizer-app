//client/components/CrateCreator.jsx

import React, { useState, useEffect } from 'react';
import Filtrations from './Filtrations';
import TableDisplay from './TableDisplay';

const INVALID_CRATE_CHARS = /[<>:"/\\|?*\x00-\x1F]/g;

const CrateCreator = () => {
  const [tracks, setTracks] = useState([]);
  const [folder, setFolder] = useState('');
  const [crateName, setCrateName] = useState('MyCrate');
  const [selected, setSelected] = useState([]);
  const [loading, setLoading] = useState(false);
  const [createError, setCreateError] = useState(null);
  const [hasScanned, setHasScanned] = useState(false);
  const [updateError, setUpdateError] = useState(null);

  const [selectedGenres, setSelectedGenres] = useState([]);
  const [selectedVibes, setSelectedVibes] = useState([]);

  // New progress state for update genres
  const [updateProgress, setUpdateProgress] = useState({ current: 0, total: 0, filePath: '' });

  useEffect(() => {
    setCreateError(null);
  }, [crateName]);

  useEffect(() => {
    // Listen to progress updates from backend
    window.electronAPI.onUpdateGenresProgress((progressInfo) => {
      setUpdateProgress(progressInfo);
    });
    // Cleanup listener on unmount
    return () => {
      window.electronAPI.removeUpdateGenresProgressListener();
    };
  }, []);

  const handleCrateNameChange = (e) => {
    const rawValue = e.target.value;
    const sanitized = rawValue.replace(INVALID_CRATE_CHARS, '');
    if (rawValue !== sanitized) {
      alert('Invalid characters removed from crate name.');
    }
    setCrateName(sanitized);
  };

  const handleFolderSelect = async () => {
    const result = await window.electronAPI.selectFolder();
    if (result) setFolder(result);
  };

  const handleScan = async () => {
    if (!folder) return alert('Please select a folder first.');
    setLoading(true);
    try {
      const results = await window.electronAPI.scanMusic(folder);
      setTracks(results);
      setSelected(results.map((_, i) => i));
      setSelectedGenres([]);
      setSelectedVibes([]);
      setHasScanned(true);
      setUpdateError(null);
    } catch (err) {
      alert('Failed to scan music.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // Updated: After updating genres, rescan the folder automatically
  const handleUpdateGenres = async () => {
    if (!folder) return alert('No folder selected.');
    setLoading(true);
    setUpdateError(null);
    setUpdateProgress({ current: 0, total: 0, filePath: '' });
    try {
      const result = await window.electronAPI.updateGenres(folder);
      if (result && result.success) {
        // Rescan the folder to get updated metadata
        const freshTracks = await window.electronAPI.scanMusic(folder);
        setTracks(freshTracks);
        setSelected(freshTracks.map((_, i) => i)); // Select all after update
        setSelectedGenres([]);
        setSelectedVibes([]);
        setHasScanned(true);
        alert('Genres updated and refreshed successfully!');
      } else {
        throw new Error(result?.error || 'Unexpected response from genre update');
      }
    } catch (err) {
      console.error('Error updating genres:', err);
      setUpdateError('Failed to update genres from Spotify.');
    } finally {
      setLoading(false);
      setUpdateProgress({ current: 0, total: 0, filePath: '' }); // reset progress
    }
  };

  const toggleSelect = (index) => {
    setSelected((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  };

  const handleFilter = ({ genre, vibe }) => {
    const normalizeGenres = (trackGenre) => {
      if (!trackGenre) return '';

      const lower = trackGenre.toLowerCase();

      if (
        genre.includes('House') &&
        lower.includes('house') &&
        lower !== 'afro house'
      ) {
        return 'House';
      }

      if (
        genre.includes('Pop') &&
        lower.includes('pop') &&
        lower !== 'latin pop'
      ) {
        return 'Pop';
      }

      return trackGenre;
    };

    const filteredIndexes = tracks.reduce((acc, track, idx) => {
      const normalizedGenre = normalizeGenres(track.genre);
      const matchGenre = genre.length === 0 || genre.includes(normalizedGenre);
      const matchVibe = vibe.length === 0 || vibe.includes(track.vibe);
      if (matchGenre && matchVibe) acc.push(idx);
      return acc;
    }, []);

    setSelected(filteredIndexes);
    setSelectedGenres(genre);
    setSelectedVibes(vibe);
  };

  const createCrate = async () => {
    setCreateError(null);
    if (!crateName.trim()) return setCreateError('Crate name is required.');
    if (INVALID_CRATE_CHARS.test(crateName))
      return setCreateError('Crate name contains invalid characters.');
    if (selected.length === 0) return setCreateError('No tracks selected.');

    const selectedTracks = selected.map((i) => tracks[i]);
    setLoading(true);
    try {
      const result = await window.electronAPI.createCrate(crateName, selectedTracks);
      if (result === true || (result && result.success !== false)) {
        alert('Crate created successfully!');
      } else {
        setCreateError(result?.error || 'Failed to create crate.');
      }
    } catch (err) {
      console.error('Error creating crate:', err);
      setCreateError('Something went wrong while creating crate.');
    } finally {
      setLoading(false);
    }
  };

  // Calculate progress percentage
  const progressPercent =
    updateProgress.total > 0
      ? Math.round((updateProgress.current / updateProgress.total) * 100)
      : 0;

  return (
    <div className="container">
      <h1>Crate Hacker</h1>

      <div className="button-group" style={{ marginBottom: '16px' }}>
        <button className="btn" onClick={handleFolderSelect} disabled={loading}>
          Select Music Folder
        </button>
        <button className="btn" onClick={handleScan} disabled={loading || !folder}>
          Scan Folder
        </button>
        <button
          className="btn"
          onClick={handleUpdateGenres}
          disabled={loading || tracks.length === 0}
          style={{ marginLeft: '12px' }}
          title="Update genre tags from Spotify metadata"
        >
          Update Genres from Spotify
        </button>
      </div>

      {folder && (
        <p>
          <strong>Selected Folder:</strong> {folder}
        </p>
      )}

      {updateError && (
        <div style={{ color: '#dc2626', marginBottom: '12px' }}>{updateError}</div>
      )}

      {/* Progress bar & info */}
      {loading && updateProgress.total > 0 && (
        <div style={{ marginBottom: '12px' }}>
          <div style={{ marginBottom: '4px' }}>
            Updating genres: {progressPercent}% ({updateProgress.current} of {updateProgress.total})
          </div>
          <progress value={updateProgress.current} max={updateProgress.total} style={{ width: '100%' }} />
          <div style={{ fontSize: '0.9em', marginTop: '4px', fontStyle: 'italic' }}>
            Processing: {updateProgress.filePath}
          </div>
        </div>
      )}

      {tracks.length > 0 && (
        <div>
          <p>
            <strong>Tracks Found:</strong> {tracks.length}
          </p>

          <div style={{ marginTop: '16px', marginBottom: '16px' }}>
            <input
              type="text"
              className="input"
              placeholder="Crate Name"
              value={crateName}
              onChange={handleCrateNameChange}
              disabled={loading}
              spellCheck={false}
              style={{ width: '100%', maxWidth: '400px', marginBottom: '12px' }}
            />
            <button
              className="create-crate-button"
              onClick={createCrate}
              disabled={loading || selected.length === 0}
            >
              Create Crate
            </button>
            {createError && (
              <div style={{ color: '#dc2626', marginTop: '8px' }}>
                {createError}
              </div>
            )}
          </div>

          <Filtrations
            selectedGenres={selectedGenres}
            setSelectedGenres={setSelectedGenres}
            selectedVibes={selectedVibes}
            setSelectedVibes={setSelectedVibes}
            onFilter={handleFilter}
          />

          {hasScanned && (
            <TableDisplay
              tracks={tracks}
              selected={selected}
              toggleSelect={toggleSelect}
            />
          )}
        </div>
      )}
    </div>
  );
};

export default CrateCreator;
