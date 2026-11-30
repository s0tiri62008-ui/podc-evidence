# PODC evidence checker: proposal for coaches

30 November 2026

## Summary

You asked for a system that checks evidence before it goes into briefs, rejects cards that are badly cited or untagged, and counts how many cards each person contributes.

This proposal is for a checker that runs inside the club's existing Google Drive. It reads the negative briefs every hour, marks every card that does not meet the club standard, stops a brief from becoming Final until its new cards are fixed, and keeps a count of accepted cards per member that only coaches can see. Members keep writing in Google Docs exactly as they do now. It costs nothing.

The first version is built. It passes its automated tests and has been rehearsed on exported copies of four of the club's briefs. **It has not yet run inside Google on live briefs.** That is the next step, and it needs three decisions from you, listed under [What is needed from you](#what-is-needed-from-you).

## What you asked for and what this does

| You asked for | What the checker does | Where it falls short |
| --- | --- | --- |
| Check evidence before it is added | Checks every card within the hour after it is typed, or immediately when a member presses "Re-check now" | Google Docs cannot stop someone typing, so nothing is blocked at the moment a card is added. A bad card can sit in an in-progress brief until it is fixed. |
| Reject a card that is not cited well or has no tag, forcing the person to fix it | Shades the citation light red, tells the member exactly what is missing, and refuses to let the brief move to "Final Mega Briefs" until the card passes | The forcing happens when a brief is finalized, not when the card is typed. |
| Keep track of how many cards each person contributed | Counts each card for the member whose tag is on it, the first time the card passes every check | Depends on members ending each citation with "Cut by" and their tag. A new card without a tag fails, which is what makes members add it. |

A second stage, not yet built, would add a card builder: a form that will not produce a card until every citation part is filled in. That is the closest thing to checking "before it is added", and it would be optional for members.

## How it works

**For members**

1. Write cards in the brief as usual, in the one club layout, ending the citation with a tag such as `Cut by SP.`
2. If one of your cards fails, its citation turns light red and you get an email listing what to fix on each of your cards, with a link to its place in the brief. Emails go out once a day and only when your list has changed. A checker page shows the same for any brief at any time.
3. Fix it. The red clears within the hour.

Members do not install anything, sign in to anything new, or see totals. A member is only ever emailed about their own cards.

**For coaches**

1. One Google Sheet, the tracker, shows totals per member, every brief and whether it is clean, and every card with its problems.
2. A weekly email summarizes totals, briefs that are not clean, and anything that needs a person to look at it.
3. To finalize a brief, tick a box. If every new card passes, the brief moves to the Final folder. If not, the tracker says how many cards are in the way.
4. A brief dragged into the Final folder by hand is checked the same way and moved back if it is not clean.

Day-to-day use is described in [Using it](using-it.md).

## What it checks

The full rules are in the one-page [evidence standard](evidence-standard.md), which combines Stoa's 2026-27 evidence rules, the club formatting template, and what coaches have been asking for in brief comments. It lists the source of every rule.

- **Blocks finalizing**: no tag; a missing author, credentials, publication, publication description, date, title, access date or link (or the explicit "No author provided" style marker where one truly does not exist); "Last, First" or "et al."; an impossible date; a broken link; a quote with no quotation marks or nothing underlined; an ellipsis; a missing contributor tag.
- **Flagged for a coach, does not block**: a quote that starts mid-sentence, a tag that is bold text and not a heading, wrong font or size, an access date before the publication date.

## What it does not do

- It does not judge whether a source is credible, whether credentials are true, or whether the evidence supports its tag. Those stay with coaches.
- It never calls a card "verified". A passing card "passes format checks" and nothing more.
- It never invents a missing author, date or credential, and it never changes the words of a quotation. The one thing it edits on request is font, size and colour.
- The contributor tag is an honour system. The tracker locks credit to the first tag it sees, flags any card whose tag later changes, and Google's version history can settle a dispute.

## What the rehearsal found

Run against exported copies of four club briefs, the checker found 75 cards. 62 of them fail at least one rule. About half of those fail only because the citation is in a different order from the single club layout or the title is not in quotation marks; the rest are missing something coaches already ask for, most often an author statement, a publication description or quotation marks around the quote. The problems it reports match the corrections coaches have already asked for in comments on those briefs, and it also caught an impossible date ("04 August 0000") and a malformed link.

Because so many existing cards fail, **cards that exist on launch day are reported but never block a brief and are never counted.** Only cards added after launch must pass. Briefs already in the Final folder are left alone.

## Other approaches considered

| Approach | Why it was not chosen |
| --- | --- |
| A submission form as the only way to add a card | It would be a true gate, but members could no longer write and edit together in the brief, which is how the club works. Members could also bypass it by typing in the Doc. |
| Existing free debate add-ons for Google Docs (Debate Template, DebateX) | They help format and cut cards. They do not check citations against a club standard or count contributions, and each member would have to install one and give it access to all of their Google Docs. |
| A custom add-on or sidebar inside each brief | Every member would have to approve a Google "unverified app" warning, and it cannot be installed for the whole club without Google's review process. |
| A browser extension for members | Every member would have to install it, it would not work on phones or for anyone who skipped it, and there would be no central count for coaches. |
| A separate website with its own database | More accounts and services to keep running, free tiers that can change, and nothing a coach could manage alone. |
| AI as the checker | Not needed for these rules, and it would give inconsistent answers, add a usage limit, and send club evidence to another company. |
| Moving the club to Google Workspace for Education | Free for qualifying US homeschool groups, and it would remove the warning screen. It needs a club web domain, an administrator, and a new account for each of about 40 people, and it still would not show who wrote which paragraph. Worth revisiting only if the club wants school-style accounts for other reasons. |
| A written checklist and no software | No cost and no setup, but it is the current situation: coaches still find and comment on every problem by hand, and nothing is counted. |
| Working out credit from edit history | Google does not make "who wrote this paragraph" available to a script on free accounts. |

## What is needed from you

1. **Which Google account runs it.** The recommendation is the club account that owns the Drive, so the checker keeps working when students come and go and only coaches see totals. Setup takes about 15 minutes and can be done together.
   - During setup Google shows a "Google hasn't verified this app" warning. It appears for every personal script, including one you wrote yourself.
   - The permission Google asks for is broad: read and edit that account's Google Docs and Sheets, move files in its Drive, send email as it, and run on a schedule. The script only opens the two brief folders it is given, and all of its code is in this repository.
   - If that is more than you want on the club account, the fallback is a new free Google account made only for this and shared on the two folders.
2. **Sign-off on the [evidence standard](evidence-standard.md).** Five points at the end of it need a coach's ruling, including the wording of "No author provided" style markers and whether citations are 10 pt or 8 pt.
3. **A launch date**, and a roster with one unique tag and an email address per member. The roster lives in the tracker, which only coaches can open. Member emails can be switched off in Settings. Two current debaters share initials, so initials alone are not enough.

## Proposed rollout

1. **Trial on copies.** Sotiri installs it in his own account on copies of the in-progress briefs. No real brief is touched. This is the first live run, so some fixes are expected.
2. **Review.** You look at the trial tracker and the evidence standard and make the three decisions above.
3. **Install on the club account**, together, following the [setup guide](setup-guide.md).
4. **Launch.** Members are told two things: end each citation with "Cut by" and your tag, and here is the checker page. Nothing blocks on day one.
5. **After two or three weeks**, decide whether the card builder and source checking are worth building.

## Cost, upkeep and stopping it

- **Cost**: none. It uses Google Sheets, Docs, Drive and Apps Script on a free account, well inside Google's free limits for a club this size. Google can change those limits.
- **Upkeep**: update the roster when members change, and click "Start new season" once a year.
- **Stopping it**: delete four scheduled triggers from one screen. Nothing else in the Drive depends on it, and the briefs are ordinary Google Docs throughout.

## Sources

- Apps Script quotas: https://developers.google.com/apps-script/guides/services/quotas
- The unverified app screen: https://developers.google.com/apps-script/guides/client-verification
- Publishing add-ons from personal accounts: https://developers.google.com/workspace/marketplace/sdk
- Debate Template add-on: https://gsuite.google.com/marketplace/app/debate_template/712515658695
- DebateX add-on: https://workspace.google.com/marketplace/app/debatex/807988861187
- Google Workspace for Education for homeschools: https://support.google.com/a/answer/9485953
- "Show editors" availability: https://workspaceupdates.googleblog.com/2021/05/view-more-context-on-google-docs-edits-with-show-editors.html
- Stoa Rulebook 2026-27, Team Policy III.H.3 and Philosophy of Evidence Standards: https://stoa-rulebook.netlify.app/
- Stoa Team Policy rules 2025-26 (earlier edition): https://www.stoausa.org/_files/ugd/559d9d_be9ba67adb45463fb9c9c02f294b1f7c.pdf
