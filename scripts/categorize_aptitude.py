#!/usr/bin/env python3
"""
Categorize all General Aptitude questions into granular Aptitude chapters (subgroups)
and topicwise tags.
"""

import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path("/Users/adityakinjawadekar/Documents/100xcode/gate-ec")
Q_PATH = ROOT / "data" / "questions.json"

# Ordered most-specific-first: (regex, subgroup_chapter, [tags])
APTITUDE_SUBGROUPS = [
    # Spatial
    (r"\bunfolded\b|\bcube\b|\bdice\b", "Spatial — Cubes & Nets", ["Spatial Aptitude", "Cubes & Nets"]),
    (r"\bfold(?:ed|ing)?\b|\bpunch(?:ed)?\b|\bpaper\b", "Spatial — Paper Folding & Cutting", ["Spatial Aptitude", "Paper Folding"]),
    (r"\bmirror\b|\breflect(?:ion|ed)?\b|\brotat(?:e|ed|ion)\b", "Spatial — Mirror & Rotation", ["Spatial Aptitude", "Mirror & Rotation"]),
    # Data Interpretation
    (r"\bpie chart\b|\bbar graph\b|\bbar chart\b|\bline graph\b|\bhistogram\b", "Data Interpretation — Charts & Graphs", ["Data Interpretation", "Charts & Graphs"]),
    (r"\btable\b|\bsales\b|\bproduction\b|\bexpenditure\b|\brevenue\b", "Data Interpretation — Tables & Data", ["Data Interpretation", "Tables"]),
    # Analytical & Logical
    (r"\bsyllogism\b|\ball\s+\w+\s+are\b|\bsome\s+\w+\s+are\b|\bconclusion\b", "Logical — Syllogism & Deduction", ["Analytical Reasoning", "Syllogism"]),
    (r"\bseating\b|\bsitting\b|\bcircular table\b|\bfacing north\b|\barrangement\b", "Logical — Seating & Arrangements", ["Analytical Reasoning", "Seating Arrangement"]),
    (r"\bdirection\b|\bnorth\b|\bsouth\b|\beast\b|\bwest\b", "Logical — Direction Sense", ["Analytical Reasoning", "Direction Sense"]),
    (r"\bclock\b|\bminute hand\b|\bhour hand\b|\bcalendar\b|\bmonday\b|\btuesday\b|\bleap year\b", "Logical — Clocks & Calendars", ["Analytical Reasoning", "Clocks & Calendars"]),
    (r"\bmother\b|\bfather\b|\bsister\b|\bbrother\b|\bdaughter\b|\bgrandfather\b", "Logical — Blood Relations", ["Analytical Reasoning", "Blood Relations"]),
    (r"\bcode\b|\bcoded\b|\bdecoded\b|\bcipher\b|\bnext term\b|\bmissing number\b|\bseries\b|\bodd one out\b", "Logical — Series, Coding & Patterns", ["Analytical Reasoning", "Series & Coding"]),
    # Quantitative
    (r"\bprobabilit|\bcoin\b|\bdie\b|\bdeck\b|\bcards\b", "Quant — Probability", ["Quantitative Aptitude", "Probability"]),
    (r"\bpermut|\bcombin|\barrange|\bways\b|\bcommittee\b", "Quant — Permutation & Combination", ["Quantitative Aptitude", "Permutation & Combination"]),
    (r"\bpercent|\bprofit\b|\bloss\b|\bdiscount\b|\binterest\b", "Quant — Percentages, Profit & Loss", ["Quantitative Aptitude", "Percentages & Profit/Loss"]),
    (r"\bratio\b|\bproportion\b|\bmixture\b|\balligation\b", "Quant — Ratio, Proportion & Mixtures", ["Quantitative Aptitude", "Ratio & Proportion"]),
    (r"\btime\b.*\bwork\b|\bpipe\b|\bcistern\b|\bdays to complete\b", "Quant — Time, Work & Pipes", ["Quantitative Aptitude", "Time & Work"]),
    (r"\bspeed\b|\btrain\b|\bboat\b|\bstream\b|\bkm/h\b|\bvelocity\b", "Quant — Speed, Time & Distance", ["Quantitative Aptitude", "Speed & Distance"]),
    (r"\barea\b|\bvolume\b|\bperimeter\b|\bcircle\b|\bcylinder\b|\bcone\b|\bsphere\b|\bchord\b|\btriangles?\b|\bsquares?\b", "Quant — Geometry & Mensuration", ["Quantitative Aptitude", "Geometry & Mensuration"]),
    (r"\baverage\b|\bmean\b|\bmedian\b|\bmode\b|\bstandard deviation\b", "Quant — Averages & Statistics", ["Quantitative Aptitude", "Averages & Statistics"]),
    (r"\blog\b|\blogarithm\b|\bexponent\b", "Quant — Logarithms & Exponents", ["Quantitative Aptitude", "Logarithms & Exponents"]),
    (r"\bprime\b|\bdivisible\b|\bremainder\b|\bhcf\b|\blcm\b|\bdigit\b|\bunit digit\b|\binteger\b", "Quant — Number System & Divisibility", ["Quantitative Aptitude", "Number System"]),
    (r"\bequation\b|\bquadratic\b|\bpolynomial\b|\binequality\b|\bsequence\b|\bfunction\b", "Quant — Algebra & Equations", ["Quantitative Aptitude", "Algebra"]),
    # Verbal
    (r"\bgrammatically\b|\bcorrect sentence\b|\bchoose the word\b|\bfill in the blank\b|\bappropriate word\b", "Verbal — Grammar & Sentence Completion", ["Verbal Aptitude", "Grammar & Usage"]),
    (r"\bsynonym\b|\bantonym\b|\bnearest in meaning\b|\bopposite in meaning\b|\banalogy\b", "Verbal — Vocabulary & Analogy", ["Verbal Aptitude", "Vocabulary"]),
    (r"\bpassage\b|\bauthor\b|\binferred\b|\bparagraph\b|\bargument\b|\bstatement\b", "Verbal — Reading & Critical Reasoning", ["Verbal Aptitude", "Reading & Reasoning"]),
]


def classify_aptitude(q: dict) -> tuple[str, list[str]]:
    text = (q.get("question_latex", "") + " " + " ".join(o.get("text", "") for o in q.get("options", []))).lower()
    has_diag = bool(q.get("diagrams") or any(o.get("diagram") for o in q.get("options", [])))

    for pat, subgroup, tags in APTITUDE_SUBGROUPS:
        if re.search(pat, text):
            # If it matched Geometry & Mensuration with a diagram and spatial keywords, keep Geometry or Spatial
            if subgroup.startswith("Spatial") and not has_diag and "cube" not in text and "fold" not in text and "mirror" not in text:
                continue
            return subgroup, tags

    if has_diag:
        return "Spatial — Visual Patterns & Figures", ["Spatial Aptitude", "Visual Patterns"]
    if "$" in q.get("question_latex", "") or re.search(r"\b\d+\b", text):
        return "Quant — General Arithmetic", ["Quantitative Aptitude", "Arithmetic"]
    return "Verbal — General Usage", ["Verbal Aptitude", "General Usage"]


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
    print(f"General Aptitude subgroups ({len(counts)}):")
    for c, n in counts.most_common():
        print(f"  {c}: {n}")


if __name__ == "__main__":
    main()
