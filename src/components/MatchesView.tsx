import React, { useState, useMemo } from 'react';
import { Play, Search, ChevronRight, Calendar, Filter } from 'lucide-react';
import {
  IndexedClubData,
  computeRecord,
  filterMatchesBySeason,
  formatKickoffTime,
  getMatchResult,
} from '../lib/clubData';
import { formatDateDisplay, compareDatesDesc } from '../lib/dateUtils';
import { navigate } from '../lib/router';

interface MatchesViewProps {
  data: IndexedClubData;
  selectedSeasonId: string;
}

type MatchFilter = 'ALL' | 'COMPLETED' | 'SCHEDULED' | 'VIDEO' | 'FULL_STATS';

export const MatchesView: React.FC<MatchesViewProps> = ({ data, selectedSeasonId }) => {
  const [filter, setFilter] = useState<MatchFilter>('ALL');
  const [search, setSearch] = useState('');

  const scopedMatches = useMemo(() => {
    const base = filterMatchesBySeason(data.raw.matches, selectedSeasonId);
    return [...base].sort((a, b) => compareDatesDesc(a.date, b.date, a.time, b.time));
  }, [data.raw.matches, selectedSeasonId]);

  const record = useMemo(() => computeRecord(scopedMatches), [scopedMatches]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedMatches.filter((m) => {
      if (filter === 'COMPLETED' && m.status !== 'Completed') return false;
      if (filter === 'SCHEDULED' && m.status === 'Completed') return false;
      if (filter === 'VIDEO' && !data.highlightByMatchId.has(m.matchId)) return false;
      if (filter === 'FULL_STATS' && m.statsStatus !== 'Full Stats') return false;
      if (q) {
        const hay = `${m.opponentName} ${m.seasonName || ''} ${m.date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [scopedMatches, filter, search, data.highlightByMatchId]);

  const pills: { id: MatchFilter; label: string }[] = [
    { id: 'ALL', label: 'All' },
    { id: 'COMPLETED', label: 'Results' },
    { id: 'SCHEDULED', label: 'Upcoming' },
    { id: 'VIDEO', label: 'Has Film' },
    { id: 'FULL_STATS', label: 'Full Stats' },
  ];

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#26262f] pb-6">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#cabba2] block">
            Fixtures &amp; Results
          </span>
          <h1 className="font-display font-extrabold text-4xl sm:text-5xl uppercase tracking-tight text-white mt-1">
            Match Center
          </h1>
          <p className="text-xs font-mono text-zinc-400 mt-1">
            {record.wins}W - {record.draws}D - {record.losses}L &middot; {record.goalsFor} GF /{' '}
            {record.goalsAgainst} GA ({record.goalDiff >= 0 ? `+${record.goalDiff}` : record.goalDiff})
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
            placeholder="Search opponent or date..."
            aria-label="Search matches"
            className="w-full bg-[#15151a] border border-[#26262f] focus:border-[#cabba2] rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder:text-zinc-500"
          />
        </div>
      </section>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center gap-2">
        <Filter size={14} className="text-zinc-500 mr-1" aria-hidden="true" />
        {pills.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setFilter(p.id)}
            className={`px-3.5 py-1.5 rounded-md text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer ${
              filter === p.id
                ? 'bg-[#aa0000] text-white font-semibold'
                : 'bg-[#15151a] border border-[#26262f] text-zinc-400 hover:text-white'
            }`}
          >
            {p.label}
          </button>
        ))}
        <span className="ml-auto text-xs font-mono text-zinc-500">
          {filtered.length} {filtered.length === 1 ? 'match' : 'matches'}
        </span>
      </div>

      {/* Match Rows */}
      <div className="space-y-2.5">
        {filtered.map((m) => {
          const res = getMatchResult(m);
          const opp = m.opponentId ? data.opponentById.get(m.opponentId) : undefined;
          const hasVideo = data.highlightByMatchId.has(m.matchId);
          const venue = m.venueId ? data.venueById.get(m.venueId) : undefined;

          return (
            <button
              key={m.matchId}
              type="button"
              onClick={() => navigate(`/matches/${m.matchId}`)}
              className="w-full broadcast-card hover:border-[#cabba2]/60 rounded-xl px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-left transition-colors cursor-pointer group"
            >
              {/* Left: Date & Meta */}
              <div className="flex items-center gap-4 min-w-0">
                <div
                  className={`w-9 h-9 rounded-md font-mono font-bold text-xs flex items-center justify-center shrink-0 ${
                    res === 'W'
                      ? 'bg-[#cabba2] text-[#0b0b0e]'
                      : res === 'L'
                      ? 'bg-[#aa0000] text-white'
                      : res === 'D'
                      ? 'bg-zinc-700 text-white'
                      : 'bg-[#1c1c23] border border-[#343440] text-[#cabba2]'
                  }`}
                >
                  {res || <Calendar size={14} aria-hidden="true" />}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-zinc-400">
                    <span>{formatDateDisplay(m.date)}</span>
                    {m.time && <span>&middot; {formatKickoffTime(m.time)}</span>}
                    {m.seasonName && (
                      <span className="hidden md:inline text-zinc-500">&middot; {m.seasonName}</span>
                    )}
                  </div>
                  <div className="font-display font-bold text-2xl uppercase text-white tracking-tight truncate mt-0.5">
                    TOASTY FC <span className="text-zinc-500 font-normal">vs</span>{' '}
                    <span className="text-[#cabba2]">{m.opponentName}</span>
                  </div>
                  {venue && (
                    <div className="text-[11px] font-mono text-zinc-500 truncate">
                      {venue.name}
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Scorebug & Badges */}
              <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                <div className="flex items-center gap-2">
                  {hasVideo && (
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#aa0000]/20 border border-[#aa0000]/40 text-white text-[10px] font-mono uppercase">
                      <Play size={10} fill="currentColor" aria-hidden="true" /> Film
                    </span>
                  )}
                  <span className="px-2 py-1 rounded bg-[#0b0b0e] border border-[#26262f] text-zinc-400 text-[10px] font-mono uppercase">
                    {m.statsStatus}
                  </span>
                </div>

                {m.status === 'Completed' ? (
                  <div className="inline-flex items-center bg-[#0b0b0e] border border-[#343440] rounded-lg px-3 py-1.5 font-mono font-bold text-base tabular-nums gap-2">
                    <span className="text-[#cabba2]">TOA {m.toastyScore ?? 0}</span>
                    <span className="text-zinc-600">-</span>
                    <span className="text-white">
                      {m.opponentScore ?? 0}{' '}
                      <span className="text-zinc-400 text-xs">
                        {opp?.shortName || m.opponentName.slice(0, 3).toUpperCase()}
                      </span>
                    </span>
                  </div>
                ) : (
                  <span className="px-3 py-1.5 rounded-lg bg-[#cabba2]/15 border border-[#cabba2]/40 text-[#cabba2] font-mono text-xs uppercase font-semibold">
                    Scheduled
                  </span>
                )}

                <ChevronRight
                  size={16}
                  aria-hidden="true"
                  className="text-zinc-500 group-hover:text-[#cabba2] transition-colors"
                />
              </div>
            </button>
          );
        })}

        {filtered.length === 0 && (
          <div className="broadcast-card rounded-xl p-10 text-center text-sm font-mono text-zinc-500">
            No matches match the current filter.
          </div>
        )}
      </div>
    </div>
  );
};
