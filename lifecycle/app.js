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

  let current = 0;
  let roleFilter = store.get("role") || "ALL";

  // ---------- header / footer ----------
  const m = D.meta;
  $("#byline").textContent = `${m.code} · v${m.version} · by ${m.author}, ${m.authorRole}`;
  $("#foot").innerHTML = `<b>${esc(m.title)}</b> (${esc(m.code)}), version ${esc(m.version)}, updated ${esc(m.updated)}.<br>Author and process owner: <b>${esc(m.author)}, ${esc(m.authorRole)}</b>. Requested by the ${esc(m.requestedBy)}. Applies to: ${esc(m.scope)}.`;

  // ---------- tabs ----------
  const TABS = [["map", "Lifecycle map"], ["raci", "Who owns what"], ["pack", "Account Pack"], ["access", "Access & status"], ["kpis", "KPIs"], ["templates", "Templates"], ["checks", "Checklists"], ["glossary", "Definitions"]];
  $("#tabs").innerHTML = TABS.map(([id, t]) => `<button data-go="${id}">${t}</button>`).join("");
  function showTab(id) {
    document.querySelectorAll("section[data-tab]").forEach(s => s.classList.toggle("hidden", s.dataset.tab !== id));
    document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.go === id));
    store.set("tab", id);
  }
  $("#tabs").addEventListener("click", e => {
    const b = e.target.closest("button[data-go]"); if (!b) return;
    location.hash = "tab-" + b.dataset.go;
  });

  // ---------- role filter ----------
  function renderRoles() {
    const keys = ["ALL", "HR", "LD", "QA", "OPS", "WFM", "IT"];
    $("#roles").innerHTML = `<span class="lbl">Show my part:</span>` + keys.map(k =>
      `<button class="chip ${roleFilter === k ? "on" : ""}" data-role="${k}">${k === "ALL" ? "Everyone" : roleDot(k) + esc(roleName(k))}</button>`).join("");
  }
  $("#roles").addEventListener("click", e => {
    const b = e.target.closest("[data-role]"); if (!b) return;
    roleFilter = b.dataset.role; store.set("role", roleFilter);
    renderRoles(); renderMap(); renderDetail();
  });

  // ---------- map ----------
  function stageHasRole(s, r) { return r === "ALL" || s.owner === r || s.steps.some(x => x[0] === r); }
  function renderMap() {
    $("#phases").innerHTML = D.phases.map(p => `
      <div class="phase"><h4>${esc(p.name)}</h4><div class="grid">
      ${p.stages.map(n => { const s = D.stages[n]; return `
        <button class="stage ${s.key ? "key" : ""} ${n === current ? "sel" : ""} ${stageHasRole(s, roleFilter) ? "" : "dim"}" data-stage="${n}" aria-label="Stage ${n}: ${esc(s.name)}">
          <span class="num">STAGE ${n}</span>
          <span class="nm">${esc(s.short)}</span>
          <span class="meta">${roleDot(s.owner)}Owner: ${esc(roleName(s.owner))}</span><br>
          <span class="gate">Gate: ${esc(s.gate)}</span>
        </button>`; }).join("")}
      </div></div>`).join("");
  }
  $("#phases").addEventListener("click", e => {
    const b = e.target.closest("[data-stage]"); if (!b) return;
    location.hash = "stage-" + b.dataset.stage;
  });

  function renderDetail() {
    const s = D.stages[current];
    const kp = s.kpis.length ? s.kpis.map(k => `<a href="#kpi-${encodeURIComponent(k)}">${esc(k)}</a>`).join(", ") : "None specific";
    const tp = s.templates.map(t => { const x = D.templates.find(y => y[0] === t); return x ? `${t} ${esc(x[1])}` : t; }).join("<br>");
    const prev = current > 0 ? `<button class="btn" data-nav="${current - 1}">← Stage ${current - 1}</button>` : "";
    const next = current < D.stages.length - 1 ? `<button class="btn primary" data-nav="${current + 1}">Stage ${current + 1} →</button>` : "";
    $("#detail").innerHTML = `
      <div class="hd">
        <div><span class="num" style="font-size:12px;color:var(--muted);font-weight:600">STAGE ${s.n}</span>
        <h2>${esc(s.name)}</h2>
        <span class="pill">${roleDot(s.owner)}Owner: ${esc(roleName(s.owner))}</span>
        ${s.key ? ` <span class="pill" style="border-color:var(--key);color:var(--key)">Hard gate: no customer alone before this</span>` : ""}</div>
        <div class="btns">${prev}${next}</div>
      </div>
      <p style="margin:12px 0 0">${esc(s.purpose)}</p>
      <dl class="kv">
        <dt>Entry</dt><dd>${esc(s.entry)}</dd>
        <dt>Exit gate</dt><dd><b>${esc(s.exit)}</b></dd>
        <dt>Records</dt><dd>${esc(s.records)}</dd>
        <dt>KPIs</dt><dd>${kp}</dd>
        <dt>Templates</dt><dd>${tp || "None"}</dd>
      </dl>
      <h3>Steps${roleFilter !== "ALL" ? ` <span style="font-weight:400;color:var(--muted);font-size:13px">(highlighting ${esc(roleName(roleFilter))})</span>` : ""}</h3>
      <ol class="steps">${s.steps.map(([r, t]) => `
        <li class="${roleFilter === "ALL" ? "" : (r === roleFilter ? "mine" : "other")}"><span class="who">${roleDot(r)}${esc(roleName(r))}</span><span class="txt">${esc(t)}</span></li>`).join("")}
      </ol>
      ${s.notes ? `<div class="note">${esc(s.notes)}</div>` : ""}`;
  }
  $("#detail").addEventListener("click", e => {
    const b = e.target.closest("[data-nav]"); if (!b) return;
    location.hash = "stage-" + b.dataset.nav;
  });

  $("#princ").innerHTML = D.principles.map(([a, b]) => `<div><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join("");

  // ---------- tables ----------
  const row = (cells, attrs = "") => `<tr ${attrs}>${cells.join("")}</tr>`;
  $("#raciT").innerHTML = `<thead>${row(["<th>#</th>", "<th>Stage</th>", ...D.raciCols.map(c => `<th>${c}</th>`)])}</thead><tbody>` +
    D.stages.map((s, i) => row([`<td>${s.n}</td>`, `<td>${esc(s.name)}</td>`, ...D.raci[i].map(v => `<td class="c ${v.startsWith("A") ? "A" : ""}">${v}</td>`)], `class="link" data-open="${s.n}"`)).join("") + "</tbody>";
  $("#packT").innerHTML = `<thead>${row(["<th>Item</th>", "<th>Name</th>", "<th>What it contains</th>", "<th>Prepared by</th>", "<th>Signed off by</th>"])}</thead><tbody>` +
    D.pack.map(p => row(p.map((c, i) => `<td>${i === 1 ? "<b>" + esc(c) + "</b>" : esc(c)}</td>`), `id="pack-${p[0]}"`)).join("") + "</tbody>";
  $("#accessT").innerHTML = `<thead>${row(["<th>Step</th>", "<th>Sent by</th>", "<th>To</th>", "<th>When</th>", "<th>Ready by</th>"])}</thead><tbody>` +
    D.access.map(a => row(a.map((c, i) => `<td>${i === 0 ? "<b>" + esc(c) + "</b>" : esc(c)}</td>`))).join("") + "</tbody>";
  $("#kpiT").innerHTML = `<thead>${row(["<th>KPI</th>", "<th>Formula</th>", "<th>Owner</th>", "<th>Indicative target</th>", "<th>Review</th>"])}</thead><tbody>` +
    D.kpis.map(k => row(k.map((c, i) => `<td>${i === 0 ? "<b>" + esc(c) + "</b>" : esc(c)}</td>`), `id="kpi-${encodeURIComponent(k[0])}"`)).join("") + "</tbody>";
  $("#tplT").innerHTML = `<thead>${row(["<th>Code</th>", "<th>Template</th>", "<th>Stage</th>", "<th>Owner</th>"])}</thead><tbody>` +
    D.templates.map(t => row([`<td><b>${t[0]}</b></td>`, `<td>${esc(t[1])}</td>`, `<td>${t[2]} · ${esc(D.stages[t[2]].short)}</td>`, `<td>${esc(t[3])}</td>`], `class="link" data-open="${t[2]}" id="tpl-${t[0]}"`)).join("") + "</tbody>";
  $("#gloT").innerHTML = `<thead>${row(["<th>Term</th>", "<th>Meaning</th>"])}</thead><tbody>` +
    D.glossary.map(g => row([`<td><b>${esc(g[0])}</b></td>`, `<td>${esc(g[1])}</td>`], `id="glo-${encodeURIComponent(g[0])}"`)).join("") + "</tbody>";
  $("#srcs").innerHTML = D.sources.map(([t, u]) => `<li><a href="${u}" target="_blank" rel="noopener">${esc(t)}</a></li>`).join("");
  document.addEventListener("click", e => {
    const tr = e.target.closest("tr[data-open]"); if (!tr) return;
    location.hash = "stage-" + tr.dataset.open;
  });

  // ---------- checklists ----------
  function renderChecks() {
    $("#checks").innerHTML = D.checklists.map(c => {
      const st = store.get("cl_" + c.id) || [];
      return `<div class="card cl" id="check-${c.id}"><div class="hd" style="display:flex;justify-content:space-between;gap:8px;align-items:center">
        <h2 style="font-size:16px">${esc(c.title)}</h2><button class="btn" data-reset="${c.id}">Reset</button></div>
        <div style="font-size:12.5px;color:var(--muted);margin-bottom:6px">Owner: ${esc(c.owner)} · ${st.filter(Boolean).length}/${c.items.length} done</div>
        ${c.items.map((it, i) => `<label class="${st[i] ? "done" : ""}"><input type="checkbox" data-cl="${c.id}" data-i="${i}" ${st[i] ? "checked" : ""}><span>${esc(it)}</span></label>`).join("")}
      </div>`;
    }).join("");
  }
  $("#checks").addEventListener("change", e => {
    const i = e.target.dataset.i, id = e.target.dataset.cl; if (id == null) return;
    const st = store.get("cl_" + id) || []; st[i] = e.target.checked; store.set("cl_" + id, st); renderChecks();
  });
  $("#checks").addEventListener("click", e => {
    const b = e.target.closest("[data-reset]"); if (!b) return;
    store.set("cl_" + b.dataset.reset, []); renderChecks();
  });

  // ---------- search ----------
  const idx = [];
  D.stages.forEach(s => {
    idx.push({ where: "Stage " + s.n, title: s.name, text: [s.purpose, s.entry, s.exit, s.records, s.notes || ""].join(" "), go: "stage-" + s.n });
    s.steps.forEach(([r, t]) => idx.push({ where: "Stage " + s.n + " · " + roleName(r), title: s.short + " step", text: t, go: "stage-" + s.n }));
  });
  D.pack.forEach(p => idx.push({ where: "Account Pack", title: p[0] + " " + p[1], text: p[2] + " " + p[3], go: "tab-pack" }));
  D.access.forEach(a => idx.push({ where: "Access", title: a[0], text: a.slice(1).join(" · "), go: "tab-access" }));
  D.kpis.forEach(k => idx.push({ where: "KPI", title: k[0], text: k[1] + " · target " + k[3], go: "kpi-" + encodeURIComponent(k[0]) }));
  D.templates.forEach(t => idx.push({ where: "Template", title: t[0] + " " + t[1], text: "Stage " + t[2] + " · " + t[3], go: "stage-" + t[2] }));
  D.checklists.forEach(c => c.items.forEach(it => idx.push({ where: "Checklist", title: c.title, text: it, go: "tab-checks" })));
  D.glossary.forEach(g => idx.push({ where: "Definition", title: g[0], text: g[1], go: "tab-glossary" }));

  const hl = (s, terms) => { let out = esc(s); terms.forEach(t => { if (t.length > 1) out = out.replace(new RegExp("(" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig"), "<mark>$1</mark>"); }); return out; };
  function snippet(text, term) {
    const i = text.toLowerCase().indexOf(term); if (i < 0) return text.slice(0, 120);
    const a = Math.max(0, i - 50); return (a ? "…" : "") + text.slice(a, a + 140) + (a + 140 < text.length ? "…" : "");
  }
  const q = $("#q"), res = $("#results");
  q.addEventListener("input", () => {
    const v = q.value.trim().toLowerCase();
    if (v.length < 2) { res.classList.remove("on"); res.innerHTML = ""; return; }
    const terms = v.split(/\s+/);
    const hits = idx.map(x => {
      const hay = (x.title + " " + x.text + " " + x.where).toLowerCase();
      if (!terms.every(t => hay.includes(t))) return null;
      return { x, score: (x.title.toLowerCase().includes(terms[0]) ? 2 : 0) + (x.where.startsWith("Stage") && !x.where.includes("·") ? 1 : 0) };
    }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 25);
    res.innerHTML = hits.length ? hits.map(({ x }) => `<button data-go-hash="${x.go}"><span class="where">${esc(x.where)}</span><br><b>${hl(x.title, terms)}</b><small>${hl(snippet(x.text, terms[0]), terms)}</small></button>`).join("")
      : `<div style="padding:12px 14px;color:var(--muted)">No match for “${esc(q.value)}”.</div>`;
    res.classList.add("on");
  });
  res.addEventListener("click", e => {
    const b = e.target.closest("[data-go-hash]"); if (!b) return;
    res.classList.remove("on"); location.hash = b.dataset.goHash;
    if (location.hash === "#" + b.dataset.goHash) route();
  });
  document.addEventListener("click", e => { if (!e.target.closest(".search")) res.classList.remove("on"); });
  q.addEventListener("keydown", e => { if (e.key === "Escape") { q.value = ""; res.classList.remove("on"); } if (e.key === "Enter") { const f = res.querySelector("[data-go-hash]"); if (f) f.click(); } });
  document.addEventListener("keydown", e => { if (e.key === "/" && document.activeElement !== q) { e.preventDefault(); q.focus(); } });

  // ---------- routing ----------
  function flash(el) { if (!el) return; el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash"); }
  function route() {
    const h = decodeURIComponent(location.hash.slice(1));
    if (h.startsWith("stage-")) {
      const n = Math.max(0, Math.min(D.stages.length - 1, parseInt(h.slice(6), 10) || 0));
      current = n; showTab("map"); renderMap(); renderDetail();
      $("#detail").scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    if (h.startsWith("kpi-")) { showTab("kpis"); flash(document.getElementById("kpi-" + encodeURIComponent(h.slice(4)))); return; }
    if (h.startsWith("tab-")) { const id = h.slice(4); if (TABS.some(t => t[0] === id)) { showTab(id); window.scrollTo({ top: 0 }); return; } }
    showTab(store.get("tab") || "map");
  }
  window.addEventListener("hashchange", route);

  renderRoles(); renderMap(); renderDetail(); renderChecks(); route();
})();
