(function () {
  const D = window.LC;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem("lc_" + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem("lc_" + k, JSON.stringify(v)); } catch (e) {} }
  };
  const roleName = k => (D.roles[k] || { name: k }).name;
  const roleDot = k => `<span class="dot" style="background:${(D.roles[k] || {}).color || "#888"}"></span>`;
  const phaseOf = n => D.phases.find(p => p.stages.includes(n));

  let tab = "map";
  let peekKey = "";          // what the side panel shows, e.g. "stage-5", "kpi-Coaching SLA", "tpl-T09"
  let pushed = 0;            // how many history entries the panel added, so Close returns exactly where you were
  let opener = null;         // the element that opened the panel gets the focus back
  let roleFilter = store.get("role") || "ALL";

  // ---------- header / footer ----------
  const m = D.meta;
  $("#byline").textContent = `${m.code} · v${m.version} · by ${m.author}, ${m.authorRole}`;
  $("#foot").innerHTML = `<b>${esc(m.title)}</b> (${esc(m.code)}), version ${esc(m.version)}, updated ${esc(m.updated)}.<br>Author and process owner: <b>${esc(m.author)}, ${esc(m.authorRole)}</b>. Requested by the ${esc(m.requestedBy)}. Applies to: ${esc(m.scope)}.`;

  // ---------- address bar: "#tab" or "#tab/panel" ----------
  const TABS = [["map", "Lifecycle map"], ["raci", "Who owns what"], ["pack", "Account Pack"], ["access", "Access & status"], ["kpis", "KPIs"], ["templates", "Templates"], ["checks", "Checklists"], ["glossary", "Definitions"]];
  const hashFor = (t, p) => "#" + t + (p ? "/" + encodeURIComponent(p) : "");
  function parseHash() {
    let h = decodeURIComponent(location.hash.slice(1));
    // older links: #stage-6, #tab-kpis, #kpi-Name
    if (/^stage-\d+$/.test(h)) return { t: store.get("tab") || "map", p: h };
    if (h.startsWith("tab-")) return { t: h.slice(4), p: "" };
    if (h.startsWith("kpi-")) return { t: store.get("tab") || "map", p: h };
    const i = h.indexOf("/");
    const t = i < 0 ? h : h.slice(0, i), p = i < 0 ? "" : h.slice(i + 1);
    return { t: TABS.some(x => x[0] === t) ? t : (store.get("tab") || "map"), p };
  }

  // ---------- tabs ----------
  $("#tabs").innerHTML = TABS.map(([id, t]) => `<button data-go="${id}">${t}</button>`).join("");
  function showTab(id) {
    tab = id;
    document.querySelectorAll("section[data-tab]").forEach(s => s.classList.toggle("hidden", s.dataset.tab !== id));
    document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.go === id));
    store.set("tab", id);
  }
  $("#tabs").addEventListener("click", e => {
    const b = e.target.closest("button[data-go]"); if (!b) return;
    closePeek(true);
    showTab(b.dataset.go);
    history.replaceState(null, "", hashFor(tab, ""));
    window.scrollTo({ top: 0 });
  });

  // ---------- role filter ----------
  function renderRoles() {
    const keys = ["ALL", "HR", "LD", "QA", "OPS", "WFM", "IT"];
    $("#roles").innerHTML = `<span class="lbl">Show my part:</span>` + keys.map(k =>
      `<button class="chip ${roleFilter === k ? "on" : ""}" data-role="${k}" aria-pressed="${roleFilter === k}">${k === "ALL" ? "Everyone" : roleDot(k) + esc(roleName(k))}</button>`).join("");
  }
  $("#roles").addEventListener("click", e => {
    const b = e.target.closest("[data-role]"); if (!b) return;
    roleFilter = b.dataset.role; store.set("role", roleFilter);
    renderRoles(); renderMap(); if (peekKey) renderPeek();
  });

  // ---------- map ----------
  function stageHasRole(s, r) { return r === "ALL" || s.owner === r || s.steps.some(x => x[0] === r); }
  function renderMap() {
    const openN = peekKey.startsWith("stage-") ? Number(peekKey.slice(6)) : -1;
    $("#phases").innerHTML = D.phases.map(p => `
      <div class="phase"><h4>${esc(p.name)}</h4><div class="grid">
      ${p.stages.map(n => { const s = D.stages[n]; return `
        <button class="stage ${s.key ? "key" : ""} ${n === openN ? "open" : ""} ${stageHasRole(s, roleFilter) ? "" : "dim"}" data-peek="stage-${n}" aria-label="Stage ${n}: ${esc(s.name)}">
          <span class="num">STAGE ${n}</span>
          <span class="nm">${esc(s.short)}</span>
          <span class="meta">${roleDot(s.owner)}Owner: ${esc(roleName(s.owner))}</span><br>
          <span class="gate">Gate: ${esc(s.gate)}</span>
        </button>`; }).join("")}
      </div></div>`).join("");
  }
  $("#princ").innerHTML = D.principles.map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join("");

  // ---------- tables (rows open the panel; the tab stays where it is) ----------
  const row = (cells, attrs = "") => `<tr ${attrs}>${cells.join("")}</tr>`;
  $("#raciT").innerHTML = `<thead>${row(["<th>#</th>", "<th>Stage</th>", ...D.raciCols.map(c => `<th>${c}</th>`)])}</thead><tbody>` +
    D.stages.map((s, i) => row([`<td>${s.n}</td>`, `<td>${esc(s.name)}</td>`, ...D.raci[i].map(v => `<td class="c ${v.startsWith("A") ? "A" : ""}">${v}</td>`)], `class="link" tabindex="0" data-peek="stage-${s.n}"`)).join("") + "</tbody>";
  $("#packT").innerHTML = `<thead>${row(["<th>Item</th>", "<th>Name</th>", "<th>What it contains</th>", "<th>Prepared by</th>", "<th>Signed off by</th>"])}</thead><tbody>` +
    D.pack.map(p => row(p.map((c, i) => `<td>${i === 1 ? "<b>" + esc(c) + "</b>" : esc(c)}</td>`), `id="pack-${p[0]}"`)).join("") + "</tbody>";
  $("#accessT").innerHTML = `<thead>${row(["<th>Step</th>", "<th>Sent by</th>", "<th>To</th>", "<th>When</th>", "<th>Ready by</th>"])}</thead><tbody>` +
    D.access.map(a => row(a.map((c, i) => `<td>${i === 0 ? "<b>" + esc(c) + "</b>" : esc(c)}</td>`))).join("") + "</tbody>";
  $("#kpiT").innerHTML = `<thead>${row(["<th>KPI</th>", "<th>Formula</th>", "<th>Owner</th>", "<th>Indicative target</th>", "<th>Review</th>"])}</thead><tbody>` +
    D.kpis.map(k => row(k.map((c, i) => `<td>${i === 0 ? "<b>" + esc(c) + "</b>" : esc(c)}</td>`), `class="link" tabindex="0" data-peek="kpi-${esc(k[0])}"`)).join("") + "</tbody>";
  $("#tplT").innerHTML = `<thead>${row(["<th>Code</th>", "<th>Template</th>", "<th>Stage</th>", "<th>Owner</th>"])}</thead><tbody>` +
    D.templates.map(t => row([`<td><b>${t[0]}</b></td>`, `<td>${esc(t[1])}</td>`, `<td>${t[2]} · ${esc(D.stages[t[2]].short)}</td>`, `<td>${esc(t[3])}</td>`], `class="link" tabindex="0" data-peek="tpl-${t[0]}"`)).join("") + "</tbody>";
  $("#gloT").innerHTML = `<thead>${row(["<th>Term</th>", "<th>Meaning</th>"])}</thead><tbody>` +
    D.glossary.map(g => row([`<td><b>${esc(g[0])}</b></td>`, `<td>${esc(g[1])}</td>`])).join("") + "</tbody>";
  $("#srcs").innerHTML = D.sources.map(([t, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${esc(t)}</a></li>`).join("");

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

  // ---------- the side panel ----------
  const kpiLink = k => `<button class="linkbtn" data-peek="kpi-${esc(k)}">${esc(k)}</button>`;
  const tplLink = c => { const x = D.templates.find(y => y[0] === c); return `<button class="linkbtn" data-peek="tpl-${c}">${c}${x ? " " + esc(x[1]) : ""}</button>`; };
  const stageLink = n => `<button class="linkbtn" data-peek="stage-${n}">Stage ${n} · ${esc(D.stages[n].name)}</button>`;

  function view(key) {
    if (key.startsWith("stage-")) {
      const n = Number(key.slice(6)), s = D.stages[n]; if (!s) return null;
      const p = phaseOf(n);
      return {
        crumb: `${esc(p.name)} › <b>Stage ${n}</b>`,
        body: `<span class="num" style="font-size:12px;color:var(--muted);font-weight:600">STAGE ${n} OF 10</span>
          <h2 id="peekTitle">${esc(s.name)}</h2>
          <span class="pill">${roleDot(s.owner)}Owner: ${esc(roleName(s.owner))}</span>
          ${s.key ? ` <span class="pill" style="border-color:var(--key);color:var(--key)">Hard gate: no customer alone before this</span>` : ""}
          <p style="margin:12px 0 0">${esc(s.purpose)}</p>
          <dl class="kv">
            <dt>Entry</dt><dd>${esc(s.entry)}</dd>
            <dt>Exit gate</dt><dd><b>${esc(s.exit)}</b></dd>
            <dt>Records</dt><dd>${esc(s.records)}</dd>
            <dt>KPIs</dt><dd>${s.kpis.length ? s.kpis.map(kpiLink).join("<br>") : "None specific"}</dd>
            <dt>Templates</dt><dd>${s.templates.length ? s.templates.map(tplLink).join("<br>") : "None"}</dd>
          </dl>
          <h3>Steps${roleFilter !== "ALL" ? ` <span style="font-weight:400;color:var(--muted);font-size:13px">(highlighting ${esc(roleName(roleFilter))})</span>` : ""}</h3>
          <ol class="steps">${s.steps.map(([r, t]) => `
            <li class="${roleFilter === "ALL" ? "" : (r === roleFilter ? "mine" : "other")}"><span class="who">${roleDot(r)}${esc(roleName(r))}</span><span class="txt">${esc(t)}</span></li>`).join("")}
          </ol>
          ${s.notes ? `<div class="note">${esc(s.notes)}</div>` : ""}`,
        foot: (n > 0 ? `<button class="btn" data-swap="stage-${n - 1}">← Stage ${n - 1}</button>` : "<span></span>") +
              (n < D.stages.length - 1 ? `<button class="btn primary" data-swap="stage-${n + 1}">Stage ${n + 1} →</button>` : "")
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
          <div class="note">Targets are indicative starting points; each account sets its own after two batches.</div>`
      };
    }
    if (key.startsWith("tpl-")) {
      const t = D.templates.find(x => x[0] === key.slice(4)); if (!t) return null;
      return {
        crumb: `Templates › <b>${t[0]}</b>`,
        body: `<span class="num" style="font-size:12px;color:var(--muted);font-weight:600">TEMPLATE ${t[0]}</span><h2 id="peekTitle">${esc(t[1])}</h2>
          <dl class="kv"><dt>Owner</dt><dd>${esc(t[3])}</dd><dt>Used in</dt><dd>${stageLink(t[2])}</dd></dl>`
      };
    }
    if (key.startsWith("pack-")) {
      const p = D.pack.find(x => x[0] === key.slice(5)); if (!p) return null;
      return {
        crumb: `Account Pack › <b>${p[0]}</b>`,
        body: `<span class="num" style="font-size:12px;color:var(--muted);font-weight:600">ACCOUNT PACK ${p[0]}</span><h2 id="peekTitle">${esc(p[1])}</h2>
          <dl class="kv"><dt>Contains</dt><dd>${esc(p[2])}</dd><dt>Prepared by</dt><dd>${esc(p[3])}</dd><dt>Signed off by</dt><dd>${esc(p[4])}</dd><dt>Used in</dt><dd>${stageLink(0)}</dd></dl>`
      };
    }
    if (key.startsWith("term-")) {
      const g = D.glossary.find(x => x[0] === key.slice(5)); if (!g) return null;
      return { crumb: `Definitions › <b>${esc(g[0])}</b>`, body: `<span class="num" style="font-size:12px;color:var(--muted);font-weight:600">DEFINITION</span><h2 id="peekTitle">${esc(g[0])}</h2><p>${esc(g[1])}</p>` };
    }
    if (key.startsWith("check-")) {
      const c = D.checklists.find(x => x.id === key.slice(6)); if (!c) return null;
      return { crumb: `Checklists › <b>${esc(c.title)}</b>`, body: `<span id="peekTitle" class="num" style="font-size:12px;color:var(--muted);font-weight:600">CHECKLIST</span>` + checklistHtml(c, true) };
    }
    if (key === "access") {
      return { crumb: `<b>Access & status</b>`, body: `<span class="num" style="font-size:12px;color:var(--muted);font-weight:600">ACCESS</span><h2 id="peekTitle">System access and reporting status</h2><div class="tablewrap">${$("#accessT").outerHTML.replace('id="accessT"', "")}</div>` };
    }
    return null;
  }

  const peek = $("#peek"), scrim = $("#scrim");
  function renderPeek() {
    const v = view(peekKey);
    if (!v) { hidePanel(); return; }
    $("#peekCrumb").innerHTML = v.crumb;
    $("#peekBody").innerHTML = v.body;
    $("#peekFoot").innerHTML = v.foot || "";
    $("#peekBack").hidden = pushed < 2;
    $("#peekBody").scrollTop = 0;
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
    if (!peekKey || peek.hidden && !peekKey) return;
    document.querySelectorAll(`[data-peek="${CSS.escape(peekKey)}"]`).forEach(el => { if (!peek.contains(el)) el.classList.add("open"); });
  }
  // open (adds a step to the browser history, so Back works) or swap (prev/next: replaces the step)
  function openPeek(key, from, replace) {
    if (!view(key)) return;
    if (!peekKey) { opener = from || document.activeElement; pushed = 0; }
    if (replace && pushed) history.replaceState({ lc: pushed }, "", hashFor(tab, key));
    else { pushed++; history.pushState({ lc: pushed }, "", hashFor(tab, key)); }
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
    if (h.p && view(h.p)) { pushed = (history.state && history.state.lc) || 1; peekKey = h.p; renderPeek(); }
    else { peekKey = ""; pushed = 0; hidePanel(); }
  });
  $("#peekClose").addEventListener("click", () => closePeek());
  $("#peekBack").addEventListener("click", () => history.back());
  scrim.addEventListener("click", () => closePeek());
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && peekKey && !$("#results").classList.contains("on")) { e.preventDefault(); closePeek(); }
    if (e.key === "Enter" && e.target.matches("tr[data-peek]")) e.target.click();
    if (peekKey && e.key === "Tab") { // keep the keyboard inside the panel while it is open
      const f = Array.from(peek.querySelectorAll("button,a,input,[tabindex]")).filter(x => !x.hidden && x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  document.addEventListener("click", e => {
    const sw = e.target.closest("[data-swap]"); if (sw) { openPeek(sw.dataset.swap, null, true); return; }
    const b = e.target.closest("[data-peek]"); if (b) { e.preventDefault(); openPeek(b.dataset.peek, b); return; }
    const r = e.target.closest("[data-reset]"); if (r) { store.set("cl_" + r.dataset.reset, []); renderChecks(); if (peekKey === "check-" + r.dataset.reset) renderPeek(); }
  });
  // swipe down to close on phones
  let ty = 0; peek.addEventListener("touchstart", e => { ty = e.touches[0].clientY; }, { passive: true });
  peek.addEventListener("touchend", e => { if (e.changedTouches[0].clientY - ty > 90 && $("#peekBody").scrollTop <= 0 && innerWidth <= 560) closePeek(); }, { passive: true });

  // ---------- search: results open in the panel, you stay where you are ----------
  const idx = [];
  D.stages.forEach(s => {
    idx.push({ where: "Stage " + s.n, title: s.name, text: [s.purpose, s.entry, s.exit, s.records, s.notes || ""].join(" "), go: "stage-" + s.n });
    s.steps.forEach(([r, t]) => idx.push({ where: "Stage " + s.n + " · " + roleName(r), title: s.short + " step", text: t, go: "stage-" + s.n }));
  });
  D.pack.forEach(p => idx.push({ where: "Account Pack", title: p[0] + " " + p[1], text: p[2] + " " + p[3], go: "pack-" + p[0] }));
  D.access.forEach(a => idx.push({ where: "Access", title: a[0], text: a.slice(1).join(" · "), go: "access" }));
  D.kpis.forEach(k => idx.push({ where: "KPI", title: k[0], text: k[1] + " · target " + k[3], go: "kpi-" + k[0] }));
  D.templates.forEach(t => idx.push({ where: "Template", title: t[0] + " " + t[1], text: "Stage " + t[2] + " · " + t[3], go: "tpl-" + t[0] }));
  D.checklists.forEach(c => c.items.forEach(it => idx.push({ where: "Checklist", title: c.title, text: it, go: "check-" + c.id })));
  D.glossary.forEach(g => idx.push({ where: "Definition", title: g[0], text: g[1], go: "term-" + g[0] }));

  const hl = (s, terms) => { let out = esc(s); terms.forEach(t => { if (t.length > 1) out = out.replace(new RegExp("(" + esc(t).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig"), "<mark>$1</mark>"); }); return out; };
  function snippet(text, term) {
    const i = text.toLowerCase().indexOf(term); if (i < 0) return text.slice(0, 120);
    const a = Math.max(0, i - 50); return (a ? "…" : "") + text.slice(a, a + 140) + (a + 140 < text.length ? "…" : "");
  }
  const q = $("#q"), res = $("#results");
  let sel = 0;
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
  q.addEventListener("focus", () => { if (res.innerHTML && q.value.trim().length > 1) res.classList.add("on"); });
  q.addEventListener("keydown", e => {
    const items = res.querySelectorAll("[data-peek]");
    if (e.key === "Escape") { q.value = ""; res.classList.remove("on"); }
    if (e.key === "ArrowDown" && items.length) { e.preventDefault(); sel = Math.min(items.length - 1, sel + 1); paintSel(); }
    if (e.key === "ArrowUp" && items.length) { e.preventDefault(); sel = Math.max(0, sel - 1); paintSel(); }
    if (e.key === "Enter" && items[sel]) { e.preventDefault(); res.classList.remove("on"); openPeek(items[sel].dataset.peek, q); }
  });
  document.addEventListener("keydown", e => { if (e.key === "/" && document.activeElement !== q && !e.target.matches("input,textarea")) { e.preventDefault(); q.focus(); q.select(); } });

  // ---------- start ----------
  renderRoles(); renderMap(); renderChecks();
  const h = parseHash();
  showTab(h.t);
  history.replaceState(null, "", hashFor(tab, ""));
  if (h.p && view(h.p)) openPeek(h.p, null);
})();
