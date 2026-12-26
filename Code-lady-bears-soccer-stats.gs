/**
 * SMA Lady Bears Soccer Stats
 * Turns raw Apple Voice Memos transcripts into stat rows, with no AI required.
 *
 * Event vocabulary (the team's own terms):
 *   Goal           – shot went in
 *   Assist         – pass that set up a goal
 *   Score          – shot on goal that the goalie blocked
 *   Score in Goal  – shot from the goal line that the goalie blocked
 *   Scoreboard     – the game score ("Scoreboard, 2 to 1")
 *
 * Anything the parser is not sure about goes to "Needs Review" and is NOT counted
 * until someone fixes it. A wrong number silently corrupts stats; a flag costs ten seconds.
 */

const TEAM_NAME = 'Lady Bears';

const SHEETS = {
  ROSTER: 'Roster',
  KEYWORDS: 'Keywords',
  EVENTS: 'Events',
  REVIEW: 'Needs Review',
  GAMES: 'Games',
  TOTALS: 'Player Totals',
  TRANSCRIPTS: 'Transcripts',
  SCHEDULE: 'Schedule',
  PASTE: 'Paste Box',
};

const HEADERS = {
  'Roster': ['Number', 'Name', 'Position', 'Also heard as (comma-separated)'],
  'Keywords': ['Phrase (as Apple writes it)', 'Means'],
  'Events': ['Game ID', 'Date', 'Opponent', 'Order', 'Half', 'Team', 'Event', 'Player #', 'Player', 'Assisted goal by / Saved by', 'Transcript text'],
  'Needs Review': ['Game ID', 'Date', 'Opponent', 'Order', 'Half', 'Transcript text', 'Problem', 'Suggestion', 'Your fix (clean line, or "ignore")', 'Status'],
  'Games': ['Game ID', 'Date', 'Opponent', 'Result', 'Our Goals', 'Opp Goals', 'Narrated Score', 'Score Check', 'Our Shots on Goal', 'Opp Shots on Goal', 'Open Review Items'],
  'Player Totals': ['Number', 'Name', 'Goals', 'Assists', 'Scores', 'Scores in Goal', 'Saves (keeper)', 'Shots on Goal (all)', 'Games with a stat'],
  'Transcripts': ['Game ID', 'Date', 'Opponent', 'Parsed at', 'Raw transcript'],
  'Schedule': ['Date (YYYY-MM-DD)', 'Opponent', 'Home / Away', 'Time', 'Note'],
};

const EVENT_TYPES = ['Goal', 'Assist', 'Score', 'Score in Goal'];
const MEANINGS = ['Goal', 'Assist', 'Score', 'Score in Goal', 'Scoreboard', 'Opponent', 'Team',
  'First half', 'Second half', 'Overtime', 'Unclear', 'Take back', 'Keeper', 'Ignore'];

// Phrase -> meaning. Longest phrase wins, so "score in goal" beats "score".
// Friend can add Apple's mis-hearings in the Keywords tab.
const DEFAULT_KEYWORDS = [
  ['score in goal', 'Score in Goal'], ['scoring goal', 'Score in Goal'], ['score and goal', 'Score in Goal'],
  ['score on goal', 'Score in Goal'], ['scored in goal', 'Score in Goal'], ['scoring gold', 'Score in Goal'],
  ['score in gold', 'Score in Goal'], ['scoring goals', 'Score in Goal'],
  ['scoreboard', 'Scoreboard'], ['score board', 'Scoreboard'], ['the score is', 'Scoreboard'], ['score is', 'Scoreboard'],
  ['goal', 'Goal'], ['goals', 'Goal'], ['gold', 'Goal'], ['gol', 'Goal'],
  ['assist', 'Assist'], ['assists', 'Assist'], ['assisted by', 'Assist'], ['assisted', 'Assist'],
  ['a cyst', 'Assist'], ['a sis', 'Assist'], ['assess', 'Assist'],
  ['score', 'Score'], ['scores', 'Score'], ['store', 'Score'],
  ['scored', 'Unclear'],
  ['keeper', 'Keeper'], ['goalie', 'Keeper'], ['goalkeeper', 'Keeper'], ['goal keeper', 'Keeper'],
  ['no wait', 'Take back'], ['scratch that', 'Take back'], ['never mind', 'Take back'], ['nevermind', 'Take back'],
  ['cancel that', 'Take back'], ['take that back', 'Take back'],
  ['opponent', 'Opponent'], ['opponents', 'Opponent'], ['other team', 'Opponent'], ['their', 'Opponent'],
  ['lady bears', 'Team'], ['bears', 'Team'], ['our', 'Team'],
  ['first half', 'First half'], ['halftime', 'Second half'], ['half time', 'Second half'],
  ['second half', 'Second half'], ['overtime', 'Overtime'],
];

// Roster template. Player names live only in the Sheet's Roster tab, so none are kept in this code.
// Add one row per player there: number, name, position (mark the keeper "GK"), and any ways
// Apple Voice Memos may spell the name, comma-separated (e.g. a nickname), so "Goal, <nickname>" still finds her.
// To pre-fill a brand-new Sheet, you can list players here in the same 4-column shape:
//   ['9', 'First Last', 'Center-mid', 'Nickname, Other spelling'],
const DEFAULT_ROSTER = [];

// 2026-27 varsity schedule. Copied into the Schedule tab when it is empty; edit dates/times there.
const DEFAULT_SCHEDULE = [
  ['2026-11-13', 'Summit Christian Academy',        'Tournament', 'TBD',     'Veritas Tournament'],
  ['2026-11-13', 'Bishop Reicher Catholic School',  'Tournament', 'TBD',     'Veritas Tournament'],
  ['2026-11-14', 'TBD',                             'Tournament', 'TBD',     'Veritas Tournament'],
  ['2026-11-14', 'TBD',                             'Tournament', 'TBD',     'Veritas Tournament'],
  ['2026-11-19', 'St. Augustine',                   'Away',       '4:00 PM', 'Laredo'],
  ['2026-12-01', 'Veritas Academy',                 'Home',       '5:30 PM', ''],
  ['2026-12-07', 'St. Anthony Catholic',            'Home',       '5:30 PM', ''],
  ['2027-01-11', 'John Paul II',                    'Away',       '4:00 PM', 'Corpus Christi'],
  ['2027-01-14', 'New Braunfels Christian Academy', 'Home',       '6:00 PM', ''],
  ['2027-01-19', 'Holy Cross',                      'Away',       '5:00 PM', ''],
  ['2027-01-21', 'Incarnate Word Academy',          'Away',       '4:00 PM', 'Corpus Christi'],
  ['2027-01-25', 'Holy Cross',                      'Home',       '5:30 PM', ''],
  ['2027-01-28', 'Boerne Geneva',                   'Away',       '6:00 PM', ''],
  ['2027-02-01', 'John Paul II',                    'Home',       '4:00 PM', 'Corpus Christi'],
  ['2027-02-04', 'New Braunfels Christian Academy', 'Away',       '5:00 PM', ''],
  ['2027-02-08', 'Incarnate Word Academy',          'Home',       '4:00 PM', 'Corpus Christi'],
  ['2027-02-10', 'Boerne Geneva',                   'Home',       '6:00 PM', ''],
];

const UNSURE_WORDS = ['maybe', 'think', 'believe', 'sure', 'possibly', 'probably', 'guess', 'either'];
const SHOT_WORDS = ['shot', 'shoots', 'shoot', 'saved', 'save', 'saves', 'blocked', 'block', 'keeper', 'goalie', 'net'];
const LOOKAHEAD = 6;
const LOOKBACK = 3;

/**
 * The stats spreadsheet. From the Sheet's menu, getActive() works. From the web app
 * (the dashboard) it can be null, so we fall back to the ID saved by onOpen/setup —
 * or to SPREADSHEET_ID below if you paste one in.
 */
const SPREADSHEET_ID = ''; // optional: the long ID from the Sheet's URL, between /d/ and /edit

function ss_() {
  let ss = null;
  try { ss = SpreadsheetApp.getActive(); } catch (e) { ss = null; }
  if (ss) {
    try { PropertiesService.getScriptProperties().setProperty('SHEET_ID', ss.getId()); } catch (e) {}
    return ss;
  }
  const id = SPREADSHEET_ID || PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('Open the stats Sheet once (or run First-time setup) so the dashboard can find it, then reload this page.');
  return SpreadsheetApp.openById(id);
}

/**
 * Makes sure the Roster and Schedule tabs exist and are filled. Runs from the menu, on parse,
 * and when the dashboard loads, so an empty Roster tab never means an empty dashboard.
 * Never overwrites a tab that already has rows.
 */
function ensureSeeded_() {
  const ss = ss_();
  [[SHEETS.ROSTER, DEFAULT_ROSTER], [SHEETS.SCHEDULE, DEFAULT_SCHEDULE]].forEach(function (pair) {
    const name = pair[0], rows = pair[1];
    let sh = ss.getSheetByName(name);
    if (!sh) {
      sh = ss.insertSheet(name);
      sh.getRange(1, 1, 1, HEADERS[name].length).setValues([HEADERS[name]]).setFontWeight('bold').setBackground('#e8eef7');
      sh.setFrozenRows(1);
    }
    const hasRows = sh.getLastRow() >= 2 && sh.getRange(2, 1, sh.getLastRow() - 1, 2).getDisplayValues()
      .some(function (r) { return String(r[0]).trim() || String(r[1]).trim(); });
    if (!hasRows && rows.length) {
      sh.getRange('A:A').setNumberFormat('@'); // keep "0" and dates as typed text
      sh.getRange(2, 1, rows.length, rows[0].length).setValues(rows);
    }
  });
}

/* ============================== MENU & SETUP ============================== */

function onOpen() {
  ss_(); // remembers this Sheet's ID for the dashboard
  try { ensureSeeded_(); ensurePasteBox_(); } catch (e) { /* first open before authorization: setup will do it */ }
  SpreadsheetApp.getUi().createMenu('Soccer Stats')
    .addItem('Parse the Paste Box', 'parsePasteBox')
    .addItem('Parse a transcript… (pop-up)', 'showParseDialog')
    .addItem('Apply fixes from Needs Review', 'applyReviewFixes')
    .addSeparator()
    .addItem('Get AI cleanup prompt (fallback)', 'showPromptDialog')
    .addItem('Rebuild totals', 'rebuildSummaries')
    .addItem('Delete a game…', 'deleteGame')
    .addSeparator()
    .addItem('First-time setup', 'setup')
    .addToUi();
}

function setup() {
  const ss = ss_();
  Object.keys(HEADERS).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const h = HEADERS[name];
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#e8eef7');
    sh.setFrozenRows(1);
  });
  const kw = ss.getSheetByName(SHEETS.KEYWORDS);
  if (kw.getLastRow() < 2) {
    kw.getRange(2, 1, DEFAULT_KEYWORDS.length, 2).setValues(DEFAULT_KEYWORDS);
  }
  ensureSeeded_();
  ensurePasteBox_();
  const rule = SpreadsheetApp.newDataValidation().requireValueInList(MEANINGS, true).build();
  kw.getRange(2, 2, 500, 1).setDataValidation(rule);
  const def = ss.getSheetByName('Sheet1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);
  SpreadsheetApp.getUi().alert('Setup done. Fill in the Roster tab if it is empty, then enter games from the Paste Box tab.');
}

function showParseDialog() {
  const html = HtmlService.createHtmlOutputFromFile('ParseDialog').setWidth(640).setHeight(560);
  SpreadsheetApp.getUi().showModalDialog(html, 'Parse a voice memo transcript');
}

function showPromptDialog() {
  const prompt = buildAiPrompt_();
  const safe = prompt.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const html = HtmlService.createHtmlOutput(
    '<div style="font-family:Arial;font-size:13px">' +
    '<p>Copy this into a <b>new</b> chat in free Claude or ChatGPT, then paste the transcript at the bottom. ' +
    'Paste what it gives back into <b>Parse a transcript</b> like any other transcript.</p>' +
    '<textarea id="p" style="width:100%;height:380px;font-family:monospace;font-size:12px">' + safe + '</textarea>' +
    '<button onclick="var t=document.getElementById(\'p\');t.select();document.execCommand(\'copy\');this.innerText=\'Copied\'">Copy</button></div>'
  ).setWidth(640).setHeight(520);
  SpreadsheetApp.getUi().showModalDialog(html, 'AI cleanup prompt (fallback)');
}

/* ============================== MAIN ENTRY POINTS ============================== */

/** Called from ParseDialog. form = {date:'2026-11-20', opponent:'Lutheran', text:'...'} */
function parseAndStore(form) {
  const date = String(form.date || '').trim();
  const opponent = String(form.opponent || '').trim();
  const text = String(form.text || '');
  if (!date || !opponent) throw new Error('Please fill in the date and opponent.');
  if (!text.trim()) throw new Error('The transcript is empty.');

  const gameId = date + ' vs ' + opponent;
  const ctx = loadContext_(opponent);
  const result = parseTranscript_(text, ctx);

  const ss = ss_();
  deleteGameRows_(ss.getSheetByName(SHEETS.EVENTS), gameId);
  deleteGameRows_(ss.getSheetByName(SHEETS.REVIEW), gameId);
  deleteGameRows_(ss.getSheetByName(SHEETS.TRANSCRIPTS), gameId);

  appendRows_(ss.getSheetByName(SHEETS.EVENTS), result.events.map(function (e) { return eventRow_(gameId, date, opponent, e); }));
  appendRows_(ss.getSheetByName(SHEETS.REVIEW), result.review.map(function (r) {
    return [gameId, date, opponent, r.order, r.half, r.fragment, r.problem, r.suggestion || '', '', 'Open'];
  }));
  appendRows_(ss.getSheetByName(SHEETS.TRANSCRIPTS), [[gameId, date, opponent, new Date(), text.slice(0, 49000)]]);

  rebuildSummaries();
  const counts = {};
  result.events.forEach(function (e) { counts[e.type] = (counts[e.type] || 0) + 1; });
  return { gameId: gameId, counts: counts, review: result.review.length };
}

/**
 * No-pop-up way to enter a game. Pop-up dialogs break when the browser is signed into more than one
 * Google account (PERMISSION_DENIED "reading from storage"); a plain menu item does not.
 * Layout: B1 = game date, B2 = opponent, A5 = the transcript or clean lines.
 */
function ensurePasteBox_() {
  const ss = ss_();
  let sh = ss.getSheetByName(SHEETS.PASTE);
  if (sh) return sh;
  sh = ss.insertSheet(SHEETS.PASTE, 0);
  sh.getRange('A1:A2').setValues([['Game date'], ['Opponent']]).setFontWeight('bold');
  sh.getRange('B1').setNumberFormat('yyyy-mm-dd').setNote('Click the cell and type the date, like 2026-11-14 or 11/14/2026.');
  sh.getRange('B2').setNote('Pick from the dropdown, or type it exactly as it appears in the Schedule tab.');
  sh.getRange('A4').setValue('Paste the transcript or stat lines into the big box below, then click Soccer Stats → Parse the Paste Box.')
    .setFontStyle('italic').setFontColor('#6b6480');
  sh.getRange('A5:F30').merge().setVerticalAlignment('top').setWrap(true).setBackground('#f5f1fa');
  sh.setColumnWidth(1, 120); sh.setColumnWidth(2, 260);
  refreshPasteBoxOpponents_(sh);
  return sh;
}

function refreshPasteBoxOpponents_(sh) {
  const seen = {};
  const opps = readSchedule_().map(function (g) { return g.opp; })
    .filter(function (o) { if (!o || /^tbd$/i.test(o) || seen[o]) return false; seen[o] = true; return true; });
  if (opps.length) {
    sh.getRange('B2').setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(opps, true).setAllowInvalid(true).build());
  }
}

function parsePasteBox() {
  const ui = SpreadsheetApp.getUi();
  const ss = ss_();
  const existed = !!ss.getSheetByName(SHEETS.PASTE);
  const sh = ensurePasteBox_();
  ss.setActiveSheet(sh);
  if (!existed) { ui.alert('A "Paste Box" tab was just added. Fill in the date (B1), the opponent (B2) and the stats (the purple box), then run this again.'); return; }
  refreshPasteBoxOpponents_(sh);

  const rawDate = sh.getRange('B1').getValue();
  const date = rawDate instanceof Date
    ? Utilities.formatDate(rawDate, ss.getSpreadsheetTimeZone(), 'yyyy-MM-dd')
    : normDate_(rawDate);
  const opponent = String(sh.getRange('B2').getDisplayValue()).trim();
  const text = String(sh.getRange('A5').getValue() || '');
  if (!date) { ui.alert('Put the game date in B1 (like 2026-11-14).'); return; }
  if (!opponent) { ui.alert('Put the opponent in B2.'); return; }
  if (!text.trim()) { ui.alert('The purple box is empty. Paste the stats into it first.'); return; }

  const r = parseAndStore({ date: date, opponent: opponent, text: text });
  const parts = Object.keys(r.counts).map(function (k) { return r.counts[k] + ' ' + k; });
  sh.getRange('A5').clearContent();
  ui.alert('Saved ' + r.gameId + '\n\n' + (parts.length ? parts.join(', ') : 'No events found') + '\n\n' +
    (r.review ? r.review + ' item(s) in Needs Review. They are not counted until fixed.' : 'Nothing needs review.'));
}

/** Removes every saved row for one game (Events, Needs Review, Transcripts), then rebuilds totals. */
function deleteGame() {
  const ui = SpreadsheetApp.getUi();
  const ids = {};
  [SHEETS.EVENTS, SHEETS.REVIEW, SHEETS.TRANSCRIPTS].forEach(function (name) {
    readRows_(name).forEach(function (r) { if (r[0]) ids[r[0]] = true; });
  });
  const list = Object.keys(ids).sort();
  if (!list.length) { ui.alert('There are no saved games yet.'); return; }
  const res = ui.prompt('Delete a game',
    list.map(function (id, i) { return (i + 1) + '.  ' + id; }).join('\n') + '\n\nType the number of the game to delete:',
    ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  const n = parseInt(res.getResponseText(), 10);
  if (!(n >= 1 && n <= list.length)) { ui.alert('That number is not on the list. Nothing was deleted.'); return; }
  const id = list[n - 1];
  if (ui.alert('Delete all stats for "' + id + '"?', ui.ButtonSet.YES_NO) !== ui.Button.YES) return;
  const ss = ss_();
  [SHEETS.EVENTS, SHEETS.REVIEW, SHEETS.TRANSCRIPTS].forEach(function (name) { deleteGameRows_(ss.getSheetByName(name), id); });
  rebuildSummaries();
  ui.alert('Deleted "' + id + '". The dashboard updates the next time it is opened.');
}

/** Reads the "Your fix" column, parses each fix as a clean line, and moves it into Events. */
function applyReviewFixes() {
  const ss = ss_();
  const rev = ss.getSheetByName(SHEETS.REVIEW);
  const evSheet = ss.getSheetByName(SHEETS.EVENTS);
  const last = rev.getLastRow();
  if (last < 2) return;
  const data = rev.getRange(2, 1, last - 1, 10).getValues();
  const evRows = readRows_(SHEETS.EVENTS);
  let fixed = 0, failed = 0;
  data.forEach(function (row, i) {
    const fix = String(row[8] || '').trim();
    const status = String(row[9] || '');
    if (!fix || status === 'Fixed' || status === 'Ignored') return;
    if (/^(ignore|x|skip|delete)$/i.test(fix)) { rev.getRange(i + 2, 10).setValue('Ignored'); return; }
    const ctx = loadContext_(row[2]);
    ctx.startHalf = row[4] || '1st';
    let kp = null;
    evRows.forEach(function (r) {
      if (r[0] === row[0] && Number(r[3]) < Number(row[3]) && r[5] === 'Opponent' && r[9] && (kp === null || Number(r[3]) > kp.o)) kp = { o: Number(r[3]), n: r[9] };
    });
    if (kp) ctx.startKeeper = kp.n;
    const res = parseTranscript_(fix, ctx);
    if (res.review.length || !res.events.length) {
      rev.getRange(i + 2, 10).setValue('Fix not understood: ' + (res.review[0] ? res.review[0].problem : 'no event found'));
      failed++;
      return;
    }
    const rows = res.events.map(function (e, k) {
      e.order = Number(row[3]) + (k + 1) / 1000;
      return eventRow_(row[0], row[1], row[2], e);
    });
    appendRows_(evSheet, rows);
    rev.getRange(i + 2, 10).setValue('Fixed');
    fixed++;
  });
  sortEvents_();
  rebuildSummaries();
  ss_().toast(fixed + ' fixed' + (failed ? ', ' + failed + ' not understood' : ''), 'Needs Review');
}

/* ============================== PARSER (pure, no Sheets calls) ============================== */

/**
 * ctx = { roster: {byNum:{'9':{name,pos}}, phrases:[{tokens:[...], num:'9'}]},
 *         keywords: [[phrase, meaning]], opponent: 'Lutheran', startHalf: '1st' }
 * returns { events:[{order,half,team,type,num,name,assistOn,fragment}], review:[{order,half,fragment,problem,suggestion}] }
 */
function parseTranscript_(raw, ctx) {
  const tokens = tokenize_(raw);
  const units = buildUnits_(tokens, ctx);
  const rosterOn = Object.keys(ctx.roster.byNum).length > 0;
  const events = [], review = [];
  let half = ctx.startHalf || '1st';
  let lastEvent = null;
  // Who is in goal for the Bears. Opponent "score" / "score in goal" = a save for this player.
  let keeper = ctx.startKeeper !== undefined ? ctx.startKeeper : defaultKeeper_(ctx.roster);
  let keeperWarned = false;

  const isStop = function (u) {
    return u.kind === 'kw' && ['Goal', 'Assist', 'Score', 'Score in Goal', 'Scoreboard', 'Unclear',
      'First half', 'Second half', 'Overtime', 'Take back', 'Keeper'].indexOf(u.means) >= 0;
  };
  const prevMarker = function (i) {
    // Opponent/Team marker immediately before the keyword ("opponent goal", "Lutheran goal", "their score")
    for (let k = i - 1; k >= 0 && k >= i - 2; k--) {
      const p = units[k];
      if (p.kind === 'kw' && (p.means === 'Opponent' || p.means === 'Team')) return p.means;
      if (!(p.kind === 'word' && ['the', 'a', 'an', 'another'].indexOf(p.t) >= 0)) break;
    }
    return 'Team';
  };
  const fragmentOf = function (a, b) {
    const s = Math.max(0, a - 25), e = Math.min(raw.length, b + 25);
    return (s > 0 ? '…' : '') + raw.slice(s, e).replace(/\s+/g, ' ').trim() + (e < raw.length ? '…' : '');
  };

  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.kind !== 'kw') continue;
    if (u.means === 'First half') { half = '1st'; continue; }
    if (u.means === 'Second half') { half = '2nd'; continue; }
    if (u.means === 'Overtime') { half = 'OT'; continue; }
    if (u.means === 'Keeper') {
      // "Keeper, 1" sets who is in goal. "their keeper" / "saved by the keeper" (no number) changes nothing.
      if (prevMarker(i) === 'Opponent') continue;
      for (let j = i + 1; j < units.length && j <= i + 4; j++) {
        const v = units[j];
        if (isStop(v)) break;
        if (v.kind === 'num' && !v.used) {
          v.used = true;
          if (rosterOn && !ctx.roster.byNum[v.num]) {
            review.push({ order: u.start, half: half, fragment: fragmentOf(u.start, v.end), problem: 'Keeper #' + v.num + ' is not on the roster' });
          } else {
            keeper = v.num;
          }
          break;
        }
      }
      continue;
    }
    if (u.means === 'Take back') {
      // Pull the last counted event back out and show it in review, so the correction is visible.
      const lastRev = review.length ? review[review.length - 1].order : -1;
      if (events.length && events[events.length - 1].order > lastRev) {
        const gone = events.pop();
        review.push({ order: gone.order, half: gone.half, fragment: fragmentOf(gone.order, u.end),
          problem: 'Narrator took this back ("' + u.text + '")', suggestion: 'Was: ' + (gone.team === 'Opponent' ? 'Opponent ' : '') + gone.type + ' ' + gone.num });
        lastEvent = events.length ? events[events.length - 1] : null;
      }
      continue;
    }
    if (['Goal', 'Assist', 'Score', 'Score in Goal', 'Scoreboard', 'Unclear'].indexOf(u.means) < 0) continue;

    const team = prevMarker(i) === 'Opponent' ? 'Opponent' : TEAM_NAME;

    // ---------- Scoreboard ----------
    if (u.means === 'Scoreboard') {
      const nums = [];
      let oppFirst = false, sawOpp = false, end = u.end;
      for (let j = i + 1; j < units.length && j <= i + 8; j++) {
        const v = units[j];
        if (isStop(v)) break;
        if (v.kind === 'kw' && v.means === 'Opponent' && nums.length === 0) sawOpp = true;
        if (v.kind === 'num' && !v.isName) { if (nums.length === 0 && sawOpp) oppFirst = true; nums.push(v.num); v.used = true; end = v.end; }
        if (nums.length === 2) break;
      }
      if (nums.length < 2) {
        review.push({ order: u.start, half: half, fragment: fragmentOf(u.start, end), problem: 'Scoreboard call without two numbers' });
      } else {
        const bears = oppFirst ? nums[1] : nums[0], opp = oppFirst ? nums[0] : nums[1];
        events.push({ order: u.start, half: half, team: '', type: 'Scoreboard', num: bears + '-' + opp, name: '', assistOn: '', fragment: fragmentOf(u.start, end) });
      }
      continue;
    }

    // ---------- Event: look ahead for the jersey number ----------
    let num = null, alt = null, unsure = false, end = u.end;
    for (let j = i + 1; j < units.length && j <= i + LOOKAHEAD; j++) {
      const v = units[j];
      if (isStop(v) || (v.kind === 'kw' && (v.means === 'Opponent' || v.means === 'Team'))) break;
      if (v.kind === 'q') { unsure = true; end = v.end; continue; }
      if (v.kind === 'word' && UNSURE_WORDS.indexOf(v.t) >= 0) unsure = true;
      if (v.kind === 'num' && !v.used) {
        num = v; v.used = true; end = v.end;
        const n1 = units[j + 1], n2 = units[j + 2];
        if (n1 && n1.kind === 'q') { unsure = true; end = n1.end; }
        if (n1 && n1.kind === 'word' && n1.t === 'or' && n2 && n2.kind === 'num') { unsure = true; alt = n2; n2.used = true; end = n2.end; }
        break;
      }
    }
    // Fallback: number said just before the keyword ("14 with the assist")
    if (!num) {
      for (let k = i - 1; k >= 0 && k >= i - LOOKBACK; k--) {
        const v = units[k];
        if (v.kind === 'kw') break;
        if (v.kind === 'num' && !v.used) { num = v; v.used = true; break; }
      }
    }
    // "maybe goal 9" / "I think score 7" — only look back to the previous event or number
    for (let k = i - 1; k >= 0 && k >= i - 3; k--) {
      const v = units[k];
      if (v.kind === 'kw' || v.kind === 'stop' || (v.kind === 'num' && v !== num)) break;
      if (v.kind === 'word' && UNSURE_WORDS.indexOf(v.t) >= 0) unsure = true;
    }

    const frag = fragmentOf(Math.min(u.start, num ? num.start : u.start), end);
    const base = { order: u.start, half: half, fragment: frag };

    if (u.means === 'Unclear') {
      review.push(Object.assign(base, {
        problem: '"' + u.text + '" could mean a goal or a blocked shot',
        suggestion: num ? 'Goal ' + num.num + '   or   Score ' + num.num : ''
      }));
      continue;
    }
    if (unsure) {
      review.push(Object.assign(base, {
        problem: 'Narrator sounded unsure',
        suggestion: num ? (alt ? u.means + ' ' + num.num + '   or   ' + u.means + ' ' + alt.num : u.means + ' ' + num.num) : ''
      }));
      continue;
    }
    if (team === TEAM_NAME) {
      if (!num) { review.push(Object.assign(base, { problem: u.means + ' with no jersey number heard' })); continue; }
      if (rosterOn && !ctx.roster.byNum[num.num]) {
        const swapped = num.num.replace(/[56]/g, function (d) { return d === '5' ? '6' : '5'; });
        const sug = (swapped !== num.num && ctx.roster.byNum[swapped]) ? u.means + ' ' + swapped + ' (5 and 6 look alike)' : '';
        review.push(Object.assign(base, { problem: '#' + num.num + ' is not on the roster', suggestion: sug }));
        continue;
      }
    }

    const ev = {
      order: u.start, half: half, team: team, type: u.means,
      num: num ? num.num : '', name: (team === TEAM_NAME && num && ctx.roster.byNum[num.num]) ? ctx.roster.byNum[num.num].name : '',
      assistOn: '', fragment: frag,
    };
    if (ev.type === 'Assist' && lastEvent && lastEvent.type === 'Goal' && lastEvent.team === team) {
      ev.assistOn = lastEvent.num;
      if (lastEvent.num === ev.num) {
        review.push(Object.assign(base, { problem: 'Same player credited with the goal and the assist' }));
        continue;
      }
    }
    if (team === 'Opponent' && (ev.type === 'Score' || ev.type === 'Score in Goal')) {
      ev.assistOn = keeper || '';
      if (!keeper && !keeperWarned) {
        keeperWarned = true;
        review.push(Object.assign({}, base, { problem: 'Save not credited: no keeper named (still counted for the team)',
          suggestion: 'Say "Keeper, 1" at kickoff, or mark one player GK in Roster. Type ignore here.' }));
      }
    }
    events.push(ev);
    lastEvent = ev;
  }

  // Stray numbers next to shot-ish words: probably an event said in a way we didn't catch.
  units.forEach(function (u, i) {
    if (u.kind !== 'num' || u.used || u.isName) return;
    for (let k = Math.max(0, i - 3); k <= Math.min(units.length - 1, i + 3); k++) {
      if (units[k].kind === 'word' && SHOT_WORDS.indexOf(units[k].t) >= 0) {
        review.push({ order: u.start, half: halfAt_(units, i, ctx.startHalf || '1st'), fragment: fragmentOf(u.start, u.end),
          problem: '#' + u.num + ' near "' + units[k].t + '" but no event word (goal / score / score in goal / assist)' });
        return;
      }
    }
  });

  review.sort(function (a, b) { return a.order - b.order; });
  return { events: events, review: review };
}

/** The only GK on the roster, if there is exactly one. */
function defaultKeeper_(roster) {
  const gks = Object.keys(roster.byNum).filter(function (n) { return /^(gk|goal ?keeper|keeper|goalie)/i.test(roster.byNum[n].pos || ''); });
  return gks.length === 1 ? gks[0] : '';
}

function halfAt_(units, idx, start) {
  let h = start;
  for (let i = 0; i < idx; i++) {
    const u = units[i];
    if (u.kind !== 'kw') continue;
    if (u.means === 'First half') h = '1st';
    if (u.means === 'Second half') h = '2nd';
    if (u.means === 'Overtime') h = 'OT';
  }
  return h;
}

const ONES = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const ORDINALS = { '1st': 'first', '2nd': 'second', '3rd': 'third' };
const NOT_A_NUMBER_BEFORE_ONE = ['that', 'this', 'the', 'another', 'which', 'each', 'every', 'no', 'good', 'nice', 'great', 'big'];

function normNum_(s) {
  s = String(s).trim();
  if (/^0+$/.test(s)) return s.length > 1 ? '00' : '0';
  return String(parseInt(s, 10));
}

/** Words, numbers (digits or spelled out), and "?" — each with its position in the raw text. */
function tokenize_(raw) {
  const re = /(\d+)(st|nd|rd|th)?|[A-Za-z\u00C0-\u024F\u1E00-\u1EFF]+(?:['\u2019][A-Za-z]+)?|\?|[.!]/g;
  const out = [];
  let m;
  while ((m = re.exec(raw)) !== null) {
    const s = m[0], start = m.index, end = m.index + s.length;
    if (s === '?') { out.push({ kind: 'q', start: start, end: end }); continue; }
    if (s === '.' || s === '!') { out.push({ kind: 'stop', start: start, end: end }); continue; }
    if (m[1] !== undefined) {
      if (m[2]) { out.push({ kind: 'word', t: ORDINALS[s.toLowerCase()] || s.toLowerCase(), start: start, end: end }); continue; }
      out.push({ kind: 'num', num: normNum_(m[1]), start: start, end: end });
      continue;
    }
    const w = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u0111/g, 'd').toLowerCase().replace(/['\u2019]s$/, '');
    out.push({ kind: 'word', t: w, raw: s, start: start, end: end });
  }
  // Spelled-out numbers: "twenty one" -> 21, "nine" -> 9 (but not "that one")
  const merged = [];
  for (let i = 0; i < out.length; i++) {
    const tk = out[i];
    // "double zero" / "double oh" / "zero zero" / "oh oh" -> 00
    const nx0 = out[i + 1];
    if (tk.kind === 'word' && nx0 && ((tk.t === 'double' && (nx0.t === 'zero' || nx0.t === 'oh' || nx0.t === 'o' || nx0.num === '0')) ||
        ((tk.t === 'zero' || tk.t === 'oh') && nx0.t === tk.t))) {
      merged.push({ kind: 'num', num: '00', start: tk.start, end: nx0.end }); i++; continue;
    }
    if (tk.kind === 'word' && TENS[tk.t] !== undefined) {
      const nx = out[i + 1];
      if (nx && nx.kind === 'word' && ONES[nx.t] !== undefined && ONES[nx.t] >= 1 && ONES[nx.t] <= 9) {
        merged.push({ kind: 'num', num: String(TENS[tk.t] + ONES[nx.t]), start: tk.start, end: nx.end }); i++; continue;
      }
      merged.push({ kind: 'num', num: String(TENS[tk.t]), start: tk.start, end: tk.end }); continue;
    }
    if (tk.kind === 'word' && ONES[tk.t] !== undefined) {
      const pv = out[i - 1];
      if (tk.t === 'one' && pv && pv.kind === 'word' && NOT_A_NUMBER_BEFORE_ONE.indexOf(pv.t) >= 0) { merged.push(tk); continue; }
      merged.push({ kind: 'num', num: String(ONES[tk.t]), start: tk.start, end: tk.end }); continue;
    }
    merged.push(tk);
  }
  return merged;
}

/** Collapses multi-word keywords and player names into single units. Longest match wins; keywords win ties. */
function buildUnits_(tokens, ctx) {
  const phrases = [];
  (ctx.keywords || DEFAULT_KEYWORDS).forEach(function (kv) {
    const t = phraseTokens_(kv[0]);
    if (t.length && MEANINGS.indexOf(kv[1]) >= 0) phrases.push({ tokens: t, means: kv[1], kind: 'kw', pri: 1 });
  });
  if (ctx.opponent) {
    const t = phraseTokens_(ctx.opponent);
    if (t.length) phrases.push({ tokens: t, means: 'Opponent', kind: 'kw', pri: 1 });
  }
  (ctx.roster.phrases || []).forEach(function (p) { phrases.push({ tokens: p.tokens, num: p.num, kind: 'name', pri: 0 }); });
  phrases.sort(function (a, b) { return (b.tokens.length - a.tokens.length) || (b.pri - a.pri); });

  const units = [];
  for (let i = 0; i < tokens.length;) {
    let hit = null;
    for (let p = 0; p < phrases.length && !hit; p++) {
      const ph = phrases[p];
      if (i + ph.tokens.length > tokens.length) continue;
      let ok = true;
      for (let k = 0; k < ph.tokens.length; k++) {
        const tk = tokens[i + k];
        if (tk.kind !== 'word' || tk.t !== ph.tokens[k]) { ok = false; break; }
      }
      if (ok) hit = ph;
    }
    if (hit) {
      const s = tokens[i].start, e = tokens[i + hit.tokens.length - 1].end;
      if (hit.kind === 'kw') units.push({ kind: 'kw', means: hit.means, text: hit.tokens.join(' '), start: s, end: e });
      else units.push({ kind: 'num', num: hit.num, isName: false, viaName: true, start: s, end: e });
      i += hit.tokens.length;
    } else {
      units.push(tokens[i]);
      i++;
    }
  }
  return units;
}

function phraseTokens_(s) {
  return tokenize_(String(s)).filter(function (t) { return t.kind === 'word'; }).map(function (t) { return t.t; });
}

/* ============================== FALLBACK AI PROMPT ============================== */

function buildAiPrompt_() {
  const ctx = loadContext_('');
  const nums = Object.keys(ctx.roster.byNum).sort(function (a, b) { return Number(a) - Number(b); });
  const rosterLines = nums.length
    ? nums.map(function (n) { const p = ctx.roster.byNum[n]; return '#' + n + ' ' + p.name + (p.pos ? ' (' + p.pos + ')' : '') + (p.aliases ? ' — Apple may write: ' + p.aliases : ''); }).join('\n')
    : '(roster not filled in yet)';
  return [
    'You are cleaning up a soccer stat-keeper\'s voice memo transcript from Apple Voice Memos. The stat keeper narrates live from the sideline for the SMA Lady Bears. Apple\'s transcription is messy: run-on text, filler words, misheard names and numbers.',
    '',
    'Turn it into a list of events, ONE PER LINE, using ONLY these exact forms (N = jersey number as digits):',
    '  Goal N.                     (shot went in)',
    '  Goal N, assist M.           (goal with an assist)',
    '  Score N.                    (shot on goal, blocked by the goalie)',
    '  Score in goal N.            (shot from the goal line, blocked by the goalie)',
    '  Opponent goal N.            (other team; N is their jersey, leave it out if unknown)',
    '  Opponent score N.',
    '  Opponent score in goal N.',
    '  Keeper N.                   (who is in goal for the Lady Bears; at kickoff and whenever it changes)',
    '  Second half.                (when the second half starts)',
    '  Scoreboard Bears X, Opponent Y.',
    '',
    'Rules:',
    '- In this team\'s language, "score" means a BLOCKED shot, not a goal. Only "goal" means the ball went in.',
    '- An opponent "score" or "score in goal" is a save by the Lady Bears keeper, so keep every "Keeper N." line in order.',
    '- If the narrator says "scored", it is ambiguous — write the line with a ? after the number (e.g. "Goal 9?").',
    '- If you are not sure of a number or what happened, put a ? right after the number. Never guess silently.',
    '- If the narrator corrects herself ("no wait, that was 14"), use the corrected version only.',
    '- Turn names into jersey numbers using the roster below. If a number is not on the roster, keep it and add ?.',
    '- Leave out everything else: filler, side conversations, commentary. Output nothing but the event lines — no headings, no notes, no explanations.',
    '',
    'ROSTER (SMA Lady Bears):',
    rosterLines,
    '',
    'TRANSCRIPT:',
    '[paste the Voice Memos transcript here]',
  ].join('\n');
}

/* ============================== SHEET HELPERS ============================== */

function loadContext_(opponent) {
  const ss = ss_();
  ensureSeeded_();
  const roster = { byNum: {}, phrases: [] };
  const rs = ss.getSheetByName(SHEETS.ROSTER);
  if (rs && rs.getLastRow() > 1) {
    const rows = rs.getRange(2, 1, rs.getLastRow() - 1, 4).getDisplayValues();
    const firstCount = {}, lastCount = {};
    rows.forEach(function (r) {
      const parts = String(r[1]).trim().toLowerCase().split(/\s+/);
      if (!r[0] || !parts[0]) return;
      firstCount[parts[0]] = (firstCount[parts[0]] || 0) + 1;
      if (parts.length > 1) lastCount[parts[parts.length - 1]] = (lastCount[parts[parts.length - 1]] || 0) + 1;
    });
    rows.forEach(function (r) {
      if (!String(r[0]).trim()) return;
      const num = normNum_(r[0]);
      const name = String(r[1]).trim();
      roster.byNum[num] = { name: name, pos: String(r[2]).trim(), aliases: String(r[3]).trim() };
      const add = function (s) { const t = phraseTokens_(s); if (t.length) roster.phrases.push({ tokens: t, num: num }); };
      if (name) {
        add(name);
        const parts = name.toLowerCase().split(/\s+/);
        if (firstCount[parts[0]] === 1) add(parts[0]);
        if (parts.length > 1 && lastCount[parts[parts.length - 1]] === 1) add(parts[parts.length - 1]);
      }
      String(r[3]).split(',').forEach(function (a) { if (a.trim()) add(a); });
    });
  }
  let keywords = DEFAULT_KEYWORDS;
  const ks = ss.getSheetByName(SHEETS.KEYWORDS);
  if (ks && ks.getLastRow() > 1) {
    keywords = ks.getRange(2, 1, ks.getLastRow() - 1, 2).getDisplayValues()
      .filter(function (r) { return r[0] && r[1]; });
  }
  return { roster: roster, keywords: keywords, opponent: opponent };
}

function eventRow_(gameId, date, opponent, e) {
  return [gameId, date, opponent, e.order, e.half, e.team, e.type, e.num, e.name, e.assistOn, e.fragment];
}

function appendRows_(sh, rows) {
  if (!rows.length) return;
  sh.getRange(sh.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

function deleteGameRows_(sh, gameId) {
  const last = sh.getLastRow();
  if (last < 2) return;
  const ids = sh.getRange(2, 1, last - 1, 1).getDisplayValues();
  for (let i = ids.length - 1; i >= 0; i--) if (ids[i][0] === gameId) sh.deleteRow(i + 2);
}

function sortEvents_() {
  const sh = ss_().getSheetByName(SHEETS.EVENTS);
  if (sh.getLastRow() > 2) sh.getRange(2, 1, sh.getLastRow() - 1, HEADERS['Events'].length).sort([{ column: 1 }, { column: 4 }]);
}

function readRows_(name) {
  const sh = ss_().getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).getDisplayValues();
}

/* ============================== SUMMARIES ============================== */

function computeSummaries_(events, reviewRows, rosterByNum) {
  // Player totals
  const players = {};
  Object.keys(rosterByNum).forEach(function (n) { players[n] = { num: n, name: rosterByNum[n].name, Goal: 0, Assist: 0, Score: 0, 'Score in Goal': 0, Save: 0, games: {} }; });
  const games = {};
  events.forEach(function (r) {
    const gid = r[0], team = r[5], type = r[6], num = r[7];
    if (!games[gid]) games[gid] = { id: gid, date: r[1], opp: r[2], bg: 0, og: 0, bs: 0, os: 0, narrated: '' };
    const g = games[gid];
    if (type === 'Scoreboard') { g.narrated = num; return; }
    if (team === TEAM_NAME) {
      if (type === 'Goal') g.bg++;
      if (type === 'Goal' || type === 'Score' || type === 'Score in Goal') g.bs++;
      if (!num) return;
      if (!players[num]) players[num] = { num: num, name: r[8], Goal: 0, Assist: 0, Score: 0, 'Score in Goal': 0, Save: 0, games: {} };
      if (players[num][type] !== undefined) players[num][type]++;
      players[num].games[gid] = true;
    } else if (team === 'Opponent') {
      if (type === 'Goal') g.og++;
      if (type === 'Goal' || type === 'Score' || type === 'Score in Goal') g.os++;
      const kp = r[9];
      if ((type === 'Score' || type === 'Score in Goal') && kp) {
        if (!players[kp]) players[kp] = { num: kp, name: (rosterByNum[kp] || {}).name || '', Goal: 0, Assist: 0, Score: 0, 'Score in Goal': 0, Save: 0, games: {} };
        players[kp].Save++;
        players[kp].games[gid] = true;
      }
    }
  });
  const openByGame = {};
  reviewRows.forEach(function (r) { if (r[9] === 'Open' || /^Fix not/.test(r[9])) openByGame[r[0]] = (openByGame[r[0]] || 0) + 1; });
  Object.keys(openByGame).forEach(function (gid) {
    const r = reviewRows.filter(function (x) { return x[0] === gid; })[0];
    if (!games[gid]) games[gid] = { id: gid, date: r[1], opp: r[2], bg: 0, og: 0, bs: 0, os: 0, narrated: '' };
  });

  const totals = Object.keys(players).map(function (k) {
    const p = players[k];
    return [p.num, p.name, p.Goal, p.Assist, p.Score, p['Score in Goal'], p.Save, p.Goal + p.Score + p['Score in Goal'], Object.keys(p.games).length];
  }).sort(function (a, b) { return (b[2] - a[2]) || (b[3] - a[3]) || (b[7] - a[7]) || (b[6] - a[6]) || (Number(a[0]) - Number(b[0])); });

  const gameRows = Object.keys(games).map(function (k) {
    const g = games[k];
    const result = g.bg > g.og ? 'W' : g.bg < g.og ? 'L' : 'T';
    let check = '';
    if (g.narrated) check = (g.narrated === g.bg + '-' + g.og) ? 'Matches' : 'MISMATCH — counted ' + g.bg + '-' + g.og;
    return [g.id, g.date, g.opp, result, g.bg, g.og, g.narrated, check, g.bs, g.os, openByGame[k] || 0];
  }).sort(function (a, b) { return a[1] < b[1] ? -1 : 1; });

  return { totals: totals, games: gameRows };
}

function rebuildSummaries() {
  const ss = ss_();
  const s = computeSummaries_(readRows_(SHEETS.EVENTS), readRows_(SHEETS.REVIEW), loadContext_('').roster.byNum);
  [[SHEETS.TOTALS, s.totals], [SHEETS.GAMES, s.games]].forEach(function (pair) {
    const sh = ss.getSheetByName(pair[0]);
    if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, sh.getLastColumn()).clearContent();
    appendRows_(sh, pair[1]);
  });
}

/* ============================== DASHBOARD WEB APP ============================== */

function doGet() {
  // Stats are baked into the page. A second request from the page (google.script.run) fails with
  // "server error … reading from storage" when the viewer's browser has several Google accounts signed in.
  let payload;
  try { payload = getDashboardData(); } catch (e) { payload = { error: String(e && e.message || e) }; }
  const t = HtmlService.createTemplateFromFile('Dashboard');
  t.dataJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  return t.evaluate()
    .setTitle('SMA Lady Bears Soccer')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getDashboardData() {
  const ctx = loadContext_(''); // also fills an empty Roster / Schedule tab
  const s = computeSummaries_(readRows_(SHEETS.EVENTS), readRows_(SHEETS.REVIEW), ctx.roster.byNum);
  let w = 0, l = 0, t = 0, gf = 0, ga = 0;
  s.games.forEach(function (g) {
    if (g[4] === 0 && g[5] === 0 && g[8] === 0 && g[9] === 0) return; // game with nothing parsed yet
    if (g[3] === 'W') w++; else if (g[3] === 'L') l++; else t++;
    gf += g[4]; ga += g[5];
  });
  return { record: { w: w, l: l, t: t, gf: gf, ga: ga }, totals: s.totals, games: s.games,
    schedule: mergeSchedule_(readSchedule_(), s.games), updated: new Date().toLocaleString() };
}

/** Schedule tab rows -> [{date:'2026-11-19', opp, where, time, note}] sorted by date. */
function readSchedule_() {
  return readRows_(SHEETS.SCHEDULE).map(function (r) {
    return { date: normDate_(r[0]), opp: String(r[1] || '').trim(), where: String(r[2] || '').trim(),
      time: String(r[3] || '').trim(), note: String(r[4] || '').trim() };
  }).filter(function (g) { return g.date; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
}

/** Accepts 2026-11-19, 11/19/26 or 11/19/2026. */
function normDate_(v) {
  const s = String(v || '').trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s);
  if (m) return (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + ('0' + m[1]).slice(-2) + '-' + ('0' + m[2]).slice(-2);
  return '';
}

function simpleName_(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }

/**
 * Lines each scheduled game up with its parsed stats. A parsed game matches a scheduled one with the
 * same date and opponent; failing that, the only game (or a TBD slot) that day. Parsed games that match
 * nothing (a scrimmage, a typo'd date) are still listed so they never vanish.
 */
function mergeSchedule_(sched, games) {
  const used = {};
  const out = sched.map(function (g) { return { date: g.date, opp: g.opp, where: g.where, time: g.time, note: g.note, game: null }; });
  const take = function (row, gm) {
    used[gm[0]] = true;
    row.game = { result: gm[3], us: gm[4], them: gm[5], ourShots: gm[8], theirShots: gm[9], check: gm[7], narrated: gm[6], review: gm[10] };
    if (!row.opp || /^tbd$/i.test(row.opp)) row.opp = gm[2];
  };
  // 1) same date + same opponent
  out.forEach(function (row) {
    const gm = games.filter(function (x) { return !used[x[0]] && normDate_(x[1]) === row.date && simpleName_(x[2]) === simpleName_(row.opp); })[0];
    if (gm) take(row, gm);
  });
  // 2) same date, where that date has only one open slot (or the slot is TBD)
  out.forEach(function (row) {
    if (row.game) return;
    const open = out.filter(function (r) { return r.date === row.date && !r.game; });
    const left = games.filter(function (x) { return !used[x[0]] && normDate_(x[1]) === row.date; });
    if (left.length && (open.length === 1 || /^tbd$/i.test(row.opp))) take(row, left[0]);
  });
  games.forEach(function (gm) {
    if (used[gm[0]]) return;
    const row = { date: normDate_(gm[1]) || String(gm[1]), opp: gm[2], where: '', time: '', note: 'Not on schedule', game: null };
    take(row, gm);
    out.push(row);
  });
  return out.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
}

/** For the Parse dialog: the schedule, so picking a date fills in the opponent. */
function getScheduleForDialog() {
  ensureSeeded_();
  return readSchedule_();
}
