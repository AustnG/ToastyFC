#!/usr/bin/env node
/**
 * Syncs Toasty FC Database v2 (Google Sheets) -> public/data/toasty-data.json
 *
 * Authentication modes (checked in order):
 *   1. GOOGLE_SERVICE_ACCOUNT_JSON env var (recommended for GitHub Actions & private sheets)
 *   2. USE_GSHEETS_CLI=1 (uses local `gsheets` CLI if authenticated)
 *   3. Existing committed snapshot fallback (if SKIP_IF_NO_CREDS=1 and snapshot exists)
 *
 * Privacy guarantee:
 *   Only the 16 public tabs are requested. Private_PlayerDetails and
 *   Private_SeasonFinances are NEVER fetched or written to public JSON.
 *   Internal fields like nasPath and promptContext are stripped.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const SPREADSHEET_ID =
  process.env.TOASTY_SPREADSHEET_ID || '12cLBPk25yTZX48tzlar1DerPwPg3iIHzdB-6p-3hux0';
const OUTPUT_PATH = path.resolve(ROOT_DIR, 'public/data/toasty-data.json');

const PUBLIC_TABS = [
  'Formats',
  'Competitions',
  'Venues',
  'Opponents',
  'MetricDefinitions',
  'Players',
  'Seasons',
  'Roster',
  'Matches',
  'TeamMatchStats',
  'PlayerMatchStats',
  'MatchEvents',
  'ExtendedStats',
  'Stories',
  'Media',
  'Awards',
];

function base64Url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getServiceAccountAccessToken(saJsonRaw) {
  const sa = typeof saJsonRaw === 'string' ? JSON.parse(saJsonRaw) : saJsonRaw;
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claimSet = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/spreadsheets.readonly',
      aud: 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    })
  );
  const unsigned = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsigned);
  const signature = signer
    .sign(sa.private_key, 'base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${unsigned}.${signature}`,
    }),
  });
  if (!res.ok) {
    throw new Error(`Google OAuth token exchange failed (${res.status}): ${await res.text()}`);
  }
  const data = await res.json();
  return data.access_token;
}

async function fetchTabsViaServiceAccount(saJsonRaw) {
  const token = await getServiceAccountAccessToken(saJsonRaw);
  const ranges = PUBLIC_TABS.map((t) => `'${t}'!A:AZ`);
  const query = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}/values:batchGet?${query}&valueRenderOption=FORMATTED_VALUE`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new Error(`Sheets API batchGet failed (${res.status}): ${await res.text()}`);
  }
  const payload = await res.json();
  const byTab = {};
  (payload.valueRanges || []).forEach((vr, idx) => {
    byTab[PUBLIC_TABS[idx]] = vr.values || [];
  });
  return byTab;
}

function fetchTabsViaGsheetsCli() {
  const byTab = {};
  for (const tab of PUBLIC_TABS) {
    const out = execFileSync(
      'gsheets',
      ['readonly', 'read', SPREADSHEET_ID, `'${tab}'!A1:AZ2000`, '--json'],
      { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024 }
    );
    byTab[tab] = JSON.parse(out);
  }
  return byTab;
}

function rowsToObjects(rows) {
  if (!Array.isArray(rows) || rows.length < 2) return [];
  const headers = rows[0].map((h) => String(h || '').trim());
  return rows
    .slice(1)
    .map((row) => {
      const obj = {};
      headers.forEach((h, i) => {
        if (!h) return;
        const val = row[i] !== undefined && row[i] !== null ? String(row[i]).trim() : '';
        obj[h] = val;
      });
      return obj;
    })
    .filter((obj) => Object.values(obj).some((v) => v !== ''));
}

function str(val) {
  if (val === undefined || val === null) return '';
  return String(val).trim();
}

function optStr(val) {
  const s = str(val);
  return s === '' ? undefined : s;
}

function num(val) {
  const s = str(val);
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

function bool(val) {
  const s = str(val).toLowerCase();
  return s === 'true' || s === 'yes' || s === '1';
}

function slugify(text) {
  return str(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function buildSnapshot(rawTabs) {
  const formats = rowsToObjects(rawTabs.Formats)
    .filter((r) => str(r.formatId))
    .map((r) => ({
      formatId: str(r.formatId),
      name: str(r.name),
      playersOnField: num(r.playersOnField),
      halfMinutes: num(r.halfMinutes),
      halves: num(r.halves),
      winPoints: num(r.winPoints) ?? 3,
      drawPoints: num(r.drawPoints) ?? 1,
      surface: optStr(r.surface),
    }));

  const competitions = rowsToObjects(rawTabs.Competitions)
    .filter((r) => str(r.competitionId))
    .map((r) => ({
      competitionId: str(r.competitionId),
      name: str(r.name),
      shortName: optStr(r.shortName),
      formatId: optStr(r.formatId),
      organizerUrl: optStr(r.organizerUrl),
      notes: optStr(r.notes),
    }));

  const venues = rowsToObjects(rawTabs.Venues)
    .filter((r) => str(r.venueId))
    .map((r) => ({
      venueId: str(r.venueId),
      name: str(r.name),
      city: optStr(r.city),
      indoor: bool(r.indoor),
    }));

  const opponents = rowsToObjects(rawTabs.Opponents)
    .filter((r) => str(r.opponentId))
    .map((r) => ({
      opponentId: str(r.opponentId),
      name: str(r.name),
      shortName: optStr(r.shortName) || str(r.name).slice(0, 3).toUpperCase(),
      primaryColor: optStr(r.primaryColor),
      secondaryColor: optStr(r.secondaryColor),
      rivalryLevel: optStr(r.rivalryLevel) || 'None',
      notes: optStr(r.notes),
    }));

  const metricDefinitions = rowsToObjects(rawTabs.MetricDefinitions)
    .filter((r) => str(r.metricKey))
    .map((r) => ({
      metricKey: str(r.metricKey),
      label: str(r.label),
      category: optStr(r.category),
      scope: optStr(r.scope),
      unit: optStr(r.unit),
      higherIsBetter: bool(r.higherIsBetter),
      description: optStr(r.description),
    }));

  const players = rowsToObjects(rawTabs.Players)
    .filter((r) => str(r.playerId) && str(r.name))
    .map((r) => ({
      playerId: str(r.playerId),
      slug: slugify(r.name),
      name: str(r.name),
      shortName: optStr(r.shortName) || str(r.name),
      preferredFoot: optStr(r.preferredFoot),
      height: optStr(r.height),
      birthplace: optStr(r.birthplace),
      nationality: optStr(r.nationality),
      bio: optStr(r.bio),
      active: bool(r.active),
    }));

  const seasons = rowsToObjects(rawTabs.Seasons)
    .filter((r) => str(r.seasonId))
    .map((r) => ({
      seasonId: str(r.seasonId),
      name: str(r.name),
      competitionId: optStr(r.competitionId),
      competitionName: optStr(r._competitionName),
      division: optStr(r.division),
      startDate: optStr(r.startDate),
      endDate: optStr(r.endDate),
      status: optStr(r.status) || 'Completed',
      overview: optStr(r.overview),
    }));

  const roster = rowsToObjects(rawTabs.Roster)
    .filter((r) => str(r.rosterId) && str(r.seasonId) && str(r.playerId))
    .map((r) => ({
      rosterId: str(r.rosterId),
      seasonId: str(r.seasonId),
      seasonName: optStr(r._seasonName),
      playerId: str(r.playerId),
      playerName: optStr(r._playerName),
      defaultNumber: optStr(r.defaultNumber),
      primaryPosition: optStr(r.primaryPosition),
      isCaptain: bool(r.isCaptain),
      photoMediaId: optStr(r.photoMediaId),
      skills: {
        pace: num(r.skill_pace),
        shooting: num(r.skill_shooting),
        passing: num(r.skill_passing),
        dribbling: num(r.skill_dribbling),
        defending: num(r.skill_defending),
        physical: num(r.skill_physical),
      },
      seasonTraits: optStr(r.seasonTraits),
    }));

  const matches = rowsToObjects(rawTabs.Matches)
    .filter((r) => str(r.matchId))
    .map((r) => ({
      matchId: str(r.matchId),
      seasonId: str(r.seasonId),
      seasonName: optStr(r._seasonName),
      date: str(r.date),
      time: optStr(r.time),
      opponentId: optStr(r.opponentId),
      opponentName: optStr(r._opponentName) || 'TBD',
      venueId: optStr(r.venueId),
      matchType: optStr(r.matchType) || 'Season',
      status: optStr(r.status) || 'Completed',
      statsStatus: optStr(r.statsStatus) || 'Result Only',
      toastyScore: num(r.toastyScore),
      opponentScore: num(r.opponentScore),
      ownGoalsFor: num(r.ownGoalsFor),
      potmPlayerId: optStr(r.potmPlayerId),
      summary: optStr(r.summary),
      recapNotes: optStr(r.recapNotes),
      turningPoint: optStr(r.turningPoint),
      potmReason: optStr(r.potmReason),
    }));

  const teamMatchStats = rowsToObjects(rawTabs.TeamMatchStats)
    .filter((r) => str(r.matchId) && str(r.team))
    .map((r) => ({
      matchId: str(r.matchId),
      team: str(r.team).toUpperCase(),
      goals: num(r.goals),
      shotsOffTarget: num(r.shotsOffTarget),
      shotsOnTarget: num(r.shotsOnTarget),
      blocks: num(r.blocks),
      fouls: num(r.fouls),
      yellows: num(r.yellows),
      reds: num(r.reds),
      saves: num(r.saves),
      corners: num(r.corners),
      verified: bool(r.verified),
    }));

  const playerMatchStats = rowsToObjects(rawTabs.PlayerMatchStats)
    .filter((r) => str(r.matchId) && str(r.playerId))
    .map((r) => ({
      matchId: str(r.matchId),
      playerId: str(r.playerId),
      playerName: optStr(r._playerName),
      matchNumber: optStr(r.matchNumber),
      positionPlayed: optStr(r.positionPlayed),
      minutesPlayed: num(r.minutesPlayed),
      goals: num(r.goals),
      assists: num(r.assists),
      shotsOffTarget: num(r.shotsOffTarget),
      shotsOnTarget: num(r.shotsOnTarget),
      blocks: num(r.blocks),
      plusMinus: num(r.plusMinus),
      fouls: num(r.fouls),
      yellows: num(r.yellows),
      reds: num(r.reds),
      potm: bool(r.potm),
      saves: num(r.saves),
      goalsAllowed: num(r.goalsAllowed),
      cleanSheet: bool(r.cleanSheet),
      verified: bool(r.verified),
    }));

  const matchEvents = rowsToObjects(rawTabs.MatchEvents)
    .filter((r) => str(r.eventId) && str(r.matchId))
    .map((r) => ({
      eventId: str(r.eventId),
      matchId: str(r.matchId),
      half: num(r.half),
      videoTime: optStr(r.videoTime),
      matchMinute: optStr(r.matchMinute),
      eventType: str(r.eventType),
      team: optStr(r.team),
      playerId: optStr(r.playerId),
      assistPlayerId: optStr(r.assistPlayerId),
      onCourtIds: optStr(r.onCourtIds),
      zone: optStr(r.zone),
      keepInHighlight: bool(r.keepInHighlight),
      starForShorts: bool(r.starForShorts),
      verified: bool(r.verified),
      notes: optStr(r.notes),
    }));

  const extendedStats = rowsToObjects(rawTabs.ExtendedStats)
    .filter((r) => str(r.matchId) && str(r.metricKey))
    .map((r) => ({
      matchId: str(r.matchId),
      scope: str(r.scope),
      entityId: str(r.entityId),
      metricKey: str(r.metricKey),
      value: num(r.value),
      verified: bool(r.verified),
    }));

  const stories = rowsToObjects(rawTabs.Stories)
    .filter((r) => str(r.storyId) && str(r.title))
    .filter((r) => str(r.status).toLowerCase() !== 'draft')
    .map((r) => ({
      storyId: str(r.storyId),
      date: str(r.date),
      storyType: optStr(r.storyType) || 'news',
      matchId: optStr(r.matchId),
      seasonId: optStr(r.seasonId),
      title: str(r.title),
      summary: optStr(r.summary),
      content: optStr(r.content),
      coverMediaId: optStr(r.coverMediaId),
      source: optStr(r.source),
      status: optStr(r.status) || 'published',
    }));

  const media = rowsToObjects(rawTabs.Media)
    .filter((r) => str(r.mediaId) && str(r.urlOrDriveId))
    .map((r) => ({
      mediaId: str(r.mediaId),
      mediaType: str(r.mediaType).toLowerCase(),
      date: optStr(r.date),
      matchId: optStr(r.matchId),
      seasonId: optStr(r.seasonId),
      playerId: optStr(r.playerId),
      storageSource: optStr(r.storageSource),
      url: str(r.urlOrDriveId),
      title: optStr(r.title),
      caption: optStr(r.caption),
      featured: bool(r.featured),
    }));

  const awards = rowsToObjects(rawTabs.Awards)
    .filter((r) => str(r.awardId))
    .map((r) => ({
      awardId: str(r.awardId),
      date: optStr(r.date),
      seasonId: optStr(r.seasonId),
      matchId: optStr(r.matchId),
      playerId: optStr(r.playerId),
      category: optStr(r.category),
      title: str(r.title),
      valueOrScore: optStr(r.valueOrScore),
      notes: optStr(r.notes),
    }));

  return {
    schemaVersion: 2,
    generatedAt: new Date().toISOString(),
    formats,
    competitions,
    venues,
    opponents,
    metricDefinitions,
    players,
    seasons,
    roster,
    matches,
    teamMatchStats,
    playerMatchStats,
    matchEvents,
    extendedStats,
    stories,
    media,
    awards,
  };
}

async function main() {
  let rawTabs = null;

  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    console.log('[sync-sheets] Fetching v2 database via Google Service Account...');
    rawTabs = await fetchTabsViaServiceAccount(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
  } else if (process.env.USE_GSHEETS_CLI === '1') {
    console.log('[sync-sheets] Fetching v2 database via gsheets CLI...');
    rawTabs = fetchTabsViaGsheetsCli();
  } else if (process.env.SKIP_IF_NO_CREDS === '1' && fs.existsSync(OUTPUT_PATH)) {
    console.log('[sync-sheets] No credentials provided; keeping existing public/data/toasty-data.json.');
    return;
  } else {
    throw new Error(
      'Missing credentials. Set GOOGLE_SERVICE_ACCOUNT_JSON or USE_GSHEETS_CLI=1 (or SKIP_IF_NO_CREDS=1).'
    );
  }

  const snapshot = buildSnapshot(rawTabs);
  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(snapshot, null, 2) + '\n', 'utf8');

  console.log(
    `[sync-sheets] Wrote v2 snapshot -> ${path.relative(ROOT_DIR, OUTPUT_PATH)} ` +
      `(${snapshot.seasons.length} seasons, ${snapshot.players.length} players, ${snapshot.matches.length} matches, ` +
      `${snapshot.teamMatchStats.length} team stats, ${snapshot.playerMatchStats.length} player stats, ` +
      `${snapshot.stories.length} stories, ${snapshot.media.length} media)`
  );
}

main().catch((err) => {
  console.error('[sync-sheets] Fatal error:', err.message);
  process.exit(1);
});
