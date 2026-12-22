import { describe, it, expect } from "vitest";
import {
  summarizeRunFromHistory,
  computeLifetimeStats,
  computePersonalBestsByTrack,
  type SavedGameRun,
} from "../progress/stats";

describe("Progress Stats Helpers", () => {
  it("summarizes a finished match including best consecutive streak", () => {
    const summary = summarizeRunFromHistory(
      [
        { stanzaIndex: 0, outcome: "completed", wpm: 60, accuracy: 98, pointsEarned: 300 },
        { stanzaIndex: 1, outcome: "completed", wpm: 50, accuracy: 90, pointsEarned: 280 },
        { stanzaIndex: 2, outcome: "timeout", wpm: 20, accuracy: 70, pointsEarned: 0 },
        { stanzaIndex: 3, outcome: "completed", wpm: 55, accuracy: 96, pointsEarned: 310 },
      ],
      4
    );

    expect(summary.linesCompleted).toBe(3);
    expect(summary.totalLines).toBe(4);
    expect(summary.bestStreak).toBe(2);
    expect(summary.accuracyPercent).toBe(89);
  });

  it("computes lifetime totals and per-track personal bests", () => {
    const runs: SavedGameRun[] = [
      {
        id: "1",
        user_id: "u1",
        track_title: "Bohemian Rhapsody",
        artist_name: "Queen",
        spotify_uri: null,
        room_code: "AAA111",
        score: 1200,
        average_wpm: 45,
        accuracy_percent: 90,
        lines_completed: 8,
        total_lines: 10,
        best_streak: 4,
        played_at: "2026-12-20T10:00:00.000Z",
      },
      {
        id: "2",
        user_id: "u1",
        track_title: "bohemian rhapsody",
        artist_name: "Queen",
        spotify_uri: null,
        room_code: "BBB222",
        score: 1850,
        average_wpm: 62,
        accuracy_percent: 95,
        lines_completed: 9,
        total_lines: 10,
        best_streak: 7,
        played_at: "2026-12-21T10:00:00.000Z",
      },
      {
        id: "3",
        user_id: "u1",
        track_title: "Blinding Lights",
        artist_name: "The Weeknd",
        spotify_uri: null,
        room_code: "CCC333",
        score: 1500,
        average_wpm: 58,
        accuracy_percent: 92,
        lines_completed: 10,
        total_lines: 10,
        best_streak: 10,
        played_at: "2026-12-22T10:00:00.000Z",
      },
    ];

    const lifetime = computeLifetimeStats(runs);
    expect(lifetime.songsPlayed).toBe(3);
    expect(lifetime.totalScore).toBe(4550);
    expect(lifetime.bestScore).toBe(1850);
    expect(lifetime.bestStreak).toBe(10);
    expect(lifetime.recallRatePercent).toBe(90); // 27 / 30

    const bests = computePersonalBestsByTrack(runs);
    expect(bests).toHaveLength(2);
    expect(bests[0].trackTitle).toBe("Bohemian Rhapsody");
    expect(bests[0].plays).toBe(2);
    expect(bests[0].bestScore).toBe(1850);
    expect(bests[0].bestWpm).toBe(62);
    expect(bests[0].bestRecallPercent).toBe(90);
    expect(bests[1].trackTitle).toBe("Blinding Lights");
  });
});
