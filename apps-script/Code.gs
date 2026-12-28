/**
 * QA Scorecard – Google Sheet storage.
 * Paste this into Extensions > Apps Script of the evaluations Google Sheet,
 * change ACCESS_KEY, then Deploy > New deployment > Web app
 * (Execute as: Me, Who has access: Anyone). Put the web app link and the key
 * in the tool's Settings page.
 * After changing this code later: Deploy > Manage deployments > Edit (pencil)
 * > Version: New version > Deploy. The link stays the same.
 */
const ACCESS_KEY = 'CHANGE-ME';
// Email each agent their result right after a real or feedback-only evaluation is saved (not tests,
// calibration or role-plays). Only agents with an email in the Roster tab (column D) get one.
// The email carries the evaluator's name; replies go to the evaluator's email (Roster column D), who also gets a copy.
// Set to false to stop all emails.
const EMAIL_AGENTS = true;
const SHEET_NAME = 'Evaluations';
const ROSTER_NAME = 'Roster';
const COLUMNS = ['Saved at', 'ID', 'Form', 'Agent', 'Evaluator', 'Evaluation date', 'Interaction date',
  'Odoo ref', 'Interaction type', 'Outcome', 'Duration', 'KB version', 'Calibration sample',
  'NC score', 'CC accuracy', 'EU accuracy', 'BC accuracy', 'Critical errors', 'Final score', 'Result',
  'Missed items', 'Strengths', 'Areas to improve', 'Coaching', 'Record (JSON)', 'Purpose', 'Test', 'Customer phone', 'Edited at', 'Edited by', 'Emailed to agent'];
// Bumped with every change the page depends on; the page warns when the deployed script is older.
const SCRIPT_BUILD = '2026-12-28.1';
const DELETED_NAME = 'Deleted';
const KB_NAME = 'KB Log';
const KB_COLUMNS = ['No', 'Logged at', 'Effective from', 'Type', 'What changed', 'Logged by'];
const JSON_COL = 25; // 'Record (JSON)'; newer columns are added after it so older sheets keep working

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(COLUMNS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, COLUMNS.length).setFontWeight('bold');
  }
  return sh;
}

function roster_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(ROSTER_NAME);
  if (!sh) {
    sh = ss.insertSheet(ROSTER_NAME);
    sh.appendRow(['Name', 'Role (Agent / Evaluator)', 'Active (Yes / No)', 'Email']);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, 4).setFontWeight('bold');
  }
  if (!sh.getRange(1, 4).getValue()) sh.getRange(1, 4).setValue('Email').setFontWeight('bold');
  if (!sh.getRange(1, 5).getValue()) sh.getRange(1, 5).setValue('Days off (e.g. Fri, Sat)').setFontWeight('bold');
  if (!sh.getRange(1, 6).getValue() || sh.getRange(1, 6).getValue() === 'New hire (Yes / No)') sh.getRange(1, 6).setValue('Certified date (YYYY-MM-DD)').setFontWeight('bold');
  if (!sh.getRange(1, 10).getValue()) sh.getRange(1, 10).setValue('Old names (comma-separated, matched to this name)').setFontWeight('bold');
  if (!sh.getRange(1, 7).getValue()) sh.getRange(1, 7).setValue('Cert status (Exception / Retraining / Dropped, blank = from evaluations)').setFontWeight('bold');
  if (!sh.getRange(1, 8).getValue()) sh.getRange(1, 8).setValue('Cert status note (date · approved by · reason)').setFontWeight('bold');
  if (!sh.getRange(1, 9).getValue()) sh.getRange(1, 9).setValue('PBX ext (raw call data, e.g. 5006)').setFontWeight('bold');
  return sh;
}

// Role column: 'Evaluator (Owner)' or 'Owner' (full control, also scores), 'Evaluator (Quality)', 'Evaluator (Operations)', 'Evaluator (Chief)' (Hussein: also sees evaluators' quiz results) or 'Agent'. Owners count as evaluators everywhere.
// Quality evaluators score Program level (never Agent level); the other evaluators (Operations) score Agent level (never Program level).
function isEvalRole_(v) { return /^(eval|owner)/i.test(String(v || '').trim()); }
function isQualityRole_(v) { return /quality|\bqa\b|كواليتي|جودة/i.test(String(v || '')); }
// Program level is for Quality, Agent level for operations: fix the level from who scored it.
function levelFix_(r, ro) {
  if (!r || r.test || r.sampleRef || r.rolePlay) return r;
  const p = r.purpose || 'live', ev = nameKey_(r.evaluator);
  const isQ = (ro.quality || []).some(function (n) { return nameKey_(n) === ev; });
  const isOwner = (ro.owners || []).some(function (n) { return nameKey_(n) === ev; });
  if (isQ && p === 'live') r.purpose = 'program';
  else if (!isQ && !isOwner && p === 'program') r.purpose = 'live';
  return r;
}
// Anything a Quality evaluator saved as Agent level is Program level (older saves, before levelFix_ existed).
function qualityLevel_(r, ro) {
  if (!r || r.test || r.sampleRef || r.rolePlay || r.purpose === 'gauge') return false;
  if ((r.purpose || 'live') !== 'live') return false;
  const ev = nameKey_(r.evaluator);
  if (!(ro.quality || []).some(function (n) { return nameKey_(n) === ev; })) return false;
  r.purpose = 'program';
  return true;
}
// Owner action: rewrite those evaluations in the sheet as Program level. dry = count only.
function fixQualityLevels_(dry) {
  const ro = readRoster_(), sh = sheet_(), n = sh.getLastRow() - 1;
  if (n < 1) return { ok: true, n: 0, list: [] };
  const json = sh.getRange(2, JSON_COL, n, 1).getValues(), todo = [];
  json.forEach(function (x) {
    let r; try { r = JSON.parse(String(x[0])); } catch (e) { return; }
    aliasFix_(r, ro);
    if (qualityLevel_(r, ro)) todo.push(r);
  });
  const list = todo.map(function (r) { return { id: evalId_(r), agent: r.agent, evaluator: r.evaluator, call: String(r.interactionDate || '').replace('T', ' ') }; });
  if (dry) return { ok: true, n: todo.length, list: list };
  todo.forEach(function (r) { r.editedAt = new Date().toISOString(); r.editedBy = 'Level fix (Quality = Program level)'; updateRecord_(r); });
  return { ok: true, n: todo.length, list: list, done: true };
}
function roleMatches_(v, role) { return role === 'evaluators' ? isEvalRole_(v) : /^a/i.test(String(v || '').trim()); }

function nameKey_(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9\u0600-\u06ff]/g, '');
}

// Put a record under the current names when it carries an old (renamed) agent or evaluator name.
function aliasFix_(r, ro) {
  const a = (ro && ro.aliases) || {};
  let hit = false;
  ['agent', 'evaluator'].forEach(function (f) { const to = r && r[f] && a[nameKey_(r[f])]; if (to && to !== r[f]) { r[f] = to; hit = true; } });
  // A call drawn from the phone-system data belongs to whoever owns that extension, whatever name the form carried.
  const byExt = r && r.callExt && ro && ro.exts && ro.exts[String(r.callExt)];
  if (byExt && byExt !== r.agent) { r.agent = byExt; hit = true; }
  return hit;
}

function readRoster_() {
  const sh = roster_();
  const out = { agents: [], evaluators: [], owners: [], quality: [], ops: [], emails: {}, evalEmails: {}, daysOff: {}, certDates: {}, certStatus: {}, exts: {}, inactive: [], aliases: {} };
  if (sh.getLastRow() < 2) return out;
  const rows = sh.getRange(2, 1, sh.getLastRow() - 1, 10).getValues();
  // Old names (after a rename) point to the current name, so records saved under them group with it.
  // Guarded: a name still active in the list is never someone's old name, emails are ignored, and an old name
  // written on two different rows is dropped (a pasted or filled-down column must not move people's evaluations).
  const current = {}, claims = {};
  rows.forEach(function (r) { const k = nameKey_(r[0]); if (k && String(r[2]).toLowerCase() !== 'no') current[k] = true; });
  rows.forEach(function (r) {
    const name = String(r[0] || '').trim();
    if (!name) return;
    String(r[9] || '').split(/[,;\n]+/).forEach(function (x) {
      x = x.trim(); const k = nameKey_(x);
      if (!k || x.indexOf('@') !== -1 || current[k]) return;
      (claims[k] = claims[k] || {})[name] = true;
    });
  });
  Object.keys(claims).forEach(function (k) { const to = Object.keys(claims[k]); if (to.length === 1) out.aliases[k] = to[0]; });
  rows.forEach(function (r) {
    const name = String(r[0] || '').trim();
    if (name && String(r[2]).toLowerCase() === 'no') out.inactive.push(name);
    if (!name || String(r[2]).toLowerCase() === 'no') return;
    if (/owner/i.test(String(r[1]).trim())) out.owners.push(name);
    if (isEvalRole_(r[1]) && isQualityRole_(r[1])) out.quality.push(name);
    if (isEvalRole_(r[1]) && /operation|team ?lead|\btl\b|ليدر/i.test(String(r[1]))) out.ops.push(name); // team leaders: weekly target each
    if (isEvalRole_(r[1])) { out.evaluators.push(name); if (String(r[3] || '').trim()) out.evalEmails[name] = String(r[3]).trim(); }
    else {
      out.agents.push(name);
      if (String(r[3] || '').trim()) out.emails[name] = String(r[3]).trim();
      if (String(r[4] || '').trim()) out.daysOff[name] = String(r[4]).trim();
      const cd = r[5] instanceof Date ? Utilities.formatDate(r[5], Session.getScriptTimeZone(), 'yyyy-MM-dd') : String(r[5] || '').trim().slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(cd)) out.certDates[name] = cd;
      const cs = certStatusKey_(r[6]);
      if (cs) out.certStatus[name] = { s: cs, note: String(r[7] || '').trim() };
      String(r[8] || '').split(/[^0-9]+/).filter(String).forEach(function (x) { out.exts[x] = name; });
    }
  });
  out.agents.sort(); out.evaluators.sort();
  return out;
}

function addPerson_(role, name) {
  name = String(name || '').trim().replace(/\s+/g, ' ');
  if (!name || name.length > 80) return { ok: false, error: 'Bad name' };
  const label = role === 'evaluators' ? 'Evaluator' : 'Agent';
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = roster_();
    const rows = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 2).getValues() : [];
    const exists = rows.some(function (r) {
      return nameKey_(r[0]) === nameKey_(name) && roleMatches_(r[1], role === 'evaluators' ? 'evaluators' : 'agents');
    });
    if (!exists) sh.appendRow([name, label, 'Yes']);
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

// Rename a person in the list and in every saved evaluation, so reports stay grouped under one name.
function renamePerson_(role, from, to) {
  to = String(to || '').trim().replace(/\s+/g, ' ');
  if (!from || !to || to.length > 80) return { ok: false, error: 'Bad name' };
  const field = role === 'evaluators' ? 'evaluator' : 'agent';
  const col = role === 'evaluators' ? 5 : 4;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ro = roster_();
    let kept = false;
    if (ro.getLastRow() > 1) {
      const rng = ro.getRange(2, 1, ro.getLastRow() - 1, 3), rows = rng.getValues();
      rows.forEach(function (r) {
        if (!roleMatches_(r[1], role)) return;
        if (nameKey_(r[0]) === nameKey_(from) || nameKey_(r[0]) === nameKey_(to)) {
          if (!kept) { r[0] = to; r[2] = 'Yes'; kept = true; r.at = true; } else { r[2] = 'No'; }
        }
      });
      rng.setValues(rows.map(function (r) { return r.slice(0, 3); }));
      // Remember the old name next to the new one: devices that still hold it, and saves made with it, are mapped to the new name.
      rows.forEach(function (r, i) {
        if (!r.at || nameKey_(from) === nameKey_(to)) return;
        const c = ro.getRange(i + 2, 10), old = String(c.getValue() || '').split(/\s*,\s*/).filter(String);
        if (!old.some(function (x) { return nameKey_(x) === nameKey_(from); })) c.setValue(old.concat([from]).join(', '));
      });
    }
    if (!kept) ro.appendRow([to, role === 'evaluators' ? 'Evaluator' : 'Agent', 'Yes']);
    const sh = sheet_();
    const n = sh.getLastRow() - 1;
    if (n > 0) {
      const names = sh.getRange(2, col, n, 1).getValues();
      const json = sh.getRange(2, JSON_COL, n, 1).getValues();
      names.forEach(function (v, i) {
        if (String(v[0]) !== from) return;
        v[0] = to;
        try { const r = JSON.parse(json[i][0]); r[field] = to; json[i][0] = JSON.stringify(r); } catch (err) {}
      });
      sh.getRange(2, col, n, 1).setValues(names);
      sh.getRange(2, JSON_COL, n, 1).setValues(json);
    }
    // The same name in the other tabs, so totals and lists don't split between the old and new name.
    renameIn_(PICKS_NAME, [4, 5], from, to);
    renameIn_(BK_NAME, [3, 5], from, to);
    renameIn_(QUIZ_NAME, [5], from, to);
    renameIn_(ASK_NAME, [2], from, to);
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

// Replace an exact name in the given columns of one tab (skipped if the tab doesn't exist).
function renameIn_(tab, cols, from, to) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(tab);
  if (!sh || sh.getLastRow() < 2) return;
  const n = sh.getLastRow() - 1;
  cols.forEach(function (c) {
    if (c > sh.getLastColumn()) return;
    const rng = sh.getRange(2, c, n, 1), v = rng.getValues();
    let hit = false;
    v.forEach(function (x) { if (String(x[0]) === from) { x[0] = to; hit = true; } });
    if (hit) rng.setValues(v);
  });
}

// Take a person off the list (Active = No). Past evaluations keep the name.
function removePerson_(role, name) {
  const ro = roster_();
  if (ro.getLastRow() < 2) return { ok: true };
  const rng = ro.getRange(2, 1, ro.getLastRow() - 1, 3), rows = rng.getValues();
  rows.forEach(function (r) {
    if (roleMatches_(r[1], role) && nameKey_(r[0]) === nameKey_(name)) r[2] = 'No';
  });
  rng.setValues(rows);
  return { ok: true };
}

// Save (or clear) an agent's or evaluator's email in the Roster tab.
function setEmail_(role, name, email) {
  email = String(email || '').trim();
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Bad email' };
  const ro = roster_();
  if (ro.getLastRow() > 1) {
    const rows = ro.getRange(2, 1, ro.getLastRow() - 1, 2).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (roleMatches_(rows[i][1], role) && nameKey_(rows[i][0]) === nameKey_(name)) {
        ro.getRange(i + 2, 4).setValue(email);
        return { ok: true };
      }
    }
  }
  ro.appendRow([String(name || '').trim(), role === 'evaluators' ? 'Evaluator' : 'Agent', 'Yes', email]);
  return { ok: true };
}

// Weekly days off: 'Fri, Sat' or Arabic day names. Stored as short English names in Roster column E.
const DAY_NAMES_ = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_AR_ = [['احد', 'حد'], ['اثنين', 'اتنين', 'تنين'], ['ثلاث', 'تلات', 'ثلاثاء'], ['اربع', 'ربع'], ['خميس'], ['جمع'], ['سبت']];
function daysList_(v) {
  const out = [];
  String(v || '').split(/[,،;\s]+/).filter(String).forEach(function (w) {
    const k = w.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/^و/, '').replace(/^ال/, '');
    if (!k || k === 'and' || k === '&') return;
    let i = DAY_NAMES_.findIndex(function (d) { return k.indexOf(d.toLowerCase()) === 0; });
    if (i < 0) i = DAY_AR_.findIndex(function (ds) { return ds.some(function (d) { return k.indexOf(d) === 0; }); });
    if (i < 0) throw new Error('Bad day: ' + w);
    if (out.indexOf(DAY_NAMES_[i]) < 0) out.push(DAY_NAMES_[i]);
  });
  return out.join(', ');
}
function setDaysOff_(name, days) {
  let v;
  try { v = daysList_(days); } catch (err) { return { ok: false, error: err.message }; }
  const ro = roster_();
  if (ro.getLastRow() > 1) {
    const rows = ro.getRange(2, 1, ro.getLastRow() - 1, 2).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (roleMatches_(rows[i][1], 'agents') && nameKey_(rows[i][0]) === nameKey_(name)) {
        ro.getRange(i + 2, 5).setValue(v);
        return { ok: true, days: v };
      }
    }
  }
  return { ok: false, error: 'Agent not found' };
}

// Certification lifecycle set by an owner. Blank = worked out from the evaluations (in certification, failed, recertification, certified).
const CERT_STATUS_ = { exception: 'Exception', retrain: 'Retraining', dropped: 'Dropped' };
function certStatusKey_(v) {
  const x = String(v || '').trim().toLowerCase();
  if (!x) return '';
  if (/^exc|استثن/.test(x)) return 'exception';
  if (/^re-?train|تدريب/.test(x)) return 'retrain';
  if (/^drop|exit|left|دروب|اتشال|مشي/.test(x)) return 'dropped';
  return '';
}
function setCertStatus_(name, status, note, me) {
  const key = certStatusKey_(status);
  if (status && !key) return { ok: false, error: 'Bad status' };
  note = String(note || '').trim().slice(0, 300);
  if (key && !note) return { ok: false, error: 'A reason is needed' };
  const ro = roster_();
  if (ro.getLastRow() > 1) {
    const rows = ro.getRange(2, 1, ro.getLastRow() - 1, 2).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (roleMatches_(rows[i][1], 'agents') && nameKey_(rows[i][0]) === nameKey_(name)) {
        const stamp = key ? Utilities.formatDate(new Date(), 'Africa/Cairo', 'yyyy-MM-dd') + ' · ' + ((me && me.name) || '') + ' · ' + note : '';
        ro.getRange(i + 2, 7, 1, 2).setValues([[key ? CERT_STATUS_[key] : '', stamp]]);
        return { ok: true, status: key, note: stamp };
      }
    }
  }
  return { ok: false, error: 'Agent not found' };
}

function setCertDate_(name, certDate) {
  const cd = String(certDate || '').trim().slice(0, 10);
  if (cd && !/^\d{4}-\d{2}-\d{2}$/.test(cd)) return { ok: false, error: 'Bad date (use YYYY-MM-DD)' };
  const ro = roster_();
  if (ro.getLastRow() > 1) {
    const rows = ro.getRange(2, 1, ro.getLastRow() - 1, 2).getValues();
    for (let i = 0; i < rows.length; i++) {
      if (roleMatches_(rows[i][1], 'agents') && nameKey_(rows[i][0]) === nameKey_(name)) {
        ro.getRange(i + 2, 6).setValue(cd ? "'" + cd : '');
        return { ok: true, certDate: cd };

      }
    }
  }
  return { ok: false, error: 'Agent not found' };
}

function esc_(s) {
  return String(s === undefined || s === null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
}

function evalId_(r) {
  if (!r) return '';
  if (r.evalId) return r.evalId;
  const id = String(r.id || '');
  if (/^QA-\d{6}-[A-Z0-9]{4,}$/i.test(id)) return id.toUpperCase();
  const d = String(r.evalDate || r.savedAt || r.interactionDate || '').replace(/\D/g, '').slice(2, 8) || '000000';
  const suf = id.replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase().padStart(4, '0');
  return 'QA-' + d + '-' + suf;
}
function pct_(x) {
  return x === null || x === undefined || x === '' ? '–' : Math.round(Number(x) * 1000) / 10 + '%';
}

// Score split by category for the result email: Part A met/applicable, then each critical bucket with % view.
function catRows_(r, row) {
  const its = r.items || [];
  const nc = its.filter(function (i) { return i.kind === 'NC' && i.result && i.result !== 'N/A'; });
  let out = row('Non-critical (NC)', pct_(r.ncScore) + ' (' + nc.filter(function (i) { return i.result === 'Met'; }).length + ' of ' + nc.length + ')');
  const buckets = [
    ['CC', 'Compliance accuracy (CC)', r.cc],
    ['EU', 'End-user accuracy (EU)', r.eu],
    ['BC', 'Business critical accuracy (BC)', r.bc]
  ];
  buckets.forEach(function (b) {
    const list = its.filter(function (i) { return i.kind === b[0] && i.result && i.result !== 'N/A'; });
    const errs = list.filter(function (i) { return i.result === 'Error'; }).length;
    if (!list.length) {
      out += row(b[1], 'not applicable');
    } else {
      const scorePct = pct_(b[2] !== undefined && b[2] !== null && b[2] !== '' ? b[2] : (errs ? 0 : 1));
      const status = errs ? '<span style="color:#c62828">' + scorePct + ' (✗ ' + errs + ' ' + (errs === 1 ? 'error' : 'errors') + ')</span>' : '<span style="color:#1a7f37">' + scorePct + ' (✓ no errors)</span>';
      out += row(b[1], status);
    }
  });
  return out;
}

// ---------- result email (HTML, built from tables + inline styles so Gmail and Outlook show it the same) ----------
const MAIL_ = { navy: '#1e3a6e', ink: '#1f2937', soft: '#6b7280', line: '#e5e7eb', bg: '#f1f4f9', card: '#ffffff',
  green: '#15803d', greenBg: '#ecfdf3', red: '#b91c1c', redBg: '#fef2f2', amber: '#b45309', amberBg: '#fffbeb',
  blue: '#1d4ed8', blueBg: '#eff6ff', gray: '#475569', grayBg: '#f1f5f9', head: '#dbe5f6' };
const MAIL_FONT_ = "'Segoe UI',Tahoma,Arial,sans-serif";

// Built to survive being pasted into Outlook (manual sending): one fixed-width table aligned left, colours as both
// bgcolor attributes and inline styles, every cell aligned explicitly, no wrapper that centers its content.
function mailShell_(accent, kicker, title, inner, footer) {
  const c = MAIL_, L = 'align="left" valign="top"', F = 'font-family:' + MAIL_FONT_ + ';text-align:left;';
  return '<table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" align="left" bgcolor="' + c.card + '" dir="ltr" style="width:640px;max-width:100%;background:' + c.card + ';border:1px solid ' + c.line + ';border-collapse:collapse;' + F + '">' +
    '<tr><td ' + L + ' bgcolor="' + c.head + '" style="' + F + 'background:' + c.head + ';padding:18px 24px;color:' + c.navy + '">' +
      '<p style="margin:0;font-size:12px;letter-spacing:.5px;color:' + c.navy + '"><font color="' + c.navy + '">' + kicker + '</font></p>' +
      '<p style="margin:2px 0 0;font-size:20px;font-weight:bold;color:' + c.navy + '"><font color="' + c.navy + '">' + title + '</font></p></td></tr>' +
    '<tr><td ' + L + ' bgcolor="' + accent + '" height="6" style="height:6px;background:' + accent + ';font-size:6px;line-height:6px">.</td></tr>' +
    '<tr><td ' + L + ' style="' + F + 'padding:22px 24px;color:' + c.ink + ';font-size:14px;line-height:1.7">' + inner + '</td></tr>' +
    '<tr><td ' + L + ' bgcolor="' + c.grayBg + '" style="' + F + 'background:' + c.grayBg + ';padding:14px 24px;color:' + c.soft + ';font-size:12px;line-height:1.6;border-top:1px solid ' + c.line + '">' + footer + '</td></tr>' +
    '</table>';
}

function mailSection_(title, body) {
  return '<p style="margin:22px 0 8px;font-size:15px;font-weight:bold;text-align:left;color:' + MAIL_.navy + '"><font color="' + MAIL_.navy + '">' + title + '</font></p>' + body;
}

function mailNote_(bg, border, color, title, body) {
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0;border-collapse:collapse"><tr><td align="left" valign="top" bgcolor="' + bg + '" style="text-align:left;background:' + bg + ';border-left:4px solid ' + border + ';padding:12px 14px;color:' + color + '">' +
    (title ? '<div style="font-weight:bold;margin-bottom:4px">' + title + '</div>' : '') + '<div style="color:' + MAIL_.ink + '" dir="auto">' + body + '</div></td></tr></table>';
}

// ---------- what exactly went wrong: evaluator comment → a specific mistake and how to fix it ----------
// Generated from one source (the KB quiz uses the same ids for its questions). Written from the kinds of comments
// evaluators write; no names or customer data. A comment can match up to 2 mistakes; no match → the item's own tip.
const MISTAKES_ = [
  { id: "slang", items: ["14", "16"], re: /slang|سلانج|عامي|عاميه|ماشي|معلش|إيه|ايه|بص[يى]?\b|كده|دلوقت|علشان|عشان|ثوان|باي|بردو|برضو|حنين|جامد|اوكيه|أوكيه|بقي|بقى/i, label: "Egyptian slang words on the call", tip: "Swap Egyptian slang for clear, polite Arabic that a UAE customer understands. Prepare your replacement words before the shift." },
  { id: "english", items: ["14"], re: /english|انجليز|إنجليز|accent|doesn.?t speak arabic|dosen.?t speak arabic|لا يتحدث العربي/i, label: "Customer not comfortable in Arabic", tip: "If the customer struggles with Arabic, ask \"Do you prefer English?\" and wait for the answer before you go on." },
  { id: "overused", items: ["13", "14", "16"], re: /كثير|كتير|اكتر من كلم|أكثر من كلم|overus|too many|repeat(ed|s)? (the )?word|تمام كثير/i, label: "Repeating the same word (تمام / حضرتك)", tip: "Don't repeat the same word after every sentence. Vary it (أكيد / حاضر / فاهمة حضرتك) and use حضرتك naturally, not in every line." },
  { id: "clarity", items: ["13", "14", "2", "16"], re: /clear|واضح|مفهوم|filler|umm|\beh\b|tayeb|articulat|pronunc|حاد|غير موحد/i, label: "Clear speech and filler words", tip: "Speak clearly and at an even level: finish your words, drop fillers (umm, eh, tayeb) and pause instead." },
  { id: "hesitant", items: ["13"], re: /متردد|تردد|hesita|confus|lack(ed)? confiden|disappoint|مش واثق/i, label: "Hesitant, unsure voice", tip: "Sound sure: know the answer from the guide before the call, and when you need to check, say so confidently and use hold properly." },
  { id: "pace", items: ["13", "14"], re: /fast|سريع|مستعجل|speedy|pace|impatien|rush|raised (her|his)? ?voice|علت صوت|صوت عالي/i, label: "Speaking too fast or rushed", tip: "Slow down, especially on prices, dates and times, and repeat them once so the customer can confirm." },
  { id: "energy", items: ["13", "2"], re: /نايم|sleep|bored|not active|monoton|ملل|طاقة|energ|flat|enthusias|disinterest/i, label: "Sleepy or bored tone", tip: "Sit up, smile while you talk and keep the same energy from the first second to the closing line." },
  { id: "interrupt", items: ["6", "15"], re: /interrupt|interupt|attr?[ei]?put|قاطع|تقاطيع|مقاطع|didn.?t give .*chance/i, label: "Interrupting the customer", tip: "Let the customer finish, then confirm what you heard (\"So what matters most to you is…\") before you answer." },
  { id: "notlisten", items: ["6", "4", "14"], re: /locat|موقع|out of area|understand|فهم|فاهم|unable to recommend|مرتين|twice|اكتر من مر|أكثر من مر|اكثر من مر|عدم سمع|not listen|listens|figure/i, label: "Catching what the customer already said (location, area, need)", tip: "Catch the details the customer already gave (area, branch, service). Confirm them back instead of asking twice." },
  { id: "centername", items: ["2", "1", "C16"], re: /center|centre|clinic name|اسم المركز|المركز|الاسم|mispronoun|spell|wrong name|introduc/i, label: "Center name and introduction at the start", tip: "Open with your name and \"مركز H&P الطبي\" clearly, right after the greeting, without rushing it." },
  { id: "lategreet", items: ["1"], re: /late|متأخر|after \d+ ?s|seconds/i, label: "Late greeting", tip: "Start speaking within 6 seconds of the line opening. Have your opening line ready before you dial." },
  { id: "whatsapp", items: ["C9", "C13", "18", "11"], re: /what.?s|واتس|وتس/i, label: "Sending offers or the location on WhatsApp", tip: "When you promise to send offers or the location on WhatsApp, send them before you close the lead, to the number the customer asked for, and note it in Odoo." },
  { id: "callback", items: ["C13", "C22", "C17", "C10"], re: /call (him|her|the cs|the customer)? ?back|callback|call later|after \d|بعد الساع|وقت اخر|وقت آخر|موعد المكالم|activity|off tomorrow|assign/i, label: "Calling back at the promised time", tip: "Set the callback as an Odoo activity at the exact time the customer asked (UAE time) and call on time. If you are off that day, assign the lead to a colleague." },
  { id: "offerdetails", items: ["C8", "C9", "7"], re: /\b\d{3,4}\b|session|جلس|area|منطقة|منطقه|package|باكدج|باقة|mounjaro|مونجارو|price|سعر|offer details|included|بيشمل|informat|معلوم|self service|consultion|book any/i, label: "Offer details (price, sessions, areas, what is included)", tip: "Quote the offer line exactly as it is in the guide: price, number of sessions, which area(s) it covers and what is included. Open the offers page before you say a number." },
  { id: "gift", items: ["C18", "C8"], re: /gift|هدي|deal|ديل|discount|خصم|تختار|chose|choose/i, label: "Gift and discount promises", tip: "Offer only the approved gift written in the offer. Never let the customer pick a gift from another service, and never promise a discount or a \"deal\"; pass special requests to your team leader." },
  { id: "professional", items: ["16"], re: /مجال|field|ليكي|ليك عندنا|أم مين|ام مين|unprofessional|professional/i, label: "Unprofessional wording", tip: "Use polished wording: we offer \"services\" (خدمات), not \"fields\" (مجال). Address the customer as حضرتك, never انتي / انت." },
  { id: "hold", items: ["17"], re: /hold|هولد|exceed|1 ?min|دقيق|mute|ميوت/i, label: "Hold etiquette", tip: "Ask before you put the customer on hold, use the hold button (not mute), keep it under 1 minute and thank them when you come back." },
  { id: "deadair", items: ["17", "C15"], re: /silen|سكوت|dead ?air|15 ?s/i, label: "Long silence on the call", tip: "Never leave more than 15 seconds of silence. Talk the customer through what you are doing, or use hold." },
  { id: "discovery", items: ["4", "5", "7", "9"], re: /discover|probing|ask(ed)? (about|the|any)|didn.?t ask|مسئلتش|مسألتش|سبب|reason|need|احتياج/i, label: "Discovery questions before the offer", tip: "Ask 2-3 questions first (concern and area, past treatments, preferred branch and time, reason for not booking) and only then offer what fits." },
  { id: "oneservice", items: ["7"], re: /only one|one service|only offer|other (available )?services|explor|alternative|forgot/i, label: "Offering only one service", tip: "Don't stop at one service. Link the customer's need to the other services that fit (for weight loss, for example, the nutrition and Mounjaro options)." },
  { id: "doctorname", items: ["7", "9", "11", "C9"], re: /doctor|دكتور|الدكتور|dr\b/i, label: "The doctor's name", tip: "Know the doctor for the service and branch (see the service page in the guide) and mention the doctor's name when you summarise the booking." },
  { id: "odootag", items: ["C21", "18"], re: /tag|stage|تاج|black ?list|un_?-?reachable|not interested|disposition|مرحلة/i, label: "Odoo tag and stage", tip: "Pick the tag and stage that match what the customer actually said (for example Not Interested is not Un-Reachable or Black List). Check the Odoo page in the guide if unsure." },
  { id: "odooname", items: ["C10", "18", "C21"], re: /name|اسم العميل|اسم العمل|الاسم/i, label: "Logging the customer's name in Odoo", tip: "Whenever the customer says their name, write it on the lead or ticket in Odoo before you close." },
  { id: "odooactivity", items: ["C22", "18", "C21"], re: /activity|mark as done|due|ملخص|summary|notes|crm|update|logged|at \d/i, label: "Odoo notes and next activity", tip: "After every call: mark the activity done, write a short summary in the customer's words, and set the next activity when a follow-up is needed." },
  { id: "booking", items: ["C10", "11"], re: /booking|book|حجز|موعد|ميعاد|date|address|عنوان|building|مبنى|pin|landmark|الفرع|branch|mail/i, label: "Booking summary (address, date, branch)", tip: "Before closing, read back the service, branch with building number and landmark (offer the location pin), day, date and time, and the doctor. The booking email must match exactly what you agreed." },
  { id: "freeconsult", items: ["3", "8", "C17"], re: /free consult|consult|استشار/i, label: "Offering the free consultation", tip: "Always offer the free consultation as the no-commitment next step, even to a relative the customer mentions." },
  { id: "closing", items: ["12", "C15", "17"], re: /clos|اقفال|إقفال|اغلاق|إغلاق|hang|استفسار اخر|استفسار آخر|ended the call|قفل/i, label: "Closing the call", tip: "Ask \"Is there anything else I can help you with?\" and close with the approved closing line. Never end the call abruptly." },
  { id: "gender", items: ["15"], re: /رجل|راجل|مواطن|gender|\bmale\b|female|مذكر|مؤنث/i, label: "Addressing the customer correctly", tip: "Listen for who you are talking to and address them correctly (male / female) from the first reply; correct yourself politely if you slip." },
  { id: "competitor", items: ["9"], re: /device|جهاز|competitor|منافس|بيعمله ب|candela|كانديلا|elsewhere|another center/i, label: "Price objection or comparison with another center", tip: "When the customer compares prices: ask which device and how many sessions they get elsewhere, explain what our Candela GentleMax Pro Plus offers, and invite them to the free consultation. Never speak badly of the other center." },
  { id: "medical", items: ["C1", "C2", "C6", "C4"], re: /meso|botox|بوتوكس|medical|طبي|describ|بيشد|guarantee|مضمون|نتيج|result|wrong info/i, label: "Medical information or result promises", tip: "Describe treatments only with the approved wording in the guide, never promise results, and leave suitability and medical questions to the doctor in the free consultation." },
];
const SLANG_ = [["ماشي", "حاضر / أكيد"], ["أوكيه", "حاضر / أكيد"], ["معلش", "عذراً / آسفة على الإزعاج"], ["إيه", "عفواً، ممكن توضّح أكتر؟"], ["بصي", "اسمحيلي أوضح لحضرتك"], ["بص", "اسمحلي أوضح لحضرتك"], ["كده", "بهذا الشكل"], ["دلوقتي", "حالياً"], ["علشان", "لأن"], ["ثواني", "لحظة من فضلك"], ["باي", "مع السلامة، يومك سعيد"], ["بردو", "أيضاً"], ["كمان", "أيضاً"], ["حنينة", "مناسبة جداً"], ["جامد جداً", "ممتاز"], ["حلو أوي", "ممتاز"], ["امتى", "أي وقت يناسب حضرتك؟"], ["بقى", "–"], ["ديه", "هذه"], ["دول", "هؤلاء / هذه"], ["اه", "نعم"], ["هتاخدي", "هتستفيدي من"]];
const ITEM_COACH_ = {"1": "Start speaking as soon as the call connects; have the opening line ready before dialling.", "2": "Always say your name and 'H&P Medical Center' clearly at the start.", "3": "Say why you are calling (her enquiry / the offer / the follow-up) and lead with the free consultation right away. If she says she is busy, set a call back time.", "4": "Ask at least 2–3 questions about the concern, area, previous treatments and expectations before mentioning any price.", "5": "Ask how the consultation went and dig into the real reason for not booking (price, timing, doubts, doctor's advice) before offering anything.", "6": "Let the customer finish, then confirm what you heard ('so your main concern is…') before answering.", "7": "Present one offer that matches what she told you, benefit first, instead of reading the offers list.", "8": "Explain the value of the free consultation: a doctor assesses her case and the follow-up is free too.", "9": "Use acknowledge, clarify, answer, then ask again; practise the two top objections from the guide.", "10": "Listen, apologise for the experience, collect name, number, branch, date and issue, and explain the clinic team will follow up. No promises.", "11": "Before closing, repeat the service, branch and landmark, date and time, and any pre-visit instructions.", "12": "Offer further help and use the closing line; don't end abruptly.", "13": "Smile while talking, keep a steady pace and energy; listen back to this call to hear the difference.", "14": "Use clear Arabic that a UAE customer understands; avoid Egyptian slang and English jargon. Review the Gulf terms page.", "15": "Acknowledge her concern before answering and address her respectfully throughout.", "16": "Replace negative phrases ('I can't') with what you can do; keep it warm but professional.", "17": "Ask before placing on hold, keep it under 1 minute, thank her after; fill silences while you check information.", "18": "Re-read your Odoo notes before saving; keep them short, clear and complete.", "C1": "Never advise on medical suitability. Say: 'The doctor will assess this in the free consultation' and book it.", "C2": "Use only approved wording: 'results vary from person to person'. Never 'guaranteed', 'permanent', '100%' or kg promises.", "C3": "Review the pregnancy rule: put her on Hold and schedule a call after delivery; book only if she insists, and note it.", "C4": "Don't quote VAT %, installment fees or session counts. Say these details are confirmed before booking.", "C5": "Confirm you are speaking to the lead herself before discussing any treatment or personal details.", "C6": "Use only the approved reasons for calling; never invent deadlines or pretexts.", "C7": "Respect a clear refusal: thank the customer, mark 'Not interested' in Odoo and do not call again.", "C8": "Check the offers sheet before quoting and always say prices are before VAT.", "C9": "Use the booking checklist: branch and address, hours, free consultation, pre-laser prep, shaving fee.", "C10": "Double-check date, time, branch and service in Odoo before ending the call, and read them back to the customer.", "C11": "Log every complaint or negative experience in Odoo and escalate it to the UAE team the same day.", "C12": "When a customer asks for a supervisor or something you can't decide, say you'll pass it on and escalate it to your team leader the same day.", "C13": "Set every promise as an Odoo activity with a reminder: call at the promised time, and send what you promised on WhatsApp as soon as the call ends. If WhatsApp is blocked, note it in Odoo and use 📲 in the knowledge base so a colleague sends it.", "C14": "Stay calm and polite even when the customer is not; never argue. Ask the TL for support on difficult calls.", "C15": "Never hang up on or ignore a customer; if the line is bad, call back and note it in Odoo.", "C16": "Introduce the clinic only as 'H&P Medical Center'.", "C17": "Always offer the free consultation and handle at least one objection before ending the call.", "C18": "Offer only what is on the approved offers sheet; escalate any special request to the TL.", "C19": "Take complaint details and escalate; don't promise outcomes or comment on the doctor or clinic.", "C20": "Follow the mandatory script lines, calling hours and attempt rules.", "C21": "Update the lead stage, disposition and reason for not booking in Odoo right after every call.", "C22": "Add clear notes and set the next activity (callback date) on every lead that needs follow-up.", "C23": "Search Odoo by phone number before creating a new lead or activity.", "C24": "Keep comments about the clinic, doctors, colleagues and competitors positive or neutral."};
const SVC_HINTS_ = [['laser', /laser|ليزر|lhr|hrl/i], ['beard', /beard|لحي|لحيه|لحية/i], ['mounjaro', /mounjaro|مونجارو/i], ['nutrition', /nutrition|تغذي|diet|weight|وزن/i],
  ['botox', /botox|بوتوكس/i], ['filler', /filler|فيلر/i], ['hifu', /hifu|هايفو/i], ['sculptra', /sculptra|سكلبترا/i], ['meso', /meso|ميزو/i], ['body', /full body|فل بادي|جسم كامل/i]];
function arNorm_(s) { return String(s || '').replace(/[ً-ْـ]/g, '').replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase(); }
// The mistakes a missed item's comment points to (max 2). Calls form only; other forms match on the comment alone.
function mistakesOf_(it, form) {
  if (!it || !(it.result === 'Not met' || it.result === 'Error')) return [];
  const c = String(it.comment || ''), id = String(it.id || '');
  if (!c) return [];
  if (form && form !== 'calls') return MISTAKES_.filter(function (m) { return m.re.test(c); }).slice(0, 1);
  const out = MISTAKES_.filter(function (m) { return m.items.indexOf(id) !== -1 && m.re.test(c); }).slice(0, 2);
  if (!out.length && id === '14' && /[؀-ۿ]/.test(c)) return MISTAKES_.filter(function (m) { return m.id === 'slang'; });
  return out;
}
// Egyptian words quoted in a comment → [word, better word]
function slangIn_(text) {
  const t = ' ' + arNorm_(text).replace(/[^؀-ۿa-z0-9]+/g, ' ') + ' ', seen = {};
  return SLANG_.filter(function (s) { const k = arNorm_(s[0]); if (seen[s[1]] || t.indexOf(' ' + k + ' ') === -1) return false; seen[s[1]] = 1; return true; });
}
function svcIn_(text) { return SVC_HINTS_.filter(function (h) { return h[1].test(String(text || '')); }).map(function (h) { return h[0]; }); }
// The same improvement point as one line of the email ("Next time: …").
function fixLine_(it, form) {
  const ms = mistakesOf_(it, form);
  let tip = esc_(ms.length ? ms.map(function (m) { return m.tip; }).join(' ') : (form === 'calls' || !form ? ITEM_COACH_[String(it.id)] || '' : ''));
  if (ms.some(function (m) { return m.id === 'slang'; })) {
    const sw = slangIn_(it.comment).filter(function (s) { return s[1] !== '–'; }).slice(0, 4);
    if (sw.length) tip += ' Try: ' + sw.map(function (s) { return '<span dir="rtl">«' + esc_(s[1]) + '»</span> instead of <span dir="rtl">«' + esc_(s[0]) + '»</span>'; }).join(', ') + '.';
  }
  return tip;
}
// Team mistakes (14 days) and each agent's own (45 days) from the evaluators' comments, for the knowledge base quiz.
// Returns ids and counts only; comments never leave the sheet.
function mistakeScan_() {
  const cache = CacheService.getScriptCache(), hit = cache.get('mistakeScan');
  if (hit) return JSON.parse(hit);
  const sh = sheet_(), n = sh.getLastRow() - 1, tz = Session.getScriptTimeZone();
  const res = { team: {}, slang: {}, svc: {}, evals: 0, by: {} };
  if (n >= 1) {
    const d14 = Utilities.formatDate(new Date(Date.now() - 14 * 864e5), tz, 'yyyy-MM-dd'), d45 = Utilities.formatDate(new Date(Date.now() - 45 * 864e5), tz, 'yyyy-MM-dd');
    const take = Math.min(n, 800), del = deletedIds_();
    sh.getRange(2 + n - take, JSON_COL, take, 1).getValues().flat().forEach(function (j) {
      let r; try { r = JSON.parse(j); } catch (e) { return; }
      if (!r || r.test || r.sampleRef || r.rolePlay || del.indexOf(r.id) !== -1) return;
      if (['live', 'program', 'certcall', 'coaching', 'postcoach', 'tlnc'].indexOf(r.purpose || 'live') === -1) return;
      const day = String(r.evalDate || r.interactionDate || '').slice(0, 10);
      if (day < d45) return;
      const team = day >= d14, k = nameKey_(r.agent || ''); if (team) res.evals++;
      const mine = k && !onAccount_(r) ? (res.by[k] = res.by[k] || { m: {}, slang: {}, svc: {} }) : null;
      (r.items || []).forEach(function (it) {
        mistakesOf_(it, r.form).forEach(function (m) {
          if (team) res.team[m.id] = (res.team[m.id] || 0) + 1;
          if (mine) mine.m[m.id] = (mine.m[m.id] || 0) + 1;
          if (m.id === 'slang') slangIn_(it.comment).forEach(function (s) { if (team) res.slang[s[0]] = (res.slang[s[0]] || 0) + 1; if (mine) mine.slang[s[0]] = 1; });
          if (m.id === 'offerdetails' || m.id === 'oneservice' || m.id === 'competitor') svcIn_(it.comment).forEach(function (h) { if (team) res.svc[h] = (res.svc[h] || 0) + 1; if (mine) mine.svc[h] = 1; });
        });
      });
    });
  }
  try { cache.put('mistakeScan', JSON.stringify(res), 600); } catch (e) {}
  return res;
}
function topKeys_(o, n) { return Object.keys(o || {}).sort(function (a, b) { return o[b] - o[a]; }).slice(0, n); }
function mistakeFocus_(meName) {
  const s = mistakeScan_();
  const out = { evals: s.evals, team: topKeys_(s.team, 8).map(function (id) { return { id: id, n: s.team[id] }; }), slang: topKeys_(s.slang, 10), svc: topKeys_(s.svc, 4) };
  if (meName) { const m = s.by[nameKey_(meName)]; out.mine = m ? { m: topKeys_(m.m, 6).map(function (id) { return { id: id, n: m.m[id] }; }), slang: Object.keys(m.slang), svc: Object.keys(m.svc) } : { m: [], slang: [], svc: [] }; }
  return out;
}

function resultMailHtml_(r, o) {
  const c = MAIL_, its = r.items || [], fb = r.feedback || {};
  const score = Math.max(0, Math.min(1, Number(r.final) || 0)), pctTxt = pct_(r.final);
  // Look of the result: Wow / Program (not counted) / Extra target / passed / failed.
  const eng = onAccount_(r) && r.dispute.cause === 'english';
  const look = eng ? { accent: c.gray, bg: c.grayBg, pill: 'NOT COUNTED', head: 'English call: thank you for the support', msg: 'English calls are not part of the role you were hired for, so this call does not count in your score and needs no coaching session. The notes are for your information only.' }
    : o.isWow ? { accent: c.amber, bg: c.amberBg, pill: '🌟 WOW CALL', head: 'Outstanding call!', msg: 'This call was selected as a "Wow call" and a standout example for the training library. Proud of your great work 👏' }
    : o.prog ? { accent: c.gray, bg: c.grayBg, pill: 'NOT COUNTED', head: 'Program quality sample', msg: 'This call was heard in Quality\'s sample for the whole account. The result is for your information and learning only and does not count in your score.' }
    : o.tlnc ? { accent: c.gray, bg: c.grayBg, pill: 'NOT COUNTED', head: 'Team leader evaluation', msg: 'This is your team leader\'s evaluation for coaching and follow-up. It does not count in your score.' }
    : o.coaching ? { accent: c.blue, bg: c.blueBg, pill: 'NOT COUNTED', head: 'Extra target', msg: 'This is an extra evaluation for learning and does not count in your score.' }
    : o.pass ? { accent: c.green, bg: c.greenBg, pill: '✓ PASSED', head: o.isGood ? 'Very good call 👍' : 'Congratulations, you passed 🎉', msg: o.isGood ? 'This call was added as a good example to the training library. Keep it up!' : 'Good performance in line with the quality standards. Keep it up!' }
    : { accent: c.red, bg: c.redBg, pill: '✗ FAILED', head: 'Needs improvement', msg: r.critical ? 'There is a critical error in this call, so the evaluation cannot pass. Please review the points below to avoid it next time.' : 'The score is below the pass mark (85%). Please review the items to work on below.' };
  const kind = o.post ? 'Coaching call (first call after the coaching session)' : o.coaching ? 'Extra target' : o.prog ? 'Program sample' : o.tlnc ? 'Team leader evaluation' : o.cert ? 'Certification evaluation' : 'Quality evaluation';
  const scoreColor = o.prog || o.tlnc || o.coaching ? (o.pass ? c.green : c.red) : look.accent;

  // Hero: big score, pill, short message and a score bar with the 85% pass line.
  let inner = '<p style="margin:0 0 14px;text-align:left">Hi <b>' + esc_(r.agent) + '</b>,<br>' +
    (o.post ? 'This is the evaluation of your first call after coaching' + (r.followOfId ? ' on evaluation <span dir="ltr">' + esc_(r.followOfId) + '</span>' : '') + ': your '
      : o.coaching ? 'This is an extra-target evaluation of your ' : o.prog ? 'This is a program quality sample evaluation of your ' : o.tlnc ? 'This is a team leader evaluation (not counted in your score) of your ' : o.cert ? 'This is the certification evaluation of your ' : 'This is the quality evaluation of your ') +
    o.form + ' on <span dir="ltr">' + esc_(o.when) + '</span>.</p>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="' + look.bg + '" style="background:' + look.bg + ';border:1px solid ' + c.line + ';border-collapse:collapse"><tr>' +
      '<td width="140" align="center" valign="middle" bgcolor="' + look.bg + '" style="width:140px;text-align:center;padding:18px 8px;background:' + look.bg + '">' +
        '<p style="margin:0;text-align:center;font-size:38px;font-weight:bold;line-height:1.1;color:' + scoreColor + '" dir="ltr"><font color="' + scoreColor + '">' + pctTxt + '</font></p>' +
        '<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:8px auto 0;border-collapse:collapse"><tr><td align="center" bgcolor="#ffffff" style="background:#ffffff;border:2px solid ' + look.accent + ';padding:3px 10px;font-size:12px;font-weight:bold;white-space:nowrap;text-align:center;color:' + look.accent + '" dir="ltr"><font color="' + look.accent + '">' + look.pill + '</font></td></tr></table></td>' +
      '<td align="left" valign="middle" bgcolor="' + look.bg + '" style="text-align:left;padding:18px 16px 18px 8px;background:' + look.bg + '">' +
        '<p style="margin:0;text-align:left;font-size:17px;font-weight:bold;color:' + c.ink + '">' + look.head + '</p>' +
        '<p style="margin:4px 0 0;text-align:left;font-size:13px;color:' + c.soft + '">' + look.msg + '</p>' +
        '<p style="margin:8px 0 0;font-size:12px;color:' + c.soft + ';direction:ltr;text-align:left">Pass mark: 85%</p>' +
      '</td></tr></table>';

  // Category tiles: Part A (NC) and the three critical buckets.
  const nc = its.filter(function (i) { return i.kind === 'NC' && i.result && i.result !== 'N/A'; });
  const tiles = [['Non-critical', 'NC', pct_(r.ncScore), nc.filter(function (i) { return i.result === 'Met'; }).length + ' of ' + nc.length, null]];
  [['CC', 'Compliance'], ['EU', 'End user'], ['BC', 'Business']].forEach(function (b) {
    const list = its.filter(function (i) { return i.kind === b[0] && i.result && i.result !== 'N/A'; });
    const errs = list.filter(function (i) { return i.result === 'Error'; }).length;
    tiles.push([b[1], b[0], list.length ? (errs ? '✗ ' + errs : '✓') : '–', list.length ? (errs ? (errs === 1 ? 'critical error' : 'critical errors') : 'no errors') : 'not applicable', list.length ? !errs : null]);
  });
  inner += mailSection_('Score by category', '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse"><tr>' + tiles.map(function (t, k) {
    const col = t[4] === null ? c.ink : t[4] ? c.green : c.red;
    return '<td width="25%" align="center" valign="top" style="text-align:center;border:1px solid ' + c.line + ';padding:10px 6px">' +
      '<p style="margin:0;text-align:center;font-size:11px;color:' + c.soft + '">' + t[0] + ' <span dir="ltr">(' + t[1] + ')</span></p>' +
      '<p style="margin:2px 0;text-align:center;font-size:20px;font-weight:bold;color:' + col + '" dir="ltr"><font color="' + col + '">' + t[2] + '</font></p>' +
      '<p style="margin:0;text-align:center;font-size:11px;color:' + c.soft + '">' + t[3] + '</p></td>';
  }).join('') + '</tr></table>');

  // What needs fixing: critical errors first, each with the evaluator's comment.
  const missed = its.filter(function (i) { return i.result === 'Not met' || i.result === 'Error'; })
    .sort(function (a, b) { return (b.result === 'Error') - (a.result === 'Error'); });
  // The exact improvement points, from each missed item + the evaluator's comment (shown when there are 2 or more).
  const pts = [], seenPt = {};
  missed.forEach(function (i) { mistakesOf_(i, r.form).forEach(function (m) { if (!seenPt[m.id]) { seenPt[m.id] = 1; pts.push(m.label); } }); });
  if (pts.length >= 2) inner += mailSection_('🎯 Your improvement points', '<ol style="margin:0;padding-left:22px;text-align:left">' + pts.slice(0, 5).map(function (x) { return '<li style="margin:2px 0">' + esc_(x) + '</li>'; }).join('') + '</ol>' +
    '<p style="margin:6px 0 0;font-size:12px;color:' + c.soft + '">How to fix each one is under the items below. They will also come up in your knowledge base quiz.</p>');
  if (missed.length) inner += mailSection_('Items to work on (' + missed.length + ')', missed.map(function (i) {
    const crit = i.result === 'Error';
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:6px 0;border-collapse:collapse"><tr><td align="left" valign="top" style="text-align:left;border:1px solid ' + c.line + ';border-left:4px solid ' + (crit ? c.red : c.amber) + ';padding:10px 12px">' +
      '<div style="font-size:11px;font-weight:bold;color:' + (crit ? c.red : c.amber) + '">' + (crit ? 'Critical error · ' + esc_(i.kind) : 'Non-critical') + ' · <span dir="ltr">' + esc_(i.id) + '</span></div>' +
      '<div dir="auto" style="color:' + c.ink + '">' + esc_(i.text) + '</div>' +
      (i.comment ? '<div dir="auto" style="color:' + c.soft + ';font-size:13px;margin-top:3px">💬 ' + enHtml_(i.comment) + '</div>' : '') +
      (fixLine_(i, r.form) ? '<div style="color:' + c.green + ';font-size:13px;margin-top:5px"><b>✅ Next time:</b> <span style="color:' + c.ink + '">' + fixLine_(i, r.form) + '</span></div>' : '') + '</td></tr></table>';
  }).join(''));
  else inner += mailSection_('Items', mailNote_(c.greenBg, c.green, c.green, '', 'All items were done right 👌'));

  // Feedback.
  if (fb.strengths || fb.improve || fb.coaching) {
    let f = '';
    if (fb.strengths) f += mailNote_(c.greenBg, c.green, c.green, '💪 Strengths', enHtml_(fb.strengths));
    if (fb.improve) f += mailNote_(c.amberBg, c.amber, c.amber, '🎯 Areas to improve', enHtml_(fb.improve));
    if (fb.coaching) f += mailNote_(c.blueBg, c.blue, c.blue, '💡 Tip for next time', enHtml_(fb.coaching));
    inner += mailSection_('Feedback', f);
  }

  // Call details.
  const phone = String(r.phone || '').replace(/\D/g, '');
  const det = [
    ['Evaluation ID', '<span dir="ltr">' + esc_(evalId_(r)) + '</span>'],
    r.callId ? ['Call ID', '<span dir="ltr">' + esc_(r.callId) + '</span>'] : null,
    ['Type', kind + ' · ' + o.form],
    ['Date and time', '<span dir="ltr">' + esc_(o.when) + '</span>'],
    r.callTalk ? ['Talk time', '<span dir="ltr">' + Math.floor(r.callTalk / 60) + ':' + ('0' + Math.round(r.callTalk % 60)).slice(-2) + '</span>'] : (r.duration ? ['Duration', '<span dir="ltr">' + esc_(r.duration) + '</span>'] : null),
    r.callPbx || r.callExt ? ['On the phone system', '<span dir="ltr">' + esc_(r.callPbx || r.agent) + (r.callExt ? ' · User ID ' + esc_(r.callExt) : '') + '</span>'] : null,
    phone ? ['Customer number', '<span dir="ltr">' + esc_(String(r.phone).trim()) + '</span>'] : null,
    r.odooRef ? ['Odoo', /^https?:\/\//.test(String(r.odooRef)) ? '<a href="' + esc_(r.odooRef) + '" style="color:' + c.blue + '">Open the lead</a>' : '<span dir="ltr">' + esc_(r.odooRef) + '</span>'] : null,
    o.isWow ? ['Call tag', '🌟 Wow call'] : o.isGood ? ['Call tag', '👍 Very good call'] : null,
    ['Evaluator', esc_(r.evaluator)]
  ].filter(Boolean);
  inner += mailSection_(o.form === 'WhatsApp chat' ? 'Chat details' : 'Call details', '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid ' + c.line + ';border-collapse:collapse">' +
    det.map(function (d, k) {
      return '<tr><td width="40%" align="left" valign="top" style="text-align:left;padding:8px 12px;color:' + c.soft + ';font-size:13px' + (k ? ';border-top:1px solid ' + c.line : '') + '">' + d[0] + '</td>' +
        '<td align="left" valign="top" style="text-align:left;padding:8px 12px;font-weight:bold;font-size:13px' + (k ? ';border-top:1px solid ' + c.line : '') + '">' + d[1] + '</td></tr>';
    }).join('') + '</table>');

  const footer = 'If you have any question about this evaluation, reply to this email or talk to <b>' + esc_(r.evaluator || 'the Quality team') + '</b>.<br>' +
    '<span dir="ltr">' + esc_(evalId_(r)) + '</span> · ' + esc_(String(config_().senderName || 'Quality Team')) + ' · Tres Jolie';
  return mailShell_(look.accent, esc_(kind), (o.prog || o.tlnc || o.coaching ? '📊 ' : '📋 ') + 'Evaluation result · ' + esc_(r.agent), inner, footer);
}

// Send the agent their result. Returns what goes in the 'Emailed to agent' column ('' = not sent).
function emailAgent_(r) {
  const purpose = r.purpose || (r.rolePlay ? 'roleplay' : r.sampleRef ? 'calibration' : 'live');
  // Evaluators who send from their own Outlook (mailMode 'outlook' / 'outlookweb'), or the whole team when the owner
  // set result emails to manual, get no automatic email.
  if (!EMAIL_AGENTS || r.test || !mailablePurpose_(purpose) || (r.mailMode && r.mailMode !== 'auto') || config_().mailSend === 'manual') return '';
  const ro = readRoster_();
  if (!ro.emails[r.agent]) return '';
  try {
    const mail = resultMail_(r, ro);
    MailApp.sendEmail(mail);
    return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm') + ' → ' + mail.to;
  } catch (err) {
    ensureMailTriggers_();
    return 'Not sent: ' + String(err).slice(0, 200);
  }
}
function mailablePurpose_(p) { return ['live', 'certcall', 'coaching', 'postcoach', 'program'].indexOf(p) !== -1; }

// Does this evaluation count on the agent? Only Agent level / Program level depend on the team setting (countLevel, countFrom).
function countLevelOn_(day, cfg) {
  const lv = ['live', 'program', 'both'].indexOf(cfg.countLevel) !== -1 ? cfg.countLevel : 'program';
  return cfg.countFrom && day && day < cfg.countFrom ? 'live' : lv;
}
function onAccount_(r) { return !!(r && r.dispute && r.dispute.result === 'account'); }
function countsOnAgent_(r, cfg) {
  if (onAccount_(r)) return false;
  const p = r.purpose || 'live';
  if (p !== 'live' && p !== 'program') return false;
  const lv = countLevelOn_(String(r.interactionDate || r.evalDate || '').slice(0, 10), cfg || config_());
  return lv === 'both' || lv === p;
}
// The designed result email (to, cc, subject, HTML), sent automatically or handed to the evaluator to send from Outlook.
function resultMail_(r, ro) {
  const purpose = r.purpose || (r.rolePlay ? 'roleplay' : r.sampleRef ? 'calibration' : 'live');
  const to = ro.emails[r.agent] || '';
  const evEmail = ro.evalEmails[r.evaluator] || '';
  const nc = (purpose === 'live' || purpose === 'program') && !countsOnAgent_(r, config_());
  const coaching = purpose === 'coaching', cert = purpose === 'certcall', post = purpose === 'postcoach', prog = nc && purpose === 'program', tlnc = nc && purpose === 'live';
  // Program level (Quality's account sample) is emailed too, so it's on record and the agent knows the call was heard; it says clearly it doesn't count.
  const form = r.form === 'whatsapp' ? 'WhatsApp chat' : 'call';
  const when = String(r.interactionDate || '').replace('T', ' ');
  const pass = r.result === 'Pass';
  const isWow = r.callTag === 'wow', isGood = r.callTag === 'good';
  const html = resultMailHtml_(r, { form: form, when: when, pass: pass, isWow: isWow, isGood: isGood, coaching: coaching, cert: cert, post: post, prog: prog, tlnc: tlnc });
  const senderName = String(config_().senderName || 'Quality Team').trim() || 'Quality Team';
  const subjPrefix = (isWow ? '🌟🏆 WOW CALL! – ' : isGood ? '👍 Good Call – ' : '') + (coaching ? '💡 Extra target – ' : prog ? '📊 Program sample (not counted) – ' : tlnc ? '📋 Team leader evaluation (not counted) – ' : post ? 'Coaching call – ' : cert ? 'Certification evaluation – ' : 'Quality evaluation – ');
  const statusTag = coaching ? '' : (isWow ? ' – 🌟 Passed (' + pct_(r.final) + ')' : pass ? ' – ✅ Passed (' + pct_(r.final) + ')' : ' – ⚠️ Failed (' + pct_(r.final) + ')');
  const mail = { to: to, subject: subjPrefix + form + ' – ' + when.slice(0, 10) + statusTag + ' [' + evalId_(r) + ']',
    htmlBody: html, name: fromName_(r.evaluator, senderName) };
  const cc = [evEmail].concat(resultCcList_()).filter(function (x, i, a) { return /@/.test(x) && a.indexOf(x) === i && x !== to; });
  if (evEmail) mail.replyTo = evEmail;
  if (cc.length) mail.cc = cc.join(',');
  return mail;
}
// For manual sending: the same designed email for one saved evaluation, so the evaluator pastes it into Outlook.
// The evaluator's own address isn't CC'd (they are the sender).
function resultMailFor_(id, me) {
  const sh = sheet_();
  const at = findRow_(sh, id);
  if (at === -1) return { ok: false, error: 'Not found' };
  let r; try { r = JSON.parse(sh.getRange(at, JSON_COL).getValue()); } catch (err) { return { ok: false, error: 'Bad record' }; }
  const ro = readRoster_();
  aliasFix_(r, ro);
  const m = resultMail_(r, ro), mine = String(me && me.email || '').toLowerCase();
  const cc = String(m.cc || '').split(',').filter(function (x) { return x && x.toLowerCase() !== mine && x !== (ro.evalEmails[r.evaluator] || ''); });
  return { ok: true, to: m.to, cc: cc.join(','), subject: m.subject, html: m.htmlBody };
}

// The sender name agents see: the evaluator's own name with the team name ("Mostafa Mohamed · Quality Team").
// The address stays the script owner's Gmail (Apps Script can't send from someone else's Outlook); replies go to the evaluator.
function fromName_(evaluator, team) {
  const ev = String(evaluator || '').trim();
  return (ev ? ev + ' · ' : '') + (team || 'Quality Team');
}
// The fixed CC on result emails. With ccMode 'digest' the managers get one summary email a day instead (saves the daily email quota).
function resultCcList_() {
  const c = config_();
  if (c.ccMode === 'digest') return [];
  return String(c.ccResults || '').split(/[,;\s]+/).filter(String);
}

// Gmail allows ~100 recipients a day (CC counts). When it runs out, result emails are kept as "Not sent" and this
// hourly job sends them as soon as the quota frees up (last 7 days only), so nothing is lost.
function retryResultEmails() {
  const sh = sheet_();
  const n = sh.getLastRow() - 1;
  if (n < 1 || sh.getLastColumn() < COLUMNS.length || config_().mailSend === 'manual') return 0;
  const saved = sh.getRange(2, 1, n, 1).getValues().flat();
  const notes = sh.getRange(2, COLUMNS.length, n, 1).getValues().flat();
  const cut = Date.now() - 7 * 86400000;
  let sent = 0;
  for (let i = 0; i < n; i++) {
    if (String(notes[i]).indexOf('Not sent') !== 0) continue;
    const t = saved[i] instanceof Date ? saved[i].getTime() : new Date(saved[i]).getTime();
    if (!(t >= cut)) continue;
    if (MailApp.getRemainingDailyQuota() < 8) break; // keep a few for sign-in codes
    let r; try { r = JSON.parse(sh.getRange(i + 2, JSON_COL).getValue()); } catch (err) { continue; }
    if (r.mailedAt) { sh.getRange(i + 2, COLUMNS.length).setValue('Sent by hand from Outlook'); continue; } // the evaluator sent it themselves
    const note = emailAgent_(r);
    sh.getRange(i + 2, COLUMNS.length).setValue(note || '');
    if (String(note).indexOf('Not sent') === 0) break;
    sent++;
  }
  return sent;
}

// One email a day (9 am) to the "Always CC" people with yesterday's evaluations, used when ccMode is 'digest'.
function resultsDigest() {
  const c = config_();
  const to = String(c.ccResults || '').split(/[,;\s]+/).filter(function (x) { return /@/.test(x); });
  if (c.ccMode !== 'digest' || !to.length) return 0;
  const sh = sheet_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return 0;
  const tz = Session.getScriptTimeZone();
  const day = Utilities.formatDate(new Date(Date.now() - 86400000), tz, 'yyyy-MM-dd');
  const saved = sh.getRange(2, 1, n, 1).getValues().flat();
  const json = sh.getRange(2, JSON_COL, n, 1).getValues().flat();
  const notes = sh.getLastColumn() >= COLUMNS.length ? sh.getRange(2, COLUMNS.length, n, 1).getValues().flat() : [];
  const rows = [];
  for (let i = 0; i < n; i++) {
    const d = saved[i] instanceof Date ? saved[i] : new Date(saved[i]);
    if (isNaN(d.getTime()) || Utilities.formatDate(d, tz, 'yyyy-MM-dd') !== day) continue;
    let r; try { r = JSON.parse(json[i]); } catch (err) { continue; }
    if (r.test || r.purpose === 'gauge') continue;
    rows.push({ r: r, note: String(notes[i] || '') });
  }
  if (!rows.length) return 0;
  const td = 'padding:6px 8px;border-top:1px solid #e5e7eb;font-size:13px';
  const fails = rows.filter(function (x) { return x.r.result && x.r.result !== 'Pass' && x.r.purpose !== 'coaching'; }).length;
  const table = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">' +
    '<tr style="background:#f3f4f6"><th align="left" style="' + td + '">ID</th><th align="left" style="' + td + '">Agent</th><th align="left" style="' + td + '">Evaluator</th><th align="left" style="' + td + '">Type</th><th align="left" style="' + td + '">Score</th><th align="left" style="' + td + '">Emailed</th></tr>' +
    rows.map(function (x) {
      const r = x.r, ok = x.note && x.note.indexOf('Not sent') !== 0;
      return '<tr><td style="' + td + '" dir="ltr">' + esc_(evalId_(r)) + '</td><td style="' + td + '">' + esc_(r.agent) + '</td><td style="' + td + '">' + esc_(r.evaluator) + '</td><td style="' + td + '">' + esc_(purposeLabel_(r)) + '</td>' +
        '<td style="' + td + ';font-weight:bold;color:' + (r.result === 'Pass' ? '#15803d' : '#b91c1c') + '">' + (r.purpose === 'coaching' ? '' : esc_(pct_(r.final)) + ' ' + (r.result === 'Pass' ? '✅' : '⚠️')) + '</td>' +
        '<td style="' + td + '">' + (ok ? '✓' : x.note ? '⏳ queued' : '–') + '</td></tr>';
    }).join('') + '</table>';
  const body = mailBox_('📋 ' + rows.length + ' evaluation(s) on ' + day + (fails ? ' · ' + fails + ' failed' : ''), table) +
    '<p style="color:#555;font-size:13px">Each agent got their own result email. Open the QA scorecard for the details.</p>';
  if (MailApp.getRemainingDailyQuota() < to.length + 8) return 0;
  MailApp.sendEmail({ to: to.join(','), name: String(c.senderName || 'Quality Team'), subject: 'QA results summary – ' + day + ' (' + rows.length + ')', htmlBody: mailWrap_('Quality evaluations yesterday', body) });
  return rows.length;
}

// True when sending to n more people still leaves room for about 25 result emails and sign-in codes today.
function quotaOk_(n) { try { return MailApp.getRemainingDailyQuota() >= n + 25; } catch (err) { return true; } }

// Installs the hourly retry and the 9 am summary once (no need to run anything by hand).
function ensureMailTriggers_() {
  const props = PropertiesService.getScriptProperties();
  if (props.getProperty('mailTriggers') === 'v1') return;
  try {
    const have = ScriptApp.getProjectTriggers().map(function (t) { return t.getHandlerFunction(); });
    if (have.indexOf('retryResultEmails') === -1) ScriptApp.newTrigger('retryResultEmails').timeBased().everyHours(1).create();
    if (have.indexOf('resultsDigest') === -1) ScriptApp.newTrigger('resultsDigest').timeBased().everyDays(1).atHour(9).create();
    props.setProperty('mailTriggers', 'v1');
  } catch (err) { /* tried again on the next save */ }
}
function setupResultEmails() { PropertiesService.getScriptProperties().deleteProperty('mailTriggers'); ensureMailTriggers_(); return retryResultEmails(); }

// Record a coaching session on an evaluation. Any evaluator can (team leaders coach on evaluations done by Quality),
// so only the coaching fields are changed, never the score.
function saveCoaching_(id, c, me) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_();
    const at = findRow_(sh, id);
    if (at === -1) return { ok: false, error: 'Not found' };
    const r = JSON.parse(sh.getRange(at, JSON_COL).getValue());
    const when = new Date(c.coachedAt);
    if (isNaN(when.getTime()) || when.getTime() > Date.now() + 10 * 60000) return { ok: false, error: 'Bad coaching time' };
    // Proof: the code the agent received by email. Needed once per evaluation; editing a proven coaching keeps the proof.
    // The owner may save without it, which is recorded as not proven.
    let proven = false;
    if (!r.coachVerified && coachCodeOn_()) {
      const chk = coachCodeCheck_(id, c.code);
      if (chk.ok) { proven = true; r.coachVerified = true; r.coachCodeSentAt = chk.sentAt; r.coachVerifiedAt = new Date().toISOString(); }
      else if (!(me.owner && !String(c.code || '').trim())) return chk;
      else r.coachOverride = me.name || 'owner';
    }
    r.coached = true; r.coachedAt = when.toISOString(); r.coachedBy = me.owner && c.coachedBy ? String(c.coachedBy).slice(0, 80) : (me.name || c.coachedBy || '');
    r.coachPoints = Array.isArray(c.coachPoints) ? c.coachPoints.map(String).slice(0, 60) : [];
    r.coachNote = String(c.coachNote || '').slice(0, 2000); r.coachAck = !!c.coachAck;
    if (c.coachMailedAt) r.coachMailedAt = String(c.coachMailedAt).slice(0, 40);
    r.feedback = r.feedback || {}; r.feedback.coached = true; r.feedback.coachedAt = r.coachedAt;
    r.editedAt = new Date().toISOString(); r.editedBy = r.coachedBy;
    const savedAt = sh.getRange(at, 1).getValue();
    const vals = row_(r, savedAt);
    vals[COLUMNS.length - 1] = sh.getRange(at, COLUMNS.length).getValue();
    sh.getRange(at, 1, 1, COLUMNS.length).setValues([vals]);
    format_(sh, at);
    if (proven) queueMail_('back', r);
    return { ok: true, record: r };
  } finally {
    lock.releaseLock();
  }
}

// ---------- proof of coaching: agent code (Hussein, 2026-11-30) ----------
// The coach presses "send the code" at the start of the session. The agent gets a 6-digit code by email (the coach never
// sees it) and gives it to the coach at the end; the coaching only saves with it. Asking again resends the same code.
const COACH_CODE_HOURS = 12;
function coachCodeOn_() { return config_().coachCode !== 'off'; }
function coachCodeSend_(id, me) {
  const sh = sheet_();
  const at = findRow_(sh, id);
  if (at === -1) return { ok: false, error: 'Not found' };
  let r; try { r = JSON.parse(sh.getRange(at, JSON_COL).getValue()); } catch (err) { return { ok: false, error: 'Bad record' }; }
  if (r.coachVerified) return { ok: true, already: true };
  const ro = readRoster_(); aliasFix_(r, ro);
  const to = ro.emails[r.agent];
  if (!to) return { ok: false, error: 'No email for ' + r.agent + ' in the Names list' };
  const props = PropertiesService.getScriptProperties(), k = 'cco_' + hash_(String(id));
  const live = JSON.parse(props.getProperty(k) || 'null');
  if (live && live.exp > Date.now() && Date.now() - (live.last || 0) < 45 * 1000) return { ok: true, wait: true, to: maskEmail_(to) };
  const fresh = !(live && live.exp > Date.now() + 30 * 60000);
  const o = fresh ? { c: String(Math.floor(100000 + Math.random() * 900000)), at: new Date().toISOString(), exp: Date.now() + COACH_CODE_HOURS * 36e5, by: me.name || '', tries: 0 } : live;
  o.last = Date.now();
  props.setProperty(k, JSON.stringify(o));
  const coach = me.name || r.evaluator || 'your coach';
  const c = MAIL_;
  const inner = '<div>Hi <b>' + esc_(r.agent) + '</b>,</div>' +
    '<div><b>' + esc_(coach) + '</b> is starting a coaching session with you about evaluation <b dir="ltr">' + esc_(evalId_(r)) + '</b>.</div>' +
    mailNote_(c.blueBg, c.blue, c.blue, '🔐 Your coaching code', '<div dir="ltr" style="font-size:26px;font-weight:bold;letter-spacing:4px">' + o.c + '</div>') +
    mailNote_(c.amberBg, c.amber, c.amber, 'Important', 'Give this code to ' + esc_(coach) + ' <b>only at the end of the session</b>, after you have listened to the call together. It confirms that the session really took place. Never share it if there was no session.');
  const html = mailShell_(c.blue, 'Coaching session', '🔐 Coaching code · ' + esc_(r.agent), inner, '<span dir="ltr">' + esc_(evalId_(r)) + '</span> · ' + esc_(String(config_().senderName || 'Quality Team')) + ' · Tres Jolie');
  try { MailApp.sendEmail({ to: to, subject: '🔐 Coaching code ' + o.c + ' [' + evalId_(r) + ']', htmlBody: html, name: 'QA Scorecard' }); }
  catch (err) { return { ok: false, error: String(err).slice(0, 200) }; }
  return { ok: true, to: maskEmail_(to), sentAt: o.at };
}
function coachCodeCheck_(id, code) {
  const props = PropertiesService.getScriptProperties(), k = 'cco_' + hash_(String(id));
  const o = JSON.parse(props.getProperty(k) || 'null');
  const typed = String(code || '').replace(/\D/g, '');
  if (!o || o.exp < Date.now()) return { ok: false, error: typed ? 'coach_code_expired' : 'coach_code_needed' };
  if (!typed) return { ok: false, error: 'coach_code_needed' };
  if ((o.tries || 0) >= 5) { props.deleteProperty(k); return { ok: false, error: 'coach_code_tries' }; }
  if (typed !== o.c) { o.tries = (o.tries || 0) + 1; props.setProperty(k, JSON.stringify(o)); return { ok: false, error: 'coach_code_wrong' }; }
  props.deleteProperty(k);
  return { ok: true, sentAt: o.at };
}
function maskEmail_(e) { const m = String(e).split('@'); return m.length === 2 ? m[0].slice(0, 2) + '•••@' + m[1] : ''; }
// Queue focal point emails: 'off' when an agent fails an evaluation (off the queue until coached), 'back' when the
// coaching was proven by the agent's code. Nothing is sent when no focal point email is set in Settings.
function queueMail_(kind, r) {
  const to = String(config_().queueEmails || '').trim();
  if (!to || r.test) return;
  const p = r.purpose || 'live';
  if (['calibration', 'roleplay', 'gauge'].indexOf(p) !== -1) return;
  const c = MAIL_, tz = Session.getScriptTimeZone(), now = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd HH:mm');
  const off = kind === 'off', rel = kind === 'release';
  const inner = rel
    ? '<div>Evaluation <b dir="ltr">' + esc_(evalId_(r)) + '</b> for <b>' + esc_(r.agent) + '</b> was reviewed by Quality and no longer needs coaching.</div>' +
      mailNote_(c.greenBg, c.green, c.green, '✅ Back on the queue', esc_(r.agent) + ' can go back on the queue, unless another evaluation is still waiting for coaching.')
    : off
    ? '<div><b>' + esc_(r.agent) + '</b> failed evaluation <b dir="ltr">' + esc_(evalId_(r)) + '</b> (scored by ' + esc_(r.evaluator || '') + ').</div>' +
      mailNote_(c.redBg || c.amberBg, c.red || c.amber, c.red || c.amber, '⏸ Off the queue until coached', 'Please take <b>' + esc_(r.agent) + '</b> off the queue now. You will get another email when the coaching session is done and confirmed by the agent\'s code.')
    : '<div>The coaching session for <b>' + esc_(r.agent) + '</b> on evaluation <b dir="ltr">' + esc_(evalId_(r)) + '</b> is done.</div>' +
      mailNote_(c.greenBg, c.green, c.green, '✅ Back on the queue', 'Coached by <b>' + esc_(r.coachedBy || '') + '</b>, confirmed by the agent\'s code at <span dir="ltr">' + now + '</span>. ' + esc_(r.agent) + ' can go back on the queue.');
  const html = mailShell_(off ? (c.red || c.amber) : c.green, 'Queue', (off ? '⏸ Off the queue · ' : '✅ Back on the queue · ') + esc_(r.agent), inner, '<span dir="ltr">' + esc_(evalId_(r)) + '</span> · QA Scorecard');
  try { MailApp.sendEmail({ to: to, subject: (off ? '⏸ Off the queue until coached: ' : rel ? '✅ Reviewed, back on the queue: ' : '✅ Coached, back on the queue: ') + r.agent + ' [' + evalId_(r) + ']', htmlBody: html, name: 'QA Scorecard' }); } catch (err) { /* best effort */ }
}

// ---------- objection result (Mohamed, 2026-12-27) ----------
// Decided on the whole call, after the evaluation, by Quality or the owner. r.dispute.result:
//   account  = proven cause outside the agent's control: the error stays on the account's results, but the call leaves the
//              agent's score, repeated-failure ladder and coaching list (never turned into a pass: COPC R8.0 3.4.1.e);
//   fixed    = the evaluation itself was wrong, so the evaluator corrects it (for the agent and the account);
//   rejected = the objection wasn't accepted, everything stays as it was.
// Evaluations saved before DISPUTE_FROM can only be decided while they are failed and not coached yet.
const DISPUTE_FROM = '2026-12-27';
const DISPUTE_CAUSES = { leader: 'Wrong answer from a team leader / support / mentor', kb: 'Knowledge base wrong, outdated or missing it', update: 'Update that did not reach the agent', untrained: 'Agent was never trained on it', english: 'English call (agent not hired for English)', system: 'System problem', other: 'Other' };
const DISPUTE_COL = COLUMNS.length + 1; // 'Objection result', after the email note, so nothing else moves
function disputeText_(d) {
  if (!d) return '';
  return d.result === 'account' ? 'Account only (not on the agent) · ' + (DISPUTE_CAUSES[d.cause] || d.cause) : d.result === 'fixed' ? 'Evaluation was wrong' + (d.fixedAt ? ' · corrected' : ' · to be corrected') : 'Objection rejected (counts)';
}
function disputeCell_(sh, row, d) {
  if (sh.getMaxColumns() < DISPUTE_COL) sh.insertColumnsAfter(sh.getMaxColumns(), DISPUTE_COL - sh.getMaxColumns());
  if (!sh.getRange(1, DISPUTE_COL).getValue()) sh.getRange(1, DISPUTE_COL).setValue('Objection result').setFontWeight('bold');
  sh.getRange(row, DISPUTE_COL).setValue(disputeText_(d));
}
// Who gave the wrong answer is private: kept in the script properties, never in the sheet or the evaluation itself, and sent
// only to Quality and the owner (doGet). Never in an email, a report or the leaders' view.
function sourceSet_(id, name) {
  const P = PropertiesService.getScriptProperties(), k = 'dspSrc_' + id;
  if (name) P.setProperty(k, name); else P.deleteProperty(k);
}
function disputeRole_(me, ro) { return !!(me.owner || (me.name && (ro || readRoster_()).quality.some(function (q) { return nameKey_(q) === nameKey_(me.name); }))); }
function setDispute_(id, d, me) {
  if (!disputeRole_(me)) return { ok: false, error: 'dispute_not_allowed' };
  d = d || {};
  const txt = function (v, n) { return String(v || '').trim().slice(0, n); };
  if (['account', 'fixed', 'rejected'].indexOf(d.result) === -1) return { ok: false, error: 'Bad decision' };
  if (d.result === 'account' && (!DISPUTE_CAUSES[d.cause] || (d.cause !== 'english' && !txt(d.proof, 500)) || !d.noOther)) return { ok: false, error: 'dispute_need' };
  const who = d.result === 'account' && d.cause === 'leader' ? txt(d.who, 80) : '';
  if (who && !d.heard) return { ok: false, error: 'dispute_heard' };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let r, prev;
  try {
    const sh = sheet_(), at = findRow_(sh, id);
    if (at === -1) return { ok: false, error: 'Not found' };
    r = JSON.parse(sh.getRange(at, JSON_COL).getValue());
    prev = r.dispute || null;
    if (r.test || !mailablePurpose_(r.purpose || (r.rolePlay ? 'roleplay' : r.sampleRef ? 'calibration' : 'live'))) return { ok: false, error: 'dispute_closed' };
    const savedAt = sh.getRange(at, 1).getValue(), saved = new Date(savedAt).getTime() ? new Date(savedAt) : new Date(r.savedAt || 0);
    const isNew = Utilities.formatDate(saved, Session.getScriptTimeZone(), 'yyyy-MM-dd') >= DISPUTE_FROM;
    if (!prev && !isNew && !(r.result === 'Fail' && !wasCoached_(r))) return { ok: false, error: 'dispute_closed' };
    const now = new Date().toISOString();
    r.dispute = { result: d.result, cause: d.result === 'account' ? d.cause : '', ref: d.result === 'account' && ['leader', 'english'].indexOf(d.cause) === -1 ? txt(d.ref, 200) : '', proof: txt(d.proof, 500), correct: d.result === 'account' ? txt(d.correct, 1000) : '', by: me.name || 'owner', at: now };
    if (prev) r.dispute.log = (prev.log || []).concat([{ result: prev.result, cause: prev.cause || '', by: prev.by, at: prev.at }]).slice(-10);
    r.editedAt = now; r.editedBy = r.dispute.by;
    const vals = row_(r, savedAt);
    vals[COLUMNS.length - 1] = sh.getRange(at, COLUMNS.length).getValue();
    sh.getRange(at, 1, 1, COLUMNS.length).setValues([vals]);
    format_(sh, at);
    disputeCell_(sh, at, r.dispute);
    sourceSet_(id, who);
  } finally {
    lock.releaseLock();
  }
  if (r.result === 'Fail' && !wasCoached_(r)) {
    const was = !!prev && prev.result === 'account', is = r.dispute.result === 'account';
    if (is && !was) queueMail_('release', r);
    if (was && !is) queueMail_('off', r);
  }
  let emailed = false, emailNote = '';
  if (d.mail && d.result !== 'fixed' && EMAIL_AGENTS && config_().mailSend !== 'manual') { // a wrong evaluation is emailed once it is corrected
    const m = disputeMail_(r, readRoster_());
    if (!m.to) emailNote = 'no_email';
    else try { MailApp.sendEmail(m); emailed = true; } catch (err) { emailNote = String(err).slice(0, 200); }
  }
  if (who) r.dispute.who = who; // only in this answer to Quality / the owner
  return { ok: true, record: r, emailed: emailed, emailNote: emailNote };
}
function wasCoached_(r) { return !!(r.coached || r.coachedAt || (r.feedback && r.feedback.coached)); }
function disputeMail_(r, ro) {
  const c = MAIL_, d = r.dispute || {}, acc = d.result === 'account', fixed = d.result === 'fixed';
  const to = ro.emails[r.agent] || '', when = String(r.interactionDate || '').replace('T', ' ');
  let inner = '<div>Hi <b>' + esc_(r.agent) + '</b>,</div>' +
    '<div>Quality reviewed evaluation <b dir="ltr">' + esc_(evalId_(r)) + '</b>' + (when ? ' (<span dir="ltr">' + esc_(when) + '</span>)' : '') + '. This is the decision:</div>';
  if (acc && d.cause === 'english') {
    inner += mailNote_(c.greenBg, c.green, c.green, '✅ Not counted in your score', 'This was an English call, and English calls are not part of the role you were hired for. It does not count in your score or in the repeated-failure stages, and it needs no coaching session. Thank you for supporting the customer 👏');
    if (d.correct) inner += mailSection_('The correct information', mailNote_(c.blueBg, c.blue, c.blue, '', enHtml_(d.correct)));
  } else if (acc) {
    inner += mailNote_(c.greenBg, c.green, c.green, '✅ Not counted in your score', 'The error came from something outside your control, so this call does not count in your score or in the repeated-failure stages, and it needs no coaching session. It stays recorded on the account so the cause gets fixed.') +
      mailSection_('Cause', '<div>' + esc_(DISPUTE_CAUSES[d.cause] || '') + '</div>');
    if (d.correct) inner += mailSection_('The correct information', mailNote_(c.blueBg, c.blue, c.blue, '', enHtml_(d.correct)));
    inner += mailNote_(c.amberBg, c.amber, c.amber, 'From now on', 'Please use the correct information on every call. If the same error happens again, it will count.');
  } else if (fixed) {
    inner += mailNote_(c.blueBg, c.blue, c.blue, '✏️ The evaluation was corrected', 'Your evaluation had a scoring mistake and it is now corrected. The new result is <b>' + esc_(r.result === 'Pass' ? 'Passed' : 'Failed') + ' (' + pct_(r.final) + ')</b>.');
  } else {
    inner += mailNote_(c.grayBg, c.gray, c.gray, 'The result stays the same', 'After the review, the evaluation still counts in your score.') + (d.proof ? mailSection_('Reason', '<div>' + enHtml_(d.proof) + '</div>') : '');
  }
  const team = String(config_().senderName || 'Quality Team').trim() || 'Quality Team', byMail = ro.evalEmails[d.by] || '';
  const mail = { to: to, subject: (acc ? '✅ Not counted in your score' : fixed ? '✏️ Evaluation corrected' : 'Evaluation review') + ' [' + evalId_(r) + ']',
    htmlBody: mailShell_(acc ? c.green : c.blue, 'Evaluation review', '⚖️ Review result · ' + esc_(r.agent), inner, 'If you have any question, reply to this email.<br><span dir="ltr">' + esc_(evalId_(r)) + '</span> · ' + esc_(team) + ' · Tres Jolie'), name: fromName_(d.by, team) };
  const cc = [byMail, ro.evalEmails[r.evaluator] || ''].concat(resultCcList_()).filter(function (x, i, a) { return /@/.test(x) && a.indexOf(x) === i && x !== to; });
  if (byMail) mail.replyTo = byMail;
  if (cc.length) mail.cc = cc.join(',');
  return mail;
}
// The same email for a team that sends by hand from Outlook.
function disputeMailHand_(id, me) {
  const sh = sheet_(), at = findRow_(sh, id);
  if (at === -1) return { ok: false, error: 'Not found' };
  const r = JSON.parse(sh.getRange(at, JSON_COL).getValue()), ro = readRoster_();
  aliasFix_(r, ro);
  if (!r.dispute) return { ok: false, error: 'No decision yet' };
  const m = disputeMail_(r, ro), mine = String(me && me.email || '').toLowerCase();
  return { ok: true, to: m.to, cc: String(m.cc || '').split(',').filter(function (x) { return x && x.toLowerCase() !== mine; }).join(','), subject: m.subject, html: m.htmlBody };
}

// Coaching session summary to the agent (points coached, what was agreed), sent after the coach saves the session.
function sendCoaching_(id) {
  const m = coachingMailFor_(id);
  if (!m.ok) return m;
  try { MailApp.sendEmail(m.mail); } catch (err) { return { ok: false, error: String(err).slice(0, 200) }; }
  return { ok: true };
}

// Coaching session summary in the same design as the result email (sent automatically or pasted into Outlook by hand).
function coachingMailFor_(id) {
  const sh = sheet_();
  const at = findRow_(sh, id);
  if (at === -1) return { ok: false, error: 'Not found' };
  let r;
  try { r = JSON.parse(sh.getRange(at, JSON_COL).getValue()); } catch (err) { return { ok: false, error: 'Bad record' }; }
  if (!r.coachedAt) return { ok: false, error: 'Not coached yet' };
  const ro = readRoster_();
  aliasFix_(r, ro);
  const to = ro.emails[r.agent];
  if (!to) return { ok: false, error: 'No email for ' + r.agent + ' in the Names list' };
  const c = MAIL_;
  const coach = r.coachedBy || r.evaluator || '';
  const coachEmail = ro.evalEmails[coach] || ro.evalEmails[r.evaluator] || '';
  const tz = Session.getScriptTimeZone();
  const when = Utilities.formatDate(new Date(r.coachedAt), tz, 'yyyy-MM-dd HH:mm');
  const pts = (r.items || []).filter(function (i) { return (r.coachPoints || []).indexOf((i.kind === 'NC' ? 'N' : '') + i.id) !== -1; });
  let inner = '<div>Hi <b>' + esc_(r.agent) + '</b>,</div>' +
    '<div>Here is a summary of our coaching session on <b dir="ltr">' + when + '</b> about evaluation <b dir="ltr">' + esc_(evalId_(r)) + '</b>' +
    (r.interactionDate ? ' (call on <span dir="ltr">' + esc_(String(r.interactionDate).replace('T', ' ')) + '</span>)' : '') + '.</div>';
  if (pts.length) inner += mailSection_('What we worked on', pts.map(function (i) {
    return mailNote_(c.blueBg, c.blue, c.blue, '', esc_(i.text) + (i.comment ? '<div style="color:' + c.soft + ';font-size:13px;margin-top:2px">' + enHtml_(i.comment) + '</div>' : ''));
  }).join(''));
  if (r.coachNote) inner += mailSection_('What we agreed', mailNote_(c.greenBg, c.green, c.green, '', enHtml_(r.coachNote)));
  inner += mailNote_(c.amberBg, c.amber, c.amber, '🎧 Next step', 'We will listen to your first call after this session to make sure these points are in place.');
  const team = String(config_().senderName || 'Quality Team').trim() || 'Quality Team';
  const footer = 'If you have any question, reply to this email or talk to <b>' + esc_(coach || 'the Quality team') + '</b>.<br>' +
    '<span dir="ltr">' + esc_(evalId_(r)) + '</span> · ' + esc_(team) + ' · Tres Jolie';
  const html = mailShell_(c.blue, 'Coaching session', '📝 Coaching summary · ' + esc_(r.agent), inner, footer);
  const mail = { to: to, subject: '📝 Coaching session summary – ' + when.slice(0, 10) + ' [' + evalId_(r) + ']', htmlBody: html, name: fromName_(coach, team) };
  const cc = [coachEmail].concat(resultCcList_()).filter(function (x, i, a) { return /@/.test(x) && a.indexOf(x) === i && x !== to; });
  if (coachEmail) mail.replyTo = coachEmail;
  if (cc.length) mail.cc = cc.join(',');
  return { ok: true, mail: mail, coachEmail: coachEmail };
}
function coachingMailHand_(id, me) {
  const m = coachingMailFor_(id);
  if (!m.ok) return m;
  const mine = String(me && me.email || '').toLowerCase();
  const cc = String(m.mail.cc || '').split(',').filter(function (x) { return x && x.toLowerCase() !== mine && x !== m.coachEmail; });
  return { ok: true, to: m.mail.to, cc: cc.join(','), subject: m.mail.subject, html: m.mail.htmlBody };
}

function row_(r, savedAt) {
  const missed = r.items.filter(function (i) { return i.result === 'Not met' || i.result === 'Error'; })
    .map(function (i) { return i.id + ' ' + i.text; }).join(' | ');
  const fb = r.feedback || {};
  // Phone numbers are stored as text so Sheets keeps the leading + and zeros.
  return [savedAt, r.id, r.form, r.agent, r.evaluator, r.evalDate, r.interactionDate, r.odooRef,
    r.type, r.outcome, r.duration, r.kbVersion, r.sampleRef, r.ncScore, r.cc, r.eu, r.bc, r.critical,
    r.final, r.result, missed, fb.strengths, fb.improve, fb.coaching, JSON.stringify(r),
    purposeLabel_(r), r.test ? 'Yes' : 'No',
    r.phone ? "'" + r.phone : '', r.editedAt || '', r.editedBy || '', ''];
}

function format_(sh, row) {
  sh.getRange(row, 14, 1, 4).setNumberFormat('0%');
  sh.getRange(row, 19).setNumberFormat('0%');
}

function findRow_(sh, id) {
  if (sh.getLastRow() < 2) return -1;
  const ids = sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues().flat();
  const i = ids.indexOf(id);
  return i === -1 ? -1 : i + 2;
}

// Correct a saved evaluation in place (same ID), keeping its original save time.
function updateRecord_(r) {
  if (!r || !r.id || !Array.isArray(r.items)) return { ok: false, error: 'Bad record' };
  let corrected = null;
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_();
    const row = findRow_(sh, r.id);
    if (row === -1) { sh.appendRow(row_(r, new Date())); format_(sh, sh.getLastRow()); syncItems_(r, new Date()); return { ok: true, added: true }; }
    const savedAt = sh.getRange(row, 1).getValue();
    // The objection result only changes through setDispute_, so a device with an older copy can't drop or invent it.
    let old = {}; try { old = JSON.parse(sh.getRange(row, JSON_COL).getValue()) || {}; } catch (err) { /* keep going */ }
    delete r.dispute; if (old.dispute) r.dispute = old.dispute;
    const scored = function (x) { return JSON.stringify([x.final, (x.items || []).map(function (i) { return i.result; })]); };
    if (r.dispute && r.dispute.result === 'fixed' && !r.dispute.fixedAt && scored(old) !== scored(r)) { r.dispute.fixedAt = new Date().toISOString(); corrected = old; disputeCell_(sh, row, r.dispute); }
    const vals = row_(r, savedAt);
    vals[COLUMNS.length - 1] = sh.getRange(row, COLUMNS.length).getValue(); // keep the email note
    sh.getRange(row, 1, 1, COLUMNS.length).setValues([vals]);
    format_(sh, row);
    syncItems_(r, savedAt);
  } finally {
    lock.releaseLock();
  }
  if (corrected) { // the correction that followed an accepted objection: tell the agent, and the queue if it no longer fails
    if (corrected.result === 'Fail' && r.result === 'Pass' && !wasCoached_(corrected)) queueMail_('release', r);
    if (EMAIL_AGENTS && config_().mailSend !== 'manual') { const m = disputeMail_(r, readRoster_()); if (m.to) try { MailApp.sendEmail(m); } catch (err) { /* best effort */ } }
  }
  return { ok: true, dispute: r.dispute };
}

// Delete an evaluation: the row moves to the 'Deleted' tab (with who and when), so nothing is lost.
function deleteRecord_(id, by) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_();
    const row = findRow_(sh, id);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let del = ss.getSheetByName(DELETED_NAME);
    if (!del) {
      del = ss.insertSheet(DELETED_NAME);
      del.appendRow(['Deleted at', 'Deleted by'].concat(COLUMNS));
      del.setFrozenRows(1);
      del.getRange(1, 1, 1, COLUMNS.length + 2).setFontWeight('bold');
    }
    const values = row === -1 ? [id] : sh.getRange(row, 1, 1, COLUMNS.length).getValues()[0];
    del.appendRow([new Date(), by || ''].concat(row === -1 ? ['', id] : values));
    if (row !== -1) sh.deleteRow(row);
    removeItems_(id);
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

// Item tabs: one tab per form ('Items - calls', 'Items - whatsapp'), one row per evaluation and one column per
// scorecard item (Met / Not met / N/A for non-critical, Error / No error / N/A for critical), so every error
// is listed under its own header. Kept in step with the Evaluations tab on save, edit and delete.
// To fill them for evaluations saved before this existed, run rebuildItemTabs() once from the editor.
const ITEM_FIXED = ['Saved at', 'ID', 'Agent', 'Evaluator', 'Interaction date', 'Purpose', 'Test', 'Final score', 'Result', 'Critical errors', 'Non-critical missed'];
function itemTab_(form) {
  const name = 'Items - ' + (form || 'calls');
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, ITEM_FIXED.length).setValues([ITEM_FIXED]).setFontWeight('bold');
    sh.setFrozenRows(1); sh.setFrozenColumns(4);
    const rules = [['Error', '#f8d7da', '#842029'], ['Not met', '#fff3cd', '#7a5a00']].map(function (x) {
      return SpreadsheetApp.newConditionalFormatRule().whenTextStartsWith(x[0]).setBackground(x[1]).setFontColor(x[2])
        .setRanges([sh.getRange('L2:ZZ')]).build();
    });
    sh.setConditionalFormatRules(rules);
  }
  return sh;
}
function itemHeader_(i) {
  return (i.kind === 'NC' ? 'N' + i.id : i.id) + ' [' + (i.kind === 'NC' ? 'Non-critical' : 'Critical ' + i.kind) + '] ' + i.text;
}
function itemRowValues_(sh, r, savedAt) {
  const lastCol = Math.max(sh.getLastColumn(), ITEM_FIXED.length);
  const head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  const keys = head.map(function (h) { return h.split(' [')[0]; });
  const add = [];
  (r.items || []).forEach(function (i) {
    const k = i.kind === 'NC' ? 'N' + i.id : i.id;
    if (keys.indexOf(k) === -1) { keys.push(k); head.push(itemHeader_(i)); add.push(itemHeader_(i)); }
  });
  if (add.length) sh.getRange(1, lastCol + 1, 1, add.length).setValues([add]).setFontWeight('bold').setWrap(true);
  const row = new Array(head.length).fill('');
  const ncMissed = (r.items || []).filter(function (i) { return i.kind === 'NC' && i.result === 'Not met'; }).length;
  [savedAt, r.id, r.agent, r.evaluator, r.interactionDate, purposeLabel_(r),
    r.test ? 'Yes' : 'No', r.final, r.result, r.critical || 0, ncMissed].forEach(function (v, n) { row[n] = v; });
  (r.items || []).forEach(function (i) {
    const at = keys.indexOf(i.kind === 'NC' ? 'N' + i.id : i.id);
    row[at] = i.result + (i.result === 'Not met' || i.result === 'Error' ? (i.comment ? ': ' + i.comment : '') : '');
  });
  return row;
}
function syncItems_(r, savedAt) {
  try {
    const sh = itemTab_(r.form);
    const vals = itemRowValues_(sh, r, savedAt);
    const at = findRow_(sh, r.id);
    if (at === -1) sh.appendRow(vals); else sh.getRange(at, 1, 1, vals.length).setValues([vals]);
    const row = at === -1 ? sh.getLastRow() : at;
    sh.getRange(row, 8).setNumberFormat('0%');
  } catch (e) { /* the item tab is a copy for reading; never block a save */ }
}
function removeItems_(id) {
  try {
    SpreadsheetApp.getActiveSpreadsheet().getSheets().forEach(function (sh) {
      if (sh.getName().indexOf('Items - ') !== 0) return;
      const at = findRow_(sh, id); if (at !== -1) sh.deleteRow(at);
    });
  } catch (e) {}
}
// Run once from the Apps Script editor (select it, press Run) to rebuild the item tabs from all saved evaluations.
function rebuildItemTabs() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.getSheets().forEach(function (sh) { if (sh.getName().indexOf('Items - ') === 0) ss.deleteSheet(sh); });
  const sh = sheet_();
  if (sh.getLastRow() < 2) return;
  const data = sh.getRange(2, 1, sh.getLastRow() - 1, JSON_COL).getValues();
  const byForm = {};
  data.forEach(function (d) {
    let r; try { r = JSON.parse(d[JSON_COL - 1]); } catch (e) { return; }
    if (!r || !r.id) return;
    (byForm[r.form || 'calls'] = byForm[r.form || 'calls'] || []).push([r, d[0]]);
  });
  Object.keys(byForm).forEach(function (f) {
    const tab = itemTab_(f);
    const rows = byForm[f].map(function (x) { return itemRowValues_(tab, x[0], x[1]); });
    const w = tab.getLastColumn();
    const out = rows.map(function (r) { while (r.length < w) r.push(''); return r.slice(0, w); });
    tab.getRange(2, 1, out.length, w).setValues(out);
    tab.getRange(2, 8, out.length, 1).setNumberFormat('0%');
  });
}

function deletedIds_() {
  const del = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(DELETED_NAME);
  if (!del || del.getLastRow() < 2) return [];
  return del.getRange(2, 4, del.getLastRow() - 1, 1).getValues().flat().filter(String);
}

// KB / offers updates: each one keeps the exact time it takes effect and the time it was logged.
function kbSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(KB_NAME);
  if (!sh) {
    sh = ss.insertSheet(KB_NAME);
    sh.appendRow(KB_COLUMNS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, KB_COLUMNS.length).setFontWeight('bold');
  }
  return sh;
}

function addKb_(u) {
  if (!u || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(String(u.effective || '')) || !String(u.text || '').trim()) return { ok: false, error: 'Bad update' };
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = kbSheet_();
    const no = sh.getLastRow(); // header is row 1, so the first update is No 1
    sh.appendRow([no, new Date(), "'" + String(u.effective).slice(0, 16), String(u.category || 'other'), String(u.text).slice(0, 2000), String(u.by || '')]);
    sh.getRange(sh.getLastRow(), 2).setNumberFormat('yyyy-mm-dd hh:mm:ss');
  } finally {
    lock.releaseLock();
  }
  return { ok: true };
}

function readKb_() {
  const sh = kbSheet_();
  if (sh.getLastRow() < 2) return [];
  const tz = Session.getScriptTimeZone();
  return sh.getRange(2, 1, sh.getLastRow() - 1, KB_COLUMNS.length).getValues().map(function (r) {
    const logged = r[1] instanceof Date ? Utilities.formatDate(r[1], tz, "yyyy-MM-dd'T'HH:mm:ss") : String(r[1]);
    return { no: r[0], recordedAt: logged, effective: String(r[2]), category: String(r[3]), text: String(r[4]), by: String(r[5]) };
  }).filter(function (u) { return u.effective && u.text; });
}

// ---------- sign-in with a code sent by email ----------
// Evaluators sign in with the email saved next to their name in the Roster tab (Role = Evaluator, Active = Yes).
// The code is valid for 10 minutes; a sign-in lasts 30 days on that device. Removing someone from the Roster,
// marking them Active = No or clearing their email signs them out on their next request.
const OTP_MINUTES = 10;
const SESSION_DAYS = 30;

function hash_(s) {
  return Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s)));
}

function evaluatorByEmail_(email) {
  const em = String(email || '').trim().toLowerCase();
  if (!em) return null;
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('Roster');
  if (!sh || sh.getLastRow() < 2) return null;
  const row = sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues().find(function (r) {
    return String(r[0] || '').trim() && isEvalRole_(r[1]) &&
      String(r[2]).toLowerCase() !== 'no' && String(r[3] || '').trim().toLowerCase() === em;
  });
  return row ? { name: String(row[0]).trim(), email: em, owner: /owner/i.test(String(row[1]).trim()) } : null;
}

function otpRequest_(email) {
  const em = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return { ok: false, error: 'bad_email' };
  const who = evaluatorByEmail_(em);
  if (!who) return { ok: false, error: 'not_allowed' };
  const cache = CacheService.getScriptCache();
  const old = JSON.parse(cache.get('otp_' + em) || 'null');
  if (old && Date.now() - old.at < 45 * 1000) return { ok: true, wait: true };
  // Asking again sends the SAME code while it is still valid, so whichever email arrives first works.
  const props = PropertiesService.getScriptProperties();
  const live = JSON.parse(props.getProperty('otpc_' + hash_(em)) || 'null');
  const code = live && live.exp > Date.now() + 60 * 1000 ? live.c : String(Math.floor(100000 + Math.random() * 900000));
  if (!live || live.c !== code) props.setProperty('otpc_' + hash_(em), JSON.stringify({ c: code, exp: Date.now() + OTP_MINUTES * 60 * 1000 }));
  cache.put('otp_' + em, JSON.stringify({ h: hash_(em + ':' + code), at: Date.now(), tries: old && old.h === hash_(em + ':' + code) ? old.tries : 0 }), OTP_MINUTES * 60);
  MailApp.sendEmail({
    to: em, name: 'QA Scorecard', subject: 'QA Scorecard sign-in code: ' + code,
    htmlBody: '<div dir="ltr" style="font-family:Arial,sans-serif;font-size:15px">Hi ' + String(who.name).replace(/[<>&]/g, '') + ',<br><br>' +
      'Your QA Scorecard sign-in code: <b style="font-size:22px;letter-spacing:3px">' + code + '</b><br>' +
      'It works for ' + OTP_MINUTES + ' minutes. If you did not ask for it, ignore this email.</div>'
  });
  return { ok: true };
}

function otpVerify_(email, code) {
  const em = String(email || '').trim().toLowerCase();
  const cache = CacheService.getScriptCache();
  const o = JSON.parse(cache.get('otp_' + em) || 'null');
  if (!o) return { ok: false, error: 'code_expired' };
  if (o.tries >= 5) { cache.remove('otp_' + em); return { ok: false, error: 'too_many_tries' }; }
  if (hash_(em + ':' + String(code || '').replace(/\D/g, '')) !== o.h) {
    o.tries++; cache.put('otp_' + em, JSON.stringify(o), OTP_MINUTES * 60);
    return { ok: false, error: 'wrong_code' };
  }
  cache.remove('otp_' + em);
  PropertiesService.getScriptProperties().deleteProperty('otpc_' + hash_(em));
  const who = evaluatorByEmail_(em);
  if (!who) return { ok: false, error: 'not_allowed' };
  const session = Utilities.getUuid() + Utilities.getUuid();
  PropertiesService.getScriptProperties().setProperty('ses_' + hash_(session),
    JSON.stringify({ email: em, exp: Date.now() + SESSION_DAYS * 864e5 }));
  return { ok: true, session: session, email: em, name: who.name, owner: who.owner };
}

// Who is asking: the access key counts as the owner; a sign-in counts while the person is still an active evaluator or owner.
function who_(o) {
  if (o.key && o.key === ACCESS_KEY) return { owner: true, name: '', email: '', key: true };
  if (!o.session) return null;
  const props = PropertiesService.getScriptProperties();
  const k = 'ses_' + hash_(o.session);
  const s = JSON.parse(props.getProperty(k) || 'null');
  const who = s && s.exp >= Date.now() ? evaluatorByEmail_(s.email) : null;
  if (!who) { if (s) props.deleteProperty(k); return null; }
  return who;
}

// Team settings shared by everyone (only the owner can change them).
function config_() {
  return Object.assign({ monthlyTarget: 4, leaderWeekly: 4, qualityWeekly: 40, coachingSlaHours: 24, passedSlaHours: 48, pickFrom: '10:00', pickTo: '21:30', pickDays: 3, closedDays: 'Fri', ccResults: '', ccMode: 'each', mailSend: 'auto', senderName: 'Quality Team', callsSource: '', promiseTolMin: 60, countLevel: 'program', countFrom: '', coachCode: 'on', queueEmails: '' }, JSON.parse(PropertiesService.getScriptProperties().getProperty('cfg') || '{}'));
}
function setConfig_(c) {
  const cur = config_();
  const n = Number(c && c.monthlyTarget);
  if (!(n >= 0 && n <= 100)) return { ok: false, error: 'Bad target' };
  cur.monthlyTarget = Math.round(n);
  if (c.coachingSlaHours !== undefined) {
    const sla = Number(c.coachingSlaHours);
    if (sla >= 1 && sla <= 720) cur.coachingSlaHours = Math.round(sla);
  }
  if (c.passedSlaHours !== undefined) {
    const psla = Number(c.passedSlaHours);
    if (psla >= 1 && psla <= 720) cur.passedSlaHours = Math.round(psla);
  }
  const hhmm = /^([01]\d|2[0-3]):[0-5]\d$/;
  if (c.pickFrom && hhmm.test(c.pickFrom)) cur.pickFrom = c.pickFrom;
  if (c.pickTo && hhmm.test(c.pickTo)) cur.pickTo = c.pickTo;
  const d = Number(c.pickDays); if (d >= 1 && d <= 31) cur.pickDays = Math.round(d);
  if (c.pickMode === 'auto' || c.pickMode === 'manual') cur.pickMode = c.pickMode;
  if (c.closedDays !== undefined) {
    try { cur.closedDays = daysList_(c.closedDays); } catch (err) { return { ok: false, error: err.message }; }
  }
  if (c.ccResults !== undefined) {
    const cc = String(c.ccResults).split(/[,;\s]+/).filter(String);
    if (cc.length > 10 || cc.some(function (x) { return !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); })) return { ok: false, error: 'Bad CC' };
    cur.ccResults = cc.join(', ');
  }
  if (c.ccMode === 'each' || c.ccMode === 'digest') cur.ccMode = c.ccMode;
  if (c.mailSend === 'auto' || c.mailSend === 'manual') cur.mailSend = c.mailSend; // manual = every evaluator sends from their own Outlook
  if (c.senderName !== undefined) {
    const sn = String(c.senderName).trim().slice(0, 60);
    cur.senderName = sn || 'Quality Team';
  }
  // Weekly evaluation targets (by call date; weeks 1-7, 8-14, 15-21, 22-end): team leaders per agent, Quality in total.
  if (c.leaderWeekly !== undefined) { const lw = Number(c.leaderWeekly); if (lw >= 0 && lw <= 50) cur.leaderWeekly = Math.round(lw); }
  if (c.qualityWeekly !== undefined) { const qw = Number(c.qualityWeekly); if (qw >= 0 && qw <= 500) cur.qualityWeekly = Math.round(qw); }
  // Which level counts on the agent (score, coaching, certification, repeated-failure ladder): live = Agent level,
  // program = Program level, both. countFrom = first call date of the rule; calls before it keep Agent level.
  if (['live', 'program', 'both'].indexOf(c.countLevel) !== -1) cur.countLevel = c.countLevel;
  if (c.countFrom !== undefined) { const cf = String(c.countFrom || ''); if (!cf || /^\d{4}-\d{2}-\d{2}$/.test(cf)) cur.countFrom = cf; }
  // Proof of coaching (Hussein, 2026-11-30): the agent gets a code by email and gives it to the coach to close the session.
  if (c.coachCode === 'on' || c.coachCode === 'off') cur.coachCode = c.coachCode;
  // Queue focal point (e.g. RTM): told when an agent fails (off the queue until coached) and when the coaching is proven.
  if (c.queueEmails !== undefined) {
    const qe = String(c.queueEmails).split(/[,;\s]+/).filter(String);
    if (qe.length > 5 || qe.some(function (x) { return !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x); })) return { ok: false, error: 'Bad queue email' };
    cur.queueEmails = qe.join(', ');
  }
  if (c.promiseTolMin !== undefined) { const tm = Number(c.promiseTolMin); if (tm >= 5 && tm <= 720) cur.promiseTolMin = Math.round(tm); }
  if (c.callsSource !== undefined) {
    const src = String(c.callsSource || '').trim();
    if (!src) cur.callsSource = '';
    else {
      const id = sheetIdOf_(src);
      if (!id) return { ok: false, error: 'calls_bad_link' };
      try { SpreadsheetApp.openById(id).getName(); } catch (err) { return { ok: false, error: 'calls_no_access' }; }
      cur.callsSource = id;
    }
  }
  PropertiesService.getScriptProperties().setProperty('cfg', JSON.stringify(cur));
  return { ok: true, config: cur };
}

// Evaluators may correct or delete only their own evaluations; the owner may change any.
function recordOwnerOk_(me, id) {
  if (me.owner) return true;
  const sh = sheet_();
  const row = findRow_(sh, id);
  if (row === -1) return true;
  try { return nameKey_(JSON.parse(sh.getRange(row, JSON_COL).getValue()).evaluator) === nameKey_(me.name); } catch (err) { return false; }
}

function reply_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    if (body.action === 'quiz') return reply_(saveQuiz_(body)); // knowledge base quiz (needs a KB sign-in)
    if (body.action === 'kbCallPass') return reply_(kbCallPass_(body)); // "I'm on a call": 10 minutes past the monthly quiz lock (counted for the leads)
    if (body.action === 'quizPractice') return reply_(kbPractice_(body)); // a practice round after the daily quiz (counted for the leads report, no points)
    if (body.action === 'kbOtpRequest') return reply_(kbOtpRequest_(body.email, body.via));
    if (body.action === 'kbOtpVerify') return reply_(kbOtpVerify_(body.email, body.code));
    if (body.action === 'translate') return reply_(translateTexts_(body)); // English for Arabic typed text in emails
    if (body.action === 'kbAsk') return reply_(kbAsk_(body)); // knowledge base: an agent's question or suggestion for the client
    if (body.action === 'kbAskVote') return reply_(kbAskVote_(body));
    if (body.action === 'kbMiss') return reply_(kbMiss_(body)); // knowledge base: a search / Noor question that found nothing
    if (body.action === 'kbAvatar') return reply_(kbAvatar_(body)); // knowledge base: the agent's chosen character
    if (body.action === 'kbBook') return reply_(frAfter_(kbBook_(body))); // knowledge base: a booking, for the 3 follow-up calls (+ the Fresha sheet)
    if (body.action === 'kbCall') return reply_(frAfter_(kbCall_(body)));
    if (body.action === 'kbFresha') return reply_(kbFresha_(body)); // team leads: booking entered in Fresha
    if (body.action === 'kbAssign') return reply_(kbAssign_(body));
    if (body.action === 'kbEdSave') return reply_(kbEdSave_(body)); // knowledge base content editor (team leads, Quality, owner)
    if (body.action === 'kbEdUndo') return reply_(kbEdUndo_(body));
    if (body.action === 'otpRequest') return reply_(otpRequest_(body.email));
    if (body.action === 'otpVerify') return reply_(otpVerify_(body.email, body.code));
    const me = who_(body);
    if (!me) return reply_({ ok: false, error: body.session ? 'signed_out' : 'Wrong access key' });
    const ownerOnly = { renamePerson: 1, removePerson: 1, setEmail: 1, setDaysOff: 1, setCertDate: 1, setCertStatus: 1, setConfig: 1 };
    if ((ownerOnly[body.action] || (body.action === 'addPerson' && body.role === 'evaluators')) && !me.owner) return reply_({ ok: false, error: 'not_owner' });
    if (body.action === 'addPerson') return reply_(addPerson_(body.role, body.name));
    if (body.action === 'renamePerson') return reply_(renamePerson_(body.role, body.from, body.to));
    if (body.action === 'removePerson') return reply_(removePerson_(body.role, body.name));
    if (body.action === 'setEmail') return reply_(setEmail_(body.role, body.name, body.email));
    if (body.action === 'setDaysOff') return reply_(setDaysOff_(body.name, body.days));
    if (body.action === 'setCertDate') return reply_(setCertDate_(body.name, body.certDate));
    if (body.action === 'setCertStatus') return reply_(setCertStatus_(body.name, body.status, body.note, { name: me.name || String(body.by || '').slice(0, 80) }));
    if (body.action === 'setConfig') return reply_(setConfig_(body.config));
    if (body.action === 'kbDash') return reply_(kbDashForEval_(body, me)); // knowledge base quiz numbers on the scorecard dashboard
    if (body.action === 'pickCall') return reply_(pickCall_(body, me)); // random call from the raw call data
    if (body.action === 'promiseMark') return reply_(promiseMark_(body, me)); // WhatsApp promise sent / not sent
    if (body.action === 'callsInfo') return reply_(me.owner ? callsInfo_() : { ok: false, error: 'not_owner' });
    if (body.action === 'addKb') return reply_(addKb_(body.update));
    if (body.action === 'fixQualityLevels') return reply_(me.owner ? fixQualityLevels_(!!body.dry) : { ok: false, error: 'not_owner' });
    if (body.action === 'gaugeSet') return reply_(me.owner ? gaugeSet_(body) : { ok: false, error: 'not_owner' });
    if (body.action === 'updateRecord') {
      if (!body.record || !recordOwnerOk_(me, body.record.id)) return reply_({ ok: false, error: 'not_yours' });
      if (gaugeRecordLocked_(me, body.record.id) || (body.record.purpose === 'gauge' && !me.owner)) return reply_({ ok: false, error: 'gauge_locked' });
      if (!me.owner) body.record.editedBy = me.name;
      { const ro = readRoster_(); aliasFix_(body.record, ro); levelFix_(body.record, ro); }
      return reply_(updateRecord_(body.record));
    }
    if (body.action === 'resultMail') return reply_(resultMailFor_(body.id, me));
    if (body.action === 'coachingMail') return reply_(coachingMailHand_(body.id, me));
    if (body.action === 'sendCoaching') {
      return reply_(sendCoaching_(body.id));
    }
    if (body.action === 'coachCode') return reply_(coachCodeSend_(body.id, me));
    if (body.action === 'setDispute') return reply_(setDispute_(body.id, body.dispute, me));
    if (body.action === 'disputeMail') return reply_(disputeMailHand_(body.id, me));
    if (body.action === 'saveCoaching') return reply_(saveCoaching_(body.id, body.coaching || {}, me));
    if (body.action === 'deleteRecord') {
      if (!recordOwnerOk_(me, body.id)) return reply_({ ok: false, error: 'not_yours' });
      if (gaugeRecordLocked_(me, body.id)) return reply_({ ok: false, error: 'gauge_locked' });
      return reply_(deleteRecord_(body.id, me.name || body.by));
    }
    const r = body.record;
    if (!r || !r.id || !Array.isArray(r.items)) return reply_({ ok: false, error: 'Bad record' });
    delete r.dispute;
    // An English call ticked by Quality / the owner while scoring: on the account only from the start (no fail email, no queue email).
    if (r.engCall && !r.test && ['live', 'program'].indexOf(r.purpose || 'live') !== -1 && disputeRole_(me)) r.dispute = { result: 'account', cause: 'english', ref: '', proof: '', correct: '', by: me.name || 'owner', at: new Date().toISOString() };
    delete r.engCall;
    if (!me.owner) r.evaluator = me.name; // a signed-in evaluator always saves under their own name
    const fixedFrom = r.purpose || 'live';
    if (config_().mailSend === 'manual' && (!r.mailMode || r.mailMode === 'auto')) r.mailMode = 'outlook'; // a device that hasn't seen the switch to manual yet
    const ro0 = readRoster_();
    aliasFix_(r, ro0);
    levelFix_(r, ro0);
    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    const sh = sheet_();
    try {
      if (sh.getLastColumn() < COLUMNS.length) sh.getRange(1, 1, 1, COLUMNS.length).setValues([COLUMNS]).setFontWeight('bold');
      const ids = sh.getLastRow() > 1 ? sh.getRange(2, 2, sh.getLastRow() - 1, 1).getValues().flat() : [];
      if (ids.indexOf(r.id) !== -1) return reply_({ ok: true, duplicate: true });
      if (deletedIds_().indexOf(r.id) !== -1) return reply_({ ok: true, deleted: true });
      if (r.purpose === 'gauge') { const ge = gaugeCheck_(r, me); if (ge) return reply_({ ok: false, error: ge }); delete r.callId; }
      const twin = sameEvaluatorTwin_(sh, r);
      if (twin) return reply_({ ok: true, duplicateOf: twin });
      const takenBy = callTakenBy_(sh, r);
      if (takenBy) return reply_({ ok: false, error: 'call_taken', takenBy: takenBy });
      sh.appendRow(row_(r, new Date()));
      if (r.callId && !r.test) markPick_(r.callId, evalId_(r));
      format_(sh, sh.getLastRow());
      if (r.dispute) disputeCell_(sh, sh.getLastRow(), r.dispute);
      syncItems_(r, new Date());
    } finally {
      lock.releaseLock();
    }
    ensureMailTriggers_();
    const note = emailAgent_(r);
    if (note) { const at = findRow_(sh, r.id); if (at !== -1) sh.getRange(at, COLUMNS.length).setValue(note); }
    if (r.result === 'Fail' && !onAccount_(r)) queueMail_('off', r);
    return reply_({ ok: true, dispute: r.dispute, emailed: note && note.indexOf('Not sent') !== 0 ? true : false, emailNote: note, mailMode: r.mailMode || 'auto', purpose: (r.purpose || 'live') !== fixedFrom ? r.purpose : undefined });
  } catch (err) {
    return reply_({ ok: false, error: String(err) });
  }
}

// ---------- Gauge R&R (attribute agreement analysis) ----------
// A study (sampleRef GRR-YYYYMMDD-N) is a set of calls. An owner scores each call once as the standard (trial 0); every
// other evaluator scores each call twice (trial 1 and trial 2, at least gaugeGapDays apart). While the study is open
// nobody but the owners sees any score: evaluators get the call details of the standard and a bare marker for their own
// trials, so trial 2 can't be copied from trial 1 either. Closing the study shows everything to everyone.
// Gauge records are never emailed, coached, counted in any target or dashboard, and can't be edited by evaluators.
function gaugeClosed_() { const c = config_().gaugeClosed; return Array.isArray(c) ? c.map(String) : []; }
function gaugeGap_() { const n = Number(config_().gaugeGapDays); return n >= 0 && n <= 60 ? Math.round(n) : 5; }
function gaugeStub_(r, me) {
  const std = Number(r.trial) === 0, mine = !!me.name && nameKey_(r.evaluator) === nameKey_(me.name);
  if (!std && !mine) return null;
  const s = { id: r.id, form: r.form, purpose: 'gauge', sampleRef: r.sampleRef, gCall: r.gCall, trial: Number(r.trial) || 0, evaluator: std ? '' : r.evaluator, savedAt: r.savedAt, hidden: true, items: [] };
  if (std) ['agent', 'interactionDate', 'odooRef', 'phone', 'type', 'duration', 'kbVersion', 'gCallId'].forEach(function (k) { if (r[k] !== undefined) s[k] = r[k]; });
  return s;
}
function gaugeAll_() {
  const sh = sheet_(), n = sh.getLastRow() - 1, out = [], del = deletedIds_();
  if (n > 0) sh.getRange(2, JSON_COL, n, 1).getValues().forEach(function (x) {
    const s = String(x[0]); if (s.indexOf('"purpose":"gauge"') === -1) return;
    try { const r = JSON.parse(s); if (r && r.purpose === 'gauge' && del.indexOf(r.id) === -1) out.push(r); } catch (e) {}
  });
  return out;
}
// Checks a new gauge record before it is saved. Returns an error code or ''.
function gaugeCheck_(r, me) {
  r.test = false; r.rolePlay = false;
  r.sampleRef = String(r.sampleRef || '').trim(); r.gCall = Math.round(Number(r.gCall)) || 0;
  if (!/^GRR-\d{8}-\d+$/.test(r.sampleRef) || r.gCall < 1) return 'gauge_bad';
  if (gaugeClosed_().indexOf(r.sampleRef) !== -1) return 'gauge_closed';
  const all = gaugeAll_().filter(function (x) { return x.sampleRef === r.sampleRef && Number(x.gCall) === r.gCall; });
  const std = all.filter(function (x) { return Number(x.trial) === 0; })[0];
  if (me.owner) { r.trial = 0; return std ? 'gauge_has_std' : ''; }
  if (!me.name) return 'gauge_bad';
  if (!std) return 'gauge_no_std';
  const mine = all.filter(function (x) { return nameKey_(x.evaluator) === nameKey_(me.name); });
  const t1 = mine.filter(function (x) { return Number(x.trial) === 1; })[0], t2 = mine.filter(function (x) { return Number(x.trial) === 2; })[0];
  if (!t1) { r.trial = 1; return ''; }
  if (t2) return 'gauge_done';
  const tz = Session.getScriptTimeZone() || 'Africa/Cairo', d1 = new Date(t1.savedAt);
  if (!isNaN(d1.getTime())) {
    const open = Utilities.formatDate(new Date(d1.getTime() + gaugeGap_() * 864e5), tz, 'yyyy-MM-dd');
    if (Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd') < open) return 'gauge_wait';
  }
  r.trial = 2;
  return '';
}
function gaugeSet_(b) {
  const cur = config_(), ref = String(b.study || '').trim();
  let list = gaugeClosed_();
  if (/^GRR-\d{8}-\d+$/.test(ref)) {
    list = list.filter(function (x) { return x !== ref; });
    if (b.closed) list.push(ref);
    cur.gaugeClosed = list.slice(-60);
  }
  if (b.gapDays !== undefined) { const n = Number(b.gapDays); if (n >= 0 && n <= 60) cur.gaugeGapDays = Math.round(n); }
  PropertiesService.getScriptProperties().setProperty('cfg', JSON.stringify(cur));
  return { ok: true, config: config_() };
}
function gaugeRecordLocked_(me, id) {
  if (me.owner) return false;
  const sh = sheet_(), row = findRow_(sh, id);
  if (row === -1) return false;
  try { return JSON.parse(sh.getRange(row, JSON_COL).getValue()).purpose === 'gauge'; } catch (err) { return false; }
}

function doGet(e) {
  const p = e.parameter || {};
  if (p.action === 'kbAsks') return reply_(kbAsks_(p));
  if (p.action === 'kbMisses') return reply_(kbMisses_(p)); // signed-in evaluators only: what agents searched for and didn't find
  if (p.action === 'kbBookings') return reply_(kbBookings_(p)); // team leads: bookings for Fresha (list + download)
  if (p.action === 'kbCalls') return reply_(kbCalls_(p)); // signed-in: my follow-up calls (team leads: everyone's)
  if (p.action === 'kbEdWho') return reply_(kbEdWho_(p)); // knowledge base content editor: may I edit?
  if (p.action === 'kbEdRead') return reply_(kbEdRead_(p)); // ... the content tabs with row numbers
  if (p.action === 'kbEdLog') return reply_(kbEdLog_(p)); // ... the change log
  if (p.action === 'kbDash') return reply_(kbDash_(p)); // signed-in evaluators only // public list, no names: questions waiting for / answered by the client
  if (p.action === 'pulse') return reply_(pulse_(p)); // public: knowledge base quiz board + team's most missed items (no names, no customers)
  const me = who_(p);
  if (!me) return reply_({ ok: false, error: p.session ? 'signed_out' : 'Wrong access key' });
  if (p.action === 'config') return reply_({ ok: true, config: config_() });
  if (p.action === 'promises') return reply_(promises_());
  if (p.action === 'kb') return reply_({ ok: true, updates: readKb_() });
  if (p.action === 'roster') {
    const ro = readRoster_();
    return reply_({ ok: true, agents: ro.agents, evaluators: ro.evaluators, owners: ro.owners, quality: ro.quality, ops: ro.ops, emails: ro.emails, evalEmails: ro.evalEmails, daysOff: ro.daysOff, certDates: ro.certDates, certStatus: ro.certStatus, inactive: ro.inactive, aliases: ro.aliases,
      config: config_(), build: SCRIPT_BUILD, me: { name: me.name, email: me.email, owner: !!me.owner } });
  }
  const sh = sheet_();
  const n = sh.getLastRow() - 1;
  if (n < 1) return reply_({ ok: true, records: [], deleted: deletedIds_(), now: Date.now(), config: config_(), build: SCRIPT_BUILD });
  const json = sh.getRange(2, JSON_COL, n, 1).getValues().flat();
  // With ?since=<ms>, send only evaluations saved or corrected since then (the page asks for this every minute).
  const since = Number(p.since) || 0;
  const savedAt = since ? sh.getRange(2, 1, n, 1).getValues().flat() : [];
  const editCol = COLUMNS.indexOf('Edited at') + 1;
  const editedAt = since && sh.getLastColumn() >= editCol ? sh.getRange(2, editCol, n, 1).getValues().flat() : [];
  const records = [], ro = readRoster_(), gClosed = gaugeClosed_(), manualTeam = config_().mailSend === 'manual', src = disputeRole_(me, ro) ? PropertiesService.getScriptProperties().getProperties() : null;
  const mailNotes = sh.getLastColumn() >= COLUMNS.length ? sh.getRange(2, COLUMNS.length, n, 1).getValues().flat() : [];
  json.forEach(function (s, i) {
    if (since) {
      const t1 = new Date(savedAt[i]).getTime() || 0, t2 = new Date(editedAt[i] || 0).getTime() || 0;
      if (Math.max(t1, t2) < since) return;
    }
    try {
      let r = JSON.parse(s); aliasFix_(r, ro); qualityLevel_(r, ro);
      if (r.purpose === 'gauge' && !me.owner && gClosed.indexOf(String(r.sampleRef)) === -1) { r = gaugeStub_(r, me); if (!r) return; }
      const note = String(mailNotes[i] || '').trim();
      // The sheet column decides whether the email was actually sent or is still waiting, not an old copy in the JSON.
      r.mailQueued = /^Not sent/.test(note);
      r.mailAutoSent = /→/.test(note);
      if (manualTeam && !r.mailAutoSent && (!r.mailMode || r.mailMode === 'auto')) r.mailMode = 'outlook';
      if (r.dispute) { delete r.dispute.who; if (src && src['dspSrc_' + r.id]) r.dispute.who = src['dspSrc_' + r.id]; }
      records.push(r);
    } catch (err) {}
  });
  return reply_({ ok: true, records: records, deleted: deletedIds_(), now: Date.now(), partial: !!since, config: config_(), build: SCRIPT_BUILD });
}

// Run once from the editor (select it, then Run) if Google asks again for permission to send email.
function authorizeMail() {
  MailApp.getRemainingDailyQuota();
}

// The evaluation type as the scorecard names it, for the sheet's Purpose column (the app reads the Record JSON, not this).
function purposeLabel_(r) {
  const p = r.purpose || (r.rolePlay ? 'roleplay' : r.sampleRef ? 'calibration' : 'live');
  if (p === 'calibration' && /(^|-)RECAL-/.test(r.sampleRef || '')) return 'Recalibration';
  return ({ live: 'Agent level', certcall: 'Certification call', program: 'Program level', coaching: 'Extra target',
    postcoach: 'Coaching call', calibration: 'Calibration', gauge: 'Gauge R&R', roleplay: 'Certification role-play' })[p] || p;
}

// A double save: the same evaluator already saved this interaction (same form, agent, call time and purpose).
// Checks the newest 300 rows' Record JSON. Tests and calibration samples are never treated as doubles.
function sameEvaluatorTwin_(sh, r) {
  if (r.test || r.sampleRef || !r.agent || !r.interactionDate) return '';
  const last = sh.getLastRow(); if (last < 2) return '';
  const from = Math.max(2, last - 299);
  const json = sh.getRange(from, JSON_COL, last - from + 1, 1).getValues();
  const purpose = function (x) { return x.purpose || (x.rolePlay ? 'roleplay' : x.sampleRef ? 'calibration' : 'live'); };
  for (let i = json.length - 1; i >= 0; i--) {
    let x; try { x = JSON.parse(json[i][0]); } catch (e) { continue; }
    if (!x || x.id === r.id || x.test || x.sampleRef) continue;
    if (x.form === r.form && x.agent === r.agent && (x.evaluator || '') === (r.evaluator || '') &&
        String(x.interactionDate) === String(r.interactionDate) && purpose(x) === purpose(r)) return x.id;
  }
  return '';
}


// ---------- Knowledge base: daily / monthly quiz and the team pulse ----------
// The knowledge base page (no access key) posts quiz scores and reads the leaderboard and the
// team's most missed scorecard items. Only agents in the Roster, or a company email, can save.
const QUIZ_NAME = 'Quiz';
const QUIZ_COLS = ['Saved at', 'Date', 'Kind', 'Period', 'Name', 'Email', 'Score', 'Total', 'Wrong questions', 'Questions asked'];
function quizSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(QUIZ_NAME);
  if (!sh) { sh = ss.insertSheet(QUIZ_NAME); sh.getRange(1, 1, 1, QUIZ_COLS.length).setValues([QUIZ_COLS]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
// ---------- knowledge base sign-in (agents) ----------
// Agents sign in to the quiz with their work email: a Roster agent's email, or any @techsource-gds.com address.
// The name always comes from the email (Roster name when it matches), so nobody can save a score under someone else.
// One sign-in lasts 180 days on that device, so the daily email quota is barely used.
const KB_SESSION_DAYS = 180;
const KB_DOMAIN = /^[^@\s]+@techsource-gds\.com$/i;
function quizWhoEmail_(email) {
  const em = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return null;
  const ro = readRoster_();
  const pick = function (list, emails, staff) {
    for (let i = 0; i < list.length; i++) if (String(emails[list[i]] || '').trim().toLowerCase() === em) return { name: list[i], email: em, staff: staff };
    return null;
  };
  const hit = pick(ro.agents, ro.emails, false) || pick(ro.evaluators, ro.evalEmails || {}, true);
  if (hit) return hit;
  if (!KB_DOMAIN.test(em)) return null;
  // Name from the address (Margret.Ebady → Margret Ebady), matched to a Roster name when one is the same.
  const guess = em.split('@')[0].split(/[._-]+/).filter(Boolean).map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(' ');
  const same = ro.agents.filter(function (a) { return nameKey_(a) === nameKey_(guess); })[0];
  return { name: same || guess, email: em, staff: false };
}
// via = 'lead': the agent's work email isn't working yet (new batch), so the code goes to the operations team leaders,
// who read it to the agent in person. The score is still saved under the agent's own email.
function kbLeadEmails_() {
  const sh = roster_(), out = [], own = [];
  if (sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues().forEach(function (r) {
    const role = String(r[1] || ''), em = String(r[3] || '').trim();
    if (!em || String(r[2]).toLowerCase() === 'no' || !isEvalRole_(role)) return;
    if (/operation|اوبريشن|أوبريشن/i.test(role)) out.push(em); else if (/owner/i.test(role)) own.push(em);
  });
  return out.length ? out : own;
}
function kbOtpRequest_(email, via) {
  const em = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return { ok: false, error: 'bad_email' };
  const who = quizWhoEmail_(em);
  if (!who) return { ok: false, error: 'not_allowed' };
  const cache = CacheService.getScriptCache();
  const old = JSON.parse(cache.get('kotp_' + em) || 'null');
  if (old && Date.now() - old.at < 45 * 1000 && via !== 'lead') return { ok: true, wait: true };
  const props = PropertiesService.getScriptProperties();
  const live = JSON.parse(props.getProperty('kotpc_' + hash_(em)) || 'null');
  const code = live && live.exp > Date.now() + 60 * 1000 ? live.c : String(Math.floor(100000 + Math.random() * 900000));
  if (!live || live.c !== code) props.setProperty('kotpc_' + hash_(em), JSON.stringify({ c: code, exp: Date.now() + OTP_MINUTES * 60 * 1000 }));
  cache.put('kotp_' + em, JSON.stringify({ h: hash_(em + ':' + code), at: Date.now(), tries: old && old.h === hash_(em + ':' + code) ? old.tries : 0 }), OTP_MINUTES * 60);
  if (via === 'lead') {
    const leads = kbLeadEmails_();
    if (!leads.length) return { ok: false, error: 'no_leads' };
    const nm = String(who.name).replace(/[<>&]/g, '');
    MailApp.sendEmail({
      to: leads.join(','), name: 'Knowledge Base', subject: 'Knowledge Base quiz code for ' + nm + ': ' + code,
      htmlBody: '<div dir="ltr" style="font-family:Arial,sans-serif;font-size:15px">' + nm + ' (' + em + ') is asking to sign in to the Knowledge Base quiz, and their email is not working yet.<br><br>' +
        'Code: <b style="font-size:22px;letter-spacing:3px">' + code + '</b><br>' +
        'Give them the code yourself after you check it is really them. It works for ' + OTP_MINUTES + ' minutes; if nobody asked for it, ignore this email.</div>'
    });
    return { ok: true, via: 'lead' };
  }
  MailApp.sendEmail({
    to: em, name: 'Knowledge Base', subject: 'Knowledge Base quiz code: ' + code,
    htmlBody: '<div dir="ltr" style="font-family:Arial,sans-serif;font-size:15px">Hi ' + String(who.name).replace(/[<>&]/g, '') + ',<br><br>' +
      'Your Knowledge Base quiz code: <b style="font-size:22px;letter-spacing:3px">' + code + '</b><br>' +
      'It works for ' + OTP_MINUTES + ' minutes. If you did not ask for it, ignore this email.</div>'
  });
  return { ok: true };
}
function kbOtpVerify_(email, code) {
  const em = String(email || '').trim().toLowerCase();
  const cache = CacheService.getScriptCache();
  const o = JSON.parse(cache.get('kotp_' + em) || 'null');
  if (!o) return { ok: false, error: 'code_expired' };
  if (o.tries >= 5) { cache.remove('kotp_' + em); return { ok: false, error: 'too_many_tries' }; }
  if (hash_(em + ':' + String(code || '').replace(/\D/g, '')) !== o.h) {
    o.tries++; cache.put('kotp_' + em, JSON.stringify(o), OTP_MINUTES * 60);
    return { ok: false, error: 'wrong_code' };
  }
  cache.remove('kotp_' + em);
  PropertiesService.getScriptProperties().deleteProperty('kotpc_' + hash_(em));
  const who = quizWhoEmail_(em);
  if (!who) return { ok: false, error: 'not_allowed' };
  const session = Utilities.getUuid() + Utilities.getUuid();
  PropertiesService.getScriptProperties().setProperty('kses_' + hash_(session), JSON.stringify({ email: em, exp: Date.now() + KB_SESSION_DAYS * 864e5 }));
  return { ok: true, session: session, email: em, name: who.name };
}
function kbWho_(session) {
  if (!session) return null;
  const props = PropertiesService.getScriptProperties(), k = 'kses_' + hash_(session);
  const s = JSON.parse(props.getProperty(k) || 'null');
  const who = s && s.exp >= Date.now() ? quizWhoEmail_(s.email) : null;
  if (!who) { if (s) props.deleteProperty(k); return null; }
  return who;
}
function saveQuiz_(b) {
  const kind = b.kind === 'monthly' ? 'monthly' : 'daily';
  const total = Math.floor(Number(b.total)), score = Math.floor(Number(b.score));
  if (!(total >= 1 && total <= 30 && score >= 0 && score <= total)) return { ok: false, error: 'Bad score' };
  const who = kbWho_(b.session);
  if (!who) return { ok: false, error: 'signed_out' };
  const name = who.name;
  const tz = Session.getScriptTimeZone(), now = new Date();
  const date = Utilities.formatDate(now, tz, 'yyyy-MM-dd');
  // A missed monthly quiz is made up the next month (the knowledge base asks for it): it is saved under last month.
  const prevMonth = Utilities.formatDate(new Date(now.getFullYear(), now.getMonth() - 1, 15), tz, 'yyyy-MM');
  const period = kind === 'monthly' ? (String(b.period || '') === prevMonth ? prevMonth : date.slice(0, 7)) : date;
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = quizSheet_(), n = sh.getLastRow() - 1;
    if (n > 0) {
      const rows = sh.getRange(2, 3, n, 3).getValues(); // Kind, Period, Name
      for (let i = 0; i < rows.length; i++) if (rows[i][0] === kind && String(rows[i][1]) === period && nameKey_(rows[i][2]) === nameKey_(name)) return { ok: true, duplicate: true, name: name };
    }
    const wrong = (Array.isArray(b.wrong) ? b.wrong : []).slice(0, 30).map(function (x) { return String(x).replace(/\s*\|\s*/g, ' ').slice(0, 140); }).join(' | ');
    const asked = (Array.isArray(b.asked) ? b.asked : []).slice(0, 30).map(function (x) { return String(x).replace(/\s*\|\s*/g, ' ').slice(0, 140); }).join(' | ');
    if (!sh.getRange(1, 10).getValue()) sh.getRange(1, 10).setValue('Questions asked').setFontWeight('bold');
    sh.appendRow([now, date, kind, "'" + period, name, who.email, score, total, wrong, asked]);
  } finally { lock.releaseLock(); }
  return { ok: true, name: name };
}
// Practice rounds after the daily quiz (the knowledge base allows 2 a day). Only today's counts are kept, in script
// properties, so team leads can see who plays a lot; nothing goes to the Quiz tab and no points are given.
function kbPracticeToday_() {
  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const d = JSON.parse(PropertiesService.getScriptProperties().getProperty('kbPractice') || '{}');
  return d.date === today ? d : { date: today, n: {} };
}
function kbPractice_(b) {
  const who = kbWho_(b.session);
  if (!who) return { ok: false, error: 'signed_out' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const d = kbPracticeToday_(), k = who.name;
    d.n[k] = (d.n[k] || 0) + 1;
    PropertiesService.getScriptProperties().setProperty('kbPractice', JSON.stringify(d));
    return { ok: true, n: d.n[k] };
  } finally { lock.releaseLock(); }
}
// While the monthly quiz is open, the knowledge base opens on it for agents who haven't done it. "I'm on a call" lets
// them in for 10 minutes; each use is counted per agent for the month (script property kbCallPass) for the leads.
function kbCallPassMonth_() {
  const month = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM');
  const d = JSON.parse(PropertiesService.getScriptProperties().getProperty('kbCallPass') || '{}');
  return d.month === month ? d : { month: month, n: {} };
}
function kbCallPass_(b) {
  const who = kbWho_(b.session);
  if (!who) return { ok: false, error: 'signed_out' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const d = kbCallPassMonth_(), k = who.name;
    d.n[k] = (d.n[k] || 0) + 1;
    PropertiesService.getScriptProperties().setProperty('kbCallPass', JSON.stringify(d));
    return { ok: true, n: d.n[k] };
  } finally { lock.releaseLock(); }
}
// Each agent picks a character for the quiz and the leaderboard. Only a picture id is kept (no photos).
function kbAvatars_() { return JSON.parse(PropertiesService.getScriptProperties().getProperty('kbAvatars') || '{}'); }
function kbAvatar_(b) {
  const who = kbWho_(b.session);
  if (!who) return { ok: false, error: 'signed_out' };
  const id = String(b.avatar || '');
  if (!/^[a-z0-9_]{1,16}$/.test(id)) return { ok: false, error: 'bad_avatar' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { const all = kbAvatars_(); all[nameKey_(who.name)] = id; PropertiesService.getScriptProperties().setProperty('kbAvatars', JSON.stringify(all)); }
  finally { lock.releaseLock(); }
  return { ok: true, avatar: id };
}
// Streak: days in a row with the daily quiz. Fridays and Saturdays never break it (days off), and today
// doesn't break it until the day is over.
function streak_(dates, today) {
  const set = {}; dates.forEach(function (d) { set[d] = 1; });
  const d = new Date(today + 'T12:00:00Z');
  let n = 0;
  if (!set[today]) d.setUTCDate(d.getUTCDate() - 1);
  for (let i = 0; i < 400; i++) {
    const k = Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd'), wd = d.getUTCDay();
    if (set[k]) n++; else if (wd !== 5 && wd !== 6) break;
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return n;
}
function pulse_(p) {
  const tz = Session.getScriptTimeZone(), today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const month = /^\d{4}-\d{2}$/.test(String(p.month || '')) ? String(p.month) : today.slice(0, 7);
  const ro = readRoster_(), staff = {};
  (ro.evaluators || []).concat(ro.owners || []).forEach(function (n) { staff[nameKey_(n)] = 1; });
  const me = p.session ? kbWho_(p.session) : null, meK = me ? nameKey_(me.name) : '';
  // Leaderboard for the month: daily points + monthly quiz points. Evaluators can try the quiz but aren't ranked.
  const board = {}, doneToday = [], days = {}, mine = { points: 0, right: 0, asked: 0, perfect: 0, monthlies: 0, bestMonthly: 0, dates: [], mDone: [], first: '' };
  const qs = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(QUIZ_NAME);
  if (qs && qs.getLastRow() > 1) {
    qs.getRange(2, 2, qs.getLastRow() - 1, 7).getValues().forEach(function (r) { // Date, Kind, Period, Name, Email, Score, Total
      const date = r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'yyyy-MM-dd') : String(r[0]);
      const per = String(r[2]), name = String(r[3]), k = nameKey_(name), sc = Number(r[5]) || 0, tot = Number(r[6]) || 0;
      if (r[1] === 'daily') (days[k] = days[k] || []).push(date);
      if (k === meK) {
        if (!mine.first || date < mine.first) mine.first = date;
        if (r[1] === 'monthly') mine.mDone.push(per.replace(/^'/, '').slice(0, 7));
        mine.points += sc; mine.right += sc; mine.asked += tot;
        if (r[1] === 'daily') { mine.dates.push(date); if (tot && sc === tot) mine.perfect++; }
        else { mine.monthlies++; mine.bestMonthly = Math.max(mine.bestMonthly, Math.round(100 * sc / (tot || 1))); }
      }
      if (staff[k]) return;
      if (r[1] === 'daily' && date === today) doneToday.push(name);
      if (per.slice(0, 7) !== month) return;
      const b = board[k] || (board[k] = { name: name, points: 0, days: 0, right: 0, asked: 0, monthly: null });
      b.points += sc; b.right += sc; b.asked += tot;
      if (r[1] === 'daily') b.days++; else b.monthly = Math.round(100 * sc / (tot || 1));
    });
  }
  const avs = kbAvatars_();
  const list = Object.keys(board).map(function (k) { const b = board[k]; return { name: b.name, points: b.points, days: b.days, pct: b.asked ? Math.round(100 * b.right / b.asked) : 0, monthly: b.monthly, streak: streak_(days[k] || [], today), av: avs[k] || '' }; })
    .sort(function (a, b) { return b.points - a.points || b.pct - a.pct || a.name.localeCompare(b.name); });
  const out = { ok: true, today: today, month: month, board: list.slice(0, 30), doneToday: doneToday, top: topMissed_(14), hard: quizHard_(today), focus: mistakeFocus_(me ? me.name : '') };
  if (p.session) {
    if (!me) out.signedOut = true;
    else {
      // Best streak ever, for the badges.
      const ds = mine.dates.slice().sort(), have = {}; let best = 0, run = 0;
      ds.forEach(function (d) { have[d] = 1; });
      if (ds.length) for (let d = new Date(ds[0] + 'T12:00:00Z'), i = 0; i < 800; i++, d.setUTCDate(d.getUTCDate() + 1)) {
        const k = Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd');
        if (have[k]) best = Math.max(best, ++run); else if (d.getUTCDay() !== 5 && d.getUTCDay() !== 6) run = 0;
        if (k >= ds[ds.length - 1]) break;
      }
      const rank = list.findIndex(function (b) { return nameKey_(b.name) === meK; });
      const acc = kbAccess_(me.email);
      const mustM = monthlyQuizPeople_().some(function (n) { return nameKey_(n) === meK; });
      // Last month's quiz is owed by team leads / Quality always, and by agents who were doing quizzes before this month.
      const prevM = Utilities.formatDate(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 15), tz, 'yyyy-MM');
      const owePrev = mustM && mine.mDone.indexOf(prevM) < 0 && (!!staff[meK] || (!!mine.first && mine.first < today.slice(0, 7) + '-01'));
      out.me = { name: me.name, av: avs[meK] || '', staff: !!staff[meK], dash: acc.dash, seeStaff: acc.seeStaff, streak: streak_(mine.dates, today), best: best, points: mine.points, pct: mine.asked ? Math.round(100 * mine.right / mine.asked) : 0,
        days: mine.dates.length, perfect: mine.perfect, monthlies: mine.monthlies, bestMonthly: mine.bestMonthly, mDone: mine.mDone, first: mine.first, mustM: mustM, owePrev: owePrev, rank: rank < 0 ? null : rank + 1,
        week: mine.dates.filter(function (d) { return d > Utilities.formatDate(new Date(Date.now() - 14 * 864e5), tz, 'yyyy-MM-dd'); }), doneToday: mine.dates.indexOf(today) >= 0 };
    }
  }
  return out;
}
// The team's most missed call items over the last N days (counted evaluations only: no tests, calibration or role play).
function topMissed_(days) {
  const cache = CacheService.getScriptCache(), hit = cache.get('topMissed' + days);
  if (hit) return JSON.parse(hit);
  const sh = sheet_(), n = sh.getLastRow() - 1, out = [];
  if (n < 1) return { days: days, evals: 0, items: [] };
  const from = Utilities.formatDate(new Date(Date.now() - days * 864e5), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const take = Math.min(n, 500), del = deletedIds_();
  const json = sh.getRange(2 + n - take, JSON_COL, take, 1).getValues().flat();
  const stat = {}; let evals = 0;
  json.forEach(function (j) {
    let r; try { r = JSON.parse(j); } catch (e) { return; }
    if (!r || r.form !== 'calls' || r.test || r.sampleRef || r.rolePlay || del.indexOf(r.id) !== -1) return;
    const purpose = r.purpose || 'live';
    if (['live', 'program', 'certcall', 'coaching', 'postcoach'].indexOf(purpose) === -1) return;
    if (String(r.evalDate || '').slice(0, 10) < from) return;
    evals++;
    (r.items || []).forEach(function (it) {
      if (it.result === 'N/A' || !it.id) return;
      const s = stat[it.id] || (stat[it.id] = { id: it.id, kind: it.kind, missed: 0, of: 0 });
      s.of++; if (it.result === 'Not met' || it.result === 'Error') s.missed++;
    });
  });
  Object.keys(stat).forEach(function (k) { if (stat[k].missed) out.push(stat[k]); });
  out.sort(function (a, b) { return b.missed - a.missed || b.missed / b.of - a.missed / a.of; });
  const res = { days: days, evals: evals, items: out.slice(0, 5) };
  cache.put('topMissed' + days, JSON.stringify(res), 600);
  return res;
}

// ---------- agents' questions and suggestions for the client ----------
// Agents send them from the knowledge base (signed in with their work email). Mohamed fills Status and Answer in the
// "Agent questions" tab; answered ones show in the knowledge base for everyone. Names are kept in the sheet only.
const ASK_NAME = 'Agent questions';
const ASK_COLS = ['Saved at', 'Name', 'Email', 'Type', 'Topic', 'Question / suggestion', 'Customer said (optional)', 'Status (New / Asked client / Answered / Not needed)', 'Answer', 'Answered at', 'Same question from', 'Sent to the floor'];
function askSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(ASK_NAME);
  if (!sh) { sh = ss.insertSheet(ASK_NAME); sh.getRange(1, 1, 1, ASK_COLS.length).setValues([ASK_COLS]).setFontWeight('bold'); sh.setFrozenRows(1); sh.setColumnWidth(6, 380); sh.setColumnWidth(9, 380); }
  return sh;
}
function kbAsk_(b) {
  const who = kbWho_(b.session);
  if (!who) return { ok: false, error: 'signed_out' };
  const text = String(b.text || '').trim().slice(0, 1500);
  if (text.length < 5) return { ok: false, error: 'too_short' };
  const type = b.type === 'suggestion' ? 'Suggestion' : 'Question';
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    askSheet_().appendRow([new Date(), who.name, who.email, type, String(b.topic || '').slice(0, 60), text, String(b.context || '').slice(0, 600), 'New', '', '', '']);
  } finally { lock.releaseLock(); }
  return { ok: true };
}
function kbAskVote_(b) {
  const who = kbWho_(b.session);
  if (!who) return { ok: false, error: 'signed_out' };
  const sh = askSheet_(), row = Math.floor(Number(b.id));
  if (!(row >= 2 && row <= sh.getLastRow())) return { ok: false, error: 'not_found' };
  const c = sh.getRange(row, 11), list = String(c.getValue() || '').split(/\s*,\s*/).filter(Boolean);
  if (String(sh.getRange(row, 3).getValue()).toLowerCase() !== who.email && list.indexOf(who.email) < 0) { list.push(who.email); c.setValue(list.join(', ')); }
  return { ok: true, votes: list.length + 1 };
}
function kbAsks_(p) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ASK_NAME), tz = Session.getScriptTimeZone();
  if (!sh || sh.getLastRow() < 2) return { ok: true, items: [] };
  const me = p.session ? kbWho_(p.session) : null, n = sh.getLastRow() - 1, from = Math.max(0, n - 300);
  const fmt = function (d) { return d instanceof Date ? Utilities.formatDate(d, tz, 'yyyy-MM-dd') : String(d || '').slice(0, 10); };
  const items = sh.getRange(2 + from, 1, n - from, ASK_COLS.length).getValues().map(function (r, i) {
    const st = String(r[7] || 'New').toLowerCase(), voters = String(r[10] || '').split(/\s*,\s*/).filter(Boolean);
    const status = /answer|اتجاوب|تم/.test(st) ? 'answered' : /asked|client|اتسأل|كلاينت/.test(st) ? 'asked' : /not|no need|مش محتاج|ملغي/.test(st) ? 'closed' : 'new';
    return { id: 2 + from + i, date: fmt(r[0]), type: String(r[3]) === 'Suggestion' ? 'suggestion' : 'question', topic: String(r[4] || ''), text: String(r[5] || ''),
      status: status, answer: status === 'answered' ? String(r[8] || '') : '', answeredAt: fmt(r[9]), votes: 1 + voters.length,
      mine: !!me && String(r[2]).toLowerCase() === me.email, voted: !!me && voters.indexOf(me.email) >= 0 };
  }).filter(function (x) { return x.text && x.status !== 'closed'; }).reverse();
  return { ok: true, items: items };
}

// ---------- knowledge base: searches that found nothing ----------
// Every search or Noor question in the knowledge base that finds nothing is saved here (no customer data: long numbers are
// masked before saving), so the team can see what content is missing. Team leads see the top ones in the KB "📊" tab.
const MISS_NAME = 'KB misses';
const MISS_COLS = ['Saved at', 'Searched for', 'Where (search / Noor)', 'Language', 'Agent email (if signed in)'];
function missSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(MISS_NAME);
  if (!sh) { sh = ss.insertSheet(MISS_NAME); sh.getRange(1, 1, 1, MISS_COLS.length).setValues([MISS_COLS]).setFontWeight('bold'); sh.setFrozenRows(1); sh.setColumnWidth(2, 320); }
  return sh;
}
function kbMiss_(b) {
  const q = String(b.q || '').replace(/[0-9٠-٩]{5,}/g, '#').replace(/\s+/g, ' ').trim().slice(0, 160);
  if (q.length < 2) return { ok: false, error: 'too_short' };
  const who = b.session ? kbWho_(b.session) : null;
  const src = b.src === 'noor' ? 'Noor' : 'Search' + (/^[a-z:]{3,30}$/.test(String(b.src || '')) && b.src !== 'search' ? ' (' + b.src + ')' : ''), lang = b.lang === 'en' ? 'en' : 'ar';
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try { missSheet_().appendRow([new Date(), q, src, lang, who ? who.email : '']); } finally { lock.releaseLock(); }
  return { ok: true };
}
function kbMisses_(p) {
  const who = kbWho_(p.session);
  if (!who) return { ok: false, error: 'signed_out' };
  if (!kbAccess_(who.email).dash) return { ok: false, error: 'forbidden' };
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(MISS_NAME);
  if (!sh || sh.getLastRow() < 2) return { ok: true, items: [], total: 0 };
  const since = new Date(Date.now() - 30 * 864e5), n = sh.getLastRow() - 1, from = Math.max(0, n - 3000), map = {};
  let total = 0;
  sh.getRange(2 + from, 1, n - from, 4).getValues().forEach(function (r) {
    if (!(r[0] instanceof Date) || r[0] < since) return;
    const q = String(r[1] || '').trim(); if (!q) return;
    const k = q.toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[^a-z0-9\u0600-\u06ff ]/g, '').replace(/\s+/g, ' ').trim();
    const e = map[k] || (map[k] = { q: q, n: 0, noor: 0, last: r[0] });
    e.n++; total++; if (String(r[2]) === 'Noor') e.noor++; if (r[0] > e.last) { e.last = r[0]; e.q = q; }
  });
  const tz = Session.getScriptTimeZone();
  const items = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.n - a.n || b.last - a.last; }).slice(0, 25)
    .map(function (e) { return { q: e.q, n: e.n, noor: e.noor, last: Utilities.formatDate(e.last, tz, 'yyyy-MM-dd') }; });
  return { ok: true, items: items, total: total };
}

// ---------- emails to the floor and to the team leads ----------
// Run setupKbEmails() once from the Apps Script editor (Run ▶). It adds two daily triggers:
//  • kbDailyDigest at 9 am: ONE email to everyone in the Roster (only when there is something new): new knowledge base
//    updates (the "التحديثات" tab of the KB sheet), newly answered client questions, yesterday's quiz stars, and on the
//    first days of a month the monthly champions.
//  • kbCallsReminder at 7 am Cairo (9 am UAE): each agent with booking follow-ups today gets a short list before the
//    10:30 AM UAE WhatsApp reminders (see Bookings below).
//  • kbCallsAfternoon at 2 pm Cairo: each agent gets the day-before customers who still haven't replied, for the
//    5:00 PM UAE WhatsApp (3 pm Cairo).
//  • kbLeadsReport at 3 pm: to the operations team leads (and the owner): who did today's quiz, who didn't yet, and on
//    Thursdays the quiz questions the team got wrong most this week, for coaching.
// Fridays are skipped. Emails go from the account that owns this script, with the sender name below.
const KB_SHEET_ID = '1kKXesKcnse3ofMTc0_FbuUWOz6I6fPf7';
const KB_LINK = 'https://mohamedomar00700-sudo.github.io/agent-guide/';
const KB_SENDER = 'H&P Knowledge Base';
function setupKbEmails() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (['kbDailyDigest', 'kbLeadsReport', 'kbCallsReminder', 'kbCallsAfternoon'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('kbDailyDigest').timeBased().everyDays(1).atHour(9).create();
  ScriptApp.newTrigger('kbCallsReminder').timeBased().everyDays(1).inTimezone('Africa/Cairo').atHour(7).create();
  ScriptApp.newTrigger('kbCallsAfternoon').timeBased().everyDays(1).inTimezone('Africa/Cairo').atHour(14).create();
  ScriptApp.newTrigger('kbLeadsReport').timeBased().everyDays(1).atHour(15).create();
  kbNewsNew_(true); // what's already in the updates tab counts as sent
  return 'ok';
}
function rosterPeople_() { // active Roster rows with an email: {name, email, role}
  const sh = roster_(), out = [];
  if (sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 4).getValues().forEach(function (r) {
    const em = String(r[3] || '').trim();
    if (String(r[0] || '').trim() && em && String(r[2]).toLowerCase() !== 'no') out.push({ name: String(r[0]).trim(), email: em, role: String(r[1] || '') });
  });
  return out;
}
function kbNewsNew_(markOnly) {
  let rows = [];
  try {
    const url = 'https://docs.google.com/spreadsheets/d/' + KB_SHEET_ID + '/gviz/tq?tqx=out:csv&sheet=' + encodeURIComponent('التحديثات');
    rows = Utilities.parseCsv(UrlFetchApp.fetch(url, { muteHttpExceptions: true }).getContentText()).slice(1).filter(function (r) { return String(r[1] || r[2] || '').trim(); });
  } catch (e) { return []; }
  const props = PropertiesService.getScriptProperties(), seen = JSON.parse(props.getProperty('kbNewsSeen') || '[]');
  const fresh = rows.filter(function (r) { return seen.indexOf(hash_(r.join('|')).slice(0, 16)) < 0; });
  if (fresh.length || markOnly) props.setProperty('kbNewsSeen', JSON.stringify(rows.map(function (r) { return hash_(r.join('|')).slice(0, 16); }).slice(-300)));
  return markOnly ? [] : fresh.map(function (r) { return { date: String(r[0] || ''), ar: String(r[1] || ''), en: String(r[2] || '') }; });
}
function esc_(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>'); }
// Emails are English-only (Hussein's request). Arabic is kept only as someone's own words, shown as a quote.
const AR_RE_ = /[\u0600-\u06FF]/;
function quoteAr_(s) { return '<div style="margin:0 0 8px">' + enHtml_(s) + '</div>'; }
// Arabic typed text (comments, feedback, notes, questions) is machine-translated to English with the original kept small under it.
function trEn_(s) {
  s = String(s || '').trim();
  if (!s || !AR_RE_.test(s)) return s;
  const cache = CacheService.getScriptCache(), key = 'tr_' + hash_(s).slice(0, 40);
  const hit = cache.get(key);
  if (hit) return hit;
  try { const t = LanguageApp.translate(s, 'ar', 'en'); if (t) { if (t.length < 90000) cache.put(key, t, 21600); return t; } } catch (e) {}
  return '';
}
// HTML: English translation, then the Arabic original as a small quote. Text with no Arabic is shown as is.
function enHtml_(s) {
  s = String(s || '');
  if (!AR_RE_.test(s)) return esc_(s);
  const t = trEn_(s);
  return (t ? esc_(t) + ' <span style="color:#9ca3af;font-size:11px">(auto-translated)</span>' : '') +
    '<div dir="rtl" style="border-right:3px solid #d1d5db;padding:2px 8px;margin-top:4px;color:#6b7280;font-size:12px">' + esc_(s) + '</div>';
}
function translateTexts_(b) { // knowledge base and scorecard: translate up to 8 short texts before opening a ready email
  const list = (Array.isArray(b.texts) ? b.texts : []).slice(0, 8).map(function (x) { return String(x || '').slice(0, 2000); });
  return { ok: true, en: list.map(trEn_) };
}
function bkPh_(r) { const p = String(r[BK_C.phone] || '').replace(/^'/, '').trim(); return p ? ' · 📞 <span dir="ltr">' + esc_(p) + '</span>' : ''; } // customer number in follow-up emails (Mohamed, 2026-11-08)
function brEn_(b) { b = String(b || '').trim(); return /أبوظبي|ابوظبي/.test(b) ? 'Abu Dhabi' : /الفجيرة|الفجيره/.test(b) ? 'Fujairah' : b; }
function mailBox_(title, body) {
  return '<div style="border:1px solid #eadbe2;border-radius:14px;padding:14px 16px;margin:12px 0;background:#fff"><div style="font-size:17px;font-weight:bold;color:#A63D63;margin-bottom:8px">' + title + '</div>' + body + '</div>';
}
function mailWrap_(title, inner) {
  return '<div dir="ltr" style="font-family:Tahoma,Arial,sans-serif;background:#f7f2f4;padding:18px;color:#1d2731;font-size:15px;line-height:1.7">' +
    '<div style="max-width:620px;margin:0 auto"><div style="background:#1d2731;color:#fff;border-radius:14px;padding:16px 18px;font-size:20px;font-weight:bold">' + title + '</div>' + inner +
    '<div style="text-align:center;margin:18px 0"><a href="' + KB_LINK + '" style="background:#2F7565;color:#fff;text-decoration:none;padding:11px 22px;border-radius:12px;font-weight:bold">Open the Knowledge Base</a></div>' +
    '<div style="color:#7a8590;font-size:12px;text-align:center">Automatic email from the H&P account Knowledge Base.</div></div></div>';
}
function quizRows_() { // [{date, kind, period, name, score, total, wrong}]
  const qs = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(QUIZ_NAME), tz = Session.getScriptTimeZone();
  if (!qs || qs.getLastRow() < 2) return [];
  return qs.getRange(2, 2, qs.getLastRow() - 1, 9).getValues().map(function (r) {
    return { date: r[0] instanceof Date ? Utilities.formatDate(r[0], tz, 'yyyy-MM-dd') : String(r[0]), kind: String(r[1]), period: String(r[2]).replace(/^'/, ''), name: String(r[3]), email: String(r[4] || '').trim().toLowerCase(), score: Number(r[5]) || 0, total: Number(r[6]) || 0, wrong: String(r[7] || ''), asked: String(r[8] || '') };
  });
}
// The monthly quiz opens on the last 3 days of the month (same rule as the knowledge base). Returns null outside the
// window, else {month, last (yyyy-MM-dd), done: [{name, score, total}], todo: [{name, email}]} for Roster agents.
function monthlyQuizState_(now) {
  const tz = Session.getScriptTimeZone(), y = now.getFullYear(), m = now.getMonth(), lastDay = new Date(y, m + 1, 0).getDate();
  if (Number(Utilities.formatDate(now, tz, 'd')) < lastDay - 2) return null;
  const month = Utilities.formatDate(now, tz, 'yyyy-MM'), rows = quizRows_().filter(function (r) { return r.kind === 'monthly' && r.period === month; });
  const emails = {}, staff = {};
  rosterPeople_().forEach(function (p) { emails[nameKey_(p.name)] = p.email; if (isEvalRole_(p.role)) staff[nameKey_(p.name)] = 1; });
  const done = [], todo = [];
  monthlyQuizPeople_().forEach(function (a) {
    const em = String(emails[nameKey_(a)] || '').toLowerCase();
    const r = rows.filter(function (x) { return nameKey_(x.name) === nameKey_(a) || (em && x.email === em); })[0];
    if (r) done.push({ name: a, score: r.score, total: r.total, staff: !!staff[nameKey_(a)] }); else todo.push({ name: a, email: emails[nameKey_(a)] || '' });
  });
  return { month: month, last: Utilities.formatDate(new Date(y, m + 1, 0), tz, 'yyyy-MM-dd'), lastDay: lastDay, done: done, todo: todo };
}
// Agents who missed last month's monthly quiz (they did quizzes before this month started) and haven't made it up.
// Everyone who must do the monthly quiz: agents plus team leads and Quality (Mohamed, 2026-12-03). Not the owner or
// Chief/Head roles.
function monthlyQuizPeople_() {
  const out = readRoster_().agents.slice(), have = {};
  out.forEach(function (n) { have[nameKey_(n)] = 1; });
  rosterPeople_().forEach(function (p) { if (isEvalRole_(p.role) && !/owner|chief|head/i.test(p.role) && !have[nameKey_(p.name)]) { have[nameKey_(p.name)] = 1; out.push(p.name); } });
  return out;
}
function monthlyMakeup_(now) {
  const tz = Session.getScriptTimeZone(), month = Utilities.formatDate(new Date(now.getFullYear(), now.getMonth() - 1, 15), tz, 'yyyy-MM'), start = Utilities.formatDate(now, tz, 'yyyy-MM') + '-01';
  const rows = quizRows_(), seen = {}, done = {};
  rosterPeople_().forEach(function (p) { if (isEvalRole_(p.role)) seen[nameKey_(p.name)] = 1; }); // team leads / Quality always owe it
  rows.forEach(function (r) { const k = nameKey_(r.name); if (r.date < start) seen[k] = 1; if (r.kind === 'monthly' && r.period === month) { done[k] = 1; if (r.email) done[r.email] = 1; } });
  const emails = {}; rosterPeople_().forEach(function (p) { emails[nameKey_(p.name)] = String(p.email).toLowerCase(); });
  return { month: month, todo: monthlyQuizPeople_().filter(function (a) { const k = nameKey_(a); return seen[k] && !done[k] && !done[emails[k]]; }) };
}
// 9 am on the last 3 days of the month: a personal reminder to every agent who hasn't done the monthly quiz yet.
function kbMonthlyReminder_(now) {
  const st = monthlyQuizState_(now);
  if (!st) return 'closed';
  const to = st.todo.map(function (x) { return x.email; }).filter(Boolean);
  if (!to.length || !quotaOk_(to.length)) return 'none';
  const tz = Session.getScriptTimeZone(), isLast = Utilities.formatDate(now, tz, 'yyyy-MM-dd') === st.last;
  const body = mailBox_('🗓️ The monthly quiz is open' + (isLast ? ': today is the last day' : ''),
    '<p style="margin:0 0 8px">The monthly quiz for ' + st.month + ' is open until the end of <b>' + st.last + '</b>: 15 questions, about 5 minutes, <b>one try only</b>.</p>' +
    '<p style="margin:0 0 8px">Open the Knowledge Base, go to the <b>🏆 Quiz</b> tab and press <b>"Start the monthly quiz"</b>.</p>' +
    '<p style="margin:0;color:#555">' + st.done.length + ' of ' + (st.done.length + st.todo.length) + ' team members have done it so far. Your result counts in this month\'s league.</p>');
  to.forEach(function (em) { MailApp.sendEmail({ to: em, name: KB_SENDER, subject: (isLast ? 'Last day: ' : '') + 'Monthly quiz ' + st.month, htmlBody: mailWrap_('Your monthly quiz is waiting 🗓️', body) }); });
  return 'sent to ' + to.length;
}
function kbDailyDigest() {
  const tz = Session.getScriptTimeZone(), now = new Date();
  if (Utilities.formatDate(now, tz, 'u') === '5') return 'friday';
  try { kbMonthlyReminder_(now); } catch (err) { console.log('monthly reminder: ' + err); }
  const today = Utilities.formatDate(now, tz, 'yyyy-MM-dd'), parts = [];
  // 1) knowledge base updates
  const news = kbNewsNew_(false);
  if (news.length) parts.push(mailBox_('📢 New in the Knowledge Base', news.map(function (n) { return '<p style="margin:0 0 10px">' + (n.date ? '<b>' + esc_(n.date) + ':</b> ' : '') + (n.en ? esc_(n.en) : enHtml_(n.ar)) + '</p>'; }).join('')));
  // 2) client answers to agents' questions
  const ask = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ASK_NAME), done = [];
  if (ask && ask.getLastRow() > 1) {
    if (!ask.getRange(1, 12).getValue()) ask.getRange(1, 12).setValue('Sent to the floor').setFontWeight('bold');
    const vals = ask.getRange(2, 1, ask.getLastRow() - 1, 12).getValues();
    vals.forEach(function (r, i) { if (/answer|اتجاوب|تم/i.test(String(r[7])) && String(r[8]).trim() && !r[11]) done.push({ row: i + 2, q: r[5], a: r[8] }); });
    if (done.length) parts.push(mailBox_('✅ The client answered your questions', done.slice(0, 15).map(function (x) { return '<p style="margin:0 0 4px"><b>Q:</b></p>' + quoteAr_(x.q) + '<p style="margin:0 0 12px;background:#E0F0EB;border-radius:10px;padding:8px 10px"><b>A:</b> ' + enHtml_(x.a) + '</p>'; }).join('')));
  }
  // 3) yesterday's quiz stars (the last day with daily quizzes before today)
  const rows = quizRows_(), staff = {};
  rosterPeople_().forEach(function (p) { if (isEvalRole_(p.role)) staff[nameKey_(p.name)] = 1; });
  const days = rows.filter(function (r) { return r.kind === 'daily' && r.date < today && !staff[nameKey_(r.name)]; }).map(function (r) { return r.date; }).sort();
  const last = days[days.length - 1], props = PropertiesService.getScriptProperties();
  if (last && last >= Utilities.formatDate(new Date(now.getTime() - 4 * 864e5), tz, 'yyyy-MM-dd') && props.getProperty('kbStarDay') !== last) {
    const d = rows.filter(function (r) { return r.kind === 'daily' && r.date === last && !staff[nameKey_(r.name)]; }), best = Math.max.apply(null, d.map(function (r) { return r.score; }));
    const stars = d.filter(function (r) { return r.score === best; }).map(function (r) { return r.name; });
    const all = {}; rows.forEach(function (r) { if (r.kind === 'daily') (all[nameKey_(r.name)] = all[nameKey_(r.name)] || { name: r.name, d: [] }).d.push(r.date); });
    const streaks = Object.keys(all).filter(function (k) { return !staff[k]; }).map(function (k) { return { name: all[k].name, n: streak_(all[k].d, last) }; }).filter(function (x) { return x.n >= 3; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 3);
    if (best >= 4) parts.push(mailBox_('🌟 Quiz stars of ' + last, '<p style="margin:0 0 8px">Well done <b>' + esc_(stars.join(', ')) + '</b>: ' + best + ' of ' + (d[0].total || 5) + ' in the quiz of ' + last + '. Thank you for the effort, it shows in your calls 👏</p>' +
      '<p style="margin:0;color:#555">' + d.length + ' team members did the quiz.' + (streaks.length ? ' 🔥 Longest streaks: ' + streaks.map(function (s) { return esc_(s.name) + ' (' + s.n + ' days)'; }).join(', ') + '.' : '') + '</p>'));
    props.setProperty('kbStarDay', last);
  }
  // 4) monthly champions, once, in the first days of the month
  const lastMonth = Utilities.formatDate(new Date(now.getFullYear(), now.getMonth() - 1, 15), tz, 'yyyy-MM');
  if (Number(Utilities.formatDate(now, tz, 'd')) <= 5 && props.getProperty('kbChampMonth') !== lastMonth) {
    const b = pulse_({ month: lastMonth }).board.slice(0, 3);
    if (b.length) {
      parts.unshift(mailBox_('🏆 Quiz champions of ' + lastMonth, b.map(function (x, i) { return '<p style="margin:0 0 6px;font-size:16px">' + ['🥇', '🥈', '🥉'][i] + ' <b>' + esc_(x.name) + '</b>: ' + x.points + ' points, accuracy ' + x.pct + '%' + (x.monthly != null ? ', monthly quiz ' + x.monthly + '%' : '') + '</p>'; }).join('') +
        '<p style="margin:8px 0 0">Congratulations, and thank you for studying every day. The new month has started and the league is reset. Let\'s go! 💪</p>'));
      props.setProperty('kbChampMonth', lastMonth);
    }
  }
  if (!parts.length) return 'nothing new';
  const to = rosterPeople_().map(function (p) { return p.email; });
  if (!to.length) return 'no emails';
  const q = rosterPeople_().filter(function (p) { return isQualityRole_(p.role); })[0];
  MailApp.sendEmail({ to: to.join(','), name: KB_SENDER, replyTo: q ? q.email : undefined, subject: 'Knowledge Base: what\'s new today ' + today, htmlBody: mailWrap_('Good morning, H&P team 🌸', parts.join('')) });
  if (ask) done.forEach(function (x) { ask.getRange(x.row, 12).setValue(new Date()); });
  return 'sent to ' + to.length;
}
function kbLeadsReport() {
  const tz = Session.getScriptTimeZone(), now = new Date(), wd = Utilities.formatDate(now, tz, 'u');
  if (wd === '5') return 'friday';
  const today = Utilities.formatDate(now, tz, 'yyyy-MM-dd'), people = rosterPeople_(), rows = quizRows_();
  const leads = people.filter(function (p) { return isEvalRole_(p.role) && /operation|اوبريشن|أوبريشن|owner/i.test(p.role); }).map(function (p) { return p.email; });
  if (!leads.length) return 'no leads';
  const ro = readRoster_(), doneMap = {};
  rows.forEach(function (r) { if (r.kind === 'daily' && r.date === today) doneMap[nameKey_(r.name)] = r; });
  const done = ro.agents.filter(function (a) { return doneMap[nameKey_(a)]; }), notYet = ro.agents.filter(function (a) { return !doneMap[nameKey_(a)]; });
  const parts = [mailBox_('📝 Today\'s quiz', '<p style="margin:0 0 6px"><b>Done (' + done.length + '):</b> ' + (done.map(function (a) { return esc_(a) + ' ' + doneMap[nameKey_(a)].score + '/' + doneMap[nameKey_(a)].total; }).join(', ') || '–') + '</p>' +
    '<p style="margin:0"><b>Not yet (' + notYet.length + '):</b> ' + (esc_(notYet.join(', ')) || 'Everyone did it 👏') + '</p><p style="margin:6px 0 0;color:#777;font-size:13px">Anyone off today shows under "Not yet"; ignore them.</p>')];
  // Thursdays (or whenever asked): the questions the team got wrong most in the last 7 days
  if (wd === '4') {
    const from = Utilities.formatDate(new Date(now.getTime() - 7 * 864e5), tz, 'yyyy-MM-dd'), cnt = {}, asked = rows.filter(function (r) { return r.date >= from; }).length;
    rows.forEach(function (r) { if (r.date < from || !r.wrong) return; r.wrong.split(/\s*\|\s*/).forEach(function (w) { const k = w.replace(/^[^—]*—\s*/, '').trim() || w; if (k) cnt[k] = (cnt[k] || 0) + 1; }); });
    const top = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; }).slice(0, 7);
    if (top.length) parts.push(mailBox_('🎯 Most missed questions this week (' + asked + ' quizzes)', '<ol style="margin:0;padding-inline-start:20px">' + top.map(function (k) { return '<li>' + enHtml_(k) + ' <span style="color:#A63D63">(' + cnt[k] + ' times)</span></li>'; }).join('') + '</ol><p style="margin:8px 0 0">These are the coaching priorities for next week.</p>'));
  }
  const prac = kbPracticeToday_().n, pk = Object.keys(prac).sort(function (a, b) { return prac[b] - prac[a]; });
  if (pk.length) parts.push(mailBox_('🎮 Practice rounds today (max 2 each)', '<p style="margin:0">' + pk.map(function (k) { return esc_(k) + ' ' + prac[k]; }).join(', ') + '</p><p style="margin:6px 0 0;color:#777;font-size:13px">Practice gives no points; it is extra training on the questions and their own mistakes.</p>'));
  const mst = monthlyQuizState_(now);
  if (mst) parts.unshift(mailBox_('🗓️ Monthly quiz ' + mst.month + ' (open until ' + mst.last + ')', '<p style="margin:0 0 6px"><b>Done (' + mst.done.length + '):</b> ' + (mst.done.map(function (x) { return esc_(x.name) + (x.staff ? ' ✓' : ' ' + x.score + '/' + x.total); }).join(', ') || '–') + '</p>' +
    '<p style="margin:0"><b>Not yet (' + mst.todo.length + '):</b> ' + (esc_(mst.todo.map(function (x) { return x.name; }).join(', ')) || 'Everyone did it 👏') + '</p><p style="margin:6px 0 0;color:#777;font-size:13px">One try only. Please remind them in the huddle; the knowledge base opens on the quiz for them until they do it.</p>' +
    (function () { const cp = kbCallPassMonth_().n, k = Object.keys(cp).sort(function (a, b) { return cp[b] - cp[a]; }); return k.length ? '<p style="margin:6px 0 0"><b>📞 Used "I\'m on a call" to skip it (10 min each):</b> ' + k.map(function (x) { return esc_(x) + ' ' + cp[x]; }).join(', ') + '</p>' : ''; })()));
  const owe = monthlyMakeup_(now);
  if (owe && owe.todo.length) parts.unshift(mailBox_('⏰ Missed monthly quiz of ' + owe.month + ' (make-up)', '<p style="margin:0"><b>Still to do (' + owe.todo.length + '):</b> ' + esc_(owe.todo.join(', ')) + '</p><p style="margin:6px 0 0;color:#777;font-size:13px">The knowledge base opens on this quiz for them until they do it ("I\'m on a call" lets them in for 10 minutes).</p>'));
  const calls = bkLeadsBox_(today);
  if (calls) parts.unshift(calls);
  const ask = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(ASK_NAME);
  if (ask && ask.getLastRow() > 1) {
    const waiting = ask.getRange(2, 8, ask.getLastRow() - 1, 1).getValues().filter(function (r) { const s = String(r[0] || 'New'); return !/answer|اتجاوب|تم|not|no need|مش محتاج|ملغي/i.test(s); }).length;
    if (waiting) parts.push(mailBox_('❓ Questions waiting for the client', '<p style="margin:0">There are ' + waiting + ' questions/suggestions from the agents in the "Agent questions" tab of the QA Evaluations sheet.</p>'));
  }
  if (!quotaOk_(leads.length)) return;
  MailApp.sendEmail({ to: leads.join(','), name: KB_SENDER, subject: 'Quiz report ' + today, htmlBody: mailWrap_('Knowledge Base report for team leads', parts.join('')) });
  return 'sent';
}

// ---------- quiz analytics for the owner, team leads, quality and Hussein ----------
// Everyone with an Evaluator / Owner role in the Roster can open the dashboard (signed in on the knowledge base).
// Evaluators' own quiz results are shown only to the owner and to roles with "Chief" (Hussein); the rest see agents only.
function kbAccess_(email) {
  const em = String(email || '').toLowerCase(), p = rosterPeople_().filter(function (x) { return x.email.toLowerCase() === em; })[0];
  const role = p ? p.role : '';
  return { dash: !!p && isEvalRole_(role), seeStaff: !!p && /owner|chief|head/i.test(role) };
}
function splitQs_(v) { return String(v || '').split(/\s*\|\s*/).map(function (x) { return x.trim(); }).filter(Boolean); }
function qKey_(x) { const m = /^(\S+)\s+—\s+(.*)$/.exec(x); return m ? { id: m[1], text: m[2] } : { id: x, text: x }; }
// The questions the team got wrong most in the last 14 days (agents only, up to yesterday), so tomorrow's quiz brings
// them back. Cached for the day, so everyone gets the same quiz.
function quizHard_(today) {
  const cache = CacheService.getScriptCache(), k = 'quizHard' + today, hit = cache.get(k);
  if (hit) return JSON.parse(hit);
  const staff = {}; rosterPeople_().forEach(function (p) { if (isEvalRole_(p.role)) staff[nameKey_(p.name)] = 1; });
  const from = Utilities.formatDate(new Date(Date.now() - 14 * 864e5), Session.getScriptTimeZone(), 'yyyy-MM-dd'), asked = {}, wrong = {};
  quizRows_().forEach(function (r) {
    if (r.date < from || r.date >= today || staff[nameKey_(r.name)]) return;
    splitQs_(r.asked).forEach(function (x) { const id = qKey_(x).id; asked[id] = (asked[id] || 0) + 1; });
    splitQs_(r.wrong).forEach(function (x) { const id = qKey_(x).id; wrong[id] = (wrong[id] || 0) + 1; });
  });
  const out = Object.keys(wrong).map(function (id) { return { id: id, w: wrong[id], a: Math.max(asked[id] || 0, wrong[id]) }; })
    .filter(function (x) { return x.w >= 2 || x.w / x.a >= 0.5; }).sort(function (a, b) { return b.w / b.a - a.w / a.a || b.w - a.w; }).slice(0, 12).map(function (x) { return x.id; });
  cache.put(k, JSON.stringify(out), 21600);
  return out;
}
function kbDash_(p) {
  const who = kbWho_(p.session);
  if (!who) return { ok: false, error: 'signed_out' };
  const acc = kbAccess_(who.email);
  if (!acc.dash) return { ok: false, error: 'forbidden' };
  return kbDashData_(p, who, acc);
}
// The same numbers inside the QA scorecard dashboard (any signed-in evaluator, or the access key).
function kbDashForEval_(p, me) {
  const acc = { dash: true, seeStaff: !!me.owner || (me.email ? kbAccess_(me.email).seeStaff : false) };
  return kbDashData_(p, { name: me.name || '', email: me.email || '' }, acc);
}
function kbDashData_(p, who, acc) {
  const tz = Session.getScriptTimeZone(), today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const month = /^\d{4}-\d{2}$/.test(String(p.month || '')) ? String(p.month) : today.slice(0, 7);
  const people = rosterPeople_(), staff = {}, ro = readRoster_();
  people.forEach(function (x) { if (isEvalRole_(x.role)) staff[nameKey_(x.name)] = 1; });
  const rows = quizRows_().filter(function (r) { return r.period.slice(0, 7) === month || r.date.slice(0, 7) === month; });
  const persons = {}, days = {}, qs = {};
  const P = function (name) { const k = nameKey_(name); return persons[k] || (persons[k] = { name: name, staff: !!staff[k], days: 0, right: 0, asked: 0, perfect: 0, last: '', monthly: null, dates: [], weak: {} }); };
  ro.agents.forEach(P);
  rows.forEach(function (r) {
    const isStaff = !!staff[nameKey_(r.name)];
    if (isStaff && !acc.seeStaff && nameKey_(r.name) !== nameKey_(who.name)) return;
    const x = P(r.name);
    if (r.kind === 'daily') {
      x.days++; x.right += r.score; x.asked += r.total; if (r.total && r.score === r.total) x.perfect++; if (r.date > x.last) x.last = r.date; x.dates.push(r.date);
      if (!isStaff) {
        const d = days[r.date] || (days[r.date] = { date: r.date, done: 0, right: 0, asked: 0, q: {} });
        d.done++; d.right += r.score; d.asked += r.total;
        const wr = {}; splitQs_(r.wrong).forEach(function (w) { wr[qKey_(w).id] = 1; });
        splitQs_(r.asked).forEach(function (a) { const q = qKey_(a), e = d.q[q.id] || (d.q[q.id] = { id: q.id, text: q.text, asked: 0, wrong: 0 }); e.asked++; if (wr[q.id]) e.wrong++; });
        Object.keys(wr).forEach(function (id) { if (!d.q[id]) { const t = qKey_(splitQs_(r.wrong).filter(function (w) { return qKey_(w).id === id; })[0] || id); d.q[id] = { id: id, text: t.text, asked: 1, wrong: 1 }; } });
      }
    } else x.monthly = Math.round(100 * r.score / (r.total || 1));
    splitQs_(r.wrong).forEach(function (w) { const q = qKey_(w), e = x.weak[q.id] || (x.weak[q.id] = { text: q.text, n: 0 }); e.n++; });
    if (!isStaff) {
      splitQs_(r.asked).forEach(function (a) { const q = qKey_(a), e = qs[q.id] || (qs[q.id] = { id: q.id, text: q.text, asked: 0, wrong: 0 }); e.asked++; });
      splitQs_(r.wrong).forEach(function (w) { const q = qKey_(w), e = qs[q.id] || (qs[q.id] = { id: q.id, text: q.text, asked: 0, wrong: 0 }); e.wrong++; if (e.asked < e.wrong) e.asked = e.wrong; });
    }
  });
  const workDays = Object.keys(days).length;
  const list = Object.keys(persons).map(function (k) { const x = persons[k]; return { name: x.name, staff: x.staff, days: x.days, pct: x.asked ? Math.round(100 * x.right / x.asked) : null, perfect: x.perfect, last: x.last, monthly: x.monthly, streak: streak_(x.dates, today), rate: workDays ? Math.round(100 * Math.min(x.days, workDays) / workDays) : 0,
      weak: Object.keys(x.weak).map(function (i) { return x.weak[i]; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 3) }; })
    .filter(function (x) { return !x.staff || acc.seeStaff || nameKey_(x.name) === nameKey_(who.name); })
    .sort(function (a, b) { return a.staff - b.staff || b.days - a.days || (b.pct || 0) - (a.pct || 0); });
  const dayList = Object.keys(days).sort().reverse().map(function (k) { const d = days[k]; return { date: d.date, done: d.done, pct: d.asked ? Math.round(100 * d.right / d.asked) : 0, qs: Object.keys(d.q).map(function (i) { return d.q[i]; }).sort(function (a, b) { return b.wrong / b.asked - a.wrong / a.asked; }) }; });
  const top = Object.keys(qs).map(function (i) { return qs[i]; }).filter(function (q) { return q.wrong; }).sort(function (a, b) { return b.wrong - a.wrong || b.wrong / b.asked - a.wrong / a.asked; }).slice(0, 15);
  const agentsN = ro.agents.length, doneToday = rows.filter(function (r) { return r.kind === 'daily' && r.date === today && !staff[nameKey_(r.name)]; }).length;
  return { ok: true, month: month, today: today, seeStaff: acc.seeStaff, agents: agentsN, doneToday: doneToday, people: list, days: dayList, top: top, hard: quizHard_(today) };
}

// ---------- booking follow-up calls (knowledge base) ----------
// Every booking email sent from the knowledge base is also saved here, so the agent is reminded of the 3 follow-ups.
// Client's confirmed reminder process (17 Nov 2026), times as the client wrote them:
//  1) the day before (working day; Fridays are off, so a Saturday appointment is done on Thursday):
//     WhatsApp reminder 10:30-11:00 AM UAE → no reply: call 30 minutes later → still no reply: WhatsApp at 5:00 PM UAE (3 pm Cairo) → no reply: call
//  2) the visit day: WhatsApp reminder 10:30-11:00 AM UAE → no reply: call 30 minutes later
//  3) after the visit: the next working day (did they go, how was it); not part of the client's process, kept from before
// Each "no reply" step is saved as 'noreply (n)' in the result column; n tells the knowledge base which step is next.
// A call is skipped when the booking itself was made that day (the booking call already covers it).
// Team leads (any Evaluator / Owner) see everyone's calls, see who is off today and can give a call to someone else.
// Result columns can also be edited by hand: the first word is the result (confirmed, noanswer, rescheduled, cancelled, went, noshow, n/a).
const BK_NAME = 'Bookings';
const BK_COLS = ['ID', 'Saved at', 'Booked by', 'Booked by email', 'Assigned to', 'Assigned email', 'Customer', 'Phone', 'Branch', 'Offer / service', 'Doctor',
  'Booking for', 'Appointment date', 'Appointment time', 'Odoo', 'Status (Active / Cancelled / No-show / Done)',
  'Call 1 due (confirm)', 'Call 1 result', 'Call 2 due (same day)', 'Call 2 result', 'Call 3 due (after visit)', 'Call 3 result', 'Feedback / notes', 'Log'];
const BK_C = { id: 0, saved: 1, by: 2, byEmail: 3, to: 4, toEmail: 5, cust: 6, phone: 7, branch: 8, svc: 9, doc: 10, kind: 11, date: 12, time: 13, odoo: 14, status: 15, d1: 16, r1: 17, d2: 18, r2: 19, d3: 20, r3: 21, notes: 22, log: 23 };
function bkSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(BK_NAME);
  if (!sh) { sh = ss.insertSheet(BK_NAME); sh.getRange(1, 1, 1, BK_COLS.length).setValues([BK_COLS]).setFontWeight('bold'); sh.setFrozenRows(1); }
  return sh;
}
function ymdOf_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  const s = String(v || '').replace(/^'/, '').trim(); return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
}
function hmOf_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'HH:mm');
  const m = /(\d{1,2}):(\d{2})/.exec(String(v || '')); return m ? ('0' + m[1]).slice(-2) + ':' + m[2] : '';
}
function addDays_(ymd, n) { const d = new Date(ymd + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return Utilities.formatDate(d, 'UTC', 'yyyy-MM-dd'); }
function workDay_(ymd, step) { // the nearest working day before (step -1) or after (step 1); Friday is off for everyone
  let d = addDays_(ymd, step);
  while (new Date(d + 'T12:00:00Z').getUTCDay() === 5) d = addDays_(d, step);
  return d;
}
function bkDues_(appt, booked) {
  const c1 = workDay_(appt, -1);
  const fri = new Date(appt + 'T12:00:00Z').getUTCDay() === 5; // a Friday appointment: nobody works, the Thursday call covers it
  return { d1: c1 <= booked ? 'n/a' : c1, d2: appt <= booked || fri ? 'n/a' : appt, d3: workDay_(appt, 1) };
}
function bkNow_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd MMM HH:mm'); }
function bkRes_(v) { // 'confirmed · Nada · 03 Nov 14:20' → {key, tries}
  const s = String(v || '').trim().toLowerCase(); if (!s) return { key: '', tries: 0 };
  const m = /^([a-z/]+)(?:\s*\((\d+)\))?/.exec(s);
  return { key: m ? m[1] : 'other', tries: m && m[2] ? Number(m[2]) : (m && (m[1] === 'noanswer' || m[1] === 'noreply') ? 1 : 0) };
}
function bkAt_(v) { // when the last step was saved ('… · 17 Nov 10:42' → epoch ms), so the knowledge base can say when the next step is due
  const m = /(\d{2} [A-Za-z]{3} \d{2}:\d{2})\s*$/.exec(String(v || '')); if (!m) return 0;
  try { const tz = Session.getScriptTimeZone(); return Utilities.parseDate(m[1] + ' ' + Utilities.formatDate(new Date(), tz, 'yyyy'), tz, 'dd MMM HH:mm yyyy').getTime(); } catch (e) { return 0; }
}
const BK_DONE_ = { confirmed: 1, rescheduled: 1, cancelled: 1, went: 1, noshow: 1, 'n/a': 1, other: 1 };
function bkLead_(who) { return !!who && kbAccess_(who.email).dash; }
function bkMine_(r, who) { return String(r[BK_C.toEmail]).toLowerCase() === who.email || nameKey_(r[BK_C.to]) === nameKey_(who.name); }
// mode: 'new' (a new booking), 'move' (the customer changed the day of an existing booking), 'cancel' (the customer cancelled).
// For move/cancel the open booking is found by the customer's number (last 9 digits); a move with no saved booking is saved as a booking.
function bkPhoneKey_(v) { const d = String(v || '').replace(/\D/g, ''); return d.length >= 7 ? d.slice(-9) : ''; }
function kbBook_(b) {
  const who = kbWho_(b.session);
  if (!who) return { ok: false, error: 'signed_out' };
  const x = b.booking || {}, tz = Session.getScriptTimeZone(), today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  const mode = x.mode === 'move' || x.mode === 'cancel' ? x.mode : 'new';
  const appt = ymdOf_(x.date), time = hmOf_(x.time), id = String(x.id || '').replace(/[^\w-]/g, '').slice(0, 40);
  if (!id || (mode !== 'cancel' && !appt) || !String(x.name || '').trim()) return { ok: false, error: 'bad_booking' };
  if (mode !== 'cancel' && appt < today) return { ok: false, error: 'past_date' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = bkSheet_(), n = sh.getLastRow() - 1, cut = function (v, k) { return String(v || '').trim().slice(0, k || 120); };
    const rows = n > 0 ? sh.getRange(2, 1, n, BK_COLS.length).getValues() : [];
    if (rows.some(function (r) { return String(r[0]) === id; })) return { ok: true, duplicate: true };
    if (mode !== 'new') { // the customer's open booking, newest first
      const pk = bkPhoneKey_(x.phone);
      let at = -1;
      if (pk) for (let i = rows.length - 1; i >= 0; i--) if (bkPhoneKey_(rows[i][BK_C.phone]) === pk && !/cancel|done|no-?show/i.test(String(rows[i][BK_C.status]))) { at = i; break; }
      if (at >= 0) {
        const r = rows[at], old = ymdOf_(r[BK_C.date]) + ' ' + hmOf_(r[BK_C.time]), stamp = ' · ' + who.name + ' · ' + bkNow_();
        if (mode === 'cancel') {
          r[BK_C.status] = 'Cancelled';
          [1, 2, 3].forEach(function (j) { if (!BK_DONE_[bkRes_(r[BK_C['r' + j]]).key]) r[BK_C['r' + j]] = 'n/a · cancelled'; });
          r[BK_C.log] = String(r[BK_C.log] || '') + ' | cancelled (booking email)' + stamp;
        } else {
          const d = bkDues_(appt, today);
          r[BK_C.date] = "'" + appt; r[BK_C.time] = "'" + time; r[BK_C.status] = 'Active';
          if (x.branch) r[BK_C.branch] = cut(x.branch); if (x.svc) r[BK_C.svc] = cut(x.svc, 200); if (x.doc) r[BK_C.doc] = cut(x.doc);
          [1, 2, 3].forEach(function (j) { r[BK_C['d' + j]] = "'" + d['d' + j]; r[BK_C['r' + j]] = d['d' + j] === 'n/a' ? 'n/a · rescheduled' : ''; });
          r[BK_C.log] = String(r[BK_C.log] || '') + ' | moved from ' + old + ' to ' + appt + ' ' + time + ' (booking email)' + stamp;
        }
        if (cut(x.notes)) r[BK_C.notes] = (String(r[BK_C.notes] || '') ? r[BK_C.notes] + '\n' : '') + cut(x.notes, 600) + ' (' + who.name + ')';
        sh.getRange(2 + at, 1, 1, BK_COLS.length).setValues([r]);
        return { ok: true, updated: mode };
      }
      if (mode === 'cancel') return { ok: true, none: true }; // nothing saved to cancel (booked before this, or by another way)
    }
    const d = bkDues_(appt, today), was = mode === 'move' && x.oldDate ? 'Moved from ' + ymdOf_(x.oldDate) + ' ' + hmOf_(x.oldTime) + '. ' : '';
    const row = [id, new Date(), who.name, who.email, who.name, who.email, cut(x.name), "'" + cut(x.phone, 30), cut(x.branch), cut(x.svc, 200), cut(x.doc), cut(x.kind, 40),
      "'" + appt, "'" + time, "'" + cut(x.odoo, 40), 'Active', "'" + d.d1, d.d1 === 'n/a' ? 'n/a · booked the same day' : '', "'" + d.d2, d.d2 === 'n/a' ? 'n/a · booked the same day' : '', "'" + d.d3, '', (was + cut(x.notes, 600)).trim(), (mode === 'move' ? 'Saved from a date change ' : 'Booked ') + bkNow_()];
    sh.appendRow(row);
    return { ok: true, dues: d, created: true };
  } finally { lock.releaseLock(); }
}
// One row → the calls that still matter. state: due (today), late (past its day, still worth calling), soon (coming), missed (its moment passed)
function bkCalls_(r, today) {
  const st = String(r[BK_C.status] || 'Active').toLowerCase();
  if (/cancel|no-?show|done|ملغي/.test(st)) return [];
  const appt = ymdOf_(r[BK_C.date]), out = [];
  [1, 2, 3].forEach(function (k) {
    const due = ymdOf_(r[BK_C['d' + k]]), res = bkRes_(r[BK_C['r' + k]]);
    if (!due || BK_DONE_[res.key]) return;
    let state = due > today ? 'soon' : due === today ? 'due' : 'late';
    if (k < 3 && state === 'late' && appt <= today) state = appt === today && k === 2 ? 'due' : 'missed';
    if (k === 1 && appt <= today) state = 'missed';
    out.push({ call: k, due: due, state: state, tries: res.tries });
  });
  return out;
}
function bkItem_(r, row, c, full) {
  const o = { id: row, call: c.call, due: c.due, state: c.state, tries: c.tries, at: bkAt_(r[BK_C['r' + c.call]]), to: String(r[BK_C.to]), cust: String(r[BK_C.cust]), branch: String(r[BK_C.branch]), svc: String(r[BK_C.svc]),
    doc: String(r[BK_C.doc]), kind: String(r[BK_C.kind]), date: ymdOf_(r[BK_C.date]), time: hmOf_(r[BK_C.time]), notes: String(r[BK_C.notes] || '') };
  if (full) { o.phone = String(r[BK_C.phone]).replace(/^'/, ''); o.odoo = String(r[BK_C.odoo]).replace(/^'/, ''); }
  return o;
}
function bkAll_(today) { // every open call, with the Roster days off of whoever has it
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(BK_NAME), out = [];
  if (!sh || sh.getLastRow() < 2) return out;
  const n = sh.getLastRow() - 1, from = Math.max(0, n - 600);
  sh.getRange(2 + from, 1, n - from, BK_COLS.length).getValues().forEach(function (r, i) {
    bkCalls_(r, today).forEach(function (c) { if (c.state !== 'missed' || c.due >= addDays_(today, -2)) out.push({ r: r, row: 2 + from + i, c: c }); });
  });
  return out;
}
function bkOffOn_(name, ymd, ro) {
  const days = String((ro.daysOff || {})[name] || ''), wd = DAY_NAMES_[new Date(ymd + 'T12:00:00Z').getUTCDay()];
  return days.split(/\s*,\s*/).indexOf(wd) >= 0;
}
function kbCalls_(p) {
  const who = kbWho_(p.session);
  if (!who) return { ok: false, error: 'signed_out' };
  const tz = Session.getScriptTimeZone(), today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd'), lead = bkLead_(who), ro = readRoster_();
  const items = bkAll_(today).filter(function (x) { return lead || bkMine_(x.r, who); }).map(function (x) {
    const o = bkItem_(x.r, x.row, x.c, true); o.mine = bkMine_(x.r, who); o.off = bkOffOn_(o.to, x.c.due > today ? x.c.due : today, ro); return o;
  });
  return { ok: true, today: today, lead: lead, agents: lead ? ro.agents : [], items: items };
}
function kbCall_(b) {
  const who = kbWho_(b.session);
  if (!who) return { ok: false, error: 'signed_out' };
  const sh = bkSheet_(), row = Math.floor(Number(b.id)), k = Math.floor(Number(b.call));
  if (!(row >= 2 && row <= sh.getLastRow()) || [1, 2, 3].indexOf(k) < 0) return { ok: false, error: 'not_found' };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const rg = sh.getRange(row, 1, 1, BK_COLS.length), r = rg.getValues()[0];
    if (!bkMine_(r, who) && !bkLead_(who)) return { ok: false, error: 'not_yours' };
    const res = String(b.result || ''), ok = { confirmed: 1, noanswer: 1, noreply: 1, rescheduled: 1, cancelled: 1, went: 1, noshow: 1 };
    if (!ok[res]) return { ok: false, error: 'bad_result' };
    const stamp = ' · ' + who.name + ' · ' + bkNow_(), note = String(b.note || '').trim().slice(0, 500);
    const tz = Session.getScriptTimeZone(), today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
    const set = function (c, v) { r[c] = v; };
    if (res === 'noanswer' || res === 'noreply') set(BK_C['r' + k], res + ' (' + (bkRes_(r[BK_C['r' + k]]).tries + 1) + ')' + stamp);
    else if (res === 'rescheduled') {
      const nd = ymdOf_(b.date), nt = hmOf_(b.time);
      if (!nd || nd < today) return { ok: false, error: 'bad_date' };
      const old = ymdOf_(r[BK_C.date]) + ' ' + hmOf_(r[BK_C.time]), d = bkDues_(nd, today);
      set(BK_C.date, "'" + nd); set(BK_C.time, "'" + nt);
      // all 3 calls start again for the new day; the move is kept in the Log column
      [1, 2, 3].forEach(function (j) { set(BK_C['d' + j], "'" + d['d' + j]); set(BK_C['r' + j], d['d' + j] === 'n/a' ? 'n/a · rescheduled' : ''); });
      set(BK_C.log, String(r[BK_C.log] || '') + ' | call ' + k + ': moved from ' + old + ' to ' + nd + ' ' + nt + stamp);
      set(BK_C.status, 'Active');
    } else {
      set(BK_C['r' + k], res + (b.rating ? ' ' + Math.max(1, Math.min(5, Math.floor(Number(b.rating)))) + '/5' : '') + stamp);
      if (res === 'cancelled') { set(BK_C.status, 'Cancelled'); [1, 2, 3].forEach(function (j) { if (j !== k && !BK_DONE_[bkRes_(r[BK_C['r' + j]]).key]) set(BK_C['r' + j], 'n/a · cancelled'); }); }
      if (res === 'noshow') set(BK_C.status, 'No-show');
      if (res === 'went') { set(BK_C.status, 'Done'); [1, 2].forEach(function (j) { if (!BK_DONE_[bkRes_(r[BK_C['r' + j]]).key]) set(BK_C['r' + j], 'n/a · visit done'); }); }
    }
    if (note) set(BK_C.notes, (String(r[BK_C.notes] || '') ? r[BK_C.notes] + '\n' : '') + 'Call ' + k + ': ' + note + ' (' + who.name + ')');
    rg.setValues([r]);
    return { ok: true };
  } finally { lock.releaseLock(); }
}
function kbAssign_(b) {
  const who = kbWho_(b.session);
  if (!who || !bkLead_(who)) return { ok: false, error: who ? 'forbidden' : 'signed_out' };
  const sh = bkSheet_(), row = Math.floor(Number(b.id)), ro = readRoster_(), to = String(b.to || '').trim();
  if (!(row >= 2 && row <= sh.getLastRow())) return { ok: false, error: 'not_found' };
  if (ro.agents.indexOf(to) < 0) return { ok: false, error: 'bad_agent' };
  const log = sh.getRange(row, BK_C.log + 1);
  sh.getRange(row, BK_C.to + 1, 1, 2).setValues([[to, String(ro.emails[to] || '').toLowerCase()]]);
  log.setValue(String(log.getValue() || '') + ' | given to ' + to + ' · ' + who.name + ' · ' + bkNow_());
  // tell the new agent right away, with the customer's number
  const em = String(ro.emails[to] || '').trim();
  if (em) {
    const r = sh.getRange(row, 1, 1, BK_COLS.length).getValues()[0];
    try {
      MailApp.sendEmail({ to: em, name: KB_SENDER, subject: 'New follow-up call for you: ' + String(r[BK_C.cust]),
        htmlBody: mailWrap_('A follow-up call was given to you', mailBox_('📞 From ' + esc_(who.name), '<p style="margin:0 0 6px">' + esc_(who.name) + ' gave you the booking follow-up of <b>' + esc_(r[BK_C.cust]) + '</b>' + bkPh_(r) + ', appointment ' + esc_(ymdOf_(r[BK_C.date])) + ' ' + esc_(hmOf_(r[BK_C.time])) + (r[BK_C.branch] ? ', ' + esc_(brEn_(r[BK_C.branch])) + ' branch' : '') + (r[BK_C.svc] && !AR_RE_.test(String(r[BK_C.svc])) ? ' (' + esc_(r[BK_C.svc]) + ')' : '') + '.</p>' +
          '<p style="margin:0;color:#555">All details are in the "📞 Follow-up calls" tab of the Knowledge Base. After the call, press the result.</p>')) });
    } catch (e) {}
  }
  return { ok: true, emailed: !!em };
}
// ---------- bookings for Fresha (team leads) ----------
// Every booking in the Bookings tab is copied to its own Google Sheet ("H&P Bookings for Fresha"), one row per booking,
// laid out in the order the team leads type it into Fresha. The leads tick "In Fresha ✓" when it's entered (in the sheet or
// from the knowledge base). If a ticked booking later changes day or is cancelled, the tick is taken off and the
// "Fresha action" column says what to change, so nothing is missed. Run setupFreshaSheet() once (it shares the sheet with the team leads).
// It's a separate file so the team leads never get access to the evaluations sheet.
const FR_COLS = ['In Fresha ✓', 'Fresha action', 'Status', 'Appointment date', 'Day', 'Time', 'Location', 'Client first name', 'Client last name', 'Mobile number',
  'Services', 'Price', 'Booking for', 'Team member (doctor)', 'Notes for the clinic', 'Booked by', 'Booked at', 'Odoo', 'Entered by', 'Lead notes', 'Booking ID', 'state at entry', 'state'];
const FR = { tick: 0, act: 1, status: 2, date: 3, day: 4, time: 5, loc: 6, first: 7, last: 8, mob: 9, svc: 10, price: 11, kind: 12, doc: 13, notes: 14, by: 15, saved: 16, odoo: 17, enteredBy: 18, lead: 19, id: 20, entry: 21, state: 22 };
function frFile_(create) {
  const props = PropertiesService.getScriptProperties(), id = props.getProperty('freshaSheet');
  if (id) { try { return SpreadsheetApp.openById(id); } catch (e) {} }
  if (!create) return null;
  const ss = SpreadsheetApp.create('H&P Bookings for Fresha'), sh = ss.getSheets()[0];
  sh.setName('Bookings'); sh.getRange(1, 1, 1, FR_COLS.length).setValues([FR_COLS]).setFontWeight('bold').setBackground('#1d2731').setFontColor('#ffffff');
  sh.setFrozenRows(1); sh.setFrozenColumns(2); sh.hideColumns(FR.entry + 1, 2);
  sh.setColumnWidth(FR.act + 1, 230); sh.setColumnWidth(FR.svc + 1, 260); sh.setColumnWidth(FR.notes + 1, 220);
  props.setProperty('freshaSheet', ss.getId());
  return ss;
}
function frMobile_(v) { // UAE mobiles in the form Fresha takes: +971 5X XXX XXXX; anything else stays as typed
  const s = String(v || '').replace(/^'/, '').trim(), d = s.replace(/\D/g, '');
  const m = /^(?:00971|971|0)?(5\d{8})$/.exec(d);
  return m ? '+971 ' + m[1].slice(0, 2) + ' ' + m[1].slice(2, 5) + ' ' + m[1].slice(5) : s;
}
function frSplitSvc_(v) { // 'كورس إذابة الدهون · 1,500 + إندوليزر · 1,500' → names without prices, and the prices
  const names = [], prices = [];
  String(v || '').split(/\s\+\s/).forEach(function (p) { const m = /^(.*?)\s*·\s*([\d,.]+)\s*$/.exec(p.trim()); if (m) { names.push(m[1]); prices.push(m[2]); } else if (p.trim()) names.push(p.trim()); });
  return { names: names.join(' + '), price: prices.join(' + ') };
}
const FR_DAYS_ = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// one Bookings row → the Fresha row (without the lead's own columns)
function frRow_(r) {
  const name = String(r[BK_C.cust] || '').trim().split(/\s+/), date = ymdOf_(r[BK_C.date]), sv = frSplitSvc_(r[BK_C.svc]);
  const st = /cancel/i.test(String(r[BK_C.status])) ? 'Cancelled' : /no-?show/i.test(String(r[BK_C.status])) ? 'No-show' : /done/i.test(String(r[BK_C.status])) ? 'Done (went)' : 'Active';
  const saved = r[BK_C.saved] instanceof Date ? Utilities.formatDate(r[BK_C.saved], Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm') : String(r[BK_C.saved] || '');
  return { id: String(r[BK_C.id]), status: st, date: date, day: date ? FR_DAYS_[new Date(date + 'T12:00:00Z').getUTCDay()] : '', time: hmOf_(r[BK_C.time]), loc: brEn_(r[BK_C.branch]),
    first: name[0] || '', last: name.slice(1).join(' '), mob: frMobile_(r[BK_C.phone]), svc: sv.names, price: sv.price, kind: String(r[BK_C.kind] || ''), doc: String(r[BK_C.doc] || ''),
    notes: String(r[BK_C.notes] || ''), by: String(r[BK_C.by] || ''), saved: saved, odoo: String(r[BK_C.odoo] || '').replace(/^'/, ''),
    state: [st === 'Cancelled' ? 'Cancelled' : 'Active', date, hmOf_(r[BK_C.time]), brEn_(r[BK_C.branch])].join(' ') };
}
function frAction_(o, tick, entry) {
  if (tick) return 'Done ✓';
  if (entry) { // was in Fresha, then changed
    if (o.status === 'Cancelled') return '⚠ Cancelled: cancel it in Fresha';
    if (/^Cancelled/.test(entry)) return '⚠ Booked again: add it back in Fresha';
    return '⚠ Changed: update it in Fresha (was ' + entry.replace(/^Active\s+|^Cancelled\s+/, '') + ')';
  }
  if (o.status === 'Cancelled') return '— Cancelled (not needed)';
  if (o.date && o.date < Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd') && o.status === 'Active') return 'Add to Fresha (day passed)';
  return 'Add to Fresha';
}
// Bookings tab → Fresha sheet. Keeps the leads' ticks, "Entered by" and "Lead notes"; only rows that changed are written.
// mark: {id, on, by} ticks / unticks one booking (from the knowledge base).
function frSync_(mark) {
  const src = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(BK_NAME);
  if (!src || src.getLastRow() < 2) return { ok: true, rows: [] };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const ss = frFile_(true), sh = ss.getSheets()[0], w = FR_COLS.length;
    const bk = src.getRange(2, 1, src.getLastRow() - 1, BK_COLS.length).getValues().filter(function (r) { return String(r[BK_C.id] || '').trim(); });
    const n = sh.getLastRow() - 1, old = n > 0 ? sh.getRange(2, 1, n, w).getValues() : [], byId = {};
    old.forEach(function (r, i) { if (r[FR.id]) byId[String(r[FR.id])] = { r: r, i: i }; });
    const out = old.map(function (r) { return r.slice(); }), changed = {}, now = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'dd MMM HH:mm');
    bk.forEach(function (b) {
      const o = frRow_(b), hit = byId[o.id];
      let tick = hit ? hit.r[FR.tick] === true : false, entry = hit ? String(hit.r[FR.entry] || '') : '', enteredBy = hit ? String(hit.r[FR.enteredBy] || '') : '';
      const prev = hit ? String(hit.r[FR.state] || '') : '';
      if (mark && mark.id === o.id) {
        tick = !!mark.on; entry = tick ? o.state : ''; enteredBy = tick ? mark.by + ' · ' + now : '';
      } else {
        if (tick && String(hit.r[FR.act]) !== 'Done ✓') { entry = prev || o.state; enteredBy = 'ticked in the sheet · ' + now; } // a new tick by a lead
        if (tick && entry !== o.state) tick = false; // changed after it was entered: the lead has to fix Fresha and tick again
        else if (!tick && hit && String(hit.r[FR.act]) === 'Done ✓') { entry = ''; enteredBy = ''; } // a lead took the tick off
        if (!tick && entry && entry === o.state) tick = true; // changed back to what is in Fresha
      }
      const row = [tick, frAction_(o, tick, tick ? '' : entry), o.status, o.date, o.day, o.time, o.loc, o.first, o.last, o.mob, o.svc, o.price, o.kind, o.doc, o.notes, o.by, o.saved, o.odoo,
        enteredBy, hit ? hit.r[FR.lead] : '', o.id, entry, o.state];
      const txt = row.map(String);
      if (hit) { if (txt.join('\u0001') !== hit.r.map(String).join('\u0001')) { out[hit.i] = row; changed[hit.i] = 1; } }
      else { byId[o.id] = { r: row, i: out.length }; changed[out.length] = 1; out.push(row); }
    });
    const keys = Object.keys(changed).map(Number).sort(function (a, b) { return a - b; });
    if (keys.length) {
      const asText = function (r) { return r.map(function (v, j) { return j === FR.tick ? v : j === FR.date || j === FR.time || j === FR.mob || j === FR.odoo || j === FR.price || j === FR.saved || j === FR.first || j === FR.last ? (String(v) ? "'" + v : '') : v; }); };
      // write in runs of neighbouring rows
      let s = keys[0], e = s;
      const flush = function () {
        const rg = sh.getRange(2 + s, 1, e - s + 1, w);
        rg.setValues(out.slice(s, e + 1).map(asText));
        sh.getRange(2 + s, 1, e - s + 1, 1).insertCheckboxes();
      };
      for (let k = 1; k < keys.length; k++) { if (keys[k] === e + 1) e = keys[k]; else { flush(); s = e = keys[k]; } }
      flush();
    }
    return { ok: true, rows: out, url: ss.getUrl() };
  } finally { lock.releaseLock(); }
}
function frAfter_(res) { if (res && res.ok && !res.duplicate) { try { frSync_(); } catch (e) {} } return res; } // a booking change never fails because of the Fresha sheet
function freshaSync() { frSync_(); return 'ok'; } // hourly trigger: picks up hand edits in the Bookings tab
// Run once from the Apps Script editor: makes the Fresha sheet, shares it with the team leads (Operations evaluators; not the Chief, Hussein asked to be off bookings 29 Nov 2026)
// and adds the hourly sync. The log shows the sheet's link.
function setupFreshaSheet() {
  const ss = frFile_(true);
  const leads = kbLeadEmails_();
  leads.filter(function (e, i, a) { return e && a.indexOf(e) === i; }).forEach(function (e) { try { ss.addEditor(e); } catch (err) { Logger.log('Could not share with ' + e + ': ' + err); } });
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'freshaSync') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('freshaSync').timeBased().everyHours(1).create();
  frSync_();
  Logger.log('Fresha sheet: ' + ss.getUrl());
  return ss.getUrl();
}
// knowledge base, team leads only: bookings by appointment date (from–to), for the list, the download and the ticks
function kbBookings_(p) {
  const who = kbWho_(p.session);
  if (!who) return { ok: false, error: 'signed_out' };
  if (!bkLead_(who)) return { ok: false, error: 'forbidden' };
  const ymd = function (v) { return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : ''; };
  const from = ymd(p.from), to = ymd(p.to), by = String(p.by || '') === 'saved' ? 'saved' : 'date';
  const res = frSync_();
  const items = (res.rows || []).filter(function (r) {
    const d = by === 'saved' ? String(r[FR.saved]).slice(0, 10) : String(r[FR.date]);
    return (!from || d >= from) && (!to || d <= to);
  }).map(function (r) { const o = {}; Object.keys(FR).forEach(function (k) { if (k !== 'entry' && k !== 'state') o[k] = r[FR[k]] === true ? true : String(r[FR[k]]).replace(/^'/, ''); }); return o; });
  return { ok: true, url: res.url || '', items: items };
}
function kbFresha_(b) { // tick / untick "In Fresha" from the knowledge base
  const who = kbWho_(b.session);
  if (!who) return { ok: false, error: 'signed_out' };
  if (!bkLead_(who)) return { ok: false, error: 'forbidden' };
  frSync_({ id: String(b.id || ''), on: !!b.on, by: who.name });
  return { ok: true };
}

// 10 am: each agent with calls today gets one short email, with the customers' numbers.
// Agents who are off today (Roster days off) get nothing; the 3 pm team leads report shows their calls to give to someone else.
const BK_NAMES_ = ['', 'Day before: WhatsApp reminder 10:30-11:00 AM UAE, call 30 min later if no reply', 'Visit day: WhatsApp reminder 10:30-11:00 AM UAE, call 30 min later if no reply', 'After the visit: did they go, and how was it?'];
// 2 pm Cairo: the day-before customers who still haven't replied get the second WhatsApp at 5:00 PM UAE (3 pm Cairo), then a call.
function kbCallsAfternoon() {
  const tz = Session.getScriptTimeZone(), now = new Date();
  if (Utilities.formatDate(now, 'Africa/Cairo', 'u') === '5') return 'friday';
  const today = Utilities.formatDate(now, tz, 'yyyy-MM-dd'), ro = readRoster_(), by = {};
  bkAll_(today).forEach(function (x) { if (x.c.call === 1 && (x.c.state === 'due' || x.c.state === 'late') && !bkOffOn_(String(x.r[BK_C.to]), today, ro)) { const em = String(x.r[BK_C.toEmail] || ro.emails[x.r[BK_C.to]] || '').trim(); if (em) (by[em] = by[em] || []).push(x); } });
  let sent = 0;
  Object.keys(by).forEach(function (em) {
    const L = by[em];
    const body = mailBox_('📲 No reply yet to tomorrow\'s reminder (' + L.length + ')', '<p style="margin:0 0 8px">At <b>5:00 PM UAE time (3:00 PM Cairo)</b> send these customers a second WhatsApp reminder. If they still don\'t reply, call them.</p><ol style="margin:0;padding-inline-start:20px">' + L.map(function (x) {
      return '<li style="margin-bottom:6px">' + esc_(x.r[BK_C.cust]) + bkPh_(x.r) + ' · ' + esc_(ymdOf_(x.r[BK_C.date])) + ' ' + esc_(hmOf_(x.r[BK_C.time])) + (x.r[BK_C.branch] ? ' · ' + esc_(brEn_(x.r[BK_C.branch])) : '') + '</li>';
    }).join('') + '</ol><p style="margin:8px 0 0;color:#555">The message is ready in the "📞 Follow-up calls" tab of the Knowledge Base. If a customer already replied, press ✅ there so they drop off this list.</p>');
    MailApp.sendEmail({ to: em, name: KB_SENDER, subject: 'Second reminder at 5 PM UAE (3 PM Cairo): ' + L.length, htmlBody: mailWrap_('Good afternoon 🌸', body) }); sent++;
  });
  return 'sent ' + sent;
}
function kbCallsReminder() {
  const tz = Session.getScriptTimeZone(), now = new Date();
  if (Utilities.formatDate(now, tz, 'u') === '5') return 'friday';
  const today = Utilities.formatDate(now, tz, 'yyyy-MM-dd'), ro = readRoster_(), by = {};
  bkAll_(today).forEach(function (x) { if ((x.c.state === 'due' || x.c.state === 'late') && !bkOffOn_(String(x.r[BK_C.to]), today, ro)) { const em = String(x.r[BK_C.toEmail] || ro.emails[x.r[BK_C.to]] || '').trim(); if (em) (by[em] = by[em] || []).push(x); } });
  const names = BK_NAMES_;
  let sent = 0;
  Object.keys(by).forEach(function (em) {
    const L = by[em].sort(function (a, b) { return a.c.call - b.c.call; });
    const body = mailBox_('📞 Your follow-up calls today (' + L.length + ')', '<ol style="margin:0;padding-inline-start:20px">' + L.map(function (x) {
      return '<li style="margin-bottom:6px"><b>' + esc_(names[x.c.call]) + '</b>: ' + esc_(x.r[BK_C.cust]) + bkPh_(x.r) + ' · ' + esc_(ymdOf_(x.r[BK_C.date])) + ' ' + esc_(hmOf_(x.r[BK_C.time])) + (x.r[BK_C.branch] ? ' · ' + esc_(brEn_(x.r[BK_C.branch])) : '') + (x.c.state === 'late' ? ' <span style="color:#A63D63">(late)</span>' : '') + '</li>';
    }).join('') + '</ol><p style="margin:8px 0 0;color:#555">All details are in the "📞 Follow-up calls" tab of the Knowledge Base. After each call, press the result so the reminder stops.</p>');
    MailApp.sendEmail({ to: em, name: KB_SENDER, subject: 'Your follow-up calls today: ' + L.length, htmlBody: mailWrap_('Good morning 🌸', body) }); sent++;
  });
  // the management copy: every call for today, per agent, with who is off (Operations team leads + Owner; no Chief: Hussein asked to be off booking emails, 29 Nov 2026)
  const mgmt = rosterPeople_().filter(function (p) { return isEvalRole_(p.role) && /operation|اوبريشن|أوبريشن|owner/i.test(p.role) && !/chief/i.test(p.role); }).map(function (p) { return p.email; });
  const all = bkAll_(today).filter(function (x) { return x.c.state === 'due' || x.c.state === 'late'; });
  if (mgmt.length && all.length) {
    const per = {}; all.forEach(function (x) { const n = String(x.r[BK_C.to]); (per[n] = per[n] || []).push(x); });
    const cnt = [0, 0, 0, 0]; all.forEach(function (x) { cnt[x.c.call]++; });
    const late = all.filter(function (x) { return x.c.state === 'late'; }).length;
    const sum = '<p style="margin:0 0 10px">' + all.length + ' follow-ups today: ' + cnt[1] + ' day-before reminders, ' + cnt[2] + ' visit-day reminders, ' + cnt[3] + ' after-visit calls' + (late ? ', of which <b style="color:#A63D63">' + late + ' late</b>' : '') + '.</p>';
    const list = Object.keys(per).sort().map(function (n) {
      const off = bkOffOn_(n, today, ro);
      return '<p style="margin:10px 0 4px"><b>' + esc_(n) + '</b> (' + per[n].length + ')' + (off ? ' <span style="color:#A63D63;font-weight:bold">· Off today: give the calls to someone else from the Knowledge Base</span>' : '') + '</p><ul style="margin:0;padding-inline-start:20px">' +
        per[n].sort(function (a, b) { return a.c.call - b.c.call; }).map(function (x) { return '<li>' + esc_(names[x.c.call]) + ': ' + esc_(x.r[BK_C.cust]) + bkPh_(x.r) + ' · ' + esc_(ymdOf_(x.r[BK_C.date])) + ' ' + esc_(hmOf_(x.r[BK_C.time])) + (x.r[BK_C.branch] ? ' · ' + esc_(brEn_(x.r[BK_C.branch])) : '') + (x.c.state === 'late' ? ' <span style="color:#A63D63">(late)</span>' : '') + (x.c.tries ? ' · no answer ' + x.c.tries + 'x' : '') + '</li>'; }).join('') + '</ul>';
    }).join('');
    MailApp.sendEmail({ to: mgmt.join(','), name: KB_SENDER, subject: 'Booking follow-up calls today: ' + all.length, htmlBody: mailWrap_('Follow-up calls today', mailBox_('📞 Plan of the day', sum + list) + '<p style="color:#555;font-size:13px">At 3 pm the team leads report will show which calls are still open.</p>') });
    sent++;
  }
  return 'sent ' + sent;
}
// For the 3 pm team leads report: calls still open today, late ones, and agents who are off with calls.
function bkLeadsBox_(today) {
  const ro = readRoster_(), open = bkAll_(today).filter(function (x) { return x.c.state === 'due' || x.c.state === 'late'; });
  if (!open.length) return '';
  const per = {}; open.forEach(function (x) { const n = String(x.r[BK_C.to]); (per[n] = per[n] || []).push(x); });
  return mailBox_('📞 Booking follow-up calls still open (' + open.length + ')', Object.keys(per).sort().map(function (n) {
    const off = bkOffOn_(n, today, ro), late = per[n].filter(function (x) { return x.c.state === 'late'; }).length;
    return '<p style="margin:0 0 6px"><b>' + esc_(n) + '</b>: ' + per[n].length + ' calls' + (late ? ', ' + late + ' late' : '') + (off ? ' <span style="color:#A63D63">· off today, give them to someone else</span>' : '') + '</p>';
  }).join('') + '<p style="margin:6px 0 0;color:#777;font-size:13px">Details, and giving a call to someone else, are in the "📞 Follow-up calls" tab of the Knowledge Base.</p>');
}


// ---------- Raw call data: random calls straight from the phone system's call log ----------
// The owner puts the link of the raw call data Google Sheet (the phone system export, updated every working day) in
// Settings. The tool then picks a real call at random on the server: ANSWERED calls with 1 minute or more of talk time
// for that agent, never a call that was already evaluated, picked in the last 3 days, or turned down with a reason.
// Every pick is written to the 'Call picks' tab, so who picked what, and why a call was skipped, can always be checked.
// Agents are matched to the Roster by their extension (Roster column I), else by name.
const PICKS_NAME = 'Call picks';
const PICK_COLS = ['Picked at', 'Call ID', 'Call time', 'Agent', 'Picked by', 'Status', 'Reason', 'Evaluation ID'];
const PICK_HOLD_DAYS = 3; // a call picked but not evaluated goes back into the pool after this
const CALL_MIN_TALK = 60;

function sheetIdOf_(s) {
  s = String(s || '').trim();
  const m = /\/d\/([a-zA-Z0-9_-]{20,})/.exec(s);
  if (m) return m[1];
  return /^[a-zA-Z0-9_-]{20,}$/.test(s) ? s : '';
}
function picksSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(PICKS_NAME);
  if (!sh) {
    sh = ss.insertSheet(PICKS_NAME);
    sh.appendRow(PICK_COLS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, PICK_COLS.length).setFontWeight('bold');
  }
  return sh;
}
// "04/11/2026 06:33:32 PM", "2026-11-04 18:33:32" or a date cell → { day: '2026-11-04', time: '18:33' }
function callWhen_(v, tz) {
  if (v instanceof Date) return { day: Utilities.formatDate(v, tz, 'yyyy-MM-dd'), time: Utilities.formatDate(v, tz, 'HH:mm') };
  const s = String(v || '').trim();
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::\d{2})?\s*([AP]M)?/i.exec(s);
  if (m) {
    let hh = +m[4];
    if (m[6]) { const pm = /p/i.test(m[6]); if (pm && hh < 12) hh += 12; if (!pm && hh === 12) hh = 0; }
    return { day: m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2), time: ('0' + hh).slice(-2) + ':' + m[5] };
  }
  m = /^(\d{4})-(\d{2})-(\d{2})[T\s]+(\d{1,2}):(\d{2})/.exec(s);
  if (m) return { day: m[1] + '-' + m[2] + '-' + m[3], time: ('0' + m[4]).slice(-2) + ':' + m[5] };
  return null;
}
// Matches "Yara Mohamed<5006>" to a Roster agent: by extension (Roster column I) first, then by name.
function callAgent_(from, ro) {
  const m = /^(.*?)\s*<\s*(\d+)\s*>\s*$/.exec(String(from || ''));
  const pbx = (m ? m[1] : String(from || '')).trim(), ext = m ? m[2] : '';
  if (ext && ro.exts[ext]) return { name: ro.exts[ext], pbx: pbx, ext: ext };
  const k = nameKey_(pbx);
  if (!k) return { name: '', pbx: pbx, ext: ext };
  let hit = ro.agents.filter(function (n) { return nameKey_(n) === k; });
  if (!hit.length && k.length >= 4) hit = ro.agents.filter(function (n) { const y = nameKey_(n); return y.length >= 4 && (y.indexOf(k) === 0 || k.indexOf(y) === 0); });
  return { name: hit.length === 1 ? hit[0] : '', pbx: pbx, ext: ext };
}
// The raw call data, read fresh every time (it is updated at the end of every working day).
function readCalls_() {
  const id = sheetIdOf_(config_().callsSource);
  if (!id) throw new Error('calls_off');
  let ss;
  try { ss = SpreadsheetApp.openById(id); } catch (err) { throw new Error('calls_no_access'); }
  const sh = ss.getSheets()[0], tz = ss.getSpreadsheetTimeZone();
  const lastRow = sh.getLastRow(), lastCol = sh.getLastColumn();
  if (lastRow < 2) return [];
  const head = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) { return String(h).trim().toLowerCase(); });
  const col = function (names) { for (let i = 0; i < names.length; i++) { const at = head.indexOf(names[i]); if (at !== -1) return at; } return -1; };
  const c = { id: col(['id', 'call id']), time: col(['time', 'start time', 'date']), from: col(['call from', 'from']), to: col(['call to', 'to']),
    status: col(['last status', 'status']), talk: col(['handling duration', 'talk duration', 'talk time']), type: col(['communication type', 'type']) };
  if (c.id < 0 || c.time < 0 || c.from < 0 || c.status < 0 || c.talk < 0) throw new Error('calls_bad_columns');
  const width = Math.max(c.id, c.time, c.from, c.to, c.status, c.talk, c.type) + 1;
  const out = [];
  sh.getRange(2, 1, lastRow - 1, width).getValues().forEach(function (r) {
    const when = callWhen_(r[c.time], tz), cid = String(r[c.id] || '').trim();
    if (!when || !cid) return;
    out.push({ id: cid, day: when.day, time: when.time, from: String(r[c.from] || ''), to: c.to >= 0 ? String(r[c.to] || '').replace(/[^\d+]/g, '') : '',
      status: String(r[c.status] || '').trim().toUpperCase(), talk: Number(r[c.talk]) || 0, type: c.type >= 0 ? String(r[c.type] || '') : '' });
  });
  return out;
}
// Calls that can't be picked again: evaluated, turned down with a reason, or picked in the last few days.
function usedCalls_() {
  const used = {};
  const ph = picksSheet_();
  if (ph.getLastRow() > 1) {
    const hold = Date.now() - PICK_HOLD_DAYS * 864e5;
    ph.getRange(2, 1, ph.getLastRow() - 1, PICK_COLS.length).getValues().forEach(function (r) {
      const st = String(r[5]), at = new Date(r[0]).getTime() || 0;
      if (st === 'evaluated' || st === 'skipped' || (st === 'picked' && at >= hold)) used[String(r[1])] = st;
    });
  }
  const sh = sheet_(), n = sh.getLastRow() - 1;
  if (n > 0) sh.getRange(2, JSON_COL, n, 1).getValues().forEach(function (x) {
    const m = /"callId":"([^"]+)"/.exec(String(x[0]));
    if (m && !/"test":true/.test(String(x[0]))) used[m[1]] = 'evaluated';
  });
  return used;
}
// Another (non-test) evaluation already has this call → its evaluation ID.
function callTakenBy_(sh, r) {
  if (!r.callId || r.test) return '';
  const n = sh.getLastRow() - 1; if (n < 1) return '';
  const json = sh.getRange(2, JSON_COL, n, 1).getValues();
  for (let i = 0; i < json.length; i++) {
    const s = String(json[i][0]);
    if (s.indexOf('"callId":"' + r.callId + '"') === -1) continue;
    let x; try { x = JSON.parse(s); } catch (e) { continue; }
    if (x && x.id !== r.id && !x.test && x.callId === r.callId) return evalId_(x);
  }
  return '';
}
function markPick_(callId, evalId) {
  const ph = picksSheet_(), n = ph.getLastRow() - 1;
  if (n < 1) return;
  const ids = ph.getRange(2, 2, n, 1).getValues();
  for (let i = n - 1; i >= 0; i--) if (String(ids[i][0]) === String(callId)) { ph.getRange(i + 2, 6, 1, 3).setValues([['evaluated', '', evalId]]); return; }
}
// Today and the last n working days before it (closed days skipped), in the script's time zone: { from, to } as YYYY-MM-DD.
function pickWindow_(n, closed) {
  const tz = Session.getScriptTimeZone() || 'Africa/Cairo';
  const off = (Array.isArray(closed) ? closed : String(closed === undefined ? 'Fri' : closed).split(/[,\s]+/)).map(String);
  const d = new Date(), to = Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  let left = n, from = to, guard = 0;
  while (left > 0 && guard++ < 40) {
    d.setTime(d.getTime() - 864e5);
    if (off.indexOf(Utilities.formatDate(d, tz, 'EEE')) !== -1) continue;
    from = Utilities.formatDate(d, tz, 'yyyy-MM-dd'); left--;
  }
  return { from: from, to: to };
}
// First day a pick may come from: the week's first day (1, 8, 15, 22), or on the week's first working day the last
// working day before it (closed days skipped).
function weekFloor_(today, ws, closed) {
  const tz = Session.getScriptTimeZone() || 'Africa/Cairo';
  const off = (Array.isArray(closed) ? closed : String(closed === undefined ? 'Fri' : closed).split(/[,\s]+/)).map(String);
  const mk = function (ymd) { return new Date(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)), 12); };
  const fmt = function (d, f) { return Utilities.formatDate(d, tz, f); };
  const d = mk(ws);
  let guard = 0;
  while (off.indexOf(fmt(d, 'EEE')) !== -1 && guard++ < 7) d.setDate(d.getDate() + 1);
  if (fmt(d, 'yyyy-MM-dd') !== today) return ws;
  const p = mk(ws); p.setDate(p.getDate() - 1); guard = 0;
  while (off.indexOf(fmt(p, 'EEE')) !== -1 && guard++ < 7) p.setDate(p.getDate() - 1);
  return fmt(p, 'yyyy-MM-dd');
}
// body: { agent, from, to (YYYY-MM-DD, inclusive; clamped to the pick window), prev, why }
function pickCall_(b, me) {
  const ro = readRoster_();
  const agent = String(b.agent || '').trim();
  if (!agent) return { ok: false, error: 'pick_need_agent' };
  const ymd = /^\d{4}-\d{2}-\d{2}$/;
  let from = ymd.test(b.from) ? b.from : '', to = ymd.test(b.to) ? b.to : '';
  if (!from || !to) return { ok: false, error: 'Bad range' };
  let calls;
  try { calls = readCalls_(); } catch (err) { return { ok: false, error: err.message }; }
  const dataTo = calls.reduce(function (m, x) { return x.day > m ? x.day : m; }, '');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ph = picksSheet_();
    // A re-pick turns the previous call down, with its reason, so it never comes back.
    if (b.prev && b.why) {
      const n = ph.getLastRow() - 1;
      if (n > 0) {
        const rows = ph.getRange(2, 1, n, PICK_COLS.length).getValues();
        for (let i = n - 1; i >= 0; i--) if (String(rows[i][1]) === String(b.prev) && String(rows[i][5]) === 'picked') { ph.getRange(i + 2, 6, 1, 2).setValues([['skipped', String(b.why).slice(0, 60)]]); break; }
      }
    }
    const used = usedCalls_(), key = nameKey_(agent), mine = {};
    const pool = function (f, t) {
      return calls.filter(function (x) {
        if (x.status !== 'ANSWERED' || x.talk < CALL_MIN_TALK || x.day < f || x.day > t || used[x.id]) return false;
        if (!(x.from in mine)) mine[x.from] = nameKey_(callAgent_(x.from, ro).name) === key;
        return mine[x.from];
      });
    };
    // Both levels (agreed with Mohamed): the call is at most N working days old (Settings pickDays, default 3),
    // counted back from today and skipping the closed days (Friday). Enforced here, whatever the page sends, and never widened.
    const cfg = config_(), wd = Math.max(1, Math.min(31, Math.round(Number(cfg.pickDays) || 3)));
    const win = pickWindow_(wd, cfg.closedDays);
    // The agent's own days off don't use up the window (Mohamed, 2026-11-15): a day the raw data has calls from others
    // but none from this agent is skipped, so the agent still gets wd working days. A day with no data at all (not uploaded
    // yet) still counts, so a late upload never pulls older calls in.
    const anyDay = {}, agentDay = {};
    calls.forEach(function (x) {
      anyDay[x.day] = 1;
      if (!(x.from in mine)) mine[x.from] = nameKey_(callAgent_(x.from, ro).name) === key;
      if (mine[x.from]) agentDay[x.day] = 1;
    });
    const offDays = [];
    {
      const tz = Session.getScriptTimeZone() || 'Africa/Cairo';
      const closed = (Array.isArray(cfg.closedDays) ? cfg.closedDays : String(cfg.closedDays === undefined ? 'Fri' : cfg.closedDays).split(/[,\s]+/)).map(String);
      const d = new Date(Number(win.to.slice(0, 4)), Number(win.to.slice(5, 7)) - 1, Number(win.to.slice(8, 10)), 12);
      let left = wd, f = win.to, guard = 0;
      while (left > 0 && guard++ < 21) {
        d.setDate(d.getDate() - 1);
        const s = Utilities.formatDate(d, tz, 'yyyy-MM-dd');
        if (closed.indexOf(Utilities.formatDate(d, tz, 'EEE')) !== -1) continue;
        if (anyDay[s] && !agentDay[s]) { offDays.push(s); continue; }
        f = s; left--;
      }
      win.from = f;
    }
    from = win.from; // the server's window (agent-aware) wins over the page's plain one
    if (to > win.to) to = win.to;
    // Never cross into last week (weeks 1-7, 8-14, 15-21, 22-end, by call date), so a pick made early in the week
    // counts in this week's target. On the week's first day there are no recorded calls yet: that day is for side by side.
    // Exception (Mohamed, 2026-11-10): on the week's first working day the last working day of last week can be drawn too,
    // so the last day of every week is still heard (side by side is the other option that day).
    const ws = win.to.slice(0, 8) + ['01', '08', '15', '22'][Math.min(3, Math.floor((Number(win.to.slice(8, 10)) - 1) / 7))];
    let wsFrom = weekFloor_(win.to, ws, cfg.closedDays);
    // On that first working day, if the agent was off on last week's last working day, go back to the last day the
    // agent did work last week (Mohamed, 2026-11-15: worked Thursday, off Friday and Saturday).
    if (wsFrom < ws) {
      const tz2 = Session.getScriptTimeZone() || 'Africa/Cairo';
      const closed2 = (Array.isArray(cfg.closedDays) ? cfg.closedDays : String(cfg.closedDays === undefined ? 'Fri' : cfg.closedDays).split(/[,\s]+/)).map(String);
      const p = new Date(Number(wsFrom.slice(0, 4)), Number(wsFrom.slice(5, 7)) - 1, Number(wsFrom.slice(8, 10)), 12);
      let g = 0;
      while (g++ < 6) {
        const s2 = Utilities.formatDate(p, tz2, 'yyyy-MM-dd');
        const isClosed = closed2.indexOf(Utilities.formatDate(p, tz2, 'EEE')) !== -1;
        if (!isClosed && !(anyDay[s2] && !agentDay[s2])) break;
        p.setDate(p.getDate() - 1);
      }
      wsFrom = Utilities.formatDate(p, tz2, 'yyyy-MM-dd');
      if (from > wsFrom) from = wsFrom;
      // That day the random pick is for last week's last worked day only (today is for side by side; today's data is partial).
      const eve = new Date(Number(ws.slice(0, 4)), Number(ws.slice(5, 7)) - 1, Number(ws.slice(8, 10)) - 1, 12);
      to = Utilities.formatDate(eve, tz2, 'yyyy-MM-dd');
    }
    const weekCut = from < wsFrom;
    if (weekCut) from = wsFrom;
    const list = from <= to ? pool(from, to) : [], wider = false;
    if (!list.length) return { ok: true, none: true, dataTo: dataTo, winFrom: from, offDays: offDays, weekFrom: ws, weekCut: weekCut, winDays: wd, agentCalls: calls.filter(function (x) { return mine[x.from]; }).length };
    const x = list[Math.floor(Math.random() * list.length)];
    ph.appendRow([new Date(), x.id, x.day + ' ' + x.time, agent, me.name || 'Owner', 'picked', '', '']);
    return { ok: true, wider: wider, dataTo: dataTo, winFrom: from, offDays: offDays, weekFrom: ws, winDays: wd, pool: list.length,
      call: { id: x.id, day: x.day, time: x.time, num: x.to, talk: x.talk, pbx: callAgent_(x.from, ro).pbx, ext: callAgent_(x.from, ro).ext } };
  } finally {
    lock.releaseLock();
  }
}
// Owner check in Settings: how much data there is and which phone system names aren't matched to the Roster.
function callsInfo_() {
  let calls;
  try { calls = readCalls_(); } catch (err) { return { ok: false, error: err.message }; }
  const ro = readRoster_(), agents = {};
  let from = '', to = '', ok = 0;
  calls.forEach(function (x) {
    if (!from || x.day < from) from = x.day;
    if (x.day > to) to = x.day;
    const good = x.status === 'ANSWERED' && x.talk >= CALL_MIN_TALK;
    if (good) ok++;
    const a = agents[x.from] || (agents[x.from] = Object.assign(callAgent_(x.from, ro), { calls: 0, good: 0 }));
    a.calls++; if (good) a.good++;
  });
  const list = Object.keys(agents).map(function (k) { return agents[k]; }).sort(function (p, q) { return q.good - p.good; });
  const matched = {}; list.forEach(function (a) { if (a.name) matched[nameKey_(a.name)] = 1; });
  return { ok: true, rows: calls.length, good: ok, from: from, to: to, agents: list,
    rosterMissing: ro.agents.filter(function (n) { return !matched[nameKey_(n)]; }) };
}
// Run once from the editor (select it, then Run) if Google asks for permission to open the raw call data sheet.
function authorizeCalls() {
  const id = sheetIdOf_(config_().callsSource);
  Logger.log(id ? SpreadsheetApp.openById(id).getName() : 'Put the raw call data link in the tool Settings first.');
}


// ---------- Promises to customers (call back at a time, send offers / location on WhatsApp) ----------
// The evaluator notes the promise in the evaluation; the call's own score never changes because of it. Promised calls
// are checked against the raw call data: any call to the same number (last 9 digits) from 30 minutes before the promised
// time to promiseTolMin after it is on time (no time given = any time that day). COPC: call backs are deferred
// interactions, measured On Time against a target cycle time. WhatsApp promises are marked sent / not sent by hand.
function phoneKey_(v) { const d = String(v || '').replace(/\D/g, ''); return d.length >= 7 ? d.slice(-9) : ''; }
function promises_() {
  const sh = sheet_(), n = sh.getLastRow() - 1;
  const recs = [];
  if (n > 0) sh.getRange(2, JSON_COL, n, 1).getValues().forEach(function (x) {
    const s = String(x[0]); if (s.indexOf('"promises"') === -1) return;
    try { const r = JSON.parse(s); if (r && !r.test && Array.isArray(r.promises) && r.promises.length) recs.push(r); } catch (e) {}
  });
  let calls = [], dataTo = '', callsErr = '';
  if (recs.some(function (r) { return r.promises.some(function (q) { return q.kind === 'call'; }); })) {
    try { calls = readCalls_(); calls.forEach(function (c) { if (c.day > dataTo) dataTo = c.day; }); } catch (err) { callsErr = err.message; }
  }
  const byNum = {};
  calls.forEach(function (c) { const k = phoneKey_(c.to); if (k) (byNum[k] = byNum[k] || []).push(c); });
  const tol = Number(config_().promiseTolMin) || 60, ro = readRoster_();
  const mins = function (day, hm) { const t = String(hm || '00:00').split(':'); return Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10), +t[0] || 0, +t[1] || 0) / 60000; };
  const lastDataMin = dataTo ? mins(dataTo, '23:59') : 0;
  const out = [];
  recs.forEach(function (r) {
    const evalCall = String(r.interactionDate || '').replace('T', ' ');
    const startMin = evalCall.length >= 16 ? mins(evalCall.slice(0, 10), evalCall.slice(11, 16)) + 1 : 0;
    r.promises.forEach(function (q, i) {
      const item = { evalId: evalId_(r), id: r.id, agent: r.agent, evaluator: r.evaluator, callAt: evalCall, i: i, kind: q.kind, what: q.what || '', due: q.due || '', time: q.time || '', mark: q.mark || null, status: 'pending' };
      if (q.kind === 'call') {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(item.due)) { item.status = 'nodate'; out.push(item); return; }
        const from = item.time ? mins(item.due, item.time) - 30 : mins(item.due, '00:00');
        const to = item.time ? mins(item.due, item.time) + tol : mins(item.due, '23:59');
        const list = (byNum[phoneKey_(r.phone)] || []).map(function (c) { return { c: c, m: mins(c.day, c.time) }; })
          .filter(function (x) { return x.m >= startMin && x.c.id !== r.callId; }).sort(function (a, b) { return a.m - b.m; });
        const inWin = list.filter(function (x) { return x.m >= from && x.m <= to; })[0];
        const after = list.filter(function (x) { return x.m > to; })[0], before = list.filter(function (x) { return x.m < from; })[0];
        const hit = inWin || after || before;
        if (!phoneKey_(r.phone)) item.status = 'nophone';
        else if (inWin) item.status = 'ontime';
        else if (!dataTo || lastDataMin < to) item.status = after ? 'late' : 'pending';
        else item.status = after ? 'late' : before ? 'early' : 'missed';
        if (hit) item.match = { id: hit.c.id, at: hit.c.day + ' ' + hit.c.time, by: callAgent_(hit.c.from, ro).name || callAgent_(hit.c.from, ro).pbx, status: hit.c.status, talk: hit.c.talk };
      } else item.status = q.mark ? (q.mark.ok ? 'sent' : q.mark.blocked ? 'blocked' : 'notsent') : 'pending';
      out.push(item);
    });
  });
  return { ok: true, items: out, dataTo: dataTo, callsError: callsErr, tolMin: tol };
}
function promiseMark_(b, me) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_(), at = findRow_(sh, b.id);
    if (at === -1) return { ok: false, error: 'Not found' };
    const r = JSON.parse(sh.getRange(at, JSON_COL).getValue());
    const q = (r.promises || [])[Number(b.i)];
    if (!q) return { ok: false, error: 'Not found' };
    // blocked = our WhatsApp number was blocked, so the agent couldn't send it (not the agent's fault; counted apart)
    q.mark = b.clear ? null : { ok: !!b.sent, blocked: !b.sent && !!b.blocked, by: me.name || 'Owner', at: new Date().toISOString() };
    sh.getRange(at, JSON_COL).setValue(JSON.stringify(r));
    return { ok: true, record: r };
  } finally {
    lock.releaseLock();
  }
}

// ---------- knowledge base content editor (Bousla "✏️ تعديل المحتوى") ----------
// Team leads, Quality and the owner (Roster Evaluator / Owner roles) add, edit and hide offers, prices, doctors,
// updates, the team list and the guide's built-in text straight from the knowledge base, without opening the sheet.
// The content lives in the KB sheet below (the one the guide reads); every change is logged here in "KB edits"
// with who, when, the old and the new values, so any change can be undone.
const KB_CONTENT_ID = '11iBUzUHrWENOZsSaiF-MUDwf1HfjdXkydhdeeJr2WUc';
const KB_ED_TABS = ['العروض', 'أسعار عادية', 'الدكاترة', 'الاستثناءات', 'التحديثات', 'الفريق', 'محتوى إضافي'];
const KB_ED_EXTRA = 'محتوى إضافي';
const KB_ED_EXTRA_HEAD = ['القسم', 'الكود', 'الإجراء', 'بالعربي (JSON)', 'English (JSON)', 'آخر تعديل بواسطة', 'وقت التعديل', 'متعدلش هنا: التعديل من صفحة "تعديل المحتوى" في بوصلة'];
const KB_ED_LOG = 'KB edits';
const KB_ED_LOG_HEAD = ['No', 'When', 'By', 'Email', 'Tab', 'Change', 'Row', 'Item', 'Before (JSON)', 'After (JSON)', 'Undone'];

function kbEditor_(session) {
  const who = kbWho_(session);
  if (!who) return { error: 'signed_out' };
  const em = String(who.email || '').toLowerCase();
  const p = rosterPeople_().filter(function (x) { return x.email.toLowerCase() === em; })[0];
  if (!p || !isEvalRole_(p.role)) return { error: 'forbidden' };
  return { who: { name: p.name || who.name, email: em, owner: /owner/i.test(p.role) } };
}
function kbEdSheet_(tab) {
  if (KB_ED_TABS.indexOf(tab) < 0) return null;
  const ss = SpreadsheetApp.openById(KB_CONTENT_ID);
  let sh = ss.getSheetByName(tab);
  if (!sh && tab === KB_ED_EXTRA) {
    sh = ss.insertSheet(tab);
    sh.getRange(1, 1, 1, KB_ED_EXTRA_HEAD.length).setValues([KB_ED_EXTRA_HEAD]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function kbEdLogSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(KB_ED_LOG);
  if (!sh) {
    sh = ss.insertSheet(KB_ED_LOG);
    sh.getRange(1, 1, 1, KB_ED_LOG_HEAD.length).setValues([KB_ED_LOG_HEAD]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}
function kbEdWidth_(sh) { return Math.max(1, Math.min(26, sh.getLastColumn())); }
function kbEdRows_(sh) {
  const w = kbEdWidth_(sh), n = sh.getLastRow();
  const head = sh.getRange(1, 1, 1, w).getDisplayValues()[0];
  const rows = n < 2 ? [] : sh.getRange(2, 1, n - 1, w).getDisplayValues().map(function (v, i) { return { n: i + 2, v: v }; });
  return { head: head, rows: rows, width: w };
}
function kbEdTrim_(v) { const a = (v || []).map(function (x) { return String(x == null ? '' : x).replace(/^'(?=[=+@-])/, '').trim(); }); while (a.length && !a[a.length - 1]) a.pop(); return a; }
function kbEdSame_(a, b) { return JSON.stringify(kbEdTrim_(a)) === JSON.stringify(kbEdTrim_(b)); }
function kbEdClean_(vals) {
  return (Array.isArray(vals) ? vals : []).slice(0, 26).map(function (x) {
    let s = String(x == null ? '' : x).replace(/\r\n?/g, '\n').slice(0, 8000);
    if (/^[=+@]/.test(s) || /^-[^\d\s]/.test(s)) s = "'" + s; // never a formula
    return s;
  });
}
// Writes plain text so dates, times and "400 / 700" stay exactly as typed.
function kbEdWrite_(sh, row, vals) {
  const w = Math.max(vals.length, 1);
  if (sh.getMaxColumns() < w) sh.insertColumnsAfter(sh.getMaxColumns(), w - sh.getMaxColumns());
  const pad = vals.slice(); while (pad.length < w) pad.push('');
  const rg = sh.getRange(row, 1, 1, w);
  rg.setNumberFormat('@');
  rg.setValues([pad]);
}
function kbEdFind_(sh, vals, prefer) {
  const d = kbEdRows_(sh);
  if (prefer) { const r = d.rows.filter(function (x) { return x.n === prefer; })[0]; if (r && kbEdSame_(r.v, vals)) return prefer; }
  const hit = d.rows.filter(function (x) { return kbEdSame_(x.v, vals); })[0];
  return hit ? hit.n : 0;
}
function kbEdLogAdd_(who, tab, change, row, item, before, after) {
  const sh = kbEdLogSheet_(), no = Math.max(0, sh.getLastRow() - 1) + 1;
  sh.appendRow([no, new Date(), who.name, who.email, tab, change, row || '', String(item || '').slice(0, 200), before ? JSON.stringify(before) : '', after ? JSON.stringify(after) : '', '']);
  return no;
}

function kbEdWho_(p) {
  const ed = kbEditor_(p.session);
  return ed.error ? { ok: false, error: ed.error } : { ok: true, name: ed.who.name, owner: ed.who.owner };
}
function kbEdRead_(p) {
  const ed = kbEditor_(p.session);
  if (ed.error) return { ok: false, error: ed.error };
  const tabs = p.tab ? [String(p.tab)] : KB_ED_TABS, out = {};
  tabs.forEach(function (t) { const sh = kbEdSheet_(t); if (sh) { const d = kbEdRows_(sh); out[t] = { head: d.head, rows: d.rows }; } });
  return { ok: true, tabs: out };
}
// op: add (append, or under the header with top:true) | edit (row + old values must still match) | delete (row + old)
function kbEdSave_(b) {
  const ed = kbEditor_(b.session);
  if (ed.error) return { ok: false, error: ed.error };
  const tab = String(b.tab || ''), sh = kbEdSheet_(tab);
  if (!sh) return { ok: false, error: 'bad_tab' };
  const op = String(b.op || ''), vals = kbEdClean_(b.vals), item = String(b.item || '');
  if ((op === 'add' || op === 'edit') && !kbEdTrim_(vals).length) return { ok: false, error: 'empty' };
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    let row = 0, before = null;
    if (op === 'edit' || op === 'delete') {
      row = Math.floor(Number(b.row));
      if (op === 'delete' && row < 2) return { ok: false, error: 'bad_row' };
      const cur = row >= 1 && row <= sh.getLastRow() ? sh.getRange(row, 1, 1, kbEdWidth_(sh)).getDisplayValues()[0] : null;
      if (!cur || !kbEdSame_(cur, b.old)) {
        const moved = kbEdFind_(sh, b.old || [], 0); // someone added or removed a row above it
        if (!moved) return { ok: false, error: 'changed', current: cur };
        row = moved;
      }
      before = kbEdTrim_(sh.getRange(row, 1, 1, kbEdWidth_(sh)).getDisplayValues()[0]);
    }
    if (op === 'add') {
      if (b.top && sh.getLastRow() >= 1) { sh.insertRowAfter(1); row = 2; } else row = sh.getLastRow() + 1;
      kbEdWrite_(sh, row, vals);
    } else if (op === 'edit') {
      const w = Math.max(vals.length, kbEdWidth_(sh)), pad = vals.slice(); while (pad.length < w) pad.push('');
      kbEdWrite_(sh, row, pad);
    } else if (op === 'delete') {
      sh.deleteRow(row);
    } else return { ok: false, error: 'bad_op' };
    const after = op === 'delete' ? null : kbEdTrim_(vals);
    const no = kbEdLogAdd_(ed.who, tab, op, row, item, before, after);
    return { ok: true, row: op === 'delete' ? 0 : row, no: no };
  } finally { lock.releaseLock(); }
}
function kbEdLog_(p) {
  const ed = kbEditor_(p.session);
  if (ed.error) return { ok: false, error: ed.error };
  const sh = kbEdLogSheet_(), n = sh.getLastRow() - 1, tz = Session.getScriptTimeZone();
  if (n < 1) return { ok: true, items: [] };
  const k = Math.min(n, 150);
  const items = sh.getRange(n - k + 2, 1, k, KB_ED_LOG_HEAD.length).getValues().reverse().map(function (r) {
    return { no: r[0], at: r[1] instanceof Date ? Utilities.formatDate(r[1], tz, 'yyyy-MM-dd HH:mm') : String(r[1]), by: r[2], tab: r[4], op: r[5], row: r[6], item: r[7],
      before: r[8] ? JSON.parse(r[8]) : null, after: r[9] ? JSON.parse(r[9]) : null, undone: String(r[10] || '') };
  });
  return { ok: true, items: items };
}
function kbEdUndo_(b) {
  const ed = kbEditor_(b.session);
  if (ed.error) return { ok: false, error: ed.error };
  const log = kbEdLogSheet_(), no = Math.floor(Number(b.no));
  if (!(no >= 1 && no <= log.getLastRow() - 1)) return { ok: false, error: 'not_found' };
  const lock = LockService.getScriptLock(); lock.waitLock(15000);
  try {
    const r = log.getRange(no + 1, 1, 1, KB_ED_LOG_HEAD.length).getValues()[0];
    if (Number(r[0]) !== no) return { ok: false, error: 'not_found' };
    if (String(r[10] || '')) return { ok: false, error: 'already_undone' };
    if (String(r[5]).indexOf('undo') === 0) return { ok: false, error: 'is_undo' };
    const tab = String(r[4]), sh = kbEdSheet_(tab), op = String(r[5]), prefer = Number(r[6]) || 0;
    if (!sh) return { ok: false, error: 'bad_tab' };
    const before = r[8] ? JSON.parse(r[8]) : null, after = r[9] ? JSON.parse(r[9]) : null;
    let row = 0;
    if (op === 'add' || op === 'edit') {
      row = kbEdFind_(sh, after, prefer);
      if (!row) return { ok: false, error: 'changed_since' }; // edited again after this change: undo the newer one first
      if (op === 'add') sh.deleteRow(row);
      else { const w = Math.max(before.length, kbEdWidth_(sh)), pad = before.slice(); while (pad.length < w) pad.push(''); kbEdWrite_(sh, row, pad); }
    } else if (op === 'delete') {
      row = Math.min(Math.max(2, prefer), sh.getLastRow() + 1);
      if (row <= sh.getLastRow()) sh.insertRowBefore(row);
      kbEdWrite_(sh, row, before);
    } else return { ok: false, error: 'bad_op' };
    log.getRange(no + 1, 11).setValue('Undone ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm') + ' by ' + ed.who.name);
    kbEdLogAdd_(ed.who, tab, 'undo #' + no, row, r[7], after, op === 'add' ? null : before);
    return { ok: true };
  } finally { lock.releaseLock(); }
}
