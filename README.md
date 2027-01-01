# SMA Lady Bears Soccer Stats

A Google Sheets + Apps Script stat tracker and dashboard for the San Marcos Baptist
Academy Lady Bears varsity soccer team. Game stats only.

**This is not a concept.** It is in use by the Lady Bears through the 2026–27 season,
run by the team's own manager.

Someone narrates the game into Apple Voice Memos, or types up paper notes. They paste
the text into the Sheet, and a parser turns it into stats with no AI needed. Anything
the parser isn't sure about goes to a **Needs Review** tab and isn't counted until
someone fixes it. A web-app dashboard shows the record, team leaders, per-player stats
and the schedule with results. It's restricted to SMA Google accounts.

## Preview

![Dashboard preview with sample data](dashboard-preview.png)

*Sample data with made-up players. The real dashboard is only visible to SMA accounts.*

## Built to be handed over

The hard requirement was not the dashboard. It was that the **team manager — a
high-school senior who had never written a line of code, and who has no AI
subscription of any kind — could run the whole thing herself**, for the whole season,
without asking anyone for help.

That means entering a game, adding a player, fixing a wrong name and updating the
schedule are all things she does alone, in tools she already had.

**So it was built on her computer, not the author's.** Every step was done on the
machine it would actually be operated from, signed into the account it would be
operated from. Building it anywhere else only proves it works for the person who
wrote it.

What that ruled out, deliberately:

- **No subscriptions.** Nothing in the workflow needs a paid tool, an AI account or
  anything beyond the Google account the school already issues.
- **No terminal, no install, no deploy step for day-to-day use.** A game goes in by
  pasting text into a box in a Sheet and picking a menu item.
- **No developer in the loop.** The roster, the schedule and the corrections are all
  typed into ordinary spreadsheet tabs.
- **No silent guesses.** Anything ambiguous goes to **Needs Review** and is not
  counted until a person resolves it, so the manager is never quietly wrong.

## Files

| File | What it is |
|---|---|
| `Code.gs` | Everything server-side: the parser, the Sheet menu, setup, totals, the schedule merge and the dashboard's data |
| `Dashboard.html` | The web-app dashboard (logo embedded as base64) |
| `ParseDialog.html` | The optional pop-up for entering a game |

## Setup

1. Create a Google Sheet with an SMA account, then open **Extensions → Apps Script**.
2. Paste `Code.gs` into `Code.gs`. Add HTML files named `Dashboard` and `ParseDialog` and paste the matching files in.
3. Save, reload the Sheet, and run **Soccer Stats → First-time setup**. This creates the tabs and fills in the Schedule.
4. Type the team into the **Roster** tab: number, name, position (mark the keeper `GK`), and any nicknames or spellings Apple might use.
5. Deploy: **Deploy → New deployment → Web app**, Execute as **Me**, Who has access **Anyone within** the SMA domain. The `/exec` URL is the dashboard link.
6. After code changes: **Deploy → Manage deployments → edit → New version**. The link stays the same.

## Entering a game

Use the **Paste Box** tab: put the date in B1, the opponent in B2, and the text in the purple box. Then run **Soccer Stats → Parse the Paste Box**. Parsing the same date + opponent again replaces that game. **Delete a game…** removes one.

Event words the parser reads:

| Say / type | Means |
|---|---|
| `Goal 9` | Goal |
| `Assist 21` | Assist on the goal just called |
| `Score 3` | Shot on goal blocked by the goalie |
| `Score in goal 3` | Shot from the goal line blocked by the goalie |
| `Opponent goal` / `Opponent score` | The other team; an opponent score counts as a save for our keeper |
| `Keeper 22` | Who is in goal (automatic when exactly one player is marked GK) |
| `Second half` | Half marker |
| `Scoreboard 2 to 1` | Game score, ours first, checked against the goals counted |
| `no wait` / `scratch that` | Takes back the last call |

Players can also be named instead of numbered (first name, nickname, or anything in the Roster tab's "Also heard as" column).

## Known Google quirk

If a browser is signed into more than one Google account, Apps Script pop-ups and client calls fail with `PERMISSION_DENIED … reading from storage`. The Paste Box and the dashboard avoid client calls for this reason.

## Privacy

No player names are stored in this repository. The roster lives only in the Google
Sheet, which is shared with SMA accounts only.
