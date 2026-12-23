export interface FormatItem {
  formatId: string;
  name: string;
  playersOnField: number | null;
  halfMinutes: number | null;
  halves: number | null;
  winPoints: number;
  drawPoints: number;
  surface?: string;
}

export interface CompetitionItem {
  competitionId: string;
  name: string;
  shortName?: string;
  formatId?: string;
  organizerUrl?: string;
  notes?: string;
}

export interface VenueItem {
  venueId: string;
  name: string;
  city?: string;
  indoor: boolean;
}

export interface OpponentItem {
  opponentId: string;
  name: string;
  shortName: string;
  primaryColor?: string;
  secondaryColor?: string;
  rivalryLevel: string;
  notes?: string;
}

export interface MetricDefinition {
  metricKey: string;
  label: string;
  category?: string;
  scope?: string;
  unit?: string;
  higherIsBetter: boolean;
  description?: string;
}

export interface PlayerRecord {
  playerId: string;
  slug: string;
  name: string;
  shortName: string;
  preferredFoot?: string;
  height?: string;
  birthplace?: string;
  nationality?: string;
  bio?: string;
  active: boolean;
}

export interface SeasonRecord {
  seasonId: string;
  name: string;
  competitionId?: string;
  competitionName?: string;
  division?: string;
  startDate?: string;
  endDate?: string;
  status: string;
  overview?: string;
}

export interface RosterRecord {
  rosterId: string;
  seasonId: string;
  seasonName?: string;
  playerId: string;
  playerName?: string;
  defaultNumber?: string;
  primaryPosition?: string;
  isCaptain: boolean;
  photoMediaId?: string;
  skills: {
    pace: number | null;
    shooting: number | null;
    passing: number | null;
    dribbling: number | null;
    defending: number | null;
    physical: number | null;
  };
  seasonTraits?: string;
}

export interface MatchRecord {
  matchId: string;
  seasonId: string;
  seasonName?: string;
  date: string;
  time?: string;
  opponentId?: string;
  opponentName: string;
  venueId?: string;
  matchType: string;
  status: string;
  statsStatus: string;
  toastyScore: number | null;
  opponentScore: number | null;
  ownGoalsFor: number | null;
  potmPlayerId?: string;
  summary?: string;
  recapNotes?: string;
  turningPoint?: string;
  potmReason?: string;
}

export interface TeamMatchStatRecord {
  matchId: string;
  team: string;
  goals: number | null;
  shotsOffTarget: number | null;
  shotsOnTarget: number | null;
  blocks: number | null;
  fouls: number | null;
  yellows: number | null;
  reds: number | null;
  saves: number | null;
  corners: number | null;
  verified: boolean;
}

export interface PlayerMatchStatRecord {
  matchId: string;
  playerId: string;
  playerName?: string;
  matchNumber?: string;
  positionPlayed?: string;
  minutesPlayed: number | null;
  goals: number | null;
  assists: number | null;
  shotsOffTarget: number | null;
  shotsOnTarget: number | null;
  blocks: number | null;
  plusMinus: number | null;
  fouls: number | null;
  yellows: number | null;
  reds: number | null;
  potm: boolean;
  saves: number | null;
  goalsAllowed: number | null;
  cleanSheet: boolean;
  verified: boolean;
}

export interface MatchEventRecord {
  eventId: string;
  matchId: string;
  half: number | null;
  videoTime?: string;
  matchMinute?: string;
  eventType: string;
  team?: string;
  playerId?: string;
  assistPlayerId?: string;
  onCourtIds?: string;
  zone?: string;
  keepInHighlight: boolean;
  starForShorts: boolean;
  verified: boolean;
  notes?: string;
}

export interface ExtendedStatRecord {
  matchId: string;
  scope: string;
  entityId: string;
  metricKey: string;
  value: number | null;
  verified: boolean;
}

export interface StoryRecord {
  storyId: string;
  date: string;
  storyType: string;
  matchId?: string;
  seasonId?: string;
  title: string;
  summary?: string;
  content?: string;
  coverMediaId?: string;
  source?: string;
  status: string;
}

export interface MediaRecord {
  mediaId: string;
  mediaType: string;
  date?: string;
  matchId?: string;
  seasonId?: string;
  playerId?: string;
  storageSource?: string;
  url: string;
  title?: string;
  caption?: string;
  featured: boolean;
}

export interface AwardRecord {
  awardId: string;
  date?: string;
  seasonId?: string;
  matchId?: string;
  playerId?: string;
  category?: string;
  title: string;
  valueOrScore?: string;
  notes?: string;
}

export interface ToastySnapshot {
  schemaVersion: number;
  generatedAt: string;
  formats: FormatItem[];
  competitions: CompetitionItem[];
  venues: VenueItem[];
  opponents: OpponentItem[];
  metricDefinitions: MetricDefinition[];
  players: PlayerRecord[];
  seasons: SeasonRecord[];
  roster: RosterRecord[];
  matches: MatchRecord[];
  teamMatchStats: TeamMatchStatRecord[];
  playerMatchStats: PlayerMatchStatRecord[];
  matchEvents: MatchEventRecord[];
  extendedStats: ExtendedStatRecord[];
  stories: StoryRecord[];
  media: MediaRecord[];
  awards: AwardRecord[];
}

export interface PlayerAggregatedStats {
  player: PlayerRecord;
  number: string;
  position: string;
  isCaptain: boolean;
  photoUrl?: string;
  seasonsPlayed: number;
  appearances: number;
  fullStatsApps: number;
  goals: number;
  assists: number;
  points: number;
  shotsOnTarget: number;
  shotsOffTarget: number;
  totalShots: number;
  shotAccuracy: number | null;
  blocks: number;
  plusMinus: number;
  fouls: number;
  yellows: number;
  reds: number;
  potmCount: number;
  saves: number;
  goalsAllowed: number;
  cleanSheets: number;
  goalsPerGame: number;
  assistsPerGame: number;
  blocksPerGame: number;
  savesPerGame: number;
}

export interface RivalrySummary {
  opponentId: string;
  name: string;
  shortName: string;
  primaryColor?: string;
  rivalryLevel: string;
  matchesPlayed: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  winRate: number;
  lastFive: ('W' | 'D' | 'L')[];
  lastPlayedDate: string;
}
