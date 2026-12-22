"use strict";
/* Word and phrase search over the whole Bible text, on the device.
   A word also finds its other forms (sharpens, sharpeneth, sharpened) and its other spellings (Noah, Noe). Words in quotation
   marks are matched exactly. Results come in up to three groups: the phrase, verses with all the words, and near misses. */
const FIND = (() => {
  let vocab, ids, tok, vstart, roots, byRoot;                      // tok: one word id per word of the Bible, in order
  const WORD = /[^\W\d_]+(?:['’][^\W\d_]+)*/gu, norm = w => w.toLowerCase().replace(/’/g, "'");
  const WHOLE = new Set("forest forrest priest honest harvest tempest modest earnest request interest conquest digest west rest best nest breast evening nothing anything something morning being king thing ring wing string spring news jesus moses james alas bless wicked naked sacred hundred heed reed weed seed need feed deed indeed bread princess wilderness was his its this thus".split(" "));
  // spellings and names that this Bible writes differently, and verbs that change shape; the first word of each group stands for all
  const SAME = {};
  ("noe noah|isaias isaiah|elias elijah|eliseus elisha|sion zion|jonas jonah|josue joshua|jeremias jeremiah|ezechias hezekiah|osee hosea|zacharias zechariah|abdias obadiah|ezechiel ezekiel|nabuchodonosor nebuchadnezzar|capharnaum capernaum|juda judah|messias messiah|eve heva|pharao pharaoh pharaos|ozias uzziah|josias josiah|manasses manasseh|melchisedech melchizedek|chanaan canaan|rebecca rebekah|core korah|sophonias zephaniah|aggeus haggai|malachias malachi|micheas micah|habacuc habakkuk|tobias tobit|achab ahab|jezabel jezebel|bethsabee bathsheba|roboam rehoboam|gedeon gideon|samson sampson|booz boaz|esau|sem shem|cham ham|nabal|nemrod nimrod|sodom|gomorrha gomorrah|sinai sina|jerico jericho|bethlehem|nazareth|galaad gilead|moab|assyrians|tyre|cis kish|sennacherib|balaam|" +
   "show shew shown shewn|inquire enquire|judgment judgement|fulfil fulfill|fulness fullness|offence offense|counsellor counselor|marvellous marvelous|practise practice|caesarea cesarea|" +
   "eat ate eaten|go went gone goeth goest|give gave given|see saw seen|come came|take took taken|make made|find found|know knew known|speak spoke spake spoken|break broke broken|bring brought|think thought|seek sought|teach taught|buy bought|catch caught|fight fought|fall fell fallen|rise rose risen|arise arose arisen|drink drank drunk|sing sang sung|write wrote written|build built|keep kept|weep wept|sleep slept|send sent|lead led|feed fed|flee fled|hear heard|tell told|sell sold|hold held|stand stood|run ran|throw threw thrown|grow grew grown|blow blew blown|bear bore borne|swear swore sworn|tear tore torn|wear wore worn|choose chose chosen|forget forgot forgotten|forgive forgave forgiven|forsake forsook forsaken|slay slew slain|smite smote smitten|strike struck stricken|steal stole stolen|dwell dwelt|shepherd|child children|man men|woman women|foot feet|tooth teeth|ox oxen|brother brethren brothers|wolf wolves|wife wives|knife knives|loaf loaves|life lives|calf calves|sheaf sheaves|thief thieves|die dead|" +
   "do does doth dost doest doeth did done|say says saith said sayest sayeth|have has hath hast had").split("|").forEach(g => { const w = g.split(" "); w.forEach(x => { SAME[x] = w[0]; }); });
  delete SAME.dead; delete SAME.die;
  const LITTLE = {};                                              // small words that translations swap freely; only used inside a phrase
  "you ye thou thee|your thy thine yours|unto to|will wilt shall shalt|are art is|were wast wert was|an a|upon on|which who that|my mine|yourself thyself yourselves".split("|").forEach(g => { const w = g.split(" "); w.forEach(x => { LITTLE[x] = w[0]; }); });

  const has = w => ids.has(w);
  function root(w) {                                              // sharpeneth, sharpened -> sharpen; cries -> cry; running -> run
    if (roots.has(w)) return roots.get(w);
    let r = w.replace(/'s?$/, "");
    if (!SAME[r] && !WHOLE.has(r)) for (const suf of ["ings", "ing", "eth", "est", "ed", "es", "s"]) {
      if (!r.endsWith(suf) || r.length - suf.length < 3 || (suf === "s" && r.endsWith("ss"))) continue;
      const b = r.slice(0, -suf.length), un = /([^aeiouls])\1$/.test(b) ? b.slice(0, -1) : null;
      const c = [suf !== "s" && b.endsWith("i") ? b.slice(0, -1) + "y" : null, un, /^(ed|es|eth|est|ing|ings)$/.test(suf) && has(b + "e") && !has(b) ? b + "e" : null, b, b + "e"].find(x => x && (has(x) || SAME[x]));
      if (c) { r = c; break; }
    }
    if (r.length > 4 && !SAME[r] && /or/.test(r) && has(r.replace(/or(?=(s|ed|er|able|ing|hood)?$)/, "our"))) r = r.replace(/or(?=(s|ed|er|able|ing|hood)?$)/, "our");   // neighbor
    r = SAME[r] || r; roots.set(w, r); return r;
  }
  function build() {
    if (tok) return;
    ids = new Map(); vocab = []; roots = new Map(); vstart = new Uint32Array(S.total + 1); const all = [];
    for (let i = 0; i < S.total; i++) {
      vstart[i] = all.length;
      for (const m of S.flat[i].matchAll(WORD)) { const w = norm(m[0]); let id = ids.get(w); if (id === undefined) { id = vocab.length; ids.set(w, id); vocab.push(w); } all.push(id); }
    }
    vstart[S.total] = all.length; tok = Uint32Array.from(all);
    byRoot = new Map(); vocab.forEach((w, id) => { const r = root(w); byRoot.has(r) ? byRoot.get(r).push(id) : byRoot.set(r, [id]); });
  }
  function distance(a, b, max) {                                  // edit distance, given up once past max
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let p = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const q = [i]; for (let j = 1; j <= b.length; j++) q[j] = Math.min(p[j] + 1, q[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = q; }
    return p[b.length];
  }
  function suggest(w) {
    if (w.length < 4) return []; const max = w.length > 6 ? 2 : 1, freq = new Map();
    const near = vocab.map((v, id) => [distance(w, v, max), v, id]).filter(x => x[0] <= max && x[1].length > 3);
    if (near.length) for (const id of tok) freq.set(id, (freq.get(id) || 0) + 1);
    return near.sort((a, b) => a[0] - b[0] || freq.get(b[2]) - freq.get(a[2])).slice(0, 4).map(x => x[1]);
  }

  /** -> { groups: [{ kind, hits: [{ i, end, marks }] }], forms, missing, words } ; marks are word positions counted from verse i */
  function run(input, typing) {
    build();
    const q = input.trim(), exact = /^["“”].*["“”]$/.test(q), words = (q.match(WORD) || []).map(norm);
    if (!words.length) return null;
    const phrase = words.length > 1, forms = new Set(), missing = [];
    const sets = words.map((w, k) => {
      const s = new Uint8Array(vocab.length); let n = 0; const add = id => { if (!s[id]) { s[id] = 1; n++; } };
      if (has(w)) add(ids.get(w));
      if (!exact) {
        for (const id of byRoot.get(root(w)) || []) add(id);
        if (phrase && LITTLE[w]) vocab.forEach((v, id) => { if (LITTLE[v] === LITTLE[w]) add(id); });
      }
      if (typing && !exact && k === words.length - 1 && w.length > 1 && !n) vocab.forEach((v, id) => { if (v.startsWith(w)) add(id); });
      if (!n) missing.push(w);
      else if (!exact && !LITTLE[w]) vocab.forEach((v, id) => { if (s[id] && v !== w) forms.add(v); });
      return s;
    });
    const art = new Set(["a", "an", "the"].map(w => ids.get(w))), loose = !exact && phrase && words.some(w => !art.has(ids.get(w)));   // "a", "an" and "the" never break a phrase
    const groups = [], seen = new Set(), verseOf = p => { let lo = 0, hi = S.total - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (vstart[m] <= p) lo = m; else hi = m - 1; } return lo; };
    if (!missing.length) {
      const hits = new Map(), seq = loose ? sets.filter((_, k) => !art.has(ids.get(words[k]))) : sets, L = seq.length, at = [];
      for (let p = 0; p < tok.length; p++) {
        if (!seq[0][tok[p]]) continue;
        let k = 0, r = p; at.length = 0;
        while (k < L && r < tok.length) { if (seq[k][tok[r]]) { at.push(r++); k++; } else if (loose && k && art.has(tok[r])) r++; else break; }
        if (k < L) continue;
        const i = verseOf(p), end = verseOf(at[L - 1]);
        if (end !== i) { const a = loc(i), b = loc(end); if (end > i + 1 || a.book !== b.book || a.chapter !== b.chapter) continue; }   // a phrase may run on into the next verse
        const h = hits.get(i) || { i, end, marks: new Set() }; h.end = Math.max(h.end, end);
        at.forEach(x => h.marks.add(x - vstart[i]));
        hits.set(i, h); seen.add(i);
      }
      if (hits.size) groups.push({ kind: phrase ? "phrase" : "word", hits: [...hits.values()] });
    }
    if (phrase && !exact) {
      // words that carry the meaning; "the", "of", "thou" are ignored unless there is nothing else
      let key = sets.map((s, k) => k).filter(k => !STOP.has(words[k]) && !LITTLE[words[k]]); if (!key.length) key = sets.map((s, k) => k);
      const uniq = []; key.forEach(k => { if (!uniq.some(u => root(words[u]) === root(words[k]))) uniq.push(k); });
      const df = uniq.map(() => 0), found = [];
      for (let i = 0; i < S.total; i++) {
        let got = 0, n = 0; const marks = new Set();
        for (let p = vstart[i]; p < vstart[i + 1]; p++) for (let u = 0; u < uniq.length; u++) if (sets[uniq[u]][tok[p]]) { if (!(got & 1 << u)) { got |= 1 << u; n++; } marks.add(p - vstart[i]); }
        for (let u = 0; u < uniq.length; u++) if (got & 1 << u) df[u]++;
        if (n && !seen.has(i)) found.push({ i, end: i, marks, got, n });
      }
      const all = found.filter(h => h.n === uniq.length);
      if (all.length && uniq.length > 1) groups.push({ kind: "all", hits: all });
      else if (all.length && uniq.length === 1 && !groups.length) groups.push({ kind: "all", hits: all });
      if (!groups.length && uniq.length > 2) {
        const need = Math.max(2, Math.ceil(uniq.length / 2));
        const near = found.filter(h => h.n >= need); near.forEach(h => { h.score = uniq.reduce((a, _, u) => a + (h.got & 1 << u ? Math.log(S.total / (1 + df[u])) : 0), 0);
          for (let p = vstart[h.i]; p + 1 < vstart[h.i + 1]; p++) for (let k = 0; k + 1 < sets.length; k++) if (sets[k][tok[p]] && sets[k + 1][tok[p + 1]]) h.score += 2; });   // pairs of words in the same order
        near.sort((a, b) => b.score - a.score || a.i - b.i);
        if (near.length) groups.push({ kind: "near", hits: near.slice(0, 40) });
      }
    }
    return { groups, forms: [...forms], missing, words, exact, suggest: missing.length ? missing.map(w => [w, suggest(w)]) : [] };
  }
  function mark(i, marks, base = 0) {                              // verse text with the found words marked
    let k = base, out = "", at = 0; const t = S.flat[i];
    for (const m of t.matchAll(WORD)) { if (marks.has(k++)) { out += esc(t.slice(at, m.index)) + `<mark class="hl">${esc(m[0])}</mark>`; at = m.index + m[0].length; } }
    return out + esc(t.slice(at));
  }
  const length = i => vstart[i + 1] - vstart[i];
  return { run, mark, length };
})();

// ---------- the search page ----------
const sr = { q: null, filter: "all", book: null, shown: 100, y: 0 };
const searchURL = q => `#/search/${encodeURIComponent(q)}`;
function renderSearch(q) {
  setTab("search");
  const back = q !== "" && q === sr.q && sr.y; if (!back) { sr.filter = "all"; sr.book = null; sr.shown = 100; }
  sr.q = q;
  view.innerHTML = `<div class="explore search">
    <div class="window-col"><div class="window"></div></div>
    <div><h1>Search</h1>
      <form id="sform" class="find" role="search" autocomplete="off"><input id="sq" type="search" value="${esc(q)}" placeholder="A word or phrase" enterkeyhint="search" autocapitalize="off" spellcheck="false" aria-label="Search the Bible for a word or phrase"><button class="primary" type="submit">Search</button></form>
      <p id="sstat" class="sstat" role="status"></p><div id="sbody" aria-live="off"></div></div></div>`;
  const box = view.querySelector("#sq"), body = view.querySelector("#sbody"), stat = view.querySelector("#sstat"), win = view.querySelector(".window");
  let res = null, counts = new Map(), total = 0;
  const NAMES = { word: "", phrase: "The phrase", all: "All the words, not as a phrase", near: "Closest verses" };
  const inFilter = h => { const b = loc(h.i).book; return sr.book != null ? b === sr.book : sr.filter === "all" || isOT(b) === (sr.filter === "ot"); };
  const row = h => {
    const b = loc(h.i).book, n = refCount(h.i);
    const t = FIND.mark(h.i, h.marks) + (h.end > h.i ? ` <sup>${loc(h.end).verse}</sup> ${FIND.mark(h.end, h.marks, FIND.length(h.i))}` : "");
    return `<a class="ref-item fam${fam(b)}" href="#/explore/${h.i}"><span class="name"><i class="pane"></i>${esc(label(h.i))}${h.end > h.i ? "–" + loc(h.end).verse : ""}</span><span class="by">${n ? plural(n, "link") : ""}</span><p class="snip">${t}</p></a>`;
  };
  const list = () => {
    let left = sr.shown, html = "", n = 0;
    for (const g of res.groups) {
      const hits = g.hits.filter(inFilter); n += hits.length; if (!hits.length || left <= 0) continue;
      const head = NAMES[g.kind] && res.groups.length > 1 ? `<h2>${NAMES[g.kind]} <span class="muted">${g.kind === "near" ? "" : hits.length.toLocaleString()}</span></h2>` : "";
      html += `<section>${head}${hits.slice(0, left).map(row).join("")}</section>`; left -= hits.length;
    }
    body.querySelector(".hits").innerHTML = html + (n > sr.shown ? `<button data-act="more" style="width:100%">Show ${Math.min(100, n - sr.shown)} more</button>` : "") || `<p class="empty">Not in this part of the Bible. Choose All to see the rest.</p>`;
    body.querySelectorAll("[data-filter]").forEach(b => b.setAttribute("aria-pressed", sr.book == null && sr.filter === b.dataset.filter));
    body.querySelector("#sbook").value = sr.book == null ? "" : sr.book;
    light(sr.book);
  };
  const light = b => {
    const svg = win.querySelector("svg"); if (!svg) return; const L = svg.querySelector(".lights"), n = svg.querySelector(".n"), l = svg.querySelector(".l"), c = b == null ? total : counts.get(b) || 0;
    n.textContent = b == null ? c.toLocaleString() : S.books[b].name; n.classList.toggle("name", b != null);
    l.textContent = b == null ? (c === 1 ? "verse" : "verses") : c ? plural(c, "verse") : "no verses";
    L.classList.toggle("dim", b != null); L.querySelectorAll(".lit").forEach(p => p.classList.toggle("sel", +p.dataset.b === b));
  };
  const show = (value, typing) => {
    const ref = parseReference(value), go = ref != null ? `<p><a class="btn" href="#/explore/${ref}">Go to ${esc(label(ref))}</a></p>` : "";
    res = ref == null && value.trim().length > 1 ? FIND.run(value, typing) : null; counts = new Map(); total = 0;
    if (res) for (const g of res.groups) for (const h of g.hits) { const b = loc(h.i).book; counts.set(b, (counts.get(b) || 0) + 1); total++; }
    const linked = [...counts].sort((a, b) => a[0] - b[0]);
    win.innerHTML = roseSVG(linked, null, false, `Window of the 73 books. The search is found in ${plural(linked.length, "book")}. The book menu does the same job.`); light(null);
    if (!res) { stat.textContent = ""; body.innerHTML = go || `<div class="empty"><p>Type a word, or as much of a phrase as you remember.</p><p>${["bread", "iron sharpens iron", "wings of a dove"].map(x => `<a class="text" href="${searchURL(x)}">${x}</a>`).join("<br>")}</p></div>`; return; }
    const near = res.groups.length && res.groups[0].kind === "near", miss = res.missing.map(w => `“${w}”`).join(", ");
    const reworded = total && res.words.length > 1 && res.groups[0].kind === "all";
    stat.textContent = !total ? (ref != null ? "" : "No verse found.") : near ? "No verse has all of those words. These come closest." : reworded ? `No verse has that phrase, but ${total === 1 ? "1 verse has" : total.toLocaleString() + " verses have"} all the words.` : `${plural(total, "verse")} in ${plural(linked.length, "book")}`;
    const tips = [];
    if (res.missing.length) tips.push(`${esc(miss)} ${res.missing.length > 1 ? "are" : "is"} not in this Bible.` + res.suggest.filter(x => x[1].length).map(([w, s]) => ` Did you mean ${s.map(v => `<a class="text" href="${searchURL(value.toLowerCase().replace(w, v))}">${esc(v)}</a>`).join(", ")}?`).join(""));
    if ((!total && ref == null) || near || reworded) tips.push(res.exact ? "Take off the quotation marks to allow other forms of the words." : "The Douay-Rheims may word it differently from the Bible you remember. Try one unusual word from the verse.");
    if (total && res.forms.length) { const f = res.forms.slice(0, 6).map(esc).join(", "); tips.push(`Also finds ${f}${res.forms.length > 6 ? " and other forms" : ""}. For exact words only, <a class="text" href="${searchURL(`"${res.words.join(" ")}"`)}">search in quotation marks</a>.`); }
    body.innerHTML = go + tips.map(t => `<p class="small muted stip">${t}</p>`).join("") + (total ? `<div class="controls"><div class="seg" role="group" aria-label="Testament">${[["all", "All"], ["ot", "Old Testament"], ["nt", "New Testament"]].map(([k, n]) => `<button data-filter="${k}">${n}</button>`).join("")}</div>
      <div class="row"><select id="sbook" aria-label="Book"><option value="">Every book</option>${linked.map(([b, n]) => `<option value="${b}">${esc(S.books[b].name)} (${n})</option>`).join("")}</select></div></div><div class="hits"></div>` : "");
    if (total) { list(); body.querySelector("#sbook").onchange = e => { sr.book = e.target.value === "" ? null : +e.target.value; sr.shown = 100; list(); }; }
  };
  const reset = () => { sr.filter = "all"; sr.book = null; sr.shown = 100; sr.y = 0; };
  let timer; const commit = (v, typing) => { reset(); sr.q = v.trim(); history.replaceState(null, "", searchURL(sr.q)); view.dataset.route = location.hash; show(v, typing); };
  box.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { if (box.isConnected) commit(box.value, true); }, 220); };
  view.querySelector("#sform").onsubmit = e => { e.preventDefault(); clearTimeout(timer); commit(box.value, false); box.blur(); };
  const hit = e => { const r = win.firstElementChild.getBoundingClientRect(); return ROSE.at((e.clientX - r.left) / r.width * 400, (e.clientY - r.top) / r.height * 400); };
  win.onclick = e => { if (!total) return; const b = hit(e); sr.book = b == null || b === sr.book || !counts.has(b) ? null : b; sr.shown = 100; list(); if (b != null && !counts.has(b)) light(b); };
  win.onpointermove = e => { if (total && e.pointerType === "mouse") { const b = hit(e); light(b == null ? sr.book : b); } };
  win.onpointerleave = () => light(sr.book);
  view.onclick = e => {
    const f = e.target.closest("[data-filter]"); if (f) { sr.filter = f.dataset.filter; sr.book = null; sr.shown = 100; list(); return; }
    if (e.target.closest("[data-act=more]")) { sr.shown += 100; list(); return; }
    if (e.target.closest(".hits a")) sr.y = window.scrollY;        // come back to the same place in the list
  };
  show(q, false);
  if (back) { const y = sr.y; sr.y = 0; requestAnimationFrame(() => window.scrollTo(0, y)); }
  else if (!q && matchMedia("(hover:hover)").matches) box.focus();
}
