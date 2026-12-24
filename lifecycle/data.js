/* Agent Lifecycle SOP content (TS-LD-SOP-001). Author: Mohamed Omar, L&D Head.
   Account-agnostic: no client, agent or customer data belongs in this file. */
window.LC = {
  meta: {
    title: "Agent Lifecycle SOP",
    code: "TS-LD-SOP-001",
    version: "1.5 (draft for review)",
    author: "Mohamed Omar",
    authorRole: "Learning & Development Head",
    requestedBy: "Chief CX & Excellence Officer",
    updated: "24 Dec 2026",
    scope: "All Tech Source contact-center and BPO accounts (inbound, outbound, chat, WhatsApp, back office)"
  },
  roles: {
    HR: { name: "HR", color: "#b45309" },
    LD: { name: "L&D", color: "#1d4ed8" },
    QA: { name: "Quality", color: "#7c3aed" },
    OPS: { name: "Operations / TL", color: "#047857" },
    WFM: { name: "WFM / RTM", color: "#0e7490" },
    IT: { name: "IT", color: "#475569" },
    CL: { name: "Client", color: "#be185d" }
  },
  principles: [
    ["Same process, account-specific content", "The stages, gates and records are fixed. Skills, curriculum, scorecard and targets come from the account's Account Pack."],
    ["Verify before the customer", "No agent handles live customers alone before passing certification against written, objective thresholds."],
    ["One owner per stage", "Others are consulted or informed; the owner closes the gate."],
    ["Evidence, not opinion", "Every gate decision is backed by a record (test score, evaluation ID, signed checklist)."],
    ["Fair, documented people decisions", "Warnings, promotions and exits follow HR policy and Egyptian labour law; this SOP never replaces them."],
    ["Close the loop", "Exit, QA and attrition data feed back into hiring profiles and training every quarter."]
  ],
  phases: [
    {
      id: "hire",
      name: "Attract and hire",
      stages: [0, 1, 2, 3]
    },
    {
      id: "ready",
      name: "Get ready",
      stages: [4, 5, 6]
    },
    {
      id: "perform",
      name: "Perform, grow or leave",
      stages: [7, 8, 9, 10]
    }
  ],
  stages: [
    {
      n: 0,
      name: "Account readiness",
      short: "Account Pack",
      owner: "LD",
      gate: "A1, A2 signed; full pack before training",
      purpose: "Sourcing starts once the hiring profile (A1) and selection toolkit (A2) are signed; the rest of the Account Pack is built in parallel with hiring and signed before the first training day. This is the only place where account-specific content enters the lifecycle; every later stage reads from it.",
      entry: "A new account is signed, an existing account adds a line of business, or the client changes its process.",
      steps: [
        ["LD", "Open the Account Pack checklist (T01) and assign an owner and due date to each item A1 to A9."],
        ["LD", "Build the hiring profile (A1) with Operations: minimum skills to hire, thresholds and knock-out criteria."],
        ["QA", "Prepare the scorecard, critical errors, pass marks, monitoring frequency and calibration plan (A4)."],
        ["IT", "List every system and the access request template for the account (A6), including who owns each user type (IT or WFM/RTM)."],
        ["OPS", "Set live KPIs and the lighter nesting ramp targets (A7)."],
        ["OPS", "Account Manager confirms client obligations and approvals (A9) and signs off the pack before the first training day."]
      ],
      records: "Account Pack with version numbers and owners; risk log for missing items.",
      exit: "A1 and A2 signed before sourcing starts. All nine items exist with a version and an owner, and the pack is signed off, before the first training day.",
      notes: "The pack is reviewed every quarter and whenever the client changes a product, price, script or process. A change to what agents say or do triggers re-verification (Stage 7).",
      kpis: [],
      templates: ["T01", "T02"]
    },
    {
      n: 1,
      name: "Headcount request and sourcing",
      short: "Sourcing",
      owner: "HR",
      gate: "Candidates booked",
      purpose: "Find enough of the right candidates, on time, for the requested batch.",
      entry: "Account Pack A1 to A3 approved; WFM raises a headcount request from the capacity plan, or after it decides to backfill an open seat.",
      steps: [
        ["WFM", "Submit the Headcount Request Form (T03): number of agents, language, shift, start date, reason (launch, growth, backfill), budget line."],
        ["HR", "Check the internal pool first: idle or bench staff, agents on other accounts who asked to move, former agents eligible for rehire. Internal candidates still pass Stage 2."],
        ["HR", "Plan sourcing for 1.2 to 1.5 times the needed seats per batch to cover no-shows and drop-outs (adjust from the account's history after two batches)."],
        ["HR", "Publish the job ad from the account's hiring profile, never a generic template, and open referral channels."]
      ],
      records: "Approved request, sourcing plan, candidate pipeline sheet.",
      exit: "Enough screened candidates booked for assessment to fill the batch on the requested date.",
      kpis: ["Time to fill", "Recruitment on-time"],
      templates: ["T03"]
    },
    {
      n: 2,
      name: "Selection and offer",
      short: "Selection",
      owner: "HR",
      gate: "Offers signed",
      purpose: "Hire only candidates who meet every minimum skill in the account's hiring profile. HR runs the process; Operations (the hiring manager) decides fit; L&D scores the assessments; the client joins only where the contract gives it that right.",
      entry: "Candidates booked for assessment.",
      steps: [
        ["HR", "Screening: CV and phone screen against the knock-out criteria in the hiring profile."],
        ["LD", "Assessment: the account's tests (language, typing, systems literacy, situational judgment) scored against the hiring profile thresholds. Use at least two methods, as COPC recommends."],
        ["LD", "Role play with Operations: one scenario from the selection toolkit, scored with its rubric."],
        ["OPS", "Final interview with HR: attitude, availability, shift fit, motivation. Operations gives the final hire or no-hire on fit."],
        ["CL", "Client interview or approval, only where the contract requires it (Account Pack A9): after the Operations interview, so the client sees only candidates Tech Source already accepts."],
        ["HR", "Decision with Operations: hire only if every minimum skill is met and Operations accepts the candidate; HR confirms and records it. A failed knock-out is overridden only with written approval from the Chief CX & Excellence Officer."],
        ["HR", "Offer and pre-employment: offer letter, documents, background or medical checks the account requires. The employment contract is signed after go-live (Stage 7)."]
      ],
      records: "Scored assessment sheet per candidate (T04), interview notes, offer acceptance. Unsuccessful candidates stay in the pool for 6 months.",
      exit: "Signed offers for the batch plus a reserve list.",
      kpis: ["Selection pass rate", "Show-up rate"],
      templates: ["T02", "T04"]
    },
    {
      n: 3,
      name: "Onboarding and HR handover",
      short: "Onboarding",
      owner: "HR",
      gate: "Handover signed",
      purpose: "Day 1 ready: employee file complete, training access working, batch formally handed to L&D.",
      entry: "Signed offers. Timing: day 1, before training starts.",
      steps: [
        ["HR", "Complete the employee file and payroll set-up; agent signs code of conduct, confidentiality and data-protection undertakings."],
        ["HR", "Access wave 1 (training access): send IT the access request as soon as offers are accepted, listing each new hire and the training systems from Account Pack A6 (KB, CRM sandbox, training materials; company email only if the account uses it during training). No live customer systems in wave 1."],
        ["IT", "Deliver wave 1 access at least 1 working day before day 1."],
        ["LD", "Training readiness: before day 1, confirm with Facility and IT that the training room, seats and enough working PCs for training and shadowing are ready, and that every login works."],
        ["LD", "Test every login on day 1."],
        ["HR", "Company induction: structure, policies, attendance, leave, penalties regulation, grievance channel."],
        ["HR", "Formal handover to L&D with the Handover Sheet (T06): names, IDs, contacts, assessment scores, known needs. L&D signs receipt."],
        ["OPS", "Assign each agent a buddy from the account's tenured agents."]
      ],
      records: "Employee file checklist (T05), IT access log, signed handover sheet (T06).",
      exit: "Every agent has working training logins and a signed handover; L&D accepts the batch.",
      kpis: ["Show-up rate"],
      templates: ["T05", "T06"]
    },
    {
      n: 4,
      name: "Initial training and shadowing",
      short: "Training + shadowing",
      owner: "LD",
      gate: "Exam + shadowing",
      purpose: "Build the knowledge and skills the account needs, verified by an exam and a role play.",
      entry: "Signed handover. Duration as set in the account's curriculum (A3).",
      steps: [
        ["LD", "Deliver the curriculum in four blocks: company and customer, product and process, systems (in sandbox), skills (soft skills, sales or service technique, objections, compliance)."],
        ["LD", "Use the account's real materials: recorded calls, live KB, sandbox systems. At least 30% of class time is practice, not lecture."],
        ["LD", "Daily quiz. Below 70% on two days in a row means a remediation session the next morning."],
        ["LD", "Access wave 2 (go-live access): 3 working days before shadowing, send the go-live list to the account's access owner (IT, or WFM/RTM where they manage telephony and CRM users), CC HR and the Team Leader. Only agents still in training and on track. Covers company email and groups, telephony or dialer extension, live CRM, client systems."],
        ["IT", "Deliver wave 2 by the end of the last training day; L&D tests logins before shadowing starts."],
        ["LD", "Any agent who leaves training is reported to IT the same day and wave 1 access is closed."],
        ["LD", "End-of-training exam (pass mark from the Account Pack, default 80%; price and compliance questions must be right) plus one scored role play."],
        ["LD", "Shadowing after the exam and before nesting: new hires sit with certified agents on live work to observe, then debrief with the trainer. Length set in Account Pack A3, commonly 1 to 3 days. Shadowing is part of training, not a separate stage: L&D still owns the agent and nothing is handled alone yet."],
        ["LD", "Log attendance daily; more than the allowed absence (default 1 day) means joining the next batch."]
      ],
      records: "Attendance, daily quiz, exam and role-play results, trainer notes per agent (T07).",
      exit: "Exam passed and shadowing completed. One retake within 48 hours; a second fail goes to an L&D and Operations review (extra training, another account, or release in probation).",
      kpis: ["Training pass rate"],
      templates: ["T07", "T18"]
    },
    {
      n: 5,
      name: "Nesting",
      short: "Nesting",
      owner: "OPS",
      gate: "Ramp targets met",
      purpose: "A protected period of live work with extra support and lighter targets.",
      entry: "Exam passed. The length is set per account in the Account Pack (A8), from a few days for a simple account to several weeks for a complex one, and can be shortened when the business needs agents live sooner. It is a maximum: agents leave nesting when they meet the exit criteria, not when the days run out.",
      steps: [
        ["OPS", "Agents take live work in a protected group near an experienced Team Leader or nesting coach, at no more than 1 coach to 8 agents."],
        ["LD", "On the first nesting day, send the nesting notification (T18) to WFM/RTM, CC the Team Leader and Account Manager: name and ID, batch, training start, nesting start, shift, mentor, access needed. List the rest of the batch still in shadowing so their access is ready."],
        ["WFM", "Mark the agent as Nesting in schedules and reports so their numbers stay out of team productivity and KPIs until certified."],
        ["OPS", "Targets follow the nesting ramp in the Account Pack (A7). Example only: about 60 to 70% of target at the start, rising towards full target by the end of nesting."],
        ["QA", "Monitor every nesting agent at least weekly with the account's scorecard (COPC: weekly in the first month)."],
        ["OPS", "Daily 15-minute huddle on the top errors of the day."],
        ["LD", "Targeted refreshers for gaps that repeat across the batch."],
        ["OPS", "Keep a Nesting Tracker per agent (T08): daily volume, QA, key KPIs, attendance, coaching notes."]
      ],
      records: "Nesting tracker, evaluation IDs, coaching log.",
      exit: "Nesting exit criteria in the Account Pack (A8) met, and the agent is nominated for certification. Not met by the end of the set period: extend once (length set by the account) with coaching on the weakest scorecard line; a second miss goes to probation review.",
      notes: "Neither COPC nor ISO 18295 sets a nesting length, so each account sets its own; in the industry it ranges from a few days to about 4 weeks depending on complexity and business pressure. What matters is meeting the exit criteria. COPC requires verification before agents work alone and weekly monitoring of new agents in their first month.",
      kpis: ["Nesting graduation", "Speed to proficiency"],
      templates: ["T08", "T18"]
    },
    {
      n: 6,
      name: "Certification",
      short: "Certification",
      owner: "QA",
      gate: "Certified",
      key: true,
      purpose: "The one hard gate: no agent handles customers alone before it.",
      entry: "Nominated from nesting.",
      steps: [
        ["QA", "Use the components in Account Pack A8. Default: 3 live evaluated interactions plus 1 role play (a hard objection, a full transaction end to end, system logging)."],
        ["QA", "Count only eligible interactions as the account defines them (for example longer than 1 minute or reaching the offer), picked at random, never chosen by the agent or Team Leader."],
        ["OPS", "Agent works without prompting while a Team Leader or Quality specialist listens live or reviews recordings, and may stop the test on a critical error."],
        ["QA", "Pass: each interaction at or above the account's pass mark (default 85%) with no critical error."],
        ["QA", "Conditional pass when eligible traffic is short: one live interaction replaced by an extra role play, confirmed by 2 random live evaluations in the first 2 weeks."],
        ["QA", "Fail: back to nesting with a coaching plan; one re-certification within 5 working days. A second fail goes to probation review with HR."],
        ["WFM", "Switch the agent from Nesting to Live operations in reports on the certification date."],
        ["WFM", "Handover to WFM: certified agents are added to the schedule and the real-time plan before they take live work alone."]
      ],
      records: "Certification form (T09) signed by Quality and the Account Manager, evaluation IDs. Live customer access opened in full only now.",
      exit: "Signed certificate. COPC requires verification before the job, after any program change, and at least once a year.",
      kpis: ["First-time certification"],
      templates: ["T09"]
    },
    {
      n: 7,
      name: "Live operations, QA and coaching",
      short: "Live operations",
      owner: "OPS",
      gate: "Ongoing",
      purpose: "Keep quality at standard through monitoring, fast coaching and calibration.",
      entry: "Certified.",
      steps: [
        ["HR", "Sign the employment contract with each agent after go-live, when the agent starts live work."],
        ["QA", "Monitoring (COPC minimums): every agent at least monthly; new agents weekly in their first month; each interaction type at least quarterly; one side-by-side and one remote session per agent per quarter."],
        ["QA", "Pick samples at random from the account's contact log, never by the agent."],
        ["OPS", "Every failed evaluation gets 1-to-1 coaching within 48 hours (default; the account can set its own), then a follow-up evaluation of the agent's next eligible interaction."],
        ["OPS", "Coach a sample of passed evaluations too, to reinforce good behaviour."],
        ["OPS", "Repeated critical errors follow a ladder: (1) coaching and follow-up evaluation, (2) extra evaluations and a written plan, (3) off live work for retraining and re-certification, (4) review with Team Leader, HR and the CX head. A clean period moves one step down."],
        ["QA", "Calibrate every evaluator (Quality and Team Leaders) at least quarterly against a reference score, attribute by attribute."],
        ["LD", "Knowledge changes: minor changes need a read receipt; changes to what agents say or do need a short quiz (pass 80%) and a two-week Quality focus."],
        ["WFM", "Schedules, adherence and real-time management for every certified agent; MIS reports the KPIs that Quality and the Team Leader use. Quality findings go to the Team Leader for coaching and to L&D for refreshers."]
      ],
      records: "Evaluation IDs in the QA tool, coaching log (T10), calibration results (T11), knowledge-update quiz results.",
      exit: "Ongoing stage.",
      notes: "Who coaches: the Team Leader owns 1-to-1 coaching. Quality monitors, calibrates, coaches the Team Leaders on how to coach and observes a sample of sessions; it coaches agents directly only for account-wide errors or when the Team Leader is absent. L&D runs refreshers when an error repeats across teams. COPC requires a documented coaching plan but does not say who delivers it.",
      kpis: ["Coaching SLA", "Calibration score"],
      templates: ["T10", "T11"]
    },
    {
      n: 8,
      name: "Performance Management",
      short: "Performance",
      owner: "OPS",
      gate: "Monthly review",
      purpose: "A fair, documented monthly view of each agent, with support before sanctions.",
      entry: "Agent in live operations.",
      steps: [
        ["OPS", "Monthly agent scorecard with the account's weighted KPIs (quality, productivity or conversion, AHT, adherence, attendance)."],
        ["OPS", "Monthly 1-to-1: results, one strength, one goal, support needed. Signed by both (T12)."],
        ["OPS", "Bands: Exceeds, Meets, Below. Two months Below in a row triggers a PIP (T13) agreed with HR. The PIP length follows the company's HR policy and penalties regulation (commonly 30 to 90 days); no law fixes it."],
        ["HR", "PIP outcome: pass, extend once, or HR disciplinary or exit route. Probation reviews at the end of months 1, 2 and 3 use the same evidence."],
        ["OPS", "Recognise monthly top performers; results feed the talent pool."],
        ["OPS", "Stay interviews with tenured agents at any time, not only around a PIP, with HR; act on what they raise."],
        ["HR", "Quarterly engagement pulse (eNPS) per account; action plan with Operations, recognition and team activities."]
      ],
      records: "Monthly scorecard, signed 1-to-1 forms, PIP documents, probation decisions.",
      exit: "Monthly cycle.",
      kpis: ["Monthly attrition"],
      templates: ["T12", "T13"]
    },
    {
      n: 9,
      name: "Development and promotion",
      short: "Development",
      owner: "LD",
      gate: "Promotion panel",
      purpose: "Grow leaders from inside with the same fair rules for everyone.",
      entry: "Agent in live operations and in good standing.",
      steps: [
        ["LD", "Career path for every account: Agent, Senior Agent or SME, Team Leader. Specialist tracks: Quality Specialist, Trainer, Workforce Analyst."],
        ["HR", "Eligibility (defaults): 6 months on the account, Meets or Exceeds in 3 of the last 4 months, no active warning or PIP, certification current."],
        ["LD", "Selection: internal posting, case, role play, panel with Operations, HR and L&D (T14)."],
        ["LD", "Readiness programme for promoted staff (coaching, KPI management, people policies) within their first 60 days."],
        ["LD", "Individual development plans for the talent pool, reviewed quarterly (T15)."],
        ["WFM", "A promotion opens a seat on the account: WFM decides whether to backfill it (back to Stage 1) or close it."]
      ],
      records: "Eligibility check, assessment results, promotion letter, development plan.",
      exit: "Promotion letter or development plan.",
      kpis: ["Internal promotion rate"],
      templates: ["T14", "T15"]
    },
    {
      n: 10,
      name: "Exit and offboarding",
      short: "Exit",
      owner: "HR",
      gate: "Clearance done",
      purpose: "Leave cleanly, keep the learning, close every access.",
      entry: "Resignation, termination, end of contract or account closure.",
      steps: [
        ["HR", "Resignation in writing; confirm notice period per contract and labour law."],
        ["OPS", "Retention conversation within 48 hours when the agent is in good standing."],
        ["HR", "Termination only through HR's disciplinary procedure with documented evidence. Operations never terminates directly."],
        ["HR", "Account shrinkage or closure: WFM gives the surplus list; HR offers seats on other accounts first, with L&D cross-skilling, and ends a contract only where no seat is found, per labour law (Account Lifecycle SOP Stage 11 change playbook)."],
        ["HR", "Exit interview for every leaver (by HR, not the direct Team Leader) with reason codes (T16)."],
        ["IT", "Revoke all access on the last working day; the same hour for terminations. Equipment, badge and client data returned."],
        ["OPS", "Hand open follow-ups and customer promises to the Team Leader."],
        ["HR", "Final settlement and rehire flag (eligible, eligible with conditions, not eligible)."],
        ["WFM", "Seat decision: every exit opens a seat; WFM decides within the capacity plan whether to backfill it (back to Stage 1) or close it."]
      ],
      records: "Resignation or termination letter, exit interview, access revocation log, clearance form (T17), rehire flag.",
      exit: "Clearance form complete.",
      notes: "Feedback loop: HR reports exit reasons and early-attrition patterns to L&D and Operations every quarter to update the hiring profile and training. Every exit and promotion opens a seat that goes to WFM's seat decision.",
      kpis: ["90-day attrition", "Exit interview coverage"],
      templates: ["T16", "T17"]
    }
  ],
  raci: [
    ["C", "A/R", "R", "R", "C", "R", "C"],
    ["A/R", "C", "I", "R", "I", "I", "R"],
    ["A/R", "R", "C", "R", "C", "I", "I"],
    ["A/R", "R", "I", "C", "I", "R", "I"],
    ["I", "A/R", "C", "C", "C", "C", "I"],
    ["I", "R", "R", "A/R", "I", "I", "C"],
    ["I", "R", "A/R", "C", "C", "I", "I"],
    ["I", "C", "R", "A/R", "I", "I", "R"],
    ["R", "C", "R", "A/R", "I", "I", "C"],
    ["R", "A/R", "C", "R", "I", "I", "C"],
    ["A/R", "I", "I", "R", "I", "R", "R"]
  ],
  raciCols: ["HR", "L&D", "Quality", "Operations", "Client", "IT", "WFM"],
  pack: [
    ["A1", "Hiring profile", "Minimum skills to hire with thresholds (language, typing, systems literacy, sales or service aptitude), knock-out criteria, preferred background", "L&D + Operations", "Account Manager, client if the contract requires"],
    ["A2", "Selection toolkit", "Tests, role-play scenarios, interview guide and scoring rubric aligned to A1", "L&D", "HR + Account Manager"],
    ["A3", "Curriculum and agenda", "Day-by-day training plan, objectives, materials, assessments, nesting plan", "L&D", "Account Manager, client where it controls content"],
    ["A4", "Scorecard and standards", "Evaluation form, critical errors, pass marks, monitoring frequency, calibration plan", "Quality", "Account Manager, client where it controls the form"],
    ["A5", "Knowledge base", "Products and services, prices, offers, scripts, FAQs, policies, escalation paths", "L&D + Operations", "Account Manager"],
    ["A6", "Systems and access list", "Every system (CRM, telephony, chat, email, KB, QA tool), who creates each user (IT or WFM/RTM), access request template, sandbox", "IT", "Account Manager"],
    ["A7", "Targets and KPIs", "Live KPIs (AHT, conversion, QA, adherence) and the lighter nesting ramp", "Operations", "Account Manager"],
    ["A8", "Nesting and certification criteria", "Nesting length (maximum) and exit criteria, certification components (exam, role play, live evaluations), thresholds, retake rule", "Quality + L&D", "Chief CX & Excellence Officer"],
    ["A9", "Client obligations", "Contractual SLAs, background checks, confidentiality, data rules, client approvals", "Account Manager", "Account Manager"]
  ],
  access: [
    ["Wave 1: training systems", "HR", "IT", "When offers are accepted", "1 working day before day 1"],
    ["Wave 2: live systems", "L&D", "Access owner: IT or WFM/RTM (CC HR, TL)", "3 working days before shadowing", "End of last training day"],
    ["Nesting status in reports", "L&D (T18)", "WFM/RTM (CC TL, AM)", "First nesting day", "Same day"],
    ["Drop-out closure", "L&D", "IT (CC HR)", "Same day the agent leaves training", "Same day"],
    ["Exit closure", "HR", "IT", "Notice of last working day", "Last working day (same hour if terminated)"]
  ],
  kpis: [
    ["Time to fill", "Days from approved request to signed offers", "HR", "21 days or less", "Per batch"],
    ["Recruitment on-time", "Batches started on the requested date / all batches", "HR", "95% or more", "Quarterly"],
    ["Selection pass rate", "Candidates hired / candidates assessed", "HR", "Tracked, no target", "Per batch"],
    ["Show-up rate", "Agents present on day 1 / offers accepted", "HR", "90% or more", "Per batch"],
    ["Training pass rate", "Agents passing the exam / agents who started", "L&D", "85% or more", "Per batch"],
    ["Nesting graduation", "Agents certified / agents entering nesting", "L&D + Ops", "90% or more", "Per batch"],
    ["First-time certification", "Certified on first attempt / candidates tested", "Quality", "80% or more", "Per batch"],
    ["Speed to proficiency", "Days from training start to first month at full targets", "L&D + Ops", "Set per account", "Per batch"],
    ["Coaching SLA", "Failed evaluations coached within SLA / all failed", "Ops", "95% or more", "Weekly"],
    ["Calibration score", "Evaluator agreement with reference, by attribute", "Quality", "90% or more", "Quarterly"],
    ["90-day attrition", "Leavers within 90 days of start / starters", "HR", "30% or less", "Monthly"],
    ["Monthly attrition", "Leavers in month / average headcount", "HR", "Set per account", "Monthly"],
    ["Internal promotion rate", "Leadership roles filled internally / all filled", "L&D", "60% or more", "Yearly"],
    ["Exit interview coverage", "Exit interviews done / leavers", "HR", "90% or more", "Quarterly"],
    ["Backfill time", "Days from a seat opening to a new agent in live operations", "WFM + HR", "Tracked", "Monthly"]
  ],
  templates: [
    ["T01", "Account Pack checklist (A1 to A9)", 0, "L&D"],
    ["T02", "Hiring profile: minimum skills to hire", 2, "L&D + Ops"],
    ["T03", "Headcount request form", 1, "Ops"],
    ["T04", "Candidate assessment and interview scoresheet", 2, "HR + L&D"],
    ["T05", "Day-1 onboarding checklist and IT access request", 3, "HR + IT"],
    ["T06", "HR to L&D handover sheet", 3, "HR"],
    ["T07", "Training attendance, daily quiz and exam tracker", 4, "L&D"],
    ["T08", "Nesting tracker and nesting exit form", 5, "Ops"],
    ["T09", "Certification form", 6, "Quality"],
    ["T10", "Coaching log and follow-up evaluation", 7, "Ops"],
    ["T11", "Calibration record", 7, "Quality"],
    ["T12", "Monthly agent scorecard and 1-to-1 form", 8, "Ops"],
    ["T13", "Performance Improvement Plan", 8, "Ops + HR"],
    ["T14", "Promotion eligibility and assessment form", 9, "L&D"],
    ["T15", "Individual development plan", 9, "L&D"],
    ["T16", "Exit interview form with reason codes", 10, "HR"],
    ["T17", "Offboarding clearance and access revocation", 10, "HR + IT"],
    ["T18", "Nesting and go-live notification to WFM/RTM", 5, "L&D"]
  ],
  checklists: [
    {
      id: "batch",
      title: "Before a batch starts training",
      owner: "L&D",
      items: ["Account Pack A1 to A3 approved and current", "Signed handover sheet received from HR", "All training logins tested for every agent", "Training room, headsets and recorded calls ready", "Buddies assigned and briefed", "Nesting coach and dates confirmed with Operations"]
    },
    {
      id: "golive",
      title: "Before shadowing and nesting",
      owner: "L&D",
      items: ["Go-live list sent 3 working days before shadowing (only agents continuing)", "Live access delivered and tested (email, extension, live CRM, client systems)", "Nesting notification (T18) sent to WFM/RTM", "Agents marked as Nesting in reports", "Mentor and shift confirmed for each agent"]
    },
    {
      id: "alone",
      title: "Before an agent goes live alone",
      owner: "Quality",
      items: ["Exam and role play passed", "Nesting exit criteria met (Account Pack A8)", "Certification interactions picked at random from eligible traffic", "No critical error; each interaction at or above pass mark", "Certificate signed by Quality and the Account Manager", "Agent switched to Live operations in reports"]
    },
    {
      id: "exit",
      title: "Last working day",
      owner: "HR",
      items: ["Exit interview done and reason coded", "All system access revoked and logged", "Equipment, badge and client data returned", "Open customer follow-ups handed over", "Final settlement and rehire flag recorded"]
    }
  ],
  glossary: [
    ["Account", "A client program Tech Source runs (one client, one or more lines of business)."],
    ["Account Pack", "The account's own inputs to this SOP: hiring profile, curriculum, scorecard, KB, systems, targets, client approvals."],
    ["Minimum skills to hire", "The account's written list of skills and thresholds a candidate must meet."],
    ["Shadowing", "New agents sit with certified agents on live work to observe before taking calls."],
    ["Nesting", "A protected period after training where new agents take live work with extra support and lighter targets."],
    ["Certification", "The formal check that an agent meets the account's standard before working alone."],
    ["Live operations", "The agent works the account's live queue independently against full targets. Contact centres often call this production."],
    ["Critical error", "A scorecard item that fails the whole evaluation (customer, business or compliance critical)."],
    ["Calibration", "Evaluators score the same interaction and compare to a reference to keep scoring consistent."],
    ["PIP", "Performance Improvement Plan: written goals, support and timeline agreed with the agent."],
    ["WFM / RTM", "Workforce and real-time management: schedules, real-time adherence, agent status in reports, and on some accounts telephony users."],
    ["Speed to proficiency", "Days from start of training until the agent first meets full live targets."],
    ["Least privilege", "Each person holds only the access their current stage needs."],
    ["Seat decision", "WFM's decision, each time a seat opens (resignation, termination, promotion), to hire again through a backfill request or close the seat."]
  ],
  sources: [
    ["COPC CX Standard Release 8.0", "https://www.copc.com/copc-standards/"],
    ["COPC: recruiting, hiring and training best practices", "https://www.copc.com/part-2-call-center-best-practices-for-recruiting-hiring-and-training/"],
    ["ISO 18295-1:2017 Customer contact centres", "https://www.iso.org/standard/64739.html"],
    ["Call Centre Helper: what is nesting", "https://www.callcentrehelper.com/what-is-nesting-219108.htm"]
  ]
};
