import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const refreshToken = request.cookies.get("spotify_refresh_token")?.value;
  if (!refreshToken) {
    return NextResponse.json({ connected: false, accessToken: null });
  }

  const clientId = process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID || "";
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET || "";
  if (!clientId || !clientSecret) {
    return NextResponse.json({ connected: false, accessToken: null });
  }

  try {
    const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
    const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        refresh_token: refreshToken,
      }),
    });

    if (!tokenRes.ok) {
      const clearRes = NextResponse.json({ connected: false, accessToken: null });
      clearRes.cookies.delete("spotify_access_token");
      clearRes.cookies.delete("spotify_refresh_token");
      return clearRes;
    }

    const tokenData = await tokenRes.json();
    const response = NextResponse.json({
      connected: true,
      accessToken: tokenData.access_token,
      expiresIn: tokenData.expires_in || 3600,
    });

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

    return response;
  } catch (err) {
    console.error("Spotify token refresh error:", err);
    return NextResponse.json({ connected: false, accessToken: null });
  }
}
