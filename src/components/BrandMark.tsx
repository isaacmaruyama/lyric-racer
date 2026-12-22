import React from "react";

interface BrandMarkProps {
  size?: "sm" | "md" | "lg";
  className?: string;
}

/**
 * Wordmark for "lyrquick" highlighting the embedded letters of "lyric" (lyr + ic) in vermilion ink.
 */
export function BrandMark({ size = "md", className = "" }: BrandMarkProps) {
  const sizeClass =
    size === "lg"
      ? "text-4xl sm:text-5xl tracking-tight"
      : size === "sm"
        ? "text-lg tracking-tight"
        : "text-2xl tracking-tight";

  return (
    <span
      className={`inline-flex items-baseline font-serif font-bold select-none leading-none ${sizeClass} ${className}`}
      aria-label="lyrquick"
    >
      <span className="text-redpen">lyr</span>
      <span className="text-ink">qu</span>
      <span className="text-redpen">ic</span>
      <span className="text-ink">k</span>
      <span
        className="ml-0.5 inline-block h-[0.14em] w-[0.14em] rounded-full bg-redpen align-baseline"
        aria-hidden="true"
      />
    </span>
  );
}
