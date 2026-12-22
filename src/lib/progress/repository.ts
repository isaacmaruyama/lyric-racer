import { getSupabaseClient } from "../supabase/client";
import type { SavedGameRun } from "./stats";

export interface SaveGameRunInput {
  trackTitle: string;
  artistName: string;
  spotifyUri?: string;
  roomCode?: string;
  score: number;
  averageWpm: number;
  accuracyPercent: number;
  linesCompleted: number;
  totalLines: number;
  bestStreak: number;
}

export interface RepositoryResult<T> {
  data: T | null;
  error: string | null;
  missingSchema?: boolean;
}

function formatSupabaseError(err: { code?: string; message?: string } | null): {
  message: string;
  missingSchema: boolean;
} {
  if (!err) return { message: "Unknown error", missingSchema: false };
  const code = err.code || "";
  const msg = err.message || "Request failed";

  if (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("schema cache")
  ) {
    return {
      message:
        "Progress table isn't created yet. Run supabase/schema.sql in your Supabase SQL Editor.",
      missingSchema: true,
    };
  }

  return { message: msg, missingSchema: false };
}

export async function saveGameRun(
  userId: string,
  input: SaveGameRunInput
): Promise<RepositoryResult<SavedGameRun>> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return {
      data: null,
      error: "Supabase is not configured in this environment.",
    };
  }

  const { data, error } = await supabase
    .from("game_runs")
    .insert({
      user_id: userId,
      track_title: input.trackTitle,
      artist_name: input.artistName,
      spotify_uri: input.spotifyUri || null,
      room_code: input.roomCode || null,
      score: Math.max(0, Math.round(input.score)),
      average_wpm: Math.max(0, Math.round(input.averageWpm)),
      accuracy_percent: Math.max(0, Math.min(100, Math.round(input.accuracyPercent))),
      lines_completed: Math.max(0, Math.round(input.linesCompleted)),
      total_lines: Math.max(0, Math.round(input.totalLines)),
      best_streak: Math.max(0, Math.round(input.bestStreak)),
    })
    .select("*")
    .single();

  if (error) {
    const formatted = formatSupabaseError(error);
    return {
      data: null,
      error: formatted.message,
      missingSchema: formatted.missingSchema,
    };
  }

  return { data: data as SavedGameRun, error: null };
}

export async function fetchMyGameRuns(
  limit: number = 100
): Promise<RepositoryResult<SavedGameRun[]>> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return {
      data: null,
      error: "Supabase is not configured in this environment.",
    };
  }

  const { data, error } = await supabase
    .from("game_runs")
    .select("*")
    .order("played_at", { ascending: false })
    .limit(limit);

  if (error) {
    const formatted = formatSupabaseError(error);
    return {
      data: null,
      error: formatted.message,
      missingSchema: formatted.missingSchema,
    };
  }

  return { data: (data as SavedGameRun[]) || [], error: null };
}

export async function deleteGameRun(
  runId: string
): Promise<{ error: string | null }> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { error: "Supabase is not configured in this environment." };
  }

  const { error } = await supabase.from("game_runs").delete().eq("id", runId);
  if (error) {
    return { error: formatSupabaseError(error).message };
  }
  return { error: null };
}

export async function upsertMyDisplayName(
  userId: string,
  displayName: string
): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const trimmed = displayName.trim();
  if (!trimmed) return;

  await supabase.from("profiles").upsert(
    {
      id: userId,
      display_name: trimmed,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );
}
