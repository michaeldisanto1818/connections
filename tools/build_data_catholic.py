#!/usr/bin/env python3
"""Build Bible Connections data from Catholic sources only (Douay-Rheims text, 73 books).

Cross-references are NOT taken from OpenBible.info. They are built from the scripture citations inside historical
Catholic commentaries, each of which is anchored to a verse of the Douay-Rheims text:

  H  Haydock Catholic Bible Commentary (Haydock 1859; carries most of Challoner's annotations)  - all 73 books
  D  Douai Annotations, 1609/1582 (the original Rheims-Douai marginal notes)                     - most books
  A  Aquinas, Catena Aurea on the four Gospels (Oxford/Newman translation)
  M  Original Douay-Rheims marginal cross-references (1582/1610 translators' own margins; CC0 transcription
     janvier-s/original-douay-rheims) - ~2,100 marginal references
  S  Aquinas, Summa Theologica (Dominican Fathers translation, Benziger 1947 edition; JSON by Jacob-Gray/summa.json):
     scripture cited together in one objection / argument / reply are linked ("cited together")
  T  Catechism of the Council of Trent (Roman Catechism): scripture quoted together in one paragraph are linked
  E  MacEvilly, Exposition of the Epistles of St. Paul and of the Catholic Epistles (1891; text from the archive.org scans, pdftotext)
     verse anchors are matched by wording (OCR text), so these links are flagged approximate
  F  Church Fathers and medieval writers (Commentaries-Database, HistoricalChristianFaith; see prepare_fathers.py): excerpts
     filed under a verse that cite another passage; numbering converted from KJV to Douay by text alignment
  B  Bellarmine on the Psalms (O'Sullivan, 1866)   G  Gregory the Great, Morals on Job (Oxford, 1844-50)   U  Augustine on the Psalms (NPNF)
  J  MacEvilly on St. John                          R  MacRory on St. John (1897)         - these five come from prepare_books.py (commentary/books.tsv)
  J  MacEvilly on Matthew, Mark and Luke   C  Callan, The Four Gospels (1918)   K  Knecht, Practical Commentary (1910)   - from prepare_gospels.py (books2.tsv)
  P  Traditional Roman Missal (missal.txt, after the 1947 Benzinger table of Felix Just, S.J.): passages read at one Mass are linked
  L  Cornelius a Lapide, Great Commentary (1908 English) - ONLY the 8 books that exist in English
     (Mt, Mk, Lk, Jn, 1 Jn, 1 Cor, 2 Cor, Gal); the file's Old Testament rows are modern summaries and are excluded.

A note anchored at verse X that cites passage Y creates a link X -> Y (and the reverse "cited by" link). The citing
sentence is kept as the reason for the link. Aquinas's Pauline/Job commentaries are excluded (modern translation,
modern psalm numbering).

Usage: python3 -I build_data_catholic.py RAW_DIR OUT_DIR
  RAW_DIR contains drb.tsv, DRC.json (scrollmapper, only to fill 3 verses missing from drb.tsv), commentary/*.tsv,
  summa/*/*-Question-*.json (copy of summa.json/json), trent/catechism.json
Outputs: bible.json, links.bin, notes/<book>.json (73 shards), bookmatrix.json
links.bin: uint32 N, uint32 offsets[N+1], uint32 packed[links], uint16 target[links]
           packed = weight(4 bits) | sources(20 bits)<<4 | approx(1 bit)<<24 | direction(2 bits)<<25
           sources: 1=Haydock 2=Douai1609 4=Catena Aurea 8=Lapide 16=Original DR margins 32=Summa 64=Roman Catechism 128=Church Fathers 256=MacEvilly 512=Roman Missal
                    1024=Bellarmine 2048=Gregory on Job 4096=Augustine on the Psalms 8192=MacRory on John 16384=Callan 32768=Knecht
           approx: 1 = every citation behind this link named only a chapter; the verse is the closest wording match
           direction: 1=this verse's notes cite the target, 2=target's notes cite this verse, 3=both, 0=cited together (no direction)
"""
import json, re, sys, struct, collections, os, glob, functools

raw, out = sys.argv[1:3]
MODERN = ("Genesis,Exodus,Leviticus,Numbers,Deuteronomy,Joshua,Judges,Ruth,1 Samuel,2 Samuel,1 Kings,2 Kings,1 Chronicles,2 Chronicles,"
          "Ezra,Nehemiah,Tobit,Judith,Esther,Job,Psalms,Proverbs,Ecclesiastes,Song of Solomon,Wisdom,Sirach,Isaiah,Jeremiah,Lamentations,"
          "Baruch,Ezekiel,Daniel,Hosea,Joel,Amos,Obadiah,Jonah,Micah,Nahum,Habakkuk,Zephaniah,Haggai,Zechariah,Malachi,1 Maccabees,"
          "2 Maccabees,Matthew,Mark,Luke,John,Acts,Romans,1 Corinthians,2 Corinthians,Galatians,Ephesians,Philippians,Colossians,"
          "1 Thessalonians,2 Thessalonians,1 Timothy,2 Timothy,Titus,Philemon,Hebrews,James,1 Peter,2 Peter,1 John,2 John,3 John,Jude,Revelation").split(",")
DEUTERO = {"Tobit", "Judith", "Wisdom", "Sirach", "Baruch", "1 Maccabees", "2 Maccabees"}
assert len(MODERN) == 73
BIDX = {n: i for i, n in enumerate(MODERN)}

# ---------- text ----------
rows = [l.split("\t") for l in open(f"{raw}/drb.tsv", encoding="utf-8").read().split("\n") if l.strip()]
trad, abbr = {}, {}
text = collections.defaultdict(dict)       # book -> chapter -> verse -> text
for r in rows:
    b = int(r[2]) - 1
    trad[b] = r[0]; abbr[b] = r[1]
    text[b].setdefault(int(r[3]), {})[int(r[4])] = r[5].strip()
# fill the 3 verses missing from drb.tsv using DRC.json (same Challoner text)
drc = json.load(open(f"{raw}/DRC.json"))["books"][:73]
filled = []
for b in range(73):
    for c in drc[b]["chapters"]:
        vs = text[b].get(c["chapter"], {})
        for v in c["verses"]:
            if v["verse"] not in vs and vs and v["verse"] < max(vs):
                vs[v["verse"]] = v["text"].strip(); filled.append((MODERN[b], c["chapter"], v["verse"]))
print("verses filled from DRC.json:", filled)
chapters = {}
for b in range(73):
    chs = []
    for c in sorted(text[b]):
        vs = text[b][c]
        assert sorted(vs) == list(range(1, max(vs) + 1)), (MODERN[b], c)
        chs.append([vs[v] for v in sorted(vs)])
    chapters[b] = chs
index = {}
n = 0; book_of = []
for b in range(73):
    for ci, ch in enumerate(chapters[b]):
        for vi in range(len(ch)):
            index[(b, ci + 1, vi + 1)] = n; book_of.append(b); n += 1
print("books 73 verses", n)

def valid(b, c, v):
    return (b, c, v) in index

# ---------- citation grammar ----------
NUM_BOOKS = {  # prefix number -> book index, per base word
    "kings": {1: 8, 2: 9, 3: 10, 4: 11}, "kgs": {1: 8, 2: 9, 3: 10, 4: 11}, "reg": {1: 8, 2: 9, 3: 10, 4: 11}, "regum": {1: 8, 2: 9, 3: 10, 4: 11},
    "sam": {1: 8, 2: 9}, "samuel": {1: 8, 2: 9},
    "par": {1: 12, 2: 13}, "paral": {1: 12, 2: 13}, "paralip": {1: 12, 2: 13}, "chron": {1: 12, 2: 13}, "chr": {1: 12, 2: 13},
    "esd": {1: 14, 2: 15}, "esdr": {1: 14, 2: 15}, "esdras": {1: 14, 2: 15},
    "mac": {1: 44, 2: 45}, "mach": {1: 44, 2: 45}, "maccabees": {1: 44, 2: 45}, "machabees": {1: 44, 2: 45},
    "cor": {1: 52, 2: 53}, "corinthians": {1: 52, 2: 53},
    "thes": {1: 58, 2: 59}, "thess": {1: 58, 2: 59}, "thessalonians": {1: 58, 2: 59},
    "tim": {1: 60, 2: 61}, "timothy": {1: 60, 2: 61},
    "pet": {1: 66, 2: 67}, "peter": {1: 66, 2: 67},
    "pt": {1: 66, 2: 67}, "macc": {1: 44, 2: 45}, "jo": {1: 68, 2: 69, 3: 70}, "joan": {1: 68, 2: 69, 3: 70}, "john": {1: 68, 2: 69, 3: 70}, "jn": {1: 68, 2: 69, 3: 70},
}
SINGLE = {
    "rm": 51, "malach": 43, "jm": 65, "ws": 24,
    "gen": 0, "genesis": 0, "gn": 0, "ex": 1, "exod": 1, "exodus": 1, "lev": 2, "levit": 2, "leviticus": 2, "lv": 2,
    "num": 3, "numb": 3, "numbers": 3, "nm": 3, "deut": 4, "deu": 4, "deuteronomy": 4, "dt": 4,
    "jos": 5, "josue": 5, "josh": 5, "joshua": 5, "jud": 6, "judg": 6, "judges": 6, "jdg": 6, "jgs": 6, "ruth": 7, "ru": 7,
    "esdras": None, "neh": 15, "nehem": 15, "nehemias": 15, "ezr": 14, "ezra": 14,
    "tob": 16, "tobias": 16, "tobit": 16, "judith": 17, "jdth": 17, "jdt": 17, "esth": 18, "est": 18, "esther": 18,
    "job": 19, "ps": 20, "psa": 20, "psal": 20, "psalm": 20, "psalms": 20, "prov": 21, "pr": 21, "proverbs": 21, "prv": 21,
    "eccles": 22, "eccl": 22, "eccle": 22, "ecclesiastes": 22, "cant": 23, "canticle": 23, "canticles": 23, "cantic": 23, "song": 23,
    "wis": 24, "wisd": 24, "wisdom": 24, "ecclus": 25, "eccli": 25, "ecclesiasticus": 25, "sir": 25, "sirach": 25, "ecclu": 25,
    "isa": 26, "is": 26, "isai": 26, "isaias": 26, "isaiah": 26, "jer": 27, "jerem": 27, "jeremias": 27, "jeremiah": 27,
    "lam": 28, "lament": 28, "lamentations": 28, "bar": 29, "baruch": 29,
    "ezec": 30, "ezech": 30, "ezek": 30, "ezechiel": 30, "ezekiel": 30, "ez": 30, "dan": 31, "daniel": 31, "dn": 31,
    "osee": 32, "ose": 32, "os": 32, "hos": 32, "hosea": 32, "joel": 33, "jl": 33, "amos": 34, "am": 34,
    "abd": 35, "abdias": 35, "obad": 35, "obadiah": 35, "jon": 36, "jonas": 36, "jonah": 36,
    "mic": 37, "mich": 37, "micheas": 37, "micah": 37, "nah": 38, "nahum": 38,
    "hab": 39, "habac": 39, "habacuc": 39, "habakkuk": 39, "soph": 40, "sophon": 40, "sophonias": 40, "zeph": 40, "zephaniah": 40,
    "agg": 41, "aggeus": 41, "hag": 41, "haggai": 41, "zac": 42, "zach": 42, "zachar": 42, "zacharias": 42, "zec": 42, "zech": 42, "zechariah": 42,
    "mal": 43, "malachias": 43, "malachi": 43,
    "mat": 46, "matt": 46, "matth": 46, "matthew": 46, "mt": 46, "mar": 47, "mark": 47, "mk": 47,
    "lu": 48, "luke": 48, "luc": 48, "lk": 48, "luk": 48, "john": 49, "jo": 49, "joan": 49, "jn": 49,
    "act": 50, "acts": 50, "rom": 51, "romans": 51, "gal": 54, "galatians": 54, "eph": 55, "ephes": 55, "ephesians": 55,
    "phil": 56, "philip": 56, "philippians": 56, "col": 57, "coloss": 57, "colossians": 57,
    "tit": 62, "titus": 62, "philem": 63, "phlm": 63, "philemon": 63, "heb": 64, "hebr": 64, "hebrews": 64,
    "jam": 65, "jas": 65, "james": 65, "jude": 71, "apoc": 72, "apocalypse": 72, "rev": 72, "revelation": 72,
}
del SINGLE["esdras"]
NUMBERED = set(NUM_BOOKS)
SINGLE_CHAPTER = {35, 63, 69, 70, 71}          # Obadiah, Philemon, 2 John, 3 John, Jude (plus 1-chapter forms)
ROMAN = re.compile(r"^(?=[ivxlc])(c{0,3})(xc|xl|l?x{0,3})(ix|iv|v?i{0,3})$")
def roman(s):
    if not ROMAN.match(s): return None
    vals = {"i": 1, "v": 5, "x": 10, "l": 50, "c": 100}; t = 0
    for i, ch in enumerate(s):
        v = vals[ch]
        t += -v if i + 1 < len(s) and vals[s[i + 1]] > v else v
    return t

words = sorted(set(SINGLE) | NUMBERED, key=len, reverse=True)
BOOKRE = "|".join(re.escape(w) for w in words)
CIT = re.compile(
    r"(?<![A-Za-z])(?:(?P<n>[1-4]|III|II|I)\.?\s?)?(?P<w>" + BOOKRE + r")\.?,?\s*"
    r"(?P<c>[ivxlc]{1,7}|\d{1,3})(?:\s*[\.,:]\s*|\s+)(?P<v>\d{1,3})(?!\d)"
    r"(?P<more>(?:\s*[\.,]\s*\d{1,3}(?!\d|\s*[A-Za-z]))*)", re.I)
CIT1 = re.compile(r"(?<![A-Za-z])(?P<w>jude|obad|abdias|philem|phlm|philemon|2 john|3 john)\.?\s+(?P<v>\d{1,3})(?!\d)", re.I)

def resolve(m):
    if not m.group("w")[0].isupper(): return None
    w = m.group("w").lower(); n = m.group("n")
    nn = {"I": 1, "II": 2, "III": 3}.get(n.upper() if n else None) or (int(n) if n else None)
    ch = m.group("c").lower(); v = int(m.group("v"))
    c = int(ch) if ch.isdigit() else roman(ch)
    if not c: return None
    cands = []
    if w in NUMBERED and nn in NUM_BOOKS[w]: cands.append(NUM_BOOKS[w][nn])
    elif w in SINGLE and not nn: cands.append(SINGLE[w])
    elif w in SINGLE and nn and w in ("jo", "john"): cands.append({1: 68, 2: 69, 3: 70}.get(nn))
    # ambiguous abbreviations
    if w in ("eccles", "eccle", "eccl") and not nn: cands = [22, 25] if c <= 12 else [25]
    if w == "jud" and not nn: cands = [6, 17]
    if w == "bel" or w == "sus": return None
    for b in cands:
        if b is not None and valid(b, c, v):
            res = [(b, c, v)]
            for x in re.findall(r"\d{1,3}", m.group("more") or ""):
                if valid(b, c, int(x)) and (b, c, int(x)) not in res: res.append((b, c, int(x)))
            return res[:6]
    return None

ONE = {"jude": 71, "obad": 35, "abdias": 35, "philem": 63, "phlm": 63, "philemon": 63, "2 john": 69, "3 john": 70}
def citations(t):
    seen = {}
    for m in CIT.finditer(t):
        for r in resolve(m) or []:
            if r not in seen: seen[r] = (m.start(), m.end())
    for m in CIT1.finditer(t):
        if not m.group("w")[0].isupper() and not m.group("w")[0].isdigit(): continue
        b = ONE[m.group("w").lower()]; r = (b, 1, int(m.group("v")))
        if valid(*r) and r not in seen: seen[r] = (m.start(), m.end())
    return seen

def excerpt(t, a, b, limit=300):
    t = re.sub(r"\s+", " ", t).strip()
    if len(t) <= limit: return t
    a2 = max(0, a - limit // 2); b2 = min(len(t), b + limit // 2)
    if a2 > 0:
        sp = t.find(" ", a2)
        if 0 <= sp < a: a2 = sp + 1
    if b2 < len(t):
        sp = t.rfind(" ", b, b2)
        if sp > b: b2 = sp
    seg = t[a2:b2].strip()
    if a2 > 0: seg = "…" + seg
    if b2 < len(t): seg = seg + "…"
    return seg

# ---------- commentary sources ----------
ABBR = {a: b for b, a in abbr.items()}
DOUAI_EXTRA = {"2Tim": 61, "Tit": 62, "2Pet": 67, "Rev": 72, "Nah": 38, "Hab": 39, "Zeph": 40, "Hag": 41, "Mic": 37, "1Tim": 60,
               "Joel": 33, "Zech": 42, "1Kings": 10, "1Sam": 8, "2Sam": 9, "2Kings": 11, "1Pet": 66, "Apc": 72, "Jon": 36, "Mal": 43}
# the douai-1609 file uses modern 1Kings/2Kings for Kings (3-4 Kings in Douay numbering) and 1Sam/2Sam for Samuel
DOUAI_EXTRA["1Kings"] = 10; DOUAI_EXTRA["2Kings"] = 11; DOUAI_EXTRA["1Sam"] = 8; DOUAI_EXTRA["2Sam"] = 9
LAPIDE_OK = {"Mt", "Mk", "Lk", "Jn", "1Jn", "1Cor", "2Cor", "Gal"}
SRC = {"H": 1, "D": 2, "A": 4, "L": 8, "M": 16, "S": 32, "T": 64, "F": 128, "E": 256, "J": 256, "P": 512, "B": 1024, "G": 2048, "U": 4096, "R": 8192, "C": 16384, "K": 32768}
SRCNAME = {"H": "Haydock", "D": "Douai 1609", "A": "Catena Aurea", "L": "Lapide", "M": "Douay margins", "S": "Summa", "T": "Roman Catechism", "F": "Church Fathers", "E": "MacEvilly", "J": "MacEvilly on the Gospels", "P": "Roman Missal", "B": "Bellarmine", "G": "Gregory on Job", "U": "Augustine on Psalms", "R": "MacRory on John", "C": "Callan on the Gospels", "K": "Knecht"}

def read_tsv(path):
    return [l.split("\t") for l in open(path, encoding="utf-8").read().split("\n")[1:] if l.strip()]

notes = []   # (src, anchor(b,c,v), text)
bad_anchor = collections.Counter()
def add(src, b, c, v, t):
    if b is None or v == 0 or not valid(b, c, v): bad_anchor[src] += 1; return
    notes.append((src, (b, c, v), t))
for r in read_tsv(f"{raw}/commentary/haydock.tsv"):
    if r[0] not in BIDX: bad_anchor["H-name"] += 1; continue
    c, v = r[1].split(":"); add("H", BIDX[r[0]], int(c), int(v.split("-")[0]), r[2])
for r in read_tsv(f"{raw}/commentary/douai-1609.tsv"):
    b = ABBR.get(r[0], DOUAI_EXTRA.get(r[0]))
    c, v = r[1].split(":"); add("D", b, int(c), int(v), r[2])
for r in read_tsv(f"{raw}/commentary/lapide.tsv"):
    if r[0] not in LAPIDE_OK: continue
    c, v = r[1].split(":"); add("L", ABBR.get(r[0]), int(c), int(v), r[2])
for r in read_tsv(f"{raw}/commentary/aquinas-catena.tsv"):
    add("A", ABBR.get(r[0]), int(r[1]), int(r[2]), r[4] if len(r) > 4 else r[-1])
MARGINS = []   # (anchor, text)
for r in read_tsv(f"{raw}/commentary/douay-margins.tsv"):
    b = int(r[0]); c = int(r[1]); v = int(r[2])
    if valid(b, c, v): MARGINS.append(((b, c, v), r[3]))
    else: bad_anchor["M"] += 1
print("notes loaded:", collections.Counter(s for s, _, _ in notes), "| bad anchors:", dict(bad_anchor))


# ---------- chapter-only citations: resolved to the closest-worded verse, flagged "approx" ----------
STOPW = set("that this with from have which they their there were been will shall them then thou thee thy thine unto into upon also than when what such these those said saith your yours hath doth shalt lord god".split())
def toks(s): return {w for w in re.findall(r"[a-z]{4,}", s.lower()) if w not in STOPW}
import math
_df = collections.Counter(); VT = {}
for k in index:
    VT[k] = toks(text[k[0]][k[1]][k[2]]); _df.update(VT[k])
IDF = {w: math.log(len(index) / (1 + c)) for w, c in _df.items()}
def closest_verse(ctx, b, c, T=14.0, ratio=0.6, minshared=2):
    """Verse of chapter (b, c) whose wording best matches the context. Tuned on known verse citations (~75% right when it answers)."""
    best, bv, second, bn = 0.0, None, 0.0, 0
    for v in range(1, len(chapters[b][c - 1]) + 1):
        sh = ctx & VT[(b, c, v)]
        if not sh: continue
        sc = sum(IDF.get(w, 0) for w in sh)
        if sc > best: second, best, bv, bn = best, sc, v, len(sh)
        elif sc > second: second = sc
    return bv if bv and best >= T and bn >= minshared and second <= ratio * best else None

CHAP = re.compile(r"(?<![A-Za-z])(?P<pre>S\.\s)?(?:(?P<n>[1-4]|III|II|I)\.?\s?)?(?P<w>[A-Z][A-Za-z]{1,12})\.?,?\s+(?P<c>[ivxlc]{1,7}|\d{1,3})"
                  r"(?P<more>(?:\s*(?:,|and|&)\s*[ivxlc]{1,7}(?![A-Za-z]))*)(?=[\.\,;:)\]]|\s[a-z]|\s*$)")
def chapter_cites(t, skip):
    """chapter-only citations (e.g. 'Ps. xxix.', 'Jer. xxi. and xxxiv.') not already covered by verse citations; -> [(b, c, start, end)]"""
    res = []
    for m in CHAP.finditer(t):
        if m.group("pre"): continue                      # 'S. Jer.' = St Jerome etc.
        if any(a <= m.start() < e for a, e in skip): continue
        tail = t[m.end():m.end() + 8]
        if re.match(r"\s*[\.,:]?\s*\d", tail): continue  # actually a verse citation
        w = m.group("w").lower(); n = m.group("n")
        nn = {"I": 1, "II": 2, "III": 3}.get(n.upper() if n else None) or (int(n) if n else None)
        b = None
        if w in NUMBERED and nn in NUM_BOOKS[w]: b = NUM_BOOKS[w][nn]
        elif w in SINGLE and not nn: b = SINGLE[w]
        if b is None or w in ("is", "am", "jo", "mar", "ex", "jud", "eccl", "eccles", "eccle", "est", "ruth") and False: continue
        if w in ("is", "am", "ex", "mar", "est", "act") and not m.group("c").isdigit(): pass
        chs = [m.group("c")] + re.findall(r"[ivxlc]{1,7}", m.group("more") or "")
        for ch in chs:
            cc = int(ch) if ch.isdigit() else roman(ch.lower())
            if cc and 1 <= cc <= len(chapters[b]): res.append((b, cc, m.start(), m.end()))
    return res

MBOOK = {k.replace("j", "i"): v for k, v in SINGLE.items()}
MBOOK.update({"io": 49, "ioan": 49, "iac": 65, "iacob": 65, "prou": 21, "sap": 24, "eccli": 25, "esa": 26, "leuit": 2, "iere": 27, "ier": 27, "ios": 5,
              "iosue": 5, "iud": 6, "iudic": 6, "iob": 19, "ioel": 33, "ion": 36, "luc": 48, "mr": 47, "ro": 51, "nu": 3, "exo": 1, "deu": 4, "reg": None,
              "apo": 72, "zach": 42, "mich": 37, "abac": 39, "ose": 32, "eze": 30, "ezec": 30, "dan": 31, "psal": 20, "psa": 20, "ps": 20, "act": 50, "heb": 64,
              "pro": 21, "gal": 54, "eph": 55, "col": 57, "tit": 62, "iudith": 17, "esd": None, "esdr": None, "par": None, "cor": None, "pet": None, "tim": None,
              "thes": None, "mac": None, "ioannes": 49, "ia": 65, "es": 26, "ch": None})
MNUM = {"reg": {1: 8, 2: 9, 3: 10, 4: 11}, "par": {1: 12, 2: 13}, "esd": {1: 14, 2: 15}, "esdr": {1: 14, 2: 15}, "cor": {1: 52, 2: 53}, "pet": {1: 66, 2: 67},
        "tim": {1: 60, 2: 61}, "thes": {1: 58, 2: 59}, "mac": {1: 44, 2: 45}, "mach": {1: 44, 2: 45}, "io": {1: 68, 2: 69, 3: 70}, "ioan": {1: 68, 2: 69, 3: 70}}
MBOOKRE = "|".join(sorted(set(MBOOK) | set(MNUM), key=len, reverse=True))
MTOK = re.compile(r"(?:(?<!\d)(?P<n>[1-4])\s*\.?\s*)?(?P<w>" + MBOOKRE + r")\b\.?", re.I)
def margin_cites(t):
    """-> [(b, c, v_or_None)]  parse an original-DR margin like 'Esa. 25, 8. Apo. 21, 4.' or 'Gen. 1, v. 27. 1 Cor. 15'"""
    t = t.replace("Iosue", "Iosue")
    ms = list(MTOK.finditer(t)); res = []
    for i, m in enumerate(ms):
        tail = t[m.end(): ms[i + 1].start() if i + 1 < len(ms) else len(t)]
        w = m.group("w").lower(); n = int(m.group("n")) if m.group("n") else None
        b = MNUM[w].get(n) if w in MNUM else (MBOOK.get(w) if not n or w not in ("io", "ioan") else {1: 68, 2: 69, 3: 70}.get(n))
        if w in MNUM and n is None and w in ("io", "ioan"): b = 49
        if b is None: continue
        mm = re.match(r"\s*,?\s*(?:c\.?\s*)?(\d{1,3})\s*(?:[,\.]\s*v?\.?\s*|\s+v\.?\s*)(\d{1,3})((?:\s*[\.,&]\s*\d{1,3}(?!\s*,\s*\d))*)", tail)
        if mm and 1 <= int(mm.group(1)) <= len(chapters[b]):
            c = int(mm.group(1)); vs = [int(mm.group(2))] + [int(x) for x in re.findall(r"\d{1,3}", mm.group(3) or "")]
            ok = [v for v in vs if valid(b, c, v)]
            for v in ok[:4]: res.append((b, c, v))
            continue                                      # a chapter,verse pair that is not valid is dropped, not guessed
        chs = [int(x) for x in re.findall(r"\d{1,3}", re.match(r"[\s,\.&and]*(?:\d{1,3}[\s\.,&]*)*", tail).group(0))]
        for c in chs[:3]:
            if 1 <= c <= len(chapters[b]): res.append((b, c, None))
    return res


# ---------- Church Fathers: KJV numbering -> Douay numbering by text alignment ----------
KJV = json.load(open(f"{raw}/kjv.json"))
def _norm(s): return re.sub(r"[^a-z0-9]", "", s.lower())
MNORM = {_norm(n): i for i, n in enumerate(MODERN)}
MNORM.update({"songofsongs": 23, "canticles": 23, "revelationofjohn": 72, "ecclesiasticus": 25, "psalm": 20})
kjv_by = collections.defaultdict(lambda: collections.defaultdict(dict))
for k, tx in KJV.items():
    m = re.match(r"(.+) (\d+):(\d+)$", k)
    if m and _norm(m.group(1)) in MNORM: kjv_by[MNORM[_norm(m.group(1))]][int(m.group(2))][int(m.group(3))] = toks(tx)
def jac(a, b): return len(a & b) / (len(a | b) or 1)
KMAP = {}
for b, chs in kjv_by.items():
    for c, vs in chs.items():
        best = None
        for dc in (c, c - 1, c + 1, c + 2):
            if not (1 <= dc <= len(chapters[b])): continue
            for kk in range(-3, 4):
                sc = sum(jac(tk, VT.get((b, dc, v + kk), set())) for v, tk in vs.items())
                if dc == c and kk == 0: sc *= 1.15            # prefer identical numbering when it fits
                if best is None or sc > best[0]: best = (sc, dc, kk)
        _, dc, kk = best
        for v, tk in vs.items():
            if jac(tk, VT.get((b, dc, v + kk), set())) >= 0.12: KMAP[(b, c, v)] = (b, dc, v + kk)
tot_k = sum(len(vs) for chs in kjv_by.values() for vs in chs.values())
print(f"KJV->Douay verse map: {len(KMAP)}/{tot_k} verses aligned ({len(KMAP)/tot_k:.0%}); renumbered: {sum(1 for k, v in KMAP.items() if k != v)}")
for b in range(46, 73):
    for c in range(1, len(chapters[b]) + 1):
        for v in range(1, len(chapters[b][c - 1]) + 1): KMAP.setdefault((b, c, v), (b, c, v))
for b in range(16, 19): pass
DEUT_IDENT = {16, 17, 24, 25, 29, 44, 45}
for b in DEUT_IDENT:
    for c in range(1, len(chapters[b]) + 1):
        for v in range(1, len(chapters[b][c - 1]) + 1): KMAP.setdefault((b, c, v), (b, c, v))

KINGS = re.compile(r"(?<!\d)([12])(\.?\s?(?:Kings|Kgs|Kin)\b)")
def father_cites(t):
    """as _father_cites; '1 Kings' is 1 Samuel in the Douay and 3 Kings in English Bibles, so both are tried and the wording decides (the English use wins a tie)"""
    a_ = _father_cites(t)
    if not KINGS.search(t): return a_
    alt = _father_cites(KINGS.sub(lambda m: str(int(m.group(1)) + 2) + m.group(2), t)); res = {}
    byspan = collections.defaultdict(lambda: [[], []])
    for i, d in enumerate((a_, alt)):
        for r, sp in d.items(): byspan[sp][i].append(r)
    for (s0, e0), (x, y) in byspan.items():
        if x == y or not x or not y: pick = y or (x if not KINGS.match(t[s0:e0]) else [])
        else:
            ctx = toks(t[max(0, s0 - 250):e0 + 250]); sc = lambda L: max(len(ctx & VT[r]) for r in L)
            pick = x if sc(x) > sc(y) else y
        for r in pick: res.setdefault(r, (s0, e0))
    return res
def _father_cites(t):
    """scripture citations in a patristic excerpt, as Douay (b,c,v) -> (start,end). Psalms are numbered by Vulgate (Douay) or by the Hebrew (KJV) in different authors,
    so each Psalms citation is read both ways and the reading whose verse shares more wording with the surrounding words is kept."""
    out_ = {}
    for (b, c, v), (a, e) in citations(t).items():
        if b == 20:
            ctx = toks(t[max(0, a - 250):e + 250])
            alt = KMAP.get((20, c, v)); s1 = len(ctx & VT.get((20, c, v), set())); s2 = len(ctx & VT.get(alt, set())) if alt else 0
            if max(s1, s2) < 2 or s1 == s2: continue
            r = (20, c, v) if s1 > s2 else alt
        else:
            r = (b, c, v); alt = KMAP.get(r)
            if alt and alt != r:                            # chapters that the two Bibles divide differently
                ctx = toks(t[max(0, a - 250):e + 250])
                if len(ctx & VT[alt]) >= len(ctx & VT[r]): r = alt
        if valid(*r): out_.setdefault(r, (a, e))
    return out_


# ---------- sources that link verses cited together (Summa, Roman Catechism) ----------
co_cnt = collections.defaultdict(collections.Counter)   # (x<y) -> Counter(source)
co_exc = collections.defaultdict(list)
inv = {i: k for k, i in index.items()}
def cocite(src, vs, label, t, spans):
    """link every pair among the verses cited together in one unit of text"""
    vs = sorted(set(vs))
    if not 2 <= len(vs) <= 6: return 0
    a0, e0 = min(s for s, _ in spans), max(e for _, e in spans)
    n = 0
    for i in range(len(vs)):
        for j in range(i + 1, len(vs)):
            ki, kj = inv[vs[i]], inv[vs[j]]
            if ki[0] == kj[0] and ki[1] == kj[1] and abs(ki[2] - kj[2]) <= 3: continue   # neighbouring verses of one passage: not informative
            k = (vs[i], vs[j]); co_cnt[k][src] += 1; n += 1
            if len(co_exc[k]) < 2 and not any(s == src for s, _ in co_exc[k]):
                co_exc[k].append((src, f"[{label}] " + excerpt(t, a0, e0, 290)))
    return n

PARTS = {"FP": "I", "FS": "I-II", "SS": "II-II", "TP": "III", "XP": "Suppl."}
summa_units = 0; summa_pairs = 0
for f in sorted(glob.glob(f"{raw}/summa/*/*-Question-*.json")):
    q = json.load(open(f)); part = PARTS.get(q.get("part"), q.get("part"))
    for aid, art in sorted((q.get("article") or {}).items(), key=lambda kv: int(kv[0])):
        base = f"Summa {part}, q. {q['id']}, a. {aid}"
        units = []
        for k, lab in (("counter", "on the contrary"), ("body", "I answer that")):
            for s in art.get(k) or []: units.append((lab, s))
        for k, lab in (("objections", "obj."), ("replies", "reply to obj.")):
            for n_, o in (art.get(k) or {}).items():
                t = o.get("text"); t = " ".join(t) if isinstance(t, list) else t
                if t: units.append((f"{lab} {n_}", t))
        for lab, t in units:
            if not isinstance(t, str): continue
            cs = citations(t)
            if len(cs) < 2: continue
            summa_units += 1
            summa_pairs += cocite("S", [index[k] for k in cs], f"{base}, {lab}", t, list(cs.values()))
print("Summa: units citing >=2 verses:", summa_units, "| pairs:", summa_pairs)

# Roman Catechism: scripture is quoted without references, so find the verses by quotation (6-word shingles that occur in one verse only)
def words(s): return re.findall(r"[a-z]+", s.lower())
SH = collections.defaultdict(set)
for k, i in index.items():
    w = words(text[k[0]][k[1]][k[2]])
    for j in range(len(w) - 5): SH[tuple(w[j:j + 6])].add(i)
trent_units = trent_pairs = 0
tc = json.load(open(f"{raw}/trent/catechism.json"))
for part in tc:
    pn = part.get("partNumber")
    blocks = [("Introduction", part.get("introduction") or {})] + [(f"art. {a.get('articleNumber', a.get('number', ''))}".strip(), a) for a in part.get("articles") or []]
    for alab, blk in blocks:
        for sec in blk.get("sections") or []:
            for para in sec.get("paragraphs") or []:
                t = para.get("text") or ""; w = words(t); hit = {}
                for j in range(len(w) - 5):
                    s = SH.get(tuple(w[j:j + 6]))
                    if s and len(s) == 1:
                        v = next(iter(s)); hit.setdefault(v, j)
                if len(hit) >= 2:
                    trent_units += 1
                    pos = sorted(hit.values())
                    trent_pairs += cocite("T", list(hit), f"Catechism of Trent, part {pn}, {alab}, {sec.get('title', '')}", t, [(0, min(len(t), 330))])
print("Roman Catechism: paragraphs quoting >=2 verses:", trent_units, "| pairs:", trent_pairs)

# ---------- build links ----------
out_cnt = collections.defaultdict(lambda: collections.Counter())   # (x,y) -> Counter(source)
exact_cnt = collections.defaultdict(int)                             # (x,y) -> number of verse-exact citations
exc = collections.defaultdict(list)                                  # (x,y) -> [(src, excerpt)]
ncit = collections.Counter(); napprox = collections.Counter(); nskip = collections.Counter()
APPROX_TAG = "[Cites the whole chapter; this verse is the closest match by wording.] "
def note_link(src, x, y, text_, a, e, approx, label='', tag=None):
    if y == x: return
    out_cnt[(x, y)][src] += 1; ncit[src] += 1
    if not approx: exact_cnt[(x, y)] += 1
    else: napprox[src] += 1
    if len(exc[(x, y)]) < 3 and not any(s == src for s, _ in exc[(x, y)]):
        ex = label + excerpt(text_, a, e, 260 if label else 300)
        exc[(x, y)].append((src, ((tag or APPROX_TAG) + ex) if approx else ex))
for src, (b, c, v), t in notes:
    x = index[(b, c, v)]
    cs = citations(t)
    for (tb, tc, tv), (a, e) in cs.items():
        note_link(src, x, index[(tb, tc, tv)], t, a, e, False)
    # chapter-only citations (Haydock, Douai 1609, Lapide, Aquinas)
    for tb, tc, a, e in chapter_cites(t, list(cs.values())):
        ctx = toks(text[b][c][v] + " " + t[max(0, a - 250):e + 250])
        tv = closest_verse(ctx, tb, tc)
        if tv is None: nskip[src] += 1; continue
        note_link(src, x, index[(tb, tc, tv)], t, a, e, True)
for (b, c, v), t in MARGINS:
    x = index[(b, c, v)]
    for tb, tc, tv in margin_cites(t):
        if tv is not None:
            note_link("M", x, index[(tb, tc, tv)], t, 0, len(t), False)
        else:
            tv2 = closest_verse(toks(text[b][c][v]), tb, tc)
            if tv2 is None: nskip["M"] += 1; continue
            note_link("M", x, index[(tb, tc, tv2)], t, 0, len(t), True)
nf = collections.Counter(); fexc = 0
for ln in open(f"{raw}/commentary/fathers.tsv", encoding="utf-8").read().split("\n")[1:]:
    if not ln: continue
    f = ln.split("\t")
    if len(f) < 7: continue
    father, book, start, ts, source, t = f[0], f[1], int(f[2]), f[4], f[5], f[6]
    if (father.startswith("Augustine") and source.startswith("Exposition on Psalm")) or source.startswith("Morals on the Book of Job"): nf["now read from the whole book"] += 1; continue
    b = MNORM.get(_norm(book))
    if b is None: nf["unknown book"] += 1; continue
    anc = KMAP.get((b, start // 1000000, start % 1000000))
    if anc is None or not valid(*anc): nf["anchor not aligned"] += 1; continue
    x = index[anc]; fexc += 1
    for r, (a, e) in father_cites(t).items():
        y = index[r]
        if y == x: continue
        if len(f) > 7 and f[7] == "0":
            t2 = f"[Cites this passage{' in the ' + source if source else ''}. The English wording may be under copyright, so it is not quoted here.]"
            note_link("F", x, y, t2, 0, 1, False, label=f"{father}: "); nf["links without a quotation"] += 1
        else: note_link("F", x, y, t, a, e, False, label=f"{father}: ")
        nf["links"] += 1
print("Church Fathers: excerpts anchored:", fexc, dict(nf))

# ---------- MacEvilly (Pauline and Catholic Epistles): OCR text, chapter found by wording, verse found by wording ----------
EPCH = [(b, c) for b in range(51, 72) for c in range(1, len(chapters[b]) + 1)]
EPV = {}
for b, c in EPCH:
    s = set()
    for v in range(1, len(chapters[b][c - 1]) + 1): s |= VT[(b, c, v)]
    EPV[(b, c)] = (s, math.sqrt(sum(IDF.get(w, 0) ** 2 for w in s)))
MAC_TAG = "[MacEvilly's commentary on this part of the chapter; the verse is matched by wording, not named.] "
mac_n = collections.Counter()
for vol in sorted(glob.glob(f"{raw}/macevilly/*.txt")):
    T_ = re.sub(r"\s+", " ", open(vol, encoding="utf-8", errors="ignore").read())
    seen_abs = set(); s0 = 0
    while s0 < len(T_):
        win = T_[s0:s0 + 800]; s0 += 640
        cs = {k: (a, e) for k, (a, e) in citations(win).items() if (s0 - 640 + a) not in seen_abs}
        if not cs: continue
        for k, (a, e) in cs.items(): seen_abs.add(s0 - 640 + a)
        mid = s0 - 640 + 400; ctx = toks(T_[max(0, mid - 3000):mid + 3000])
        best = None
        for kc, (cset, nrm) in EPV.items():
            sc = sum(IDF.get(w, 0) for w in ctx & cset) / nrm
            if best is None or sc > best[0]: best = (sc, kc)
        if best[0] < 2.0: mac_n["chapter unsure"] += 1; continue
        b, c = best[1]
        v = closest_verse(toks(win), b, c, T=8.0, ratio=0.75, minshared=2)
        if v is None: mac_n["verse unsure"] += 1; continue
        x = index[(b, c, v)]
        for (tb, tc, tv), (a, e) in cs.items():
            y = index[(tb, tc, tv)]
            if y == x or (tb == b and tc == c): continue
            note_link("E", x, y, win, a, e, True, tag=MAC_TAG); mac_n["links"] += 1
print("MacEvilly:", dict(mac_n))

# ---------- whole books: Bellarmine, MacEvilly and MacRory on John (Douay numbering); Gregory and Augustine (English numbering) ----------
def fix_ocr(t):
    """scanned roman numerals: 'iy.' -> 'iv.', 'exlii.' -> 'cxlii.'"""
    def f(m):
        r = m.group(2).lower().replace("y", "v").replace("e", "c").replace("j", "i").replace("1", "i")
        return m.group(1) + (r if roman(r) else m.group(2)) + m.group(3)
    return re.sub(r"\b([A-Z][a-z]+\.? )([ivxlcyej1]{1,8})([\.,;:])", f, t)
_seq = lambda s: re.findall(r"[a-z]+", s.lower())
VSEQ = {}
def quoted_verse(t, a, e, b, c):
    """a chapter is named and its words are quoted: the verse holding the longest run (5 words or more) of the quotation"""
    if (b, c) not in VSEQ:
        d = collections.defaultdict(set)
        for v in range(1, len(chapters[b][c - 1]) + 1):
            w = _seq(text[b][c][v])
            for j in range(len(w) - 4): d[tuple(w[j:j + 5])].add(v)
        VSEQ[(b, c)] = d
    hits = collections.Counter(); w = _seq(t[max(0, a - 300):a]) + ["#"] + _seq(t[e:e + 350])
    for j in range(len(w) - 4):
        g = tuple(w[j:j + 5]); s = VSEQ[(b, c)].get(g)
        if s and len(s) == 1 and any(x not in STOPW and len(x) > 3 for x in g): hits[next(iter(s))] += 1
    return hits.most_common(1)[0][0] if hits else None
nb_ = collections.defaultdict(collections.Counter)
KN = []
for ln in [*open(f"{raw}/commentary/books.tsv", encoding="utf-8"), *open(f"{raw}/commentary/books2.tsv", encoding="utf-8")]:
    if ln.startswith("K\t"): KN.append(ln.rstrip("\n").split("\t")); continue
    src, b, c, v, t = ln.rstrip("\n").split("\t"); b, c, v = int(b), int(c), int(v)
    if not valid(b, c, v): continue
    x = index[(b, c, v)]
    if src in "GU":
        for r, (a, e) in father_cites(t).items():
            if r[:2] == (b, c) and src == "U" and abs(r[2] - v) <= 1: continue
            note_link(src, x, index[r], t, a, e, False); nb_[src]["verse named"] += 1
        continue
    if src in "BJC": t = fix_ocr(t)
    cs = citations(t)
    for r, (a, e) in cs.items(): note_link(src, x, index[r], t, a, e, False); nb_[src]["verse named"] += 1
    for tb, tc, a, e in chapter_cites(t, list(cs.values())):
        if (tb, tc) == (b, c): continue
        q = quoted_verse(t, a, e, tb, tc)
        if q: note_link(src, x, index[(tb, tc, q)], t, a, e, False); nb_[src]["chapter named, words quoted"] += 1; continue
        q = closest_verse(toks(t[max(0, a - 250):e + 250]), tb, tc)
        if q: note_link(src, x, index[(tb, tc, q)], t, a, e, True); nb_[src]["chapter named, closest wording"] += 1
        else: nb_[src]["skipped"] += 1
    if src == "B":                                          # Bellarmine often quotes the Douay wording without naming the place
        w = [(m.group(0), m.start(), m.end()) for m in re.finditer(r"[a-z]+", t.lower())]; hit = {}; done = {tuple(inv[y][:2]) for y in [index[r] for r in cs]}
        for j in range(len(w) - 5):
            s_ = SH.get(tuple(z[0] for z in w[j:j + 6]))
            if s_ and len(s_) == 1 and sum(z[0] not in STOPW and len(z[0]) > 3 for z in w[j:j + 6]) >= 3: hit.setdefault(next(iter(s_)), (w[j][1], w[j + 5][2]))
        for y, (a, e) in hit.items():
            if inv[y][:2] == (b, c) or (x, y) in out_cnt and "B" in out_cnt[(x, y)]: continue
            note_link("B", x, y, t, a, e, False); nb_["B"]["quoted without a reference"] += 1
for k, v_ in nb_.items(): print(SRCNAME[k] + ":", dict(v_))

# ---------- Knecht: each note belongs to the passage named at the head of its chapter; the verse is found by wording ----------
KTAG = "[Knecht comments on the whole story; this verse is the closest match by wording.] "
KTAG0 = "[Knecht comments on the whole story; the link starts from its opening verse.] "
kfix = lambda t: re.sub(r"\b([1-4]) Petr\b", r"\1 Pet", re.sub(r"\bMa[ir1]k\b", "Mark", t))
def kpassage(h):
    """'Mat. 8, 1 - 13. Mark 1, 40 - 45' -> list of verse lists, in the order printed"""
    h = re.sub(r"(?<=[\s,—-])[il](?=[\s,.—-]|$)", "1", kfix(h)).replace("—", "-").replace("–", "-"); res = []
    h = re.sub(r"[.;]? (?=[1-4] [A-Z])", " | ", h)
    for m in re.finditer(r"((?:[1-4] )?[A-Z][a-z]+)\.?,? (\d[\d ,;.\-to]*)", h):
        w = m.group(1).split(); base = w[-1].lower()
        b = NUM_BOOKS.get(base, {}).get(int(w[0])) if len(w) == 2 else SINGLE.get(base)
        if b is None: continue
        for part in re.split(r";", m.group(2)):
            q = re.sub(r"\s", "", part).strip(".,-")
            if (k := re.match(r"(\d+),(\d+)(?:-|to)(\d+),(\d+)$", q)): c1, v1, c2, v2 = map(int, k.groups())
            elif (k := re.match(r"(\d+),(\d+)-(\d+)", q)): c1, v1, v2 = map(int, k.groups()); c2 = c1
            elif (k := re.match(r"(\d+),(\d+)to(\d+)$", q)): c1, v1, v2 = map(int, k.groups()); c2 = c1
            elif (k := re.match(r"(\d+)to(\d+),(\d+)$", q)): c1, c2, v2 = map(int, k.groups()); v1 = 1
            elif (k := re.match(r"(\d+)-(\d+)$", q)): c1, c2 = map(int, k.groups()); v1, v2 = 1, 999
            elif (k := re.match(r"(\d+),(\d+)$", q)): c1, v1 = map(int, k.groups()); c2, v2 = c1, v1
            elif (k := re.match(r"(\d+)$", q)): c1 = c2 = int(k.group(1)); v1, v2 = 1, 999
            else: continue
            vs = [(b, c, v) for c in range(c1, min(c2, len(chapters[b])) + 1) if c >= 1 for v in range(1, len(chapters[b][c - 1]) + 1) if (c > c1 or v >= v1) and (c < c2 or v <= v2)]
            if vs: res.append(vs)
    return res
kn_ = collections.Counter(); KP = {}
for _, h, j, _, t in KN:
    if j not in KP: KP[j] = kpassage(h); KP[j] or print("Knecht, unread passage:", h)
    if not KP[j]: continue
    t = re.sub(r"^\d ", "", kfix(t)); cs = citations(t); inside = {r for P_ in KP[j] for r in P_}
    cs = {r: sp for r, sp in cs.items() if r not in inside}
    if not cs: continue
    def best_in(ctx):
        sc = sorted(((sum(IDF.get(w, 0) for w in ctx & VT[r]) * (1.15 if r in KP[j][0] else 1), len(ctx & VT[r]), r) for r in inside), key=lambda z: (-z[0], z[2]))
        return sc[0][2] if sc[0][0] >= 9 and sc[0][1] >= 2 and (len(sc) < 2 or sc[1][0] <= .85 * sc[0][0]) else None
    whole = best_in(toks(t[:220])) or best_in(toks(t))
    for r, (a, e) in cs.items():
        near = best_in(toks(t[max(0, a - 260):a])) or whole
        kn_["verse found by wording" if near else "tied to the story's opening verse"] += 1
        note_link("K", index[near or KP[j][0][0]], index[r], t, a, e, True, tag=KTAG if near else KTAG0)
print("Knecht:", dict(kn_))

# ---------- traditional Roman Missal: passages read at the same Mass ----------
MB = {"Exod": "Exodus", "Rev": "Revelation", "Sir": "Sirach", "Jonah": "Jonah", "Phil": "Philippians", "James": "James", "Esther": "Esther", "John": "John"}
def mbook(w): return next(i for i, m in enumerate(MODERN) if m == MB.get(w, w) or (w not in MB and m.startswith(w)))
def passage(s):
    s = s.strip(); m = re.match(r"((?:\d )?[A-Za-z]+) (.*)", s); b = mbook(m.group(1)); vs = []
    for part in m.group(2).split(";"):
        c, r = part.strip().split(":"); c = int(c)
        for q in r.split(","):
            lo, _, hi = q.strip().partition("-")
            for v in range(int(lo), int(hi or lo) + 1):
                assert valid(b, c, v), (s, c, v); vs.append(index[(b, c, v)])
    return vs, f"{trad[b]} {m.group(2)}"
mp = 0
for ln in open(f"{raw}/missal.txt", encoding="utf-8"):
    if not ln.strip(): continue
    day, first, gospel = [z.strip() for z in ln.split("|")]
    gv, gn = passage(gospel)
    for f_ in first.split("&"):
        fv, fn_ = passage(f_); pairs = {(fv[0], gv[0])}
        if len(fv) <= 25: pairs |= {(q, gv[0]) for q in fv}         # each verse is tied to the opening verse of the other reading
        if len(gv) <= 25: pairs |= {(fv[0], q) for q in gv}
        for q, z in pairs:
            k = (min(q, z), max(q, z)); co_cnt[k]["P"] += 1; mp += 1
            if not any(s_ == "P" for s_, _ in co_exc[k]): co_exc[k].insert(0, ("P", f"[{day}] {fn_} is read with {gn}."))
print("Roman Missal pairs:", mp)
print("chapter-only citations resolved (approx):", dict(napprox), "| skipped (no confident match):", dict(nskip))
print("verse-level citations resolved:", dict(ncit), "| directed links:", len(out_cnt))

links = collections.defaultdict(dict)    # x -> {y: [weight, mask, dir]}
for (x, y), cs in out_cnt.items():
    w = sum(cs.values()); mask = functools.reduce(lambda q, z: q | SRC[z], cs, 0); ap = 0 if exact_cnt[(x, y)] else 1
    for a, bb, d in ((x, y, 1), (y, x, 2)):
        e = links[a].setdefault(bb, [0, 0, 0, 1]); e[0] += w; e[1] |= mask; e[2] |= d; e[3] &= ap
for (x, y), cs in co_cnt.items():
    w = sum(cs.values()); mask = functools.reduce(lambda q, z: q | SRC[z], cs, 0)
    for a, bb in ((x, y), (y, x)):
        e = links[a].setdefault(bb, [0, 0, 0, 1]); e[0] += w; e[1] |= mask; e[3] = 0
for k, lst in co_exc.items():
    key = f"{k[0]}>{k[1]}"
    for src, tx in lst:
        exc.setdefault((k[0], k[1]), [])
        if len(exc[(k[0], k[1])]) < 4: exc[(k[0], k[1])].append((src, tx))
total = sum(len(v) for v in links.values())
print("link entries (both directions):", total, "| verses with links:", len(links))

nb = 73
matrix = [[0] * nb for _ in range(nb)]
offs = [0]; body = bytearray(); tgt = bytearray(); cnt = 0
for s in range(n):
    items = sorted(links.get(s, {}).items(), key=lambda kv: (-kv[1][0], kv[0]))
    for y, (w, mask, d, ap) in items:
        body += struct.pack("<I", min(w, 15) | (mask << 4) | (ap << 24) | (d << 25)); tgt += struct.pack("<H", y); matrix[book_of[s]][book_of[y]] += 1; cnt += 1
    offs.append(cnt)
open(f"{out}/links.bin", "wb").write(struct.pack("<I", n) + struct.pack(f"<{n+1}I", *offs) + bytes(body) + bytes(tgt))

notes_out = collections.defaultdict(dict)       # sharded by the book of the first verse: data/notes/<book>.json
for (x, y), lst in exc.items():
    notes_out[book_of[x]][f"{x}>{y}"] = [[s, t] for s, t in lst]
os.makedirs(f"{out}/notes", exist_ok=True)
for b in range(73): json.dump(notes_out.get(b, {}), open(f"{out}/notes/{b}.json", "w"), separators=(",", ":"), ensure_ascii=False)
json.dump([{"name": MODERN[b], "alt": trad[b], "deutero": MODERN[b] in DEUTERO, "chapters": chapters[b]} for b in range(73)],
          open(f"{out}/bible.json", "w"), separators=(",", ":"), ensure_ascii=False)
json.dump(matrix, open(f"{out}/bookmatrix.json", "w"), separators=(",", ":"))

# ---------- report ----------
print("\nCoverage by book (verses with >=1 link / verses; link entries):")
per = collections.defaultdict(lambda: [0, 0, 0])
for s in range(n):
    p = per[book_of[s]]; p[1] += 1
    if links.get(s): p[0] += 1; p[2] += len(links[s])
for b in range(73):
    p = per[b]; star = "  <- deuterocanonical" if MODERN[b] in DEUTERO else ""
    if MODERN[b] in DEUTERO or b in (0, 20, 26, 46, 49, 72): print(f"  {MODERN[b]:<16}{p[0]:>6}/{p[1]:<6}{p[2]:>8} links{star}")
print("total files:", {f: os.path.getsize(f"{out}/{f}") for f in ("bible.json", "links.bin", "bookmatrix.json")})
