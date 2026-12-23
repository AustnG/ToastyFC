import React, { useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  MapPin,
  Trophy,
  Share2,
  Check,
  Play,
  ExternalLink,
} from 'lucide-react';
import {
  IndexedClubData,
  extractYouTubeId,
  formatKickoffTime,
  parseVideoSeconds,
} from '../lib/clubData';
import { formatDateDisplay } from '../lib/dateUtils';
import { navigate, trackEvent } from '../lib/router';

interface MatchDetailViewProps {
  data: IndexedClubData;
  matchId: string;
}

export const MatchDetailView: React.FC<MatchDetailViewProps> = ({ data, matchId }) => {
  const [copied, setCopied] = useState(false);
  const [videoStartSec, setVideoStartSec] = useState<number>(0);

  const match = data.raw.matches.find((m) => m.matchId === matchId);

  if (!match) {
    return (
      <div className="broadcast-card rounded-xl p-10 text-center space-y-4">
        <h1 className="font-display font-extrabold text-3xl uppercase text-white">
          Match Not Found
        </h1>
        <button
          type="button"
          onClick={() => navigate('/matches')}
          className="bg-[#aa0000] text-white text-xs font-mono uppercase px-4 py-2.5 rounded-lg cursor-pointer"
        >
          Back to Matches
        </button>
      </div>
    );
  }

  const season = data.seasonById.get(match.seasonId);
  const opponent = match.opponentId ? data.opponentById.get(match.opponentId) : undefined;
  const venue = match.venueId ? data.venueById.get(match.venueId) : undefined;
  const potm = match.potmPlayerId ? data.playerById.get(match.potmPlayerId) : undefined;
  const highlight = data.highlightByMatchId.get(match.matchId);
  const ytId = extractYouTubeId(highlight?.url);

  const teamStatsRows = data.raw.teamMatchStats.filter((t) => t.matchId === match.matchId);
  const toastyStats = teamStatsRows.find((t) => t.team === 'TOASTY');
  const oppStats = teamStatsRows.find((t) => t.team !== 'TOASTY');

  const boxScore = data.raw.playerMatchStats
    .filter((p) => p.matchId === match.matchId)
    .sort((a, b) => {
      const ptsA = (a.goals ?? 0) * 2 + (a.assists ?? 0);
      const ptsB = (b.goals ?? 0) * 2 + (b.assists ?? 0);
      if (ptsB !== ptsA) return ptsB - ptsA;
      return (b.plusMinus ?? -99) - (a.plusMinus ?? -99);
    });

  const events = data.raw.matchEvents
    .filter((e) => e.matchId === match.matchId)
    .sort((a, b) => parseVideoSeconds(a.videoTime) - parseVideoSeconds(b.videoTime));

  const statBars: { label: string; toasty: number; opp: number }[] = [];
  if (toastyStats || oppStats) {
    const candidates: { label: string; t: number | null | undefined; o: number | null | undefined }[] =
      [
        { label: 'Shots on Target', t: toastyStats?.shotsOnTarget, o: oppStats?.shotsOnTarget },
        { label: 'Shots Off Target', t: toastyStats?.shotsOffTarget, o: oppStats?.shotsOffTarget },
        { label: 'Saves', t: toastyStats?.saves, o: oppStats?.saves },
        { label: 'Blocks', t: toastyStats?.blocks, o: oppStats?.blocks },
        { label: 'Fouls', t: toastyStats?.fouls, o: oppStats?.fouls },
        { label: 'Corners', t: toastyStats?.corners, o: oppStats?.corners },
        { label: 'Yellow Cards', t: toastyStats?.yellows, o: oppStats?.yellows },
        { label: 'Red Cards', t: toastyStats?.reds, o: oppStats?.reds },
      ];
    candidates.forEach((c) => {
      if ((c.t !== null && c.t !== undefined) || (c.o !== null && c.o !== undefined)) {
        statBars.push({ label: c.label, toasty: c.t ?? 0, opp: c.o ?? 0 });
      }
    });
  }

  const handleShare = () => {
    const url = window.location.href;
    navigator.clipboard?.writeText(url);
    setCopied(true);
    trackEvent('share_match', { match_id: match.matchId });
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Top Breadcrumb + Share */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate('/matches')}
          className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-zinc-400 hover:text-[#cabba2] cursor-pointer"
        >
          <ArrowLeft size={14} aria-hidden="true" /> All Matches
        </button>

        <button
          type="button"
          onClick={handleShare}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#15151a] border border-[#26262f] hover:border-[#cabba2] text-xs font-mono uppercase text-zinc-300 cursor-pointer"
        >
          {copied ? (
            <>
              <Check size={13} className="text-emerald-400" aria-hidden="true" /> Link Copied
            </>
          ) : (
            <>
              <Share2 size={13} aria-hidden="true" /> Share Match
            </>
          )}
        </button>
      </div>

      {/* Broadcast Match Header */}
      <section className="broadcast-hero rounded-2xl border border-[#26262f] p-6 sm:p-10 text-center space-y-5">
        <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono uppercase tracking-[0.14em] text-[#cabba2]">
          <span>{season?.name || match.seasonName || 'Toasty FC'}</span>
          {season?.division && <span>&middot; Div {season.division}</span>}
          <span>&middot;</span>
          <span className="px-2 py-0.5 rounded bg-[#0b0b0e] border border-[#343440] text-zinc-300">
            {match.statsStatus}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-4 sm:gap-8">
          <div className="text-center sm:text-right flex-1">
            <div className="font-display font-extrabold text-3xl sm:text-5xl uppercase tracking-tight text-white">
              TOASTY FC
            </div>
            <span className="text-xs font-mono text-[#cabba2]">TOA</span>
          </div>

          <div className="inline-flex items-center gap-4 bg-[#0b0b0e] border border-[#343440] rounded-xl px-6 py-3">
            <span className="font-display font-extrabold text-5xl sm:text-6xl text-[#cabba2] tabular-nums leading-none">
              {match.toastyScore ?? '-'}
            </span>
            <span className="text-zinc-600 font-display text-3xl">-</span>
            <span className="font-display font-extrabold text-5xl sm:text-6xl text-white tabular-nums leading-none">
              {match.opponentScore ?? '-'}
            </span>
          </div>

          <div className="text-center sm:text-left flex-1">
            <div className="font-display font-extrabold text-3xl sm:text-5xl uppercase tracking-tight text-white">
              {match.opponentName}
            </div>
            <span className="text-xs font-mono text-zinc-400">
              {opponent?.shortName || match.opponentName.slice(0, 3).toUpperCase()}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-mono text-zinc-400">
          <span className="inline-flex items-center gap-1.5">
            <Calendar size={13} aria-hidden="true" />
            {formatDateDisplay(match.date)}
            {match.time ? ` · ${formatKickoffTime(match.time)}` : ''}
          </span>
          {venue && (
            <span className="inline-flex items-center gap-1.5">
              <MapPin size={13} aria-hidden="true" />
              {venue.name}
            </span>
          )}
        </div>

        {potm && (
          <div>
            <button
              type="button"
              onClick={() => navigate(`/players/${potm.slug}`)}
              className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#15151a] border border-[#cabba2]/50 hover:border-[#cabba2] text-xs font-mono uppercase tracking-wider text-white cursor-pointer transition-colors"
            >
              <Trophy size={13} className="text-[#cabba2]" aria-hidden="true" />
              <span className="text-zinc-400">Player of the Match:</span>
              <span className="text-[#cabba2] font-semibold">{potm.name}</span>
            </button>
          </div>
        )}
      </section>

      {/* Main 2-Column Match Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Video Player + Goal Events + Recap */}
        <div className="lg:col-span-7 space-y-6">
          {ytId ? (
            <div className="broadcast-card rounded-xl overflow-hidden">
              <div className="aspect-video bg-black">
                <iframe
                  key={`${ytId}-${videoStartSec}`}
                  src={`https://www.youtube.com/embed/${ytId}?start=${videoStartSec}${
                    videoStartSec > 0 ? '&autoplay=1' : ''
                  }&rel=0`}
                  title={`Toasty FC vs ${match.opponentName} highlights`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full"
                />
              </div>

              {events.length > 0 && (
                <div className="p-4 border-t border-[#26262f] space-y-2.5">
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400 block">
                    Match Timeline (Click to Jump)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {events.map((ev) => {
                      const sec = parseVideoSeconds(ev.videoTime);
                      const scorer = ev.playerId ? data.playerById.get(ev.playerId) : undefined;
                      const isToasty = (ev.team || '').toUpperCase() === 'TOASTY';
                      return (
                        <button
                          key={ev.eventId}
                          type="button"
                          onClick={() => setVideoStartSec(sec)}
                          className={`px-2.5 py-1.5 rounded text-[11px] font-mono transition-colors cursor-pointer ${
                            isToasty
                              ? 'bg-[#cabba2] text-[#0b0b0e] font-semibold hover:bg-[#dfd4c2]'
                              : 'bg-[#aa0000] text-white font-semibold hover:bg-[#c41212]'
                          }`}
                        >
                          {ev.videoTime || ev.matchMinute || '0:00'} &middot; {ev.eventType}
                          {scorer ? ` (${scorer.shortName})` : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="px-4 py-3 bg-[#101014] border-t border-[#26262f] flex items-center justify-between text-xs font-mono">
                <span className="text-zinc-400 inline-flex items-center gap-1.5">
                  <Play size={12} className="text-[#aa0000]" aria-hidden="true" />
                  1080p Match Highlights
                </span>
                <a
                  href={highlight?.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#cabba2] hover:text-white inline-flex items-center gap-1"
                >
                  Open on YouTube <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
            </div>
          ) : (
            <div className="broadcast-card rounded-xl p-6 text-center space-y-1">
              <span className="text-xs font-mono uppercase tracking-wider text-zinc-500">
                Film Room
              </span>
              <p className="text-sm text-zinc-400">
                No match highlight video is linked for this fixture.
              </p>
            </div>
          )}

          {/* Match Recap */}
          {(match.summary || match.turningPoint || match.potmReason) && (
            <div className="broadcast-card rounded-xl p-6 space-y-4">
              <h2 className="font-display font-extrabold text-2xl uppercase tracking-tight text-white">
                Match Recap
              </h2>
              {match.summary && (
                <p className="text-sm text-zinc-300 leading-relaxed">{match.summary}</p>
              )}
              {match.turningPoint && (
                <div className="pt-3 border-t border-[#26262f]">
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#cabba2] block mb-1">
                    Turning Point
                  </span>
                  <p className="text-xs text-zinc-300 leading-relaxed">{match.turningPoint}</p>
                </div>
              )}
              {match.potmReason && (
                <div className="pt-3 border-t border-[#26262f]">
                  <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#cabba2] block mb-1">
                    POTM Note
                  </span>
                  <p className="text-xs text-zinc-300 leading-relaxed">{match.potmReason}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Team Telemetry + Toasty FC Box Score */}
        <div className="lg:col-span-5 space-y-6">
          {/* Team Telemetry */}
          <div className="broadcast-card rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-extrabold text-2xl uppercase tracking-tight text-white">
                Team Telemetry
              </h2>
              <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                TOA vs {opponent?.shortName || 'OPP'}
              </span>
            </div>

            {statBars.length > 0 ? (
              <div className="space-y-3.5">
                {statBars.map((bar) => {
                  const total = bar.toasty + bar.opp;
                  const toastyPct = total > 0 ? Math.round((bar.toasty / total) * 100) : 50;
                  return (
                    <div key={bar.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-[#cabba2] font-bold tabular-nums">{bar.toasty}</span>
                        <span className="text-zinc-400 uppercase tracking-wider text-[11px]">
                          {bar.label}
                        </span>
                        <span className="text-white font-bold tabular-nums">{bar.opp}</span>
                      </div>
                      <div className="h-2 rounded-full bg-[#0b0b0e] overflow-hidden flex gap-0.5">
                        <div
                          className="h-full bg-[#cabba2] transition-all"
                          style={{ width: `${toastyPct}%` }}
                        />
                        <div
                          className="h-full bg-[#aa0000] transition-all"
                          style={{ width: `${100 - toastyPct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs font-mono text-zinc-500">
                Team box-score telemetry is not recorded for this {match.statsStatus} fixture.
              </p>
            )}
          </div>

          {/* Player Box Score */}
          <div className="broadcast-card rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#26262f] flex items-center justify-between">
              <h2 className="font-display font-extrabold text-2xl uppercase tracking-tight text-white">
                Toasty FC Box Score
              </h2>
              <span className="text-[10px] font-mono uppercase text-zinc-500">
                {boxScore.length} Players
              </span>
            </div>

            {boxScore.length > 0 ? (
              <div
                tabIndex={0}
                role="region"
                aria-label="Toasty FC Match Box Score"
                className="table-scroll-region"
              >
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#26262f] text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                      <th className="py-2.5 px-4">Player</th>
                      <th className="py-2.5 px-2 text-right">G</th>
                      <th className="py-2.5 px-2 text-right">A</th>
                      <th className="py-2.5 px-2 text-right">SOT</th>
                      <th className="py-2.5 px-2 text-right">BLK</th>
                      <th className="py-2.5 px-3 text-right">+/-</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#26262f]/70 text-xs font-mono">
                    {boxScore.map((row) => {
                      const p = data.playerById.get(row.playerId);
                      return (
                        <tr
                          key={row.playerId}
                          onClick={() => p && navigate(`/players/${p.slug}`)}
                          className="hover:bg-[#1c1c23] transition-colors cursor-pointer"
                        >
                          <td className="py-2.5 px-4 text-white font-sans font-medium whitespace-nowrap">
                            {p?.shortName || row.playerName || row.playerId}
                            {row.potm && (
                              <span className="ml-1.5 text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#cabba2]/20 text-[#cabba2]">
                                POTM
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-[#cabba2] font-bold">
                            {row.goals ?? 0}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-zinc-300">
                            {row.assists ?? 0}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-zinc-400">
                            {row.shotsOnTarget ?? 0}
                          </td>
                          <td className="py-2.5 px-2 text-right tabular-nums text-zinc-400">
                            {row.blocks ?? 0}
                          </td>
                          <td
                            className={`py-2.5 px-3 text-right tabular-nums font-semibold ${
                              (row.plusMinus ?? 0) > 0
                                ? 'text-emerald-400'
                                : (row.plusMinus ?? 0) < 0
                                ? 'text-[#aa0000]'
                                : 'text-zinc-500'
                            }`}
                          >
                            {row.plusMinus !== null
                              ? row.plusMinus > 0
                                ? `+${row.plusMinus}`
                                : row.plusMinus
                              : '-'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-6 text-xs font-mono text-zinc-500">
                Individual player box-score stats are not recorded for this match.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
