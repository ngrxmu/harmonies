'use strict';

const assert = require('assert');
const crypto = require('crypto');
const path = require('path');
const WebSocket = require('ws');
const Engine = require(path.join(__dirname, '..', 'public', 'engine.js'));

const WS_URL = process.env.WS_URL || 'ws://127.0.0.1:13027/ws';
const STEP_TIMEOUT_MS = Number(process.env.STEP_TIMEOUT_MS || 10000);
const BOT_IDLE_TIMEOUT_MS = Number(process.env.BOT_IDLE_TIMEOUT_MS || 15000);
const MAX_PLAY_STEPS = 800;

function makeClientId() {
  return crypto.randomBytes(16).toString('hex');
}

function summarizeRoom(room) {
  if (!room) return 'null';
  return JSON.stringify({
    code: room.code,
    phase: room.phase,
    rev: room.rev,
    me: room.me,
    host: room.host,
    active_seat: room.state ? room.state.active_seat : null,
    status: room.state ? room.state.status : null,
    round: room.state ? room.state.round : null,
    seats: Array.isArray(room.seats)
      ? room.seats.map((s) => (s ? { name: s.name, bot: s.bot, online: s.online } : null))
      : room.seats,
  });
}

function normalizePublicState(state) {
  assert(state && typeof state === 'object', 'state must be an object');
  return {
    board_side: state.board_side,
    nature_spirits: state.nature_spirits,
    player_count: state.player_count,
    status: state.status,
    phase: state.phase,
    active_seat: state.active_seat,
    round: state.round,
    turn_count: state.turn_count,
    completed_turns: state.completed_turns,
    final_round: state.final_round,
    end_reason: state.end_reason,
    token_groups: state.token_groups,
    market: state.market,
    pending_tokens: state.pending_tokens,
    taken_group: state.taken_group,
    took_card: state.took_card,
    players: state.players.map((p) => ({
      seat: p.seat,
      board: p.board,
      cubes: p.cubes,
      cards: p.cards,
      turns: p.turns,
      score: p.score,
    })),
  };
}

function assertNoClientIdLeak(msg, forbiddenClientIds, receiverLabel) {
  const raw = JSON.stringify(msg);
  for (const cid of forbiddenClientIds) {
    if (raw.includes(cid)) {
      throw new Error(`Security leak: clientId ${cid} appeared in message to ${receiverLabel}: ${raw}`);
    }
  }
}

function assertRoomShape(room, expectedMe, label) {
  assert(room && typeof room === 'object', `${label}: ROOM must be object`);
  assert.strictEqual(room.type, 'ROOM', `${label}: expected type ROOM`);
  assert(typeof room.code === 'string' && room.code.length > 0, `${label}: invalid room.code`);
  assert(['waiting', 'playing', 'finished'].includes(room.phase), `${label}: invalid phase ${room.phase}`);
  assert(['A', 'B', 'C', 'D'].includes(room.side), `${label}: invalid side ${room.side}`);
  assert.strictEqual(typeof room.spirits, 'boolean', `${label}: spirits must be boolean`);
  assert.strictEqual(typeof room.crescendo, 'boolean', `${label}: crescendo must be boolean`);
  assert.strictEqual(typeof room.pulse, 'boolean', `${label}: pulse must be boolean`);
  assert.strictEqual(typeof room.private, 'boolean', `${label}: private must be boolean`);
  assert(Number.isInteger(room.host) && room.host >= 0, `${label}: host must be 0-based integer`);
  assert.strictEqual(room.me, expectedMe, `${label}: expected me=${expectedMe}, got ${room.me}`);
  assert(Array.isArray(room.seats), `${label}: seats must be array`);
  for (let i = 0; i < room.seats.length; i++) {
    const s = room.seats[i];
    if (s === null) continue;
    assert.strictEqual(typeof s.name, 'string', `${label}: seat[${i}].name must be string`);
    assert.strictEqual(typeof s.bot, 'boolean', `${label}: seat[${i}].bot must be boolean`);
    assert.strictEqual(typeof s.online, 'boolean', `${label}: seat[${i}].online must be boolean`);
    assert.strictEqual(typeof s.autoBot, 'boolean', `${label}: seat[${i}].autoBot must be boolean`);
  }
  assert(Number.isInteger(room.rev) && room.rev >= 0, `${label}: rev must be non-negative integer`);
  assert.strictEqual(typeof room.canUndo, 'boolean', `${label}: canUndo must be boolean`);
  assert(Array.isArray(room.chat), `${label}: chat must be array`);
  assert(Array.isArray(room.log), `${label}: log must be array`);
  for (let i = 0; i < room.log.length; i++) {
    const entry = room.log[i];
    assert(entry && typeof entry === 'object', `${label}: log[${i}] must be object`);
    assert(
      entry.seat === null || (Number.isInteger(entry.seat) && entry.seat >= 0 && entry.seat < room.seats.length),
      `${label}: log[${i}].seat invalid: ${JSON.stringify(entry)}`
    );
    assert.strictEqual(typeof entry.text, 'string', `${label}: log[${i}].text must be string`);
    assert(Number.isInteger(entry.round), `${label}: log[${i}].round must be integer`);
  }
  if (room.lastAction !== null) {
    assert(typeof room.lastAction === 'object', `${label}: lastAction must be object or null`);
    assert(
      Number.isInteger(room.lastAction.seat) && room.lastAction.seat >= 0 && room.lastAction.seat < room.seats.length,
      `${label}: lastAction.seat invalid: ${JSON.stringify(room.lastAction)}`
    );
  }
  if (room.phase === 'waiting') {
    assert.strictEqual(room.state, null, `${label}: state must be null in waiting phase`);
  } else {
    assert(room.state && typeof room.state === 'object', `${label}: state must be non-null when ${room.phase}`);
    assert.strictEqual(room.state.player_count, room.seats.length, `${label}: state.player_count mismatch`);
    assert(Array.isArray(room.state.players) && room.state.players.length === room.seats.length, `${label}: state.players length mismatch`);
    assert(Array.isArray(room.state.players[expectedMe].spirit_choices), `${label}: own spirit_choices must be array`);
  }
}

function assertRoomsAligned(r1, r2, contextLabel) {
  assertRoomShape(r1, 0, `${contextLabel} [p1]`);
  assertRoomShape(r2, 1, `${contextLabel} [p2]`);

  assert.strictEqual(r1.code, r2.code, `${contextLabel}: code mismatch`);
  assert.strictEqual(r1.phase, r2.phase, `${contextLabel}: phase mismatch`);
  assert.strictEqual(r1.side, r2.side, `${contextLabel}: side mismatch`);
  assert.strictEqual(r1.spirits, r2.spirits, `${contextLabel}: spirits mismatch`);
  assert.strictEqual(r1.private, r2.private, `${contextLabel}: private mismatch`);
  assert.strictEqual(r1.host, r2.host, `${contextLabel}: host mismatch`);
  assert.strictEqual(r1.rev, r2.rev, `${contextLabel}: rev mismatch (${r1.rev} vs ${r2.rev})`);
  assert.deepStrictEqual(r1.seats, r2.seats, `${contextLabel}: seats mismatch`);
  assert.deepStrictEqual(r1.chat, r2.chat, `${contextLabel}: chat mismatch`);
  assert.deepStrictEqual(r1.log, r2.log, `${contextLabel}: log mismatch`);
  assert.deepStrictEqual(r1.lastAction, r2.lastAction, `${contextLabel}: lastAction mismatch`);

  if (r1.state !== null || r2.state !== null) {
    assert.deepStrictEqual(
      normalizePublicState(r1.state),
      normalizePublicState(r2.state),
      `${contextLabel}: public state mismatch at rev=${r1.rev}`
    );
  }
}

class MatchClient {
  constructor(label, nickname, clientId = makeClientId(), forbiddenIds = []) {
    this.label = label;
    this.nickname = nickname;
    this.clientId = clientId;
    this.forbiddenIds = forbiddenIds;
    this.ws = null;
    this.inbox = [];
    this.waiters = [];
    this.latestRoom = null;
    this.roomsByRev = new Map();
    this.recentTypes = [];
    this.closed = false;
    this.unexpectedError = null;
  }

  async connect(url) {
    this.closed = false;
    this.unexpectedError = null;
    this.inbox = [];
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      this.ws = ws;
      const timer = setTimeout(() => {
        ws.terminate();
        reject(new Error(`[${this.label}] WebSocket connect timeout after ${STEP_TIMEOUT_MS}ms to ${url}`));
      }, STEP_TIMEOUT_MS);

      ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });

      ws.once('error', (err) => {
        clearTimeout(timer);
        reject(new Error(`[${this.label}] WebSocket connect error to ${url}: ${err.message}`));
      });

      ws.on('message', (raw) => {
        this._handleRawMessage(raw);
      });

      ws.on('close', (code, reason) => {
        this.closed = true;
        const msg = `[${this.label}] WebSocket closed unexpectedly (code=${code}, reason=${reason ? reason.toString() : ''})`;
        this._rejectAllWaiters(new Error(msg));
      });
    });
  }

  _handleRawMessage(raw) {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch (err) {
      this._rejectAllWaiters(new Error(`[${this.label}] Invalid JSON from server: ${err.message}`));
      return;
    }

    try {
      assertNoClientIdLeak(msg, this.forbiddenIds, this.label);
    } catch (err) {
      this._rejectAllWaiters(err);
      return;
    }

    this.recentTypes.push(msg.type === 'ROOM' ? `ROOM(rev=${msg.rev},phase=${msg.phase})` : msg.type);
    if (this.recentTypes.length > 15) this.recentTypes.shift();

    if (msg.type === 'ERROR') {
      const err = new Error(`[${this.label}] Server returned ERROR: ${msg.message}`);
      this.unexpectedError = err;
      this._rejectAllWaiters(err);
      return;
    }

    if (msg.type === 'ROOM') {
      this.latestRoom = msg;
      if (Number.isInteger(msg.rev)) {
        this.roomsByRev.set(msg.rev, msg);
      }
    }

    for (let i = 0; i < this.waiters.length; i++) {
      const w = this.waiters[i];
      if (w.predicate(msg)) {
        this.waiters.splice(i, 1);
        w.cleanup();
        w.resolve(msg);
        return;
      }
    }

    this.inbox.push(msg);
  }

  _rejectAllWaiters(err) {
    const pending = this.waiters.splice(0, this.waiters.length);
    for (const w of pending) {
      w.cleanup();
      w.reject(err);
    }
  }

  clearInboxRooms() {
    this.inbox = this.inbox.filter((m) => m.type !== 'ROOM');
  }

  send(payload) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      throw new Error(`[${this.label}] Cannot send ${payload.type}: WebSocket is not open`);
    }
    this.ws.send(JSON.stringify(payload));
  }

  waitFor(description, predicate, timeoutMs = STEP_TIMEOUT_MS) {
    if (this.unexpectedError) {
      return Promise.reject(this.unexpectedError);
    }
    for (let i = 0; i < this.inbox.length; i++) {
      const msg = this.inbox[i];
      if (predicate(msg)) {
        this.inbox.splice(i, 1);
        return Promise.resolve(msg);
      }
    }
    if (this.closed || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new Error(`[${this.label}] Socket closed before: ${description}`));
    }

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.indexOf(entry);
        if (idx !== -1) this.waiters.splice(idx, 1);
        reject(
          new Error(
            `[${this.label}] Timeout (${timeoutMs}ms) waiting for: ${description}. ` +
              `Recent=${JSON.stringify(this.recentTypes)}, latestRoom=${summarizeRoom(this.latestRoom)}`
          )
        );
      }, timeoutMs);

      const entry = {
        predicate,
        resolve,
        reject,
        cleanup: () => clearTimeout(timer),
      };
      this.waiters.push(entry);
    });
  }

  async helloAndWelcome() {
    this.send({
      type: 'HELLO',
      clientId: this.clientId,
      nickname: this.nickname,
    });
    const welcome = await this.waitFor(
      'WELCOME after HELLO',
      (m) => m.type === 'WELCOME'
    );
    assert('code' in welcome, `[${this.label}] WELCOME missing code field`);
    return welcome;
  }

  async close() {
    if (!this.ws) return;
    const ws = this.ws;
    this.ws = null;
    this._rejectAllWaiters(new Error(`[${this.label}] Closed by test harness`));
    if (ws.readyState === WebSocket.CLOSED) return;
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        ws.terminate();
        resolve();
      }, 1500);
      ws.once('close', () => {
        clearTimeout(timer);
        resolve();
      });
      try {
        ws.close();
      } catch (_) {
        clearTimeout(timer);
        ws.terminate();
        resolve();
      }
    });
  }
}

function pickAction(state, seat, legal) {
  if (!legal || legal.length === 0) {
    throw new Error(`No legal actions for active seat ${seat}`);
  }

  const chooseSpirit = legal.find((a) => a.type === 'choose_spirit');
  if (chooseSpirit) return chooseSpirit;

  const placeAnimal = legal.find((a) => a.type === 'place_animal');
  if (placeAnimal) return placeAnimal;

  const takeAnimal = legal.find((a) => a.type === 'take_animal');
  if (takeAnimal) return takeAnimal;

  const board = state.players[seat].board;
  const placeTokens = legal.filter((a) => a.type === 'place_token');
  if (placeTokens.length > 0) {
    const emptyCellToken = placeTokens.find((a) => board[a.cell].length === 0);
    return emptyCellToken || placeTokens[0];
  }

  const takeTokens = legal.find((a) => a.type === 'take_tokens');
  if (takeTokens) return takeTokens;

  const endTurn = legal.find((a) => a.type === 'end_turn');
  if (endTurn) return endTurn;

  return legal[0];
}

async function waitAlignedAtRev(p1, p2, targetRev, label) {
  const [r1, r2] = await Promise.all([
    p1.roomsByRev.has(targetRev)
      ? Promise.resolve(p1.roomsByRev.get(targetRev))
      : p1.waitFor(`${label} (rev=${targetRev})`, (m) => m.type === 'ROOM' && m.rev >= targetRev),
    p2.roomsByRev.has(targetRev)
      ? Promise.resolve(p2.roomsByRev.get(targetRev))
      : p2.waitFor(`${label} (rev=${targetRev})`, (m) => m.type === 'ROOM' && m.rev >= targetRev),
  ]);

  const exact1 = p1.roomsByRev.get(targetRev) || r1;
  const exact2 = p2.roomsByRev.get(targetRev) || r2;
  assertAlignedAcrossHistory(p1, p2, label);
  return [exact1, exact2];
}

function assertAlignedAcrossHistory(p1, p2, label) {
  for (const [rev, r1] of p1.roomsByRev.entries()) {
    if (p2.roomsByRev.has(rev)) {
      assertRoomsAligned(r1, p2.roomsByRev.get(rev), `${label} @rev=${rev}`);
    }
  }
}

async function waitForBotTurnOrFinish(p1, p2) {
  while (true) {
    assertAlignedAcrossHistory(p1, p2, 'during bot turn');
    const r1 = p1.latestRoom;
    const r2 = p2.latestRoom;
    if (
      r1 &&
      r2 &&
      r1.rev === r2.rev &&
      (r1.phase === 'finished' || r1.state.active_seat !== 2)
    ) {
      assertRoomsAligned(r1, r2, 'after bot turn');
      return;
    }

    const prevRev1 = r1 ? r1.rev : -1;
    const prevRev2 = r2 ? r2.rev : -1;
    const need1 = !r1 || r1.rev < prevRev2 || (r1.phase !== 'finished' && r1.state.active_seat === 2);
    const need2 = !r2 || r2.rev < prevRev1 || (r2.phase !== 'finished' && r2.state.active_seat === 2);

    const waiters = [];
    if (need1) {
      waiters.push(
        p1.waitFor(
          `bot progress or finish (rev > ${prevRev1})`,
          (m) => m.type === 'ROOM' && m.rev > prevRev1,
          BOT_IDLE_TIMEOUT_MS
        )
      );
    }
    if (need2) {
      waiters.push(
        p2.waitFor(
          `bot progress or finish (rev > ${prevRev2})`,
          (m) => m.type === 'ROOM' && m.rev > prevRev2,
          BOT_IDLE_TIMEOUT_MS
        )
      );
    }
    await Promise.all(waiters);
  }
}

async function run() {
  const id1 = makeClientId();
  const id2 = makeClientId();
  assert.match(id1, /^[0-9a-f]{32}$/);
  assert.match(id2, /^[0-9a-f]{32}$/);
  assert.notStrictEqual(id1, id2);

  let p1 = new MatchClient('Host', '测试房主', id1, [id1, id2]);
  let p2 = new MatchClient('Guest', '测试访客', id2, [id1, id2]);

  try {
    console.log(`[1/10] Connecting two clients to ${WS_URL}`);
    await Promise.all([p1.connect(WS_URL), p2.connect(WS_URL)]);

    const [w1, w2] = await Promise.all([p1.helloAndWelcome(), p2.helloAndWelcome()]);
    assert.strictEqual(w1.code, null, `Expected fresh host WELCOME.code === null, got ${w1.code}`);
    assert.strictEqual(w2.code, null, `Expected fresh guest WELCOME.code === null, got ${w2.code}`);

    p1.send({ type: 'PING' });
    await p1.waitFor('PONG', (m) => m.type === 'PONG');

    console.log('[2/10] Creating private Side-B Nature Spirits room');
    p1.clearInboxRooms();
    p1.send({ type: 'CREATE', side: 'B', spirits: true, private: true });
    const createdRoom = await p1.waitFor(
      'ROOM after CREATE',
      (m) => m.type === 'ROOM' && m.phase === 'waiting'
    );
    assertRoomShape(createdRoom, 0, 'after CREATE');
    assert.strictEqual(createdRoom.side, 'B');
    assert.strictEqual(createdRoom.spirits, true);
    assert.strictEqual(createdRoom.private, true);
    assert.strictEqual(createdRoom.host, 0);
    assert.strictEqual(createdRoom.seats.length, 1);
    assert.strictEqual(createdRoom.seats[0].name, p1.nickname);
    assert.strictEqual(createdRoom.seats[0].bot, false);
    assert.strictEqual(createdRoom.seats[0].online, true);
    const roomCode = createdRoom.code;

    console.log(`[3/10] Verifying private room ${roomCode} is hidden from LIST, then joining`);
    p2.send({ type: 'LIST' });
    const listMsg = await p2.waitFor('ROOMS after LIST', (m) => m.type === 'ROOMS');
    assert(Array.isArray(listMsg.rooms), 'ROOMS.rooms must be an array');
    assert(
      !listMsg.rooms.some((r) => r.code === roomCode),
      `Private room ${roomCode} leaked into ROOMS list`
    );

    p1.clearInboxRooms();
    p2.clearInboxRooms();
    p2.send({ type: 'JOIN', code: roomCode });
    const [r1Join, r2Join] = await Promise.all([
      p1.waitFor('ROOM with 2 seats after JOIN', (m) => m.type === 'ROOM' && m.seats.length === 2),
      p2.waitFor('ROOM after JOIN', (m) => m.type === 'ROOM' && m.code === roomCode),
    ]);
    assertRoomsAligned(r1Join, r2Join, 'after JOIN');
    assert.strictEqual(r2Join.seats[1].name, p2.nickname);
    assert.strictEqual(r2Join.seats[1].bot, false);
    assert.strictEqual(r2Join.seats[1].online, true);

    console.log('[4/10] Testing CHAT synchronization');
    p1.clearInboxRooms();
    p2.clearInboxRooms();
    p1.send({ type: 'CHAT', text: '房主就位' });
    p2.send({ type: 'CHAT', text: '访客加入' });
    const hasBothChats = (m) =>
      m.type === 'ROOM' &&
      m.chat.some((c) => c.name === p1.nickname && c.text === '房主就位') &&
      m.chat.some((c) => c.name === p2.nickname && c.text === '访客加入');
    const [r1Chat, r2Chat] = await Promise.all([
      p1.waitFor('both chat messages', hasBothChats),
      p2.waitFor('both chat messages', hasBothChats),
    ]);
    assertRoomsAligned(r1Chat, r2Chat, 'after CHAT');

    console.log('[5/10] Host adding AI bot (ADD_BOT)');
    p1.clearInboxRooms();
    p2.clearInboxRooms();
    p1.send({ type: 'ADD_BOT' });
    const [r1Bot, r2Bot] = await Promise.all([
      p1.waitFor('ROOM with 3 seats after ADD_BOT', (m) => m.type === 'ROOM' && m.seats.length === 3),
      p2.waitFor('ROOM with 3 seats after ADD_BOT', (m) => m.type === 'ROOM' && m.seats.length === 3),
    ]);
    assertRoomsAligned(r1Bot, r2Bot, 'after ADD_BOT');
    assert.strictEqual(r1Bot.seats[2].bot, true, 'Seat 2 must be an AI bot');

    console.log('[6/10] Starting match (START)');
    p1.clearInboxRooms();
    p2.clearInboxRooms();
    p1.send({ type: 'START' });
    const [r1Start, r2Start] = await Promise.all([
      p1.waitFor('ROOM playing after START', (m) => m.type === 'ROOM' && m.phase === 'playing'),
      p2.waitFor('ROOM playing after START', (m) => m.type === 'ROOM' && m.phase === 'playing'),
    ]);
    p1.roomsByRev.clear();
    p2.roomsByRev.clear();
    p1.roomsByRev.set(r1Start.rev, r1Start);
    p2.roomsByRev.set(r2Start.rev, r2Start);
    assertRoomsAligned(r1Start, r2Start, 'after START');
    assert.strictEqual(r1Start.state.board_side, 'B');
    assert.strictEqual(r1Start.state.nature_spirits, true);
    assert.strictEqual(r1Start.state.active_seat, 0);
    assert.strictEqual(r1Start.state.players[0].spirit_choices.length, 2);

    console.log('[7/10] Testing choose_spirit, take_tokens, and UNDO');
    const spiritActions = Engine.legalActions(r1Start.state, 0);
    assert(
      spiritActions.length === 2 && spiritActions.every((a) => a.type === 'choose_spirit'),
      `Expected 2 choose_spirit legal actions, got ${JSON.stringify(spiritActions)}`
    );
    const chosenSpirit = spiritActions[0];
    let prevRev = r1Start.rev;
    p1.send({ type: 'ACTION', action: chosenSpirit, rev: prevRev });
    const [r1Spirit, r2Spirit] = await waitAlignedAtRev(p1, p2, prevRev + 1, 'after choose_spirit');
    assert.strictEqual(r1Spirit.lastAction.type, 'choose_spirit');
    assert.strictEqual(r1Spirit.lastAction.seat, 0);
    assert.strictEqual(r1Spirit.state.players[0].spirit_choices.length, 0);
    assert(
      r1Spirit.state.players[0].cards.some((c) => c.id === chosenSpirit.card_id),
      'Chosen spirit card missing from player 0 cards'
    );

    const afterSpiritLegal = Engine.legalActions(r1Spirit.state, 0);
    const takeAction = afterSpiritLegal.find((a) => a.type === 'take_tokens');
    assert(takeAction, 'Expected legal take_tokens action');
    prevRev = r1Spirit.rev;
    p1.send({ type: 'ACTION', action: takeAction, rev: prevRev });
    const [r1Take] = await waitAlignedAtRev(p1, p2, prevRev + 1, 'after take_tokens');
    assert.strictEqual(r1Take.lastAction.type, 'take_tokens');
    assert.strictEqual(r1Take.lastAction.seat, 0);
    assert.strictEqual(r1Take.state.taken_group, takeAction.group);
    assert.strictEqual(r1Take.state.pending_tokens.length, 3);
    assert.strictEqual(r1Take.canUndo, true, 'canUndo should be true right after take_tokens');

    prevRev = r1Take.rev;
    p1.send({ type: 'UNDO', rev: prevRev });
    const [r1Undo] = await waitAlignedAtRev(p1, p2, prevRev + 1, 'after UNDO');
    assert.strictEqual(r1Undo.state.taken_group, null, 'UNDO did not restore taken_group to null');
    assert.strictEqual(r1Undo.state.pending_tokens.length, 0, 'UNDO did not clear pending_tokens');
    assert.strictEqual(
      r1Undo.state.token_groups[takeAction.group].length,
      3,
      'UNDO did not restore tokens back to group'
    );

    console.log('[8/10] Playing seat 0 turn 1 and testing Guest disconnect/reconnect');
    while (p1.latestRoom.phase === 'playing' && p1.latestRoom.state.active_seat === 0) {
      const st = p1.latestRoom.state;
      const legal = Engine.legalActions(st, 0);
      const act = pickAction(st, 0, legal);
      const r = p1.latestRoom.rev;
      p1.send({ type: 'ACTION', action: act, rev: r });
      const [next1] = await waitAlignedAtRev(p1, p2, r + 1, `seat 0 ${act.type}`);
      assert.strictEqual(next1.lastAction.seat, 0);
      assert.strictEqual(next1.lastAction.type, act.type);
    }
    assert.strictEqual(p1.latestRoom.state.active_seat, 1, 'Expected turn to pass to seat 1');

    const revBeforeDisconnect = p1.latestRoom.rev;
    p1.clearInboxRooms();
    await p2.close();
    await p1.waitFor(
      'Host sees Guest offline (seats[1].online === false)',
      (m) => m.type === 'ROOM' && m.seats[1] && m.seats[1].online === false
    );

    p2 = new MatchClient('Guest-Reconnected', '测试访客', id2, [id1, id2]);
    await p2.connect(WS_URL);
    const w2Reconnect = await p2.helloAndWelcome();
    assert.strictEqual(
      w2Reconnect.code,
      roomCode,
      `Expected WELCOME.code=${roomCode} on reconnect, got ${w2Reconnect.code}`
    );
    const r2Reconnect = await p2.waitFor(
      'auto-pushed ROOM after reconnect HELLO',
      (m) => m.type === 'ROOM' && m.code === roomCode
    );
    const r1Reconnect =
      p1.latestRoom.seats[1].online === true && p1.latestRoom.rev === r2Reconnect.rev
        ? p1.latestRoom
        : await p1.waitFor(
            'Host sees Guest back online',
            (m) => m.type === 'ROOM' && m.rev >= r2Reconnect.rev && m.seats[1] && m.seats[1].online === true
          );
    assert(r2Reconnect.rev >= revBeforeDisconnect, 'Reconnect rev regressed');
    p2.roomsByRev.set(r2Reconnect.rev, r2Reconnect);
    assertRoomsAligned(r1Reconnect, r2Reconnect, 'after Guest reconnect');

    console.log('[9/10] Playing full match to finished using Engine.legalActions');
    const actionTypesSeen = new Set(['choose_spirit', 'take_tokens']);
    let steps = 0;

    while (p1.latestRoom.phase !== 'finished' || p2.latestRoom.phase !== 'finished') {
      if (p1.latestRoom.rev !== p2.latestRoom.rev) {
        await waitAlignedAtRev(
          p1,
          p2,
          Math.max(p1.latestRoom.rev, p2.latestRoom.rev),
          'sync rev before step'
        );
        continue;
      }

      steps++;
      if (steps > MAX_PLAY_STEPS) {
        throw new Error(`Exceeded ${MAX_PLAY_STEPS} steps without finishing; state=${summarizeRoom(p1.latestRoom)}`);
      }

      const activeSeat = p1.latestRoom.state.active_seat;
      if (activeSeat === 2) {
        await waitForBotTurnOrFinish(p1, p2);
        continue;
      }

      const actor = activeSeat === 0 ? p1 : p2;
      const st = actor.latestRoom.state;
      const legal = Engine.legalActions(st, activeSeat);
      const action = pickAction(st, activeSeat, legal);
      actionTypesSeen.add(action.type);

      const rev = actor.latestRoom.rev;
      actor.send({ type: 'ACTION', action, rev });
      const [next1] = await waitAlignedAtRev(p1, p2, rev + 1, `step ${steps} seat=${activeSeat} ${action.type}`);
      assert.strictEqual(next1.lastAction.seat, activeSeat);
      assert.strictEqual(next1.lastAction.type, action.type);
    }

    await waitAlignedAtRev(
      p1,
      p2,
      Math.max(p1.latestRoom.rev, p2.latestRoom.rev),
      'sync at finish'
    );
    assertAlignedAcrossHistory(p1, p2, 'final history check');
    const final1 = p1.latestRoom;
    const final2 = p2.latestRoom;
    assertRoomsAligned(final1, final2, 'at finished');
    assert.strictEqual(final1.phase, 'finished');
    assert.strictEqual(final1.state.status, 'finished');
    assert(final1.state.final_round !== null, 'final_round must be set when finished');
    assert(
      final1.state.end_reason === 'board_full' || final1.state.end_reason === 'bag_empty',
      `Unexpected end_reason: ${final1.state.end_reason}`
    );
    const turnCounts = new Set(final1.state.players.map((p) => p.turns));
    assert.strictEqual(turnCounts.size, 1, `All seats must have equal turns on finish, got ${JSON.stringify(final1.state.players.map((p) => p.turns))}`);
    assert(final1.log.length > 0, 'Expected non-empty game log at finish');
    for (const reqType of ['choose_spirit', 'take_tokens', 'place_token', 'take_animal', 'end_turn']) {
      assert(actionTypesSeen.has(reqType), `Expected action type ${reqType} to be executed during match`);
    }

    console.log(
      `[10/10] Match finished in round ${final1.state.round} (${final1.state.end_reason}), scores=${final1.state.players.map((p) => p.score).join('/')}. Testing REMATCH & LEAVE`
    );
    p1.clearInboxRooms();
    p2.clearInboxRooms();
    p1.send({ type: 'REMATCH' });
    const [r1Rematch, r2Rematch] = await Promise.all([
      p1.waitFor('ROOM waiting after REMATCH', (m) => m.type === 'ROOM' && m.phase === 'waiting'),
      p2.waitFor('ROOM waiting after REMATCH', (m) => m.type === 'ROOM' && m.phase === 'waiting'),
    ]);
    assertRoomsAligned(r1Rematch, r2Rematch, 'after REMATCH');
    assert.strictEqual(r1Rematch.state, null);
    assert.strictEqual(r1Rematch.host, 0);

    p1.clearInboxRooms();
    p2.clearInboxRooms();
    p2.send({ type: 'LEAVE' });
    const [left2, r1AfterLeave] = await Promise.all([
      p2.waitFor('LEFT after Guest LEAVE', (m) => m.type === 'LEFT'),
      p1.waitFor(
        'Host sees Guest removed from seats',
        (m) => m.type === 'ROOM' && !m.seats.some((s) => s && s.name === p2.nickname)
      ),
    ]);
    assert.strictEqual(typeof left2.message, 'string');
    assert.strictEqual(r1AfterLeave.phase, 'waiting');

    p1.send({ type: 'LEAVE' });
    const left1 = await p1.waitFor('LEFT after Host LEAVE', (m) => m.type === 'LEFT');
    assert.strictEqual(typeof left1.message, 'string');

    console.log('ALL CHECKS PASSED');
  } finally {
    await Promise.allSettled([p1.close(), p2.close()]);
  }
}

run().catch((err) => {
  console.error('MATCH CHECK FAILED:', err && err.stack ? err.stack : err);
  process.exitCode = 1;
});
