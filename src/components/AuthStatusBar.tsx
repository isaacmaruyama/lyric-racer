"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { BookOpen, LogOut, User } from "lucide-react";
import { useAuthStore } from "@/lib/auth/useAuthStore";

interface AuthStatusBarProps {
  nextPath?: string;
  compact?: boolean;
}

export function AuthStatusBar({ nextPath = "/", compact = false }: AuthStatusBarProps) {
  const { user, displayName, isInitialized, isConfigured, initialize, signOut } =
    useAuthStore();

  useEffect(() => {
    initialize();
  }, [initialize]);

  if (!isInitialized || !isConfigured) {
    return null;
  }

  if (!user) {
    const href =
      nextPath && nextPath !== "/"
        ? `/auth?next=${encodeURIComponent(nextPath)}`
        : "/auth";

    return (
      <Link
        href={href}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-semibold text-ink bg-paper-sheet border border-ink-line rounded-[2px] shadow-[1px_1px_0px_#2c2721] hover:bg-marker-soft active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition"
      >
        <User className="w-3.5 h-3.5 text-ink-muted" />
        Sign in
      </Link>
    );
  }

  return (
    <div className="inline-flex items-center gap-2">
      <Link
        href="/history"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono font-semibold text-ink bg-paper-sheet border border-ink-line rounded-[2px] shadow-[1px_1px_0px_#2c2721] hover:bg-marker-soft transition"
        title="View saved progress"
      >
        <BookOpen className="w-3.5 h-3.5 text-bluepen" />
        <span className={compact ? "hidden sm:inline" : ""}>Logbook</span>
      </Link>

      {!compact && (
        <span className="hidden sm:inline font-mono text-xs text-ink-soft max-w-[120px] truncate">
          {displayName}
        </span>
      )}

      <button
        type="button"
        onClick={() => signOut()}
        title={`Sign out (${displayName})`}
        aria-label="Sign out"
        className="inline-flex items-center justify-center p-1.5 text-ink-muted hover:text-redpen border border-transparent hover:border-redpen/40 rounded-[2px] transition"
      >
        <LogOut className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
