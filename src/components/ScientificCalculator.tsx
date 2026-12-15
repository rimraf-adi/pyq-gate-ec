"use client";

import React, { useRef, useState } from "react";
import { X, Minus } from "lucide-react";

interface ScientificCalculatorProps {
  open: boolean;
  onClose: () => void;
}

export default function ScientificCalculator({ open, onClose }: ScientificCalculatorProps) {
  const [expr, setExpr] = useState("");
  const [display, setDisplay] = useState("0");
  const [angleMode, setAngleMode] = useState<"Deg" | "Rad">("Deg");
  const [memory, setMemory] = useState<number>(0);
  const [minimized, setMinimized] = useState(false);
  const [pos, setPos] = useState({ x: 320, y: 110 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  if (!open) return null;

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setPos({
      x: Math.max(8, dragRef.current.origX + dx),
      y: Math.max(8, dragRef.current.origY + dy),
    });
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  const toRad = (v: number) => (angleMode === "Deg" ? (v * Math.PI) / 180 : v);
  const fromRad = (v: number) => (angleMode === "Deg" ? (v * 180) / Math.PI : v);

  const factorial = (n: number): number => {
    if (n < 0 || !Number.isInteger(n) || n > 170) return NaN;
    let res = 1;
    for (let i = 2; i <= n; i++) res *= i;
    return res;
  };

  const safeEval = (rawExpr: string): number => {
    // Replace tokens with JS Math equivalents
    const normalized = rawExpr
      .replace(/π/g, `(${Math.PI})`)
      .replace(/\be\b/g, `(${Math.E})`)
      .replace(/\bmod\b/g, "%")
      .replace(/\^/g, "**");

    if (!/^[0-9+\-*/%.()\sE]+$/.test(normalized)) {
      throw new Error("Invalid expression");
    }
    const fn = new Function(`"use strict"; return (${normalized});`);
    const result = fn();
    if (typeof result !== "number" || Number.isNaN(result)) {
      throw new Error("NaN");
    }
    return result;
  };

  const formatNum = (n: number): string => {
    if (!Number.isFinite(n)) return "Error";
    const rounded = Math.round(n * 1e12) / 1e12;
    return String(rounded);
  };

  const appendChar = (ch: string) => {
    if (display === "Error") {
      setDisplay(ch);
      setExpr("");
      return;
    }
    if (display === "0" && /^[0-9]$/.test(ch)) {
      setDisplay(ch);
    } else if (display === "0" && ch === ".") {
      setDisplay("0.");
    } else {
      setDisplay((prev) => prev + ch);
    }
  };

  const pushOp = (op: string) => {
    if (display === "Error") return;
    setExpr((prev) => prev + display + ` ${op} `);
    setDisplay("0");
  };

  const handleEquals = () => {
    try {
      const full = expr + display;
      const val = safeEval(full);
      setExpr("");
      setDisplay(formatNum(val));
    } catch {
      setExpr("");
      setDisplay("Error");
    }
  };

  const applyUnary = (fn: (x: number) => number, label?: string) => {
    const x = parseFloat(display);
    if (Number.isNaN(x)) {
      setDisplay("Error");
      return;
    }
    const res = fn(x);
    if (label) {
      setExpr(`${label}(${display})`);
    }
    setDisplay(formatNum(res));
  };

  const btnBase =
    "h-7 text-[11px] font-medium rounded border border-slate-300 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-800 flex items-center justify-center select-none transition-colors";

  return (
    <div
      style={{ left: pos.x, top: pos.y }}
      className="fixed z-50 w-[430px] max-w-[95vw] rounded shadow-2xl border border-slate-400 bg-[#f0f4f8] text-slate-900"
    >
      {/* Title Bar */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        className="flex items-center justify-between px-3 py-1.5 bg-[#3b82f6] text-white rounded-t cursor-move select-none"
      >
        <span className="text-xs font-semibold tracking-wide">Scientific Calculator</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setMinimized((m) => !m)}
            className="p-0.5 rounded hover:bg-blue-600"
            title="Minimize"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-0.5 rounded hover:bg-red-500"
            title="Close"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {!minimized && (
        <div className="p-2.5 space-y-2">
          {/* Dual Display */}
          <div className="space-y-1">
            <input
              type="text"
              readOnly
              value={expr}
              className="w-full h-6 px-2 text-right text-xs bg-white border border-slate-300 rounded text-slate-500 font-mono"
            />
            <input
              type="text"
              readOnly
              value={display}
              className="w-full h-8 px-2 text-right text-base font-semibold bg-white border border-slate-300 rounded text-slate-900 font-mono"
            />
          </div>

          {/* Mode + Memory Row */}
          <div className="grid grid-cols-10 gap-1 items-center">
            <button type="button" onClick={() => pushOp("mod")} className={btnBase}>
              mod
            </button>
            <div className="col-span-4 flex items-center justify-center gap-2 text-[11px] bg-white border border-slate-300 rounded h-7 px-1">
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="radio"
                  name="calc-angle"
                  checked={angleMode === "Deg"}
                  onChange={() => setAngleMode("Deg")}
                />
                Deg
              </label>
              <label className="flex items-center gap-1 cursor-pointer">
                <input
                  type="radio"
                  name="calc-angle"
                  checked={angleMode === "Rad"}
                  onChange={() => setAngleMode("Rad")}
                />
                Rad
              </label>
            </div>
            <button type="button" onClick={() => setMemory(0)} className={btnBase}>
              MC
            </button>
            <button
              type="button"
              onClick={() => setDisplay(formatNum(memory))}
              className={btnBase}
            >
              MR
            </button>
            <button
              type="button"
              onClick={() => {
                const v = parseFloat(display);
                if (!Number.isNaN(v)) setMemory(v);
              }}
              className={btnBase}
            >
              MS
            </button>
            <button
              type="button"
              onClick={() => {
                const v = parseFloat(display);
                if (!Number.isNaN(v)) setMemory((m) => m + v);
              }}
              className={btnBase}
            >
              M+
            </button>
            <button
              type="button"
              onClick={() => {
                const v = parseFloat(display);
                if (!Number.isNaN(v)) setMemory((m) => m - v);
              }}
              className={btnBase}
            >
              M-
            </button>
          </div>

          {/* Main Keypad Grid (10 columns) */}
          <div className="grid grid-cols-10 gap-1">
            {/* Row 1 */}
            <button type="button" onClick={() => applyUnary(Math.sinh, "sinh")} className={btnBase}>
              sinh
            </button>
            <button type="button" onClick={() => applyUnary(Math.cosh, "cosh")} className={btnBase}>
              cosh
            </button>
            <button type="button" onClick={() => applyUnary(Math.tanh, "tanh")} className={btnBase}>
              tanh
            </button>
            <button type="button" onClick={() => appendChar("E")} className={btnBase}>
              Exp
            </button>
            <button type="button" onClick={() => appendChar("(")} className={btnBase}>
              (
            </button>
            <button type="button" onClick={() => appendChar(")")} className={btnBase}>
              )
            </button>
            <button
              type="button"
              onClick={() =>
                setDisplay((d) => (d.length <= 1 || d === "Error" ? "0" : d.slice(0, -1)))
              }
              className="h-7 text-xs font-bold rounded border border-red-400 bg-red-500 hover:bg-red-600 text-white"
            >
              ←
            </button>
            <button
              type="button"
              onClick={() => {
                setExpr("");
                setDisplay("0");
              }}
              className="h-7 text-xs font-bold rounded border border-red-400 bg-red-500 hover:bg-red-600 text-white"
            >
              C
            </button>
            <button
              type="button"
              onClick={() => applyUnary((x) => -x)}
              className="h-7 text-xs font-bold rounded border border-red-400 bg-red-500 hover:bg-red-600 text-white"
            >
              +/-
            </button>
            <button type="button" onClick={() => applyUnary(Math.sqrt, "sqrt")} className={btnBase}>
              √
            </button>

            {/* Row 2 */}
            <button type="button" onClick={() => applyUnary(Math.asinh, "asinh")} className={btnBase}>
              sinh⁻¹
            </button>
            <button type="button" onClick={() => applyUnary(Math.acosh, "acosh")} className={btnBase}>
              cosh⁻¹
            </button>
            <button type="button" onClick={() => applyUnary(Math.atanh, "atanh")} className={btnBase}>
              tanh⁻¹
            </button>
            <button type="button" onClick={() => applyUnary(Math.log2, "log2")} className={btnBase}>
              log₂x
            </button>
            <button type="button" onClick={() => applyUnary(Math.log, "ln")} className={btnBase}>
              ln
            </button>
            <button type="button" onClick={() => applyUnary(Math.log10, "log")} className={btnBase}>
              log
            </button>
            <button
              type="button"
              onClick={() => appendChar("7")}
              className={`${btnBase} bg-white font-semibold`}
            >
              7
            </button>
            <button
              type="button"
              onClick={() => appendChar("8")}
              className={`${btnBase} bg-white font-semibold`}
            >
              8
            </button>
            <button
              type="button"
              onClick={() => appendChar("9")}
              className={`${btnBase} bg-white font-semibold`}
            >
              9
            </button>
            <button type="button" onClick={() => pushOp("/")} className={btnBase}>
              /
            </button>

            {/* Row 3 */}
            <button
              type="button"
              onClick={() => setDisplay(formatNum(Math.PI))}
              className={btnBase}
            >
              π
            </button>
            <button
              type="button"
              onClick={() => setDisplay(formatNum(Math.E))}
              className={btnBase}
            >
              e
            </button>
            <button type="button" onClick={() => applyUnary(factorial, "fact")} className={btnBase}>
              n!
            </button>
            <button type="button" onClick={() => applyUnary(Math.exp, "exp")} className={btnBase}>
              eˣ
            </button>
            <button
              type="button"
              onClick={() => applyUnary((x) => Math.pow(10, x), "10^")}
              className={btnBase}
            >
              10ˣ
            </button>
            <button
              type="button"
              onClick={() => applyUnary((x) => 1 / x, "1/")}
              className={btnBase}
            >
              1/x
            </button>
            <button
              type="button"
              onClick={() => appendChar("4")}
              className={`${btnBase} bg-white font-semibold`}
            >
              4
            </button>
            <button
              type="button"
              onClick={() => appendChar("5")}
              className={`${btnBase} bg-white font-semibold`}
            >
              5
            </button>
            <button
              type="button"
              onClick={() => appendChar("6")}
              className={`${btnBase} bg-white font-semibold`}
            >
              6
            </button>
            <button type="button" onClick={() => pushOp("*")} className={btnBase}>
              *
            </button>

            {/* Row 4 */}
            <button
              type="button"
              onClick={() => applyUnary((x) => Math.sin(toRad(x)), "sin")}
              className={btnBase}
            >
              sin
            </button>
            <button
              type="button"
              onClick={() => applyUnary((x) => Math.cos(toRad(x)), "cos")}
              className={btnBase}
            >
              cos
            </button>
            <button
              type="button"
              onClick={() => applyUnary((x) => Math.tan(toRad(x)), "tan")}
              className={btnBase}
            >
              tan
            </button>
            <button type="button" onClick={() => pushOp("^")} className={btnBase}>
              xʸ
            </button>
            <button
              type="button"
              onClick={() => applyUnary((x) => x * x * x, "cube")}
              className={btnBase}
            >
              x³
            </button>
            <button
              type="button"
              onClick={() => applyUnary((x) => x * x, "sqr")}
              className={btnBase}
            >
              x²
            </button>
            <button
              type="button"
              onClick={() => appendChar("1")}
              className={`${btnBase} bg-white font-semibold`}
            >
              1
            </button>
            <button
              type="button"
              onClick={() => appendChar("2")}
              className={`${btnBase} bg-white font-semibold`}
            >
              2
            </button>
            <button
              type="button"
              onClick={() => appendChar("3")}
              className={`${btnBase} bg-white font-semibold`}
            >
              3
            </button>
            <button type="button" onClick={() => pushOp("-")} className={btnBase}>
              -
            </button>

            {/* Row 5 */}
            <button
              type="button"
              onClick={() => applyUnary((x) => fromRad(Math.asin(x)), "asin")}
              className={btnBase}
            >
              sin⁻¹
            </button>
            <button
              type="button"
              onClick={() => applyUnary((x) => fromRad(Math.acos(x)), "acos")}
              className={btnBase}
            >
              cos⁻¹
            </button>
            <button
              type="button"
              onClick={() => applyUnary((x) => fromRad(Math.atan(x)), "atan")}
              className={btnBase}
            >
              tan⁻¹
            </button>
            <button type="button" onClick={() => applyUnary(Math.cbrt, "cbrt")} className={btnBase}>
              ³√x
            </button>
            <button type="button" onClick={() => applyUnary(Math.abs, "abs")} className={btnBase}>
              |x|
            </button>
            <button type="button" onClick={() => pushOp("%")} className={btnBase}>
              %
            </button>
            <button
              type="button"
              onClick={() => appendChar("0")}
              className={`${btnBase} bg-white font-semibold`}
            >
              0
            </button>
            <button
              type="button"
              onClick={() => appendChar(".")}
              className={`${btnBase} bg-white font-semibold`}
            >
              .
            </button>
            <button type="button" onClick={() => pushOp("+")} className={btnBase}>
              +
            </button>
            <button
              type="button"
              onClick={handleEquals}
              className="h-7 text-xs font-bold rounded border border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              =
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
