import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { resolveSpotifyRedirectUri } from "@/lib/spotify/redirectUri";

const SPOTIFY_SCOPES = [
  "streaming",
  "user-read-email",
  "user-read-private",
  "user-modify-playback-state",
  "user-read-playback-state",
].join(" ");

function sanitizeReturnTo(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/";
  }
  return raw;
}

export async function GET(request: NextRequest) {
  const clientId = process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID;
  const { redirectUri } = resolveSpotifyRedirectUri(request);

  if (!clientId || clientId === "your_spotify_client_id") {
    return NextResponse.json(
      {
        error: "Spotify Client ID not configured",
        message:
          "Set NEXT_PUBLIC_SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in .env.local to enable live Spotify Premium streaming.",
      },
      { status: 400 }
    );
  }

  const returnTo = sanitizeReturnTo(request.nextUrl.searchParams.get("returnTo"));
  const nonce = randomBytes(16).toString("base64url");
  const statePayload = Buffer.from(
    JSON.stringify({ nonce, returnTo })
  ).toString("base64url");

  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    scope: SPOTIFY_SCOPES,
    redirect_uri: redirectUri,
    state: statePayload,
  });

  const response = NextResponse.redirect(
    `https://accounts.spotify.com/authorize?${params.toString()}`
  );

  response.cookies.set("spotify_oauth_state", nonce, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 600,
    path: "/",
  });

  return response;
}
