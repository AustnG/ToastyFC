# Toasty FC: BG Futsal Sync, Calendar Integrations, and Private Payment Tracking

This setup eliminates double entry between your **BG Futsal League Google Sheet**, **Toasty FC Database**, your **Toasty FC Google Calendar**, **Apple Calendar / Microsoft Outlook**, and **ToastyFC.com**, all at **\$0/month**.

## How It Works

```text
BG Futsal Sheet (league games) ──► Toasty FC Database (Google Sheets) ──► Google Calendar (Toasty FC)
Manual rows (tournaments/co-ed) ──►        │                                (adds [5-3 W] when complete)
                                           ├──► ToastyFC.com (GitHub Pages)
                                           └──► https://toastyfc.com/schedule.ics
                                                (Apple Calendar + Microsoft Outlook + Google)
```

### Safe Mixing of BG Futsal + Outside Tournaments / Leagues
- **BG Futsal sync is strictly additive and scoped to BG Futsal seasons.** Every synced match is stamped with a `bgFutsalMatchId` column on `Matches`.
- **Non-BG-Futsal rows are never touched.** Manual games you add for SKY Co-ed, 3v3 Live, friendlies, or other tournaments have no `bgFutsalMatchId` and live in non-BG-Futsal seasons, so BG Futsal sync completely ignores them.
- **Manual/video data is never clobbered.** Even on BG Futsal rows, the sync never overwrites manually entered `opponentColor`, `Full Stats` or `Video Only` `statsStatus`, `summary`, `notes`, `youtubeUrl`, `playerOfTheMatch`, or any box-score `stats_*` columns.
- **Calendar sync covers every match in `Matches`** (both BG Futsal and outside tournaments/leagues). Unrelated manual calendar banners (such as all-day tournament blocks) are never deleted.

### Calendar Event Titles (Google, Apple, and Microsoft)
- Upcoming regular match: `Toasty FC vs. Opponent` (adds `(TBD)` if time is blank)
- Upcoming playoff or tournament round: `Quarter-Final: Toasty FC vs. Opponent`
- Completed match: automatically updates the title in place with the final score and outcome:
  - Win: `Toasty FC vs. Opponent [5-3 W]`
  - Loss: `Toasty FC vs. Opponent [5-6 L]`
  - Draw: `Toasty FC vs. Opponent [4-4 D]`
  - Forfeit: `Toasty FC vs. Armadillos FC [2-0 W(F)]`
- Once a TBD kickoff time is posted on BG Futsal, the all-day `(TBD)` calendar event automatically converts into a 1-hour timed event in `America/Chicago` time.

### Private Roster Payment Tracking
- Adds five private columns to the `Roster` tab: `feeDue`, `feePaid`, `paidDate`, `paymentMethod`, and `paymentNotes`.
- `scripts/sync-sheets.mjs` uses strict field allowlists plus a build-time privacy assertion so these payment columns (along with `Seasons` fees, `dateOfBirth`, `bgFutsalMatchId`, and `calendarEventId`) can never appear in `public/data/toasty-data.json`.
- Use **Toasty FC -> Manage Season Payments...** in Google Sheets for quick 1-click "Mark Paid", live collected vs. remaining totals, optional sync to `Seasons.amountPaid`, and a **Copy Unpaid Reminder** button for your seasonal group chat.

---

## One-Time Setup (3 Minutes)

1. Open **Toasty FC Database** in Google Sheets and go to **Extensions -> Apps Script**.
2. Replace `Code.gs` with the full contents of [`scripts/apps-script-publish.gs`](../scripts/apps-script-publish.gs) and click **Save**.
3. Reload the Google Sheet. The **Toasty FC** menu will appear at the top.
4. Click **Toasty FC -> Setup: Add Private Payment & Sync Columns** (approving Google Sheets + Google Calendar permissions on the first run).
   - Appends `feeDue`, `feePaid`, `paidDate`, `paymentMethod`, `paymentNotes` to `Roster` with currency formatting and a payment method dropdown.
   - Appends `bgFutsalMatchId` and `calendarEventId` to `Matches`.
5. Click **Toasty FC -> Full Sync (BG Futsal + Calendar + Publish)** to run your first sync.
6. Click **Toasty FC -> Setup: Enable Auto-Sync (Every 30 min)** so new BG Futsal games and final scores flow automatically into Sheets, Google Calendar, `ToastyFC.com`, and `schedule.ics` (GitHub Pages only rebuilds when match data actually changes).

### Optional Script Properties
Go to **Apps Script -> Project Settings -> Script Properties** to customize any defaults:

| Property | Default | Purpose |
| --- | --- | --- |
| `GITHUB_PAT` | *(required for website publish)* | Fine-grained GitHub token (`Actions: Read & Write` on `AustnG/ToastyFC`) |
| `TOASTY_CALENDAR_ID` | Your existing `Toasty FC` Google Calendar ID | Target Google Calendar for direct sync |
| `BGFUTSAL_SYNC_FROM_DATE` | `2026-10-01` | Earliest BG Futsal match date to sync |
| `CALENDAR_SYNC_FROM_DATE` | `2026-10-01` | Earliest `Matches` row date to sync to Google Calendar |

---

## Sharing the Schedule in Your Seasonal Group Chat

Players can subscribe once from the **Sync Calendar** button in the Match Center on `ToastyFC.com`, or you can paste these directly into a new season's group chat:

- **iPhone / Mac (Apple Calendar):** `webcal://toastyfc.com/schedule.ics`
- **Microsoft Outlook / Web / Other Apps:** `https://toastyfc.com/schedule.ics`
- **Google Calendar:** Click **Sync Calendar -> Google Calendar** on `ToastyFC.com`
