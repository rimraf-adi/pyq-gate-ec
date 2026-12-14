#!/usr/bin/env python3
"""
Parse PrepFusion GATE EC PDFs (Questions & Solutions) into:
  1. data/questions.json (structured JSON with LaTeX + diagram paths for Next.js)
  2. data/latex/<subject>.tex (pure LaTeX files per subject)
  3. public/diagrams/<subject>/*.png (cropped high-DPI diagrams, raster + vector)
"""

import json
import os
import re
import sys
from collections import defaultdict
from pathlib import Path
import fitz  # PyMuPDF

ROOT = Path("/Users/adityakinjawadekar/Documents/100xcode/gate-ec")
DATA_DIR = ROOT / "data"
LATEX_DIR = DATA_DIR / "latex"
DIAGRAM_DIR = ROOT / "public" / "diagrams"

# Unicode Mathematical Alphanumeric Symbols & operators -> LaTeX
MATH_CHAR_MAP = {
    "−": "-", "×": r"\times ", "÷": r"\div ", "±": r"\pm ", "∓": r"\mp ",
    "·": r"\cdot ", "⋅": r"\cdot ", "∗": "*", "∘": r"\circ ",
    "≤": r"\le ", "≥": r"\ge ", "≠": r"\neq ", "≈": r"\approx ", "≡": r"\equiv ",
    "∼": r"\sim ", "≃": r"\simeq ", "≅": r"\cong ", "∝": r"\propto ",
    "∞": r"\infty ", "∂": r"\partial ", "∇": r"\nabla ",
    "∫": r"\int ", "∬": r"\iint ", "∭": r"\iiint ", "∮": r"\oint ",
    "∑": r"\sum ", "∏": r"\prod ", "√": r"\sqrt",
    "⇒": r"\Rightarrow ", "⇐": r"\Leftarrow ", "⇔": r"\Leftrightarrow ",
    "→": r"\to ", "←": r"\leftarrow ", "↔": r"\leftrightarrow ", "↦": r"\mapsto ",
    "∈": r"\in ", "∉": r"\notin ", "⊂": r"\subset ", "⊆": r"\subseteq ",
    "⊃": r"\supset ", "⊇": r"\supseteq ", "∪": r"\cup ", "∩": r"\cap ",
    "∅": r"\emptyset ", "∀": r"\forall ", "∃": r"\exists ", "¬": r"\neg ",
    "∧": r"\land ", "∨": r"\lor ", "⊕": r"\oplus ", "⊗": r"\otimes ",
    "°": r"^\circ", "∠": r"\angle ", "⊥": r"\perp ", "∥": r"\parallel ",
    "△": r"\triangle ", "′": "'", "″": "''",
    "⟨": r"\langle ", "⟩": r"\rangle ", "⌊": r"\lfloor ", "⌋": r"\rfloor ",
    "⌈": r"\lceil ", "⌉": r"\rceil ",
    "…": r"\dots ", "⋯": r"\cdots ", "⋮": r"\vdots ", "⋱": r"\ddots ",
    "ℓ": r"\ell ", "ℏ": r"\hbar ", "ℝ": r"\mathbb{R}", "ℂ": r"\mathbb{C}",
    "ℤ": r"\mathbb{Z}", "ℕ": r"\mathbb{N}", "ℚ": r"\mathbb{Q}",
    "Ω": r"\Omega ", "Ω": r"\Omega ", "μ": r"\mu ", "µ": r"\mu ",
    "α": r"\alpha ", "β": r"\beta ", "γ": r"\gamma ", "δ": r"\delta ",
    "ε": r"\epsilon ", "ϵ": r"\varepsilon ", "ζ": r"\zeta ", "η": r"\eta ",
    "θ": r"\theta ", "ϑ": r"\vartheta ", "ι": r"\iota ", "κ": r"\kappa ",
    "λ": r"\lambda ", "ν": r"\nu ", "ξ": r"\xi ", "π": r"\pi ",
    "ϖ": r"\varpi ", "ρ": r"\rho ", "ϱ": r"\varrho ", "σ": r"\sigma ",
    "ς": r"\varsigma ", "τ": r"\tau ", "υ": r"\upsilon ", "φ": r"\phi ",
    "ϕ": r"\varphi ", "χ": r"\chi ", "ψ": r"\psi ", "ω": r"\omega ",
    "Γ": r"\Gamma ", "Δ": r"\Delta ", "Θ": r"\Theta ", "Λ": r"\Lambda ",
    "Ξ": r"\Xi ", "Π": r"\Pi ", "Σ": r"\Sigma ", "Υ": r"\Upsilon ",
    "Φ": r"\Phi ", "Ψ": r"\Psi ",
    "“": '"', "”": '"', "‘": "'", "’": "'", "–": "-", "—": "—",
    "\u00a0": " ",
}

GREEK_MATH_ITALIC = {
    0x1D6FC: r"\alpha ", 0x1D6FD: r"\beta ", 0x1D6FE: r"\gamma ", 0x1D6FF: r"\delta ",
    0x1D700: r"\epsilon ", 0x1D701: r"\zeta ", 0x1D702: r"\eta ", 0x1D703: r"\theta ",
    0x1D704: r"\iota ", 0x1D705: r"\kappa ", 0x1D706: r"\lambda ", 0x1D707: r"\mu ",
    0x1D708: r"\nu ", 0x1D709: r"\xi ", 0x1D70A: "o", 0x1D70B: r"\pi ",
    0x1D70C: r"\rho ", 0x1D70D: r"\varsigma ", 0x1D70E: r"\sigma ", 0x1D70F: r"\tau ",
    0x1D710: r"\upsilon ", 0x1D711: r"\phi ", 0x1D712: r"\chi ", 0x1D713: r"\psi ",
    0x1D714: r"\omega ", 0x1D715: r"\partial ", 0x1D716: r"\varepsilon ",
    0x1D717: r"\vartheta ", 0x1D718: r"\varkappa ", 0x1D719: r"\varphi ",
    0x1D71A: r"\varrho ", 0x1D71B: r"\varpi ",
    0x1D6E2: "A", 0x1D6E3: "B", 0x1D6E4: r"\Gamma ", 0x1D6E5: r"\Delta ",
    0x1D6EF: r"\Xi ", 0x1D6F1: r"\Pi ", 0x1D6F4: r"\Sigma ", 0x1D6F7: r"\Phi ",
    0x1D6F9: r"\Psi ", 0x1D6FA: r"\Omega ",
}

MATH_EXCEPTIONS = {
    0x210E: "h", 0x210F: r"\hbar ", 0x2113: r"\ell ",
    0x211D: r"\mathbb{R}", 0x2102: r"\mathbb{C}", 0x2124: r"\mathbb{Z}", 0x2115: r"\mathbb{N}",
}

Q_HEADER_RE = re.compile(
    r"^(Q\d+\.\d+\.\d+)\s+(MCQ|MSQ|NAT)\s+(\d{4})\s+(\d+M)(?:\s+Ans:\s*(.+?))?(?:\s*▶?\s*VIDEO SOLUTION)?\s*$"
)
FIG_CAPTION_RE = re.compile(r"^Fig\.\s*(Solution\s+)?Q\d+\.\d+\.\d+")


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def decode_math_char(ch: str) -> tuple[str, bool]:
    cp = ord(ch)
    if cp in MATH_EXCEPTIONS:
        return MATH_EXCEPTIONS[cp], True
    if cp in GREEK_MATH_ITALIC:
        return GREEK_MATH_ITALIC[cp], True
    if 0x1D434 <= cp <= 0x1D44D:
        return chr(ord("A") + (cp - 0x1D434)), True
    if 0x1D44E <= cp <= 0x1D467:
        return chr(ord("a") + (cp - 0x1D44E)), True
    if 0x1D400 <= cp <= 0x1D419:
        return chr(ord("A") + (cp - 0x1D400)), True
    if 0x1D41A <= cp <= 0x1D433:
        return chr(ord("a") + (cp - 0x1D41A)), True
    if 0x1D468 <= cp <= 0x1D481:
        return chr(ord("A") + (cp - 0x1D468)), True
    if 0x1D482 <= cp <= 0x1D49B:
        return chr(ord("a") + (cp - 0x1D482)), True
    if 0x1D7CE <= cp <= 0x1D7D7:
        return chr(ord("0") + (cp - 0x1D7CE)), True
    if 0x1D7E2 <= cp <= 0x1D7EB:
        return chr(ord("0") + (cp - 0x1D7E2)), True
    if ch in MATH_CHAR_MAP:
        return MATH_CHAR_MAP[ch], True
    return ch, False


def is_math_font(font_name: str) -> bool:
    f = font_name.lower()
    return any(k in f for k in ("newtxmi", "txsys", "txmia", "txexs", "cmmi", "cmsy", "cmex", "latinmodernmath", "stix"))


def normalize_span(span: dict) -> dict:
    out = []
    has_math = is_math_font(span["font"])
    for ch in span["text"]:
        mapped, m = decode_math_char(ch)
        out.append(mapped)
        if m:
            has_math = True
    return {
        "text": "".join(out),
        "raw": span["text"],
        "size": span["size"],
        "y": span["origin"][1],
        "bbox": span["bbox"],
        "is_math": has_math,
        "font": span["font"],
    }


def rects_close(r1, r2, pad=10.0):
    return not (r1[2] + pad < r2[0] or r2[2] + pad < r1[0] or r1[3] + pad < r2[1] or r2[3] + pad < r1[1])


def union_rect(r1, r2):
    return (min(r1[0], r2[0]), min(r1[1], r2[1]), max(r1[2], r2[2]), max(r1[3], r2[3]))


def center_in_rect(bbox, r, pad=4.0):
    cx = (bbox[0] + bbox[2]) / 2
    cy = (bbox[1] + bbox[3]) / 2
    return (r[0] - pad <= cx <= r[2] + pad) and (r[1] - pad <= cy <= r[3] + pad)


def extract_page_diagrams(page: fitz.Page, two_col: bool, text_blocks: list[dict]) -> tuple[list[dict], list[tuple]]:
    pw, ph = page.rect.width, page.rect.height
    candidates = []
    frac_bars = []

    for img in page.get_images(full=True):
        xref = img[0]
        for r in page.get_image_rects(xref):
            if r.y0 < 82 and r.height < 45:
                continue
            if r.width < 18 or r.height < 18:
                continue
            candidates.append((r.x0, r.y0, r.x1, r.y1, "image"))

    for d in page.get_drawings():
        r = d["rect"]
        w, h = r.width, r.height
        if r.y0 < 80 or r.y1 > ph - 35:
            continue
        if two_col and abs(r.x0 - pw / 2) < 15 and w < 5 and h > 100:
            continue
        if w > pw * 0.75 and h < 5:
            continue
        if h <= 2.2 and 4.0 <= w <= 180.0:
            frac_bars.append((r.x0, r.y0, r.x1, r.y1))
            continue
        if w < 1.5 and h < 1.5:
            continue
        candidates.append((r.x0, r.y0, r.x1, r.y1, "vector"))

    used = [False] * len(candidates)
    clusters = []
    for i in range(len(candidates)):
        if used[i]:
            continue
        used[i] = True
        cur = candidates[i][:4]
        kind = candidates[i][4]
        col = 0 if (not two_col or (cur[0] + cur[2]) / 2 < pw / 2) else 1
        changed = True
        while changed:
            changed = False
            for j in range(len(candidates)):
                if used[j]:
                    continue
                cand = candidates[j][:4]
                cand_col = 0 if (not two_col or (cand[0] + cand[2]) / 2 < pw / 2) else 1
                if two_col and cand_col != col:
                    continue
                if rects_close(cur, cand, pad=12.0):
                    used[j] = True
                    cur = union_rect(cur, cand)
                    if candidates[j][4] == "image":
                        kind = "image"
                    changed = True

        w, h = cur[2] - cur[0], cur[3] - cur[1]
        if w < 28 or h < 24:
            continue

        # Filter out UI boxes (VIDEO SOLUTION / Key Points / NAT answer box)
        if kind == "vector":
            inside_txt = []
            for b in text_blocks:
                if center_in_rect(b["bbox"], cur, pad=4.0):
                    inside_txt.append(b["plain"])
            joined = " ".join(inside_txt)
            if "VIDEO SOLUTION" in joined or "Key Points" in joined or Q_HEADER_RE.match(joined.strip()):
                continue
            # Also skip pure text-box borders that have > 180 chars of prose inside
            if len(joined) > 180 and not any("Fig." in b["plain"] for b in text_blocks if abs(b["bbox"][1] - cur[3]) < 25):
                continue

        clusters.append({"rect": cur, "col": col, "kind": kind})

    return clusters, frac_bars


def spans_to_latex(spans: list[dict]) -> str:
    if not spans:
        return ""
    sizes = [s["size"] for s in spans if s["text"].strip()]
    base_size = max(sizes) if sizes else 10.9
    ys = [s["y"] for s in spans if abs(s["size"] - base_size) < 1.0 and s["text"].strip()]
    base_y = sum(ys) / len(ys) if ys else spans[0]["y"]

    parts = []
    in_math = False

    def close_math():
        nonlocal in_math
        if in_math:
            parts.append("$")
            in_math = False

    def open_math():
        nonlocal in_math
        if not in_math:
            parts.append("$")
            in_math = True

    i = 0
    while i < len(spans):
        s = spans[i]
        txt = s["text"]
        if not txt:
            i += 1
            continue
        is_sub = s["size"] < base_size * 0.85 and s["y"] > base_y + 1.5
        is_sup = s["size"] < base_size * 0.85 and s["y"] < base_y - 1.5
        is_m = s["is_math"] or is_sub or is_sup

        if is_sub or is_sup:
            open_math()
            tag = "_" if is_sub else "^"
            grp = [txt.strip()]
            j = i + 1
            while j < len(spans):
                sj = spans[j]
                sj_sub = sj["size"] < base_size * 0.85 and sj["y"] > base_y + 1.5
                sj_sup = sj["size"] < base_size * 0.85 and sj["y"] < base_y - 1.5
                if (is_sub and sj_sub) or (is_sup and sj_sup):
                    grp.append(sj["text"].strip())
                    j += 1
                else:
                    break
            inner = "".join(grp)
            if len(inner) == 1 and inner.isalnum():
                parts.append(f"{tag}{inner}")
            else:
                parts.append(f"{tag}{{{inner}}}")
            i = j
            continue

        if is_m and txt.strip():
            open_math()
            parts.append(txt)
        else:
            if txt.strip():
                close_math()
            parts.append(txt)
        i += 1

    close_math()
    res = "".join(parts)
    res = re.sub(r"\$\s+\$", " ", res)
    res = res.replace("$$", "")
    return res.strip()


def extract_page_items(page: fitz.Page, two_col: bool) -> tuple[list[dict], list[dict]]:
    """
    Extract ordered items (text lines + diagram placeholders) per column on a page.
    Returns (items, diagrams) where each item has col, y, type ('line'|'diagram'), text/latex/rect.
    """
    pw, ph = page.rect.width, page.rect.height
    d = page.get_text("dict")

    # Pre-collect text blocks with plain text
    raw_blocks = []
    for b in d["blocks"]:
        if b["type"] != 0:
            continue
        if b["bbox"][1] < 80 or b["bbox"][3] > ph - 32:
            continue  # skip running header & page number footer
        lines_norm = []
        plain_parts = []
        for l in b["lines"]:
            nsp = [normalize_span(s) for s in l["spans"]]
            plain = "".join(s["text"] for s in nsp).strip()
            if plain:
                lines_norm.append({"bbox": l["bbox"], "spans": nsp, "plain": plain})
                plain_parts.append(plain)
        if lines_norm:
            raw_blocks.append({
                "bbox": b["bbox"],
                "lines": lines_norm,
                "plain": " ".join(plain_parts),
            })

    diagrams, frac_bars = extract_page_diagrams(page, two_col, raw_blocks)

    # Flatten lines and filter out lines that are labels inside a diagram rect
    raw_lines = []
    for b in raw_blocks:
        for l in b["lines"]:
            if not FIG_CAPTION_RE.match(l["plain"]):
                if any(center_in_rect(l["bbox"], dg["rect"], pad=3.0) for dg in diagrams):
                    continue
            col = 0 if (not two_col or (l["bbox"][0] + l["bbox"][2]) / 2 < pw / 2) else 1
            raw_lines.append({
                "col": col,
                "x0": l["bbox"][0],
                "x1": l["bbox"][2],
                "y0": l["bbox"][1],
                "y1": l["bbox"][3],
                "cy": (l["bbox"][1] + l["bbox"][3]) / 2,
                "spans": l["spans"],
                "plain": l["plain"],
            })

    # Reconstruct fractions using frac_bars: find num above and den below each bar
    consumed_line_ids = set()
    frac_synthetics = []
    for bar in frac_bars:
        bx0, by0, bx1, by1 = bar
        bcol = 0 if (not two_col or (bx0 + bx1) / 2 < pw / 2) else 1
        num_lines = []
        den_lines = []
        for idx, rl in enumerate(raw_lines):
            if idx in consumed_line_ids or rl["col"] != bcol:
                continue
            # Horizontal overlap with bar
            if rl["x1"] < bx0 - 6 or rl["x0"] > bx1 + 6:
                continue
            # Must be narrower than or roughly equal to bar + 12pt
            if (rl["x1"] - rl["x0"]) > (bx1 - bx0) + 20:
                continue
            if by0 - 15 <= rl["y1"] <= by0 + 3 and rl["y0"] < by0:
                num_lines.append((idx, rl))
            elif by1 - 3 <= rl["y0"] <= by1 + 15 and rl["y1"] > by1:
                den_lines.append((idx, rl))
        if num_lines and den_lines:
            num_lines.sort(key=lambda x: x[1]["x0"])
            den_lines.sort(key=lambda x: x[1]["x0"])
            num_txt = " ".join(spans_to_latex(x[1]["spans"]).strip("$") for x in num_lines).strip()
            den_txt = " ".join(spans_to_latex(x[1]["spans"]).strip("$") for x in den_lines).strip()
            for idx, _ in num_lines + den_lines:
                consumed_line_ids.add(idx)
            frac_synthetics.append({
                "col": bcol,
                "x0": bx0,
                "x1": bx1,
                "y0": by0 - 6,
                "y1": by1 + 6,
                "cy": (by0 + by1) / 2,
                "spans": [{
                    "text": rf"\frac{{{num_txt}}}{{{den_txt}}}",
                    "raw": "",
                    "size": 10.9,
                    "y": by0 + 2,
                    "bbox": (bx0, by0 - 6, bx1, by1 + 6),
                    "is_math": True,
                    "font": "NewTXMI",
                }],
                "plain": f"({num_txt})/({den_txt})",
            })

    active_lines = [rl for idx, rl in enumerate(raw_lines) if idx not in consumed_line_ids] + frac_synthetics
    active_lines.sort(key=lambda l: (l["col"], l["cy"], l["x0"]))

    # Merge lines on the same visual row (same col, abs(cy - row_cy) <= 4.5)
    merged_lines = []
    for rl in active_lines:
        if merged_lines and merged_lines[-1]["col"] == rl["col"] and abs(merged_lines[-1]["cy"] - rl["cy"]) <= 4.5:
            prev = merged_lines[-1]
            # Add a space span if there's an x-gap
            if rl["x0"] - prev["x1"] > 2.0 and prev["spans"] and rl["spans"]:
                prev["spans"].append({
                    "text": " ", "raw": " ", "size": prev["spans"][-1]["size"],
                    "y": prev["spans"][-1]["y"], "bbox": prev["spans"][-1]["bbox"],
                    "is_math": False, "font": prev["spans"][-1]["font"],
                })
            prev["spans"].extend(rl["spans"])
            prev["x1"] = max(prev["x1"], rl["x1"])
            prev["plain"] = (prev["plain"] + " " + rl["plain"]).strip()
        else:
            merged_lines.append(dict(rl, spans=list(rl["spans"])))

    lines = []
    for ml in merged_lines:
        lines.append({
            "col": ml["col"],
            "y": ml["y0"],
            "plain": ml["plain"],
            "latex": spans_to_latex(ml["spans"]),
        })

    # Combine items: lines + diagrams, sorted by (col, y)
    items = []
    for l in lines:
        items.append({"type": "line", **l})
    for idx, dg in enumerate(diagrams):
        items.append({"type": "diagram", "col": dg["col"], "y": dg["rect"][1], "rect": dg["rect"], "kind": dg["kind"], "idx": idx})

    items.sort(key=lambda it: (it["col"], it["y"]))
    return items, diagrams


def parse_question_pdf(pdf_path: Path, filter_ec: bool, default_subject: str | None = None, max_pages: int | None = None) -> list[dict]:
    doc = fitz.open(pdf_path)
    toc = doc.get_toc()

    # Build map: page_idx (0-based) -> list of (subject, chapter, q_id) from TOC
    # Also determine which pages belong to EC
    ec_pages = set()
    cur_subject = default_subject or ""
    cur_chapter = ""
    in_ec = not filter_ec

    for lvl, title, page_no in toc:
        t = title.strip()
        if filter_ec:
            if lvl == 1:
                cur_subject = re.sub(r"\s*\([^)]*\)\s*$", "", t)
                in_ec = False
            elif lvl == 2:
                in_ec = t.startswith("EC")
            elif lvl == 3 and in_ec:
                cur_chapter = t
        else:
            if lvl == 1:
                cur_subject = t
                cur_chapter = ""
            elif lvl == 2:
                cur_chapter = t
        if in_ec and re.match(r"^Q\d+\.\d+\.\d+$", t):
            ec_pages.add(page_no - 1)

    if not ec_pages:
        return []

    min_p, max_p = min(ec_pages), max(ec_pages)
    # Build ordered list of (start_page, subject, chapter, q_id)
    q_meta_lookup = {}
    cur_subject = default_subject or ""
    cur_chapter = ""
    in_ec = not filter_ec
    for lvl, title, page_no in toc:
        t = title.strip()
        if filter_ec:
            if lvl == 1:
                cur_subject = re.sub(r"\s*\([^)]*\)\s*$", "", t)
                in_ec = False
            elif lvl == 2:
                in_ec = t.startswith("EC")
            elif lvl == 3 and in_ec:
                cur_chapter = t
        else:
            if lvl == 1:
                cur_subject = t
                cur_chapter = ""
            elif lvl == 2:
                cur_chapter = t
        if in_ec and re.match(r"^Q\d+\.\d+\.\d+$", t):
            # In Aptitude, lvl 1 is Year, lvl 2 is Session
            subj = "General Aptitude" if "apti" in pdf_path.name.lower() else cur_subject
            chap = f"{cur_subject} — {cur_chapter}" if "apti" in pdf_path.name.lower() else cur_chapter
            q_meta_lookup[(t, page_no - 1)] = (subj, chap)

    questions = []
    cur_q = None
    seen_pages = sorted(ec_pages)
    # Include contiguous pages between min_p and max_p that are in ec_pages (plus next page if a question spills over)
    pages_to_scan = set(ec_pages)
    for p in list(ec_pages):
        if p + 1 < len(doc):
            pages_to_scan.add(p + 1)

    for pno in sorted(pages_to_scan)[:max_pages]:
        page = doc[pno]
        items, _ = extract_page_items(page, two_col=True)
        for it in items:
            if it["type"] == "line":
                m = Q_HEADER_RE.match(it["plain"])
                if m:
                    if cur_q:
                        questions.append(cur_q)
                    q_id, q_type, year, marks, ans = m.groups()
                    subj, chap = q_meta_lookup.get((q_id, pno)) or q_meta_lookup.get((q_id, pno - 1)) or (default_subject or "Unknown", "")
                    # Skip if we're in a filter_ec PDF and this question isn't in EC TOC
                    if filter_ec and (q_id, pno) not in q_meta_lookup and (q_id, pno - 1) not in q_meta_lookup:
                        cur_q = None
                        continue
                    uid = f"{slugify(subj)}_{slugify(chap)[:24]}_{q_id}".strip("_")
                    cur_q = {
                        "uid": uid,
                        "id": q_id,
                        "subject": subj,
                        "chapter": chap,
                        "type": q_type,
                        "year": int(year),
                        "marks": marks,
                        "page": pno + 1,
                        "source_pdf": str(pdf_path.relative_to(ROOT)),
                        "lines": [],
                        "diagrams": [],
                    }
                    continue
                if cur_q is not None:
                    if FIG_CAPTION_RE.match(it["plain"]):
                        continue
                    cur_q["lines"].append(it["latex"])
            elif it["type"] == "diagram" and cur_q is not None:
                subj_slug = slugify(cur_q["subject"])
                out_dir = DIAGRAM_DIR / subj_slug
                out_dir.mkdir(parents=True, exist_ok=True)
                fname = f"{cur_q['uid']}_q_{len(cur_q['diagrams']) + 1}.png"
                out_path = out_dir / fname
                r = fitz.Rect(it["rect"]) + (-4, -4, 4, 4)
                pix = page.get_pixmap(clip=r, dpi=220)
                pix.save(str(out_path))
                rel_diag = f"/diagrams/{subj_slug}/{fname}"
                cur_q["diagrams"].append(rel_diag)
                cur_q["lines"].append(f"\n\\begin{{center}}\\includegraphics[width=0.75\\linewidth]{{{rel_diag}}}\\end{{center}}\n")

    if cur_q:
        questions.append(cur_q)

    # Post-process lines into body + options A/B/C/D
    for q in questions:
        text = "\n".join(q.pop("lines"))
        # Split options if MCQ/MSQ
        opts = []
        body = text
        opt_matches = list(re.finditer(r"(?m)^([A-D])\.\s+", text))
        if len(opt_matches) >= 2 and opt_matches[0].group(1) == "A":
            body = text[:opt_matches[0].start()].strip()
            for idx, om in enumerate(opt_matches):
                start = om.end()
                end = opt_matches[idx + 1].start() if idx + 1 < len(opt_matches) else len(text)
                opts.append({"label": om.group(1), "text": text[start:end].strip()})
        q["question_latex"] = body
        q["options"] = opts
    return questions


def test_one():
    os.chdir(ROOT)
    qs = parse_question_pdf(Path("pdfs/SiliconX/Questions/siliconx.pdf"), filter_ec=False, max_pages=6)
    print(f"Parsed {len(qs)} questions from first 6 EC pages of siliconx.pdf")
    for q in qs[:6]:
        print("===", q["id"], q["subject"], q["chapter"], q["type"], q["year"], q["marks"], "diags:", q["diagrams"])
        print(q["question_latex"])
        if q["options"]:
            print("  Options:", [f"{o['label']}: {o['text']}" for o in q["options"]])


if __name__ == "__main__":
    test_one()
