"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useSearchParams } from "next/navigation";
import Link from "next/link";
import { DEMO_SONG_PRESETS } from "@/lib/lyrics/lrclib";
import { useTypingStore } from "@/lib/typing/useTypingStore";
import {
  MultiplayerRoomManager,
  RoomBroadcastEvent,
  RoomPlayer,
} from "@/lib/multiplayer/roomManager";
import { SpotifyPlaybackController, soundEffects } from "@/lib/spotify/sdk";
import { RacerProgressBar } from "@/components/game/RacerProgressBar";
import { TypingArena } from "@/components/game/TypingArena";
import { BrandMark } from "@/components/BrandMark";
import { AuthStatusBar } from "@/components/AuthStatusBar";
import { useAuthStore } from "@/lib/auth/useAuthStore";
import { saveGameRun } from "@/lib/progress/repository";
import { summarizeRunFromHistory } from "@/lib/progress/stats";
import {
  ArrowLeft,
  Bot,
  Check,
  Copy,
  Headphones,
  Music2,
  Play,
  RotateCcw,
  Search,
  Volume2,
  VolumeX,
} from "lucide-react";

const AVATAR_COLORS = ["#c83e2b", "#24558a", "#216e43", "#b87614", "#6d3c7a", "#1f6e78"];

export default function GameRoomPage() {
  const params = useParams<{ code: string }>();
  const searchParams = useSearchParams();
  const roomCode = (params?.code || "LYRIC1").toUpperCase();
  const isHostParam = searchParams.get("host") !== "false";

  const { user, displayName: authDisplayName, isInitialized: authInitialized, initialize: initAuth } =
    useAuthStore();

  useEffect(() => {
    initAuth();
  }, [initAuth]);

  const [localPlayerId] = useState(
    () => `p-${Math.random().toString(36).substring(2, 9)}`
  );
  const effectiveNameParam =
    searchParams.get("name") || (authDisplayName || "Player");
  const [localPlayerName] = useState(effectiveNameParam);
  const [isHost] = useState(isHostParam);

  // Saved run state for signed-in users
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const savedRunKeyRef = useRef<string | null>(null);

  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [syncMode, setSyncMode] = useState<"supabase" | "local_broadcast">("local_broadcast");
  const [copiedCode, setCopiedCode] = useState(false);

  // Song selection state
  const [selectedPresetId, setSelectedPresetId] = useState(DEMO_SONG_PRESETS[0].id);
  const [customTrackQuery, setCustomTrackQuery] = useState("");
  const [customArtistQuery, setCustomArtistQuery] = useState("");
  const [isLoadingLyrics, setIsLoadingLyrics] = useState(false);
  const [lyricsSourceBadge, setLyricsSourceBadge] = useState<"lrclib" | "demo">("demo");

  // Audio playback state (Spotify SDK + HTML5 Audio stream fallback)
  const [spotifyToken, setSpotifyToken] = useState<string | null>(null);
  const [spotifyDeviceReady, setSpotifyDeviceReady] = useState(false);
  const [activeAudioEngine, setActiveAudioEngine] = useState<"spotify" | "html5_preview" | "idle">("idle");
  const [spotifyStatusMsg, setSpotifyStatusMsg] = useState<string>("Ready to Play Audio");
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.85);

  const roomManagerRef = useRef<MultiplayerRoomManager | null>(null);
  const spotifyControllerRef = useRef<SpotifyPlaybackController | null>(null);
  const html5AudioRef = useRef<HTMLAudioElement | null>(null);

  const {
    phase,
    trackTitle,
    artistName,
    albumArtUrl,
    spotifyUri,
    previewAudioUrl,
    durationMs,
    playbackTimeMs,
    stanzas,
    activeStanzaIndex,
    score,
    averageWpm,
    history,
    loadTrack,
    startMatch,
    setPlaybackTimeMs,
    triggerStanzaChallenge,
    updateUserInput,
    revealNextWordHint,
    giveUpCurrentLine,
    tickCountdown,
    resolveStanza,
    continuePlaybackAfterResolve,
    resetGame,
  } = useTypingStore();

  // Pause both Spotify and HTML5 audio
  const pauseAllAudio = useCallback(() => {
    spotifyControllerRef.current?.pause();
    if (html5AudioRef.current && !html5AudioRef.current.paused) {
      html5AudioRef.current.pause();
    }
  }, []);

  // Resume active audio engine
  const resumeActiveAudio = useCallback(async () => {
    if (activeAudioEngine === "spotify") {
      await spotifyControllerRef.current?.resume();
    } else if (html5AudioRef.current && previewAudioUrl) {
      html5AudioRef.current.play().catch((err) => {
        console.warn("HTML5 audio resume blocked:", err);
      });
    }
  }, [activeAudioEngine, previewAudioUrl]);

  // Load lyrics + preview audio stream from /api/lyrics
  const fetchAndLoadTrack = useCallback(
    async (opts: {
      trackName: string;
      artistName: string;
      albumArtUrl?: string;
      spotifyUri?: string;
      durationSeconds?: number;
      broadcastToPeers?: boolean;
    }) => {
      setIsLoadingLyrics(true);
      pauseAllAudio();
      try {
        const q = new URLSearchParams({
          track: opts.trackName,
          artist: opts.artistName,
          duration: String(opts.durationSeconds || 200),
        });
        const res = await fetch(`/api/lyrics?${q.toString()}`);
        const data = await res.json();

        if (data && data.stanzas) {
          setLyricsSourceBadge(data.source || "lrclib");
          loadTrack({
            trackTitle: data.trackName || opts.trackName,
            artistName: data.artistName || opts.artistName,
            albumArtUrl: data.albumArtUrl || opts.albumArtUrl || "",
            spotifyUri: data.spotifyUri || opts.spotifyUri || "",
            previewAudioUrl: data.previewAudioUrl || "",
            durationMs: (data.durationSeconds || opts.durationSeconds || 200) * 1000,
            stanzas: data.stanzas,
          });

          if (opts.broadcastToPeers && roomManagerRef.current) {
            roomManagerRef.current.broadcast({
              type: "TRACK_SELECTED",
              senderId: localPlayerId,
              payload: {
                trackName: data.trackName || opts.trackName,
                artistName: data.artistName || opts.artistName,
                albumArtUrl: data.albumArtUrl || opts.albumArtUrl || "",
                spotifyUri: data.spotifyUri || opts.spotifyUri || "",
                durationSeconds: data.durationSeconds || opts.durationSeconds || 200,
              },
            });
          }
        }
      } catch (err) {
        console.error("Failed to load lyrics:", err);
      } finally {
        setIsLoadingLyrics(false);
      }
    },
    [loadTrack, localPlayerId, pauseAllAudio]
  );

  // Initialize default preset on mount
  useEffect(() => {
    const preset = DEMO_SONG_PRESETS[0];
    fetchAndLoadTrack({
      trackName: preset.trackName,
      artistName: preset.artistName,
      albumArtUrl: preset.albumArtUrl,
      spotifyUri: preset.spotifyUri,
      durationSeconds: preset.durationSeconds,
      broadcastToPeers: false,
    });
  }, [fetchAndLoadTrack]);

  // Check for Spotify access token cookie
  useEffect(() => {
    if (typeof document === "undefined") return;
    const match = document.cookie.match(/(?:^|;\s*)spotify_access_token=([^;]*)/);
    if (match && match[1]) {
      const token = decodeURIComponent(match[1]);
      setSpotifyToken(token);
      setSpotifyStatusMsg("Connecting Spotify Web Player...");
      const controller = new SpotifyPlaybackController();
      spotifyControllerRef.current = controller;

      controller.initialize(
        token,
        () => {
          setSpotifyDeviceReady(true);
          setSpotifyStatusMsg("Spotify Premium Web Player Ready");
        },
        (positionMs, paused) => {
          if (!paused && useTypingStore.getState().phase === "playing_audio") {
            const { shouldPauseAudio, triggeredStanzaIndex } = setPlaybackTimeMs(positionMs);
            if (shouldPauseAudio) {
              pauseAllAudio();
              soundEffects.playPauseChallengeAlert();
              roomManagerRef.current?.resetAllProgressForNewStanza();
              if (triggeredStanzaIndex !== null && isHost) {
                roomManagerRef.current?.broadcast({
                  type: "PAUSE_RACE",
                  senderId: localPlayerId,
                  payload: { stanzaIndex: triggeredStanzaIndex },
                });
              }
            }
          }
        },
        (errMsg) => {
          setSpotifyStatusMsg(`${errMsg} — Using Audio Preview Stream`);
        }
      );
    }

    return () => {
      spotifyControllerRef.current?.disconnect();
    };
  }, [setPlaybackTimeMs, pauseAllAudio, isHost, localPlayerId]);

  // Initialize Multiplayer Room Manager
  useEffect(() => {
    const color = AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)];
    const manager = new MultiplayerRoomManager({
      roomCode,
      localPlayer: {
        id: localPlayerId,
        name: localPlayerName,
        isHost,
        progressPercent: 0,
        wpm: 0,
        score: 0,
        avatarColor: color,
      },
      onPlayersChange: (updatedPlayers) => {
        setPlayers(updatedPlayers);
      },
      onEvent: (event: RoomBroadcastEvent) => {
        if (event.type === "TRACK_SELECTED") {
          fetchAndLoadTrack({
            ...event.payload,
            broadcastToPeers: false,
          });
        } else if (event.type === "START_MATCH") {
          roomManagerRef.current?.resetAllProgressForNewStanza();
          startMatch();
          const st = useTypingStore.getState();
          if (spotifyControllerRef.current && spotifyToken) {
            spotifyControllerRef.current
              .playTrack(st.spotifyUri, 0, {
                trackName: st.trackTitle,
                artistName: st.artistName,
              })
              .then((res) => {
                if (res.ok) setActiveAudioEngine("spotify");
              });
          } else if (html5AudioRef.current && st.previewAudioUrl) {
            html5AudioRef.current.currentTime = 0;
            html5AudioRef.current.play().catch(() => {});
            setActiveAudioEngine("html5_preview");
          }
        } else if (event.type === "PAUSE_RACE") {
          roomManagerRef.current?.resetAllProgressForNewStanza();
          pauseAllAudio();
          soundEffects.playPauseChallengeAlert();
          triggerStanzaChallenge(event.payload.stanzaIndex);
        } else if (event.type === "STANZA_RESOLVED") {
          resolveStanza("opponent_won", event.payload.winnerName);
        }
      },
    });

    const { mode } = manager.connect();
    setSyncMode(mode);
    roomManagerRef.current = manager;

    return () => {
      manager.disconnect();
    };
  }, [
    roomCode,
    localPlayerId,
    localPlayerName,
    isHost,
    fetchAndLoadTrack,
    startMatch,
    pauseAllAudio,
    triggerStanzaChallenge,
    resolveStanza,
  ]);

  // Playback Clock Loop (runs during 'playing_audio')
  useEffect(() => {
    if (phase !== "playing_audio") return;

    const interval = setInterval(async () => {
      let nextMs = useTypingStore.getState().playbackTimeMs + 200;

      // Sync tightly with real Spotify SDK position if Spotify is active
      if (activeAudioEngine === "spotify" && spotifyControllerRef.current) {
        const spPos = await spotifyControllerRef.current.getPositionMs();
        if (typeof spPos === "number" && spPos > 0) {
          nextMs = spPos;
        }
      }

      const { shouldPauseAudio, triggeredStanzaIndex } = setPlaybackTimeMs(nextMs);

      if (shouldPauseAudio) {
        pauseAllAudio();
        soundEffects.playPauseChallengeAlert();
        roomManagerRef.current?.resetAllProgressForNewStanza();

        if (triggeredStanzaIndex !== null && isHost) {
          roomManagerRef.current?.broadcast({
            type: "PAUSE_RACE",
            senderId: localPlayerId,
            payload: { stanzaIndex: triggeredStanzaIndex },
          });
        }
      }
    }, 200);

    return () => clearInterval(interval);
  }, [phase, activeAudioEngine, setPlaybackTimeMs, pauseAllAudio, isHost, localPlayerId]);

  // Countdown Timer Loop + Simulated AI Bot Typing (runs during 'paused_for_stanza')
  useEffect(() => {
    if (phase !== "paused_for_stanza") return;

    const timer = setInterval(() => {
      const currentRem = useTypingStore.getState().countdownRemainingSec;
      if (currentRem <= 4 && currentRem > 1 && !isMuted) {
        soundEffects.playCountdownTick();
      }

      const { timedOut, shouldResumeAudio } = tickCountdown();
      if (timedOut) {
        if (shouldResumeAudio) {
          resumeActiveAudio();
        }
        return;
      }

      // Advance any AI Bot players in the room
      const bots = players.filter((p) => p.isBot);
      bots.forEach((bot) => {
        const nextProgress = Math.min(96, bot.progressPercent + Math.floor(Math.random() * 9) + 5);
        roomManagerRef.current?.updateBotProgress(
          bot.id,
          nextProgress,
          52 + Math.floor(Math.random() * 14),
          bot.score
        );
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [phase, isMuted, tickCountdown, resumeActiveAudio, players]);

  // Persist completed song runs automatically for signed-in players
  const persistCompletedRun = useCallback(async () => {
    if (!user || phase !== "game_over" || history.length === 0) return;

    const summary = summarizeRunFromHistory(history, stanzas.length);
    setSaveStatus("saving");
    setSaveError(null);

    const { error } = await saveGameRun(user.id, {
      trackTitle: trackTitle || "Untitled track",
      artistName: artistName || "Unknown artist",
      spotifyUri: spotifyUri || undefined,
      roomCode,
      score,
      averageWpm,
      accuracyPercent: summary.accuracyPercent,
      linesCompleted: summary.linesCompleted,
      totalLines: summary.totalLines,
      bestStreak: summary.bestStreak,
    });

    if (error) {
      setSaveStatus("error");
      setSaveError(error);
    } else {
      setSaveStatus("saved");
    }
  }, [user, phase, history, stanzas.length, trackTitle, artistName, spotifyUri, roomCode, score, averageWpm]);

  useEffect(() => {
    if (phase !== "game_over") {
      savedRunKeyRef.current = null;
      setSaveStatus("idle");
      setSaveError(null);
      return;
    }

    if (!authInitialized || !user || history.length === 0) return;

    const matchKey = `${roomCode}::${trackTitle}::${score}::${history.length}`;
    if (savedRunKeyRef.current === matchKey) return;
    savedRunKeyRef.current = matchKey;

    persistCompletedRun();
  }, [phase, authInitialized, user, roomCode, trackTitle, score, history.length, persistCompletedRun]);

  // Start Match Handler (unlocks and starts Spotify from 0:00)
  const handleStartMatch = async () => {
    roomManagerRef.current?.resetAllProgressForNewStanza();
    pauseAllAudio();

    let startedSpotify = false;
    if (spotifyDeviceReady && spotifyControllerRef.current) {
      setSpotifyStatusMsg("Starting Spotify Playback from 0:00...");
      const res = await spotifyControllerRef.current.playTrack(
        spotifyUri,
        0,
        { trackName: trackTitle, artistName }
      );
      if (res.ok) {
        startedSpotify = true;
        setActiveAudioEngine("spotify");
        setSpotifyStatusMsg("Streaming via Spotify Premium SDK");
      } else {
        setSpotifyStatusMsg(`Spotify Error: ${res.error}`);
      }
    }

    // Only use the 30s preview stream if the user has NOT connected Spotify
    if (!startedSpotify && !spotifyToken && html5AudioRef.current && previewAudioUrl) {
      try {
        html5AudioRef.current.volume = isMuted ? 0 : volume;
        html5AudioRef.current.currentTime = 0;
        await html5AudioRef.current.play();
        setActiveAudioEngine("html5_preview");
        setSpotifyStatusMsg("Playing Preview Clip (Connect Spotify for Full Song)");
      } catch (err) {
        console.warn("Audio playback failed:", err);
      }
    }

    startMatch();

    roomManagerRef.current?.broadcast({
      type: "START_MATCH",
      senderId: localPlayerId,
      payload: { startedAt: Date.now() },
    });
  };

  const handleUserTyped = (input: string) => {
    const {
      justCompleted,
      shouldResumeAudio,
      completedStanzaIndex,
      progressPercent,
      wpm,
    } = updateUserInput(input);
    const updatedScore = useTypingStore.getState().score;

    roomManagerRef.current?.updateLocalProgress(progressPercent, wpm, updatedScore);

    if (justCompleted) {
      if (!isMuted) {
        soundEffects.playStanzaSuccessChime();
      }
      if (shouldResumeAudio) {
        resumeActiveAudio();
      }
      roomManagerRef.current?.broadcast({
        type: "STANZA_RESOLVED",
        senderId: localPlayerId,
        payload: {
          stanzaIndex: completedStanzaIndex ?? activeStanzaIndex,
          winnerId: localPlayerId,
          winnerName: localPlayerName,
          wpm,
        },
      });
    }
  };

  const handleSkipToNextChallenge = () => {
    const nextChallenge = stanzas.find(
      (s) =>
        s.isChallenge &&
        !useTypingStore.getState().resolvedStanzaIndices.includes(s.index) &&
        s.pauseTriggerMs > playbackTimeMs
    );
    if (nextChallenge) {
      if (activeAudioEngine === "spotify") {
        spotifyControllerRef.current?.seek(nextChallenge.pauseTriggerMs);
      }
      const { shouldPauseAudio, triggeredStanzaIndex } = setPlaybackTimeMs(
        nextChallenge.pauseTriggerMs
      );
      if (shouldPauseAudio) {
        pauseAllAudio();
        if (!isMuted) {
          soundEffects.playPauseChallengeAlert();
        }
        roomManagerRef.current?.resetAllProgressForNewStanza();
        if (triggeredStanzaIndex !== null && isHost) {
          roomManagerRef.current?.broadcast({
            type: "PAUSE_RACE",
            senderId: localPlayerId,
            payload: { stanzaIndex: triggeredStanzaIndex },
          });
        }
      }
    }
  };

  const handleToggleMute = () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    const targetVol = nextMute ? 0 : volume;
    spotifyControllerRef.current?.setVolume(targetVol);
    if (html5AudioRef.current) {
      html5AudioRef.current.volume = targetVol;
    }
  };

  const handleVolumeChange = (newVol: number) => {
    setVolume(newVol);
    setIsMuted(newVol === 0);
    spotifyControllerRef.current?.setVolume(newVol);
    if (html5AudioRef.current) {
      html5AudioRef.current.volume = newVol;
    }
  };

  const handleCopyInvite = () => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/room/${roomCode}?name=Rival&host=false`;
    navigator.clipboard.writeText(url);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const formatTime = (ms: number) => {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const min = Math.floor(totalSec / 60);
    const sec = totalSec % 60;
    return `${min}:${sec.toString().padStart(2, "0")}`;
  };

  const currentRoomReturnPath = `/room/${roomCode}?name=${encodeURIComponent(localPlayerName)}&host=${isHost}`;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Hidden HTML5 Audio Element for instant audio preview playback */}
      {previewAudioUrl && (
        <audio
          ref={html5AudioRef}
          src={previewAudioUrl}
          loop
          preload="auto"
          className="hidden"
        />
      )}

      {/* Top Navigation Bar */}
      <header className="border-b border-ink-line/15 bg-paper-bg/90 backdrop-blur-[2px] sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 sm:gap-4">
            <Link
              href="/"
              onClick={pauseAllAudio}
              className="inline-flex items-center gap-1 font-mono text-xs text-ink-muted hover:text-ink transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </Link>

            <span className="h-4 w-px bg-ink-line/20" aria-hidden="true" />

            <BrandMark size="sm" />

            <span className="px-2 py-0.5 font-mono text-[11px] font-bold tracking-widest uppercase bg-marker-soft border border-dashed border-ink-line/60 text-ink rounded-[2px]">
              {roomCode}
            </span>
          </div>

          {/* Room Sync, Volume & Spotify Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Analog volume control */}
            <div className="flex items-center gap-2 bg-paper-sheet border border-ink-line/40 px-2.5 py-1 rounded-[2px]">
              <button
                type="button"
                onClick={handleToggleMute}
                title={isMuted ? "Unmute audio" : "Mute audio"}
                className="text-ink-soft hover:text-ink transition"
              >
                {isMuted ? (
                  <VolumeX className="w-3.5 h-3.5 text-redpen" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-ink" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
                aria-label="Audio volume"
                className="paper-slider w-16"
              />
            </div>

            <span className="hidden md:inline-flex items-center gap-1.5 px-2 py-1 font-mono text-[11px] text-ink-muted">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  syncMode === "supabase" ? "bg-forest" : "bg-marker-ochre"
                }`}
              />
              {syncMode === "supabase" ? "Live sync" : "Local tabs"}
            </span>

            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] font-mono text-xs font-semibold bg-paper-sheet text-ink border border-ink-line shadow-[1px_1px_0px_#2c2721] hover:bg-paper-desk active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition"
            >
              {copiedCode ? (
                <>
                  <Check className="w-3.5 h-3.5 text-forest" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-ink-muted" />
                  Invite
                </>
              )}
            </button>

            {!spotifyToken ? (
              <a
                href={`/api/auth/spotify?returnTo=${encodeURIComponent(currentRoomReturnPath)}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] font-mono text-xs font-semibold bg-paper-sheet text-forest border border-forest/60 hover:bg-forest-wash transition"
              >
                <Headphones className="w-3.5 h-3.5" />
                Spotify
              </a>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[2px] font-mono text-xs font-semibold bg-forest-wash text-forest border border-forest/45">
                <Headphones className="w-3.5 h-3.5" />
                {spotifyDeviceReady ? "Spotify ready" : "Linked"}
              </span>
            )}

            <AuthStatusBar nextPath={currentRoomReturnPath} compact />
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-5 py-6 space-y-5">
        {/* Track Index Card & Timeline */}
        <div className="bg-paper-sheet border border-ink-line rounded-sm shadow-paper-sm p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {albumArtUrl ? (
              <img
                src={albumArtUrl}
                alt={trackTitle ? `${trackTitle} cover` : "Album cover"}
                className="w-12 h-12 object-cover border border-ink-line rounded-[2px] shrink-0 bg-paper-desk"
              />
            ) : (
              <div className="w-12 h-12 bg-paper-desk border border-ink-line rounded-[2px] flex items-center justify-center text-ink-soft shrink-0">
                <Music2 className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-serif text-lg sm:text-xl font-bold text-ink truncate">
                  {trackTitle || "Pick a song"}
                </h1>
                <span className="px-1.5 py-[1px] font-mono text-[10px] uppercase tracking-wider bg-paper-bg text-ink-muted border border-ink-line/30 rounded-[2px] shrink-0">
                  {lyricsSourceBadge === "lrclib" ? "LRCLIB" : "Curated"}
                </span>
              </div>
              <p className="text-xs text-ink-soft font-mono truncate">
                {artistName} &middot; {stanzas.filter((s) => s.isChallenge).length} lines
              </p>
            </div>
          </div>

          {/* Song Timeline */}
          <div className="w-full md:w-80 space-y-1.5 shrink-0">
            <div className="flex justify-between items-baseline gap-2 font-mono text-[11px] text-ink-muted tabular-nums">
              <span>{formatTime(playbackTimeMs)}</span>
              <span className="text-ink-soft truncate max-w-[205px]">
                {spotifyStatusMsg}
              </span>
              <span>{formatTime(durationMs)}</span>
            </div>
            <div className="h-1.5 w-full bg-paper-bg border border-ink-line/40 rounded-[1px] overflow-hidden">
              <div
                className="h-full bg-ink transition-all duration-200"
                style={{
                  width: `${Math.min(100, Math.round((playbackTimeMs / Math.max(1, durationMs)) * 100))}%`,
                }}
              />
            </div>
          </div>
        </div>

        {/* Score Sheet Race Lanes */}
        <RacerProgressBar players={players} localPlayerId={localPlayerId} />

        {/* LOBBY PHASE: Tracklist Sheet & Room Controls */}
        {phase === "lobby" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Left 2 Columns: Songbook & LRCLIB Search */}
            <div className="lg:col-span-2 bg-paper-sheet border border-ink-line rounded-sm shadow-paper p-5 sm:p-6 space-y-6">
              <div className="space-y-1 pb-3 border-b border-ink-line/15">
                <h2 className="font-serif text-xl font-bold text-ink">
                  Tracklist
                </h2>
                <p className="text-xs text-ink-muted font-mono">
                  Choose a song below or search any track on LRCLIB
                </p>
              </div>

              {/* Preset Track Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {DEMO_SONG_PRESETS.map((preset) => {
                  const isSelected =
                    selectedPresetId === preset.id && trackTitle === preset.trackName;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setSelectedPresetId(preset.id);
                        fetchAndLoadTrack({
                          trackName: preset.trackName,
                          artistName: preset.artistName,
                          albumArtUrl: preset.albumArtUrl,
                          spotifyUri: preset.spotifyUri,
                          durationSeconds: preset.durationSeconds,
                          broadcastToPeers: true,
                        });
                      }}
                      className={`text-left p-3 rounded-[2px] border transition flex flex-col justify-between gap-2 ${
                        isSelected
                          ? "bg-marker-soft border-ink-line shadow-paper-sm text-ink"
                          : "bg-paper-bg/60 border-ink-line/35 hover:border-ink-line hover:bg-paper-sheet text-ink-soft"
                      }`}
                    >
                      <div>
                        <div className="font-serif font-bold text-sm text-ink leading-snug line-clamp-1">
                          {preset.trackName}
                        </div>
                        <div className="text-xs text-ink-muted truncate">
                          {preset.artistName}
                        </div>
                      </div>
                      <div className="flex items-center justify-between font-mono text-[11px]">
                        <span className="text-ink-muted tabular-nums">
                          {Math.floor(preset.durationSeconds / 60)}:
                          {(preset.durationSeconds % 60).toString().padStart(2, "0")}
                        </span>
                        {isSelected && (
                          <span className="text-redpen font-bold">selected</span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Custom LRCLIB Song Search */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!customTrackQuery.trim() || !customArtistQuery.trim()) return;
                  fetchAndLoadTrack({
                    trackName: customTrackQuery.trim(),
                    artistName: customArtistQuery.trim(),
                    durationSeconds: 210,
                    broadcastToPeers: true,
                  });
                }}
                className="pt-4 border-t border-dashed border-ink-line/25 space-y-3"
              >
                <label className="block font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
                  Search another song
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    placeholder="Track title"
                    value={customTrackQuery}
                    onChange={(e) => setCustomTrackQuery(e.target.value)}
                    className="flex-1 px-2.5 py-2 bg-transparent border-0 border-b-2 border-ink-line/35 text-sm font-serif text-ink placeholder:text-ink-faint focus:outline-none focus:border-redpen transition"
                  />
                  <input
                    type="text"
                    placeholder="Artist"
                    value={customArtistQuery}
                    onChange={(e) => setCustomArtistQuery(e.target.value)}
                    className="flex-1 px-2.5 py-2 bg-transparent border-0 border-b-2 border-ink-line/35 text-sm font-serif text-ink placeholder:text-ink-faint focus:outline-none focus:border-redpen transition"
                  />
                  <button
                    type="submit"
                    disabled={isLoadingLyrics}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[2px] bg-paper-bg hover:bg-paper-desk border border-ink-line font-mono text-xs font-semibold text-ink transition disabled:opacity-50"
                  >
                    <Search className="w-3.5 h-3.5" />
                    {isLoadingLyrics ? "Loading..." : "Load"}
                  </button>
                </div>
              </form>
            </div>

            {/* Right Column: Match Slip */}
            <div className="bg-paper-sheet border border-ink-line rounded-sm shadow-paper p-5 sm:p-6 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="pb-3 border-b border-ink-line/15 space-y-1">
                  <h2 className="font-serif text-xl font-bold text-ink">
                    Ready to play
                  </h2>
                  <p className="text-xs text-ink-soft leading-relaxed">
                    Share the invite link or open another tab to race side by side.
                  </p>
                </div>

                <dl className="divide-y divide-dashed divide-ink-line/20 font-mono text-xs">
                  <div className="flex justify-between py-2">
                    <dt className="text-ink-muted">Lyric lines</dt>
                    <dd className="text-ink font-bold tabular-nums">{stanzas.length}</dd>
                  </div>
                  <div className="flex justify-between py-2 gap-3">
                    <dt className="text-ink-muted shrink-0">Audio</dt>
                    <dd className="text-right font-semibold text-forest truncate">
                      {spotifyDeviceReady
                        ? "Spotify Web Player"
                        : previewAudioUrl
                          ? "Preview stream"
                          : "Loading..."}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-ink-muted">Matching</dt>
                    <dd className="text-ink font-semibold">Case-free</dd>
                  </div>
                </dl>

                <button
                  type="button"
                  onClick={() => roomManagerRef.current?.addSimulatedBot()}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-[2px] bg-transparent hover:bg-plum-wash text-plum border border-dashed border-plum/55 font-mono text-xs font-semibold transition"
                >
                  <Bot className="w-3.5 h-3.5" />
                  + Add bot rival
                </button>
              </div>

              <button
                type="button"
                onClick={handleStartMatch}
                disabled={stanzas.length === 0 || isLoadingLyrics}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-[2px] bg-redpen hover:bg-redpen-dark text-paper-sheet font-mono font-bold text-sm border border-ink-line shadow-paper-sm active:translate-x-[1px] active:translate-y-[1px] active:shadow-none transition disabled:opacity-50"
              >
                <Play className="w-4 h-4 fill-current" />
                Start song
              </button>
            </div>
          </div>
        )}

        {/* ACTIVE GAMEPLAY PHASE */}
        {(phase === "playing_audio" ||
          phase === "paused_for_stanza" ||
          phase === "stanza_resolved") && (
          <TypingArena
            onUserTyped={handleUserTyped}
            onHintWord={() => {
              const {
                justCompleted,
                shouldResumeAudio,
                completedStanzaIndex,
                progressPercent,
                wpm,
              } = revealNextWordHint();
              const updatedScore = useTypingStore.getState().score;
              roomManagerRef.current?.updateLocalProgress(progressPercent, wpm, updatedScore);
              if (justCompleted) {
                if (!isMuted) {
                  soundEffects.playStanzaSuccessChime();
                }
                if (shouldResumeAudio) {
                  resumeActiveAudio();
                }
                roomManagerRef.current?.broadcast({
                  type: "STANZA_RESOLVED",
                  senderId: localPlayerId,
                  payload: {
                    stanzaIndex: completedStanzaIndex ?? activeStanzaIndex,
                    winnerId: localPlayerId,
                    winnerName: localPlayerName,
                    wpm,
                  },
                });
              }
            }}
            onGiveUpLine={() => {
              const { shouldResumeAudio } = giveUpCurrentLine();
              if (shouldResumeAudio) {
                resumeActiveAudio();
              }
            }}
            onSkipToNextChallenge={handleSkipToNextChallenge}
          />
        )}

        {/* GAME OVER — Graded Sheet Summary */}
        {phase === "game_over" && (
          <div className="ruled-sheet masking-tape border border-ink-line rounded-sm shadow-paper p-6 sm:p-10 sm:pl-16 space-y-7">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-ink-line/20">
              <div className="space-y-1">
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">
                  Final sheet
                </p>
                <h2 className="font-serif text-3xl font-bold text-ink">
                  {trackTitle}
                </h2>
                <p className="font-mono text-xs text-ink-soft">{artistName}</p>
              </div>

              <div className="px-4 py-2 border-2 border-redpen text-redpen font-mono font-bold text-center rotate-[-4deg] rounded-sm">
                <div className="text-[10px] uppercase tracking-widest">Score</div>
                <div className="text-2xl tabular-nums leading-tight">
                  {score.toLocaleString()}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 font-mono">
              <div className="border-t border-ink-line/25 pt-2">
                <div className="text-[11px] uppercase tracking-wider text-ink-muted">
                  Recalled
                </div>
                <div className="text-xl font-bold text-ink tabular-nums">
                  {history.filter((h) => h.outcome === "completed").length} /{" "}
                  {history.length}
                </div>
              </div>
              <div className="border-t border-ink-line/25 pt-2">
                <div className="text-[11px] uppercase tracking-wider text-ink-muted">
                  Avg speed
                </div>
                <div className="text-xl font-bold text-forest tabular-nums">
                  {averageWpm} wpm
                </div>
              </div>
              <div className="border-t border-ink-line/25 pt-2 col-span-2 sm:col-span-1">
                <div className="text-[11px] uppercase tracking-wider text-ink-muted">
                  Total pts
                </div>
                <div className="text-xl font-bold text-redpen tabular-nums">
                  {score.toLocaleString()}
                </div>
              </div>
            </div>

            {history.length > 0 && (
              <div className="space-y-1.5 pt-2">
                <h3 className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-muted">
                  Line recap
                </h3>
                <div className="max-h-60 overflow-y-auto divide-y divide-dashed divide-ink-line/20 border-t border-b border-ink-line/20">
                  {history.map((entry) => (
                    <div
                      key={entry.stanzaIndex}
                      className="py-2 flex items-baseline justify-between gap-3 text-sm"
                    >
                      <div className="flex items-baseline gap-2.5 min-w-0">
                        <span className="font-mono text-[11px] text-ink-muted shrink-0 w-7">
                          {String(entry.stanzaIndex + 1).padStart(2, "0")}.
                        </span>
                        <span
                          className={`font-serif truncate ${
                            entry.outcome === "completed"
                              ? "text-ink"
                              : "text-ink-muted italic"
                          }`}
                        >
                          {entry.rawLineText || `Line ${entry.stanzaIndex + 1}`}
                        </span>
                      </div>
                      <span
                        className={`font-mono text-xs shrink-0 tabular-nums font-semibold ${
                          entry.outcome === "completed"
                            ? "text-forest"
                            : "text-redpen"
                        }`}
                      >
                        {entry.outcome === "completed"
                          ? `+${entry.pointsEarned}`
                          : "revealed"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-dashed border-ink-line/20">
              <button
                type="button"
                onClick={() => {
                  pauseAllAudio();
                  resetGame();
                }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-[2px] bg-ink hover:bg-redpen text-paper-sheet font-mono font-semibold text-sm border border-ink-line shadow-paper-sm transition"
              >
                <RotateCcw className="w-4 h-4" />
                Back to tracklist
              </button>

              <div className="font-mono text-xs">
                {user ? (
                  saveStatus === "saving" ? (
                    <span className="text-ink-muted">Saving to logbook...</span>
                  ) : saveStatus === "saved" ? (
                    <Link
                      href="/history"
                      className="inline-flex items-center gap-1.5 text-forest font-semibold hover:underline"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Saved to logbook &rarr;
                    </Link>
                  ) : saveStatus === "error" ? (
                    <div className="flex flex-wrap items-center gap-2 text-redpen">
                      <span className="max-w-[260px] truncate" title={saveError || undefined}>
                        Save failed: {saveError}
                      </span>
                      <button
                        type="button"
                        onClick={persistCompletedRun}
                        className="underline font-semibold hover:text-redpen-dark"
                      >
                        Retry
                      </button>
                    </div>
                  ) : null
                ) : (
                  <Link
                    href={`/auth?next=${encodeURIComponent(currentRoomReturnPath)}`}
                    className="text-bluepen hover:underline font-semibold"
                  >
                    Sign in to save progress &rarr;
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
