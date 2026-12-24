(function () {
  const D = window.AL;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem("al_" + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem("al_" + k, JSON.stringify(v)); } catch (e) {} }
  };
  const R = k => D.roles[k] || { name: k, color: "#888" };
  const roleName = k => R(k).name;
  const roleShort = k => R(k).short || R(k).name;
  const roleDot = k => `<span class="dot" style="background:${R(k).color}"></span>`;
  const S = n => D.stages[n - 1];
  const phaseOf = n => D.phases.find(p => p.stages.includes(n));
  const total = D.stages.length;

  let tab = "full", peekKey = "", pushed = 0, opener = null;
  let roleFilter = store.get("role") || "ALL";
  if (roleFilter !== "ALL" && !D.roles[roleFilter]) roleFilter = "ALL";

  const m = D.meta;
  $("#byline").textContent = `${m.code} · v${m.version} · by ${m.author}, ${m.authorRole}`;
  $("#foot").innerHTML = `<b>${esc(m.title)}</b> (${esc(m.code)}), version ${esc(m.version)}, updated ${esc(m.updated)}.<br>Prepared by <b>${esc(m.author)}, ${esc(m.authorRole)}</b>, at the request of the ${esc(m.requestedBy)}. Process owner: ${esc(m.owner)}. Companion to the <a href="${m.companionUrl}">${esc(m.companion)}</a>.`;

  const TABS = [["full", "Full picture"], ["map", "Account stages"], ["lanes", "Swimlanes"], ["change", "Expand, shrink, close"], ["handoffs", "Handoffs"], ["raci", "Who owns what"], ["outputs", "Deliverables"], ["kpis", "KPIs & timeline"], ["checks", "Gate checklists"], ["confirm", "Open points"], ["glossary", "Definitions"]];
  const hashFor = (t, p) => "#" + t + (p ? "/" + encodeURIComponent(p) : "");
  function parseHash() {
    const h = decodeURIComponent(location.hash.slice(1)), i = h.indexOf("/");
    const t = i < 0 ? h : h.slice(0, i), p = i < 0 ? "" : h.slice(i + 1);
    return { t: TABS.some(x => x[0] === t) ? t : (store.get("tab") || "full"), p };
  }
  $("#tabs").innerHTML = TABS.map(([id, t]) => `<button data-go="${id}">${t}</button>`).join("");
  function showTab(id) {
    tab = id;
    document.querySelectorAll("section[data-tab]").forEach(s => s.classList.toggle("hidden", s.dataset.tab !== id));
    document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.go === id));
    store.set("tab", id);
  }
  $("#tabs").addEventListener("click", e => {
    const b = e.target.closest("button[data-go]"); if (!b) return;
    closePeek(true); showTab(b.dataset.go);
    history.replaceState(null, "", hashFor(tab, "")); window.scrollTo({ top: 0 });
  });

  // ---------- role filter ----------
  function renderRoles() {
    const keys = ["ALL", ...D.laneOrder.filter(k => k !== "CL")];
    const html = `<span class="lbl">Show my part:</span>` + keys.map(k =>
      `<button class="chip ${roleFilter === k ? "on" : ""}" data-role="${k}" aria-pressed="${roleFilter === k}">${k === "ALL" ? "Everyone" : roleDot(k) + esc(roleShort(k))}</button>`).join("");
    document.querySelectorAll(".roles").forEach(el => el.innerHTML = html);
  }
  document.addEventListener("click", e => {
    const b = e.target.closest("[data-role]"); if (!b) return;
    roleFilter = b.dataset.role; store.set("role", roleFilter);
    renderRoles(); renderMap(); renderLanes(); if (peekKey) renderPeek();
  });
  const stageHasRole = (s, r) => r === "ALL" || s.owner === r || s.steps.some(x => x[0] === r);

  // ---------- process map ----------
  function renderMap() {
    $("#phases").innerHTML = D.phases.map(p => `
      <div class="phase"><h4>${esc(p.name)}</h4><div class="grid">
      ${p.stages.map(n => { const s = S(n); return `
        <button class="stage ${s.gate.startsWith("G") ? "key" : ""} ${stageHasRole(s, roleFilter) ? "" : "dim"}" data-peek="stage-${n}" aria-label="Stage ${n}: ${esc(s.name)}">
          <span class="num">STAGE ${n}</span>
          <span class="nm">${esc(s.short)}</span>
          <span class="meta">${roleDot(s.owner)}Owner: ${esc(roleShort(s.owner))}</span><br>
          <span class="gate">Gate: ${esc(s.gate)}</span>
          ${s.plug ? `<span class="plug" title="${esc(s.plug)}">Agent SOP</span>` : ""}
        </button>`; }).join("")}
      </div></div>`).join("");
    markOpen();
  }
  $("#princ").innerHTML = D.principles.map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join("");

  // ---------- swimlanes: rows = functions, columns = stages ----------
  function renderLanes() {
    const head = `<div class="ln-corner">Function \\ Stage</div>` + D.phases.map(p =>
      `<div class="ln-phase" style="grid-column:span ${p.stages.length}">${esc(p.name)}</div>`).join("") +
      `<div class="ln-corner ln-sub"></div>` + D.stages.map(s =>
      `<button class="ln-stage" data-peek="stage-${s.n}"><b>${s.n}</b> ${esc(s.short)}<small>${esc(s.gate)}</small></button>`).join("");
    const lanes = D.laneOrder.map(r => {
      const cells = D.stages.map(s => {
        const items = s.steps.filter(x => x[0] === r).map(x => x[1]);
        const own = s.owner === r;
        if (!items.length && !own) return `<div class="ln-cell empty"></div>`;
        return `<button class="ln-cell ${own ? "own" : ""}" data-peek="stage-${s.n}" style="--c:${R(r).color}">${own ? `<span class="ownTag">Owner</span>` : ""}${items.map(t => `<span class="act">${esc(t)}</span>`).join("")}</button>`;
      }).join("");
      const dim = roleFilter !== "ALL" && roleFilter !== r;
      return `<div class="ln-row ${dim ? "dim" : ""} ${roleFilter === r ? "me" : ""}" style="display:contents"><div class="ln-name" style="--c:${R(r).color}">${esc(roleShort(r))}</div>${cells}</div>`;
    }).join("");
    $("#lanes").innerHTML = `<div class="ln-grid" style="grid-template-columns:132px repeat(${total},minmax(150px,1fr))">${head}${lanes}</div>`;
    markOpen();
  }

  // ---------- tables ----------
  const row = (cells, attrs = "") => `<tr ${attrs}>${cells.join("")}</tr>`;
  const stageCell = n => `<td>${n} · ${esc(S(n).short)}</td>`;
  $("#raciT").innerHTML = `<thead>${row(["<th>#</th>", "<th>Stage</th>", ...D.raciCols.map(c => `<th title="${esc(roleName(c))}">${esc(roleShort(c))}</th>`)])}</thead><tbody>` +
    D.stages.map((s, i) => row([`<td>${s.n}</td>`, `<td>${esc(s.name)}</td>`, ...D.raci[i].map(v => `<td class="c ${v.startsWith("A") ? "A" : ""}">${v === "-" ? "" : v}</td>`)], `class="link" tabindex="0" data-peek="stage-${s.n}"`)).join("") + "</tbody>";
  $("#hoT").innerHTML = `<thead>${row(["<th>#</th>", "<th>Stage</th>", "<th>From</th>", "<th>To</th>", "<th>What is handed over</th>", "<th>Accepted when</th>", "<th>Gate</th>"])}</thead><tbody>` +
    D.handoffs.map(h => row([`<td><b>${h[0]}</b></td>`, stageCell(h[1]), `<td>${esc(h[2])}</td>`, `<td>${esc(h[3])}</td>`, `<td><b>${esc(h[4])}</b></td>`, `<td>${esc(h[5])}</td>`, `<td>${esc(h[6])}</td>`], `class="link" tabindex="0" data-peek="stage-${h[1]}"`)).join("") + "</tbody>";
  $("#outT").innerHTML = `<thead>${row(["<th>Code</th>", "<th>Deliverable</th>", "<th>Stage</th>", "<th>Owner</th>"])}</thead><tbody>` +
    D.deliverables.map(t => row([`<td><b>${t[0]}</b></td>`, `<td>${esc(t[1])}</td>`, stageCell(t[2]), `<td>${esc(t[3])}</td>`], `class="link" tabindex="0" data-peek="stage-${t[2]}"`)).join("") + "</tbody>";
  $("#kpiT").innerHTML = `<thead>${row(["<th>KPI</th>", "<th>Formula</th>", "<th>Owner</th>", "<th>Indicative target</th>", "<th>Review</th>"])}</thead><tbody>` +
    D.kpis.map(k => row(k.map((c, i) => `<td>${i === 0 ? "<b>" + esc(c) + "</b>" : esc(c)}</td>`), `class="link" tabindex="0" data-peek="kpi-${esc(k[0])}"`)).join("") + "</tbody>";
  $("#timeT").innerHTML = `<thead>${row(["<th>Phase</th>", "<th>Indicative length</th>", "<th>Note</th>"])}</thead><tbody>` +
    D.timeline.map(t => row([`<td><b>${esc(t[0])}</b></td>`, `<td>${esc(t[1])}</td>`, `<td>${esc(t[2])}</td>`])).join("") + "</tbody>";
  $("#qT").innerHTML = `<thead>${row(["<th>#</th>", "<th>Topic</th>", "<th>Question to confirm</th>", "<th>Recommended</th>"])}</thead><tbody>` +
    D.assumptions.map(a => row([`<td><b>${a[0]}</b></td>`, `<td>${esc(a[1])}</td>`, `<td>${esc(a[2])}</td>`, `<td>${esc(a[3] || "")}</td>`])).join("") + "</tbody>";
  $("#gloT").innerHTML = `<thead>${row(["<th>Term</th>", "<th>Meaning</th>"])}</thead><tbody>` +
    D.glossary.map(g => row([`<td><b>${esc(g[0])}</b></td>`, `<td>${esc(g[1])}</td>`])).join("") + "</tbody>";
  $("#srcs").innerHTML = D.sources.map(([t, u]) => `<li><a href="${u}" ${u.startsWith("http") ? 'target="_blank" rel="noopener"' : ""}>${esc(t)}</a></li>`).join("");

  // ---------- account change playbook ----------
  {
    const C = D.change;
    $("#chgIntro").textContent = C.intro;
    $("#chgLead").innerHTML = C.lead.map(([w, t]) => `<div class="card chlead"><b>${esc(w)}</b><span>${esc(t)}</span></div>`).join("");
    $("#chgPaths").innerHTML = C.paths.map((p, i) => `<div class="card chpath"><span class="num">PATH ${"ABC"[i]}</span><h2 style="font-size:18px;margin:2px 0 4px">${esc(p.name)}</h2><p class="when">${esc(p.when)}</p><ol>${p.steps.map(x => `<li>${esc(x)}</li>`).join("")}</ol><p class="done"><b>Done when:</b> ${esc(p.done)}</p><button class="btn" data-peek="check-${["exp", "shr", "exit"][i]}">Open the checklist</button></div>`).join("");
    $("#chgT").innerHTML = `<thead>${row(["<th>Department</th>", "<th>Expand</th>", "<th>Shrink</th>", "<th>Close</th>"])}</thead><tbody>` +
      C.matrix.map(m => row([`<td><b>${roleDot(m[0])}${esc(roleShort(m[0]))}</b></td>`, `<td>${esc(m[1])}</td>`, `<td>${esc(m[2])}</td>`, `<td>${esc(m[3])}</td>`])).join("") + "</tbody>";
  }

  // ---------- checklists ----------
  function checklistHtml(c, inPanel) {
    const st = store.get("cl_" + c.id) || [];
    return `<div class="${inPanel ? "" : "card "}cl" id="check-${c.id}"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
      <h2 style="font-size:16px">${esc(c.title)}</h2><button class="btn" data-reset="${c.id}">Reset</button></div>
      <div style="font-size:12.5px;color:var(--muted);margin-bottom:6px">Owner: ${esc(c.owner)} · ${st.filter(Boolean).length}/${c.items.length} done</div>
      ${c.items.map((it, i) => `<label class="${st[i] ? "done" : ""}"><input type="checkbox" data-cl="${c.id}" data-i="${i}" ${st[i] ? "checked" : ""}><span>${esc(it)}</span></label>`).join("")}
    </div>`;
  }
  function renderChecks() { $("#checks").innerHTML = D.checklists.map(c => checklistHtml(c)).join(""); }
  document.addEventListener("change", e => {
    const i = e.target.dataset.i, id = e.target.dataset.cl; if (id == null) return;
    const st = store.get("cl_" + id) || []; st[i] = e.target.checked; store.set("cl_" + id, st);
    renderChecks(); if (peekKey === "check-" + id) renderPeek();
  });

  // ---------- side panel ----------
  const kpiLink = k => `<button class="linkbtn" data-peek="kpi-${esc(k)}">${esc(k)}</button>`;
  const stageLink = n => `<button class="linkbtn" data-peek="stage-${n}">Stage ${n} · ${esc(S(n).name)}</button>`;
  function view(key) {
    if (key.startsWith("stage-")) {
      const n = Number(key.slice(6)), s = S(n); if (!s) return null;
      const p = phaseOf(n);
      const ho = D.handoffs.filter(h => h[1] === n);
      const dl = D.deliverables.filter(d => d[2] === n);
      return {
        crumb: `${esc(p.name)} › <b>Stage ${n}</b>`,
        body: `<span class="num" style="font-size:12px;color:var(--muted);font-weight:600">STAGE ${n} OF ${total}</span>
          <h2 id="peekTitle">${esc(s.name)}</h2>
          <span class="pill">${roleDot(s.owner)}Owner: ${esc(roleName(s.owner))}</span> <span class="pill">Gate: ${esc(s.gate)}</span>
          <p style="margin:12px 0 0">${esc(s.purpose)}</p>
          <dl class="kv">
            <dt>Entry</dt><dd>${esc(s.entry)}</dd>
            <dt>Exit gate</dt><dd><b>${esc(s.exit)}</b></dd>
            <dt>Records</dt><dd>${esc(s.records)}</dd>
            <dt>Deliverables</dt><dd>${dl.length ? dl.map(d => `<b>${d[0]}</b> ${esc(d[1])}`).join("<br>") : "None"}</dd>
            <dt>KPIs</dt><dd>${s.kpis.length ? s.kpis.map(kpiLink).join("<br>") : "None specific"}</dd>
            ${ho.length ? `<dt>Handoffs</dt><dd>${ho.map(h => `<b>${h[0]}</b> ${esc(h[2])} → ${esc(h[3])}: ${esc(h[4])}`).join("<br>")}</dd>` : ""}
          </dl>
          ${s.plug ? `<div class="note plugnote"><b>Agent Lifecycle SOP:</b> ${esc(s.plug)} <a href="${m.companionUrl}" target="_blank" rel="noopener">Open it</a></div>` : ""}
          <h3>Steps${roleFilter !== "ALL" ? ` <span style="font-weight:400;color:var(--muted);font-size:13px">(highlighting ${esc(roleShort(roleFilter))})</span>` : ""}</h3>
          <ol class="steps">${s.steps.map(([r, , t]) => `
            <li class="${roleFilter === "ALL" ? "" : (r === roleFilter ? "mine" : "other")}"><span class="who">${roleDot(r)}${esc(roleShort(r))}</span><span class="txt">${esc(t)}</span></li>`).join("")}
          </ol>
          ${s.notes ? `<div class="note">${esc(s.notes)}</div>` : ""}`,
        foot: (n > 1 ? `<button class="btn" data-swap="stage-${n - 1}">← Stage ${n - 1}</button>` : "<span></span>") +
              (n < total ? `<button class="btn primary" data-swap="stage-${n + 1}">Stage ${n + 1} →</button>` : "")
      };
    }
    if (key.startsWith("kpi-")) {
      const k = D.kpis.find(x => x[0] === key.slice(4)); if (!k) return null;
      const used = D.stages.filter(s => s.kpis.includes(k[0]));
      return {
        crumb: `KPIs › <b>${esc(k[0])}</b>`,
        body: `<span class="num" style="font-size:12px;color:var(--muted);font-weight:600">KPI</span><h2 id="peekTitle">${esc(k[0])}</h2>
          <dl class="kv"><dt>Formula</dt><dd>${esc(k[1])}</dd><dt>Owner</dt><dd>${esc(k[2])}</dd><dt>Indicative target</dt><dd><b>${esc(k[3])}</b></dd><dt>Review</dt><dd>${esc(k[4])}</dd>
          <dt>Used in</dt><dd>${used.length ? used.map(s => stageLink(s.n)).join("<br>") : "All stages"}</dd></dl>
          <div class="note">Targets are indicative starting points; management sets the real ones after the first launches.</div>`
      };
    }
    if (key.startsWith("check-")) {
      const c = D.checklists.find(x => x.id === key.slice(6)); if (!c) return null;
      return { crumb: `Checklists › <b>${esc(c.title)}</b>`, body: `<span id="peekTitle" class="num" style="font-size:12px;color:var(--muted);font-weight:600">CHECKLIST</span>` + checklistHtml(c, true) };
    }
    if (key.startsWith("term-")) {
      const g = D.glossary.find(x => x[0] === key.slice(5)); if (!g) return null;
      return { crumb: `Definitions › <b>${esc(g[0])}</b>`, body: `<h2 id="peekTitle">${esc(g[0])}</h2><p>${esc(g[1])}</p>` };
    }
    if (key.startsWith("q-")) {
      const a = D.assumptions.find(x => x[0] === key.slice(2)); if (!a) return null;
      return { crumb: `To confirm › <b>${a[0]}</b>`, body: `<span class="num" style="font-size:12px;color:var(--muted);font-weight:600">TO CONFIRM ${a[0]}</span><h2 id="peekTitle">${esc(a[1])}</h2><p>${esc(a[2])}</p>${a[3] ? `<p><b>Recommended:</b> ${esc(a[3])}</p>` : ""}` };
    }
    return null;
  }

  const peek = $("#peek"), scrim = $("#scrim");
  function renderPeek() {
    const v = view(peekKey);
    if (!v) { hidePanel(); return; }
    $("#peekCrumb").innerHTML = v.crumb; $("#peekBody").innerHTML = v.body; $("#peekFoot").innerHTML = v.foot || "";
    $("#peekBack").hidden = pushed < 2; $("#peekBody").scrollTop = 0;
    if (peek.hidden) {
      peek.hidden = false; scrim.hidden = false; document.body.classList.add("locked");
      requestAnimationFrame(() => { peek.classList.add("on"); scrim.classList.add("on"); });
      $("#peekClose").focus();
    }
    markOpen();
  }
  function hidePanel() {
    if (peek.hidden) return;
    peek.classList.remove("on"); scrim.classList.remove("on"); document.body.classList.remove("locked");
    setTimeout(() => { if (!peek.classList.contains("on")) { peek.hidden = true; scrim.hidden = true; } }, 230);
    markOpen();
    if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
  }
  function markOpen() {
    document.querySelectorAll(".open").forEach(el => el.classList.remove("open"));
    if (!peekKey) return;
    document.querySelectorAll(`[data-peek="${CSS.escape(peekKey)}"]`).forEach(el => { if (!peek.contains(el) && !el.closest(".results")) el.classList.add("open"); });
  }
  function openPeek(key, from, replace) {
    if (!view(key)) return;
    if (!peekKey) { opener = from || document.activeElement; pushed = 0; }
    if (replace && pushed) history.replaceState({ al: pushed }, "", hashFor(tab, key));
    else { pushed++; history.pushState({ al: pushed }, "", hashFor(tab, key)); }
    peekKey = key; renderPeek();
  }
  function closePeek(silent) {
    if (!peekKey) return;
    const n = pushed; peekKey = ""; pushed = 0; hidePanel();
    if (silent) { history.replaceState(null, "", hashFor(tab, "")); return; }
    if (n > 0) history.go(-n); else history.replaceState(null, "", hashFor(tab, ""));
  }
  window.addEventListener("popstate", () => {
    const h = parseHash();
    if (h.t !== tab) showTab(h.t);
    if (h.p && view(h.p)) { pushed = (history.state && history.state.al) || 1; peekKey = h.p; renderPeek(); }
    else { peekKey = ""; pushed = 0; hidePanel(); }
  });
  $("#peekClose").addEventListener("click", () => closePeek());
  $("#peekBack").addEventListener("click", () => history.back());
  scrim.addEventListener("click", () => closePeek());
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && peekKey && !$("#results").classList.contains("on")) { e.preventDefault(); closePeek(); }
    if (e.key === "Enter" && e.target.matches("tr[data-peek]")) e.target.click();
  });
  document.addEventListener("click", e => {
    const sw = e.target.closest("[data-swap]"); if (sw) { openPeek(sw.dataset.swap, null, true); return; }
    const b = e.target.closest("[data-peek]"); if (b) { e.preventDefault(); openPeek(b.dataset.peek, b); return; }
    const r = e.target.closest("[data-reset]"); if (r) { store.set("cl_" + r.dataset.reset, []); renderChecks(); if (peekKey === "check-" + r.dataset.reset) renderPeek(); }
  });
  let ty = 0; peek.addEventListener("touchstart", e => { ty = e.touches[0].clientY; }, { passive: true });
  peek.addEventListener("touchend", e => { if (e.changedTouches[0].clientY - ty > 90 && $("#peekBody").scrollTop <= 0 && innerWidth <= 560) closePeek(); }, { passive: true });

  // ---------- search ----------
  const idx = [];
  D.stages.forEach(s => {
    idx.push({ where: "Stage " + s.n, title: s.name, text: [s.purpose, s.entry, s.exit, s.records, s.notes || "", s.plug || ""].join(" "), go: "stage-" + s.n });
    s.steps.forEach(([r, sh, t]) => idx.push({ where: "Stage " + s.n + " · " + roleShort(r), title: sh, text: t, go: "stage-" + s.n }));
  });
  D.handoffs.forEach(h => idx.push({ where: "Handoff " + h[0], title: h[4], text: `${h[2]} to ${h[3]} · ${h[5]}`, go: "stage-" + h[1] }));
  D.deliverables.forEach(d => idx.push({ where: "Deliverable", title: d[0] + " " + d[1], text: "Stage " + d[2] + " · " + d[3], go: "stage-" + d[2] }));
  D.kpis.forEach(k => idx.push({ where: "KPI", title: k[0], text: k[1] + " · target " + k[3], go: "kpi-" + k[0] }));
  D.checklists.forEach(c => c.items.forEach(it => idx.push({ where: "Checklist", title: c.title, text: it, go: "check-" + c.id })));
  D.assumptions.forEach(a => idx.push({ where: "To confirm", title: a[0] + " " + a[1], text: a[2] + " " + (a[3] || ""), go: "q-" + a[0] }));
  D.glossary.forEach(g => idx.push({ where: "Definition", title: g[0], text: g[1], go: "term-" + g[0] }));
  const hl = (s, terms) => { let out = esc(s); terms.forEach(t => { if (t.length > 1) out = out.replace(new RegExp("(" + esc(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig"), "<mark>$1</mark>"); }); return out; };
  function snippet(text, term) {
    const i = text.toLowerCase().indexOf(term); if (i < 0) return text.slice(0, 120);
    const a = Math.max(0, i - 50); return (a ? "…" : "") + text.slice(a, a + 140) + (a + 140 < text.length ? "…" : "");
  }
  const q = $("#q"), res = $("#results"); let sel = 0;
  function paintSel() { res.querySelectorAll("[data-peek]").forEach((b, i) => b.setAttribute("aria-selected", i === sel)); const c = res.querySelectorAll("[data-peek]")[sel]; if (c) c.scrollIntoView({ block: "nearest" }); }
  q.addEventListener("input", () => {
    const v = q.value.trim().toLowerCase(); sel = 0;
    if (v.length < 2) { res.classList.remove("on"); res.innerHTML = ""; return; }
    const terms = v.split(/\s+/);
    const hits = idx.map(x => {
      const hay = (x.title + " " + x.text + " " + x.where).toLowerCase();
      if (!terms.every(t => hay.includes(t))) return null;
      return { x, score: (x.title.toLowerCase().includes(terms[0]) ? 2 : 0) + (x.where.startsWith("Stage") && !x.where.includes("·") ? 1 : 0) };
    }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 25);
    res.innerHTML = hits.length ? hits.map(({ x }) => `<button data-peek="${esc(x.go)}" role="option"><span class="where">${esc(x.where)}</span><br><b>${hl(x.title, terms)}</b><small>${hl(snippet(x.text, terms[0]), terms)}</small></button>`).join("")
      : `<div style="padding:12px 14px;color:var(--muted)">No match for “${esc(q.value)}”.</div>`;
    res.classList.add("on"); paintSel();
  });
  res.addEventListener("click", e => { if (e.target.closest("[data-peek]")) res.classList.remove("on"); }, true);
  document.addEventListener("click", e => { if (!e.target.closest(".search")) res.classList.remove("on"); });
  q.addEventListener("keydown", e => {
    const items = res.querySelectorAll("[data-peek]");
    if (e.key === "Escape") { q.value = ""; res.classList.remove("on"); }
    if (e.key === "ArrowDown" && items.length) { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); paintSel(); }
    if (e.key === "ArrowUp" && items.length) { e.preventDefault(); sel = Math.max(0, sel - 1); paintSel(); }
    if (e.key === "Enter" && items[sel]) { e.preventDefault(); res.classList.remove("on"); openPeek(items[sel].dataset.peek, q); }
  });

  // ---------- start ----------
  renderRoles(); renderMap(); renderLanes(); renderChecks();
  const h = parseHash(); showTab(h.t);
  history.replaceState(null, "", hashFor(tab, ""));
  if (h.p && view(h.p)) openPeek(h.p, null);
})();
