import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { MultiplayerRoomManager, type RoomBroadcastEvent, type RoomPlayer } from "../multiplayer/roomManager";

// Mock getSupabaseClient to test both Supabase Realtime lifecycle and fallback behavior
const mockState = vi.hoisted(() => {
  const listeners: Record<string, ((payload?: any) => void)[]> = {};
  let subscribeCb: ((status: string) => void) | null = null;
  let presenceData: Record<string, RoomPlayer[]> = {};

  const channel = {
    on: vi.fn((_type: string, filter: any, cb: (payload?: any) => void) => {
      const key = `${_type}:${filter?.event || ""}`;
      listeners[key] = listeners[key] || [];
      listeners[key].push(cb);
      return channel;
    }),
    subscribe: vi.fn((cb: (status: string) => void) => {
      subscribeCb = cb;
      return channel;
    }),
    track: vi.fn(async () => {}),
    send: vi.fn(() => {}),
    unsubscribe: vi.fn(() => {}),
    presenceState: vi.fn(() => presenceData),
  };

  const client = {
    channel: vi.fn(() => channel),
    removeChannel: vi.fn(),
  };

  return {
    listeners,
    channel,
    client,
    emitStatus: (status: string) => subscribeCb?.(status),
    emitPresence: (next: Record<string, RoomPlayer[]>) => {
      presenceData = next;
      (listeners["presence:sync"] || []).forEach((fn) => fn());
    },
    emitBroadcast: (event: RoomBroadcastEvent) => {
      (listeners["broadcast:game_event"] || []).forEach((fn) => fn({ payload: event }));
    },
    reset: () => {
      Object.keys(listeners).forEach((k) => delete listeners[k]);
      subscribeCb = null;
      presenceData = {};
      vi.clearAllMocks();
    },
  };
});

vi.mock("../supabase/client", () => ({
  getSupabaseClient: () => mockState.client,
}));

describe("MultiplayerRoomManager (Supabase Realtime)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockState.reset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("waits until SUBSCRIBED before sending REQUEST_STATE, prunes disconnected peers, and calls removeChannel on disconnect", async () => {
    let latestPlayers: RoomPlayer[] = [];
    const receivedEvents: RoomBroadcastEvent[] = [];

    const manager = new MultiplayerRoomManager({
      roomCode: "TEST99",
      localPlayer: {
        id: "host-1",
        name: "Alice",
        isHost: true,
        progressPercent: 0,
        wpm: 0,
        score: 0,
        avatarColor: "#c83e2b",
      },
      onPlayersChange: (players) => {
        latestPlayers = players;
      },
      onEvent: (event) => {
        receivedEvents.push(event);
      },
    });

    const { mode } = manager.connect();
    expect(mode).toBe("supabase");

    // Must NOT send before SUBSCRIBED
    expect(mockState.channel.send).not.toHaveBeenCalled();

    // Once SUBSCRIBED, tracks presence and sends REQUEST_STATE
    mockState.emitStatus("SUBSCRIBED");
    await Promise.resolve();
    expect(mockState.channel.track).toHaveBeenCalledTimes(1);
    expect(mockState.channel.send).toHaveBeenCalledWith(
      expect.objectContaining({
        event: "game_event",
        payload: expect.objectContaining({ type: "REQUEST_STATE", senderId: "host-1" }),
      })
    );

    // Peer joins via presence
    const bob: RoomPlayer = {
      id: "guest-2",
      name: "Bob",
      isHost: false,
      progressPercent: 0,
      wpm: 0,
      score: 0,
      avatarColor: "#24558a",
    };
    mockState.emitPresence({
      "host-1": [latestPlayers[0]],
      "guest-2": [bob],
    });
    expect(latestPlayers.map((p) => p.id)).toEqual(["host-1", "guest-2"]);

    // Peer disconnects -> pruned from playersMap
    mockState.emitPresence({
      "host-1": [latestPlayers[0]],
    });
    expect(latestPlayers.map((p) => p.id)).toEqual(["host-1"]);

    // Clean disconnect uses removeChannel
    manager.disconnect();
    expect(mockState.client.removeChannel).toHaveBeenCalledWith(mockState.channel);
  });

  it("propagates spotifyState and isReady via updateLocalIdentity", async () => {
    let latestPlayers: RoomPlayer[] = [];
    const manager = new MultiplayerRoomManager({
      roomCode: "READY1",
      localPlayer: {
        id: "guest-1",
        name: "Sam",
        isHost: false,
        isReady: false,
        spotifyState: "none",
        progressPercent: 0,
        wpm: 0,
        score: 0,
        avatarColor: "#24558a",
      },
      onPlayersChange: (players) => {
        latestPlayers = players;
      },
      onEvent: () => {},
    });

    manager.connect();
    mockState.emitStatus("SUBSCRIBED");
    await Promise.resolve();
    mockState.channel.track.mockClear();

    manager.updateLocalIdentity({ spotifyState: "ready", isReady: true });
    expect(latestPlayers[0].spotifyState).toBe("ready");
    expect(latestPlayers[0].isReady).toBe(true);
    expect(mockState.channel.track).toHaveBeenCalledWith(
      expect.objectContaining({ spotifyState: "ready", isReady: true })
    );

    manager.disconnect();
  });

  it("throttles rapid PROGRESS_UPDATE broadcasts while keeping immediate updates instantaneous", () => {
    const manager = new MultiplayerRoomManager({
      roomCode: "THROTTLE",
      localPlayer: {
        id: "p1",
        name: "Alice",
        isHost: true,
        progressPercent: 0,
        wpm: 0,
        score: 0,
        avatarColor: "#c83e2b",
      },
      onPlayersChange: () => {},
      onEvent: () => {},
    });

    manager.connect();
    mockState.emitStatus("SUBSCRIBED");
    mockState.channel.send.mockClear();

    // 4 rapid keystrokes within 0ms
    manager.updateLocalProgress(10, 40, 0);
    manager.updateLocalProgress(15, 45, 0);
    manager.updateLocalProgress(20, 50, 0);
    manager.updateLocalProgress(25, 55, 0);

    // Only the first sends immediately; remaining are coalesced
    expect(mockState.channel.send).toHaveBeenCalledTimes(1);

    // After throttle window, trailing update fires with latest values (25%, 55 wpm)
    vi.advanceTimersByTime(160);
    expect(mockState.channel.send).toHaveBeenCalledTimes(2);
    expect(mockState.channel.send).toHaveBeenLastCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({
          type: "PROGRESS_UPDATE",
          payload: expect.objectContaining({ progressPercent: 25, wpm: 55 }),
        }),
      })
    );

    // immediate=true bypasses throttle (used on line completion)
    manager.updateLocalProgress(30, 60, 350, true);
    expect(mockState.channel.send).toHaveBeenCalledTimes(3);

    manager.disconnect();
  });
});
