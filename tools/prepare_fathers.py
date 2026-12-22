#!/usr/bin/env python3
"""Reduce the HistoricalChristianFaith Commentaries-Database to the Catholic-era patristic / medieval excerpts that contain scripture citations.
Usage: python3 -I prepare_fathers.py DB_CHECKOUT_DIR COMPILED_JSON OUT_TSV KJV_JSON OUT_KJV
  COMPILED_JSON is the output of the database's own `compile_data.py json`.
Keeps authors in: Early Fathers, Western & Medieval, Eastern & Byzantine, Syriac & Oriental; drops authors condemned by a council,
Reformation & modern authors, pseudonymous works, and excerpts quoted second-hand through Aquinas's Catena (already a separate source here)."""
import json, glob, os, re, sys, rtoml
db, comp, out, kjv, outk = sys.argv[1:6]
KEEP = {"Early Fathers (Pre-Nicaea)", "Western & Medieval Theology", "Eastern & Byzantine Theology", "Syriac & Oriental Theology"}
meta = {os.path.basename(os.path.dirname(f)): rtoml.load(open(f)) for f in glob.glob(f"{db}/*/metadata.toml")}
rows = json.load(open(comp)); n = 0
HAS = re.compile(r"\d+:\d+|\b[ivxlc]{1,6}\.\s?\d|\b[A-Z][a-z]{1,8}\.? \d{1,3},? \d")
def quotable(r):
    """"0" = keep the link but never store the wording: no source given, or Aquinas in a modern translation (everything but the Summa)."""
    if not r.get("source_url"): return "0"
    if "Aquinas" in r["father_name"] and "Summa" not in (r.get("source_title") or ""): return "0"
    return "1"
with open(out, "w", encoding="utf-8") as o:
    o.write("father\tbook\tstart\tend\tts\tsource\ttext\tquote\n")
    for r in rows:
        m = meta.get(r["father_name"], {})
        if m.get("father_category") not in KEEP or m.get("condemned_by_council"): continue
        if "quoted by Aquinas" in (r.get("append_to_author_name") or ""): continue
        t = " ".join((r["txt"] or "").split())
        if not HAS.search(t): continue
        o.write("\t".join([r["father_name"], r["book"], str(r["location_start"]), str(r["location_end"]), str(r["ts"]), (r.get("source_title") or "").replace("\t", " "), t, quotable(r)]) + "\n"); n += 1
print("excerpts kept:", n)
json.dump(json.load(open(kjv)), open(outk, "w"), separators=(",", ":"))
