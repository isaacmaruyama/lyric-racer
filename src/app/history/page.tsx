"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Trash2 } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { AuthStatusBar } from "@/components/AuthStatusBar";
import { useAuthStore } from "@/lib/auth/useAuthStore";
import { deleteGameRun, fetchMyGameRuns } from "@/lib/progress/repository";
import {
  computeLifetimeStats,
  computePersonalBestsByTrack,
  type SavedGameRun,
} from "@/lib/progress/stats";

function formatPlayedDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function HistoryPage() {
  const { user, displayName, isInitialized, initialize } = useAuthStore();
  const [runs, setRuns] = useState<SavedGameRun[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [missingSchema, setMissingSchema] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    initialize();
  }, [initialize]);

  const loadRuns = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    setMissingSchema(false);

    const { data, error, missingSchema: isMissing } = await fetchMyGameRuns(100);
    if (error) {
      setErrorMsg(error);
      setMissingSchema(Boolean(isMissing));
    } else {
      setRuns(data || []);
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    if (isInitialized && user) {
      loadRuns();
    }
  }, [isInitialized, user, loadRuns]);

  const handleDelete = async (id: string) => {
    setDeletingId(id);
    const { error } = await deleteGameRun(id);
    if (error) {
      setErrorMsg(error);
    } else {
      setRuns((prev) => prev.filter((r) => r.id !== id));
    }
    setDeletingId(null);
  };

  const lifetime = computeLifetimeStats(runs);
  const personalBests = computePersonalBestsByTrack(runs);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-ink-line/15 bg-paper-bg/85 backdrop-blur-[2px] sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-5 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1 font-mono text-xs text-ink-muted hover:text-ink transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Home
            </Link>
            <span className="h-4 w-px bg-ink-line/20" aria-hidden="true" />
            <BrandMark size="sm" />
          </div>

          <AuthStatusBar nextPath="/history" />
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-5 py-8 sm:py-10 space-y-8">
        <div className="space-y-1">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
            Logbook
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-bold text-ink">
            {user ? `${displayName}'s saved sheets` : "Your saved sheets"}
          </h1>
        </div>

        {/* Signed out prompt */}
        {isInitialized && !user && (
          <div className="ruled-sheet border border-ink-line rounded-sm shadow-paper p-6 sm:p-8 sm:pl-16 space-y-4">
            <h2 className="font-serif text-xl font-bold text-ink">
              Sign in to keep a record of your songs.
            </h2>
            <p className="text-sm text-ink-soft max-w-md leading-relaxed">
              Every completed song will be logged automatically with your score, recall rate, average WPM, and best streak.
            </p>
            <Link
              href="/auth?next=/history"
              className="inline-flex items-center px-4 py-2 bg-ink hover:bg-redpen text-paper-sheet font-mono text-sm font-semibold rounded-[2px] border border-ink-line shadow-paper-sm transition"
            >
              Sign in or create account
            </Link>
          </div>
        )}

        {/* Signed in logbook */}
        {user && (
          <>
            {errorMsg && (
              <div className="p-4 bg-redpen-wash border border-redpen/50 rounded-[2px] space-y-2">
                <p className="font-mono text-xs text-redpen font-semibold">{errorMsg}</p>
                {missingSchema && (
                  <p className="font-mono text-[11px] text-ink-soft">
                    Copy the contents of <code>supabase/schema.sql</code> in this repository and run it in your Supabase project&apos;s SQL Editor, then refresh.
                  </p>
                )}
              </div>
            )}

            {/* Lifetime summary strip */}
            <section className="grid grid-cols-2 sm:grid-cols-5 gap-4 bg-paper-sheet border border-ink-line rounded-sm shadow-paper-sm p-5 font-mono">
              <div>
                <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                  Songs
                </div>
                <div className="text-2xl font-bold text-ink tabular-nums">
                  {lifetime.songsPlayed}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                  Recall
                </div>
                <div className="text-2xl font-bold text-forest tabular-nums">
                  {lifetime.recallRatePercent}%
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                  Avg WPM
                </div>
                <div className="text-2xl font-bold text-ink tabular-nums">
                  {lifetime.averageWpm}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                  Best streak
                </div>
                <div className="text-2xl font-bold text-bluepen tabular-nums">
                  {lifetime.bestStreak}x
                </div>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <div className="text-[10px] uppercase tracking-wider text-ink-muted">
                  Total pts
                </div>
                <div className="text-2xl font-bold text-redpen tabular-nums">
                  {lifetime.totalScore.toLocaleString()}
                </div>
              </div>
            </section>

            {loading ? (
              <p className="font-mono text-xs text-ink-muted py-6">
                Loading saved runs...
              </p>
            ) : runs.length === 0 && !errorMsg ? (
              <div className="ruled-sheet border border-ink-line rounded-sm shadow-paper-sm p-6 sm:p-8 sm:pl-16 space-y-3">
                <h2 className="font-serif text-xl font-bold text-ink">
                  Nothing logged yet.
                </h2>
                <p className="text-sm text-ink-soft">
                  Finish a song in any room and it will appear right here automatically.
                </p>
                <Link
                  href="/"
                  className="inline-flex items-center px-4 py-2 bg-paper-sheet hover:bg-marker-soft text-ink font-mono text-xs font-semibold rounded-[2px] border border-ink-line shadow-[1px_1px_0px_#2c2721] transition"
                >
                  Start a room
                </Link>
              </div>
            ) : (
              runs.length > 0 && (
                <div className="space-y-8">
                  {/* Personal bests per song */}
                  <section className="bg-paper-sheet border border-ink-line rounded-sm shadow-paper-sm p-5 space-y-3">
                    <h2 className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted font-semibold pb-2 border-b border-ink-line/15">
                      Best by song
                    </h2>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="font-mono text-[10px] uppercase tracking-wider text-ink-muted border-b border-ink-line/20">
                            <th className="py-2 pr-3 font-medium">Song</th>
                            <th className="py-2 px-3 font-medium text-right">Plays</th>
                            <th className="py-2 px-3 font-medium text-right">Recall</th>
                            <th className="py-2 px-3 font-medium text-right">Best WPM</th>
                            <th className="py-2 pl-3 font-medium text-right">Best score</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-dashed divide-ink-line/20">
                          {personalBests.map((song) => (
                            <tr key={song.key} className="text-sm">
                              <td className="py-2.5 pr-3">
                                <div className="font-serif font-bold text-ink">
                                  {song.trackTitle}
                                </div>
                                <div className="font-mono text-[11px] text-ink-muted">
                                  {song.artistName}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-xs text-ink-soft tabular-nums">
                                {song.plays}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-xs text-forest font-semibold tabular-nums">
                                {song.bestRecallPercent}%
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-xs text-ink tabular-nums">
                                {song.bestWpm}
                              </td>
                              <td className="py-2.5 pl-3 text-right font-mono text-xs text-redpen font-bold tabular-nums">
                                {song.bestScore.toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  {/* Recent entries */}
                  <section className="ruled-sheet border border-ink-line rounded-sm shadow-paper p-5 sm:p-6 sm:pl-16 space-y-3">
                    <h2 className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted font-semibold pb-2 border-b border-ink-line/20">
                      Recent entries ({runs.length})
                    </h2>

                    <div className="divide-y divide-dashed divide-ink-line/20">
                      {runs.map((run) => (
                        <div
                          key={run.id}
                          className="py-2.5 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="font-serif font-bold text-ink truncate">
                              {run.track_title}{" "}
                              <span className="font-normal text-ink-muted text-sm">
                                &mdash; {run.artist_name}
                              </span>
                            </div>
                            <div className="font-mono text-[11px] text-ink-muted">
                              {formatPlayedDate(run.played_at)}
                              {run.room_code ? ` · room ${run.room_code}` : ""}
                            </div>
                          </div>

                          <div className="flex items-center gap-4 font-mono text-xs tabular-nums shrink-0">
                            <span className="text-forest font-semibold">
                              {run.lines_completed}/{run.total_lines}
                            </span>
                            <span className="text-ink-soft hidden sm:inline">
                              {run.average_wpm} wpm
                            </span>
                            <span className="text-ink font-bold">
                              {run.score.toLocaleString()} pts
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDelete(run.id)}
                              disabled={deletingId === run.id}
                              aria-label={`Delete run for ${run.track_title}`}
                              title="Remove entry"
                              className="p-1 text-ink-faint hover:text-redpen transition disabled:opacity-40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              )
            )}
          </>
        )}
      </main>
    </div>
  );
}
