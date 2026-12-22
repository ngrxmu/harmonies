/* Pure-JS deterministic Harmonies (自然和弦) rules engine.
 * Supports Base Game (A/B), Nature's Spirits, Harmonies: Pulse (10 3-color cards + mirroring),
 * and Harmonies: Crescendo (Whispers, Sanctuaries, Side C & Side D boards).
 * Works directly via <script src="engine.js"> and in Node.js (CommonJS).
 */
(function (root) {
  'use strict';

  var CARDS_MODULE =
    typeof require === 'function' && !root.HARMONIES_CARDS
      ? require('./cards.js')
      : null;
  var CARDS_SOURCE =
    root.HARMONIES_CARDS || (CARDS_MODULE ? CARDS_MODULE.CARDS : null);
  var SANCTUARIES_SOURCE =
    root.HARMONIES_SANCTUARIES ||
    (CARDS_MODULE ? CARDS_MODULE.SANCTUARIES : null) ||
    {};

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
  var BOARD_SIDES = ['A', 'B', 'C', 'D'];

  var COLOR_META = {
    blue: {
      id: 'blue',
      name: '水域',
      short: '水',
      stackTip: '仅可放空格（A/C/D面连成河流，B面分割岛屿；D面可灌溉相邻干旱格）',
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
      stackTip: '可放空格或1–2层树干上，形成1/2/3层树木（A/B/C面1/3/7分，D面1/4/9分）',
    },
    yellow: {
      id: 'yellow',
      name: '田野',
      short: '田',
      stackTip: '仅可放空格（至少2格相连为一组，A/B/C面5分，D面灌溉6分）',
    },
    red: {
      id: 'red',
      name: '建筑',
      short: '建',
      stackTip: '可放空格或单层灰/棕/红上成2层建筑（A/B/D面邻≥3色得5分，C面邻≥4色得8分）',
    },
  };

  var BOARD_SIDE_META = {
    A: {
      id: 'A',
      name: 'A面 · 河流',
      badge: 'A面 · 河流版图',
      waterLabel: '河流',
      waterIcon: '🌊',
      expansion: 'base',
      desc: '水域按最长连续河道长度计分（0/2/5/8/11/15，超6每格+4）',
    },
    B: {
      id: 'B',
      name: 'B面 · 岛屿',
      badge: 'B面 · 岛屿版图',
      waterLabel: '岛屿',
      waterIcon: '🏝',
      expansion: 'base',
      desc: '每个被水域分隔的陆地区域各得 5 分',
    },
    C: {
      id: 'C',
      name: 'C面 · 环谷',
      badge: 'C面 · 环谷版图（共鸣渐强）',
      waterLabel: '河流',
      waterIcon: '🌊',
      expansion: 'crescendo',
      desc: '中央格禁放；建筑须邻接 ≥4 种顶层颜色，每栋高达 8 分',
    },
    D: {
      id: 'D',
      name: 'D面 · 绿洲',
      badge: 'D面 · 绿洲版图（共鸣渐强）',
      waterLabel: '河流',
      waterIcon: '🌊',
      expansion: 'crescendo',
      desc: '仅6格为初始沃土，其余干旱格须邻接水域灌溉；树木1/4/9分，田野6分',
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

  // Side C blocked center cell: (q=2, r=1) -> index 11
  var SIDE_C_BLOCKED_CELL = CELL_INDEX['2,1']; // 11
  // Side D 6 initial ordinary (fertile) rim cells; other 17 cells start dry/arid until adjacent to water
  var SIDE_D_ORDINARY_CELLS = [0, 4, 9, 13, 18, 22];
  var SIDE_D_ORDINARY_SET = Object.create(null);
  for (var odi = 0; odi < SIDE_D_ORDINARY_CELLS.length; odi++) {
    SIDE_D_ORDINARY_SET[SIDE_D_ORDINARY_CELLS[odi]] = true;
  }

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

  function isBlockedCell(cellIdx, boardSide) {
    return boardSide === 'C' && cellIdx === SIDE_C_BLOCKED_CELL;
  }

  function isInitialOrdinaryCell(cellIdx, boardSide) {
    if (boardSide !== 'D') return true;
    return !!SIDE_D_ORDINARY_SET[cellIdx];
  }

  function isCellIrrigated(cellIdx, board, boardSide) {
    if (boardSide !== 'D') return true;
    if (SIDE_D_ORDINARY_SET[cellIdx]) return true;
    var nbs = NEIGHBORS[cellIdx];
    for (var i = 0; i < nbs.length; i++) {
      var st = board[nbs[i]];
      if (st && st.length > 0 && st[st.length - 1] === 'blue') {
        return true;
      }
    }
    return false;
  }

  function sanctuaryCellMap(player) {
    var map = Object.create(null);
    var list = player && player.sanctuaries ? player.sanctuaries : [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].completed && list[i].cell !== null && list[i].cell !== undefined) {
        map[list[i].cell] = list[i];
      }
    }
    return map;
  }

  function isSanctuaryCell(player, cellIdx) {
    var list = player && player.sanctuaries ? player.sanctuaries : [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].completed && list[i].cell === cellIdx) return true;
    }
    return false;
  }

  function matchesPrefix(stack, targetStack) {
    if (stack.length > targetStack.length) return false;
    for (var i = 0; i < stack.length; i++) {
      if (stack[i] !== targetStack[i]) return false;
    }
    return true;
  }

  function matchesExactStack(stack, targetStack) {
    if (stack.length !== targetStack.length) return false;
    for (var i = 0; i < stack.length; i++) {
      if (stack[i] !== targetStack[i]) return false;
    }
    return true;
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

  function matchingIncompleteSanctuaryForStep(player, stack, color) {
    var list = player && player.sanctuaries ? player.sanctuaries : [];
    for (var i = 0; i < list.length; i++) {
      var entry = list[i];
      if (entry.completed) continue;
      var def = SANCTUARIES_SOURCE[entry.id];
      if (!def) continue;
      if (stack.length < def.stack.length && def.stack[stack.length] === color && matchesPrefix(stack, def.stack)) {
        return entry;
      }
    }
    return null;
  }

  function canStackForPlayer(player, cellIdx, color, boardSide) {
    if (isBlockedCell(cellIdx, boardSide)) return false;
    if (player.cubes[cellIdx] !== null) return false;
    if (player.whisper_cubes && player.whisper_cubes[cellIdx] !== null) return false;
    if (isSanctuaryCell(player, cellIdx)) return false;
    var stack = player.board[cellIdx];
    if (canStack(stack, color, null)) return true;
    if (matchingIncompleteSanctuaryForStep(player, stack, color)) return true;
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

  function mirrorAxial(q, r) {
    return [q, -q - r];
  }

  var _patternCache = Object.create(null);

  function clearPatternCache() {
    _patternCache = Object.create(null);
  }

  function patternPlacements(cardId, cardOverride, options) {
    var opts = options || {};
    var allowMirror = !!opts.allowMirror;
    var blockCenter = opts.boardSide === 'C';
    var cacheKey = cardId + '|' + (allowMirror ? 'M' : 'R') + '|' + (blockCenter ? 'C' : 'N');
    if (!cardOverride && _patternCache[cacheKey]) {
      return _patternCache[cacheKey];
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
    var mirrorModes = allowMirror ? [false, true] : [false];

    for (var mi = 0; mi < mirrorModes.length; mi++) {
      var doMirror = mirrorModes[mi];
      for (var rot = 0; rot < 6; rot++) {
        var offsets = [];
        for (var s = 0; s < pattern.length; s++) {
          var pq = pattern[s].q;
          var pr = pattern[s].r;
          if (doMirror) {
            var mp = mirrorAxial(pq, pr);
            pq = mp[0];
            pr = mp[1];
          }
          offsets.push(rotateAxial(pq, pr, rot));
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
            var cIdx = CELL_INDEX[key];
            if (blockCenter && cIdx === SIDE_C_BLOCKED_CELL) {
              ok = false;
              break;
            }
            cells.push(cIdx);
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
      _patternCache[cacheKey] = found;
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

  function matchingHabitatPlacements(player, cardId, cardOverride, options) {
    var card = cardOverride || CARDS_SOURCE[cardId];
    var pattern = card.pattern;
    var isWhisper = !!card.whisper;
    var placements = patternPlacements(cardId, cardOverride, options);
    var sMap = sanctuaryCellMap(player);
    var whisperArr = player.whisper_cubes || null;
    var out = [];
    for (var i = 0; i < placements.length; i++) {
      var p = placements[i];
      if (sMap[p.target]) continue;
      if (isWhisper) {
        if (whisperArr && whisperArr[p.target] !== null) continue;
      } else {
        if (player.cubes[p.target] !== null) continue;
      }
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

  function animalTargets(player, cardId, cardOverride, options) {
    var matches = matchingHabitatPlacements(player, cardId, cardOverride, options);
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

  function sanctuaryAnimalTargets(player, cardId) {
    var def = CARDS_SOURCE[cardId];
    if (!def || def.spirit || def.whisper) return [];
    var cardEntry = null;
    for (var i = 0; i < player.cards.length; i++) {
      if (player.cards[i].id === cardId) {
        cardEntry = player.cards[i];
        break;
      }
    }
    if (!cardEntry || cardEntry.placed !== def.points.length - 1) return [];
    var list = player.sanctuaries || [];
    var out = [];
    for (var j = 0; j < list.length; j++) {
      var s = list[j];
      if (!s.completed) continue;
      var sDef = SANCTUARIES_SOURCE[s.id];
      if (sDef && sDef.bonusColors.indexOf(def.theme) !== -1) {
        out.push(s.id);
      }
    }
    return out;
  }

  function incompleteCount(player) {
    var count = 0;
    for (var i = 0; i < player.cards.length; i++) {
      var c = player.cards[i];
      if (c.placed < CARDS_SOURCE[c.id].points.length) {
        count++;
      }
    }
    var sancts = player.sanctuaries || [];
    for (var s = 0; s < sancts.length; s++) {
      if (!sancts[s].completed) {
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
  var HEIGHT_SCORE_D = [0, 1, 4, 9];
  var RIVER_SCORE = [0, 0, 2, 5, 8, 11, 15];

  function sanctuarySingleScore(player, sanctuaryEntry) {
    if (!sanctuaryEntry || !sanctuaryEntry.completed || sanctuaryEntry.cell === null) return 0;
    var sDef = SANCTUARIES_SOURCE[sanctuaryEntry.id];
    if (!sDef) return 0;
    var bonus = sDef.bonusColors;
    var nbs = NEIGHBORS[sanctuaryEntry.cell];
    var score = 0;
    for (var i = 0; i < nbs.length; i++) {
      var nbStack = player.board[nbs[i]];
      if (nbStack && nbStack.length > 0) {
        var top = nbStack[nbStack.length - 1];
        if (top === bonus[0] || top === bonus[1]) {
          score += 3;
        }
      }
    }
    return score;
  }

  function scoreBreakdown(player, boardSide) {
    var board = player.board;
    var sMap = sanctuaryCellMap(player);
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
    var topColors = new Array(CELLS.length);

    var i, j, stack, top;
    for (i = 0; i < CELLS.length; i++) {
      if (isBlockedCell(i, boardSide)) {
        topColors[i] = null;
        continue;
      }
      stack = board[i];
      if (stack.length > 0) {
        top = stack[stack.length - 1];
        topColors[i] = top;
        if (!sMap[i]) {
          // Only valid non-sanctuary stacks score as normal landscape features
          features[top].push(i);
          if (top === 'blue') featureSets.blue[i] = true;
          if (top === 'gray') featureSets.gray[i] = true;
          if (top === 'red' && stack.length === 2) {
            features.building.push(i);
          }
        }
      } else {
        topColors[i] = null;
      }
    }

    // Trees (Side D: 1/4/9 on ordinary/irrigated spaces, 0 on dry; A/B/C: 1/3/7)
    var treesScore = 0;
    var treeTable = boardSide === 'D' ? HEIGHT_SCORE_D : HEIGHT_SCORE;
    for (i = 0; i < features.green.length; i++) {
      var tCell = features.green[i];
      if (boardSide === 'D' && !isCellIrrigated(tCell, board, 'D')) continue;
      var tLen = board[tCell].length;
      if (tLen >= 1 && tLen <= 3) {
        treesScore += treeTable[tLen];
      }
    }

    // Mountains (must be adjacent to at least one other space with gray top token)
    var mountainsScore = 0;
    for (i = 0; i < features.gray.length; i++) {
      var mCell = features.gray[i];
      var mNbs = NEIGHBORS[mCell];
      var hasAdjMountain = false;
      for (j = 0; j < mNbs.length; j++) {
        if (topColors[mNbs[j]] === 'gray') {
          hasAdjMountain = true;
          break;
        }
      }
      if (hasAdjMountain) {
        var mLen = board[mCell].length;
        if (mLen >= 1 && mLen <= 3) {
          mountainsScore += HEIGHT_SCORE[mLen];
        }
      }
    }

    // Fields (each connected yellow group of size >= 2 scores 5; Side D scores 6 if >= 1 cell is irrigated)
    var yellowGroups = connectedGroups(features.yellow);
    var fieldsScore = 0;
    for (i = 0; i < yellowGroups.length; i++) {
      var grp = yellowGroups[i];
      if (grp.length < 2) continue;
      if (boardSide === 'D') {
        var irrigated = false;
        for (j = 0; j < grp.length; j++) {
          if (isCellIrrigated(grp[j], board, 'D')) {
            irrigated = true;
            break;
          }
        }
        if (irrigated) fieldsScore += 6;
      } else {
        fieldsScore += 5;
      }
    }

    // Buildings (A/B/D: 2-high red adjacent to >= 3 distinct top colors -> 5; Side C: >= 4 distinct -> 8)
    var buildingsScore = 0;
    var buildingReqColors = boardSide === 'C' ? 4 : 3;
    var buildingPts = boardSide === 'C' ? 8 : 5;
    for (i = 0; i < features.building.length; i++) {
      var bCell = features.building[i];
      var bNbs = NEIGHBORS[bCell];
      var distinct = Object.create(null);
      var distinctCount = 0;
      for (j = 0; j < bNbs.length; j++) {
        var nbTop = topColors[bNbs[j]];
        if (nbTop && !distinct[nbTop]) {
          distinct[nbTop] = true;
          distinctCount++;
        }
      }
      if (distinctCount >= buildingReqColors) buildingsScore += buildingPts;
    }

    // Water (Side B: 5 per connected non-water region; Sides A/C/D: longest shortest path in water)
    var waterScore = 0;
    if (boardSide === 'B') {
      var nonWater = [];
      for (i = 0; i < CELLS.length; i++) {
        if (!isBlockedCell(i, boardSide) && !featureSets.blue[i]) nonWater.push(i);
      }
      waterScore = 5 * connectedGroups(nonWater).length;
    } else {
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
        } else if (!def.whisper) {
          animalsScore += def.points[cardState.placed - 1];
        }
      }
    }

    // Whispers (2 pts alone, 5 pts sharing a space with an Animal or Nature's Spirit cube)
    var whispersScore = 0;
    var whisperArr = player.whisper_cubes || [];
    for (i = 0; i < whisperArr.length; i++) {
      if (whisperArr[i] !== null && whisperArr[i] !== undefined) {
        whispersScore += player.cubes[i] !== null ? 5 : 2;
      }
    }

    // Completed Sanctuaries (3 pts per adjacent top token matching either bonus color)
    var sanctuariesScore = 0;
    var sancts = player.sanctuaries || [];
    for (i = 0; i < sancts.length; i++) {
      if (sancts[i].completed) {
        sanctuariesScore += sanctuarySingleScore(player, sancts[i]);
      }
    }

    var total =
      treesScore +
      mountainsScore +
      fieldsScore +
      buildingsScore +
      waterScore +
      animalsScore +
      spiritsScore +
      whispersScore +
      sanctuariesScore;

    return {
      trees: treesScore,
      mountains: mountainsScore,
      fields: fieldsScore,
      buildings: buildingsScore,
      water: waterScore,
      animals: animalsScore,
      spirits: spiritsScore,
      whispers: whispersScore,
      sanctuaries: sanctuariesScore,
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
      if (c !== null && !CARDS_SOURCE[c].spirit && !CARDS_SOURCE[c].whisper) {
        count++;
      }
    }
    var sancts = player.sanctuaries || [];
    for (var s = 0; s < sancts.length; s++) {
      if (sancts[s].animals) {
        count += sancts[s].animals.length;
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
          if (canStackForPlayer(player, j, color, state.board_side)) {
            actions.push({ type: 'place_token', color: color, cell: j });
          }
        }
      }
    }

    var incomplete = incompleteCount(player);

    if (!state.took_card && incomplete < 4) {
      for (i = 0; i < state.market.length; i++) {
        actions.push({ type: 'take_animal', card_id: state.market[i] });
      }
    }

    if (
      state.crescendo &&
      !state.took_sanctuary &&
      incomplete < 4 &&
      state.sanctuary_market &&
      state.sanctuary_market.length > 0
    ) {
      for (i = 0; i < state.sanctuary_market.length; i++) {
        actions.push({
          type: 'take_sanctuary',
          sanctuary_id: state.sanctuary_market[i],
        });
      }
    }

    var matchOpts = {
      allowMirror: !!state.pulse,
      boardSide: state.board_side,
    };

    for (i = 0; i < player.cards.length; i++) {
      var cardState = player.cards[i];
      var def = CARDS_SOURCE[cardState.id];
      if (cardState.placed < def.points.length) {
        var targets = animalTargets(player, cardState.id, null, matchOpts);
        for (j = 0; j < targets.length; j++) {
          actions.push({
            type: 'place_animal',
            card_id: cardState.id,
            cell: targets[j],
          });
        }
        // Completed Sanctuary final-cube hosting
        if (state.crescendo && !def.spirit && !def.whisper && cardState.placed === def.points.length - 1) {
          var sTargets = sanctuaryAnimalTargets(player, cardState.id);
          for (j = 0; j < sTargets.length; j++) {
            actions.push({
              type: 'place_animal_sanctuary',
              card_id: cardState.id,
              sanctuary_id: sTargets[j],
            });
          }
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

  function expectedActiveCardIds(pulse, crescendo) {
    var allCardIds = Object.keys(CARDS_SOURCE).sort();
    var out = [];
    for (var i = 0; i < allCardIds.length; i++) {
      var id = allCardIds[i];
      var def = CARDS_SOURCE[id];
      var exp = def.expansion || (def.spirit ? 'spirits' : 'base');
      if (exp === 'base' || exp === 'spirits') {
        out.push(id);
      } else if (exp === 'pulse' && pulse) {
        out.push(id);
      } else if (exp === 'crescendo' && crescendo) {
        out.push(id);
      }
    }
    return out;
  }

  function newGame(players, seed, config) {
    var cfg = config === undefined || config === null ? {} : config;
    if (!isStrictInt(players) || players < 1 || players > 4) {
      throw new RuleError('Harmonies requires 1 to 4 players');
    }
    if (typeof cfg !== 'object' || Array.isArray(cfg)) {
      throw new RuleError(
        'supported setup options: board_side, nature_spirits, crescendo, pulse'
      );
    }
    var cfgKeys = Object.keys(cfg);
    for (var i = 0; i < cfgKeys.length; i++) {
      var ck = cfgKeys[i];
      if (
        ck !== 'board_side' &&
        ck !== 'nature_spirits' &&
        ck !== 'crescendo' &&
        ck !== 'pulse'
      ) {
        throw new RuleError(
          'supported setup options: board_side, nature_spirits, crescendo, pulse'
        );
      }
    }
    var side = cfg.board_side === undefined ? 'A' : cfg.board_side;
    var spirits = cfg.nature_spirits === undefined ? false : cfg.nature_spirits;
    var crescendo = cfg.crescendo === undefined ? false : cfg.crescendo;
    var pulse = cfg.pulse === undefined ? false : cfg.pulse;
    if (
      BOARD_SIDES.indexOf(side) === -1 ||
      typeof spirits !== 'boolean' ||
      typeof crescendo !== 'boolean' ||
      typeof pulse !== 'boolean' ||
      !isStrictInt(seed)
    ) {
      throw new RuleError(
        'board_side must be A/B/C/D, expansions booleans, seed an integer'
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

    var activeIds = expectedActiveCardIds(pulse, crescendo);
    var deck = [];
    var spiritDeck = [];
    for (var k = 0; k < activeIds.length; k++) {
      var id = activeIds[k];
      if (CARDS_SOURCE[id].spirit) {
        spiritDeck.push(id);
      } else {
        deck.push(id);
      }
    }

    shuffleInPlace(bag, rng);
    shuffleInPlace(deck, rng);
    shuffleInPlace(spiritDeck, rng);

    var sanctuaryDeck = [];
    var sanctuaryMarket = [];
    if (crescendo) {
      sanctuaryDeck = Object.keys(SANCTUARIES_SOURCE).sort();
      shuffleInPlace(sanctuaryDeck, rng);
      var sMarketSize = players === 1 ? 2 : 3;
      for (var sm = 0; sm < sMarketSize && sanctuaryDeck.length > 0; sm++) {
        sanctuaryMarket.push(sanctuaryDeck.pop());
      }
    }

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
      var whisperCubes = [];
      for (var cIdx = 0; cIdx < CELLS.length; cIdx++) {
        board.push([]);
        cubes.push(null);
        whisperCubes.push(null);
      }
      playerObjs.push({
        seat: seat,
        board: board,
        cubes: cubes,
        whisper_cubes: whisperCubes,
        cards: [],
        sanctuaries: [],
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
      crescendo: crescendo,
      pulse: pulse,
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
      sanctuary_deck: sanctuaryDeck,
      sanctuary_market: sanctuaryMarket,
      pending_tokens: [],
      taken_group: null,
      took_card: false,
      took_sanctuary: false,
      players: playerObjs,
    };

    updateScores(state);
    validateState(state);
    return state;
  }

  function emptySpacesCount(player, boardSide) {
    var empty = 0;
    for (var i = 0; i < player.board.length; i++) {
      if (isBlockedCell(i, boardSide)) continue;
      if (player.board[i].length === 0) empty++;
    }
    return empty;
  }

  function endTurnInternal(state, action, events) {
    var player = state.players[state.active_seat];
    player.turns += 1;
    state.completed_turns += 1;

    var emptyCount = emptySpacesCount(player, state.board_side);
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

    if (state.crescendo) {
      var sMarketSize = state.player_count === 1 ? 2 : 3;
      while (state.sanctuary_market.length < sMarketSize && state.sanctuary_deck.length > 0) {
        state.sanctuary_market.push(state.sanctuary_deck.pop());
      }
    }

    events.push({
      type: 'harmonies_turn_ended',
      seat: player.seat,
      round: state.round,
      score_breakdown: scoreBreakdown(player, state.board_side),
    });

    state.taken_group = null;
    state.took_card = false;
    state.took_sanctuary = false;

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

  function placeAnimalCube(player, cardId, cell) {
    var def = CARDS_SOURCE[cardId];
    if (def.whisper) {
      if (!player.whisper_cubes) {
        player.whisper_cubes = new Array(CELLS.length).fill(null);
      }
      player.whisper_cubes[cell] = cardId;
    } else {
      player.cubes[cell] = cardId;
    }
    for (var c = 0; c < player.cards.length; c++) {
      if (player.cards[c].id === cardId) {
        player.cards[c].placed += 1;
        break;
      }
    }
  }

  // Preview a legal target on a copy of the player's board. This also works
  // with a redacted online deck and includes shared-cell and spirit bonuses.
  function animalScoreDelta(player, cardId, cell, boardSide) {
    var preview = cloneState(player);
    placeAnimalCube(preview, cardId, cell);
    return scoreBreakdown(preview, boardSide).total - scoreBreakdown(player, boardSide).total;
  }

  function isLastTurn(state) {
    if (state.final_round !== null || emptySpacesCount(state.players[state.active_seat], state.board_side) <= 2) return true;
    var refill = state.token_groups.reduce(function (total, group) {
      return total + (state.player_count === 1 ? 3 : 3 - group.length);
    }, 0);
    return (state.bag_count == null ? state.bag.length : state.bag_count) < refill;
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
      // Check automatic completion of an owned incomplete Sanctuary on height 4
      if (player.board[canonical.cell].length === 4 && player.sanctuaries) {
        for (var si = 0; si < player.sanctuaries.length; si++) {
          var sEntry = player.sanctuaries[si];
          if (sEntry.completed) continue;
          var sDef = SANCTUARIES_SOURCE[sEntry.id];
          if (sDef && matchesExactStack(player.board[canonical.cell], sDef.stack)) {
            sEntry.completed = true;
            sEntry.cell = canonical.cell;
            events.push({
              type: 'harmonies_sanctuary_completed',
              seat: seat,
              sanctuary_id: sEntry.id,
              cell: canonical.cell,
            });
            break;
          }
        }
      }
    } else if (kind === 'take_animal') {
      var mIdx = result.market.indexOf(canonical.card_id);
      result.market.splice(mIdx, 1);
      player.cards.push({ id: canonical.card_id, placed: 0 });
      result.took_card = true;
    } else if (kind === 'take_sanctuary') {
      var smIdx = result.sanctuary_market.indexOf(canonical.sanctuary_id);
      result.sanctuary_market.splice(smIdx, 1);
      player.sanctuaries.push({
        id: canonical.sanctuary_id,
        completed: false,
        cell: null,
        animals: [],
      });
      result.took_sanctuary = true;
    } else if (kind === 'place_animal') {
      placeAnimalCube(player, canonical.card_id, canonical.cell);
    } else if (kind === 'place_animal_sanctuary') {
      var aCardId = canonical.card_id;
      var targetSanctId = canonical.sanctuary_id;
      for (var sc = 0; sc < player.cards.length; sc++) {
        if (player.cards[sc].id === aCardId) {
          player.cards[sc].placed += 1;
          break;
        }
      }
      for (var ss = 0; ss < player.sanctuaries.length; ss++) {
        if (player.sanctuaries[ss].id === targetSanctId) {
          player.sanctuaries[ss].animals.push(aCardId);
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

  function isValidPlayerStack(player, cellIdx, stack, boardSide) {
    if (isBlockedCell(cellIdx, boardSide)) {
      return stack.length === 0;
    }
    if (stack.length === 0) return true;
    // Check standard base stacking
    var baseOk = true;
    for (var h = 0; h < stack.length; h++) {
      if (!canStack(stack.slice(0, h), stack[h], null)) {
        baseOk = false;
        break;
      }
    }
    if (baseOk) return true;
    // Validation describes existing terrain, not permission to build. A player
    // can have several partial stacks when one of them reaches level four.
    // Finishing the sanctuary must not invalidate the other, older stacks.
    // Only matchingIncompleteSanctuaryForStep grants new non-base placements.
    var sancts = player.sanctuaries || [];
    for (var i = 0; i < sancts.length; i++) {
      var sEntry = sancts[i];
      var sDef = SANCTUARIES_SOURCE[sEntry.id];
      if (!sDef) continue;
      if (sEntry.completed && sEntry.cell === cellIdx && matchesExactStack(stack, sDef.stack)) {
        return true;
      }
      if (stack.length < sDef.stack.length && matchesPrefix(stack, sDef.stack)) {
        return true;
      }
    }
    return false;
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
    var crescendo = !!state.crescendo;
    var pulse = !!state.pulse;
    if (
      BOARD_SIDES.indexOf(state.board_side) === -1 ||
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

    var sanctuaryCounter = Object.create(null);
    function countSanctuaries(arr) {
      if (!arr) return;
      for (var i = 0; i < arr.length; i++) {
        var sid = arr[i];
        if (!SANCTUARIES_SOURCE[sid]) throw new Error('unknown sanctuary: ' + sid);
        sanctuaryCounter[sid] = (sanctuaryCounter[sid] || 0) + 1;
      }
    }
    countSanctuaries(state.sanctuary_deck);
    countSanctuaries(state.sanctuary_market);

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
      var whisperArr = player.whisper_cubes || [];
      for (var cellIdx = 0; cellIdx < CELLS.length; cellIdx++) {
        var stack = player.board[cellIdx];
        var cube = player.cubes[cellIdx];
        var wCube = whisperArr[cellIdx] !== undefined ? whisperArr[cellIdx] : null;
        if (!isValidPlayerStack(player, cellIdx, stack, state.board_side)) {
          throw new Error('invalid token stack');
        }
        if (cube !== null) {
          if (stack.length === 0 || !owned[cube] || CARDS_SOURCE[cube].whisper) {
            throw new Error('invalid animal cube');
          }
          cubeCounts[cube] = (cubeCounts[cube] || 0) + 1;
        }
        if (wCube !== null) {
          if (stack.length === 0 || !owned[wCube] || !CARDS_SOURCE[wCube].whisper) {
            throw new Error('invalid whisper cube');
          }
          cubeCounts[wCube] = (cubeCounts[wCube] || 0) + 1;
        }
        countTokens(stack);
      }

      var sancts = player.sanctuaries || [];
      for (var si = 0; si < sancts.length; si++) {
        var sEntry = sancts[si];
        countSanctuaries([sEntry.id]);
        if (sEntry.completed) {
          if (
            !isStrictInt(sEntry.cell) ||
            sEntry.cell < 0 ||
            sEntry.cell >= CELLS.length ||
            !matchesExactStack(player.board[sEntry.cell], SANCTUARIES_SOURCE[sEntry.id].stack)
          ) {
            throw new Error('invalid completed sanctuary');
          }
        }
        var sAnimals = sEntry.animals || [];
        for (var sa = 0; sa < sAnimals.length; sa++) {
          var aId = sAnimals[sa];
          if (!owned[aId]) throw new Error('invalid sanctuary animal');
          cubeCounts[aId] = (cubeCounts[aId] || 0) + 1;
        }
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
          var occ = def.whisper
            ? (whisperArr[cellIdx] !== undefined ? whisperArr[cellIdx] : null)
            : player.cubes[cellIdx];
          if (occ === cardEntry.id && !matchesStack(player.board[cellIdx], targetReq)) {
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

    var expectedIds = expectedActiveCardIds(pulse, crescendo);
    if (Object.keys(cardCounter).length !== expectedIds.length) {
      throw new Error('card conservation failed');
    }
    for (var ai = 0; ai < expectedIds.length; ai++) {
      if (cardCounter[expectedIds[ai]] !== 1) {
        throw new Error('card conservation failed');
      }
    }

    if (crescendo) {
      var expectedSancts = Object.keys(SANCTUARIES_SOURCE);
      if (Object.keys(sanctuaryCounter).length !== expectedSancts.length) {
        throw new Error('sanctuary conservation failed');
      }
      for (var sai = 0; sai < expectedSancts.length; sai++) {
        if (sanctuaryCounter[expectedSancts[sai]] !== 1) {
          throw new Error('sanctuary conservation failed');
        }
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

  function isCardComplete(cardEntry) {
    return cardEntry.placed >= CARDS_SOURCE[cardEntry.id].points.length;
  }

  function currentCardScore(player, cardEntry, boardSide) {
    if (cardEntry.placed <= 0) return 0;
    var def = CARDS_SOURCE[cardEntry.id];
    if (def.whisper) {
      var sum = 0;
      var wArr = player.whisper_cubes || [];
      for (var w = 0; w < wArr.length; w++) {
        if (wArr[w] === cardEntry.id) {
          sum += player.cubes[w] !== null ? 5 : 2;
        }
      }
      return sum;
    }
    if (!def.spirit) {
      return def.points[cardEntry.placed - 1];
    }
    var board = player.board;
    var sMap = sanctuaryCellMap(player);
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
      if (isBlockedCell(i, boardSide) || sMap[i]) continue;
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
    BOARD_SIDES: BOARD_SIDES,
    BOARD_SIDE_META: BOARD_SIDE_META,
    COLOR_META: COLOR_META,
    SPIRIT_RULES_ZH: SPIRIT_RULES_ZH,
    CARDS: CARDS_SOURCE,
    SANCTUARIES: SANCTUARIES_SOURCE,
    CELLS: CELLS,
    CELL_INDEX: CELL_INDEX,
    NEIGHBORS: NEIGHBORS,
    SIDE_C_BLOCKED_CELL: SIDE_C_BLOCKED_CELL,
    SIDE_D_ORDINARY_CELLS: SIDE_D_ORDINARY_CELLS,
    SOLO_THRESHOLDS: SOLO_THRESHOLDS,
    RuleError: RuleError,
    createRng: createRng,
    cloneState: cloneState,
    isBlockedCell: isBlockedCell,
    isInitialOrdinaryCell: isInitialOrdinaryCell,
    isCellIrrigated: isCellIrrigated,
    isSanctuaryCell: isSanctuaryCell,
    sanctuaryCellMap: sanctuaryCellMap,
    sanctuarySingleScore: sanctuarySingleScore,
    canStack: canStack,
    canStackForPlayer: canStackForPlayer,
    rotateAxial: rotateAxial,
    mirrorAxial: mirrorAxial,
    patternPlacements: patternPlacements,
    clearPatternCache: clearPatternCache,
    matchesStack: matchesStack,
    matchingHabitatPlacements: matchingHabitatPlacements,
    animalTargets: animalTargets,
    sanctuaryAnimalTargets: sanctuaryAnimalTargets,
    incompleteCount: incompleteCount,
    isCardComplete: isCardComplete,
    emptySpacesCount: emptySpacesCount,
    isLastTurn: isLastTurn,
    animalScoreDelta: animalScoreDelta,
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
