#!/usr/bin/env python3
"""
Clean Made Easy LaTeX text-mode commands and duplicate option prefixes in data/made-easy-tests.json.
"""

import json
import re
from pathlib import Path

ROOT = Path("/Users/adityakinjawadekar/Documents/100xcode/gate-ec")
ME_PATH = ROOT / "data" / "made-easy-tests.json"


def clean_me_text(s: str) -> str:
    if not s:
        return s
    s = s.replace("\\newline", "\n")
    s = s.replace("\\textbackslash", "\\")
    s = s.replace("\\dots", "...")
    # Convert \textit{X}\textsubscript{Y} -> $X_{Y}$ and \textit{X}\textsuperscript{Y} -> $X^{Y}$
    s = re.sub(
        r"\\textit\{([^{}]*)\}\s*\\textsubscript\{([^{}]*)\}",
        lambda m: f"${m.group(1).strip()}_{{{m.group(2).strip()}}}$",
        s,
    )
    s = re.sub(
        r"\\textit\{([^{}]*)\}\s*\\textsuperscript\{([^{}]*)\}",
        lambda m: f"${m.group(1).strip()}^{{{m.group(2).strip()}}}$",
        s,
    )
    # Standalone \textit{X}, \textbf{X}, \underline{X}, \textsubscript{X}, \textsuperscript{X}
    s = re.sub(r"\\textit\{([^{}]*)\}", lambda m: f"${m.group(1).strip()}$", s)
    s = re.sub(r"\\textbf\{([^{}]*)\}", lambda m: m.group(1), s)
    s = re.sub(r"\\underline\{([^{}]*)\}", lambda m: m.group(1), s)
    s = re.sub(r"\\textsubscript\{([^{}]*)\}", lambda m: f"$_{{{m.group(1).strip()}}}$", s)
    s = re.sub(r"\\textsuperscript\{([^{}]*)\}", lambda m: f"$^{{{m.group(1).strip()}}}$", s)
    # Merge adjacent $A$$_{B}$ -> $A_{B}$
    s = re.sub(r"\$\$([_^])", r"\1", s)
    # Ensure spaces around $...$ when adjacent to word chars
    s = re.sub(r"([A-Za-z0-9])(\$[^$]+\$)", r"\1 \2", s)
    s = re.sub(r"(\$[^$]+\$)([A-Za-z0-9])", r"\1 \2", s)
    return s.strip()


def main():
    tests = json.loads(ME_PATH.read_text())
    fixed_opts = 0
    for t in tests:
        for q in t["questions"]:
            q["question_latex"] = clean_me_text(q.get("question_latex", ""))
            q["solution_latex"] = clean_me_text(q.get("solution_latex", ""))
            for o in q.get("options", []):
                txt = clean_me_text(o.get("text", ""))
                new_txt = re.sub(r"^[A-D]\.\s*", "", txt)
                if new_txt != txt:
                    fixed_opts += 1
                o["text"] = new_txt

    ME_PATH.write_text(json.dumps(tests, ensure_ascii=False))
    print(f"Cleaned {len(tests)} Made Easy tests. Fixed {fixed_opts} duplicate option prefixes.")


if __name__ == "__main__":
    main()
