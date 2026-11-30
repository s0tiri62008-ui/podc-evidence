# Recommended solution

Status: proposed on 27 Nov 2026, awaiting approval. Nothing is built.

## In one paragraph

One Google Sheet, the **PODC Evidence Tracker**, with a script attached to it, both owned by the club Google account. Every hour the script reads the negative briefs, finds each evidence card, checks it against the club standard, records the result in the sheet, and shades the citation of any failing card in the brief. Students see exactly what to fix on a simple checker page. A brief can only become final when every card passes. Each card carries a "Cut by" tag, and the sheet counts accepted cards per member for coaches.

## What students do

1. Research and write in the brief exactly as now.
2. Put cards in the one club layout and end the citation with their tag:
   `Author (credentials), Publication (description), date, "Title." Accessed date. URL Cut by SP.`
3. A failing card gets its citation line shaded light red within the hour. The shading disappears when the card is fixed.
4. To see what is wrong, open the **checker page** (one bookmarkable link, also placed at the top of every brief), pick the brief, and read the list: each failing card, each problem in plain words, and a link to that spot in the brief. A "Check now" button re-runs the check immediately.
5. Stage 2 adds a **card builder** on the same page: fill in the citation fields, paste the paragraph, underline what will be read, pick your name. It refuses to produce a card with a missing field, then adds the correctly formatted card to the brief under the heading you choose. It never fills in a missing fact and never changes pasted text.

Students never sign in to anything new and never see a permission prompt.

## What coaches do

1. Open the tracker sheet. Tabs:
   - **Totals**: accepted cards per member, plus cards currently failing.
   - **Briefs**: each brief, its card count, failing count, last check, and a Finalize tick box.
   - **Cards**: one row per card with brief, tag, contributor, status, problems, source-check result, an optional "approved" tick, and a link.
   - **Roster**: member name and unique tag.
   - **Settings**: folder links, coach email addresses, digest day.
2. Read the weekly email digest: totals, briefs that are not clean, and anything needing a human look.
3. Tick **Finalize** on a brief when it is ready.
4. Keep leaving comments on whatever the rules cannot judge.

## How validation is enforced

A Google Doc cannot refuse an edit, so the gate is at the point briefs become final.

- **Finalize tick**: if every card passes, the script removes the "Cut by" tags, moves the brief to "Final Mega Briefs - Ready to Print", and marks it final. If any card fails, it refuses and lists why.
- **Dragging a brief into Final by hand**: the script checks it on its next run. A clean brief is accepted. A failing brief is moved back to "In Progress" and coaches are told.
- **Direct edits**: every card in every covered brief is re-checked hourly no matter how it got there, so bypassing the card builder gains nothing.
- **Existing final briefs**: reported, never moved back.
- **Optional hard lock**: the club account can make the Final folder limited-access so only coaches can place files there.

### Rejected (blocks finalizing)

- No tag above the card.
- No named author and no "No author provided".
- Author written "Last, First", or "et al." used.
- No credentials in parentheses after the author and no explicit "No credentials provided".
- No publication, or a web address or bare abbreviation where the full name belongs.
- No publication description in parentheses.
- No publication date (or "No date provided"), or an impossible date.
- No title in quotation marks.
- No access date, or one in the future.
- No link, or a malformed link.
- Quote without quotation marks.
- Nothing underlined.
- Ellipsis in the quote.
- No "Cut by" tag, or a tag not on the roster (in-progress briefs only).
- A quoted, underlined paragraph with no citation.

### Flagged for a coach (does not block)

- Link does not open.
- Quoted text not found on the source page, or the page could not be read.
- Quote appears shorter than its source paragraph.
- Quote starts mid-sentence.
- A card's contributor tag changed after it was first recorded, or the same card appears under two tags.
- Wrong font, size or colour. A "Fix formatting" button corrects these without touching any words.

### Never automated

- Whether credentials or a description are accurate.
- Whether the evidence supports its tag.
- Whether a source is credible.

The tracker never labels a card "verified". Its statuses are "passes format checks", "source text found", "source not checked" and, if a coach ticks it, "coach approved".

## How contributions are tracked

- The Roster gives every member a unique tag. Initials alone are not enough; two current debaters share a pair.
- The card builder writes the tag automatically. Hand-typed cards need it typed.
- The tracker identifies a card by its link plus its quoted text, so a card keeps its identity when moved, re-tagged or copied to another brief.
- Credit is recorded the first time a card is seen and does not move afterwards. One contributor per card. Fixing someone else's card earns nothing.
- A card counts once it passes every rejection rule. The same card in two briefs counts once. Credit survives later deletion.
- Tags are stripped at finalization; the credit is already in the tracker.
- Counting starts on launch day. Totals are visible to coaches only.
- For a disputed card, File > Version history in the brief shows who typed it.

## Why this design

| Alternative | Why not |
| --- | --- |
| Submission form as the only way in | Removes direct editing, which is how the club collaborates. |
| Add-on or sidebar inside each brief | Every student would have to approve a Google permission screen carrying an "unverified app" warning, and it cannot be installed for everyone without Google's review process. |
| A separate website with its own database and hosting | More accounts and services to keep alive, free tiers that change, and nothing a coach could operate alone. |
| AI as the checker | Not needed. A rule-based prototype reproduced 9 of 10 open coach comments on two real briefs. AI would add inconsistency, a quota and a third party reading club evidence. It stays an optional later helper. |
| Automatic comments like the coaches' | Google's interface for adding comments cannot attach them to a place in a Doc, so shading plus the checker page is used instead. |
| Inferring credit from edit history | Google does not expose who wrote which paragraph. |

## Why it stays free

Google Sheets, Google Docs, Drive and Apps Script cost nothing on a personal Google account. Usage sits far below the free limits: 90 minutes of scheduled script time a day, 6 minutes per run, 20,000 web requests a day, 100 email recipients a day. The script only re-reads briefs changed since its last run. There is no hosting, database, domain, paid API or subscription.

## Limits and tradeoffs

- Checks are hourly or on demand, not as-you-type.
- A bad card can sit in an in-progress brief until someone fixes it. It cannot reach Final.
- The tag is an honor system backed by first-seen locking, coach flags and version history.
- Rules judge form, not truth.
- Source checking is best effort. PDFs, paywalls and sites that block automated readers return "couldn't check".
- Card detection relies on the conventions: Heading-style tags, italic analysis, the one citation layout. Something that does not resemble a card at all cannot be checked.
- Nearly every existing card will fail the new layout (61 of 77 in the sample). Existing briefs are report-only for that reason, and the first report will look severe.
- The coach must click through Google's "unverified app" warning once during setup. Google shows it for any personal account, including the script's own owner.
- Anyone who can edit the tracker sheet can edit the script that runs as the club account. Editors should be coaches plus one maintainer.
- The checker page opens for anyone who has its link and shows a small Google banner saying it was made by another user. It therefore shows no totals, and asks for a club passcode before listing member names or accepting a card.
- Google can change free limits without notice.

## Build, deployment and maintenance

**Stage 1**: tracker sheet, hourly audit, shading, checker page, finalize gate, contribution counting, weekly digest, fix-formatting button.

**Stage 2**: card builder, source checking, optional cross-check of tags against edit activity.

- Code lives in this repository. The checking logic is plain JavaScript with automated tests that run outside Google, so rules can be changed safely.
- It is tested first on copies of real briefs in a private test folder.
- Deployment, about 15 minutes, with a written guide: signed in as the club account, the coach copies the tracker sheet (the script comes with it), clicks PODC > Set up, approves the permission screen, pastes the two folder links, fills in the roster, and publishes the checker page.
- New season: change the folder links, update the roster, click "Start new season".
- The written club evidence standard is delivered alongside for coach sign-off.

## Sources

- Stoa Rulebook 2026-27, Team Policy III.H.3 and Philosophy of Evidence Standards: https://stoa-rulebook.netlify.app/
- Stoa Team Policy rules 2025-26 (earlier edition): https://www.stoausa.org/_files/ugd/559d9d_be9ba67adb45463fb9c9c02f294b1f7c.pdf
- Apps Script quotas: https://developers.google.com/apps-script/guides/services/quotas
- Apps Script triggers: https://developers.google.com/apps-script/guides/triggers
- Apps Script web apps: https://developers.google.com/apps-script/guides/web
- Unverified app screen: https://developers.google.com/apps-script/guides/client-verification
- Drive comments and anchoring: https://developers.google.com/workspace/drive/api/guides/manage-comments
- Limited-access folders: https://support.google.com/drive/answer/14254362
- Drive revisions list: https://developers.google.com/workspace/drive/api/reference/rest/v3/revisions/list
- Drive Activity data model: https://developers.google.com/workspace/drive/activity/v2/datamodel
- Docs tabs in Apps Script: https://developers.google.com/apps-script/guides/docs/tabs
