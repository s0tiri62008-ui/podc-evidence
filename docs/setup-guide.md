# Setup guide

About 15 minutes. Do this signed in to the Google account that owns the club's Drive folders, so the tracker keeps working when members come and go.

Try it first on copies: make two test folders, copy two or three briefs into them, and follow the same steps in your own account.

## 1. Create the tracker

1. In Google Drive, create a blank Google Sheet named **PODC Evidence Tracker**.
2. Keep it **outside** the shared club folder. Everyone with access to that folder can edit what is in it, and the tracker holds contribution totals. Share the sheet only with coaches.

## 2. Add the script

1. In the sheet, open **Extensions > Apps Script**.
2. Click the gear (**Project Settings**) and tick **Show "appsscript.json" manifest file in editor**.
3. Back in the **Editor**:
   - Open `Code.gs`, delete what is there, and paste the contents of `dist/Code.gs`.
   - Click **+ > HTML**, name the file `Checker`, and paste the contents of `dist/Checker.html`.
   - Open `appsscript.json` and replace its contents with `dist/appsscript.json`.
4. Save. Under **Services** on the left you should see **Docs**. If you do not, click **+** next to Services, choose **Google Docs API**, and add it.

## 3. First run and permission

1. Reload the sheet. A **PODC** menu appears after a few seconds.
2. Choose **PODC > Set up**. Google asks for permission:
   - Click **Continue** and pick the club account.
   - Google shows "Google hasn't verified this app". This appears for every personal script, including your own. Click **Advanced**, then **Go to PODC Evidence Tracker (unsafe)**, then **Allow**.
3. Choose **PODC > Set up** again. It creates the tabs and asks you to fill in Settings.

What the permission covers: reading and editing your Google Docs and Sheets, moving files in Drive, sending email as you, and running on a schedule. The script only opens the two folders you give it.

## 4. Settings and roster

On the **Settings** tab:

| Setting | What to enter |
| --- | --- |
| In-progress folder link | The link to "Negative Briefs - In Progress" |
| Final folder link | The link to "Final Mega Briefs - Ready to Print" |
| Coach emails | Addresses for the digest and alerts, separated by commas |
| Digest day | A weekday name. The digest goes out around 7 a.m. |
| Shade failing citations | `yes` or `no` |
| Email members | `yes` or `no`. When yes, each member with an email on the Roster is emailed their own failing cards |

On the **Roster** tab, add one row per member: name, a unique tag (initials work unless two members share them), Active ticked, and the member's email address. A member with no email is simply not emailed; everything else works the same.

## 5. Launch

Choose **PODC > Set up** once more. It reads every brief in both folders and:

- records every card that exists today as "Before launch". Those are reported but never counted and never block finalizing;
- treats every brief already in the Final folder as report-only. Those are never shaded or moved;
- shades failing citations in in-progress briefs;
- starts the hourly check, the daily member emails and the weekly digest.

If it says it ran out of time, run **Set up** again until it reports that setup is complete.

## 6. Publish the checker page

1. In the Apps Script editor, click **Deploy > New deployment**.
2. Click the gear next to "Select type" and choose **Web app**.
3. Set **Execute as: Me** and **Who has access: Anyone with Google account**. Click **Deploy**.
4. Copy the **Web app URL**. Paste it into **Checker page link** on the Settings tab, and share it with members (pin it in the club chat and put it at the top of each brief).

The page shows brief names and card problems to anyone who has the link and is signed in to Google. It never shows totals or the roster.

## Updating the script later

Paste the new `dist/Code.gs` (and `Checker.html` if it changed) over the old ones and save. For the checker page to pick up the change: **Deploy > Manage deployments > pencil icon > Version: New version > Deploy**. The link stays the same.

If you use `clasp`, the `apps-script/` folder is the project root and can be pushed directly instead of pasting.

## Each new season

1. **PODC > Start new season**. Last season's Cards, Briefs and Totals are kept as dated tabs.
2. Update the two folder links and the Roster.
3. **PODC > Set up**.

## If something looks wrong

- The **Log** tab records credits, finalizing, briefs moved back, and any brief that could not be read.
- **PODC > Check all briefs now** re-reads everything.
- To stop the tool completely, open the Apps Script editor, click the clock (**Triggers**), and delete the four triggers. Nothing else in Drive depends on it.
