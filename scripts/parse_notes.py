#!/usr/bin/env python3
"""
Parse all 10 GATE-O-Pedia (PW) PDFs into structured Digital Short Notes:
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

MATH_CHAR_MAP = {
    "−": "-", "×": r"\times ", "÷": r"\div ", "±": r"\pm ", "∓": r"\mp ",
    "·": r"\cdot ", "⋅": r"\cdot ", "≤": r"\le ", "≥": r"\ge ", "≠": r"\neq ",
    "≈": r"\approx ", "≡": r"\equiv ", "∝": r"\propto ", "∞": r"\infty ",
    "∂": r"\partial ", "∇": r"\nabla ", "∫": r"\int ", "∑": r"\sum ", "∏": r"\prod ",
    "√": r"\sqrt{}", "⇒": r"\Rightarrow ", "→": r"\to ", "←": r"\leftarrow ",
    "∈": r"\in ", "°": r"^\circ", "∠": r"\angle ", "⊥": r"\perp ", "∥": r"\parallel ",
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


def normalize_text(s: str) -> str:
    out = []
    has_math = False
    for ch in s:
        cp = ord(ch)
        if cp < 32 or (0xFE00 <= cp <= 0xFE0F) or ch in ("\ufffd", "☒"):
            continue
        if ch in MATH_CHAR_MAP:
            out.append(MATH_CHAR_MAP[ch])
            has_math = True
        else:
            out.append(ch)
    res = "".join(out)
    res = re.sub(r"\s+", " ", res).strip()
    if has_math and any(c in res for c in ("\\", "^", "_")):
        # Wrap isolated math tokens if helpful, keep prose readable
        pass
    return res


def parse_index_chapters(doc: fitz.Page) -> list[dict]:
    """Parse chapter titles from Index page (usually page 3)."""
    txt = doc.get_text("text")
    chapters = []
    for line in txt.splitlines():
        m = re.match(r"^\s*(\d+)\.\s+(.+?)(?:\s*\.{3,}.*)?$", line.strip())
        if m:
            num = m.group(1)
            title = re.sub(r"\s*\.{2,}.*$", "", m.group(2)).strip()
            if title and not title.lower().startswith("design against"):
                chapters.append({"num": num, "title": title})
    return chapters


def parse_pdf_notes(fname: str, subj_name: str) -> dict:
    pdf_path = PDF_DIR / fname
    doc = fitz.open(pdf_path)
    subj_slug = slugify(subj_name)
    out_diag_dir = DIAG_DIR / subj_slug
    out_diag_dir.mkdir(parents=True, exist_ok=True)

    # 1. Detect repeated image xrefs (headers, footers, watermarks)
    xref_pages = Counter()
    for pno in range(len(doc)):
        seen_on_page = set()
        for img in doc[pno].get_images(full=True):
            seen_on_page.add(img[0])
        for xr in seen_on_page:
            xref_pages[xr] += 1
    repeated_xrefs = {xr for xr, cnt in xref_pages.items() if cnt >= 3}

    # 2. Extract index chapters from page 3 (index 2)
    index_chaps = parse_index_chapters(doc[2]) if len(doc) > 2 else []
    index_chap_map = {c["num"]: c["title"] for c in index_chaps}

    chapters = []
    cur_chap = {"id": "1", "title": index_chap_map.get("1", subj_name), "sections": []}
    cur_sec = {"heading": "Overview", "lines": [], "diagrams": []}

    def flush_sec():
        nonlocal cur_sec
        txt = "\n".join(cur_sec["lines"]).strip()
        if txt or cur_sec["diagrams"]:
            cur_chap["sections"].append({
                "heading": cur_sec["heading"],
                "content_latex": txt,
                "diagrams": cur_sec["diagrams"],
            })
        cur_sec = {"heading": "Notes", "lines": [], "diagrams": []}

    def flush_chap():
        nonlocal cur_chap
        flush_sec()
        if cur_chap["sections"]:
            chapters.append(cur_chap)

    # Start from page 4 (index 3), skipping cover/copyright/index
    for pno in range(3, len(doc)):
        page = doc[pno]
        ph = page.rect.height
        pw = page.rect.width

        # Real images on this page (not repeated watermark/header/footer)
        page_items = []
        diag_idx = 0
        for img in page.get_images(full=True):
            xr = img[0]
            if xr in repeated_xrefs:
                continue
            for r in page.get_image_rects(xr):
                if r.y0 < 68 or r.y1 > ph - 52:
                    continue
                if r.width < 28 or r.height < 22:
                    continue
                # Skip huge full-page background images
                if r.width > pw * 0.92 and r.height > ph * 0.75:
                    continue
                diag_idx += 1
                dfname = f"p{pno+1:03d}_fig_{diag_idx}.png"
                dpath = out_diag_dir / dfname
                if not dpath.exists():
                    clip = fitz.Rect(r) + (-3, -3, 3, 3)
                    page.get_pixmap(clip=clip, dpi=180).save(str(dpath))
                page_items.append({"type": "diagram", "y": r.y0, "src": f"/diagrams/notes/{subj_slug}/{dfname}"})

        # Text blocks
        d = page.get_text("dict")
        for b in d["blocks"]:
            if b["type"] != 0:
                continue
            if b["bbox"][1] < 65 or b["bbox"][3] > ph - 48:
                continue
            for l in b["lines"]:
                raw_txt = "".join(s["text"] for s in l["spans"]).strip()
                if not raw_txt or any(p in raw_txt for p in SKIP_LINE_PATTERNS):
                    continue
                # Skip giant decorative chapter number (e.g. "1" at size > 40)
                max_size = max((s["size"] for s in l["spans"]), default=11.0)
                if max_size > 28 and raw_txt.isdigit():
                    cnum = raw_txt.strip()
                    if cnum in index_chap_map and cnum != cur_chap["id"]:
                        flush_chap()
                        cur_chap = {"id": cnum, "title": index_chap_map[cnum], "sections": []}
                        cur_sec = {"heading": "Overview", "lines": [], "diagrams": []}
                    continue
                if max_size > 16 and raw_txt.isupper() and len(raw_txt) > 3:
                    # Chapter title banner (all-caps big heading)
                    continue

                txt = normalize_text(raw_txt)
                if not txt:
                    continue
                is_bold = any("bold" in s["font"].lower() for s in l["spans"])
                page_items.append({
                    "type": "line",
                    "y": l["bbox"][1],
                    "text": txt,
                    "is_bold": is_bold,
                    "size": max_size,
                })

        page_items.sort(key=lambda it: it["y"])

        for it in page_items:
            if it["type"] == "diagram":
                cur_sec["diagrams"].append(it["src"])
            else:
                t = it["text"]
                # Detect numbered section headings like "1.1 Introduction" or "2.3.1 KVL"
                m_sec = re.match(r"^(\d+\.\d+(?:\.\d+)?\.?\s+[A-Z].{2,70})$", t)
                if m_sec and (it["is_bold"] or it["size"] >= 11.5):
                    flush_sec()
                    cur_sec = {"heading": t, "lines": [], "diagrams": []}
                else:
                    if t.startswith("•"):
                        t = "- " + t.lstrip("•").strip()
                    cur_sec["lines"].append(t)

    flush_chap()
    return {
        "slug": subj_slug,
        "subject": subj_name,
        "chapters": chapters,
    }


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

        # Export .tex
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
