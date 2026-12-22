"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Headphones } from "lucide-react";
import { BrandMark } from "@/components/BrandMark";
import { AuthStatusBar } from "@/components/AuthStatusBar";
import { useAuthStore } from "@/lib/auth/useAuthStore";

export default function HomePage() {
  const router = useRouter();
  const { user, displayName, initialize } = useAuthStore();
  const [playerName, setPlayerName] = useState("Player");
  const [nameTouched, setNameTouched] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [spotifyConnected, setSpotifyConnected] = useState(false);

  useEffect(() => {
    initialize();
    if (typeof document !== "undefined") {
      const hasToken = /(?:^|;\s*)spotify_access_token=([^;]*)/.test(document.cookie);
      setSpotifyConnected(hasToken);
    }
  }, [initialize]);

  useEffect(() => {
    if (user && displayName && !nameTouched) {
      setPlayerName(displayName);
    }
  }, [user, displayName, nameTouched]);

  const handleCreateRoom = () => {
    const randomCode = Math.random().toString(36).substring(2, 8).toUpperCase();
    const safeName = encodeURIComponent(playerName.trim() || "Host");
    router.push(`/room/${randomCode}?name=${safeName}&host=true`);
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = joinCode.trim().toUpperCase();
    if (!cleanCode) return;
    const safeName = encodeURIComponent(playerName.trim() || "Guest");
    router.push(`/room/${cleanCode}?name=${safeName}&host=false`);
  };

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top sheet header */}
      <header className="border-b border-ink-line/15 bg-paper-bg/85 backdrop-blur-[2px]">
        <div className="max-w-4xl mx-auto px-5 py-4 flex items-center justify-between gap-4">
          <BrandMark size="md" />

          <div className="flex items-center gap-2.5">
            {spotifyConnected ? (
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-semibold text-forest bg-forest-wash border border-forest/40 rounded-sm">
                <Check className="w-3.5 h-3.5" />
                Spotify linked
              </span>
            ) : (
              <a
                href="/api/auth/spotify?returnTo=/"
                className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-mono font-semibold text-forest bg-paper-sheet border border-ink-line rounded-sm shadow-paper-sm hover:translate-x-[1px] hover:translate-y-[1px] hover:shadow-none transition"
              >
                <Headphones className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Connect Spotify</span>
                <span className="sm:hidden">Spotify</span>
              </a>
            )}

            <AuthStatusBar nextPath="/" />
          </div>
        </div>
      </header>

      {/* Main notebook cover */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-5 py-10 sm:py-14 space-y-10">
        {/* Title & tagline */}
        <section className="max-w-2xl space-y-4">
          <p className="font-mono text-xs uppercase tracking-[0.18em] text-ink-muted">
            Lyric memory sheet &middot; solo or live rooms
          </p>

          <h1 className="font-serif text-4xl sm:text-5xl font-bold text-ink leading-[1.12] tracking-tight">
            Write the next line{" "}
            <span className="highlighter">before the music</span> catches up.
          </h1>

          <p className="text-base sm:text-lg text-ink-soft leading-relaxed max-w-xl">
            Every lyric stays blanked out until you recall it. Stay ahead to keep the
            track rolling, or race friends line-for-line on the same sheet.
          </p>
        </section>

        {/* Main ruled sign-in & lobby sheet */}
        <section className="ruled-sheet masking-tape border border-ink-line rounded-sm shadow-paper p-6 sm:p-8 sm:pl-16 space-y-7">
          {/* Player handle */}
          <div className="space-y-1.5 max-w-md">
            <label
              htmlFor="player-name"
              className="block font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted"
            >
              Name on the sheet
            </label>
            <input
              id="player-name"
              type="text"
              value={playerName}
              onChange={(e) => {
                setNameTouched(true);
                setPlayerName(e.target.value);
              }}
              placeholder="Write your handle"
              className="w-full px-1 py-2 bg-transparent border-0 border-b-2 border-ink-line/40 text-lg font-serif text-ink placeholder:text-ink-faint focus:outline-none focus:border-redpen transition"
            />
          </div>

          {/* Two columns separated by a crisp rule */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-2 border-t border-dashed border-ink-line/25">
            {/* Start new room */}
            <div className="flex flex-col justify-between gap-4">
              <div className="space-y-1">
                <h2 className="font-serif text-xl font-bold text-ink">
                  Start a new room
                </h2>
                <p className="text-sm text-ink-soft leading-relaxed">
                  Search a song, share the code with a friend if you&apos;d like, and kick off playback.
                </p>
              </div>

              <button
                type="button"
                onClick={handleCreateRoom}
                className="w-full sm:w-auto self-start inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-ink text-paper-sheet font-mono text-sm font-semibold rounded-sm border border-ink-line shadow-paper-sm hover:bg-redpen hover:border-ink-line active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition"
              >
                Create room
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {/* Join existing room */}
            <form
              onSubmit={handleJoinRoom}
              className="flex flex-col justify-between gap-4 md:border-l md:border-dashed md:border-ink-line/25 md:pl-8"
            >
              <div className="space-y-1">
                <h2 className="font-serif text-xl font-bold text-ink">
                  Join a friend&apos;s sheet
                </h2>
                <p className="text-sm text-ink-soft leading-relaxed">
                  Enter the room code they shared to jump straight into their lineup.
                </p>
              </div>

              <div className="flex items-stretch gap-2.5">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="ABC123"
                  maxLength={8}
                  aria-label="Room code"
                  className="w-36 sm:w-40 px-3 py-2 bg-paper-bg border border-ink-line/60 rounded-sm font-mono text-sm font-semibold tracking-widest uppercase text-ink placeholder:text-ink-faint focus:outline-none focus:border-bluepen focus:bg-paper-sheet transition"
                />
                <button
                  type="submit"
                  className="px-4 py-2 bg-paper-sheet text-bluepen font-mono text-sm font-semibold rounded-sm border border-ink-line shadow-paper-sm hover:bg-bluepen-wash active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition"
                >
                  Join
                </button>
              </div>
            </form>
          </div>

          <p className="font-mono text-[11px] text-ink-muted pt-1">
            Spotify Premium is required to stream full tracks in sync with the lyrics (best on desktop Chrome, Edge, Firefox, or Safari).
          </p>
        </section>

        {/* Simple marginalia instructions */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2">
          <div className="space-y-1 border-t border-ink-line/20 pt-3">
            <span className="font-mono text-xs text-redpen font-bold">01.</span>
            <h3 className="font-serif text-base font-bold text-ink">Pick a track</h3>
            <p className="text-sm text-ink-soft leading-relaxed">
              Search any song and pick the exact version with synced lyrics from LRCLIB.
            </p>
          </div>

          <div className="space-y-1 border-t border-ink-line/20 pt-3">
            <span className="font-mono text-xs text-redpen font-bold">02.</span>
            <h3 className="font-serif text-base font-bold text-ink">Recall each line</h3>
            <p className="text-sm text-ink-soft leading-relaxed">
              Type straight from memory. Case and punctuation don&apos;t trip you up.
            </p>
          </div>

          <div className="space-y-1 border-t border-ink-line/20 pt-3">
            <span className="font-mono text-xs text-redpen font-bold">03.</span>
            <h3 className="font-serif text-base font-bold text-ink">Keep it playing</h3>
            <p className="text-sm text-ink-soft leading-relaxed">
              Finish lines ahead of the vocals so the song never has to pause.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-ink-line/15 py-5">
        <div className="max-w-4xl mx-auto px-5 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-ink-muted">
          <span>
            <span className="text-redpen font-bold">lyr</span>qu
            <span className="text-redpen font-bold">ic</span>k
          </span>
          <span>Audio via Spotify &middot; Synced lyrics from LRCLIB</span>
        </div>
      </footer>
    </div>
  );
}
