"use client";

import React, { useMemo } from "react";
import katex from "katex";

interface LatexRendererProps {
  content: string;
  className?: string;
}

type Segment =
  | { type: "text"; value: string }
  | { type: "inline"; value: string }
  | { type: "display"; value: string }
  | { type: "image"; src: string; inline: boolean };

function preprocessLatex(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/\\begin\{center\}/g, "")
    .replace(/\\end\{center\}/g, "")
    .replace(/\\raisebox\{[^}]*\}\{(\\includegraphics(?:\[[^\]]*\])?\{[^}]+\})\}/g, "$1")
    .replace(/\n{3,}/g, "\n\n")
    // Unwrap hard PDF column line-wraps while preserving paragraphs, bullets, numbered lists, headings, and display math
    .replace(
      /([^\n])\n(?!\n|[•\-*]\s|\d+\.\s|[A-D]\.\s|Key Points|Mistakes|Method\s|Case\s|Path\s|\$\$|\\\[|\\begin|\\includegraphics)/g,
      "$1 "
    )
    .trim();
}

function tokenizeLatex(input: string): Segment[] {
  const cleaned = preprocessLatex(input);
  const segments: Segment[] = [];
  // Match \includegraphics[...]{...}, $$...$$, \[...\], or $...$
  const regex =
    /(\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}|\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|(?<!\\)\$(?!\$)(?:\\.|[^$\\])*(?<!\\)\$)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(cleaned)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ type: "text", value: cleaned.slice(lastIdx, match.index) });
    }
    const token = match[0];
    if (token.startsWith("\\includegraphics")) {
      const src = match[2];
      const isInline = token.includes("height=1.");
      segments.push({ type: "image", src, inline: isInline });
    } else if (token.startsWith("$$") && token.endsWith("$$")) {
      segments.push({ type: "display", value: token.slice(2, -2).trim() });
    } else if (token.startsWith("\\[") && token.endsWith("\\]")) {
      segments.push({ type: "display", value: token.slice(2, -2).trim() });
    } else {
      segments.push({ type: "inline", value: token.slice(1, -1).trim() });
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < cleaned.length) {
    segments.push({ type: "text", value: cleaned.slice(lastIdx) });
  }
  return segments;
}

function renderKatex(math: string, displayMode: boolean): string {
  try {
    return katex.renderToString(math, {
      displayMode,
      throwOnError: true,
      strict: false,
      trust: true,
    });
  } catch {
    return math
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
}

function renderPlainWithFormatting(plain: string, keyPrefix: number): React.ReactNode {
  if (!plain.includes("**") && !plain.includes("`")) return plain;
  const parts = plain.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={`${keyPrefix}-b-${idx}`} className="font-semibold text-black">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={`${keyPrefix}-c-${idx}`}
          className="bg-neutral-100 px-1 py-0.5 font-mono text-[0.9em] text-black"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment>;
  });
}

export function LatexRenderer({ content, className = "" }: LatexRendererProps) {
  const segments = useMemo(() => tokenizeLatex(content || ""), [content]);

  return (
    <div className={`leading-relaxed whitespace-pre-wrap ${className}`}>
      {segments.map((seg, i) => {
        if (seg.type === "text") {
          const plain = seg.value
            .replace(/\\_/g, "_")
            .replace(/\\%/g, "%")
            .replace(/\\&/g, "&")
            .replace(/\\#/g, "#")
            .replace(/\\\{/g, "{")
            .replace(/\\\}/g, "}")
            .replace(/``/g, "“")
            .replace(/''/g, "”");
          return <React.Fragment key={i}>{renderPlainWithFormatting(plain, i)}</React.Fragment>;
        }
        if (seg.type === "image") {
          if (seg.inline) {
            return (
              <img
                key={i}
                src={seg.src}
                alt="formula"
                className="mx-0.5 inline-block h-5 w-auto align-middle"
              />
            );
          }
          return (
            <div key={i} className="my-2">
              <img
                src={seg.src}
                alt="diagram"
                className="max-h-72 w-auto border border-neutral-200 bg-white p-1.5"
              />
            </div>
          );
        }
        const html = renderKatex(seg.value, seg.type === "display");
        if (seg.type === "display") {
          return (
            <div
              key={i}
              className="my-2 overflow-x-auto"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        }
        return (
          <span
            key={i}
            className="inline-block align-baseline"
            dangerouslySetInnerHTML={{ __html: html }}
          />
        );
      })}
    </div>
  );
}
