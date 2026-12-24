#!/usr/bin/env node
'use strict';

var assert = require('assert');
var crypto = require('crypto');
var EventEmitter = require('events');
var http = require('http');
var fs = require('fs');
var os = require('os');
var path = require('path');

var E = require('../public/engine.js');
var AI = require('../public/ai.js');
var { createRoomManager } = require('../server/roomManager.js');

/* =========================================================================
   Test Harness & Helpers
   ========================================================================= */
function sleep(ms) {
  return new Promise(function (resolve) {
    setTimeout(resolve, ms);
  });
}

function createFakeWs() {
  var sent = [];
  var ws = {
    readyState: 1,
    closed: false,
    closeCode: null,
    closeReason: null,
    sent: sent,
    send: function (str) {
      sent.push(JSON.parse(str));
    },
    close: function (code, reason) {
      ws.closed = true;
      ws.readyState = 3;
      ws.closeCode = code;
      ws.closeReason = reason;
    },
    drain: function () {
      var copy = sent.slice();
      sent.length = 0;
      return copy;
    },
    last: function () {
      return sent[sent.length - 1];
    },
  };
  return ws;
}

function sendMsg(rm, ws, obj) {
  rm.handleMessage(ws, JSON.stringify(obj));
}

function hexId(byteLen) {
  return crypto.randomBytes(byteLen || 16).toString('hex');
}

/* =========================================================================
   Minimal RFC 6455 WebSocket Test Shim (used ONLY if 'ws' is not installed)
   ========================================================================= */
function ensureWsModuleForIndexTest() {
  try {
    return { module: require('ws'), shimmed: false };
  } catch (_err) {
    // User installs 'ws' separately; provide a minimal RFC6455 test shim so
    // index.js HTTP + TCP upgrade + ping/pong heartbeat can still be verified.
  }

  var WS_MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

  function encodeFrame(opcode, payloadBuf, mask) {
    var len = payloadBuf.length;
    var headerLen = 2 + (len >= 126 ? (len <= 65535 ? 2 : 8) : 0) + (mask ? 4 : 0);
    var buf = Buffer.alloc(headerLen + len);
    buf[0] = 0x80 | (opcode & 0x0f);
    var offset = 2;
    if (len < 126) {
      buf[1] = (mask ? 0x80 : 0) | len;
    } else if (len <= 65535) {
      buf[1] = (mask ? 0x80 : 0) | 126;
      buf.writeUInt16BE(len, 2);
      offset = 4;
    } else {
      buf[1] = (mask ? 0x80 : 0) | 127;
      buf.writeBigUInt64BE(BigInt(len), 2);
      offset = 10;
    }
    if (mask) {
      var maskKey = crypto.randomBytes(4);
      maskKey.copy(buf, offset);
      offset += 4;
      for (var i = 0; i < len; i++) {
        buf[offset + i] = payloadBuf[i] ^ maskKey[i % 4];
      }
    } else {
      payloadBuf.copy(buf, offset);
    }
    return buf;
  }

  function decodeFrames(state) {
    var frames = [];
    while (state.buf.length >= 2) {
      var b0 = state.buf[0];
      var b1 = state.buf[1];
      var opcode = b0 & 0x0f;
      var masked = (b1 & 0x80) !== 0;
      var len = b1 & 0x7f;
      var pos = 2;
      if (len === 126) {
        if (state.buf.length < 4) break;
        len = state.buf.readUInt16BE(2);
        pos = 4;
      } else if (len === 127) {
        if (state.buf.length < 10) break;
        len = Number(state.buf.readBigUInt64BE(2));
        pos = 10;
      }
      var maskKey = null;
      if (masked) {
        if (state.buf.length < pos + 4) break;
        maskKey = state.buf.subarray(pos, pos + 4);
        pos += 4;
      }
      if (state.buf.length < pos + len) break;
      var payload = Buffer.from(state.buf.subarray(pos, pos + len));
      if (masked && maskKey) {
        for (var i = 0; i < payload.length; i++) {
          payload[i] ^= maskKey[i % 4];
        }
      }
      state.buf = state.buf.subarray(pos + len);
      frames.push({ opcode: opcode, payload: payload });
    }
    return frames;
  }

  function MiniWsSocket(socket, isClient) {
    EventEmitter.call(this);
    var self = this;
    this.socket = socket;
    this.isClient = isClient;
    this.readyState = 1;
    this.autoPong = true;
    var rxState = { buf: Buffer.alloc(0) };

    socket.on('data', function (chunk) {
      rxState.buf = Buffer.concat([rxState.buf, chunk]);
      var frames = decodeFrames(rxState);
      for (var i = 0; i < frames.length; i++) {
        var f = frames[i];
        if (f.opcode === 0x1) {
          self.emit('message', f.payload);
        } else if (f.opcode === 0x8) {
          if (self.readyState === 1) {
            self.readyState = 3;
            try {
              socket.write(encodeFrame(0x8, Buffer.alloc(0), self.isClient));
            } catch (_e) {}
            socket.end();
          }
        } else if (f.opcode === 0x9) {
          self.emit('ping', f.payload);
          if (self.autoPong && self.readyState === 1) {
            try {
              socket.write(encodeFrame(0xa, f.payload, self.isClient));
            } catch (_e) {}
          }
        } else if (f.opcode === 0xa) {
          self.emit('pong', f.payload);
        }
      }
    });

    socket.on('close', function () {
      self.readyState = 3;
      self.emit('close');
    });

    socket.on('error', function (err) {
      self.emit('error', err);
    });
  }
  MiniWsSocket.prototype = Object.create(EventEmitter.prototype);
  MiniWsSocket.prototype.send = function (data) {
    if (this.readyState !== 1) return;
    var buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8');
    this.socket.write(encodeFrame(0x1, buf, this.isClient));
  };
  MiniWsSocket.prototype.ping = function () {
    if (this.readyState !== 1) return;
    this.socket.write(encodeFrame(0x9, Buffer.alloc(0), this.isClient));
  };
  MiniWsSocket.prototype.close = function () {
    if (this.readyState !== 1) return;
    this.readyState = 2;
    try {
      this.socket.write(encodeFrame(0x8, Buffer.alloc(0), this.isClient));
      this.socket.end();
    } catch (_e) {}
  };
  MiniWsSocket.prototype.terminate = function () {
    this.readyState = 3;
    this.socket.destroy();
  };

  function MiniWebSocketServer(opts) {
    EventEmitter.call(this);
    this.opts = opts || {};
    this.clients = new Set();
  }
  MiniWebSocketServer.prototype = Object.create(EventEmitter.prototype);
  MiniWebSocketServer.prototype.handleUpgrade = function (req, socket, _head, cb) {
    var key = req.headers['sec-websocket-key'];
    var accept = crypto
      .createHash('sha1')
      .update(String(key) + WS_MAGIC)
      .digest('base64');
    socket.write(
      'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        'Sec-WebSocket-Accept: ' +
        accept +
        '\r\n\r\n'
    );
    var ws = new MiniWsSocket(socket, false);
    this.clients.add(ws);
    var self = this;
    ws.on('close', function () {
      self.clients.delete(ws);
    });
    cb(ws);
  };
  MiniWebSocketServer.prototype.close = function (cb) {
    this.clients.forEach(function (ws) {
      ws.terminate();
    });
    this.clients.clear();
    if (cb) cb();
  };

  function MiniClientWebSocket(url) {
    EventEmitter.call(this);
    var self = this;
    var parsed = new URL(url);
    var key = crypto.randomBytes(16).toString('base64');
    var req = http.request({
      hostname: parsed.hostname,
      port: parsed.port,
      path: parsed.pathname + parsed.search,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': key,
      },
    });
    this._inner = null;
    this.readyState = 0;

    req.on('upgrade', function (_res, socket) {
      var inner = new MiniWsSocket(socket, true);
      self._inner = inner;
      self.readyState = 1;
      inner.on('message', function (data) {
        self.emit('message', data);
      });
      inner.on('ping', function (data) {
        self.emit('ping', data);
      });
      inner.on('close', function () {
        self.readyState = 3;
        self.emit('close');
      });
      inner.on('error', function (err) {
        self.emit('error', err);
      });
      self.emit('open');
    });

    req.on('response', function (res) {
      self.emit('unexpected-response', req, res);
    });
    req.on('error', function (err) {
      self.emit('error', err);
    });
    req.end();
  }
  MiniClientWebSocket.prototype = Object.create(EventEmitter.prototype);
  MiniClientWebSocket.prototype.send = function (data) {
    if (this._inner) this._inner.send(data);
  };
  MiniClientWebSocket.prototype.close = function () {
    if (this._inner) this._inner.close();
  };
  MiniClientWebSocket.prototype.terminate = function () {
    if (this._inner) this._inner.terminate();
  };
  MiniClientWebSocket.prototype.setAutoPong = function (enabled) {
    if (this._inner) this._inner.autoPong = enabled;
  };

  var shim = MiniClientWebSocket;
  shim.WebSocket = MiniClientWebSocket;
  shim.WebSocketServer = MiniWebSocketServer;

  // Register shim in require.cache under a synthetic 'ws' path only when ws isn't installed
  var Module = require('module');
  var origLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'ws') return shim;
    return origLoad.apply(this, arguments);
  };

  return { module: shim, shimmed: true };
}

/* =========================================================================
   Tests
   ========================================================================= */
var tests = [];
function test(name, fn) {
  tests.push({ name: name, fn: fn });
}

test('1. HELLO, nickname/chat sanitization, clientId privacy, and PING/PONG', function () {
  var rm = createRoomManager();
  try {
    var ws1 = createFakeWs();
    var ws2 = createFakeWs();
    var id1 = hexId(16);
    var id2 = hexId(16);
    assert.strictEqual(id1.length, 32);

    // Pre-HELLO action fails, PING works
    sendMsg(rm, ws1, { type: 'PING' });
    assert.deepStrictEqual(ws1.last(), { type: 'PONG' });
    sendMsg(rm, ws1, { type: 'LIST' });
    assert.strictEqual(ws1.last().type, 'ERROR');

    // Invalid JSON / invalid clientId
    rm.handleMessage(ws1, '{bad json');
    assert.strictEqual(ws1.last().type, 'ERROR');
    sendMsg(rm, ws1, { type: 'HELLO', clientId: 'bad id with spaces!', nickname: 'x' });
    assert.strictEqual(ws1.last().type, 'ERROR');

    // Valid HELLO with oversized nickname + control chars
    ws1.drain();
    sendMsg(rm, ws1, {
      type: 'HELLO',
      clientId: id1,
      nickname: '  \u0007测试超长昵称一二三四五六七八九十  ',
    });
    assert.deepStrictEqual(ws1.drain(), [{ type: 'WELCOME', code: null }]);

    sendMsg(rm, ws2, { type: 'HELLO', clientId: id2, nickname: '   \n\t  ' });
    assert.deepStrictEqual(ws2.drain(), [{ type: 'WELCOME', code: null }]);

    // Create room and verify sanitized nickname & non-exposure of clientId
    sendMsg(rm, ws1, { type: 'CREATE', side: 'B', spirits: true, private: false });
    var roomMsg1 = ws1.last();
    assert.strictEqual(roomMsg1.type, 'ROOM');
    assert.ok(/^[A-Z]{4}$/.test(roomMsg1.code));
    assert.strictEqual(roomMsg1.side, 'B');
    assert.strictEqual(roomMsg1.spirits, true);
    assert.strictEqual(roomMsg1.private, false);
    assert.strictEqual(roomMsg1.host, 0);
    assert.strictEqual(roomMsg1.me, 0);
    assert.strictEqual(roomMsg1.seats[0].name.length, 16);
    assert.ok(!roomMsg1.seats[0].name.includes('\u0007'));
    assert.ok(!JSON.stringify(roomMsg1).includes(id1));

    // Lobby received live ROOMS update without clientId
    var lobbyMsgs = ws2.drain();
    assert.strictEqual(lobbyMsgs.length, 1);
    assert.strictEqual(lobbyMsgs[0].type, 'ROOMS');
    assert.strictEqual(lobbyMsgs[0].rooms.length, 1);
    assert.deepStrictEqual(lobbyMsgs[0].rooms[0], {
      code: roomMsg1.code,
      hostName: roomMsg1.seats[0].name,
      count: 1,
      side: 'B',
      spirits: true,
      crescendo: false,
      pulse: false,
    });
    assert.ok(!JSON.stringify(lobbyMsgs[0]).includes(id1));

    // Chat length truncation and empty rejection
    sendMsg(rm, ws1, { type: 'CHAT', text: '   \u0001  ' });
    assert.strictEqual(ws1.last().type, 'ERROR');
    var longChat = '甲'.repeat(250);
    sendMsg(rm, ws1, { type: 'CHAT', text: longChat });
    assert.strictEqual(ws1.last().type, 'ROOM');
    assert.strictEqual(ws1.last().chat.length, 1);
    assert.strictEqual(Array.from(ws1.last().chat[0].text).length, 200);
  } finally {
    rm.destroy();
  }
});

test('2. Private rooms, JOIN, ADD_BOT, KICK, real 0-based seats, and lobby refresh', function () {
  var rm = createRoomManager();
  try {
    var wsHost = createFakeWs();
    var wsP2 = createFakeWs();
    var wsLobby = createFakeWs();

    sendMsg(rm, wsHost, { type: 'HELLO', clientId: hexId(), nickname: '房主' });
    sendMsg(rm, wsP2, { type: 'HELLO', clientId: hexId(), nickname: '玩家二' });
    sendMsg(rm, wsLobby, { type: 'HELLO', clientId: hexId(), nickname: '围观' });
    wsHost.drain();
    wsP2.drain();
    wsLobby.drain();

    // Private room does not appear in LIST or lobby broadcast
    sendMsg(rm, wsHost, { type: 'CREATE', side: 'A', spirits: false, private: true });
    var privCode = wsHost.last().code;
    assert.strictEqual(wsLobby.drain().length, 0);
    sendMsg(rm, wsLobby, { type: 'LIST' });
    assert.deepStrictEqual(wsLobby.last(), { type: 'ROOMS', rooms: [] });

    // Join case-insensitively
    sendMsg(rm, wsP2, { type: 'JOIN', code: privCode.toLowerCase() });
    var p2Room = wsP2.last();
    var hostRoom = wsHost.last();
    assert.strictEqual(p2Room.type, 'ROOM');
    assert.strictEqual(p2Room.me, 1);
    assert.strictEqual(p2Room.host, 0);
    assert.strictEqual(hostRoom.me, 0);
    assert.strictEqual(hostRoom.host, 0);
    assert.strictEqual(p2Room.seats.length, 2);

    // Non-host cannot ADD_BOT, KICK, or START
    sendMsg(rm, wsP2, { type: 'ADD_BOT' });
    assert.strictEqual(wsP2.last().type, 'ERROR');
    sendMsg(rm, wsP2, { type: 'KICK', seat: 0 });
    assert.strictEqual(wsP2.last().type, 'ERROR');
    sendMsg(rm, wsP2, { type: 'START' });
    assert.strictEqual(wsP2.last().type, 'ERROR');

    // Host adds 2 bots -> 4 seats, 3rd ADD_BOT fails
    sendMsg(rm, wsHost, { type: 'ADD_BOT' });
    sendMsg(rm, wsHost, { type: 'ADD_BOT' });
    assert.strictEqual(wsHost.last().seats.length, 4);
    assert.strictEqual(wsHost.last().seats[2].bot, true);
    assert.strictEqual(wsHost.last().seats[2].online, false);
    sendMsg(rm, wsHost, { type: 'ADD_BOT' });
    assert.strictEqual(wsHost.last().type, 'ERROR');

    // Host cannot kick self; kicking seat 1 sends LEFT to P2
    sendMsg(rm, wsHost, { type: 'KICK', seat: 0 });
    assert.strictEqual(wsHost.last().type, 'ERROR');
    wsP2.drain();
    sendMsg(rm, wsHost, { type: 'KICK', seat: 1 });
    assert.strictEqual(wsP2.last().type, 'LEFT');
    assert.strictEqual(wsHost.last().seats.length, 3);
    // Remaining bots shifted down in waiting phase
    assert.strictEqual(wsHost.last().seats[1].bot, true);
    assert.strictEqual(wsHost.last().seats[2].bot, true);
  } finally {
    rm.destroy();
  }
});

test('3. Same clientId new connection replaces old connection & auto-resends ROOM', function () {
  var rm = createRoomManager();
  try {
    var id1 = hexId();
    var ws1Old = createFakeWs();
    var ws1New = createFakeWs();

    sendMsg(rm, ws1Old, { type: 'HELLO', clientId: id1, nickname: '一号' });
    sendMsg(rm, ws1Old, { type: 'CREATE', side: 'A', spirits: true, private: false });
    var code = ws1Old.last().code;
    ws1Old.drain();

    // New connection with same clientId
    sendMsg(rm, ws1New, { type: 'HELLO', clientId: id1, nickname: '一号改名' });
    assert.deepStrictEqual(ws1Old.drain(), [{ type: 'REPLACED' }]);
    assert.strictEqual(ws1Old.closed, true);

    var msgs = ws1New.drain();
    assert.strictEqual(msgs.length, 2);
    assert.deepStrictEqual(msgs[0], { type: 'WELCOME', code: code });
    assert.strictEqual(msgs[1].type, 'ROOM');
    assert.strictEqual(msgs[1].code, code);
    assert.strictEqual(msgs[1].seats[0].name, '一号改名');

    // Closing old socket must NOT mark client offline
    rm.handleDisconnect(ws1Old);
    var snap = rm.getRoomSnapshot(code);
    assert.strictEqual(snap.seats[0].online, true);
  } finally {
    rm.destroy();
  }
});

test('4. State redaction (no seed, null-filled bag/decks, hidden opponent spirit choices & discard)', function () {
  var rm = createRoomManager();
  try {
    var ws0 = createFakeWs();
    var ws1 = createFakeWs();
    sendMsg(rm, ws0, { type: 'HELLO', clientId: hexId(), nickname: 'A' });
    sendMsg(rm, ws1, { type: 'HELLO', clientId: hexId(), nickname: 'B' });

    sendMsg(rm, ws0, { type: 'CREATE', side: 'A', spirits: true, private: false });
    var code = ws0.last().code;
    sendMsg(rm, ws1, { type: 'JOIN', code: code });
    ws0.drain();
    ws1.drain();

    // Cannot start with 1 player (verified earlier, here 2 players start)
    sendMsg(rm, ws0, { type: 'START' });

    var r0 = ws0.last();
    var r1 = ws1.last();
    assert.strictEqual(r0.phase, 'playing');
    assert.strictEqual(r0.me, 0);
    assert.strictEqual(r1.me, 1);

    // No seed
    assert.strictEqual(Object.prototype.hasOwnProperty.call(r0.state, 'seed'), false);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(r1.state, 'seed'), false);

    // Equal-length null arrays for bag, deck, spirit_deck
    assert.ok(r0.state.bag.length > 0);
    assert.ok(r0.state.bag.every(function (x) { return x === null; }));
    assert.ok(r0.state.deck.length > 0);
    assert.ok(r0.state.deck.every(function (x) { return x === null; }));
    assert.ok(r0.state.spirit_deck.length > 0);
    assert.ok(r0.state.spirit_deck.every(function (x) { return x === null; }));

    // Seat 0 sees own 2 spirit choices, Seat 1's spirit choices hidden
    assert.strictEqual(r0.state.players[0].spirit_choices.length, 2);
    assert.strictEqual(typeof r0.state.players[0].spirit_choices[0], 'string');
    assert.deepStrictEqual(r0.state.players[1].spirit_choices, []);

    // Seat 1 sees own 2 spirit choices, Seat 0's spirit choices hidden
    assert.deepStrictEqual(r1.state.players[0].spirit_choices, []);
    assert.strictEqual(r1.state.players[1].spirit_choices.length, 2);
    assert.strictEqual(typeof r1.state.players[1].spirit_choices[0], 'string');

    // Seat 0 chooses spirit -> discarded_cards must remain hidden []
    var spiritPick = r0.state.players[0].spirit_choices[0];
    sendMsg(rm, ws0, {
      type: 'ACTION',
      rev: r0.rev,
      action: { type: 'choose_spirit', card_id: spiritPick },
    });
    var afterPick1 = ws1.last();
    assert.deepStrictEqual(afterPick1.state.discarded_cards, []);
    assert.strictEqual(afterPick1.state.players[0].cards[0].id, spiritPick);
  } finally {
    rm.destroy();
  }
});

test('5. Authoritative ACTION validation, rev checks, and intra-turn UNDO', function () {
  var rm = createRoomManager();
  try {
    var ws0 = createFakeWs();
    var ws1 = createFakeWs();
    sendMsg(rm, ws0, { type: 'HELLO', clientId: hexId(), nickname: 'P0' });
    sendMsg(rm, ws1, { type: 'HELLO', clientId: hexId(), nickname: 'P1' });

    sendMsg(rm, ws0, { type: 'CREATE', side: 'A', spirits: false, private: false });
    var code = ws0.last().code;
    sendMsg(rm, ws1, { type: 'JOIN', code: code });
    sendMsg(rm, ws0, { type: 'START' });

    var r0 = ws0.last();
    var r1 = ws1.last();
    assert.strictEqual(r0.rev, 1);
    assert.strictEqual(r0.canUndo, false);

    // Wrong seat
    sendMsg(rm, ws1, {
      type: 'ACTION',
      rev: r1.rev,
      action: { type: 'take_tokens', group: 0 },
    });
    assert.strictEqual(ws1.last().type, 'ERROR');

    // Wrong rev
    sendMsg(rm, ws0, {
      type: 'ACTION',
      rev: r0.rev + 99,
      action: { type: 'take_tokens', group: 0 },
    });
    assert.strictEqual(ws0.last().type, 'ERROR');

    // Illegal action
    sendMsg(rm, ws0, {
      type: 'ACTION',
      rev: r0.rev,
      action: { type: 'end_turn' },
    });
    assert.strictEqual(ws0.last().type, 'ERROR');

    // Valid take_tokens -> canUndo true for P0, false for P1
    sendMsg(rm, ws0, {
      type: 'ACTION',
      rev: r0.rev,
      action: { type: 'take_tokens', group: 0 },
    });
    r0 = ws0.last();
    r1 = ws1.last();
    assert.strictEqual(r0.rev, 2);
    assert.strictEqual(r0.canUndo, true);
    assert.strictEqual(r1.canUndo, false);
    assert.deepStrictEqual(r0.lastAction, { type: 'take_tokens', group: 0, seat: 0 });

    // Non-active player UNDO fails, wrong rev UNDO fails
    sendMsg(rm, ws1, { type: 'UNDO', rev: r1.rev });
    assert.strictEqual(ws1.last().type, 'ERROR');
    sendMsg(rm, ws0, { type: 'UNDO', rev: r0.rev - 1 });
    assert.strictEqual(ws0.last().type, 'ERROR');

    // Valid UNDO restores token_groups[0], clears pending_tokens, increments rev
    sendMsg(rm, ws0, { type: 'UNDO', rev: r0.rev });
    r0 = ws0.last();
    assert.strictEqual(r0.rev, 3);
    assert.strictEqual(r0.undo, true);
    assert.strictEqual(r0.canUndo, false);
    assert.strictEqual(r0.state.pending_tokens.length, 0);
    assert.strictEqual(r0.state.token_groups[0].length, 3);
    assert.strictEqual(r0.lastAction, null);

    // Complete full turn -> UNDO after end_turn fails
    sendMsg(rm, ws0, { type: 'ACTION', rev: r0.rev, action: { type: 'take_tokens', group: 1 } });
    assert.strictEqual(ws0.last().undo, false);
    for (var i = 0; i < 3; i++) {
      r0 = ws0.last();
      var color = r0.state.pending_tokens[0];
      sendMsg(rm, ws0, {
        type: 'ACTION',
        rev: r0.rev,
        action: { type: 'place_token', color: color, cell: i },
      });
    }
    r0 = ws0.last();
    sendMsg(rm, ws0, { type: 'ACTION', rev: r0.rev, action: { type: 'end_turn' } });
    r0 = ws0.last();
    r1 = ws1.last();
    assert.strictEqual(r0.state.active_seat, 1);
    assert.strictEqual(r0.canUndo, false);
    assert.strictEqual(r1.canUndo, false);
    sendMsg(rm, ws0, { type: 'UNDO', rev: r0.rev });
    assert.strictEqual(ws0.last().type, 'ERROR');
  } finally {
    rm.destroy();
  }
});

test('6. Full AI match completion + REMATCH by host returns room to waiting', async function () {
  var rm = createRoomManager({ aiStepDelayMs: 1 });
  try {
    var ws0 = createFakeWs();
    var wsLobby = createFakeWs();
    sendMsg(rm, ws0, { type: 'HELLO', clientId: hexId(), nickname: '人机挑战者' });
    sendMsg(rm, wsLobby, { type: 'HELLO', clientId: hexId(), nickname: '大厅' });

    sendMsg(rm, ws0, { type: 'CREATE', side: 'A', spirits: false, private: false });
    var code = ws0.last().code;
    sendMsg(rm, ws0, { type: 'ADD_BOT' });
    wsLobby.drain();

    sendMsg(rm, ws0, { type: 'START' });
    // Public room removed from lobby when started
    assert.deepStrictEqual(wsLobby.last(), { type: 'ROOMS', rooms: [] });

    // Human plays simple turns while AI auto-plays until finished
    var safety = 0;
    while (ws0.last().phase === 'playing' && safety < 200) {
      safety++;
      var snap = ws0.last();
      if (snap.state.active_seat !== 0) {
        await sleep(5);
        continue;
      }
      var legal = E.legalActions(snap.state, 0);
      var pick =
        legal.find(function (a) { return a.type === 'end_turn'; }) ||
        legal.find(function (a) { return a.type === 'place_token'; }) ||
        legal.find(function (a) { return a.type === 'take_tokens'; }) ||
        legal[0];
      sendMsg(rm, ws0, { type: 'ACTION', rev: snap.rev, action: pick });
    }

    assert.strictEqual(ws0.last().phase, 'finished', 'Match should finish cleanly');
    assert.strictEqual(ws0.last().state.status, 'finished');
    var prevRev = ws0.last().rev;

    wsLobby.drain();
    sendMsg(rm, ws0, { type: 'REMATCH' });
    var back = ws0.last();
    assert.strictEqual(back.type, 'ROOM');
    assert.strictEqual(back.phase, 'waiting');
    assert.strictEqual(back.state, null);
    assert.strictEqual(back.rev, prevRev + 1);
    assert.strictEqual(back.seats.length, 2);

    // Public room re-appears in lobby
    assert.strictEqual(wsLobby.last().type, 'ROOMS');
    assert.strictEqual(wsLobby.last().rooms.length, 1);
    assert.strictEqual(wsLobby.last().rooms[0].code, code);
  } finally {
    rm.destroy();
  }
});

test('7. Timers: 45s waiting kick + host transfer, 60s playing AI takeover + immediate restore', async function () {
  var rm = createRoomManager({
    waitingDisconnectMs: 60,
    playingOfflineBotMs: 60,
    allOfflineReclaimMs: 250,
    aiStepDelayMs: 10,
  });
  try {
    // Part A: Waiting disconnect 45s -> removed + host transferred
    var idH = hexId();
    var idG = hexId();
    var wsH = createFakeWs();
    var wsG = createFakeWs();
    sendMsg(rm, wsH, { type: 'HELLO', clientId: idH, nickname: '原房主' });
    sendMsg(rm, wsG, { type: 'HELLO', clientId: idG, nickname: '接任者' });
    sendMsg(rm, wsH, { type: 'CREATE', side: 'A', spirits: false, private: false });
    var code = wsH.last().code;
    sendMsg(rm, wsG, { type: 'JOIN', code: code });

    rm.handleDisconnect(wsH);
    assert.strictEqual(wsG.last().seats[0].online, false);
    await sleep(95);
    var afterKick = wsG.last();
    assert.strictEqual(afterKick.seats.length, 1);
    assert.strictEqual(afterKick.host, 0);
    assert.strictEqual(afterKick.me, 0);
    assert.strictEqual(afterKick.seats[0].name, '接任者');

    // Reconnecting old host gets WELCOME with null
    var wsHRe = createFakeWs();
    sendMsg(rm, wsHRe, { type: 'HELLO', clientId: idH, nickname: '原房主' });
    assert.deepStrictEqual(wsHRe.last(), { type: 'WELCOME', code: null });

    // Part B: Playing disconnect 60s -> AI takeover -> reconnect immediately restores
    sendMsg(rm, wsHRe, { type: 'JOIN', code: code });
    sendMsg(rm, wsG, { type: 'START' });
    assert.strictEqual(wsG.last().state.active_seat, 0);

    // Seat 0 (接任者) disconnects while active -> becomes autoBot after 60ms and AI acts
    rm.handleDisconnect(wsG);
    assert.strictEqual(wsHRe.last().seats[0].online, false);
    await sleep(110);

    var seenByP1 = wsHRe.last();
    assert.strictEqual(seenByP1.seats[0].autoBot, true);
    assert.ok(seenByP1.rev > 1, 'AutoBot should have played moves');

    // Seat 0 reconnects -> immediately restores online=true, autoBot=false
    var wsGRe = createFakeWs();
    sendMsg(rm, wsGRe, { type: 'HELLO', clientId: idG, nickname: '接任者' });
    var msgsG = wsGRe.drain();
    assert.deepStrictEqual(msgsG[0], { type: 'WELCOME', code: code });
    assert.strictEqual(msgsG[1].type, 'ROOM');
    assert.strictEqual(msgsG[1].me, 0);
    assert.strictEqual(msgsG[1].seats[0].online, true);
    assert.strictEqual(msgsG[1].seats[0].autoBot, false);
  } finally {
    rm.destroy();
  }
});

test('8. Active LEAVE -> AI takeover + host transfer; all offline -> pause AI & 180s reclaim', async function () {
  var rm = createRoomManager({
    playingOfflineBotMs: 40,
    allOfflineReclaimMs: 90,
    aiStepDelayMs: 15,
  });
  try {
    var id0 = hexId();
    var id1 = hexId();
    var ws0 = createFakeWs();
    var ws1 = createFakeWs();

    sendMsg(rm, ws0, { type: 'HELLO', clientId: id0, nickname: '房主0' });
    sendMsg(rm, ws1, { type: 'HELLO', clientId: id1, nickname: '玩家1' });
    sendMsg(rm, ws0, { type: 'CREATE', side: 'A', spirits: false, private: false });
    var code = ws0.last().code;
    sendMsg(rm, ws1, { type: 'JOIN', code: code });
    sendMsg(rm, ws0, { type: 'START' });

    // Host actively leaves during playing -> seat 0 becomes permanent bot, host transfers to seat 1
    sendMsg(rm, ws0, { type: 'LEAVE' });
    assert.strictEqual(ws0.last().type, 'LEFT');
    await sleep(30);
    var p1View = ws1.last();
    assert.strictEqual(p1View.host, 1);
    assert.strictEqual(p1View.seats[0].bot, true);
    assert.ok(p1View.rev >= 2, 'AI should immediately start taking seat 0 turn');

    // Now the only remaining human (seat 1) goes offline -> AI must PAUSE, then room reclaimed after 90ms
    rm.handleDisconnect(ws1);
    var revAtDisconnect = rm.getRoomSnapshot(code).rev;
    await sleep(45);
    assert.strictEqual(
      rm.getRoomSnapshot(code).rev,
      revAtDisconnect,
      'AI must pause while all humans are offline'
    );

    // Wait past reclaim timeout -> room destroyed
    await sleep(75);
    assert.strictEqual(rm.getRoomCount(), 0);
    var ws1Re = createFakeWs();
    sendMsg(rm, ws1Re, { type: 'HELLO', clientId: id1, nickname: '玩家1' });
    assert.deepStrictEqual(ws1Re.last(), { type: 'WELCOME', code: null });
  } finally {
    rm.destroy();
  }
});

test('9. Max 100 rooms cap & idle room cleanup', async function () {
  var rm = createRoomManager({
    maxRooms: 100,
    idleRoomMs: 50,
    idleCheckIntervalMs: 0,
  });
  try {
    var sockets = [];
    for (var i = 0; i < 100; i++) {
      var ws = createFakeWs();
      sendMsg(rm, ws, { type: 'HELLO', clientId: hexId(), nickname: 'U' + i });
      sendMsg(rm, ws, { type: 'CREATE', side: 'A', spirits: false, private: true });
      assert.strictEqual(ws.last().type, 'ROOM');
      sockets.push(ws);
    }
    assert.strictEqual(rm.getRoomCount(), 100);

    var ws101 = createFakeWs();
    sendMsg(rm, ws101, { type: 'HELLO', clientId: hexId(), nickname: 'Overflow' });
    sendMsg(rm, ws101, { type: 'CREATE', side: 'A', spirits: false, private: false });
    assert.strictEqual(ws101.last().type, 'ERROR');
    assert.strictEqual(rm.getRoomCount(), 100);

    // Idle sweep closes idle rooms and notifies online clients with LEFT
    await sleep(70);
    rm.sweepIdle();
    assert.strictEqual(rm.getRoomCount(), 0);
    assert.strictEqual(sockets[0].last().type, 'LEFT');

    // Capacity freed
    sendMsg(rm, ws101, { type: 'CREATE', side: 'A', spirits: false, private: false });
    assert.strictEqual(ws101.last().type, 'ROOM');
    assert.strictEqual(rm.getRoomCount(), 1);
  } finally {
    rm.destroy();
  }
});

test('10. index.js HTTP /api/health, 404 non-static, PORT, /ws upgrade, and 30s ping heartbeat', async function () {
  var wsLoad = ensureWsModuleForIndexTest();
  var WebSocketClient = wsLoad.module.WebSocket || wsLoad.module;
  var { createServer } = require('../server/index.js');

  var srv = createServer({
    heartbeatIntervalMs: 45,
    roomManagerOptions: { idleCheckIntervalMs: 0 },
  });

  try {
    var addr = await srv.start(0, '127.0.0.1');
    var baseUrl = 'http://127.0.0.1:' + addr.port;
    var wsUrl = 'ws://127.0.0.1:' + addr.port + '/ws';

    // 1. /api/health initial
    var healthRes = await fetch(baseUrl + '/api/health');
    assert.strictEqual(healthRes.status, 200);
    var healthJson = await healthRes.json();
    assert.deepStrictEqual(healthJson, {
      ok: true,
      service: 'harmonies-web',
      rooms: 0,
      clients: 0,
    });

    // 2. Non-health routes return 404 (no static files)
    var staticRes = await fetch(baseUrl + '/index.html');
    assert.strictEqual(staticRes.status, 404);

    // 3. Invalid WS path rejected
    await new Promise(function (resolve, reject) {
      var badWs = new WebSocketClient('ws://127.0.0.1:' + addr.port + '/other');
      badWs.on('unexpected-response', function (_req, res) {
        assert.strictEqual(res.statusCode, 404);
        resolve();
      });
      badWs.on('error', function () {
        resolve();
      });
      badWs.on('open', function () {
        badWs.close();
        reject(new Error('Should not upgrade /other'));
      });
    });

    // 4. Connect WS client on /ws, HELLO -> WELCOME, CREATE -> ROOM, health counts
    var client1 = new WebSocketClient(wsUrl);
    var inbox1 = [];
    await new Promise(function (resolve, reject) {
      client1.on('open', resolve);
      client1.on('error', reject);
    });
    client1.on('message', function (raw) {
      inbox1.push(JSON.parse(raw.toString('utf8')));
    });

    client1.send(JSON.stringify({ type: 'HELLO', clientId: hexId(), nickname: 'TCP玩家' }));
    await sleep(30);
    assert.deepStrictEqual(inbox1[0], { type: 'WELCOME', code: null });

    client1.send(JSON.stringify({ type: 'CREATE', side: 'A', spirits: true, private: false }));
    await sleep(30);
    assert.strictEqual(inbox1[1].type, 'ROOM');

    var healthRes2 = await fetch(baseUrl + '/api/health');
    var healthJson2 = await healthRes2.json();
    assert.deepStrictEqual(healthJson2, {
      ok: true,
      service: 'harmonies-web',
      rooms: 1,
      clients: 1,
    });

    client1.close();
    await sleep(30);

    // 5. Heartbeat terminates silent client if it stops answering pong (test with shim or raw socket)
    if (wsLoad.shimmed) {
      var silent = new WebSocketClient(wsUrl);
      await new Promise(function (resolve, reject) {
        silent.on('open', resolve);
        silent.on('error', reject);
      });
      silent.setAutoPong(false);
      var closedByHeartbeat = await new Promise(function (resolve) {
        var timer = setTimeout(function () { resolve(false); }, 400);
        silent.on('close', function () {
          clearTimeout(timer);
          resolve(true);
        });
      });
      assert.strictEqual(closedByHeartbeat, true);
    }
  } finally {
    await srv.close();
  }
});

test('11. Solo-vs-Bot playing room skips 180s reclaim & idle sweep, pauses/resumes AI, destroys on LEAVE', async function () {
  var rm = createRoomManager({
    playingOfflineBotMs: 30,
    allOfflineReclaimMs: 60,
    idleRoomMs: 60,
    disconnectedClientTtlMs: 60,
    aiStepDelayMs: 20,
    idleCheckIntervalMs: 0,
  });
  try {
    var id0 = hexId();
    var ws0 = createFakeWs();

    sendMsg(rm, ws0, { type: 'HELLO', clientId: id0, nickname: '单人AI房主' });
    sendMsg(rm, ws0, { type: 'CREATE', side: 'A', spirits: false, private: true });
    var code = ws0.last().code;
    sendMsg(rm, ws0, { type: 'ADD_BOT' });
    sendMsg(rm, ws0, { type: 'START' });

    // Human completes turn 1 -> active_seat becomes 1 (bot's turn)
    var snap = ws0.last();
    sendMsg(rm, ws0, { type: 'ACTION', rev: snap.rev, action: { type: 'take_tokens', group: 0 } });
    for (var i = 0; i < 3; i++) {
      snap = ws0.last();
      sendMsg(rm, ws0, {
        type: 'ACTION',
        rev: snap.rev,
        action: { type: 'place_token', color: snap.state.pending_tokens[0], cell: i },
      });
    }
    snap = ws0.last();
    sendMsg(rm, ws0, { type: 'ACTION', rev: snap.rev, action: { type: 'end_turn' } });
    snap = ws0.last();
    assert.strictEqual(snap.state.active_seat, 1);

    // Disconnect immediately while it's AI's turn
    rm.handleDisconnect(ws0);
    var revAtDisconnect = rm.getRoomSnapshot(code).rev;

    // Wait past allOfflineReclaimMs (60ms) + idleRoomMs (60ms) + disconnectedClientTtlMs (60ms)
    await sleep(100);
    rm.sweepIdle();

    // Room must still exist, and AI must have remained paused while offline
    assert.strictEqual(rm.getRoomCount(), 1, 'Solo-vs-bot playing room must NOT be reclaimed or swept');
    var pausedSnap = rm.getRoomSnapshot(code);
    assert.ok(pausedSnap !== null);
    assert.strictEqual(pausedSnap.rev, revAtDisconnect, 'AI must pause while solo human is offline');
    assert.strictEqual(pausedSnap.seats[0].online, false);
    assert.strictEqual(pausedSnap.seats[0].autoBot, false);

    // Reconnect while it is AI's turn -> WELCOME {code} + ROOM + AI resumes!
    var ws0Re = createFakeWs();
    sendMsg(rm, ws0Re, { type: 'HELLO', clientId: id0, nickname: '单人AI房主' });
    var reMsgs = ws0Re.drain();
    assert.deepStrictEqual(reMsgs[0], { type: 'WELCOME', code: code });
    assert.strictEqual(reMsgs[1].type, 'ROOM');
    assert.strictEqual(reMsgs[1].me, 0);
    assert.strictEqual(reMsgs[1].seats[0].online, true);
    assert.strictEqual(reMsgs[1].seats[0].autoBot, false);
    assert.strictEqual(reMsgs[1].state.active_seat, 1);

    // Wait for AI to resume and finish its turn back to seat 0
    var resumeDeadline = Date.now() + 2000;
    var afterResume = ws0Re.last();
    while (
      Date.now() < resumeDeadline &&
      (!afterResume || afterResume.state.active_seat !== 0)
    ) {
      await sleep(25);
      afterResume = ws0Re.last();
    }
    assert.ok(afterResume && afterResume.rev > revAtDisconnect, 'AI must resume after reconnect');
    assert.strictEqual(afterResume.state.active_seat, 0);

    // Active LEAVE still destroys the solo-vs-bot room immediately
    sendMsg(rm, ws0Re, { type: 'LEAVE' });
    assert.strictEqual(ws0Re.last().type, 'LEFT');
    assert.strictEqual(rm.getRoomCount(), 0);

    var ws0AfterLeave = createFakeWs();
    sendMsg(rm, ws0AfterLeave, { type: 'HELLO', clientId: id0, nickname: '单人AI房主' });
    assert.deepStrictEqual(ws0AfterLeave.last(), { type: 'WELCOME', code: null });
  } finally {
    rm.destroy();
  }
});


test('12. /api/health rooms matches public waiting rooms only, and solo-vs-bot eventually expires', async function () {
  var wsLoad = ensureWsModuleForIndexTest();
  var WebSocketClient = wsLoad.module.WebSocket || wsLoad.module;
  var { createServer } = require('../server/index.js');

  var srv = createServer({
    heartbeatIntervalMs: 0,
    roomManagerOptions: {
      waitingDisconnectMs: 200,
      allOfflineReclaimMs: 60,
      idleRoomMs: 60,
      soloVsBotIdleRoomMs: 260,
      aiStepDelayMs: 20,
      idleCheckIntervalMs: 0,
    },
  });

  try {
    var addr = await srv.start(0, '127.0.0.1');
    var baseUrl = 'http://127.0.0.1:' + addr.port;
    var wsUrl = 'ws://127.0.0.1:' + addr.port + '/ws';

    async function getHealth() {
      var res = await fetch(baseUrl + '/api/health');
      return await res.json();
    }

    async function connectClient(name) {
      var ws = new WebSocketClient(wsUrl);
      var inbox = [];
      await new Promise(function (resolve, reject) {
        ws.on('open', resolve);
        ws.on('error', reject);
      });
      ws.on('message', function (raw) {
        inbox.push(JSON.parse(raw.toString('utf8')));
      });
      ws.send(JSON.stringify({ type: 'HELLO', clientId: hexId(), nickname: name }));
      await sleep(25);
      return { ws: ws, inbox: inbox };
    }

    var cPub = await connectClient('公开房主');
    var cPriv = await connectClient('私密房主');
    var cSolo = await connectClient('单人AI房主');

    // Public waiting room -> counted in /api/health
    cPub.ws.send(JSON.stringify({ type: 'CREATE', side: 'A', spirits: false, private: false }));
    // Private waiting room -> NOT counted in /api/health
    cPriv.ws.send(JSON.stringify({ type: 'CREATE', side: 'A', spirits: false, private: true }));
    // Public room that starts solo-vs-bot -> NOT counted once playing
    cSolo.ws.send(JSON.stringify({ type: 'CREATE', side: 'A', spirits: false, private: false }));
    await sleep(30);
    cSolo.ws.send(JSON.stringify({ type: 'ADD_BOT' }));
    await sleep(20);
    cSolo.ws.send(JSON.stringify({ type: 'START' }));
    await sleep(30);

    var h1 = await getHealth();
    assert.strictEqual(h1.rooms, 1, '/api/health rooms must equal visible public waiting rooms only');
    assert.strictEqual(srv.roomManager.getRoomCount(), 3);

    // Public waiting room host disconnects -> hidden immediately from /api/health
    cPub.ws.close();
    await sleep(30);
    var h2 = await getHealth();
    assert.strictEqual(h2.rooms, 0, 'Offline waiting room must not be counted in /api/health');

    // Solo-vs-bot player disconnects -> still preserved past idleRoomMs (60ms), then swept past soloVsBotIdleRoomMs (140ms)
    cSolo.ws.close();
    cPriv.ws.close();
    await sleep(80);
    srv.roomManager.sweepIdle();
    assert.strictEqual(srv.roomManager.getRoomCount(), 1, 'Solo-vs-bot room survives normal idleRoomMs');
    assert.strictEqual((await getHealth()).rooms, 0, 'Offline solo-vs-bot room must not be counted in /api/health');

    await sleep(160);
    srv.roomManager.sweepIdle();
    assert.strictEqual(srv.roomManager.getRoomCount(), 0, 'Abandoned solo-vs-bot room expires after soloVsBotIdleRoomMs');
  } finally {
    await srv.close();
  }
});

test('13. index.js standalone serveStatic serves /harmonies/ assets, health, and blocks traversal', async function () {
  ensureWsModuleForIndexTest();
  var { createServer } = require('../server/index.js');

  var srv = createServer({
    heartbeatIntervalMs: 0,
    serveStatic: true,
    roomManagerOptions: { idleCheckIntervalMs: 0 },
  });

  try {
    var addr = await srv.start(0, '127.0.0.1');
    var baseUrl = 'http://127.0.0.1:' + addr.port;

    var rootRes = await fetch(baseUrl + '/', { redirect: 'manual' });
    assert.strictEqual(rootRes.status, 302);
    assert.strictEqual(rootRes.headers.get('location'), '/harmonies/');

    var htmlRes = await fetch(baseUrl + '/harmonies/');
    assert.strictEqual(htmlRes.status, 200);
    assert.ok((htmlRes.headers.get('content-type') || '').includes('text/html'));
    var htmlBody = await htmlRes.text();
    assert.ok(htmlBody.includes('自然和弦'));

    var svgRes = await fetch(baseUrl + '/harmonies/cards/h01.svg');
    assert.strictEqual(svgRes.status, 200);
    assert.ok((svgRes.headers.get('content-type') || '').includes('image/svg+xml'));

    var healthRes = await fetch(baseUrl + '/harmonies/api/health');
    assert.strictEqual(healthRes.status, 200);
    var healthJson = await healthRes.json();
    assert.strictEqual(healthJson.ok, true);

    var traversalRes = await fetch(baseUrl + '/harmonies/%2e%2e/server/index.js');
    assert.strictEqual(traversalRes.status, 404);
  } finally {
    await srv.close();
  }
});

test('14. index.js trustProxyAuth binds X-OPY-* headers to deterministic clientId, UTF-8 nickname, and /api/me', async function () {
  var wsLoad = ensureWsModuleForIndexTest();
  var WebSocketClient = wsLoad.module.WebSocket || wsLoad.module;
  var { createServer } = require('../server/index.js');

  var srv = createServer({
    heartbeatIntervalMs: 0,
    trustProxyAuth: true,
    roomManagerOptions: { idleCheckIntervalMs: 0 },
  });

  try {
    var addr = await srv.start(0, '127.0.0.1');
    var baseUrl = 'http://127.0.0.1:' + addr.port;
    var wsUrl = 'ws://127.0.0.1:' + addr.port + '/harmonies/ws';

    var longNick = '南宫小瑞_OpenPlayYard_二十字昵称测试';
    var authHeaders = {
      'X-OPY-User-Id': '42',
      'X-OPY-Username': 'ngr',
      'X-OPY-Nickname': encodeURIComponent(longNick),
      'X-OPY-Role': 'admin',
    };

    // 1. /harmonies/api/me returns decoded platform identity
    var meRes = await fetch(baseUrl + '/harmonies/api/me', { headers: authHeaders });
    assert.strictEqual(meRes.status, 200);
    var meJson = await meRes.json();
    assert.deepStrictEqual(meJson, {
      ok: true,
      authenticated: true,
      provider: 'openplayyard',
      user: {
        id: '42',
        username: 'ngr',
        nickname: longNick,
        role: 'admin',
      },
    });

    // 2. WS connection ignores client-supplied random clientId and binds to X-OPY-User-Id
    var c1 = new WebSocketClient(wsUrl, { headers: authHeaders });
    var inbox1 = [];
    await new Promise(function (resolve, reject) {
      c1.on('open', resolve);
      c1.on('error', reject);
    });
    c1.on('message', function (raw) {
      inbox1.push(JSON.parse(raw.toString('utf8')));
    });

    c1.send(JSON.stringify({ type: 'HELLO', clientId: hexId(), nickname: '伪造昵称' }));
    await sleep(30);
    assert.deepStrictEqual(inbox1[0], {
      type: 'WELCOME',
      code: null,
      nickname: longNick,
      authProvider: 'openplayyard',
      username: 'ngr',
    });

    c1.send(JSON.stringify({ type: 'CREATE', side: 'A', spirits: false, private: false }));
    await sleep(30);
    assert.strictEqual(inbox1[1].type, 'ROOM');
    assert.strictEqual(inbox1[1].seats[0].name, longNick);
    var roomCode = inbox1[1].code;

    // 3. Second device with same X-OPY-User-Id (different random clientId) reconnects into the same room
    var c2 = new WebSocketClient(wsUrl, { headers: authHeaders });
    var inbox2 = [];
    await new Promise(function (resolve, reject) {
      c2.on('open', resolve);
      c2.on('error', reject);
    });
    c2.on('message', function (raw) {
      inbox2.push(JSON.parse(raw.toString('utf8')));
    });

    c2.send(JSON.stringify({ type: 'HELLO', clientId: hexId(), nickname: '另一个伪造昵称' }));
    await sleep(40);
    assert.strictEqual(inbox2[0].type, 'WELCOME');
    assert.strictEqual(inbox2[0].code, roomCode);
    assert.strictEqual(inbox2[0].nickname, longNick);
    assert.strictEqual(inbox2[1].type, 'ROOM');
    assert.strictEqual(inbox2[1].code, roomCode);
    assert.strictEqual(inbox1[inbox1.length - 1].type, 'REPLACED');

    c2.close();
  } finally {
    await srv.close();
  }
});

test('15. Waiting host + AI: grace survives a refresh, cancels old timer and expires on further absence', async function () {
  var rm = createRoomManager({ waitingDisconnectMs: 20, soloWaitingDisconnectMs: 140 });
  try {
    var ws = createFakeWs();
    var hello = { type: 'HELLO', clientId: hexId(), nickname: '房主' };
    sendMsg(rm, ws, hello);
    sendMsg(rm, ws, { type: 'CREATE', side: 'D', private: true, spirits: true });
    sendMsg(rm, ws, { type: 'ADD_BOT' });
    var room = ws.last();
    assert.strictEqual(room.waitingGraceMs, 140);
    rm.handleDisconnect(ws);
    await sleep(50);
    var back = createFakeWs();
    sendMsg(rm, back, hello);
    assert.strictEqual(back.last().code, room.code);
    assert.strictEqual(back.last().side, 'D');
    assert.strictEqual(back.last().private, true);
    assert.deepStrictEqual(back.last().seats, room.seats);
    await sleep(120);
    assert.strictEqual(rm.getRoomCount(), 1);
    rm.handleDisconnect(back);
    await sleep(180);
    assert.strictEqual(rm.getRoomCount(), 0);
    var expired = createFakeWs();
    sendMsg(rm, expired, hello);
    assert.strictEqual(expired.last().code, null);
  } finally {
    rm.destroy();
  }
});

test('16. Completing a sanctuary preserves older partial stacks but grants no more special placements', function () {
  var state = E.newGame(2, 9, { crescendo: true });
  state = E.applyAction(state, 0, { type: 'take_sanctuary', sanctuary_id: 's08' }).state;
  state = E.applyAction(state, 0, { type: 'take_tokens', group: 0 }).state;
  function build(cell, colors) {
    colors.forEach(function (color) {
      assert.ok(E.canStackForPlayer(state.players[0], cell, color, 'A'));
      state.players[0].board[cell].push(state.bag.splice(state.bag.indexOf(color), 1)[0]);
    });
  }
  build(11, ['blue', 'yellow', 'yellow']);
  build(16, ['blue', 'yellow']);
  E.updateScores(state);
  E.validateState(state);
  assert.ok(E.canStackForPlayer(state.players[0], 16, 'yellow', 'A'));
  assert.doesNotThrow(function () { AI.chooseAction(state, 0); });
  var next = E.applyAction(state, 0, { type: 'place_token', color: 'blue', cell: 11 }).state;
  assert.strictEqual(next.players[0].sanctuaries[0].completed, true);
  assert.deepStrictEqual(next.players[0].board[16], ['blue', 'yellow']);
  assert.strictEqual(E.canStackForPlayer(next.players[0], 16, 'yellow', 'A'), false);
  assert.throws(function () {
    E.applyAction(next, 0, { type: 'place_token', color: 'yellow', cell: 16 });
  }, /Illegal action/);
});

test('17. A bot planning failure falls back safely and a failed step stays confined to one room', async function () {
  var rm = createRoomManager({ aiStepDelayMs: 5 });
  var choose = AI.chooseAction;
  var step = AI.playStep;
  var warn = console.warn;
  var error = console.error;
  var errors = [];
  try {
    console.warn = console.error = function (message) { errors.push(message); };
    AI.chooseAction = function () { throw new Error('simulated planner failure'); };
    var state = E.newGame(2, 9);
    var fallback = AI.playStep(state, 0);
    assert.strictEqual(fallback.action.type, 'take_tokens');
    assert.strictEqual(state.taken_group, null);
    E.validateState(fallback.state);
    AI.chooseAction = choose;
    var owner = createFakeWs();
    var guest = createFakeWs();
    var other = createFakeWs();
    var guestId = hexId();
    sendMsg(rm, owner, { type: 'HELLO', clientId: hexId() });
    sendMsg(rm, guest, { type: 'HELLO', clientId: guestId });
    sendMsg(rm, other, { type: 'HELLO', clientId: hexId() });
    sendMsg(rm, other, { type: 'CREATE', private: true });
    var unaffected = other.last();
    sendMsg(rm, owner, { type: 'CREATE', private: true });
    var code = owner.last().code;
    sendMsg(rm, guest, { type: 'JOIN', code: code });
    sendMsg(rm, owner, { type: 'START' });
    var before = guest.last();
    AI.playStep = function () { throw new Error('simulated engine failure'); };
    sendMsg(rm, owner, { type: 'LEAVE' });
    await sleep(25);
    assert.strictEqual(guest.last().type, 'ERROR');
    assert.strictEqual(errors.length, 2);
    assert.strictEqual(rm.getRoomSnapshot(code).rev, before.rev);
    assert.deepStrictEqual(rm.getRoomSnapshot(code).state, before.state);
    assert.deepStrictEqual(rm.getRoomSnapshot(unaffected.code).seats, unaffected.seats);
    AI.playStep = step;
    rm.handleDisconnect(guest);
    var back = createFakeWs();
    sendMsg(rm, back, { type: 'HELLO', clientId: guestId });
    await sleep(25);
    assert.strictEqual(back.last().code, code);
    assert.ok(back.last().rev > before.rev);
  } finally {
    AI.chooseAction = choose;
    AI.playStep = step;
    console.warn = warn;
    console.error = error;
    rm.destroy();
  }
});

test('18. Restart restores a private game, same seats, hidden information and turn undo', function () {
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harmonies-test-'));
  var options = { stateDir: dir };
  var rm = createRoomManager(options);
  var idA = hexId(), idB = hexId();
  function hello(id) {
    var ws = createFakeWs();
    ws.proxyAuth = { clientId: id, nickname: '旅人', userId: 'private-user-id' };
    sendMsg(rm, ws, { type: 'HELLO', clientId: hexId() });
    return ws;
  }
  try {
    var a = hello(idA), b = hello(idB);
    sendMsg(rm, a, { type: 'CREATE', private: true, side: 'B', spirits: true, crescendo: true, pulse: true });
    var code = a.last().code;
    sendMsg(rm, b, { type: 'JOIN', code: code });
    assert.strictEqual(fs.readdirSync(dir).length, 0);
    sendMsg(rm, a, { type: 'START' });
    var spirit = a.last().state.players[0].spirit_choices[0];
    sendMsg(rm, a, { type: 'ACTION', rev: 1, action: { type: 'choose_spirit', card_id: spirit } });
    var previous = a.last();
    sendMsg(rm, a, { type: 'CHAT', text: 'private-chat' });
    sendMsg(rm, a, { type: 'ACTION', rev: previous.rev, action: { type: 'take_tokens', group: 0 } });
    var before = a.last(), beforeB = b.last();
    assert.strictEqual(before.state.pending_tokens.length, 3);
    var file = path.join(dir, 'room-' + code + '.json');
    assert.strictEqual(fs.statSync(file).mode & 0o077, 0);
    assert.ok(!/private-user-id|private-chat/.test(fs.readFileSync(file, 'utf8')));

    rm.destroy();
    rm = createRoomManager(options);
    assert.strictEqual(rm.getPublicRoomCount(), 0);
    var outsider = hello(hexId());
    assert.deepStrictEqual(outsider.last().code, null);
    sendMsg(rm, outsider, { type: 'JOIN', code: code });
    assert.strictEqual(outsider.last().type, 'ERROR');
    b = hello(idB);
    assert.strictEqual(b.last().me, 1);
    assert.strictEqual(b.last().seats[0].online, false);
    assert.deepStrictEqual(b.last().state, beforeB.state);
    a = hello(idA);
    assert.strictEqual(a.sent[0].code, code);
    assert.strictEqual(a.last().me, 0);
    assert.strictEqual(a.last().private, true);
    assert.deepStrictEqual(a.last().state, before.state);
    assert.deepStrictEqual(a.last().chat, []);
    assert.strictEqual(a.last().canUndo, true);
    sendMsg(rm, a, { type: 'UNDO', rev: before.rev });
    assert.deepStrictEqual(a.last().state, previous.state);
    sendMsg(rm, b, { type: 'LEAVE' });
    rm.destroy();
    rm = createRoomManager(options);
    assert.strictEqual(hello(idB).last().code, null);
    a = hello(idA);
    assert.deepStrictEqual(a.last().state, previous.state);
    assert.strictEqual(a.last().seats[1].bot, true);
    sendMsg(rm, a, { type: 'LEAVE' });
    assert.deepStrictEqual(fs.readdirSync(dir), []);
  } finally {
    rm.destroy();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('19. Restart respects offline expiry while keeping solo games paused and removing expired files', async function () {
  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harmonies-test-'));
  var options = { stateDir: dir, allOfflineReclaimMs: 30, idleCheckIntervalMs: 0 };
  var rm = createRoomManager(options);
  try {
    var a = createFakeWs(), b = createFakeWs(), solo = createFakeWs();
    var soloId = hexId();
    sendMsg(rm, solo, { type: 'HELLO', clientId: soloId });
    sendMsg(rm, solo, { type: 'CREATE', private: true });
    sendMsg(rm, solo, { type: 'ADD_BOT' });
    sendMsg(rm, solo, { type: 'START' });
    var soloCode = solo.last().code;
    rm.handleDisconnect(solo);
    sendMsg(rm, a, { type: 'HELLO', clientId: hexId() });
    sendMsg(rm, b, { type: 'HELLO', clientId: hexId() });
    sendMsg(rm, a, { type: 'CREATE', private: true });
    sendMsg(rm, b, { type: 'JOIN', code: a.last().code });
    sendMsg(rm, a, { type: 'START' });
    rm.handleDisconnect(a);
    rm.handleDisconnect(b);
    rm.destroy();
    await sleep(50);
    rm = createRoomManager(options);
    assert.strictEqual(rm.getRoomCount(), 1);
    assert.deepStrictEqual(fs.readdirSync(dir), ['room-' + soloCode + '.json']);
    var back = createFakeWs();
    sendMsg(rm, back, { type: 'HELLO', clientId: soloId });
    assert.strictEqual(back.last().code, soloCode);
    assert.strictEqual(back.last().rev, 1);
    rm.destroy();
    await sleep(5);
    rm = createRoomManager(Object.assign({}, options, { soloVsBotIdleRoomMs: 1 }));
    assert.strictEqual(rm.getRoomCount(), 0);
    assert.deepStrictEqual(fs.readdirSync(dir), []);
  } finally {
    rm.destroy();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('20. Official Harmonies rules audit: bag, stacking, scoring, Side A/B, spirits, equal-turns end & tie-breaker', function () {
  // 1. Token bag (120) & central supply spaces (5x3 in 2-4P, 3x3 in solo) & 23 hexes
  assert.strictEqual(E.CELLS.length, 23);
  var totalTokens = Object.values(E.TOKEN_COUNTS).reduce(function (a, b) { return a + b; }, 0);
  assert.strictEqual(totalTokens, 120);
  assert.deepStrictEqual(E.TOKEN_COUNTS, {
    blue: 23, gray: 23, brown: 21, green: 19, yellow: 19, red: 15,
  });

  var solo = E.newGame(1, 101, { board_side: 'A' });
  assert.strictEqual(solo.token_groups.length, 3);
  assert.strictEqual(solo.market.length, 3);
  assert.strictEqual(solo.bag.length, 111);

  var mp = E.newGame(3, 102, { board_side: 'A', nature_spirits: true });
  assert.strictEqual(mp.token_groups.length, 5);
  assert.strictEqual(mp.market.length, 5);
  assert.strictEqual(mp.bag.length, 105);
  assert.strictEqual(mp.players[0].spirit_choices.length, 2);

  // 2. Terrain stacking rules
  assert.strictEqual(E.canStack([], 'blue', null), true);
  assert.strictEqual(E.canStack(['blue'], 'blue', null), false);
  assert.strictEqual(E.canStack(['yellow'], 'yellow', null), false);
  assert.strictEqual(E.canStack(['brown'], 'brown', null), true);
  assert.strictEqual(E.canStack(['brown', 'brown'], 'brown', null), false);
  assert.strictEqual(E.canStack(['brown', 'brown'], 'green', null), true);
  assert.strictEqual(E.canStack(['brown', 'brown', 'green'], 'green', null), false);
  assert.strictEqual(E.canStack(['gray', 'gray'], 'gray', null), true);
  assert.strictEqual(E.canStack(['gray', 'gray', 'gray'], 'gray', null), false);
  assert.strictEqual(E.canStack(['gray'], 'red', null), true);
  assert.strictEqual(E.canStack(['brown'], 'red', null), true);
  assert.strictEqual(E.canStack(['red'], 'red', null), true);
  assert.strictEqual(E.canStack(['green'], 'red', null), false);
  assert.strictEqual(E.canStack(['gray', 'red'], 'red', null), false);
  assert.strictEqual(E.canStack(['gray'], 'gray', 'h01'), false); // cube locks hex

  // 3. Scoring: isolated vs adjacent mountains, trees, fields, buildings (3 distinct top colors incl. brown)
  function emptyPlayer() {
    return {
      seat: 0,
      board: E.CELLS.map(function () { return []; }),
      cubes: E.CELLS.map(function () { return null; }),
      whisper_cubes: E.CELLS.map(function () { return null; }),
      cards: [],
      sanctuaries: [],
      spirit_choices: [],
      turns: 0,
      score: 0,
    };
  }
  var p = emptyPlayer();
  // Isolated 3-high mountain at cell 0 -> 0 pts
  p.board[0] = ['gray', 'gray', 'gray'];
  assert.strictEqual(E.scoreBreakdown(p, 'A').mountains, 0);
  // Add adjacent 2-high mountain at neighbor 1 -> 7 + 3 = 10 pts
  p.board[1] = ['gray', 'gray'];
  assert.strictEqual(E.scoreBreakdown(p, 'A').mountains, 10);
  // Trees: 1/2/3 high -> 1 + 3 + 7 = 11 pts; bare trunk -> 0 pts
  p.board[2] = ['green'];
  p.board[3] = ['brown', 'green'];
  p.board[4] = ['brown', 'brown', 'green'];
  p.board[5] = ['brown', 'brown'];
  assert.strictEqual(E.scoreBreakdown(p, 'A').trees, 11);
  // Fields: isolated yellow = 0; pair of adjacent yellows = 5
  p.board[9] = ['yellow'];
  assert.strictEqual(E.scoreBreakdown(p, 'A').fields, 0);
  p.board[10] = ['yellow']; // check neighbors of 9
  var nb9 = E.NEIGHBORS[9][0];
  p.board[10] = [];
  p.board[nb9] = ['yellow'];
  assert.strictEqual(E.scoreBreakdown(p, 'A').fields, 5);
  // Building at center cell 11 surrounded by 3 distinct top colors (brown, green, blue) -> 5 pts
  var pBldg = emptyPlayer();
  pBldg.board[11] = ['gray', 'red'];
  var nbs11 = E.NEIGHBORS[11];
  pBldg.board[nbs11[0]] = ['brown'];
  pBldg.board[nbs11[1]] = ['green'];
  assert.strictEqual(E.scoreBreakdown(pBldg, 'A').buildings, 0);
  pBldg.board[nbs11[2]] = ['blue'];
  assert.strictEqual(E.scoreBreakdown(pBldg, 'A').buildings, 5);

  // 4. Side A river (closed 6-hex loop around center 11 -> max shortest path = 4 -> 8 pts)
  var pLoop = emptyPlayer();
  for (var li = 0; li < nbs11.length; li++) pLoop.board[nbs11[li]] = ['blue'];
  assert.strictEqual(E.scoreBreakdown(pLoop, 'A').water, 8);
  // Side B islands: ring of water around cell 11 splits board into 2 islands (center + outer ring) -> 10 pts
  assert.strictEqual(E.scoreBreakdown(pLoop, 'B').water, 10);
  // Side B empty board has 1 island -> 5 pts
  assert.strictEqual(E.scoreBreakdown(emptyPlayer(), 'B').water, 5);

  // 5. Tie-breaker: most animal cubes (excluding spirits), shared victory when still tied
  var tieState = E.newGame(3, 555, { board_side: 'A', nature_spirits: true });
  tieState.players[0].score = 40;
  tieState.players[1].score = 40;
  tieState.players[2].score = 40;
  // Seat 0 has 1 spirit cube (does NOT count) + 1 animal cube = 1
  tieState.players[0].cubes[0] = 'h33';
  tieState.players[0].cubes[1] = 'h05';
  // Seat 1 & Seat 2 each have 2 animal cubes -> tied for 1st (shared victory!), Seat 0 is rank 3
  tieState.players[1].cubes[0] = 'h05';
  tieState.players[1].cubes[1] = 'h05';
  tieState.players[2].cubes[0] = 'h05';
  tieState.players[2].cubes[1] = 'h05';
  var rks = E.rankings(tieState);
  assert.strictEqual(rks[0].rank, 1);
  assert.strictEqual(rks[1].rank, 1);
  assert.strictEqual(rks[2].rank, 3);
  assert.strictEqual(rks[2].seat, 0);
  assert.strictEqual(rks[2].animal_cubes, 1);
});

test('21. OpenPlayYard opyUsername privacy & pure-human-only match reporting (excludes bots & mid-game autoBot)', async function () {
  var reports = [];
  var collector = http.createServer(function (req, res) {
    var chunks = [];
    req.on('data', function (c) { chunks.push(c); });
    req.on('end', function () {
      try {
        reports.push(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (_e) {}
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end('{"ok":true}');
    });
  });
  await new Promise(function (resolve) { collector.listen(0, '127.0.0.1', resolve); });
  var port = collector.address().port;
  var prevUrl = process.env.OPY_INTERNAL_URL;
  var prevDisable = process.env.OPY_DISABLE_REPORT;
  process.env.OPY_INTERNAL_URL = 'http://127.0.0.1:' + port + '/api/internal/match-result';
  delete process.env.OPY_DISABLE_REPORT;

  var dir = fs.mkdtempSync(path.join(os.tmpdir(), 'harmonies-opy-test-'));
  var rm = createRoomManager({
    stateDir: dir,
    aiStepDelayMs: 1,
    playingOfflineBotMs: 35,
    idleCheckIntervalMs: 0,
  });

  function playToFinish(wsList) {
    var safety = 0;
    while (wsList[0].last().phase === 'playing' && safety < 400) {
      safety++;
      var snap = wsList[0].last();
      var active = snap.state.active_seat;
      var actorWs = wsList[active];
      var actorSnap = actorWs.last();
      var legal = E.legalActions(actorSnap.state, active);
      var pick =
        legal.find(function (a) { return a.type === 'end_turn'; }) ||
        legal.find(function (a) { return a.type === 'place_token' && actorSnap.state.players[active].board[a.cell].length === 0; }) ||
        legal.find(function (a) { return a.type === 'place_token'; }) ||
        legal.find(function (a) { return a.type === 'take_tokens'; }) ||
        legal[0];
      sendMsg(rm, actorWs, { type: 'ACTION', rev: actorSnap.rev, action: pick });
    }
  }

  try {
    // Part A: Pure 2-human OpenPlayYard match -> exposes opyUsername, hides userId, reports match!
    var ws1 = createFakeWs();
    var ws2 = createFakeWs();
    ws1.proxyAuth = { clientId: hexId(), nickname: '玩家甲', userId: '1001', username: 'alice_opy' };
    ws2.proxyAuth = { clientId: hexId(), nickname: '玩家乙', userId: '1002', username: 'bob_opy' };
    sendMsg(rm, ws1, { type: 'HELLO', clientId: hexId() });
    sendMsg(rm, ws2, { type: 'HELLO', clientId: hexId() });
    sendMsg(rm, ws1, { type: 'CREATE', side: 'A', spirits: false, private: true });
    var codeA = ws1.last().code;
    sendMsg(rm, ws2, { type: 'JOIN', code: codeA });

    // Verify opyUsername exposed & private userId never leaked in ROOM payload
    var roomA = ws1.last();
    assert.strictEqual(roomA.seats[0].opyUsername, 'alice_opy');
    assert.strictEqual(roomA.seats[1].opyUsername, 'bob_opy');
    assert.ok(!JSON.stringify(roomA).includes('1001'));
    assert.ok(!JSON.stringify(roomA).includes('1002'));

    sendMsg(rm, ws1, { type: 'START' });
    playToFinish([ws1, ws2]);
    assert.strictEqual(ws1.last().phase, 'finished');
    await sleep(60);

    assert.strictEqual(reports.length, 1, 'Pure 2-human OPY match must report exactly once');
    assert.strictEqual(reports[0].game_slug, 'harmonies');
    assert.strictEqual(reports[0].has_ai, false);
    assert.strictEqual(reports[0].players.length, 2);
    assert.ok(reports[0].players.some(function (p) { return p.user_id === '1001'; }));
    assert.ok(reports[0].players.some(function (p) { return p.user_id === '1002'; }));
    assert.ok(reports[0].players.some(function (p) { return p.is_winner === true; }));

    // Part B: 2-human match where player 2 goes offline into autoBot mid-game, then reconnects -> NOT reported!
    sendMsg(rm, ws1, { type: 'REMATCH' });
    sendMsg(rm, ws1, { type: 'START' });
    // Seat 0 completes turn 1 -> active seat becomes 1
    var s0 = ws1.last();
    sendMsg(rm, ws1, { type: 'ACTION', rev: s0.rev, action: { type: 'take_tokens', group: 0 } });
    for (var ti = 0; ti < 3; ti++) {
      s0 = ws1.last();
      sendMsg(rm, ws1, { type: 'ACTION', rev: s0.rev, action: { type: 'place_token', color: s0.state.pending_tokens[0], cell: ti } });
    }
    sendMsg(rm, ws1, { type: 'ACTION', rev: ws1.last().rev, action: { type: 'end_turn' } });
    assert.strictEqual(ws1.last().state.active_seat, 1);

    // Seat 1 disconnects -> becomes autoBot -> AI takes moves -> Seat 1 reconnects
    rm.handleDisconnect(ws2);
    await sleep(75);
    assert.strictEqual(ws1.last().seats[1].autoBot, true);

    // Verify roomStore persisted aiParticipated=true and did NOT leak userIds
    var savedJson = JSON.parse(fs.readFileSync(path.join(dir, 'room-' + codeA + '.json'), 'utf8'));
    assert.strictEqual(savedJson.aiParticipated, true);
    assert.ok(!JSON.stringify(savedJson).includes('1001'));
    assert.ok(!JSON.stringify(savedJson).includes('1002'));

    var ws2Re = createFakeWs();
    ws2Re.proxyAuth = ws2.proxyAuth;
    sendMsg(rm, ws2Re, { type: 'HELLO', clientId: hexId() });
    assert.strictEqual(ws2Re.last().seats[1].autoBot, false);
    assert.strictEqual(ws2Re.last().seats[1].opyUsername, 'bob_opy');

    playToFinish([ws1, ws2Re]);
    assert.strictEqual(ws1.last().phase, 'finished');
    await sleep(60);
    assert.strictEqual(reports.length, 1, 'Match with mid-game autoBot must NOT be reported even after reconnect');

    // Part C: Human + Bot match -> bot has empty opyUsername & match NOT reported
    sendMsg(rm, ws2Re, { type: 'LEAVE' });
    sendMsg(rm, ws1, { type: 'LEAVE' });
    var ws3 = createFakeWs();
    ws3.proxyAuth = { clientId: hexId(), nickname: '单挑侠', userId: '1003', username: 'charlie_opy' };
    sendMsg(rm, ws3, { type: 'HELLO', clientId: hexId() });
    sendMsg(rm, ws3, { type: 'CREATE', side: 'A', spirits: false, private: true });
    sendMsg(rm, ws3, { type: 'ADD_BOT' });
    assert.strictEqual(ws3.last().seats[0].opyUsername, 'charlie_opy');
    assert.strictEqual(ws3.last().seats[1].opyUsername, '');
    sendMsg(rm, ws3, { type: 'START' });
    var botSafety = 0;
    while (ws3.last().phase === 'playing' && botSafety < 250) {
      botSafety++;
      var snap3 = ws3.last();
      if (snap3.state.active_seat !== 0) {
        await sleep(5);
        continue;
      }
      var legal3 = E.legalActions(snap3.state, 0);
      var pick3 =
        legal3.find(function (a) { return a.type === 'end_turn'; }) ||
        legal3.find(function (a) { return a.type === 'place_token'; }) ||
        legal3.find(function (a) { return a.type === 'take_tokens'; }) ||
        legal3[0];
      sendMsg(rm, ws3, { type: 'ACTION', rev: snap3.rev, action: pick3 });
    }
    assert.strictEqual(ws3.last().phase, 'finished');
    await sleep(60);
    assert.strictEqual(reports.length, 1, 'Match with AI bot must NOT be reported');
  } finally {
    if (prevUrl === undefined) delete process.env.OPY_INTERNAL_URL;
    else process.env.OPY_INTERNAL_URL = prevUrl;
    if (prevDisable === undefined) delete process.env.OPY_DISABLE_REPORT;
    else process.env.OPY_DISABLE_REPORT = prevDisable;
    rm.destroy();
    fs.rmSync(dir, { recursive: true, force: true });
    await new Promise(function (resolve) { collector.close(resolve); });
  }
});

async function runAll() {
  console.log('=== Harmonies Multiplayer Server Tests ===');
  var passed = 0;
  for (var i = 0; i < tests.length; i++) {
    var t = tests[i];
    try {
      await t.fn();
      passed++;
      console.log('  [PASS] ' + t.name);
    } catch (err) {
      console.error('  [FAIL] ' + t.name);
      console.error(err);
      process.exitCode = 1;
      break;
    }
  }
  console.log('Summary: ' + passed + '/' + tests.length + ' passed.');
}

runAll();
