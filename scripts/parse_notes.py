#!/usr/bin/env python3
"""
Parse all 10 GATE-O-Pedia (PW) PDFs into structured Digital Short Notes with:
  - Proper LaTeX ($...$ math, fractions, subscripts/superscripts, Symbol PUA font decoding)
  - Clustered & deduplicated diagrams (skipping repeated headers/footers/watermarks)
  - Proper multi-chapter grouping from each PDF's Index page
Outputs:
  - data/notes.json
  - public/diagrams/notes/<subject_slug>/*.png
  - data/latex/notes_<subject_slug>.tex
"""

import json
import os
import re
from collections import Counter
from pathlib import Path
import fitz  # PyMuPDF

ROOT = Path("/Users/adityakinjawadekar/Documents/100xcode/gate-ec")
PDF_DIR = ROOT / "pdfs" / "notes"
DIAG_DIR = ROOT / "public" / "diagrams" / "notes"
LATEX_DIR = ROOT / "data" / "latex"

SUBJECTS = [
    ("network-theory.pdf", "Network Theory"),
    ("electronic-devices.pdf", "Electronic Devices & Circuits"),
    ("analog-electronics.pdf", "Analog Electronics"),
    ("digital-electronics.pdf", "Digital Electronics"),
    ("signals-and-systems.pdf", "Signals & Systems"),
    ("control-systems.pdf", "Control Systems"),
    ("communication-systems.pdf", "Communication Systems"),
    ("electromagnetic-field-theory.pdf", "Electromagnetic Field Theory"),
    ("engineering-mathematics.pdf", "Engineering Mathematics"),
    ("general-aptitude.pdf", "General Aptitude"),
]

# Symbol / Wingdings Private Use Area (U+F000..U+F0FF) -> ASCII / LaTeX
PUA_SYMBOL_MAP = {
    0xF020: " ", 0xF02B: "+", 0xF02D: "-", 0xF02F: "/", 0xF03D: "=",
    0xF044: r"\Delta ", 0xF046: r"\Phi ", 0xF047: r"\Gamma ", 0xF04C: r"\Lambda ",
    0xF050: r"\Pi ", 0xF051: r"\Theta ", 0xF053: r"\Sigma ", 0xF057: r"\Omega ",
    0xF058: r"\Xi ", 0xF059: r"\Psi ",
    0xF061: r"\alpha ", 0xF062: r"\beta ", 0xF063: r"\chi ", 0xF064: r"\delta ",
    0xF065: r"\epsilon ", 0xF066: r"\phi ", 0xF067: r"\gamma ", 0xF068: r"\eta ",
    0xF069: r"\iota ", 0xF06A: r"\varphi ", 0xF06B: r"\kappa ", 0xF06C: r"\lambda ",
    0xF06D: r"\mu ", 0xF06E: r"\nu ", 0xF070: r"\pi ", 0xF071: r"\theta ",
    0xF072: r"\rho ", 0xF073: r"\sigma ", 0xF074: r"\tau ", 0xF075: r"\upsilon ",
    0xF077: r"\omega ", 0xF078: r"\xi ", 0xF079: r"\psi ", 0xF07A: r"\zeta ",
    0xF0A3: r"\le ", 0xF0A5: r"\infty ", 0xF0AB: r"\leftrightarrow ",
    0xF0AC: r"\leftarrow ", 0xF0AE: r"\to ", 0xF0B0: r"^\circ ", 0xF0B1: r"\pm ",
    0xF0B3: r"\ge ", 0xF0B4: r"\times ", 0xF0B5: r"\propto ", 0xF0B6: r"\partial ",
    0xF0B7: "•", 0xF0B8: r"\div ", 0xF0B9: r"\neq ", 0xF0BA: r"\equiv ",
    0xF0BB: r"\approx ", 0xF0BC: r"\dots ", 0xF0C5: r"\oplus ", 0xF0C4: r"\otimes ",
    0xF0CE: r"\in ", 0xF0CF: r"\notin ", 0xF0D0: r"\angle ", 0xF0D1: r"\nabla ",
    0xF0D6: r"\sqrt{}", 0xF0D7: r"\cdot ", 0xF0D8: r"\neg ", 0xF0D9: r"\land ",
    0xF0DA: r"\lor ", 0xF0DB: r"\Leftrightarrow ", 0xF0DC: r"\Leftarrow ",
    0xF0DE: r"\Rightarrow ", 0xF0E0: r"\to ", 0xF0E5: r"\sum ", 0xF0F2: r"\int ",
    0xF0A7: "•", 0xF076: "•",
}

MATH_CHAR_MAP = {
    "−": "-", "×": r"\times ", "÷": r"\div ", "±": r"\pm ", "∓": r"\mp ",
    "·": r"\cdot ", "⋅": r"\cdot ", "≤": r"\le ", "≥": r"\ge ", "≠": r"\neq ",
    "≈": r"\approx ", "≡": r"\equiv ", "∝": r"\propto ", "∞": r"\infty ",
    "∂": r"\partial ", "∇": r"\nabla ", "∫": r"\int ", "∑": r"\sum ", "∏": r"\prod ",
    "√": r"\sqrt{}", "⇒": r"\Rightarrow ", "→": r"\to ", "←": r"\leftarrow ",
    "∈": r"\in ", "°": r"^\circ ", "∠": r"\angle ", "⊥": r"\perp ", "∥": r"\parallel ",
    "Ω": r"\Omega ", "Ω": r"\Omega ", "μ": r"\mu ", "µ": r"\mu ",
    "α": r"\alpha ", "β": r"\beta ", "γ": r"\gamma ", "δ": r"\delta ",
    "ε": r"\epsilon ", "ζ": r"\zeta ", "η": r"\eta ", "θ": r"\theta ",
    "λ": r"\lambda ", "ν": r"\nu ", "ξ": r"\xi ", "π": r"\pi ",
    "ρ": r"\rho ", "σ": r"\sigma ", "τ": r"\tau ", "φ": r"\phi ",
    "ϕ": r"\varphi ", "ψ": r"\psi ", "ω": r"\omega ",
    "Γ": r"\Gamma ", "Δ": r"\Delta ", "Θ": r"\Theta ", "Λ": r"\Lambda ",
    "Σ": r"\Sigma ", "Φ": r"\Phi ", "Ψ": r"\Psi ",
    "“": '"', "”": '"', "‘": "'", "’": "'", "–": "-", "—": "—", "\u00a0": " ",
}

SKIP_LINE_PATTERNS = (
    "GATE WALLAH",
    "Design Against Static Load",
    "Published By:",
    "www.pw.live",
    "support@pw.live",
    "All rights will be reserved",
)


def slugify(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def is_math_font(font_name: str) -> bool:
    f = font_name.lower()
    return any(k in f for k in ("cambriamath", "symbol", "mt extra", "newtxmi", "cmmi", "cmsy"))


def decode_char(ch: str) -> tuple[str, bool]:
    cp = ord(ch)
    if cp in PUA_SYMBOL_MAP:
        rep = PUA_SYMBOL_MAP[cp]
        return rep, rep != "•" and rep != " "
    if 0xF000 <= cp <= 0xF8FF:
        return "", False
    if cp < 32 or (0xFE00 <= cp <= 0xFE0F) or ch in ("\ufffd", "☒"):
        return "", False
    if 0x1D434 <= cp <= 0x1D44D:
        return chr(ord("A") + (cp - 0x1D434)), True
    if 0x1D44E <= cp <= 0x1D467:
        return chr(ord("a") + (cp - 0x1D44E)), True
    if ch in MATH_CHAR_MAP:
        return MATH_CHAR_MAP[ch], True
    return ch, False


def normalize_span(span: dict) -> dict:
    out = []
    has_math = is_math_font(span["font"])
    for ch in span["text"]:
        mapped, m = decode_char(ch)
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


def spans_to_latex(spans: list[dict]) -> str:
    if not spans:
        return ""
    ordered = sorted(spans, key=lambda s: s["bbox"][0])
    spaced = []
    for s in ordered:
        if not s["text"]:
            continue
        if spaced:
            prev = spaced[-1]
            gap = s["bbox"][0] - prev["bbox"][2]
            thresh = 1.1 if (s["is_math"] != prev["is_math"]) else 1.8
            if (
                gap > thresh
                and not prev["text"].endswith((" ", "(", "[", "{", "/"))
                and not s["text"].startswith((" ", ",", ".", ";", ":", ")", "]", "}"))
            ):
                spaced.append({
                    "text": " ", "size": prev["size"], "y": prev["y"],
                    "bbox": (prev["bbox"][2], prev["bbox"][1], s["bbox"][0], prev["bbox"][3]),
                    "is_math": False, "font": prev["font"],
                })
        spaced.append(s)

    sizes = [s["size"] for s in spaced if s["text"].strip()]
    base_size = max(sizes) if sizes else 11.0
    ys = [s["y"] for s in spaced if abs(s["size"] - base_size) < 1.5 and s["text"].strip()]
    base_y = sum(ys) / len(ys) if ys else spaced[0]["y"]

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
    while i < len(spaced):
        s = spaced[i]
        txt = s["text"]
        if not txt:
            i += 1
            continue
        is_sub = s["size"] < base_size * 0.82 and s["y"] > base_y + 1.5
        is_sup = s["size"] < base_size * 0.82 and s["y"] < base_y - 1.5
        is_m = s["is_math"] or is_sub or is_sup

        if is_sub or is_sup:
            open_math()
            tag = "_" if is_sub else "^"
            grp = [txt.strip()]
            j = i + 1
            while j < len(spaced):
                sj = spaced[j]
                sj_sub = sj["size"] < base_size * 0.82 and sj["y"] > base_y + 1.5
                sj_sup = sj["size"] < base_size * 0.82 and sj["y"] < base_y - 1.5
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
            if txt[0] == " ":
                close_math()
                parts.append(" ")
            open_math()
            parts.append(txt.strip())
            if txt[-1] == " ":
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
    res = re.sub(r"([A-Za-z0-9])(\$[^$]+\$)", r"\1 \2", res)
    res = re.sub(r"(\$[^$]+\$)([A-Za-z0-9])", r"\1 \2", res)
    res = re.sub(r" {2,}", " ", res)
    if res.count("$") % 2 != 0:
        idx = res.rfind("$")
        res = res[:idx] + res[idx + 1:]
    return res.strip()


def rects_close(r1, r2, pad=10.0):
    return not (r1[2] + pad < r2[0] or r2[2] + pad < r1[0] or r1[3] + pad < r2[1] or r2[3] + pad < r1[1])


def union_rect(r1, r2):
    return (min(r1[0], r2[0]), min(r1[1], r2[1]), max(r1[2], r2[2]), max(r1[3], r2[3]))


def parse_index_chapters(page: fitz.Page) -> dict[str, str]:
    txt = page.get_text("text")
    chaps = {}
    for line in txt.splitlines():
        m = re.match(r"^\s*(\d+)\.\s+(.+?)(?:\s*\.{2,}.*)?$", line.strip())
        if m:
            num = m.group(1)
            title = re.sub(r"\s*\.{2,}.*$", "", m.group(2)).strip()
            if title and not title.lower().startswith("design against"):
                chaps[num] = title
    return chaps


def parse_pdf_notes(fname: str, subj_name: str) -> dict:
    pdf_path = PDF_DIR / fname
    doc = fitz.open(pdf_path)
    subj_slug = slugify(subj_name)
    out_diag_dir = DIAG_DIR / subj_slug
    out_diag_dir.mkdir(parents=True, exist_ok=True)

    # Clear old fragmented diagrams for clean re-crop
    for old in out_diag_dir.glob("*.png"):
        old.unlink()

    # Repeated image xrefs (headers/footers/watermarks)
    xref_pages = Counter()
    for pno in range(len(doc)):
        for xr in {img[0] for img in doc[pno].get_images(full=True)}:
            xref_pages[xr] += 1
    repeated_xrefs = {xr for xr, cnt in xref_pages.items() if cnt >= 3}

    index_chap_map = parse_index_chapters(doc[2]) if len(doc) > 2 else {}
    all_sections = []
    cur_sec = {"heading": "Overview", "lines": [], "diagrams": []}

    def flush_sec():
        nonlocal cur_sec
        txt = "\n".join(cur_sec["lines"]).strip()
        if txt or cur_sec["diagrams"]:
            all_sections.append({
                "heading": cur_sec["heading"],
                "content_latex": txt,
                "diagrams": cur_sec["diagrams"],
            })
        cur_sec = {"heading": "Notes", "lines": [], "diagrams": []}

    for pno in range(3, len(doc)):
        page = doc[pno]
        ph, pw = page.rect.height, page.rect.width

        # Cluster raster images on this page (skipping repeated watermarks/headers/footers)
        img_rects = []
        for img in page.get_images(full=True):
            if img[0] in repeated_xrefs:
                continue
            for r in page.get_image_rects(img[0]):
                if r.y0 < 68 or r.y1 > ph - 52:
                    continue
                if r.width < 28 or r.height < 22:
                    continue
                if r.width > pw * 0.92 and r.height > ph * 0.75:
                    continue
                img_rects.append((r.x0, r.y0, r.x1, r.y1))

        # Cluster nearby image rects so multi-part figures stay together
        used = [False] * len(img_rects)
        clustered_diags = []
        for i in range(len(img_rects)):
            if used[i]:
                continue
            used[i] = True
            cur = img_rects[i]
            changed = True
            while changed:
                changed = False
                for j in range(len(img_rects)):
                    if not used[j] and rects_close(cur, img_rects[j], pad=10.0):
                        used[j] = True
                        cur = union_rect(cur, img_rects[j])
                        changed = True
            dfname = f"p{pno+1:03d}_fig_{len(clustered_diags)+1}.png"
            clip = fitz.Rect(cur) + (-3, -3, 3, 3)
            page.get_pixmap(clip=clip, dpi=180).save(str(out_diag_dir / dfname))
            clustered_diags.append({"type": "diagram", "y": cur[1], "src": f"/diagrams/notes/{subj_slug}/{dfname}"})

        # Extract text lines with row-merging
        raw_lines = []
        d = page.get_text("dict")
        for b in d["blocks"]:
            if b["type"] != 0:
                continue
            if b["bbox"][1] < 65 or b["bbox"][3] > ph - 48:
                continue
            for l in b["lines"]:
                nsp = [normalize_span(s) for s in l["spans"]]
                plain = "".join(s["text"] for s in nsp).strip()
                if not plain or any(p in plain for p in SKIP_LINE_PATTERNS):
                    continue
                max_size = max((s["size"] for s in l["spans"]), default=11.0)
                if (max_size > 24 and plain.isdigit()) or (max_size > 16 and plain.isupper() and len(plain) > 3):
                    continue
                raw_lines.append({
                    "x0": l["bbox"][0], "x1": l["bbox"][2],
                    "y0": l["bbox"][1], "y1": l["bbox"][3],
                    "cy": (l["bbox"][1] + l["bbox"][3]) / 2,
                    "spans": nsp,
                    "is_bold": any("bold" in s["font"].lower() for s in l["spans"]),
                    "size": max_size,
                })

        raw_lines.sort(key=lambda l: (round(l["cy"], 1), l["x0"]))
        merged = []
        for rl in raw_lines:
            prev = merged[-1] if merged else None
            if prev and (abs(prev["cy"] - rl["cy"]) <= 4.5 or (min(prev["y1"], rl["y1"]) - max(prev["y0"], rl["y0"])) > 4.0):
                prev["spans"].extend(rl["spans"])
                prev["spans"].sort(key=lambda s: s["bbox"][0])
                prev["x1"] = max(prev["x1"], rl["x1"])
                prev["y0"] = min(prev["y0"], rl["y0"])
                prev["y1"] = max(prev["y1"], rl["y1"])
                prev["is_bold"] = prev["is_bold"] or rl["is_bold"]
                prev["size"] = max(prev["size"], rl["size"])
            else:
                merged.append(dict(rl, spans=list(rl["spans"])))

        page_items = list(clustered_diags)
        for ml in merged:
            latex = spans_to_latex(ml["spans"])
            if latex:
                page_items.append({
                    "type": "line", "y": ml["y0"], "text": latex,
                    "is_bold": ml["is_bold"], "size": ml["size"],
                })

        page_items.sort(key=lambda it: it["y"])
        for it in page_items:
            if it["type"] == "diagram":
                cur_sec["diagrams"].append(it["src"])
            else:
                t = it["text"]
                m_sec = re.match(r"^(\d+\.\d+(?:\.\d+)?\.?\s+[A-Z].{2,75})$", t.replace("$", ""))
                if m_sec and (it["is_bold"] or it["size"] >= 11.5):
                    flush_sec()
                    cur_sec = {"heading": t.replace("$", ""), "lines": [], "diagrams": []}
                else:
                    if t.startswith("•"):
                        t = "- " + t.lstrip("•").strip()
                    cur_sec["lines"].append(t)

    flush_sec()

    # Group sections into chapters using index_chap_map
    if len(index_chap_map) > 1:
        grouped = {}
        cur_id = "1"
        for sec in all_sections:
            m = re.match(r"^(\d+)\.\d+", sec["heading"])
            if m and m.group(1) in index_chap_map:
                cur_id = m.group(1)
            grouped.setdefault(cur_id, []).append(sec)
        chapters = [
            {"id": cid, "title": index_chap_map.get(cid, f"Chapter {cid}"), "sections": secs}
            for cid, secs in sorted(grouped.items(), key=lambda x: int(x[0]))
        ]
    else:
        chapters = [{"id": "1", "title": index_chap_map.get("1", subj_name), "sections": all_sections}]

    return {"slug": subj_slug, "subject": subj_name, "chapters": chapters}


def main():
    os.chdir(ROOT)
    LATEX_DIR.mkdir(parents=True, exist_ok=True)
    all_notes = []
    for fname, subj in SUBJECTS:
        res = parse_pdf_notes(fname, subj)
        all_notes.append(res)
        total_secs = sum(len(c["sections"]) for c in res["chapters"])
        total_diags = sum(len(s["diagrams"]) for c in res["chapters"] for s in c["sections"])
        print(f"{subj}: {len(res['chapters'])} chapters, {total_secs} sections, {total_diags} diagrams")

        tex = [
            r"\documentclass[11pt]{article}",
            r"\usepackage{amsmath,amssymb,graphicx}",
            f"\\title{{GATE EC Short Notes — {subj}}}",
            r"\begin{document}",
            r"\maketitle",
        ]
        for ch in res["chapters"]:
            tex.append(f"\n\\section{{{ch['id']}. {ch['title']}}}")
            for sec in ch["sections"]:
                tex.append(f"\n\\subsection*{{{sec['heading']}}}")
                if sec["content_latex"]:
                    tex.append(sec["content_latex"])
                for d in sec["diagrams"]:
                    tex.append(f"\\begin{{center}}\\includegraphics[width=0.65\\linewidth]{{../../public{d}}}\\end{{center}}")
        tex.append(r"\end{document}")
        (LATEX_DIR / f"notes_{res['slug']}.tex").write_text("\n".join(tex))

    (ROOT / "data" / "notes.json").write_text(json.dumps(all_notes, indent=2, ensure_ascii=False))
    print("Saved data/notes.json")


if __name__ == "__main__":
    main()
