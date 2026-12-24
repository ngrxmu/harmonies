'use strict';

var crypto = require('crypto');
var http = require('http');
var https = require('https');
var E = require('../public/engine.js');
var AI = require('../public/ai.js');
var { createRoomStore } = require('./roomStore.js');

function reportOpenPlayYardMatch(payload) {
  var endpoint = process.env.OPY_INTERNAL_URL || 'http://127.0.0.1:8080/api/internal/match-result';
  if (!endpoint || process.env.OPY_DISABLE_REPORT === '1') return;
  try {
    var url = new URL(endpoint);
    var transport = url.protocol === 'https:' ? https : http;
    var body = JSON.stringify(payload);
    var req = transport.request(
      {
        hostname: url.hostname,
        port: url.port || (url.protocol === 'https:' ? 443 : 80),
        path: url.pathname + url.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(body),
        },
        timeout: 2500,
      },
      function (res) {
        res.resume();
      }
    );
    req.on('error', function () {});
    req.on('timeout', function () {
      req.destroy();
    });
    req.write(body);
    req.end();
  } catch (_err) {
    // Non-blocking best-effort stats report
  }
}

var DEFAULTS = {
  maxRooms: 100,
  waitingDisconnectMs: 45 * 1000,
  soloWaitingDisconnectMs: 180 * 1000,
  playingOfflineBotMs: 60 * 1000,
  allOfflineReclaimMs: 180 * 1000,
  idleRoomMs: 30 * 60 * 1000,
  soloVsBotIdleRoomMs: 24 * 60 * 60 * 1000,
  idleCheckIntervalMs: 30 * 1000,
  disconnectedClientTtlMs: 10 * 60 * 1000,
  aiStepDelayMs: 280,
  maxNicknameLen: 32,
  maxChatLen: 200,
  maxChatHistory: 50,
  maxLogHistory: 40,
};

var CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
var WS_OPEN = 1;

function stripControlChars(str) {
  return str.replace(/[\u0000-\u001F\u007F]/g, '');
}

function truncateChars(str, maxLen) {
  var chars = Array.from(str);
  if (chars.length <= maxLen) return str;
  return chars.slice(0, maxLen).join('');
}

function sanitizeNickname(raw, maxLen) {
  if (typeof raw !== 'string') return '旅人';
  var cleaned = stripControlChars(raw).replace(/\s+/g, ' ').trim();
  cleaned = truncateChars(cleaned, maxLen).trim();
  return cleaned || '旅人';
}

function sanitizeChatText(raw, maxLen) {
  if (typeof raw !== 'string') return '';
  var cleaned = stripControlChars(raw).trim();
  return truncateChars(cleaned, maxLen).trim();
}

function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function isValidClientId(id) {
  return typeof id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(id);
}

function redactStateForSeat(state, viewerSeat) {
  if (!state) return null;
  var copy = E.cloneState(state);
  delete copy.seed;
  copy.bag = new Array(state.bag.length).fill(null);
  copy.deck = new Array(state.deck.length).fill(null);
  copy.spirit_deck = new Array(state.spirit_deck.length).fill(null);
  copy.sanctuary_deck = new Array((state.sanctuary_deck || []).length).fill(null);
  copy.discarded_cards = [];

  for (var i = 0; i < copy.players.length; i++) {
    if (copy.players[i].seat !== viewerSeat) {
      copy.players[i].spirit_choices = [];
    }
  }
  return copy;
}

function createRoomManager(userOptions) {
  var opts = Object.assign({}, DEFAULTS, userOptions || {});
  var clients = new Map();
  var rooms = new Map();
  var store = opts.stateDir ? createRoomStore(opts.stateDir) : null;
  var destroyed = false;

  function sendJson(ws, payload) {
    if (!ws || ws.readyState !== WS_OPEN) return false;
    try {
      ws.send(JSON.stringify(payload));
      return true;
    } catch (_err) {
      return false;
    }
  }

  function closeWs(ws, code, reason) {
    if (!ws) return;
    try {
      if (typeof ws.close === 'function') {
        ws.close(code, reason);
      }
    } catch (_err) {
      // ignore close errors
    }
  }

  function sendError(ws, message) {
    sendJson(ws, { type: 'ERROR', message: String(message || '请求无效') });
  }

  function generateRoomCode() {
    for (var attempt = 0; attempt < 200; attempt++) {
      var code = '';
      for (var i = 0; i < 4; i++) {
        code += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
      }
      if (!rooms.has(code)) return code;
    }
    throw new Error('Failed to allocate unique room code');
  }

  function pickBotName(seats) {
    var used = Object.create(null);
    for (var i = 0; i < seats.length; i++) {
      used[seats[i].name] = true;
    }
    var aiNames = Array.isArray(AI.AI_NAMES) ? AI.AI_NAMES : ['林溪', '青岚', '松风'];
    for (var j = 0; j < aiNames.length; j++) {
      if (!used[aiNames[j]]) return aiNames[j];
    }
    return 'AI ' + (seats.length + 1);
  }

  function findSeatIndexByClientId(room, clientId) {
    for (var i = 0; i < room.seats.length; i++) {
      if (room.seats[i].clientId === clientId) return i;
    }
    return -1;
  }

  function hasAnyHuman(room) {
    for (var i = 0; i < room.seats.length; i++) {
      if (!room.seats[i].bot) return true;
    }
    return false;
  }

  function allHumansOffline(room) {
    for (var i = 0; i < room.seats.length; i++) {
      var s = room.seats[i];
      if (!s.bot && s.online) return false;
    }
    return true;
  }

  function isSoloVsBotPlaying(room) {
    return Boolean(room && room.soloVsBot && room.phase === 'playing');
  }

  function findNextHostSeat(room, excludeSeat) {
    var fallback = -1;
    for (var i = 0; i < room.seats.length; i++) {
      if (i === excludeSeat) continue;
      var s = room.seats[i];
      if (!s.bot) {
        if (s.online) return i;
        if (fallback === -1) fallback = i;
      }
    }
    return fallback;
  }

  function clearSeatTimer(room, clientId) {
    var t = room.seatTimers.get(clientId);
    if (t) {
      clearTimeout(t);
      room.seatTimers.delete(clientId);
    }
  }

  function clearAllSeatTimers(room) {
    room.seatTimers.forEach(function (t) {
      clearTimeout(t);
    });
    room.seatTimers.clear();
  }

  function clearAiTimer(room) {
    if (room.aiTimer) {
      clearTimeout(room.aiTimer);
      room.aiTimer = null;
    }
  }

  function clearReclaimTimer(room) {
    if (room.reclaimTimer) {
      clearTimeout(room.reclaimTimer);
      room.reclaimTimer = null;
    }
  }

  function clearRoomTimers(room) {
    clearAiTimer(room);
    clearReclaimTimer(room);
    clearAllSeatTimers(room);
  }

  function buildPublicRoomsList() {
    var list = [];
    rooms.forEach(function (room) {
      if (room.private || room.phase !== 'waiting') return;
      if (allHumansOffline(room)) return;
      var hostSeat = room.seats[room.host];
      list.push({
        code: room.code,
        hostName: hostSeat ? hostSeat.name : '旅人',
        count: room.seats.length,
        side: room.side,
        spirits: room.spirits,
        crescendo: room.crescendo,
        pulse: room.pulse,
      });
    });
    return list;
  }

  function broadcastRoomsToLobby() {
    var payload = { type: 'ROOMS', rooms: buildPublicRoomsList() };
    clients.forEach(function (client) {
      if (client.roomCode === null && client.ws && client.ws.readyState === WS_OPEN) {
        sendJson(client.ws, payload);
      }
    });
  }

  function buildRoomMessageForSeat(room, viewerSeat) {
    var viewer = room.seats[viewerSeat];
    var canUndo =
      room.phase === 'playing' &&
      Boolean(room.state) &&
      room.state.status === 'active' &&
      room.state.active_seat === viewerSeat &&
      Boolean(viewer) &&
      !viewer.bot &&
      !viewer.autoBot &&
      room.turnUndoStack.length > 0;

    return {
      type: 'ROOM',
      code: room.code,
      phase: room.phase,
      side: room.side,
      spirits: room.spirits,
      crescendo: room.crescendo,
      pulse: room.pulse,
      private: room.private,
      host: room.host,
      me: viewerSeat,
      seats: room.seats.map(function (s) {
        return {
          name: s.name,
          opyUsername: s.bot ? '' : (s.opyUsername || ''),
          bot: s.bot,
          online: s.online,
          autoBot: s.autoBot,
        };
      }),
      state: room.state ? redactStateForSeat(room.state, viewerSeat) : null,
      rev: room.rev,
      canUndo: canUndo,
      undo: room.undoRev === room.rev,
      waitingGraceMs: room.phase === 'waiting' ? waitingGraceMs(room) : undefined,
      chat: room.chat.slice(),
      log: room.log.slice(),
      lastAction: room.lastAction ? Object.assign({}, room.lastAction) : null,
    };
  }

  function sendRoomToSeat(room, seatIdx) {
    var seat = room.seats[seatIdx];
    if (!seat || seat.bot || !seat.online || !seat.clientId) return;
    var client = clients.get(seat.clientId);
    if (!client || !client.ws) return;
    sendJson(client.ws, buildRoomMessageForSeat(room, seatIdx));
  }

  function broadcastRoom(room, excludeSeatIdx) {
    for (var i = 0; i < room.seats.length; i++) {
      if (i === excludeSeatIdx) continue;
      sendRoomToSeat(room, i);
    }
  }

  function publishGame(room) {
    if (store) store.save(room);
    broadcastRoom(room);
  }

  function pushLog(room, seat, text, round) {
    room.log.unshift({
      seat: seat,
      text: text,
      round: round,
    });
    if (room.log.length > opts.maxLogHistory) {
      room.log.length = opts.maxLogHistory;
    }
  }

  function destroyRoom(room, notifyReason) {
    if (!rooms.has(room.code)) return;
    var wasPublicWaiting = !room.private && room.phase === 'waiting';
    clearRoomTimers(room);
    rooms.delete(room.code);
    if (store) store.remove(room.code);

    for (var i = 0; i < room.seats.length; i++) {
      var s = room.seats[i];
      if (!s.bot && s.clientId) {
        var client = clients.get(s.clientId);
        if (client && client.roomCode === room.code) {
          client.roomCode = null;
          if (notifyReason && client.ws) {
            sendJson(client.ws, { type: 'LEFT', message: notifyReason });
          }
        }
      }
    }

    if (wasPublicWaiting) {
      broadcastRoomsToLobby();
    }
  }

  function startReclaimTimer(room) {
    clearReclaimTimer(room);
    clearAiTimer(room);
    if (destroyed || !rooms.has(room.code)) return;
    if (isSoloVsBotPlaying(room)) return;
    if (!room.reclaimAt) {
      room.reclaimAt = Date.now() + opts.allOfflineReclaimMs;
      if (store && room.phase === 'playing') store.save(room);
    }
    room.reclaimTimer = setTimeout(function () {
      room.reclaimTimer = null;
      if (destroyed || !rooms.has(room.code)) return;
      if (allHumansOffline(room)) {
        destroyRoom(room, null);
      }
    }, Math.max(0, room.reclaimAt - Date.now()));
    if (typeof room.reclaimTimer.unref === 'function') {
      room.reclaimTimer.unref();
    }
  }

  function schedulePlayingOfflineBotTimer(room, clientId) {
    clearSeatTimer(room, clientId);
    if (destroyed || !rooms.has(room.code) || room.phase !== 'playing') return;
    var t = setTimeout(function () {
      room.seatTimers.delete(clientId);
      if (destroyed || !rooms.has(room.code) || room.phase !== 'playing') return;
      if (allHumansOffline(room)) return;
      var seatIdx = findSeatIndexByClientId(room, clientId);
      if (seatIdx === -1) return;
      var seat = room.seats[seatIdx];
      if (seat.bot || seat.online || seat.autoBot) return;

      seat.autoBot = true;
      room.aiParticipated = true;
      room.lastActivityAt = Date.now();
      if (room.state && room.state.active_seat === seatIdx) {
        room.turnUndoStack = [];
      }
      publishGame(room);

      if (room.state && room.state.status === 'active' && room.state.active_seat === seatIdx) {
        scheduleAiStep(room);
      }
    }, opts.playingOfflineBotMs);
    if (typeof t.unref === 'function') {
      t.unref();
    }
    room.seatTimers.set(clientId, t);
  }

  function waitingGraceMs(room) {
    // Preserve the ordinary host handover deadline when others are waiting.
    var humans = room.seats.filter(function (seat) { return !seat.bot; });
    return humans.length === 1 ? opts.soloWaitingDisconnectMs : opts.waitingDisconnectMs;
  }

  function scheduleWaitingDisconnectTimer(room, clientId) {
    clearSeatTimer(room, clientId);
    if (destroyed || !rooms.has(room.code) || room.phase !== 'waiting') return;
    var t = setTimeout(function () {
      room.seatTimers.delete(clientId);
      if (destroyed || !rooms.has(room.code) || room.phase !== 'waiting') return;
      var seatIdx = findSeatIndexByClientId(room, clientId);
      if (seatIdx === -1) return;
      var seat = room.seats[seatIdx];
      if (seat.bot || seat.online) return;

      removeWaitingSeat(room, seatIdx, '断线超时已被移出房间');
    }, waitingGraceMs(room));
    if (typeof t.unref === 'function') {
      t.unref();
    }
    room.seatTimers.set(clientId, t);
  }

  function removeWaitingSeat(room, seatIdx, leftMessage) {
    var removed = room.seats[seatIdx];
    if (!removed) return;

    if (!removed.bot && removed.clientId) {
      clearSeatTimer(room, removed.clientId);
      var client = clients.get(removed.clientId);
      if (client && client.roomCode === room.code) {
        client.roomCode = null;
        if (leftMessage && client.ws) {
          sendJson(client.ws, { type: 'LEFT', message: leftMessage });
        }
      }
    }

    var oldHost = room.host;
    room.seats.splice(seatIdx, 1);
    room.lastActivityAt = Date.now();

    if (!hasAnyHuman(room)) {
      destroyRoom(room, null);
      return;
    }

    if (seatIdx === oldHost) {
      var nextHost = findNextHostSeat(room, -1);
      room.host = nextHost !== -1 ? nextHost : 0;
    } else if (seatIdx < oldHost) {
      room.host = oldHost - 1;
    }

    broadcastRoom(room);
    if (!room.private) {
      broadcastRoomsToLobby();
    }
  }

  function scheduleAiStep(room) {
    clearAiTimer(room);
    if (destroyed || !rooms.has(room.code)) return;
    if (room.phase !== 'playing' || !room.state || room.state.status !== 'active') return;
    if (allHumansOffline(room)) return;

    var activeSeat = room.state.active_seat;
    var seatObj = room.seats[activeSeat];
    if (!seatObj || (!seatObj.bot && !seatObj.autoBot)) return;

    room.aiTimer = setTimeout(function () {
      room.aiTimer = null;
      try {
        runSingleAiStep(room);
      } catch (err) {
        // Never let an asynchronous bot exception take down unrelated rooms.
        console.error('[harmonies-ai] paused at revision %d', room.rev, err);
        room.seats.forEach(function (seat) {
          var client = seat.online && !seat.bot && clients.get(seat.clientId);
          if (client) sendError(client.ws, 'AI 行动暂停，房间已保留。请刷新页面重试。');
        });
      }
    }, opts.aiStepDelayMs);
    if (typeof room.aiTimer.unref === 'function') {
      room.aiTimer.unref();
    }
  }

  function finalizeMatchIfFinished(room) {
    if (!room || !room.state || room.state.status !== 'finished') return;
    room.phase = 'finished';
    clearAiTimer(room);
    if (room.statsRecorded) return;
    room.statsRecorded = true;

    var hasAi =
      Boolean(room.aiParticipated) ||
      room.seats.some(function (s) {
        return s.bot || s.autoBot;
      });
    var humanSeats = room.seats.filter(function (s) {
      return !s.bot && !s.autoBot;
    });
    if (hasAi || humanSeats.length < 2) return;

    var ranks = E.rankings(room.state);
    var opyPlayers = ranks.map(function (r) {
      var seat = room.seats[r.seat];
      return {
        user_id: seat && seat.userId ? String(seat.userId) : '',
        is_winner: r.rank === 1,
        score: Number(r.score) || 0,
        is_bot: Boolean(seat && (seat.bot || seat.autoBot)),
      };
    });

    if (
      opyPlayers.length >= 2 &&
      opyPlayers.every(function (p) {
        return !p.is_bot && /^\d+$/.test(String(p.user_id));
      })
    ) {
      reportOpenPlayYardMatch({
        match_id: 'harmonies:' + room.code + ':' + (room.matchStartedAt || Date.now()),
        game_slug: 'harmonies',
        has_ai: false,
        players: opyPlayers,
      });
    }
  }

  function runSingleAiStep(room) {
    if (destroyed || !rooms.has(room.code)) return;
    if (room.phase !== 'playing' || !room.state || room.state.status !== 'active') return;
    if (allHumansOffline(room)) return;

    var activeSeat = room.state.active_seat;
    var seatObj = room.seats[activeSeat];
    if (!seatObj || (!seatObj.bot && !seatObj.autoBot)) return;

    room.aiParticipated = true;
    var prevRound = room.state.round;
    var res = AI.playStep(room.state, activeSeat);
    var canonical = res.action;

    room.state = res.state;
    room.rev += 1;
    room.turnUndoStack = [];
    room.lastAction = Object.assign({}, canonical, { seat: activeSeat });
    room.lastActivityAt = Date.now();

    var desc = AI.describeActionZh(canonical);
    if (desc) {
      pushLog(room, activeSeat, desc, prevRound);
    }

    finalizeMatchIfFinished(room);

    publishGame(room);

    if (room.phase === 'playing') {
      var nextSeat = room.seats[room.state.active_seat];
      if (nextSeat && (nextSeat.bot || nextSeat.autoBot)) {
        scheduleAiStep(room);
      }
    }
  }

  function handleHello(ws, msg) {
    var proxyAuth = ws && ws.proxyAuth && isValidClientId(ws.proxyAuth.clientId) ? ws.proxyAuth : null;
    var clientId;
    var nickname;
    var authUserId = '';
    var authUsername = '';

    if (proxyAuth) {
      clientId = proxyAuth.clientId;
      nickname = sanitizeNickname(proxyAuth.nickname || msg.nickname, opts.maxNicknameLen);
      authUserId = typeof proxyAuth.userId === 'string' ? proxyAuth.userId.trim() : '';
      authUsername = typeof proxyAuth.username === 'string' ? proxyAuth.username.trim().slice(0, 64) : '';
    } else {
      if (!isValidClientId(msg.clientId)) {
        sendError(ws, 'clientId 无效');
        return;
      }
      clientId = msg.clientId;
      nickname = sanitizeNickname(msg.nickname, opts.maxNicknameLen);
    }
    var client = clients.get(clientId);

    if (client) {
      if (client.ws && client.ws !== ws) {
        var oldWs = client.ws;
        sendJson(oldWs, { type: 'REPLACED' });
        closeWs(oldWs, 4001, 'Replaced by new connection');
      }
      client.ws = ws;
      client.nickname = nickname;
      if (authUserId) client.userId = authUserId;
      if (authUsername) client.username = authUsername;
      client.lastSeenAt = Date.now();
    } else {
      client = {
        clientId: clientId,
        nickname: nickname,
        userId: authUserId,
        username: authUsername,
        ws: ws,
        roomCode: null,
        lastSeenAt: Date.now(),
      };
      clients.set(clientId, client);
    }

    ws._clientId = clientId;

    if (client.roomCode && !rooms.has(client.roomCode)) {
      client.roomCode = null;
    }

    var room = client.roomCode ? rooms.get(client.roomCode) : null;
    var seatIdx = room ? findSeatIndexByClientId(room, clientId) : -1;
    if (room && seatIdx === -1) {
      client.roomCode = null;
      room = null;
    }

    var welcomePayload = { type: 'WELCOME', code: room ? room.code : null };
    if (proxyAuth) {
      welcomePayload.nickname = nickname;
      welcomePayload.authProvider = proxyAuth.provider || 'openplayyard';
      welcomePayload.username = proxyAuth.username || '';
    }
    sendJson(ws, welcomePayload);

    if (room) {
      var seat = room.seats[seatIdx];
      var wasAutoBot = seat.autoBot;
      var wasReclaiming = Boolean(room.reclaimTimer);

      clearSeatTimer(room, clientId);
      clearReclaimTimer(room);
      room.reclaimAt = null;

      seat.online = true;
      seat.autoBot = false;
      seat.name = nickname;
      if (client.userId) seat.userId = client.userId;
      if (client.username) seat.opyUsername = client.username;
      room.lastActivityAt = Date.now();

      if (room.phase === 'playing' && room.state && room.state.active_seat === seatIdx) {
        clearAiTimer(room);
      }

      if (wasReclaiming && room.phase === 'playing') {
        for (var i = 0; i < room.seats.length; i++) {
          var other = room.seats[i];
          if (!other.bot && !other.online && !other.autoBot && other.clientId) {
            if (!room.seatTimers.has(other.clientId)) {
              schedulePlayingOfflineBotTimer(room, other.clientId);
            }
          }
        }
      }

      if (store && room.phase === 'playing') store.save(room);
      sendRoomToSeat(room, seatIdx);
      broadcastRoom(room, seatIdx);
      if (room.phase === 'waiting' && !room.private) {
        broadcastRoomsToLobby();
      }

      if (
        room.phase === 'playing' &&
        room.state &&
        room.state.status === 'active' &&
        (wasReclaiming || wasAutoBot || !room.aiTimer)
      ) {
        var activeObj = room.seats[room.state.active_seat];
        if (activeObj && (activeObj.bot || activeObj.autoBot)) {
          scheduleAiStep(room);
        }
      }
    }
  }

  function requireAuthedClient(ws) {
    if (!ws._clientId) {
      sendError(ws, '请先发送 HELLO 完成身份确认');
      return null;
    }
    var client = clients.get(ws._clientId);
    if (!client || client.ws !== ws) {
      sendError(ws, '连接状态异常，请重新发送 HELLO');
      return null;
    }
    client.lastSeenAt = Date.now();
    return client;
  }

  function requireClientRoom(ws, client) {
    if (!client.roomCode || !rooms.has(client.roomCode)) {
      client.roomCode = null;
      sendError(ws, '你当前不在任何房间中');
      return null;
    }
    var room = rooms.get(client.roomCode);
    var seatIdx = findSeatIndexByClientId(room, client.clientId);
    if (seatIdx === -1) {
      client.roomCode = null;
      sendError(ws, '房间内未找到你的座位');
      return null;
    }
    return { room: room, seatIdx: seatIdx, seat: room.seats[seatIdx] };
  }

  function handleList(ws, client) {
    sendJson(ws, { type: 'ROOMS', rooms: buildPublicRoomsList() });
    client.lastSeenAt = Date.now();
  }

  function handleCreate(ws, client, msg) {
    if (client.roomCode && rooms.has(client.roomCode)) {
      sendError(ws, '已在房间中，请先离开当前房间');
      return;
    }
    if (rooms.size >= opts.maxRooms) {
      sendError(ws, '服务器房间数量已达上限（100）');
      return;
    }

    var side = msg.side === undefined ? 'A' : msg.side;
    var spirits = msg.spirits === undefined ? false : msg.spirits;
    var crescendo = msg.crescendo === undefined ? false : msg.crescendo;
    var pulse = msg.pulse === undefined ? false : msg.pulse;
    var isPrivate = msg.private === undefined ? false : msg.private;

    if (
      ['A', 'B', 'C', 'D'].indexOf(side) === -1 ||
      typeof spirits !== 'boolean' ||
      typeof crescendo !== 'boolean' ||
      typeof pulse !== 'boolean' ||
      typeof isPrivate !== 'boolean'
    ) {
      sendError(ws, '创建房间参数无效');
      return;
    }

    var code = generateRoomCode();
    var now = Date.now();
    var room = {
      code: code,
      phase: 'waiting',
      side: side,
      spirits: spirits,
      crescendo: crescendo,
      pulse: pulse,
      private: isPrivate,
      soloVsBot: false,
      aiParticipated: false,
      statsRecorded: false,
      matchStartedAt: null,
      host: 0,
      seats: [
        {
          clientId: client.clientId,
          name: client.nickname,
          userId: client.userId || '',
          opyUsername: client.username || '',
          bot: false,
          online: true,
          autoBot: false,
        },
      ],
      state: null,
      rev: 0,
      turnUndoStack: [],
      chat: [],
      log: [],
      lastAction: null,
      createdAt: now,
      lastActivityAt: now,
      aiTimer: null,
      reclaimTimer: null,
      seatTimers: new Map(),
    };

    rooms.set(code, room);
    client.roomCode = code;

    sendRoomToSeat(room, 0);
    if (!room.private) {
      broadcastRoomsToLobby();
    }
  }

  function handleJoin(ws, client, msg) {
    if (client.roomCode && rooms.has(client.roomCode)) {
      sendError(ws, '已在房间中，请先离开当前房间');
      return;
    }
    if (typeof msg.code !== 'string' || msg.code.trim().length > 16) {
      sendError(ws, '邀请码格式无效');
      return;
    }
    var code = msg.code.trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code) || !rooms.has(code)) {
      sendError(ws, '房间不存在或邀请码无效');
      return;
    }

    var room = rooms.get(code);
    if (room.phase !== 'waiting') {
      sendError(ws, '该房间已开始或已结束，无法加入');
      return;
    }
    if (room.seats.length >= 4) {
      sendError(ws, '房间人数已满（最多 4 人）');
      return;
    }

    room.seats.push({
      clientId: client.clientId,
      name: client.nickname,
      userId: client.userId || '',
      opyUsername: client.username || '',
      bot: false,
      online: true,
      autoBot: false,
    });
    room.lastActivityAt = Date.now();
    client.roomCode = code;

    broadcastRoom(room);
    if (!room.private) {
      broadcastRoomsToLobby();
    }
  }

  function handleAddBot(ws, client) {
    var ctx = requireClientRoom(ws, client);
    if (!ctx) return;
    var room = ctx.room;

    if (room.phase !== 'waiting') {
      sendError(ws, '仅在等待阶段可添加 AI');
      return;
    }
    if (ctx.seatIdx !== room.host) {
      sendError(ws, '仅房主可添加 AI');
      return;
    }
    if (room.seats.length >= 4) {
      sendError(ws, '房间人数已满（最多 4 人）');
      return;
    }

    room.seats.push({
      clientId: null,
      name: pickBotName(room.seats),
      userId: '',
      opyUsername: '',
      bot: true,
      online: false,
      autoBot: false,
    });
    room.lastActivityAt = Date.now();

    broadcastRoom(room);
    if (!room.private) {
      broadcastRoomsToLobby();
    }
  }

  function handleKick(ws, client, msg) {
    var ctx = requireClientRoom(ws, client);
    if (!ctx) return;
    var room = ctx.room;

    if (room.phase !== 'waiting') {
      sendError(ws, '仅在等待阶段可踢出座位');
      return;
    }
    if (ctx.seatIdx !== room.host) {
      sendError(ws, '仅房主可踢人');
      return;
    }
    if (!Number.isInteger(msg.seat) || msg.seat < 0 || msg.seat >= room.seats.length) {
      sendError(ws, '无效的座位号');
      return;
    }
    if (msg.seat === room.host) {
      sendError(ws, '房主不能踢出自己');
      return;
    }

    removeWaitingSeat(room, msg.seat, '你已被房主移出房间');
  }

  function handleStart(ws, client) {
    var ctx = requireClientRoom(ws, client);
    if (!ctx) return;
    var room = ctx.room;

    if (room.phase !== 'waiting') {
      sendError(ws, '对局已经开始');
      return;
    }
    if (ctx.seatIdx !== room.host) {
      sendError(ws, '仅房主可以开始对局');
      return;
    }
    if (room.seats.length < 2 || room.seats.length > 4) {
      sendError(ws, '联机对局需要 2–4 名玩家');
      return;
    }

    clearAllSeatTimers(room);

    var humanCount = 0;
    for (var h = 0; h < room.seats.length; h++) {
      if (!room.seats[h].bot) humanCount++;
    }
    room.soloVsBot = humanCount === 1;
    room.aiParticipated = room.seats.some(function (s) {
      return s.bot || s.autoBot;
    });
    room.statsRecorded = false;
    room.matchStartedAt = Date.now();

    var seed = crypto.randomInt(1, 2147483647);
    room.state = E.newGame(room.seats.length, seed, {
      board_side: room.side,
      nature_spirits: room.spirits,
      crescendo: room.crescendo,
      pulse: room.pulse,
    });
    room.phase = 'playing';
    room.rev += 1;
    room.turnUndoStack = [];
    room.lastAction = null;
    room.log = [];
    room.lastActivityAt = Date.now();

    pushLog(
      room,
      room.host,
      '开启对局（' +
        room.seats.length +
        ' 人 · ' +
        room.side +
        '面' +
        (room.spirits ? ' · 自然之灵' : '') +
        (room.crescendo ? ' · 共鸣渐强' : '') +
        (room.pulse ? ' · 律动' : '') +
        '）',
      1
    );

    for (var i = 0; i < room.seats.length; i++) {
      var s = room.seats[i];
      if (!s.bot && !s.online && s.clientId) {
        schedulePlayingOfflineBotTimer(room, s.clientId);
      }
    }

    publishGame(room);
    if (!room.private) {
      broadcastRoomsToLobby();
    }

    var activeSeatObj = room.seats[room.state.active_seat];
    if (activeSeatObj && (activeSeatObj.bot || activeSeatObj.autoBot)) {
      scheduleAiStep(room);
    }
  }

  function handleChat(ws, client, msg) {
    var ctx = requireClientRoom(ws, client);
    if (!ctx) return;
    var room = ctx.room;

    var text = sanitizeChatText(msg.text, opts.maxChatLen);
    if (!text) {
      sendError(ws, '聊天内容不能为空');
      return;
    }

    room.chat.push({
      name: ctx.seat.name,
      text: text,
    });
    if (room.chat.length > opts.maxChatHistory) {
      room.chat.shift();
    }
    room.lastActivityAt = Date.now();

    broadcastRoom(room);
  }

  function handleAction(ws, client, msg) {
    var ctx = requireClientRoom(ws, client);
    if (!ctx) return;
    var room = ctx.room;

    if (room.phase !== 'playing' || !room.state || room.state.status !== 'active') {
      sendError(ws, '当前不在进行中的对局');
      return;
    }
    if (!Number.isInteger(msg.rev) || msg.rev !== room.rev) {
      sendError(ws, '状态版本已变更，请同步后重试');
      return;
    }
    if (ctx.seatIdx !== room.state.active_seat) {
      sendError(ws, '还没轮到你的回合');
      return;
    }
    if (!isPlainObject(msg.action)) {
      sendError(ws, '无效的动作对象');
      return;
    }

    var prevState = room.state;
    var prevLog = room.log.slice();
    var prevLastAction = room.lastAction ? Object.assign({}, room.lastAction) : null;

    var res;
    try {
      res = E.applyAction(prevState, ctx.seatIdx, msg.action);
    } catch (err) {
      sendError(ws, err.message || '非法操作');
      return;
    }

    var canonical =
      res.events && res.events[0] && res.events[0].action ? res.events[0].action : msg.action;

    if (canonical.type === 'end_turn') {
      room.turnUndoStack = [];
    } else {
      room.turnUndoStack.push({
        state: prevState,
        log: prevLog,
        lastAction: prevLastAction,
      });
    }

    room.state = res.state;
    room.rev += 1;
    room.lastAction = Object.assign({}, canonical, { seat: ctx.seatIdx });
    room.lastActivityAt = Date.now();

    var desc = AI.describeActionZh(canonical);
    if (desc) {
      pushLog(room, ctx.seatIdx, desc, prevState.round);
    }

    finalizeMatchIfFinished(room);

    publishGame(room);

    if (room.phase === 'playing') {
      var nextSeat = room.seats[room.state.active_seat];
      if (nextSeat && (nextSeat.bot || nextSeat.autoBot)) {
        scheduleAiStep(room);
      }
    }
  }

  function handleUndo(ws, client, msg) {
    var ctx = requireClientRoom(ws, client);
    if (!ctx) return;
    var room = ctx.room;

    if (room.phase !== 'playing' || !room.state || room.state.status !== 'active') {
      sendError(ws, '当前不在进行中的对局');
      return;
    }
    if (!Number.isInteger(msg.rev) || msg.rev !== room.rev) {
      sendError(ws, '状态版本已变更，无法撤销');
      return;
    }
    if (ctx.seatIdx !== room.state.active_seat || ctx.seat.bot || ctx.seat.autoBot) {
      sendError(ws, '仅当前行动玩家可以撤销本回合操作');
      return;
    }
    if (room.turnUndoStack.length === 0) {
      sendError(ws, '本回合没有可撤销的操作');
      return;
    }

    var snapshot = room.turnUndoStack.pop();
    room.state = snapshot.state;
    room.log = snapshot.log;
    room.lastAction = snapshot.lastAction;
    room.rev += 1;
    room.undoRev = room.rev;
    room.lastActivityAt = Date.now();

    publishGame(room);
  }

  function handleLeave(ws, client) {
    var ctx = requireClientRoom(ws, client);
    if (!ctx) return;
    var room = ctx.room;
    var seatIdx = ctx.seatIdx;

    if (room.phase === 'waiting') {
      removeWaitingSeat(room, seatIdx, '已离开房间');
      return;
    }

    // Playing or finished: active leave turns seat into AI permanently
    clearSeatTimer(room, client.clientId);
    client.roomCode = null;

    var seat = room.seats[seatIdx];
    if (room.phase === 'playing') {
      room.aiParticipated = true;
    }
    seat.bot = true;
    seat.autoBot = false;
    seat.online = false;
    seat.clientId = null;
    seat.userId = '';
    seat.opyUsername = '';
    room.lastActivityAt = Date.now();

    var left = { type: 'LEFT', message: '已退出对局，由 AI 接管座位' };

    if (!hasAnyHuman(room)) {
      destroyRoom(room, null);
      sendJson(ws, left);
      return;
    }

    if (room.host === seatIdx) {
      var nextHost = findNextHostSeat(room, seatIdx);
      if (nextHost !== -1) {
        room.host = nextHost;
      }
    }

    if (allHumansOffline(room)) {
      startReclaimTimer(room);
      sendJson(ws, left);
      return;
    }

    if (room.phase === 'playing' && room.state && room.state.active_seat === seatIdx) {
      room.turnUndoStack = [];
    }

    publishGame(room);
    sendJson(ws, left);

    if (
      room.phase === 'playing' &&
      room.state &&
      room.state.status === 'active' &&
      room.state.active_seat === seatIdx
    ) {
      scheduleAiStep(room);
    }
  }

  function handleRematch(ws, client) {
    var ctx = requireClientRoom(ws, client);
    if (!ctx) return;
    var room = ctx.room;

    if (room.phase !== 'finished') {
      sendError(ws, '仅在结算后可发起再来一局');
      return;
    }
    if (ctx.seatIdx !== room.host) {
      sendError(ws, '仅房主可返回等待房间');
      return;
    }

    clearAiTimer(room);
    clearReclaimTimer(room);
    clearAllSeatTimers(room);

    room.phase = 'waiting';
    room.soloVsBot = false;
    room.aiParticipated = false;
    room.statsRecorded = false;
    room.matchStartedAt = null;
    room.state = null;
    room.rev += 1;
    room.turnUndoStack = [];
    room.lastAction = null;
    room.log = [];
    room.lastActivityAt = Date.now();

    for (var i = 0; i < room.seats.length; i++) {
      var s = room.seats[i];
      if (!s.bot) {
        s.autoBot = false;
        if (!s.online && s.clientId) {
          scheduleWaitingDisconnectTimer(room, s.clientId);
        }
      }
    }

    broadcastRoom(room);
    if (!room.private) {
      broadcastRoomsToLobby();
    }
  }

  function handleMessage(ws, rawData) {
    if (destroyed) return;
    var text;
    try {
      text = typeof rawData === 'string' ? rawData : rawData.toString('utf8');
    } catch (_e) {
      sendError(ws, '无法读取消息');
      return;
    }

    var msg;
    try {
      msg = JSON.parse(text);
    } catch (_e2) {
      sendError(ws, '消息必须为合法 JSON');
      return;
    }

    if (!isPlainObject(msg) || typeof msg.type !== 'string') {
      sendError(ws, '消息缺少有效的 type 字段');
      return;
    }

    if (msg.type === 'PING') {
      sendJson(ws, { type: 'PONG' });
      return;
    }

    if (msg.type === 'HELLO') {
      handleHello(ws, msg);
      return;
    }

    var client = requireAuthedClient(ws);
    if (!client) return;

    switch (msg.type) {
      case 'LIST':
        handleList(ws, client);
        break;
      case 'CREATE':
        handleCreate(ws, client, msg);
        break;
      case 'JOIN':
        handleJoin(ws, client, msg);
        break;
      case 'ADD_BOT':
        handleAddBot(ws, client);
        break;
      case 'KICK':
        handleKick(ws, client, msg);
        break;
      case 'START':
        handleStart(ws, client);
        break;
      case 'CHAT':
        handleChat(ws, client, msg);
        break;
      case 'ACTION':
        handleAction(ws, client, msg);
        break;
      case 'UNDO':
        handleUndo(ws, client, msg);
        break;
      case 'LEAVE':
        handleLeave(ws, client);
        break;
      case 'REMATCH':
        handleRematch(ws, client);
        break;
      default:
        sendError(ws, '不支持的消息类型: ' + msg.type);
    }
  }

  function handleDisconnect(ws) {
    if (destroyed || !ws || !ws._clientId) return;
    var client = clients.get(ws._clientId);
    if (!client || client.ws !== ws) {
      // Already replaced by a newer connection for the same clientId
      return;
    }

    client.ws = null;
    client.lastSeenAt = Date.now();

    if (!client.roomCode || !rooms.has(client.roomCode)) {
      client.roomCode = null;
      return;
    }

    var room = rooms.get(client.roomCode);
    var seatIdx = findSeatIndexByClientId(room, client.clientId);
    if (seatIdx === -1) {
      client.roomCode = null;
      return;
    }

    var seat = room.seats[seatIdx];
    seat.online = false;

    if (room.phase === 'waiting') {
      broadcastRoom(room);
      if (!room.private && allHumansOffline(room)) {
        broadcastRoomsToLobby();
      }
      scheduleWaitingDisconnectTimer(room, client.clientId);
      return;
    }

    if (allHumansOffline(room)) {
      startReclaimTimer(room);
      return;
    }

    broadcastRoom(room);
    if (room.phase === 'playing' && !seat.autoBot) {
      schedulePlayingOfflineBotTimer(room, client.clientId);
    }
  }

  function sweepIdle() {
    if (destroyed) return;
    var now = Date.now();
    rooms.forEach(function (room) {
      var idleLimit = isSoloVsBotPlaying(room) ? opts.soloVsBotIdleRoomMs : opts.idleRoomMs;
      if (idleLimit > 0 && now - room.lastActivityAt >= idleLimit) {
        destroyRoom(room, '房间因长时间空闲已关闭');
      }
    });

    clients.forEach(function (client, clientId) {
      if (!client.ws && client.roomCode === null && now - client.lastSeenAt >= opts.disconnectedClientTtlMs) {
        clients.delete(clientId);
      }
    });
  }

  function restorePlayingRoom(saved) {
    var now = Date.now();
    var idleLimit = saved.soloVsBot ? opts.soloVsBotIdleRoomMs : opts.idleRoomMs;
    if ((idleLimit > 0 && now - saved.lastActivityAt >= idleLimit) ||
        (saved.reclaimAt !== null && saved.reclaimAt <= now)) {
      store.remove(saved.code);
      return;
    }
    var ids = new Set();
    var seats = saved.seats.map(function (s) {
      if (typeof s.bot !== 'boolean' || typeof s.name !== 'string') throw new Error('Invalid seat');
      if (!s.bot) {
        if (!isValidClientId(s.clientId) || ids.has(s.clientId) || clients.has(s.clientId)) {
          throw new Error('Invalid or duplicate seat owner');
        }
        ids.add(s.clientId);
      }
      return {
        clientId: s.bot ? null : s.clientId,
        name: s.name,
        userId: '',
        opyUsername: '',
        bot: s.bot,
        online: false,
        autoBot: false,
      };
    });
    var room = Object.assign(saved, {
      phase: 'playing',
      seats: seats,
      aiParticipated: Boolean(saved.aiParticipated) || seats.some(function (s) { return s.bot; }),
      statsRecorded: false,
      matchStartedAt: Number.isFinite(saved.matchStartedAt) ? saved.matchStartedAt : (saved.createdAt || now),
      side: saved.state.board_side,
      spirits: saved.state.nature_spirits,
      crescendo: saved.state.crescendo,
      pulse: saved.state.pulse,
      chat: [],
      aiTimer: null,
      reclaimTimer: null,
      seatTimers: new Map(),
    });
    rooms.set(room.code, room);
    seats.forEach(function (s) {
      if (!s.bot) {
        clients.set(s.clientId, {
          clientId: s.clientId,
          nickname: s.name,
          userId: '',
          username: '',
          ws: null,
          roomCode: room.code,
          lastSeenAt: now,
        });
      }
    });
    // HELLO reclaims an existing seat. Do not advance AI while nobody is back.
    startReclaimTimer(room);
  }

  if (store) {
    store.restore(restorePlayingRoom);
    console.log('[room-store] restored %d active rooms', rooms.size);
  }

  var idleSweepTimer = null;
  if (opts.idleCheckIntervalMs > 0) {
    idleSweepTimer = setInterval(sweepIdle, opts.idleCheckIntervalMs);
    if (typeof idleSweepTimer.unref === 'function') {
      idleSweepTimer.unref();
    }
  }

  function destroy() {
    destroyed = true;
    if (idleSweepTimer) {
      clearInterval(idleSweepTimer);
      idleSweepTimer = null;
    }
    rooms.forEach(function (room) {
      clearRoomTimers(room);
    });
    rooms.clear();
    clients.clear();
  }

  function getRoomCount() {
    return rooms.size;
  }

  function getPublicRoomCount() {
    return buildPublicRoomsList().length;
  }

  function getOnlineClientCount() {
    var count = 0;
    clients.forEach(function (client) {
      if (client.ws && client.ws.readyState === WS_OPEN) {
        count++;
      }
    });
    return count;
  }

  function getRoomSnapshot(code) {
    var room = rooms.get(code);
    if (!room) return null;
    return buildRoomMessageForSeat(room, 0);
  }

  return {
    handleMessage: handleMessage,
    handleDisconnect: handleDisconnect,
    sweepIdle: sweepIdle,
    destroy: destroy,
    getRoomCount: getRoomCount,
    getPublicRoomCount: getPublicRoomCount,
    getOnlineClientCount: getOnlineClientCount,
    getRoomSnapshot: getRoomSnapshot,
    redactStateForSeat: redactStateForSeat,
  };
}

module.exports = {
  createRoomManager: createRoomManager,
  redactStateForSeat: redactStateForSeat,
  sanitizeNickname: sanitizeNickname,
  sanitizeChatText: sanitizeChatText,
  DEFAULTS: DEFAULTS,
};
