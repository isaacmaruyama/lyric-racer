import type { StanzaHistoryEntry } from "../typing/useTypingStore";

export interface SavedGameRun {
  id: string;
  user_id: string;
  track_title: string;
  artist_name: string;
  spotify_uri: string | null;
  room_code: string | null;
  score: number;
  average_wpm: number;
  accuracy_percent: number;
  lines_completed: number;
  total_lines: number;
  best_streak: number;
  played_at: string;
}

export interface RunSummary {
  linesCompleted: number;
  totalLines: number;
  accuracyPercent: number;
  bestStreak: number;
}

export interface LifetimeStats {
  songsPlayed: number;
  totalScore: number;
  bestScore: number;
  averageWpm: number;
  averageAccuracy: number;
  recallRatePercent: number;
  bestStreak: number;
}

export interface TrackPersonalBest {
  key: string;
  trackTitle: string;
  artistName: string;
  plays: number;
  bestScore: number;
  bestWpm: number;
  bestRecallPercent: number;
  lastPlayedAt: string;
}

/**
 * Computes summary metrics for a finished match from its per-line history.
 */
export function summarizeRunFromHistory(
  history: StanzaHistoryEntry[],
  totalLinesHint: number = 0
): RunSummary {
  const ordered = [...history].sort((a, b) => a.stanzaIndex - b.stanzaIndex);
  const linesCompleted = ordered.filter((h) => h.outcome === "completed").length;
  const totalLines = Math.max(ordered.length, totalLinesHint);

  const accuracyPercent =
    ordered.length > 0
      ? Math.round(
          ordered.reduce((sum, entry) => sum + entry.accuracy, 0) / ordered.length
        )
      : 0;

  let currentStreak = 0;
  let bestStreak = 0;
  for (const entry of ordered) {
    if (entry.outcome === "completed") {
      currentStreak += 1;
      if (currentStreak > bestStreak) bestStreak = currentStreak;
    } else {
      currentStreak = 0;
    }
  }

  return {
    linesCompleted,
    totalLines,
    accuracyPercent: Math.max(0, Math.min(100, accuracyPercent)),
    bestStreak,
  };
}

/**
 * Aggregates lifetime statistics across saved runs.
 */
export function computeLifetimeStats(runs: SavedGameRun[]): LifetimeStats {
  if (runs.length === 0) {
    return {
      songsPlayed: 0,
      totalScore: 0,
      bestScore: 0,
      averageWpm: 0,
      averageAccuracy: 0,
      recallRatePercent: 0,
      bestStreak: 0,
    };
  }

  let totalScore = 0;
  let bestScore = 0;
  let sumWpm = 0;
  let sumAccuracy = 0;
  let totalCompletedLines = 0;
  let totalPossibleLines = 0;
  let bestStreak = 0;

  for (const run of runs) {
    totalScore += run.score;
    if (run.score > bestScore) bestScore = run.score;
    sumWpm += run.average_wpm;
    sumAccuracy += run.accuracy_percent;
    totalCompletedLines += run.lines_completed;
    totalPossibleLines += run.total_lines;
    if (run.best_streak > bestStreak) bestStreak = run.best_streak;
  }

  return {
    songsPlayed: runs.length,
    totalScore,
    bestScore,
    averageWpm: Math.round(sumWpm / runs.length),
    averageAccuracy: Math.round(sumAccuracy / runs.length),
    recallRatePercent:
      totalPossibleLines > 0
        ? Math.round((totalCompletedLines / totalPossibleLines) * 100)
        : 0,
    bestStreak,
  };
}

/**
 * Groups saved runs by track + artist to display personal bests per song.
 */
export function computePersonalBestsByTrack(
  runs: SavedGameRun[]
): TrackPersonalBest[] {
  const byTrack = new Map<string, TrackPersonalBest>();

  for (const run of runs) {
    const key = `${run.track_title.trim().toLowerCase()}::${run.artist_name.trim().toLowerCase()}`;
    const recallPercent =
      run.total_lines > 0
        ? Math.round((run.lines_completed / run.total_lines) * 100)
        : 0;

    const existing = byTrack.get(key);
    if (!existing) {
      byTrack.set(key, {
        key,
        trackTitle: run.track_title,
        artistName: run.artist_name,
        plays: 1,
        bestScore: run.score,
        bestWpm: run.average_wpm,
        bestRecallPercent: recallPercent,
        lastPlayedAt: run.played_at,
      });
    } else {
      existing.plays += 1;
      if (run.score > existing.bestScore) existing.bestScore = run.score;
      if (run.average_wpm > existing.bestWpm) existing.bestWpm = run.average_wpm;
      if (recallPercent > existing.bestRecallPercent) {
        existing.bestRecallPercent = recallPercent;
      }
      if (run.played_at > existing.lastPlayedAt) {
        existing.lastPlayedAt = run.played_at;
      }
    }
  }

  return Array.from(byTrack.values()).sort((a, b) => b.bestScore - a.bestScore);
}
