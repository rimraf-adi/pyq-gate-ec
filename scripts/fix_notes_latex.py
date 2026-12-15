#!/usr/bin/env python3
"""
Fix LaTeX delimiters in data/notes.json:
1. Separate ALL glued LaTeX commands (e.g., \piradians -> \pi radians, \Deltato -> \Delta to).
2. Fix double superscripts/subscripts (e.g., 10^{-} ^4 -> 10^{-4}).
3. Wrap every LaTeX command and sub/superscript expression cleanly in $...$
   so zero raw LaTeX leaks into DOM text.
"""

import json
import re
from pathlib import Path

ROOT = Path("/Users/adityakinjawadekar/Documents/100xcode/gate-ec")
NOTES_PATH = ROOT / "data" / "notes.json"

ALL_CMDS = sorted(
    [
        "Leftrightarrow", "leftrightarrow", "Rightarrow", "Leftarrow", "rightarrow", "leftarrow",
        "varepsilon", "vartheta", "varsigma", "triangle", "parallel", "subseteq", "supseteq",
        "emptyset", "partial", "Upsilon", "mapsto", "approx", "propto", "forall", "exists",
        "subset", "supset", "upsilon", "varphi", "Lambda", "otimes", "oplus", "notin",
        "equiv", "simeq", "infty", "nabla", "iiint", "angle", "alpha", "gamma", "delta",
        "theta", "kappa", "omega", "Gamma", "Delta", "Theta", "Sigma", "Omega", "times",
        "cdot", "circ", "cong", "iint", "oint", "prod", "sqrt", "frac", "land", "perp",
        "hbar", "beta", "zeta", "iota", "sigma", "Alpha", "Beta", "neq", "sim", "int",
        "sum", "cup", "cap", "neg", "lor", "ell", "eta", "rho", "tau", "phi", "chi",
        "psi", "Xi", "Pi", "Phi", "Psi", "ge", "le", "pm", "mp", "to", "in", "mu", "nu",
        "xi", "pi", "div",
    ],
    key=len,
    reverse=True,
)
GLUED_RE = re.compile(rf"\\({'|'.join(ALL_CMDS)})(?=[A-Za-z])")

MATH_EXPR_RE = re.compile(
    r"(?:\\[A-Za-z]+(?:\{[^}]*\})*|[A-Za-z0-9\)\]]+(?:[\^_](?:\{[^}]*\}|[A-Za-z0-9\-+]))+)"
    r"(?:\s*(?:[=+\-*/<>]|\\[A-Za-z]+(?:\{[^}]*\})*)\s*"
    r"(?:\\[A-Za-z]+(?:\{[^}]*\})*|[A-Za-z0-9\)\]]+(?:[\^_](?:\{[^}]*\}|[A-Za-z0-9\-+]))*|[0-9]+(?:\.[0-9]+)?))*"
)


def clean_and_rewrap_line(line: str) -> str:
    if not line.strip():
        return ""
    s = line.replace("$", "")
    # Separate glued LaTeX commands
    s = GLUED_RE.sub(r"\\\1 ", s)
    # Fix double superscripts/subscripts like 10^{-} ^4 -> 10^{-4}
    s = re.sub(r"\^\{([^}]*)\}\s*\^\{?([A-Za-z0-9\-+]+)\}?", r"^{\1\2}", s)
    s = re.sub(r"_\{([^}]*)\}\s*_\{?([A-Za-z0-9\-+]+)\}?", r"_{\1\2}", s)
    # Fix stray ^ or _ with no base before them
    s = re.sub(r"(?<!\S)\^\{([^}]*)\}", r"\1", s)
    s = re.sub(r"(?<!\S)_\{([^}]*)\}", r"\1", s)
    # Remove empty ^{} / _{}
    s = s.replace("^{}", "").replace("_{}", "")

    # Wrap math expressions
    s = MATH_EXPR_RE.sub(lambda m: f" ${m.group(0).strip()}$ ", s)

    # Catch any remaining bare \cmd or x_{...} outside $...$
    parts = s.split("$")
    for i in range(0, len(parts), 2):  # even indices are outside $...$
        parts[i] = re.sub(r"(\\[A-Za-z]+(?:\{[^}]*\})*)", r"$\1$", parts[i])
        parts[i] = re.sub(r"([A-Za-z0-9]+(?:[\^_]\{[^}]+\})+)", r"$\1$", parts[i])
    s = "$".join(parts)

    s = re.sub(r"\$\s+\$", " ", s)
    s = re.sub(r"\$\$", "", s)
    s = re.sub(r" {2,}", " ", s)
    if s.count("$") % 2 != 0:
        idx = s.rfind("$")
        s = s[:idx] + s[idx + 1:]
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
