//client/components/Filtrations.jsx

import React from 'react';

const genres = [
  'House',
  'Techno',
  'Deep House',
  'Hip Hop',
  'R&B',
  'Reggaeton',
  'Dancehall',
  'Soca',
  'Afrobeats',
  'Afro House',
  'Latin Pop',
  'Pop',
];

const vibes = ['Chill', 'Energetic', 'Dark', 'Uplifting', 'Sexy', 'Groovy'];

export default function Filtrations({
  selectedGenres,
  setSelectedGenres,
  selectedVibes,
  setSelectedVibes,
  onFilter,
}) {
  const handleGenreClick = (genre) => {
    const isSelected = selectedGenres.includes(genre);
    const updatedGenres = isSelected
      ? selectedGenres.filter((g) => g !== genre)
      : [...selectedGenres, genre];

    setSelectedGenres(updatedGenres);
    onFilter({ genre: updatedGenres, vibe: selectedVibes });
  };

  const handleVibeClick = (vibe) => {
    const isSelected = selectedVibes.includes(vibe);
    const updatedVibes = isSelected
      ? selectedVibes.filter((v) => v !== vibe)
      : [...selectedVibes, vibe];

    setSelectedVibes(updatedVibes);
    onFilter({ genre: selectedGenres, vibe: updatedVibes });
  };

  return (
    <div className="filtrations-container">
      <div className="filter-card">
        <h2 className="filter-title">Filter by Genre</h2>
        <div className="button-group horizontal-group">
          {genres.map((genre) => (
            <button
              key={genre}
              type="button"
              className={selectedGenres.includes(genre) ? 'btn-default' : 'btn-outline'}
              onClick={() => handleGenreClick(genre)}
            >
              {genre}
            </button>
          ))}
        </div>
      </div>

      <div className="filter-card">
        <h2 className="filter-title">Filter by Vibe</h2>
        <div className="button-group horizontal-group">
          {vibes.map((vibe) => (
            <button
              key={vibe}
              type="button"
              className={selectedVibes.includes(vibe) ? 'btn-default' : 'btn-outline'}
              onClick={() => handleVibeClick(vibe)}
            >
              {vibe}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
