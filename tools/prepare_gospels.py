#!/usr/bin/env python3
"""Second batch of whole-book commentaries -> verse-anchored paragraphs (Douay numbering) for build_data_catholic.py.
Usage: python3 -I prepare_gospels.py BIBLE_JSON MACEVILLY_MT_MK_PDF MACEVILLY_LUKE_PDF CALLAN_PDF KNECHT_PDF OUT_TSV
  J  MacEvilly, Exposition of the Gospels (Matthew and Mark 1898, Luke 1887)
  C  Callan, The Four Gospels (1918)        scripture at the top of each page, notes below
  K  Knecht, A Practical Commentary on Holy Scripture (1910)    retells the stories: each note is anchored by wording inside the
     passage printed at the head of its chapter, so those links are approximate.
"""
import sys, re, json, math, collections, subprocess, html, bisect
bj, mm, lk, cal, kn, out = sys.argv[1:7]
BIB = json.load(open(bj)); T = {}
for b, bk in enumerate(BIB):
    for c, ch in enumerate(bk["chapters"], 1):
        for v, t in enumerate(ch, 1): T[(b, c, v)] = t
tk = lambda s: [w for w in re.findall(r"[a-z]{3,}", s.lower().replace("æ", "ae"))]
G = {k: set(tk(t)) for k, t in T.items() if 46 <= k[0] <= 49}
df = collections.Counter(w for s in G.values() for w in s); idf = lambda w: math.log(1 + len(G) / (1 + df.get(w, 0)))
def sim(a, b):
    n = math.sqrt(sum(map(idf, a)) * sum(map(idf, b))) or 1
    return sum(idf(w) for w in a & b) / n
rows, rep = [], {}
def emit(src, k, t):
    t = re.sub(r"\s+", " ", re.sub(r"(\w)-\s*\n\s*(\w)", r"\1\2", t)).strip()
    while len(t) > 1400:
        p = t.rfind(". ", 400, 1400); p = 1400 if p < 0 else p + 1
        rows.append((src,) + k + (t[:p],)); t = t[p:].strip()
    if len(t) > 30: rows.append((src,) + k + (t,))
def words_of(pdf):
    x = subprocess.run(["pdftotext", "-bbox", pdf, "-"], capture_output=True, text=True).stdout
    for pg in x.split("<page ")[1:]:
        yield float(re.match(r'width="([\d.]+)"', pg).group(1)), [(float(a), float(b), float(c), float(d), html.unescape(html.unescape(t))) for a, b, c, d, t in re.findall(r'<word xMin="([\d.-]+)" yMin="([\d.-]+)" xMax="([\d.-]+)" yMax="([\d.-]+)">(.*?)</word>', pg)]
def lines_of(ws):
    L = []
    for a in sorted(ws, key=lambda a: (a[1] + a[3]) / 2):
        y = (a[1] + a[3]) / 2
        if L and abs(y - L[-1][0]) < 4.2: L[-1][1].append(a); L[-1][0] += (y - L[-1][0]) / len(L[-1][1])
        else: L.append([y, [a]])
    return [" ".join(x[4] for x in sorted(l, key=lambda a: a[0])) for _, l in L]
def body_lines(w, ws):
    """MacEvilly prints the verses in a side column on some pages: keep the commentary column only"""
    def gut(lo, hi): return min((sum(1 for a in ws if a[0] < i < a[2]), abs(i - (lo + hi) / 2 * w), i) for i in range(int(lo * w), int(hi * w)))
    nl, _, gl = gut(.24, .42); nr, _, gr = gut(.58, .76)
    if min(nl, nr) > 12: return lines_of(ws)
    return lines_of([a for a in ws if ((a[0] + a[2]) / 2 > gl if nl <= nr else (a[0] + a[2]) / 2 < gr)])
BOOK = [(46, r"M[AT]{2,3}HEW|MATT"), (47, r"MARK"), (48, r"LUKE"), (49, r"JOHN")]
NUM = re.compile(r"^\W{0,3}(\d{1,2})(?:[-—, .]+\d{1,2})*\. ?\W{0,4}[A-Z]"); HEAD = re.compile(r"^\W{0,3}(\d{1,2})\W{1,8}[A-Za-z]")
def lis(items):
    tails, idx, prev = [], [], [None] * len(items)
    for i, it in enumerate(items):
        p = bisect.bisect_right(tails, it)
        if p == len(tails): tails.append(it); idx.append(i)
        else: tails[p] = it; idx[p] = i
        prev[i] = idx[p - 1] if p else None
    k = idx[-1] if idx else None; keep = set()
    while k is not None: keep.add(k); k = prev[k]
    return keep
def gospel(pdf, src, books, split, label):
    pages = []; cur = None; order = [b for b, _ in BOOK if b in books]
    for w, ws in words_of(pdf):
        if len(ws) < 60: continue
        top = min(a[1] for a in ws); hd = " ".join(lines_of([a for a in ws if a[1] <= top + 14])).upper()
        b = next((b for b, p in BOOK if b in books and re.search(p, hd)), None)
        if b and (cur is None or b in (cur, cur + 1)): cur = b
        if cur is None: continue
        ls = body_lines(w, [a for a in ws if a[1] > top + 12]) if src == "J" else lines_of([a for a in ws if a[1] > top + 9])
        pages.append((cur, ls))
    for b in order:
        P = [ls for q, ls in pages if q == b]; L = [(pi, l) for pi, ls in enumerate(P) for l in ls]
        H = []
        for i, (pi, l) in enumerate(L):
            m = HEAD.match(l)
            if not m: continue
            n = int(m.group(1)); q = set(tk(l + " " + " ".join(x for _, x in L[i + 1:i + 3])))
            if len(q) < 3: continue
            s, k = max(((sim(q, G[k]), k) for k in G if k[0] == b and k[2] == n), default=(0, None))
            if s > .3: H.append((i, k, s))
        keep = lis([k[1] for _, k, _ in H]); known = {H[j][0]: H[j][1] for j in keep}; score = {H[j][0]: H[j][2] for j in keep}
        c, seq = None, []
        for i, (_, l) in enumerate(L):
            if i in known: c = known[i][1]
            m = NUM.match(l)
            if m and c and (b, c, int(m.group(1))) in G: seq.append((i, c, int(m.group(1))))
        for j, (i, c, v) in enumerate(seq):
            a_, z_ = [x[2] for x in seq[max(0, j - 2):j] if x[1] == c], [x[2] for x in seq[j + 1:j + 3] if x[1] == c]
            if i not in known and (any(0 <= v - q <= 5 for q in a_) or any(0 < q - v <= 5 for q in z_)): known[i] = (b, c, v)
        # Callan: a page opens with verses and the notes below may still belong to the previous page's last verse
        restart = {}
        if split:
            last = None; pg = collections.defaultdict(list)
            for i in sorted(known): pg[L[i][0]].append(i)
            first = {}
            for i, (pi, _) in enumerate(L): first.setdefault(pi, i)
            for pi in sorted(pg):
                block, prevv = [], None
                for i in pg[pi]:                                   # rising run of well-matched verses at the top of the page
                    if score.get(i, 0) > .45 and (prevv is None or known[i] > prevv): block.append(i); prevv = known[i]
                    else: break
                if block and block[0] - first[pi] <= 3:
                    e = block[-1] + 1; vt = G[known[block[-1]]]
                    while e < len(L) and L[e][0] == pi and tk(L[e][1]) and sum(w in vt for w in tk(L[e][1])) / len(tk(L[e][1])) > .6: e += 1
                    if last and e not in known: restart[e] = last
                rest = [i for i in pg[pi] if i not in block]
                if rest: last = known[rest[-1]]
        marks = sorted({**known, **restart}.items())
        for j, (i, k) in enumerate(marks):
            e = marks[j + 1][0] if j + 1 < len(marks) else min(len(L), i + 60)
            emit(src, k, re.split(r"\n\W*CHAP(?:TER|TEE|\.)", "\n".join(x for _, x in L[i:e]))[0])      # the next chapter's summary is not a note on this verse
        rep[f"{label} {BIB[b]['name']}"] = f"{len(marks)} headings, {len({k[1] for _, k in marks})}/{len(BIB[b]['chapters'])} chapters, {len({k for _, k in marks})}/{sum(map(len, BIB[b]['chapters']))} verses"
gospel(mm, "J", (46, 47), False, "MacEvilly"); gospel(lk, "J", (48,), False, "MacEvilly"); gospel(cal, "C", (46, 47, 48, 49), True, "Callan")

# ---------- Knecht: paragraphs with the passages at the head of the chapter ----------
import unicodedata
txt = []
for w, ws in words_of(kn):
    if len(ws) < 40: continue
    top = min(a[1] for a in ws)
    L = []
    for a in sorted((a for a in ws if a[1] > top + 9), key=lambda a: (a[1] + a[3]) / 2):
        y = (a[1] + a[3]) / 2
        if L and abs(y - L[-1][0]) < 3.6: L[-1][1].append(a); L[-1][0] += (y - L[-1][0]) / len(L[-1][1])
        else: L.append([y, [a]])
    left = sorted(min(x[0] for x in l) for _, l in L)[len(L) // 4]
    for _, l in L:
        l.sort(key=lambda a: a[0]); txt.append(("\n" if l[0][0] > left + 7 else "") + " ".join(x[4] for x in l))
t = re.sub(r"(\w)-\s*\n(\w)", r"\1\2", "\n".join(txt))
# the scan garbles about half of the passages printed under the chapter titles; these are corrected by hand ('' = the chapter names none)
FIX = {
    1: "Gen. 3, 1—5. Apoc. 20, 1—2. Jude 1, 6", 151: "Mat. 26, 26—29. Mark 14, 22—26. Luke 22, 19—20",
    2: 'Gen. 1, 26 to 2, 25', 6: 'Gen. 5—7', 7: 'Gen. 8—10', 20: 'Gen. 39, 21 to 40, 23',
    22: 'Gen. 41, 53 to 42, 38', 26: 'Gen. 45, 25 to 46, 34', 28: 'Job 1—42', 30: 'Ex. 2, 11—22',
    33: 'Ex. 12, 1 to 13, 16', 34: 'Ex. 13, 17 to 15, 21', 42: 'Numb. 20—21', 48: '1 Kings 1—7',
    50: '1 Kings 16', 52: '1 Kings 18', 53: '1 Kings 23—26; 31. 2 Kings 1', 55: '2 Kings 7. Ps. 2; 15; 21; 109',
    56: '2 Kings 11—18', 57: '2 Kings 23. 3 Kings 1—2', 61: '3 Kings 12. 2 Paralip. 10', 66: 'Jonas 1—4. 4 Kings 14, 25',
    67: '4 Kings 17—18. Tobias 1—3', 70: '4 Kings 14—18. Joel 1—3. Micheas 1—7', 72: 'Isaias 1—66', 74: 'Judith 1—16',
    75: '4 Kings 24—25. Jerem. 1—52. Baruch 1—6. Ezech. 1—48. Daniel 1', 81: 'Esther 1—16', 82: 'Ecclus. 1—51', 86: '1 Mach. 10—16',
    87: 'Luke 1, 5—25', 89: 'Luke 1, 39—56', 90: 'Luke 1, 56—80', 91: 'Luke 2, 1—7',
    95: 'Mat. 2, 13—23', 99: 'John 1, 35—51', 100: 'John 2, 1—11', 102: 'John 4, 1—42',
    104: 'Luke 4, 31—44. Mark 1, 21—39. Mat. 8, 14—17', 105: 'Luke 5, 1—11. Mat. 4, 18—22. Mark 1, 16—20', 106: 'Mark 2, 1—12. Mat. 9, 1—8. Luke 5, 17—26', 107: 'Mat. 5, 1 to 7, 29',
    111: 'Luke 7, 37 to 8, 3', 112: 'John 5, 1—47', 114: 'Mat. 13, 1—53. Mark 4, 1—34. Luke 8, 4—15', 117: 'Mark 3, 13—19. Mat. 10, 1—42. Luke 6, 12—16; 9, 1—6',
    118: 'Mat. 14, 1—12. Mark 6, 14—29. Luke 9, 7—9', 121: 'Mat. 15, 21—31. Mark 7, 24—37', 123: 'Mat. 17, 1—9. Mark 9, 1—8. Luke 9, 28—36', 125: 'Mat. 19, 13—15. Mark 10, 13—16. Luke 18, 15—17. Mat. 18, 1—10. Mark 9, 32—36. Luke 9, 46—48',
    127: 'Luke 10, 1—24', 128: 'Luke 10, 25—37. Mat. 22, 35—40. Mark 12, 28—34', 130: 'John 10, 11—16. Luke 15, 1—10', 136: 'Luke 18, 9—14',
    137: '', 140: 'John 11', 141: 'Mat. 26, 6—13. John 12, 1—11. Mat. 20, 17—19; 17, 21—22. Mark 9, 29—31. Luke 9, 21—22', 142: 'Mat. 21, 1—11. Mark 11, 1—10. Luke 19, 29—38',
    143: 'Mat. 22, 1—14. Luke 14, 16—24', 144: 'Mat. 22, 15—22. Mark 12, 13—17. Luke 20, 20—26', 148: 'Mat. 25, 14—30. Luke 19, 11—28', 152: 'Mat. 26, 21—25. Mark 14, 18—21. Luke 22, 21—23. John 13, 21—30',
    154: 'John 14—17', 156: 'Mat. 26, 47—56. Mark 14, 43—49. Luke 22, 47—54. John 18, 3—12', 157: 'Mat. 26, 57—68. Mark 14, 53—65. Luke 22, 54. John 18, 13—24', 158: 'Mat. 26, 69—75. Mark 14, 66—72. Luke 22, 55—62. John 18, 15—27',
    159: 'Mat. 27, 1—14. Mark 15, 1—5. Luke 23, 1—12. John 18, 28—38', 160: 'Mat. 27, 11—30. Mark 15, 6—19. Luke 23, 13—25. John 18, 33 to 19, 16', 161: 'Mat. 27, 31—45. Mark 15, 20—33. Luke 23, 26—45. John 19, 17—27', 162: 'Mat. 27, 46—56. Mark 15, 34—41. Luke 23, 34—49. John 19, 26—37',
    163: 'Mat. 27, 57—66. Mark 15, 42—47. Luke 23, 50—56. John 19, 38—42', 164: 'Mat. 28, 1—8. Mark 16, 1—8. Luke 24, 1—8. John 20, 1', 165: 'John 20, 1—18. Mat. 28, 1—15. Mark 16, 1—11. Luke 24, 1—12', 166: 'Luke 24, 13—35. Mark 16, 12—13',
    167: 'Luke 24, 36—49. Mark 16, 14. John 20, 19—31', 168: 'John 21, 1—17', 169: 'Mark 16, 19. Luke 24, 50—51. Acts 1, 1—12', 170: 'Acts 1, 12 to 2, 47',
    171: 'Acts 3, 1 to 4, 22', 172: 'Acts 4, 23 to 5, 11', 174: 'Acts 6—7', 176: 'Acts 9, 1—30',
    177: 'Acts 9, 32—43', 180: 'Acts 13—14', 182: 'Acts 15, 35 to 18, 18', 183: 'Acts 18, 19 to 20, 38',
    184: 'Acts 21—28', 185: ''}
ch = [m for m in re.finditer(r"(?im)^\W{0,3}(?:\w )?[CG]hapter\W{1,3}(\S{1,9}(?: \S{1,5})?)\W*$", t) if "page" not in m.group(1).lower() and "(" not in m.group(0) and ")" not in m.group(0)]
assert len(ch) == 186, len(ch)                                # 87 on the Old Testament, 99 on the New
n = 0; heads = []
for j, m in enumerate(ch):
    z = ch[j + 1].start() if j + 1 < len(ch) else len(t); sec = t[m.end():z]
    g = re.search(r"\[\s*((?:[1-4] )?[A-Z][a-z]+\.?,? [^\[\]]{1,200}?)\s*\]", sec[:420]); h = FIX.get(j, g.group(1) if g else "")
    h = re.sub(r"\s+", " ", h); heads.append(h)
    if not h: continue
    if g: sec = sec[g.end():]
    for p in re.split(r"\n\s*\n", sec):
        p = re.sub(r"\s+", " ", p).strip()
        if len(p) > 40 and not re.match(r"\W?(?:Mat|Mark|Luke|John)\. ?\d", p): rows.append(("K", h, j, 0, p[:2600])); n += 1
rep["Knecht"] = f"{sum(map(bool, heads))} of {len(heads)} chapters with a passage named, {n} paragraphs"
with open(out, "w", encoding="utf-8") as o:
    for r in rows: o.write("\t".join(str(x).replace("\t", " ") for x in r) + "\n")
for k, x in rep.items(): print(f"{k}: {x}")
if "-v" in sys.argv: print("\n".join(f"{j} {h}" for j, h in enumerate(heads)))
