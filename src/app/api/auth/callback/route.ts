import { timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { resolveSpotifyRedirectUri } from "@/lib/spotify/redirectUri";

function sanitizeReturnTo(raw: unknown): string {
  if (typeof raw !== "string" || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/";
  }
  return raw;
}

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const error = request.nextUrl.searchParams.get("error");
  const stateParam = request.nextUrl.searchParams.get("state");
  const expectedNonce = request.cookies.get("spotify_oauth_state")?.value || "";

  const { origin: defaultOrigin, redirectUri } = resolveSpotifyRedirectUri(request);

  let returnTo = "/";
  let receivedNonce = "";
  if (stateParam) {
    try {
      const decoded = JSON.parse(
        Buffer.from(stateParam, "base64url").toString("utf-8")
      );
      returnTo = sanitizeReturnTo(decoded?.returnTo);
      if (typeof decoded?.nonce === "string") {
        receivedNonce = decoded.nonce;
      }
    } catch {
      // ignore invalid state JSON
    }
  }

  const clearStateCookie = (res: NextResponse) => {
    res.cookies.delete("spotify_oauth_state");
    return res;
  };

  if (!expectedNonce || !receivedNonce || !safeEqual(expectedNonce, receivedNonce)) {
    return clearStateCookie(
      NextResponse.redirect(
        `${defaultOrigin}${returnTo}${returnTo.includes("?") ? "&" : "?"}spotify_error=invalid_state`
      )
    );
  }

  if (error || !code) {
    return clearStateCookie(
      NextResponse.redirect(
        `${defaultOrigin}${returnTo}${returnTo.includes("?") ? "&" : "?"}spotify_error=${encodeURIComponent(error || "missing_code")}`
      )
    );
  }

  const clientId = process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID || "";
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET || "";

  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenRes.ok) {
      return clearStateCookie(
        NextResponse.redirect(
          `${defaultOrigin}${returnTo}${returnTo.includes("?") ? "&" : "?"}spotify_error=token_exchange_failed`
        )
      );
    }

    const tokenData = await tokenRes.json();
    const response = NextResponse.redirect(
      `${defaultOrigin}${returnTo}${returnTo.includes("?") ? "&" : "?"}spotify_connected=true`
    );

    // Set accessible token cookie for client Web Playback SDK initialization
    response.cookies.set("spotify_access_token", tokenData.access_token, {
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: tokenData.expires_in || 3600,
      path: "/",
    });

    if (tokenData.refresh_token) {
      response.cookies.set("spotify_refresh_token", tokenData.refresh_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 30,
        path: "/",
      });
    }

    return clearStateCookie(response);
  } catch (err) {
    console.error("Spotify callback error:", err);
    return clearStateCookie(
      NextResponse.redirect(
        `${defaultOrigin}${returnTo}${returnTo.includes("?") ? "&" : "?"}spotify_error=server_error`
      )
    );
  }
}
