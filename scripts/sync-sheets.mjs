#!/usr/bin/env node
/**
 * Syncs Toasty FC Database (Google Sheets) -> public/data/toasty-data.json
 * and generates the universal calendar feed -> public/schedule.ics
 * (Apple Calendar, Microsoft Outlook, and Google Calendar compatible).
 *
 * Authentication modes (checked in order):
 *   1. GOOGLE_SERVICE_ACCOUNT_JSON env var (recommended for GitHub Actions & private sheets)
 *   2. USE_GSHEETS_CLI=1 (uses local `gsheets` CLI if authenticated)
 *   3. Existing committed snapshot fallback (if SKIP_IF_NO_CREDS=1 and snapshot exists)
 *
 * Privacy guarantee:
 *   Uses strict field allowlists. Financial fields (perPlayerFee, teamFee, amountPaid,
 *   feeDue, feePaid, paidDate, paymentMethod, paymentNotes), internal sync IDs
 *   (bgFutsalMatchId, calendarEventId), and raw dateOfBirth are NEVER written to public output.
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
  process.env.TOASTY_SPREADSHEET_ID || '1194eXv6isWkB-UYZejnki6I3J25FguxVMJZS26PgdeM';
const OUTPUT_PATH = path.resolve(ROOT_DIR, 'public/data/toasty-data.json');
const ICS_OUTPUT_PATH = path.resolve(ROOT_DIR, 'public/schedule.ics');
const CALENDAR_TIMEZONE = 'America/Chicago';

const TABS = [
  'Players',
  'Seasons',
  'Roster',
  'Matches',
  'MatchStats',
  'MatchEvents',
  'News',
  'Gallery',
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
  const ranges = TABS.map((t) => `'${t}'!A:AZ`);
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
    byTab[TABS[idx]] = vr.values || [];
  });
  return byTab;
}

function fetchTabsViaGsheetsCli() {
  const byTab = {};
  for (const tab of TABS) {
    try {
      const out = execFileSync(
        'gsheets',
        ['readonly', 'read', SPREADSHEET_ID, `'${tab}'!A1:AZ2000`, '--json'],
        { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024 }
      );
      byTab[tab] = JSON.parse(out);
    } catch (err) {
      if (tab === 'MatchEvents') {
        byTab[tab] = [];
      } else {
        throw err;
      }
    }
  }
  return byTab;
}

function rowsToRecords(rows) {
  if (!Array.isArray(rows) || rows.length <= 1) return [];
  const headers = rows[0].map((h) => String(h || '').trim());
  const records = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row) || !row.some((c) => String(c ?? '').trim() !== '')) continue;
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      if (!headers[j]) continue;
      obj[headers[j]] = row[j] !== undefined && row[j] !== null ? String(row[j]).trim() : '';
    }
    records.push(obj);
  }
  return records;
}

function toNumber(val, fallback = 0) {
  if (val === '' || val === null || val === undefined) return fallback;
  const n = Number(val);
  return Number.isFinite(n) ? n : fallback;
}

function toOptionalNumber(val) {
  if (val === '' || val === null || val === undefined) return undefined;
  const n = Number(val);
  return Number.isFinite(n) ? n : undefined;
}

function toBool(val) {
  return val === true || String(val).trim().toLowerCase() === 'true';
}

function normalizeDate(val) {
  if (!val) return '';
  return String(val).trim().replace(/\//g, '-');
}

function computeAge(dobStr) {
  if (!dobStr) return undefined;
  const normalized = normalizeDate(dobStr);
  const parts = normalized.split('-').map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return undefined;
  const [y, m, d] = parts;
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age--;
  }
  return age >= 0 && age < 120 ? age : undefined;
}

function cleanString(val) {
  const s = String(val ?? '').trim();
  if (!s || ['null', 'undefined', 'none'].includes(s.toLowerCase())) return '';
  return s;
}

function buildPublicDataset(rawTabs) {
  const warnings = [];
  const errors = [];

  // 1. Players (strict allowlist: age only, NEVER raw dateOfBirth)
  const rawPlayers = rowsToRecords(rawTabs.Players);
  const players = [];
  const playerIds = new Set();
  for (const r of rawPlayers) {
    const id = cleanString(r.id);
    const name = cleanString(r.name);
    if (!id || !name) continue;
    if (playerIds.has(id)) {
      warnings.push(`Duplicate player id skipped: ${id}`);
      continue;
    }
    playerIds.add(id);
    const bioRaw = cleanString(r.bio);
    const bio = bioRaw.toLowerCase().includes('lorem ipsum') ? '' : bioRaw;
    const age = computeAge(r.dateOfBirth);
    const player = {
      id,
      name,
      bio,
    };
    if (age !== undefined) player.age = age;
    if (cleanString(r.height)) player.height = cleanString(r.height);
    if (cleanString(r.birthplace)) player.birthplace = cleanString(r.birthplace);
    if (cleanString(r.nationality)) player.nationality = cleanString(r.nationality);
    players.push(player);
  }

  // 2. Seasons (strict allowlist: NEVER perPlayerFee, teamFee, amountPaid)
  const rawSeasons = rowsToRecords(rawTabs.Seasons);
  const seasons = [];
  const seasonIds = new Set();
  for (const r of rawSeasons) {
    const id = cleanString(r.id);
    const name = cleanString(r.name);
    if (!id || !name) continue;
    if (seasonIds.has(id)) {
      warnings.push(`Duplicate season id skipped: ${id}`);
      continue;
    }
    seasonIds.add(id);
    const season = { id, name };
    if (normalizeDate(r.startDate)) season.startDate = normalizeDate(r.startDate);
    if (normalizeDate(r.endDate)) season.endDate = normalizeDate(r.endDate);
    if (cleanString(r.division)) season.division = cleanString(r.division);
    const rostered = toOptionalNumber(r.playersRostered);
    if (rostered !== undefined) season.playersRostered = rostered;
    if (cleanString(r.overview)) season.overview = cleanString(r.overview);
    seasons.push(season);
  }

  // 3. Roster (skip incomplete scratch rows like blank id/playerId/seasonId)
  const rawRoster = rowsToRecords(rawTabs.Roster);
  const roster = [];
  const rosterIds = new Set();
  for (const r of rawRoster) {
    const id = cleanString(r.id);
    const seasonId = cleanString(r.seasonId);
    const playerId = cleanString(r.playerId);
    if (!id || !seasonId || !playerId) {
      warnings.push(
        `Skipping incomplete Roster row (position="${cleanString(r.position)}", playerId="${playerId}")`
      );
      continue;
    }
    if (rosterIds.has(id)) continue;
    rosterIds.add(id);
    if (!seasonIds.has(seasonId)) warnings.push(`Roster ${id} references unknown seasonId ${seasonId}`);
    if (!playerIds.has(playerId)) warnings.push(`Roster ${id} references unknown playerId ${playerId}`);

    roster.push({
      id,
      seasonId,
      seasonName: cleanString(r.seasonName),
      season: cleanString(r.seasonName),
      playerId,
      playerName: cleanString(r.playerName),
      number: toNumber(r.number, 0),
      isCaptain: toBool(r.isCaptain),
      position: cleanString(r.position) || 'Midfielder',
      imageUrl: cleanString(r.imageUrl),
    });
  }

  // 4. MatchStats (supports renamed shotsOffTarget + legacy shots; pre-computes totalShots)
  const rawMatchStats = rowsToRecords(rawTabs.MatchStats);
  const playerMatchStats = [];
  const seenStatKeys = new Set();
  const goalsByMatch = new Map();

  for (const r of rawMatchStats) {
    const matchId = cleanString(r.matchId);
    const playerId = cleanString(r.playerId);
    if (!matchId || !playerId) continue;
    const compositeId = `${matchId}_${playerId}`;
    if (seenStatKeys.has(compositeId)) {
      warnings.push(`Duplicate MatchStats row skipped: ${compositeId}`);
      continue;
    }
    seenStatKeys.add(compositeId);

    const shotsOffTarget = toNumber(
      r.shotsOffTarget !== undefined && r.shotsOffTarget !== '' ? r.shotsOffTarget : r.shots,
      0
    );
    const shotsOnTarget = toNumber(r.shotsOnTarget, 0);
    const goals = toNumber(r.goals, 0);
    goalsByMatch.set(matchId, (goalsByMatch.get(matchId) || 0) + goals);

    const entry = {
      id: compositeId,
      matchId,
      gameName: cleanString(r.gameName),
      playerId,
      playerName: cleanString(r.playerName),
      present: true,
      goals,
      assists: toNumber(r.assists, 0),
      shots: shotsOffTarget, // legacy alias (off-target) for backwards compat
      shotsOffTarget,
      shotsOnTarget,
      totalShots: shotsOffTarget + shotsOnTarget,
      blocks: toNumber(r.blocks, 0),
      plusMinus: toNumber(r.plusMinus, 0),
      fouls: toNumber(r.fouls, 0),
      yellows: toNumber(r.yellows, 0),
      reds: toNumber(r.reds, 0),
      potm: toBool(r.potm),
      cleanSheet: toBool(r.cleanSheet),
    };
    const saves = toOptionalNumber(r.saves);
    const goalsAllowed = toOptionalNumber(r.goalsAllowed);
    if (saves !== undefined) entry.saves = saves;
    if (goalsAllowed !== undefined) entry.goalsAllowed = goalsAllowed;

    playerMatchStats.push(entry);
  }

  // 5. Matches
  const rawMatches = rowsToRecords(rawTabs.Matches);
  const matches = [];
  const matchIds = new Set();
  for (const r of rawMatches) {
    const id = cleanString(r.id);
    if (!id) continue;
    if (matchIds.has(id)) {
      warnings.push(`Duplicate match id skipped: ${id}`);
      continue;
    }
    matchIds.add(id);

    const seasonId = cleanString(r.seasonId);
    if (seasonId && !seasonIds.has(seasonId)) {
      warnings.push(`Match ${id} references unknown seasonId ${seasonId}`);
    }

    const toastyScore = toOptionalNumber(r.toastyScore);
    const opponentScore = toOptionalNumber(r.opponentScore);
    const ownGoalsFor = toOptionalNumber(r.ownGoalsFor);

    const offToasty = toOptionalNumber(
      r.stats_shotsOffTarget_toasty !== undefined && r.stats_shotsOffTarget_toasty !== ''
        ? r.stats_shotsOffTarget_toasty
        : r.stats_shots_toasty
    );
    const offOpp = toOptionalNumber(
      r.stats_shotsOffTarget_opponent !== undefined && r.stats_shotsOffTarget_opponent !== ''
        ? r.stats_shotsOffTarget_opponent
        : r.stats_shots_opponent
    );
    const sotToasty = toOptionalNumber(r.stats_shotsOnTarget_toasty);
    const sotOpp = toOptionalNumber(r.stats_shotsOnTarget_opponent);
    const savesToasty = toOptionalNumber(r.stats_saves_toasty);
    const savesOpp = toOptionalNumber(r.stats_saves_opponent);
    const cornersToasty = toOptionalNumber(r.stats_corners_toasty);
    const cornersOpp = toOptionalNumber(r.stats_corners_opponent);
    const blocksToasty = toOptionalNumber(r.stats_blocks_toasty);
    const blocksOpp = toOptionalNumber(r.stats_blocks_opponent);
    const foulsToasty = toOptionalNumber(r.stats_fouls_toasty);
    const foulsOpp = toOptionalNumber(r.stats_fouls_opponent);
    const ycToasty = toOptionalNumber(r.stats_yellowCards_toasty);
    const ycOpp = toOptionalNumber(r.stats_yellowCards_opponent);
    const rcToasty = toOptionalNumber(r.stats_redCards_toasty);
    const rcOpp = toOptionalNumber(r.stats_redCards_opponent);

    const hasDetailedTeamStats = [
      offToasty,
      offOpp,
      sotToasty,
      sotOpp,
      savesToasty,
      savesOpp,
      cornersToasty,
      cornersOpp,
      blocksToasty,
      blocksOpp,
      foulsToasty,
      foulsOpp,
    ].some((v) => v !== undefined);

    let stats;
    if (hasDetailedTeamStats) {
      const sOffT = offToasty ?? 0;
      const sOffO = offOpp ?? 0;
      const sOnT = sotToasty ?? 0;
      const sOnO = sotOpp ?? 0;
      stats = {
        goals: {
          toasty: toNumber(r.stats_goals_toasty, toastyScore ?? 0),
          opponent: toNumber(r.stats_goals_opponent, opponentScore ?? 0),
        },
        shotsOffTarget: { toasty: sOffT, opponent: sOffO },
        shots: { toasty: sOffT, opponent: sOffO }, // off-target alias
        shotsOnTarget: { toasty: sOnT, opponent: sOnO },
        totalShots: { toasty: sOffT + sOnT, opponent: sOffO + sOnO },
        blocks: { toasty: blocksToasty ?? 0, opponent: blocksOpp ?? 0 },
        fouls: { toasty: foulsToasty ?? 0, opponent: foulsOpp ?? 0 },
        yellowCards: { toasty: ycToasty ?? 0, opponent: ycOpp ?? 0 },
        redCards: { toasty: rcToasty ?? 0, opponent: rcOpp ?? 0 },
        saves: { toasty: savesToasty ?? 0, opponent: savesOpp ?? 0 },
        corners: { toasty: cornersToasty ?? 0, opponent: cornersOpp ?? 0 },
      };
    }

    const ytUrl = cleanString(r.youtubeUrl);
    const status = cleanString(r.status) || (toastyScore !== undefined ? 'Completed' : 'Upcoming');
    const statsStatus =
      cleanString(r.statsStatus) ||
      (status !== 'Completed'
        ? 'Scheduled'
        : hasDetailedTeamStats
          ? 'Full Stats'
          : ytUrl
            ? 'Video Only'
            : 'Result Only');

    const match = {
      id,
      seasonId,
      seasonName: cleanString(r.seasonName),
      season: cleanString(r.seasonName),
      date: normalizeDate(r.date),
      time: cleanString(r.time),
      opponent: cleanString(r.opponent),
      type: cleanString(r.type) || 'Season',
      status,
      statsStatus,
      location: cleanString(r.location),
    };
    if (cleanString(r.opponentColor)) match.opponentColor = cleanString(r.opponentColor);
    if (toastyScore !== undefined) match.toastyScore = toastyScore;
    if (opponentScore !== undefined) match.opponentScore = opponentScore;
    if (ownGoalsFor !== undefined) match.ownGoalsFor = ownGoalsFor;
    if (cleanString(r.notes)) match.notes = cleanString(r.notes);
    if (cleanString(r.summary)) match.summary = cleanString(r.summary);
    if (cleanString(r.goalScorersDetails)) match.goalScorersDetails = cleanString(r.goalScorersDetails);
    if (cleanString(r.opponentGoalScorersDetails)) {
      match.opponentGoalScorersDetails = cleanString(r.opponentGoalScorersDetails);
    }
    if (cleanString(r.playerOfTheMatch)) match.playerOfTheMatch = cleanString(r.playerOfTheMatch);
    if (ytUrl) match.youtubeUrl = ytUrl;
    if (stats) match.stats = stats;

    // Soft integrity check on Full Stats matches
    if (statsStatus === 'Full Stats' && toastyScore !== undefined && goalsByMatch.has(id)) {
      const summed = (goalsByMatch.get(id) || 0) + (ownGoalsFor || 0);
      if (summed !== toastyScore) {
        warnings.push(
          `Score check [${id} vs ${match.opponent}]: toastyScore=${toastyScore} vs SUM(MatchStats.goals)+OG=${summed}`
        );
      }
    }

    matches.push(match);
  }

  // Validate MatchStats references
  for (const s of playerMatchStats) {
    if (!matchIds.has(s.matchId)) warnings.push(`MatchStats ${s.id} references unknown matchId ${s.matchId}`);
    if (!playerIds.has(s.playerId)) warnings.push(`MatchStats ${s.id} references unknown playerId ${s.playerId}`);
  }

  // 6. MatchEvents (only publish verified events)
  const rawEvents = rowsToRecords(rawTabs.MatchEvents);
  const matchEvents = [];
  for (const r of rawEvents) {
    const eventId = cleanString(r.eventId);
    const matchId = cleanString(r.matchId);
    if (!eventId || !matchId || !toBool(r.verified)) continue;
    matchEvents.push({
      eventId,
      matchId,
      half: cleanString(r.half),
      videoTime: cleanString(r.videoTime),
      matchMinute: toOptionalNumber(r.matchMinute),
      eventType: cleanString(r.eventType),
      team: cleanString(r.team),
      playerId: cleanString(r.playerId) || undefined,
      assistPlayerId: cleanString(r.assistPlayerId) || undefined,
      onCourtIds: cleanString(r.onCourtIds)
        ? cleanString(r.onCourtIds)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined,
      keepInHighlight: toBool(r.keepInHighlight),
      starForShorts: toBool(r.starForShorts),
      notes: cleanString(r.notes) || undefined,
    });
  }

  // 7. News
  const rawNews = rowsToRecords(rawTabs.News);
  const news = rawNews
    .filter((r) => cleanString(r.id) && cleanString(r.title))
    .map((r) => ({
      id: cleanString(r.id),
      date: normalizeDate(r.date),
      title: cleanString(r.title),
      summary: cleanString(r.summary),
      content: cleanString(r.content),
      imageUrl: cleanString(r.imageUrl),
    }));

  // 8. Gallery
  const rawGallery = rowsToRecords(rawTabs.Gallery);
  const gallery = rawGallery
    .filter((r) => cleanString(r.id) && cleanString(r.imageUrl))
    .map((r) => ({
      id: cleanString(r.id),
      date: normalizeDate(r.date),
      eventName: cleanString(r.eventName),
      imageUrl: cleanString(r.imageUrl),
      caption: cleanString(r.caption),
    }));

  if (players.length === 0 || seasons.length === 0 || matches.length === 0) {
    errors.push(
      `Refusing to overwrite snapshot with empty core table (players=${players.length}, seasons=${seasons.length}, matches=${matches.length})`
    );
  }

  return {
    dataset: {
      schemaVersion: 2,
      generatedAt: new Date().toISOString(),
      players,
      seasons,
      roster,
      matches,
      playerMatchStats,
      matchEvents,
      news,
      gallery,
    },
    warnings,
    errors,
  };
}

const FORBIDDEN_PUBLIC_KEYS = [
  '"perPlayerFee"',
  '"teamFee"',
  '"amountPaid"',
  '"dateOfBirth"',
  '"feeDue"',
  '"feePaid"',
  '"paidDate"',
  '"paymentMethod"',
  '"paymentNotes"',
  '"bgFutsalMatchId"',
  '"calendarEventId"',
];

function escapeIcsText(val) {
  return String(val ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function foldIcsLine(line) {
  const bytes = Buffer.from(line, 'utf8');
  if (bytes.length <= 75) return line;
  const parts = [];
  let current = '';
  let currentBytes = 0;
  for (const ch of line) {
    const chBytes = Buffer.byteLength(ch, 'utf8');
    const limit = parts.length === 0 ? 75 : 74;
    if (currentBytes + chBytes > limit && current.length > 0) {
      parts.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) parts.push(current);
  return parts.join('\r\n ');
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

function parseYmd(dateStr) {
  const clean = normalizeDate(dateStr);
  const m = clean.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function parseMatchTime(timeStr) {
  if (!timeStr) return null;
  const s = String(timeStr).trim().toUpperCase();
  if (!s || s === 'TBD' || s === 'TBA') return null;
  const m12 = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/);
  if (m12) {
    let h = Number(m12[1]);
    const min = Number(m12[2]);
    if (m12[3] === 'PM' && h < 12) h += 12;
    if (m12[3] === 'AM' && h === 12) h = 0;
    return { hour: h, minute: min };
  }
  const m24 = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m24) {
    const h = Number(m24[1]);
    const min = Number(m24[2]);
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
      return { hour: h, minute: min };
    }
  }
  return null;
}

function addDaysYmd(ymd, days) {
  const d = new Date(Date.UTC(ymd.year, ymd.month - 1, ymd.day + days));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

function addMinutesLocal(ymd, time, deltaMinutes) {
  const totalMin = time.hour * 60 + time.minute + deltaMinutes;
  const dayOffset = Math.floor(totalMin / 1440);
  const remMin = ((totalMin % 1440) + 1440) % 1440;
  const nextYmd = dayOffset === 0 ? ymd : addDaysYmd(ymd, dayOffset);
  return {
    ymd: nextYmd,
    hour: Math.floor(remMin / 60),
    minute: remMin % 60,
  };
}

function formatCalendarLocation(location) {
  const loc = cleanString(location);
  if (!loc) return '';
  if (/^F\.?O\.?\s*Moxley Community Center$/i.test(loc)) {
    return 'F.O. Moxley Community Center, 225 E 3rd Ave, Bowling Green, KY 42101, USA';
  }
  return loc;
}

function formatCalendarTitle(match, hasTime) {
  const opponent = cleanString(match.opponent) || 'TBD';
  const type = cleanString(match.type);
  const isSpecialRound = type && type.toLowerCase() !== 'season' && type.toLowerCase() !== 'regular';
  const base = isSpecialRound ? `${type}: Toasty FC vs. ${opponent}` : `Toasty FC vs. ${opponent}`;

  const hasScore = match.toastyScore !== undefined && match.opponentScore !== undefined;
  const isCompleted = match.status === 'Completed' || hasScore;
  if (isCompleted && hasScore) {
    const ts = Number(match.toastyScore);
    const os = Number(match.opponentScore);
    const outcome = ts > os ? 'W' : ts < os ? 'L' : 'D';
    const isForfeit =
      String(match.statsStatus || '').toLowerCase() === 'forfeit' ||
      /forfeit/i.test(String(match.summary || '')) ||
      /forfeit/i.test(String(match.notes || ''));
    const tag = isForfeit ? `${outcome}(F)` : outcome;
    return `${base} [${ts}-${os} ${tag}]`;
  }

  return hasTime ? base : `${base} (TBD)`;
}

function buildIcsFeed(matches, generatedAtIso) {
  const dtstamp = generatedAtIso
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Toasty FC//Match Schedule//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Toasty FC',
    foldIcsLine('X-WR-CALDESC:Official Toasty FC match schedule and final scores (toastyfc.com)'),
    `X-WR-TIMEZONE:${CALENDAR_TIMEZONE}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
    'BEGIN:VTIMEZONE',
    `TZID:${CALENDAR_TIMEZONE}`,
    'X-LIC-LOCATION:America/Chicago',
    'BEGIN:DAYLIGHT',
    'TZOFFSETFROM:-0600',
    'TZOFFSETTO:-0500',
    'TZNAME:CDT',
    'DTSTART:19700308T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU',
    'END:DAYLIGHT',
    'BEGIN:STANDARD',
    'TZOFFSETFROM:-0500',
    'TZOFFSETTO:-0600',
    'TZNAME:CST',
    'DTSTART:19701101T020000',
    'RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU',
    'END:STANDARD',
    'END:VTIMEZONE',
  ];

  const sorted = [...matches].sort((a, b) => {
    const da = `${a.date || ''} ${a.time || ''}`;
    const db = `${b.date || ''} ${b.time || ''}`;
    return da.localeCompare(db);
  });

  for (const match of sorted) {
    const ymd = parseYmd(match.date);
    if (!ymd) continue;
    const parsedTime = parseMatchTime(match.time);
    const title = formatCalendarTitle(match, Boolean(parsedTime));
    const location = formatCalendarLocation(match.location);

    const descParts = [];
    if (match.seasonName) descParts.push(`Season: ${match.seasonName}`);
    if (match.type) descParts.push(`Type: ${match.type}`);
    if (match.opponentColor) descParts.push(`Opponent Kit: ${match.opponentColor}`);
    if (match.playerOfTheMatch) descParts.push(`Player of the Match: ${match.playerOfTheMatch}`);
    if (match.summary) descParts.push(`Notes: ${match.summary}`);
    if (match.youtubeUrl) descParts.push(`Highlights: ${match.youtubeUrl}`);
    descParts.push('Match Center: https://toastyfc.com');
    descParts.push(`Match ID: ${match.id}`);

    lines.push('BEGIN:VEVENT');
    lines.push(`UID:toastyfc-match-${match.id}@toastyfc.com`);
    lines.push(`DTSTAMP:${dtstamp}`);

    if (parsedTime) {
      const startLocal = `${ymd.year}${pad2(ymd.month)}${pad2(ymd.day)}T${pad2(parsedTime.hour)}${pad2(parsedTime.minute)}00`;
      const end = addMinutesLocal(ymd, parsedTime, 60);
      const endLocal = `${end.ymd.year}${pad2(end.ymd.month)}${pad2(end.ymd.day)}T${pad2(end.hour)}${pad2(end.minute)}00`;
      lines.push(`DTSTART;TZID=${CALENDAR_TIMEZONE}:${startLocal}`);
      lines.push(`DTEND;TZID=${CALENDAR_TIMEZONE}:${endLocal}`);
    } else {
      const startDate = `${ymd.year}${pad2(ymd.month)}${pad2(ymd.day)}`;
      const next = addDaysYmd(ymd, 1);
      const endDate = `${next.year}${pad2(next.month)}${pad2(next.day)}`;
      lines.push(`DTSTART;VALUE=DATE:${startDate}`);
      lines.push(`DTEND;VALUE=DATE:${endDate}`);
    }

    lines.push(foldIcsLine(`SUMMARY:${escapeIcsText(title)}`));
    if (location) {
      lines.push(foldIcsLine(`LOCATION:${escapeIcsText(location)}`));
    }
    lines.push(foldIcsLine(`DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`));
    lines.push('URL:https://toastyfc.com');
    lines.push('STATUS:CONFIRMED');
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

function writeIcsFromDataset(dataset) {
  const icsContent = buildIcsFeed(dataset.matches || [], dataset.generatedAt || new Date().toISOString());
  const eventCount = (icsContent.match(/^BEGIN:VEVENT$/gm) || []).length;
  fs.mkdirSync(path.dirname(ICS_OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(ICS_OUTPUT_PATH, icsContent, 'utf8');
  console.log(`Wrote ${ICS_OUTPUT_PATH} (${eventCount} scheduled/completed events).`);
}

async function main() {
  const saJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const useCli = process.env.USE_GSHEETS_CLI === '1';
  const skipIfNoCreds = process.env.SKIP_IF_NO_CREDS === '1';

  let rawTabs;
  if (saJson && saJson.trim() !== '') {
    console.log('Syncing Toasty FC Database via Google Service Account API...');
    rawTabs = await fetchTabsViaServiceAccount(saJson);
  } else if (useCli) {
    console.log('Syncing Toasty FC Database via local gsheets CLI...');
    rawTabs = fetchTabsViaGsheetsCli();
  } else if (skipIfNoCreds && fs.existsSync(OUTPUT_PATH)) {
    console.log(
      'GOOGLE_SERVICE_ACCOUNT_JSON not configured yet; using committed public/data/toasty-data.json snapshot.'
    );
    const existing = JSON.parse(fs.readFileSync(OUTPUT_PATH, 'utf8'));
    writeIcsFromDataset(existing);
    return;
  } else {
    throw new Error(
      'Missing credentials: set GOOGLE_SERVICE_ACCOUNT_JSON (for CI/private sheet) or USE_GSHEETS_CLI=1 (local).'
    );
  }

  const { dataset, warnings, errors } = buildPublicDataset(rawTabs);

  if (errors.length > 0) {
    for (const e of errors) console.error('ERROR:', e);
    process.exit(1);
  }

  // Final privacy assertion: ensure forbidden private keys never appear in serialized JSON
  const serialized = JSON.stringify(dataset, null, 2);
  for (const forbidden of FORBIDDEN_PUBLIC_KEYS) {
    if (serialized.includes(forbidden)) {
      throw new Error(`Privacy check failed: forbidden key ${forbidden} found in public output!`);
    }
  }

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, serialized + '\n', 'utf8');
  writeIcsFromDataset(dataset);

  console.log(
    `Wrote ${OUTPUT_PATH}:\n` +
      `  players=${dataset.players.length}, seasons=${dataset.seasons.length}, roster=${dataset.roster.length},\n` +
      `  matches=${dataset.matches.length}, matchStats=${dataset.playerMatchStats.length}, matchEvents=${dataset.matchEvents.length},\n` +
      `  news=${dataset.news.length}, gallery=${dataset.gallery.length}`
  );
  if (warnings.length > 0) {
    console.log(`\nValidation warnings (${warnings.length}):`);
    for (const w of warnings) console.log('  -', w);
  }
}

main().catch((err) => {
  console.error('Sync failed:', err);
  process.exit(1);
});
