#!/usr/bin/env python3
"""
Fix LaTeX delimiters in data/notes.json:
1. Strip all broken $...$ boundaries and re-wrap math tokens cleanly so English prose
   never gets trapped inside $...$ (eliminating spaceless italic English sentences)
   and zero raw LaTeX commands (\Omega, \mu, \nabla, \int, ^{}, _{}) leak outside $...$.
2. Ensure headings with math symbols also wrap them in $...$.
"""

import json
import re
from pathlib import Path

ROOT = Path("/Users/adityakinjawadekar/Documents/100xcode/gate-ec")
NOTES_PATH = ROOT / "data" / "notes.json"

MATH_CMD_RE = re.compile(
    r"(\\[A-Za-z]+(?:\{[^}]*\})?(?:\^\{[^}]*\}|_\{[^}]*\})*|"
    r"[A-Za-z0-9\)\]]+(?:\^\{[^}]*\}|\^[A-Za-z0-9]|_\{[^}]*\}|_[A-Za-z0-9])+)"
)

# Common LaTeX commands that might appear glued to a word like \tocm
GLUED_CMDS = sorted(
    ["Omega", "sigma", "alpha", "beta", "gamma", "delta", "epsilon", "theta", "lambda",
     "mu", "rho", "tau", "phi", "varphi", "psi", "omega", "nabla", "partial", "infty",
     "times", "cdot", "propto", "approx", "equiv", "Rightarrow", "to", "le", "ge", "neq", "pm"],
    key=len, reverse=True
)
GLUED_RE = re.compile(rf"\\({'|'.join(GLUED_CMDS)})(?=[A-Za-z])")


def clean_and_rewrap_line(line: str) -> str:
    if not line.strip():
        return ""
    # 1. Remove all existing $ so we re-delimit cleanly without inverted prose
    s = line.replace("$", "")
    # 2. Separate glued LaTeX commands (e.g. \tocm -> \to cm, \etaVT -> \eta VT)
    s = GLUED_RE.sub(r"\\\1 ", s)
    # 3. Fix stray ^ or _ with no base before them like ^{i(} -> i(
    s = re.sub(r"(?<!\S)\^\{([^}]*)\}", r"\1", s)
    s = re.sub(r"(?<!\S)_\{([^}]*)\}", r"\1", s)

    # 4. Wrap math expressions (commands, ^, _ expressions, and simple equations like A = B)
    # Tokenize by math-containing chunks while keeping English prose outside $...$
    def wrap_tok(m: re.Match) -> str:
        tok = m.group(0).strip()
        if not tok:
            return m.group(0)
        return f" ${tok}$ "

    # Wrap contiguous math tokens (commands, sub/sup chains, and adjacent operators)
    math_expr_re = re.compile(
        r"(?:\\[A-Za-z]+(?:\{[^}]*\})*|[A-Za-z0-9\)\]]+(?:[\^_](?:\{[^}]*\}|[A-Za-z0-9]))+)"
        r"(?:\s*(?:[=+\-*/<>]|\\[A-Za-z]+)\s*(?:\\[A-Za-z]+(?:\{[^}]*\})*|[A-Za-z0-9\)\]]+(?:[\^_](?:\{[^}]*\}|[A-Za-z0-9]))*|[0-9]+(?:\.[0-9]+)?))*"
    )
    s = math_expr_re.sub(wrap_tok, s)
    s = re.sub(r"\$\s+\$", " ", s)
    s = re.sub(r" {2,}", " ", s)
    return s.strip()


def main():
    notes = json.loads(NOTES_PATH.read_text())
    for subj in notes:
        for ch in subj["chapters"]:
            for sec in ch["sections"]:
                sec["heading"] = clean_and_rewrap_line(sec["heading"])
                if sec.get("content_latex"):
                    lines = [clean_and_rewrap_line(l) for l in sec["content_latex"].splitlines()]
                    sec["content_latex"] = "\n".join(l for l in lines if l)
    NOTES_PATH.write_text(json.dumps(notes, indent=2, ensure_ascii=False))
    print("Re-delimited LaTeX in data/notes.json")


if __name__ == "__main__":
    main()
