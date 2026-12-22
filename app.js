"use strict";
/* Bible Connections — static web app. Douay-Rheims (Challoner) text, 73 books. Cross-references are built from the citations in historical Catholic commentary (Haydock, Douai 1609 and margins, Aquinas Catena Aurea and Summa, Lapide, the Trent Catechism). */

// ---------- Book metadata: [genre, traditional author, approx year (negative = BC)] ----------
const M = (g, a, y) => ({ genre: g, author: a, year: y });
const BOOK_INFO = [
  M("Law","Moses",-1400),M("Law","Moses",-1400),M("Law","Moses",-1400),M("Law","Moses",-1400),M("Law","Moses",-1400),
  M("History","Joshua",-1380),M("History","Samuel",-1050),M("History","Samuel",-1050),M("History","Samuel",-930),M("History","Samuel",-930),
  M("History","Jeremiah",-560),M("History","Jeremiah",-560),M("History","Ezra",-450),M("History","Ezra",-450),M("History","Ezra",-450),
  M("History","Nehemiah",-430),
  M("History","Unknown",-200),M("History","Unknown",-150),M("History","Unknown",-470),
  M("Wisdom","Unknown",-1400),M("Poetry","David and others",-1000),M("Wisdom","Solomon",-950),M("Wisdom","Solomon",-935),M("Poetry","Solomon",-965),
  M("Wisdom","Unknown (traditionally Solomon)",-50),M("Wisdom","Jesus ben Sira",-180),
  M("Prophecy","Isaiah",-700),M("Prophecy","Jeremiah",-600),M("Poetry","Jeremiah",-586),M("Prophecy","Baruch",-580),
  M("Prophecy","Ezekiel",-570),M("Prophecy","Daniel",-535),
  M("Prophecy","Hosea",-750),M("Prophecy","Joel",-830),M("Prophecy","Amos",-760),M("Prophecy","Obadiah",-585),M("Prophecy","Jonah",-780),
  M("Prophecy","Micah",-720),M("Prophecy","Nahum",-650),M("Prophecy","Habakkuk",-607),M("Prophecy","Zephaniah",-630),M("Prophecy","Haggai",-520),
  M("Prophecy","Zechariah",-520),M("Prophecy","Malachi",-430),
  M("History","Unknown",-100),M("History","Unknown",-124),
  M("Gospel","Matthew",60),M("Gospel","Mark",55),M("Gospel","Luke",61),M("Gospel","John",90),M("History","Luke",62),
  M("Epistle","Paul",57),M("Epistle","Paul",55),M("Epistle","Paul",56),M("Epistle","Paul",49),M("Epistle","Paul",61),M("Epistle","Paul",61),
  M("Epistle","Paul",61),M("Epistle","Paul",51),M("Epistle","Paul",51),M("Epistle","Paul",63),M("Epistle","Paul",67),M("Epistle","Paul",63),
  M("Epistle","Paul",61),M("Epistle","Unknown",68),M("Epistle","James",48),M("Epistle","Peter",63),M("Epistle","Peter",66),
  M("Epistle","John",90),M("Epistle","John",90),M("Epistle","John",90),M("Epistle","Jude",65),M("Apocalypse","John",95),
];
const OT_COUNT = 46;   // Catholic Old Testament (includes the deuterocanonical books)
const isOT = b => b < OT_COUNT;
const yearLabel = y => (y < 0 ? `~${-y} BC` : `~${y} AD`);

// ---------- Store ----------
const S = { books: [], flat: [], chapterStarts: [], chapterLocs: [], byBook: [], bookStarts: [], total: 0,
            offsets: null, u16: null, i16: null, base16: 0, matrix: [] };

async function loadStore() {
  const [bible, buf, matrix] = await Promise.all([
    fetch("data/bible.json").then(r => { if (!r.ok) throw new Error("bible.json " + r.status); return r.json(); }),
    fetch("data/xrefs.bin").then(r => { if (!r.ok) throw new Error("xrefs.bin " + r.status); return r.arrayBuffer(); }),
    fetch("data/bookmatrix.json").then(r => r.json()),
  ]);
  bible.forEach((b, bi) => {
    S.books.push({ id: bi, name: b.name, alt: b.alt || "", deutero: !!b.deutero, chapters: b.chapters,
      verseCount: b.chapters.reduce((a, c) => a + c.length, 0), info: BOOK_INFO[bi] });
    S.bookStarts.push(S.flat.length);
    const starts = [];
    b.chapters.forEach((vs, ci) => {
      starts.push(S.flat.length); S.chapterStarts.push(S.flat.length); S.chapterLocs.push([bi, ci + 1]);
      for (const t of vs) S.flat.push(t);
    });
    S.byBook.push(starts);
  });
  S.total = S.flat.length;
  const n = new DataView(buf).getUint32(0, true);
  if (n !== S.total) throw new Error("data mismatch");
  S.offsets = new Uint32Array(buf, 4, n + 1);
  const base = 4 + (n + 1) * 4;
  S.u16 = new Uint16Array(buf, base);
  S.matrix = matrix;
}

const text = i => S.flat[i];
function loc(i) {
  let lo = 0, hi = S.chapterStarts.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (S.chapterStarts[mid] <= i) lo = mid; else hi = mid - 1; }
  const [book, chapter] = S.chapterLocs[lo];
  return { book, chapter, verse: i - S.chapterStarts[lo] + 1 };
}
const label = i => { const l = loc(i); return `${S.books[l.book].name} ${l.chapter}:${l.verse}`; };
function indexOf(book, chapter, verse) {
  const b = S.books[book]; if (!b || chapter < 1 || chapter > b.chapters.length) return null;
  if (verse < 1 || verse > b.chapters[chapter - 1].length) return null;
  return S.byBook[book][chapter - 1] + verse - 1;
}
const chapterRange = (b, c) => [S.byBook[b][c - 1], S.byBook[b][c - 1] + S.books[b].chapters[c - 1].length];
const bookRange = b => [S.bookStarts[b], S.bookStarts[b] + S.books[b].verseCount];
const defaultVerse = () => indexOf(S.books.findIndex(b => b.name === "John"), 3, 16);
const refCount = i => S.offsets[i + 1] - S.offsets[i];
function refs(i) {
  const out = [];
  for (let k = S.offsets[i]; k < S.offsets[i + 1]; k++) { const p = S.u16[k * 2 + 1]; out.push({ target: S.u16[k * 2], votes: p & 15, src: (p >> 4) & 511, approx: (p >> 13) & 1, dir: (p >> 14) & 3 }); }
  return out;
}

function parseReference(input) {
  const m = input.trim().match(/^((?:[1-3]\s*)?[A-Za-z][A-Za-z' ]*?)\.?\s*(\d+)(?:\s*[:.\s]\s*(\d+))?$/);
  if (!m) return null;
  const key = x => x.toLowerCase().replace(/[^a-z0-9]/g, "");
  const aliases = { psalm: "psalms", songofsongs: "songofsolomon", song: "songofsolomon", canticles: "songofsolomon", canticleofcanticles: "songofsolomon",
    revelations: "revelation", ecclesiasticus: "sirach", wisdomofsolomon: "wisdom", tobias: "tobit" };
  let k = key(m[1]); k = aliases[k] || k; if (!k) return null;
  const names = S.books.map(x => key(x.name)), alts = S.books.map(x => key(x.alt || x.name));
  let bk = names.indexOf(k);                                   // modern name first, e.g. "1 kings" = 1 Kings
  if (bk < 0) bk = alts.indexOf(k);                            // then the traditional Douay name, e.g. "Josue", "Isaias"
  if (bk < 0 && k.length >= 2) bk = names.findIndex(x => x.startsWith(k));
  if (bk < 0 && k.length >= 2) bk = alts.findIndex(x => x.startsWith(k));
  if (bk < 0) return null;
  return indexOf(bk, parseInt(m[2], 10), m[3] ? parseInt(m[3], 10) : 1);
}

// ---------- Analysis ----------
const STOP = new Set(("the and a an of to in that is was for it with as his he be not on this but by they him her she them their are were which from have had has hath shall will unto thou thee thy thine ye you your i me my we us our do did doth dost art wilt yea thereof therein thereby then than so if or at all upon into also when who whom whose what where there these those out up no am been being would should could may might let came come said say saith one man now shalt went even every each any its o ever more much many very own such because after before over again").split(" "));
const normWord = t => { t = t.toLowerCase(); if (t.endsWith("'s")) t = t.slice(0, -2); return t.replace(/'/g, ""); };
function stem(word) {
  let w = normWord(word);
  for (const suf of ["ings","ing","eth","est","ied","ies","ed","es","s"]) {
    if (w.length > suf.length + 2 && w.endsWith(suf)) { w = w.slice(0, -suf.length); break; }
  }
  if (w.length > 3 && w.endsWith("e")) w = w.slice(0, -1);
  return w;
}
function contentStems(t) {
  const map = new Map();
  for (const raw of t.match(/[A-Za-z']+/g) || []) {
    const w = normWord(raw);
    if (w.length < 3 || STOP.has(w)) continue;
    const s = stem(w);
    if (s.length >= 3 && !map.has(s)) map.set(s, w);
  }
  return map;
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
function highlight(t, stems) {
  return t.replace(/([A-Za-z']+)|([^A-Za-z']+)/g, (m, word, other) =>
    word ? (stems.has(stem(word)) ? `<mark class="hl">${esc(word)}</mark>` : esc(word)) : esc(other));
}

function analyze(source, target) {
  const list = refs(source);
  const pos = list.findIndex(r => r.target === target);
  const approx = pos >= 0 ? list[pos].approx : 0, votes = pos >= 0 ? list[pos].votes : 0, srcMask = pos >= 0 ? list[pos].src : 0, dir = pos >= 0 ? list[pos].dir : 0;
  const sl = loc(source), tl = loc(target);
  const sB = S.books[sl.book], tB = S.books[tl.book];
  const sI = sB.info, tI = tB.info;
  const sameBook = sl.book === tl.book;
  const sameAuthor = sI.author === tI.author && sI.author !== "Unknown";
  const a = contentStems(text(source)), b = contentStems(text(target));
  const shared = [...a.keys()].filter(k => b.has(k));
  const union = new Set([...a.keys(), ...b.keys()]);
  const [tlo, thi] = chapterRange(tl.book, tl.chapter), [slo, shi] = chapterRange(sl.book, sl.chapter);
  let chapterLinks = 0;
  for (let v = slo; v < shi; v++) for (const r of refs(v)) if (r.target >= tlo && r.target < thi) chapterLinks++;
  const reciprocal = dir === 3;
  const strength = approx ? "Light (approximate)" : votes >= 8 ? "Very strong" : votes >= 4 ? "Strong" : votes >= 2 ? "Moderate" : "Light";
  let relationship;
  const ts = isOT(sl.book), tt = isOT(tl.book);
  if (sB.deutero || tB.deutero) {
    const d = [sB, tB].filter(x => x.deutero).map(x => x.name).filter((x, i, arr) => arr.indexOf(x) === i).join(" and ");
    relationship = `This link involves ${d}, deuterocanonical in the Catholic canon (not found in Protestant Bibles). It appears because Catholic commentators set the passages side by side.`;
  } else if (sameBook) relationship = `Both verses sit inside ${sB.name}, so this link most likely traces how one argument, story, or theme develops within a single book.`;
  else if (ts && !tt) relationship = "This runs from the Old Testament into the New — the pattern readers most often associate with promise and fulfillment, quotation, or a New Testament writer echoing earlier Scripture.";
  else if (!ts && tt) relationship = "This runs from the New Testament back into the Old — the kind of link where a New Testament writer quotes, alludes to, or draws on earlier Scripture.";
  else if (sameAuthor) relationship = `Both books are traditionally attributed to the same author (${sI.author}), so this may show a recurring theme or phrase in one writer's voice.`;
  else if (sI.genre !== tI.genre) relationship = `This connects ${sI.genre.toLowerCase()} with ${tI.genre.toLowerCase()} within the ${ts ? "Old" : "New"} Testament, tying one theme across different literary forms.`;
  else relationship = `A link between two different books of the ${ts ? "Old" : "New"} Testament — different authors returning to a shared theme or event.`;
  return { source, target, votes, approx, src: srcMask, dir, rank: (pos < 0 ? 0 : pos) + 1, totalRefs: list.length, strength, sB, tB, sameBook, sameAuthor,
    yearsApart: sameBook ? null : Math.abs(sI.year - tI.year), relationship,
    sharedTerms: shared.sort().map(k => a.get(k)), sharedStems: new Set(shared),
    similarity: union.size ? shared.length / union.size : 0, chapterLinks, reciprocal };
}

// ---------- Persistence ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  del(k) { try { localStorage.removeItem(k); } catch {} },
};
let saved = store.get("bc2.saved", []);
const isSaved = (s, t) => saved.some(x => x.s === s && x.t === t);
function toggleSaved(s, t) {
  const i = saved.findIndex(x => x.s === s && x.t === t);
  if (i >= 0) saved.splice(i, 1); else saved.unshift({ s, t, d: Date.now() });
  store.set("bc2.saved", saved);
}

// ---------- UI helpers ----------
const view = document.getElementById("view");
const color = b => (isOT(b) ? "var(--ot)" : "var(--nt)");
const dotCls = b => (isOT(b) ? "ot" : "nt");
function setTab(name) {
  document.querySelectorAll("#tabs a").forEach(a => a.classList.toggle("on", a.dataset.tab === name));
}

function refRow(source, r) {
  const l = loc(r.target);
  return `<a class="ref-item" href="#/conn/${source}/${r.target}">
    <div class="top"><span class="dot ${dotCls(l.book)}"></span><span class="name">${esc(label(r.target))}</span>
    <span class="spacer"></span><span class="badge" title="cited ${r.votes} time${r.votes === 1 ? "" : "s"} — ${esc(srcNames(r.src))}">${r.votes}</span></div>
    <p class="snip">${esc(text(r.target))}</p></a>`;
}

// ---------- Explore ----------
const ex = { filter: "all", sort: "votes", shown: 100 };
let lastExploreVerse = -1;

function renderExplore(idx) {
  if (idx == null || isNaN(idx) || idx < 0 || idx >= S.total) idx = store.get("bc2.verse", defaultVerse());
  store.set("bc2.verse", idx);
  if (idx !== lastExploreVerse) { ex.shown = 100; lastExploreVerse = idx; }
  setTab("explore");
  let list = refs(idx);
  const total = list.length;
  if (ex.filter === "ot") list = list.filter(r => isOT(loc(r.target).book));
  if (ex.filter === "nt") list = list.filter(r => !isOT(loc(r.target).book));
  if (ex.sort === "canon") list = list.slice().sort((a, b) => a.target - b.target);
  const shown = list.slice(0, ex.shown);
  view.innerHTML = `
    <h1>Biblical Connections</h1>
    <form id="jump" class="row" style="margin:10px 0" autocomplete="off">
      <input id="q" type="search" placeholder="Jump to a verse, e.g. Romans 8:28" enterkeyhint="go" aria-label="Jump to a verse">
      <button class="primary" type="submit">Go</button>
    </form>
    <p id="jumpErr" class="err small" hidden>Couldn't find that verse. Try “John 3:16” or “1 Cor 13:4”.</p>
    <section class="card">
      <button class="hero-ref" data-act="picker">${esc(label(idx))} <span class="muted" aria-hidden="true">▾</span></button>
      <p class="verse-text">${esc(text(idx))}</p>
      <div class="row between small">
        <button data-act="prev" ${idx === 0 ? "disabled" : ""}>‹ Prev</button>
        <span class="muted">${total.toLocaleString()} cross-reference${total === 1 ? "" : "s"}</span>
        <button data-act="next" ${idx === S.total - 1 ? "disabled" : ""}>Next ›</button>
      </div>
      ${S.books[loc(idx).book].deutero ? `<p class="tiny muted" style="margin:8px 0 0">Deuterocanonical book — its links come from Catholic commentary that cites it.</p>` : ""}
      <p style="margin:10px 0 0"><a class="btn" href="#/sphere/v/${idx}">◉ View in 3D</a></p>
    </section>
    <div class="seg" role="group" aria-label="Testament filter">
      ${[["all","All"],["ot","Old Testament"],["nt","New Testament"]].map(([k, n]) => `<button data-filter="${k}" aria-pressed="${ex.filter === k}">${n}</button>`).join("")}
    </div>
    <div class="row small" style="margin-bottom:4px"><span class="muted">Sort</span>
      <select id="sort" style="width:auto"><option value="votes" ${ex.sort === "votes" ? "selected" : ""}>Strongest first</option>
      <option value="canon" ${ex.sort === "canon" ? "selected" : ""}>Bible order</option></select></div>
    <section class="card">
      <h3>Tap a connection to analyze it</h3>
      <p class="tiny muted" style="margin:2px 0 6px">Linked where Catholic commentary cites one passage on the other. The number is how many times.</p>
      ${shown.length ? shown.map(r => refRow(idx, r)).join("") :
        `<p class="muted">${total ? "No references match this filter." : "No commentary in the sources cites a passage from this verse. Try a neighbouring verse."}</p>`}
      ${list.length > shown.length ? `<button data-act="more" style="width:100%;margin-top:8px">Show more (${list.length - shown.length} left)</button>` : ""}
    </section>
    ${attribution()}`;
  view.querySelector("#jump").onsubmit = e => {
    e.preventDefault();
    const found = parseReference(view.querySelector("#q").value);
    if (found == null) { view.querySelector("#jumpErr").hidden = false; return; }
    location.hash = `#/explore/${found}`;
  };
  view.querySelector("#sort").onchange = e => { ex.sort = e.target.value; ex.shown = 100; renderExplore(idx); };
  view.onclick = e => {
    const f = e.target.closest("[data-filter]"); if (f) { ex.filter = f.dataset.filter; ex.shown = 100; renderExplore(idx); return; }
    const a = e.target.closest("[data-act]"); if (!a) return;
    if (a.dataset.act === "prev") location.hash = `#/explore/${idx - 1}`;
    if (a.dataset.act === "next") location.hash = `#/explore/${idx + 1}`;
    if (a.dataset.act === "more") { ex.shown += 100; renderExplore(idx); }
    if (a.dataset.act === "picker") openPicker(idx);
  };
}

function openPicker(idx) {
  const l = loc(idx);
  const m = document.createElement("div");
  m.className = "modal";
  m.innerHTML = `<div class="sheet" role="dialog" aria-label="Choose a verse"><h2>Choose a verse</h2>
    <div class="grid"><select id="pb" aria-label="Book">${S.books.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join("")}</select>
    <select id="pc" aria-label="Chapter"></select><select id="pv" aria-label="Verse"></select></div>
    <div class="row"><button class="spacer" id="pcancel">Cancel</button><button class="primary spacer" id="pgo">Go</button></div></div>`;
  document.body.appendChild(m);
  const pb = m.querySelector("#pb"), pc = m.querySelector("#pc"), pv = m.querySelector("#pv");
  const fillC = (c) => { pc.innerHTML = S.books[+pb.value].chapters.map((_, i) => `<option>${i + 1}</option>`).join(""); pc.value = c; fillV(1); };
  const fillV = (v) => { pv.innerHTML = S.books[+pb.value].chapters[+pc.value - 1].map((_, i) => `<option>${i + 1}</option>`).join(""); pv.value = v; };
  pb.value = l.book; fillC(l.chapter); fillV(l.verse);
  pb.onchange = () => fillC(1); pc.onchange = () => fillV(1);
  const close = () => m.remove();
  m.onclick = e => { if (e.target === m) close(); };
  m.querySelector("#pcancel").onclick = close;
  m.querySelector("#pgo").onclick = () => { const i = indexOf(+pb.value, +pc.value, +pv.value); close(); if (i != null) location.hash = `#/explore/${i}`; };
}

// ---------- Connection / analysis ----------
const conn = { context: false, ai: "", aiErr: "", aiLoading: false, key: "" };

function vcard(i, role, stems, col, ctx) {
  const l = loc(i), [lo, hi] = chapterRange(l.book, l.chapter);
  const from = ctx ? Math.max(lo, i - 2) : i, to = ctx ? Math.min(hi - 1, i + 2) : i;
  let body = "";
  for (let v = from; v <= to; v++) {
    const n = loc(v).verse;
    body += v === i ? `<p><sup>${n}</sup>${highlight(text(v), stems)}</p>` : `<p class="ctx"><sup>${n}</sup>${esc(text(v))}</p>`;
  }
  return `<section class="card vcard" style="--c:${col}"><div class="row between"><span class="role">${role}</span>
    <span class="serif" style="font-weight:600">${esc(label(i))}</span></div>${body}</section>`;
}

function renderConnection(s, t) {
  if ([s, t].some(x => isNaN(x) || x < 0 || x >= S.total)) return renderExplore();
  setTab("explore");
  const a = analyze(s, t);
  if (key(s, t) !== conn.key) { conn.key = key(s, t); conn.notes = []; conn.ai = ""; conn.aiErr = ""; conn.aiLoading = false; conn.context = false; }
  const sI = a.sB.info, tI = a.tB.info;
  const hasKey = !!store.get("bc2.apikey", "");
  view.innerHTML = `
    <div class="row between"><a href="#/explore/${s}" class="btn">‹ Back</a>
      <div class="row"><button class="icon" data-act="save" aria-label="${isSaved(s, t) ? "Remove bookmark" : "Save connection"}">${isSaved(s, t) ? "★" : "☆"}</button>
      <button class="icon" data-act="share" aria-label="Share">⇪</button></div></div>
    ${vcard(s, "FROM", a.sharedStems, color(loc(s).book), conn.context)}
    <div class="arrow" aria-hidden="true">${a.reciprocal ? "⇅" : "↓"}</div>
    ${vcard(t, "TO", a.sharedStems, color(loc(t).book), conn.context)}
    <label class="row small"><input type="checkbox" id="ctx" style="width:auto;min-height:0" ${conn.context ? "checked" : ""}> Show surrounding verses</label>
    <section class="card">
      <h2>Connection analysis</h2>
      <p class="small">${esc(a.relationship)}</p>
      <dl class="stats">
        <dt>Strength</dt><dd>${a.strength} · cited ${a.votes} time${a.votes === 1 ? "" : "s"}</dd>
        <dt>Cited in</dt><dd>${esc(srcNames(a.src))}</dd>
        ${a.approx ? `<dt>Match</dt><dd>One end of this link is matched by wording: the commentary names only a chapter, or comments on a stretch of text, so the closest verse was chosen</dd>` : ""}
        <dt>Rank</dt><dd>#${a.rank} of ${a.totalRefs} for ${esc(label(s))}</dd>
        <dt>Direction</dt><dd>${a.dir === 0 ? "No direction: the two passages are cited together in one argument" : a.dir === 3 ? "Two-way: commentary on each verse cites the other" : a.dir === 2 ? "Commentary on " + esc(label(t)) + " cites " + esc(label(s)) : "Commentary on " + esc(label(s)) + " cites " + esc(label(t))}</dd>
        <dt>Books</dt><dd>${a.sameBook ? "Same book (" + esc(a.sB.name) + ")" : esc(a.sB.name) + " → " + esc(a.tB.name)}</dd>
        <dt>Genres</dt><dd>${sI.genre} → ${tI.genre}</dd>
        <dt>Authors</dt><dd>${a.sameAuthor ? "Same author (" + esc(sI.author) + ")" : esc(sI.author) + " → " + esc(tI.author)}</dd>
        ${a.yearsApart != null ? `<dt>Written</dt><dd>${yearLabel(sI.year)} → ${yearLabel(tI.year)} (~${a.yearsApart} yrs apart)</dd>` : ""}
        <dt>Chapters</dt><dd>${a.chapterLinks} cross-reference${a.chapterLinks === 1 ? "" : "s"} link these two chapters</dd>
        <dt>Word overlap</dt><dd>${Math.round(a.similarity * 100)}% of key words shared</dd>
      </dl>
      ${a.sharedTerms.length ? `<div class="small muted">Shared key words</div><div class="chips">${a.sharedTerms.map(w => `<span class="chip">${esc(w)}</span>`).join("")}</div>` : ""}
      <div class="row wrap"><a class="btn" href="#/explore/${t}">Explore from ${esc(label(t))}</a><a class="btn" href="#/sphere/v/${s}">◉ 3D web of ${esc(label(s))}</a></div>
      <p class="tiny muted">Strength is how many times the commentaries cite the link. Authors and dates are traditional approximations; this is a reading aid, not a verdict.</p>
    </section>
    <section class="card" id="notes"><h2>What the commentators say</h2><p class="small muted">Loading…</p></section>
    <section class="card">
      <h2>Deeper analysis with Claude</h2>
      ${conn.ai ? `<div class="ai">${mdLite(conn.ai)}</div>` : ""}
      ${conn.aiErr ? `<p class="err small">${esc(conn.aiErr)}</p>` : ""}
      ${hasKey ? `<button class="primary" data-act="ai" ${conn.aiLoading ? "disabled" : ""}>${conn.aiLoading ? "Analyzing…" : conn.ai ? "Run again" : "✦ Analyze this connection"}</button>
        <p class="tiny muted">Sends just these two verses and the stats above to Anthropic, using the API key saved on this device.</p>`
        : `<p class="small muted">Optional: add your own Anthropic API key in <a href="#/settings" style="text-decoration:underline">Settings</a> to get a written analysis of this pair.</p>`}
    </section>`;
  view.querySelector("#ctx").onchange = e => { conn.context = e.target.checked; renderConnection(s, t); };
  fillNotes(s, t);
  view.onclick = async e => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    if (b.dataset.act === "save") { toggleSaved(s, t); renderConnection(s, t); }
    if (b.dataset.act === "share") shareText(s, t, a);
    if (b.dataset.act === "ai") runAI(s, t, a);
  };
}
const key = (s, t) => `${s}-${t}`;
const SRC_NAME = { H: "Haydock's Catholic Bible Commentary", D: "Douai Annotations (1609)", A: "Aquinas, Catena Aurea", L: "Cornelius à Lapide", M: "Original Douay-Rheims marginal references (1582/1610)", S: "Aquinas, Summa Theologica", T: "Catechism of the Council of Trent", F: "Church Fathers and medieval writers", E: "MacEvilly, Exposition of the Epistles" };
const SRC_SHORT = { H: "Haydock", D: "Douai 1609", A: "Catena Aurea", L: "Lapide", M: "Douay margins", S: "Summa", T: "Trent Catechism", F: "Church Fathers", E: "MacEvilly" };
const srcNames = mask => [[1, "H"], [2, "D"], [4, "A"], [8, "L"], [16, "M"], [32, "S"], [64, "T"], [128, "F"], [256, "E"]].filter(([b]) => mask & b).map(([, k]) => SRC_SHORT[k]).join(", ") || "—";
const NOTES = {};
async function noteShard(book) { if (!NOTES[book]) NOTES[book] = await (await fetch(`data/notes/${book}.json`)).json(); return NOTES[book]; }
async function fillNotes(s, t) {
  const el = view.querySelector("#notes"); if (!el) return;
  let shards;
  try { shards = await Promise.all([...new Set([loc(s).book, loc(t).book])].map(async b => [b, await noteShard(b)])); }
  catch { el.innerHTML = `<h2>What the commentators say</h2><p class="small muted">The commentary excerpts couldn't be loaded.</p>`; return; }
  if (location.hash !== `#/conn/${s}/${t}`) return;
  const byBook = Object.fromEntries(shards);
  const parts = [];
  for (const [from, to] of [[s, t], [t, s]]) for (const [src, tx] of (byBook[loc(from).book] || {})[`${from}>${to}`] || []) parts.push({ src, from, to, tx });
  conn.notes = parts;
  el.innerHTML = `<h2>What the commentators say</h2>` + (parts.length
    ? parts.map(p => `<blockquote class="quote"><p>${esc(p.tx)}</p><footer>${esc(SRC_NAME[p.src])} — ${p.src === "S" || p.src === "T" ? "cites " + esc(label(p.from)) + " and " + esc(label(p.to)) + " together" : "note on " + esc(label(p.from)) + ", citing " + esc(label(p.to))}</footer></blockquote>`).join("")
    : `<p class="small muted">No excerpt is stored for this link.</p>`);
}
const mdLite = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");

async function shareText(s, t, a) {
  let msg = `${label(s)} → ${label(t)}\n\n${label(s)}: ${text(s)}\n${label(t)}: ${text(t)}\n\n${a.relationship}`;
  if (conn.ai) msg += `\n\n${conn.ai}`;
  try {
    if (navigator.share) await navigator.share({ title: `${label(s)} → ${label(t)}`, text: msg });
    else { await navigator.clipboard.writeText(msg); alert("Copied to clipboard."); }
  } catch {}
}

function aiPrompt(a) {
  const s = a.source, t = a.target, si = a.sB.info, ti = a.tB.info;
  const quotes = (conn.notes || []).map(p => `[${SRC_NAME[p.src]}, on ${label(p.from)}] ${p.tx}`).join("\n").slice(0, 1400);
  return `You are helping a Catholic Bible reader study a cross-reference between two passages (Douay-Rheims Bible, Challoner revision).

Passage A — ${label(s)} (${si.genre}, ${si.author}, ${yearLabel(si.year)}):
${text(s)}

Passage B — ${label(t)} (${ti.genre}, ${ti.author}, ${yearLabel(ti.year)}):
${text(t)}

Why they are linked: historical Catholic commentary (${srcNames(a.src)}) cites this connection ${a.votes} time${a.votes === 1 ? "" : "s"}. Shared key words: ${a.sharedTerms.length ? a.sharedTerms.join(", ") : "none"}.
${quotes ? "Excerpts from those commentaries:\n" + quotes : ""}

Write a short analysis in four parts with bold headings:
**Nature of the link** — quotation, allusion, verbal parallel, shared theme, or typology/fulfillment?
**What the passages share** — key ideas, words, images.
**How the Church's tradition has read it** — draw on the commentary excerpts above and, only where you are confident, the Fathers or St. Thomas Aquinas; say plainly when you go beyond the excerpts.
**How to read it** — what the connection adds to understanding either passage.

Be accurate and balanced; do not invent citations or quotations. Keep it under 350 words.`;
}

async function runAI(s, t, a) {
  const k = store.get("bc2.apikey", "");
  if (!k) return;
  conn.aiLoading = true; conn.aiErr = ""; renderConnection(s, t);
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": k, "anthropic-version": "2023-06-01", "content-type": "application/json",
                 "anthropic-dangerous-direct-browser-access": "true" },
      body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 1200, messages: [{ role: "user", content: aiPrompt(a) }] }),
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j?.error?.message || `Request failed (HTTP ${res.status}).`);
    conn.ai = (j.content || []).map(c => c.text || "").join("\n").trim();
    if (!conn.ai) throw new Error("The response couldn't be read.");
  } catch (e) { conn.aiErr = e.message || String(e); }
  conn.aiLoading = false;
  if (location.hash === `#/conn/${s}/${t}`) renderConnection(s, t);
}

// ---------- Map ----------
const mapState = { filter: "all", sel: null };
function renderMap() {
  setTab("map");
  view.innerHTML = `<h1>Map</h1>
    <div class="seg" role="group" aria-label="Filter">${[["all","All"],["oo","OT ⇄ OT"],["nn","NT ⇄ NT"],["x","OT ⇄ NT"]]
      .map(([k, n]) => `<button data-f="${k}" aria-pressed="${mapState.filter === k}">${n}</button>`).join("")}</div>
    <div class="card" style="padding:8px"><canvas id="arc" role="img" aria-label="Arc diagram of cross-references between the 73 books"></canvas></div>
    <div class="legend"><span><i style="background:var(--ot)"></i>Old Testament</span><span><i style="background:var(--nt)"></i>New Testament</span><span><i style="background:var(--cross)"></i>Across</span></div>
    <div id="panel"></div>`;
  const canvas = view.querySelector("#arc");
  const draw = () => drawArc(canvas);
  draw();
  canvas.onclick = e => {
    const r = canvas.getBoundingClientRect(), f = (e.clientX - r.left) / r.width;
    const starts = bookFractions();
    let hit = 0; for (let i = 0; i < starts.length; i++) if (starts[i] <= f) hit = i;
    mapState.sel = mapState.sel === hit ? null : hit; draw(); panel();
  };
  view.onclick = e => {
    const f = e.target.closest("[data-f]"); if (f) { mapState.filter = f.dataset.f; renderMap(); return; }
  };
  panel();
  function panel() {
    const el = view.querySelector("#panel"), sel = mapState.sel, m = S.matrix;
    if (sel == null) { el.innerHTML = `<p class="small muted">Tap a book on the bar to trace its connections. Arc thickness shows how many cross-references join two books; the strongest 700 pairs are drawn.</p>`; return; }
    const out = m[sel].reduce((a, b) => a + b, 0), inn = m.reduce((a, r) => a + r[sel], 0);
    const top = m.map((_, j) => [j, m[sel][j] + m[j][sel]]).filter(x => x[0] !== sel).sort((a, b) => b[1] - a[1]).slice(0, 5);
    el.innerHTML = `<section class="card"><h2>${esc(S.books[sel].name)}</h2>
      <p class="small muted">${out.toLocaleString()} references out · ${inn.toLocaleString()} in</p>
      <p class="small" style="font-weight:600;margin-bottom:2px">Most connected to</p>
      ${top.map(([j, n]) => `<div class="row between small"><span>${esc(S.books[j].name)}</span><span class="muted">${n.toLocaleString()}</span></div>`).join("")}
      <p class="row wrap"><a class="btn primary" href="#/books/${sel}">Browse ${esc(S.books[sel].name)}</a><a class="btn" href="#/sphere">◉ See the 3D sphere</a></p></section>`;
  }
}
function bookFractions() { let run = 0; return S.books.map(b => { const f = run / S.total; run += b.verseCount; return f; }); }
function drawArc(canvas) {
  const dpr = window.devicePixelRatio || 1, cs = getComputedStyle(document.documentElement);
  const W = canvas.clientWidth, H = canvas.clientHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const ctx = canvas.getContext("2d"); ctx.scale(dpr, dpr);
  const col = n => cs.getPropertyValue(n).trim();
  const cOT = col("--ot"), cNT = col("--nt"), cX = col("--cross");
  const starts = bookFractions(), m = S.matrix, baseY = H - 22, maxArcs = 700;
  const arcs = [];
  for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) {
    const n = m[i][j] + m[j][i]; if (!n) continue;
    const a = isOT(i), b = isOT(j), f = mapState.filter;
    if (f === "oo" && !(a && b)) continue; if (f === "nn" && (a || b)) continue; if (f === "x" && a === b) continue;
    arcs.push([i, j, n]);
  }
  arcs.sort((x, y) => y[2] - x[2]); arcs.length = Math.min(arcs.length, maxArcs);
  const maxN = arcs.length ? arcs[0][2] : 1;
  const cx = i => ((starts[i] + (i + 1 < starts.length ? starts[i + 1] : 1)) / 2) * W;
  ctx.clearRect(0, 0, W, H);
  for (let k = arcs.length - 1; k >= 0; k--) {
    const [i, j, n] = arcs[k], x1 = cx(i), x2 = cx(j), h = Math.min((x2 - x1) / 2 * 1.35, baseY - 6);
    const w = Math.log(n + 1) / Math.log(maxN + 1);
    let op = 0.12 + 0.5 * w; const sel = mapState.sel;
    if (sel != null) op = (i === sel || j === sel) ? 0.9 : 0.03;
    ctx.globalAlpha = op;
    ctx.strokeStyle = isOT(i) === isOT(j) ? (isOT(i) ? cOT : cNT) : cX;
    ctx.lineWidth = 0.5 + 2.5 * w;
    ctx.beginPath(); ctx.moveTo(x1, baseY); ctx.bezierCurveTo(x1, baseY - h, x2, baseY - h, x2, baseY); ctx.stroke();
  }
  for (let i = 0; i < starts.length; i++) {
    const s = starts[i] * W, e = (i + 1 < starts.length ? starts[i + 1] : 1) * W;
    ctx.globalAlpha = mapState.sel != null && mapState.sel !== i ? 0.35 : 1;
    ctx.fillStyle = isOT(i) ? cOT : cNT; ctx.fillRect(s + 0.3, baseY + 4, Math.max(e - s - 0.6, 0.5), 14);
  }
  ctx.globalAlpha = 1;
}

// ---------- Books ----------
function renderBooks() {
  setTab("books");
  const row = b => `<a class="item" href="#/books/${b.id}"><span>${esc(b.name)}${b.alt && b.alt !== b.name ? ` <span class="muted small">(${esc(b.alt)})</span>` : ""}${b.deutero ? ` <span class="tag">deuterocanonical</span>` : ""}</span><span class="muted small">${b.chapters.length} ch</span></a>`;
  view.innerHTML = `<h1>Books</h1>
    <section class="card list"><h3>Old Testament</h3>${S.books.filter(b => isOT(b.id)).map(row).join("")}</section>
    <section class="card list"><h3>New Testament</h3>${S.books.filter(b => !isOT(b.id)).map(row).join("")}</section>`;
  view.onclick = null;
}
function renderBook(b) {
  const book = S.books[b]; if (!book) return renderBooks();
  setTab("books");
  const [lo, hi] = bookRange(b), info = book.info;
  const top = []; for (let v = lo; v < hi; v++) top.push([v, refCount(v)]);
  top.sort((x, y) => y[1] - x[1]); top.length = Math.min(8, top.length);
  view.innerHTML = `<div class="row"><a class="btn" href="#/books">‹ Books</a></div>
    <h1 style="margin-top:10px">${esc(book.name)}</h1>${book.alt && book.alt !== book.name ? `<p class="small muted" style="margin:0">Douay-Rheims name: ${esc(book.alt)}</p>` : ""}${book.deutero ? `<p class="small">Deuterocanonical book of the Catholic canon. Its cross-references come from Catholic commentary that cites it.</p>` : ""}
    <p class="small muted">${info.genre} · ${isOT(b) ? "Old" : "New"} Testament<br>Traditionally by ${esc(info.author)}, ${yearLabel(info.year)}<br>${book.chapters.length} chapters · ${book.verseCount.toLocaleString()} verses</p>
    <section class="card"><h3>Chapters</h3><div class="grid-ch" style="margin-top:8px">${book.chapters.map((_, i) => `<a href="#/books/${b}/${i + 1}">${i + 1}</a>`).join("")}</div></section>
    <section class="card"><h3>Most cross-referenced verses</h3>${top.map(([v, n]) =>
      `<a class="ref-item" href="#/explore/${v}"><div class="top"><span class="name">${esc(label(v))}</span><span class="spacer"></span><span class="badge">${n}</span></div><p class="snip">${esc(text(v))}</p></a>`).join("")}</section>`;
  view.onclick = null;
}
function renderChapter(b, c) {
  const book = S.books[b]; if (!book || !book.chapters[c - 1]) return renderBook(b);
  setTab("books");
  const [lo, hi] = chapterRange(b, c);
  let rows = "";
  for (let v = lo; v < hi; v++) {
    const n = refCount(v);
    rows += `<div class="vline" data-v="${v}"><span class="n">${v - lo + 1}</span><span class="t">${esc(text(v))}</span>${n ? `<span class="badge" style="align-self:flex-start;background:var(--chip)">${n}</span>` : ""}</div>`;
  }
  view.innerHTML = `<div class="row between"><a class="btn" href="#/books/${b}">‹ ${esc(book.name)}</a>
    <span class="row">${c > 1 ? `<a class="btn" href="#/books/${b}/${c - 1}">‹</a>` : ""}${c < book.chapters.length ? `<a class="btn" href="#/books/${b}/${c + 1}">›</a>` : ""}</span></div>
    <h1 style="margin:10px 0 4px">${esc(book.name)} ${c}</h1><p class="small muted">Tap a verse to see its cross-references.</p>
    <section class="card" style="padding:4px 16px">${rows}</section>`;
  view.onclick = e => { const v = e.target.closest("[data-v]"); if (v) location.hash = `#/explore/${v.dataset.v}`; };
}

// ---------- Saved ----------
function renderSaved() {
  setTab("saved");
  view.innerHTML = `<h1>Saved</h1>` + (saved.length ? `<section class="card">${saved.map((x, i) =>
    `<div class="ref-item"><div class="row"><a href="#/conn/${x.s}/${x.t}" class="spacer"><div class="name">${esc(label(x.s))} → ${esc(label(x.t))}</div>
     <p class="snip">${esc(text(x.t))}</p></a><button class="icon" data-del="${i}" aria-label="Remove">✕</button></div></div>`).join("")}</section>`
    : `<p class="empty">No saved connections yet.<br>Open any cross-reference and tap ☆ to keep it here.</p>`);
  view.onclick = e => { const d = e.target.closest("[data-del]"); if (d) { const x = saved[+d.dataset.del]; toggleSaved(x.s, x.t); renderSaved(); } };
}

// ---------- Settings ----------
function renderSettings() {
  setTab("settings");
  const has = !!store.get("bc2.apikey", "");
  view.innerHTML = `<h1>Settings</h1>
    <section class="card"><h2>Claude API key (optional)</h2>
      <p class="small muted">Used only for the “Analyze this connection” button. The key is stored in this browser on this device only and sent only to api.anthropic.com. Never enter a key on a device you don't control. Everything else works without it.</p>
      <input id="k" type="password" placeholder="sk-ant-…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Anthropic API key">
      <div class="row" style="margin-top:8px"><button class="primary" id="ksave">Save key</button>${has ? `<button id="kdel">Remove key</button>` : ""}</div>
      <p id="kmsg" class="small muted">${has ? "A key is saved on this device." : ""}</p></section>
    <section class="card small"><h2>About the data</h2>
      <p><strong>Text:</strong> the Douay-Rheims Bible, Challoner revision — all 73 books of the Catholic canon (public domain).</p>
      <p><strong>Cross-references:</strong> built from the scripture citations inside historical Catholic commentary, each note tied to a Douay-Rheims verse: Haydock's Catholic Bible Commentary (which carries most of Challoner's notes), the 1609 Douai Annotations, the original Douay-Rheims marginal references printed beside the verses (1582/1610), Aquinas's <em>Catena Aurea</em> on the Gospels, Aquinas's <em>Summa Theologica</em> and the <em>Catechism of the Council of Trent</em> (verses cited or quoted together in one argument are linked, as \"cited together\"), Church Fathers and medieval writers (about 17,000 excerpts from the open Commentaries-Database that cite another passage), MacEvilly's <em>Exposition of the Epistles</em>, and Cornelius à Lapide (only the English volumes: Matthew, Mark, Luke, John, 1 John, 1–2 Corinthians, Galatians). A link's strength is how many times it is cited. When a note cites only a whole chapter, the app picks the verse in that chapter whose wording best fits the note, shows it as \"approximate\", and skips the link when no verse fits clearly.</p>
      <p><strong>Good to know:</strong> the links were extracted by software from old commentary, so this is a reading aid, not an official list. Citations that name only a chapter are not included, and many verses have no note that cites elsewhere. The deuterocanonical books are included, but they have fewer links than the rest.</p>
      <p class="muted">Public-domain text and commentary files via the <a style="text-decoration:underline" href="https://github.com/CodeBlue519/drb">drb</a> project.</p></section>
    <section class="card small"><h2>Install</h2><p>On iPhone: open this page in Safari, tap Share, then <strong>Add to Home Screen</strong>. It then opens full-screen and works offline.</p></section>`;
  view.onclick = null;
  view.querySelector("#ksave").onclick = () => {
    const v = view.querySelector("#k").value.trim(); if (!v) return;
    store.set("bc2.apikey", v); renderSettings();
  };
  const d = view.querySelector("#kdel"); if (d) d.onclick = () => { store.del("bc2.apikey"); renderSettings(); };
}

function attribution() {
  return `<footer class="attr">Douay-Rheims (Challoner) · links from Haydock, Douai 1609 &amp; margins, Aquinas, Lapide, MacEvilly, Church Fathers, Trent Catechism</footer>`;
}

// ---------- Router ----------
function route() {
  const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const n = i => parseInt(parts[i], 10);
  document.querySelectorAll(".modal").forEach(m => m.remove());
  stopSphere();
  const same = view.dataset.route === location.hash;
  view.dataset.route = location.hash;
  switch (parts[0]) {
    case "conn": renderConnection(n(1), n(2)); break;
    case "map": renderMap(); break;
    case "sphere": parts[1] === "v" ? renderSphere("verse", n(2)) : renderSphere("books"); break;
    case "books": parts.length === 1 ? renderBooks() : parts.length === 2 ? renderBook(n(1)) : renderChapter(n(1), n(2)); break;
    case "saved": renderSaved(); break;
    case "settings": renderSettings(); break;
    default: renderExplore(parts[0] === "explore" && parts[1] != null ? n(1) : null);
  }
  if (!same) { window.scrollTo(0, 0); }
}

(async function init() {
  try {
    await loadStore();
    document.getElementById("loading").hidden = true;
    document.getElementById("tabs").hidden = false;
    window.addEventListener("hashchange", route);
    window.addEventListener("resize", () => { if (location.hash.startsWith("#/map")) { const c = document.getElementById("arc"); if (c) drawArc(c); } });
    route();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  } catch (e) {
    const el = document.getElementById("loadError");
    el.hidden = false; el.textContent = "Couldn't load the data (" + e.message + "). Check your connection and reload.";
    document.querySelector("#loading .spinner").style.display = "none";
  }
})();
