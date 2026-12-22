/* Pure-JS deterministic Harmonies (自然和弦) rules engine.
 * Faithful port of src/agentbga/harmonies.py (libellud-2024-base-1.0).
 * Works directly via <script src="engine.js"> and in Node.js (CommonJS).
 */
(function (root) {
  'use strict';

  var CARDS_SOURCE =
    root.HARMONIES_CARDS ||
    (typeof require === 'function' ? require('./cards.js').CARDS : null);
  if (!CARDS_SOURCE) {
    throw new Error('HarmoniesEngine requires cards.js to be loaded first.');
  }

  var RULES_VERSION = 'libellud-2024-base-1.0';
  var SCHEMA_VERSION = 'agentbga.harmonies.state.v1';

  var TOKEN_COUNTS = {
    blue: 23,
    gray: 23,
    brown: 21,
    green: 19,
    yellow: 19,
    red: 15,
  };

  var COLORS = ['blue', 'gray', 'brown', 'green', 'yellow', 'red'];

  var COLOR_META = {
    blue: {
      id: 'blue',
      name: '水域',
      short: '水',
      stackTip: '仅可放空格（A面连成河流，B面分割岛屿）',
    },
    gray: {
      id: 'gray',
      name: '山脉',
      short: '山',
      stackTip: '可放空格或1–2层山脉上（最高3层，需与山相邻才计分）',
    },
    brown: {
      id: 'brown',
      name: '树干',
      short: '干',
      stackTip: '可放空格或1层树干上（最高2层，裸树干本身0分）',
    },
    green: {
      id: 'green',
      name: '树冠',
      short: '树',
      stackTip: '可放空格或1–2层树干上，形成1/2/3层树木（1/3/7分）',
    },
    yellow: {
      id: 'yellow',
      name: '田野',
      short: '田',
      stackTip: '仅可放空格（至少2格相连为一组，每组5分）',
    },
    red: {
      id: 'red',
      name: '建筑',
      short: '建',
      stackTip: '可放空格或单层灰/棕/红上成2层建筑（邻接≥3种颜色得5分）',
    },
  };

  var SPIRIT_RULES_ZH = {
    h33: '每组田野：3 格及以上 10 分，1–2 格 2 分。',
    h34: '每组田野 5 分，单格也算。',
    h35: '每棵高度 2 或 3 的树木加 4 分。',
    h36: '每棵高度 1–2 的树木加 3 分，高度 3 加 1 分。',
    h37: '每组相连的两层建筑加 4 分，单栋也算。',
    h38: '每组至少两栋的相连建筑加 6 分（勘误后数值）。',
    h39: '每座高度 2 或 3 的山加 4 分，孤山也算。',
    h40: '每座高度 1–2 的山加 3 分，高度 3 加 1 分，孤山也算。',
    h41: '每组至少 2 格的水域加 7 分。',
    h42: '每枚水域加 2 分。',
  };

  var SPIRIT_GROUP_IDS = { h33: true, h34: true, h37: true, h38: true, h41: true };

  // Flat-top axial hex grid: 5 columns with heights 5, 4, 5, 4, 5 = 23 cells.
  var CELLS = [];
  var CELL_INDEX = Object.create(null);
  (function buildGrid() {
    var idx = 0;
    for (var q = 0; q < 5; q++) {
      var colLen = 5 - (q % 2);
      var qHalf = Math.floor(q / 2);
      for (var row = 0; row < colLen; row++) {
        var r = row - qHalf;
        CELLS.push({ id: idx, q: q, r: r, col: q, row: row });
        CELL_INDEX[q + ',' + r] = idx;
        idx++;
      }
    }
  })();

  var AXIAL_DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, -1],
    [-1, 1],
  ];

  var NEIGHBORS = CELLS.map(function (cell) {
    var list = [];
    for (var i = 0; i < AXIAL_DIRS.length; i++) {
      var key = cell.q + AXIAL_DIRS[i][0] + ',' + (cell.r + AXIAL_DIRS[i][1]);
      if (Object.prototype.hasOwnProperty.call(CELL_INDEX, key)) {
        list.push(CELL_INDEX[key]);
      }
    }
    list.sort(function (a, b) {
      return a - b;
    });
    return list;
  });

  function RuleError(message) {
    this.name = 'RuleError';
    this.message = message;
    this.stack = new Error(message).stack;
  }
  RuleError.prototype = Object.create(Error.prototype);
  RuleError.prototype.constructor = RuleError;

  function isStrictInt(v) {
    return typeof v === 'number' && Number.isInteger(v);
  }

  function createRng(seed) {
    var a = seed >>> 0;
    return function nextFloat() {
      a = (a + 0x6d2b79f5) >>> 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffleInPlace(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function cloneState(state) {
    return JSON.parse(JSON.stringify(state));
  }

  function canStack(stack, color, cube) {
    if (cube !== null && cube !== undefined) return false;
    if (COLORS.indexOf(color) === -1) return false;
    var len = stack.length;
    if (len === 0) return true;
    if (color === 'gray') {
      return (
        (len === 1 && stack[0] === 'gray') ||
        (len === 2 && stack[0] === 'gray' && stack[1] === 'gray')
      );
    }
    if (color === 'brown') {
      return len === 1 && stack[0] === 'brown';
    }
    if (color === 'green') {
      return (
        (len === 1 && stack[0] === 'brown') ||
        (len === 2 && stack[0] === 'brown' && stack[1] === 'brown')
      );
    }
    if (color === 'red') {
      return (
        len === 1 &&
        (stack[0] === 'gray' || stack[0] === 'brown' || stack[0] === 'red')
      );
    }
    return false;
  }

  function rotateAxial(q, r, rotation) {
    var cq = q;
    var cr = r;
    for (var i = 0; i < rotation; i++) {
      var nq = -cr;
      var nr = cq + cr;
      cq = nq;
      cr = nr;
    }
    return [cq, cr];
  }

  var _patternCache = Object.create(null);

  function clearPatternCache() {
    _patternCache = Object.create(null);
  }

  function patternPlacements(cardId, cardOverride) {
    if (!cardOverride && _patternCache[cardId]) {
      return _patternCache[cardId];
    }
    var card = cardOverride || CARDS_SOURCE[cardId];
    var pattern = card.pattern;
    var targetIdx = -1;
    for (var i = 0; i < pattern.length; i++) {
      if (pattern[i].animal) {
        targetIdx = i;
        break;
      }
    }
    var seen = Object.create(null);
    var found = [];

    for (var rot = 0; rot < 6; rot++) {
      var offsets = [];
      for (var s = 0; s < pattern.length; s++) {
        offsets.push(rotateAxial(pattern[s].q, pattern[s].r, rot));
      }
      for (var ci = 0; ci < CELLS.length; ci++) {
        var oq = CELLS[ci].q;
        var or = CELLS[ci].r;
        var cells = [];
        var ok = true;
        for (var k = 0; k < offsets.length; k++) {
          var key = oq + offsets[k][0] + ',' + (or + offsets[k][1]);
          if (!Object.prototype.hasOwnProperty.call(CELL_INDEX, key)) {
            ok = false;
            break;
          }
          cells.push(CELL_INDEX[key]);
        }
        if (ok) {
          var targetCell = cells[targetIdx];
          var dedupKey = targetCell + '|' + cells.join(',');
          if (!seen[dedupKey]) {
            seen[dedupKey] = true;
            found.push({ target: targetCell, cells: cells });
          }
        }
      }
    }

    found.sort(function (a, b) {
      if (a.target !== b.target) return a.target - b.target;
      var len = Math.min(a.cells.length, b.cells.length);
      for (var m = 0; m < len; m++) {
        if (a.cells[m] !== b.cells[m]) return a.cells[m] - b.cells[m];
      }
      return a.cells.length - b.cells.length;
    });

    if (!cardOverride) {
      _patternCache[cardId] = found;
    }
    return found;
  }

  function matchesStack(stack, required) {
    if (required.length === 2 && required[0] === 'base' && required[1] === 'red') {
      return (
        stack.length === 2 &&
        stack[1] === 'red' &&
        (stack[0] === 'red' || stack[0] === 'brown' || stack[0] === 'gray')
      );
    }
    if (stack.length !== required.length) return false;
    for (var i = 0; i < required.length; i++) {
      if (stack[i] !== required[i]) return false;
    }
    return true;
  }

  function matchingHabitatPlacements(player, cardId, cardOverride) {
    var card = cardOverride || CARDS_SOURCE[cardId];
    var pattern = card.pattern;
    var placements = patternPlacements(cardId, cardOverride);
    var out = [];
    for (var i = 0; i < placements.length; i++) {
      var p = placements[i];
      if (player.cubes[p.target] !== null) continue;
      var matchAll = true;
      for (var k = 0; k < pattern.length; k++) {
        if (!matchesStack(player.board[p.cells[k]], pattern[k].stack)) {
          matchAll = false;
          break;
        }
      }
      if (matchAll) {
        out.push(p);
      }
    }
    return out;
  }

  function animalTargets(player, cardId, cardOverride) {
    var matches = matchingHabitatPlacements(player, cardId, cardOverride);
    var seen = Object.create(null);
    var targets = [];
    for (var i = 0; i < matches.length; i++) {
      var t = matches[i].target;
      if (!seen[t]) {
        seen[t] = true;
        targets.push(t);
      }
    }
    targets.sort(function (a, b) {
      return a - b;
    });
    return targets;
  }

  function incompleteCount(player) {
    var count = 0;
    for (var i = 0; i < player.cards.length; i++) {
      var c = player.cards[i];
      if (c.placed < CARDS_SOURCE[c.id].points.length) {
        count++;
      }
    }
    return count;
  }

  function connectedGroups(cellList) {
    var remaining = Object.create(null);
    for (var i = 0; i < cellList.length; i++) {
      remaining[cellList[i]] = true;
    }
    var groups = [];
    for (var c = 0; c < CELLS.length; c++) {
      if (!remaining[c]) continue;
      delete remaining[c];
      var group = [c];
      var queue = [c];
      while (queue.length > 0) {
        var cur = queue.pop();
        var nbs = NEIGHBORS[cur];
        for (var j = 0; j < nbs.length; j++) {
          var nb = nbs[j];
          if (remaining[nb]) {
            delete remaining[nb];
            group.push(nb);
            queue.push(nb);
          }
        }
      }
      groups.push(group);
    }
    return groups;
  }

  function shortestDistances(start, adjacency) {
    var dist = Object.create(null);
    dist[start] = 0;
    var queue = [start];
    var head = 0;
    while (head < queue.length) {
      var node = queue[head++];
      var nbs = adjacency[node] || [];
      for (var i = 0; i < nbs.length; i++) {
        var nb = nbs[i];
        if (dist[nb] === undefined) {
          dist[nb] = dist[node] + 1;
          queue.push(nb);
        }
      }
    }
    return dist;
  }

  function spiritScore(cardId, board, features) {
    var trees = features.green;
    var mountains = features.gray;
    var groups, i, sum;
    if (cardId === 'h33') {
      groups = connectedGroups(features.yellow);
      sum = 0;
      for (i = 0; i < groups.length; i++) {
        sum += groups[i].length >= 3 ? 10 : 2;
      }
      return sum;
    }
    if (cardId === 'h34') {
      return 5 * connectedGroups(features.yellow).length;
    }
    if (cardId === 'h35' || cardId === 'h39') {
      var list1 = cardId === 'h35' ? trees : mountains;
      sum = 0;
      for (i = 0; i < list1.length; i++) {
        if (board[list1[i]].length >= 2) sum += 4;
      }
      return sum;
    }
    if (cardId === 'h36' || cardId === 'h40') {
      var list2 = cardId === 'h36' ? trees : mountains;
      sum = 0;
      for (i = 0; i < list2.length; i++) {
        sum += board[list2[i]].length <= 2 ? 3 : 1;
      }
      return sum;
    }
    if (cardId === 'h37') {
      return 4 * connectedGroups(features.building).length;
    }
    if (cardId === 'h38') {
      groups = connectedGroups(features.building);
      sum = 0;
      for (i = 0; i < groups.length; i++) {
        if (groups[i].length >= 2) sum += 6;
      }
      return sum;
    }
    if (cardId === 'h41') {
      groups = connectedGroups(features.blue);
      sum = 0;
      for (i = 0; i < groups.length; i++) {
        if (groups[i].length >= 2) sum += 7;
      }
      return sum;
    }
    if (cardId === 'h42') {
      return 2 * features.blue.length;
    }
    return 0;
  }

  var HEIGHT_SCORE = [0, 1, 3, 7];
  var RIVER_SCORE = [0, 0, 2, 5, 8, 11, 15];

  function scoreBreakdown(player, boardSide) {
    var board = player.board;
    var features = {
      blue: [],
      gray: [],
      brown: [],
      green: [],
      yellow: [],
      red: [],
      building: [],
    };
    var featureSets = {
      blue: Object.create(null),
      gray: Object.create(null),
    };

    var i, j, stack, top;
    for (i = 0; i < CELLS.length; i++) {
      stack = board[i];
      if (stack.length > 0) {
        top = stack[stack.length - 1];
        features[top].push(i);
        if (top === 'blue') featureSets.blue[i] = true;
        if (top === 'gray') featureSets.gray[i] = true;
        if (top === 'red' && stack.length === 2) {
          features.building.push(i);
        }
      }
    }

    // Trees
    var treesScore = 0;
    for (i = 0; i < features.green.length; i++) {
      treesScore += HEIGHT_SCORE[board[features.green[i]].length];
    }

    // Mountains (must be adjacent to at least one other mountain)
    var mountainsScore = 0;
    for (i = 0; i < features.gray.length; i++) {
      var mCell = features.gray[i];
      var mNbs = NEIGHBORS[mCell];
      var hasAdjMountain = false;
      for (j = 0; j < mNbs.length; j++) {
        if (featureSets.gray[mNbs[j]]) {
          hasAdjMountain = true;
          break;
        }
      }
      if (hasAdjMountain) {
        mountainsScore += HEIGHT_SCORE[board[mCell].length];
      }
    }

    // Fields (each connected yellow group of size >= 2 scores 5)
    var yellowGroups = connectedGroups(features.yellow);
    var fieldsScore = 0;
    for (i = 0; i < yellowGroups.length; i++) {
      if (yellowGroups[i].length >= 2) fieldsScore += 5;
    }

    // Buildings (2-high red adjacent to >= 3 distinct top colors scores 5)
    var buildingsScore = 0;
    for (i = 0; i < features.building.length; i++) {
      var bCell = features.building[i];
      var bNbs = NEIGHBORS[bCell];
      var distinct = Object.create(null);
      var distinctCount = 0;
      for (j = 0; j < bNbs.length; j++) {
        var nbStack = board[bNbs[j]];
        if (nbStack.length > 0) {
          var nbTop = nbStack[nbStack.length - 1];
          if (!distinct[nbTop]) {
            distinct[nbTop] = true;
            distinctCount++;
          }
        }
      }
      if (distinctCount >= 3) buildingsScore += 5;
    }

    // Water (Side A: longest shortest path in water; Side B: 5 per connected non-water region)
    var waterScore = 0;
    if (boardSide === 'A') {
      var water = features.blue;
      var adj = Object.create(null);
      for (i = 0; i < water.length; i++) {
        var w = water[i];
        var wNbs = NEIGHBORS[w];
        var wAdj = [];
        for (j = 0; j < wNbs.length; j++) {
          if (featureSets.blue[wNbs[j]]) wAdj.push(wNbs[j]);
        }
        adj[w] = wAdj;
      }
      var riverLength = 0;
      for (i = 0; i < water.length; i++) {
        var dists = shortestDistances(water[i], adj);
        var keys = Object.keys(dists);
        for (j = 0; j < keys.length; j++) {
          var cand = dists[keys[j]] + 1;
          if (cand > riverLength) riverLength = cand;
        }
      }
      waterScore =
        RIVER_SCORE[Math.min(6, riverLength)] +
        4 * Math.max(0, riverLength - 6);
    } else {
      var nonWater = [];
      for (i = 0; i < CELLS.length; i++) {
        if (!featureSets.blue[i]) nonWater.push(i);
      }
      waterScore = 5 * connectedGroups(nonWater).length;
    }

    // Animals and Spirits
    var animalsScore = 0;
    var spiritsScore = 0;
    for (i = 0; i < player.cards.length; i++) {
      var cardState = player.cards[i];
      if (cardState.placed > 0) {
        var def = CARDS_SOURCE[cardState.id];
        if (def.spirit) {
          spiritsScore += spiritScore(cardState.id, board, features);
        } else {
          animalsScore += def.points[cardState.placed - 1];
        }
      }
    }

    var total =
      treesScore +
      mountainsScore +
      fieldsScore +
      buildingsScore +
      waterScore +
      animalsScore +
      spiritsScore;

    return {
      trees: treesScore,
      mountains: mountainsScore,
      fields: fieldsScore,
      buildings: buildingsScore,
      water: waterScore,
      animals: animalsScore,
      spirits: spiritsScore,
      total: total,
    };
  }

  function updateScores(state) {
    for (var i = 0; i < state.players.length; i++) {
      state.players[i].score = scoreBreakdown(
        state.players[i],
        state.board_side
      ).total;
    }
  }

  function countAnimalCubes(player) {
    var count = 0;
    for (var i = 0; i < player.cubes.length; i++) {
      var c = player.cubes[i];
      if (c !== null && !CARDS_SOURCE[c].spirit) {
        count++;
      }
    }
    return count;
  }

  function rankings(state) {
    var rows = state.players.map(function (p) {
      return {
        seat: p.seat,
        score: p.score,
        animal_cubes: countAnimalCubes(p),
        score_breakdown: scoreBreakdown(p, state.board_side),
        rank: 1,
      };
    });
    rows.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      if (b.animal_cubes !== a.animal_cubes)
        return b.animal_cubes - a.animal_cubes;
      return a.seat - b.seat;
    });
    for (var i = 0; i < rows.length; i++) {
      if (
        i > 0 &&
        rows[i].score === rows[i - 1].score &&
        rows[i].animal_cubes === rows[i - 1].animal_cubes
      ) {
        rows[i].rank = rows[i - 1].rank;
      } else {
        rows[i].rank = i + 1;
      }
    }
    return rows;
  }

  var SOLO_THRESHOLDS = [40, 70, 90, 110, 130, 140, 150, 160];

  function soloSunsDetail(state) {
    if (state.player_count !== 1) return null;
    var player = state.players[0];
    var scoreSuns = 0;
    var nextThreshold = null;
    for (var i = 0; i < SOLO_THRESHOLDS.length; i++) {
      if (player.score >= SOLO_THRESHOLDS[i]) {
        scoreSuns++;
      } else if (nextThreshold === null) {
        nextThreshold = SOLO_THRESHOLDS[i];
      }
    }
    var mapBonus = state.board_side === 'A' ? 1 : 0;
    var spiritId = null;
    for (var j = 0; j < player.cards.length; j++) {
      if (CARDS_SOURCE[player.cards[j].id].spirit) {
        spiritId = player.cards[j].id;
        break;
      }
    }
    var spiritBonus = !state.nature_spirits
      ? 2
      : SPIRIT_GROUP_IDS[spiritId]
      ? 1
      : 0;
    return {
      total: scoreSuns + mapBonus + spiritBonus,
      scoreSuns: scoreSuns,
      mapBonus: mapBonus,
      spiritBonus: spiritBonus,
      nextThreshold: nextThreshold,
      thresholds: SOLO_THRESHOLDS.slice(),
    };
  }

  function soloSuns(state) {
    var detail = soloSunsDetail(state);
    return detail ? detail.total : null;
  }

  function checkSeat(state, seat) {
    if (!isStrictInt(seat) || seat < 0 || seat >= state.player_count) {
      throw new RuleError('seat is out of range');
    }
  }

  function legalActions(state, seat) {
    checkSeat(state, seat);
    if (state.status !== 'active' || seat !== state.active_seat) {
      return [];
    }
    var player = state.players[seat];
    var actions = [];
    var i, j;

    if (player.spirit_choices.length > 0) {
      for (i = 0; i < player.spirit_choices.length; i++) {
        actions.push({
          type: 'choose_spirit',
          card_id: player.spirit_choices[i],
        });
      }
      return actions;
    }

    if (state.taken_group === null) {
      for (i = 0; i < state.token_groups.length; i++) {
        if (state.token_groups[i].length > 0) {
          actions.push({ type: 'take_tokens', group: i });
        }
      }
    }

    for (i = 0; i < COLORS.length; i++) {
      var color = COLORS[i];
      if (state.pending_tokens.indexOf(color) !== -1) {
        for (j = 0; j < player.board.length; j++) {
          if (canStack(player.board[j], color, player.cubes[j])) {
            actions.push({ type: 'place_token', color: color, cell: j });
          }
        }
      }
    }

    if (!state.took_card && incompleteCount(player) < 4) {
      for (i = 0; i < state.market.length; i++) {
        actions.push({ type: 'take_animal', card_id: state.market[i] });
      }
    }

    for (i = 0; i < player.cards.length; i++) {
      var cardState = player.cards[i];
      if (cardState.placed < CARDS_SOURCE[cardState.id].points.length) {
        var targets = animalTargets(player, cardState.id);
        for (j = 0; j < targets.length; j++) {
          actions.push({
            type: 'place_animal',
            card_id: cardState.id,
            cell: targets[j],
          });
        }
      }
    }

    if (state.taken_group !== null && state.pending_tokens.length === 0) {
      actions.push({ type: 'end_turn' });
      if (
        state.player_count === 1 &&
        !state.took_card &&
        state.deck.length > 0
      ) {
        for (i = 0; i < state.market.length; i++) {
          actions.push({
            type: 'end_turn',
            discard_card: state.market[i],
          });
        }
      }
    }

    return actions;
  }

  function actionMatches(candidate, provided) {
    if (!provided || typeof provided !== 'object' || Array.isArray(provided)) {
      return false;
    }
    var cKeys = Object.keys(candidate);
    var pKeys = Object.keys(provided);
    if (cKeys.length !== pKeys.length) return false;
    for (var i = 0; i < cKeys.length; i++) {
      var k = cKeys[i];
      if (!Object.prototype.hasOwnProperty.call(provided, k)) return false;
      if (candidate[k] !== provided[k]) return false;
    }
    return true;
  }

  function newGame(players, seed, config) {
    var cfg = config === undefined || config === null ? {} : config;
    if (!isStrictInt(players) || players < 1 || players > 4) {
      throw new RuleError('Harmonies requires 1 to 4 players');
    }
    if (typeof cfg !== 'object' || Array.isArray(cfg)) {
      throw new RuleError('supported setup options: board_side, nature_spirits');
    }
    var cfgKeys = Object.keys(cfg);
    for (var i = 0; i < cfgKeys.length; i++) {
      if (cfgKeys[i] !== 'board_side' && cfgKeys[i] !== 'nature_spirits') {
        throw new RuleError('supported setup options: board_side, nature_spirits');
      }
    }
    var side = cfg.board_side === undefined ? 'A' : cfg.board_side;
    var spirits = cfg.nature_spirits === undefined ? false : cfg.nature_spirits;
    if (
      (side !== 'A' && side !== 'B') ||
      typeof spirits !== 'boolean' ||
      !isStrictInt(seed)
    ) {
      throw new RuleError(
        'board_side must be A/B, nature_spirits a boolean, seed an integer'
      );
    }

    var rng = createRng(seed);
    var bag = [];
    for (var ci = 0; ci < COLORS.length; ci++) {
      var color = COLORS[ci];
      for (var n = 0; n < TOKEN_COUNTS[color]; n++) {
        bag.push(color);
      }
    }
    var allCardIds = Object.keys(CARDS_SOURCE).sort();
    var deck = [];
    var spiritDeck = [];
    for (var k = 0; k < allCardIds.length; k++) {
      var id = allCardIds[k];
      if (CARDS_SOURCE[id].spirit) {
        spiritDeck.push(id);
      } else {
        deck.push(id);
      }
    }

    shuffleInPlace(bag, rng);
    shuffleInPlace(deck, rng);
    shuffleInPlace(spiritDeck, rng);

    var size = players === 1 ? 3 : 5;
    var tokenGroups = [];
    for (var g = 0; g < size; g++) {
      tokenGroups.push([bag.pop(), bag.pop(), bag.pop()]);
    }
    var market = [];
    for (var m = 0; m < size; m++) {
      market.push(deck.pop());
    }

    var playerObjs = [];
    for (var seat = 0; seat < players; seat++) {
      var board = [];
      var cubes = [];
      for (var cIdx = 0; cIdx < CELLS.length; cIdx++) {
        board.push([]);
        cubes.push(null);
      }
      playerObjs.push({
        seat: seat,
        board: board,
        cubes: cubes,
        cards: [],
        spirit_choices: spirits ? [spiritDeck.pop(), spiritDeck.pop()] : [],
        turns: 0,
        score: 0,
      });
    }

    var state = {
      schema_version: SCHEMA_VERSION,
      rules_version: RULES_VERSION,
      seed: seed,
      player_count: players,
      board_side: side,
      nature_spirits: spirits,
      status: 'active',
      phase: 'turn',
      active_seat: 0,
      round: 1,
      turn_count: 0,
      completed_turns: 0,
      final_round: null,
      end_reason: null,
      bag: bag,
      discarded_tokens: [],
      deck: deck,
      spirit_deck: spiritDeck,
      discarded_cards: [],
      token_groups: tokenGroups,
      market: market,
      pending_tokens: [],
      taken_group: null,
      took_card: false,
      players: playerObjs,
    };

    updateScores(state);
    validateState(state);
    return state;
  }

  function endTurnInternal(state, action, events) {
    var player = state.players[state.active_seat];
    player.turns += 1;
    state.completed_turns += 1;

    var emptyCount = 0;
    for (var i = 0; i < player.board.length; i++) {
      if (player.board[i].length === 0) emptyCount++;
    }
    if (emptyCount <= 2 && state.final_round === null) {
      state.final_round = state.round;
      state.end_reason = 'board_full';
    }

    if (state.player_count === 1) {
      for (var g = 0; g < state.token_groups.length; g++) {
        var grp = state.token_groups[g];
        for (var t = 0; t < grp.length; t++) {
          state.discarded_tokens.push(grp[t]);
        }
        state.token_groups[g] = [];
      }
    }

    for (var r = 0; r < state.token_groups.length; r++) {
      var group = state.token_groups[r];
      while (group.length < 3) {
        if (state.bag.length === 0) {
          if (state.final_round === null) {
            state.final_round = state.round;
            state.end_reason = 'bag_empty';
          }
          break;
        }
        group.push(state.bag.pop());
      }
    }

    if (Object.prototype.hasOwnProperty.call(action, 'discard_card')) {
      var dIdx = state.market.indexOf(action.discard_card);
      state.market.splice(dIdx, 1);
      state.discarded_cards.push(action.discard_card);
    }

    var marketSize = state.player_count === 1 ? 3 : 5;
    while (state.market.length < marketSize && state.deck.length > 0) {
      state.market.push(state.deck.pop());
    }

    events.push({
      type: 'harmonies_turn_ended',
      seat: player.seat,
      round: state.round,
      score_breakdown: scoreBreakdown(player, state.board_side),
    });

    state.taken_group = null;
    state.took_card = false;

    if (state.active_seat === state.player_count - 1) {
      if (state.final_round !== null) {
        state.status = 'finished';
        state.phase = 'finished';
        events.push({
          type: 'match_finished',
          rankings: rankings(state),
          reason: state.end_reason,
        });
        return;
      }
      state.round += 1;
    }
    state.active_seat = (state.active_seat + 1) % state.player_count;
  }

  function applyAction(state, seat, action) {
    var legal = legalActions(state, seat);
    var canonical = null;
    for (var i = 0; i < legal.length; i++) {
      if (actionMatches(legal[i], action)) {
        canonical = legal[i];
        break;
      }
    }
    if (!canonical) {
      throw new RuleError(
        'Illegal action for seat ' + seat + ': ' + JSON.stringify(action)
      );
    }

    var result = cloneState(state);
    var player = result.players[seat];
    var events = [{ type: 'action_accepted', seat: seat, action: canonical }];
    var kind = canonical.type;

    if (kind === 'choose_spirit') {
      var spiritKey = canonical.card_id;
      player.cards.push({ id: spiritKey, placed: 0 });
      for (var s = 0; s < player.spirit_choices.length; s++) {
        if (player.spirit_choices[s] !== spiritKey) {
          result.discarded_cards.push(player.spirit_choices[s]);
        }
      }
      player.spirit_choices = [];
    } else if (kind === 'take_tokens') {
      var groupIdx = canonical.group;
      result.pending_tokens = result.token_groups[groupIdx];
      result.token_groups[groupIdx] = [];
      result.taken_group = groupIdx;
    } else if (kind === 'place_token') {
      var pIdx = result.pending_tokens.indexOf(canonical.color);
      result.pending_tokens.splice(pIdx, 1);
      player.board[canonical.cell].push(canonical.color);
    } else if (kind === 'take_animal') {
      var mIdx = result.market.indexOf(canonical.card_id);
      result.market.splice(mIdx, 1);
      player.cards.push({ id: canonical.card_id, placed: 0 });
      result.took_card = true;
    } else if (kind === 'place_animal') {
      var cardId = canonical.card_id;
      player.cubes[canonical.cell] = cardId;
      for (var c = 0; c < player.cards.length; c++) {
        if (player.cards[c].id === cardId) {
          player.cards[c].placed += 1;
          break;
        }
      }
    }

    updateScores(result);
    result.turn_count += 1;

    if (kind === 'end_turn') {
      endTurnInternal(result, canonical, events);
    } else {
      var ev = { type: 'harmonies_' + kind, seat: seat };
      var cKeys = Object.keys(canonical);
      for (var k = 0; k < cKeys.length; k++) {
        if (cKeys[k] !== 'type') ev[cKeys[k]] = canonical[cKeys[k]];
      }
      events.push(ev);
    }

    validateState(result);
    return { state: result, events: events };
  }

  function validateState(state) {
    if (
      state.schema_version !== SCHEMA_VERSION ||
      state.rules_version !== RULES_VERSION
    ) {
      throw new Error('invalid Harmonies version');
    }
    var count = state.player_count;
    if (!isStrictInt(count) || count < 1 || count > 4 || state.players.length !== count) {
      throw new Error('invalid player count');
    }
    if (
      (state.board_side !== 'A' && state.board_side !== 'B') ||
      typeof state.nature_spirits !== 'boolean'
    ) {
      throw new Error('invalid setup options');
    }
    if (
      (state.status !== 'active' && state.status !== 'finished') ||
      state.phase !== (state.status === 'active' ? 'turn' : 'finished')
    ) {
      throw new Error('invalid phase');
    }
    if (!isStrictInt(state.active_seat) || state.active_seat < 0 || state.active_seat >= count) {
      throw new Error('invalid active seat');
    }
    if (
      !isStrictInt(state.turn_count) ||
      state.turn_count < 0 ||
      !isStrictInt(state.completed_turns) ||
      state.completed_turns < 0
    ) {
      throw new Error('invalid counters');
    }

    var size = count === 1 ? 3 : 5;
    if (state.token_groups.length !== size) {
      throw new Error('invalid token market');
    }
    for (var g = 0; g < size; g++) {
      if (state.token_groups[g].length > 3) {
        throw new Error('invalid token market');
      }
    }
    if (state.market.length > size || state.pending_tokens.length > 3) {
      throw new Error('invalid market or pending tokens');
    }

    var taken = state.taken_group;
    if (taken === null) {
      if (state.pending_tokens.length > 0) {
        throw new Error('pending tokens require a taken group');
      }
    } else if (
      !isStrictInt(taken) ||
      taken < 0 ||
      taken >= size ||
      state.token_groups[taken].length > 0
    ) {
      throw new Error('invalid taken group');
    }

    var tokenCounter = { blue: 0, gray: 0, brown: 0, green: 0, yellow: 0, red: 0 };
    function countTokens(arr) {
      for (var i = 0; i < arr.length; i++) {
        var col = arr[i];
        if (!Object.prototype.hasOwnProperty.call(tokenCounter, col)) {
          throw new Error('unknown token color: ' + col);
        }
        tokenCounter[col]++;
      }
    }

    countTokens(state.bag);
    countTokens(state.discarded_tokens);
    countTokens(state.pending_tokens);
    for (g = 0; g < state.token_groups.length; g++) {
      countTokens(state.token_groups[g]);
    }

    var cardCounter = Object.create(null);
    function countCards(arr) {
      for (var i = 0; i < arr.length; i++) {
        var cid = arr[i];
        if (!CARDS_SOURCE[cid]) throw new Error('unknown card: ' + cid);
        cardCounter[cid] = (cardCounter[cid] || 0) + 1;
      }
    }

    countCards(state.deck);
    countCards(state.market);
    countCards(state.spirit_deck);
    countCards(state.discarded_cards);

    var totalTurns = 0;
    var turnsSet = Object.create(null);

    for (var seat = 0; seat < count; seat++) {
      var player = state.players[seat];
      if (
        player.seat !== seat ||
        player.board.length !== CELLS.length ||
        player.cubes.length !== CELLS.length
      ) {
        throw new Error('invalid personal board');
      }
      var owned = Object.create(null);
      for (var c = 0; c < player.cards.length; c++) {
        var cid = player.cards[c].id;
        if (!CARDS_SOURCE[cid]) throw new Error('invalid animal cards');
        owned[cid] = true;
      }
      if (incompleteCount(player) > 4) {
        throw new Error('invalid animal cards');
      }

      var cubeCounts = Object.create(null);
      for (var cellIdx = 0; cellIdx < CELLS.length; cellIdx++) {
        var stack = player.board[cellIdx];
        var cube = player.cubes[cellIdx];
        for (var h = 0; h < stack.length; h++) {
          if (!canStack(stack.slice(0, h), stack[h], null)) {
            throw new Error('invalid token stack');
          }
        }
        if (cube !== null) {
          if (stack.length === 0 || !owned[cube]) {
            throw new Error('invalid animal cube');
          }
          cubeCounts[cube] = (cubeCounts[cube] || 0) + 1;
        }
        countTokens(stack);
      }

      for (c = 0; c < player.cards.length; c++) {
        var cardEntry = player.cards[c];
        var def = CARDS_SOURCE[cardEntry.id];
        if (
          !isStrictInt(cardEntry.placed) ||
          cardEntry.placed < 0 ||
          cardEntry.placed > def.points.length ||
          (cubeCounts[cardEntry.id] || 0) !== cardEntry.placed
        ) {
          throw new Error('animal cube conservation failed');
        }
        var targetReq = null;
        for (var p = 0; p < def.pattern.length; p++) {
          if (def.pattern[p].animal) {
            targetReq = def.pattern[p].stack;
            break;
          }
        }
        for (cellIdx = 0; cellIdx < CELLS.length; cellIdx++) {
          if (
            player.cubes[cellIdx] === cardEntry.id &&
            !matchesStack(player.board[cellIdx], targetReq)
          ) {
            throw new Error('animal target stack changed');
          }
        }
        countCards([cardEntry.id]);
      }

      countCards(player.spirit_choices);

      if (player.score !== scoreBreakdown(player, state.board_side).total) {
        throw new Error('cached score mismatch');
      }
      totalTurns += player.turns;
      turnsSet[player.turns] = true;
    }

    for (var ci = 0; ci < COLORS.length; ci++) {
      var colName = COLORS[ci];
      if (tokenCounter[colName] !== TOKEN_COUNTS[colName]) {
        throw new Error('landscape token conservation failed');
      }
    }

    var allIds = Object.keys(CARDS_SOURCE);
    if (Object.keys(cardCounter).length !== allIds.length) {
      throw new Error('card conservation failed');
    }
    for (var ai = 0; ai < allIds.length; ai++) {
      if (cardCounter[allIds[ai]] !== 1) {
        throw new Error('card conservation failed');
      }
    }

    if (totalTurns !== state.completed_turns) {
      throw new Error('completed turn count mismatch');
    }
    if (
      state.status === 'finished' &&
      (state.final_round === null || Object.keys(turnsSet).length !== 1)
    ) {
      throw new Error('game must finish after equal turns');
    }
  }

  function emptySpacesCount(player) {
    var empty = 0;
    for (var i = 0; i < player.board.length; i++) {
      if (player.board[i].length === 0) empty++;
    }
    return empty;
  }

  function isCardComplete(cardEntry) {
    return cardEntry.placed >= CARDS_SOURCE[cardEntry.id].points.length;
  }

  function currentCardScore(player, cardEntry, boardSide) {
    if (cardEntry.placed <= 0) return 0;
    var def = CARDS_SOURCE[cardEntry.id];
    if (!def.spirit) {
      return def.points[cardEntry.placed - 1];
    }
    var board = player.board;
    var features = {
      blue: [],
      gray: [],
      brown: [],
      green: [],
      yellow: [],
      red: [],
      building: [],
    };
    for (var i = 0; i < CELLS.length; i++) {
      var st = board[i];
      if (st.length > 0) {
        var top = st[st.length - 1];
        features[top].push(i);
        if (top === 'red' && st.length === 2) features.building.push(i);
      }
    }
    return spiritScore(cardEntry.id, board, features);
  }

  var HarmoniesEngine = {
    RULES_VERSION: RULES_VERSION,
    SCHEMA_VERSION: SCHEMA_VERSION,
    TOKEN_COUNTS: TOKEN_COUNTS,
    COLORS: COLORS,
    COLOR_META: COLOR_META,
    SPIRIT_RULES_ZH: SPIRIT_RULES_ZH,
    CARDS: CARDS_SOURCE,
    CELLS: CELLS,
    CELL_INDEX: CELL_INDEX,
    NEIGHBORS: NEIGHBORS,
    SOLO_THRESHOLDS: SOLO_THRESHOLDS,
    RuleError: RuleError,
    createRng: createRng,
    cloneState: cloneState,
    canStack: canStack,
    rotateAxial: rotateAxial,
    patternPlacements: patternPlacements,
    clearPatternCache: clearPatternCache,
    matchesStack: matchesStack,
    matchingHabitatPlacements: matchingHabitatPlacements,
    animalTargets: animalTargets,
    incompleteCount: incompleteCount,
    isCardComplete: isCardComplete,
    emptySpacesCount: emptySpacesCount,
    connectedGroups: connectedGroups,
    shortestDistances: shortestDistances,
    spiritScore: spiritScore,
    scoreBreakdown: scoreBreakdown,
    currentCardScore: currentCardScore,
    updateScores: updateScores,
    countAnimalCubes: countAnimalCubes,
    rankings: rankings,
    soloSuns: soloSuns,
    soloSunsDetail: soloSunsDetail,
    legalActions: legalActions,
    newGame: newGame,
    applyAction: applyAction,
    validateState: validateState,
  };

  root.HarmoniesEngine = HarmoniesEngine;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = HarmoniesEngine;
  }
})(typeof window !== 'undefined' ? window : globalThis);
