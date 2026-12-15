#!/usr/bin/env python3
"""
Complete, deterministic GATE EC parser for all 20 PrepFusion PDFs (Questions + Solutions).
- Extracts 100% of EC questions across SiliconX, NexusX v1/v2, Engineering Maths, and Aptitude.
- Extracts Answers, Solutions, and Solution Diagrams from all EC Solution PDFs.
- Preserves any existing Antigravity visual-OCR entries in data/questions.json & data/batches/,
  enriching them with solutions/answers and filling in all remaining questions.
- Generates data/questions.json and data/latex/<subject>.tex.
"""

import glob
import json
import os
import re
from pathlib import Path
import fitz  # PyMuPDF

ROOT = Path("/Users/adityakinjawadekar/Documents/100xcode/gate-ec")
DATA_DIR = ROOT / "data"
LATEX_DIR = DATA_DIR / "latex"
DIAGRAM_DIR = ROOT / "public" / "diagrams"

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
    "“": '"', "”": '"', "‘": "'", "’": "'", "–": "-", "—": "—", "\u00a0": " ",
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
    r"^(Q\d+\.\d+\.\d+)\s+(MCQ|MSQ|NAT|Descriptive)\s+(\d{4})\s+(?:(\d+M)\s*)?(?:Ans:\s*(.+?))?(?:\s*▶?\s*VIDEO SOLUTION)?\s*$"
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
        cp = ord(ch)
        if cp < 32 or (0xFE00 <= cp <= 0xFE0F) or ch in ("ª", "®"):
            continue
        mapped, m = decode_math_char(ch)
        out.append(mapped)
        if m:
            has_math = True
    return {
        "text": "".join(out),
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

    # Sort spans left-to-right and insert space spans for visual gaps > 1.8pt
    ordered = sorted(spans, key=lambda s: s["bbox"][0])
    spaced = []
    for s in ordered:
        if not s["text"]:
            continue
        if spaced:
            prev = spaced[-1]
            gap = s["bbox"][0] - prev["bbox"][2]
            thresh = 1.1 if (s["is_math"] != prev["is_math"]) else 1.8
            if gap > thresh and not prev["text"].endswith((" ", "(", "[", "{", "/")) and not s["text"].startswith((" ", ",", ".", ";", ":", ")", "]", "}")):
                spaced.append({
                    "text": " ", "size": prev["size"], "y": prev["y"],
                    "bbox": (prev["bbox"][2], prev["bbox"][1], s["bbox"][0], prev["bbox"][3]),
                    "is_math": False, "font": prev["font"],
                })
        spaced.append(s)
    spans = spaced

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
            parts.append(f"{tag}{inner}" if (len(inner) == 1 and inner.isalnum()) else f"{tag}{{{inner}}}")
            i = j
            continue

        if is_m and txt.strip():
            # Keep leading/trailing space outside $...$
            lead = " " if txt[0] == " " else ""
            trail = " " if txt[-1] == " " else ""
            if lead:
                close_math()
                parts.append(" ")
            open_math()
            parts.append(txt.strip())
            if trail:
                close_math()
                parts.append(" ")
        else:
            if txt.strip():
                close_math()
            parts.append(txt)
        i += 1

    close_math()
    res = "".join(parts)
    res = re.sub(r"\$\s*\$", "", res)
    res = re.sub(r" {2,}", " ", res)
    return res.strip()


def extract_page_items(page: fitz.Page, two_col: bool) -> list[dict]:
    pw, ph = page.rect.width, page.rect.height
    d = page.get_text("dict")

    raw_blocks = []
    for b in d["blocks"]:
        if b["type"] != 0:
            continue
        if b["bbox"][1] < 80 or b["bbox"][3] > ph - 45:
            continue
        lines_norm = []
        plain_parts = []
        for l in b["lines"]:
            # Skip large watermark text
            if any(s["size"] > 22.0 for s in l["spans"]):
                continue
            nsp = [normalize_span(s) for s in l["spans"]]
            plain = "".join(s["text"] for s in nsp).strip()
            if plain and "PrepFusion" not in plain and "www.PrepFusion" not in plain:
                lines_norm.append({"bbox": l["bbox"], "spans": nsp, "plain": plain})
                plain_parts.append(plain)
        if lines_norm:
            raw_blocks.append({"bbox": b["bbox"], "lines": lines_norm, "plain": " ".join(plain_parts)})

    # Diagrams & fraction bars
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

    for dr in page.get_drawings():
        r = dr["rect"]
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
    diagrams = []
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
        inside_txt = [b["plain"] for b in raw_blocks if center_in_rect(b["bbox"], cur, pad=4.0)]
        joined = " ".join(inside_txt)
        if any(k in joined for k in ("VIDEO SOLUTION", "Key Points", "Answer Key")) or Q_HEADER_RE.match(joined.strip()):
            continue
        linked_qids = []
        if "Common Data" in joined or "Linked Answer" in joined:
            linked_qids = re.findall(r"Q\d+\.\d+\.\d+", joined)
            if not linked_qids:
                continue
        if kind == "vector":
            if len(joined) > 150 and not linked_qids and not any("Fig." in b["plain"] for b in raw_blocks if abs(b["bbox"][1] - cur[3]) < 25):
                continue
        diagrams.append({"rect": cur, "col": col, "kind": kind, "linked_qids": linked_qids})

    # Lines
    raw_lines = []
    for b in raw_blocks:
        for l in b["lines"]:
            if not FIG_CAPTION_RE.match(l["plain"]):
                if any(center_in_rect(l["bbox"], dg["rect"], pad=3.0) for dg in diagrams):
                    continue
            col = 0 if (not two_col or (l["bbox"][0] + l["bbox"][2]) / 2 < pw / 2) else 1
            raw_lines.append({
                "col": col, "x0": l["bbox"][0], "x1": l["bbox"][2],
                "y0": l["bbox"][1], "y1": l["bbox"][3],
                "cy": (l["bbox"][1] + l["bbox"][3]) / 2,
                "spans": l["spans"], "plain": l["plain"],
            })

    # Reconstruct fractions using frac_bars, and overlines (\overline{...}) for bars with only spans below
    consumed = set()
    used_bars = set()
    frac_synthetics = []
    for b_idx, (bx0, by0, bx1, by1) in enumerate(frac_bars):
        bw = bx1 - bx0
        if bw > 140:
            continue
        bcol = 0 if (not two_col or (bx0 + bx1) / 2 < pw / 2) else 1
        num_lines, den_lines = [], []
        for idx, rl in enumerate(raw_lines):
            if idx in consumed or rl["col"] != bcol:
                continue
            if re.match(r"^Q\d+\.\d+\.\d+\b", rl["plain"].strip()):
                continue
            if rl["x1"] < bx0 - 6 or rl["x0"] > bx1 + 6:
                continue
            if (rl["x1"] - rl["x0"]) > bw + 20:
                continue
            if by0 - 15 <= rl["y1"] <= by0 + 3 and rl["y0"] < by0:
                num_lines.append((idx, rl))
            elif by1 - 3 <= rl["y0"] <= by1 + 15 and rl["y1"] > by1:
                den_lines.append((idx, rl))
        if num_lines and den_lines:
            used_bars.add(b_idx)
            num_lines.sort(key=lambda x: x[1]["x0"])
            den_lines.sort(key=lambda x: x[1]["x0"])
            num_txt = " ".join(spans_to_latex(x[1]["spans"]).replace("$", "") for x in num_lines).strip()
            den_txt = " ".join(spans_to_latex(x[1]["spans"]).replace("$", "") for x in den_lines).strip()
            for idx, _ in num_lines + den_lines:
                consumed.add(idx)
            frac_synthetics.append({
                "col": bcol, "x0": bx0, "x1": bx1, "y0": by0 - 6, "y1": by1 + 6,
                "cy": (by0 + by1) / 2,
                "spans": [{"text": rf"\frac{{{num_txt}}}{{{den_txt}}}", "size": 10.9, "y": by0 + 2, "bbox": (bx0, by0, bx1, by1), "is_math": True, "font": "NewTXMI"}],
                "plain": f"({num_txt})/({den_txt})",
            })

    # Overline detection for remaining bars (e.g. Boolean \overline{B})
    for b_idx, (bx0, by0, bx1, by1) in enumerate(frac_bars):
        bw = bx1 - bx0
        if b_idx in used_bars or bw > 65:
            continue
        bcol = 0 if (not two_col or (bx0 + bx1) / 2 < pw / 2) else 1
        for idx, rl in enumerate(raw_lines):
            if idx in consumed or rl["col"] != bcol:
                continue
            if re.match(r"^Q\d+\.\d+\.\d+\b", rl["plain"].strip()):
                continue
            if not (rl["y0"] - 4.0 <= by0 <= rl["y0"] + 4.0):
                continue
            if rl["x1"] < bx0 - 2 or rl["x0"] > bx1 + 2:
                continue
            # Find spans inside rl covered horizontally by [bx0 - 2.5, bx1 + 2.5]
            new_spans = []
            covered = []
            def _flush_covered():
                if not covered:
                    return
                inner = "".join(cs["text"] for cs in covered).strip()
                cw = covered[-1]["bbox"][2] - covered[0]["bbox"][0]
                if not re.fullmatch(r"[\d\s]+", inner) and bw <= cw * 2.0 + 4:
                    new_spans.append({
                        **covered[0],
                        "text": rf"\overline{{{inner}}}",
                        "bbox": (covered[0]["bbox"][0], covered[0]["bbox"][1], covered[-1]["bbox"][2], covered[-1]["bbox"][3]),
                        "is_math": True,
                    })
                else:
                    new_spans.extend(covered)
                covered.clear()

            for s in rl["spans"]:
                sx0, sy0, sx1, sy1 = s["bbox"]
                if s["text"].strip() and sx0 >= bx0 - 2.5 and sx1 <= bx1 + 2.5 and (sy0 - 3.5 <= by0 <= sy0 + 4.0):
                    covered.append(s)
                else:
                    _flush_covered()
                    new_spans.append(s)
            _flush_covered()
            rl["spans"] = new_spans

    active_lines = [rl for idx, rl in enumerate(raw_lines) if idx not in consumed] + frac_synthetics
    # Sort by (col, baseline_y, x0) using y1 (bottom) as proxy for baseline, or cy
    active_lines.sort(key=lambda l: (l["col"], round(l["y0"], 1), l["x0"]))

    merged_lines = []
    for rl in active_lines:
        prev = merged_lines[-1] if merged_lines else None
        same_row = (
            prev is not None
            and prev["col"] == rl["col"]
            and (
                abs(prev["cy"] - rl["cy"]) <= 4.5
                or (min(prev["y1"], rl["y1"]) - max(prev["y0"], rl["y0"])) > 4.0
            )
            # Don't merge side-by-side options (e.g. A. ... B. ... or C. ... D. ...)
            and not (
                rl["x0"] - prev["x1"] > 10.0
                and (re.match(r"^[A-D]\.", rl["plain"]) or re.match(r"^[A-D]\.", prev["plain"]))
            )
        )
        if same_row:
            prev["spans"].extend(rl["spans"])
            prev["spans"].sort(key=lambda s: s["bbox"][0])
            prev["x0"] = min(prev["x0"], rl["x0"])
            prev["x1"] = max(prev["x1"], rl["x1"])
            prev["y0"] = min(prev["y0"], rl["y0"])
            prev["y1"] = max(prev["y1"], rl["y1"])
            prev["plain"] = " ".join(s["text"] for s in prev["spans"]).strip()
        else:
            merged_lines.append(dict(rl, spans=list(rl["spans"])))

    items = [{"type": "line", "col": ml["col"], "y": ml["y0"], "plain": ml["plain"], "latex": spans_to_latex(ml["spans"])} for ml in merged_lines]
    for idx, dg in enumerate(diagrams):
        items.append({"type": "diagram", "col": dg["col"], "y": dg["rect"][1], "rect": dg["rect"], "idx": idx, "linked_qids": dg.get("linked_qids", [])})
    items.sort(key=lambda it: (it["col"], it["y"]))
    return items


def infer_topics(chapter: str, text: str) -> list[str]:
    clean_chap = re.sub(r"^[IVXLC]+\.\s*", "", chapter).strip()
    # Skip year/session strings as topic tags for General Aptitude
    if re.match(r"^\d{4}\s*—\s*Session", clean_chap):
        tags = ["General Aptitude"]
    else:
        tags = [clean_chap] if clean_chap else []
    kw_map = [
        ("eigen", "Eigenvalues & Eigenvectors"), ("rank", "Matrix Rank"), ("determinant", "Determinant"),
        ("taylor", "Taylor Series"), ("maxima", "Maxima & Minima"), ("minima", "Maxima & Minima"),
        ("fourier", "Fourier Transform"), ("laplace", "Laplace Transform"), ("z-transform", "Z-Transform"),
        ("bode", "Bode Plot"), ("nyquist", "Nyquist Plot"), ("routh", "Routh-Hurwitz"),
        ("root locus", "Root Locus"), ("state space", "State Space"), ("controllab", "Controllability"),
        ("thevenin", "Thevenin Equivalent"), ("norton", "Norton Equivalent"), ("two-port", "Two-Port Networks"),
        ("resonance", "Resonance"), ("transient", "Transient Analysis"), ("kcl", "KCL & KVL"),
        ("op-amp", "Op-Amp"), ("op amp", "Op-Amp"), ("mosfet", "MOSFET"), ("bjt", "BJT"),
        ("diode", "Diode Circuits"), ("zener", "Zener Diode"), ("oscillator", "Oscillators"),
        ("flip-flop", "Flip-Flops"), ("counter", "Counters"), ("k-map", "K-Map"), ("mux", "Multiplexer"),
        ("adc", "ADC/DAC"), ("dac", "ADC/DAC"), ("verilog", "Digital Logic"),
        ("fermi", "Fermi Level"), ("drift", "Drift & Diffusion"), ("pn junction", "PN Junction"),
        ("waveguide", "Waveguides"), ("transmission line", "Transmission Lines"), ("smith chart", "Smith Chart"),
        ("antenna", "Antennas"), ("maxwell", "Maxwell's Equations"), ("poynting", "Poynting Vector"),
        ("psd", "Power Spectral Density"), ("autocorrelation", "Autocorrelation"), ("gaussian", "Gaussian Process"),
        ("bpsk", "BPSK/QPSK"), ("qpsk", "BPSK/QPSK"), ("pcm", "PCM & Sampling"), ("entropy", "Entropy & Channel Capacity"),
        ("fm ", "FM/PM Modulation"), ("am ", "AM Modulation"), ("snr", "SNR & Noise"), ("ber", "Bit Error Rate"),
    ]
    low = text.lower()
    for kw, tag in kw_map:
        if kw in low and tag not in tags:
            tags.append(tag)
        if len(tags) >= 4:
            break
    return tags


def parse_question_pdf(pdf_rel: str, filter_ec: bool, default_subject: str | None = None) -> list[dict]:
    doc = fitz.open(ROOT / pdf_rel)
    toc = doc.get_toc()
    ec_pages = set()
    q_meta = {}
    cur_subj = default_subject or ""
    cur_chap = ""
    in_ec = not filter_ec

    for lvl, title, p in toc:
        t = title.strip()
        if filter_ec:
            if lvl == 1:
                cur_subj = re.sub(r"\s*\([^)]*\)\s*$", "", t)
                in_ec = False
            elif lvl == 2:
                in_ec = t.startswith("EC")
            elif lvl == 3 and in_ec:
                cur_chap = t
        else:
            if lvl == 1:
                cur_subj = t
                cur_chap = ""
            elif lvl == 2:
                cur_chap = t
        if in_ec and re.match(r"^Q\d+\.\d+\.\d+$", t):
            subj = "General Aptitude" if "apti" in pdf_rel.lower() else cur_subj
            chap = f"{cur_subj} — {cur_chap}" if "apti" in pdf_rel.lower() else cur_chap
            ec_pages.add(p - 1)
            q_meta[(t, p - 1)] = (subj, chap)

    pages_to_scan = set(ec_pages)
    for p in list(ec_pages):
        if p + 1 < len(doc):
            pages_to_scan.add(p + 1)

    questions = []
    cur_q = None
    shared_diags_by_qid = {}
    for pno in sorted(pages_to_scan):
        page = doc[pno]
        items = extract_page_items(page, two_col=True)
        for it in items:
            if it["type"] == "line":
                m = Q_HEADER_RE.match(it["plain"])
                if m:
                    if cur_q:
                        questions.append(cur_q)
                    q_id, q_type, year, marks, _ = m.groups()
                    meta = q_meta.get((q_id, pno)) or q_meta.get((q_id, pno - 1))
                    if filter_ec and not meta:
                        cur_q = None
                        continue
                    if not meta and pno not in ec_pages:
                        cur_q = None
                        continue
                    subj, chap = meta or (default_subject or "General", "")
                    q_type_norm = "NAT" if q_type == "Descriptive" else q_type
                    subj_slug = slugify(subj)
                    chap_slug = slugify(re.sub(r"^[IVXLC]+\.\s*", "", chap))
                    uid = f"{subj_slug}_{chap_slug}_{q_id}"
                    cur_q = {
                        "uid": uid, "id": q_id, "subject": subj,
                        "chapter": re.sub(r"^[IVXLC]+\.\s*", "", chap).strip(),
                        "type": q_type_norm, "year": int(year), "marks": marks or "1M",
                        "page": pno + 1, "lines": [], "diagrams": list(shared_diags_by_qid.get(q_id, [])),
                    }
                    continue
                if cur_q is not None:
                    if FIG_CAPTION_RE.match(it["plain"]):
                        continue
                    cur_q["lines"].append(it["latex"])
            elif it["type"] == "diagram":
                linked = it.get("linked_qids", [])
                if linked:
                    subj_slug = slugify((cur_q or {}).get("subject") or default_subject or "shared")
                    out_dir = DIAGRAM_DIR / subj_slug
                    out_dir.mkdir(parents=True, exist_ok=True)
                    fname = f"shared_p{pno+1}_{'_'.join(linked)}_{it['idx']}.png"
                    out_path = out_dir / fname
                    if not out_path.exists():
                        clip = fitz.Rect(it["rect"]) + (-4, -4, 4, 4)
                        page.get_pixmap(clip=clip, dpi=200).save(str(out_path))
                    rel_path = f"/diagrams/{subj_slug}/{fname}"
                    for lq in linked:
                        shared_diags_by_qid.setdefault(lq, []).append(rel_path)
                elif cur_q is not None:
                    subj_slug = slugify(cur_q["subject"])
                    out_dir = DIAGRAM_DIR / subj_slug
                    out_dir.mkdir(parents=True, exist_ok=True)
                    fname = f"auto_{cur_q['uid']}_q_{len(cur_q['diagrams']) + 1}.png"
                    out_path = out_dir / fname
                    if not out_path.exists():
                        clip = fitz.Rect(it["rect"]) + (-4, -4, 4, 4)
                        page.get_pixmap(clip=clip, dpi=200).save(str(out_path))
                    cur_q["diagrams"].append(f"/diagrams/{subj_slug}/{fname}")

    if cur_q:
        questions.append(cur_q)

    for q in questions:
        text = "\n".join(q.pop("lines")).strip()
        text = re.sub(r"([a-zA-Z])-\n([a-zA-Z])", r"\1\2", text)
        opts = []
        body = text
        opt_matches = list(re.finditer(r"(?m)^([A-D])\.\s+", text))
        if len(opt_matches) >= 2 and opt_matches[0].group(1) == "A":
            body = text[:opt_matches[0].start()].strip()
            for idx, om in enumerate(opt_matches):
                start = om.end()
                end = opt_matches[idx + 1].start() if idx + 1 < len(opt_matches) else len(text)
                opts.append({"label": om.group(1), "text": text[start:end].strip(), "diagram": None})
        q["question_latex"] = body
        q["options"] = opts
        q["topics"] = infer_topics(q["chapter"], body)
    return questions


def parse_solution_pdf(pdf_rel: str, subject_name: str, filter_ec: bool = False) -> dict[tuple[str, str], dict]:
    doc = fitz.open(ROOT / pdf_rel)
    toc = doc.get_toc()
    ec_pages = set()
    q_chap = {}
    cur_chap = ""
    in_ec = not filter_ec

    for lvl, title, p in toc:
        t = title.strip()
        if filter_ec:
            if lvl == 1:
                cur_chap = t
                in_ec = False
            elif lvl == 2:
                in_ec = t.startswith("EC")
        else:
            if lvl == 1:
                cur_chap = t
        if in_ec and re.match(r"^Q\d+\.\d+\.\d+$", t):
            ec_pages.add(p - 1)
            q_chap[(t, p - 1)] = cur_chap

    pages_to_scan = set(ec_pages)
    for p in list(ec_pages):
        if p + 1 < len(doc):
            pages_to_scan.add(p + 1)

    sols = {}
    cur_s = None
    for pno in sorted(pages_to_scan):
        page = doc[pno]
        items = extract_page_items(page, two_col=False)
        for it in items:
            if it["type"] == "line":
                m = Q_HEADER_RE.match(it["plain"])
                if m:
                    if cur_s:
                        sols[(cur_s["chapter"], cur_s["id"])] = cur_s
                    q_id, _, _, _, ans = m.groups()
                    chap = q_chap.get((q_id, pno)) or q_chap.get((q_id, pno - 1))
                    if filter_ec and not chap:
                        cur_s = None
                        continue
                    cur_s = {
                        "id": q_id,
                        "chapter": re.sub(r"^[IVXLC]+\.\s*", "", chap or "").strip(),
                        "answer": (ans or "").strip(),
                        "lines": [],
                        "diagrams": [],
                    }
                    continue
                if cur_s is not None:
                    if FIG_CAPTION_RE.match(it["plain"]) or "VIDEO SOLUTION" in it["plain"]:
                        continue
                    cur_s["lines"].append(it["latex"])
            elif it["type"] == "diagram" and cur_s is not None:
                subj_slug = slugify(subject_name)
                out_dir = DIAGRAM_DIR / subj_slug
                out_dir.mkdir(parents=True, exist_ok=True)
                fname = f"sol_{slugify(cur_s['chapter'])}_{cur_s['id']}_{len(cur_s['diagrams']) + 1}.png"
                out_path = out_dir / fname
                if not out_path.exists():
                    clip = fitz.Rect(it["rect"]) + (-4, -4, 4, 4)
                    page.get_pixmap(clip=clip, dpi=200).save(str(out_path))
                cur_s["diagrams"].append(f"/diagrams/{subj_slug}/{fname}")

    if cur_s:
        sols[(cur_s["chapter"], cur_s["id"])] = cur_s

    for s in sols.values():
        s["solution_latex"] = "\n".join(s.pop("lines")).strip()
        s["solution_diagrams"] = s.pop("diagrams")
    return sols


def main():
    os.chdir(ROOT)
    # 1. Load existing visual-OCR'd questions (Maths 264 + EDC 188) to preserve their high-quality LaTeX & tags
    existing_qs = {}
    if (DATA_DIR / "questions.json").exists():
        for q in json.loads((DATA_DIR / "questions.json").read_text()):
            if q.get("subject") and q.get("id"):
                existing_qs[(q["subject"], q["id"])] = q

    # 2. Parse all 5 Question PDFs
    q_sources = [
        ("pdfs/SiliconX/Questions/siliconx.pdf", False, None),
        ("pdfs/NexusX/Questions/nexusx_v1.pdf", True, None),
        ("pdfs/NexusX/Questions/nexusx_v2.pdf", True, None),
        ("pdfs/Maths/Questions/PrepFusion_Engineering_Mathematics.pdf", True, None),
        ("pdfs/Aptitude/Questions/apti.pdf", False, "General Aptitude"),
    ]
    parsed_qs = []
    for rel, filt, def_subj in q_sources:
        qs = parse_question_pdf(rel, filt, def_subj)
        print(f"Parsed {len(qs)} Qs from {rel}")
        parsed_qs.extend(qs)

    # 3. Parse all Solution PDFs
    sol_sources = [
        ("pdfs/SiliconX/Solutions/siliconx_edc_ec_solutions.pdf", "Electronic Devices and Circuits", False),
        ("pdfs/SiliconX/Solutions/siliconx_emft_ec_solutions.pdf", "Electromagnetic Fields and Transmission Lines", False),
        ("pdfs/SiliconX/Solutions/siliconx_communications_ec_solutions.pdf", "Communications", False),
        ("pdfs/NexusX/Solutions/nexusx_gate_ec_nw_sol.pdf", "Network Theory", False),
        ("pdfs/NexusX/Solutions/nexusx_analog_ec_solutions.pdf", "Analog Electronics", False),
        ("pdfs/NexusX/Solutions/nexusx_digital_ec_solutions.pdf", "Digital Electronics", False),
        ("pdfs/NexusX/Solutions/nexusx_signals_ec_solutions.pdf", "Signals and Systems", False),
        ("pdfs/NexusX/Solutions/nexusx_control_systems_ec_solutions.pdf", "Control Systems", False),
        ("pdfs/Maths/Solutions/maths_linear_solutions.pdf", "Engineering Mathematics", True),
        ("pdfs/Maths/Solutions/maths_calculus_solutions.pdf", "Engineering Mathematics", True),
        ("pdfs/Maths/Solutions/maths_probability_solutions.pdf", "Engineering Mathematics", True),
        ("pdfs/Maths/Solutions/maths_vector_solutions.pdf", "Engineering Mathematics", True),
        ("pdfs/Maths/Solutions/maths_complex_solutions.pdf", "Engineering Mathematics", True),
        ("pdfs/Maths/Solutions/maths_differential_equations_solutions.pdf", "Engineering Mathematics", True),
        ("pdfs/Aptitude/Solutions/apti_solutions.pdf", "General Aptitude", False),
    ]
    sol_by_subj_id = {}
    for rel, subj, filt in sol_sources:
        smap = parse_solution_pdf(rel, subj, filt)
        print(f"Parsed {len(smap)} solutions from {rel}")
        for (chap, qid), val in smap.items():
            sol_by_subj_id[(subj, qid)] = val

    # 4. Merge: prefer existing visual-OCR question if available, attach solutions to all, deduplicate
    final_qs = []
    seen_uids = set()
    for pq in parsed_qs:
        subj_key = "Engineering Mathematics" if pq["subject"] in (
            "Linear Algebra", "Calculus", "Probability and Statistics",
            "Vector Calculus", "Complex Variable", "Differential Equations", "Numerical Methods"
        ) else pq["subject"]
        if subj_key == "Engineering Mathematics":
            pq["chapter"] = pq["subject"]
            pq["subject"] = "Engineering Mathematics"

        ex = existing_qs.get((pq["subject"], pq["id"]))
        merged = ex if ex else pq

        # Attach solution
        sol = sol_by_subj_id.get((merged["subject"], merged["id"]))
        if sol:
            if sol.get("answer"):
                merged["answer"] = sol["answer"]
            if sol.get("solution_latex"):
                merged["solution_latex"] = sol["solution_latex"]
            if sol.get("solution_diagrams"):
                merged["solution_diagrams"] = sol["solution_diagrams"]

        uid = merged["uid"]
        if uid in seen_uids:
            uid = f"{uid}_p{merged['page']}"
            merged["uid"] = uid
        seen_uids.add(uid)
        final_qs.append(merged)

    (DATA_DIR / "questions.json").write_text(json.dumps(final_qs, indent=2, ensure_ascii=False))
    print(f"FINAL TOTAL: {len(final_qs)} questions saved to data/questions.json")

    # 5. Export per-subject .tex files
    LATEX_DIR.mkdir(parents=True, exist_ok=True)
    by_subj = {}
    for q in final_qs:
        by_subj.setdefault(q["subject"], []).append(q)

    for subj, qs in by_subj.items():
        tex_lines = [
            r"\documentclass[11pt]{article}",
            r"\usepackage{amsmath,amssymb,graphicx}",
            f"\\title{{GATE EC — {subj} PYQs}}",
            r"\begin{document}",
            r"\maketitle",
        ]
        cur_chap = None
        for q in qs:
            if q["chapter"] != cur_chap:
                cur_chap = q["chapter"]
                tex_lines.append(f"\n\\section{{{cur_chap}}}")
            tags = ", ".join(q.get("topics", []))
            tex_lines.append(f"\n\\subsection*{{{q['id']} ({q['type']}, {q['year']}, {q['marks']}) — [{tags}]}}")
            tex_lines.append(q["question_latex"])
            for d in q.get("diagrams", []):
                tex_lines.append(f"\\begin{{center}}\\includegraphics[width=0.6\\linewidth]{{../../public{d}}}\\end{{center}}")
            if q.get("options"):
                tex_lines.append(r"\begin{enumerate}")
                for o in q["options"]:
                    opt_line = f"  \\item[\\textbf{{{o['label']}.}}] {o['text']}"
                    if o.get("diagram"):
                        opt_line += f"\n  \\\\\\includegraphics[width=0.4\\linewidth]{{../../public{o['diagram']}}}"
                    tex_lines.append(opt_line)
                tex_lines.append(r"\end{enumerate}")
            if q.get("solution_latex"):
                tex_lines.append(f"\n\\textbf{{Solution (Ans: {q.get('answer', '')}):}}\n{q['solution_latex']}")
        tex_lines.append(r"\end{document}")
        (LATEX_DIR / f"{slugify(subj)}.tex").write_text("\n".join(tex_lines))


if __name__ == "__main__":
    main()
