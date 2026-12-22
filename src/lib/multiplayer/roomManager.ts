import { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseClient } from "../supabase/client";

export type SpotifySyncState = "none" | "connecting" | "ready";

export interface RoomPlayer {
  id: string;
  name: string;
  isHost: boolean;
  isReady?: boolean;
  progressPercent: number;
  wpm: number;
  score: number;
  avatarColor: string;
  spotifyState?: SpotifySyncState;
}

export interface TrackSelectedPayload {
  trackName: string;
  artistName: string;
  albumName?: string;
  albumArtUrl: string;
  spotifyUri: string;
  durationSeconds: number;
  inProgress?: boolean;
}

export type RoomBroadcastEvent =
  | {
      type: "TRACK_SELECTED";
      senderId: string;
      payload: TrackSelectedPayload;
    }
  | {
      type: "REQUEST_STATE";
      senderId: string;
    }
  | {
      type: "START_MATCH";
      senderId: string;
      payload: { startedAt: number };
    }
  | {
      type: "RESET_MATCH";
      senderId: string;
    }
  | {
      type: "PROGRESS_UPDATE";
      senderId: string;
      payload: {
        playerId: string;
        playerName: string;
        progressPercent: number;
        wpm: number;
        score: number;
      };
    }
  | {
      type: "PLAYER_JOINED";
      senderId: string;
      payload: { player: RoomPlayer };
    };

const PROGRESS_THROTTLE_MS = 150;

export class MultiplayerRoomManager {
  private roomCode: string;
  private localPlayer: RoomPlayer;
  private supabaseClient: SupabaseClient | null = null;
  private supabaseChannel: RealtimeChannel | null = null;
  private localBroadcast: BroadcastChannel | null = null;
  private isSubscribed = false;
  private onEventCallback: (event: RoomBroadcastEvent) => void;
  private onPlayersChangeCallback: (players: RoomPlayer[]) => void;
  private playersMap: Map<string, RoomPlayer> = new Map();
  private lastProgressSentAt = 0;
  private pendingProgressTimer: ReturnType<typeof setTimeout> | null = null;
  private queuedProgressPayload: {
    progressPercent: number;
    wpm: number;
    score: number;
  } | null = null;

  constructor(params: {
    roomCode: string;
    localPlayer: RoomPlayer;
    onEvent: (event: RoomBroadcastEvent) => void;
    onPlayersChange: (players: RoomPlayer[]) => void;
  }) {
    this.roomCode = params.roomCode.toUpperCase();
    this.localPlayer = params.localPlayer;
    this.onEventCallback = params.onEvent;
    this.onPlayersChangeCallback = params.onPlayersChange;
    this.playersMap.set(this.localPlayer.id, this.localPlayer);
  }

  public connect(): { mode: "supabase" | "local_broadcast" } {
    const supabase = getSupabaseClient();

    if (supabase) {
      this.supabaseClient = supabase;
      this.supabaseChannel = supabase.channel(`room:${this.roomCode}`, {
        config: {
          presence: { key: this.localPlayer.id },
          broadcast: { self: false },
        },
      });

      this.supabaseChannel
        .on("presence", { event: "sync" }, () => {
          if (!this.supabaseChannel) return;
          const presenceState = this.supabaseChannel.presenceState<RoomPlayer>();
          const activeIds = new Set<string>([this.localPlayer.id]);

          Object.values(presenceState).forEach((presences) => {
            presences.forEach((p) => {
              if (!p?.id) return;
              activeIds.add(p.id);
              const existing = this.playersMap.get(p.id);
              if (p.id === this.localPlayer.id) {
                this.playersMap.set(p.id, this.localPlayer);
              } else {
                this.playersMap.set(p.id, {
                  ...p,
                  name: p.name || existing?.name || "Player",
                  spotifyState: p.spotifyState ?? existing?.spotifyState ?? "none",
                  isReady: p.isReady ?? existing?.isReady ?? false,
                  progressPercent: existing?.progressPercent ?? p.progressPercent ?? 0,
                  wpm: existing?.wpm ?? p.wpm ?? 0,
                  score: existing?.score ?? p.score ?? 0,
                });
              }
            });
          });

          // Remove players who have disconnected / closed their tab
          Array.from(this.playersMap.keys()).forEach((playerId) => {
            if (!activeIds.has(playerId)) {
              this.playersMap.delete(playerId);
            }
          });

          this.emitPlayersList();
        })
        .on("broadcast", { event: "game_event" }, ({ payload }) => {
          const event = payload as RoomBroadcastEvent;
          if (!event || event.senderId === this.localPlayer.id) return;
          this.handleIncomingEvent(event);
        })
        .subscribe(async (status) => {
          if (status === "SUBSCRIBED" && this.supabaseChannel) {
            this.isSubscribed = true;
            await this.supabaseChannel.track(this.localPlayer);
            // Ask existing peers (host) for the currently selected song once connected
            this.broadcast({
              type: "REQUEST_STATE",
              senderId: this.localPlayer.id,
            });
          } else if (status === "CLOSED" || status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            this.isSubscribed = false;
          }
        });

      this.emitPlayersList();
      return { mode: "supabase" };
    }

    // Fallback: cross-tab BroadcastChannel ONLY when Supabase isn't configured (avoids duplicate events)
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      this.localBroadcast = new BroadcastChannel(`lyrquick_room_${this.roomCode}`);
      this.localBroadcast.onmessage = (msgEvent) => {
        const event = msgEvent.data as RoomBroadcastEvent;
        if (!event || event.senderId === this.localPlayer.id) return;
        this.handleIncomingEvent(event);
      };

      this.broadcast({
        type: "PLAYER_JOINED",
        senderId: this.localPlayer.id,
        payload: { player: this.localPlayer },
      });
      this.broadcast({
        type: "REQUEST_STATE",
        senderId: this.localPlayer.id,
      });
    }

    this.emitPlayersList();
    return { mode: "local_broadcast" };
  }

  private handleIncomingEvent(event: RoomBroadcastEvent) {
    if (event.type === "PLAYER_JOINED") {
      const incoming = event.payload.player;
      const existing = this.playersMap.get(incoming.id);
      const isNew = !existing;
      this.playersMap.set(incoming.id, {
        ...incoming,
        progressPercent: existing?.progressPercent ?? incoming.progressPercent ?? 0,
        wpm: existing?.wpm ?? incoming.wpm ?? 0,
        score: existing?.score ?? incoming.score ?? 0,
      });
      this.emitPlayersList();
      if (isNew || existing?.name !== incoming.name || existing?.spotifyState !== incoming.spotifyState || existing?.isReady !== incoming.isReady) {
        this.broadcast({
          type: "PLAYER_JOINED",
          senderId: this.localPlayer.id,
          payload: { player: this.localPlayer },
        });
      }
      return;
    }

    if (event.type === "PROGRESS_UPDATE") {
      const { playerId, playerName, progressPercent, wpm, score } = event.payload;
      const target = this.playersMap.get(playerId);
      if (target) {
        this.playersMap.set(playerId, {
          ...target,
          name: playerName || target.name,
          progressPercent,
          wpm,
          score,
        });
      } else {
        this.playersMap.set(playerId, {
          id: playerId,
          name: playerName || "Player",
          isHost: false,
          progressPercent,
          wpm,
          score,
          avatarColor: "#24558a",
        });
      }
      this.emitPlayersList();
      return;
    }

    this.onEventCallback(event);
  }

  public broadcast(event: RoomBroadcastEvent): void {
    if (this.supabaseChannel && this.isSubscribed) {
      this.supabaseChannel.send({
        type: "broadcast",
        event: "game_event",
        payload: event,
      });
    } else if (this.localBroadcast) {
      this.localBroadcast.postMessage(event);
    }
  }

  public updateLocalIdentity(
    patch: Partial<Pick<RoomPlayer, "name" | "spotifyState" | "isReady">>
  ): void {
    const nextName = patch.name !== undefined ? patch.name.trim() : this.localPlayer.name;
    const nextSpotifyState = patch.spotifyState ?? this.localPlayer.spotifyState;
    const nextIsReady = patch.isReady ?? this.localPlayer.isReady;
    if (
      (!nextName || nextName === this.localPlayer.name) &&
      nextSpotifyState === this.localPlayer.spotifyState &&
      nextIsReady === this.localPlayer.isReady
    ) {
      return;
    }

    this.localPlayer = {
      ...this.localPlayer,
      name: nextName || this.localPlayer.name,
      spotifyState: nextSpotifyState,
      isReady: nextIsReady,
    };
    this.playersMap.set(this.localPlayer.id, this.localPlayer);
    this.emitPlayersList();

    if (this.supabaseChannel && this.isSubscribed) {
      this.supabaseChannel.track(this.localPlayer);
    } else if (this.localBroadcast) {
      this.broadcast({
        type: "PLAYER_JOINED",
        senderId: this.localPlayer.id,
        payload: { player: this.localPlayer },
      });
    }
  }

  public updateLocalProgress(
    progressPercent: number,
    wpm: number,
    score: number,
    immediate: boolean = false
  ): void {
    this.localPlayer = {
      ...this.localPlayer,
      progressPercent,
      wpm,
      score,
    };
    this.playersMap.set(this.localPlayer.id, this.localPlayer);
    this.emitPlayersList();

    const sendNow = (p: { progressPercent: number; wpm: number; score: number }) => {
      this.lastProgressSentAt = Date.now();
      this.broadcast({
        type: "PROGRESS_UPDATE",
        senderId: this.localPlayer.id,
        payload: {
          playerId: this.localPlayer.id,
          playerName: this.localPlayer.name,
          progressPercent: p.progressPercent,
          wpm: p.wpm,
          score: p.score,
        },
      });
    };

    const payload = { progressPercent, wpm, score };
    const elapsed = Date.now() - this.lastProgressSentAt;

    if (immediate || elapsed >= PROGRESS_THROTTLE_MS) {
      if (this.pendingProgressTimer) {
        clearTimeout(this.pendingProgressTimer);
        this.pendingProgressTimer = null;
      }
      this.queuedProgressPayload = null;
      sendNow(payload);
      return;
    }

    this.queuedProgressPayload = payload;
    if (!this.pendingProgressTimer) {
      this.pendingProgressTimer = setTimeout(() => {
        this.pendingProgressTimer = null;
        if (this.queuedProgressPayload) {
          const queued = this.queuedProgressPayload;
          this.queuedProgressPayload = null;
          sendNow(queued);
        }
      }, PROGRESS_THROTTLE_MS - elapsed);
    }
  }

  public resetAllScoresAndProgress(): void {
    if (this.pendingProgressTimer) {
      clearTimeout(this.pendingProgressTimer);
      this.pendingProgressTimer = null;
    }
    this.queuedProgressPayload = null;

    this.localPlayer = {
      ...this.localPlayer,
      progressPercent: 0,
      wpm: 0,
      score: 0,
    };
    this.playersMap.forEach((player, id) => {
      this.playersMap.set(id, {
        ...player,
        progressPercent: 0,
        wpm: 0,
        score: 0,
      });
    });
    this.emitPlayersList();
  }

  private emitPlayersList(): void {
    this.onPlayersChangeCallback(Array.from(this.playersMap.values()));
  }

  public disconnect(): void {
    if (this.pendingProgressTimer) {
      clearTimeout(this.pendingProgressTimer);
      this.pendingProgressTimer = null;
    }
    this.queuedProgressPayload = null;
    this.isSubscribed = false;

    if (this.supabaseChannel) {
      if (this.supabaseClient) {
        this.supabaseClient.removeChannel(this.supabaseChannel);
      } else {
        this.supabaseChannel.unsubscribe();
      }
      this.supabaseChannel = null;
    }
    if (this.localBroadcast) {
      this.localBroadcast.close();
      this.localBroadcast = null;
    }
  }
}
