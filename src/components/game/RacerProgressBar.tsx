"use client";

import React from "react";
import { RoomPlayer } from "@/lib/multiplayer/roomManager";

interface RacerProgressBarProps {
  players: RoomPlayer[];
  localPlayerId: string;
}

export function RacerProgressBar({ players, localPlayerId }: RacerProgressBarProps) {
  const sortedPlayers = [...players].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.progressPercent - a.progressPercent;
  });

  return (
    <div className="bg-paper-sheet border border-ink-line rounded-sm shadow-paper-sm p-4">
      <div className="flex items-baseline justify-between gap-3 pb-2.5 mb-3 border-b border-ink-line/15">
        <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted font-semibold">
          Score sheet &middot; {players.length}{" "}
          {players.length === 1 ? "player" : "players"}
        </h3>
        <span className="font-mono text-[11px] text-ink-muted">
          Song progress &amp; score
        </span>
      </div>

      <div className="space-y-3">
        {sortedPlayers.map((player) => {
          const isMe = player.id === localPlayerId;
          const inkColor = player.avatarColor || (isMe ? "#c83e2b" : "#24558a");

          return (
            <div key={player.id} className="space-y-1">
              <div className="flex items-center justify-between gap-3 text-sm">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full inline-block shrink-0 border border-ink-line/60"
                    style={{ backgroundColor: inkColor }}
                  />
                  <span
                    className={`font-serif truncate ${
                      isMe ? "font-bold text-ink" : "font-medium text-ink-soft"
                    }`}
                  >
                    {player.name}
                    {isMe && (
                      <span className="ml-1.5 font-mono text-[11px] text-redpen font-normal">
                        (you)
                      </span>
                    )}
                  </span>

                  {player.isHost && (
                    <span className="px-1.5 py-[1px] font-mono text-[10px] uppercase tracking-wider text-marker-ochre border border-marker-ochre/45 bg-marker-soft/70 rounded-[2px]">
                      host
                    </span>
                  )}

                  <span
                    className={`px-1.5 py-[1px] font-mono text-[10px] rounded-[2px] border ${
                      player.spotifyState === "ready"
                        ? "text-forest bg-forest-wash border-forest/40"
                        : player.spotifyState === "connecting"
                          ? "text-ink-muted bg-paper-bg border-ink-line/25"
                          : "text-redpen bg-redpen-wash border-redpen/45"
                    }`}
                  >
                    {player.spotifyState === "ready"
                      ? "spotify"
                      : player.spotifyState === "connecting"
                        ? "linking…"
                        : "no spotify"}
                  </span>

                  {!player.isHost && player.spotifyState === "ready" && (
                    <span
                      className={`px-1.5 py-[1px] font-mono text-[10px] rounded-[2px] border ${
                        player.isReady
                          ? "text-bluepen bg-bluepen-wash border-bluepen/40"
                          : "text-ink-muted bg-paper-bg border-ink-line/25"
                      }`}
                    >
                      {player.isReady ? "ready" : "not ready"}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-4 font-mono text-xs tabular-nums shrink-0">
                  <span className="text-ink-muted hidden sm:inline">
                    <strong className="text-ink">{player.wpm}</strong> wpm
                  </span>
                  <span className="text-ink font-semibold">
                    {player.score.toLocaleString()} pts
                  </span>
                  <span className="w-9 text-right text-ink-soft font-bold">
                    {player.progressPercent}%
                  </span>
                </div>
              </div>

              {/* Ink stroke progress track */}
              <div className="relative h-2 w-full bg-paper-bg border border-ink-line/35 rounded-[2px] overflow-hidden">
                <div
                  className="h-full transition-all duration-150 ease-out"
                  style={{
                    width: `${Math.max(player.progressPercent > 0 ? 2 : 0, player.progressPercent)}%`,
                    backgroundColor: inkColor,
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
