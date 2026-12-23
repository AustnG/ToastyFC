import React, { useState, useMemo } from 'react';
import {
  IndexedClubData,
  aggregatePlayerStats,
  computeRecord,
  computeRivalries,
  filterMatchesBySeason,
} from '../lib/clubData';
import { navigate } from '../lib/router';

interface StatsViewProps {
  data: IndexedClubData;
  selectedSeasonId: string;
}

type LeaderboardMetric = 'goals' | 'assists' | 'points' | 'plusMinus' | 'blocks' | 'saves' | 'potmCount';

const LEADERBOARD_TABS: { key: LeaderboardMetric; label: string; rateLabel: string }[] = [
  { key: 'goals', label: 'Goals', rateLabel: 'G/G' },
  { key: 'assists', label: 'Assists', rateLabel: 'A/G' },
  { key: 'points', label: 'G+A', rateLabel: 'P/G' },
  { key: 'plusMinus', label: 'Plus-Minus', rateLabel: 'Apps' },
  { key: 'blocks', label: 'Blocks', rateLabel: 'B/G' },
  { key: 'saves', label: 'Saves', rateLabel: 'S/G' },
  { key: 'potmCount', label: 'POTM', rateLabel: 'Apps' },
];

export const StatsView: React.FC<StatsViewProps> = ({ data, selectedSeasonId }) => {
  const [metric, setMetric] = useState<LeaderboardMetric>('goals');

  const scopedMatches = useMemo(
    () => filterMatchesBySeason(data.raw.matches, selectedSeasonId),
    [data.raw.matches, selectedSeasonId]
  );

  const record = useMemo(() => computeRecord(scopedMatches), [scopedMatches]);
  const players = useMemo(
    () => aggregatePlayerStats(data, selectedSeasonId),
    [data, selectedSeasonId]
  );
  const rivalries = useMemo(
    () => computeRivalries(data, selectedSeasonId).slice(0, 8),
    [data, selectedSeasonId]
  );

  const rankedPlayers = useMemo(() => {
    return [...players]
      .filter((p) => {
        if (metric === 'plusMinus') return p.fullStatsApps > 0;
        return p[metric] > 0;
      })
      .sort((a, b) => {
        if (b[metric] !== a[metric]) return b[metric] - a[metric];
        return b.appearances - a.appearances;
      })
      .slice(0, 12);
  }, [players, metric]);

  const maxMetricVal = Math.max(
    ...rankedPlayers.map((p) => Math.abs(p[metric])),
    1
  );

  const seasonRows = useMemo(() => {
    return data.seasonsDesc.map((s) => {
      const m = data.raw.matches.filter((x) => x.seasonId === s.seasonId);
      return { season: s, record: computeRecord(m) };
    });
  }, [data]);

  const activeTab = LEADERBOARD_TABS.find((t) => t.key === metric) || LEADERBOARD_TABS[0];

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Page Header */}
      <section className="border-b border-[#26262f] pb-6">
        <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#cabba2] block">
          Official Club Analytics
        </span>
        <h1 className="font-display font-extrabold text-4xl sm:text-5xl uppercase tracking-tight text-white mt-1">
          Statistics, Leaderboards &amp; Rivalries
        </h1>
        <p className="text-xs font-mono text-zinc-400 mt-1">
          Per-game averages strictly divide by Full Stats appearances so unfilmed results never skew rates.
        </p>
      </section>

      {/* Top 4 KPI Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="broadcast-card rounded-xl p-5 space-y-1.5">
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400 block">
            {selectedSeasonId === 'ALL' ? 'All-Time Record' : 'Season Record'}
          </span>
          <div className="font-display font-extrabold text-3xl sm:text-4xl text-white tabular-nums">
            {record.wins} - {record.draws} - {record.losses}
          </div>
          <span className="text-[11px] font-mono text-zinc-500">W - D - L ({record.played} GP)</span>
        </div>

        <div className="broadcast-card rounded-xl p-5 space-y-1.5">
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400 block">
            Goals Scored
          </span>
          <div className="font-display font-extrabold text-3xl sm:text-4xl text-[#cabba2] tabular-nums">
            {record.goalsFor}
          </div>
          <span className="text-[11px] font-mono text-zinc-500">
            {record.played > 0 ? (record.goalsFor / record.played).toFixed(2) : '0.00'} per match
          </span>
        </div>

        <div className="broadcast-card rounded-xl p-5 space-y-1.5">
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400 block">
            Goal Differential
          </span>
          <div
            className={`font-display font-extrabold text-3xl sm:text-4xl tabular-nums ${
              record.goalDiff >= 0 ? 'text-white' : 'text-[#aa0000]'
            }`}
          >
            {record.goalDiff >= 0 ? `+${record.goalDiff}` : record.goalDiff}
          </div>
          <span className="text-[11px] font-mono text-zinc-500">
            {record.goalsFor} GF / {record.goalsAgainst} GA
          </span>
        </div>

        <div className="broadcast-card rounded-xl p-5 space-y-1.5">
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400 block">
            Win Rate
          </span>
          <div className="font-display font-extrabold text-3xl sm:text-4xl text-[#cabba2] tabular-nums">
            {record.winRate}%
          </div>
          <span className="text-[11px] font-mono text-zinc-500">{record.points} League Pts</span>
        </div>
      </section>

      {/* Main 2-Column: Leaderboards + Head-to-Head Rivalries */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Club Leaderboards */}
        <div className="lg:col-span-7 broadcast-card rounded-xl overflow-hidden">
          <div className="p-5 border-b border-[#26262f] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-extrabold text-2xl uppercase tracking-tight text-white">
                Club Leaderboards
              </h2>
              <span className="text-[10px] font-mono uppercase text-zinc-500">
                Top {rankedPlayers.length}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {LEADERBOARD_TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setMetric(t.key)}
                  className={`px-3 py-1.5 rounded-md text-[11px] font-mono uppercase tracking-wider transition-colors cursor-pointer ${
                    metric === t.key
                      ? 'bg-[#aa0000] text-white font-semibold'
                      : 'bg-[#0b0b0e] border border-[#26262f] text-zinc-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {rankedPlayers.length > 0 ? (
            <div
              tabIndex={0}
              role="region"
              aria-label="Club Leaderboard"
              className="table-scroll-region"
            >
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#26262f] text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                    <th className="py-2.5 px-4">#</th>
                    <th className="py-2.5 px-2">Player</th>
                    <th className="py-2.5 px-2 text-right">App</th>
                    <th className="py-2.5 px-2 text-right">Total</th>
                    <th className="py-2.5 px-3 text-right">{activeTab.rateLabel}</th>
                    <th className="py-2.5 px-4 w-32 hidden sm:table-cell">Share</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26262f]/70 text-xs font-mono">
                  {rankedPlayers.map((p, idx) => {
                    const val = p[metric];
                    const barWidth = Math.max(8, Math.round((Math.abs(val) / maxMetricVal) * 100));
                    const rateDisplay =
                      metric === 'goals'
                        ? p.goalsPerGame.toFixed(2)
                        : metric === 'assists'
                        ? p.assistsPerGame.toFixed(2)
                        : metric === 'points'
                        ? (p.goalsPerGame + p.assistsPerGame).toFixed(2)
                        : metric === 'blocks'
                        ? p.blocksPerGame.toFixed(2)
                        : metric === 'saves'
                        ? p.savesPerGame.toFixed(2)
                        : `${p.fullStatsApps || p.appearances}`;

                    return (
                      <tr
                        key={p.player.playerId}
                        onClick={() => navigate(`/players/${p.player.slug}`)}
                        className="hover:bg-[#1c1c23] transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 text-zinc-500">#{idx + 1}</td>
                        <td className="py-3 px-2 whitespace-nowrap">
                          <div className="text-white font-sans font-semibold">{p.player.name}</div>
                          <div className="text-[10px] text-zinc-500 uppercase">{p.position}</div>
                        </td>
                        <td className="py-3 px-2 text-right tabular-nums text-zinc-400">
                          {p.appearances}
                        </td>
                        <td className="py-3 px-2 text-right tabular-nums text-white font-bold text-sm">
                          {metric === 'plusMinus' && val > 0 ? `+${val}` : val}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums text-[#cabba2]">
                          {rateDisplay}
                        </td>
                        <td className="py-3 px-4 hidden sm:table-cell">
                          <div className="h-1.5 rounded-full bg-[#0b0b0e] overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                val < 0 ? 'bg-[#aa0000]' : 'bg-[#cabba2]'
                              }`}
                              style={{ width: `${barWidth}%` }}
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-xs font-mono text-zinc-500">
              No stats recorded for this category in the selected season.
            </div>
          )}
        </div>

        {/* Head-to-Head Rivalries */}
        <div className="lg:col-span-5 broadcast-card rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display font-extrabold text-2xl uppercase tracking-tight text-white">
              Head-to-Head Rivalries
            </h2>
            <p className="text-[11px] font-mono text-zinc-500">
              Most-played opponents &amp; tagged rivalries
            </p>
          </div>

          <div className="space-y-3">
            {rivalries.map((r) => {
              const winPct = r.matchesPlayed > 0 ? Math.round((r.wins / r.matchesPlayed) * 100) : 0;
              const lossPct =
                r.matchesPlayed > 0 ? Math.round((r.losses / r.matchesPlayed) * 100) : 0;
              const drawPct = Math.max(0, 100 - winPct - lossPct);
              return (
                <div
                  key={r.opponentId}
                  className="bg-[#0b0b0e] border border-[#26262f] rounded-lg p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-display font-bold text-xl uppercase text-white truncate">
                        vs {r.name}
                      </div>
                      <span className="text-[10px] font-mono text-zinc-500">
                        {r.matchesPlayed} {r.matchesPlayed === 1 ? 'Match' : 'Matches'} &middot; GD{' '}
                        <span className={r.goalDiff >= 0 ? 'text-[#cabba2]' : 'text-[#aa0000]'}>
                          {r.goalDiff >= 0 ? `+${r.goalDiff}` : r.goalDiff}
                        </span>
                      </span>
                    </div>

                    <span className="px-2.5 py-1 rounded bg-[#15151a] border border-[#343440] font-mono text-xs font-bold tabular-nums text-white shrink-0">
                      <span className="text-[#cabba2]">{r.wins}</span> - {r.draws} -{' '}
                      <span className="text-[#aa0000]">{r.losses}</span>
                    </span>
                  </div>

                  {/* W/D/L Split Bar */}
                  <div className="h-1.5 rounded-full bg-[#1c1c23] overflow-hidden flex gap-0.5">
                    {winPct > 0 && <div className="bg-[#cabba2]" style={{ width: `${winPct}%` }} />}
                    {drawPct > 0 && <div className="bg-zinc-500" style={{ width: `${drawPct}%` }} />}
                    {lossPct > 0 && <div className="bg-[#aa0000]" style={{ width: `${lossPct}%` }} />}
                  </div>

                  <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                    <span>
                      {r.goalsFor} GF / {r.goalsAgainst} GA
                    </span>
                    <div className="flex items-center gap-1">
                      <span className="mr-1">LAST 5:</span>
                      {r.lastFive.map((res, i) => (
                        <span
                          key={i}
                          className={`w-4 h-4 rounded-sm flex items-center justify-center font-bold text-[9px] ${
                            res === 'W'
                              ? 'bg-[#cabba2] text-[#0b0b0e]'
                              : res === 'L'
                              ? 'bg-[#aa0000] text-white'
                              : 'bg-zinc-700 text-white'
                          }`}
                        >
                          {res}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Season-by-Season Ledger */}
      <section className="broadcast-card rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#26262f]">
          <h2 className="font-display font-extrabold text-2xl uppercase tracking-tight text-white">
            Season-by-Season History
          </h2>
        </div>
        <div
          tabIndex={0}
          role="region"
          aria-label="Season by season team records"
          className="table-scroll-region"
        >
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#26262f] text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                <th className="py-2.5 px-4">Season</th>
                <th className="py-2.5 px-3">Division</th>
                <th className="py-2.5 px-3 text-right">GP</th>
                <th className="py-2.5 px-3 text-right">W-D-L</th>
                <th className="py-2.5 px-3 text-right">GF</th>
                <th className="py-2.5 px-3 text-right">GA</th>
                <th className="py-2.5 px-3 text-right">GD</th>
                <th className="py-2.5 px-4 text-right">Win %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#26262f]/70 text-xs font-mono">
              {seasonRows.map(({ season, record: r }) => (
                <tr key={season.seasonId} className="hover:bg-[#1c1c23] transition-colors">
                  <td className="py-3 px-4 font-sans font-semibold text-white whitespace-nowrap">
                    {season.name}
                    {season.status === 'Active' && (
                      <span className="ml-2 text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#aa0000] text-white">
                        Active
                      </span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-zinc-400 whitespace-nowrap">
                    {season.division || '-'}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-zinc-400">{r.played}</td>
                  <td className="py-3 px-3 text-right tabular-nums text-white font-semibold">
                    {r.wins}-{r.draws}-{r.losses}
                  </td>
                  <td className="py-3 px-3 text-right tabular-nums text-[#cabba2]">{r.goalsFor}</td>
                  <td className="py-3 px-3 text-right tabular-nums text-zinc-400">
                    {r.goalsAgainst}
                  </td>
                  <td
                    className={`py-3 px-3 text-right tabular-nums font-semibold ${
                      r.goalDiff >= 0 ? 'text-emerald-400' : 'text-[#aa0000]'
                    }`}
                  >
                    {r.goalDiff >= 0 ? `+${r.goalDiff}` : r.goalDiff}
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums text-white">{r.winRate}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
