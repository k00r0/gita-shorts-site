// The Map of the Vedas: zoomable chalk map with tap cards, Read / Chants / Videos tabs. No libraries.
(function () {
  const D = window.VMAP, L = document.body.dataset.lang, T = window.T, boards = D[L].boards;
  const cards = [].concat(...boards.map(b => b.cards.map(c => Object.assign(c, { home: b.id }))));
  const byId = Object.fromEntries(cards.map(c => [c.id, c]));
  const boardById = Object.fromEntries(boards.map(b => [b.id, b]));
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const LW = 3840; let LH = 2160, cur = null;             // logical stage size in CSS px

  // ---------- tabs
  function showTab(k) {
    document.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === k));
    document.querySelectorAll(".tab").forEach(s => s.classList.toggle("on", s.id === "tab-" + k));
    if (k === "map") fitIfNew(); else { const sh = document.querySelector("#sheet"); if (sh) sh.hidden = true; }
  }
  document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => { showTab(b.dataset.tab); history.replaceState(null, "", "#" + b.dataset.tab); });

  // ---------- map: pan and zoom
  const vp = $("#viewport"), stage = $("#stage"), img = $("#board");
  let s = 1, x = 0, y = 0, fitted = false;
  const minS = () => Math.min(vp.clientWidth / LW, vp.clientHeight / LH);
  function apply() {
    const m = minS();
    s = Math.max(m * 0.9, Math.min(s, 2.2));
    const w = LW * s, h = LH * s;
    x = w < vp.clientWidth ? (vp.clientWidth - w) / 2 : Math.min(0, Math.max(vp.clientWidth - w, x));
    const pad = $("#sheet") && !$("#sheet").hidden ? vp.clientHeight * 0.6 : 0;   // room to lift a box above the open card
    y = h + pad < vp.clientHeight ? (vp.clientHeight - h) / 2 : Math.min(0, Math.max(vp.clientHeight - h - pad, y));
    stage.style.transform = `translate(${x}px,${y}px) scale(${s})`;
    if (s > minS() * 1.6 && img.dataset.full) { const f = img.dataset.full; img.dataset.full = ""; const n = new Image(); n.onload = () => img.src = f; n.src = f; }
  }
  function zoomAt(f, cx, cy) { const ns = s * f; x = cx - (cx - x) * ns / s; y = cy - (cy - y) * ns / s; s = ns; apply(); }
  function fit() { s = minS(); x = 0; y = 0; apply(); }
  function start() {                                       // phones (portrait): fill the height, start at the top branches
    if (vp.clientWidth / vp.clientHeight > LW / LH * 0.8) return fit();
    s = Math.max(minS(), vp.clientHeight / LH * 1.15); x = vp.clientWidth / 2 - (LW * 0.5) * s; y = 0; apply();
  }
  function fitIfNew() { if (!fitted && vp.clientWidth) { fitted = true; start(); } }
  function focus(rects) {                                 // zoom to a card's boxes
    if (!rects.length) return;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    rects.forEach(r => { x0 = Math.min(x0, r[0]); y0 = Math.min(y0, r[1]); x1 = Math.max(x1, r[0] + r[2]); y1 = Math.max(y1, r[1] + r[3]); });
    const bw = (x1 - x0) / 100 * LW + 700, bh = (y1 - y0) / 100 * LH + 260;
    s = Math.max(minS(), Math.min(vp.clientWidth / bw, vp.clientHeight * 0.42 / bh, 1.6));
    x = vp.clientWidth / 2 - ((x0 + x1) / 200 * LW) * s;
    y = vp.clientHeight * 0.22 - ((y0 + y1) / 200 * LH) * s;
    stage.style.transition = "transform .45s ease"; apply();
    setTimeout(() => stage.style.transition = "", 500);
  }
  const pts = new Map(); let moved = 0, last = null, pinch = null;
  vp.addEventListener("pointerdown", e => { pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; last = [e.clientX, e.clientY]; if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); } });
  vp.addEventListener("pointermove", e => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    const r = vp.getBoundingClientRect();
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) zoomAt(d / pinch, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
      pinch = d; moved += 10;
    } else if (last) {
      const dx = e.clientX - last[0], dy = e.clientY - last[1]; moved += Math.abs(dx) + Math.abs(dy);
      x += dx; y += dy; last = [e.clientX, e.clientY]; apply();
    }
  });
  const up = e => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) last = null; else last = [...pts.values()][0]; };
  vp.addEventListener("pointerup", up); vp.addEventListener("pointercancel", up);
  vp.addEventListener("wheel", e => { e.preventDefault(); const r = vp.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
  $("#zin").onclick = () => zoomAt(1.4, vp.clientWidth / 2, vp.clientHeight / 2);
  $("#zout").onclick = () => zoomAt(1 / 1.4, vp.clientWidth / 2, vp.clientHeight / 2);
  $("#zfit").onclick = fit;
  window.addEventListener("resize", apply);

  // ---------- boards and tap areas
  const spots = $("#spots"), chips = $("#boards");
  function setBoard(id) {
    if (cur && cur.id === id) return;
    cur = boardById[id];
    LH = LW * cur.h / cur.w;
    stage.style.width = LW + "px"; stage.style.height = LH + "px";
    img.src = `../assets/${cur.img}-small.webp`; img.dataset.full = `../assets/${cur.img}.webp`;
    spots.innerHTML = "";
    cur.cards.forEach(c => c.rects.forEach(r => {
      const a = document.createElement("button");
      a.className = "spot"; a.dataset.id = c.id; a.title = c.title;
      Object.assign(a.style, { left: r[0] + "%", top: r[1] + "%", width: r[2] + "%", height: r[3] + "%" });
      a.addEventListener("click", ev => { if (moved > 12) return; ev.stopPropagation(); open(c.id, false); });
      spots.appendChild(a);
    }));
    chips.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.board === id));
    fitted = false; fitIfNew();
  }
  chips.innerHTML = boards.map(b => `<button data-board="${b.id}">${esc(b.title)}</button>`).join("");
  chips.onclick = e => { const b = e.target.closest("button"); if (b) { $("#sheet").hidden = true; setBoard(b.dataset.board); } };

  // ---------- the card sheet
  const yt = c => `https://www.youtube.com/watch?v=${c.video}&t=${c.t}s`;
  function cardHTML(c, full) {
    const pageImg = c.page ? `<img class="pageimg" src="../assets/page-${c.page.toLowerCase()}-${L}.webp" alt="" loading="lazy">` : "";
    const src = c.src.map(s => `<a href="${esc(s[1])}" target="_blank" rel="noopener">${esc(s[0])}</a>`).join(" · ");
    return `<h2>${esc(c.title)}</h2>${pageImg}<p>${esc(c.body)}</p>
      <p class="acts"><a class="watch" href="${yt(c)}" target="_blank" rel="noopener">${esc(T.watch)}</a>
      <a class="wa small" href="https://wa.me/?text=${encodeURIComponent(c.title + " · " + T.sharetxt + " " + location.origin + location.pathname + "#" + c.id)}" target="_blank" rel="noopener">WhatsApp</a>
      ${full && c.rects.length ? `<button class="onmap" data-id="${c.id}">🗺</button>` : ""}
      ${c.board ? `<button class="goboard" data-board="${c.board}">→ ${esc(boardById[c.board].title)}</button>` : ""}</p>
      <p class="src"><b>${esc(T.src)}:</b> ${src}</p>`;
  }
  const sheet = $("#sheet");
  function open(id, zoom) {
    const c = byId[id]; if (!c) return;
    showTab("map"); setBoard(c.home);
    document.querySelectorAll(".spot").forEach(b => b.classList.toggle("lit", b.dataset.id === id));
    $("#sheet-body").innerHTML = cardHTML(c, false);
    sheet.hidden = false;
    if (zoom) { fitIfNew(); focus(c.rects.slice(0, 1)); }   // the card's main box, with its neighbours around it
    history.replaceState(null, "", "#" + id);
  }
  sheet.addEventListener("click", e => { const b = e.target.closest(".goboard"); if (b) { sheet.hidden = true; setBoard(b.dataset.board); } });
  sheet.querySelector(".close").onclick = () => { sheet.hidden = true; document.querySelectorAll(".spot.lit").forEach(b => b.classList.remove("lit")); };

  // ---------- Read tab
  $("#read").innerHTML = boards.map(b => `<h2 class="bhead">${esc(b.title)}</h2>` +
    b.cards.map(c => `<article id="r-${c.id}">${cardHTML(c, true)}</article>`).join("")).join("");
  $("#read").addEventListener("click", e => {
    const b = e.target.closest(".onmap"); if (b) open(b.dataset.id, true);
    const g = e.target.closest(".goboard"); if (g) { showTab("map"); setBoard(g.dataset.board); }
  });

  // ---------- Chants tab
  const ul = $("#chants");
  function chants(q) {
    q = (q || "").toLowerCase();
    ul.innerHTML = D.chants.filter(r => !q || (r[0] + r[1]).toLowerCase().includes(q)).map(r =>
      `<li data-id="${r[2]}"><b>${esc(L === "te" ? r[0] : r[1])}</b><span>${esc(T.from_)}: ${esc(L === "te" ? r[3] : r[4])}</span></li>`).join("");
  }
  chants(""); $("#q").oninput = e => chants(e.target.value);
  ul.onclick = e => { const li = e.target.closest("li"); if (li) open(li.dataset.id, true); };

  // ---------- Videos tab
  $("#videos").innerHTML = D.videos.map(v => `<a class="vid" href="https://www.youtube.com/watch?v=${v.id}" target="_blank" rel="noopener">
    <img src="https://i.ytimg.com/vi/${v.id}/hqdefault.jpg" alt="" loading="lazy"><span>${esc(v[L])}</span></a>`).join("");

  // ---------- share the page
  $("#wa").href = "https://wa.me/?text=" + encodeURIComponent(T.sharetxt + " " + location.origin + location.pathname);

  // ---------- start (and links like #upanishad, #chants)
  function route() {
    const h = location.hash.slice(1);
    if (["read", "chants", "videos"].includes(h)) { setBoard("main"); showTab(h); }
    else if (boardById[h]) { showTab("map"); setBoard(h); }
    else { showTab("map"); setBoard(byId[h] ? byId[h].home : "main"); requestAnimationFrame(() => { fitIfNew(); if (byId[h]) open(h, true); }); }
  }
  window.addEventListener("hashchange", route); route();
  img.addEventListener("load", () => { if (!fitted) fitIfNew(); });
})();
