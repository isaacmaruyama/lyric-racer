"use client";

import React, { useEffect, useRef } from "react";
import { useTypingStore } from "@/lib/typing/useTypingStore";
import { normalizeUserInput } from "@/lib/typing/normalizer";
import {
  Check,
  Clock,
  Eye,
  FastForward,
  Lightbulb,
  Pause,
  Play,
  Volume2,
} from "lucide-react";

interface TypingArenaProps {
  onUserTyped: (input: string) => void;
  onHintWord: () => void;
  onGiveUpLine: () => void;
  onSkipToNextChallenge: () => void;
}

export function TypingArena({
  onUserTyped,
  onHintWord,
  onGiveUpLine,
  onSkipToNextChallenge,
}: TypingArenaProps) {
  const {
    phase,
    stanzas,
    activeStanzaIndex,
    audioStanzaIndex,
    resolvedStanzaIndices,
    playbackTimeMs,
    userInput,
    targetNormalized,
    charStatuses,
    cursorIndex,
    progressPercent,
    accuracyPercent,
    countdownRemainingSec,
    score,
    streak,
  } = useTypingStore();

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (phase === "playing_audio" || phase === "paused_for_stanza") {
      inputRef.current?.focus();
    }
  }, [phase, activeStanzaIndex]);

  const currentTypingStanza = stanzas[activeStanzaIndex];
  const allLinesCompleted =
    resolvedStanzaIndices.length >= stanzas.length && stanzas.length > 0;
  const linesAheadCount = Math.max(0, activeStanzaIndex - audioStanzaIndex);

  const secondsUntilCurrentLinePause =
    currentTypingStanza && phase === "playing_audio"
      ? Math.max(0, Math.ceil((currentTypingStanza.pauseTriggerMs - playbackTimeMs) / 1000))
      : null;

  const typedNormalized = normalizeUserInput(userInput);
  const wordCount = targetNormalized
    ? targetNormalized.split(" ").filter(Boolean).length
    : 0;

  const recentUnlockedStanzas = stanzas.slice(
    Math.max(0, activeStanzaIndex - 3),
    activeStanzaIndex
  );
  const upcomingFutureStanzas = stanzas.slice(
    activeStanzaIndex + 1,
    activeStanzaIndex + 4
  );

  return (
    <div
      onClick={() => {
        inputRef.current?.focus();
      }}
      className="ruled-sheet relative border border-ink-line rounded-sm shadow-paper p-5 sm:p-8 sm:pl-16 cursor-text space-y-6"
    >
      {/* Hidden input keeps typing seamless line to line */}
      <input
        ref={inputRef}
        type="text"
        value={userInput}
        onChange={(e) => onUserTyped(e.target.value)}
        disabled={allLinesCompleted}
        aria-label="Type the hidden lyric lines continuously from memory"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="off"
        spellCheck={false}
        className="sr-only"
      />

      {/* Top margin strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-ink-line/20">
        <div className="flex flex-wrap items-center gap-2.5">
          {phase === "paused_for_stanza" ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider bg-redpen-wash text-redpen border border-redpen/60 rounded-[2px]">
              <Pause className="w-3 h-3 fill-current" />
              Paused &middot; write line {activeStanzaIndex + 1}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wider bg-forest-wash text-forest border border-forest/50 rounded-[2px]">
              <Play className="w-3 h-3 fill-current" />
              Playing
            </span>
          )}

          {linesAheadCount > 0 && phase === "playing_audio" && (
            <span className="px-2 py-0.5 font-mono text-[11px] font-semibold bg-marker-soft text-ink border border-marker-ochre/40 rounded-[2px]">
              +{linesAheadCount} ahead
            </span>
          )}

          <span className="font-mono text-xs text-ink-muted tabular-nums">
            {resolvedStanzaIndices.length}/{stanzas.length} lines
          </span>
        </div>

        <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
          <span className="text-ink-muted">
            streak <strong className="text-ink">{streak}x</strong>
          </span>
          <span className="text-ink-muted">
            acc <strong className="text-ink">{accuracyPercent}%</strong>
          </span>
          <span className="text-ink-muted">
            score{" "}
            <strong className="text-redpen font-bold">
              {score.toLocaleString()}
            </strong>
          </span>
        </div>
      </div>

      {/* Continuous lyric sheet */}
      <div className="space-y-4">
        {/* Recently unlocked lines */}
        {recentUnlockedStanzas.length > 0 && (
          <div className="space-y-1.5">
            {recentUnlockedStanzas.map((stanza) => {
              const isCurrentlySinging =
                phase === "playing_audio" && stanza.index === audioStanzaIndex;
              return (
                <div
                  key={stanza.index}
                  className={`flex items-baseline justify-between gap-3 py-1.5 px-2.5 rounded-[2px] transition ${
                    isCurrentlySinging
                      ? "bg-marker-soft/80 text-ink"
                      : "text-ink-soft/80"
                  }`}
                >
                  <div className="flex items-baseline gap-2.5 min-w-0">
                    <span className="font-mono text-[11px] text-ink-muted shrink-0 w-7">
                      {String(stanza.index + 1).padStart(2, "0")}.
                    </span>
                    <span className="font-serif text-base sm:text-lg leading-snug">
                      {stanza.rawDisplayLines.join(" ")}
                    </span>
                  </div>

                  {isCurrentlySinging ? (
                    <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-forest font-bold shrink-0">
                      <Volume2 className="w-3 h-3" />
                      singing
                    </span>
                  ) : (
                    <Check className="w-3.5 h-3.5 text-forest/70 shrink-0" />
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Active masked line */}
        {!allLinesCompleted && currentTypingStanza ? (
          <div
            className={`relative p-5 sm:p-6 bg-paper-sheet/95 border-2 rounded-[2px] space-y-4 transition-colors ${
              phase === "paused_for_stanza"
                ? "border-redpen shadow-[3px_3px_0px_#c83e2b]"
                : "border-ink-line shadow-paper-sm"
            }`}
          >
            {/* Meta row above the blanks */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-dashed border-ink-line/20">
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                <span className="font-bold text-ink">
                  Line {String(activeStanzaIndex + 1).padStart(2, "0")}
                </span>
                <span className="text-ink-muted">
                  &middot; {wordCount} {wordCount === 1 ? "word" : "words"} (
                  {targetNormalized.length} chars)
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                {phase === "playing_audio" &&
                  secondsUntilCurrentLinePause !== null &&
                  secondsUntilCurrentLinePause > 0 && (
                    <>
                      <span className="font-mono text-xs text-ink-muted tabular-nums">
                        vocal in{" "}
                        <strong className="text-ink">
                          {secondsUntilCurrentLinePause}s
                        </strong>
                      </span>
                      {secondsUntilCurrentLinePause > 3 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSkipToNextChallenge();
                          }}
                          className="inline-flex items-center gap-1 px-2 py-0.5 font-mono text-[11px] font-semibold text-bluepen border border-bluepen/40 bg-bluepen-wash/60 rounded-[2px] hover:bg-bluepen-wash transition"
                        >
                          <FastForward className="w-3 h-3" />
                          Skip wait
                        </button>
                      )}
                    </>
                  )}

                {phase === "paused_for_stanza" && (
                  <div
                    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 font-mono text-sm font-bold rounded-[2px] border tabular-nums ${
                      countdownRemainingSec <= 5
                        ? "bg-redpen text-paper-sheet border-redpen-dark animate-pulse"
                        : "bg-marker-soft text-redpen border-redpen/50"
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    {countdownRemainingSec}s
                  </div>
                )}
              </div>
            </div>

            {/* Handwritten blank-fill character slots */}
            <div className="font-mono text-xl sm:text-2xl md:text-[26px] leading-[1.8] tracking-wide select-none break-words py-1">
              {targetNormalized.split("").map((targetChar, idx) => {
                const status = charStatuses[idx];
                const isCursor = idx === cursorIndex;
                const isSpace = targetChar === " ";

                if (isSpace) {
                  return (
                    <span
                      key={idx}
                      className={`relative inline-block w-3 sm:w-4 align-bottom ${
                        status === "correct"
                          ? "border-b-2 border-transparent"
                          : ""
                      } ${isCursor ? "border-l-2 border-bluepen ink-caret" : ""}`}
                    >
                      &nbsp;
                    </span>
                  );
                }

                let displayChar = "\u00A0";
                let slotClasses =
                  "border-b-2 border-ink-line/35 text-transparent";

                if (status === "correct") {
                  displayChar = targetChar;
                  slotClasses =
                    "border-b-2 border-forest/55 text-forest font-bold";
                } else if (status === "incorrect") {
                  const userWrongChar = typedNormalized[idx] || "?";
                  displayChar = userWrongChar === " " ? "\u00B7" : userWrongChar;
                  slotClasses =
                    "border-b-2 border-redpen bg-redpen-wash text-redpen font-bold typo-underline";
                }

                return (
                  <span
                    key={idx}
                    className={`relative inline-block min-w-[0.72em] text-center mx-[1px] px-[1px] leading-tight transition-colors ${slotClasses} ${
                      isCursor
                        ? "border-l-2 border-l-bluepen -ml-[1px] bg-marker-soft/50"
                        : ""
                    }`}
                  >
                    {displayChar}
                  </span>
                );
              })}
            </div>

            {/* Bottom action notes */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-dashed border-ink-line/20">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onHintWord();
                    inputRef.current?.focus();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 font-mono text-xs font-semibold text-bluepen bg-paper-bg border border-ink-line/40 rounded-[2px] hover:bg-bluepen-wash hover:border-bluepen transition"
                >
                  <Lightbulb className="w-3.5 h-3.5" />
                  Hint word (-60)
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onGiveUpLine();
                    inputRef.current?.focus();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 font-mono text-xs font-semibold text-ink-soft bg-paper-bg border border-ink-line/40 rounded-[2px] hover:bg-redpen-wash hover:text-redpen hover:border-redpen/60 transition"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Reveal line
                </button>
              </div>

              <div className="flex items-center gap-3 font-mono text-[11px] text-ink-muted tabular-nums">
                <span className="hidden sm:inline">Click sheet &amp; start typing</span>
                <span className="font-bold text-ink">{progressPercent}%</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="p-6 bg-forest-wash border border-forest/50 rounded-[2px] text-center space-y-1.5">
            <Check className="w-7 h-7 text-forest mx-auto" />
            <h3 className="font-serif text-xl font-bold text-ink">
              Every line unlocked!
            </h3>
            <p className="text-sm text-ink-soft">
              Sit back and listen through the rest of the track.
            </p>
          </div>
        )}

        {/* Upcoming masked lines preview */}
        {upcomingFutureStanzas.length > 0 && (
          <div className="space-y-1.5 pt-1">
            {upcomingFutureStanzas.map((stanza) => {
              const words = stanza.combinedNormalizedText
                .split(" ")
                .filter(Boolean);
              return (
                <div
                  key={stanza.index}
                  className="flex items-baseline justify-between gap-3 py-1.5 px-2.5 text-ink-faint"
                >
                  <div className="flex items-baseline gap-2.5 overflow-hidden">
                    <span className="font-mono text-[11px] shrink-0 w-7">
                      {String(stanza.index + 1).padStart(2, "0")}.
                    </span>
                    <span className="font-mono text-sm truncate tracking-wider">
                      {words.map((w) => "_".repeat(Math.min(w.length, 8))).join(" ")}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] shrink-0 tabular-nums">
                    {words.length}w
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
