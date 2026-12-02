'use strict';

const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const { Server } = require('socket.io');

const {
  BLACK,
  WHITE,
  BLUE,
  FOG_STONE,
  BARRIER_TURNS,
  WALL_TURNS,
  SANCTUARY_TURNS,
  BOMB_FUSE_TURNS,
  BOMB_OVERCLOCK_FUSE_TURNS,
  FAKE_STONE_TURNS,
  LANDMINE_TURNS,
  DOMAIN_ZONE_TURNS,
  CALAMITY_DOOM_TURNS,
  TELEKINESIS_IMMUNITY_TURNS,
  REVERSE_BONUS_SEC,
  REVERSE_PENALTY_SEC,
  REVERSE_BONUS_ROUNDS,
  SHIELD_STONE_TURNS,
  LASER_BURN_TURNS,
  EMBER_TURNS,
  TURN_TIME_LIMIT_SEC,
  OVERCLOCK_CHARGE_TURNS,
  OPEN_FISSURE_TURNS,
  MIMIC_TIME_PENALTY_SEC,
  LAST_STAND_IMMUNITY_TURNS,
  LAST_STAND_TIME_LIMIT_SEC,
  ASSASSINATE_SEAL_TURNS,
  CROWN_GAMBIT_TURNS,
  ITEM_META,
  LASER_AXES,
  PLAYER_META,
  MAP_SELECT_IDS,
  resolveMapId,
  PASSIVE_TRAIT_META,
  drawRandomTraits,
  formatCoord,
  OmokGame,
  chooseAIMove,
  chooseAIItemAction,
  chooseAIBonusPlacement,
  chooseAIHeldItemSlot,
  shouldAIActivateHeldItem
} = require('./public/engine.js');
const {
  recordMatchRecord,
  recordMatchBatch,
  getBalanceSummary
} = require('./stats_store.js');
const {
  containsProfanity,
  sanitizeChatText,
  isReservedNickname,
  sanitizeNickname
} = require('./profanity_filter.js');

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';
const TRUST_PROXY = process.env.TRUST_PROXY === 'true' || process.env.TRUST_PROXY === '1';
const ALLOWED_ORIGINS = String(process.env.ALLOWED_ORIGINS || '')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const ALLOWED_ORIGIN_SET = new Set(ALLOWED_ORIGINS);
const PLAYER_COLORS = [BLACK, WHITE, BLUE];
const AI_DELAY_MS = 650;
const TURN_TIME_LIMIT_MS = Math.max(500, Number(process.env.TURN_TIME_LIMIT_MS) || (TURN_TIME_LIMIT_SEC * 1000));
const CONSECUTIVE_TIMEOUT_AI_LIMIT = 2;

const MAX_TOTAL_ROOMS = Number(process.env.MAX_TOTAL_ROOMS) || 250;
const MAX_WAITING_PUBLIC_ROOMS = Number(process.env.MAX_WAITING_PUBLIC_ROOMS) || 20;
const MAX_WAITING_PUBLIC_ROOMS_PER_IP = Number(process.env.MAX_WAITING_PUBLIC_ROOMS_PER_IP) || 2;
const ROOM_CREATE_COOLDOWN_MS = Number(process.env.ROOM_CREATE_COOLDOWN_MS) || 5000;
const WAITING_ROOM_IDLE_TTL_MS = Number(process.env.WAITING_ROOM_IDLE_TTL_MS) || (10 * 60 * 1000);
const FINISHED_ROOM_IDLE_TTL_MS = Number(process.env.FINISHED_ROOM_IDLE_TTL_MS) || (15 * 60 * 1000);
const IP_CREATE_CLEANUP_INTERVAL_MS = Number(process.env.IP_CREATE_CLEANUP_INTERVAL_MS) || (5 * 60 * 1000);

const SOCKET_RATE_LIMITS = {
  lobby: { windowMs: 1000, max: 4 },
  room_ctrl: { windowMs: 1000, max: 5 },
  gameplay: { windowMs: 1000, max: 10 },
  chat: { windowMs: 1000, max: 2 }
};
const DEBUG_EVENT_PATTERN = /^(debug|master|cheat|admin)_|activate_debug_item|set_debug_trait/i;

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', TRUST_PROXY ? 1 : false);
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});
app.use(express.json({ limit: '128kb' }));
app.use('/api/match-stats', (req, res, next) => {
  const rawOrigin = typeof req.headers.origin === 'string' ? req.headers.origin.trim().replace(/\/+$/, '') : '';
  const isAllowedOrigin = Boolean(rawOrigin && ALLOWED_ORIGIN_SET.has(rawOrigin));
  if (isAllowedOrigin) {
    res.setHeader('Access-Control-Allow-Origin', rawOrigin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  }
  if (req.method === 'OPTIONS') {
    if (rawOrigin && !isAllowedOrigin) {
      res.sendStatus(403);
      return;
    }
    res.sendStatus(204);
    return;
  }
  next();
});

app.get('/api/match-stats', (_req, res) => {
  try {
    const summary = getBalanceSummary();
    const { recentMatches: _omitRecentMatches, ...publicSummary } = summary || {};
    res.json({ ok: true, summary: publicSummary });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err && err.message ? err.message : err) });
  }
});

app.post('/api/match-stats', (req, res) => {
  if (IS_PRODUCTION) {
    res.status(403).json({
      ok: false,
      reason: 'stats_post_disabled_in_prod',
      error: '프로덕션 환경에서는 외부 통계 등록이 비활성화되어 있습니다.'
    });
    return;
  }
  try {
    const body = req.body || {};
    if (Array.isArray(body.records)) {
      const out = recordMatchBatch(body.records);
      res.json(out);
      return;
    }
    const out = recordMatchRecord(body.record || body);
    res.status(out.ok ? 200 : 400).json(out);
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err && err.message ? err.message : err) });
  }
});

app.get('/api/config', (_req, res) => {
  res.json({
    ok: true,
    isProduction: IS_PRODUCTION
  });
});

app.get('/api/rooms', (_req, res) => {
  res.json({
    ok: true,
    rooms: getPublicRoomList(),
    waitingPublicCount: getWaitingPublicRoomCount(),
    maxWaitingPublicRooms: MAX_WAITING_PUBLIC_ROOMS
  });
});

app.get('/health', (_req, res) => {
  res.status(200).json({
    ok: true,
    uptimeSec: Math.floor(process.uptime()),
    activeRooms: rooms.size,
    connectedSockets: io && io.engine ? io.engine.clientsCount : 0
  });
});

app.use(express.static(path.join(__dirname, 'public'), { dotfiles: 'ignore' }));

const server = http.createServer(app);
const ioOptions = {
  maxHttpBufferSize: 16 * 1024,
  pingTimeout: 20000,
  pingInterval: 25000
};
if (ALLOWED_ORIGINS.length > 0) {
  ioOptions.cors = {
    origin: ALLOWED_ORIGINS,
    methods: ['GET', 'POST']
  };
}
const io = new Server(server, ioOptions);

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 5;
const rooms = new Map();
const socketToRoom = new Map();
const ipLastCreateAt = new Map();
const socketRateBuckets = new Map();

function sweepExpiredIpCreateEntries(now = Date.now()) {
  const expireAfter = ROOM_CREATE_COOLDOWN_MS * 2;
  for (const [ip, ts] of ipLastCreateAt.entries()) {
    if (!Number.isFinite(ts) || now - ts > expireAfter) {
      ipLastCreateAt.delete(ip);
    }
  }
}

const ipCreateCleanupTimer = setInterval(() => {
  sweepExpiredIpCreateEntries();
}, IP_CREATE_CLEANUP_INTERVAL_MS);
if (typeof ipCreateCleanupTimer.unref === 'function') {
  ipCreateCleanupTimer.unref();
}

function getEventRateCategory(eventName) {
  if (['list_rooms', 'create_room', 'join_room', 'joinPublicRoom', 'quick_join', 'join_game', 'leave_room'].includes(eventName)) {
    return 'lobby';
  }
  if (['start_online_game', 'restart_online_game', 'set_online_difficulty', 'set_online_map', 'set_online_trait_mode', 'reset_online_scores'].includes(eventName)) {
    return 'room_ctrl';
  }
  if (eventName === 'chat_message') {
    return 'chat';
  }
  return 'gameplay';
}

function checkSocketRateLimit(socket, eventName) {
  const category = getEventRateCategory(eventName);
  const rule = SOCKET_RATE_LIMITS[category] || SOCKET_RATE_LIMITS.gameplay;
  const now = Date.now();
  let bucketState = socketRateBuckets.get(socket.id);
  if (!bucketState) {
    bucketState = { buckets: new Map(), lastErrAt: 0 };
    socketRateBuckets.set(socket.id, bucketState);
  }
  const stamps = bucketState.buckets.get(category) || [];
  const cutoff = now - rule.windowMs;
  const recent = stamps.filter((ts) => ts > cutoff);
  if (recent.length >= rule.max) {
    bucketState.buckets.set(category, recent);
    if (now - bucketState.lastErrAt >= 1000) {
      bucketState.lastErrAt = now;
      socket.emit('action_error', {
        reason: 'rate_limited',
        message: '요청이 너무 빠릅니다. 잠시 후 다시 시도해 주세요.'
      });
    }
    return false;
  }
  recent.push(now);
  bucketState.buckets.set(category, recent);
  return true;
}

function getClientIp(socket) {
  if (!socket || !socket.handshake) return 'unknown';
  if (TRUST_PROXY) {
    const headers = socket.handshake.headers || {};
    const xff = headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      const parts = xff.split(',').map((s) => s.trim()).filter(Boolean);
      if (parts.length > 0) {
        return parts[parts.length - 1];
      }
    }
    if (Array.isArray(xff) && xff.length > 0) {
      const joined = xff.join(',');
      const parts = joined.split(',').map((s) => s.trim()).filter(Boolean);
      if (parts.length > 0) {
        return parts[parts.length - 1];
      }
    }
    const xRealIp = headers['x-real-ip'];
    if (typeof xRealIp === 'string' && xRealIp.trim()) {
      return xRealIp.trim();
    }
  }
  return String(socket.handshake.address || 'unknown').trim() || 'unknown';
}

function getWaitingPublicRoomCount() {
  let count = 0;
  for (const r of rooms.values()) {
    if (r && r.isPublic && r.phase === 'waiting') {
      count++;
    }
  }
  return count;
}

function getWaitingPublicRoomCountByIp(clientIp) {
  if (!clientIp || clientIp === 'unknown') return 0;
  let count = 0;
  for (const r of rooms.values()) {
    if (r && r.isPublic && r.phase === 'waiting' && r.creatorIp === clientIp) {
      count++;
    }
  }
  return count;
}

function validateRoomCreation(socket, isPublic) {
  if (rooms.size >= MAX_TOTAL_ROOMS) {
    return {
      ok: false,
      reason: 'max_total_rooms',
      message: `현재 서버의 최대 대국방 수(${MAX_TOTAL_ROOMS}개)에 도달했습니다. 잠시 후 다시 시도해 주세요.`
    };
  }

  if (isPublic && getWaitingPublicRoomCount() >= MAX_WAITING_PUBLIC_ROOMS) {
    return {
      ok: false,
      reason: 'max_waiting_public_rooms',
      message: `대기 중인 공개방이 가득 찼습니다(${MAX_WAITING_PUBLIC_ROOMS}/${MAX_WAITING_PUBLIC_ROOMS}). 목록에서 빈방에 입장하거나 빠른 참가, 또는 비공개 방을 이용해 주세요.`
    };
  }

  const clientIp = getClientIp(socket);
  const now = Date.now();
  const lastCreate = ipLastCreateAt.get(clientIp) || 0;
  if (now - lastCreate < ROOM_CREATE_COOLDOWN_MS) {
    return {
      ok: false,
      reason: 'create_cooldown',
      message: '방 생성 요청이 너무 빠릅니다. 5초 후 다시 시도해 주세요.'
    };
  }

  if (isPublic && getWaitingPublicRoomCountByIp(clientIp) >= MAX_WAITING_PUBLIC_ROOMS_PER_IP) {
    return {
      ok: false,
      reason: 'ip_waiting_limit',
      message: `동일 IP에서 생성 가능한 대기 공개방 수(${MAX_WAITING_PUBLIC_ROOMS_PER_IP}개)를 초과했습니다. 기존 방을 이용해 주세요.`
    };
  }

  return { ok: true, clientIp };
}

function clearWaitingIdleTimer(room) {
  if (!room) return;
  if (room.waitingIdleTimer !== null && room.waitingIdleTimer !== undefined) {
    clearTimeout(room.waitingIdleTimer);
    room.waitingIdleTimer = null;
  }
}

function clearFinishedIdleTimer(room) {
  if (!room) return;
  if (room.finishedIdleTimer !== null && room.finishedIdleTimer !== undefined) {
    clearTimeout(room.finishedIdleTimer);
    room.finishedIdleTimer = null;
  }
}

function expireIdleWaitingRoom(room) {
  if (!room || !rooms.has(room.code) || room.phase !== 'waiting') return;
  clearWaitingIdleTimer(room);
  clearFinishedIdleTimer(room);
  clearAITimer(room);
  clearTurnTimer(room);
  clearCardDrawTimers(room);

  const memberSocketIds = [];
  for (let i = 0; i < PLAYER_COLORS.length; i++) {
    const slot = room.slots[PLAYER_COLORS[i]];
    if (slot && !slot.isAI && slot.socketId) {
      memberSocketIds.push(slot.socketId);
    }
  }
  for (const sid of room.spectators.keys()) {
    memberSocketIds.push(sid);
  }

  const expirePayload = {
    roomCode: room.code,
    reason: 'waiting_idle_timeout',
    message: '대기 상태로 10분 이상 게임이 시작되지 않아 방이 자동 정리되었습니다.'
  };

  for (let i = 0; i < memberSocketIds.length; i++) {
    const sid = memberSocketIds[i];
    socketToRoom.delete(sid);
    const sock = io.sockets && io.sockets.sockets ? io.sockets.sockets.get(sid) : null;
    if (sock) {
      sock.leave(room.code);
      sock.emit('room_expired', expirePayload);
    } else {
      io.to(sid).emit('room_expired', expirePayload);
    }
  }

  rooms.delete(room.code);
  broadcastPublicRooms();
}

function expireIdleFinishedRoom(room) {
  if (!room || !rooms.has(room.code) || room.phase !== 'finished') return;
  clearFinishedIdleTimer(room);
  clearWaitingIdleTimer(room);
  clearAITimer(room);
  clearTurnTimer(room);
  clearCardDrawTimers(room);

  const memberSocketIds = [];
  for (let i = 0; i < PLAYER_COLORS.length; i++) {
    const slot = room.slots[PLAYER_COLORS[i]];
    if (slot && !slot.isAI && slot.socketId) {
      memberSocketIds.push(slot.socketId);
    }
  }
  for (const sid of room.spectators.keys()) {
    memberSocketIds.push(sid);
  }

  const expirePayload = {
    roomCode: room.code,
    reason: 'finished_idle_timeout',
    message: '대국 종료 후 15분 이상 재대국이 진행되지 않아 방이 자동 정리되었습니다.'
  };

  for (let i = 0; i < memberSocketIds.length; i++) {
    const sid = memberSocketIds[i];
    socketToRoom.delete(sid);
    const sock = io.sockets && io.sockets.sockets ? io.sockets.sockets.get(sid) : null;
    if (sock) {
      sock.leave(room.code);
      sock.emit('room_expired', expirePayload);
    } else {
      io.to(sid).emit('room_expired', expirePayload);
    }
  }

  rooms.delete(room.code);
  broadcastPublicRooms();
}

function scheduleWaitingIdleTimer(room) {
  if (!room || !rooms.has(room.code)) return;
  clearWaitingIdleTimer(room);
  if (room.phase !== 'waiting') return;
  room.waitingIdleTimer = setTimeout(() => {
    room.waitingIdleTimer = null;
    expireIdleWaitingRoom(room);
  }, WAITING_ROOM_IDLE_TTL_MS);
  if (typeof room.waitingIdleTimer.unref === 'function') {
    room.waitingIdleTimer.unref();
  }
}

function scheduleFinishedIdleTimer(room) {
  if (!room || !rooms.has(room.code)) return;
  clearFinishedIdleTimer(room);
  if (room.phase !== 'finished') return;
  room.finishedIdleTimer = setTimeout(() => {
    room.finishedIdleTimer = null;
    expireIdleFinishedRoom(room);
  }, FINISHED_ROOM_IDLE_TTL_MS);
  if (typeof room.finishedIdleTimer.unref === 'function') {
    room.finishedIdleTimer.unref();
  }
}

function normalizeRoomCode(raw) {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, ROOM_CODE_LENGTH);
}

function generateRoomCode() {
  for (let attempt = 0; attempt < 200; attempt++) {
    let code = '';
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      code += ROOM_CODE_ALPHABET[crypto.randomInt(0, ROOM_CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) {
      return code;
    }
  }
  let fallback = '';
  do {
    fallback = String(crypto.randomInt(10000, 100000));
  } while (rooms.has(fallback));
  return fallback;
}

function generatePublicId() {
  for (let attempt = 0; attempt < 200; attempt++) {
    const pid = `pub_${crypto.randomBytes(4).toString('hex')}`;
    let dup = false;
    for (const r of rooms.values()) {
      if (r && r.publicId === pid) {
        dup = true;
        break;
      }
    }
    if (!dup) return pid;
  }
  return `pub_${Date.now().toString(36)}`;
}

function createRoom(options = {}) {
  let code = normalizeRoomCode(options.code);
  if (!code || code.length !== ROOM_CODE_LENGTH || rooms.has(code)) {
    code = generateRoomCode();
  }
  const difficulty = ['easy', 'medium', 'hard'].includes(options.difficulty) ? options.difficulty : 'medium';
  const mapOption = MAP_SELECT_IDS.includes(options.mapOption) ? options.mapOption : 'random';
  const traitsEnabled = options.traitsEnabled !== undefined ? Boolean(options.traitsEnabled) : true;
  const isPublic = options.isPublic !== undefined ? Boolean(options.isPublic) : true;
  const publicId = isPublic ? generatePublicId() : null;

  const newRoom = {
    code,
    publicId,
    isPublic,
    creatorIp: options.creatorIp || '',
    createdAt: Date.now(),
    phase: 'waiting', // 'waiting' | 'card_draw' | 'playing' | 'finished'
    hostSocketId: null,
    slots: {
      [BLACK]: null,
      [WHITE]: null,
      [BLUE]: null
    },
    spectators: new Map(),
    scores: {
      [BLACK]: 0,
      [WHITE]: 0,
      [BLUE]: 0
    },
    consecutiveTimeouts: {
      [BLACK]: 0,
      [WHITE]: 0,
      [BLUE]: 0
    },
    difficulty,
    mapOption,
    activeMapId: 'none',
    traitsEnabled,
    eventSeq: 0,
    lastEvent: null,
    chatHistory: [],
    nextChatId: 1,
    aiTimer: null,
    turnTimer: null,
    turnDeadline: null,
    turnStartedAt: null,
    turnDurationMs: TURN_TIME_LIMIT_MS,
    waitingIdleTimer: null,
    finishedIdleTimer: null,
    cardDraw: null,
    cardDrawAiTimer: null,
    cardDrawDeadlineTimer: null,
    cardDrawRevealTimer: null,
    game: new OmokGame({ playerCount: 3, balanceRules: true, mapOption })
  };

  rooms.set(code, newRoom);
  scheduleWaitingIdleTimer(newRoom);
  return newRoom;
}

function getSocketRoom(socketId) {
  const code = socketToRoom.get(socketId);
  if (!code) return null;
  return rooms.get(code) || null;
}

function getPublicRoomList() {
  const waitingRooms = [];
  for (const r of rooms.values()) {
    if (!r || !r.isPublic || r.phase !== 'waiting') continue;
    waitingRooms.push(r);
  }
  waitingRooms.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  return waitingRooms.map((r) => {
    const hostSid = getHostSocketId(r);
    let hostNickname = '';
    for (let i = 0; i < PLAYER_COLORS.length; i++) {
      const slot = r.slots[PLAYER_COLORS[i]];
      if (slot && !slot.isAI && (slot.socketId === hostSid || !hostNickname)) {
        hostNickname = slot.nickname;
        if (slot.socketId === hostSid) break;
      }
    }
    const safeHostName = sanitizeNickname(hostNickname || '플레이어').nickname;
    return {
      publicId: r.publicId,
      title: sanitizeChatText(`${safeHostName || '플레이어'}의 방`),
      mapType: r.mapOption || 'random',
      playerCount: getHumanPlayerCount(r),
      maxPlayers: 3
    };
  });
}

function broadcastPublicRooms() {
  io.emit('rooms_update', {
    rooms: getPublicRoomList(),
    waitingPublicCount: getWaitingPublicRoomCount(),
    maxWaitingPublicRooms: MAX_WAITING_PUBLIC_ROOMS
  });
}

function clearCardDrawTimers(room) {
  if (!room) return;
  if (room.cardDrawAiTimer !== null) {
    clearTimeout(room.cardDrawAiTimer);
    room.cardDrawAiTimer = null;
  }
  if (room.cardDrawDeadlineTimer !== null) {
    clearTimeout(room.cardDrawDeadlineTimer);
    room.cardDrawDeadlineTimer = null;
  }
  if (room.cardDrawRevealTimer !== null) {
    clearTimeout(room.cardDrawRevealTimer);
    room.cardDrawRevealTimer = null;
  }
}

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function clearAITimer(room) {
  if (!room) return;
  if (room.aiTimer !== null) {
    clearTimeout(room.aiTimer);
    room.aiTimer = null;
  }
}

function clearTurnTimer(room) {
  if (!room) return;
  if (room.turnTimer !== null) {
    clearTimeout(room.turnTimer);
    room.turnTimer = null;
  }
  room.turnDeadline = null;
  room.turnStartedAt = null;
  room.turnDurationMs = TURN_TIME_LIMIT_MS;
}

function getEffectiveTurnDurationMs(room, activePlayer) {
  if (process.env.TURN_TIME_LIMIT_MS) return TURN_TIME_LIMIT_MS;
  const sec = room.game && room.game.getTurnTimeLimitSec
    ? room.game.getTurnTimeLimitSec(activePlayer)
    : TURN_TIME_LIMIT_SEC;
  return Math.max(500, sec * 1000);
}

function getActiveActionPlayer(room) {
  if (room.game.pendingBonusPlacements) return room.game.pendingBonusPlacements.player;
  if (room.game.pendingItem) return room.game.pendingItem.player;
  return room.game.currentPlayer;
}

function scheduleTurnTimerIfNeeded(room, preserveIfActive = false) {
  if (!room || !rooms.has(room.code)) return;
  if (room.phase !== 'playing' || room.game.gameOver || getHumanPlayerCount(room) === 0) {
    clearTurnTimer(room);
    return;
  }
  const activePlayer = getActiveActionPlayer(room);
  const activeSlot = room.slots[activePlayer];
  if (!activeSlot || activeSlot.isAI) {
    clearTurnTimer(room);
    return;
  }
  const targetDurationMs = getEffectiveTurnDurationMs(room, activePlayer);
  if (preserveIfActive && room.turnDeadline && room.turnDeadline > Date.now() && room.turnTimer !== null) {
    if (targetDurationMs > room.turnDurationMs) {
      const bonusMs = targetDurationMs - room.turnDurationMs;
      const newDeadline = room.turnDeadline + bonusMs;
      clearTimeout(room.turnTimer);
      room.turnDurationMs = targetDurationMs;
      room.turnDeadline = newDeadline;
      const captured = newDeadline;
      room.turnTimer = setTimeout(() => {
        if (rooms.has(room.code) && room.turnDeadline === captured) {
          executeServerTimeoutMove(room, activePlayer);
        }
      }, Math.max(50, newDeadline - Date.now()));
    }
    return;
  }
  clearTurnTimer(room);
  room.turnStartedAt = Date.now();
  room.turnDurationMs = targetDurationMs;
  room.turnDeadline = room.turnStartedAt + targetDurationMs;
  const capturedDeadline = room.turnDeadline;
  room.turnTimer = setTimeout(() => {
    if (rooms.has(room.code) && room.turnDeadline === capturedDeadline) {
      executeServerTimeoutMove(room, activePlayer);
    }
  }, targetDurationMs);
}

function executeServerTimeoutMove(room, expectedPlayer) {
  if (!room || !rooms.has(room.code)) return;
  room.turnTimer = null;
  room.turnDeadline = null;
  if (room.phase !== 'playing' || room.game.gameOver) return;

  const activePlayer = getActiveActionPlayer(room);
  if (activePlayer !== expectedPlayer) return;
  const slot = room.slots[activePlayer];
  if (!slot || slot.isAI) return;

  if (room.game.pendingBonusPlacements) {
    let pick = chooseAIBonusPlacement(room.game, room.difficulty);
    if (!pick) {
      const valid = room.game.getValidBonusPlacementTargets();
      pick = valid.length > 0 ? valid[0] : null;
    }
    if (pick) {
      const res = room.game.applyBonusPlacement(pick.r, pick.c);
      if (res && res.ok) {
        finalizeTurnResult(room, activePlayer, res, false);
        return;
      }
    }
    scheduleTurnTimerIfNeeded(room);
    broadcastState(room);
    return;
  }

  if (room.game.pendingItem && room.game.pendingItem.fromHeld) {
    room.game.cancelPendingItem(activePlayer);
  }

  let res = null;
  let moveCoord = null;
  if (room.game.pendingItem) {
    let action = chooseAIItemAction(room.game, room.difficulty);
    if (!action && room.game.pendingItem.type === 'gust_blow' && (room.game.pendingItem.step === 2 || room.game.pendingItem.step === 3)) {
      action = 'right';
    }
    if (!action && room.game.pendingItem.type === 'cataclysm_swap' && room.game.pendingItem.cataclysmShuffled) {
      action = { finishNudge: true };
    }
    if (!action && room.game.pendingItem.validTargets && room.game.pendingItem.validTargets.length > 0) {
      action = room.game.pendingItem.validTargets[0];
    }
    if (action) {
      res = room.game.applyPendingItem(action);
    }
  } else {
    let move = chooseAIMove(room.game, room.difficulty);
    if (!move) {
      outer: for (let r = room.game.safeZone.minRow; r <= room.game.safeZone.maxRow; r++) {
        for (let c = room.game.safeZone.minCol; c <= room.game.safeZone.maxCol; c++) {
          if (room.game.canPlace(r, c).ok) {
            move = { r, c };
            break outer;
          }
        }
      }
    }
    if (move) {
      moveCoord = move;
      res = room.game.placeStone(move.r, move.c);
    }
  }

  if (res && res.ok) {
    if (moveCoord) {
      room.game.logTimeoutAutoMove(activePlayer, moveCoord.r, moveCoord.c);
    }
    if (!room.consecutiveTimeouts) {
      room.consecutiveTimeouts = { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 };
    }
    room.consecutiveTimeouts[activePlayer] = (room.consecutiveTimeouts[activePlayer] || 0) + 1;
    let timeoutAiReplaced = null;
    if (!res.gameOver && room.consecutiveTimeouts[activePlayer] >= CONSECUTIVE_TIMEOUT_AI_LIMIT) {
      const oldSocketId = slot.socketId || null;
      const oldClientId = slot.clientId || '';
      const originalNickname = slot.originalNickname || slot.nickname || getSlotName(room, activePlayer);
      const wasHost = Boolean(oldSocketId && room.hostSocketId === oldSocketId);
      room.slots[activePlayer] = {
        color: activePlayer,
        socketId: null,
        clientId: oldClientId,
        nickname: `${originalNickname} (AI 대행)`,
        baseNickname: slot.baseNickname || originalNickname,
        originalNickname,
        wasHost,
        isAI: true,
        isDisconnectedAI: true
      };
      if (oldSocketId) {
        room.spectators.set(oldSocketId, {
          socketId: oldSocketId,
          clientId: oldClientId,
          nickname: originalNickname,
          baseNickname: slot.baseNickname || originalNickname
        });
      }
      if (wasHost) {
        room.hostSocketId = null;
        getHostSocketId(room);
      }
      syncGamePlayerNames(room);
      room.game._addLog(
        'system',
        `🤖 ${PLAYER_META[activePlayer].short}(${originalNickname})님 연속 ${CONSECUTIVE_TIMEOUT_AI_LIMIT}회 시간 초과 → AI 봇 자동 대행으로 전환!`,
        { player: activePlayer }
      );
      timeoutAiReplaced = { player: activePlayer, nickname: originalNickname };
    }
    res._timeoutAiReplaced = timeoutAiReplaced;
    finalizeTurnResult(room, activePlayer, res, Boolean(moveCoord));
  } else {
    scheduleTurnTimerIfNeeded(room);
    broadcastState(room);
  }
}

function getSlotName(room, color) {
  const slot = room && room.slots ? room.slots[color] : null;
  if (slot && slot.nickname) return slot.nickname;
  return PLAYER_META[color] ? PLAYER_META[color].name : `플레이어 ${color}`;
}

function syncGamePlayerNames(room) {
  room.game.setPlayerNames({
    [BLACK]: getSlotName(room, BLACK),
    [WHITE]: getSlotName(room, WHITE),
    [BLUE]: getSlotName(room, BLUE)
  });
}

function getHostSocketId(room) {
  if (room.hostSocketId) {
    for (let i = 0; i < PLAYER_COLORS.length; i++) {
      const slot = room.slots[PLAYER_COLORS[i]];
      if (slot && !slot.isAI && slot.socketId === room.hostSocketId) {
        return room.hostSocketId;
      }
    }
  }
  for (let i = 0; i < PLAYER_COLORS.length; i++) {
    const slot = room.slots[PLAYER_COLORS[i]];
    if (slot && !slot.isAI && slot.socketId) {
      room.hostSocketId = slot.socketId;
      return room.hostSocketId;
    }
  }
  room.hostSocketId = null;
  return null;
}

function getHumanPlayerCount(room) {
  let count = 0;
  for (let i = 0; i < PLAYER_COLORS.length; i++) {
    const slot = room.slots[PLAYER_COLORS[i]];
    if (slot && !slot.isAI && slot.socketId) count++;
  }
  return count;
}

function findSocketRole(room, socketId) {
  if (!room) return null;
  for (let i = 0; i < PLAYER_COLORS.length; i++) {
    const c = PLAYER_COLORS[i];
    const slot = room.slots[c];
    if (slot && !slot.isAI && slot.socketId === socketId) {
      return { isSpectator: false, color: c, slot };
    }
  }
  const spec = room.spectators.get(socketId);
  if (spec) {
    return { isSpectator: true, color: null, spectator: spec };
  }
  return null;
}

function makeUniqueNickname(room, rawName, excludeSocketId = null) {
  const checked = sanitizeNickname(rawName);
  const base = checked.nickname || '플레이어';

  const used = new Set();
  for (let i = 0; i < PLAYER_COLORS.length; i++) {
    const slot = room.slots[PLAYER_COLORS[i]];
    if (slot && slot.socketId !== excludeSocketId && slot.nickname) {
      used.add(slot.nickname);
    }
  }
  for (const [sid, spec] of room.spectators.entries()) {
    if (sid !== excludeSocketId && spec.nickname) {
      used.add(spec.nickname);
    }
  }

  if (!used.has(base)) {
    return {
      baseNickname: base,
      nickname: base,
      filtered: checked.filtered,
      filterReason: checked.reason
    };
  }

  let idx = 2;
  while (used.has(`${base}(${idx})`)) {
    idx++;
  }
  return {
    baseNickname: base,
    nickname: `${base}(${idx})`,
    filtered: checked.filtered,
    filterReason: checked.reason
  };
}

function compactWaitingLobby(room) {
  const humans = [];
  for (let i = 0; i < PLAYER_COLORS.length; i++) {
    const slot = room.slots[PLAYER_COLORS[i]];
    if (slot && !slot.isAI && slot.socketId) {
      humans.push(slot);
    }
  }
  while (humans.length < 3 && room.spectators.size > 0) {
    const firstEntry = room.spectators.entries().next().value;
    if (!firstEntry) break;
    const [sid, spec] = firstEntry;
    room.spectators.delete(sid);
    humans.push({
      color: BLACK,
      socketId: sid,
      clientId: spec.clientId || '',
      nickname: spec.nickname,
      baseNickname: spec.baseNickname || spec.nickname,
      originalNickname: spec.nickname,
      isAI: false,
      isDisconnectedAI: false
    });
  }
  for (let i = 0; i < PLAYER_COLORS.length; i++) {
    const c = PLAYER_COLORS[i];
    if (humans[i]) {
      humans[i].color = c;
      room.slots[c] = humans[i];
    } else {
      room.slots[c] = null;
    }
  }
  syncGamePlayerNames(room);
}

function buildGlobalItemBanner(room, actor, res) {
  if (!res) return null;
  const actorName = getSlotName(room, actor);

  if (res.acquiredItem && res.acquiredItem.type && !(res.itemEvent && res.itemEvent.type === 'fake_stone')) {
    const meta = ITEM_META[res.acquiredItem.type];
    if (!meta) return null;
    const prevName = res.acquiredItem.previousType && ITEM_META[res.acquiredItem.previousType]
      ? ITEM_META[res.acquiredItem.previousType].name
      : '';
    let summary = `${meta.icon} ${meta.name} 아이템을 보관했습니다! (원하는 차례에 [사용] 버튼으로 발동)`;
    if (res.acquiredItem.slot === 'overclock') {
      summary = `⚡ 일반 슬롯이 차 있어 [${meta.name}] 아이템이 오버클럭 슬롯에 자동 진입했습니다! (${OVERCLOCK_CHARGE_TURNS}턴 후 강화)`;
    } else if (res.acquiredItem.replaced && prevName) {
      summary = `기존 [${prevName}] 대신 [${meta.name}] 아이템을 보관했습니다! (원하는 차례에 사용 가능)`;
    }
    return {
      actor,
      actorName,
      itemType: res.acquiredItem.type,
      itemName: meta.name,
      itemIcon: meta.icon,
      kind: 'acquired',
      slot: res.acquiredItem.slot || 'normal',
      summary
    };
  }

  if (res.awaitingItemTarget && res.pickedItemType) {
    const meta = ITEM_META[res.pickedItemType];
    if (!meta) return null;
    const isActivatingOc = Boolean(res.overclocked || (res.pendingItem && res.pendingItem.bonusFreeAction));
    return {
      actor,
      actorName,
      itemType: res.pickedItemType,
      itemName: meta.name,
      itemIcon: meta.icon,
      kind: 'activating',
      sourceSlot: res.sourceSlot || 'normal',
      overclocked: isActivatingOc,
      ...(res.pickedItemType === 'mimic_box' ? { secretOwnerOnly: true } : {}),
      summary: `${isActivatingOc ? '⚡ [오버클럭] ' : ''}${meta.icon} ${meta.name} 사용! 대상을 고르고 있습니다.`
    };
  }

  if (res.itemEvent) {
    const ie = res.itemEvent;
    const meta = ITEM_META[ie.type];
    if (!meta) return null;
    if (ie.fizzled) {
      return {
        actor,
        actorName,
        itemType: ie.type,
        itemName: meta.name,
        itemIcon: meta.icon,
        summary: '사용 가능한 대상이 없어 취소되었습니다.'
      };
    }

    let summary = meta.desc;
    if (ie.type === 'reverse_turn') {
      const isRev = ie.detail && ie.detail.turnDirection === -1;
      const penSec = Math.abs(
        (ie.detail && ie.detail.timeBonus && ie.detail.timeBonus.oppExtraSec) || REVERSE_PENALTY_SEC
      );
      const bonusNote = ie.detail && ie.detail.timeBonus
        ? ` (+${ie.detail.timeBonus.extraSec}초 / 상대 -${penSec}초 · ${ie.detail.timeBonus.roundsLeft}바퀴)`
        : '';
      summary = isRev
        ? `차례를 쓰지 않고 진행 순서가 역방향(↺)으로 반전되었습니다!${bonusNote}`
        : `차례를 쓰지 않고 진행 순서가 순방향(↻)으로 반전되었습니다!${bonusNote}`;
    } else if (ie.type === 'shockwave') {
      const d = ie.detail || {};
      const cnt = d.pushed ? d.pushed.length : 0;
      const rad = d.radius || 1;
      const leapNote = d.pushed && d.pushed.some((p) => p.leaped) ? ' (장애물 도약 포함)' : '';
      const cLabel = d.center ? `${formatCoord(d.center.r, d.center.c)} ` : '';
      summary = `${cLabel}반경 ${rad}칸 충격파! 돌 ${cnt}개 이동${leapNote}!`;
    } else if (ie.type === 'destroy_place') {
      const d = ie.detail;
      const freeNote = ie.freeAction ? ' (턴 유지 · 추가 착수!)' : '';
      summary = `${formatCoord(d.r, d.c)} 상대 돌을 부수고 내 돌을 두었습니다!${freeNote}`;
    } else if (ie.type === 'temp_shield') {
      const d = ie.detail || {};
      const tLeft = d.turnsLeft || SHIELD_STONE_TURNS;
      summary = `${formatCoord(d.r, d.c)}에 ${tLeft}턴간 모든 아이템에 면역인 방패 돌을 두었습니다!`;
    } else if (ie.type === 'chain_infect') {
      const cnt = ie.detail && ie.detail.infected ? ie.detail.infected.length : 0;
      summary = `연결된 같은 색 상대 돌 ${cnt}개를 내 색으로 흡수했습니다!`;
    } else if (ie.type === 'line_laser') {
      const d = ie.detail || {};
      const ax = LASER_AXES.find((a) => a.id === d.axis);
      const cnt = d.evaporated ? d.evaporated.length : 0;
      const width = d.width || 1;
      const bTurns = d.burnTurns || LASER_BURN_TURNS;
      const anc = d.anchor ? `${formatCoord(d.anchor.r, d.anchor.c)} ` : '';
      summary = `${anc}${ax ? ax.label : ''} ${width}줄 직선 레이저! 돌 ${cnt}개 파괴 & ${bTurns}턴 화염 구역!`;
    } else if (ie.type === 'force_target') {
      const d = ie.detail || {};
      const targets = Array.isArray(d.targets) && d.targets.length > 0
        ? d.targets
        : [{ r: d.r, c: d.c, targetPlayer: d.targetPlayer }];
      const desc = targets
        .map((t) => `${getSlotName(room, t.targetPlayer)}(${formatCoord(t.r, t.c)})`)
        .join(' · ');
      summary = `차례 소모 없이 ${desc} 다음 수를 강제 지정! 이어서 착수합니다.`;
    } else if (ie.type === 'barrier_3x3') {
      const d = ie.detail || {};
      const cnt = d.count || 0;
      const tLeft = d.turnsLeft || BARRIER_TURNS;
      summary = `차례 소모 없이 ${d.center ? formatCoord(d.center.r, d.center.c) + ' 주변 ' : '3×3 '}빈칸 ${cnt}곳을 ${tLeft}턴 봉인! 이어서 착수합니다.`;
    } else if (ie.type === 'swap') {
      const d = ie.detail || {};
      const shieldNote = d.protectedPos ? ` (내 돌 ${d.protectedPos.turnsLeft}턴 면역)` : '';
      summary = `차례 소모 없이 ${formatCoord(d.own.r, d.own.c)} ↔ ${formatCoord(d.opp.r, d.opp.c)} 교환${shieldNote}! 이어서 착수합니다.`;
    } else if (ie.type === 'stone_wall') {
      const d = ie.detail || {};
      const coords = (d.cells || []).map((p) => formatCoord(p.r, p.c)).join('·');
      summary = `${coords}에 ${d.turnsLeft || WALL_TURNS}턴간 중립 돌벽을 세웠습니다!`;
    } else if (ie.type === 'sanctuary') {
      const d = ie.detail || {};
      summary = `${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}3×3 성역 선포! ${d.turnsLeft || SANCTUARY_TURNS}턴간 이후 방해 효과 면역 (차례 유지)`;
    } else if (ie.type === 'double_place') {
      const d = ie.detail || {};
      const coords = (d.cells || []).map((p) => formatCoord(p.r, p.c)).join(', ');
      summary = `${coords}에 내 돌 2개를 연속 착수했습니다!`;
    } else if (ie.type === 'absolute_domain') {
      const d = ie.detail || {};
      const exp = (d.displaced ? d.displaced.length : 0) + (d.destroyed ? d.destroyed.length : 0);
      summary = `[신화] 절대 영토 선포! 상대 돌 ${exp}개 축출 · 내 돌 영구 면역 · ${d.turnsLeft || DOMAIN_ZONE_TURNS}턴 전용 구역 (차례 유지)`;
    } else if (ie.type === 'bomb_stone') {
      const d = ie.detail || {};
      summary = `${formatCoord(d.r, d.c)}에 폭탄 돌 착수! ${d.turnsLeft || BOMB_FUSE_TURNS}턴 뒤 ${d.areaSize || 3}×${d.areaSize || 3} 자폭!`;
    } else if (ie.type === 'calamity_doom') {
      const d = ie.detail || {};
      summary = `[신화] 재앙의 심판 강림! ${d.turnsLeft || CALAMITY_DOOM_TURNS}턴간 매 턴 모든 방어를 무시하고 상대 돌 1개 직격 파괴! (차례 유지)`;
    } else if (ie.type === 'magnet_pull') {
      const d = ie.detail || {};
      const cnt = d.pulled ? d.pulled.length : 0;
      summary = `${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}반경 ${d.radius || 2}칸 자석 흡인! 돌 ${cnt}개를 당겼습니다!`;
    } else if (ie.type === 'telekinesis') {
      const d = ie.detail || {};
      const cnt = d.moves ? d.moves.length : 0;
      summary = `[신화] 염동력 재배치! 돌 ${cnt}개 순간 이동 (${d.immunityTurns || TELEKINESIS_IMMUNITY_TURNS}턴 파괴·변환 면역 · 차례 유지)`;
    } else if (ie.type === 'fake_stone') {
      const d = ie.detail || {};
      const coordsLabel = d.maskedCoordsText ? `${d.maskedCoordsText} ` : '';
      const acqNote = d.acquiredItemName ? ` · 🎁 [${d.acquiredItemName}] 동시 획득!` : '';
      summary = `${coordsLabel}동시 배치! (미끼 ${d.count || 1}개 포함 · ${d.turnsLeft || FAKE_STONE_TURNS}턴 유지)${acqNote}`;
    } else if (ie.type === 'landmine') {
      const d = ie.detail || {};
      summary = `어딘가에 투명 지뢰 ${d.count || 1}곳을 매설했습니다! (${d.turnsLeft || LANDMINE_TURNS}턴 유지 · 차례 유지)`;
    } else if (ie.type === 'color_shuffle') {
      const d = ie.detail || {};
      const cnt = d.changed ? d.changed.length : 0;
      summary = `${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}${d.areaSize || 3}×${d.areaSize || 3} 색 섞기! 돌 ${cnt}개 색상 무작위 변환!`;
    } else if (ie.type === 'drop_joker') {
      const d = ie.detail || {};
      const coords = (d.cells || []).map((p) => formatCoord(p.r, p.c)).join(', ');
      summary = `${coords}에 중립 공용 별돌(★) ${(d.cells || []).length || 1}개 추가 투하! (차례 유지)`;
    } else if (ie.type === 'enemy_of_enemy') {
      const d = ie.detail || {};
      const cnt = d.converted ? d.converted.length : 1;
      summary = `${getSlotName(room, d.fromPlayer)} 돌 ${cnt}개를 ${getSlotName(room, d.toPlayer)} 색으로 변환! (차례 유지)`;
    } else if (ie.type === 'pandora_drop') {
      const d = ie.detail || {};
      const bCnt = d.burned ? d.burned.length : 1;
      const sCnt = d.spawnedBoxes ? d.spawnedBoxes.length : 1;
      summary = `${getSlotName(room, d.targetPlayer)} 아이템 ${bCnt}개 소각 · ${getSlotName(room, d.thirdPlayer)} 인근 전술~희귀 ? 상자 ${sCnt}개 투하!`;
    } else if (ie.type === 'slot_shift') {
      const d = ie.detail || {};
      const ups = Array.isArray(d.upgrades) ? d.upgrades : [];
      const upText = ups.length > 0
        ? ` · 승급: ${ups.map((u) => `${ITEM_META[u.fromType] ? ITEM_META[u.fromType].name : u.fromType}→${ITEM_META[u.toType] ? ITEM_META[u.toType].name : u.toType}`).join(', ')}`
        : '';
      summary = `세 플레이어의 모든 슬롯(오버클럭 포함)이 진행 방향으로 강제 회전!${upText}${ie.freeAction ? ' (차례 유지)' : ''}`;
    } else if (ie.type === 'underdog_strike') {
      const d = ie.detail || {};
      const cnt = d.changed ? d.changed.length : 0;
      summary = `${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}${d.areaSize || 3}×${d.areaSize || 3} 돌 ${cnt}개를 최하위 ${getSlotName(room, d.underdog)} 색으로 지원!`;
    } else if (ie.type === 'mirror_flip') {
      const d = ie.detail || {};
      const ax = d.axis === 'horizontal' ? '좌우 ↔' : '상하 ↕';
      summary = `${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}3×3 ${ax} 거울 반전!${ie.freeAction ? ' (차례 유지)' : ''}`;
    } else if (ie.type === 'tricolor_cycle') {
      const d = ie.detail || {};
      const dir = d.direction === 'cw' ? '시계 ↻' : '반시계 ↺';
      summary = `[신화] 삼색 윤회 (${dir})! 안전지대 돌 ${d.changedCount || 0}개 색상 순환! (차례 유지)`;
    } else if (ie.type === 'lightning_rod' && ie.detail) {
      summary = `${formatCoord(ie.detail.r, ie.detail.c)}에 ⚡ 피뢰침 돌 배치! (번개 면역 · 다음 낙뢰 유도)`;
    } else if (ie.type === 'call_thundercloud' && ie.detail) {
      const d = ie.detail;
      const cnt = Array.isArray(d.destroyedList) ? d.destroyedList.length : (d.destroyedStone ? 1 : 0);
      summary = d.instantStrike
        ? `${formatCoord(d.r, d.c)} 즉시 연쇄 낙뢰로 상대 돌 ${cnt}개 파괴 후 이어서 착수합니다.`
        : `${formatCoord(d.r, d.c)}에 먹구름 소환! 다음 내 차례 시작 시 연결 돌 최대 3개 연쇄 감전!`;
    } else if (ie.type === 'gust_blow' && ie.detail) {
      const d = ie.detail;
      const dirLabel = { up: '위(↑)', down: '아래(↓)', left: '왼쪽(←)', right: '오른쪽(→)' }[d.dir] || d.dir;
      const cnt = d.moved ? d.moved.length : 0;
      summary = `${d.width || 1}줄 ${dirLabel} 돌풍! 돌 ${cnt}개 1칸 이동!${ie.freeAction ? ' (이어서 착수)' : ''}`;
    } else if (ie.type === 'anchor_stone' && ie.detail) {
      const d = ie.detail;
      summary = `${formatCoord(d.r, d.c)}에 ⚓ 닻 돌(${d.turnsLeft || 9}턴 이동 면역${d.protectAdjacent ? ' · 인접 보호' : ''}) 배치!`;
    } else if (ie.type === 'smoke_bomb' && ie.detail) {
      const d = ie.detail;
      const cloakedTxt = d.cloakedExisting > 0 ? ` (기존 돌 ${d.cloakedExisting}개 ? 위장)` : '';
      summary = `${d.areaSize || 5}×${d.areaSize || 5} 구역에 ${d.turnsLeft || 3}턴 연막 생성${cloakedTxt}! 구역 내 착수 시 5×5 유령 분신이 생성됩니다.`;
    } else if (ie.type === 'fog_peek') {
      const d = ie.detail || {};
      summary = d.converted
        ? '🔭 회색 ? 돌을 투시하고 상대 실제 돌 1개를 몰래 교체했습니다! 이어서 착수합니다.'
        : `🔭 안개·연막 속 ? 돌과 유령 분신 ${d.hiddenCount || 0}개를 투시했습니다! 이어서 착수합니다.`;
    } else if (ie.type === 'cool_lava' && ie.detail) {
      const coords = (ie.detail.cells || []).map((p) => formatCoord(p.r, p.c)).join(', ');
      summary = `${coords} 용암을 식혀 내 돌 ${(ie.detail.cells || []).length || 1}개로 전환했습니다!`;
    } else if (ie.type === 'open_fissure' && ie.detail) {
      const d = ie.detail;
      summary = `${formatCoord(d.center.r, d.center.c)} 중심 3×3 구역에 ${d.turnsLeft || OPEN_FISSURE_TURNS}턴 용암 타일 ${(d.cells || []).length}칸 생성! 이어서 착수합니다.`;
    } else if (ie.type === 'treasure_magnet' && ie.detail) {
      summary = `🧲 보물 자석으로 ? 상자 ${ie.detail.count || 1}개를 원격 획득했습니다! 이어서 착수합니다.`;
    } else if (ie.type === 'golden_duplicator' && ie.detail) {
      const dm = ITEM_META[ie.detail.clonedType];
      summary = `🪞 [${dm ? dm.name : ie.detail.clonedType}]${ie.detail.instantCharged ? ' (⚡ 즉시 강화 완료)' : ''} 복제! 이어서 착수합니다.`;
    } else if (ie.type === 'time_lock' && ie.detail) {
      const d = ie.detail;
      const cnt = Array.isArray(d.cells) ? d.cells.length : 1;
      summary = `🕰️ 내 돌 ${cnt}개 자동 삭제 영구 방지 · ${d.timeLockTurns || 9}턴 이동/변환 면역${d.destroyShield ? ' + 파괴 1회 방어막' : ''}! 이어서 착수합니다.`;
    } else if (ie.type === 'guardian_decoy' && ie.detail) {
      const d = ie.detail;
      summary = `🫧 ${formatCoord(d.r, d.c)}에 수호 대리석과 ${d.turnsLeft || 9}턴 4×4 보호 영역을 생성했습니다! (불길 차단)`;
    } else if (ie.type === 'thorn_stone' && ie.detail) {
      const d = ie.detail;
      summary = `🛡️ ${formatCoord(d.r, d.c)}에 ${d.turnsLeft || 9}턴 가시 방패 돌 배치! (피격 시 반격 파괴 ${d.counterDestroyCount || 1}개)`;
    } else if (ie.type === 'afterimage_revive' && ie.detail) {
      const d = ie.detail;
      summary = `✨ ${formatCoord(d.r, d.c)} 과거 돌을 복원하고 ${d.immunityTurns || 6}턴 파괴 면역을 부여했습니다!${ie.freeAction ? ' (이어서 착수)' : ''}`;
    } else if (ie.type === 'shield_breaker' && ie.detail) {
      const d = ie.detail;
      summary = `🔨 ${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}${d.areaSize === 3 ? '3×3 ' : ''}방어·보호 ${d.brokenCount || 1}칸을 무시하고 파쇄했습니다! 이어서 착수합니다.`;
    } else if (ie.type === 'chain_curse' && ie.detail) {
      const d = ie.detail;
      if (d.fakeHit) {
        summary = '⛓️ 가짜 돌을 묶어 정체가 발각·소멸하며 사슬 저주가 즉시 끊어졌습니다! 이어서 착수합니다.';
      } else {
        const cnt = Array.isArray(d.cells) ? d.cells.length : 2;
        summary = `⛓️ 상대 돌 ${cnt}개를 ${d.turnsLeft || 9}턴간 사슬로 묶었습니다!${d.sealOnBreak ? ' (+파괴 칸 3턴 봉인)' : ''} 이어서 착수합니다.`;
      }
    } else if (ie.type === 'spreading_ember' && ie.detail) {
      const d = ie.detail;
      summary = `🔥 ${formatCoord(d.r, d.c)}에 ${d.turnsLeft || EMBER_TURNS}턴 불씨 설치! 착수 차단 · 매 턴 인접 8방향 소각 (차례 유지)`;
    } else if (ie.type === 'ice_slide' && ie.detail) {
      const d = ie.detail;
      const steps = Array.isArray(d.path) ? Math.max(1, d.path.length - 1) : 1;
      summary = `🛷 ${d.from ? formatCoord(d.from.r, d.from.c) : ''} → ${d.to ? formatCoord(d.to.r, d.to.c) : ''} (${steps}칸 빙판 활주${d.exitedSafeZone ? ' · 구역 이탈' : ''})! 이어서 착수합니다.`;
    } else if (ie.type === 'mimic_box' && ie.detail) {
      const d = ie.detail;
      if (d.mode === 'drop_pair') {
        summary = `👾 판 위 ? 상자 없음 → 진짜 + 미믹 상자 비밀 투하! 이어서 착수합니다.`;
      } else if (d.mode === 'latent_ambush') {
        summary = `👾 다음 정기 스폰 턴 진짜 2개 + 미믹 2개 동시 출현 예약${d.hasLinkedFake ? ' + 연동 가짜 돌 1개' : ''}! 이어서 착수합니다.`;
      } else {
        summary = `👾 기존 ? 상자 ${d.count || 1}개를 미믹으로 비밀 감염${d.hasLinkedFake ? ' + 연동 가짜 돌 1개' : ''}! 이어서 착수합니다.`;
      }
    } else if (ie.type === 'blood_oath' && ie.detail) {
      const d = ie.detail;
      const sacCnt = Array.isArray(d.sacrificed) ? d.sacrificed.length : 2;
      const protCoords = (d.protected || []).map((p) => formatCoord(p.r, p.c)).join(', ');
      summary = `🩸 내 돌 ${sacCnt}개를 희생해 ${protCoords}에 영구 완전 면역을 부여했습니다!`;
    } else if (ie.type === 'last_stand' && ie.detail) {
      const d = ie.detail;
      const penTxt = d.timePenaltyApplied ? ` · 다음 차례 1바퀴 ${LAST_STAND_TIME_LIMIT_SEC}초 제한` : ' · 시간 페널티 없음';
      summary = `🏰 ${d.immunityTurns || LAST_STAND_IMMUNITY_TURNS}턴간 내 모든 돌 밀림·색변환 면역${penTxt}! 이어서 착수합니다.`;
    } else if (ie.type === 'meteor_sacrifice' && ie.detail) {
      const d = ie.detail;
      const cnt = Array.isArray(d.destroyed) ? d.destroyed.length : 1;
      summary = `☄️ ${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}${d.areaSize || 3}×${d.areaSize || 3} 자폭 유성! 면역·방어 포함 돌 ${cnt}개와 모든 장판 완전 소멸!${ie.freeAction ? ' (추가 착수 1회!)' : ''}`;
    } else if (ie.type === 'assassinate_pact' && ie.detail) {
      const d = ie.detail;
      const dCnt = Array.isArray(d.destroyed) ? d.destroyed.length : 0;
      const rws = Array.isArray(d.opponentRewards) ? d.opponentRewards : [];
      const rwTxt = rws.map((rw) => {
        const nm = getSlotName(room, rw.player);
        if (rw.action === 'granted') return `${nm} 신규지급`;
        if (rw.action === 'upgraded') return `${nm} 등급상승`;
        return `${nm} 신화유지`;
      }).join(', ');
      const sealTxt = Array.isArray(d.sealedCells) && d.sealedCells.length > 0 ? ` + ${ASSASSINATE_SEAL_TURNS}턴 봉인` : '';
      summary = `🗡️ 상대 돌 ${dCnt}개 즉시 암살${sealTxt}! (대가: ${rwTxt || '없음'}) 이어서 착수합니다.`;
    } else if (ie.type === 'overdrive_leap' && ie.detail) {
      const d = ie.detail;
      if (d.skipPenaltyApplied) {
        summary = `⚡ ${actorName} 과부하 도약! 이번 턴 2번 연속 착수 대신 다음 차례를 1번 쉽니다!`;
      } else {
        summary = `⚡ ${actorName} 강화 과부하 도약! 휴식 페널티 없이 빈칸 2곳에 연속 착수했습니다!`;
      }
      return {
        actor,
        actorName,
        itemType: ie.type,
        itemName: meta.name,
        itemIcon: meta.icon,
        kind: 'used',
        theme: 'overdrive',
        title: d.skipPenaltyApplied
          ? `⚡ ${actorName} 과부하 도약! (다음 차례 1번 휴식!)`
          : `⚡ ${actorName} [강화] 과부하 도약!`,
        sourceSlot: ie.sourceSlot || 'normal',
        overclocked: Boolean(ie.overclocked),
        summary
      };
    } else if (ie.type === 'cataclysm_swap' && ie.detail) {
      const d = ie.detail;
      const nudgeTxt = d.nudgeMove ? ' + 내 돌 1칸 추가 이동' : '';
      summary = `🌪️ ${d.center ? formatCoord(d.center.r, d.center.c) + ' ' : ''}4×4 구역 돌 ${d.count || 0}개 무작위 재배치${nudgeTxt}! 이어서 착수합니다.`;
    } else if (ie.type === 'crown_gambit' && ie.detail) {
      const d = ie.detail;
      summary = `👑 [신화] ${formatCoord(d.r, d.c)} 왕관 돌 출현! ${d.turnsRemaining || CROWN_GAMBIT_TURNS}턴 생존 시 4목 각성 + 별돌 2개! (파괴 시 공격자 2수 보상)`;
    } else if (ie.type === 'all_in_dice' && ie.detail) {
      const d = ie.detail;
      const cnt = d.success
        ? (Array.isArray(d.spawnedCells) ? d.spawnedCells.length : 0)
        : (Array.isArray(d.removedCells) ? d.removedCells.length : 0);
      summary = d.success
        ? `🎲 올인 주사위 대성공(${d.chancePct || 50}%)! 빈칸에 내 돌 ${cnt}개 추가 생성! 이어서 착수합니다.`
        : `🎲 올인 주사위 실패! 내 돌 ${cnt}개가 사라졌습니다... 이어서 착수합니다.`;
    }

    return {
      actor,
      actorName,
      itemType: ie.type,
      itemName: meta.name,
      itemIcon: meta.icon,
      kind: 'used',
      sourceSlot: ie.sourceSlot || 'normal',
      overclocked: Boolean(ie.overclocked),
      summary
    };
  }

  if (Array.isArray(res.crownEvents) && res.crownEvents.length > 0) {
    const ce = res.crownEvents[0];
    if (ce.kind === 'crown_survived') {
      const nm = getSlotName(room, ce.crownOwner);
      return {
        actor: ce.crownOwner,
        actorName: nm,
        itemType: 'crown_gambit',
        itemName: '왕관 생존 각성',
        itemIcon: '👑',
        kind: 'used',
        theme: 'overdrive',
        title: `👑 ${nm} 왕관 2바퀴 생존 각성!`,
        summary: `${nm}님 4목 승리 영구 활성! 공용 별돌(★) 2개를 직접 지정 착수합니다!`
      };
    }
    if (ce.kind === 'crown_broken') {
      const ownerNm = getSlotName(room, ce.crownOwner);
      const recTxt = (ce.rewardRecipients || [])
        .map((rr) => `${getSlotName(room, rr.player)} 일반 돌 ${rr.count}개`)
        .join(', ');
      return {
        actor: ce.attacker || ce.crownOwner,
        actorName: ce.attacker ? getSlotName(room, ce.attacker) : ownerNm,
        itemType: 'crown_gambit',
        itemName: '왕관 파괴 보상',
        itemIcon: '💔',
        kind: 'used',
        theme: 'overdrive',
        title: `💔 ${ownerNm}의 왕관 돌 파괴!`,
        summary: `왕관 승부 실패! 보상 지정 착수 발동 → ${recTxt}!`
      };
    }
  }

  if (Array.isArray(res.skippedTurnPlayers) && res.skippedTurnPlayers.length > 0) {
    const skp = res.skippedTurnPlayers[0];
    const skName = getSlotName(room, skp);
    return {
      actor: skp,
      actorName: skName,
      itemType: 'overdrive_leap',
      itemName: '과부하 도약 휴식',
      itemIcon: '⏸️',
      kind: 'used',
      theme: 'overdrive',
      title: `⏸️ ${skName} 이번 차례 휴식!`,
      summary: `과부하 도약 페널티로 ${skName}님의 차례가 자동으로 건너뛰어집니다.`
    };
  }

  if (Array.isArray(res.traitEvents) && res.traitEvents.length > 0) {
    const te = res.traitEvents[0];
    const tMeta = te && PASSIVE_TRAIT_META[te.traitId] ? PASSIVE_TRAIT_META[te.traitId] : null;
    if (tMeta) {
      return {
        actor: te.player || actor,
        actorName: getSlotName(room, te.player || actor),
        itemType: te.traitId,
        itemName: tMeta.name,
        itemIcon: tMeta.icon,
        kind: 'trait',
        theme: 'trait',
        title: `${tMeta.icon} ${getSlotName(room, te.player || actor)} · ${tMeta.name} 발동!`,
        summary: te.summary || tMeta.desc
      };
    }
  }

  return null;
}

function getStateForPlayer(room, viewerColor, socketId, lastEvent = room.lastEvent) {
  const exported = room.game.exportState();

  // Shield stones expose remaining turns to all viewers; legacy non-shield temp stones remain private
  exported.tempStones = (exported.tempStones || []).map((ts) => {
    if (ts.isShield || (viewerColor && ts.owner === viewerColor)) {
      return { ...ts };
    }
    return {
      id: ts.id,
      r: ts.r,
      c: ts.c,
      owner: ts.owner,
      turnsLeft: null,
      createdTurn: null
    };
  });

  // Fog of war: fakeStones, mines, and mimicBoxes are strictly visible only to their owner.
  // For opponents & spectators, mimicBoxes are disguised seamlessly into boardItems as ordinary '?' boxes.
  exported.fakeStones = (exported.fakeStones || [])
    .filter((f) => Boolean(viewerColor) && f.owner === viewerColor)
    .map((f) => ({ ...f }));
  exported.mines = (exported.mines || [])
    .filter((m) => Boolean(viewerColor) && m.owner === viewerColor)
    .map((m) => ({ ...m }));
  const allMimics = Array.isArray(exported.mimicBoxes) ? exported.mimicBoxes : [];
  const ownMimics = [];
  const disguisedBoxes = [];
  for (let i = 0; i < allMimics.length; i++) {
    const mb = allMimics[i];
    if (!mb) continue;
    if (viewerColor && mb.owner === viewerColor) {
      ownMimics.push({ ...mb });
    } else {
      disguisedBoxes.push({
        id: 900000 + (mb.id || i + 1),
        r: mb.r,
        c: mb.c,
        spawnedAtMove: mb.createdTurn || exported.moveCount || 0
      });
    }
  }
  exported.mimicBoxes = ownMimics;
  exported.pendingMimicSpawns = (exported.pendingMimicSpawns || [])
    .filter((pm) => Boolean(viewerColor) && pm.owner === viewerColor)
    .map((pm) => ({ ...pm }));
  if (disguisedBoxes.length > 0) {
    const bSize = exported.boardSize || 15;
    exported.boardItems = (exported.boardItems || []).concat(disguisedBoxes);
    exported.boardItems.sort((a, b) => (a.r * bSize + a.c) - (b.r * bSize + b.c));
  }

  if (
    exported.lastItemEvent &&
    exported.lastItemEvent.type === 'mimic_box' &&
    exported.lastItemEvent.player !== viewerColor
  ) {
    exported.lastItemEvent = null;
  }
  if (
    exported.lastItemEvent &&
    exported.lastItemEvent.type === 'fog_peek' &&
    exported.lastItemEvent.player !== viewerColor
  ) {
    exported.lastItemEvent = {
      ...exported.lastItemEvent,
      triggerPos: null,
      detail: exported.lastItemEvent.detail
        ? {
            ...exported.lastItemEvent.detail,
            r: -1,
            c: -1
          }
        : null
    };
  }

  if (exported.pendingItem && exported.pendingItem.player !== viewerColor) {
    if (exported.pendingItem.type === 'mimic_box') {
      exported.pendingItem = null;
    } else {
      exported.pendingItem = {
        type: exported.pendingItem.type,
        player: exported.pendingItem.player,
        triggerPos: exported.pendingItem.triggerPos ? { ...exported.pendingItem.triggerPos } : null,
        step: exported.pendingItem.step,
        selectedOwn: null,
        selectedAnchor: null,
        selectedFirstForce: null,
        selectedFirstCell: null,
        selectedWallCells: [],
        selectedFakeCells: [],
        selectedTimeLockCells: [],
        selectedChainCells: [],
        selectedMimicCells: [],
        isMimicFakeStep: false,
        mimicLatentMode: false,
        selectedSlideStone: null,
        selectedSacrificeCells: [],
        selectedProtectCells: [],
        bloodOathStage: null,
        selectedAssassinateCells: [],
        cataclysmShuffled: Boolean(exported.pendingItem.cataclysmShuffled),
        cataclysmAnimatedInStep1: false,
        cataclysmCenter: null,
        cataclysmMoves: [],
        selectedNudgeStone: null,
        isRealStep: Boolean(exported.pendingItem.isRealStep),
        selectedCenter: null,
        selectedAxis: null,
        selectedStone: null,
        telekinesisMoves: [],
        validTargets: [],
        stepOptions: null,
        fromHeld: Boolean(exported.pendingItem.fromHeld),
        sourceSlot: exported.pendingItem.sourceSlot || 'normal',
        overclocked: Boolean(exported.pendingItem.overclocked)
      };
    }
  }

  if (exported.pendingBonusPlacements && exported.pendingBonusPlacements.player !== viewerColor) {
    exported.validBonusTargets = [];
  }

  // Mask private realCell coordinate on lastMove / moveHistory when simultaneous multiMarkers are active
  if (
    exported.lastMove &&
    Array.isArray(exported.lastMove.multiMarkers) &&
    exported.lastMove.player !== viewerColor
  ) {
    exported.lastMove = {
      ...exported.lastMove,
      r: -1,
      c: -1
    };
  }
  if (Array.isArray(exported.moveHistory)) {
    exported.moveHistory = exported.moveHistory.map((m) => {
      if (m && Array.isArray(m.multiMarkers) && m.player !== viewerColor) {
        return { ...m, r: -1, c: -1 };
      }
      return m;
    });
  }

  const sanitizedSlots = {};
  for (let i = 0; i < PLAYER_COLORS.length; i++) {
    const c = PLAYER_COLORS[i];
    const slot = room.slots[c];
    sanitizedSlots[c] = slot
      ? {
          color: c,
          nickname: slot.nickname,
          isAI: Boolean(slot.isAI),
          isDisconnectedAI: Boolean(slot.isDisconnectedAI),
          connected: Boolean(slot.socketId)
        }
      : null;
  }

  let forcedAlert = null;
  if (room.phase === 'playing' && viewerColor && !exported.gameOver) {
    const forcedMatch =
      (Array.isArray(exported.forcedTargets) &&
        exported.forcedTargets.find((ft) => ft.targetPlayer === viewerColor)) ||
      (exported.forcedTarget && exported.forcedTarget.targetPlayer === viewerColor
        ? exported.forcedTarget
        : null);
    if (forcedMatch && exported.currentPlayer === viewerColor && !exported.pendingItem) {
      forcedAlert = '강제착수 아이템에 걸렸습니다! 빛나는 위치에만 둘 수 있습니다 (보유 아이템은 사용 가능)';
    }
  }

  let sanitizedLastEvent = lastEvent || null;
  if (
    sanitizedLastEvent &&
    sanitizedLastEvent.move &&
    Array.isArray(sanitizedLastEvent.move.multiMarkers) &&
    sanitizedLastEvent.actor !== viewerColor
  ) {
    sanitizedLastEvent = {
      ...sanitizedLastEvent,
      move: {
        ...sanitizedLastEvent.move,
        r: -1,
        c: -1
      }
    };
  }
  if (
    sanitizedLastEvent &&
    sanitizedLastEvent.itemEvent &&
    sanitizedLastEvent.itemEvent.type === 'fog_peek' &&
    sanitizedLastEvent.actor !== viewerColor
  ) {
    const cleanIe = {
      ...sanitizedLastEvent.itemEvent,
      triggerPos: null,
      detail: sanitizedLastEvent.itemEvent.detail
        ? {
            ...sanitizedLastEvent.itemEvent.detail,
            r: -1,
            c: -1
          }
        : null
    };
    sanitizedLastEvent = {
      ...sanitizedLastEvent,
      itemEvent: cleanIe
    };
  }

  if (
    sanitizedLastEvent &&
    sanitizedLastEvent.actor !== viewerColor &&
    (
      (sanitizedLastEvent.itemEvent && sanitizedLastEvent.itemEvent.type === 'mimic_box') ||
      sanitizedLastEvent.type === 'item_activate' &&
      sanitizedLastEvent.globalItemBanner &&
      (sanitizedLastEvent.globalItemBanner.secretOwnerOnly || sanitizedLastEvent.globalItemBanner.itemType === 'mimic_box') ||
      (sanitizedLastEvent.globalItemBanner && (sanitizedLastEvent.globalItemBanner.secretOwnerOnly || sanitizedLastEvent.globalItemBanner.itemType === 'mimic_box'))
    )
  ) {
    sanitizedLastEvent = {
      ...sanitizedLastEvent,
      itemEvent: sanitizedLastEvent.itemEvent && sanitizedLastEvent.itemEvent.type === 'mimic_box' ? null : sanitizedLastEvent.itemEvent,
      globalItemBanner: null
    };
  }

  exported.peekedFogStones = [];
  const isFogPeeker = Boolean(viewerColor && exported.fogPeekPlayer === viewerColor && !exported.gameOver);
  const hasActiveSmoke = Boolean(Array.isArray(exported.smokeZones) && exported.smokeZones.some((z) => z && z.turnsLeft > 0));
  const hasActiveFog = Boolean(
    !exported.gameOver &&
    exported.mapState &&
    ((exported.mapState.fogZone && exported.mapState.fogZone.turnsLeft > 0) || hasActiveSmoke)
  );
  const curMoveCount = exported.moveCount || 0;

  // Fog Forest / Smoke Bomb gray '?' + ghost security masking:
  // Enemies/spectators never distinguish real vs ghost stones or ownership;
  // Caster can only distinguish on the exact placement turn (curMoveCount === placedTurn) unless fog_peek is active.
  if (hasActiveFog) {
    const boardSize = exported.boardSize || 15;
    const hiddenList = Array.isArray(exported.mapState.fogHiddenStones) ? exported.mapState.fogHiddenStones : [];
    const ghostList = Array.isArray(exported.mapState.fogGhostStones) ? exported.mapState.fogGhostStones : [];
    const maskedKeySet = new Set();
    const visibleOwnFogStones = [];
    const visibleOwnGhosts = [];
    const peekedForViewer = [];
    const canSeeEntry = (entry) => Boolean(
      entry && (
        isFogPeeker ||
        (viewerColor &&
          entry.owner === viewerColor &&
          typeof entry.placedTurn === 'number' &&
          entry.placedTurn > 0 &&
          curMoveCount === entry.placedTurn)
      )
    );

    for (let i = 0; i < hiddenList.length; i++) {
      const fs = hiddenList[i];
      if (!fs) continue;
      if (isFogPeeker) {
        if (fs.owner === BLACK || fs.owner === WHITE || fs.owner === BLUE) {
          peekedForViewer.push({
            r: fs.r,
            c: fs.c,
            owner: fs.owner,
            placedTurn: fs.placedTurn,
            isGhost: false
          });
        }
        if (exported.board && exported.board[fs.r]) {
          exported.board[fs.r][fs.c] = FOG_STONE;
        }
        if (exported.turnPlaced && exported.turnPlaced[fs.r]) {
          exported.turnPlaced[fs.r][fs.c] = 0;
        }
      } else if (canSeeEntry(fs)) {
        visibleOwnFogStones.push({
          r: fs.r,
          c: fs.c,
          owner: fs.owner,
          placedTurn: fs.placedTurn,
          fogHidden: false
        });
      } else {
        maskedKeySet.add(fs.r * boardSize + fs.c);
        if (exported.board && exported.board[fs.r]) {
          exported.board[fs.r][fs.c] = FOG_STONE;
        }
        if (exported.turnPlaced && exported.turnPlaced[fs.r]) {
          exported.turnPlaced[fs.r][fs.c] = 0;
        }
      }
    }

    for (let i = 0; i < ghostList.length; i++) {
      const gh = ghostList[i];
      if (!gh) continue;
      if (exported.board && exported.board[gh.r]) {
        exported.board[gh.r][gh.c] = FOG_STONE;
      }
      if (exported.turnPlaced && exported.turnPlaced[gh.r]) {
        exported.turnPlaced[gh.r][gh.c] = 0;
      }
      if (isFogPeeker) {
        peekedForViewer.push({
          r: gh.r,
          c: gh.c,
          owner: gh.owner,
          placedTurn: gh.placedTurn,
          isGhost: true
        });
      } else if (canSeeEntry(gh)) {
        visibleOwnGhosts.push({
          id: gh.id,
          r: gh.r,
          c: gh.c,
          owner: gh.owner,
          placedTurn: gh.placedTurn
        });
      } else {
        maskedKeySet.add(gh.r * boardSize + gh.c);
      }
    }

    exported.mapState.fogHiddenStones = visibleOwnFogStones;
    exported.mapState.fogGhostStones = visibleOwnGhosts;
    exported.peekedFogStones = isFogPeeker ? peekedForViewer : [];
    if (exported.mapState.fogZone) {
      exported.mapState.fogZone.hiddenOtherCount = maskedKeySet.size;
    }

    if (maskedKeySet.size > 0) {
      const keepVisibleCell = (pt) => pt && !maskedKeySet.has(pt.r * boardSize + pt.c);
      exported.tempStones = (exported.tempStones || []).filter(keepVisibleCell);
      exported.walls = (exported.walls || []).filter(keepVisibleCell);
      exported.bombs = (exported.bombs || []).filter(keepVisibleCell);
      exported.stoneImmunities = (exported.stoneImmunities || []).filter(keepVisibleCell);
      exported.mutantStones = (exported.mutantStones || []).filter(keepVisibleCell);
      exported.initialStones = (exported.initialStones || []).filter(keepVisibleCell);
      exported.fakeStones = (exported.fakeStones || []).filter(keepVisibleCell);
      exported.lightningRods = (exported.lightningRods || []).filter(keepVisibleCell);
      exported.lightningRod = exported.lightningRods.length > 0 ? { ...exported.lightningRods[0] } : null;
      exported.anchorStones = (exported.anchorStones || []).filter(keepVisibleCell);
      exported.timeLocks = (exported.timeLocks || []).filter(keepVisibleCell);
      exported.guardianZones = (exported.guardianZones || []).filter(keepVisibleCell);
      exported.thornStones = (exported.thornStones || []).filter(keepVisibleCell);
      exported.permanentFullImmunity = (exported.permanentFullImmunity || []).filter(keepVisibleCell);
      exported.crownStones = (exported.crownStones || []).filter(keepVisibleCell);
      exported.crownStone = exported.crownStones.length > 0 ? { ...exported.crownStones[0] } : null;
      exported.chainedGroups = (exported.chainedGroups || []).filter(
        (g) => g && Array.isArray(g.cells) && g.cells.every(keepVisibleCell)
      );
      if (
        exported.pendingItem &&
        exported.pendingItem.player === viewerColor &&
        exported.pendingItem.type !== 'fog_peek' &&
        Array.isArray(exported.pendingItem.validTargets)
      ) {
        exported.pendingItem.validTargets = exported.pendingItem.validTargets.filter(
          (t) => !t || !Number.isInteger(t.r) || !Number.isInteger(t.c) || keepVisibleCell(t)
        );
      }

      if (exported.lastMove && exported.lastMove.r >= 0 && exported.lastMove.c >= 0) {
        const lk = exported.lastMove.r * boardSize + exported.lastMove.c;
        if (maskedKeySet.has(lk)) {
          exported.lastMove = { ...exported.lastMove, r: -1, c: -1, fogHidden: true };
        }
      }
      if (Array.isArray(exported.moveHistory)) {
        exported.moveHistory = exported.moveHistory.map((m) => {
          if (m && m.r >= 0 && m.c >= 0 && maskedKeySet.has(m.r * boardSize + m.c)) {
            return { ...m, r: -1, c: -1, fogHidden: true };
          }
          return m;
        });
      }
      if (sanitizedLastEvent && sanitizedLastEvent.move && sanitizedLastEvent.move.r >= 0 && sanitizedLastEvent.move.c >= 0) {
        const ek = sanitizedLastEvent.move.r * boardSize + sanitizedLastEvent.move.c;
        if (maskedKeySet.has(ek)) {
          sanitizedLastEvent = {
            ...sanitizedLastEvent,
            move: { ...sanitizedLastEvent.move, r: -1, c: -1, fogHidden: true }
          };
        }
      }
      if (sanitizedLastEvent && Array.isArray(sanitizedLastEvent.intermediateMoves)) {
        const visibleMoves = sanitizedLastEvent.intermediateMoves.filter((mv) => {
          if (!mv || !mv.from || !mv.to) return false;
          const fk = mv.from.r * boardSize + mv.from.c;
          const tk = mv.to.r * boardSize + mv.to.c;
          return !maskedKeySet.has(fk) && !maskedKeySet.has(tk);
        });
        sanitizedLastEvent = {
          ...sanitizedLastEvent,
          intermediateMoves: visibleMoves
        };
      }
      if (!isFogPeeker && exported.lastItemEvent && exported.lastItemEvent.triggerPos) {
        const tp = exported.lastItemEvent.triggerPos;
        if (Number.isInteger(tp.r) && Number.isInteger(tp.c) && maskedKeySet.has(tp.r * boardSize + tp.c)) {
          const prevDetail = exported.lastItemEvent.detail;
          const cleanDetail = prevDetail && Number.isInteger(prevDetail.r) && Number.isInteger(prevDetail.c) && maskedKeySet.has(prevDetail.r * boardSize + prevDetail.c)
            ? { ...prevDetail, r: -1, c: -1 }
            : prevDetail;
          exported.lastItemEvent = {
            ...exported.lastItemEvent,
            triggerPos: null,
            detail: cleanDetail
          };
        }
      }
    }
  }
  if (!isFogPeeker) {
    exported.fogPeekPlayer = null;
  }

  if (Array.isArray(exported.logs)) {
    exported.logs = exported.logs
      .filter((entry) => {
        if (!entry || !entry.secretOwnerOnly) return true;
        return Boolean(exported.gameOver || (viewerColor && entry.player === viewerColor));
      })
      .map((entry) => {
        if (!entry || !entry.fogSelfText) return entry;
        const isMine = Boolean(viewerColor && entry.player === viewerColor);
        const canRevealLog = Boolean(
          exported.gameOver ||
          isFogPeeker ||
          (isMine && (!hasActiveFog || curMoveCount === entry.moveNumber))
        );
        if (canRevealLog) {
          return { id: entry.id, kind: entry.kind, moveNumber: entry.moveNumber, player: entry.player, text: entry.fogSelfText };
        }
        return { id: entry.id, kind: entry.kind, moveNumber: entry.moveNumber, player: entry.player, text: entry.text };
      });
  }

  let sanitizedCardDraw = null;
  if (room.phase === 'card_draw' && room.cardDraw) {
    const cd = room.cardDraw;
    const isRevealed = cd.stage === 'revealed';
    const myParticipant = socketId
      ? cd.participants.find((p) => !p.isAI && p.socketId === socketId)
      : null;
    const pickedBy = cd.claims.map((pid) => {
      if (!pid) return null;
      const owner = cd.participants.find((p) => p.id === pid);
      return owner
        ? {
            id: owner.id,
            nickname: owner.nickname,
            isAI: Boolean(owner.isAI),
            drawnColor: isRevealed ? owner.drawnColor : null,
            drawnTrait: isRevealed && cd.traitsEnabled ? (owner.drawnTrait || null) : null
          }
        : null;
    });
    sanitizedCardDraw = {
      stage: cd.stage,
      playerCount: 3,
      traitsEnabled: Boolean(cd.traitsEnabled),
      deadline: cd.deadline,
      myParticipantId: myParticipant ? myParticipant.id : null,
      revealedColors: isRevealed ? [...cd.deck] : [null, null, null],
      revealedTraits: isRevealed && cd.traitsEnabled && Array.isArray(cd.traitDeck) ? [...cd.traitDeck] : [null, null, null],
      pickedBy,
      participants: cd.participants.map((p) => ({
        id: p.id,
        nickname: p.nickname,
        isAI: Boolean(p.isAI),
        picked: p.pickedCardIdx !== null,
        pickedCardIdx: p.pickedCardIdx,
        drawnColor: isRevealed ? p.drawnColor : null,
        drawnTrait: isRevealed && cd.traitsEnabled ? (p.drawnTrait || null) : null
      }))
    };
  }

  return {
    viewerColor,
    isHost: Boolean(socketId && getHostSocketId(room) === socketId),
    room: {
      code: room.code,
      isPublic: Boolean(room.isPublic),
      phase: room.phase,
      slots: sanitizedSlots,
      spectatorCount: room.spectators.size,
      humanCount: getHumanPlayerCount(room),
      scores: { ...room.scores },
      difficulty: room.difficulty,
      mapOption: room.mapOption || 'random',
      activeMapId: room.activeMapId || 'none',
      traitsEnabled: Boolean(room.traitsEnabled),
      turnDeadline: room.turnDeadline,
      turnDurationMs: room.turnDurationMs || TURN_TIME_LIMIT_MS,
      cardDraw: sanitizedCardDraw,
      serverNow: Date.now()
    },
    gameState: exported,
    personalAlerts: {
      forced: forcedAlert,
      defense: null
    },
    lastEvent: sanitizedLastEvent
  };
}

function broadcastState(room, lastEvent = room.lastEvent) {
  if (!room || !rooms.has(room.code)) return;
  if (lastEvent) {
    room.lastEvent = lastEvent;
  }

  for (let i = 0; i < PLAYER_COLORS.length; i++) {
    const c = PLAYER_COLORS[i];
    const slot = room.slots[c];
    if (slot && !slot.isAI && slot.socketId) {
      io.to(slot.socketId).emit('state_update', getStateForPlayer(room, c, slot.socketId, room.lastEvent));
    }
  }

  for (const sid of room.spectators.keys()) {
    io.to(sid).emit('state_update', getStateForPlayer(room, null, sid, room.lastEvent));
  }
}

function finalizeTurnResult(room, actor, res, isPlacement) {
  if (!room || !rooms.has(room.code)) return;
  if (res.gameOver) {
    room.phase = 'finished';
    if (res.winner) {
      room.scores[res.winner] += 1;
    }
    clearAITimer(room);
    clearTurnTimer(room);
    scheduleFinishedIdleTimer(room);
    try {
      const playersMeta = {};
      for (let i = 0; i < PLAYER_COLORS.length; i++) {
        const c = PLAYER_COLORS[i];
        const s = room.slots[c];
        if (s) {
          playersMeta[c === BLACK ? 'black' : (c === WHITE ? 'white' : 'blue')] = {
            isAI: Boolean(s.isAI),
            isDisconnectedAI: Boolean(s.isDisconnectedAI)
          };
        }
      }
      recordMatchRecord(
        room.game.getMatchSummary({
          source: 'online',
          difficulty: room.difficulty,
          players: playersMeta
        })
      );
    } catch (err) {
      console.error('Failed to record online match stats:', err);
    }
    broadcastPublicRooms();
  } else {
    scheduleTurnTimerIfNeeded(room, Boolean(res.freeAction));
  }

  room.eventSeq += 1;
  const payload = {
    seq: room.eventSeq,
    type: isPlacement ? 'move' : 'item_apply',
    actor,
    actorName: getSlotName(room, actor),
    isPlacement,
    freeAction: Boolean(res.freeAction),
    move: res.move || null,
    gameOver: Boolean(res.gameOver),
    winner: res.winner || null,
    winType: res.winType || null,
    penaltyPlayer: null,
    shrinkEvent: res.shrinkEvent || null,
    mapEvent: res.mapEvent || null,
    itemEvent: res.itemEvent || null,
    acquiredItem: res.acquiredItem || null,
    spawnedItem: res.spawnedItem || null,
    spawnedItems: res.spawnedItems || (res.spawnedItem ? [res.spawnedItem] : []),
    overclockMutations: res.overclockMutations || [],
    thunderCloudStrikes: res.thunderCloudStrikes || [],
    emberStrikes: res.emberStrikes || [],
    calamityStrikes: res.calamityStrikes || [],
    bombExplosions: res.bombExplosions || [],
    mineExplosion: res.mineExplosion || null,
    mimicTrap: res.mimicTrap || null,
    combatTriggers: res.combatTriggers || [],
    traitEvents: res.traitEvents || [],
    crownEvents: res.crownEvents || [],
    skippedTurnPlayers: res.skippedTurnPlayers || [],
    bonusPlacement: res.bonusPlacement || null,
    mutantSpawned: res.mutantSpawned || null,
    mutantShifts: res.mutantShifts || [],
    expiredTempStones: res.expiredTempStones || [],
    timeoutAiReplaced: res._timeoutAiReplaced || null,
    globalItemBanner: buildGlobalItemBanner(room, actor, res)
  };

  broadcastState(room, payload);
  scheduleAIIfNeeded(room);
}

function executeServerAIMove(room) {
  if (!room || !rooms.has(room.code)) return;
  room.aiTimer = null;
  if (room.phase !== 'playing' || room.game.gameOver) return;

  const activePlayer = getActiveActionPlayer(room);
  const activeSlot = room.slots[activePlayer];
  if (!activeSlot || !activeSlot.isAI) return;

  if (room.game.pendingBonusPlacements) {
    let pick = chooseAIBonusPlacement(room.game, room.difficulty);
    if (!pick) {
      const valid = room.game.getValidBonusPlacementTargets();
      pick = valid.length > 0 ? valid[0] : null;
    }
    if (pick) {
      const res = room.game.applyBonusPlacement(pick.r, pick.c);
      if (res && res.ok) {
        finalizeTurnResult(room, activePlayer, res, false);
        return;
      }
    }
    return;
  }

  if (room.game.pendingItem) {
    const curPending = room.game.pendingItem;
    let action = chooseAIItemAction(room.game, room.difficulty);
    if (!action) {
      if (curPending.type === 'swap') {
        const pairs = room.game.getValidSwapPairs(activePlayer);
        action = pairs.length > 0 ? { own: pairs[0].own, opp: { r: pairs[0].opp.r, c: pairs[0].opp.c } } : null;
      } else if (curPending.type === 'line_laser') {
        const anchor = curPending.selectedAnchor || {
          r: room.game.safeZone.minRow,
          c: room.game.safeZone.minCol
        };
        action = { anchor, axis: 'horizontal' };
      } else if (curPending.type === 'force_target' && curPending.overclocked) {
        const targets = curPending.validTargets || [];
        if (curPending.step === 2) {
          action = targets[0] || null;
        } else if (targets.length > 0) {
          const first = targets[0];
          const next2 = room.game.getNextPlayer(room.game.getNextPlayer(activePlayer));
          const secList = next2 !== activePlayer
            ? room.game.getValidItemTargets('force_target', activePlayer, null, { targetPlayer: next2, exclude: first })
            : [];
          action = secList.length > 0 ? { first, second: secList[0] } : { first };
        }
      } else if (curPending.type === 'gust_blow') {
        const vt = curPending.validTargets && curPending.validTargets[0];
        const sc = curPending.selectedCenter || vt || { r: room.game.safeZone.minRow, c: room.game.safeZone.minCol };
        const dList = vt && Array.isArray(vt.dirs) && vt.dirs.length > 0 ? vt.dirs : ['right', 'left', 'down', 'up'];
        action = { center: { r: sc.r, c: sc.c }, dir: dList[0] };
      } else if (curPending.type === 'ice_slide') {
        const vt = curPending.validTargets && curPending.validTargets[0];
        const st = curPending.selectedSlideStone || vt;
        const dList = vt && Array.isArray(vt.dirs) && vt.dirs.length > 0 ? vt.dirs : ['right', 'left', 'down', 'up'];
        action = st ? { from: { r: st.r, c: st.c }, dir: dList[0] } : null;
      } else if (curPending.type === 'chain_curse') {
        const vts = curPending.validTargets || [];
        action = vts.length >= 2 ? { cells: [vts[0], vts[1]] } : null;
      } else if (curPending.type === 'time_lock') {
        const vts = curPending.validTargets || [];
        action = vts.length > 0 ? { cells: [vts[0]] } : null;
      } else if (curPending.type === 'mimic_box') {
        const vts = curPending.validTargets || [];
        action = curPending.mimicLatentMode
          ? { latentAmbush: true, fakeCell: vts[0] || null }
          : (vts.length > 0 ? { cells: [vts[0]] } : null);
      } else if (curPending.type === 'cataclysm_swap' && curPending.cataclysmShuffled) {
        action = { finishNudge: true };
      } else if (curPending.validTargets && curPending.validTargets.length > 0) {
        action = curPending.validTargets[0];
      }
    }
    if (action) {
      if (curPending.type === 'cataclysm_swap' && curPending.overclocked && !curPending.cataclysmShuffled) {
        const sel = room.game.selectPendingStep(action);
        if (sel.ok) {
          if (sel.awaitingItemTarget === false || sel.itemEvent || sel.gameOver) {
            finalizeTurnResult(room, activePlayer, sel, false);
            return;
          }
          room.eventSeq += 1;
          scheduleTurnTimerIfNeeded(room, true);
          broadcastState(room, {
            seq: room.eventSeq,
            type: 'item_step',
            actor: activePlayer,
            intermediateMoves: Array.isArray(sel.intermediateMoves) ? sel.intermediateMoves : null,
            intermediateCenter: sel.intermediateCenter || null,
            globalItemBanner: null
          });
          scheduleAIIfNeeded(room);
          return;
        }
      } else {
        const res = room.game.applyPendingItem(action);
        if (res.ok) {
          if (res.awaitingItemTarget) {
            room.eventSeq += 1;
            broadcastState(room, {
              seq: room.eventSeq,
              type: 'item_activate',
              actor: activePlayer,
              actorName: getSlotName(room, activePlayer),
              isPlacement: false,
              freeAction: false,
              awaitingItemTarget: true,
              sourceSlot: res.sourceSlot || 'normal',
              overclocked: Boolean(res.overclocked),
              move: null,
              gameOver: false,
              itemEvent: null,
              globalItemBanner: buildGlobalItemBanner(room, activePlayer, res)
            });
            scheduleAIIfNeeded(room);
            return;
          }
          finalizeTurnResult(room, activePlayer, res, false);
          return;
        }
      }
    }
    // Failsafe: cancel stuck pending item so AI never stalls
    if (room.game.pendingItem && room.game.pendingItem.fromHeld) {
      room.game.cancelPendingItem(activePlayer);
      scheduleAIIfNeeded(room);
    }
    return;
  }

  const aiSlotDecision = chooseAIHeldItemSlot(room.game, activePlayer, room.difficulty);
  if (aiSlotDecision && aiSlotDecision.action === 'transfer') {
    const trRes = room.game.transferHeldToOverclock(activePlayer);
    if (trRes.ok) {
      room.eventSeq += 1;
      broadcastState(room, {
        seq: room.eventSeq,
        type: 'item_transfer',
        actor: activePlayer,
        actorName: getSlotName(room, activePlayer),
        transferredType: trRes.type
      });
      scheduleAIIfNeeded(room);
      return;
    }
  }

  if (aiSlotDecision && aiSlotDecision.action === 'activate') {
    const actRes = room.game.activateHeldItem(activePlayer, aiSlotDecision.slot);
    if (actRes.ok) {
      if (!actRes.awaitingItemTarget) {
        finalizeTurnResult(room, activePlayer, actRes, false);
        return;
      }
      room.eventSeq += 1;
      broadcastState(room, {
        seq: room.eventSeq,
        type: 'item_activate',
        actor: activePlayer,
        actorName: getSlotName(room, activePlayer),
        isPlacement: false,
        freeAction: Boolean(actRes.freeAction),
        awaitingItemTarget: true,
        sourceSlot: actRes.sourceSlot || aiSlotDecision.slot,
        overclocked: Boolean(actRes.overclocked),
        move: null,
        gameOver: false,
        itemEvent: actRes.itemEvent || null,
        globalItemBanner: buildGlobalItemBanner(room, activePlayer, actRes)
      });
      scheduleAIIfNeeded(room);
      return;
    }
  }

  const move = chooseAIMove(room.game, room.difficulty);
  if (!move) return;
  const res = room.game.placeStone(move.r, move.c);
  if (res.ok) {
    finalizeTurnResult(room, activePlayer, res, true);
  }
}

function scheduleAIIfNeeded(room) {
  if (!room || !rooms.has(room.code)) return;
  clearAITimer(room);
  if (room.phase !== 'playing' || room.game.gameOver) return;
  if (getHumanPlayerCount(room) === 0) return;

  const activePlayer = getActiveActionPlayer(room);
  const activeSlot = room.slots[activePlayer];
  if (!activeSlot || !activeSlot.isAI) return;

  room.aiTimer = setTimeout(() => executeServerAIMove(room), AI_DELAY_MS);
}

function resetRoomToWaiting(room) {
  if (!room) return;
  clearAITimer(room);
  clearTurnTimer(room);
  clearCardDrawTimers(room);
  clearWaitingIdleTimer(room);
  room.cardDraw = null;
  room.hostSocketId = null;
  room.phase = 'waiting';
  room.activeMapId = 'none';
  room.slots = { [BLACK]: null, [WHITE]: null, [BLUE]: null };
  room.consecutiveTimeouts = { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 };
  room.lastEvent = null;
  room.game = new OmokGame({ playerCount: 3, balanceRules: true, mapOption: room.mapOption });
  scheduleWaitingIdleTimer(room);
}

function resetPlayerConsecutiveTimeout(room, color) {
  if (!room || !color) return;
  if (!room.consecutiveTimeouts) {
    room.consecutiveTimeouts = { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 };
  }
  room.consecutiveTimeouts[color] = 0;
}

function destroyRoomIfEmpty(room) {
  if (!room) return false;
  if (getHumanPlayerCount(room) === 0 && room.spectators.size === 0) {
    clearAITimer(room);
    clearTurnTimer(room);
    clearCardDrawTimers(room);
    clearWaitingIdleTimer(room);
    clearFinishedIdleTimer(room);
    rooms.delete(room.code);
    return true;
  }
  return false;
}

function fillMissingSlotsWithAI(room) {
  for (let i = 0; i < PLAYER_COLORS.length; i++) {
    const c = PLAYER_COLORS[i];
    if (!room.slots[c]) {
      room.slots[c] = {
        color: c,
        socketId: null,
        nickname: `AI 봇 ${c}`,
        baseNickname: `AI 봇 ${c}`,
        isAI: true,
        isDisconnectedAI: false
      };
    }
  }
}

function assignRemainingDrawCardsAuto(cd) {
  if (!cd) return;
  const openIndices = [];
  for (let i = 0; i < cd.claims.length; i++) {
    if (cd.claims[i] === null) openIndices.push(i);
  }
  const shuffledOpen = shuffleArray(openIndices);
  for (let i = 0; i < cd.participants.length; i++) {
    const p = cd.participants[i];
    if (p.pickedCardIdx === null && shuffledOpen.length > 0) {
      const idx = shuffledOpen.shift();
      p.pickedCardIdx = idx;
      cd.claims[idx] = p.id;
    }
  }
}

function finishOnlineCardDrawAndStart(room) {
  if (!room || !rooms.has(room.code)) return;
  if (room.phase !== 'card_draw') return;
  clearCardDrawTimers(room);
  const traitsEnabled = Boolean(room.cardDraw ? room.cardDraw.traitsEnabled : room.traitsEnabled);
  const assignedTraits = room.cardDraw && room.cardDraw.assignedTraits
    ? { ...room.cardDraw.assignedTraits }
    : null;
  room.cardDraw = null;
  room.phase = 'playing';
  room.consecutiveTimeouts = { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 };
  syncGamePlayerNames(room);
  room.game.reset({
    playerCount: 3,
    balanceRules: true,
    traitsEnabled,
    playerTraits: traitsEnabled ? assignedTraits : null,
    mapOption: room.mapOption || 'random',
    mapId: room.activeMapId || resolveMapId(room.mapOption || 'random'),
    playerNames: {
      [BLACK]: getSlotName(room, BLACK),
      [WHITE]: getSlotName(room, WHITE),
      [BLUE]: getSlotName(room, BLUE)
    }
  });
  room.eventSeq += 1;
  scheduleTurnTimerIfNeeded(room);
  broadcastState(room, { seq: room.eventSeq, type: 'game_start' });
  scheduleAIIfNeeded(room);
  broadcastPublicRooms();
}

function revealOnlineCardDraw(room) {
  if (!room || !rooms.has(room.code)) return;
  if (room.phase !== 'card_draw' || !room.cardDraw || room.cardDraw.stage === 'revealed') return;
  clearCardDrawTimers(room);
  const cd = room.cardDraw;
  assignRemainingDrawCardsAuto(cd);
  cd.stage = 'revealed';

  const nextSlots = { [BLACK]: null, [WHITE]: null, [BLUE]: null };
  const nextScores = { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 };
  const assignedTraits = { [BLACK]: null, [WHITE]: null, [BLUE]: null };
  for (let i = 0; i < cd.participants.length; i++) {
    const p = cd.participants[i];
    const drawnColor = cd.deck[p.pickedCardIdx];
    const drawnTrait = cd.traitsEnabled && Array.isArray(cd.traitDeck)
      ? (cd.traitDeck[p.pickedCardIdx] || null)
      : null;
    p.drawnColor = drawnColor;
    p.drawnTrait = drawnTrait;
    assignedTraits[drawnColor] = drawnTrait;
    nextSlots[drawnColor] = {
      color: drawnColor,
      socketId: p.socketId,
      clientId: p.clientId || '',
      nickname: p.nickname,
      baseNickname: p.baseNickname,
      originalNickname: p.originalNickname || p.baseNickname || p.nickname,
      wasHost: Boolean(p.wasHost),
      isAI: Boolean(p.isAI),
      isDisconnectedAI: Boolean(p.isDisconnectedAI)
    };
    nextScores[drawnColor] = p.score || 0;
  }
  cd.assignedTraits = assignedTraits;
  room.slots = nextSlots;
  room.scores = nextScores;
  syncGamePlayerNames(room);

  room.eventSeq += 1;
  broadcastState(room, { seq: room.eventSeq, type: 'card_draw_reveal' });

  room.cardDrawRevealTimer = setTimeout(() => {
    room.cardDrawRevealTimer = null;
    finishOnlineCardDrawAndStart(room);
  }, 2600);
}

function advanceOnlineCardDraw(room) {
  if (!room || !rooms.has(room.code)) return;
  if (room.phase !== 'card_draw' || !room.cardDraw || room.cardDraw.stage !== 'picking') return;
  const cd = room.cardDraw;
  const allClaimed = cd.claims.every((c) => c !== null);
  if (allClaimed) {
    revealOnlineCardDraw(room);
    return;
  }

  const allHumansPicked = cd.participants.every((p) => p.isAI || p.pickedCardIdx !== null);
  if (allHumansPicked) {
    if (room.cardDrawAiTimer === null) {
      room.cardDrawAiTimer = setTimeout(() => {
        room.cardDrawAiTimer = null;
        if (rooms.has(room.code) && room.phase === 'card_draw' && room.cardDraw && room.cardDraw.stage === 'picking') {
          revealOnlineCardDraw(room);
        }
      }, 420);
    }
  }

  room.eventSeq += 1;
  broadcastState(room, { seq: room.eventSeq, type: 'card_draw_pick' });
}

function startOnlineCardDraw(room) {
  if (!room || !rooms.has(room.code)) return;
  clearWaitingIdleTimer(room);
  clearFinishedIdleTimer(room);
  clearAITimer(room);
  clearTurnTimer(room);
  clearCardDrawTimers(room);
  fillMissingSlotsWithAI(room);

  const participants = PLAYER_COLORS.map((c, idx) => {
    const slot = room.slots[c];
    return {
      id: idx + 1,
      prevColor: c,
      score: room.scores[c] || 0,
      nickname: slot.nickname,
      baseNickname: slot.baseNickname || slot.nickname,
      originalNickname: slot.originalNickname || slot.baseNickname || slot.nickname,
      clientId: slot.clientId || '',
      wasHost: Boolean(slot.wasHost || (slot.socketId && room.hostSocketId === slot.socketId)),
      socketId: slot.socketId || null,
      isAI: Boolean(slot.isAI),
      isDisconnectedAI: Boolean(slot.isDisconnectedAI),
      pickedCardIdx: null,
      drawnColor: null,
      drawnTrait: null
    };
  });

  room.phase = 'card_draw';
  room.consecutiveTimeouts = { [BLACK]: 0, [WHITE]: 0, [BLUE]: 0 };
  room.activeMapId = resolveMapId(room.mapOption || 'random');
  const traitsEnabled = Boolean(room.traitsEnabled);
  room.game.reset({
    playerCount: 3,
    balanceRules: true,
    traitsEnabled,
    deferTraits: true,
    mapOption: room.mapOption || 'random',
    mapId: room.activeMapId,
    playerNames: {
      [BLACK]: getSlotName(room, BLACK),
      [WHITE]: getSlotName(room, WHITE),
      [BLUE]: getSlotName(room, BLUE)
    }
  });

  room.cardDraw = {
    stage: 'picking',
    traitsEnabled,
    deck: shuffleArray(PLAYER_COLORS),
    traitDeck: traitsEnabled ? drawRandomTraits(3) : [null, null, null],
    assignedTraits: null,
    participants,
    claims: [null, null, null],
    deadline: Date.now() + 12000
  };

  room.cardDrawDeadlineTimer = setTimeout(() => {
    room.cardDrawDeadlineTimer = null;
    if (rooms.has(room.code) && room.phase === 'card_draw' && room.cardDraw && room.cardDraw.stage === 'picking') {
      revealOnlineCardDraw(room);
    }
  }, 12000);

  room.eventSeq += 1;
  broadcastState(room, { seq: room.eventSeq, type: 'card_draw_start' });
  broadcastPublicRooms();
}

function sanitizeClientId(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, 64);
}

function normalizeNicknameInput(rawName) {
  return sanitizeNickname(rawName).nickname;
}

function findDisconnectedReclaimColor(room, clientId) {
  if (!room || !clientId) return null;
  for (let i = 0; i < PLAYER_COLORS.length; i++) {
    const c = PLAYER_COLORS[i];
    const slot = room.slots[c];
    if (slot && slot.isDisconnectedAI && slot.clientId && slot.clientId === clientId) {
      return c;
    }
  }
  return null;
}

function leaveRoom(socket, options = {}) {
  const { isDisconnect = false, silent = false } = options;
  const room = getSocketRoom(socket.id);
  if (!room) return;

  socketToRoom.delete(socket.id);
  socket.leave(room.code);

  const role = findSocketRole(room, socket.id);
  if (!role) {
    if (destroyRoomIfEmpty(room)) {
      broadcastPublicRooms();
    }
    return;
  }

  if (role.isSpectator) {
    room.spectators.delete(socket.id);
    if (!destroyRoomIfEmpty(room)) {
      broadcastState(room);
    }
    broadcastPublicRooms();
    if (!isDisconnect && !silent) {
      socket.emit('left_room', { roomCode: room.code });
    }
    return;
  }

  const c = role.color;
  const oldSlot = role.slot;

  if (room.phase === 'waiting') {
    const wasWaitingHost = room.hostSocketId === socket.id;
    room.slots[c] = null;
    compactWaitingLobby(room);
    if (!destroyRoomIfEmpty(room)) {
      if (wasWaitingHost) {
        room.hostSocketId = null;
      }
      const newHostSid = getHostSocketId(room);
      let newHostNickname = '';
      if (wasWaitingHost && newHostSid) {
        for (let i = 0; i < PLAYER_COLORS.length; i++) {
          const s = room.slots[PLAYER_COLORS[i]];
          if (s && s.socketId === newHostSid) {
            newHostNickname = s.nickname;
            break;
          }
        }
      }
      room.eventSeq += 1;
      broadcastState(room, {
        seq: room.eventSeq,
        type: 'leave',
        nickname: oldSlot.nickname,
        hostChanged: Boolean(wasWaitingHost && newHostSid),
        newHostNickname
      });
    }
    broadcastPublicRooms();
    if (!isDisconnect && !silent) {
      socket.emit('left_room', { roomCode: room.code });
    }
    return;
  }

  const remainingHumans = getHumanPlayerCount(room) - 1;
  if (remainingHumans <= 0 && room.spectators.size === 0) {
    destroyRoomIfEmpty(room);
    broadcastPublicRooms();
    if (!isDisconnect && !silent) {
      socket.emit('left_room', { roomCode: room.code });
    }
    return;
  }

  const wasHost = room.hostSocketId === socket.id;
  const originalNickname = oldSlot.originalNickname || oldSlot.nickname;
  const oldClientId = oldSlot.clientId || '';

  if (room.phase === 'card_draw') {
    room.slots[c] = {
      color: c,
      socketId: null,
      clientId: oldClientId,
      nickname: `${originalNickname} (AI 대리)`,
      baseNickname: oldSlot.baseNickname,
      originalNickname,
      wasHost,
      isAI: true,
      isDisconnectedAI: true
    };
    if (room.cardDraw) {
      const dp = room.cardDraw.participants.find((item) => item.socketId === socket.id);
      if (dp) {
        dp.socketId = null;
        dp.clientId = oldClientId;
        dp.wasHost = wasHost;
        dp.isAI = true;
        dp.isDisconnectedAI = true;
        dp.originalNickname = originalNickname;
        dp.nickname = `${originalNickname} (AI 대리)`;
      }
    }
    syncGamePlayerNames(room);
    if (room.cardDraw && room.cardDraw.stage === 'picking') {
      advanceOnlineCardDraw(room);
    } else {
      broadcastState(room);
    }
    broadcastPublicRooms();
  } else if (room.phase === 'playing') {
    room.slots[c] = {
      color: c,
      socketId: null,
      clientId: oldClientId,
      nickname: `${originalNickname} (AI 대리)`,
      baseNickname: oldSlot.baseNickname,
      originalNickname,
      wasHost,
      isAI: true,
      isDisconnectedAI: true
    };
    syncGamePlayerNames(room);
    room.game._addLog(
      'system',
      `🤖 ${PLAYER_META[c].short}(${originalNickname})님 연결 종료 → AI 대리 모드로 전환`,
      { player: c }
    );
    room.eventSeq += 1;
    scheduleTurnTimerIfNeeded(room, true);
    broadcastState(room, { seq: room.eventSeq, type: 'player_ai_sub', player: c });
    scheduleAIIfNeeded(room);
    broadcastPublicRooms();
  } else {
    room.slots[c] = {
      color: c,
      socketId: null,
      clientId: oldClientId,
      nickname: `${originalNickname} (이탈)`,
      baseNickname: oldSlot.baseNickname,
      originalNickname,
      wasHost,
      isAI: true,
      isDisconnectedAI: true
    };
    syncGamePlayerNames(room);
    broadcastState(room);
    broadcastPublicRooms();
  }

  if (!isDisconnect && !silent) {
    socket.emit('left_room', { roomCode: room.code });
  }
}

function joinRoom(room, socket, rawPayload = {}) {
  const payload = normalizePayload(rawPayload);
  if (!room || !rooms.has(room.code)) {
    socket.emit('action_error', { reason: 'room_not_found', message: '해당 방을 찾을 수 없습니다.' });
    return;
  }

  const prevRoomCode = socketToRoom.get(socket.id);
  if (prevRoomCode && prevRoomCode !== room.code) {
    leaveRoom(socket, { silent: true });
  }

  const existing = findSocketRole(room, socket.id);
  if (existing) {
    socket.emit('join_accepted', {
      roomCode: room.code,
      isPublic: Boolean(room.isPublic),
      nickname: existing.isSpectator ? existing.spectator.nickname : existing.slot.nickname,
      assignedColor: existing.color,
      isSpectator: existing.isSpectator,
      reclaimed: false,
      chatHistory: room.chatHistory.slice(-40)
    });
    socket.emit('state_update', getStateForPlayer(room, existing.color, socket.id));
    return;
  }

  const clientId = sanitizeClientId(payload.clientId);
  let assignedColor = null;
  let isSpectator = false;
  let reclaimed = false;
  let finalNickname = '';
  let nicknameNotice = '';

  if (room.phase === 'waiting') {
    const nickRes = makeUniqueNickname(room, payload.nickname, socket.id);
    const { baseNickname, nickname } = nickRes;
    if (nickRes.filtered) {
      nicknameNotice = nickRes.filterReason === 'reserved'
        ? '운영자 사칭 예약어는 사용할 수 없어 기본 닉네임(플레이어)으로 변경되었습니다.'
        : '부적절한 표현이 포함되어 기본 닉네임(플레이어)으로 변경되었습니다.';
    }
    finalNickname = nickname;
    for (let i = 0; i < PLAYER_COLORS.length; i++) {
      const c = PLAYER_COLORS[i];
      if (!room.slots[c]) {
        assignedColor = c;
        room.slots[c] = {
          color: c,
          socketId: socket.id,
          clientId,
          nickname,
          baseNickname,
          originalNickname: nickname,
          wasHost: false,
          isAI: false,
          isDisconnectedAI: false
        };
        if (!room.hostSocketId) {
          room.hostSocketId = socket.id;
        }
        break;
      }
    }
    if (!assignedColor) {
      isSpectator = true;
      room.spectators.set(socket.id, { socketId: socket.id, clientId, nickname, baseNickname });
    }
  } else {
    const reclaimColor = findDisconnectedReclaimColor(room, clientId);
    if (reclaimColor) {
      const oldSlot = room.slots[reclaimColor];
      const restoredName = oldSlot.originalNickname || oldSlot.baseNickname || normalizeNicknameInput(payload.nickname);
      const restoredBase = oldSlot.baseNickname || restoredName;
      assignedColor = reclaimColor;
      reclaimed = true;
      finalNickname = restoredName;
      room.slots[reclaimColor] = {
        color: reclaimColor,
        socketId: socket.id,
        clientId: clientId || oldSlot.clientId || '',
        nickname: restoredName,
        baseNickname: restoredBase,
        originalNickname: restoredName,
        wasHost: false,
        isAI: false,
        isDisconnectedAI: false
      };

      if (oldSlot.wasHost || !room.hostSocketId) {
        room.hostSocketId = socket.id;
      }

      if (room.phase === 'card_draw' && room.cardDraw && Array.isArray(room.cardDraw.participants)) {
        const dp = room.cardDraw.participants.find(
          (item) =>
            item.isDisconnectedAI &&
            ((clientId && item.clientId === clientId) ||
              item.prevColor === reclaimColor ||
              item.drawnColor === reclaimColor)
        );
        if (dp) {
          dp.socketId = socket.id;
          dp.clientId = clientId || dp.clientId || '';
          dp.isAI = false;
          dp.isDisconnectedAI = false;
          dp.wasHost = false;
          dp.nickname = restoredName;
          dp.baseNickname = restoredBase;
          dp.originalNickname = restoredName;
        }
      }

      syncGamePlayerNames(room);

      if (room.phase === 'playing' && !room.game.gameOver) {
        const activePlayer = getActiveActionPlayer(room);
        if (activePlayer === reclaimColor) {
          clearAITimer(room);
          scheduleTurnTimerIfNeeded(room, true);
        }
        room.game._addLog(
          'system',
          `🔄 ${PLAYER_META[reclaimColor].short}(${restoredName})님 재접속 → AI 대리 해제 및 플레이 복귀!`,
          { player: reclaimColor }
        );
      }
    } else {
      const nickRes = makeUniqueNickname(room, payload.nickname, socket.id);
      const { baseNickname, nickname } = nickRes;
      if (nickRes.filtered) {
        nicknameNotice = nickRes.filterReason === 'reserved'
          ? '운영자 사칭 예약어는 사용할 수 없어 기본 닉네임(플레이어)으로 변경되었습니다.'
          : '부적절한 표현이 포함되어 기본 닉네임(플레이어)으로 변경되었습니다.';
      }
      finalNickname = nickname;
      isSpectator = true;
      room.spectators.set(socket.id, { socketId: socket.id, clientId, nickname, baseNickname });
    }
  }

  socket.join(room.code);
  socketToRoom.set(socket.id, room.code);

  syncGamePlayerNames(room);
  socket.emit('join_accepted', {
    roomCode: room.code,
    isPublic: Boolean(room.isPublic),
    nickname: finalNickname,
    assignedColor,
    isSpectator,
    reclaimed,
    nicknameNotice,
    chatHistory: room.chatHistory.slice(-40)
  });

  room.eventSeq += 1;
  broadcastState(room, {
    seq: room.eventSeq,
    type: reclaimed ? 'player_reclaim' : 'join',
    player: reclaimed ? assignedColor : undefined,
    nickname: finalNickname,
    assignedColor,
    isSpectator
  });
  broadcastPublicRooms();
}

function normalizePayload(raw) {
  return raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
}

function safeSocketOn(socket, eventName, handler) {
  socket.on(eventName, (rawPayload) => {
    try {
      handler(normalizePayload(rawPayload));
    } catch (err) {
      console.error(`[socket:${eventName}] unhandled error:`, err && err.message ? err.message : err);
      if (eventName !== 'disconnect') {
        socket.emit('action_error', {
          reason: 'invalid_request',
          message: '요청을 처리하는 중 오류가 발생했습니다.'
        });
      }
    }
  });
}

io.on('connection', (socket) => {
  socket.use((packet, next) => {
    try {
      const eventName = Array.isArray(packet) && typeof packet[0] === 'string' ? packet[0] : '';
      if (IS_PRODUCTION && DEBUG_EVENT_PATTERN.test(eventName)) {
        socket.emit('action_error', {
          reason: 'debug_disabled_in_prod',
          message: '프로덕션 환경에서는 디버그/테스트 이벤트를 사용할 수 없습니다.'
        });
        return;
      }
      if (!checkSocketRateLimit(socket, eventName)) {
        return;
      }
      next();
    } catch (err) {
      console.error('[socket:middleware] unhandled error:', err && err.message ? err.message : err);
      socket.emit('action_error', {
        reason: 'invalid_request',
        message: '요청을 처리하는 중 오류가 발생했습니다.'
      });
    }
  });

  socket.emit('rooms_update', {
    rooms: getPublicRoomList(),
    waitingPublicCount: getWaitingPublicRoomCount(),
    maxWaitingPublicRooms: MAX_WAITING_PUBLIC_ROOMS
  });

  safeSocketOn(socket, 'list_rooms', () => {
    socket.emit('rooms_update', {
      rooms: getPublicRoomList(),
      waitingPublicCount: getWaitingPublicRoomCount(),
      maxWaitingPublicRooms: MAX_WAITING_PUBLIC_ROOMS
    });
  });

  safeSocketOn(socket, 'create_room', (payload) => {
    const isPublic = payload.isPublic !== false;
    const check = validateRoomCreation(socket, isPublic);
    if (!check.ok) {
      socket.emit('action_error', { reason: check.reason, message: check.message });
      return;
    }
    ipLastCreateAt.set(check.clientIp, Date.now());
    const newRoom = createRoom({
      isPublic,
      creatorIp: check.clientIp,
      mapOption: payload.mapOption,
      difficulty: payload.difficulty,
      traitsEnabled: payload.traitsEnabled
    });
    joinRoom(newRoom, socket, payload);
  });

  safeSocketOn(socket, 'join_room', (payload) => {
    const code = normalizeRoomCode(payload.roomCode);
    if (!code || code.length !== ROOM_CODE_LENGTH) {
      socket.emit('action_error', { reason: 'invalid_room_code', message: '5자리 방 코드를 정확히 입력하세요.' });
      return;
    }
    const targetRoom = rooms.get(code);
    if (!targetRoom) {
      socket.emit('action_error', { reason: 'room_not_found', message: `방 코드(${code})를 찾을 수 없습니다.` });
      return;
    }
    joinRoom(targetRoom, socket, payload);
  });

  safeSocketOn(socket, 'joinPublicRoom', (payload) => {
    const publicId = typeof payload.publicId === 'string' ? payload.publicId.trim() : '';
    if (!publicId) {
      socket.emit('action_error', { reason: 'invalid_public_room', message: '유효하지 않은 공개방 요청입니다.' });
      return;
    }
    let targetRoom = null;
    for (const candidate of rooms.values()) {
      if (candidate && candidate.isPublic === true && candidate.publicId === publicId) {
        targetRoom = candidate;
        break;
      }
    }
    if (!targetRoom || targetRoom.phase !== 'waiting') {
      socket.emit('action_error', { reason: 'public_room_unavailable', message: '입장할 수 없는 방이거나 이미 대국이 시작되었습니다.' });
      return;
    }
    joinRoom(targetRoom, socket, payload);
  });

  safeSocketOn(socket, 'quick_join', (payload) => {
    let targetRoom = null;
    for (const candidate of rooms.values()) {
      if (candidate && candidate.isPublic && candidate.phase === 'waiting' && getHumanPlayerCount(candidate) < 3) {
        targetRoom = candidate;
        break;
      }
    }
    if (!targetRoom) {
      const check = validateRoomCreation(socket, true);
      if (!check.ok) {
        socket.emit('action_error', { reason: check.reason, message: check.message });
        return;
      }
      ipLastCreateAt.set(check.clientIp, Date.now());
      targetRoom = createRoom({
        isPublic: true,
        creatorIp: check.clientIp,
        mapOption: payload.mapOption,
        difficulty: payload.difficulty,
        traitsEnabled: payload.traitsEnabled
      });
    }
    joinRoom(targetRoom, socket, payload);
  });

  safeSocketOn(socket, 'leave_room', () => {
    leaveRoom(socket, { isDisconnect: false });
  });

  safeSocketOn(socket, 'join_game', (payload) => {
    const code = normalizeRoomCode(payload.roomCode);
    if (code && code.length === ROOM_CODE_LENGTH) {
      const targetRoom = rooms.get(code);
      if (!targetRoom) {
        socket.emit('action_error', { reason: 'room_not_found', message: `방 코드(${code})를 찾을 수 없습니다.` });
        return;
      }
      joinRoom(targetRoom, socket, payload);
      return;
    }

    let targetRoom = null;
    for (const candidate of rooms.values()) {
      if (candidate && candidate.isPublic && candidate.phase === 'waiting' && getHumanPlayerCount(candidate) < 3) {
        targetRoom = candidate;
        break;
      }
    }
    if (!targetRoom) {
      const check = validateRoomCreation(socket, true);
      if (!check.ok) {
        socket.emit('action_error', { reason: check.reason, message: check.message });
        return;
      }
      ipLastCreateAt.set(check.clientIp, Date.now());
      targetRoom = createRoom({
        isPublic: true,
        creatorIp: check.clientIp,
        mapOption: payload.mapOption,
        difficulty: payload.difficulty,
        traitsEnabled: payload.traitsEnabled
      });
    }
    joinRoom(targetRoom, socket, payload);
  });

  safeSocketOn(socket, 'start_online_game', () => {
    const room = getSocketRoom(socket.id);
    if (!room) return;
    if (socket.id !== getHostSocketId(room)) {
      socket.emit('action_error', { reason: 'not_host', message: '호스트만 게임을 시작할 수 있습니다.' });
      return;
    }
    if (room.phase !== 'waiting') {
      socket.emit('action_error', { reason: 'already_started', message: '이미 대국이 진행 중입니다.' });
      return;
    }
    if (getHumanPlayerCount(room) < 2) {
      socket.emit('action_error', { reason: 'need_two_players', message: '최소 2명의 플레이어가 입장해야 시작할 수 있습니다.' });
      return;
    }

    startOnlineCardDraw(room);
  });

  safeSocketOn(socket, 'restart_online_game', () => {
    const room = getSocketRoom(socket.id);
    if (!room) return;
    if (socket.id !== getHostSocketId(room)) {
      socket.emit('action_error', { reason: 'not_host', message: '호스트만 재대국을 시작할 수 있습니다.' });
      return;
    }

    clearFinishedIdleTimer(room);
    clearAITimer(room);
    compactWaitingLobby(room);
    const humans = getHumanPlayerCount(room);
    if (humans < 2) {
      clearTurnTimer(room);
      clearCardDrawTimers(room);
      room.cardDraw = null;
      room.phase = 'waiting';
      room.game.reset({ playerCount: 3, balanceRules: true });
      room.eventSeq += 1;
      broadcastState(room, { seq: room.eventSeq, type: 'back_to_lobby' });
      scheduleWaitingIdleTimer(room);
      broadcastPublicRooms();
      return;
    }

    startOnlineCardDraw(room);
  });

  safeSocketOn(socket, 'pick_draw_card', (payload) => {
    const room = getSocketRoom(socket.id);
    if (!room || room.phase !== 'card_draw' || !room.cardDraw || room.cardDraw.stage !== 'picking') {
      return;
    }
    const cd = room.cardDraw;
    const p = cd.participants.find((item) => !item.isAI && item.socketId === socket.id);
    if (!p || p.pickedCardIdx !== null) return;

    const cardIdx = Number(payload.cardIdx);
    if (!Number.isInteger(cardIdx) || cardIdx < 0 || cardIdx >= cd.claims.length) return;
    if (cd.claims[cardIdx] !== null) {
      socket.emit('action_error', { reason: 'card_already_claimed', message: '이미 다른 플레이어가 고른 카드입니다.' });
      return;
    }

    p.pickedCardIdx = cardIdx;
    cd.claims[cardIdx] = p.id;
    advanceOnlineCardDraw(room);
  });

  safeSocketOn(socket, 'set_online_difficulty', (payload) => {
    const room = getSocketRoom(socket.id);
    if (!room || socket.id !== getHostSocketId(room)) return;
    if (['easy', 'medium', 'hard'].includes(payload.difficulty)) {
      room.difficulty = payload.difficulty;
      broadcastState(room);
      broadcastPublicRooms();
    }
  });

  safeSocketOn(socket, 'set_online_map', (payload) => {
    const room = getSocketRoom(socket.id);
    if (!room || socket.id !== getHostSocketId(room)) return;
    if (MAP_SELECT_IDS.includes(payload.mapOption)) {
      room.mapOption = payload.mapOption;
      if (room.phase === 'waiting') {
        room.activeMapId = 'none';
      }
      broadcastState(room);
      broadcastPublicRooms();
    }
  });

  safeSocketOn(socket, 'set_online_trait_mode', (payload) => {
    const room = getSocketRoom(socket.id);
    if (!room || socket.id !== getHostSocketId(room)) return;
    if (room.phase === 'card_draw') return;
    room.traitsEnabled = Boolean(payload.enabled);
    broadcastState(room);
    broadcastPublicRooms();
  });

  safeSocketOn(socket, 'reset_online_scores', () => {
    const room = getSocketRoom(socket.id);
    if (!room || socket.id !== getHostSocketId(room)) return;
    room.scores[BLACK] = 0;
    room.scores[WHITE] = 0;
    room.scores[BLUE] = 0;
    broadcastState(room);
  });

  safeSocketOn(socket, 'place_stone', (payload) => {
    const room = getSocketRoom(socket.id);
    if (!room) {
      socket.emit('action_error', { reason: 'no_room', message: '입장한 방이 없습니다.' });
      return;
    }
    if (room.phase !== 'playing' || room.game.gameOver) {
      socket.emit('action_error', { reason: 'not_playing', message: '현재 대국이 진행 중이 아닙니다.' });
      return;
    }
    const role = findSocketRole(room, socket.id);
    if (!role || role.isSpectator || role.color !== room.game.currentPlayer) {
      socket.emit('action_error', { reason: 'not_your_turn', message: '당신의 차례가 아닙니다.' });
      return;
    }
    if (room.game.pendingItem) {
      socket.emit('action_error', { reason: 'pending_item', message: '아이템 대상을 먼저 선택해야 합니다.' });
      return;
    }
    if (room.game.pendingBonusPlacements) {
      socket.emit('action_error', { reason: 'pending_bonus_placement', message: '보너스 지정 착수를 먼저 완료해야 합니다.' });
      return;
    }

    const r = Number(payload.r);
    const c = Number(payload.c);
    const elapsedSec = typeof room.turnStartedAt === 'number'
      ? Math.max(0, (Date.now() - room.turnStartedAt) / 1000)
      : null;
    const res = room.game.placeStone(r, c, { elapsedSec });
    if (!res.ok) {
      const msg = res.reason === 'occupied' || res.reason === 'fog_occupied'
        ? '해당 위치에 착수할 수 없습니다.'
        : '해당 위치에 착수할 수 없습니다.';
      socket.emit('action_error', { reason: res.reason, message: msg });
      return;
    }

    resetPlayerConsecutiveTimeout(room, role.color);
    finalizeTurnResult(room, role.color, res, true);
  });

  safeSocketOn(socket, 'place_bonus_stone', (payload) => {
    const room = getSocketRoom(socket.id);
    if (!room || room.phase !== 'playing' || room.game.gameOver) {
      socket.emit('action_error', { reason: 'not_playing', message: '현재 대국이 진행 중이 아닙니다.' });
      return;
    }
    const role = findSocketRole(room, socket.id);
    const bp = room.game.pendingBonusPlacements;
    if (!role || role.isSpectator || !bp || bp.player !== role.color) {
      socket.emit('action_error', { reason: 'not_your_turn', message: '보너스 지정 착수 차례가 아닙니다.' });
      return;
    }
    const r = Number(payload.r);
    const c = Number(payload.c);
    const res = room.game.applyBonusPlacement(r, c);
    if (!res.ok) {
      socket.emit('action_error', { reason: res.reason, message: '안전지대 내 유효한 빈칸을 선택하세요.' });
      return;
    }
    resetPlayerConsecutiveTimeout(room, role.color);
    finalizeTurnResult(room, role.color, res, false);
  });

  safeSocketOn(socket, 'select_swap_own', (payload) => {
    const room = getSocketRoom(socket.id);
    if (!room || room.phase !== 'playing' || room.game.gameOver) {
      socket.emit('action_error', { reason: 'not_playing', message: '현재 대국이 진행 중이 아닙니다.' });
      return;
    }
    const role = findSocketRole(room, socket.id);
    if (!role || role.isSpectator || !room.game.pendingItem || room.game.pendingItem.player !== role.color) {
      socket.emit('action_error', { reason: 'not_caster', message: '아이템 시전자만 선택할 수 있습니다.' });
      return;
    }

    const sel = room.game.selectPendingSwapOwn(Number(payload.r), Number(payload.c));
    if (!sel.ok) {
      socket.emit('action_error', { reason: sel.reason, message: '교환 가능한 본인 돌을 선택하세요.' });
      return;
    }

    resetPlayerConsecutiveTimeout(room, role.color);
    room.eventSeq += 1;
    scheduleTurnTimerIfNeeded(room, true);
    broadcastState(room, { seq: room.eventSeq, type: 'item_step', actor: role.color });
  });

  safeSocketOn(socket, 'select_laser_anchor', (payload) => {
    const room = getSocketRoom(socket.id);
    if (!room || room.phase !== 'playing' || room.game.gameOver) {
      socket.emit('action_error', { reason: 'not_playing', message: '현재 대국이 진행 중이 아닙니다.' });
      return;
    }
    const role = findSocketRole(room, socket.id);
    if (!role || role.isSpectator || !room.game.pendingItem || room.game.pendingItem.player !== role.color) {
      socket.emit('action_error', { reason: 'not_caster', message: '아이템 시전자만 선택할 수 있습니다.' });
      return;
    }

    const sel = room.game.selectPendingLaserAnchor(Number(payload.r), Number(payload.c));
    if (!sel.ok) {
      socket.emit('action_error', { reason: sel.reason, message: '안전지대 내 기준 타일을 선택하세요.' });
      return;
    }

    resetPlayerConsecutiveTimeout(room, role.color);
    room.eventSeq += 1;
    scheduleTurnTimerIfNeeded(room, true);
    broadcastState(room, { seq: room.eventSeq, type: 'item_step', actor: role.color });
  });

  safeSocketOn(socket, 'select_force_first', (payload) => {
    const room = getSocketRoom(socket.id);
    if (!room || room.phase !== 'playing' || room.game.gameOver) {
      socket.emit('action_error', { reason: 'not_playing', message: '현재 대국이 진행 중이 아닙니다.' });
      return;
    }
    const role = findSocketRole(room, socket.id);
    if (
      !role ||
      role.isSpectator ||
      !room.game.pendingItem ||
      room.game.pendingItem.player !== role.color ||
      room.game.pendingItem.type !== 'force_target'
    ) {
      socket.emit('action_error', { reason: 'not_caster', message: '아이템 시전자만 선택할 수 있습니다.' });
      return;
    }

    const sel = room.game.selectPendingForceFirst(Number(payload.r), Number(payload.c));
    if (!sel.ok) {
      socket.emit('action_error', { reason: sel.reason, message: '유효한 강제 착수 위치를 선택하세요.' });
      return;
    }

    resetPlayerConsecutiveTimeout(room, role.color);
    if (sel.awaitingItemTarget === false || sel.itemEvent || sel.gameOver) {
      finalizeTurnResult(room, role.color, sel, false);
      return;
    }

    room.eventSeq += 1;
    scheduleTurnTimerIfNeeded(room, true);
    broadcastState(room, { seq: room.eventSeq, type: 'item_step', actor: role.color });
  });

  safeSocketOn(socket, 'select_item_step', (payload) => {
    const room = getSocketRoom(socket.id);
    if (!room || room.phase !== 'playing' || room.game.gameOver) {
      socket.emit('action_error', { reason: 'not_playing', message: '현재 대국이 진행 중이 아닙니다.' });
      return;
    }
    const role = findSocketRole(room, socket.id);
    if (!role || role.isSpectator || !room.game.pendingItem || room.game.pendingItem.player !== role.color) {
      socket.emit('action_error', { reason: 'not_caster', message: '아이템 시전자만 선택할 수 있습니다.' });
      return;
    }

    const sel = room.game.selectPendingStep(payload);
    if (!sel.ok) {
      socket.emit('action_error', { reason: sel.reason, message: '올바른 대상 또는 옵션을 선택하세요.' });
      return;
    }

    resetPlayerConsecutiveTimeout(room, role.color);
    if (sel.awaitingItemTarget === false || sel.itemEvent || sel.gameOver) {
      finalizeTurnResult(room, role.color, sel, false);
      return;
    }

    room.eventSeq += 1;
    scheduleTurnTimerIfNeeded(room, true);
    broadcastState(room, {
      seq: room.eventSeq,
      type: 'item_step',
      actor: role.color,
      intermediateMoves: Array.isArray(sel.intermediateMoves) ? sel.intermediateMoves : null,
      intermediateCenter: sel.intermediateCenter || null,
      globalItemBanner: sel.pickedItemType ? buildGlobalItemBanner(room, role.color, sel) : null
    });
  });

  safeSocketOn(socket, 'apply_item', (payload) => {
    const room = getSocketRoom(socket.id);
    if (!room || room.phase !== 'playing' || room.game.gameOver) {
      socket.emit('action_error', { reason: 'not_playing', message: '현재 대국이 진행 중이 아닙니다.' });
      return;
    }
    const role = findSocketRole(room, socket.id);
    if (!role || role.isSpectator || !room.game.pendingItem || room.game.pendingItem.player !== role.color) {
      socket.emit('action_error', { reason: 'not_caster', message: '아이템 시전자만 사용할 수 있습니다.' });
      return;
    }

    const res = room.game.applyPendingItem(payload);
    if (!res.ok) {
      socket.emit('action_error', { reason: res.reason, message: '올바른 아이템 대상을 선택하세요.' });
      return;
    }

    resetPlayerConsecutiveTimeout(room, role.color);
    if (res.awaitingItemTarget) {
      room.eventSeq += 1;
      scheduleTurnTimerIfNeeded(room, true);
      broadcastState(room, {
        seq: room.eventSeq,
        type: 'item_step',
        actor: role.color,
        globalItemBanner: res.pickedItemType ? buildGlobalItemBanner(room, role.color, res) : null
      });
      return;
    }

    finalizeTurnResult(room, role.color, res, false);
  });

  safeSocketOn(socket, 'transfer_to_overclock', () => {
    const room = getSocketRoom(socket.id);
    if (!room || room.phase !== 'playing' || room.game.gameOver) {
      socket.emit('action_error', { reason: 'not_playing', message: '현재 대국이 진행 중이 아닙니다.' });
      return;
    }
    const role = findSocketRole(room, socket.id);
    if (!role || role.isSpectator || role.color !== room.game.currentPlayer) {
      socket.emit('action_error', { reason: 'not_your_turn', message: '내 차례일 때만 오버클럭 슬롯에 투입할 수 있습니다.' });
      return;
    }
    if (room.game.pendingItem) {
      socket.emit('action_error', { reason: 'pending_item', message: '아이템 대상을 먼저 선택하거나 취소하세요.' });
      return;
    }

    const res = room.game.transferHeldToOverclock(role.color);
    if (!res.ok) {
      const msgMap = {
        no_held_item: '일반 슬롯에 보관 중인 아이템이 없습니다.',
        overclock_occupied: '오버클럭 슬롯에 이미 아이템이 장착되어 있습니다. (반출/교체 불가)',
        mythic_not_allowed: '신화 등급 아이템은 오버클럭 슬롯에 투입할 수 없습니다.',
        pending_item: '이미 아이템 대상을 고르고 있습니다.'
      };
      socket.emit('action_error', { reason: res.reason, message: msgMap[res.reason] || '오버클럭 슬롯에 투입할 수 없습니다.' });
      return;
    }

    resetPlayerConsecutiveTimeout(room, role.color);
    room.eventSeq += 1;
    scheduleTurnTimerIfNeeded(room, true);
    broadcastState(room, {
      seq: room.eventSeq,
      type: 'item_transfer',
      actor: role.color,
      actorName: getSlotName(room, role.color),
      transferredType: res.type
    });
  });

  safeSocketOn(socket, 'activate_held_item', (payload) => {
    const room = getSocketRoom(socket.id);
    if (!room || room.phase !== 'playing' || room.game.gameOver) {
      socket.emit('action_error', { reason: 'not_playing', message: '현재 대국이 진행 중이 아닙니다.' });
      return;
    }
    const role = findSocketRole(room, socket.id);
    if (!role || role.isSpectator || role.color !== room.game.currentPlayer) {
      socket.emit('action_error', { reason: 'not_your_turn', message: '내 차례일 때만 아이템을 사용할 수 있습니다.' });
      return;
    }

    const slot = payload.slot === 'overclock' ? 'overclock' : 'normal';
    const res = room.game.activateHeldItem(role.color, slot);
    if (!res.ok) {
      const msgMap = {
        no_held_item: slot === 'overclock' ? '오버클럭 슬롯에 보관 중인 아이템이 없습니다.' : '보관 중인 아이템이 없습니다.',
        no_valid_targets: '지금은 사용할 수 있는 대상 칸이 없습니다.',
        no_fog_hidden_stones: '현재 안개·연막 속에 숨겨진 타인 돌이 없어 사용할 수 없습니다.',
        no_lava_tiles: '현재 판 위에 식힐 수 있는 용암 타일이 없습니다.',
        no_board_items: '현재 판 위에 ? 아이템 상자가 없어 사용할 수 없습니다.',
        no_duplicable_item: '반대편 슬롯이 비어 있거나 복제할 수 없는 신화 아이템입니다.',
        no_revive_targets: '최근 6턴 이내에 사라져 되살릴 수 있는 내 돌 흔적이 없습니다.',
        no_defense_targets: '현재 판 위에 파쇄할 방어 오브젝트나 보호 효과가 없습니다.',
        no_chain_targets: '사슬로 묶을 수 있는 상대 일반 돌이 2개 이상 필요합니다.',
        no_ice_slide_targets: '미끄러뜨릴 수 있는 돌이 없습니다.',
        not_enough_own_stones: '안전지대 내 조건을 충족하는 내 일반 돌이 부족합니다.',
        pending_bonus_placement: '보너스 지정 착수를 먼저 완료해야 합니다.',
        pending_item: '이미 아이템 대상을 고르고 있습니다.'
      };
      socket.emit('action_error', { reason: res.reason, message: msgMap[res.reason] || '아이템을 사용할 수 없습니다.' });
      return;
    }

    resetPlayerConsecutiveTimeout(room, role.color);
    if (!res.awaitingItemTarget) {
      finalizeTurnResult(room, role.color, res, false);
      return;
    }

    room.eventSeq += 1;
    scheduleTurnTimerIfNeeded(room, true);
    broadcastState(room, {
      seq: room.eventSeq,
      type: 'item_activate',
      actor: role.color,
      actorName: getSlotName(room, role.color),
      isPlacement: false,
      freeAction: Boolean(res.freeAction),
      awaitingItemTarget: true,
      sourceSlot: res.sourceSlot || slot,
      overclocked: Boolean(res.overclocked),
      move: null,
      gameOver: false,
      itemEvent: res.itemEvent || null,
      globalItemBanner: buildGlobalItemBanner(room, role.color, res)
    });
  });

  safeSocketOn(socket, 'cancel_pending_item', () => {
    const room = getSocketRoom(socket.id);
    if (!room || room.phase !== 'playing' || room.game.gameOver) return;
    const role = findSocketRole(room, socket.id);
    if (!role || role.isSpectator || !room.game.pendingItem || room.game.pendingItem.player !== role.color) {
      return;
    }

    const res = room.game.cancelPendingItem(role.color);
    if (!res.ok) return;

    resetPlayerConsecutiveTimeout(room, role.color);

    room.eventSeq += 1;
    scheduleTurnTimerIfNeeded(room, true);
    broadcastState(room, { seq: room.eventSeq, type: 'item_cancel', actor: role.color });
  });

  let lastChatAt = 0;
  safeSocketOn(socket, 'chat_message', (payload) => {
    const room = getSocketRoom(socket.id);
    if (!room) return;
    const role = findSocketRole(room, socket.id);
    if (!role) return;

    const now = Date.now();
    if (now - lastChatAt < 1000) return;
    lastChatAt = now;

    const rawText = String(payload.text !== undefined ? payload.text : '');
    const clippedText = rawText.trim().replace(/\s+/g, ' ').slice(0, 160);
    if (!clippedText) return;
    const text = sanitizeChatText(clippedText);

    const kind = payload.kind === 'emote' ? 'emote' : 'text';
    const senderName = role.isSpectator
      ? (role.spectator && role.spectator.nickname) || '관전자'
      : (role.slot && role.slot.nickname) || getSlotName(room, role.color);

    const msg = {
      id: room.nextChatId++,
      senderColor: role.isSpectator ? null : role.color,
      senderName,
      isSpectator: Boolean(role.isSpectator),
      kind,
      text,
      ts: now
    };
    room.chatHistory.push(msg);
    if (room.chatHistory.length > 80) {
      room.chatHistory.splice(0, room.chatHistory.length - 80);
    }
    io.to(room.code).emit('chat_message', msg);
  });

  safeSocketOn(socket, 'disconnect', () => {
    socketRateBuckets.delete(socket.id);
    leaveRoom(socket, { isDisconnect: true });
  });
});

let isShuttingDown = false;
function gracefulShutdown(signal, onDone) {
  if (isShuttingDown) return;
  isShuttingDown = true;

  clearInterval(ipCreateCleanupTimer);
  for (const room of rooms.values()) {
    clearAITimer(room);
    clearTurnTimer(room);
    clearCardDrawTimers(room);
    clearWaitingIdleTimer(room);
    clearFinishedIdleTimer(room);
  }

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    if (typeof onDone === 'function') {
      onDone();
    } else if (require.main === module) {
      process.exit(0);
    }
  };

  const forceTimer = setTimeout(() => {
    console.error(`[shutdown:${signal || 'SIGNAL'}] forced exit after timeout`);
    finish();
  }, 5000);
  if (typeof forceTimer.unref === 'function') {
    forceTimer.unref();
  }

  try {
    io.close(() => {
      if (server.listening) {
        server.close(() => finish());
      } else {
        finish();
      }
    });
  } catch (_err) {
    if (server.listening) {
      server.close(() => finish());
    } else {
      finish();
    }
  }
}

if (require.main === module) {
  server.listen(PORT, () => {
    console.log(`Omok multi-room server running at http://localhost:${PORT}`);
  });
  process.once('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.once('SIGINT', () => gracefulShutdown('SIGINT'));
}

module.exports = {
  app,
  server,
  io,
  rooms,
  ipLastCreateAt,
  IS_PRODUCTION,
  TRUST_PROXY,
  ALLOWED_ORIGINS,
  CONSECUTIVE_TIMEOUT_AI_LIMIT,
  DEBUG_EVENT_PATTERN,
  MAX_TOTAL_ROOMS,
  MAX_WAITING_PUBLIC_ROOMS,
  MAX_WAITING_PUBLIC_ROOMS_PER_IP,
  ROOM_CREATE_COOLDOWN_MS,
  WAITING_ROOM_IDLE_TTL_MS,
  FINISHED_ROOM_IDLE_TTL_MS,
  createRoom,
  joinRoom,
  leaveRoom,
  generateRoomCode,
  shuffleArray,
  normalizePayload,
  getClientIp,
  findDisconnectedReclaimColor,
  sweepExpiredIpCreateEntries,
  getPublicRoomList,
  getWaitingPublicRoomCount,
  validateRoomCreation,
  checkSocketRateLimit,
  executeServerTimeoutMove,
  expireIdleWaitingRoom,
  expireIdleFinishedRoom,
  getStateForPlayer,
  makeUniqueNickname,
  gracefulShutdown,
  containsProfanity,
  sanitizeChatText,
  isReservedNickname
};
