# PODC Evidence

Evidence validation and contribution tracking for PODC's Stoa Team Policy debate briefs.

A Google Sheet with an attached script reads the club's negative briefs every hour, checks each evidence card against the club standard, shades the citation of any card that fails, gates what can become a final brief, and counts accepted cards per member for coaches. It runs entirely inside a free Google account.

## Status

**Stage 1 is built and passes its automated tests. It has not yet been run against live Google Docs and Sheets.** The next step is installing it on test copies of real briefs.

| Stage 1 (built) | Stage 2 (not started) |
| --- | --- |
| Tracker sheet, hourly audit, shading, checker page, finalize gate, contribution counting, daily emails to members about their own failing cards, weekly digest, fix-formatting | Card builder, source checking, optional cross-check of tags against edit activity |

## Documents

- [Proposal for coaches](docs/coach-proposal.md): what it does, what was considered, what is needed
- [Evidence standard](docs/evidence-standard.md): the rules, for coach sign-off
- [Setup guide](docs/setup-guide.md): installing and launching
- [Using it](docs/using-it.md): for members and coaches
- [Recommended solution](docs/proposal.md) and [decisions](docs/decisions.md): why it is built this way
- [Discovery findings](docs/discovery-findings.md)

## Layout

| Path | What it is |
| --- | --- |
| `apps-script/core_*.js` | The rules: citation reader, card detection, checks, credit logic. Plain JavaScript, no Google calls. |
| `apps-script/gas_*.js` | The Google side: reading Docs, the tracker tabs, the hourly run, finalizing, the digest, the checker page. |
| `apps-script/Checker.html` | The checker page. |
| `dist/` | The same code bundled into three files for pasting into the Apps Script editor. Generated; do not edit. |
| `tests/` | Automated tests, including a full run of the season flow against stand-in Google services. |
| `tools/` | `build.js` (bundle), `audit-html.js` and `dry-run.js` (rehearse on exported briefs without touching Drive). |

## Working on it

Needs Node 20 or later. There are no dependencies to install.

```
npm test          # run every test
npm run build     # regenerate dist/ after changing apps-script/
```

To rehearse on real briefs without touching Drive, export them from Google Docs as "Web page (.html)" into a folder outside this repository:

```
node tools/dry-run.js path/to/in-progress-exports path/to/final-exports
```

## What the tests do and do not show

- The rules are tested directly with invented citations and cards.
- The full flow (setup, credit, finalize refusal, finalizing, bounce-back, digest, checker page) is tested against in-memory stand-ins for Sheets, Drive, Docs and Mail. This shows the logic holds together.
- The rules were also run privately on four real briefs (77 cards).
- None of this proves the live Google services behave as the stand-ins do. The first real run should be on copies.

## Ground rules

- Free to run: no subscriptions, paid hosting, or paid APIs.
- The system never invents missing citation details, never edits quoted text, and never reports a source as verified.
- The only changes it makes inside a brief are citation shading, removing "Cut by" tags at finalization, and formatting fixes a coach asks for.
- No club data (briefs, rosters, tracker exports) is committed to this repository.
