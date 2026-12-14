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
  | { type: "display"; value: string };

function tokenizeLatex(input: string): Segment[] {
  const segments: Segment[] = [];
  // Match $$...$$, \[...\], or $...$ (non-greedy, respecting escaped \$)
  const regex = /(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]|(?<!\\)\$(?!\$)(?:\\.|[^$\\])*(?<!\\)\$)/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ type: "text", value: input.slice(lastIdx, match.index) });
    }
    const token = match[0];
    if (token.startsWith("$$") && token.endsWith("$$")) {
      segments.push({ type: "display", value: token.slice(2, -2).trim() });
    } else if (token.startsWith("\\[") && token.endsWith("\\]")) {
      segments.push({ type: "display", value: token.slice(2, -2).trim() });
    } else {
      segments.push({ type: "inline", value: token.slice(1, -1).trim() });
    }
    lastIdx = regex.lastIndex;
  }

  if (lastIdx < input.length) {
    segments.push({ type: "text", value: input.slice(lastIdx) });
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
    // Graceful monochrome fallback if an edge-case expression isn't valid KaTeX
    return math
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
}

export function LatexRenderer({ content, className = "" }: LatexRendererProps) {
  const segments = useMemo(() => tokenizeLatex(content || ""), [content]);

  return (
    <div className={`leading-relaxed whitespace-pre-wrap ${className}`}>
      {segments.map((seg, i) => {
        if (seg.type === "text") {
          return <React.Fragment key={i}>{seg.value}</React.Fragment>;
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
