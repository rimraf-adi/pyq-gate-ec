#!/usr/bin/env python3
"""
2nd-round cleanup & correction pass on data/questions.json:
1. Word-boundary & subject-scoped topicwise tags (eliminates false "AM Modulation" etc.).
2. Splits inline A. ... B. ... C. ... D. ... options when missed by multiline regex.
3. Fixes spacing around inline $...$ math, removes residual PrepFusion/control/replacement chars.
4. Reports any remaining KaTeX/matrix edge cases.
"""

import json
import re
from pathlib import Path

ROOT = Path("/Users/adityakinjawadekar/Documents/100xcode/gate-ec")
Q_PATH = ROOT / "data" / "questions.json"

GENERAL_KW = [
    (r"\beigen", "Eigenvalues & Eigenvectors"),
    (r"\brank\b", "Matrix Rank"),
    (r"\bdeterminant\b", "Determinant"),
    (r"\btaylor\b", "Taylor Series"),
    (r"\b(?:maxima|minima)\b", "Maxima & Minima"),
    (r"\bfourier\b", "Fourier Transform"),
    (r"\blaplace\b", "Laplace Transform"),
    (r"\bz-transform\b", "Z-Transform"),
    (r"\bbode\b", "Bode Plot"),
    (r"\bnyquist\b", "Nyquist Plot"),
    (r"\brouth\b", "Routh-Hurwitz"),
    (r"\broot locus\b", "Root Locus"),
    (r"\bstate[- ]space\b", "State Space"),
    (r"\bcontrollab", "Controllability"),
    (r"\bthevenin\b", "Thevenin Equivalent"),
    (r"\bnorton\b", "Norton Equivalent"),
    (r"\btwo-port\b", "Two-Port Networks"),
    (r"\bresonance\b", "Resonance"),
    (r"\btransient\b", "Transient Analysis"),
    (r"\bkcl\b|\bkvl\b", "KCL & KVL"),
    (r"\bop-?amp\b", "Op-Amp"),
    (r"\bmosfet\b", "MOSFET"),
    (r"\bbjt\b", "BJT"),
    (r"\bdiode\b", "Diode Circuits"),
    (r"\bzener\b", "Zener Diode"),
    (r"\boscillator\b", "Oscillators"),
    (r"\bflip-?flop\b", "Flip-Flops"),
    (r"\bcounter\b", "Counters"),
    (r"\bk-?map\b", "K-Map"),
    (r"\bmultiplexer\b|\bmux\b", "Multiplexer"),
    (r"\badc\b|\bdac\b", "ADC/DAC"),
    (r"\bfermi\b", "Fermi Level"),
    (r"\bdrift\b|\bdiffusion\b", "Drift & Diffusion"),
    (r"\bp-?n junction\b", "PN Junction"),
    (r"\bwaveguide\b", "Waveguides"),
    (r"\btransmission line\b", "Transmission Lines"),
    (r"\bsmith chart\b", "Smith Chart"),
    (r"\bantenna\b", "Antennas"),
    (r"\bmaxwell\b", "Maxwell's Equations"),
    (r"\bpoynting\b", "Poynting Vector"),
    (r"\bpsd\b|\bpower spectral density\b", "Power Spectral Density"),
    (r"\bautocorrelation\b", "Autocorrelation"),
    (r"\bgaussian\b", "Gaussian Process"),
    (r"\bbpsk\b|\bqpsk\b", "BPSK/QPSK"),
    (r"\bpcm\b", "PCM & Sampling"),
    (r"\bentropy\b|\bchannel capacity\b", "Entropy & Channel Capacity"),
    (r"\bsnr\b", "SNR & Noise"),
    (r"\bber\b|\bbit error\b", "Bit Error Rate"),
]

COMM_ONLY_KW = [
    (r"\bam\s+modulat|\bamplitude\s+modulat|\bdsb-?sc\b|\bssb\b", "AM Modulation"),
    (r"\bfm\s+modulat|\bfrequency\s+modulat|\bphase\s+modulat", "FM/PM Modulation"),
]


# Sort longest-first so 'in' never splits '\int' or '\infty'
_CMDS_LIST = sorted(set([
    "Leftrightarrow", "leftrightarrow", "Rightarrow", "Leftarrow", "rightarrow", "leftarrow",
    "varepsilon", "vartheta", "varsigma", "varkappa", "triangle", "parallel", "subseteq", "supseteq",
    "emptyset", "partial", "Upsilon", "mapsto", "approx", "propto", "forall", "exists", "subset",
    "supset", "upsilon", "varphi", "Lambda", "otimes", "oplus", "notin", "equiv", "simeq", "infty",
    "nabla", "iiint", "angle", "alpha", "gamma", "delta", "theta", "kappa", "omega", "Gamma",
    "Delta", "Theta", "Sigma", "Omega", "times", "cdot", "circ", "cong", "iint", "oint", "prod",
    "sqrt", "frac", "land", "perp", "hbar", "beta", "zeta", "iota", "omni", "sigma", "Alpha",
    "Beta", "neq", "sim", "int", "sum", "cup", "cap", "neg", "lor", "ell", "eta", "rho", "tau",
    "phi", "chi", "psi", "Xi", "Pi", "Phi", "Psi", "ge", "le", "pm", "mp", "to", "in", "mu", "nu",
    "xi", "pi",
]), key=len, reverse=True)
LATEX_CMDS = "|".join(_CMDS_LIST)


def fix_split_dollars_in_braces(s: str) -> str:
    """Fix cases like '$H(f) = \\frac{1}{1$ + j2\\pi f}$' where $ appeared inside \\frac{...}{...}."""
    out = []
    i = 0
    n = len(s)
    in_math = False
    brace_depth = 0
    while i < n:
        ch = s[i]
        if ch == "\\" and i + 1 < n:
            out.append(ch)
            out.append(s[i + 1])
            i += 2
            continue
        if ch == "$" and not (i + 1 < n and s[i + 1] == "$"):
            if in_math and brace_depth > 0:
                # Skip stray $ inside {...}
                i += 1
                continue
            in_math = not in_math
            out.append(ch)
            i += 1
            continue
        if in_math:
            if ch == "{":
                brace_depth += 1
            elif ch == "}" and brace_depth > 0:
                brace_depth -= 1
        out.append(ch)
        i += 1
    if in_math:
        out.append("$")
    return "".join(out)


def unwrap_prose_math(m: re.Match) -> str:
    inner = m.group(1)
    # Unwrap fill-in-the-blank prose (e.g. "$ In this sentence, 'lemons' is ________.$" or "$ seen from b-b' is _____.$")
    if re.search(r"_{2,}", inner) and not re.search(r"[\\=<>+*/^{}|]", inner):
        words = re.findall(r"\b[A-Za-z]{2,}\b", inner)
        if len(words) >= 2:
            return inner.strip()
    # Keep if it contains real math syntax/operators
    if re.search(r"[\\=<>+\-*/^_{}|]", inner):
        return m.group(0)
    # Unwrap if it has 2+ multi-letter English words (e.g. "$ The Boolean inputs '0' and '1' are $")
    words = re.findall(r"\b[A-Za-z]{2,}\b", inner)
    if len(words) >= 2:
        return inner.strip()
    return m.group(0)


_TOK = r"(?:\{(?:[^{}]|\{[^{}]*\})*\}|[A-Za-z0-9\\]+)"


def sanitize_math_block(math: str) -> str:
    # Remove stray $ inside $$...$$
    math = math.replace("$", "")
    # Escape bare # and % in math mode
    math = re.sub(r"(?<!\\)#", r"\\#", math)
    math = re.sub(r"(?<!\\)%", r"\\%", math)
    # Normalize mangled underscores like \text{\_{\\\\\\}_} or \_{\\\\\\}_ inside math to clean blank
    math = re.sub(r"\\text\{[\\_{}]*_[\\_{}]*\}", r"\\underline{\\hspace{2em}}", math)
    math = re.sub(r"\\+_[\\_{}]*_", r"\\underline{\\hspace{2em}}", math)
    math = re.sub(r"\\+_", r"\\_", math)
    math = re.sub(r"(?<!\\)_{2,}", lambda m: r"\_" * len(m.group(0)), math)
    # Fix \frac or \overline trapped at end of _{...} / ^{...}
    math = re.sub(r"([_^]\{[^{}]*)\\frac\}", r"\1}\\frac", math)
    math = re.sub(r"([_^]\{[^{}]*)\\overline\}\{([^{}]*)\}", r"\1}\\overline{\2}", math)
    math = re.sub(r"\\frac(?=_)", "", math)
    # Fix trailing 1-arg \frac{...} missing denominator
    math = re.sub(r"\\frac(\{[^{}]*\})\s*$", r"\\frac\1{}", math)
    # Replace PUA arrow shaft glyph
    math = math.replace("y", r"\downarrow ").replace("", "|")
    # Fix \h -> h
    math = re.sub(r"\\h(?![a-zA-Z])", "h", math)
    # Fix \sqrt_ -> \sqrt{}_
    math = re.sub(r"\\sqrt(?=_)", r"\\sqrt{}", math)
    # Merge double subscripts / superscripts caused by PDF span splitting
    for _ in range(3):
        math = re.sub(
            rf"_({_TOK})(\s*\^{_TOK})?\s*_({_TOK})",
            lambda m: f"_{{{m.group(1).strip('{}')}{m.group(3).strip('{}')}}}{m.group(2) or ''}",
            math,
        )
        math = re.sub(
            rf"\^({_TOK})(\s*_{_TOK})?\s*\^({_TOK})",
            lambda m: f"^{{{m.group(1).strip('{}')}{m.group(3).strip('{}')}}}{m.group(2) or ''}",
            math,
        )
    # Fix \sqrt followed by EOF or space without {}
    math = re.sub(r"\\sqrt\s*$", r"\\sqrt{}", math)
    math = re.sub(r"\\sqrt\s+(?=[^\{\[\w])", r"\\sqrt{} ", math)
    # Close unclosed \sqrt[... without ]
    if "\\sqrt[" in math and "]" not in math.split("\\sqrt[", 1)[1]:
        math = math.replace("\\sqrt[", "\\sqrt{") + "}"
    # Balance { and } inside this math block (ignoring \{ and \})
    depth = 0
    out = []
    i = 0
    while i < len(math):
        ch = math[i]
        if ch == "\\" and i + 1 < len(math):
            out.append(ch)
            out.append(math[i + 1])
            i += 2
            continue
        if ch == "{":
            depth += 1
            out.append(ch)
        elif ch == "}":
            if depth > 0:
                depth -= 1
                out.append(ch)
        else:
            out.append(ch)
        i += 1
    if depth > 0:
        out.append("}" * depth)
    return "".join(out)


def clean_latex_str(s: str) -> str:
    if not s:
        return s
    # Unwrap fake option-box / prose fractions like \frac{A. 6}{B. 7} or \frac{.}{C. 64}
    s = re.sub(
        r"\$?\s*\\frac\{([A-D]\.\s*[^}]*|\.)\}\{([A-D]\.\s*[^}]*)\}\s*\$?",
        lambda m: f"{m.group(1) if m.group(1) != '.' else ''}\n{m.group(2)}".strip(),
        s,
    )
    # Strip trailing Answer Key tables accidentally captured at end of chapter
    s = re.sub(r"\n+Answer Key\b[\s\S]*$", "", s)
    # Remove PrepFusion footer/watermark remnants & control/garbled chars
    s = re.sub(r"(?im)^.*(?:www\.prepfusion\.in|prepfusion™?).*$", "", s)
    s = re.sub(r"[\x00-\x08\x0b-\x1f\ufffd\ufe00-\ufe0f\u00ad☒ª®«]", "", s)
    # Replace Unicode extensible matrix/cases glyphs & degree bullet
    s = s.replace("◦", r"^\circ ")
    for g, rep in [
        ("", "["), ("", "|"), ("", "["), ("", "]"), ("", "|"), ("", "]"),
        ("", "("), ("", "|"), ("", "("), ("", ")"), ("", "|"), ("", ")"),
        ("", r"\{"), ("", "|"), ("", r"\{"), ("", r"\}"),
    ]:
        s = s.replace(g, rep)
    # Undo accidental \in t / \in fty / \le ft / \triangle q splits from earlier pass
    s = (
        s.replace(r"\in t", r"\int")
        .replace(r"\in fty", r"\infty")
        .replace(r"\le ft", r"\left")
        .replace(r"\triangle q", r"\triangleq")
        .replace(r"\getpd", r"\ge t_{pd}")
    )
    # Fix soft hyphens across line breaks
    s = re.sub(r"([a-zA-Z])-\n([a-zA-Z])", r"\1\2", s)
    # Fix glued LaTeX commands
    s = re.sub(rf"\\({LATEX_CMDS})(?=[A-Z])", r"\\\1 ", s)
    s = re.sub(
        r"\\(varepsilon|leftrightarrow|Rightarrow|parallel|partial|epsilon|omega|theta|alpha|beta|gamma|delta|sigma|kappa|lambda|approx|Delta|Sigma|Gamma|Theta|Omega|langle|lceil|lfloor|times|cdot|oplus|notin|neq|sum|ell|tau|rho|mu|pi|nu|xi)(?=[A-Za-z])",
        r"\\\1 ",
        s,
    )
    s = re.sub(r"\\int(?!(?:o\b|er|eg))(?=[A-Za-z])", r"\\int ", s)
    s = re.sub(r"\\ge(?=[a-pr-z])", r"\\ge ", s)
    s = re.sub(r"\\to(?=[a-oq-z])", r"\\to ", s)
    # Fix broken bare \sqrt without braces or \frac{\sqrt}{...}
    s = re.sub(r"\\frac\{\\sqrt\}\{([^}]*)\}", r"\\sqrt{\1}", s)
    s = re.sub(r"\\sqrt(?!\s*[\{\[])\b", r"\\sqrt{}", s)
    # Fix stray $ inside \frac{...}{...}
    s = "\n".join(fix_split_dollars_in_braces(line) for line in s.splitlines())
    # Unwrap $...$ blocks that are actually plain English prose
    s = re.sub(r"(?<!\$)\$(?!\$)([^$]+?)\$(?!\$)", unwrap_prose_math, s)
    # Ensure spaces around $...$ when adjacent to word chars
    s = re.sub(r"([A-Za-z0-9])(\$[^$]+\$)", r"\1 \2", s)
    s = re.sub(r"(\$[^$]+\$)([A-Za-z0-9])", r"\1 \2", s)
    # Balance $ per line & wrap bare \frac/\ge lines
    fixed_lines = []
    for line in s.splitlines():
        if line.count("$") % 2 != 0:
            first_idx = line.find("$")
            last_idx = line.rfind("$")
            if first_idx == last_idx and ("\\frac" in line or "\\ge" in line or "\\le" in line):
                line = line + "$"
            else:
                line = line[:last_idx] + line[last_idx + 1:]
        if "$" not in line and re.search(r"\\(?:frac|ge|le|times|sqrt|sum|int)\b", line):
            line = f"${line}$"
        fixed_lines.append(line)
    s = "\n".join(fixed_lines)
    # Sanitize every $...$ and $$...$$ math block for KaTeX compatibility
    # First normalize stray $$ when there's an odd count of $$
    if s.count("$$") % 2 != 0:
        s = s.replace("$$", "$")
    s = re.sub(r"\$\$([\s\S]+?)\$\$", lambda m: f"$${sanitize_math_block(m.group(1))}$$", s)
    s = re.sub(r"(?<!\$)\$(?!\$)((?:\\.|[^$\n])+?)\$(?!\$)", lambda m: f"${sanitize_math_block(m.group(1))}$", s)
    # Remove any remaining stray unescaped single $ outside matched math blocks
    def _strip_stray_dollars(text: str) -> str:
        pat = re.compile(r"(\$\$[\s\S]*?\$\$|(?<!\\)\$(?!\$)(?:\\.|[^$\\])*(?<!\\)\$)")
        out = []
        last = 0
        for m in pat.finditer(text):
            out.append(re.sub(r"(?<!\\)\$", "", text[last:m.start()]))
            out.append(m.group(0))
            last = m.end()
        out.append(re.sub(r"(?<!\\)\$", "", text[last:]))
        return "".join(out)
    s = _strip_stray_dollars(s)
    s = re.sub(r"\n{3,}", "\n\n", s)
    return s.strip()


def split_inline_options(text: str) -> tuple[str, list[dict]]:
    # Try multiline A. B. C. D. first
    m_multi = list(re.finditer(r"(?m)^([A-D])\.\s+", text))
    if len(m_multi) >= 2 and m_multi[0].group(1) == "A":
        body = text[:m_multi[0].start()].strip()
        opts = []
        for idx, om in enumerate(m_multi):
            start = om.end()
            end = m_multi[idx + 1].start() if idx + 1 < len(m_multi) else len(text)
            opts.append({"label": om.group(1), "text": text[start:end].strip(), "diagram": None})
        return body, opts

    # Try single-line inline options: "...\nA. 0 B. 1 C. 2 D. 10"
    m_inline = re.search(r"(?m)^A\.\s+.+\s+B\.\s+.+\s+C\.\s+.+\s+D\.\s+.+$", text)
    if m_inline:
        body = text[:m_inline.start()].strip()
        line = m_inline.group(0)
        parts = re.split(r"(?:^|\s+)([A-D])\.\s+", line)
        opts = []
        for i in range(1, len(parts) - 1, 2):
            opts.append({"label": parts[i], "text": parts[i + 1].strip(), "diagram": None})
        if len(opts) >= 2:
            return body, opts
    return text, []


def clean_topics(q: dict) -> list[str]:
    chap = re.sub(r"^[IVXLC]+\.\s*", "", q.get("chapter", "")).strip()
    subj = q.get("subject", "")
    # Keep existing tags if they are from visual OCR (Maths / EDC), just fix AM/FM false positives
    if re.match(r"^\d{4}\s*—\s*Session", chap):
        tags = ["General Aptitude"]
    else:
        tags = [chap] if chap else []

    low = q.get("question_latex", "").lower()
    for pat, tag in GENERAL_KW:
        if re.search(pat, low) and tag not in tags:
            tags.append(tag)
        if len(tags) >= 4:
            break
    if subj == "Communications" and len(tags) < 4:
        for pat, tag in COMM_ONLY_KW:
            if re.search(pat, low) and tag not in tags:
                tags.append(tag)
    return tags


def main():
    qs = json.loads(Q_PATH.read_text())
    fixed_opts = 0
    seen_uids = set()
    deduped = []
    for q in qs:
        # Strip Roman numeral prefixes like "I. ", "II. ", "IV. " from chapter names
        if q.get("chapter"):
            q["chapter"] = re.sub(r"^[IVXLC]+\.\s*", "", q["chapter"]).strip()

        # Ensure 100% unique uid
        base_uid = re.sub(r"(_p\d+)+$", "", q["uid"])
        uid = base_uid
        if uid in seen_uids:
            uid = f"{base_uid}_p{q['page']}"
        if uid in seen_uids:
            # True duplicate from overlapping page scan -> skip
            continue
        seen_uids.add(uid)
        q["uid"] = uid

        q["question_latex"] = clean_latex_str(q.get("question_latex", ""))
        if q.get("solution_latex"):
            q["solution_latex"] = clean_latex_str(q["solution_latex"])
        for o in q.get("options", []):
            o["text"] = clean_latex_str(o.get("text", ""))

        if not q.get("options") and q.get("type") in ("MCQ", "MSQ"):
            body, opts = split_inline_options(q["question_latex"])
            if opts:
                q["question_latex"] = body
                q["options"] = opts
                fixed_opts += 1

        if q["subject"] != "Engineering Mathematics":
            q["topics"] = clean_topics(q)
        deduped.append(q)

    Q_PATH.write_text(json.dumps(deduped, indent=2, ensure_ascii=False))
    print(f"Cleaned {len(deduped)} unique questions (removed {len(qs) - len(deduped)} dups). Split inline options on {fixed_opts} questions.")


if __name__ == "__main__":
    main()
