/* 《自然和弦》HARMONIES — Online Multiplayer Client (2–4 Players)
 * Strict JSON WebSocket protocol over relative /harmonies/ws.
 * Plain browser JS (IIFE), zero external dependencies, offline-safe.
 */
(function (root) {
  'use strict';

  var CLIENT_ID_KEY = 'harmonies_online_client_id_v1';
  var NICKNAME_KEY = 'harmonies_online_nickname_v1';
  var PING_INTERVAL_MS = 20000;
  var PONG_TIMEOUT_MS = 8000;
  var FOREGROUND_PROBE_MS = 4000;
  var BASE_RECONNECT_MS = 1000;
  var MAX_RECONNECT_MS = 8000;
  var HANDSHAKE_TIMEOUT_MS = 8000;
  var WAITING_KEY = 'harmonies_waiting_v1';

  var dom = {};
  var callbacks = {};

  var state = {
    clientId: '',
    nickname: '',
    announcedNickname: null,
    platformAuth: null, // { provider, username, nickname } when authenticated via OpenPlayYard
    ws: null,
    connState: 'disconnected', // 'offline_file' | 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'replaced'
    replaced: false,
    attempt: 0,
    reconnectTimer: null,
    handshakeTimer: null,
    roomsReady: false,
    waitingHint: null,
    lostSeat: null,
    pingTimer: null,
    pongTimer: null,
    inflightRev: null,
    inflightTimer: null,
    rooms: [],
    room: null, // latest ROOM payload
    createDraft: {
      side: 'A',
      spirits: false,
      crescendo: false,
      pulse: false,
      private: false,
    },
    pendingUrlRoom: null,
    urlJoinHandled: false,
    seenChatCount: 0,
    unreadChat: 0,
    lastRoomCode: null,
    errorText: '',
    copyFallbackUrl: '',
    openedFromLocalMatch: false,
    wasModalOpen: false,
  };

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeText(raw, maxLen) {
    var s = String(raw == null ? '' : raw)
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .trim();
    if (maxLen && s.length > maxLen) {
      s = Array.from(s).slice(0, maxLen).join('');
    }
    return s;
  }

  function getOrCreateClientId() {
    try {
      var stored = root.localStorage && root.localStorage.getItem(CLIENT_ID_KEY);
      if (stored && /^[0-9a-f]{32}$/.test(stored)) {
        return stored;
      }
    } catch (_e) {}

    var hex = '';
    if (root.crypto && typeof root.crypto.getRandomValues === 'function') {
      var bytes = new Uint8Array(16);
      root.crypto.getRandomValues(bytes);
      for (var i = 0; i < bytes.length; i++) {
        hex += (bytes[i] < 16 ? '0' : '') + bytes[i].toString(16);
      }
    } else {
      for (var j = 0; j < 32; j++) {
        hex += Math.floor(Math.random() * 16).toString(16);
      }
    }

    try {
      if (root.localStorage) {
        root.localStorage.setItem(CLIENT_ID_KEY, hex);
      }
    } catch (_e2) {}
    return hex;
  }

  function loadNickname() {
    try {
      var saved = root.localStorage && root.localStorage.getItem(NICKNAME_KEY);
      return sanitizeText(saved || '', 32);
    } catch (_e) {
      return '';
    }
  }

  function saveNickname(nick) {
    var clean = sanitizeText(nick, 32);
    state.nickname = clean;
    try {
      if (root.localStorage) {
        if (clean) {
          root.localStorage.setItem(NICKNAME_KEY, clean);
        } else {
          root.localStorage.removeItem(NICKNAME_KEY);
        }
      }
    } catch (_e) {}
    return clean;
  }

  function parseUrlRoomCode() {
    try {
      var search = root.location && root.location.search ? root.location.search : '';
      if (!search) return null;
      var raw = null;
      if (typeof root.URLSearchParams === 'function') {
        raw = new root.URLSearchParams(search).get('room');
      } else {
        var m = search.match(/[?&]room=([^&]+)/i);
        if (m) raw = decodeURIComponent(m[1]);
      }
      if (!raw) return null;
      var code = sanitizeText(raw, 8).toUpperCase();
      if (/^[A-Z0-9]{4}$/.test(code)) {
        return code;
      }
    } catch (_e) {}
    return null;
  }

  function clearUrlRoomParam() {
    state.pendingUrlRoom = null;
    if (dom.joinCodeInput) {
      dom.joinCodeInput.value = '';
    }
    try {
      if (!root.location || !root.history || typeof root.history.replaceState !== 'function') return;
      var url = new URL(root.location.href);
      if (url.searchParams.has('room')) {
        url.searchParams.delete('room');
        var next = url.pathname + (url.search ? url.search : '') + (url.hash ? url.hash : '');
        root.history.replaceState(null, '', next);
      }
    } catch (_e) {}
  }

  function buildWsUrl() {
    if (!root.location || root.location.protocol === 'file:') {
      return null;
    }
    var proto = root.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return proto + '//' + root.location.host + '/harmonies/ws';
  }

  function clearHeartbeatTimers() {
    if (state.pingTimer) {
      clearInterval(state.pingTimer);
      state.pingTimer = null;
    }
    if (state.pongTimer) {
      clearTimeout(state.pongTimer);
      state.pongTimer = null;
    }
  }

  function clearReconnectTimer() {
    if (state.reconnectTimer) {
      clearTimeout(state.reconnectTimer);
      state.reconnectTimer = null;
    }
  }

  function clearInflight() {
    state.inflightRev = null;
    if (state.inflightTimer) {
      clearTimeout(state.inflightTimer);
      state.inflightTimer = null;
    }
  }

  function sendJson(obj) {
    if (!state.ws || state.ws.readyState !== 1) return false;
    try {
      state.ws.send(JSON.stringify(obj));
      return true;
    } catch (_e) {
      return false;
    }
  }

  function sendHello() {
    state.announcedNickname = state.nickname;
    return sendJson({
      type: 'HELLO',
      clientId: state.clientId,
      nickname: state.nickname || '',
    });
  }

  function sendPing(timeoutMs) {
    if (!state.ws || state.ws.readyState !== 1) return;
    sendJson({ type: 'PING' });
    if (!state.pongTimer) {
      state.pongTimer = setTimeout(function () {
        state.pongTimer = null;
        // A dead connection can linger in CLOSING after a network switch.
        // Detach it now so a delayed close event cannot affect the new socket.
        if (!state.ws) return;
        abandonConnection();
        scheduleReconnect();
      }, timeoutMs || PONG_TIMEOUT_MS);
    }
  }

  function startHeartbeat() {
    clearHeartbeatTimers();
    state.pingTimer = setInterval(function () {
      sendPing(PONG_TIMEOUT_MS);
    }, PING_INTERVAL_MS);
  }

  // Per-tab recovery hints are never used as proof of room membership. Only
  // WELCOME and ROOM from the server can restore a seat.
  function rememberWaitingSeat() {
    var room = state.room;
    if (!room || room.phase !== 'waiting' || state.replaced || state.waitingHint) return;
    state.waitingHint = {
      code: room.code, host: room.me === room.host,
      until: room.waitingGraceMs ? Date.now() + room.waitingGraceMs : null,
      options: {
        side: room.side, spirits: room.spirits, crescendo: room.crescendo,
        pulse: room.pulse, private: room.private,
      },
    };
    try { root.sessionStorage.setItem(WAITING_KEY, JSON.stringify(state.waitingHint)); } catch (_e) {}
  }

  function clearWaitingSeat() {
    state.waitingHint = null;
    try { root.sessionStorage.removeItem(WAITING_KEY); } catch (_e) {}
  }

  function waitingNotice() {
    var hint = state.waitingHint;
    if (!hint) return '';
    var prefix = '正在恢复等待室 ' + hint.code;
    if (!hint.until) return prefix + '…';
    if (hint.until <= Date.now()) return prefix + '，席位可能已过期，正在确认…';
    return prefix + '，席位预计保留至 ' +
      new Date(hint.until).toLocaleTimeString('zh-CN', { hour12: false }) + '。';
  }

  function abandonConnection() {
    clearTimeout(state.handshakeTimer);
    clearHeartbeatTimers();
    clearInflight();
    var ws = state.ws;
    state.ws = null;
    if (ws) {
      try { ws.close(); } catch (_e) {}
    }
  }

  function scheduleReconnect() {
    if (state.replaced || state.connState === 'offline_file') return;
    if (state.reconnectTimer) return;
    rememberWaitingSeat();
    state.roomsReady = false;
    var delay = Math.min(MAX_RECONNECT_MS, BASE_RECONNECT_MS * Math.pow(2, state.attempt));
    state.attempt = Math.min(state.attempt + 1, 10);
    state.connState = 'reconnecting';
    renderOnlineUI();
    state.reconnectTimer = setTimeout(function () {
      state.reconnectTimer = null;
      connect();
    }, delay);
  }

  function connect() {
    if (state.replaced) return;
    var url = buildWsUrl();
    if (!url) {
      state.connState = 'offline_file';
      renderOnlineUI();
      return;
    }
    if (state.ws && (state.ws.readyState === 0 || state.ws.readyState === 1)) {
      return;
    }

    clearReconnectTimer();
    clearHeartbeatTimers();
    state.connState = state.attempt > 0 ? 'reconnecting' : 'connecting';
    renderOnlineUI();

    var ws;
    try {
      ws = new root.WebSocket(url);
    } catch (_err) {
      scheduleReconnect();
      return;
    }

    state.ws = ws;
    clearTimeout(state.handshakeTimer);
    state.handshakeTimer = setTimeout(function () {
      if (state.ws !== ws || state.connState === 'connected') return;
      state.errorText = '连接超时，正在重试…';
      abandonConnection();
      scheduleReconnect();
    }, HANDSHAKE_TIMEOUT_MS);

    ws.onopen = function () {
      if (state.ws !== ws) return;
      state.errorText = '';
      sendHello();
      startHeartbeat();
      renderOnlineUI();
    };

    ws.onmessage = function (ev) {
      if (state.ws !== ws) return;
      if (state.pongTimer) {
        clearTimeout(state.pongTimer);
        state.pongTimer = null;
      }
      var msg;
      try {
        msg = JSON.parse(ev.data);
      } catch (_e) {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;
      handleServerMessage(msg);
    };

    ws.onerror = function () {
      // onclose will handle reconnect
    };

    ws.onclose = function () {
      if (state.ws !== ws) return;
      state.ws = null;
      clearTimeout(state.handshakeTimer);
      clearHeartbeatTimers();
      clearInflight();
      if (state.replaced) {
        state.connState = 'replaced';
        renderOnlineUI();
        return;
      }
      scheduleReconnect();
    };
  }

  function handleServerMessage(msg) {
    switch (msg.type) {
      case 'PING':
        sendJson({ type: 'PONG' });
        break;

      case 'PONG':
        // pongTimer already cleared on message receipt
        break;

      case 'WELCOME':
        clearTimeout(state.handshakeTimer);
        state.attempt = 0;
        state.connState = 'connected';
        state.errorText = '';
        if (msg.authProvider && msg.nickname) {
          state.platformAuth = {
            provider: msg.authProvider,
            username: msg.username || '',
            nickname: sanitizeText(msg.nickname, 32),
          };
          if (state.platformAuth.nickname) {
            state.nickname = state.platformAuth.nickname;
          }
        }
        if (msg.code) {
          state.urlJoinHandled = true;
        } else {
          if (state.waitingHint) {
            state.lostSeat = state.waitingHint;
            if (state.pendingUrlRoom === state.lostSeat.code) state.urlJoinHandled = true;
            clearWaitingSeat();
          }
          if (state.room) {
            // Room was gone while disconnected
            var prevCode = state.room.code;
            state.room = null;
            state.lastRoomCode = null;
            state.seenChatCount = 0;
            state.unreadChat = 0;
            clearUrlRoomParam();
            if (callbacks.onLeftRoom) {
              callbacks.onLeftRoom('房间 ' + prevCode + ' 已结束或不可用，已返回大厅');
            }
          }
          if (state.pendingUrlRoom && !state.urlJoinHandled) {
            state.urlJoinHandled = true;
            if (state.nickname) {
              sendJson({ type: 'JOIN', code: state.pendingUrlRoom });
              if (callbacks.showToast) {
                callbacks.showToast('正在自动加入邀请房间 ' + state.pendingUrlRoom + '…');
              }
            } else {
              state.errorText = '已自动填入邀请房间码 ' + state.pendingUrlRoom + '，请先输入昵称再加入';
              if (callbacks.openModal) callbacks.openModal('online-modal');
              setTimeout(function () {
                if (dom.nicknameInput) dom.nicknameInput.focus();
              }, 80);
            }
          } else {
            sendJson({ type: 'LIST' });
          }
        }
        renderOnlineUI();
        break;

      case 'ROOMS':
        state.roomsReady = true;
        state.rooms = Array.isArray(msg.rooms) ? msg.rooms : [];
        renderOnlineUI();
        break;

      case 'ROOM':
        clearInflight();
        state.errorText = '';
        handleRoomMessage(msg);
        break;

      case 'ERROR':
        clearInflight();
        state.errorText = sanitizeText(msg.message || '操作失败', 160);
        if (callbacks.onError) {
          callbacks.onError(state.errorText);
        } else if (callbacks.showToast) {
          callbacks.showToast(state.errorText);
        }
        renderOnlineUI();
        break;

      case 'LEFT':
        clearWaitingSeat();
        state.roomsReady = false;
        clearInflight();
        state.room = null;
        state.lastRoomCode = null;
        state.seenChatCount = 0;
        state.unreadChat = 0;
        state.copyFallbackUrl = '';
        clearUrlRoomParam();
        closeChatDrawer();
        sendJson({ type: 'LIST' });
        if (callbacks.onLeftRoom) {
          callbacks.onLeftRoom(sanitizeText(msg.message || '已退出房间返回大厅', 160));
        }
        if (callbacks.openModal) callbacks.openModal('online-modal');
        renderOnlineUI();
        break;

      case 'REPLACED':
        clearWaitingSeat();
        clearTimeout(state.handshakeTimer);
        clearInflight();
        clearReconnectTimer();
        clearHeartbeatTimers();
        state.replaced = true;
        state.connState = 'replaced';
        state.errorText = '你的身份已在另一标签页/设备连接，已停止自动重连';
        if (state.ws) {
          try {
            state.ws.close();
          } catch (_e) {}
          state.ws = null;
        }
        if (callbacks.onReplaced) {
          callbacks.onReplaced();
        }
        renderOnlineUI();
        break;

      default:
        break;
    }
  }

  function handleRoomMessage(room) {
    var prevRoom = state.room;
    var prevPhase = prevRoom ? prevRoom.phase : null;
    var isNewRoom = !prevRoom || prevRoom.code !== room.code;

    if (state.waitingHint) clearWaitingSeat();
    state.lostSeat = null;
    state.room = room;
    if (dom.modal) dom.modal.dataset.side = room.side;
    if (room.phase === "waiting" && (isNewRoom || prevPhase !== "waiting") && dom.modal) dom.modal.scrollTop = 0;
    state.lastRoomCode = room.code;
    state.copyFallbackUrl = '';

    var chat = Array.isArray(room.chat) ? room.chat : [];
    var chatVisible =
      (dom.chatDrawer && !dom.chatDrawer.classList.contains('hidden')) ||
      (dom.modal && !dom.modal.classList.contains('hidden'));

    if (isNewRoom) {
      state.seenChatCount = chat.length;
      state.unreadChat = 0;
    } else if (chat.length > state.seenChatCount) {
      if (chatVisible) {
        state.seenChatCount = chat.length;
        state.unreadChat = 0;
      } else {
        var newMsgs = chat.slice(state.seenChatCount);
        var myName =
          room.seats && room.seats[room.me] ? room.seats[room.me].name : state.nickname;
        for (var i = 0; i < newMsgs.length; i++) {
          if (newMsgs[i].name !== myName) {
            state.unreadChat += 1;
          }
        }
        var latest = newMsgs[newMsgs.length - 1];
        if (latest && latest.name !== myName && callbacks.showToast) {
          callbacks.showToast('💬 ' + sanitizeText(latest.name, 20) + '：' + sanitizeText(latest.text, 60));
        }
        state.seenChatCount = chat.length;
      }
    }

    // Auto-close lobby/room modal when entering an active or finished game
    if (
      (room.phase === 'playing' || room.phase === 'finished') &&
      (isNewRoom || prevPhase === 'waiting') &&
      dom.modal &&
      !dom.modal.classList.contains('hidden')
    ) {
      if (callbacks.closeModal) callbacks.closeModal('online-modal');
    }

    // When host triggers REMATCH (finished -> waiting), close gameover modal and open room modal
    if (prevPhase === 'finished' && room.phase === 'waiting') {
      closeChatDrawer();
      if (callbacks.closeModal) callbacks.closeModal('gameover-modal');
      if (callbacks.openModal) callbacks.openModal('online-modal');
      if (callbacks.showToast) {
        callbacks.showToast('房主已回到等待房间，准备新一局！');
      }
    }

    if (callbacks.onRoomUpdate) {
      callbacks.onRoomUpdate(room, prevRoom);
    }
    renderOnlineUI();
  }

  /* =========================================================================
     User-Initiated Actions
     ========================================================================= */
  function ensureNicknameInputSaved() {
    if (state.platformAuth && state.platformAuth.nickname) {
      state.nickname = state.platformAuth.nickname;
      if (dom.nicknameInput) dom.nicknameInput.value = state.nickname;
      return state.nickname;
    }
    if (!dom.nicknameInput) return state.nickname;
    var clean = saveNickname(dom.nicknameInput.value);
    dom.nicknameInput.value = clean;
    return clean;
  }

  function requireReadyConnectionAndNickname() {
    if (state.connState === 'offline_file') {
      state.errorText = '离线文件模式无法连接联机服务，请在 HTTP/HTTPS 站点中使用';
      renderOnlineUI();
      return false;
    }
    if (state.replaced) {
      state.errorText = '连接已被另一窗口接管，请点击「重新连接」后再操作';
      renderOnlineUI();
      return false;
    }
    var nick = ensureNicknameInputSaved();
    if (!nick) {
      state.errorText = '请先输入你的桌游昵称（1–32 字）';
      renderOnlineUI();
      if (dom.nicknameInput) dom.nicknameInput.focus();
      if (callbacks.playError) callbacks.playError();
      return false;
    }
    if (!isConnected()) {
      state.errorText = '正在连接联机服务器，请稍候再试…';
      connect();
      renderOnlineUI();
      return false;
    }
    if (!state.platformAuth && state.announcedNickname !== state.nickname) sendHello();
    return true;
  }

  function submitSaveNickname() {
    if (callbacks.playClick) callbacks.playClick();
    var nick = ensureNicknameInputSaved();
    if (!nick) {
      state.errorText = '昵称不能为空';
      renderOnlineUI();
      return;
    }
    state.errorText = '';
    if (state.ws && state.ws.readyState === 1) {
      sendHello();
    }
    if (callbacks.showToast) {
      callbacks.showToast('已保存昵称「' + nick + '」');
    }
    renderOnlineUI();
  }

  function submitCreateRoom() {
    if (callbacks.playClick) callbacks.playClick();
    if (!requireReadyConnectionAndNickname()) return;
    state.errorText = '';
    sendJson({
      type: 'CREATE',
      side: state.createDraft.side,
      spirits: !!state.createDraft.spirits,
      crescendo: !!state.createDraft.crescendo,
      pulse: !!state.createDraft.pulse,
      private: !!state.createDraft.private,
    });
  }

  function submitJoinRoom(codeOverride) {
    if (callbacks.playClick) callbacks.playClick();
    var rawCode = codeOverride != null ? codeOverride : (dom.joinCodeInput ? dom.joinCodeInput.value : '');
    var code = sanitizeText(rawCode, 8).toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) {
      state.errorText = '请输入有效的 4 位房间码';
      renderOnlineUI();
      if (dom.joinCodeInput) dom.joinCodeInput.focus();
      if (callbacks.playError) callbacks.playError();
      return;
    }
    if (!requireReadyConnectionAndNickname()) return;
    state.errorText = '';
    sendJson({ type: 'JOIN', code: code });
  }

  function submitChat(inputEl) {
    if (!state.room || !inputEl) return;
    var text = sanitizeText(inputEl.value, 200);
    if (!text) return;
    if (!state.ws || state.ws.readyState !== 1) {
      if (callbacks.showToast) callbacks.showToast('连接已断开，暂无法发送消息');
      return;
    }
    if (sendJson({ type: 'CHAT', text: text })) {
      inputEl.value = '';
    }
  }

  function copyInviteLink() {
    if (!state.room) return;
    if (callbacks.playClick) callbacks.playClick();
    var baseUrl = root.location.href.split('?')[0].split('#')[0];
    var url = baseUrl + '?room=' + encodeURIComponent(state.room.code);

    function onCopied() {
      state.copyFallbackUrl = '';
      renderOnlineUI();
      if (callbacks.showToast) {
        callbacks.showToast('已复制邀请链接（房间 ' + state.room.code + '）');
      }
    }

    function fallbackCopy() {
      var ok = false;
      try {
        var ta = document.createElement('textarea');
        ta.value = url;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-9999px';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, url.length);
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (_e) {
        ok = false;
      }

      if (ok) {
        onCopied();
      } else {
        state.copyFallbackUrl = url;
        renderOnlineUI();
        if (callbacks.showToast) {
          callbacks.showToast('请长按或全选下方链接手动复制');
        }
      }
    }

    if (root.navigator && root.navigator.clipboard && root.isSecureContext) {
      root.navigator.clipboard.writeText(url).then(onCopied, fallbackCopy);
    } else {
      fallbackCopy();
    }
  }

  function sendAction(action) {
    if (!state.room || state.room.phase !== 'playing') return false;
    if (!isConnected()) {
      if (callbacks.showToast) callbacks.showToast('网络重连中，请稍候再操作');
      if (callbacks.playError) callbacks.playError();
      return false;
    }
    if (state.inflightRev !== null && state.inflightRev === state.room.rev) {
      return false;
    }
    var rev = state.room.rev;
    if (sendJson({ type: 'ACTION', action: action, rev: rev })) {
      state.inflightRev = rev;
      if (state.inflightTimer) clearTimeout(state.inflightTimer);
      state.inflightTimer = setTimeout(function () {
        state.inflightRev = null;
      }, 5000);
      return true;
    }
    return false;
  }

  function sendUndo() {
    if (!state.room || state.room.phase !== 'playing' || !state.room.canUndo) return false;
    if (!isConnected()) {
      if (callbacks.showToast) callbacks.showToast('网络重连中，暂无法撤销');
      return false;
    }
    if (state.inflightRev !== null && state.inflightRev === state.room.rev) {
      return false;
    }
    var rev = state.room.rev;
    if (sendJson({ type: 'UNDO', rev: rev })) {
      state.inflightRev = rev;
      if (state.inflightTimer) clearTimeout(state.inflightTimer);
      state.inflightTimer = setTimeout(function () {
        state.inflightRev = null;
      }, 5000);
      return true;
    }
    return false;
  }

  function sendRematch() {
    if (!state.room || state.room.phase !== 'finished') return;
    if (state.room.me !== state.room.host) return;
    sendJson({ type: 'REMATCH' });
  }

  function sendLeave(skipConfirm) {
    if (!state.room) return;
    if (
      !skipConfirm &&
      state.room.phase === 'playing' &&
      !root.confirm('联机对局仍在进行中，确定退出当前房间吗？')
    ) {
      return;
    }
    if (state.ws && state.ws.readyState === 1) {
      sendJson({ type: 'LEAVE' });
    } else {
      // Disconnected: locally exit back to lobby
      clearWaitingSeat();
      state.room = null;
      state.lastRoomCode = null;
      state.seenChatCount = 0;
      state.unreadChat = 0;
      state.copyFallbackUrl = '';
      clearUrlRoomParam();
      closeChatDrawer();
      if (callbacks.onLeftRoom) callbacks.onLeftRoom('已退出房间返回大厅');
      if (callbacks.openModal) callbacks.openModal('online-modal');
      renderOnlineUI();
    }
  }

  function resetLobbyFormTransientState() {
    if (!state.replaced) {
      state.errorText = '';
    }
    if (dom.joinCodeInput && !state.pendingUrlRoom) {
      dom.joinCodeInput.value = '';
    }
  }

  function openOnlineModal() {
    if (callbacks.playClick) callbacks.playClick();
    var hadActiveLocal = !state.room && Boolean(callbacks.hasActiveLocalMatch && callbacks.hasActiveLocalMatch());
    if (!state.room) {
      resetLobbyFormTransientState();
    }
    if (!state.room && callbacks.onEnterLobbyFromLocal) {
      callbacks.onEnterLobbyFromLocal();
    }
    if (state.room) {
      var chat = Array.isArray(state.room.chat) ? state.room.chat : [];
      state.seenChatCount = chat.length;
      state.unreadChat = 0;
    } else if (state.ws && state.ws.readyState === 1) {
      sendJson({ type: 'LIST' });
    } else if (!state.replaced && state.connState !== 'offline_file') {
      connect();
    }
    if (callbacks.openModal) callbacks.openModal('online-modal');
    state.openedFromLocalMatch = hadActiveLocal;
    renderOnlineUI();
  }

  function openChatDrawer() {
    if (!dom.chatDrawer || !state.room) return;
    dom.chatDrawer.classList.remove('hidden');
    var chat = Array.isArray(state.room.chat) ? state.room.chat : [];
    state.seenChatCount = chat.length;
    state.unreadChat = 0;
    renderOnlineUI();
    if (dom.drawerChatInput) dom.drawerChatInput.focus();
  }

  function closeChatDrawer() {
    if (dom.chatDrawer) {
      dom.chatDrawer.classList.add('hidden');
    }
  }

  function toggleChatDrawer() {
    if (!dom.chatDrawer) return;
    if (callbacks.playClick) callbacks.playClick();
    if (dom.chatDrawer.classList.contains('hidden')) {
      openChatDrawer();
    } else {
      closeChatDrawer();
    }
  }

  function isConnected() {
    return state.connState === 'connected' && !!state.ws && state.ws.readyState === 1;
  }

  function reconnectManual() {
    if (isConnected()) return;
    abandonConnection();
    if (callbacks.playClick) callbacks.playClick();
    state.replaced = false;
    state.attempt = 0;
    state.errorText = '';
    connect();
    renderOnlineUI();
  }

  /* =========================================================================
     Safe DOM Rendering (100% XSS-Safe: textContent / createElement only)
     ========================================================================= */
  function renderChatListInto(container, chatList, myName) {
    if (!container) return;
    var wasAtBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight < 28;
    container.innerHTML = '';

    if (!chatList || chatList.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'online-empty-note';
      empty.style.padding = '10px';
      empty.textContent = '暂无聊天消息，打个招呼吧！';
      container.appendChild(empty);
      return;
    }

    for (var i = 0; i < chatList.length; i++) {
      var item = chatList[i] || {};
      var row = document.createElement('div');
      row.className = 'online-chat-msg';

      var author = document.createElement('span');
      var authorName = sanitizeText(item.name || '系统', 24);
      var isSys = !item.name || item.name === '系统';
      author.className =
        'online-chat-author' +
        (isSys ? ' is-sys' : authorName === myName ? ' is-me' : '');
      author.textContent = authorName + '：';

      var body = document.createElement('span');
      body.className = 'online-chat-text';
      body.textContent = sanitizeText(item.text || '', 240);

      row.appendChild(author);
      row.appendChild(body);
      container.appendChild(row);
    }

    if (wasAtBottom || chatList.length <= 6) {
      container.scrollTop = container.scrollHeight;
    }
  }

  function connLabelInfo() {
    switch (state.connState) {
      case 'connected':
        return { text: '● 已连接', cls: '' };
      case 'connecting':
        return { text: '◌ 连接中…', cls: 'reconnecting' };
      case 'reconnecting':
        return { text: '◌ 暂时离线 · 重连中', cls: 'reconnecting' };
      case 'replaced':
        return { text: '⚠ 已在别处登录', cls: 'disconnected' };
      case 'offline_file':
        return { text: '○ 本地离线模式', cls: 'disconnected' };
      default:
        return { text: '○ 未连接', cls: 'disconnected' };
    }
  }

  function syncHubBodyClass() {
    var room = state.room;
    var isHub = !room || room.phase === 'waiting';
    var modalOpen = Boolean(dom.modal && !dom.modal.classList.contains('hidden'));
    if (state.wasModalOpen && !modalOpen && !room) {
      resetLobbyFormTransientState();
      state.openedFromLocalMatch = false;
    }
    state.wasModalOpen = modalOpen;
    if (dom.modal) {
      dom.modal.classList.toggle('is-fullscreen-hub', isHub);
    }
    if (dom.modalClose) {
      dom.modalClose.classList.toggle('hidden', isHub);
    }
    if (document.body) {
      document.body.classList.toggle('in-lobby-hub', isHub && modalOpen);
    }
  }

  function renderOnlineUI() {
    var conn = connLabelInfo();
    var room = state.room;

    syncHubBodyClass();

    // 1. Top bar online / lobby button
    if (dom.btnOnline) {
      dom.btnOnline.classList.toggle('is-in-room', !!room);
      if (dom.onlineBtnTxt) {
        dom.onlineBtnTxt.textContent = room ? '联机 · ' + room.code : '大厅';
      }
      if (dom.onlineStatusDot) {
        dom.onlineStatusDot.classList.toggle('hidden', !room && state.connState !== 'reconnecting');
        dom.onlineStatusDot.className =
          'online-status-dot' +
          (!room && state.connState !== 'reconnecting' ? ' hidden' : '') +
          (state.connState === 'reconnecting' || state.connState === 'connecting'
            ? ' reconnecting'
            : state.connState === 'disconnected' || state.connState === 'replaced'
            ? ' disconnected'
            : '');
      }
      if (dom.onlineUnreadBadge) {
        dom.onlineUnreadBadge.classList.toggle('hidden', !room || state.unreadChat <= 0);
        dom.onlineUnreadBadge.textContent = state.unreadChat > 99 ? '99+' : String(state.unreadChat);
      }
    }

    // 2. Online Match Strip (visible during playing / finished)
    if (dom.onlineMatchBar) {
      var showMatchBar = !!(room && (room.phase === 'playing' || room.phase === 'finished'));
      dom.onlineMatchBar.classList.toggle('hidden', !showMatchBar);
      if (showMatchBar) {
        if (dom.matchRoomCode) dom.matchRoomCode.textContent = '房间 ' + room.code;
        if (dom.matchConnLabel) {
          dom.matchConnLabel.textContent = conn.text;
          dom.matchConnLabel.className =
            'online-conn-label' +
            (conn.cls === 'reconnecting' ? ' warn' : conn.cls === 'disconnected' ? ' err' : '');
        }
        if (dom.drawerUnreadBadge) {
          dom.drawerUnreadBadge.classList.toggle('hidden', state.unreadChat <= 0);
          dom.drawerUnreadBadge.textContent =
            state.unreadChat > 99 ? '99+' : String(state.unreadChat);
        }
        if (dom.matchRematchBtn) {
          var showHostRematch = room.phase === 'finished' && room.me === room.host;
          dom.matchRematchBtn.classList.toggle('hidden', !showHostRematch);
        }
        if (dom.matchMyStats) {
          var mySeat = room.seats && room.seats[room.me];
          var myOpyUser =
            (mySeat && !mySeat.bot && mySeat.opyUsername) ||
            (state.platformAuth && state.platformAuth.username) ||
            '';
          var myDispName = (mySeat && mySeat.name) || state.nickname || myOpyUser;
          dom.matchMyStats.classList.toggle('hidden', !myOpyUser);
          if (myOpyUser) {
            dom.matchMyStats.setAttribute('data-opy-username', myOpyUser);
            dom.matchMyStats.setAttribute('data-opy-name', myDispName);
          } else {
            dom.matchMyStats.removeAttribute('data-opy-username');
            dom.matchMyStats.removeAttribute('data-opy-name');
          }
        }
      }
    }

    // 3. Modal Connection Pill & Title
    if (dom.connPill) {
      dom.connPill.textContent = conn.text;
      dom.connPill.className = 'online-conn-pill' + (conn.cls ? ' ' + conn.cls : '');
    }
    if (dom.modalEyebrow && dom.modalTitle) {
      if (room) {
        dom.modalEyebrow.textContent =
          '✦ 联机房间 · ' + (room.phase === 'waiting' ? '等待开始（可加 AI 或邀友）' : room.phase === 'playing' ? '对局进行中' : '终局结算');
        dom.modalTitle.textContent = '房间 ' + room.code;
      } else {
        dom.modalEyebrow.textContent = '✦ 2–4 人森林生态桌游大厅';
        dom.modalTitle.textContent = '自然和弦 · HARMONIES';
      }
    }

    // 4. Alert / Error / Replaced Banner
    if (dom.alertBanner && dom.alertText) {
      var retry = !isConnected() && state.connState !== 'offline_file';
      var lost = state.lostSeat;
      var bannerText = state.replaced
        ? '你的账号已在另一标签页或设备登录，当前连接已停止自动重连。'
        : waitingNotice() || state.errorText;
      if (!bannerText && lost) {
        bannerText = '等待室 ' + lost.code + ' 的席位已失效，房间可能已关闭。' +
          (lost.host ? '可沿用原地图、扩展和公开设置，重新邀请玩家或添加 AI。' : '请向房主确认房间码。');
      }
      if (!bannerText && retry && state.attempt) bannerText = '暂时离线，正在自动重连。';
      dom.alertBanner.classList.toggle('hidden', !bannerText);
      dom.alertText.textContent = bannerText || '';
      dom.btnReconnectManual.classList.toggle('hidden', !retry);
      dom.btnRecreate.classList.toggle('hidden', !(lost && lost.host && isConnected()));
    }

    // 5. Switch Lobby vs Room view inside #online-modal
    if (dom.lobbyView && dom.roomView) {
      dom.lobbyView.classList.toggle('hidden', !!room);
      dom.roomView.classList.toggle('hidden', !room);
    }

    if (!room) {
      renderLobbyView();
    } else {
      renderRoomView(room);
    }

    // 6. In-game Floating Chat Drawer
    if (dom.chatDrawer && room) {
      var myName =
        room.seats && room.seats[room.me] ? room.seats[room.me].name : state.nickname;
      if (dom.drawerChatTitle) {
        dom.drawerChatTitle.textContent = '房间聊天 · ' + room.code;
      }
      renderChatListInto(dom.drawerChatMessages, room.chat || [], myName);
    }
  }

  function renderLobbyView() {
    var synced = Boolean(state.platformAuth && state.platformAuth.nickname);
    var connected = isConnected();
    dom.btnCreateRoom.disabled = dom.btnJoinRoom.disabled = dom.btnRefreshRooms.disabled = !connected;
    var message = state.errorText || (connected ? '' : connLabelInfo().text);
    dom.joinFeedback.classList.toggle('hidden', !message);
    dom.joinMessage.textContent = message;
    dom.btnJoinRetry.classList.toggle('hidden', connected || state.connState === 'offline_file');
    if (dom.nicknameInput) {
      dom.nicknameInput.readOnly = synced;
      if (synced || document.activeElement !== dom.nicknameInput) {
        dom.nicknameInput.value = state.nickname;
      }
    }
    if (dom.btnSaveNickname) {
      dom.btnSaveNickname.classList.toggle('hidden', synced);
    }
    if (dom.nicknameSub) {
      dom.nicknameSub.textContent = synced
        ? '已同步 OpenPlayYard 账号' + (state.platformAuth.username ? ' · @' + state.platformAuth.username : '')
        : '本地记忆 · 房间展示';
    }

    // Create options pills
    if (dom.createSideGroup) {
      var sideBtns = dom.createSideGroup.querySelectorAll('.online-seg-btn');
      for (var i = 0; i < sideBtns.length; i++) {
        sideBtns[i].classList.toggle(
          'selected',
          sideBtns[i].getAttribute('data-val') === state.createDraft.side
        );
      }
    }
    if (dom.createSpiritsGroup) {
      var spBtns = dom.createSpiritsGroup.querySelectorAll('.online-seg-btn');
      for (var j = 0; j < spBtns.length; j++) {
        spBtns[j].classList.toggle(
          'selected',
          (spBtns[j].getAttribute('data-val') === 'true') === !!state.createDraft.spirits
        );
      }
    }
    if (dom.createCrescendoGroup) {
      var crBtns = dom.createCrescendoGroup.querySelectorAll('.online-seg-btn');
      for (var cj = 0; cj < crBtns.length; cj++) {
        crBtns[cj].classList.toggle(
          'selected',
          (crBtns[cj].getAttribute('data-val') === 'true') === !!state.createDraft.crescendo
        );
      }
    }
    if (dom.createPulseGroup) {
      var plBtns = dom.createPulseGroup.querySelectorAll('.online-seg-btn');
      for (var pj = 0; pj < plBtns.length; pj++) {
        plBtns[pj].classList.toggle(
          'selected',
          (plBtns[pj].getAttribute('data-val') === 'true') === !!state.createDraft.pulse
        );
      }
    }
    if (dom.createPrivateGroup) {
      var prBtns = dom.createPrivateGroup.querySelectorAll('.online-seg-btn');
      for (var k = 0; k < prBtns.length; k++) {
        prBtns[k].classList.toggle(
          'selected',
          (prBtns[k].getAttribute('data-val') === 'true') === !!state.createDraft.private
        );
      }
    }

    // Secondary Local Play Buttons (Resume Saved / New Local / Tutorial)
    var saveInfo = callbacks.getLocalSaveInfo ? callbacks.getLocalSaveInfo() : null;
    if (dom.btnLobbyResumeLocal) {
      dom.btnLobbyResumeLocal.classList.toggle('hidden', !saveInfo);
      if (saveInfo) {
        dom.btnLobbyResumeLocal.textContent =
          '继续单机 · 第' + saveInfo.round + '轮';
      }
    }
    if (dom.btnReturnLocalTop) {
      dom.btnReturnLocalTop.classList.toggle('hidden', !saveInfo || !!state.room);
      if (saveInfo) {
        dom.btnReturnLocalTop.textContent = '✕ 返回对局 · 第' + saveInfo.round + '轮';
      }
    }

    // Public rooms list
    if (dom.roomsCountChip) {
      dom.roomsCountChip.textContent = state.roomsReady && connected ? String(state.rooms.length) : '…';
    }
    if (dom.roomsList) {
      dom.roomsList.innerHTML = '';
      if (!state.roomsReady || !connected || state.rooms.length === 0) {
        var empty = document.createElement('div');
        empty.className = 'online-empty-note';
        empty.textContent =
          state.connState === 'offline_file'
            ? '离线文件模式不可用；请通过 HTTP/HTTPS 访问以启用联机大厅'
            : !connected ? connLabelInfo().text + '，连接后显示公开房间。'
            : !state.roomsReady ? '正在获取公开房间…'
            : '暂无公开等待房间，你可以创建房间或输入 4 位房间码加入！';
        dom.roomsList.appendChild(empty);
        return;
      }

      for (var r = 0; r < state.rooms.length; r++) {
        var rm = state.rooms[r] || {};
        var row = document.createElement('div');
        row.className = 'online-room-row';

        var meta = document.createElement('div');
        meta.className = 'online-room-meta';

        var main = document.createElement('div');
        main.className = 'online-room-main';

        var codeTag = document.createElement('span');
        codeTag.className = 'online-code-tag';
        codeTag.textContent = sanitizeText(rm.code || '----', 6);

        var hostName = document.createElement('span');
        hostName.className = 'online-host-name';
        hostName.textContent = sanitizeText(rm.hostName || '房主', 20) + ' 的房间';

        main.appendChild(codeTag);
        main.appendChild(hostName);

        var tags = document.createElement('div');
        tags.className = 'online-room-tags';
        var countNum = typeof rm.count === 'number' ? rm.count : 1;
        var sideLabel =
          rm.side === 'B'
            ? 'B面岛屿'
            : rm.side === 'C'
            ? 'C面环谷'
            : rm.side === 'D'
            ? 'D面绿洲'
            : 'A面河流';
        var expTags = [];
        if (rm.spirits) expTags.push('✧自然之灵');
        if (rm.crescendo) expTags.push('❖共鸣渐强');
        if (rm.pulse) expTags.push('♪律动');
        tags.textContent =
          countNum +
          '/4 人 · ' +
          sideLabel +
          ' · ' +
          (expTags.length > 0 ? expTags.join(' + ') : '基础模式');

        meta.appendChild(main);
        meta.appendChild(tags);

        var joinBtn = document.createElement('button');
        joinBtn.type = 'button';
        joinBtn.className = 'tactile-btn btn-emerald online-btn-44';
        joinBtn.disabled = countNum >= 4;
        joinBtn.textContent = countNum >= 4 ? '已满' : '加入';
        (function (roomCode) {
          joinBtn.addEventListener('click', function () {
            submitJoinRoom(roomCode);
          });
        })(rm.code);

        row.appendChild(meta);
        row.appendChild(joinBtn);
        dom.roomsList.appendChild(row);
      }
    }
  }

  function renderRoomView(room) {
    var isHost = room.me === room.host;
    var isWaiting = room.phase === 'waiting';
    var isPlaying = room.phase === 'playing';
    var isFinished = room.phase === 'finished';
    var seats = Array.isArray(room.seats) ? room.seats : [];

    if (dom.roomCodeBig) dom.roomCodeBig.textContent = room.code || '----';
    if (dom.roomSpecs) {
      var rSideLabel =
        room.side === 'B'
          ? 'B面 · 岛屿'
          : room.side === 'C'
          ? 'C面 · 环谷'
          : room.side === 'D'
          ? 'D面 · 绿洲'
          : 'A面 · 河流';
      var rExpTags = [];
      if (room.spirits) rExpTags.push('✧ 自然之灵');
      if (room.crescendo) rExpTags.push('❖ 共鸣渐强');
      if (room.pulse) rExpTags.push('♪ 律动');
      dom.roomSpecs.textContent =
        rSideLabel +
        ' · ' +
        (rExpTags.length > 0 ? rExpTags.join(' · ') : '基础模式') +
        ' · ' +
        (room.private ? '私密房间' : '公开房间');
    }

    if (dom.copyFallback) {
      dom.copyFallback.classList.toggle('hidden', !state.copyFallbackUrl);
      if (dom.copyFallbackInput && state.copyFallbackUrl) {
        dom.copyFallbackInput.value = state.copyFallbackUrl;
      }
    }

    // Seats roster (real 0-based seat indices so KICK uses exact seat)
    if (dom.seatsCountChip) {
      dom.seatsCountChip.textContent = seats.length + ' / 4';
    }
    if (dom.seatsList) {
      dom.seatsList.innerHTML = '';
      for (var i = 0; i < 4; i++) {
        var s = seats[i];
        var row = document.createElement('div');
        if (!s) {
          row.className = 'online-seat-row is-empty';
          var emptyLeft = document.createElement('div');
          emptyLeft.className = 'online-seat-left';
          var emptyIdx = document.createElement('span');
          emptyIdx.className = 'online-seat-idx';
          emptyIdx.textContent = String(i + 1);
          var emptyTxt = document.createElement('span');
          emptyTxt.textContent = isWaiting ? '空位 · 等待玩家加入或添加 AI' : '空位';
          emptyLeft.appendChild(emptyIdx);
          emptyLeft.appendChild(emptyTxt);
          row.appendChild(emptyLeft);
          dom.seatsList.appendChild(row);
          continue;
        }

        var isMe = i === room.me;
        var seatOpyUser = !s.bot && s.opyUsername ? String(s.opyUsername) : '';
        var displayName = sanitizeText(s.name || '玩家 ' + (i + 1), 20);
        row.className = 'online-seat-row' + (isMe ? ' is-me' : '') + (seatOpyUser ? ' opy-ps-clickable' : '');
        if (seatOpyUser) {
          row.setAttribute('data-opy-username', seatOpyUser);
          row.setAttribute('data-opy-name', displayName);
          row.title = '点击查看 ' + displayName + ' 的 OpenPlayYard 各游戏胜率';
        }

        var left = document.createElement('div');
        left.className = 'online-seat-left';

        var idxBadge = document.createElement('span');
        idxBadge.className = 'online-seat-idx';
        idxBadge.textContent = String(i + 1);

        var nameSpan = document.createElement('span');
        nameSpan.className = 'online-seat-name';
        nameSpan.textContent = displayName;

        var badges = document.createElement('div');
        badges.className = 'online-seat-badges';

        if (seatOpyUser) {
          var statsHint = document.createElement('span');
          statsHint.className = 'opy-stats-hint';
          statsHint.setAttribute('aria-hidden', 'true');
          statsHint.textContent = '📊';
          badges.appendChild(statsHint);
        }

        if (i === room.host) {
          var hb = document.createElement('span');
          hb.className = 'seat-badge host';
          hb.textContent = '房主';
          badges.appendChild(hb);
        }
        if (isMe) {
          var mb = document.createElement('span');
          mb.className = 'seat-badge me';
          mb.textContent = '你';
          badges.appendChild(mb);
        }
        if (s.bot) {
          var bb = document.createElement('span');
          bb.className = 'seat-badge bot';
          bb.textContent = 'AI';
          badges.appendChild(bb);
        } else if (s.autoBot) {
          var ab = document.createElement('span');
          ab.className = 'seat-badge autobot';
          ab.textContent = '离线托管';
          badges.appendChild(ab);
        } else if (s.online === false) {
          var ob = document.createElement('span');
          ob.className = 'seat-badge offline';
          ob.textContent = '离线';
          badges.appendChild(ob);
        }

        left.appendChild(idxBadge);
        left.appendChild(nameSpan);
        left.appendChild(badges);
        row.appendChild(left);

        if (isHost && isWaiting && !isMe) {
          var kickBtn = document.createElement('button');
          kickBtn.type = 'button';
          kickBtn.className = 'tactile-btn btn-danger-wood btn-xs online-btn-44';
          kickBtn.setAttribute('data-opy-ignore', '1');
          kickBtn.textContent = '踢出';
          kickBtn.disabled = !isConnected();
          (function (realSeat) {
            kickBtn.addEventListener('click', function () {
              if (callbacks.playClick) callbacks.playClick();
              sendJson({ type: 'KICK', seat: realSeat });
            });
          })(i);
          row.appendChild(kickBtn);
        }

        dom.seatsList.appendChild(row);
      }
    }

    if (dom.btnReturnLocalTop) {
      dom.btnReturnLocalTop.classList.add('hidden');
    }

    // Room Action Controls
    if (dom.btnAddBot) {
      dom.btnAddBot.classList.toggle('hidden', !(isHost && isWaiting));
      dom.btnAddBot.disabled = !isConnected() || seats.length >= 4;
    }
    if (dom.btnStartGame) {
      dom.btnStartGame.classList.toggle('hidden', !(isHost && isWaiting));
      dom.btnStartGame.disabled = !isConnected() || seats.length < 2;
    }
    if (dom.btnBackToBoard) {
      dom.btnBackToBoard.classList.toggle('hidden', !isPlaying);
    }
    if (dom.btnRematchRoom) {
      dom.btnRematchRoom.classList.toggle('hidden', !(isHost && isFinished));
    }
    if (dom.roomWaitHint) {
      if (isWaiting && !isHost) {
        dom.roomWaitHint.classList.remove('hidden');
        dom.roomWaitHint.textContent =
          seats.length < 2 ? '等待更多玩家加入（至少 2 人）…' : '等待房主点击「开始对局」…';
      } else if (isWaiting && room.waitingGraceMs) {
        dom.roomWaitHint.classList.remove('hidden');
        dom.roomWaitHint.textContent = '断线后保留席位 ' + Math.ceil(room.waitingGraceMs / 1000) + ' 秒，可刷新重连。';
      } else if (isFinished && !isHost) {
        dom.roomWaitHint.classList.remove('hidden');
        dom.roomWaitHint.textContent = '对局已结算，等待房主决定是否回房再来一局…';
      } else {
        dom.roomWaitHint.classList.add('hidden');
      }
    }

    // Room Chat
    var myName = seats[room.me] ? seats[room.me].name : state.nickname;
    renderChatListInto(dom.roomChatMessages, room.chat || [], myName);
  }

  /* =========================================================================
     DOM Caching & Event Wiring
     ========================================================================= */
  function cacheDom() {
    dom.btnOnline = $('btn-online');
    dom.onlineBtnTxt = $('online-btn-txt');
    dom.onlineStatusDot = $('online-status-dot');
    dom.onlineUnreadBadge = $('online-unread-badge');

    dom.onlineMatchBar = $('online-match-bar');
    dom.matchRoomCode = $('online-match-room-code');
    dom.matchConnLabel = $('online-match-conn');
    dom.matchMyStats = $('online-match-my-stats');
    dom.matchRematchBtn = $('btn-online-bar-rematch');
    dom.matchChatBtn = $('btn-online-bar-chat');
    dom.drawerUnreadBadge = $('online-drawer-unread-badge');
    dom.matchLeaveBtn = $('btn-online-bar-leave');

    dom.modal = $('online-modal');
    dom.modalClose = $('online-modal-close');
    dom.modalEyebrow = $('online-modal-eyebrow');
    dom.modalTitle = $('online-modal-title');
    dom.connPill = $('online-conn-pill');
    dom.alertBanner = $('online-alert-banner');
    dom.alertText = $('online-alert-text');
    dom.btnReconnectManual = $('btn-online-reconnect');
    dom.btnRecreate = $('btn-online-recreate');
    dom.joinFeedback = $('join-feedback');
    dom.joinMessage = $('join-message');
    dom.btnJoinRetry = $('btn-join-retry');
    dom.btnFriends = $('btn-lobby-friends');

    dom.lobbyView = $('online-lobby-view');
    dom.nicknameInput = $('online-nickname-input');
    dom.nicknameSub = $('online-nick-sub');
    dom.btnSaveNickname = $('btn-online-save-nick');
    dom.joinCodeInput = $('online-join-code-input');
    dom.btnJoinRoom = $('btn-online-join');
    dom.createSideGroup = $('online-create-side');
    dom.createSpiritsGroup = $('online-create-spirits');
    dom.createCrescendoGroup = $('online-create-crescendo');
    dom.createPulseGroup = $('online-create-pulse');
    dom.createPrivateGroup = $('online-create-private');
    dom.btnCreateRoom = $('btn-online-create');
    dom.btnRefreshRooms = $('btn-online-refresh');
    dom.roomsCountChip = $('online-rooms-count');
    dom.roomsList = $('online-rooms-list');
    dom.btnLobbyResumeLocal = $('btn-lobby-resume-local');
    dom.btnReturnLocalTop = $('btn-online-return-local');
    dom.btnLobbyNewLocal = $('btn-lobby-new-local');
    dom.btnLobbyTutorial = $('btn-lobby-tutorial');

    dom.roomView = $('online-room-view');
    dom.roomCodeBig = $('online-room-code-big');
    dom.roomSpecs = $('online-room-specs');
    dom.btnCopyInvite = $('btn-online-copy-invite');
    dom.copyFallback = $('online-copy-fallback');
    dom.copyFallbackInput = $('online-copy-fallback-input');
    dom.seatsCountChip = $('online-seats-count');
    dom.seatsList = $('online-seats-list');
    dom.btnLeaveRoom = $('btn-online-leave');
    dom.btnAddBot = $('btn-online-add-bot');
    dom.btnStartGame = $('btn-online-start');
    dom.btnBackToBoard = $('btn-online-back-board');
    dom.btnRematchRoom = $('btn-online-rematch');
    dom.roomWaitHint = $('online-room-wait-hint');
    dom.roomChatMessages = $('online-room-chat-messages');
    dom.roomChatInput = $('online-room-chat-input');
    dom.btnRoomChatSend = $('btn-online-room-chat-send');

    dom.chatDrawer = $('online-chat-drawer');
    dom.drawerChatTitle = $('online-chat-drawer-title');
    dom.btnCloseDrawer = $('btn-online-chat-close');
    dom.drawerChatMessages = $('online-drawer-chat-messages');
    dom.drawerChatInput = $('online-drawer-chat-input');
    dom.btnDrawerChatSend = $('btn-online-drawer-chat-send');
  }

  function bindEvents() {
    if (dom.btnOnline) {
      dom.btnOnline.addEventListener('click', openOnlineModal);
    }
    if (dom.btnReconnectManual) {
      dom.btnReconnectManual.addEventListener('click', reconnectManual);
    }
    dom.btnJoinRetry.addEventListener('click', reconnectManual);
    dom.btnRecreate.addEventListener('click', function () {
      if (!state.lostSeat || !state.lostSeat.host || !isConnected()) return;
      state.createDraft = Object.assign({}, state.lostSeat.options);
      renderLobbyView();
      submitCreateRoom();
    });
    dom.btnFriends.addEventListener('click', function () {
      var expanded = dom.lobbyView.classList.toggle('show-create');
      dom.btnFriends.setAttribute('aria-expanded', String(expanded));
      if (expanded && !state.nickname) dom.nicknameInput.focus();
    });
    if (dom.btnSaveNickname) {
      dom.btnSaveNickname.addEventListener('click', submitSaveNickname);
    }
    if (dom.nicknameInput) {
      dom.nicknameInput.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          submitSaveNickname();
        }
      });
      dom.nicknameInput.addEventListener('blur', function () {
        ensureNicknameInputSaved();
      });
    }
    if (dom.btnJoinRoom) {
      dom.btnJoinRoom.addEventListener('click', function () {
        submitJoinRoom(null);
      });
    }
    if (dom.joinCodeInput) {
      dom.joinCodeInput.addEventListener('input', function () {
        dom.joinCodeInput.value = dom.joinCodeInput.value
          .replace(/[^a-zA-Z0-9]/g, '')
          .toUpperCase()
          .slice(0, 4);
      });
      dom.joinCodeInput.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          submitJoinRoom(null);
        }
      });
    }

    if (dom.createSideGroup) {
      dom.createSideGroup.addEventListener('click', function (ev) {
        var btn = ev.target.closest('.online-seg-btn');
        if (!btn) return;
        if (callbacks.playClick) callbacks.playClick();
        var v = btn.getAttribute('data-val');
        state.createDraft.side = ['A', 'B', 'C', 'D'].indexOf(v) !== -1 ? v : 'A';
        renderOnlineUI();
      });
    }
    if (dom.createSpiritsGroup) {
      dom.createSpiritsGroup.addEventListener('click', function (ev) {
        var btn = ev.target.closest('.online-seg-btn');
        if (!btn) return;
        if (callbacks.playClick) callbacks.playClick();
        state.createDraft.spirits = btn.getAttribute('data-val') === 'true';
        renderOnlineUI();
      });
    }
    if (dom.createCrescendoGroup) {
      dom.createCrescendoGroup.addEventListener('click', function (ev) {
        var btn = ev.target.closest('.online-seg-btn');
        if (!btn) return;
        if (callbacks.playClick) callbacks.playClick();
        state.createDraft.crescendo = btn.getAttribute('data-val') === 'true';
        renderOnlineUI();
      });
    }
    if (dom.createPulseGroup) {
      dom.createPulseGroup.addEventListener('click', function (ev) {
        var btn = ev.target.closest('.online-seg-btn');
        if (!btn) return;
        if (callbacks.playClick) callbacks.playClick();
        state.createDraft.pulse = btn.getAttribute('data-val') === 'true';
        renderOnlineUI();
      });
    }
    if (dom.createPrivateGroup) {
      dom.createPrivateGroup.addEventListener('click', function (ev) {
        var btn = ev.target.closest('.online-seg-btn');
        if (!btn) return;
        if (callbacks.playClick) callbacks.playClick();
        state.createDraft.private = btn.getAttribute('data-val') === 'true';
        renderOnlineUI();
      });
    }

    if (dom.btnCreateRoom) {
      dom.btnCreateRoom.addEventListener('click', submitCreateRoom);
    }
    if (dom.btnRefreshRooms) {
      dom.btnRefreshRooms.addEventListener('click', function () {
        if (callbacks.playClick) callbacks.playClick();
        if (state.ws && state.ws.readyState === 1) {
          sendJson({ type: 'LIST' });
        } else {
          connect();
        }
      });
    }

    if (dom.btnLobbyResumeLocal) {
      dom.btnLobbyResumeLocal.addEventListener('click', function () {
        if (callbacks.playClick) callbacks.playClick();
        if (callbacks.onResumeLocalSave) callbacks.onResumeLocalSave();
      });
    }
    if (dom.btnReturnLocalTop) {
      dom.btnReturnLocalTop.addEventListener('click', function () {
        if (callbacks.playClick) callbacks.playClick();
        if (callbacks.onResumeLocalSave) callbacks.onResumeLocalSave();
      });
    }
    if (dom.btnLobbyNewLocal) {
      dom.btnLobbyNewLocal.addEventListener('click', function () {
        if (callbacks.playClick) callbacks.playClick();
        if (callbacks.onStartLocalNew) callbacks.onStartLocalNew();
      });
    }
    if (dom.btnLobbyTutorial) {
      dom.btnLobbyTutorial.addEventListener('click', function () {
        if (callbacks.playClick) callbacks.playClick();
        if (callbacks.onStartLocalTutorial) callbacks.onStartLocalTutorial();
      });
    }

    if (dom.btnCopyInvite) {
      dom.btnCopyInvite.addEventListener('click', copyInviteLink);
    }
    if (dom.copyFallbackInput) {
      dom.copyFallbackInput.addEventListener('click', function () {
        dom.copyFallbackInput.select();
      });
    }

    if (dom.btnAddBot) {
      dom.btnAddBot.addEventListener('click', function () {
        if (callbacks.playClick) callbacks.playClick();
        sendJson({ type: 'ADD_BOT' });
      });
    }
    if (dom.btnStartGame) {
      dom.btnStartGame.addEventListener('click', function () {
        if (callbacks.playClick) callbacks.playClick();
        sendJson({ type: 'START' });
      });
    }
    if (dom.btnBackToBoard) {
      dom.btnBackToBoard.addEventListener('click', function () {
        if (callbacks.playClick) callbacks.playClick();
        if (callbacks.closeModal) callbacks.closeModal('online-modal');
      });
    }
    if (dom.btnRematchRoom) {
      dom.btnRematchRoom.addEventListener('click', function () {
        if (callbacks.playClick) callbacks.playClick();
        sendRematch();
      });
    }
    if (dom.btnLeaveRoom) {
      dom.btnLeaveRoom.addEventListener('click', function () {
        if (callbacks.playClick) callbacks.playClick();
        sendLeave(false);
      });
    }

    if (dom.btnRoomChatSend) {
      dom.btnRoomChatSend.addEventListener('click', function () {
        submitChat(dom.roomChatInput);
      });
    }
    if (dom.roomChatInput) {
      dom.roomChatInput.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          submitChat(dom.roomChatInput);
        }
      });
    }

    if (dom.matchChatBtn) {
      dom.matchChatBtn.addEventListener('click', toggleChatDrawer);
    }
    if (dom.matchLeaveBtn) {
      dom.matchLeaveBtn.addEventListener('click', function () {
        if (callbacks.playClick) callbacks.playClick();
        sendLeave(false);
      });
    }
    if (dom.matchRematchBtn) {
      dom.matchRematchBtn.addEventListener('click', function () {
        if (callbacks.playClick) callbacks.playClick();
        sendRematch();
      });
    }
    if (dom.btnCloseDrawer) {
      dom.btnCloseDrawer.addEventListener('click', function () {
        if (callbacks.playClick) callbacks.playClick();
        closeChatDrawer();
      });
    }
    if (dom.btnDrawerChatSend) {
      dom.btnDrawerChatSend.addEventListener('click', function () {
        submitChat(dom.drawerChatInput);
      });
    }
    if (dom.drawerChatInput) {
      dom.drawerChatInput.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          submitChat(dom.drawerChatInput);
        }
      });
    }

    // Embedded iframe mode: clicking "返回平台" closes the parent arcade modal instead of nesting the hub
    var isEmbedded = false;
    try {
      isEmbedded = root.self !== root.top;
    } catch (_e) {
      isEmbedded = true;
    }
    if (isEmbedded) {
      var backLinks = document.querySelectorAll('a.btn-back, #online-hub-back-link');
      for (var bi = 0; bi < backLinks.length; bi++) {
        backLinks[bi].addEventListener('click', function (ev) {
          ev.preventDefault();
          try {
            root.parent.postMessage({ type: 'opy:close-arcade' }, root.location.origin);
          } catch (_postErr) {}
        });
      }
    }

    root.addEventListener('pagehide', rememberWaitingSeat);
    root.addEventListener('pageshow', function (ev) {
      if (ev.persisted && isConnected()) sendHello();
    });

    // Foreground visibility probe & network restore
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState !== 'visible') return;
      if (state.replaced || state.connState === 'offline_file') return;
      if (!state.ws || state.ws.readyState === 2 || state.ws.readyState === 3) {
        clearReconnectTimer();
        state.attempt = 0;
        connect();
      } else if (state.ws.readyState === 1) {
        sendPing(FOREGROUND_PROBE_MS);
      }
    });

    root.addEventListener('online', function () {
      if (state.replaced || state.connState === 'offline_file') return;
      if (!state.ws || state.ws.readyState === 2 || state.ws.readyState === 3) {
        clearReconnectTimer();
        state.attempt = 0;
        connect();
      } else if (state.ws.readyState === 1) {
        sendPing(FOREGROUND_PROBE_MS);
      }
    });
  }

  function hydratePlatformProfile() {
    if (!root.location || root.location.protocol === 'file:' || typeof root.fetch !== 'function') {
      return;
    }
    root
      .fetch('/harmonies/api/me', { credentials: 'same-origin', cache: 'no-store' })
      .then(function (res) {
        if (!res || !res.ok) return null;
        return res.json();
      })
      .then(function (data) {
        if (!data || !data.authenticated || !data.user || !data.user.nickname) return;
        var nick = sanitizeText(data.user.nickname, 32);
        if (!nick) return;
        state.platformAuth = {
          provider: data.provider || 'openplayyard',
          username: data.user.username || '',
          nickname: nick,
        };
        state.nickname = nick;
        renderOnlineUI();
      })
      .catch(function () {});
  }

  function init(cbs) {
    callbacks = cbs || {};
    state.clientId = getOrCreateClientId();
    state.nickname = loadNickname();
    state.pendingUrlRoom = parseUrlRoomCode();
    try {
      var hint = JSON.parse(root.sessionStorage.getItem(WAITING_KEY));
      if (hint && /^[A-Z]{4}$/.test(hint.code) && hint.options && /^[ABCD]$/.test(hint.options.side)) {
        state.waitingHint = hint;
      }
    } catch (_e) {}

    cacheDom();
    bindEvents();

    if (state.pendingUrlRoom && dom.joinCodeInput) {
      dom.joinCodeInput.value = state.pendingUrlRoom;
    }

    renderOnlineUI();
    hydratePlatformProfile();
    connect();
  }

  root.HarmoniesOnline = {
    init: init,
    escapeHtml: escapeHtml,
    isInRoom: function () {
      return !!state.room;
    },
    isPlayingOrFinished: function () {
      return !!(state.room && (state.room.phase === 'playing' || state.room.phase === 'finished'));
    },
    isHubLocked: function () {
      var isHub = !state.room || state.room.phase === 'waiting';
      var modalOpen = Boolean(dom.modal && !dom.modal.classList.contains('hidden'));
      return isHub && modalOpen;
    },
    canEscapeToLocalMatch: function () {
      var modalOpen = Boolean(dom.modal && !dom.modal.classList.contains('hidden'));
      return (
        modalOpen &&
        !state.room &&
        state.openedFromLocalMatch &&
        Boolean(callbacks.getLocalSaveInfo && callbacks.getLocalSaveInfo())
      );
    },
    isChatDrawerOpen: function () {
      return Boolean(dom.chatDrawer && !dom.chatDrawer.classList.contains('hidden'));
    },
    syncHubBodyClass: syncHubBodyClass,
    getRoom: function () {
      return state.room;
    },
    openOnlineModal: openOnlineModal,
    sendAction: sendAction,
    sendUndo: sendUndo,
    sendRematch: sendRematch,
    sendLeave: sendLeave,
    toggleChatDrawer: toggleChatDrawer,
    closeChatDrawer: closeChatDrawer,
    renderOnlineUI: renderOnlineUI,
  };
})(typeof window !== 'undefined' ? window : globalThis);
