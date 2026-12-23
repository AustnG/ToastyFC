import React, { useState, useMemo } from 'react';
import { Shield, ChevronRight, Search } from 'lucide-react';
import { IndexedClubData, aggregatePlayerStats } from '../lib/clubData';
import { navigate } from '../lib/router';

interface RosterViewProps {
  data: IndexedClubData;
  selectedSeasonId: string;
}

const POSITIONS = ['ALL', 'Forward', 'Midfielder', 'Defender', 'Goalkeeper'];

export const RosterView: React.FC<RosterViewProps> = ({ data, selectedSeasonId }) => {
  const [posFilter, setPosFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [activeOnly, setActiveOnly] = useState(false);

  const players = useMemo(() => {
    const base = aggregatePlayerStats(data, selectedSeasonId);
    const q = search.trim().toLowerCase();
    return base
      .filter((p) => {
        if (activeOnly && !p.player.active) return false;
        if (posFilter !== 'ALL' && p.position !== posFilter) return false;
        if (q && !p.player.name.toLowerCase().includes(q) && !p.number.includes(q)) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.isCaptain !== b.isCaptain) return a.isCaptain ? -1 : 1;
        if (b.appearances !== a.appearances) return b.appearances - a.appearances;
        return a.player.name.localeCompare(b.player.name);
      });
  }, [data, selectedSeasonId, posFilter, search, activeOnly]);

  const seasonLabel =
    selectedSeasonId === 'ALL'
      ? 'All-Time Club Roster'
      : data.seasonById.get(selectedSeasonId)?.name || 'Season Roster';

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#26262f] pb-6">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#cabba2] block">
            {seasonLabel}
          </span>
          <h1 className="font-display font-extrabold text-4xl sm:text-5xl uppercase tracking-tight text-white mt-1">
            Squad &amp; Player Profiles
          </h1>
          <p className="text-xs font-mono text-zinc-400 mt-1">
            Select any player for full career splits, radar chart, and match-by-match stats.
          </p>
        </div>

        <div className="relative w-full md:w-72">
          <Search
            size={15}
            aria-hidden="true"
            className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search player or #..."
            aria-label="Search roster"
            className="w-full bg-[#15151a] border border-[#26262f] focus:border-[#cabba2] rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder:text-zinc-500"
          />
        </div>
      </section>

      {/* Filter Controls */}
      <div className="flex flex-wrap items-center gap-2">
        {POSITIONS.map((pos) => (
          <button
            key={pos}
            type="button"
            onClick={() => setPosFilter(pos)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer ${
              posFilter === pos
                ? 'bg-[#aa0000] text-white font-semibold'
                : 'bg-[#15151a] border border-[#26262f] text-zinc-400 hover:text-white'
            }`}
          >
            {pos}
          </button>
        ))}

        {selectedSeasonId === 'ALL' && (
          <button
            type="button"
            onClick={() => setActiveOnly((prev) => !prev)}
            className={`ml-auto px-3 py-1.5 rounded-md text-xs font-mono uppercase tracking-wider border transition-colors cursor-pointer ${
              activeOnly
                ? 'bg-[#cabba2]/15 border-[#cabba2] text-[#cabba2]'
                : 'bg-[#15151a] border-[#26262f] text-zinc-400 hover:text-white'
            }`}
          >
            Active Only
          </button>
        )}
      </div>

      {/* Player Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
        {players.map((p) => (
          <button
            key={p.player.playerId}
            type="button"
            onClick={() => navigate(`/players/${p.player.slug}`)}
            className="broadcast-card hover:border-[#cabba2]/70 rounded-xl overflow-hidden text-left group transition-colors cursor-pointer flex flex-col justify-between"
          >
            <div>
              <div className="h-56 bg-[#0e0e12] relative overflow-hidden">
                {p.photoUrl ? (
                  <img
                    src={p.photoUrl}
                    alt={p.player.name}
                    loading="lazy"
                    className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-display font-extrabold text-6xl text-[#cabba2]/20">
                    {p.number !== '-' ? `#${p.number}` : p.player.shortName.slice(0, 2)}
                  </div>
                )}
                <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#15151a] to-transparent" />
                <span className="absolute top-3 left-3 bg-[#0b0b0e]/85 border border-[#cabba2]/40 text-[#cabba2] font-mono font-bold text-xs px-2 py-0.5 rounded">
                  #{p.number}
                </span>
                {p.isCaptain && (
                  <span className="absolute top-3 right-3 bg-[#aa0000] text-white font-mono font-bold text-[10px] uppercase px-2 py-0.5 rounded inline-flex items-center gap-1">
                    <Shield size={10} aria-hidden="true" /> Captain
                  </span>
                )}
              </div>

              <div className="px-4 pt-3 pb-4">
                <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#cabba2] block">
                  {p.position}
                </span>
                <h2 className="font-display font-extrabold text-2xl uppercase text-white leading-tight mt-0.5 truncate">
                  {p.player.name}
                </h2>
              </div>
            </div>

            <div className="px-4 py-3 bg-[#101015] border-t border-[#26262f] flex items-center justify-between text-xs font-mono">
              <div className="flex items-center gap-3 tabular-nums">
                <div>
                  <span className="text-[#cabba2] font-bold">{p.goals}</span>{' '}
                  <span className="text-zinc-500 text-[10px]">G</span>
                </div>
                <div>
                  <span className="text-white font-bold">{p.assists}</span>{' '}
                  <span className="text-zinc-500 text-[10px]">A</span>
                </div>
                <div>
                  <span className="text-zinc-300">{p.appearances}</span>{' '}
                  <span className="text-zinc-500 text-[10px]">APP</span>
                </div>
              </div>
              <ChevronRight
                size={14}
                aria-hidden="true"
                className="text-zinc-500 group-hover:text-[#cabba2] transition-colors"
              />
            </div>
          </button>
        ))}
      </div>

      {players.length === 0 && (
        <div className="broadcast-card rounded-xl p-10 text-center text-sm font-mono text-zinc-500">
          No players match this filter.
        </div>
      )}
    </div>
  );
};
