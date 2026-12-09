import React from "react";
import DateInput from "@/components/DateInput";

// Typed dd/mm/yyyy box (no calendar popover). The contract model keeps the
// same ISO-string value it always stored, so summaries/PDFs are unchanged.
export default function DateField({ value, onChange }) {
  return (
    <DateInput
      value={value}
      output="iso"
      onChange={(e) => onChange(e.target.value)}
      className="flex h-10 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    />
  );
}
