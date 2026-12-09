import React, { useState } from "react";

/**
 * Typed date field — a plain text box that takes dd/mm/yyyy instead of the
 * browser's calendar picker. It is a drop-in for <input type="date">: the
 * value it receives and emits is still "yyyy-mm-dd" (or a full ISO string
 * with output="iso"), so the forms and APIs behind it stay unchanged.
 *
 * - Slashes are added while typing ("15122026" → "15/12/2026"); typing a
 *   separator after a single digit pads it ("1/" → "01/").
 * - Pasting "2026-12-15", "15-12-2026" or "15.12.2026" also works.
 * - onChange fires only for a complete, real date inside min/max, or ""
 *   when the box is cleared. A half-typed or wrong date shows a red border,
 *   blocks form submit, and goes back to the last good date on blur.
 */

const LENS = [2, 2, 4];
const pad = (n) => String(n).padStart(2, "0");

/** Any stored value → "yyyy-mm-dd" (local date), or "" if empty/unreadable. */
function toYmd(value) {
  if (!value) return "";
  const s = String(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "yyyy-mm-dd" → "dd/mm/yyyy". */
function ymdToDisplay(ymd) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd || "");
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "";
}

/** Raw typed text → tidy "dd/mm/yyyy" (possibly partial). */
function shape(raw) {
  const iso = /^\s*(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(raw);
  if (iso) return `${pad(iso[3])}/${pad(iso[2])}/${iso[1]}`;
  const parts = ["", "", ""];
  let i = 0;
  for (const ch of raw) {
    if (/\d/.test(ch)) {
      if (parts[i].length === LENS[i]) {
        if (i === 2) break;
        i += 1;
      }
      parts[i] += ch;
    } else if (parts[i].length > 0 && i < 2) {
      parts[i] = parts[i].padStart(2, "0");
      i += 1;
    }
  }
  return parts[0] + (i >= 1 ? `/${parts[1]}` : "") + (i >= 2 ? `/${parts[2]}` : "");
}

/** "dd/mm/yyyy" → { ymd } for a real date, { error } otherwise, {} when empty. */
function parse(text, min, max) {
  if (!text) return {};
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text);
  if (!m) return { error: "Enter the date as dd/mm/yyyy" };
  const [, dd, mm, yyyy] = m;
  const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
  if (d.getFullYear() !== Number(yyyy) || d.getMonth() !== Number(mm) - 1 || d.getDate() !== Number(dd) || Number(yyyy) < 1900) {
    return { error: `${text} is not a valid date` };
  }
  const ymd = `${yyyy}-${mm}-${dd}`;
  const lo = toYmd(min);
  const hi = toYmd(max);
  if (lo && ymd < lo) return { error: `Date can't be before ${ymdToDisplay(lo)}` };
  if (hi && ymd > hi) return { error: `Date can't be after ${ymdToDisplay(hi)}` };
  return { ymd };
}

export default function DateInput({
  value,
  onChange,
  name,
  min,
  max,
  output = "ymd",
  placeholder = "dd/mm/yyyy",
  style,
  onBlur,
  ...rest
}) {
  const ymd = toYmd(value);
  const [state, setState] = useState({ ymd, text: ymdToDisplay(ymd) });

  // The parent changed the value (reset, "Today" button, arrows, prefill):
  // show the new date. Our own emits already match, so typing isn't disturbed.
  let current = state;
  if (ymd !== state.ymd) {
    current = { ymd, text: ymdToDisplay(ymd) };
    setState(current);
  }

  const { error } = parse(current.text, min, max);

  const emit = (nextYmd) => {
    if (!onChange) return;
    let out = nextYmd;
    if (nextYmd && output === "iso") {
      const [y, mo, d] = nextYmd.split("-").map(Number);
      out = new Date(y, mo - 1, d).toISOString();
    }
    const target = { name, value: out };
    onChange({ target, currentTarget: target, preventDefault() {}, stopPropagation() {} });
  };

  const handleChange = (e) => {
    const text = shape(e.target.value);
    const res = parse(text, min, max);
    // Blocks form submit for a half-typed / impossible date.
    e.target.setCustomValidity(res.error || "");
    if (!text) {
      setState({ ymd: "", text: "" });
      if (ymd) emit("");
    } else if (res.ymd) {
      setState({ ymd: res.ymd, text });
      if (res.ymd !== ymd) emit(res.ymd);
    } else {
      setState({ ymd: current.ymd, text });
    }
  };

  const handleBlur = (e) => {
    if (error) setState({ ymd, text: ymdToDisplay(ymd) });
    e.target.setCustomValidity("");
    onBlur?.(e);
  };

  return (
    <input
      {...rest}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={10}
      name={name}
      placeholder={placeholder}
      value={current.text}
      onChange={handleChange}
      onBlur={handleBlur}
      pattern="\d{2}/\d{2}/\d{4}"
      title={error || "dd/mm/yyyy"}
      aria-invalid={error ? true : undefined}
      data-date-input
      style={error ? { ...style, borderColor: "#ef4444", boxShadow: "0 0 0 3px rgba(239,68,68,.12)" } : style}
    />
  );
}
