#!/usr/bin/env python3
"""
Categorize all General Aptitude questions into clean Aptitude chapters & topicwise tags
instead of raw Year/Session strings.
"""

import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path("/Users/adityakinjawadekar/Documents/100xcode/gate-ec")
Q_PATH = ROOT / "data" / "questions.json"

SPATIAL_RULES = [
    (r"\bunfolded\b|\bcube\b|\bdice\b", "Cubes & Nets"),
    (r"\bfold(?:ed|ing)?\b|\bpunch(?:ed)?\b|\bpaper\b", "Paper Folding & Cutting"),
    (r"\bmirror\b|\breflect(?:ion|ed)?\b|\brotat(?:e|ed|ion)\b", "Mirror & Rotation"),
    (r"\btriangles?\b|\bsquares?\b|\bpolygons?\b|\bshaded\b|\boverlapping\b|\bfigure\b", "Visual Geometry"),
]

DI_RULES = [
    (r"\bpie chart\b|\bbar graph\b|\bbar chart\b|\bline graph\b|\bhistogram\b", "Charts & Graphs"),
    (r"\btable\b|\bdata\b|\bsales\b|\bproduction\b|\bexpenditure\b|\brevenue\b", "Data Interpretation"),
]

ANALYTICAL_RULES = [
    (r"\bsyllogism\b|\ball\s+\w+\s+are\b|\bsome\s+\w+\s+are\b|\bconclusion\b", "Syllogism & Deduction"),
    (r"\bseating\b|\bsitting\b|\brow\b|\bcircular table\b|\bfacing north\b", "Seating & Arrangement"),
    (r"\bdirection\b|\bnorth\b|\bsouth\b|\beast\b|\bwest\b", "Direction Sense"),
    (r"\bclock\b|\bminute hand\b|\bhour hand\b|\bcalendar\b|\bmonday\b|\btuesday\b|\bleap year\b", "Clocks & Calendars"),
    (r"\bmother\b|\bfather\b|\bsister\b|\bbrother\b|\bdaughter\b|\bgrandfather\b", "Blood Relations"),
    (r"\bcode\b|\bcoded\b|\bdecoded\b|\bcipher\b", "Coding & Decoding"),
    (r"\bnext term\b|\bmissing number\b|\bseries\b|\bodd one out\b", "Series & Patterns"),
]

QUANT_RULES = [
    (r"\bprobabilit|\bcoin\b|\bdie\b|\bdeck\b|\bcards\b", "Probability"),
    (r"\bpermut|\bcombin|\barrange|\bways\b|\bcommittee\b", "Permutation & Combination"),
    (r"\bpercent|\bprofit\b|\bloss\b|\bdiscount\b|\binterest\b", "Percentages & Profit/Loss"),
    (r"\bratio\b|\bproportion\b|\bmixture\b|\balligation\b", "Ratio & Proportion"),
    (r"\btime\b.*\bwork\b|\bpipe\b|\bcistern\b|\bdays to complete\b", "Time & Work"),
    (r"\bspeed\b|\btrain\b|\bboat\b|\bstream\b|\bkm/h\b|\bvelocity\b", "Speed, Time & Distance"),
    (r"\barea\b|\bvolume\b|\bperimeter\b|\bcircle\b|\bcylinder\b|\bcone\b|\bsphere\b|\bchord\b", "Geometry & Mensuration"),
    (r"\baverage\b|\bmean\b|\bmedian\b|\bmode\b|\bstandard deviation\b", "Statistics & Averages"),
    (r"\blog\b|\blogarithm\b|\bexponent\b", "Logarithms & Exponents"),
    (r"\bprime\b|\bdivisible\b|\bremainder\b|\bhcf\b|\blcm\b|\bdigit\b|\bunit digit\b", "Number System"),
    (r"\bequation\b|\bquadratic\b|\bpolynomial\b|\binequality\b|\bsequence\b", "Algebra"),
]

VERBAL_RULES = [
    (r"\bgrammatically\b|\bcorrect sentence\b|\bchoose the word\b|\bfill in the blank\b|\bappropriate word\b", "Grammar & Usage"),
    (r"\bsynonym\b|\bantonym\b|\bnearest in meaning\b|\bopposite in meaning\b", "Vocabulary"),
    (r"\bpassage\b|\bauthor\b|\binferred\b|\bparagraph\b|\bargument\b|\bstatement\b", "Reading & Critical Reasoning"),
    (r"\banalogy\b|\b:\s*\w+\s*::", "Verbal Analogy"),
]


def classify_aptitude(q: dict) -> tuple[str, list[str]]:
    text = (q.get("question_latex", "") + " " + " ".join(o.get("text", "") for o in q.get("options", []))).lower()
    has_diag = bool(q.get("diagrams") or any(o.get("diagram") for o in q.get("options", [])))

    tags = []
    chap = None

    # 1. Spatial (especially when diagrams exist or cube/fold/mirror keywords)
    for pat, tag in SPATIAL_RULES:
        if re.search(pat, text):
            if has_diag or tag in ("Cubes & Nets", "Paper Folding & Cutting", "Mirror & Rotation"):
                chap = chap or "Spatial Aptitude"
                if tag not in tags:
                    tags.append(tag)

    # 2. Data Interpretation
    if not chap:
        for pat, tag in DI_RULES:
            if re.search(pat, text) and (has_diag or "chart" in text or "graph" in text or "table" in text):
                chap = "Data Interpretation"
                if tag not in tags:
                    tags.append(tag)

    # 3. Analytical & Logical Reasoning
    for pat, tag in ANALYTICAL_RULES:
        if re.search(pat, text):
            chap = chap or "Analytical & Logical Reasoning"
            if tag not in tags:
                tags.append(tag)

    # 4. Quantitative Aptitude
    for pat, tag in QUANT_RULES:
        if re.search(pat, text):
            chap = chap or "Quantitative Aptitude"
            if tag not in tags:
                tags.append(tag)

    # 5. Verbal Aptitude
    for pat, tag in VERBAL_RULES:
        if re.search(pat, text):
            chap = chap or "Verbal Aptitude"
            if tag not in tags:
                tags.append(tag)

    if not chap:
        # Heuristic fallback: math symbols -> Quantitative, else Verbal
        if "$" in q.get("question_latex", "") or re.search(r"\b\d+\b", text):
            chap = "Quantitative Aptitude"
        else:
            chap = "Verbal Aptitude"

    if not tags:
        tags = [chap]
    return chap, tags[:3]


def main():
    qs = json.loads(Q_PATH.read_text())
    counts = Counter()
    for q in qs:
        if q["subject"] == "General Aptitude":
            chap, tags = classify_aptitude(q)
            q["chapter"] = chap
            q["topics"] = tags
            counts[chap] += 1

    Q_PATH.write_text(json.dumps(qs, indent=2, ensure_ascii=False))
    print("General Aptitude chapter breakdown:")
    for c, n in counts.most_common():
        print(f"  {c}: {n}")


if __name__ == "__main__":
    main()
