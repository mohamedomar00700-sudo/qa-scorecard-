/* Account Lifecycle SOP: Deal to Operations (TS-CX-SOP-002). Prepared by Mohamed Omar, L&D Head.
   Account-agnostic: no client, agent or customer data belongs in this file.
   Steps are [role, short label for the swimlane, full step text]. */
window.AL = {
  meta: {
    title: "Account Lifecycle SOP: Deal to Operations",
    code: "TS-CX-SOP-002",
    version: "1.0 (draft for review)",
    author: "Mohamed Omar",
    authorRole: "Learning & Development Head",
    requestedBy: "Chief CX & Excellence Officer",
    owner: "Chief CX & Excellence Officer (proposed, to confirm)",
    updated: "14 Dec 2026",
    companion: "Agent Lifecycle SOP (TS-LD-SOP-001)",
    companionUrl: "../",
    scope: "Every new Tech Source client account or new line of business (inbound, outbound, chat, WhatsApp, back office), from the first lead until the account is running in Operations, renewed or closed."
  },

  roles: {
    CL:  { name: "Client", color: "#be185d" },
    EX:  { name: "Executive (CEO / Deputy CEO)", short: "Executive", color: "#334155" },
    BD:  { name: "Business Development", short: "BD", color: "#9333ea" },
    COM: { name: "Commercial", color: "#c2410c" },
    LEG: { name: "Legal", color: "#57534e" },
    FIN: { name: "Finance / Accounting", short: "Finance", color: "#15803d" },
    PM:  { name: "Project / Program Manager", short: "PM", color: "#0369a1" },
    OPS: { name: "Operations (Chief CX, Account Manager, TLs)", short: "Operations", color: "#047857" },
    WFM: { name: "WFM / MIS / RTM", short: "WFM / MIS", color: "#0e7490" },
    HR:  { name: "HR", color: "#b45309" },
    LD:  { name: "L&D", color: "#1d4ed8" },
    QA:  { name: "Quality", color: "#7c3aed" },
    IT:  { name: "IT", color: "#475569" },
    MKT: { name: "Marketing", color: "#db2777" }
  },
  laneOrder: ["CL", "EX", "BD", "COM", "LEG", "FIN", "PM", "OPS", "WFM", "HR", "LD", "QA", "IT", "MKT"],

  principles: [
    ["One owner per stage, one gate per stage", "Every stage has one accountable owner who closes a written gate. Nothing moves to the next stage on a verbal OK."],
    ["Operations is in the room before we sign", "Operations, WFM, IT, Quality and L&D check what is being sold before the price is final, so we never promise what we cannot deliver."],
    ["Nothing is lost at a handover", "Every handover is a meeting plus a written pack, and the receiver signs that they accepted it. Questions are closed before, not after."],
    ["The contract is the source of truth", "SLAs, KPIs, prices, penalties and data rules come from the signed contract and its schedules. Changes go through change control."],
    ["Readiness is proven, not assumed", "Go-live happens only after a go/no-go review with evidence: certified agents, tested systems, signed SOPs, working reports."],
    ["Plan the exit on day one", "Every contract has exit terms, and every account keeps its documents current, so a closure or transfer is orderly and people are redeployed fairly."]
  ],

  phases: [
    { id: "win", name: "1. Win the deal", stages: [1, 2, 3, 4, 5] },
    { id: "handover", name: "2. Hand over and plan", stages: [6, 7] },
    { id: "launch", name: "3. Build and launch", stages: [8, 9] },
    { id: "run", name: "4. Run, grow, renew or exit", stages: [10, 11, 12] }
  ],

  stages: [
    {
      n: 1, name: "Lead and qualification", short: "Qualify", owner: "BD", gate: "G1 Bid / no-bid",
      purpose: "Spend effort only on deals Tech Source can win, deliver and profit from.",
      entry: "A lead arrives: inbound request, referral, group company, network, tender or RFP, or marketing campaign.",
      steps: [
        ["MKT", "Lead sources and case studies", "Generate and pass leads (campaigns, LinkedIn, events, referrals) and keep case studies and service sheets ready for BD."],
        ["BD", "Log the lead in the pipeline", "Log the lead in the sales pipeline (CRM or tracker) with source, contact, service, channel, languages and expected size."],
        ["BD", "First call and NDA", "First call with the client. Sign an NDA before any client data, call recordings or volumes are shared."],
        ["BD", "Qualification scorecard", "Score the lead on the qualification scorecard (D01): budget, decision maker, need, timeline, fit with our services, languages and hours, data or licensing risks, strategic value."],
        ["EX", "Bid / no-bid decision", "Bid or no-bid decision for leads above the qualification threshold or with unusual risk (new country, new channel, new language, regulated industry)."]
      ],
      records: "Pipeline entry, signed NDA, qualification scorecard with decision.",
      exit: "G1: qualified opportunity with a named BD owner, or a recorded no-bid with the reason.",
      kpis: ["Lead-to-qualified rate"],
      deliverables: ["D01"]
    },
    {
      n: 2, name: "Discovery and requirements", short: "Discovery", owner: "BD", gate: "Requirements confirmed",
      purpose: "Understand exactly what the client needs before anyone prices it.",
      entry: "G1 passed.",
      steps: [
        ["BD", "Discovery workshop", "Run the discovery workshop with the client using the Discovery Questionnaire (D02). Invite Operations; invite IT, WFM and Quality when systems, volumes or quality terms are discussed."],
        ["CL", "Share volumes, processes, systems", "Share history and forecasts: contact volumes by channel, hour and day, average handle time, seasonality, current KPIs, scripts and process documents, systems and access rules."],
        ["OPS", "Operating model input", "Operating model: hours of operation, channels, languages, team structure, escalation paths, what the client keeps in-house."],
        ["WFM", "Volume and AHT assumptions", "Check volume and handle-time data and record the assumptions used for staffing."],
        ["IT", "Systems and integration check", "List systems (CRM, telephony, WhatsApp, email, client tools), who provides each, integration, security and data-location needs."],
        ["QA", "Quality expectations", "Capture the client's quality expectations: scorecard ownership, calibration with the client, sampling, critical errors."],
        ["LD", "Training needs and client content", "Capture training needs: knowledge complexity, who provides product content, client trainer availability, certification rules, expected time to proficiency."],
        ["BD", "Requirements summary signed", "Write the Requirements Summary (D03) and get the client's written confirmation (email is enough)."]
      ],
      records: "Completed Discovery Questionnaire, data received from the client, Requirements Summary confirmed by the client.",
      exit: "Client confirms the Requirements Summary in writing. Gaps are listed as assumptions with an owner.",
      kpis: ["Discovery turnaround"],
      deliverables: ["D02", "D03"]
    },
    {
      n: 3, name: "Solution design and pricing", short: "Solution and price", owner: "COM", gate: "G2 Deal review",
      purpose: "Design a solution we can deliver and price it with a known, approved margin.",
      entry: "Requirements confirmed.",
      steps: [
        ["OPS", "Solution design", "Draft the Solution Design (D04): operating model, shifts, team structure (agents per Team Leader), Quality and training model, reporting and governance."],
        ["WFM", "Capacity and staffing model", "Build the capacity and staffing model (D05): required agents from volume, AHT, service level, shrinkage and occupancy; Team Leaders, Quality, trainer and support ratios; ramp plan."],
        ["LD", "Training plan and cost input", "Training duration, nesting length, trainer effort and certification approach for the cost model (from the Agent Lifecycle SOP)."],
        ["HR", "Hiring feasibility and salaries", "Confirm hiring feasibility for the profile and languages, salary range, time to hire, and whether bench staff can be used."],
        ["IT", "Technology cost and lead time", "Technology cost and lead time: seats, PCs, headsets, licences, numbers, WhatsApp or telephony set-up."],
        ["FIN", "Cost model", "Build the cost model (D06): salaries and benefits, recruitment, training (paid or unpaid ramp), technology, facilities, overheads, management time, risk buffer."],
        ["COM", "Pricing model and margin", "Choose the pricing model (per FTE, per hour, per transaction or outcome, or mixed), set minimum volumes, ramp and training charges, payment terms, and calculate the margin."],
        ["COM", "Deal review", "Present the deal at the Deal Review (D07) with Finance, Operations and the Executive: price, margin, risks, assumptions, what we will not do."],
        ["EX", "Approve price and margin", "Approve the price and margin or send it back. Any deal below the minimum margin needs Executive approval in writing."]
      ],
      records: "Solution Design, capacity model, cost model, signed Deal Review approval.",
      exit: "G2: price, margin and delivery model approved by the Executive with Operations' agreement.",
      kpis: ["Approved margin"],
      deliverables: ["D04", "D05", "D06", "D07"]
    },
    {
      n: 4, name: "Proposal and negotiation", short: "Proposal", owner: "BD", gate: "Award",
      purpose: "Win the deal on the approved terms.",
      entry: "G2 approved.",
      steps: [
        ["BD", "Proposal", "Send the proposal (D08): understanding of the need, solution, implementation timeline, governance, KPIs and SLAs offered, price, assumptions, validity date."],
        ["MKT", "Proposal design and references", "Proposal design, company profile, case studies and references."],
        ["CL", "Questions and site visit", "Client questions, presentation or site visit, sometimes a pilot."],
        ["OPS", "Joins the presentation", "The Account Manager or Chief CX joins the solution presentation so the client meets who will run the account."],
        ["COM", "Negotiation within limits", "Negotiate within the approved limits. Any change to price, SLAs, penalties or scope goes back to the Deal Review."],
        ["CL", "Award or letter of intent", "Award the deal (award email, letter of intent or purchase order)."]
      ],
      records: "Proposal versions, negotiation log, award notice.",
      exit: "Written award from the client, or the deal is recorded as lost with the reason (feeds BD learning).",
      kpis: ["Win rate", "Sales cycle length"],
      deliverables: ["D08"]
    },
    {
      n: 5, name: "Contract", short: "Contract", owner: "LEG", gate: "G3 Contract signed",
      purpose: "Put everything that was agreed into a signed, enforceable contract.",
      entry: "Written award.",
      steps: [
        ["LEG", "Contract pack", "Prepare the contract pack (D09): master services agreement, statement of work, SLA and KPI schedule, pricing schedule, data protection and confidentiality terms, change control, termination and exit terms."],
        ["COM", "Commercial terms check", "Check that prices, minimums, ramp charges, penalties or credits, incentives, payment terms and invoicing rules match the approved deal."],
        ["OPS", "SLA and KPI check", "Confirm every SLA and KPI is measurable with the reports we will have, and achievable with the approved staffing."],
        ["FIN", "Billing terms and client set-up", "Confirm billing terms, currency, tax and invoicing schedule; set the client up in accounting."],
        ["CL", "Client legal review", "Client legal review and redlines."],
        ["EX", "Sign", "Authorised signatory signs. Signed copies are stored centrally and shared with the PM and Operations."]
      ],
      records: "Signed contract set stored centrally; contract summary sheet.",
      exit: "G3: contract signed by both sides. Work before signature only with written Executive approval.",
      notes: "Do not start recruitment before G3 unless the Executive approves the risk in writing (for example a letter of intent that commits the client to pay for hiring and training).",
      kpis: ["Contract turnaround"],
      deliverables: ["D09"]
    },
    {
      n: 6, name: "Sales-to-delivery handover", short: "Handover", owner: "PM", gate: "G4 Handover accepted",
      purpose: "Pass the full deal, not just the contract, to the team that will deliver it.",
      entry: "G3 signed. Within 3 working days of signature.",
      steps: [
        ["EX", "Assign PM and Account Manager", "Name the Project Manager for the launch and the Account Manager who will own the account afterwards."],
        ["COM", "Deal Handover Pack", "Prepare the Deal Handover Pack (D10): contract summary, requirements, solution design, capacity and cost model, promises made, client contacts and decision makers, open risks and assumptions."],
        ["PM", "Internal handover meeting", "Run the internal handover meeting with BD, Commercial, Operations, HR, L&D, Quality, IT, WFM and Finance. Walk through the pack line by line."],
        ["OPS", "Challenge and accept", "Operations challenges anything unclear or undeliverable now, before the client kick-off."],
        ["PM", "Handover acceptance signed", "PM and Account Manager sign the Handover Acceptance (part of D10). Open questions get an owner and a date."],
        ["BD", "Stays as relationship sponsor", "BD stays involved as relationship sponsor through go-live and hands the client contact to the Account Manager."]
      ],
      records: "Deal Handover Pack, meeting minutes, signed acceptance with open-item list.",
      exit: "G4: PM and Account Manager accept the handover in writing.",
      kpis: ["Handover on time"],
      deliverables: ["D10"]
    },
    {
      n: 7, name: "Kick-off and implementation plan", short: "Kick-off and plan", owner: "PM", gate: "Plan baselined",
      purpose: "Agree one plan, one timeline and one governance with the client.",
      entry: "G4 accepted.",
      steps: [
        ["PM", "Project charter", "Write the project charter (D11): scope, go-live date, milestones, team, budget, governance, success criteria."],
        ["PM", "Client kick-off meeting", "Client kick-off meeting: introductions, timeline, responsibilities, what we need from the client and by when (content, access, trainers, data)."],
        ["CL", "Name client contacts", "Name the client's project lead and owners for content, systems, quality and approvals."],
        ["PM", "Implementation plan and RAID log", "Implementation plan (D12) with one workstream per function, and a RAID log (risks, assumptions, issues, dependencies) reviewed every week."],
        ["LD", "Open the Account Pack", "Open the Account Pack checklist (Agent Lifecycle SOP Stage 0, A1 to A9) with an owner and date for each item."],
        ["HR", "Headcount request opened", "Receive the headcount request from Operations for the launch batch (Agent Lifecycle SOP Stage 1) and plan sourcing."],
        ["PM", "Weekly status with client", "Agree the weekly status meeting and report with the client."]
      ],
      records: "Project charter, implementation plan, RAID log, kick-off minutes.",
      exit: "Plan baselined and agreed by the client; every workstream has an owner and dates.",
      plug: "Agent Lifecycle SOP Stage 0 (Account Pack) and Stage 1 (Sourcing) start here.",
      kpis: ["Launch on time"],
      deliverables: ["D11", "D12"]
    },
    {
      n: 8, name: "Build and go-live readiness", short: "Build and ready", owner: "PM", gate: "G5 Go / no-go",
      purpose: "Build people, process, technology and reporting in parallel, and prove they are ready.",
      entry: "Plan baselined.",
      steps: [
        ["HR", "Recruit the launch batch", "People: recruit and onboard the launch batch (Agent Lifecycle SOP Stages 1 to 3), plus Team Leaders and Quality staff from the staffing model."],
        ["LD", "Account Pack, training, certification", "People: complete the Account Pack, train, nest and certify the launch batch (Agent Lifecycle SOP Stages 0 and 4 to 6)."],
        ["OPS", "Process SOPs and escalations", "Process: write and get client sign-off on the account's SOPs, call flows, scripts, escalation matrix and complaint handling."],
        ["QA", "Scorecard and calibration", "Quality: build the scorecard and critical errors, agree sampling, run a first calibration with the client (Account Pack A4)."],
        ["IT", "Systems, access, test calls", "Technology: seats, devices, telephony numbers and routing, CRM and client tools, access in two waves, security; end-to-end test calls and messages (D13)."],
        ["WFM", "Forecast, schedules, reports", "Reporting: forecast, schedules, real-time monitoring, and the daily, weekly and monthly reports the contract requires, tested with dummy data."],
        ["FIN", "Billing set-up", "Finance: billing set-up, purchase orders, cost centre, first invoice date."],
        ["CL", "Content, access, UAT sign-off", "Client: provide content and access on time; test and sign off (user acceptance)."],
        ["PM", "Go / no-go review", "Go-live readiness review (D14) with every workstream and the client. Each item is green with evidence or has an agreed workaround."]
      ],
      records: "Readiness checklist with evidence, client sign-offs (SOPs, UAT), certification records.",
      exit: "G5: go decision signed by the PM, Chief CX and client. No-go means a new date and a recovery plan.",
      plug: "Agent Lifecycle SOP Stages 1 to 6 run inside this stage for the launch batch.",
      kpis: ["Readiness at go/no-go"],
      deliverables: ["D13", "D14"]
    },
    {
      n: 9, name: "Go-live and hypercare", short: "Hypercare", owner: "PM", gate: "G6 Handover to Operations",
      purpose: "Launch safely, fix problems fast, and hand a stable account to Operations.",
      entry: "G5 go decision.",
      steps: [
        ["OPS", "Controlled go-live", "Go live in a controlled way where possible (part of the volume, some hours or channels first, then full)."],
        ["PM", "Hypercare plan and war room", "Hypercare (D15): daily stand-up with the client, issue log with owners, extra floor support, faster escalation. Default 30 days; ends on exit criteria, not on the calendar."],
        ["QA", "Intensive monitoring", "Intensive monitoring: new agents weekly at minimum (as in the Agent Lifecycle SOP), daily feedback on top errors."],
        ["LD", "Nesting support and refreshers", "Nesting support, quick refreshers on gaps, knowledge base updates the same day."],
        ["WFM", "Daily performance report", "Daily performance report against SLAs; re-forecast after the first two weeks of real data."],
        ["IT", "Priority IT support", "Priority support for system and telephony issues."],
        ["PM", "Hypercare exit review", "Hypercare exit review against criteria: SLAs met for an agreed period (default 2 weeks in a row), no open critical issues, reports accepted by the client, agents certified, SOPs current."],
        ["OPS", "Accept the account (BAU)", "Account Manager signs the Operations Acceptance (D16). The PM closes the project with a lessons-learned session."]
      ],
      records: "Hypercare issue log, daily reports, exit review, Operations Acceptance, lessons learned.",
      exit: "G6: Operations accepts the account as business as usual; PM is released.",
      plug: "Agent Lifecycle SOP Stage 5 (Nesting) and 6 (Certification) often finish here.",
      kpis: ["Days to stabilise", "First-month SLA attainment"],
      deliverables: ["D15", "D16"]
    },
    {
      n: 10, name: "Steady-state operations and governance", short: "Run", owner: "OPS", gate: "Monthly review",
      purpose: "Deliver the contract every day and prove it to the client every month.",
      entry: "G6 accepted.",
      steps: [
        ["OPS", "Run the floor", "Run the account to the contract SLAs and KPIs: staffing, real-time management, coaching, escalations."],
        ["WFM", "Forecast, schedule, report", "Forecast, schedule, adherence, and daily and weekly reports to the client."],
        ["QA", "Monitoring and client calibration", "Monitoring, coaching support and calibration, including calibration with the client."],
        ["LD", "Backfill batches and refreshers", "Backfill and growth batches, refresher and upskilling training, knowledge updates (Agent Lifecycle SOP Stages 4 to 9)."],
        ["HR", "Backfill hiring and people policies", "Backfill hiring, people policies, attendance, exits (Agent Lifecycle SOP Stages 1 to 3, 8, 10)."],
        ["OPS", "Governance calendar", "Governance calendar (D17): daily or weekly operations call, monthly business review (MBR) with KPIs, issues and actions; quarterly business review (QBR) with leadership on value, improvements and the roadmap."],
        ["FIN", "Invoice and collect", "Invoice on the agreed cycle with the agreed backup data; apply credits or penalties per contract; track collection."],
        ["OPS", "Account health score", "Monthly Account Health Score (D18): SLAs, quality, attrition, client satisfaction, margin, open risks. Red accounts get a recovery plan."]
      ],
      records: "Daily and weekly reports, MBR and QBR packs and minutes, invoices, health score.",
      exit: "Ongoing. Leaves this stage for change or renewal (Stage 11) or exit (Stage 12).",
      plug: "Agent Lifecycle SOP Stages 7 to 10 run continuously; Stages 1 to 6 run for every new batch.",
      kpis: ["SLA attainment", "Client satisfaction", "Account gross margin", "Invoice on time and DSO"],
      deliverables: ["D17", "D18"]
    },
    {
      n: 11, name: "Change, growth and renewal", short: "Grow and renew", owner: "OPS", gate: "G7 Renewal decision",
      purpose: "Handle changes safely, grow the account and renew it on good terms.",
      entry: "A change request from the client, a growth opportunity, or 90 days before the contract end.",
      steps: [
        ["CL", "Change request", "Client asks for a change: new service, channel, hours, volume, script, price or process."],
        ["OPS", "Change request and impact", "Log a Change Request (D19) and assess impact on staffing, cost, training, systems and SLAs with WFM, L&D, IT, Quality and Finance."],
        ["COM", "Price the change", "Price the change; contract amendment where scope or price changes. Small changes inside scope follow the account's own change process."],
        ["LD", "Knowledge update and training", "Train and update the knowledge base before the change goes live (minor changes: read receipt; changes to what agents say or do: quiz and Quality focus)."],
        ["BD", "Growth opportunities", "Use QBRs to propose growth: new lines of business, channels, languages or services, including L&D services."],
        ["COM", "Renewal review", "Renewal review 90 days before the end (D20): performance, margin, client satisfaction, risks; recommend renew, renegotiate or exit."],
        ["EX", "Renewal decision", "Approve the renewal position; Legal prepares the renewal or the exit notice."]
      ],
      records: "Change requests and approvals, amendments, renewal review and decision.",
      exit: "G7: renewed (back to Stage 10), renegotiated, or exit decided (Stage 12).",
      plug: "Extra headcount opens Agent Lifecycle SOP Stage 1; process changes go through Stage 7 knowledge updates.",
      kpis: ["Change request turnaround", "Renewal rate"],
      deliverables: ["D19", "D20"]
    },
    {
      n: 12, name: "Exit and transition-out", short: "Exit", owner: "OPS", gate: "Account closed",
      purpose: "Close or transfer an account cleanly: client served to the last day, people treated fairly, data returned, money collected, lessons kept.",
      entry: "Notice given by either side, contract end without renewal, or a client pause or termination.",
      steps: [
        ["LEG", "Confirm exit terms", "Confirm notice period, exit obligations, data return or deletion, and any final payments from the contract."],
        ["OPS", "Exit plan", "Exit plan (D21) agreed with the client: last day, volume ramp-down, knowledge transfer if another provider or the client takes over, communication to agents."],
        ["HR", "People plan and redeployment", "People plan: check other accounts and the internal pool first, then contract end per contract and labour law (Agent Lifecycle SOP Stage 10)."],
        ["IT", "Close access, return data", "Close all access, return equipment, return or delete client data with a written confirmation."],
        ["FIN", "Final invoice and collection", "Final invoice, credits, and collection of all amounts due."],
        ["LD", "Archive account knowledge", "Archive the Account Pack, materials and lessons so they can be reused for a similar account."],
        ["PM", "Closure report", "Account Closure Report (D22): results, what went well, what to change in sales, pricing, launch and delivery. Shared with the Executive and BD."]
      ],
      records: "Exit plan, data return or deletion confirmation, final invoice, closure report.",
      exit: "Account closed: client data returned or deleted, final invoice paid, people redeployed or released, closure report shared.",
      plug: "Agent Lifecycle SOP Stage 10 (exit and redeployment) for every agent on the account.",
      kpis: ["Redeployment rate"],
      deliverables: ["D21", "D22"]
    }
  ],

  // RACI per stage; columns = raciCols. Exactly one A per row.
  raciCols: ["EX", "BD", "COM", "LEG", "FIN", "PM", "OPS", "WFM", "HR", "LD", "QA", "IT", "CL"],
  raci: [
    ["C", "A/R", "I", "I", "I", "-", "I", "-", "-", "-", "-", "-", "C"],
    ["I", "A/R", "C", "-", "-", "-", "R", "C", "C", "C", "C", "C", "R"],
    ["R", "C", "A/R", "-", "R", "-", "R", "R", "C", "C", "C", "C", "-"],
    ["C", "A/R", "R", "I", "I", "-", "C", "-", "-", "-", "-", "-", "R"],
    ["R", "I", "R", "A/R", "C", "I", "C", "-", "-", "-", "-", "-", "R"],
    ["R", "R", "R", "-", "I", "A/R", "R", "C", "C", "C", "C", "C", "-"],
    ["I", "I", "I", "-", "I", "A/R", "R", "C", "R", "R", "C", "C", "R"],
    ["I", "I", "-", "-", "R", "A/R", "R", "R", "R", "R", "R", "R", "R"],
    ["I", "I", "-", "-", "-", "A/R", "R", "R", "C", "R", "R", "R", "C"],
    ["I", "I", "C", "-", "R", "-", "A/R", "R", "R", "R", "R", "C", "C"],
    ["A", "R", "R", "C", "C", "-", "R", "C", "C", "C", "C", "C", "R"],
    ["I", "I", "C", "R", "R", "R", "A/R", "C", "R", "R", "I", "R", "C"]
  ],

  handoffs: [
    ["H1", 1, "BD", "COM", "Qualified opportunity", "Qualification scorecard and NDA on file", "G1"],
    ["H2", 2, "BD", "OPS, WFM, IT, QA, L&D", "Client requirements for solution design", "Client confirmed the Requirements Summary in writing", "Stage 2 exit"],
    ["H3", 3, "COM", "BD", "Approved price and solution for the proposal", "Deal Review signed with margin and limits", "G2"],
    ["H4", 4, "BD", "LEG", "Award and agreed terms for the contract", "Written award; negotiation log matches the approved limits", "Award"],
    ["H5", 6, "COM / BD", "PM + Account Manager", "Deal Handover Pack", "Handover meeting held; acceptance signed; open items owned", "G4"],
    ["H6", 7, "Operations", "HR", "Headcount request for the launch batch", "Approved staffing model and start date (Agent Lifecycle SOP T03)", "Plan baselined"],
    ["H7", 8, "HR", "L&D", "New hires for training", "Signed HR-to-L&D handover sheet (Agent Lifecycle SOP T06)", "Agent SOP Stage 3"],
    ["H8", 8, "L&D / Quality", "Operations", "Certified agents for live work", "Certification signed (Agent Lifecycle SOP T09)", "Agent SOP Stage 6"],
    ["H9", 9, "PM", "Operations (Account Manager)", "Stable account in business as usual", "Hypercare exit criteria met; Operations Acceptance signed", "G6"],
    ["H10", 10, "Operations", "Finance", "Monthly billing data", "Volumes, hours or FTE and SLA results agreed with the client", "Monthly"],
    ["H11", 11, "Operations", "Commercial", "Renewal or change pack", "Performance, margin and client satisfaction summary", "G7"],
    ["H12", 12, "Operations", "HR, IT, Finance", "Exit plan actions", "Exit plan signed; dates fixed", "Account closed"]
  ],

  deliverables: [
    ["D01", "Lead qualification scorecard and bid / no-bid record", 1, "BD"],
    ["D02", "Discovery questionnaire (volumes, channels, hours, systems, quality, training)", 2, "BD"],
    ["D03", "Requirements summary (client-confirmed)", 2, "BD"],
    ["D04", "Solution design", 3, "Operations"],
    ["D05", "Capacity and staffing model", 3, "WFM"],
    ["D06", "Cost model", 3, "Finance"],
    ["D07", "Deal review and pricing approval form", 3, "Commercial"],
    ["D08", "Proposal template", 4, "BD"],
    ["D09", "Contract pack checklist (MSA, SOW, SLA, pricing, data protection, exit)", 5, "Legal"],
    ["D10", "Deal handover pack and handover acceptance", 6, "Commercial"],
    ["D11", "Project charter", 7, "PM"],
    ["D12", "Implementation plan and RAID log", 7, "PM"],
    ["D13", "Technology build and test checklist", 8, "IT"],
    ["D14", "Go-live readiness checklist (go / no-go)", 8, "PM"],
    ["D15", "Hypercare plan, issue log and exit criteria", 9, "PM"],
    ["D16", "Operations acceptance (handover to business as usual)", 9, "Operations"],
    ["D17", "Governance calendar and MBR / QBR templates", 10, "Operations"],
    ["D18", "Account health score", 10, "Operations"],
    ["D19", "Change request form", 11, "Operations"],
    ["D20", "Renewal review", 11, "Commercial"],
    ["D21", "Exit and transition-out plan", 12, "Operations"],
    ["D22", "Account closure and lessons-learned report", 12, "PM"]
  ],

  kpis: [
    ["Lead-to-qualified rate", "Qualified opportunities / leads logged", "BD", "Tracked, no target", "Quarterly"],
    ["Discovery turnaround", "Working days from G1 to client-confirmed requirements", "BD", "10 days or less", "Per deal"],
    ["Approved margin", "Deals signed at or above the minimum margin / all deals", "Commercial", "100%", "Per deal"],
    ["Win rate", "Deals won / proposals sent", "BD", "Tracked, set after 6 months", "Quarterly"],
    ["Sales cycle length", "Days from first contact to signature", "BD", "Tracked", "Per deal"],
    ["Contract turnaround", "Working days from award to signature", "Legal", "15 days or less", "Per deal"],
    ["Handover on time", "Handovers held within 3 working days of signature", "PM", "100%", "Per deal"],
    ["Launch on time", "Accounts live on the date agreed at kick-off", "PM", "90% or more", "Per launch"],
    ["Readiness at go/no-go", "Readiness items green with evidence / all items", "PM", "100% critical items", "Per launch"],
    ["Days to stabilise", "Days from go-live to hypercare exit", "PM + Ops", "30 days or less", "Per launch"],
    ["First-month SLA attainment", "SLAs met in the first full month / SLAs in contract", "Operations", "Set per account", "Per launch"],
    ["SLA attainment", "SLAs met / SLAs in contract", "Operations", "Per contract", "Monthly"],
    ["Client satisfaction", "Client rating at QBR or survey", "Operations", "4 of 5 or higher", "Quarterly"],
    ["Account gross margin", "Actual margin vs approved margin", "Finance", "At or above approved", "Monthly"],
    ["Invoice on time and DSO", "Invoices sent on schedule; days to collect", "Finance", "100%; per payment terms", "Monthly"],
    ["Change request turnaround", "Working days from request to decision", "Operations", "5 days or less", "Monthly"],
    ["Renewal rate", "Contracts renewed / contracts due", "Commercial", "Tracked", "Yearly"],
    ["Redeployment rate", "Agents moved to other accounts / agents on closed accounts", "HR", "Tracked", "Per closure"]
  ],

  timeline: [
    ["Win the deal (Stages 1 to 5)", "2 to 8 weeks", "Depends on the client; tenders take longer."],
    ["Handover and plan (Stages 6 to 7)", "1 week", "Handover within 3 working days of signature; kick-off in the same week."],
    ["Build and readiness (Stage 8)", "4 to 8 weeks", "Driven by hiring and training length in the Account Pack; can run faster with bench staff."],
    ["Hypercare (Stage 9)", "About 30 days", "Common range 2 to 6 weeks, up to 90 days for complex launches; ends on exit criteria."],
    ["Run (Stage 10)", "Contract term", "Renewal review starts 90 days before the end."]
  ],

  checklists: [
    { id: "g2", title: "G2 Deal review: before a price goes to the client", owner: "Commercial", items: [
      "Requirements confirmed by the client in writing",
      "Staffing model checked by WFM and Operations",
      "Hiring feasibility and salaries confirmed by HR",
      "Training and certification effort from L&D included in cost",
      "Technology cost and lead time from IT included",
      "Margin at or above the minimum, or Executive approval in writing",
      "Assumptions and exclusions written in the proposal"
    ]},
    { id: "g4", title: "G4 Handover: before the client kick-off", owner: "PM", items: [
      "Signed contract and schedules shared with PM and Operations",
      "Deal Handover Pack complete (D10)",
      "Every promise made in sales listed",
      "Client contacts and decision makers listed",
      "Internal handover meeting held with all functions",
      "Open questions have an owner and a date",
      "PM and Account Manager signed the acceptance"
    ]},
    { id: "g5", title: "G5 Go / no-go: before the first live contact", owner: "PM", items: [
      "Launch batch certified (Agent Lifecycle SOP Stage 6)",
      "Team Leaders and Quality in place",
      "SOPs, scripts and escalation matrix signed off by the client",
      "Scorecard agreed and first calibration done",
      "Systems, access and routing tested end to end",
      "Reports tested and agreed with the client",
      "Billing set up in Finance",
      "Hypercare plan and contacts agreed"
    ]},
    { id: "g6", title: "G6 Handover to Operations: end of hypercare", owner: "PM", items: [
      "SLAs met for the agreed period (default 2 weeks in a row)",
      "No open critical issues; others have owners",
      "Reports accepted by the client",
      "All agents certified; backfill plan in place",
      "SOPs and knowledge base current",
      "Governance calendar agreed (MBR, QBR)",
      "Lessons-learned session held",
      "Operations Acceptance signed"
    ]},
    { id: "exit", title: "Account closure", owner: "Operations", items: [
      "Exit plan agreed with the client",
      "Agents offered other accounts first; HR process followed",
      "All access closed and equipment returned",
      "Client data returned or deleted, confirmed in writing",
      "Final invoice sent and collected",
      "Account Pack and materials archived",
      "Closure report shared with Executive and BD"
    ]}
  ],

  // Open points for Mohamed / Hussein to confirm before v1.1
  assumptions: [
    ["Q1", "Commercial", "Is Commercial a separate team, or part of BD or Finance? The SOP treats it as a role (pricing, deal review, contract terms) that can sit in either."],
    ["Q2", "Project Manager", "Is there a PM role today? If not, who runs launches: someone from CX, BD, or a named PM per launch? The SOP needs one named PM per launch."],
    ["Q3", "Process owner", "Who owns this SOP: the Chief CX & Excellence Officer (proposed), the Deputy CEO, or a PMO?"],
    ["Q4", "Approvals", "Who approves bid / no-bid, price and margin, and who signs contracts? Is there a minimum margin or approval limits?"],
    ["Q5", "Legal", "Does the legal representative review every contract, or only non-standard ones? Is there a standard contract template?"],
    ["Q6", "Pricing model", "Which pricing models does Tech Source use (per FTE, per hour, per transaction, outcome-based)? Are training and ramp-up charged to the client?"],
    ["Q7", "Recruiting before signature", "Is hiring ever started before the contract is signed? Under what written approval?"],
    ["Q8", "Hypercare", "Is 30 days the right default for hypercare, and 2 weeks of met SLAs the right exit rule?"],
    ["Q9", "Account Manager", "Is the Account Manager a separate role from the operations or team lead role on each account?"],
    ["Q10", "Systems", "Is there a CRM or tracker for the sales pipeline, and a shared place to store contracts and handover packs?"],
    ["Q11", "Governance", "Do clients get MBRs and QBRs today? Who presents them?"],
    ["Q12", "Group accounts", "For accounts from group companies, which steps (proposal, negotiation) are shortened, and which gates still apply?"]
  ],

  glossary: [
    ["Account", "A client program Tech Source runs (one client, one or more lines of business)."],
    ["Gate (G1 to G7)", "A written decision point. The stage owner closes it with evidence; the next stage cannot start before it."],
    ["Bid / no-bid", "The decision whether a lead is worth pursuing, based on fit, capacity, risk and value."],
    ["Deal review", "The internal meeting where price, margin, solution and risks are approved before the client sees a price."],
    ["MSA / SOW", "Master Services Agreement (general legal terms) and Statement of Work (what exactly is delivered for this account)."],
    ["SLA", "Service Level Agreement: a measurable promise in the contract (for example answer 80% of calls within 20 seconds)."],
    ["Handover pack", "Everything Sales knows about the deal, written down for the delivery team."],
    ["RAID log", "A weekly list of Risks, Assumptions, Issues and Dependencies with owners."],
    ["Go / no-go", "The readiness review that decides whether the account goes live on the planned date."],
    ["Hypercare", "A short period after go-live with extra support, daily reviews and fast fixes, ending when exit criteria are met."],
    ["BAU", "Business as usual: the account runs under normal Operations management."],
    ["MBR / QBR", "Monthly and quarterly business reviews with the client."],
    ["Account Pack", "The account's inputs to the Agent Lifecycle SOP (hiring profile, curriculum, scorecard, KB, systems, targets, client obligations)."]
  ],

  sources: [
    ["Agent Lifecycle SOP (TS-LD-SOP-001)", "../"],
    ["COPC CX Standard Release 8.0", "https://www.copc.com/copc-standards/"],
    ["ISO 18295-1:2017 Customer contact centres", "https://www.iso.org/standard/64739.html"],
    ["Hypercare: definition, timeline and exit criteria (Supportbench)", "https://www.supportbench.com/?p=27690"],
    ["BPO client onboarding transition checklist (MangoApps)", "https://www.mangoapps.com/templates/tasks/bpo-client-onboarding-transition-checklist"],
    ["Infosys: transition planning, execution and closure", "https://www.infosys.com/services/cloud-cobalt/insights/documents/transforming-experience-service.pdf"]
  ]
};
