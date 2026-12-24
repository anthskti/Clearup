"use client";

import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import {
  formatPriceRangeLabel,
  parseMaxSliderValue,
  parseMinSliderValue,
} from "@/lib/priceRange";

interface PriceRangeFilterProps {
  idPrefix: string;
  title: string;
  value: [number, number];
  onChange: (value: [number, number]) => void;
  sliderMax: number;
  step?: number;
  size?: "default" | "compact";  // compact: fits narrow sidebars; default; matches regular filter card.
  hideTitle?: boolean;
  currencyPrefix?: string;
}

export default function PriceRangeFilter({
  idPrefix,
  title,
  value,
  onChange,
  sliderMax,
  step = 1,
  size = "default",
  hideTitle = false,
  currencyPrefix = "$",
}: PriceRangeFilterProps) {
  const isCompact = size === "compact";
  // Preserve intermediate text (including empty) instead of rewriting each keystroke.
  const [draft, setDraft] = useState<{ field: "from" | "to"; text: string } | null>(null);

  function updateMinimum(raw: string) {
    const minimum = parseMinSliderValue(raw, sliderMax);
    onChange([Math.min(minimum, value[1]), value[1]]);
  }

  function updateMaximum(raw: string) {
    const maximum = parseMaxSliderValue(raw, sliderMax);
    onChange([value[0], Math.max(maximum, value[0])]);
  }

  return (
    <div className={isCompact ? "w-full" : "max-w-md"}>
      <h2
        className={
          hideTitle
            ? "sr-only"
            : "mb-2 text-xs font-bold uppercase tracking-wider text-zinc-500"
        }
      >
        {title}
      </h2>
      <p className="mb-3 text-sm font-semibold text-zinc-800">
        {formatPriceRangeLabel(value, sliderMax, currencyPrefix)}
      </p>
      <Slider
        value={value}
        onValueChange={(next) => onChange(next as [number, number])}
        min={0}
        max={sliderMax}
        step={step}
        className="mb-3"
      />
      <div
        className={
          isCompact
            ? "grid grid-cols-2 gap-2 text-sm"
            : "flex items-center justify-between gap-4 text-sm"
        }
      >
        <div className={isCompact ? "min-w-0" : "flex flex-col items-start"}>
          <label
            htmlFor={`${idPrefix}-from`}
            className="mb-1 text-xs font-medium text-zinc-600"
          >
            From
          </label>
          <div className="relative">
            <span className="absolute top-1/2 left-2 -translate-y-1/2 text-sm text-zinc-400">
              $
            </span>
            <Input
              id={`${idPrefix}-from`}
              type="text"
              inputMode="numeric"
              value={draft?.field === "from" ? draft.text : value[0]}
              onFocus={() => setDraft({ field: "from", text: String(value[0]) })}
              onChange={(e) => {
                const raw = e.target.value.replace(/[^0-9]/g, "");
                setDraft({ field: "from", text: raw });
                if (raw !== "") updateMinimum(raw);
              }}
              onBlur={(e) => {
                updateMinimum(e.currentTarget.value);
                setDraft(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              className={isCompact ? "mt-0 w-full min-w-0 pl-6" : "mt-0 w-24 pl-6"}
            />
          </div>
        </div>
        <div className={isCompact ? "min-w-0" : "flex flex-col items-start"}>
          <label
            htmlFor={`${idPrefix}-to`}
            className="mb-1 text-xs font-medium text-zinc-600"
          >
            To
          </label>
          <div className="relative">
            <span className="absolute top-1/2 left-2 -translate-y-1/2 text-sm text-zinc-400">
              $
            </span>
            <Input
              id={`${idPrefix}-to`}
              type="text"
              inputMode="numeric"
              value={draft?.field === "to" ? draft.text : value[1]}
              onFocus={() => setDraft({ field: "to", text: String(value[1]) })}
              onChange={(e) => {
                const raw = e.target.value.replace(/[^0-9]/g, "");
                setDraft({ field: "to", text: raw });
                if (raw !== "") updateMaximum(raw);
              }}
              onBlur={(e) => {
                updateMaximum(e.currentTarget.value);
                setDraft(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }}
              className={isCompact ? "mt-0 w-full min-w-0 pl-6" : "mt-0 w-24 pl-6"}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
