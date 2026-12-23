/**
 * Toasty FC - Google Sheets Automation Hub
 *
 * Menu Actions ("Toasty FC"):
 *   1. Full Sync (BG Futsal + Calendar + Publish)
 *   2. Sync Matches from BG Futsal (additive, never overwrites non-BG-Futsal games)
 *   3. Sync Matches to Google Calendar (all leagues/tournaments, adds [X-Y W/L/D] when complete)
 *   4. Publish to Website (ToastyFC.com + universal Apple/Outlook/Google schedule.ics)
 *   5. Log Match Attendance... (checkbox popup to append MatchStats rows)
 *   6. Manage Season Payments... (private Roster dues tracker + group chat reminder copy)
 *   7. Get NAS Folder Name (Selected Match)
 *   8. Setup helpers: Add Private Payment & Sync Columns, Enable/Disable 30-min Auto-Sync
 *
 * One-time setup:
 *   1. Open "Toasty FC Database" -> Extensions -> Apps Script.
 *   2. Paste this file into Code.gs and click Save.
 *   3. Project Settings -> Script Properties:
 *        - GITHUB_PAT: fine-grained GitHub token (Actions: Read & Write on AustnG/ToastyFC)
 *        - TOASTY_CALENDAR_ID (optional): defaults to your existing Toasty FC Google Calendar
 *        - BGFUTSAL_SYNC_FROM_DATE (optional): defaults to "2026-10-01" (active season onward)
 *        - CALENDAR_SYNC_FROM_DATE (optional): defaults to "2026-10-01" (active season onward)
 *        - BGFUTSAL_PUBLISHED_BASE (optional): defaults to published BGFutsal sheet endpoint
 *   4. Reload Google Sheets and use the "Toasty FC" menu.
 */

const GITHUB_OWNER = 'AustnG';
const GITHUB_REPO = 'ToastyFC';
const WORKFLOW_FILE = 'deploy.yml';
const TARGET_BRANCH = 'main';

const DEFAULT_BGFUTSAL_PUBLISHED_BASE =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vTsCEKgTCuWzARJo4Qep3Cxxpzhz_hhnK6VNTmM7IkR2eukXjlufkkF_Np7lPofOl_Q6oIZCVXmY2if/pub';
const BGFUTSAL_GIDS = {
  Matches: '0',
  Seasons: '1017102117',
  Teams: '898919565',
};

const DEFAULT_TOASTY_CALENDAR_ID =
  'd8625b6ae82fe750e15154d20b52767fc9cf840dd528236cfa888072a7f0d62c@group.calendar.google.com';
const DEFAULT_BGFUTSAL_SYNC_FROM_DATE = '2026-10-01';
const DEFAULT_CALENDAR_SYNC_FROM_DATE = '2026-10-01';
const DEFAULT_BGFUTSAL_LOCATION = 'F.O. Moxley Community Center';
const CLUB_TIMEZONE = 'America/Chicago';

const PRIVATE_ROSTER_PAYMENT_HEADERS = [
  'feeDue',
  'feePaid',
  'paidDate',
  'paymentMethod',
  'paymentNotes',
];
const INTERNAL_MATCH_SYNC_HEADERS = ['bgFutsalMatchId', 'calendarEventId'];

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Toasty FC')
    .addItem('Full Sync (BG Futsal + Calendar + Publish)', 'runFullSyncInteractive')
    .addSeparator()
    .addItem('Sync Matches from BG Futsal', 'syncFromBGFutsalInteractive')
    .addItem('Sync Matches to Google Calendar', 'syncMatchesToCalendarInteractive')
    .addItem('Publish to Website (ToastyFC.com)', 'publishToWebsite')
    .addSeparator()
    .addItem('Log Match Attendance...', 'openAttendanceDialog')
    .addItem('Manage Season Payments...', 'openPaymentsDialog')
    .addItem('Get NAS Folder Name (Selected Match)', 'showNasFolderName')
    .addSeparator()
    .addItem('Setup: Add Private Payment & Sync Columns', 'setupDatabaseColumnsInteractive')
    .addItem('Setup: Enable Auto-Sync (Every 30 min)', 'enableAutoSyncTrigger')
    .addItem('Setup: Disable Auto-Sync', 'disableAutoSyncTrigger')
    .addToUi();
}

/* ============================================================================
 * 1. FULL SYNC & AUTO-SYNC TRIGGER
 * ============================================================================ */

function runFullSyncInteractive() {
  const ui = SpreadsheetApp.getUi();
  try {
    const bgRes = syncFromBGFutsalCore();
    const calRes = syncMatchesToCalendarCore();
    const pubRes = publishToWebsiteCore(true);

    const lines = [
      'BG Futsal Sync: ' +
        bgRes.added +
        ' added, ' +
        bgRes.updated +
        ' updated, ' +
        bgRes.skipped +
        ' unchanged.',
      'Google Calendar Sync: ' +
        calRes.created +
        ' created, ' +
        calRes.updated +
        ' updated, ' +
        calRes.linked +
        ' linked, ' +
        calRes.unchanged +
        ' unchanged.',
      'Website & .ics Feed: ' + pubRes.message,
    ];
    if (bgRes.seasonsCreated.length > 0) {
      lines.push('New Seasons Created: ' + bgRes.seasonsCreated.join(', '));
    }

    ui.alert('Toasty FC Full Sync Complete', lines.join('\n'), ui.ButtonSet.OK);
  } catch (err) {
    ui.alert('Full Sync Failed', String(err && err.message ? err.message : err), ui.ButtonSet.OK);
  }
}

/**
 * Background time-driven trigger entry point (every 30 minutes).
 * Syncs BG Futsal -> Sheets -> Google Calendar, and triggers a website/.ics rebuild
 * only when BG Futsal added or updated match data.
 */
function runAutoSync() {
  const bgRes = syncFromBGFutsalCore();
  const calRes = syncMatchesToCalendarCore();

  if (bgRes.added > 0 || bgRes.updated > 0 || calRes.created > 0 || calRes.updated > 0) {
    Logger.log(
      'Toasty FC Auto-Sync changes detected: BG(' +
        bgRes.added +
        ' added, ' +
        bgRes.updated +
        ' updated), Cal(' +
        calRes.created +
        ' created, ' +
        calRes.updated +
        ' updated)'
    );
  }

  if (bgRes.added > 0 || bgRes.updated > 0) {
    const pubRes = publishToWebsiteCore(true);
    Logger.log('Auto-Publish result: ' + pubRes.message);
  }
}

function enableAutoSyncTrigger() {
  const ui = SpreadsheetApp.getUi();
  const triggers = ScriptApp.getProjectTriggers();
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'runAutoSync') {
      ScriptApp.deleteTrigger(triggers[i]);
    }
  }
  ScriptApp.newTrigger('runAutoSync').timeBased().everyMinutes(30).create();
  ui.alert(
    'Auto-Sync Enabled',
    'Toasty FC will now check BG Futsal every 30 minutes:\n' +
      '1. Import new Toasty FC games, times, scores, and opponent colors\n' +
      '2. Update your Toasty FC Google Calendar (including [X-Y W/L/D] scores)\n' +
      '3. Rebuild ToastyFC.com and schedule.ics whenever match data changes',
    ui.ButtonSet.OK
  );
}

function disableAutoSyncTrigger() {
  const ui = SpreadsheetApp.getUi();
  const triggers = ScriptApp.getProjectTriggers();
  let removed = 0;
  for (let i = 0; i < triggers.length; i++) {
    if (triggers[i].getHandlerFunction() === 'runAutoSync') {
      ScriptApp.deleteTrigger(triggers[i]);
      removed++;
    }
  }
  ui.alert(
    'Auto-Sync Disabled',
    removed > 0
      ? 'Removed ' + removed + ' scheduled Auto-Sync trigger(s).'
      : 'No scheduled Auto-Sync trigger was active.',
    ui.ButtonSet.OK
  );
}

/* ============================================================================
 * 2. BG FUTSAL -> TOASTY FC DATABASE SYNC (NON-DESTRUCTIVE)
 * ============================================================================ */

function syncFromBGFutsalInteractive() {
  const ui = SpreadsheetApp.getUi();
  try {
    const res = syncFromBGFutsalCore();
    const lines = [
      'Matches added: ' + res.added,
      'Matches updated: ' + res.updated,
      'Matches unchanged: ' + res.skipped,
      'Non-BG-Futsal matches untouched.',
    ];
    if (res.seasonsCreated.length > 0) {
      lines.push('New Seasons created: ' + res.seasonsCreated.join(', '));
    }
    ui.alert('BG Futsal Sync Complete', lines.join('\n'), ui.ButtonSet.OK);
  } catch (err) {
    ui.alert('BG Futsal Sync Failed', String(err && err.message ? err.message : err), ui.ButtonSet.OK);
  }
}

function syncFromBGFutsalCore() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const matchesSheet = ss.getSheetByName('Matches');
  const seasonsSheet = ss.getSheetByName('Seasons');
  if (!matchesSheet || !seasonsSheet) {
    throw new Error('Missing "Matches" or "Seasons" sheet in Toasty FC Database.');
  }

  ensureHeaders(matchesSheet, INTERNAL_MATCH_SYNC_HEADERS);

  const props = PropertiesService.getScriptProperties();
  const base = (props.getProperty('BGFUTSAL_PUBLISHED_BASE') || DEFAULT_BGFUTSAL_PUBLISHED_BASE).replace(
    /\/+$/,
    ''
  );
  const syncFromDate =
    normalizeDateStr(props.getProperty('BGFUTSAL_SYNC_FROM_DATE')) ||
    DEFAULT_BGFUTSAL_SYNC_FROM_DATE;

  const bgSeasons = fetchPublishedCsvObjects(base, BGFUTSAL_GIDS.Seasons);
  const bgTeams = fetchPublishedCsvObjects(base, BGFUTSAL_GIDS.Teams);
  const bgMatches = fetchPublishedCsvObjects(base, BGFUTSAL_GIDS.Matches);

  // Build BG Futsal season metadata lookup
  const bgSeasonById = {};
  for (let i = 0; i < bgSeasons.length; i++) {
    const s = bgSeasons[i];
    const sid = cleanStr(s.season_id);
    if (sid) bgSeasonById[sid] = s;
  }

  // Build opponent color lookup: exact (season_id + team) and fallback latest color by team
  const teamColorBySeason = {};
  const teamColorFallback = {};
  for (let i = 0; i < bgTeams.length; i++) {
    const t = bgTeams[i];
    const nameKey = normalizeKey(t.team_name);
    const color = cleanStr(t.color);
    const sid = cleanStr(t.season_id);
    if (!nameKey || !color) continue;
    if (sid) teamColorBySeason[sid + '::' + nameKey] = color;
    teamColorFallback[nameKey] = color;
  }

  // Load Toasty FC Seasons map
  const seasonHeaders = getHeaderIndexMap(seasonsSheet);
  const seasonValues = seasonsSheet.getDataRange().getDisplayValues();
  const toastySeasons = [];
  let maxSeasonNum = 0;
  for (let r = 1; r < seasonValues.length; r++) {
    const row = seasonValues[r];
    const id = cleanStr(row[seasonHeaders.id - 1]);
    const name = cleanStr(row[seasonHeaders.name - 1]);
    if (!id) continue;
    const m = id.match(/^s(\d+)$/i);
    if (m) maxSeasonNum = Math.max(maxSeasonNum, Number(m[1]));
    toastySeasons.push({ rowNum: r + 1, id: id, name: name });
  }

  const seasonsCreated = [];
  function resolveOrCreateToastySeason(bgSeasonId, bgDivisionId) {
    const bgS = bgSeasonById[bgSeasonId];
    const bgName = cleanStr(bgS && bgS.name ? bgS.name : bgSeasonId);
    const bgNameLower = bgName.toLowerCase();

    for (let i = 0; i < toastySeasons.length; i++) {
      const tsNameLower = toastySeasons[i].name.toLowerCase();
      if (tsNameLower.indexOf('bg futsal') !== -1 && tsNameLower.indexOf(bgNameLower) !== -1) {
        return toastySeasons[i];
      }
    }

    // Create new BG Futsal season row safely
    maxSeasonNum += 1;
    const newId = 's' + maxSeasonNum;
    const newName = bgName + ' - BG Futsal';
    const startDate = normalizeDateStr(bgS ? bgS.start_date : '');
    const endDate = normalizeDateStr(bgS ? bgS.end_date : '');
    const division = inferDivisionFromId(bgDivisionId);

    const newRowNum = findLastNonEmptyRowInCol(seasonsSheet, seasonHeaders.id) + 1;
    const numCols = seasonsSheet.getLastColumn();
    const rowOut = new Array(numCols).fill('');
    rowOut[seasonHeaders.id - 1] = newId;
    rowOut[seasonHeaders.name - 1] = newName;
    if (seasonHeaders.startDate && startDate) rowOut[seasonHeaders.startDate - 1] = startDate;
    if (seasonHeaders.endDate && endDate) rowOut[seasonHeaders.endDate - 1] = endDate;
    if (seasonHeaders.division && division) rowOut[seasonHeaders.division - 1] = division;
    seasonsSheet.getRange(newRowNum, 1, 1, numCols).setValues([rowOut]);

    const created = { rowNum: newRowNum, id: newId, name: newName };
    toastySeasons.push(created);
    seasonsCreated.push(newName + ' (' + newId + ')');
    return created;
  }

  // Load existing Toasty FC Matches
  const matchHeaders = getHeaderIndexMap(matchesSheet);
  const matchRows = matchesSheet.getDataRange().getDisplayValues();
  const byBgId = {};
  const byDateAndOpponent = {};
  const byBgDate = {};
  const byUndatedSeasonAndOpponent = {};
  let maxMatchNum = 0;

  for (let r = 1; r < matchRows.length; r++) {
    const row = matchRows[r];
    const id = cleanStr(row[matchHeaders.id - 1]);
    if (!id) continue;
    const mNum = id.match(/^m(\d+)$/i);
    if (mNum) maxMatchNum = Math.max(maxMatchNum, Number(mNum[1]));

    const rec = {
      rowNum: r + 1,
      id: id,
      seasonId: cleanStr(row[matchHeaders.seasonId - 1]),
      seasonName: cleanStr(row[matchHeaders.seasonName - 1]),
      date: normalizeDateStr(row[matchHeaders.date - 1]),
      time: cleanStr(row[matchHeaders.time - 1]),
      opponent: cleanStr(row[matchHeaders.opponent - 1]),
      opponentColor: cleanStr(row[matchHeaders.opponentColor - 1]),
      type: cleanStr(row[matchHeaders.type - 1]),
      location: cleanStr(row[matchHeaders.location - 1]),
      toastyScore: cleanStr(row[matchHeaders.toastyScore - 1]),
      opponentScore: cleanStr(row[matchHeaders.opponentScore - 1]),
      statsStatus: matchHeaders.statsStatus ? cleanStr(row[matchHeaders.statsStatus - 1]) : '',
      bgFutsalMatchId: matchHeaders.bgFutsalMatchId
        ? cleanStr(row[matchHeaders.bgFutsalMatchId - 1])
        : '',
    };

    if (rec.bgFutsalMatchId) {
      byBgId[rec.bgFutsalMatchId] = rec;
    }

    // Only allow fallback matching against BG Futsal rows so non-BG-Futsal matches are never touched
    const isBgSeason = rec.seasonName.toLowerCase().indexOf('bg futsal') !== -1;
    if (isBgSeason && rec.opponent) {
      if (rec.date) {
        byDateAndOpponent[rec.date + '::' + normalizeKey(rec.opponent)] = rec;
        if (!byBgDate[rec.date]) byBgDate[rec.date] = [];
        byBgDate[rec.date].push(rec);
      } else if (rec.seasonId) {
        byUndatedSeasonAndOpponent[rec.seasonId + '::' + normalizeKey(rec.opponent)] = rec;
      }
    }
  }

  let added = 0;
  let updated = 0;
  let skipped = 0;

  for (let i = 0; i < bgMatches.length; i++) {
    const bm = bgMatches[i];
    const homeTeam = cleanStr(bm.home_team);
    const awayTeam = cleanStr(bm.away_team);
    const isHome = isToastyTeamName(homeTeam);
    const isAway = isToastyTeamName(awayTeam);
    if (!isHome && !isAway) continue;

    const bgMatchId = cleanStr(bm.match_id);
    const bgDate = normalizeDateStr(bm.date);
    if (!bgDate || bgDate < syncFromDate) continue;

    const opponent = isHome ? awayTeam : homeTeam;
    const bgTime = normalizeTime24(bm.time);
    const bgStatus = cleanStr(bm.status).toLowerCase();
    const bgForfeit = cleanStr(bm.forfeit).toLowerCase();
    const matchType = mapBGFutsalMatchType(bm.stage, bm.round);
    const bgSeasonId = cleanStr(bm.season_id);
    const opponentKey = normalizeKey(opponent);
    const opponentColor =
      teamColorBySeason[bgSeasonId + '::' + opponentKey] || teamColorFallback[opponentKey] || '';

    // Determine scores if final
    const homeScoreRaw = cleanStr(bm.home_score);
    const awayScoreRaw = cleanStr(bm.away_score);
    const hasNumericScores =
      homeScoreRaw !== '' &&
      awayScoreRaw !== '' &&
      !isNaN(Number(homeScoreRaw)) &&
      !isNaN(Number(awayScoreRaw));
    const isFinal = bgStatus === 'final' && hasNumericScores;
    const isForfeit = bgForfeit === 'home' || bgForfeit === 'away';
    const newToastyScore = isFinal ? String(Number(isHome ? homeScoreRaw : awayScoreRaw)) : '';
    const newOppScore = isFinal ? String(Number(isHome ? awayScoreRaw : homeScoreRaw)) : '';

    // Resolve season in Toasty FC Database
    const toastySeason = resolveOrCreateToastySeason(bgSeasonId, bm.division_id);

    // Find existing linked row (bgFutsalMatchId -> date+opponent -> undated season+opponent -> single BG match on date)
    let existing = bgMatchId ? byBgId[bgMatchId] : null;
    if (!existing) {
      existing = byDateAndOpponent[bgDate + '::' + opponentKey] || null;
    }
    if (!existing) {
      existing = byUndatedSeasonAndOpponent[toastySeason.id + '::' + opponentKey] || null;
    }
    if (!existing && byBgDate[bgDate] && byBgDate[bgDate].length === 1) {
      existing = byBgDate[bgDate][0];
    }

    if (existing) {
      let rowChanged = false;
      const rNum = existing.rowNum;

      if (bgMatchId && matchHeaders.bgFutsalMatchId && existing.bgFutsalMatchId !== bgMatchId) {
        matchesSheet.getRange(rNum, matchHeaders.bgFutsalMatchId).setValue(bgMatchId);
        existing.bgFutsalMatchId = bgMatchId;
        byBgId[bgMatchId] = existing;
        rowChanged = true;
      }

      if (bgDate && existing.date !== bgDate) {
        matchesSheet.getRange(rNum, matchHeaders.date).setValue(bgDate);
        existing.date = bgDate;
        rowChanged = true;
      }

      if (bgTime && normalizeTime24(existing.time) !== bgTime) {
        matchesSheet.getRange(rNum, matchHeaders.time).setValue(bgTime);
        existing.time = bgTime;
        rowChanged = true;
      }

      if (opponentColor && !existing.opponentColor) {
        matchesSheet.getRange(rNum, matchHeaders.opponentColor).setValue(opponentColor);
        existing.opponentColor = opponentColor;
        rowChanged = true;
      }

      if (matchType && existing.type !== matchType) {
        matchesSheet.getRange(rNum, matchHeaders.type).setValue(matchType);
        existing.type = matchType;
        rowChanged = true;
      }

      if (isFinal) {
        if (existing.toastyScore !== newToastyScore) {
          matchesSheet.getRange(rNum, matchHeaders.toastyScore).setValue(Number(newToastyScore));
          existing.toastyScore = newToastyScore;
          rowChanged = true;
        }
        if (existing.opponentScore !== newOppScore) {
          matchesSheet.getRange(rNum, matchHeaders.opponentScore).setValue(Number(newOppScore));
          existing.opponentScore = newOppScore;
          rowChanged = true;
        }
        // Only upgrade statsStatus from blank or Scheduled; never overwrite Full Stats or Video Only
        if (matchHeaders.statsStatus) {
          const curStatus = existing.statsStatus;
          const desiredStatus = isForfeit ? 'Forfeit' : 'Result Only';
          if (curStatus === '' || curStatus === 'Scheduled') {
            matchesSheet.getRange(rNum, matchHeaders.statsStatus).setValue(desiredStatus);
            existing.statsStatus = desiredStatus;
            rowChanged = true;
          }
        }
      }

      if (rowChanged) {
        updated++;
      } else {
        skipped++;
      }
    } else {
      // Append new row safely without disturbing Col C ARRAYFORMULA (leave seasonName blank!)
      maxMatchNum += 1;
      const newMatchId = 'm' + maxMatchNum;
      const newRowNum = findLastNonEmptyRowInCol(matchesSheet, matchHeaders.id) + 1;

      // Write specific columns instead of overwriting Col C (seasonName ARRAYFORMULA)
      setCellIfCol(matchesSheet, newRowNum, matchHeaders.id, newMatchId);
      setCellIfCol(matchesSheet, newRowNum, matchHeaders.seasonId, toastySeason.id);
      setCellIfCol(matchesSheet, newRowNum, matchHeaders.date, bgDate);
      if (bgTime) setCellIfCol(matchesSheet, newRowNum, matchHeaders.time, bgTime);
      setCellIfCol(matchesSheet, newRowNum, matchHeaders.opponent, opponent);
      if (opponentColor) setCellIfCol(matchesSheet, newRowNum, matchHeaders.opponentColor, opponentColor);
      setCellIfCol(matchesSheet, newRowNum, matchHeaders.type, matchType);
      if (matchHeaders.status) {
        const scoreColLetter = columnToLetter(matchHeaders.toastyScore);
        matchesSheet
          .getRange(newRowNum, matchHeaders.status)
          .setFormula('=IF(' + scoreColLetter + newRowNum + '="","Upcoming","Completed")');
      }
      setCellIfCol(matchesSheet, newRowNum, matchHeaders.location, DEFAULT_BGFUTSAL_LOCATION);

      if (isFinal) {
        setCellIfCol(matchesSheet, newRowNum, matchHeaders.toastyScore, Number(newToastyScore));
        setCellIfCol(matchesSheet, newRowNum, matchHeaders.opponentScore, Number(newOppScore));
        setCellIfCol(
          matchesSheet,
          newRowNum,
          matchHeaders.statsStatus,
          isForfeit ? 'Forfeit' : 'Result Only'
        );
      } else {
        setCellIfCol(matchesSheet, newRowNum, matchHeaders.statsStatus, 'Scheduled');
      }

      if (bgMatchId) {
        setCellIfCol(matchesSheet, newRowNum, matchHeaders.bgFutsalMatchId, bgMatchId);
      }

      const addedRec = {
        rowNum: newRowNum,
        id: newMatchId,
        seasonId: toastySeason.id,
        seasonName: toastySeason.name,
        date: bgDate,
        time: bgTime,
        opponent: opponent,
        opponentColor: opponentColor,
        type: matchType,
        toastyScore: newToastyScore,
        opponentScore: newOppScore,
        statsStatus: isFinal ? (isForfeit ? 'Forfeit' : 'Result Only') : 'Scheduled',
        bgFutsalMatchId: bgMatchId,
      };
      if (bgMatchId) byBgId[bgMatchId] = addedRec;
      byDateAndOpponent[bgDate + '::' + opponentKey] = addedRec;
      added++;
    }
  }

  return {
    added: added,
    updated: updated,
    skipped: skipped,
    seasonsCreated: seasonsCreated,
  };
}

/* ============================================================================
 * 3. TOASTY FC DATABASE -> GOOGLE CALENDAR SYNC (ALL LEAGUES & TOURNAMENTS)
 * ============================================================================ */

function syncMatchesToCalendarInteractive() {
  const ui = SpreadsheetApp.getUi();
  try {
    const res = syncMatchesToCalendarCore();
    ui.alert(
      'Google Calendar Sync Complete',
      'Calendar: ' +
        res.calendarName +
        '\n\nCreated: ' +
        res.created +
        '\nUpdated: ' +
        res.updated +
        '\nLinked to existing events: ' +
        res.linked +
        '\nUnchanged: ' +
        res.unchanged,
      ui.ButtonSet.OK
    );
  } catch (err) {
    ui.alert(
      'Google Calendar Sync Failed',
      String(err && err.message ? err.message : err),
      ui.ButtonSet.OK
    );
  }
}

function syncMatchesToCalendarCore() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const matchesSheet = ss.getSheetByName('Matches');
  if (!matchesSheet) throw new Error('Missing "Matches" sheet.');

  ensureHeaders(matchesSheet, INTERNAL_MATCH_SYNC_HEADERS);

  const props = PropertiesService.getScriptProperties();
  const calId = cleanStr(props.getProperty('TOASTY_CALENDAR_ID')) || DEFAULT_TOASTY_CALENDAR_ID;
  const fromDate =
    normalizeDateStr(props.getProperty('CALENDAR_SYNC_FROM_DATE')) ||
    DEFAULT_CALENDAR_SYNC_FROM_DATE;

  const calendar = CalendarApp.getCalendarById(calId);
  if (!calendar) {
    throw new Error(
      'Could not open Google Calendar ID: ' +
        calId +
        '. Check TOASTY_CALENDAR_ID in Apps Script Project Settings -> Script Properties.'
    );
  }

  const h = getHeaderIndexMap(matchesSheet);
  const rows = matchesSheet.getDataRange().getDisplayValues();

  let created = 0;
  let updated = 0;
  let linked = 0;
  let unchanged = 0;

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const rowNum = r + 1;
    const matchId = cleanStr(row[h.id - 1]);
    const dateStr = normalizeDateStr(row[h.date - 1]);
    if (!matchId || !dateStr || dateStr < fromDate) continue;

    const ymd = parseYmdParts(dateStr);
    if (!ymd) continue;

    const timeStr = cleanStr(row[h.time - 1]);
    const parsedTime = parseTimeParts(timeStr);
    const opponent = cleanStr(row[h.opponent - 1]) || 'TBD';
    const opponentColor = h.opponentColor ? cleanStr(row[h.opponentColor - 1]) : '';
    const seasonName = h.seasonName ? cleanStr(row[h.seasonName - 1]) : '';
    const matchType = h.type ? cleanStr(row[h.type - 1]) : 'Season';
    const status = h.status ? cleanStr(row[h.status - 1]) : '';
    const locationRaw = h.location ? cleanStr(row[h.location - 1]) : '';
    const toastyScore = h.toastyScore ? cleanStr(row[h.toastyScore - 1]) : '';
    const opponentScore = h.opponentScore ? cleanStr(row[h.opponentScore - 1]) : '';
    const summary = h.summary ? cleanStr(row[h.summary - 1]) : '';
    const notes = h.notes ? cleanStr(row[h.notes - 1]) : '';
    const potm = h.playerOfTheMatch ? cleanStr(row[h.playerOfTheMatch - 1]) : '';
    const youtubeUrl = h.youtubeUrl ? cleanStr(row[h.youtubeUrl - 1]) : '';
    const statsStatus = h.statsStatus ? cleanStr(row[h.statsStatus - 1]) : '';
    const storedEventId = h.calendarEventId ? cleanStr(row[h.calendarEventId - 1]) : '';

    const title = buildCalendarTitle({
      opponent: opponent,
      type: matchType,
      status: status,
      toastyScore: toastyScore,
      opponentScore: opponentScore,
      statsStatus: statsStatus,
      summary: summary,
      notes: notes,
      hasTime: Boolean(parsedTime),
    });

    const location = expandVenueLocation(locationRaw);
    const descParts = [];
    if (seasonName) descParts.push('Season: ' + seasonName);
    if (matchType) descParts.push('Type: ' + matchType);
    if (opponentColor) descParts.push('Opponent Kit: ' + opponentColor);
    if (potm) descParts.push('Player of the Match: ' + potm);
    if (summary) descParts.push('Notes: ' + summary);
    if (notes && notes !== summary) descParts.push('Extra Notes: ' + notes);
    if (youtubeUrl) descParts.push('Highlights: ' + youtubeUrl);
    descParts.push('Match Center: https://toastyfc.com');
    descParts.push('Match ID: ' + matchId);
    const description = descParts.join('\n');

    // 1. Locate existing event (stored calendarEventId -> same-day Match ID/opponent lookup)
    let event = null;
    let newlyLinked = false;
    if (storedEventId) {
      try {
        event = calendar.getEventById(storedEventId);
      } catch (e) {
        event = null;
      }
    }

    const dayDate = new Date(ymd.year, ymd.month - 1, ymd.day);
    if (!event) {
      const sameDayEvents = calendar.getEventsForDay(dayDate);
      const oppNorm = normalizeKey(opponent);
      const oppTokens = cleanStr(opponent)
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter(function (w) {
          return w.length >= 4 && w !== 'fc' && w !== 'club' && w !== 'team';
        });
      for (let j = 0; j < sameDayEvents.length; j++) {
        const ev = sameDayEvents[j];
        const evDesc = cleanStr(ev.getDescription());
        const evTitleNorm = normalizeKey(ev.getTitle());
        const tokenMatched = oppTokens.some(function (tok) {
          return evTitleNorm.indexOf(tok) !== -1;
        });
        if (
          evDesc.indexOf('Match ID: ' + matchId) !== -1 ||
          (oppNorm && evTitleNorm.indexOf(oppNorm) !== -1) ||
          tokenMatched
        ) {
          event = ev;
          newlyLinked = true;
          break;
        }
      }
    }

    // Desired start/end
    const desiredStart = parsedTime
      ? new Date(ymd.year, ymd.month - 1, ymd.day, parsedTime.hour, parsedTime.minute, 0)
      : new Date(ymd.year, ymd.month - 1, ymd.day);
    const desiredEnd = parsedTime
      ? new Date(desiredStart.getTime() + 60 * 60 * 1000)
      : new Date(ymd.year, ymd.month - 1, ymd.day + 1);

    if (!event) {
      if (parsedTime) {
        event = calendar.createEvent(title, desiredStart, desiredEnd, {
          location: location,
          description: description,
        });
      } else {
        event = calendar.createAllDayEvent(title, desiredStart, {
          location: location,
          description: description,
        });
      }
      setCellIfCol(matchesSheet, rowNum, h.calendarEventId, event.getId());
      created++;
      continue;
    }

    // If an all-day TBD event now has a kickoff time (or vice versa), replace cleanly
    const isCurrentlyAllDay = event.isAllDayEvent();
    const shouldBeAllDay = !parsedTime;
    if (isCurrentlyAllDay !== shouldBeAllDay) {
      event.deleteEvent();
      if (shouldBeAllDay) {
        event = calendar.createAllDayEvent(title, desiredStart, {
          location: location,
          description: description,
        });
      } else {
        event = calendar.createEvent(title, desiredStart, desiredEnd, {
          location: location,
          description: description,
        });
      }
      setCellIfCol(matchesSheet, rowNum, h.calendarEventId, event.getId());
      updated++;
      continue;
    }

    // Update existing event only when fields actually changed
    let evChanged = false;
    if (event.getTitle() !== title) {
      event.setTitle(title);
      evChanged = true;
    }
    if (!shouldBeAllDay) {
      const curStart = event.getStartTime().getTime();
      const curEnd = event.getEndTime().getTime();
      if (curStart !== desiredStart.getTime() || curEnd !== desiredEnd.getTime()) {
        event.setTime(desiredStart, desiredEnd);
        evChanged = true;
      }
    }
    if (location && event.getLocation() !== location) {
      event.setLocation(location);
      evChanged = true;
    }
    if (event.getDescription() !== description) {
      event.setDescription(description);
      evChanged = true;
    }

    if (newlyLinked || storedEventId !== event.getId()) {
      setCellIfCol(matchesSheet, rowNum, h.calendarEventId, event.getId());
      if (newlyLinked) linked++;
    }

    if (evChanged) {
      updated++;
    } else if (!newlyLinked) {
      unchanged++;
    }
  }

  return {
    calendarName: calendar.getName(),
    created: created,
    updated: updated,
    linked: linked,
    unchanged: unchanged,
  };
}

function buildCalendarTitle(m) {
  const opponent = cleanStr(m.opponent) || 'TBD';
  const type = cleanStr(m.type);
  const isSpecialRound =
    type && type.toLowerCase() !== 'season' && type.toLowerCase() !== 'regular';
  const base = isSpecialRound
    ? type + ': Toasty FC vs. ' + opponent
    : 'Toasty FC vs. ' + opponent;

  const hasScore =
    m.toastyScore !== '' &&
    m.opponentScore !== '' &&
    !isNaN(Number(m.toastyScore)) &&
    !isNaN(Number(m.opponentScore));
  const isCompleted = m.status === 'Completed' || hasScore;

  if (isCompleted && hasScore) {
    const ts = Number(m.toastyScore);
    const os = Number(m.opponentScore);
    const outcome = ts > os ? 'W' : ts < os ? 'L' : 'D';
    const isForfeit =
      cleanStr(m.statsStatus).toLowerCase() === 'forfeit' ||
      /forfeit/i.test(cleanStr(m.summary)) ||
      /forfeit/i.test(cleanStr(m.notes));
    const tag = isForfeit ? outcome + '(F)' : outcome;
    return base + ' [' + ts + '-' + os + ' ' + tag + ']';
  }

  return m.hasTime ? base : base + ' (TBD)';
}

function expandVenueLocation(loc) {
  const clean = cleanStr(loc);
  if (!clean) return '';
  if (/^F\.?O\.?\s*Moxley Community Center$/i.test(clean)) {
    return 'F.O. Moxley Community Center, 225 E 3rd Ave, Bowling Green, KY 42101, USA';
  }
  return clean;
}

/* ============================================================================
 * 4. PRIVATE ROSTER PAYMENT COLUMNS & QUICK PAYMENT MANAGER DIALOG
 * ============================================================================ */

function setupDatabaseColumnsInteractive() {
  const ui = SpreadsheetApp.getUi();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rosterSheet = ss.getSheetByName('Roster');
  const matchesSheet = ss.getSheetByName('Matches');
  if (!rosterSheet || !matchesSheet) {
    ui.alert('Missing "Roster" or "Matches" sheet.');
    return;
  }

  const addedRoster = ensureHeaders(rosterSheet, PRIVATE_ROSTER_PAYMENT_HEADERS);
  const addedMatches = ensureHeaders(matchesSheet, INTERNAL_MATCH_SYNC_HEADERS);

  // Add paymentMethod dropdown validation and currency formatting on Roster
  const rHeaders = getHeaderIndexMap(rosterSheet);
  const maxRows = Math.max(rosterSheet.getMaxRows(), 200);
  if (rHeaders.feeDue) {
    rosterSheet.getRange(2, rHeaders.feeDue, maxRows - 1, 1).setNumberFormat('$#,##0.00');
  }
  if (rHeaders.feePaid) {
    rosterSheet.getRange(2, rHeaders.feePaid, maxRows - 1, 1).setNumberFormat('$#,##0.00');
  }
  if (rHeaders.paidDate) {
    rosterSheet.getRange(2, rHeaders.paidDate, maxRows - 1, 1).setNumberFormat('yyyy-mm-dd');
  }
  if (rHeaders.paymentMethod) {
    const rule = SpreadsheetApp.newDataValidation()
      .requireValueInList(['Venmo', 'Zelle', 'Cash', 'PayPal', 'Other'], true)
      .setAllowInvalid(true)
      .build();
    rosterSheet.getRange(2, rHeaders.paymentMethod, maxRows - 1, 1).setDataValidation(rule);
  }

  const msg = [
    'Roster private payment columns: ' +
      (addedRoster.length ? 'Added ' + addedRoster.join(', ') : 'Already present'),
    'Matches sync columns: ' +
      (addedMatches.length ? 'Added ' + addedMatches.join(', ') : 'Already present'),
    '',
    'All payment and sync columns are strictly stripped during website builds and never published publicly.',
  ].join('\n');

  ui.alert('Database Columns Ready', msg, ui.ButtonSet.OK);
}

function openPaymentsDialog() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rosterSheet = ss.getSheetByName('Roster');
  const seasonsSheet = ss.getSheetByName('Seasons');
  if (!rosterSheet || !seasonsSheet) {
    SpreadsheetApp.getUi().alert('Missing "Roster" or "Seasons" sheet.');
    return;
  }

  ensureHeaders(rosterSheet, PRIVATE_ROSTER_PAYMENT_HEADERS);

  const sH = getHeaderIndexMap(seasonsSheet);
  const sRows = seasonsSheet.getDataRange().getDisplayValues();
  const seasons = [];
  for (let i = sRows.length - 1; i >= 1; i--) {
    const r = sRows[i];
    const id = cleanStr(r[sH.id - 1]);
    if (!id) continue;
    seasons.push({
      id: id,
      name: cleanStr(r[sH.name - 1]) || id,
      perPlayerFee: parseMoney(sH.perPlayerFee ? r[sH.perPlayerFee - 1] : ''),
      teamFee: parseMoney(sH.teamFee ? r[sH.teamFee - 1] : ''),
      amountPaid: parseMoney(sH.amountPaid ? r[sH.amountPaid - 1] : ''),
    });
  }

  const rH = getHeaderIndexMap(rosterSheet);
  const rRows = rosterSheet.getDataRange().getDisplayValues();
  const rosterBySeason = {};
  for (let i = 1; i < rRows.length; i++) {
    const r = rRows[i];
    const id = cleanStr(r[rH.id - 1]);
    const seasonId = cleanStr(r[rH.seasonId - 1]);
    const playerId = cleanStr(r[rH.playerId - 1]);
    if (!id || !seasonId || !playerId) continue;
    if (!rosterBySeason[seasonId]) rosterBySeason[seasonId] = [];
    rosterBySeason[seasonId].push({
      rowNum: i + 1,
      rosterId: id,
      playerName: cleanStr(r[rH.playerName - 1]) || playerId,
      number: rH.number ? cleanStr(r[rH.number - 1]) : '',
      feeDue: parseMoney(rH.feeDue ? r[rH.feeDue - 1] : ''),
      feePaid: parseMoney(rH.feePaid ? r[rH.feePaid - 1] : ''),
      paidDate: rH.paidDate ? cleanStr(r[rH.paidDate - 1]) : '',
      paymentMethod: rH.paymentMethod ? cleanStr(r[rH.paymentMethod - 1]) : '',
      paymentNotes: rH.paymentNotes ? cleanStr(r[rH.paymentNotes - 1]) : '',
    });
  }

  const payload = JSON.stringify({
    seasons: seasons,
    rosterBySeason: rosterBySeason,
    today: Utilities.formatDate(new Date(), CLUB_TIMEZONE, 'yyyy-MM-dd'),
  });

  const html = HtmlService.createHtmlOutput(
    '<!DOCTYPE html><html><head><base target="_top"><style>' +
      'body{font-family:Inter,Arial,sans-serif;padding:12px;color:#18181b;font-size:12px;}' +
      'label.hdr{display:block;font-weight:700;margin-bottom:4px;font-size:11px;text-transform:uppercase;color:#52525b;}' +
      'select,input{padding:5px 6px;border:1px solid #d4d4d8;border-radius:5px;font-size:12px;}' +
      'select.season{width:100%;margin-bottom:10px;padding:7px;}' +
      '.summary{display:flex;justify-content:space-between;background:#18181b;color:#fff;padding:8px 12px;border-radius:6px;margin-bottom:10px;font-weight:600;}' +
      '.table-wrap{max-height:290px;overflow-y:auto;border:1px solid #e4e4e7;border-radius:6px;}' +
      'table{width:100%;border-collapse:collapse;}' +
      'th{position:sticky;top:0;background:#f4f4f5;text-align:left;padding:6px;font-size:10px;text-transform:uppercase;color:#52525b;border-bottom:1px solid #e4e4e7;}' +
      'td{padding:5px 6px;border-bottom:1px solid #f4f4f5;vertical-align:middle;}' +
      'input.amt{width:58px;}' +
      'input.dt{width:96px;}' +
      '.paid-btn{padding:4px 7px;border-radius:4px;border:none;background:#e4e4e7;color:#18181b;cursor:pointer;font-size:11px;font-weight:600;}' +
      '.paid-btn.done{background:#059669;color:#fff;}' +
      '.footer{display:flex;justify-content:space-between;align-items:center;margin-top:12px;gap:8px;}' +
      '.btn{padding:8px 12px;border-radius:6px;border:none;cursor:pointer;font-weight:600;font-size:12px;}' +
      '.primary{background:#b91c1c;color:#fff;}' +
      '.secondary{background:#e4e4e7;color:#18181b;}' +
      '#msg{margin-top:6px;font-size:12px;color:#047857;min-height:16px;}' +
      '</style></head><body>' +
      '<label class="hdr">Select Season</label>' +
      '<select id="seasonSelect" class="season"></select>' +
      '<div class="summary"><span id="sumPaid">Collected: $0</span><span id="sumOwed">Remaining: $0</span></div>' +
      '<div class="table-wrap"><table><thead><tr>' +
      '<th>Player</th><th>Due</th><th>Paid</th><th>Method</th><th>Date</th><th>Quick</th>' +
      '</tr></thead><tbody id="tbody"></tbody></table></div>' +
      '<label style="display:flex;align-items:center;gap:6px;margin-top:8px;">' +
      '<input type="checkbox" id="syncSeasonTotal" checked> Update Seasons.amountPaid with collected total</label>' +
      '<div id="msg"></div>' +
      '<div class="footer">' +
      '<button class="btn secondary" onclick="copyUnpaidText()">Copy Unpaid Reminder</button>' +
      '<div><button class="btn secondary" onclick="google.script.host.close()" style="margin-right:6px;">Close</button>' +
      '<button class="btn primary" id="saveBtn" onclick="saveAll()">Save Payments</button></div>' +
      '</div>' +
      '<script>' +
      'const DATA = ' +
      payload +
      ';' +
      'const sel = document.getElementById("seasonSelect");' +
      'const tbody = document.getElementById("tbody");' +
      'DATA.seasons.forEach(s => { const o = document.createElement("option"); o.value = s.id; o.textContent = s.name + " (" + s.id + ")"; sel.appendChild(o); });' +
      'let rowsState = [];' +
      'function render() {' +
      '  const season = DATA.seasons.find(s => s.id === sel.value);' +
      '  const defaultDue = season && season.perPlayerFee ? season.perPlayerFee : 0;' +
      '  rowsState = (DATA.rosterBySeason[sel.value] || []).map(p => ({' +
      '    rowNum: p.rowNum, playerName: p.playerName, number: p.number,' +
      '    feeDue: p.feeDue || defaultDue, feePaid: p.feePaid || 0,' +
      '    paymentMethod: p.paymentMethod || "", paidDate: p.paidDate || ""' +
      '  }));' +
      '  tbody.innerHTML = "";' +
      '  rowsState.forEach((r, idx) => {' +
      '    const tr = document.createElement("tr");' +
      '    const isFull = r.feeDue > 0 && r.feePaid >= r.feeDue;' +
      '    tr.innerHTML = "<td>" + (r.number ? "#" + r.number + " " : "") + r.playerName + "</td>" +' +
      '      "<td><input class=\\"amt\\" type=\\"number\\" step=\\"0.01\\" value=\\"" + (r.feeDue || "") + "\\" onchange=\\"upd(" + idx + ",\'feeDue\',this.value)\\"></td>" +' +
      '      "<td><input class=\\"amt\\" type=\\"number\\" step=\\"0.01\\" value=\\"" + (r.feePaid || "") + "\\" onchange=\\"upd(" + idx + ",\'feePaid\',this.value)\\"></td>" +' +
      '      "<td><select onchange=\\"upd(" + idx + ",\'paymentMethod\',this.value)\\">" +' +
      '        ["","Venmo","Zelle","Cash","PayPal","Other"].map(m => "<option value=\\"" + m + "\\"" + (r.paymentMethod===m?" selected":"") + ">" + (m||"-") + "</option>").join("") +' +
      '      "</select></td>" +' +
      '      "<td><input class=\\"dt\\" type=\\"text\\" placeholder=\\"YYYY-MM-DD\\" value=\\"" + r.paidDate + "\\" onchange=\\"upd(" + idx + ",\'paidDate\',this.value)\\"></td>" +' +
      '      "<td><button class=\\"paid-btn" + (isFull ? " done" : "") + "\\" onclick=\\"markPaid(" + idx + ")\\">" + (isFull ? "Paid" : "Mark Paid") + "</button></td>";' +
      '    tbody.appendChild(tr);' +
      '  });' +
      '  updateSummary();' +
      '}' +
      'function upd(i, k, v) { rowsState[i][k] = (k === "feeDue" || k === "feePaid") ? (Number(v) || 0) : v; updateSummary(); }' +
      'function markPaid(i) {' +
      '  rowsState[i].feePaid = rowsState[i].feeDue || rowsState[i].feePaid;' +
      '  if (!rowsState[i].paymentMethod) rowsState[i].paymentMethod = "Venmo";' +
      '  if (!rowsState[i].paidDate) rowsState[i].paidDate = DATA.today;' +
      '  renderFromState();' +
      '}' +
      'function renderFromState() {' +
      '  const snapshot = rowsState.slice();' +
      '  tbody.innerHTML = "";' +
      '  snapshot.forEach((r, idx) => {' +
      '    const tr = document.createElement("tr");' +
      '    const isFull = r.feeDue > 0 && r.feePaid >= r.feeDue;' +
      '    tr.innerHTML = "<td>" + (r.number ? "#" + r.number + " " : "") + r.playerName + "</td>" +' +
      '      "<td><input class=\\"amt\\" type=\\"number\\" step=\\"0.01\\" value=\\"" + (r.feeDue || "") + "\\" onchange=\\"upd(" + idx + ",\'feeDue\',this.value)\\"></td>" +' +
      '      "<td><input class=\\"amt\\" type=\\"number\\" step=\\"0.01\\" value=\\"" + (r.feePaid || "") + "\\" onchange=\\"upd(" + idx + ",\'feePaid\',this.value)\\"></td>" +' +
      '      "<td><select onchange=\\"upd(" + idx + ",\'paymentMethod\',this.value)\\">" +' +
      '        ["","Venmo","Zelle","Cash","PayPal","Other"].map(m => "<option value=\\"" + m + "\\"" + (r.paymentMethod===m?" selected":"") + ">" + (m||"-") + "</option>").join("") +' +
      '      "</select></td>" +' +
      '      "<td><input class=\\"dt\\" type=\\"text\\" placeholder=\\"YYYY-MM-DD\\" value=\\"" + r.paidDate + "\\" onchange=\\"upd(" + idx + ",\'paidDate\',this.value)\\"></td>" +' +
      '      "<td><button class=\\"paid-btn" + (isFull ? " done" : "") + "\\" onclick=\\"markPaid(" + idx + ")\\">" + (isFull ? "Paid" : "Mark Paid") + "</button></td>";' +
      '    tbody.appendChild(tr);' +
      '  });' +
      '  updateSummary();' +
      '}' +
      'function updateSummary() {' +
      '  let due = 0, paid = 0;' +
      '  rowsState.forEach(r => { due += Number(r.feeDue || 0); paid += Number(r.feePaid || 0); });' +
      '  document.getElementById("sumPaid").textContent = "Collected: $" + paid.toFixed(2);' +
      '  document.getElementById("sumOwed").textContent = "Remaining: $" + Math.max(0, due - paid).toFixed(2);' +
      '}' +
      'function copyUnpaidText() {' +
      '  const season = DATA.seasons.find(s => s.id === sel.value);' +
      '  const unpaid = rowsState.filter(r => (r.feeDue || 0) > (r.feePaid || 0));' +
      '  if (!unpaid.length) { document.getElementById("msg").textContent = "Everyone is paid up for this season!"; return; }' +
      '  const names = unpaid.map(r => r.playerName.split(" ")[0] + " ($" + (r.feeDue - r.feePaid).toFixed(0) + ")").join(", ");' +
      '  const txt = "Quick " + (season ? season.name : "season") + " dues check-in! Still waiting on: " + names + ". Appreciate it boys!";' +
      '  navigator.clipboard.writeText(txt).then(() => { document.getElementById("msg").textContent = "Copied reminder text to clipboard!"; });' +
      '}' +
      'function saveAll() {' +
      '  document.getElementById("saveBtn").disabled = true;' +
      '  const syncTotal = document.getElementById("syncSeasonTotal").checked;' +
      '  google.script.run.withSuccessHandler(res => {' +
      '    document.getElementById("msg").textContent = res;' +
      '    document.getElementById("saveBtn").disabled = false;' +
      '  }).saveSeasonPayments(sel.value, rowsState, syncTotal);' +
      '}' +
      'sel.addEventListener("change", render);' +
      'render();' +
      '</script></body></html>'
  )
    .setWidth(620)
    .setHeight(500);

  SpreadsheetApp.getUi().showModalDialog(html, 'Manage Season Payments (Private)');
}

function saveSeasonPayments(seasonId, rowsState, syncSeasonTotal) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const rosterSheet = ss.getSheetByName('Roster');
  const seasonsSheet = ss.getSheetByName('Seasons');
  if (!rosterSheet) throw new Error('Roster sheet not found.');

  const rH = getHeaderIndexMap(rosterSheet);
  let totalPaid = 0;

  for (let i = 0; i < rowsState.length; i++) {
    const item = rowsState[i];
    const rNum = item.rowNum;
    if (!rNum || rNum < 2) continue;
    const due = Number(item.feeDue || 0);
    const paid = Number(item.feePaid || 0);
    totalPaid += paid;

    setCellIfCol(rosterSheet, rNum, rH.feeDue, due > 0 ? due : '');
    setCellIfCol(rosterSheet, rNum, rH.feePaid, paid > 0 ? paid : '');
    setCellIfCol(rosterSheet, rNum, rH.paymentMethod, cleanStr(item.paymentMethod));
    setCellIfCol(rosterSheet, rNum, rH.paidDate, cleanStr(item.paidDate));
  }

  if (syncSeasonTotal && seasonsSheet) {
    const sH = getHeaderIndexMap(seasonsSheet);
    if (sH.id && sH.amountPaid) {
      const sRows = seasonsSheet.getDataRange().getDisplayValues();
      for (let r = 1; r < sRows.length; r++) {
        if (cleanStr(sRows[r][sH.id - 1]) === seasonId) {
          seasonsSheet.getRange(r + 1, sH.amountPaid).setValue(totalPaid);
          break;
        }
      }
    }
  }

  return 'Saved ' + rowsState.length + ' roster payment records (Total collected: $' + totalPaid.toFixed(2) + ').';
}

/* ============================================================================
 * 5. PUBLISH TO WEBSITE (GITHUB ACTIONS)
 * ============================================================================ */

function publishToWebsite() {
  const ui = SpreadsheetApp.getUi();
  const res = publishToWebsiteCore(false);
  if (res.ok) {
    SpreadsheetApp.getActiveSpreadsheet().toast(res.message, 'Toasty FC Publish', 8);
  } else {
    ui.alert('Publish Failed', res.message, ui.ButtonSet.OK);
  }
}

function publishToWebsiteCore(silent) {
  const pat = PropertiesService.getScriptProperties().getProperty('GITHUB_PAT');
  if (!pat) {
    return {
      ok: false,
      message:
        'Missing GITHUB_PAT script property. Go to Extensions -> Apps Script -> Project Settings -> Script Properties and add GITHUB_PAT (Actions: Read & Write on AustnG/ToastyFC).',
    };
  }

  const url =
    'https://api.github.com/repos/' +
    GITHUB_OWNER +
    '/' +
    GITHUB_REPO +
    '/actions/workflows/' +
    WORKFLOW_FILE +
    '/dispatches';

  const response = UrlFetchApp.fetch(url, {
    method: 'post',
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + pat,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    },
    payload: JSON.stringify({ ref: TARGET_BRANCH }),
    muteHttpExceptions: true,
  });

  const code = response.getResponseCode();
  if (code === 204) {
    return {
      ok: true,
      message: 'Build triggered! ToastyFC.com and schedule.ics will update in ~45-60 seconds.',
    };
  }
  return {
    ok: false,
    message: 'GitHub returned HTTP ' + code + ': ' + response.getContentText(),
  };
}

/* ============================================================================
 * 6. EXISTING MATCHDAY HELPERS (ATTENDANCE DIALOG & NAS FOLDER NAME)
 * ============================================================================ */

function openAttendanceDialog() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const matchesSheet = ss.getSheetByName('Matches');
  const rosterSheet = ss.getSheetByName('Roster');
  const statsSheet = ss.getSheetByName('MatchStats');

  if (!matchesSheet || !rosterSheet || !statsSheet) {
    SpreadsheetApp.getUi().alert('Missing Matches, Roster, or MatchStats sheet.');
    return;
  }

  const matchRows = matchesSheet.getDataRange().getDisplayValues();
  const rosterRows = rosterSheet.getDataRange().getDisplayValues();
  const statRows = statsSheet.getDataRange().getDisplayValues();

  const matches = [];
  for (let i = matchRows.length - 1; i >= 1 && matches.length < 20; i--) {
    const r = matchRows[i];
    if (!r[0]) continue;
    matches.push({
      id: r[0],
      seasonId: r[1],
      seasonName: r[2],
      date: r[3],
      opponent: r[5],
    });
  }

  const rosterBySeason = {};
  for (let i = 1; i < rosterRows.length; i++) {
    const r = rosterRows[i];
    const seasonId = (r[1] || '').trim();
    const playerId = (r[3] || '').trim();
    const playerName = (r[4] || '').trim();
    const number = (r[5] || '').trim();
    if (!seasonId || !playerId) continue;
    if (!rosterBySeason[seasonId]) rosterBySeason[seasonId] = [];
    rosterBySeason[seasonId].push({
      playerId: playerId,
      playerName: playerName || playerId,
      number: number,
    });
  }

  const existingByMatch = {};
  for (let i = 1; i < statRows.length; i++) {
    const mId = (statRows[i][0] || '').trim();
    const pId = (statRows[i][2] || '').trim();
    if (!mId || !pId) continue;
    if (!existingByMatch[mId]) existingByMatch[mId] = {};
    existingByMatch[mId][pId] = true;
  }

  const payloadJson = JSON.stringify({
    matches: matches,
    rosterBySeason: rosterBySeason,
    existingByMatch: existingByMatch,
  });

  const html = HtmlService.createHtmlOutput(
    '<!DOCTYPE html><html><head><base target="_top"><style>' +
      'body{font-family:Inter,Arial,sans-serif;padding:12px;color:#18181b;font-size:13px;}' +
      'label.hdr{display:block;font-weight:700;margin-bottom:4px;font-size:11px;text-transform:uppercase;color:#52525b;}' +
      'select{width:100%;padding:7px;margin-bottom:12px;border:1px solid #d4d4d8;border-radius:6px;}' +
      '.grid{display:grid;grid-template-columns:1fr 1fr;gap:6px;max-height:260px;overflow-y:auto;padding:8px;border:1px solid #e4e4e7;border-radius:6px;background:#fafafa;}' +
      '.item{display:flex;align-items:center;gap:6px;padding:4px;border-radius:4px;}' +
      '.item.logged{opacity:0.55;}' +
      '.actions{display:flex;justify-content:flex-end;gap:8px;margin-top:14px;}' +
      'button{padding:8px 14px;border-radius:6px;border:none;cursor:pointer;font-weight:600;}' +
      '.primary{background:#b91c1c;color:#fff;}' +
      '.secondary{background:#e4e4e7;color:#18181b;}' +
      '#msg{margin-top:8px;font-size:12px;color:#047857;}' +
      '</style></head><body>' +
      '<label class="hdr">Select Match</label>' +
      '<select id="matchSelect"></select>' +
      '<label class="hdr">Check Players Who Attended (already logged are disabled)</label>' +
      '<div id="rosterGrid" class="grid"></div>' +
      '<div id="msg"></div>' +
      '<div class="actions">' +
      '<button class="secondary" onclick="google.script.host.close()">Close</button>' +
      '<button class="primary" id="saveBtn" onclick="submitAttendance()">Add Attendance Rows</button>' +
      '</div>' +
      '<script>' +
      'const DATA = ' +
      payloadJson +
      ';' +
      'const sel = document.getElementById("matchSelect");' +
      'const grid = document.getElementById("rosterGrid");' +
      'DATA.matches.forEach(m => {' +
      '  const opt = document.createElement("option");' +
      '  opt.value = m.id;' +
      '  opt.textContent = m.id + " · " + m.date + " vs " + m.opponent + " (" + m.seasonName + ")";' +
      '  sel.appendChild(opt);' +
      '});' +
      'function renderRoster() {' +
      '  grid.innerHTML = "";' +
      '  const m = DATA.matches.find(x => x.id === sel.value);' +
      '  if (!m) return;' +
      '  const players = DATA.rosterBySeason[m.seasonId] || [];' +
      '  const logged = DATA.existingByMatch[m.id] || {};' +
      '  players.forEach(p => {' +
      '    const isLogged = !!logged[p.playerId];' +
      '    const lbl = document.createElement("label");' +
      '    lbl.className = "item" + (isLogged ? " logged" : "");' +
      '    const cb = document.createElement("input");' +
      '    cb.type = "checkbox"; cb.value = p.playerId;' +
      '    if (isLogged) { cb.checked = true; cb.disabled = true; }' +
      '    lbl.appendChild(cb);' +
      '    const num = p.number ? ("#" + p.number + " ") : "";' +
      '    lbl.appendChild(document.createTextNode(num + p.playerName + (isLogged ? " (logged)" : "")));' +
      '    grid.appendChild(lbl);' +
      '  });' +
      '}' +
      'sel.addEventListener("change", renderRoster);' +
      'renderRoster();' +
      'function submitAttendance() {' +
      '  const mId = sel.value;' +
      '  const checked = Array.from(grid.querySelectorAll("input:checked:not(:disabled)")).map(el => el.value);' +
      '  if (!checked.length) { document.getElementById("msg").textContent = "No new players selected."; return; }' +
      '  document.getElementById("saveBtn").disabled = true;' +
      '  google.script.run.withSuccessHandler(res => {' +
      '    document.getElementById("msg").textContent = res;' +
      '    setTimeout(() => google.script.host.close(), 900);' +
      '  }).appendAttendanceRows(mId, checked);' +
      '}' +
      '</script></body></html>'
  )
    .setWidth(460)
    .setHeight(430);

  SpreadsheetApp.getUi().showModalDialog(html, 'Log Match Attendance');
}

function appendAttendanceRows(matchId, playerIds) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const statsSheet = ss.getSheetByName('MatchStats');
  if (!statsSheet) throw new Error('MatchStats sheet not found.');

  const colA = statsSheet.getRange('A:A').getValues();
  let lastRow = 1;
  for (let i = colA.length - 1; i >= 0; i--) {
    if (String(colA[i][0] || '').trim() !== '') {
      lastRow = i + 1;
      break;
    }
  }

  const startRow = lastRow + 1;
  const rowsA = playerIds.map(function () {
    return [matchId];
  });
  const rowsC = playerIds.map(function (pId) {
    return [pId];
  });

  statsSheet.getRange(startRow, 1, rowsA.length, 1).setValues(rowsA);
  statsSheet.getRange(startRow, 3, rowsC.length, 1).setValues(rowsC);

  return 'Added ' + playerIds.length + ' attendance rows for ' + matchId + '!';
}

function showNasFolderName() {
  const ui = SpreadsheetApp.getUi();
  const sheet = SpreadsheetApp.getActiveSheet();
  if (sheet.getName() !== 'Matches') {
    ui.alert('Select a match row in the "Matches" tab first.');
    return;
  }
  const row = sheet.getActiveCell().getRow();
  if (row < 2) {
    ui.alert('Select a match data row (row 2 or below).');
    return;
  }
  const vals = sheet.getRange(row, 1, 1, 6).getDisplayValues()[0];
  const matchId = (vals[0] || '').trim();
  const date = (vals[3] || '').trim().replace(/\//g, '-');
  const opponent = (vals[5] || '')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

  if (!matchId || !date || !opponent) {
    ui.alert('Row ' + row + ' is missing id, date, or opponent.');
    return;
  }

  const folderName = date + '_' + matchId + '_' + opponent;
  ui.alert(
    'Phase 2 NAS Folder Name',
    'Create this folder on your Synology V:\\ drive:\n\n' +
      folderName +
      '\n\nPut raw Veo/Mevo clips inside:\n' +
      folderName +
      '\\raw\\',
    ui.ButtonSet.OK
  );
}

/* ============================================================================
 * 7. SHARED UTILITIES
 * ============================================================================ */

function fetchPublishedCsvObjects(publishedBase, gid) {
  const url = publishedBase + '?gid=' + encodeURIComponent(gid) + '&single=true&output=csv';
  const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) {
    throw new Error('Failed to fetch BG Futsal CSV (gid=' + gid + ', HTTP ' + res.getResponseCode() + ').');
  }
  const rows = Utilities.parseCsv(res.getContentText());
  if (!rows || rows.length <= 1) return [];
  const headers = rows[0].map(function (h) {
    return cleanStr(h);
  });
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    let hasValue = false;
    const obj = {};
    for (let j = 0; j < headers.length; j++) {
      if (!headers[j]) continue;
      const v = r[j] !== undefined && r[j] !== null ? String(r[j]).trim() : '';
      if (v !== '') hasValue = true;
      obj[headers[j]] = v;
    }
    if (hasValue) out.push(obj);
  }
  return out;
}

function getHeaderIndexMap(sheet) {
  const lastCol = Math.max(sheet.getLastColumn(), 1);
  const headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  const map = {};
  for (let i = 0; i < headers.length; i++) {
    const key = cleanStr(headers[i]);
    if (key) map[key] = i + 1;
  }
  return map;
}

function ensureHeaders(sheet, requiredHeaders) {
  const existing = getHeaderIndexMap(sheet);
  const added = [];
  let nextCol = sheet.getLastColumn() + 1;
  for (let i = 0; i < requiredHeaders.length; i++) {
    const h = requiredHeaders[i];
    if (!existing[h]) {
      sheet.getRange(1, nextCol).setValue(h).setFontWeight('bold');
      existing[h] = nextCol;
      nextCol++;
      added.push(h);
    }
  }
  return added;
}

function findLastNonEmptyRowInCol(sheet, colIndex) {
  const vals = sheet.getRange(1, colIndex, sheet.getMaxRows(), 1).getDisplayValues();
  for (let i = vals.length - 1; i >= 0; i--) {
    if (cleanStr(vals[i][0]) !== '') return i + 1;
  }
  return 1;
}

function setCellIfCol(sheet, rowNum, colIndex, value) {
  if (!colIndex) return;
  sheet.getRange(rowNum, colIndex).setValue(value);
}

function columnToLetter(colIndex) {
  let letter = '';
  let n = colIndex;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function cleanStr(val) {
  return String(val === undefined || val === null ? '' : val).trim();
}

function normalizeKey(val) {
  return cleanStr(val)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
}

function isToastyTeamName(name) {
  const k = normalizeKey(name);
  return k === 'toastyfc' || k === 'toasty';
}

function normalizeDateStr(val) {
  const s = cleanStr(val).replace(/\//g, '-');
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (!m) return s;
  return (
    m[1] +
    '-' +
    String(Number(m[2])).padStart(2, '0') +
    '-' +
    String(Number(m[3])).padStart(2, '0')
  );
}

function parseYmdParts(dateStr) {
  const m = normalizeDateStr(dateStr).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]), day: Number(m[3]) };
}

function parseTimeParts(timeStr) {
  const s = cleanStr(timeStr).toUpperCase();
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
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) return { hour: h, minute: min };
  }
  return null;
}

function normalizeTime24(timeStr) {
  const t = parseTimeParts(timeStr);
  if (!t) return '';
  return String(t.hour).padStart(2, '0') + ':' + String(t.minute).padStart(2, '0');
}

function mapBGFutsalMatchType(stage, round) {
  const st = cleanStr(stage).toLowerCase();
  const rd = cleanStr(round).toUpperCase();
  if (st === 'playoff' || rd === 'QF' || rd === 'SF' || rd === 'F' || rd === 'FINAL') {
    if (rd === 'QF' || rd.indexOf('QUARTER') !== -1) return 'Quarter-Final';
    if (rd === 'SF' || rd.indexOf('SEMI') !== -1) return 'Semi-Final';
    if (rd === 'F' || rd === 'FINAL' || rd.indexOf('CHAMP') !== -1) return 'Final';
    if (rd.indexOf('3RD') !== -1 || rd.indexOf('CONSOL') !== -1) return 'Consolation';
    return 'Playoff';
  }
  return 'Season';
}

function inferDivisionFromId(divId) {
  const s = cleanStr(divId).toLowerCase();
  if (/-a$/.test(s)) return 'A';
  if (/-b$/.test(s)) return 'B';
  if (/-c$/.test(s)) return 'C';
  return '';
}

function parseMoney(val) {
  const s = cleanStr(val).replace(/[^0-9.-]/g, '');
  if (!s) return 0;
  const n = Number(s);
  return isNaN(n) ? 0 : n;
}
