#!/usr/bin/env python3
"""Turn whole-book commentaries into verse-anchored paragraphs (Douay numbering) for build_data_catholic.py.
Usage: python3 -I prepare_books.py BIBLE_JSON KJV_JSON BELLARMINE_PDF GREGORY_TXT MACEVILLY_JOHN_PDF MACRORY_TXT AUGUSTINE_DIR OUT_TSV
  B  Bellarmine, Commentary on the Psalms, tr. O'Sullivan (1866)       two-column scan
  G  Gregory the Great, Morals on the Book of Job (Oxford, 1844-50)    GREGORY_TXT = pdftotext output
  J  MacEvilly, Exposition of the Gospel of St. John                   scan, verse text in a side column
  R  MacRory, The Gospel of St. John (Maynooth, 1897)                  Project Gutenberg 46337
  U  Augustine, Expositions on the Psalms (NPNF 1.8)                   footnotes that are pure references are put back in the text
Each verse heading is recognised by its wording as well as its number. Paragraphs with no recognised heading keep the previous one."""
import sys, re, json, math, collections, subprocess, html, os, bisect
bj, kj, bell, greg, macj, macr, aug, out = sys.argv[1:9]
BIB = json.load(open(bj)); KJV = json.load(open(kj))
def tk(s): return [w for w in re.findall(r"[a-z]{3,}", s.lower().replace("æ", "ae"))]
df = collections.Counter(); D = {}; K = {}
for b in (19, 20, 49):
    for c, ch in enumerate(BIB[b]["chapters"], 1):
        for v, t in enumerate(ch, 1): D[(b, c, v)] = set(tk(t)); df.update(D[(b, c, v)])
N = len(D); idf = lambda w: math.log(1 + N / (1 + df.get(w, 0)))
name = {19: "Job", 20: "Psalms", 49: "John"}
for k, t in KJV.items():
    m = re.match(r"(Job|Psalms?|John) (\d+):(\d+)$", k)
    if m: K[({"Job": 19, "John": 49}.get(m.group(1), 20), int(m.group(2)), int(m.group(3)))] = set(tk(t))
def sim(a, b):
    n = math.sqrt(sum(idf(w) for w in a) * sum(idf(w) for w in b)) or 1
    return sum(idf(w) for w in a & b) / n
def kjv2d(b):
    """KJV verse -> closest Douay verse in the neighbouring chapters"""
    r = {}
    for (bb, c, v), t in K.items():
        if bb != b: continue
        best = max(((sim(t, D[(b, dc, v + d)]) * (1.1 if d == 0 and dc == c else 1), dc, v + d) for dc in (c - 1, c, c + 1) for d in range(-22, 23) if (b, dc, v + d) in D), default=None)
        if best and best[0] > .25: r[(c, v)] = best[1:]
    return r
rows = []; rep = collections.OrderedDict()
def emit(src, b, c, v, t):
    t = re.sub(r"\s+", " ", t).strip()
    if len(t) > 30: rows.append((src, b, c, v, t))
def lis(items):
    """longest non-decreasing run of (c,v): drops headings recognised out of order"""
    tails, idx, prev = [], [], [None] * len(items)
    for i, it in enumerate(items):
        p = bisect.bisect_right(tails, it)
        if p == len(tails): tails.append(it); idx.append(i)
        else: tails[p] = it; idx[p] = i
        prev[i] = idx[p - 1] if p else None
    k = idx[-1] if idx else None; keep = set()
    while k is not None: keep.add(k); k = prev[k]
    return keep
def dehyph(t): return re.sub(r"(\w)-\s*\n\s*(\w)", r"\1\2", t)

# ---------- Bellarmine ----------
info = subprocess.run(["pdfinfo", bell], capture_output=True, text=True).stdout
np = int(re.search(r"Pages:\s+(\d+)", info).group(1))
def words_of(pdf):
    x = subprocess.run(["pdftotext", "-bbox", pdf, "-"], capture_output=True, text=True).stdout
    for pg in x.split("<page ")[1:]:
        w = float(re.match(r'width="([\d.]+)"', pg).group(1)); h = float(re.search(r'height="([\d.]+)"', pg).group(1))
        yield w, h, [(float(a), float(b), float(c), float(d), html.unescape(t)) for a, b, c, d, t in re.findall(r'<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">(.*?)</word>', pg)]
def gutter(ws, w, lo, hi):
    """x in [lo,hi]*w crossed by the fewest words"""
    best = None
    for i in range(int(lo * w), int(hi * w)):
        n = sum(1 for a in ws if a[0] < i < a[2])
        key = (n, abs(i - (lo + hi) / 2 * w))
        if best is None or key < best[0]: best = (key, i)
    # centre of the empty band
    g = best[1]; e = g
    while e < hi * w and sum(1 for a in ws if a[0] < e < a[2]) == best[0][0]: e += 1
    return (g + e) / 2
def lines_of(ws):
    ws = sorted(ws, key=lambda a: (a[1] + a[3]) / 2); L = []
    for a in ws:
        y = (a[1] + a[3]) / 2
        if L and abs(y - L[-1][0]) < 4.2: L[-1][1].append(a); L[-1][0] = (L[-1][0] * (len(L[-1][1]) - 1) + y) / len(L[-1][1])
        else: L.append([y, [a]])
    return [" ".join(x[4] for x in sorted(l, key=lambda a: a[0])) for _, l in L]
txt = []
for w, h, ws in words_of(bell):
    top = min((a[1] for a in ws), default=0)
    body = [a for a in ws if a[1] > top + 9]
    if len(body) < 40: continue
    g = gutter(body, w, .42, .58)
    txt += lines_of([a for a in body if (a[0] + a[2]) / 2 < g]) + lines_of([a for a in body if (a[0] + a[2]) / 2 >= g])
def headed(lines, b, pat, thr, src, look=3, off=(0,)):
    """find headings (number + opening words) and return [(line, c, v)] in order"""
    H = []
    for i, l in enumerate(lines):
        m = pat.match(l)
        if not m: continue
        n = int(m.group(1)); q = set(tk(l + " " + " ".join(lines[i + 1:i + look])))
        if len(q) < 3: continue
        cand = [(sim(q, D[k]), k) for k in D if k[0] == b and k[2] - n in off]
        cand = [x for x in cand if x[0] > thr]
        if cand: H.append((i, max(cand)))
    keep = lis([k[1][1] for _, k in H])                                # chapters must run in order; verses may restart (text first, then notes)
    return [(H[j][0], H[j][1][1][1], H[j][1][1][2]) for j in sorted(keep)], len(H)
def cut(lines, H, src, b, cap=1400):
    for j, (i, c, v) in enumerate(H):
        e = H[j + 1][0] if j + 1 < len(H) else min(len(lines), i + 60)
        t = dehyph("\n".join(lines[i:e]))
        t = re.sub(r"\s+", " ", t)
        # long notes are split at sentence ends so that every excerpt stays near its citation
        while t:
            if len(t) <= cap: emit(src, b, c, v, t); break
            p = t.rfind(". ", 400, cap); p = cap if p < 0 else p + 1
            emit(src, b, c, v, t[:p]); t = t[p:]
H, n0 = headed(txt, 20, re.compile(r"^\W{0,2}(\d{1,3})\W{1,6}[A-Za-z]"), .38, "B", off=(0, 1, 2))      # Bellarmine does not number the psalm titles; the Douay does
rep["Bellarmine"] = f"{len(H)} verse headings kept of {n0} recognised; {len({h[1] for h in H})} psalms, {len({h[1:] for h in H})} different verses"
cut(txt, H, "B", 20)

# ---------- MacEvilly on John ----------
txt = []
for w, h, ws in words_of(macj):
    if len(ws) < 80: continue
    top = min(a[1] for a in ws); body = [a for a in ws if a[1] > top + 12]
    gl, gr = gutter(body, w, .24, .42), gutter(body, w, .58, .76)
    nl = sum(1 for a in body if a[0] < gl < a[2]); nr = sum(1 for a in body if a[0] < gr < a[2])
    if min(nl, nr) > 12: txt += lines_of(body); continue            # full-width page (analysis, text)
    txt += lines_of([a for a in body if ((a[0] + a[2]) / 2 > gl if nl <= nr else (a[0] + a[2]) / 2 < gr)])
H, n0 = headed(txt, 49, re.compile(r"^\W{0,3}(\d{1,2})\W{1,8}[A-Za-z]"), .26, "J", look=3)
# numbered notes that paraphrase instead of quoting: trust the number when the notes around it run in sequence
known = {i: (c, v) for i, c, v in H}; NUM = re.compile(r"^\W{0,3}(\d{1,2})(?:[-, ]+\d{1,2})*\. ?\W{0,4}[A-Z]"); nl_ = []; c = None
for i, l in enumerate(txt):
    if i in known: c = known[i][0]
    m = NUM.match(l)
    if m and c and (49, c, int(m.group(1))) in D: nl_.append((i, c, int(m.group(1))))
for j, (i, c, v) in enumerate(nl_):
    near = [x[2] for x in nl_[max(0, j - 2):j] if x[1] == c], [x[2] for x in nl_[j + 1:j + 3] if x[1] == c]
    if i not in known and (any(0 <= v - q <= 5 for q in near[0]) or any(0 < q - v <= 5 for q in near[1])): known[i] = (c, v)
H = [(i,) + known[i] for i in sorted(known)]
rep["MacEvilly on John"] = f"{len(H)} headings kept of {n0}; {len({h[1] for h in H})} chapters, {len({h[1:] for h in H})} different verses"
cut(txt, H, "J", 49)

# ---------- MacRory ----------
t = open(macr, encoding="utf-8", errors="replace").read().replace("\r", "")
t = t[t.index("CHAPTER I."):]; t = re.split(r"\n\s*(?:FOOTNOTES|Footnotes)\s*\n", t.split("*** END")[0])[0]
RN = lambda s: sum({"I": 1, "V": 5, "X": 10}[a] * (-1 if s[i + 1:i + 2] and {"I": 1, "V": 5, "X": 10}[s[i + 1]] > {"I": 1, "V": 5, "X": 10}[a] else 1) for i, a in enumerate(s))
seen = set(); parts = re.split(r"\nCHAPTER ([IVX]+)\.\n", "\n" + t)
for i in range(1, len(parts), 2):
    c = RN(parts[i]); v = None
    if c in seen or not 1 <= c <= 21: continue
    seen.add(c)
    for p in re.split(r"\n\s*\n", parts[i + 1]):
        if len(re.findall(r"\S {3,}\S", p)) >= 2 or re.match(r"\s{20,}", p):     # Latin / English columns: these say which verses follow
            ns = [int(x) for x in re.findall(r"(?m)(?:^| {3,})(\d{1,2})\. ", p)]
            ns = [x for x in ns if (49, c, x) in D]
            if ns: rng = (min(ns), max(ns)); v = rng[0]
            continue
        m = re.match(r"\s*(\d{1,2})(?:[-, ]+\d{1,2})*\. ", p)
        if m and v and rng[0] <= int(m.group(1)) <= rng[1]: v = int(m.group(1))
        if v: emit("R", 49, c, v, re.sub(r"[*_]", "", re.sub(r"\[\d+\]", "", p)))
rep["MacRory on John"] = f"{len(seen)} chapters, {len({r[2:4] for r in rows if r[0] == 'R'})} different verses"

# ---------- Gregory on Job ----------
kd = kjv2d(19); g = open(greg, encoding="utf-8", errors="replace").read()
g = re.sub(r"\f?\s*-\s*\d+\s+(?=\S)", "\n", g) if False else re.sub(r"(?m)^\f?- \d+ ", "", g).replace("\f", "\n")
g = g[g.index("The first verses of the first chapter"):]
lines = [l for l in g.split("\n") if l.strip()]
H = []; last = 0
JOB = [k for k in D if k[0] == 19]
JK = {}
for (c, v), d in kd.items(): JK.setdefault((19,) + d, set()).update(K[(19, c, v)])
def jobmatch(q, n=None):
    best = (0, None)
    for k in JOB:
        s = max(sim(q, D[k]), sim(q, JK.get(k, set())))
        if n is not None and abs(k[2] - n) <= 1: s *= 1.15
        if s > best[0]: best = (s, k)
    return best
cur = None
for i, l in enumerate(lines):
    m = re.match(r"^Ver[\.,] ?(\d{1,2})", l)
    if not m: continue
    s, k = jobmatch(set(tk(re.sub(r"^Ver[\.,][\d,\. ]*", "", l) + " " + (lines[i + 1] if len(l) > 80 else ""))), int(m.group(1)))
    if k and s > .42: H.append((i, k[1], k[2]))
tot = sum(1 for l in lines if re.match(r"^Ver[\.,] ?\d", l))
# a heading more than two chapters away from its neighbours is a false match
ok = []
for j, h in enumerate(H):
    near = sorted(x[1] for x in H[max(0, j - 4):j + 5]); med = near[len(near) // 2]
    if abs(h[1] - med) <= 1: ok.append(h)
H = ok
rep["Gregory on Job"] = f"{len(H)} verse headings kept of {tot}; {len({h[1] for h in H})} chapters, {len({h[1:] for h in H})} different verses"
cut(lines, H, "G", 19)

# ---------- Augustine on the Psalms ----------
kd = kjv2d(20); drop = collections.Counter()
REFONLY = re.compile(r"^\W*(?:(?:see|comp|cf|and|so|v|ver|vers?|vv|sq|sqq|etc|ib|ibid|LXX|Vulg|quoted|from)\W*|(?:[1-4]\s)?[A-Z][a-z]{1,9}\.?\s*(?=[ivxlc\d])|[ivxlc]+\W+|\d+\W*)+$")
for f in sorted(os.listdir(aug)):
    m = re.match(r"Psalm (\d+)\.html$", f)
    if not m: continue
    p = int(m.group(1)); s = open(f"{aug}/{f}", encoding="utf-8").read()
    body, _, foot = s.partition('<section class="notes">'); fn = {}
    for i, x in re.findall(r'<span id="fn(\d+)"><a[^>]*>\d+</a>(.*?)</span>', foot, re.S):
        x = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", x))).strip()
        if REFONLY.match(x): fn[i] = x; drop["reference footnotes used"] += 1
        else: drop["editors' footnotes left out"] += 1
    body = re.sub(r'<sup><a href="#fn(\d+)"[^>]*>\d+</a></sup>', lambda k: f" [{fn[k.group(1)]}]" if k.group(1) in fn else "", body)
    body = re.sub(r"<h1>.*?</h1>", "", body, flags=re.S); v = 1
    for para in re.split(r"<br/>\s*<br/>", body):
        para = re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", "", para))).strip()
        # split where a new verse of the psalm is taken up
        segs = re.split(r"(?=“[^”]{4,300}”[^“”]{0,12}\((?:ver|vers)\. ?\d+)", para)
        for sg in segs:
            m2 = re.search(r"\((?:ver|vers)\. ?(\d+)", sg)
            if m2 and (p, int(m2.group(1))) in kd: v = int(m2.group(1))
            d = kd.get((p, v)) or kd.get((p, 1))
            if d and sg.strip(): emit("U", 20, d[0], d[1], sg)
rep["Augustine on the Psalms"] = f"{len({r[2] for r in rows if r[0] == 'U'})} psalms, {len({r[2:4] for r in rows if r[0] == 'U'})} different verses; {dict(drop)}"
with open(out, "w", encoding="utf-8") as o:
    for r in rows: o.write("\t".join(map(str, r)) + "\n")
for k, x in rep.items(): print(f"{k}: {x}")
print("paragraphs:", collections.Counter(r[0] for r in rows))
