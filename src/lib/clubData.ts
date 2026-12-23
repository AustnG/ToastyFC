import {
  MatchRecord,
  MediaRecord,
  OpponentItem,
  PlayerAggregatedStats,
  PlayerRecord,
  RivalrySummary,
  RosterRecord,
  SeasonRecord,
  ToastySnapshot,
  VenueItem,
} from '../types';
import { compareDatesAsc, compareDatesDesc } from './dateUtils';

export const CLUB_LOGO_URL =
  'https://blogger.googleusercontent.com/img/b/R29vZ2xl/AVvXsEgpr_-jtzGa9qA4MOAbwPfBKXsXw5PdEbejZINByEzJLOjUrf-T0RvqBKaqcR7mJH5IfHY6okFTBalO-EAvvT_IqZNpvT8DEKsHkgB75tZ5GeAUriRR0WNYXohCcbnkWwD8qyBT3R3aLGpwIWIApdBB-IVqgfcnOibDUUEpqEBuCZjM2DIWICY1ojvPCwU/s98/2025_Logo_rounded.png';

export const SOCIAL_LINKS = {
  youtube: 'https://www.youtube.com/@toastyfc',
  instagram: 'https://www.instagram.com/toastyfc/',
  discord: 'https://discord.gg/toastyfc',
};

export async function fetchToastySnapshot(): Promise<ToastySnapshot> {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const url = `${normalizedBase}data/toasty-data.json`;
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) {
    throw new Error(`Failed to load Toasty FC dataset (${res.status})`);
  }
  return res.json();
}

export function extractYouTubeId(url?: string): string | null {
  if (!url) return null;
  const cleaned = url.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(cleaned)) return cleaned;
  const match = cleaned.match(
    /(?:youtube\.com\/(?:[^/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=|shorts\/|live\/)|youtu\.be\/)([^"&?/\s]{11})/
  );
  return match ? match[1] : null;
}

export function parseVideoSeconds(timeStr?: string): number {
  if (!timeStr) return 0;
  const parts = timeStr.trim().split(':').map(Number);
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

export function formatKickoffTime(timeStr?: string): string {
  if (!timeStr) return 'TBD';
  const clean = timeStr.trim().toUpperCase();
  if (clean.includes('AM') || clean.includes('PM')) return clean;
  const parts = clean.split(':');
  if (parts.length < 2) return timeStr;
  let hours = parseInt(parts[0], 10);
  const minutes = parts[1];
  if (Number.isNaN(hours)) return timeStr;
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${minutes} ${ampm}`;
}

export function getMatchResult(m: MatchRecord): 'W' | 'D' | 'L' | null {
  if (m.status !== 'Completed' || m.toastyScore === null || m.opponentScore === null) return null;
  if (m.toastyScore > m.opponentScore) return 'W';
  if (m.toastyScore < m.opponentScore) return 'L';
  return 'D';
}

export function formatPositionLabel(pos?: string): string {
  if (!pos) return 'Player';
  const map: Record<string, string> = {
    FWD: 'Forward',
    MID: 'Midfielder',
    DEF: 'Defender',
    GK: 'Goalkeeper',
    UTIL: 'Utility',
  };
  return map[pos.toUpperCase()] || pos;
}

export interface IndexedClubData {
  raw: ToastySnapshot;
  seasonsDesc: SeasonRecord[];
  activeSeason: SeasonRecord | null;
  playerById: Map<string, PlayerRecord>;
  playerBySlug: Map<string, PlayerRecord>;
  seasonById: Map<string, SeasonRecord>;
  opponentById: Map<string, OpponentItem>;
  venueById: Map<string, VenueItem>;
  mediaById: Map<string, MediaRecord>;
  highlightByMatchId: Map<string, MediaRecord>;
  headshotByPlayerId: Map<string, string>;
  matchesDesc: MatchRecord[];
  upcomingMatches: MatchRecord[];
}

export function indexClubData(raw: ToastySnapshot): IndexedClubData {
  const playerById = new Map<string, PlayerRecord>();
  const playerBySlug = new Map<string, PlayerRecord>();
  raw.players.forEach((p) => {
    playerById.set(p.playerId, p);
    playerBySlug.set(p.slug, p);
  });

  const seasonById = new Map<string, SeasonRecord>();
  raw.seasons.forEach((s) => seasonById.set(s.seasonId, s));

  const opponentById = new Map<string, OpponentItem>();
  raw.opponents.forEach((o) => opponentById.set(o.opponentId, o));

  const venueById = new Map<string, VenueItem>();
  raw.venues.forEach((v) => venueById.set(v.venueId, v));

  const mediaById = new Map<string, MediaRecord>();
  const highlightByMatchId = new Map<string, MediaRecord>();
  const headshotByPlayerId = new Map<string, string>();

  raw.media.forEach((m) => {
    mediaById.set(m.mediaId, m);
    if (m.mediaType === 'highlight' && m.matchId && !highlightByMatchId.has(m.matchId)) {
      highlightByMatchId.set(m.matchId, m);
    }
    if (m.mediaType === 'headshot' && m.playerId && m.url) {
      headshotByPlayerId.set(m.playerId, m.url);
    }
  });

  const seasonsDesc = [...raw.seasons].sort((a, b) =>
    (b.startDate || '').localeCompare(a.startDate || '')
  );

  const activeSeason =
    seasonsDesc.find((s) => s.status.toLowerCase() === 'active') || seasonsDesc[0] || null;

  // Prefer latest roster headshot when explicitly linked via photoMediaId
  const rosterBySeasonOrder = [...raw.roster].sort((a, b) => {
    const sa = seasonById.get(a.seasonId)?.startDate || '';
    const sb = seasonById.get(b.seasonId)?.startDate || '';
    return sa.localeCompare(sb);
  });
  rosterBySeasonOrder.forEach((r) => {
    if (r.photoMediaId) {
      const m = mediaById.get(r.photoMediaId);
      if (m?.url) headshotByPlayerId.set(r.playerId, m.url);
    }
  });

  const matchesDesc = [...raw.matches].sort((a, b) =>
    compareDatesDesc(a.date, b.date, a.time, b.time)
  );
  const upcomingMatches = [...raw.matches]
    .filter((m) => m.status !== 'Completed')
    .sort((a, b) => compareDatesAsc(a.date, b.date, a.time, b.time));

  return {
    raw,
    seasonsDesc,
    activeSeason,
    playerById,
    playerBySlug,
    seasonById,
    opponentById,
    venueById,
    mediaById,
    highlightByMatchId,
    headshotByPlayerId,
    matchesDesc,
    upcomingMatches,
  };
}

export function filterMatchesBySeason(matches: MatchRecord[], seasonId: string): MatchRecord[] {
  if (!seasonId || seasonId === 'ALL') return matches;
  return matches.filter((m) => m.seasonId === seasonId);
}

export function computeRecord(matches: MatchRecord[]) {
  const completed = matches.filter((m) => m.status === 'Completed');
  let wins = 0;
  let draws = 0;
  let losses = 0;
  let goalsFor = 0;
  let goalsAgainst = 0;
  const form: ('W' | 'D' | 'L')[] = [];

  const sortedDesc = [...completed].sort((a, b) =>
    compareDatesDesc(a.date, b.date, a.time, b.time)
  );

  sortedDesc.forEach((m) => {
    const res = getMatchResult(m);
    if (res === 'W') wins++;
    else if (res === 'D') draws++;
    else if (res === 'L') losses++;
    if (res && form.length < 5) form.push(res);
    goalsFor += m.toastyScore ?? 0;
    goalsAgainst += m.opponentScore ?? 0;
  });

  const played = wins + draws + losses;
  const winRate = played > 0 ? Math.round((wins / played) * 1000) / 10 : 0;
  const goalDiff = goalsFor - goalsAgainst;
  const points = wins * 3 + draws;

  return {
    played,
    wins,
    draws,
    losses,
    goalsFor,
    goalsAgainst,
    goalDiff,
    winRate,
    points,
    form: form.reverse(),
  };
}

export function aggregatePlayerStats(
  data: IndexedClubData,
  seasonId: string
): PlayerAggregatedStats[] {
  const seasonMatches = filterMatchesBySeason(data.raw.matches, seasonId);
  const matchMap = new Map<string, MatchRecord>();
  seasonMatches.forEach((m) => matchMap.set(m.matchId, m));

  const rosterForScope =
    seasonId === 'ALL'
      ? data.raw.roster
      : data.raw.roster.filter((r) => r.seasonId === seasonId);

  // Pick latest roster metadata per player in scope
  const latestRosterByPlayer = new Map<string, RosterRecord>();
  const seasonsCountByPlayer = new Map<string, Set<string>>();

  data.raw.roster.forEach((r) => {
    if (!seasonsCountByPlayer.has(r.playerId)) {
      seasonsCountByPlayer.set(r.playerId, new Set());
    }
    seasonsCountByPlayer.get(r.playerId)!.add(r.seasonId);
  });

  [...rosterForScope]
    .sort((a, b) => {
      const sa = data.seasonById.get(a.seasonId)?.startDate || '';
      const sb = data.seasonById.get(b.seasonId)?.startDate || '';
      return sa.localeCompare(sb);
    })
    .forEach((r) => latestRosterByPlayer.set(r.playerId, r));

  const statsMap = new Map<string, PlayerAggregatedStats>();

  const ensurePlayer = (playerId: string): PlayerAggregatedStats | null => {
    const existing = statsMap.get(playerId);
    if (existing) return existing;
    const player = data.playerById.get(playerId);
    if (!player) return null;
    const r = latestRosterByPlayer.get(playerId);
    const photoUrl =
      (r?.photoMediaId ? data.mediaById.get(r.photoMediaId)?.url : undefined) ||
      data.headshotByPlayerId.get(playerId);

    const entry: PlayerAggregatedStats = {
      player,
      number: r?.defaultNumber || '-',
      position: formatPositionLabel(r?.primaryPosition),
      isCaptain: r?.isCaptain || false,
      photoUrl,
      seasonsPlayed: seasonsCountByPlayer.get(playerId)?.size || 0,
      appearances: 0,
      fullStatsApps: 0,
      goals: 0,
      assists: 0,
      points: 0,
      shotsOnTarget: 0,
      shotsOffTarget: 0,
      totalShots: 0,
      shotAccuracy: null,
      blocks: 0,
      plusMinus: 0,
      fouls: 0,
      yellows: 0,
      reds: 0,
      potmCount: 0,
      saves: 0,
      goalsAllowed: 0,
      cleanSheets: 0,
      goalsPerGame: 0,
      assistsPerGame: 0,
      blocksPerGame: 0,
      savesPerGame: 0,
    };
    statsMap.set(playerId, entry);
    return entry;
  };

  // Seed all rostered players for the selected season (or all players for ALL)
  if (seasonId === 'ALL') {
    data.raw.players.forEach((p) => ensurePlayer(p.playerId));
  } else {
    rosterForScope.forEach((r) => ensurePlayer(r.playerId));
  }

  // Aggregate PlayerMatchStats
  data.raw.playerMatchStats.forEach((ps) => {
    const match = matchMap.get(ps.matchId);
    if (!match) return;
    const agg = ensurePlayer(ps.playerId);
    if (!agg) return;

    agg.appearances += 1;
    const isFullStats = match.statsStatus === 'Full Stats';
    if (isFullStats) agg.fullStatsApps += 1;

    agg.goals += ps.goals ?? 0;
    agg.assists += ps.assists ?? 0;
    agg.shotsOnTarget += ps.shotsOnTarget ?? 0;
    agg.shotsOffTarget += ps.shotsOffTarget ?? 0;
    agg.blocks += ps.blocks ?? 0;
    agg.plusMinus += ps.plusMinus ?? 0;
    agg.fouls += ps.fouls ?? 0;
    agg.yellows += ps.yellows ?? 0;
    agg.reds += ps.reds ?? 0;
    if (ps.potm) agg.potmCount += 1;
    agg.saves += ps.saves ?? 0;
    agg.goalsAllowed += ps.goalsAllowed ?? 0;
    if (ps.cleanSheet) agg.cleanSheets += 1;
  });

  // Finalize rates strictly over Full Stats appearances (fallback to appearances if goals exist without full stats)
  const list = Array.from(statsMap.values());
  list.forEach((a) => {
    a.points = a.goals + a.assists;
    a.totalShots = a.shotsOnTarget + a.shotsOffTarget;
    a.shotAccuracy = a.totalShots > 0 ? Math.round((a.shotsOnTarget / a.totalShots) * 100) : null;
    const denom = a.fullStatsApps > 0 ? a.fullStatsApps : a.appearances;
    a.goalsPerGame = denom > 0 ? Math.round((a.goals / denom) * 100) / 100 : 0;
    a.assistsPerGame = denom > 0 ? Math.round((a.assists / denom) * 100) / 100 : 0;
    a.blocksPerGame = denom > 0 ? Math.round((a.blocks / denom) * 100) / 100 : 0;
    a.savesPerGame = denom > 0 ? Math.round((a.saves / denom) * 100) / 100 : 0;
  });

  return list;
}

export function computeRivalries(data: IndexedClubData, seasonId: string): RivalrySummary[] {
  const matches = filterMatchesBySeason(data.raw.matches, seasonId).filter(
    (m) => m.status === 'Completed'
  );

  const grouped = new Map<string, MatchRecord[]>();
  matches.forEach((m) => {
    const key = m.opponentId || m.opponentName.toLowerCase();
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(m);
  });

  const results: RivalrySummary[] = [];
  grouped.forEach((oppMatches, key) => {
    const opp = data.opponentById.get(key);
    const rec = computeRecord(oppMatches);
    const sortedDesc = [...oppMatches].sort((a, b) =>
      compareDatesDesc(a.date, b.date, a.time, b.time)
    );
    results.push({
      opponentId: key,
      name: opp?.name || sortedDesc[0]?.opponentName || 'Unknown',
      shortName: opp?.shortName || (sortedDesc[0]?.opponentName || 'OPP').slice(0, 3).toUpperCase(),
      primaryColor: opp?.primaryColor,
      rivalryLevel: opp?.rivalryLevel || 'None',
      matchesPlayed: rec.played,
      wins: rec.wins,
      draws: rec.draws,
      losses: rec.losses,
      goalsFor: rec.goalsFor,
      goalsAgainst: rec.goalsAgainst,
      goalDiff: rec.goalDiff,
      winRate: rec.winRate,
      lastFive: rec.form,
      lastPlayedDate: sortedDesc[0]?.date || '',
    });
  });

  return results.sort((a, b) => {
    const aTagged = a.rivalryLevel !== 'None' ? 1 : 0;
    const bTagged = b.rivalryLevel !== 'None' ? 1 : 0;
    if (aTagged !== bTagged) return bTagged - aTagged;
    if (b.matchesPlayed !== a.matchesPlayed) return b.matchesPlayed - a.matchesPlayed;
    return b.lastPlayedDate.localeCompare(a.lastPlayedDate);
  });
}

export function computePercentileTier(
  value: number,
  allValues: number[]
): 'ELITE' | 'ABOVE AVG' | 'SOLID' {
  const nonZero = allValues.filter((v) => v > 0).sort((a, b) => a - b);
  if (nonZero.length < 3 || value <= 0) return 'SOLID';
  const rank = nonZero.filter((v) => v <= value).length / nonZero.length;
  if (rank >= 0.8) return 'ELITE';
  if (rank >= 0.5) return 'ABOVE AVG';
  return 'SOLID';
}
