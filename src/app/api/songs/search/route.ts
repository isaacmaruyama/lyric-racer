import { NextRequest, NextResponse } from "next/server";
import { searchLrclibMatches, type SongSearchMatch } from "@/lib/lyrics/lrclib";

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const trackName = (searchParams.get("track") || "").trim();
  const artistName = (searchParams.get("artist") || "").trim();

  if (!trackName && !artistName) {
    return NextResponse.json(
      { error: "Provide at least a track title or artist name to search." },
      { status: 400 }
    );
  }

  // 1. If user is connected to Spotify, search Spotify first for playable versions, covers, years, and exact durations
  const spotifyToken = request.cookies.get("spotify_access_token")?.value;
  if (spotifyToken) {
    try {
      const queryParts: string[] = [];
      if (trackName) queryParts.push(trackName);
      if (artistName) queryParts.push(artistName);
      const q = encodeURIComponent(queryParts.join(" "));

      const spRes = await fetch(
        `https://api.spotify.com/v1/search?q=${q}&type=track&market=from_token&limit=8`,
        {
          headers: { Authorization: `Bearer ${spotifyToken}` },
        }
      );

      if (spRes.ok) {
        const spData = await spRes.json();
        const items: any[] = spData?.tracks?.items || [];

        const spotifyMatches: SongSearchMatch[] = items
          .filter((item) => item?.uri && item?.name && item.is_playable !== false)
          .map((item) => {
            const releaseDate = String(item.album?.release_date || "");
            const releaseYear = /^\d{4}/.test(releaseDate)
              ? releaseDate.slice(0, 4)
              : undefined;
            const artists = Array.isArray(item.artists)
              ? item.artists.map((a: any) => a?.name).filter(Boolean).join(", ")
              : "";
            const images: any[] = item.album?.images || [];
            // Pick compact image (~300px) when available for fast dropdown thumbnails
            const artUrl = images[1]?.url || images[0]?.url || undefined;

            return {
              id: `spotify-${item.id || item.uri}`,
              trackName: item.name,
              artistName: artists || artistName || "Unknown artist",
              albumName: item.album?.name || undefined,
              durationSeconds: item.duration_ms
                ? Math.round(item.duration_ms / 1000)
                : 180,
              albumArtUrl: artUrl,
              spotifyUri: item.uri,
              releaseYear,
              explicit: Boolean(item.explicit),
              source: "spotify",
            };
          });

        if (spotifyMatches.length > 0) {
          return NextResponse.json({
            results: spotifyMatches,
            source: "spotify",
          });
        }
      }
    } catch (err) {
      console.warn("Spotify version search failed, falling back to LRCLIB:", err);
    }
  }

  // 2. Fallback to LRCLIB search (also works without Spotify connected)
  const lrclibMatches = await searchLrclibMatches({
    trackName,
    artistName,
    limit: 10,
  });

  return NextResponse.json({
    results: lrclibMatches,
    source: "lrclib",
  });
}
