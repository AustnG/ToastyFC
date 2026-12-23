import React from 'react';
import {
  Play,
  ArrowUpRight,
  Calendar,
  MapPin,
  Trophy,
  ChevronRight,
  Film,
  BookOpen,
} from 'lucide-react';
import {
  IndexedClubData,
  aggregatePlayerStats,
  computePercentileTier,
  computeRecord,
  extractYouTubeId,
  filterMatchesBySeason,
  formatKickoffTime,
} from '../lib/clubData';
import { formatDateDisplay, compareDatesDesc } from '../lib/dateUtils';
import { navigate } from '../lib/router';

interface HomeViewProps {
  data: IndexedClubData;
  selectedSeasonId: string;
}

export const HomeView: React.FC<HomeViewProps> = ({ data, selectedSeasonId }) => {
  const scopedMatches = filterMatchesBySeason(data.raw.matches, selectedSeasonId);
  const completedScoped = scopedMatches
    .filter((m) => m.status === 'Completed')
    .sort((a, b) => compareDatesDesc(a.date, b.date, a.time, b.time));

  const latestMatch =
    completedScoped[0] ||
    data.matchesDesc.find((m) => m.status === 'Completed') ||
    data.matchesDesc[0];

  const nextMatch = data.upcomingMatches[0] || null;
  const record = computeRecord(scopedMatches);
  const playerStats = aggregatePlayerStats(data, selectedSeasonId);
  const allTimeStats = aggregatePlayerStats(data, 'ALL');

  const seasonTopScorer = [...playerStats].sort((a, b) => {
    if (b.goals !== a.goals) return b.goals - a.goals;
    return b.assists - a.assists;
  })[0];

  const allTimeTopScorer = [...allTimeStats].sort((a, b) => {
    if (b.goals !== a.goals) return b.goals - a.goals;
    return b.assists - a.assists;
  })[0];

  const hasSeasonPlayerStats = (seasonTopScorer?.goals ?? 0) > 0;
  const topScorer = hasSeasonPlayerStats ? seasonTopScorer : allTimeTopScorer;

  // Featured Spotlight Player: latest match POTM if available, else top scorer
  const spotlightPlayer =
    (latestMatch?.potmPlayerId
      ? (hasSeasonPlayerStats
          ? playerStats.find((p) => p.player.playerId === latestMatch.potmPlayerId)
          : undefined) ||
        allTimeStats.find((p) => p.player.playerId === latestMatch.potmPlayerId)
      : undefined) ||
    topScorer ||
    allTimeStats[0];

  const latestOpponent = latestMatch?.opponentId
    ? data.opponentById.get(latestMatch.opponentId)
    : undefined;
  const latestHighlight = latestMatch ? data.highlightByMatchId.get(latestMatch.matchId) : undefined;

  const latestGoalScorers = latestMatch
    ? data.raw.playerMatchStats
        .filter((ps) => ps.matchId === latestMatch.matchId && (ps.goals ?? 0) > 0)
        .sort((a, b) => (b.goals ?? 0) - (a.goals ?? 0))
    : [];

  // Latest 3 filmed highlights across club
  const recentHighlights = data.matchesDesc
    .filter((m) => data.highlightByMatchId.has(m.matchId))
    .slice(0, 3);

  // Latest 3 published stories
  const latestStories = [...data.raw.stories]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3);

  const selectedSeasonObj =
    selectedSeasonId !== 'ALL' ? data.seasonById.get(selectedSeasonId) : null;

  const goalTier = spotlightPlayer
    ? computePercentileTier(
        spotlightPlayer.goalsPerGame,
        allTimeStats.map((p) => p.goalsPerGame)
      )
    : 'SOLID';
  const pmTier = spotlightPlayer
    ? computePercentileTier(
        spotlightPlayer.plusMinus,
        allTimeStats.map((p) => p.plusMinus)
      )
    : 'SOLID';

  return (
    <div className="space-y-10 animate-fade-in">
      {/* HERO: Matchday Broadcast */}
      <section className="broadcast-hero rounded-2xl border border-[#26262f] overflow-hidden">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 p-6 sm:p-10 items-center">
          {/* Left: Last Match Broadcast Scoreboard */}
          <div className="lg:col-span-7 space-y-6">
            <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.14em]">
              <span className="px-2.5 py-1 rounded bg-[#aa0000]/20 border border-[#aa0000]/50 text-white font-semibold">
                Last Match Result
              </span>
              {latestMatch && (
                <span className="text-[#cabba2]">
                  {latestMatch.seasonName || 'Toasty FC'} &middot;{' '}
                  {formatDateDisplay(latestMatch.date)}
                </span>
              )}
            </div>

            {latestMatch ? (
              <>
                <h1 className="font-display font-extrabold text-4xl sm:text-6xl uppercase tracking-tight leading-[0.94] text-white">
                  TOASTY FC {latestMatch.toastyScore ?? '-'} - {latestMatch.opponentScore ?? '-'}{' '}
                  <span className="text-[#cabba2]">{latestMatch.opponentName}</span>
                </h1>

                {/* Broadcast Scorebug */}
                <div className="inline-flex items-stretch rounded-lg overflow-hidden border border-[#343440] bg-[#0b0b0e] shadow-xl">
                  <div className="bg-[#cabba2] text-[#0b0b0e] px-4 py-2.5 flex items-center gap-3 font-mono font-bold">
                    <span className="text-sm tracking-wider">TOA</span>
                    <span className="text-2xl tabular-nums leading-none">
                      {latestMatch.toastyScore ?? 0}
                    </span>
                  </div>
                  <div className="px-3 py-2.5 flex items-center text-[11px] font-mono uppercase text-zinc-500">
                    FT
                  </div>
                  <div className="bg-white text-[#0b0b0e] px-4 py-2.5 flex items-center gap-3 font-mono font-bold border-r-4 border-[#aa0000]">
                    <span className="text-sm tracking-wider">
                      {latestOpponent?.shortName ||
                        latestMatch.opponentName.slice(0, 3).toUpperCase()}
                    </span>
                    <span className="text-2xl tabular-nums leading-none">
                      {latestMatch.opponentScore ?? 0}
                    </span>
                  </div>
                </div>

                {/* Goal Scorers */}
                {latestGoalScorers.length > 0 && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono text-zinc-400">
                    {latestGoalScorers.map((gs) => {
                      const p = data.playerById.get(gs.playerId);
                      return (
                        <button
                          key={gs.playerId}
                          type="button"
                          onClick={() => p && navigate(`/players/${p.slug}`)}
                          className="hover:text-[#cabba2] transition-colors"
                        >
                          {p?.shortName || gs.playerName} ({gs.goals})
                        </button>
                      );
                    })}
                  </div>
                )}

                {latestMatch.summary && (
                  <p className="text-sm text-zinc-300 max-w-xl leading-relaxed">
                    {latestMatch.summary}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => navigate(`/matches/${latestMatch.matchId}`)}
                    className="bg-[#aa0000] hover:bg-[#c41212] text-white text-xs font-mono font-semibold uppercase tracking-wider px-5 py-3 rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Play size={14} fill="currentColor" aria-hidden="true" />
                    {latestHighlight ? 'Watch Highlights & Box Score' : 'Open Match Center'}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/matches')}
                    className="border border-[#343440] hover:border-[#cabba2] text-[#cabba2] text-xs font-mono uppercase tracking-wider px-4 py-3 rounded-lg transition-colors cursor-pointer"
                  >
                    Full Schedule
                  </button>
                </div>
              </>
            ) : (
              <h1 className="font-display font-extrabold text-5xl uppercase text-white">
                Toasty FC Matchday HQ
              </h1>
            )}
          </div>

          {/* Right: Featured Player Spotlight Card */}
          {spotlightPlayer && (
            <div className="lg:col-span-5">
              <div
                onClick={() => navigate(`/players/${spotlightPlayer.player.slug}`)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    navigate(`/players/${spotlightPlayer.player.slug}`);
                  }
                }}
                className="bg-[#15151a]/95 border border-[#cabba2]/35 hover:border-[#cabba2] rounded-xl overflow-hidden transition-colors cursor-pointer group"
              >
                <div className="grid grid-cols-12">
                  <div className="col-span-5 bg-[#0e0e12] relative min-h-[240px] flex items-end justify-center overflow-hidden">
                    {spotlightPlayer.photoUrl ? (
                      <img
                        src={spotlightPlayer.photoUrl}
                        alt={spotlightPlayer.player.name}
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center font-display font-extrabold text-6xl text-[#cabba2]/30">
                        #{spotlightPlayer.number}
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-[#0e0e12] to-transparent" />
                    <span className="absolute top-3 left-3 bg-[#0b0b0e]/85 border border-[#cabba2]/40 text-[#cabba2] font-mono font-bold text-xs px-2 py-0.5 rounded">
                      #{spotlightPlayer.number}
                    </span>
                  </div>

                  <div className="col-span-7 p-5 flex flex-col justify-between gap-4">
                    <div>
                      <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#cabba2] block">
                        {latestMatch?.potmPlayerId === spotlightPlayer.player.playerId
                          ? 'Player of the Match'
                          : 'Squad Spotlight'}
                      </span>
                      <h2 className="font-display font-extrabold text-2xl sm:text-3xl uppercase tracking-tight text-white leading-tight mt-0.5">
                        {spotlightPlayer.player.name}
                      </h2>
                      <p className="text-[11px] font-mono uppercase text-zinc-400 mt-0.5">
                        {spotlightPlayer.position} &middot; {spotlightPlayer.appearances} Apps
                      </p>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="bg-[#0b0b0e] border border-[#26262f] rounded-lg p-2.5">
                        <div className="font-mono font-bold text-xl text-white tabular-nums">
                          {spotlightPlayer.goalsPerGame.toFixed(2)}
                        </div>
                        <div className="text-[10px] font-mono uppercase text-zinc-400">Goals/G</div>
                        <span
                          className={`inline-block mt-1 text-[9px] font-mono font-semibold uppercase px-1.5 py-0.5 rounded ${
                            goalTier === 'ELITE'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-[#cabba2]/15 text-[#cabba2]'
                          }`}
                        >
                          {goalTier}
                        </span>
                      </div>

                      <div className="bg-[#0b0b0e] border border-[#26262f] rounded-lg p-2.5">
                        <div className="font-mono font-bold text-xl text-white tabular-nums">
                          {spotlightPlayer.plusMinus >= 0
                            ? `+${spotlightPlayer.plusMinus}`
                            : spotlightPlayer.plusMinus}
                        </div>
                        <div className="text-[10px] font-mono uppercase text-zinc-400">
                          Plus-Minus
                        </div>
                        <span
                          className={`inline-block mt-1 text-[9px] font-mono font-semibold uppercase px-1.5 py-0.5 rounded ${
                            pmTier === 'ELITE'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-[#cabba2]/15 text-[#cabba2]'
                          }`}
                        >
                          {pmTier}
                        </span>
                      </div>

                      <div className="bg-[#0b0b0e] border border-[#26262f] rounded-lg p-2.5">
                        <div className="font-mono font-bold text-lg text-[#cabba2] tabular-nums">
                          {spotlightPlayer.goals}
                        </div>
                        <div className="text-[10px] font-mono uppercase text-zinc-400">Goals</div>
                      </div>

                      <div className="bg-[#0b0b0e] border border-[#26262f] rounded-lg p-2.5">
                        <div className="font-mono font-bold text-lg text-white tabular-nums">
                          {spotlightPlayer.assists}
                        </div>
                        <div className="text-[10px] font-mono uppercase text-zinc-400">Assists</div>
                      </div>
                    </div>

                    <div className="text-[11px] font-mono uppercase tracking-wider text-[#cabba2] inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                      Full Player Profile <ChevronRight size={13} aria-hidden="true" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 4-COLUMN BROADCAST KPI STRIP */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Season Record */}
        <div className="broadcast-card rounded-xl p-5 flex flex-col justify-between gap-3">
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400">
            {selectedSeasonObj ? 'Season Record' : 'All-Time Record'}
          </span>
          <div>
            <div className="font-display font-extrabold text-3xl text-white tabular-nums tracking-tight">
              {record.wins} - {record.draws} - {record.losses}
            </div>
            <p className="text-xs font-mono text-[#cabba2] mt-1">
              {selectedSeasonObj
                ? `${selectedSeasonObj.competitionName || 'League'} · Div ${selectedSeasonObj.division || '-'}`
                : `${record.played} Matches · ${record.winRate}% Win Rate`}
            </p>
          </div>
          <div className="pt-3 border-t border-[#26262f] text-[11px] font-mono text-zinc-400 flex justify-between">
            <span>GF {record.goalsFor}</span>
            <span>GA {record.goalsAgainst}</span>
            <span className={record.goalDiff >= 0 ? 'text-[#cabba2]' : 'text-[#aa0000]'}>
              GD {record.goalDiff >= 0 ? `+${record.goalDiff}` : record.goalDiff}
            </span>
          </div>
        </div>

        {/* Recent Form */}
        <div className="broadcast-card rounded-xl p-5 flex flex-col justify-between gap-3">
          <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400">
            Recent Form (Last 5)
          </span>
          <div className="flex items-center gap-2">
            {record.form.length > 0 ? (
              record.form.map((res, idx) => (
                <span
                  key={idx}
                  className={`w-9 h-9 rounded-md font-mono font-bold text-xs flex items-center justify-center ${
                    res === 'W'
                      ? 'bg-[#cabba2] text-[#0b0b0e]'
                      : res === 'L'
                      ? 'bg-[#aa0000] text-white'
                      : 'bg-zinc-700 text-white'
                  }`}
                >
                  {res}
                </span>
              ))
            ) : (
              <span className="text-xs font-mono text-zinc-500">No matches yet</span>
            )}
          </div>
          <div className="pt-3 border-t border-[#26262f] text-[11px] font-mono text-zinc-400 flex justify-between">
            <span>Win Rate</span>
            <span className="text-white font-semibold tabular-nums">{record.winRate}%</span>
          </div>
        </div>

        {/* Golden Boot Leader */}
        <button
          type="button"
          onClick={() => topScorer && navigate(`/players/${topScorer.player.slug}`)}
          className="broadcast-card hover:border-[#cabba2]/60 rounded-xl p-5 flex flex-col justify-between gap-3 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between w-full">
            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400">
              {hasSeasonPlayerStats ? 'Golden Boot Leader' : 'All-Time Golden Boot'}
            </span>
            <Trophy size={14} className="text-[#cabba2]" aria-hidden="true" />
          </div>
          {topScorer ? (
            <>
              <div>
                <div className="font-display font-extrabold text-2xl uppercase text-white truncate">
                  {topScorer.player.shortName}
                </div>
                <p className="text-xs font-mono text-[#cabba2] mt-0.5 tabular-nums">
                  {topScorer.goals} Goals &middot; {topScorer.assists} Assists
                </p>
              </div>
              <div className="pt-3 border-t border-[#26262f] text-[11px] font-mono text-zinc-400 flex justify-between w-full">
                <span>{topScorer.appearances} Apps</span>
                <span>{topScorer.goalsPerGame.toFixed(2)} G/G</span>
              </div>
            </>
          ) : (
            <p className="text-xs font-mono text-zinc-500">No player stats recorded</p>
          )}
        </button>

        {/* Next Fixture */}
        <div className="broadcast-card rounded-xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-zinc-400">
              Next Fixture
            </span>
            <Calendar size={14} className="text-[#aa0000]" aria-hidden="true" />
          </div>
          {nextMatch ? (
            <>
              <div>
                <div className="font-display font-extrabold text-2xl uppercase text-white truncate">
                  vs {nextMatch.opponentName}
                </div>
                <p className="text-xs font-mono text-[#cabba2] mt-0.5">
                  {formatDateDisplay(nextMatch.date)} &middot; {formatKickoffTime(nextMatch.time)}
                </p>
              </div>
              <div className="pt-3 border-t border-[#26262f] text-[11px] font-mono text-zinc-400 flex items-center gap-1.5 truncate">
                <MapPin size={12} className="shrink-0 text-zinc-500" aria-hidden="true" />
                <span className="truncate">
                  {(nextMatch.venueId && data.venueById.get(nextMatch.venueId)?.name) ||
                    'Bowling Green, KY'}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="font-display font-bold text-xl uppercase text-zinc-300">
                Schedule Pending
              </div>
              <p className="text-xs text-zinc-500">
                Next season fixtures will appear automatically when scheduled.
              </p>
            </>
          )}
        </div>
      </section>

      {/* LATEST FILM ROOM HIGHLIGHTS */}
      {recentHighlights.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#cabba2] block">
                Film Room
              </span>
              <h2 className="font-display font-extrabold text-3xl uppercase tracking-tight text-white">
                Latest Match Highlights
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/matches')}
              className="text-xs font-mono uppercase tracking-wider text-[#cabba2] hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              All Matches <ArrowUpRight size={14} aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {recentHighlights.map((m) => {
              const hl = data.highlightByMatchId.get(m.matchId);
              const ytId = extractYouTubeId(hl?.url);
              const thumb = ytId
                ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`
                : undefined;
              return (
                <button
                  key={m.matchId}
                  type="button"
                  onClick={() => navigate(`/matches/${m.matchId}`)}
                  className="broadcast-card hover:border-[#cabba2]/60 rounded-xl overflow-hidden text-left group transition-colors cursor-pointer"
                >
                  <div className="aspect-video bg-[#0b0b0e] relative overflow-hidden">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={`Toasty FC vs ${m.opponentName} highlights`}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-600">
                        <Film size={28} aria-hidden="true" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0b0b0e]/90 via-transparent to-transparent" />
                    <span className="absolute top-3 left-3 bg-[#0b0b0e]/85 border border-[#cabba2]/40 text-[#cabba2] font-mono font-bold text-[11px] px-2 py-0.5 rounded">
                      TOA {m.toastyScore ?? '-'} - {m.opponentScore ?? '-'}
                    </span>
                    <span className="absolute bottom-3 right-3 w-9 h-9 rounded-full bg-[#aa0000] text-white flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                      <Play size={14} fill="currentColor" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="p-4">
                    <div className="text-[11px] font-mono text-zinc-400">
                      {formatDateDisplay(m.date)} &middot; {m.seasonName}
                    </div>
                    <h3 className="font-display font-bold text-xl uppercase text-white mt-1 truncate">
                      vs {m.opponentName}
                    </h3>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* LATEST CLUB STORIES TEASER */}
      {latestStories.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#cabba2] block">
                Club Archive
              </span>
              <h2 className="font-display font-extrabold text-3xl uppercase tracking-tight text-white">
                Latest News &amp; Recaps
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/news')}
              className="text-xs font-mono uppercase tracking-wider text-[#cabba2] hover:text-white inline-flex items-center gap-1 cursor-pointer"
            >
              Full Archive <ArrowUpRight size={14} aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {latestStories.map((story) => {
              const cover = story.coverMediaId
                ? data.mediaById.get(story.coverMediaId)?.url
                : undefined;
              return (
                <button
                  key={story.storyId}
                  type="button"
                  onClick={() => navigate('/news')}
                  className="broadcast-card hover:border-[#cabba2]/60 rounded-xl overflow-hidden text-left flex flex-col justify-between transition-colors cursor-pointer group"
                >
                  <div>
                    <div className="h-40 bg-[#0e0e12] overflow-hidden relative">
                      {cover ? (
                        <img
                          src={cover}
                          alt={story.title}
                          loading="lazy"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-zinc-700">
                          <BookOpen size={28} aria-hidden="true" />
                        </div>
                      )}
                      <span className="absolute top-3 left-3 bg-[#0b0b0e]/85 text-[#cabba2] text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border border-[#26262f]">
                        {story.storyType}
                      </span>
                    </div>
                    <div className="p-4 space-y-2">
                      <span className="text-[11px] font-mono text-zinc-500 block">
                        {formatDateDisplay(story.date)}
                      </span>
                      <h3 className="font-display font-bold text-xl uppercase text-white leading-tight">
                        {story.title}
                      </h3>
                      {story.summary && (
                        <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                          {story.summary}
                        </p>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
