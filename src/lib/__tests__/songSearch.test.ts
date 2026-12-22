import { describe, it, expect } from "vitest";
import {
  dedupeAndRankLrclibMatches,
  type LrclibResponse,
} from "../lyrics/lrclib";

describe("Song Search Matching & Deduplication", () => {
  it("prioritizes synced lyrics, collapses duplicate copies, and preserves distinct versions", () => {
    const raw: LrclibResponse[] = [
      {
        id: 1,
        name: "Creep",
        trackName: "Creep",
        artistName: "Radiohead",
        albumName: "Pablo Honey",
        duration: 238,
        instrumental: false,
        plainLyrics: "plain only",
        syncedLyrics: null,
      },
      {
        id: 2,
        name: "Creep",
        trackName: "Creep",
        artistName: "Radiohead",
        albumName: "Pablo Honey",
        duration: 238.4,
        instrumental: false,
        plainLyrics: "plain",
        syncedLyrics: "[00:18.00] When you were here before",
      },
      {
        id: 3,
        name: "Creep (Acoustic)",
        trackName: "Creep (Acoustic)",
        artistName: "Radiohead",
        albumName: "Itch",
        duration: 259,
        instrumental: false,
        plainLyrics: "plain",
        syncedLyrics: "[00:15.00] When you were here before",
      },
      {
        id: 4,
        name: "Creep - Karaoke",
        trackName: "Creep - Karaoke",
        artistName: "Radiohead",
        albumName: "Karaoke",
        duration: 238,
        instrumental: true,
        plainLyrics: null,
        syncedLyrics: null,
      },
    ];

    const matches = dedupeAndRankLrclibMatches(raw, 10);

    // Instrumental track filtered out; duplicate Pablo Honey copy collapsed keeping the synced one
    expect(matches).toHaveLength(2);
    expect(matches[0].id).toBe("lrclib-2");
    expect(matches[0].hasSyncedLyrics).toBe(true);
    expect(matches[1].id).toBe("lrclib-3");
    expect(matches[1].trackName).toBe("Creep (Acoustic)");
  });
});
