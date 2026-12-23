import React, { useState, useMemo } from 'react';
import {
  ArrowLeft,
  Share2,
  Check,
  Shield,
  Play,
  Trophy,
} from 'lucide-react';
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
  Tooltip,
} from 'recharts';
import {
  IndexedClubData,
  aggregatePlayerStats,
  computePercentileTier,
  getMatchResult,
} from '../lib/clubData';
import { formatDateDisplay, compareDatesDesc } from '../lib/dateUtils';
import { navigate, trackEvent } from '../lib/router';

interface PlayerDetailViewProps {
  data: IndexedClubData;
  slug: string;
}

export const PlayerDetailView: React.FC<PlayerDetailViewProps> = ({ data, slug }) => {
  const [scopeSeasonId, setScopeSeasonId] = useState<string>('ALL');
  const [copied, setCopied] = useState(false);

  const player =
    data.playerBySlug.get(slug) ||
    data.raw.players.find((p) => p.playerId.toLowerCase() === slug.toLowerCase());

  const playerSeasons = useMemo(() => {
    if (!player) return [];
    const ids = new Set(
      data.raw.roster.filter((r) => r.playerId === player.playerId).map((r) => r.seasonId)
    );
    return data.seasonsDesc.filter((s) => ids.has(s.seasonId));
  }, [data, player]);

  const scopedPool = useMemo(
    () => aggregatePlayerStats(data, scopeSeasonId),
    [data, scopeSeasonId]
  );

  const stats = useMemo(
    () => (player ? scopedPool.find((p) => p.player.playerId === player.playerId) : undefined),
    [scopedPool, player]
  );

  if (!player || !stats) {
    return (
      <div className="broadcast-card rounded-xl p-10 text-center space-y-4">
        <h1 className="font-display font-extrabold text-3xl uppercase text-white">
          Player Not Found
        </h1>
        <button
          type="button"
          onClick={() => navigate('/roster')}
          className="bg-[#aa0000] text-white text-xs font-mono uppercase px-4 py-2.5 rounded-lg cursor-pointer"
        >
          Back to Roster
        </button>
      </div>
    );
  }

  // Match-by-match log for this player
  const matchLog = data.raw.playerMatchStats
    .filter((ps) => ps.playerId === player.playerId)
    .map((ps) => ({
      ps,
      match: data.raw.matches.find((m) => m.matchId === ps.matchId),
    }))
    .filter((item) => {
      if (!item.match) return false;
      if (scopeSeasonId !== 'ALL' && item.match.seasonId !== scopeSeasonId) return false;
      return true;
    })
    .sort((a, b) =>
      compareDatesDesc(a.match!.date, b.match!.date, a.match!.time, b.match!.time)
    );

  // Build hexagonal radar data (normalize vs club maximums so chart always looks meaningful)
  const maxGoalsPg = Math.max(...scopedPool.map((p) => p.goalsPerGame), 0.5);
  const maxAstPg = Math.max(...scopedPool.map((p) => p.assistsPerGame), 0.5);
  const maxBlkPg = Math.max(...scopedPool.map((p) => p.blocksPerGame), 0.5);
  const maxSavPg = Math.max(...scopedPool.map((p) => p.savesPerGame), 0.5);
  const maxApps = Math.max(...scopedPool.map((p) => p.appearances), 1);

  const isGK = stats.position === 'Goalkeeper' || stats.saves >= 10;

  const radarData = isGK
    ? [
        { metric: 'Saves/G', value: Math.min(100, Math.round((stats.savesPerGame / maxSavPg) * 100)) },
        { metric: 'Clean Sheets', value: Math.min(100, stats.cleanSheets * 25) },
        { metric: 'Blocks/G', value: Math.min(100, Math.round((stats.blocksPerGame / maxBlkPg) * 100)) },
        { metric: 'Playmaking', value: Math.min(100, Math.round((stats.assistsPerGame / maxAstPg) * 100)) },
        { metric: 'Impact +/-', value: Math.max(15, Math.min(100, 50 + stats.plusMinus * 3)) },
        { metric: 'Availability', value: Math.min(100, Math.round((stats.appearances / maxApps) * 100)) },
      ]
    : [
        { metric: 'Scoring', value: Math.min(100, Math.round((stats.goalsPerGame / maxGoalsPg) * 100)) },
        { metric: 'Playmaking', value: Math.min(100, Math.round((stats.assistsPerGame / maxAstPg) * 100)) },
        { metric: 'Accuracy', value: stats.shotAccuracy ?? 45 },
        { metric: 'Defense', value: Math.min(100, Math.round((stats.blocksPerGame / maxBlkPg) * 100)) },
        { metric: 'Impact +/-', value: Math.max(15, Math.min(100, 50 + stats.plusMinus * 3)) },
        { metric: 'Availability', value: Math.min(100, Math.round((stats.appearances / maxApps) * 100)) },
      ];

  const kpis = [
    {
      label: 'Goals / G',
      value: stats.goalsPerGame.toFixed(2),
      sub: `${stats.goals} Total`,
      tier: computePercentileTier(
        stats.goalsPerGame,
        scopedPool.map((p) => p.goalsPerGame)
      ),
    },
    {
      label: 'Assists / G',
      value: stats.assistsPerGame.toFixed(2),
      sub: `${stats.assists} Total`,
      tier: computePercentileTier(
        stats.assistsPerGame,
        scopedPool.map((p) => p.assistsPerGame)
      ),
    },
    {
      label: 'Plus-Minus',
      value: stats.plusMinus >= 0 ? `+${stats.plusMinus}` : `${stats.plusMinus}`,
      sub: `${stats.fullStatsApps} Stat Games`,
      tier: computePercentileTier(
        stats.plusMinus,
        scopedPool.map((p) => p.plusMinus)
      ),
    },
    {
      label: 'Shot Acc.',
      value: stats.shotAccuracy !== null ? `${stats.shotAccuracy}%` : '-',
      sub: `${stats.shotsOnTarget}/${stats.totalShots} SOT`,
      tier: computePercentileTier(
        stats.shotAccuracy ?? 0,
        scopedPool.map((p) => p.shotAccuracy ?? 0)
      ),
    },
    {
      label: isGK ? 'Saves' : 'Blocks / G',
      value: isGK ? `${stats.saves}` : stats.blocksPerGame.toFixed(2),
      sub: isGK ? `${stats.cleanSheets} Clean Sheets` : `${stats.blocks} Total`,
      tier: computePercentileTier(
        isGK ? stats.saves : stats.blocksPerGame,
        scopedPool.map((p) => (isGK ? p.saves : p.blocksPerGame))
      ),
    },
    {
      label: 'POTM',
      value: `${stats.potmCount}`,
      sub: `${stats.appearances} Apps`,
      tier: computePercentileTier(
        stats.potmCount,
        scopedPool.map((p) => p.potmCount)
      ),
    },
  ];

  const handleShare = () => {
    navigator.clipboard?.writeText(window.location.href);
    setCopied(true);
    trackEvent('share_player', { player_slug: player.slug });
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => navigate('/roster')}
          className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-zinc-400 hover:text-[#cabba2] cursor-pointer"
        >
          <ArrowLeft size={14} aria-hidden="true" /> Squad Roster
        </button>

        <div className="flex items-center gap-2.5">
          <label htmlFor="player-season-scope" className="sr-only">
            Filter Player Season
          </label>
          <select
            id="player-season-scope"
            value={scopeSeasonId}
            onChange={(e) => setScopeSeasonId(e.target.value)}
            className="bg-[#15151a] border border-[#26262f] text-[#cabba2] text-xs font-mono uppercase rounded-md px-3 py-1.5 cursor-pointer"
          >
            <option value="ALL">All-Time Career</option>
            {playerSeasons.map((s) => (
              <option key={s.seasonId} value={s.seasonId}>
                {s.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#15151a] border border-[#26262f] hover:border-[#cabba2] text-xs font-mono uppercase text-zinc-300 cursor-pointer"
          >
            {copied ? (
              <>
                <Check size={13} className="text-emerald-400" aria-hidden="true" /> Copied
              </>
            ) : (
              <>
                <Share2 size={13} aria-hidden="true" /> Share
              </>
            )}
          </button>
        </div>
      </div>

      {/* Pro Athlete Hero Banner */}
      <section className="broadcast-hero rounded-2xl border border-[#26262f] overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-6 sm:p-8 items-center">
          {/* Left: Identity & Vitals */}
          <div className="lg:col-span-4 space-y-4">
            <div className="font-display font-extrabold text-7xl sm:text-8xl leading-none text-[#cabba2]/30 tracking-tighter select-none">
              {stats.number !== '-' ? stats.number.padStart(2, '0') : 'FC'}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[#cabba2]">
                {stats.isCaptain && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#aa0000] text-white font-semibold">
                    <Shield size={10} aria-hidden="true" /> Captain
                  </span>
                )}
                <span>{stats.position}</span>
                <span>&middot;</span>
                <span>{stats.appearances} Caps</span>
                <span>&middot;</span>
                <span>{stats.seasonsPlayed} Seasons</span>
              </div>
              <h1 className="font-display font-extrabold text-4xl sm:text-5xl uppercase tracking-tight text-white mt-1.5 leading-none">
                {player.name}
              </h1>
            </div>

            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-mono text-zinc-400 pt-2 border-t border-[#26262f]">
              {player.height && <span>HT: {player.height}</span>}
              {player.preferredFoot && <span>FOOT: {player.preferredFoot}</span>}
              {player.birthplace && <span>FROM: {player.birthplace}</span>}
            </div>

            {player.bio && (
              <p className="text-xs text-zinc-300 leading-relaxed">{player.bio}</p>
            )}
          </div>

          {/* Center: Portrait */}
          <div className="lg:col-span-3 flex justify-center">
            <div className="w-56 h-72 rounded-xl overflow-hidden bg-[#0e0e12] border border-[#cabba2]/30 shadow-2xl relative">
              {stats.photoUrl ? (
                <img
                  src={stats.photoUrl}
                  alt={player.name}
                  className="w-full h-full object-cover object-top"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center font-display font-extrabold text-7xl text-[#cabba2]/25">
                  #{stats.number}
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0b0b0e] to-transparent" />
            </div>
          </div>

          {/* Right: 2x3 Broadcast Stat Grid */}
          <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-3 gap-3">
            {kpis.map((kpi) => (
              <div
                key={kpi.label}
                className="bg-[#0b0b0e]/90 border border-[#26262f] rounded-xl p-3.5 flex flex-col justify-between gap-1.5"
              >
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  {kpi.label}
                </span>
                <div className="font-mono font-bold text-2xl text-white tabular-nums">
                  {kpi.value}
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-mono text-zinc-500">{kpi.sub}</span>
                  <span
                    className={`text-[9px] font-mono font-semibold uppercase px-1.5 py-0.5 rounded ${
                      kpi.tier === 'ELITE'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : kpi.tier === 'ABOVE AVG'
                        ? 'bg-[#cabba2]/15 text-[#cabba2]'
                        : 'bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    {kpi.tier}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom 2-Column: Radar Chart + Recent Match Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Player Radar Chart */}
        <div className="lg:col-span-5 broadcast-card rounded-xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-extrabold text-2xl uppercase tracking-tight text-white">
                Player Radar Profile
              </h2>
              <p className="text-[11px] font-mono text-zinc-500">
                Normalized vs. Toasty FC squad leaders ({isGK ? 'Goalkeeper' : 'Outfield'})
              </p>
            </div>
          </div>

          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData} cx="50%" cy="50%" outerRadius="74%">
                <PolarGrid stroke="#26262f" />
                <PolarAngleAxis
                  dataKey="metric"
                  tick={{ fill: '#cabba2', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                />
                <Radar
                  name={player.shortName}
                  dataKey="value"
                  stroke="#aa0000"
                  strokeWidth={2}
                  fill="#cabba2"
                  fillOpacity={0.28}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#15151a',
                    borderColor: '#343440',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontFamily: 'JetBrains Mono',
                  }}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Match Log */}
        <div className="lg:col-span-7 broadcast-card rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#26262f] flex items-center justify-between">
            <h2 className="font-display font-extrabold text-2xl uppercase tracking-tight text-white">
              Match Log
            </h2>
            <span className="text-[11px] font-mono text-zinc-400">
              {matchLog.length} Recorded Appearances
            </span>
          </div>

          {matchLog.length > 0 ? (
            <div
              tabIndex={0}
              role="region"
              aria-label="Player Match Log"
              className="table-scroll-region max-h-[380px]"
            >
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#26262f] text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                    <th className="py-2.5 px-4">Match</th>
                    <th className="py-2.5 px-2">Result</th>
                    <th className="py-2.5 px-2 text-right">G</th>
                    <th className="py-2.5 px-2 text-right">A</th>
                    <th className="py-2.5 px-2 text-right">SOT</th>
                    <th className="py-2.5 px-2 text-right">BLK</th>
                    <th className="py-2.5 px-2 text-right">+/-</th>
                    <th className="py-2.5 px-3 text-center">Film</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#26262f]/70 text-xs font-mono">
                  {matchLog.map(({ ps, match }) => {
                    if (!match) return null;
                    const res = getMatchResult(match);
                    const hasVideo = data.highlightByMatchId.has(match.matchId);
                    return (
                      <tr
                        key={match.matchId}
                        onClick={() => navigate(`/matches/${match.matchId}`)}
                        className="hover:bg-[#1c1c23] transition-colors cursor-pointer"
                      >
                        <td className="py-2.5 px-4 whitespace-nowrap">
                          <div className="text-white font-sans font-medium flex items-center gap-1.5">
                            <span>vs {match.opponentName}</span>
                            {ps.potm && (
                              <Trophy size={11} className="text-[#cabba2]" aria-hidden="true" />
                            )}
                          </div>
                          <div className="text-[10px] text-zinc-500">
                            {formatDateDisplay(match.date)}
                          </div>
                        </td>
                        <td className="py-2.5 px-2 whitespace-nowrap tabular-nums">
                          <span
                            className={`font-bold ${
                              res === 'W'
                                ? 'text-[#cabba2]'
                                : res === 'L'
                                ? 'text-[#aa0000]'
                                : 'text-zinc-400'
                            }`}
                          >
                            {res || '-'} {match.toastyScore ?? '-'}-{match.opponentScore ?? '-'}
                          </span>
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums text-[#cabba2] font-bold">
                          {ps.goals ?? 0}
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums text-zinc-300">
                          {ps.assists ?? 0}
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums text-zinc-400">
                          {ps.shotsOnTarget ?? 0}
                        </td>
                        <td className="py-2.5 px-2 text-right tabular-nums text-zinc-400">
                          {ps.blocks ?? 0}
                        </td>
                        <td
                          className={`py-2.5 px-2 text-right tabular-nums font-semibold ${
                            (ps.plusMinus ?? 0) > 0
                              ? 'text-emerald-400'
                              : (ps.plusMinus ?? 0) < 0
                              ? 'text-[#aa0000]'
                              : 'text-zinc-500'
                          }`}
                        >
                          {ps.plusMinus !== null
                            ? ps.plusMinus > 0
                              ? `+${ps.plusMinus}`
                              : ps.plusMinus
                            : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {hasVideo ? (
                            <span className="inline-flex items-center justify-center w-6 h-6 rounded bg-[#aa0000]/20 text-[#aa0000]">
                              <Play size={11} fill="currentColor" aria-hidden="true" />
                            </span>
                          ) : (
                            <span className="text-zinc-600">-</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-8 text-center text-xs font-mono text-zinc-500">
              No individual match stat rows recorded for this season scope.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
