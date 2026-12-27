import { applyMove, createGameState } from "../../game-state.js";

const ROOM_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const ROOM_TTL_MS = 24 * 60 * 60 * 1000;

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
  };
}

function jsonResponse(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { ...corsHeaders(), "Content-Type": "application/json; charset=utf-8" },
  });
}

function cleanName(value, fallback) {
  return typeof value === "string" && value.trim() ? value.trim().slice(0, 24) : fallback;
}

function newRoomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return [...bytes].map((byte) => ROOM_CODE_CHARS[byte % ROOM_CODE_CHARS.length]).join("");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders() });

    if (url.pathname === "/api/rooms" && request.method === "POST") {
      let settings;
      try {
        settings = await request.json();
      } catch {
        return jsonResponse({ error: "Send valid JSON room settings." }, 400);
      }

      const payload = {
        players: {
          X: cleanName(settings?.players?.X, "Player X"),
          O: cleanName(settings?.players?.O, "Player O"),
        },
        markLimit: Number.isInteger(settings?.markLimit) ? Math.min(9, Math.max(3, settings.markLimit)) : 3,
        difficulty: settings?.difficulty === "hard" ? "hard" : "easy",
      };

      for (let attempt = 0; attempt < 4; attempt += 1) {
        const roomCode = newRoomCode();
        const stub = env.ROOMS.get(env.ROOMS.idFromName(roomCode));
        const response = await stub.fetch("https://room.internal/api/rooms/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (response.status !== 409) {
          const result = await response.json();
          return jsonResponse({ ...result, roomCode }, response.status);
        }
      }
      return jsonResponse({ error: "Could not reserve a room code. Try again." }, 503);
    }

    const match = url.pathname.match(/^\/api\/rooms\/([A-Z0-9]{6})\/(join|connect|leave)$/);
    if (match && ["join", "leave"].includes(match[2]) && request.method !== "POST") {
      return jsonResponse({ error: "Use POST for this room action." }, 405);
    }
    if (match && match[2] === "connect" && request.method !== "GET") {
      return jsonResponse({ error: "Use a WebSocket connection for this room." }, 426);
    }
    if (match && ["join", "connect", "leave"].includes(match[2])) {
      const stub = env.ROOMS.get(env.ROOMS.idFromName(match[1]));
      return stub.fetch(request);
    }
    return jsonResponse({ error: "Not found." }, 404);
  },
};

export class GameRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname.endsWith("/create")) return this.createRoom(request);
    if (request.method === "POST" && url.pathname.endsWith("/join")) return this.joinRoom(request);
    if (request.method === "POST" && url.pathname.endsWith("/leave")) return this.leaveRoom(request);
    if (request.method === "GET" && url.pathname.endsWith("/connect")) return this.connect(request);
    return jsonResponse({ error: "Not found." }, 404);
  }

  async createRoom(request) {
    if (await this.ctx.storage.get("room")) return jsonResponse({ error: "That room code is already in use." }, 409);
    let settings;
    try {
      settings = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid room settings." }, 400);
    }
    const gameState = createGameState({
      players: settings.players,
      markLimit: settings.markLimit,
      difficulty: settings.difficulty,
    });
    const room = {
      gameState,
      tokens: { X: crypto.randomUUID(), O: null },
      round: 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    await this.ctx.storage.put("room", room);
    await this.refreshExpiry();
    return jsonResponse({ symbol: "X", playerToken: room.tokens.X, state: gameState, round: room.round }, 201);
  }

  async joinRoom(request) {
    const room = await this.ctx.storage.get("room");
    if (!room) return jsonResponse({ error: "Room not found or expired." }, 404);
    if (room.tokens.O) return jsonResponse({ error: "That room already has two players." }, 409);
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid join request." }, 400);
    }
    room.tokens.O = crypto.randomUUID();
    room.gameState.players.O = cleanName(body?.playerName, "Player O");
    room.updatedAt = Date.now();
    await this.ctx.storage.put("room", room);
    await this.refreshExpiry();
    this.broadcast(room);
    return jsonResponse({ symbol: "O", playerToken: room.tokens.O, state: room.gameState, round: room.round }, 200);
  }

  async leaveRoom(request) {
    const room = await this.ctx.storage.get("room");
    if (!room) return jsonResponse({ ok: true }, 200);
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "Invalid leave request." }, 400);
    }
    const symbol = body?.symbol;
    if ((symbol !== "X" && symbol !== "O") || room.tokens[symbol] !== body?.playerToken) {
      return jsonResponse({ error: "That room session is not valid." }, 403);
    }
    if (symbol === "X") {
      const sockets = this.ctx.getWebSockets();
      for (const socket of sockets) {
        try { socket.send(JSON.stringify({ type: "room-closed" })); } catch { /* Socket may already be closed. */ }
      }
      await this.ctx.storage.deleteAll();
      for (const socket of sockets) {
        try { socket.close(4001, "Room closed by host."); } catch { /* Socket may already be closed. */ }
      }
      return jsonResponse({ ok: true, closed: true });
    }
    room.tokens.O = null;
    for (const socket of this.ctx.getWebSockets("O")) {
      try { socket.close(4003, "Player O left the room."); } catch { /* Socket may already be closed. */ }
    }
    room.updatedAt = Date.now();
    await this.ctx.storage.put("room", room);
    await this.refreshExpiry();
    this.broadcast(room);
    return jsonResponse({ ok: true, closed: false });
  }

  async connect(request) {
    const room = await this.ctx.storage.get("room");
    if (!room) return jsonResponse({ error: "Room not found or expired." }, 404);
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
      return jsonResponse({ error: "A WebSocket connection is required." }, 426);
    }
    const token = new URL(request.url).searchParams.get("token");
    const symbol = token === room.tokens.X ? "X" : token && token === room.tokens.O ? "O" : null;
    if (!symbol) return jsonResponse({ error: "Room token is invalid." }, 403);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server, [symbol]);
    server.serializeAttachment({ symbol });
    server.send(JSON.stringify({ type: "state", state: room.gameState }));
    this.broadcastPresence(room);
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(socket, rawMessage) {
    if (typeof rawMessage !== "string" || rawMessage.length > 2048) {
      socket.send(JSON.stringify({ type: "error", message: "Invalid room message." }));
      return;
    }
    let message;
    try {
      message = JSON.parse(rawMessage);
    } catch {
      socket.send(JSON.stringify({ type: "error", message: "Invalid room message." }));
      return;
    }
    if (message?.type !== "move" && message?.type !== "new-round" && message?.type !== "rename") {
      socket.send(JSON.stringify({ type: "error", message: "Unsupported room action." }));
      return;
    }
    const attachment = socket.deserializeAttachment();
    const room = await this.ctx.storage.get("room");
    if (!room || !attachment || room.tokens[attachment.symbol] === null) {
      socket.send(JSON.stringify({ type: "error", message: "Room session expired." }));
      return;
    }
    if (message.type === "rename") {
      const name = cleanName(message.name, room.gameState.players[attachment.symbol]);
      room.gameState.players[attachment.symbol] = name;
      room.gameState.moves = room.gameState.moves.map((move) => move.symbol === attachment.symbol ? { ...move, player: name } : move);
      room.updatedAt = Date.now();
      await this.ctx.storage.put("room", room);
      await this.refreshExpiry();
      this.broadcast(room);
      return;
    }
    if (message.type === "new-round") {
      const markLimit = Number.isInteger(message.markLimit) ? Math.min(9, Math.max(3, message.markLimit)) : room.gameState.markLimit;
      const difficulty = message.difficulty === "hard" ? "hard" : "easy";
      room.gameState = createGameState({ players: room.gameState.players, markLimit, difficulty });
      room.round = (room.round ?? 1) + 1;
      room.updatedAt = Date.now();
      await this.ctx.storage.put("room", room);
      await this.refreshExpiry();
      this.broadcast(room);
      return;
    }
    if (message.expectedRevision !== room.gameState.revision) {
      socket.send(JSON.stringify({ type: "error", message: "The board changed. It has been refreshed." }));
      socket.send(JSON.stringify({ type: "state", state: room.gameState }));
      return;
    }
    try {
      room.gameState = applyMove(room.gameState, message.cellIndex, attachment.symbol);
    } catch (error) {
      socket.send(JSON.stringify({ type: "error", message: error.message }));
      return;
    }
    room.updatedAt = Date.now();
    await this.ctx.storage.put("room", room);
    await this.refreshExpiry();
    this.broadcast(room);
  }

  async webSocketClose() {
    const room = await this.ctx.storage.get("room");
    if (room) this.broadcastPresence(room);
  }

  async refreshExpiry() {
    await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL_MS);
  }

  broadcast(room) {
    const stateMessage = JSON.stringify({ type: "state", state: room.gameState, round: room.round ?? 1 });
    for (const socket of this.ctx.getWebSockets()) {
      try { socket.send(stateMessage); } catch { /* disconnected sockets are removed by Cloudflare */ }
    }
    this.broadcastPresence(room);
  }

  broadcastPresence(room) {
    const presence = JSON.stringify({
      type: "presence",
      joined: Boolean(room.tokens.O),
      connected: {
        X: this.ctx.getWebSockets("X").length > 0,
        O: this.ctx.getWebSockets("O").length > 0,
      },
    });
    for (const socket of this.ctx.getWebSockets()) {
      try { socket.send(presence); } catch { /* disconnected sockets are removed by Cloudflare */ }
    }
  }

  async alarm() {
    for (const socket of this.ctx.getWebSockets()) socket.close(4002, "Room expired.");
    await this.ctx.storage.deleteAll();
  }
}
