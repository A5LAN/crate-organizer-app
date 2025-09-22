//client/components/TableDisplay.jsx

import React, { useState } from 'react';

export default function Table({ tracks, selected, toggleSelect }) {
  const [sortConfig, setSortConfig] = useState({ key: null, direction: 'ascending' });

  // Helper to get display value from the field, safely handling possible objects
  const getDisplayValue = (field) => {
    if (field == null) return '';
    if (typeof field === 'string' || typeof field === 'number') return field;
    if (typeof field === 'object' && 'text' in field) return field.text;
    return '';
  };

  // Sorting logic using extracted display values
  const sortedTracks = [...tracks].sort((a, b) => {
    if (!sortConfig.key) return 0;

    const aValue = getDisplayValue(a[sortConfig.key]);
    const bValue = getDisplayValue(b[sortConfig.key]);

    if (typeof aValue === 'number' && typeof bValue === 'number') {
      return sortConfig.direction === 'ascending' ? aValue - bValue : bValue - aValue;
    } else {
      return sortConfig.direction === 'ascending'
        ? aValue.toString().localeCompare(bValue.toString())
        : bValue.toString().localeCompare(aValue.toString());
    }
  });

  const handleSort = (key) => {
    let direction = 'ascending';
    if (sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };

  return (
    <div className="table-container">
      <table className="track-table">
        <thead>
          <tr>
            <th></th>{/* For checkbox column */}
            <th onClick={() => handleSort('title')}>Song</th>
            <th onClick={() => handleSort('artist')}>Artist</th>
            <th onClick={() => handleSort('bpm')}>BPM</th>
            <th onClick={() => handleSort('genre')}>Genre</th>
            <th onClick={() => handleSort('comment')}>Comment</th>
            <th onClick={() => handleSort('year')}>Year</th>
          </tr>
        </thead>
        <tbody>
          {sortedTracks.map((track, idx) => {
            const originalIndex = tracks.indexOf(track);
            return (
              <tr key={originalIndex}>
                <td><input type="checkbox" checked={selected.includes(originalIndex)} onChange={() => toggleSelect(originalIndex)} /></td>
                <td>{getDisplayValue(track.title)}</td>
                <td>{getDisplayValue(track.artist)}</td>
                <td>{getDisplayValue(track.bpm)}</td>
                <td>{getDisplayValue(track.genre)}</td>
                <td>{getDisplayValue(track.comment)}</td>
                <td>{getDisplayValue(track.year)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
