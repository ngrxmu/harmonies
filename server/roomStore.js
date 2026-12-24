'use strict';

var fs = require('fs');
var path = require('path');
var E = require('../public/engine.js');

// One process owns this private directory. Replace the previous file before
// acknowledging a move so even an abrupt process exit leaves a complete turn.
function createRoomStore(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });

  function filename(code) {
    return path.join(dir, 'room-' + code + '.json');
  }

  function remove(code) {
    try {
      fs.unlinkSync(filename(code));
    } catch (err) {
      if (err.code !== 'ENOENT') console.error('[room-store] delete failed', code, err.code);
    }
  }

  function save(room) {
    if (room.phase !== 'playing') return remove(room.code);
    var file = filename(room.code);
    // Never serialize sockets, proxy headers, chat or ephemeral bot control.
    var snapshot = {
      version: 1,
      code: room.code,
      host: room.host,
      private: room.private,
      soloVsBot: room.soloVsBot,
      aiParticipated: Boolean(room.aiParticipated),
      matchStartedAt: Number.isFinite(room.matchStartedAt) ? room.matchStartedAt : null,
      seats: room.seats.map(function (s) {
        return { clientId: s.clientId, name: s.name, bot: s.bot };
      }),
      state: room.state,
      rev: room.rev,
      turnUndoStack: room.turnUndoStack,
      undoRev: room.undoRev,
      lastAction: room.lastAction,
      log: room.log,
      createdAt: room.createdAt,
      lastActivityAt: room.lastActivityAt,
      reclaimAt: room.reclaimAt || null,
    };
    try {
      fs.writeFileSync(file + '.tmp', JSON.stringify(snapshot), { mode: 0o600 });
      fs.renameSync(file + '.tmp', file);
    } catch (err) {
      console.error('[room-store] save failed', room.code, err.code);
    }
  }

  function restore(accept) {
    fs.readdirSync(dir).forEach(function (name) {
      var match = /^room-([A-HJ-NP-Z]{4})\.json$/.exec(name);
      if (!match) return;
      var code = match[1];
      try {
        var data = JSON.parse(fs.readFileSync(filename(code), 'utf8'));
        if (data.version !== 1 || data.code !== code || data.state.status !== 'active' ||
            !Array.isArray(data.seats) || data.seats.length !== data.state.player_count ||
            data.seats.length < 2 || !Number.isInteger(data.host) || !data.seats[data.host] ||
            data.seats[data.host].bot || typeof data.private !== 'boolean' ||
            typeof data.soloVsBot !== 'boolean' || !Number.isInteger(data.rev) || data.rev < 1 ||
            (data.aiParticipated !== undefined && typeof data.aiParticipated !== 'boolean') ||
            (data.matchStartedAt !== undefined && data.matchStartedAt !== null && !Number.isFinite(data.matchStartedAt)) ||
            !Number.isFinite(data.lastActivityAt) || !Number.isFinite(data.createdAt) ||
            (data.reclaimAt !== null && !Number.isFinite(data.reclaimAt)) ||
            !Array.isArray(data.log) || !Array.isArray(data.turnUndoStack)) {
          throw new Error('Invalid room');
        }
        E.validateState(data.state);
        data.turnUndoStack.forEach(function (entry) {
          E.validateState(entry.state);
          if (entry.state.seed !== data.state.seed || entry.state.active_seat !== data.state.active_seat ||
              entry.state.completed_turns !== data.state.completed_turns || !Array.isArray(entry.log)) {
            throw new Error('Mismatched undo history');
          }
        });
        accept(data);
      } catch (_err) {
        // An incompatible or damaged file must not prevent other rooms loading.
        console.error('[room-store] skipped invalid snapshot', code);
      }
    });
  }

  return { save: save, remove: remove, restore: restore };
}

module.exports = { createRoomStore: createRoomStore };
