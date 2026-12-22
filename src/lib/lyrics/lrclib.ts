import { groupLinesIntoStanzas, LyricLine, LyricStanza, parseLrcLyrics } from "./stanzaParser";

export interface LrclibResponse {
  id: number;
  name: string;
  trackName: string;
  artistName: string;
  albumName: string;
  duration: number;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
}

export interface TrackLyricsPayload {
  trackName: string;
  artistName: string;
  albumName?: string;
  albumArtUrl?: string;
  spotifyUri?: string;
  previewAudioUrl?: string;
  durationSeconds: number;
  syncedLrc: string;
  lines: LyricLine[];
  stanzas: LyricStanza[];
  source: "lrclib" | "demo";
}

export interface SongSearchMatch {
  id: string;
  trackName: string;
  artistName: string;
  albumName?: string;
  durationSeconds: number;
  albumArtUrl?: string;
  spotifyUri?: string;
  releaseYear?: string;
  explicit?: boolean;
  source: "spotify" | "lrclib";
  hasSyncedLyrics?: boolean;
}

const LRCLIB_BASE_URL = "https://lrclib.net/api";

/**
 * Queries the free iTunes Search API for a guaranteed audio preview stream (.m4a) and album artwork.
 */
async function fetchItunesAudioPreview(
  trackName: string,
  artistName: string
): Promise<{ previewUrl?: string; artworkUrl?: string }> {
  try {
    const term = encodeURIComponent(`${trackName} ${artistName}`);
    const res = await fetch(
      `https://itunes.apple.com/search?term=${term}&media=music&entity=song&limit=1`,
      { next: { revalidate: 3600 } }
    );
    if (!res.ok) return {};
    const data = await res.json();
    const item = data?.results?.[0];
    if (!item) return {};
    return {
      previewUrl: item.previewUrl || undefined,
      artworkUrl: item.artworkUrl100
        ? String(item.artworkUrl100).replace("100x100bb", "300x300bb")
        : undefined,
    };
  } catch {
    return {};
  }
}

/**
 * Deduplicates near-identical LRCLIB entries while keeping distinct versions (album/duration/artist),
 * prioritizing entries with synced LRC lyrics.
 */
export function dedupeAndRankLrclibMatches(
  items: LrclibResponse[],
  limit: number = 10
): SongSearchMatch[] {
  const sorted = [...items]
    .filter((item) => !item.instrumental && item.trackName && item.artistName)
    .sort((a, b) => Number(Boolean(b.syncedLyrics)) - Number(Boolean(a.syncedLyrics)));

  const seen = new Set<string>();
  const matches: SongSearchMatch[] = [];

  for (const item of sorted) {
    const durationSec = Math.round(item.duration || 0);
    // Bucket duration to nearest 2s to collapse identical copies while preserving live/radio/extended edits
    const durationBucket = Math.round(durationSec / 2);
    const key = [
      item.trackName.trim().toLowerCase(),
      item.artistName.trim().toLowerCase(),
      (item.albumName || "").trim().toLowerCase(),
      durationBucket,
    ].join("::");

    if (seen.has(key)) continue;
    seen.add(key);

    matches.push({
      id: `lrclib-${item.id}`,
      trackName: item.trackName,
      artistName: item.artistName,
      albumName: item.albumName || undefined,
      durationSeconds: durationSec || 180,
      source: "lrclib",
      hasSyncedLyrics: Boolean(item.syncedLyrics),
    });

    if (matches.length >= limit) break;
  }

  return matches;
}

/**
 * Searches LRCLIB for possible song versions matching track title and/or artist.
 */
export async function searchLrclibMatches(params: {
  trackName?: string;
  artistName?: string;
  limit?: number;
}): Promise<SongSearchMatch[]> {
  const trackName = (params.trackName || "").trim();
  const artistName = (params.artistName || "").trim();
  const limit = params.limit ?? 10;

  if (!trackName && !artistName) return [];

  const query = new URLSearchParams();
  if (trackName && artistName) {
    query.set("track_name", trackName);
    query.set("artist_name", artistName);
  } else {
    query.set("q", trackName || artistName);
  }

  try {
    const res = await fetch(`${LRCLIB_BASE_URL}/search?${query.toString()}`, {
      headers: {
        "User-Agent": "lyrquick/1.0 (https://github.com/lyrquick)",
      },
      next: { revalidate: 300 },
    });

    if (!res.ok) return [];
    const results = (await res.json()) as LrclibResponse[];
    return dedupeAndRankLrclibMatches(results, limit);
  } catch (err) {
    console.warn("LRCLIB search error:", err);
    return [];
  }
}

/**
 * Fetches synchronized lyrics from LRCLIB API by track metadata, falling back to search if exact get fails.
 */
export async function fetchSyncedLyricsFromLrclib(params: {
  trackName: string;
  artistName: string;
  albumName?: string;
  durationSeconds?: number;
}): Promise<TrackLyricsPayload> {
  const { trackName, artistName, albumName, durationSeconds = 180 } = params;

  const searchParams = new URLSearchParams({
    track_name: trackName,
    artist_name: artistName,
  });
  if (albumName) searchParams.set("album_name", albumName);
  if (durationSeconds) searchParams.set("duration", String(Math.round(durationSeconds)));

  const headers = {
    "User-Agent": "lyrquick/1.0 (https://github.com/lyrquick)",
  };

  // Fetch iTunes audio preview stream in parallel
  const itunesPromise = fetchItunesAudioPreview(trackName, artistName);

  try {
    // 1. Try exact match endpoint first
    const getRes = await fetch(`${LRCLIB_BASE_URL}/get?${searchParams.toString()}`, {
      headers,
      next: { revalidate: 3600 },
    });

    if (getRes.ok) {
      const data = (await getRes.json()) as LrclibResponse;
      if (data.syncedLyrics) {
        const itunes = await itunesPromise;
        const lines = parseLrcLyrics(data.syncedLyrics);
        const stanzas = groupLinesIntoStanzas(lines, (data.duration || durationSeconds) * 1000);
        return {
          trackName: data.trackName || trackName,
          artistName: data.artistName || artistName,
          albumName: data.albumName || albumName,
          albumArtUrl: itunes.artworkUrl,
          previewAudioUrl: itunes.previewUrl,
          durationSeconds: data.duration || durationSeconds,
          syncedLrc: data.syncedLyrics,
          lines,
          stanzas,
          source: "lrclib",
        };
      }
    }

    // 2. Fallback to LRCLIB search endpoint
    const queryRes = await fetch(
      `${LRCLIB_BASE_URL}/search?track_name=${encodeURIComponent(trackName)}&artist_name=${encodeURIComponent(artistName)}`,
      { headers, next: { revalidate: 3600 } }
    );

    if (queryRes.ok) {
      const results = (await queryRes.json()) as LrclibResponse[];
      const syncedResults = results.filter((item) => Boolean(item.syncedLyrics));
      const albumLower = (albumName || "").trim().toLowerCase();

      // Prefer matching album and closest duration when the user chose a specific version
      syncedResults.sort((a, b) => {
        const aAlbumMatch = albumLower && (a.albumName || "").trim().toLowerCase() === albumLower ? 0 : 1;
        const bAlbumMatch = albumLower && (b.albumName || "").trim().toLowerCase() === albumLower ? 0 : 1;
        if (aAlbumMatch !== bAlbumMatch) return aAlbumMatch - bAlbumMatch;
        return (
          Math.abs((a.duration || durationSeconds) - durationSeconds) -
          Math.abs((b.duration || durationSeconds) - durationSeconds)
        );
      });

      const bestSynced = syncedResults[0];
      if (bestSynced && bestSynced.syncedLyrics) {
        const itunes = await itunesPromise;
        const lines = parseLrcLyrics(bestSynced.syncedLyrics);
        const stanzas = groupLinesIntoStanzas(
          lines,
          (bestSynced.duration || durationSeconds) * 1000
        );
        return {
          trackName: bestSynced.trackName || trackName,
          artistName: bestSynced.artistName || artistName,
          albumName: bestSynced.albumName || albumName,
          albumArtUrl: itunes.artworkUrl,
          previewAudioUrl: itunes.previewUrl,
          durationSeconds: bestSynced.duration || durationSeconds,
          syncedLrc: bestSynced.syncedLyrics,
          lines,
          stanzas,
          source: "lrclib",
        };
      }
    }
  } catch (err) {
    console.warn("LRCLIB fetch error:", err);
  }

  // No synced lyrics found for this track version
  const itunes = await itunesPromise;
  return {
    trackName,
    artistName,
    albumName,
    albumArtUrl: itunes.artworkUrl,
    previewAudioUrl: itunes.previewUrl,
    durationSeconds,
    syncedLrc: "",
    lines: [],
    stanzas: [],
    source: "lrclib",
  };
}
