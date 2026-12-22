"use strict";
/* Bible Connections — static web app. Douay-Rheims (Challoner) text, 73 books. Cross-references are built from the citations in historical Catholic commentary (Haydock, Douai 1609 and margins, Aquinas Catena Aurea and Summa, Lapide, the Trent Catechism, the Fathers, Bellarmine, MacEvilly, MacRory) and the readings of the traditional Roman Missal. */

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
            offsets: null, u16: null, pk: null, i16: null, base16: 0, matrix: [] };

async function loadStore() {
  const [bible, buf, matrix] = await Promise.all([
    fetch("data/bible.json").then(r => { if (!r.ok) throw new Error("bible.json " + r.status); return r.json(); }),
    fetch("data/links.bin").then(r => { if (!r.ok) throw new Error("links.bin " + r.status); return r.arrayBuffer(); }),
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
  const nLinks = S.offsets[S.offsets.length - 1];
  S.pk = new Uint32Array(buf, base, nLinks); S.u16 = new Uint16Array(buf, base + nLinks * 4, nLinks);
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
  for (let k = S.offsets[i]; k < S.offsets[i + 1]; k++) { const p = S.pk[k]; out.push({ target: S.u16[k], votes: p & 15, src: (p >> 4) & 0xfffff, approx: (p >> 24) & 1, dir: (p >> 25) & 3 }); }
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
  else if (ts && !tt) relationship = "This runs from the Old Testament into the New: the pattern readers most often associate with promise and fulfillment, quotation, or a New Testament writer echoing earlier Scripture.";
  else if (!ts && tt) relationship = "This runs from the New Testament back into the Old: the kind of link where a New Testament writer quotes, alludes to, or draws on earlier Scripture.";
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
/* The five glass colours of the Gothic windows, one per family of books. */
const FAMILY = ["Law and history", "Wisdom", "Prophets", "Gospels and Acts", "Epistles and Apocalypse"];
const GLASS = ["#f3b62f", "#2fa862", "#9560e6", "#e42c40", "#4b9cf7"];
/* The map and sphere have no backdrop of their own, so their ink follows the page: glowing glass by night, stained ink on stone by day. */
const night = { get matches() { return THEME.night; } };                 // see theme.js
const paint = () => night.matches
  ? { c: GLASS, blend: "lighter", text: "#eef1fb", halo: "rgba(9,14,33,.92)", cross: "#7f90d8", centre: "#ffffff", glow: .22, gain: 1 }
  : { c: ["#a86c00", "#1d7a44", "#6a3bb0", "#bd1830", "#1a5cbd"], blend: "multiply", text: "#141b33", halo: "rgba(233,236,236,.94)", cross: "#5b6a9c", centre: "#141b33", glow: .13, gain: 1.35 };
const fam = b => b >= 51 ? 4 : b >= 46 ? 3 : b >= 44 ? 0 : b >= 26 ? 2 : b >= 19 ? 1 : 0;
const familyList = () => `<ul class="families">${FAMILY.map((n, i) => `<li class="fam${i}"><i></i>${n}</li>`).join("")}</ul>`;
const plural = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? "" : "s"}`;
const CHEV = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d === "l" ? "M15 4l-8 8 8 8" : d === "r" ? "M9 4l8 8-8 8" : "M4 8l8 8 8-8"}"/></svg>`;
function setTab(name) {
  document.querySelectorAll("#tabs a[data-tab]").forEach(a => { const on = a.dataset.tab === name; a.classList.toggle("on", on); on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
}

function refRow(source, r) {
  const b = loc(r.target).book;
  return `<a class="ref-item fam${fam(b)}" href="#/conn/${source}/${r.target}">
    <span class="name"><i class="pane"></i>${esc(label(r.target))}</span><span class="by">${esc(srcNames(r.src))}${r.votes > 1 ? `, ${r.votes} times` : ""}</span>
    <p class="snip">${esc(text(r.target))}</p></a>`;
}

// ---------- The rose window ----------
/* 73 lights around the wheel, one per book in canon order from the top, clockwise. Each light has five panes; more panes are lit,
   from the centre outward, the more links the verse has with that book. The roundel at the rim marks any link at all. */
const ROSE = (() => {
  const breaks = new Set([19, 26, 44, 46, 51]), gap = 2.6, w = (360 - gap * (breaks.size + 1)) / 73, a0 = []; let a = gap / 2;
  for (let b = 0; b < 73; b++) { if (breaks.has(b)) a += gap; a0.push(a); a += w; }   // tools/nave/carve.py cuts the stone to these same angles
  const R = [65, 84, 103, 123, 144, 166], pt = (r, d) => { const t = (d - 90) * Math.PI / 180; return `${(200 + r * Math.cos(t)).toFixed(2)} ${(200 + r * Math.sin(t)).toFixed(2)}`; };
  const pane = (b, k) => { const s = a0[b], e = s + w; return `M${pt(R[k], s)}L${pt(R[k + 1], s)}A${R[k + 1]} ${R[k + 1]} 0 0 1 ${pt(R[k + 1], e)}L${pt(R[k], e)}A${R[k]} ${R[k]} 0 0 0 ${pt(R[k], s)}Z`; };
  const hash = n => { n = Math.imul(n ^ 0x5bd1, 0x27d4eb2d); n ^= n >>> 15; n = Math.imul(n, 0x85ebca6b); return ((n ^ n >>> 13) >>> 0) / 4294967296; };
  const roundel = b => { const t = (a0[b] + w / 2 - 90) * Math.PI / 180; return [200 + 183 * Math.cos(t), 200 + 183 * Math.sin(t)]; };
  let dark = "";
  for (let b = 0; b < 73; b++) {
    for (let k = 0; k < 5; k++) dark += `<path d="${pane(b, k)}" fill="hsl(${218 + 16 * hash(b * 7 + k)} ${62 + 16 * hash(b + k * 91)}% ${15 + 13 * hash(b * 13 + k * 5)}%)"/>`;
    const [x, y] = roundel(b); dark += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.6" fill="hsl(226 60% ${17 + 8 * hash(b * 3)}%)"/>`;
  }
  const at = (x, y) => { // point in the 400-unit window -> book, or null
    const dx = x - 200, dy = y - 200, r = Math.hypot(dx, dy); if (r < 60 || r > 199) return null;
    const d = (Math.atan2(dy, dx) * 180 / Math.PI + 450) % 360; let best = 0, bd = 999;
    for (let b = 0; b < 73; b++) { const q = Math.abs(((d - a0[b] - w / 2 + 540) % 360) - 180); if (q < bd) { bd = q; best = b; } }
    return best;
  };
  return { pane, hash, roundel, dark, at };
})();
const glassLevel = n => n >= 8 ? 5 : n >= 4 ? 4 : n >= 2 ? 3 : 2;
function roseSVG(counts, own, fresh, desc) {
  let lit = "";
  for (const [b, n] of counts) {
    const c = GLASS[fam(b)], L = glassLevel(n), [x, y] = ROSE.roundel(b);
    for (let k = 0; k < L; k++) lit += `<path class="lit" data-b="${b}" style="--r:${k}" d="${ROSE.pane(b, k)}" fill="color-mix(in oklab, ${c}, ${ROSE.hash(b * 31 + k) > .5 ? "#fff" : "#1a1030"} ${Math.round(24 * ROSE.hash(b * 17 + k * 3))}%)"/>`;
    lit += `<circle class="lit" data-b="${b}" style="--r:5" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="5.6" fill="${c}"/>`;
  }
  const o = own == null ? null : ROSE.roundel(own);
  const lamp = o ? `<circle cx="${o[0].toFixed(1)}" cy="${o[1].toFixed(1)}" r="7.6" fill="none" stroke="${night.matches ? "#ffe9b8" : "#fff"}" stroke-width="2.2"/>` : "";
  return `<svg viewBox="0 0 400 400" role="img" aria-label="${esc(desc)}">
    <defs><filter id="glow" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="5"/></filter>
    <radialGradient id="ocu" cx=".5" cy=".42"><stop offset="0" stop-color="#2f56b8"/><stop offset=".55" stop-color="#1a3183"/><stop offset="1" stop-color="#0b1545"/></radialGradient></defs>
    <circle cx="200" cy="200" r="198" fill="#070c26"/>${ROSE.dark}<circle cx="200" cy="200" r="61" fill="url(#ocu)"/>
    <g class="lights${fresh ? " fresh" : ""}">${lit}<image href="stone/rose-${night.matches ? "night" : "day"}.webp" width="400" height="400"/>
      <g class="spill" filter="url(#glow)">${lit}</g></g>${lamp}
    <text class="n" x="200" y="203"></text><text class="l" x="200" y="233"></text></svg>`;
}

/* One lancet per family. Its five medallions light from the foot upward as the verse has more links there. */
const FAM_SHORT = ["Law, history", "Wisdom", "Prophets", "Gospels, Acts", "Epistles"];
function lancet(f, n) {
  const L = !n ? 0 : n >= 24 ? 5 : n >= 12 ? 4 : n >= 6 ? 3 : n >= 3 ? 2 : 1; let s = "";
  for (let k = 0; k < 5; k++) {
    const y = 126 - 23 * (k + 1), on = k < L, blue = i => `hsl(${219 + 14 * ROSE.hash(f * 41 + k * 7 + i)} 66% ${16 + 13 * ROSE.hash(f * 13 + k * 5 + i)}%)`;
    const side = i => on ? `color-mix(in oklab, ${GLASS[f]} ${[70, 52, 60, 78][i]}%, #15225e)` : blue(i);
    s += `<path d="M7 ${y}H30V${y + 11.5}H7Z" fill="${side(0)}"/><path d="M30 ${y}H53V${y + 11.5}H30Z" fill="${side(1)}"/><path d="M7 ${y + 11.5}H30V${y + 23}H7Z" fill="${side(3)}"/><path d="M30 ${y + 11.5}H53V${y + 23}H30Z" fill="${side(2)}"/><circle cx="30" cy="${y + 11.5}" r="9.200" fill="${on ? GLASS[f] : blue(5)}"/>`;
  }
  return `<svg viewBox="0 0 60 130" aria-hidden="true"><clipPath id="lh${f}"><path d="M5 127V40A42 42 0 0 1 30 7A42 42 0 0 1 55 40V127Z"/></clipPath><g clip-path="url(#lh${f})">${s}</g><image href="stone/lancet-${night.matches ? "night" : "day"}.webp" width="60" height="130"/></svg>`;
}

// ---------- Explore ----------
const ex = { filter: "all", sort: "votes", shown: 60, book: null, fam: null };
let lastExploreVerse = -1;

function renderExplore(idx) {
  if (idx == null || isNaN(idx) || idx < 0 || idx >= S.total) idx = store.get("bc2.verse", defaultVerse());
  if (!(idx >= 0 && idx < S.total)) idx = defaultVerse();
  store.set("bc2.verse", idx);
  const fresh = idx !== lastExploreVerse;
  if (fresh) { ex.shown = 60; ex.book = ex.fam = null; lastExploreVerse = idx; }
  setTab("explore");
  const all = refs(idx), here = loc(idx).book, counts = new Map();
  all.forEach(r => { const b = loc(r.target).book; counts.set(b, (counts.get(b) || 0) + 1); });
  const linked = [...counts].sort((a, b) => a[0] - b[0]), byFam = FAMILY.map((_, f) => linked.reduce((a, [b, n]) => a + (fam(b) === f ? n : 0), 0));
  view.innerHTML = `<div class="explore">
    <div class="window-col"><div class="window">${roseSVG(linked, here, fresh, `Window of the 73 books. ${label(idx)} links to ${plural(linked.length, "book")}. The book menu beside the list does the same job.`)}</div>
      <div class="lancets" role="group" aria-label="Families of books">${FAMILY.map((n, f) => `<button data-fam="${f}" aria-label="${n}, ${plural(byFam[f], "link")}" ${byFam[f] ? "" : "disabled"}>${lancet(f, byFam[f])}<span>${n}</span></button>`).join("")}</div></div>
    <div><form id="jump" class="find" autocomplete="off">
        <input id="q" type="search" placeholder="A verse, word or phrase" enterkeyhint="go" aria-label="Find a verse, word or phrase"><button class="primary" type="submit">Go</button></form>
      <p id="jumpErr" class="err small" role="alert" hidden>No verse by that name. Try “John 3:16” or “1 Cor 13:4”.</p>
      <div class="row between" style="margin-top:20px"><button class="hero-ref" data-act="picker" aria-label="${esc(label(idx))}, choose another verse">${esc(label(idx))} ${CHEV("d")}</button>
        <span class="row" style="gap:6px"><button class="step" data-act="prev" aria-label="Previous verse" ${idx === 0 ? "disabled" : ""}>${CHEV("l")}</button><button class="step" data-act="next" aria-label="Next verse" ${idx === S.total - 1 ? "disabled" : ""}>${CHEV("r")}</button></span></div>
      <p class="verse-text${text(idx).length > 210 ? " long" : ""}">${esc(text(idx))}</p>
      <div class="row wrap"><a class="btn" href="#/books/${here}/${loc(idx).chapter}">Read the chapter</a>${all.length ? `<a class="btn" href="#/sphere/v/${idx}">See it in 3D</a>` : ""}</div>
      <div class="controls"><div class="seg" role="group" aria-label="Testament">${[["all", "All"], ["ot", "Old Testament"], ["nt", "New Testament"]].map(([k, n]) => `<button data-filter="${k}">${n}</button>`).join("")}</div>
        <div class="row"><select id="bookSel" aria-label="Book"><option value="">Every book</option>${linked.map(([b, n]) => `<option value="${b}">${esc(S.books[b].name)} (${n})</option>`).join("")}</select>
        <select id="sort" aria-label="Order"><option value="votes">Most cited</option><option value="canon">Bible order</option></select></div></div>
      <div id="links"></div>${attribution()}</div></div>`;
  const svg = view.querySelector(".window svg"), lights = svg.querySelector(".lights"), n = svg.querySelector(".n"), l = svg.querySelector(".l");
  const show = b => {
    const g = b == null ? ex.fam : null, any = b != null || g != null, c = b != null ? counts.get(b) || 0 : g != null ? byFam[g] : all.length;
    n.textContent = b != null ? S.books[b].name : g != null ? FAM_SHORT[g] : c.toLocaleString(); n.classList.toggle("name", any);
    l.textContent = !any ? (c === 1 ? "link" : "links") : c ? plural(c, "link") : "no links";
    lights.classList.toggle("dim", any);
    lights.querySelectorAll(".lit").forEach(p => p.classList.toggle("sel", b != null ? +p.dataset.b === b : fam(+p.dataset.b) === g));
  };
  const list = () => {
    let rows = all;
    if (ex.book != null) rows = rows.filter(r => loc(r.target).book === ex.book);
    else if (ex.fam != null) rows = rows.filter(r => fam(loc(r.target).book) === ex.fam);
    else if (ex.filter !== "all") rows = rows.filter(r => isOT(loc(r.target).book) === (ex.filter === "ot"));
    if (ex.sort === "canon") rows = rows.slice().sort((a, b) => a.target - b.target);
    view.querySelectorAll("[data-filter]").forEach(b => b.setAttribute("aria-pressed", ex.book == null && ex.fam == null && ex.filter === b.dataset.filter));
    view.querySelector(".lancets").classList.toggle("dim", ex.fam != null); view.querySelectorAll("[data-fam]").forEach(b => b.setAttribute("aria-pressed", ex.fam === +b.dataset.fam));
    view.querySelector("#bookSel").value = ex.book == null ? "" : ex.book; view.querySelector("#sort").value = ex.sort;
    view.querySelector("#links").innerHTML = rows.slice(0, ex.shown).map(r => refRow(idx, r)).join("") +
      (rows.length > ex.shown ? `<button data-act="more" style="width:100%">Show ${Math.min(60, rows.length - ex.shown)} more</button>` : "") ||
      `<p class="empty">${all.length ? "No links in this part of the Bible. Choose All to see the rest." : "None of the commentaries here ties this verse to another. Step to the next verse, or read the chapter to see which verses have links."}</p>`;
    show(ex.book);
  };
  list();
  const hit = e => { const r = svg.getBoundingClientRect(), b = ROSE.at((e.clientX - r.left) / r.width * 400, (e.clientY - r.top) / r.height * 400); return b; };
  svg.onpointermove = e => { if (e.pointerType === "mouse") { const b = hit(e); show(b == null ? ex.book : b); } };
  svg.onpointerleave = () => show(ex.book);
  svg.onclick = e => { const b = hit(e); ex.fam = null; ex.book = b == null || b === ex.book || !counts.has(b) ? null : b; ex.shown = 60; list(); if (b != null && !counts.has(b)) show(b); };
  view.querySelector("#jump").onsubmit = e => {
    e.preventDefault();
    const typed = view.querySelector("#q").value.trim(), found = parseReference(typed);
    if (found == null && typed && !/\d\s*$/.test(typed)) { location.hash = searchURL(typed); return; }   // not a reference: search the text
    if (found == null) { view.querySelector("#jumpErr").hidden = false; return; }
    if (found === idx) renderExplore(idx); else location.hash = `#/explore/${found}`;
  };
  view.querySelector("#sort").onchange = e => { ex.sort = e.target.value; ex.shown = 60; list(); };
  view.querySelector("#bookSel").onchange = e => { ex.book = e.target.value === "" ? null : +e.target.value; ex.fam = null; ex.shown = 60; list(); };
  view.onclick = e => {
    const f = e.target.closest("[data-filter]"); if (f) { ex.filter = f.dataset.filter; ex.book = ex.fam = null; ex.shown = 60; list(); return; }
    const g = e.target.closest("[data-fam]"); if (g) { ex.fam = ex.fam === +g.dataset.fam ? null : +g.dataset.fam; ex.book = null; ex.shown = 60; list(); return; }
    const a = e.target.closest("[data-act]"); if (!a) return;
    if (a.dataset.act === "prev") location.hash = `#/explore/${idx - 1}`;
    if (a.dataset.act === "next") location.hash = `#/explore/${idx + 1}`;
    if (a.dataset.act === "more") { ex.shown += 60; list(); }
    if (a.dataset.act === "picker") openPicker(idx);
  };
}

function openPicker(idx) {
  const l = loc(idx);
  const m = document.createElement("div");
  m.className = "modal";
  m.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="Choose a verse"><h2>Choose a verse</h2>
    <div class="grid"><select id="pb" aria-label="Book">${S.books.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join("")}</select>
    <select id="pc" aria-label="Chapter"></select><select id="pv" aria-label="Verse"></select></div>
    <div class="row"><button class="spacer" id="pcancel">Cancel</button><button class="primary spacer" id="pgo">Open verse</button></div></div>`;
  document.body.appendChild(m);
  const pb = m.querySelector("#pb"), pc = m.querySelector("#pc"), pv = m.querySelector("#pv");
  const fillC = (c) => { pc.innerHTML = S.books[+pb.value].chapters.map((_, i) => `<option>${i + 1}</option>`).join(""); pc.value = c; fillV(1); };
  const fillV = (v) => { pv.innerHTML = S.books[+pb.value].chapters[+pc.value - 1].map((_, i) => `<option>${i + 1}</option>`).join(""); pv.value = v; };
  pb.value = l.book; fillC(l.chapter); fillV(l.verse);
  pb.onchange = () => fillC(1); pc.onchange = () => fillV(1);
  const close = () => { m.remove(); const h = view.querySelector(".hero-ref"); if (h) h.focus({ preventScroll: true }); };
  m.onkeydown = e => { if (e.key === "Escape") close(); };
  pb.focus();
  m.onclick = e => { if (e.target === m) close(); };
  m.querySelector("#pcancel").onclick = close;
  m.querySelector("#pgo").onclick = () => { const i = indexOf(+pb.value, +pc.value, +pv.value); close(); if (i != null) location.hash = `#/explore/${i}`; };
}

// ---------- Connection / analysis ----------
const conn = { context: false, ai: "", aiErr: "", aiLoading: false, key: "" };

function vcard(i, stems, ctx) {
  const l = loc(i), [lo, hi] = chapterRange(l.book, l.chapter);
  const from = ctx ? Math.max(lo, i - 2) : i, to = ctx ? Math.min(hi - 1, i + 2) : i;
  let body = "";
  for (let v = from; v <= to; v++) {
    const n = ctx ? `<sup>${loc(v).verse}</sup>` : "";
    body += v === i ? `<p>${n}${highlight(text(v), stems)}</p>` : `<p class="ctx">${n}${esc(text(v))}</p>`;
  }
  return `<section class="vcard fam${fam(l.book)}"><h2 class="serif"><a href="#/explore/${i}">${esc(label(i))}</a></h2>${body}</section>`;
}

function renderConnection(s, t) {
  if ([s, t].some(x => isNaN(x) || x < 0 || x >= S.total)) return renderExplore();
  setTab("explore");
  const a = analyze(s, t);
  if (key(s, t) !== conn.key) { conn.key = key(s, t); conn.notes = []; conn.ai = ""; conn.aiErr = ""; conn.aiLoading = false; conn.context = false; }
  const sI = a.sB.info, tI = a.tB.info, both = (x, y) => x === y ? esc(x) : `${esc(x)} and ${esc(y)}`;
  const hasKey = !!store.get("bc2.apikey", "");
  view.innerHTML = `
    <div class="row between"><a href="#/explore/${s}" class="btn quiet">${esc(label(s))}, all links</a>
      <div class="row"><button data-act="save" aria-pressed="${isSaved(s, t)}">${isSaved(s, t) ? "Saved" : "Save"}</button><button data-act="share">Share</button></div></div>
    <div class="pair">${vcard(s, a.sharedStems, conn.context)}${vcard(t, a.sharedStems, conn.context)}</div>
    <p><button data-act="ctx" class="quiet" aria-pressed="${conn.context}">${conn.context ? "Hide surrounding verses" : "Show surrounding verses"}</button></p>
    <div class="detail"><div>
      <section id="notes"><h2>Why they are linked</h2><p class="muted">Opening the commentary…</p></section>
      <section style="margin-top:34px"><h2>Ask Claude about this pair</h2>
        ${conn.ai ? `<div class="ai">${mdLite(conn.ai)}</div>` : ""}${conn.aiErr ? `<p class="err" role="alert">${esc(conn.aiErr)}</p>` : ""}
        ${hasKey ? `<p style="margin-top:12px"><button class="primary" data-act="ai" ${conn.aiLoading ? "disabled" : ""}>${conn.aiLoading ? "Analyzing…" : conn.ai ? "Analyze again" : "Analyze this connection"}</button></p>
          <p class="small muted">Sends these two verses, the commentary excerpts and the facts on this page to Anthropic, using the API key saved in this browser.</p>`
          : `<p class="muted" style="margin-top:8px">Optional. Add your own Anthropic API key in <a class="text" href="#/settings">Settings</a> to get a written analysis.</p>`}</section></div>
      <section><h2>About this link</h2><p class="muted" style="margin-top:10px">${esc(a.relationship)}</p>
      <dl class="stats">
        <dt>Strength</dt><dd>${a.strength}, ${a.src === 512 ? "paired" : "cited"} ${a.votes === 1 ? "once" : a.votes >= 15 ? "15 times or more" : a.votes + " times"}</dd>
        <dt>Cited in</dt><dd>${esc(srcNames(a.src))}</dd>
        ${a.approx ? `<dt>Match</dt><dd>Approximate. The commentary names only a chapter, or comments on a longer passage, so the closest verse was chosen.</dd>` : ""}
        <dt>Rank</dt><dd>${a.rank} of ${a.totalRefs} for ${esc(label(s))}</dd>
        <dt>Direction</dt><dd>${a.dir === 0 ? (a.src === 512 ? "None. The Church reads the two passages at the same Mass." : "None. The two passages are cited together.") : a.dir === 3 ? "Both ways. Commentary on each verse cites the other." : a.dir === 2 ? "Commentary on " + esc(label(t)) + " cites " + esc(label(s)) : "Commentary on " + esc(label(s)) + " cites " + esc(label(t))}</dd>
        <dt>Kind</dt><dd>${both(sI.genre, tI.genre)}</dd>
        <dt>Authors</dt><dd>${both(sI.author, tI.author)}</dd>
        ${a.yearsApart != null ? `<dt>Written</dt><dd>${both(yearLabel(sI.year), yearLabel(tI.year))}${a.yearsApart ? `, about ${a.yearsApart} years apart` : ""}</dd>` : ""}
        <dt>Chapters</dt><dd>${plural(a.chapterLinks, "link")} between these two chapters</dd>
        ${a.sharedTerms.length ? `<dt>Shared words</dt><dd class="terms">${a.sharedTerms.map(esc).join(", ")}</dd>` : ""}
      </dl>
      <p class="small muted">Authors and dates are the traditional ones, given roughly.</p>
      <div class="row wrap"><a class="btn" href="#/explore/${t}">Links from ${esc(label(t))}</a><a class="btn" href="#/sphere/v/${s}">See it in 3D</a></div></section></div>`;
  fillNotes(s, t);
  view.onclick = async e => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    if (b.dataset.act === "ctx") { conn.context = !conn.context; renderConnection(s, t); }
    if (b.dataset.act === "save") { toggleSaved(s, t); renderConnection(s, t); }
    if (b.dataset.act === "share") shareText(s, t, a);
    if (b.dataset.act === "ai") runAI(s, t, a);
  };
}
const key = (s, t) => `${s}-${t}`;
const SRC_NAME = { H: "Haydock's Catholic Bible Commentary", D: "Douai Annotations (1609)", A: "Aquinas, Catena Aurea", L: "Cornelius à Lapide", M: "Original Douay-Rheims marginal references (1582/1610)", S: "Aquinas, Summa Theologica", T: "Catechism of the Council of Trent", F: "Church Fathers and medieval writers", E: "MacEvilly, Exposition of the Epistles", J: "MacEvilly, Exposition of the Gospels", P: "The traditional Roman Missal", B: "St. Robert Bellarmine, Commentary on the Psalms", G: "St. Gregory the Great, Morals on the Book of Job", U: "St. Augustine, Expositions on the Psalms", R: "MacRory, The Gospel of St. John", C: "Callan, The Four Gospels", K: "Knecht, A Practical Commentary on Holy Scripture" };
const SRC_SHORT = { H: "Haydock", D: "Douai 1609", A: "Catena Aurea", L: "Lapide", M: "Douay margins", S: "Summa", T: "Trent Catechism", F: "Church Fathers", E: "MacEvilly", P: "Roman Missal", B: "Bellarmine", G: "Gregory the Great", U: "Augustine on the Psalms", R: "MacRory", C: "Callan", K: "Knecht" };
const srcNames = mask => [[1, "H"], [2, "D"], [4, "A"], [8, "L"], [16, "M"], [32, "S"], [64, "T"], [128, "F"], [256, "E"], [512, "P"], [1024, "B"], [2048, "G"], [4096, "U"], [8192, "R"], [16384, "C"], [32768, "K"]].filter(([b]) => mask & b).map(([, k]) => SRC_SHORT[k]).join(", ") || "—";
const NOTES = {};
async function noteShard(book) { if (!NOTES[book]) NOTES[book] = await (await fetch(`data/notes/${book}.json`)).json(); return NOTES[book]; }
async function fillNotes(s, t) {
  const el = view.querySelector("#notes"); if (!el) return;
  let shards;
  try { shards = await Promise.all([...new Set([loc(s).book, loc(t).book])].map(async b => [b, await noteShard(b)])); }
  catch { el.innerHTML = `<h2>Why they are linked</h2><p class="muted">The commentary for this book isn't on this device yet. Connect to the internet and open the link again.</p>`; return; }
  if (location.hash !== `#/conn/${s}/${t}`) return;
  const byBook = Object.fromEntries(shards);
  const parts = [];
  for (const [from, to] of [[s, t], [t, s]]) for (const [src, tx] of (byBook[loc(from).book] || {})[`${from}>${to}`] || []) parts.push({ src, from, to, tx });
  conn.notes = parts;
  el.innerHTML = `<h2>Why they are linked</h2>` + (parts.map(p => {
    let tx = p.tx.replace(/^\[(Cites the whole chapter|MacEvilly's commentary|Knecht comments)[^\]]*\]\s*/, ""), who = SRC_NAME[p.src], where;
    let m = p.src === "F" && tx.match(/^([^:]{2,60}): (.*)$/s); if (m) { who = m[1]; tx = m[2]; }
    if (/^\[Cites this passage/.test(tx)) tx = tx.slice(1, -1);
    m = "STP".includes(p.src) && tx.match(/^\[([^\]]+)\]\s*(.*)$/s);
    if (m) { where = m[1].replace(/^Summa |^Catechism of Trent, /, ""); tx = m[2]; }
    where = p.src === "P" ? `Read at the same Mass: ${where}` : where ? `${where}, citing both passages` : `On ${label(p.from)}, citing ${label(p.to)}`;
    return `<blockquote class="quote"><header>${esc(who)}</header><p>${esc(tx)}</p><footer>${esc(where)}</footer></blockquote>`;
  }).join("") || `<p class="muted">No excerpt is stored for this link.</p>`);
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
  view.innerHTML = `<h1>Every book, joined</h1>
    <p class="lede">The Bible runs left to right, Genesis to the Apocalypse. An arc joins two books that the commentators cite together; the stronger the line, the more often they do.</p>
    <div class="seg" role="group" aria-label="Which links">${[["all", "All links"], ["oo", "OT - OT"], ["nn", "NT - NT"], ["x", "OT - NT"]]
      .map(([k, n]) => `<button data-f="${k}" aria-pressed="${mapState.filter === k}">${n}</button>`).join("")}</div>
    <div class="glass"><canvas id="arc" role="img" aria-label="Arc diagram of links between the 73 books. Choose a book from the menu below for its figures."></canvas></div>${familyList()}
    <div class="panel"><select id="mapBook" aria-label="Book" style="max-width:320px"><option value="">Choose a book, or tap the map</option>${S.books.map(b => `<option value="${b.id}">${esc(b.name)}</option>`).join("")}</select><div id="panel"></div></div>`;
  const canvas = view.querySelector("#arc"), pickB = view.querySelector("#mapBook");
  const choose = b => { mapState.sel = b; drawArc(canvas); panel(); };
  drawArc(canvas); if (document.fonts) document.fonts.ready.then(() => canvas.isConnected && drawArc(canvas));
  canvas.onclick = e => {
    const r = canvas.getBoundingClientRect(), f = (e.clientX - r.left) / r.width, starts = bookFractions();
    let hit = 0; for (let i = 0; i < starts.length; i++) if (starts[i] <= f) hit = i;
    choose(mapState.sel === hit ? null : hit);
  };
  pickB.onchange = () => choose(pickB.value === "" ? null : +pickB.value);
  view.onclick = e => { const f = e.target.closest("[data-f]"); if (f) { mapState.filter = f.dataset.f; view.querySelectorAll("[data-f]").forEach(b => b.setAttribute("aria-pressed", b === f)); drawArc(canvas); } const j = e.target.closest("[data-sel]"); if (j) choose(+j.dataset.sel); };
  panel();
  function panel() {
    const el = view.querySelector("#panel"), sel = mapState.sel; pickB.value = sel == null ? "" : sel;
    if (sel == null) { el.innerHTML = ""; return; }
    el.innerHTML = `<div style="max-width:560px;margin-top:22px"><h2>${esc(S.books[sel].name)}</h2><p class="muted">${bookTotals(sel)}</p>${topBooks(sel)}
      <p style="margin-top:18px"><a class="btn primary" href="#/books/${sel}">Open ${esc(S.books[sel].name)}</a></p></div>`;
  }
}
const bookTotals = b => `${plural(S.matrix[b].reduce((a, c) => a + c, 0), "link")}. Most often joined to:`;
const topBooks = b => S.matrix.map((_, j) => [j, S.matrix[b][j]]).filter(x => x[0] !== b && x[1]).sort((x, y) => y[1] - x[1]).slice(0, 6)
  .map(([j, n]) => `<button class="link tally fam${fam(j)}" data-sel="${j}"><span><i class="pane"></i>${esc(S.books[j].name)}</span><span class="muted">${n.toLocaleString()}</span></button>`).join("");
function bookFractions() { let run = 0; return S.books.map(b => { const f = run / S.total; run += b.verseCount; return f; }); }
function drawArc(canvas) {
  const dpr = window.devicePixelRatio || 1, W = canvas.clientWidth, H = canvas.clientHeight;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const ctx = canvas.getContext("2d"); ctx.scale(dpr, dpr);
  const starts = bookFractions(), m = S.matrix, baseY = H - 46, sel = mapState.sel, f = mapState.filter, arcs = [];
  for (let i = 0; i < m.length; i++) for (let j = i + 1; j < m.length; j++) {
    const n = m[i][j]; if (!n) continue;
    const a = isOT(i), b = isOT(j);
    if (f === "oo" && !(a && b) || f === "nn" && (a || b) || f === "x" && a === b) continue;
    if (sel != null && i !== sel && j !== sel) continue;
    arcs.push([i, j, n]);
  }
  arcs.sort((x, y) => y[2] - x[2]); arcs.length = Math.min(arcs.length, 900);
  const maxN = arcs.length ? arcs[0][2] : 1, end = i => i + 1 < starts.length ? starts[i + 1] : 1;
  const P = paint(), C = P.c;
  ctx.globalCompositeOperation = sel == null ? P.blend : "source-over";
  const slot = (i, j) => (starts[i] + (end(i) - starts[i]) * (.12 + .76 * ((j * 29 % 73) / 73))) * W;   // spread the feet of the arcs along the book
  for (let k = arcs.length - 1; k >= 0; k--) {
    const [i, j, n] = arcs[k], x1 = slot(i, j), x2 = slot(j, i), h = Math.max(8, (x2 - x1) / W * (baseY - 24) * 1.16 + 10), w = Math.log(n + 1) / Math.log(maxN + 1);
    const g = ctx.createLinearGradient(x1, 0, x2, 0); g.addColorStop(0, C[fam(i === sel ? j : i)]); g.addColorStop(1, C[fam(j === sel ? i : j)]);
    ctx.globalAlpha = sel != null ? .25 + .7 * w : Math.min(1, P.gain * (.05 + .5 * w * w * w)); ctx.strokeStyle = g; ctx.lineWidth = .6 + 1.9 * w * w;
    ctx.beginPath(); ctx.moveTo(x1, baseY); ctx.bezierCurveTo(x1 + (x2 - x1) * .06, baseY - h * 1.22, x2 - (x2 - x1) * .06, baseY - h * 1.22, x2, baseY); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (night.matches && "filter" in ctx) {   // light bleeding from the glass
    const c2 = document.createElement("canvas"); c2.width = canvas.width / 2; c2.height = canvas.height / 2; c2.getContext("2d").drawImage(canvas, 0, 0, c2.width, c2.height);
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = .55; ctx.filter = `blur(${7 * dpr}px)`; ctx.drawImage(c2, 0, 0, W, H); ctx.filter = "none"; ctx.globalAlpha = 1;
  }
  ctx.globalCompositeOperation = "source-over";
  const N = night.matches, bar = (y, h, stops) => { const g = ctx.createLinearGradient(0, y, 0, y + h); stops.forEach((c, k) => g.addColorStop(k / (stops.length - 1), c)); ctx.fillStyle = g; ctx.fillRect(0, y, W, h); };
  bar(baseY, 3, N ? ["#5d6c96", "#38446c", "#10162e"] : ["#fbfaf6", "#d5d9df", "#8d97a8"]);
  ctx.fillStyle = "#070b1f"; ctx.fillRect(0, baseY + 3, W, 13);
  for (let i = 0; i < starts.length; i++) {
    const x = starts[i] * W + .6, w = Math.max((end(i) - starts[i]) * W - 1.2, .7), dim = sel != null && sel !== i;
    ctx.globalAlpha = dim ? .28 : 1; ctx.fillStyle = GLASS[fam(i)]; ctx.fillRect(x, baseY + 4, w, 11);
    const g = ctx.createLinearGradient(0, baseY + 4, 0, baseY + 15); g.addColorStop(0, "rgba(4,8,30,.62)"); g.addColorStop(.3, "rgba(4,8,30,.08)"); g.addColorStop(.62, "rgba(255,255,255,.22)"); g.addColorStop(1, "rgba(4,8,30,.34)"); ctx.fillStyle = g; ctx.fillRect(x, baseY + 4, w, 11);
    if (w > 9) { ctx.fillStyle = `rgba(4,8,30,${.1 + .22 * ROSE.hash(i * 17)})`; ctx.fillRect(x + w * (.3 + .3 * ROSE.hash(i)), baseY + 4, w * .3, 11); }
  }
  ctx.globalAlpha = 1; bar(baseY + 16, 5, N ? ["#6473a0", "#3c4871", "#0d1329"] : ["#ffffff", "#dde0e4", "#8d97a8"]);
  ctx.globalAlpha = 1; ctx.font = `14px Douay, Georgia, serif`; ctx.fillStyle = P.text;
  const put = (t, x) => { const tw = ctx.measureText(t).width / 2 + 10; ctx.textAlign = "center"; ctx.fillText(t, Math.max(tw, Math.min(W - tw, x)), H - 7); };
  if (sel != null) put(S.books[sel].name, (starts[sel] + end(sel)) / 2 * W); else { put("Old Testament", starts[46] * W / 2); put("New Testament", (starts[46] + 1) / 2 * W); }
}

// ---------- Books ----------
function renderBooks() {
  setTab("books");
  const row = b => `<a class="item" href="#/books/${b.id}"><span>${esc(b.name)}${b.alt && b.alt !== b.name ? ` <span class="alt">${esc(b.alt)}</span>` : ""}${b.deutero ? `<span class="tag">Deuterocanonical</span>` : ""}</span><span class="count">${b.chapters.length}</span></a>`;
  view.innerHTML = `<h1>The 73 books</h1><p class="lede">Modern names first, with the Douay-Rheims name in italics where it differs. The figure is the number of chapters.</p>
    <div class="shelves">${[[0], [1, 2], [3, 4]].map(col => `<div>${col.map(f => `<section class="shelf fam${f}"><h2>${FAMILY[f]}</h2>${S.books.filter(b => fam(b.id) === f).map(row).join("")}</section>`).join("")}</div>`).join("")}</div>`;
  view.onclick = null;
}
function renderBook(b) {
  const book = S.books[b]; if (!book) return renderBooks();
  setTab("books");
  const [lo, hi] = bookRange(b), info = book.info;
  const top = []; for (let v = lo; v < hi; v++) { const n = refCount(v); if (n) top.push([v, n]); }
  top.sort((x, y) => y[1] - x[1]); top.length = Math.min(8, top.length);
  view.innerHTML = `<a class="btn quiet" href="#/books">All books</a>
    <h1>${esc(book.name)}</h1><p class="lede">${book.alt && book.alt !== book.name ? `Called ${esc(book.alt)} in the Douay-Rheims. ` : ""}${info.author.startsWith("Unknown") ? "Author unknown" : `Traditionally by ${esc(info.author)}`}, ${yearLabel(info.year).replace("~", "about ")}. ${plural(book.verseCount, "verse")}.${book.deutero ? " One of the seven deuterocanonical books." : ""}</p>
    <h2>Chapters</h2><div class="grid-ch fam${fam(b)}">${book.chapters.map((_, i) => `<a href="#/books/${b}/${i + 1}">${i + 1}</a>`).join("")}</div>
    ${top.length ? `<h2>Its most linked verses</h2><div style="max-width:44em;margin-top:8px">${top.map(([v, n]) => `<a class="ref-item" href="#/explore/${v}"><span class="name">${esc(label(v))}</span><span class="by">${plural(n, "link")}</span><p class="snip">${esc(text(v))}</p></a>`).join("")}</div>` : ""}`;
  view.onclick = null;
}
function renderChapter(b, c) {
  const book = S.books[b]; if (!book || !book.chapters[c - 1]) return renderBook(b);
  setTab("books");
  const [lo, hi] = chapterRange(b, c); let rows = "";
  for (let v = lo; v < hi; v++) {
    const n = refCount(v);
    rows += `<a class="vline${v === lo ? " first" : ""}" href="#/explore/${v}"><span class="n">${v - lo + 1}</span><span class="t">${esc(text(v))}${n ? `<span class="k" aria-label="${plural(n, "link")}">${n}</span>` : ""}</span></a>`;
  }
  const nav = `<div class="row between"><a class="btn quiet" href="#/books/${b}">${esc(book.name)}, all chapters</a><span class="row" style="gap:6px">${c > 1 ? `<a class="btn step" href="#/books/${b}/${c - 1}" aria-label="Previous chapter">${CHEV("l")}</a>` : ""}${c < book.chapters.length ? `<a class="btn step" href="#/books/${b}/${c + 1}" aria-label="Next chapter">${CHEV("r")}</a>` : ""}</span></div>`;
  view.innerHTML = `<article class="reading fam${fam(b)}">${nav}<h1 style="margin:22px 0 6px">${esc(book.name)} ${c}</h1>
    <p class="muted" style="margin-bottom:26px">The coloured figure after a verse is how many passages it links to.</p>${rows}<div style="margin-top:30px">${nav}</div></article>`;
  view.onclick = null;
}

// ---------- Saved ----------
function renderSaved() {
  setTab("saved");
  view.innerHTML = `<h1>Saved connections</h1>` + (saved.length ? `<div style="max-width:44em;margin-top:20px">${saved.map((x, i) =>
    `<div class="ref-item"><a href="#/conn/${x.s}/${x.t}"><span class="name">${esc(label(x.s))} and ${esc(label(x.t))}</span><p class="snip">${esc(text(x.t))}</p></a><button class="quiet" data-del="${i}" aria-label="Remove ${esc(label(x.s))} and ${esc(label(x.t))}">Remove</button></div>`).join("")}</div>`
    : `<p class="empty">Nothing saved yet. Open any link and choose Save to keep it here. Saved connections stay in this browser.</p>`);
  view.onclick = e => { const d = e.target.closest("[data-del]"); if (d) { const x = saved[+d.dataset.del]; toggleSaved(x.s, x.t); renderSaved(); } };
}

// ---------- Settings ----------
function renderSettings() {
  setTab("settings");
  const has = !!store.get("bc2.apikey", "");
  view.innerHTML = `<h1>Settings</h1>
    <section class="prose"><h2>Day and night</h2>
      <div class="seg" id="theme" role="group" aria-label="Day and night">${[["day", "Day"], ["night", "Night"], ["clock", "By the clock"], ["device", "Match device"]].map(([k, n]) => `<button data-theme-set="${k}">${n}</button>`).join("")}</div>
      <p class="muted" id="themeNote" role="status" style="margin-top:10px"></p></section>
    <section class="prose"><h2>Claude API key</h2>
      <p class="muted">Optional, and used only when you choose “Analyze this connection”. The key stays in this browser and is sent only to api.anthropic.com. Don't enter one on a device you don't control.</p>
      <div class="find"><input id="k" type="password" placeholder="sk-ant-…" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Anthropic API key"><button class="primary" id="ksave">Save key</button></div>
      ${has ? `<p style="margin-top:12px">A key is saved in this browser. <button class="quiet" id="kdel">Remove key</button></p>` : ""}</section>
    <section class="prose"><h2>Install on your phone</h2><p>In Safari, tap Share, then <strong>Add to Home Screen</strong>. The Bible and its links work offline. Commentary excerpts work offline for any book whose links you have already opened.</p></section>
    <section class="prose"><h2>Searching the text</h2><p>Search finds every verse with a word or phrase, along with its other forms: “iron sharpens iron” finds “iron sharpeneth iron”. Put words in quotation marks to match them exactly. The text is the Douay-Rheims, so a verse you know from another Bible may be worded differently here.</p></section>
    <section class="prose"><h2>How to read the window</h2><p>Each verse has its own rose window. The 73 books run clockwise from the top, starting with Genesis. A book lights up when a commentator ties the verse to it, and more panes light with more links: two panes for one link, three for two, four for four, and all five for eight or more. The bright ring marks the verse's own book. Tap a lit book to see only its links. The five lancets beneath do the same for a whole family of books, and light from the foot upward.</p></section>
    <section class="prose"><h2>Where the links come from</h2>
      <p>The text is the Douay-Rheims Bible in Challoner's revision, all 73 books. Every link comes from a Catholic commentary that cites one passage while discussing another, or from the Church reading two passages at the same Mass:</p>
      <ul><li>Haydock's Catholic Bible Commentary</li><li>The Douai Annotations and the original printed margins (1582, 1609 and 1610)</li><li>Aquinas: the <em>Catena Aurea</em> and the <em>Summa Theologica</em></li><li>Church Fathers and medieval writers, from the open <a class="text" href="https://github.com/HistoricalChristianFaith/Commentaries-Database">Commentaries Database</a></li><li>Cornelius à Lapide, for the eight books available in English</li><li>St. Augustine and St. Robert Bellarmine on the Psalms</li><li>St. Gregory the Great on Job</li><li>MacEvilly on the Epistles and the four Gospels, Callan on the Gospels, and MacRory on St. John</li><li>Bishop Knecht's <em>Practical Commentary</em> on Bible history</li><li>The traditional Roman Missal: the Sundays, the great feasts, and the weekdays of Lent and the Ember Days. Most saints' feasts are not included yet.</li><li>The Catechism of the Council of Trent</li></ul>
      <p>Software extracted the links from old books, so treat this as a reading aid and not an official list. Where a note names only a chapter, or comments on a whole story, the closest verse was chosen and the link is marked approximate. Some verses have no links. Where an English translation may still be under copyright, the link is kept but the words are not quoted.</p>
      <p class="muted">Text and several commentary files come from the <a class="text" href="https://github.com/CodeBlue519/drb">drb</a> project. The type is TeX Gyre Schola, the closest free relative of Century Expanded, the face of the Baronius Douay-Rheims.</p></section>`;
  const showTheme = () => {
    view.querySelectorAll("[data-theme-set]").forEach(b => b.setAttribute("aria-pressed", b.dataset.themeSet === THEME.mode));
    view.querySelector("#themeNote").textContent = { day: "Always day.", night: "Always night.", clock: "Day from 7 in the morning until 7 in the evening, by the clock on this device. Night the rest of the time.", device: "Follows the light or dark setting of this device." }[THEME.mode];
  };
  showTheme();
  view.onclick = e => { const b = e.target.closest("[data-theme-set]"); if (b) { THEME.set(b.dataset.themeSet); showTheme(); } };
  view.querySelector("#ksave").onclick = () => { const v = view.querySelector("#k").value.trim(); if (v) { store.set("bc2.apikey", v); renderSettings(); } };
  const d = view.querySelector("#kdel"); if (d) d.onclick = () => { store.del("bc2.apikey"); renderSettings(); };
}

function attribution() { return `<footer class="attr">Douay-Rheims Bible, Challoner revision. <a class="text" href="#/settings">Where the links come from</a></footer>`; }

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
    case "search": { let q = parts.slice(1).join("/"); try { q = decodeURIComponent(q); } catch {} renderSearch(q); break; }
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
    THEME.onchange(() => { if (view.querySelector("canvas, .window")) route(); });   // drawn pages are redrawn; the rest is recoloured by the stylesheet
    window.addEventListener("resize", () => { if (location.hash.startsWith("#/map")) { const c = document.getElementById("arc"); if (c) drawArc(c); } });
    route();
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  } catch (e) {
    const el = document.getElementById("loadError");
    el.hidden = false; el.textContent = "Couldn't load the data (" + e.message + "). Check your connection and reload.";
    document.querySelector("#loading .spinner").style.display = "none";
  }
})();
