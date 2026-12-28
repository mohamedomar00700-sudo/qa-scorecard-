# QA Scorecard

Evaluation tool for calls and WhatsApp conversations: live scoring, calibration comparison and an agent dashboard.

- **Evaluate:** pick the form (Calls / WhatsApp) and the interaction type. Items that do not apply to that type are set to N/A automatically. Evidence (timestamp) is required for every "Not met" and "Error".
- **Scoring:** NC score = weights met ÷ weights applicable. Any critical error (CC / EU / BC) sets the final score to 0%. Pass = 85% or more with no critical error.
- **Calibration:** all evaluators score the same interaction with the same "Calibration sample ref". The Calibration page shows the scores side by side, the gap from the agreed score (target ±5 points) and the items where evaluators differ.
- **Dashboard:** average final score, NC score and CC / EU / BC accuracy per agent, plus the most missed items.
- **Certification:** per agent, from saved evaluations in a date window: live QA average (before critical zeroing), evaluations with a critical error, Odoo accuracy (Odoo items passed out of Odoo items scored in the live calls) and the two role-plays, which are scored on the same form with "Certification role-play" ticked. Calibration samples and role-plays are left out of the live numbers and the dashboard. Decision: Certified, Conditional, Not certified or Pending (not enough calls or role-plays yet). The rules (number of calls and role-plays, QA and Odoo bars, critical limit) can be changed on the page; defaults are in `config.js`. Only coaching notes are typed on the page; they stay on the browser, so download the CSV to keep them.

- **Objection result:** after a call is scored, Quality or the owner can record one decision on the whole call: rejected (nothing changes), account only (a proven cause outside the agent's control: stays in the account's numbers, leaves the agent's score, repeated-failure ladder and coaching list) or the evaluation was wrong (it gets corrected). Calls coached before 2026-12-27 are closed. The Evaluations tab gets an "Objection result" column after the email note, and Reports has an "Objection results" section by cause. English calls can be ticked while scoring (Quality or owner). The name of whoever gave a wrong answer is optional and private: it is kept in the script properties, not in the sheet, and only Quality and the owner see it.

Items, weights and examples live in `forms.js`. Change them there and bump `version`.

## Connecting to the Google Sheet

The sheet link is set in `config.js`. The access key is not stored in this public repository.

- **Admin (once):** Settings > paste the access key > Save > **Copy setup link for evaluators**. Send that link privately to each evaluator.
- **Evaluators (once):** open the setup link. Their browser is connected; they then pick their own name on the Evaluate page.

## Names

Agents and evaluators are chosen from one shared list (the "Roster" tab in the Google Sheet) so reports group correctly. "+ Add a new name…" adds a name; names that look similar to an existing one are flagged first. Rename or deactivate names in the Roster tab (Active = No).

## Google Sheet setup (one time)

1. Create a Google Sheet (e.g. "QA Evaluations").
2. Extensions > Apps Script. Replace the code with `apps-script/Code.gs`.
3. Change `ACCESS_KEY` at the top to a private key. Save.
4. Deploy > New deployment > **Web app**. Execute as: **Me**. Who has access: **Anyone**. Deploy and allow access.
5. Put the web app link (ends with `/exec`) in `config.js`.

After updating `Code.gs` later: Deploy > Manage deployments > Edit > Version: **New version** > Deploy. The link stays the same.

## Random calls from the raw call data

The owner can paste the link of the phone system's raw call data Google Sheet in Settings (Team settings). The sheet
stays where it is; the Apps Script reads it on every pick, so it only has to be shared (view access) with the Google
account that runs the script. From then on, the random call on the calls form is drawn on the server from answered
calls of 1 minute or more for that agent, and a call that was already evaluated, turned down, or picked in the last 3
days is never drawn again. Every pick goes to the "Call picks" tab. Agents are matched by their extension (Roster
column I) or by name; "Check the data" in Settings lists anyone who isn't matched.

## Privacy

The tool itself holds no evaluation data. Evaluations live only in the Google Sheet. Do not put customer names or phone numbers in comments; use the Odoo lead ref.

## Agent Lifecycle SOP (`lifecycle/`)

A separate, static page: the account-agnostic agent lifecycle map and SOP (HR handover to exit), by Mohamed Omar, L&D Head. Open `lifecycle/` on the same site. Content lives in `lifecycle/data.js`; it holds no agent, client or customer data. Checklist ticks are saved only in the viewer's browser.
