"use strict";
/* Interactive spherical network. Depends on globals from app.js (S, loc, refs, label, text, esc, isOT, store, view, setTab, ...).
   Mode "books": the 73 books as nodes on a sphere, edges = cross-reference volume between books.
   Mode "verse": one verse at the centre, its cross-referenced verses on the sphere, clustered by book/chapter. */

let sphereStop = null;
function stopSphere() { if (sphereStop) { sphereStop(); sphereStop = null; } }

const sphFib = (i, n) => { const y = 1 - 2 * (i + .5) / n, r = Math.sqrt(1 - y * y), t = i * 2.399963229728653; return [r * Math.cos(t), y, r * Math.sin(t)]; };
function sphHash(n) { n = (n ^ 61) ^ (n >>> 16); n = (n + (n << 3)) | 0; n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; }
const vnorm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function sphOffset(p, a, m) {
  const ref = Math.abs(p[1]) > .9 ? [1, 0, 0] : [0, 1, 0];
  const u = vnorm(vcross(p, ref)), w = vcross(p, u);
  return vnorm([p[0] + (u[0] * Math.cos(a) + w[0] * Math.sin(a)) * m, p[1] + (u[1] * Math.cos(a) + w[1] * Math.sin(a)) * m, p[2] + (u[2] * Math.cos(a) + w[2] * Math.sin(a)) * m]);
}
// points along an edge between two positions, bulging outward by `lift`
function sphEdgePts(a, b, lift, n) {
  const pts = [];
  for (let k = 0; k <= n; k++) {
    const t = k / n, m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    const len = Math.hypot(m[0], m[1], m[2]) || 1, base = Math.hypot(a[0], a[1], a[2]) < .01 || Math.hypot(b[0], b[1], b[2]) < .01 ? 0 : 1;
    const s = base ? (1 + lift * Math.sin(Math.PI * t)) / len : 1;
    pts.push([m[0] * s, m[1] * s, m[2] * s]);
  }
  return pts;
}

/* A bead of glass: lit from the upper left, darker at the rim, with its own soft halo. Drawn once per colour, then stamped. */
const BEADS = new Map();
function bead(color) {
  const key = color + night.matches; if (BEADS.has(key)) return BEADS.get(key);
  const c = document.createElement("canvas"), n = 192, m = n / 2, r = n * .2; c.width = c.height = n; const x = c.getContext("2d");
  let g = x.createRadialGradient(m, m, r * .6, m, m, m); const mix = (a, b, t) => `color-mix(in oklab, ${a}, ${b} ${t}%)`;
  x.globalAlpha = night.matches ? .5 : .28; g.addColorStop(0, color); g.addColorStop(.35, `color-mix(in srgb, ${color} 38%, transparent)`); g.addColorStop(1, `color-mix(in srgb, ${color} 0%, transparent)`); x.fillStyle = g; x.fillRect(0, 0, n, n);
  x.globalAlpha = 1; g = x.createRadialGradient(m - r * .28, m - r * .34, r * .05, m, m, r); g.addColorStop(0, mix(color, "#fff", 78)); g.addColorStop(.28, mix(color, "#fff", 26)); g.addColorStop(.7, color); g.addColorStop(1, mix(color, "#0a0f2c", 62));
  x.fillStyle = g; x.beginPath(); x.arc(m, m, r, 0, 6.2832); x.fill();
  g = x.createRadialGradient(m + r * .3, m + r * .42, 0, m + r * .3, m + r * .42, r * .6); g.addColorStop(0, "rgba(255,255,255,.34)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.beginPath(); x.arc(m, m, r * .96, 0, 6.2832); x.fill();
  BEADS.set(key, c); return c;
}

function buildBooksScene() {
  const P = paint(), C = P.c;
  const maxV = Math.max(...S.books.map(b => b.verseCount));
  const nodes = S.books.map((b, i) => ({ id: i, pos: sphFib(i, S.books.length), r: 3 + 6 * Math.sqrt(b.verseCount / maxV),
    color: C[fam(i)], label: b.name }));
  const m = S.matrix, list = [];
  for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) { const n = m[i][j] + m[j][i]; if (n) list.push([i, j, n]); }
  list.sort((x, y) => y[2] - x[2]); list.length = Math.min(list.length, 700);
  const maxN = list[0][2];
  const edges = list.map(([i, j, n]) => {
    const w = Math.log(n + 1) / Math.log(maxN + 1), chord = Math.hypot(...nodes[i].pos.map((v, k) => v - nodes[j].pos[k])) / 2;
    return { a: i, b: j, w, color: fam(i) === fam(j) ? C[fam(i)] : P.cross, pts: sphEdgePts(nodes[i].pos, nodes[j].pos, .03 + .07 * chord, 22) };
  });
  return { nodes, edges, center: null, total: nodes.length };
}

function buildVerseScene(idx) {
  const P = paint(), C = P.c;
  const all = refs(idx), total = all.length, list = all.slice(0, 120);
  const maxVotes = Math.max(1, ...list.map(r => r.votes));
  const nodes = [{ id: idx, pos: [0, 0, 0], r: 12, color: P.centre, label: label(idx), center: true }];
  const byId = new Map([[idx, 0]]);
  list.forEach(r => {
    if (byId.has(r.target)) return;
    const l = loc(r.target), base = sphFib(l.book, S.books.length);
    let p = sphOffset(base, sphHash(l.book * 211 + l.chapter) * 6.2832, .06 + .12 * sphHash(l.book * 97 + l.chapter * 13));
    p = sphOffset(p, sphHash(r.target * 13 + 5) * 6.2832, .03 * sphHash(r.target + 3));
    byId.set(r.target, nodes.length);
    nodes.push({ id: r.target, pos: p, r: 3 + 6 * Math.sqrt(Math.max(r.votes, 0) / maxVotes), color: C[fam(l.book)],
      label: label(r.target), votes: r.votes });
  });
  const edges = [];
  nodes.forEach((n, k) => { if (!k) return;
    edges.push({ a: 0, b: k, w: .25 + .75 * Math.sqrt(Math.max(n.votes, 0) / maxVotes), color: n.color, pts: sphEdgePts([0, 0, 0], n.pos, 0, 2) }); });
  const seen = new Set(); let extra = 0;
  for (let k = 1; k < nodes.length && extra < 320; k++) {
    for (const r of refs(nodes[k].id)) {
      const j = byId.get(r.target); if (!j || j === k) continue;
      const key = k < j ? k * 1000 + j : j * 1000 + k; if (seen.has(key)) continue; seen.add(key); extra++;
      const chord = Math.hypot(...nodes[k].pos.map((v, q) => v - nodes[j].pos[q])) / 2;
      edges.push({ a: k, b: j, w: .12, color: P.cross, second: true, pts: sphEdgePts(nodes[k].pos, nodes[j].pos, .03 + .07 * chord, 10) });
      if (extra >= 320) break;
    }
  }
  return { nodes, edges, center: idx, total };
}

function renderSphere(mode, idx) {
  stopSphere();
  setTab("sphere");
  if (mode === "verse" && (idx == null || isNaN(idx) || idx < 0 || idx >= S.total)) idx = store.get("bc2.verse", defaultVerse());
  const scene = mode === "verse" ? buildVerseScene(idx) : buildBooksScene();
  const P = paint(), reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  view.innerHTML = `<h1>${mode === "verse" ? esc(label(idx)) + " in the round" : "The Bible as a network"}</h1>
    <div class="row between wrap" style="margin-top:12px"><div class="seg" role="group" aria-label="What to show">
      <button data-m="books" aria-pressed="${mode === "books"}">All books</button><button data-m="verse" aria-pressed="${mode === "verse"}">One verse</button></div>
    ${mode === "verse" ? `<form id="sj" class="find" autocomplete="off"><input id="sq" type="search" placeholder="Find a verse, like Isaiah 53:5" aria-label="Find a verse to put at the centre"><button class="primary" type="submit">Go</button></form>` : ""}</div>
    ${mode === "verse" ? `<p id="sjerr" class="err small" role="alert" hidden>No verse by that name. Try “Isaiah 53:5”.</p>` : ""}
    <div class="stage"><div><div class="glass"><canvas id="sph" role="img" aria-label="${mode === "verse" ? "3D web of links around " + esc(label(idx)) : "3D sphere of the 73 books joined by their links"}. Arrow keys rotate it."></canvas>
      <div class="sph-hint" id="sphHint">Drag to turn, pinch or scroll to zoom, tap a light</div></div>${familyList()}</div>
    <div id="sphPanel" class="panel"></div></div>`;

  view.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { location.hash = b.dataset.m === "books" ? "#/sphere" : `#/sphere/v/${store.get("bc2.verse", defaultVerse())}`; });
  const sj = view.querySelector("#sj");
  if (sj) sj.onsubmit = e => { e.preventDefault(); const f = parseReference(view.querySelector("#sq").value); if (f == null) view.querySelector("#sjerr").hidden = false; else location.hash = `#/sphere/v/${f}`; };

  const canvas = view.querySelector("#sph"), panel = view.querySelector("#sphPanel"), hint = view.querySelector("#sphHint");
  const ctx = canvas.getContext("2d");
  const st = { yaw: .6, pitch: .35, vy: 0, vp: 0, zoom: 1, sel: null, hover: null, born: performance.now(), lastTouch: 0, auto: !reduce, tgt: null, hits: [] };
  let W = 0, H = 0, dpr = 1, running = true, raf = 0;
  const labelCache = new Map();
  const labelSet = f => { // the 8 strongest neighbours of a node get labels (keeps the sphere readable)
    if (!labelCache.has(f)) {
      const w = new Map();
      scene.edges.forEach(e => { if (e.a === f) w.set(e.b, Math.max(w.get(e.b) || 0, e.w)); if (e.b === f) w.set(e.a, Math.max(w.get(e.a) || 0, e.w)); });
      labelCache.set(f, new Set([...w.entries()].sort((x, y) => y[1] - x[1]).slice(0, 8).map(x => x[0])));
    }
    return labelCache.get(f);
  };
  const neighbors = new Map();
  scene.edges.forEach(e => { (neighbors.get(e.a) || neighbors.set(e.a, new Set()).get(e.a)).add(e.b); (neighbors.get(e.b) || neighbors.set(e.b, new Set()).get(e.b)).add(e.a); });

  function resize() {
    dpr = window.devicePixelRatio || 1; W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const ro = new ResizeObserver(resize); ro.observe(canvas); resize();

  function project(p, cy, sy, cp, sp, R, cx, cyy) {
    const x1 = p[0] * cy + p[2] * sy, z1 = -p[0] * sy + p[2] * cy, y1 = p[1] * cp - z1 * sp, z2 = p[1] * sp + z1 * cp;
    const k = 3.4 / (3.4 - z2);
    return [cx + x1 * k * R, cyy - y1 * k * R, z2, k];
  }
  const depthA = z => .22 + .78 * (Math.max(-1.3, Math.min(1.3, z)) + 1.3) / 2.6;

  function frame(now) {
    if (!running) return;
    raf = requestAnimationFrame(frame);
    if (document.hidden) return;
    // camera motion
    if (st.tgt) {
      let dy = st.tgt.yaw - st.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      st.yaw += dy * .12; st.pitch += (st.tgt.pitch - st.pitch) * .12;
      if (Math.abs(dy) < .003 && Math.abs(st.tgt.pitch - st.pitch) < .003) st.tgt = null;
    } else if (!st.dragging) {
      if (!reduce) { st.yaw += st.vy; st.pitch += st.vp; st.vy *= .94; st.vp *= .94; }
      if (st.auto && !st.sel && now - st.lastTouch > 3500) st.yaw += .0022;
    }
    st.pitch = Math.max(-1.45, Math.min(1.45, st.pitch));

    ctx.clearRect(0, 0, W, H);
    const cx = W / 2, cy = H / 2 - 16, R = Math.min(W, H) * .385 * st.zoom;
    const cyw = Math.cos(st.yaw), syw = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch);
    const born = Math.min(1, (now - st.born) / 700), ease = 1 - Math.pow(1 - born, 3);
    const focus = st.sel != null ? st.sel : st.hover;
    const nb = focus != null ? neighbors.get(focus) : null;

    // faint globe outline
    ctx.globalAlpha = .12; ctx.strokeStyle = P.cross; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, R * 3.4 / Math.sqrt(3.4 * 3.4 - 1), 0, 6.2832); ctx.stroke();

    // edges
    ctx.globalCompositeOperation = P.blend;
    ctx.lineCap = "round";
    for (const e of scene.edges) {
      const hot = focus != null && (e.a === focus || e.b === focus);
      let alpha = (e.second ? .16 : .05 + .40 * e.w) * ease;
      if (focus != null) alpha = hot ? .95 : alpha * .22;
      let zsum = 0, first = true;
      ctx.beginPath();
      for (const p of e.pts) { const q = project(p, cyw, syw, cp, sp, R, cx, cy); zsum += q[2]; if (first) { ctx.moveTo(q[0], q[1]); first = false; } else ctx.lineTo(q[0], q[1]); }
      ctx.globalAlpha = Math.min(1, (hot ? 1 : P.gain) * alpha * depthA(zsum / e.pts.length));
      ctx.strokeStyle = hot ? scene.nodes[e.a === focus ? e.b : e.a].color : e.color; ctx.lineWidth = hot ? 1.6 + 2 * e.w : .5 + 1.6 * e.w; ctx.stroke();
    }

    ctx.globalCompositeOperation = "source-over";
    // nodes
    const proj = scene.nodes.map((n, i) => { const q = project(n.pos, cyw, syw, cp, sp, R, cx, cy); return { i, n, x: q[0], y: q[1], z: q[2], k: q[3] }; });
    proj.sort((a, b) => a.z - b.z);
    st.hits = [];
    for (const p of proj) {
      const n = p.n, isFocus = p.i === focus, isNb = nb && nb.has(p.i);
      let a = depthA(p.z) * ease; if (focus != null && !isFocus && !isNb) a *= .35;
      const r = n.r * p.k * (.6 + .4 * ease) * (isFocus ? 1.35 : 1) * Math.min(1.4, .75 + st.zoom * .25);
      ctx.globalAlpha = a; const q = r / .2; ctx.drawImage(bead(n.color), p.x - q / 2, p.y - q / 2, q, q);
      if (isFocus) { ctx.globalAlpha = 1; ctx.strokeStyle = P.text; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(p.x, p.y, r + 4, 0, 6.2832); ctx.stroke(); }
      st.hits.push({ i: p.i, x: p.x, y: p.y, r: Math.max(r, 11), z: p.z });
    }
    // labels
    ctx.font = `${W > 700 ? 14.5 : 12.5}px Douay, Georgia, serif`; ctx.textAlign = "center";
    const topIds = new Set(mode === "verse" ? scene.nodes.slice(1, 9).map((_, k) => k + 1) : []);
    const rank = q => q.i === focus ? 10 : q.n.center ? 9 : q.z, boxes = [], order = proj.slice().sort((a, b) => rank(b) - rank(a));
    for (const p of order) {
      const isFocus = p.i === focus, isNb = focus != null && !isFocus && labelSet(focus).has(p.i), front = p.z > (mode === "books" ? .35 : .15);
      if (!(isFocus || isNb || p.n.center || (front && (mode === "books" ? st.zoom > .9 : topIds.has(p.i))))) continue;
      if (focus != null && !isFocus && !isNb && !p.n.center) continue;
      ctx.globalAlpha = Math.min(1, (isFocus || isNb || p.n.center ? 1 : depthA(p.z)) * ease);
      const t = p.n.label, y = p.y - p.n.r * p.k - 7, tw = ctx.measureText(t).width / 2 + 4;
      if (boxes.some(b => Math.abs(b[0] - p.x) < b[2] + tw && Math.abs(b[1] - y) < 17)) continue;
      boxes.push([p.x, y, tw]);
      ctx.lineWidth = 3; ctx.strokeStyle = P.halo; ctx.strokeText(t, p.x, y);
      ctx.fillStyle = P.text; ctx.fillText(t, p.x, y);
    }
    ctx.globalAlpha = 1;
  }
  raf = requestAnimationFrame(frame);

  // ----- selection + panel -----
  function aimAt(i) {
    const p = scene.nodes[i].pos; if (Math.hypot(...p) < .01) return;
    const yaw = Math.atan2(-p[0], p[2]);
    st.tgt = { yaw, pitch: Math.atan2(p[1], Math.hypot(p[0], p[2])) };
  }
  function select(i, aim) { st.sel = i; if (aim && i != null) aimAt(i); updatePanel(); }
  function updatePanel() {
    const i = st.sel;
    if (mode === "books") {
      if (i == null) { panel.innerHTML = `<p class="muted">Each light is a book, sized by its length. The lines join books that the commentators cite together. Tap one to see what it touches.</p>`; return; }
      const b = S.books[i], [lo, hi] = bookRange(i); let best = lo, bc = -1; for (let v = lo; v < hi; v++) { const c = refCount(v); if (c > bc) { bc = c; best = v; } }
      panel.innerHTML = `<h2>${esc(b.name)}</h2><p class="muted" style="margin-top:8px">${bookTotals(i)}</p>${topBooks(i)}
        <div class="row wrap" style="margin-top:18px"><a class="btn primary" href="#/books/${i}">Open ${esc(b.name)}</a><a class="btn" href="#/sphere/v/${best}">See ${esc(label(best))}</a></div>`;
    } else {
      const n = scene.nodes[i == null ? 0 : i], home = i == null || i === 0;
      panel.innerHTML = `<h2>${esc(n.label)}</h2><p class="verse-text long" style="margin-top:8px">${esc(text(n.id))}</p>` + (home
        ? `<p class="muted">${scene.total ? `${plural(scene.total, "link")}${scene.total > 120 ? ", the 120 most cited shown" : ""}. Tap a light to read it.` : "No links for this verse. Find another above."}</p><p><a class="btn" href="#/explore/${n.id}">See the list</a></p>`
        : `<div class="row wrap"><a class="btn primary" href="#/conn/${scene.center}/${n.id}">Why they are linked</a><a class="btn" href="#/sphere/v/${n.id}">Put it at the centre</a></div>`);
    }
  }
  panel.onclick = e => { const b = e.target.closest("[data-sel]"); if (b) select(+b.dataset.sel, true); };
  updatePanel();

  // ----- pointer interaction -----
  const pts = new Map(); let pinch0 = 0, zoom0 = 1, moved = 0, down = null;
  const pick = (x, y) => { let best = null, bs = 1e9; for (const h of st.hits) { const d = Math.hypot(h.x - x, h.y - y); if (d > h.r + 6) continue; const sc = d - h.z * 5; if (sc < bs) { bs = sc; best = h; } } return best; };
  canvas.addEventListener("pointerdown", e => {
    canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); st.dragging = true; st.tgt = null; st.lastTouch = performance.now();
    moved = 0; down = [e.clientX, e.clientY]; st.vy = st.vp = 0;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom0 = st.zoom; }
    if (hint) hint.style.opacity = 0;
  });
  canvas.addEventListener("pointermove", e => {
    const r = canvas.getBoundingClientRect();
    if (!pts.has(e.pointerId)) { if (e.pointerType === "mouse") { const h = pick(e.clientX - r.left, e.clientY - r.top); st.hover = h ? h.i : null; canvas.style.cursor = h ? "pointer" : "grab"; } return; }
    const prev = pts.get(e.pointerId), dx = e.clientX - prev[0], dy = e.clientY - prev[1];
    pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy); st.lastTouch = performance.now();
    if (pts.size === 2) { const [a, b] = [...pts.values()]; st.zoom = Math.max(.6, Math.min(3.2, zoom0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / (pinch0 || 1))); return; }
    st.yaw += dx * .006; st.pitch += dy * .006; st.vy = dx * .0016; st.vp = dy * .0016;
  });
  const up = e => {
    const wasTap = pts.size === 1 && moved < 8 && down;
    pts.delete(e.pointerId); if (!pts.size) st.dragging = false;
    if (wasTap && e.type === "pointerup") { const r = canvas.getBoundingClientRect(); const h = pick(e.clientX - r.left, e.clientY - r.top); select(h ? (h.i === st.sel ? null : h.i) : null, !!h); }
  };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", () => { st.hover = null; });
  canvas.addEventListener("wheel", e => { e.preventDefault(); st.zoom = Math.max(.6, Math.min(3.2, st.zoom * (e.deltaY < 0 ? 1.1 : .91))); st.lastTouch = performance.now(); }, { passive: false });
  canvas.tabIndex = 0;
  canvas.addEventListener("keydown", e => {
    const k = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, -.15], ArrowDown: [0, .15] }[e.key];
    if (k) { e.preventDefault(); st.yaw += k[0]; st.pitch += k[1]; st.lastTouch = performance.now(); }
    if (e.key === "+" || e.key === "=") st.zoom = Math.min(3.2, st.zoom * 1.15);
    if (e.key === "-") st.zoom = Math.max(.6, st.zoom / 1.15);
  });
  canvas._sph = st;

  sphereStop = () => { running = false; cancelAnimationFrame(raf); ro.disconnect(); };
}
