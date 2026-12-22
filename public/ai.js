/* Strategic AI for Harmonies (自然和弦).
 * Uses zero-allocation stack-code + 23-bit bitmask evaluation, deduplicated beam search,
 * Side B island cut-set lookahead & land reservation, and dedicated 10-Spirit selection,
 * activation planning, and terrain shaping.
 * Strictly reads only publicly observable game state + own seat's spirit choices.
 */
(function (root) {
  'use strict';

  var E =
    root.HarmoniesEngine ||
    (typeof require === 'function' ? require('./engine.js') : null);
  if (!E) {
    throw new Error('HarmoniesAI requires engine.js to be loaded first.');
  }

  var AI_NAMES = ['林溪', '青岚', '松风'];

  /* =========================================================================
     1. Static Topology, Bitmasks & 15-State Stack Encoding
     ========================================================================= */
  var NUM_CELLS = E.CELLS.length; // 23
  var ALL_MASK = (1 << NUM_CELLS) - 1;
  var COLOR_INDEX = { blue: 0, gray: 1, brown: 2, green: 3, yellow: 4, red: 5 };
  var INDEX_COLOR = ['blue', 'gray', 'brown', 'green', 'yellow', 'red'];

  var HEIGHT_SCORE = [0, 1, 3, 7];
  var HEIGHT_SCORE_D = [0, 1, 4, 9];
  var RIVER_SCORE = [0, 0, 2, 5, 8, 11, 15];
  var SIDE_C_BLOCKED_MASK = 1 << E.SIDE_C_BLOCKED_CELL;
  var SIDE_D_ORDINARY_MASK = 0;
  for (var odi = 0; odi < E.SIDE_D_ORDINARY_CELLS.length; odi++) {
    SIDE_D_ORDINARY_MASK |= 1 << E.SIDE_D_ORDINARY_CELLS[odi];
  }

  var NB_MASK = new Int32Array(NUM_CELLS);
  var CELL_DEGREE = new Uint8Array(NUM_CELLS);
  (function initTopology() {
    for (var i = 0; i < NUM_CELLS; i++) {
      var m = 0;
      var nbs = E.NEIGHBORS[i];
      for (var j = 0; j < nbs.length; j++) {
        m |= 1 << nbs[j];
      }
      NB_MASK[i] = m;
      CELL_DEGREE[i] = nbs.length;
    }
  })();

  // Exact bijection of all 15 legal stacks in Harmonies:
  // 0:[], 1:[blue], 2:[yellow], 3:[green], 4:[brown], 5:[brown,brown],
  // 6:[brown,green], 7:[brown,brown,green], 8:[gray], 9:[gray,gray],
  // 10:[gray,gray,gray], 11:[red], 12:[gray,red], 13:[brown,red], 14:[red,red]
  var STACK_HEIGHT = new Uint8Array([0, 1, 1, 1, 1, 2, 2, 3, 1, 2, 3, 1, 2, 2, 2]);
  // Top color index: -1 empty, 0 blue, 1 gray, 2 brown, 3 green, 4 yellow, 5 red
  var STACK_TOP = new Int8Array([-1, 0, 4, 3, 2, 2, 3, 3, 1, 1, 1, 5, 5, 5, 5]);
  var STACK_IS_BUILDING = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1]);

  var STACK_PUSH = new Int8Array(15 * 6);
  (function initStackPush() {
    for (var i = 0; i < STACK_PUSH.length; i++) STACK_PUSH[i] = -1;
    // From empty (0)
    STACK_PUSH[0 * 6 + 0] = 1; // blue
    STACK_PUSH[0 * 6 + 1] = 8; // gray
    STACK_PUSH[0 * 6 + 2] = 4; // brown
    STACK_PUSH[0 * 6 + 3] = 3; // green
    STACK_PUSH[0 * 6 + 4] = 2; // yellow
    STACK_PUSH[0 * 6 + 5] = 11; // red
    // From [brown] (4)
    STACK_PUSH[4 * 6 + 2] = 5; // brown,brown
    STACK_PUSH[4 * 6 + 3] = 6; // brown,green
    STACK_PUSH[4 * 6 + 5] = 13; // brown,red
    // From [brown,brown] (5)
    STACK_PUSH[5 * 6 + 3] = 7; // brown,brown,green
    // From [gray] (8)
    STACK_PUSH[8 * 6 + 1] = 9; // gray,gray
    STACK_PUSH[8 * 6 + 5] = 12; // gray,red
    // From [gray,gray] (9)
    STACK_PUSH[9 * 6 + 1] = 10; // gray,gray,gray
    // From [red] (11)
    STACK_PUSH[11 * 6 + 5] = 14; // red,red
  })();

  // Required stack codes: 1..14 exact, 15 = ['base','red']
  var REQ_BUILDING = 15;
  var STACK_COST_TABLE = new Uint8Array(15 * 16);
  (function initStackCostTable() {
    for (var sc = 0; sc < 15; sc++) {
      for (var rq = 0; rq < 16; rq++) {
        STACK_COST_TABLE[sc * 16 + rq] = 99;
      }
    }
    var exactReqs = [
      [1, [0]], // blue
      [2, [0]], // yellow
      [3, [0]], // green
      [6, [0, 4]], // brown,green
      [7, [0, 4, 5]], // brown,brown,green
      [8, [0]], // gray
      [9, [0, 8]], // gray,gray
      [10, [0, 8, 9]], // gray,gray,gray
    ];
    for (var i = 0; i < exactReqs.length; i++) {
      var req = exactReqs[i][0];
      var prefixes = exactReqs[i][1];
      STACK_COST_TABLE[req * 16 + req] = 0;
      var targetH = STACK_HEIGHT[req];
      for (var p = 0; p < prefixes.length; p++) {
        var pre = prefixes[p];
        STACK_COST_TABLE[pre * 16 + req] = targetH - STACK_HEIGHT[pre];
      }
    }
    // Building ['base','red'] = 15
    STACK_COST_TABLE[12 * 16 + REQ_BUILDING] = 0;
    STACK_COST_TABLE[13 * 16 + REQ_BUILDING] = 0;
    STACK_COST_TABLE[14 * 16 + REQ_BUILDING] = 0;
    STACK_COST_TABLE[4 * 16 + REQ_BUILDING] = 1;
    STACK_COST_TABLE[8 * 16 + REQ_BUILDING] = 1;
    STACK_COST_TABLE[11 * 16 + REQ_BUILDING] = 1;
    STACK_COST_TABLE[0 * 16 + REQ_BUILDING] = 2;
  })();

  function encodeStack(stack) {
    var len = stack.length;
    if (len === 0) return 0;
    var c0 = stack[0];
    if (len === 1) {
      if (c0 === 'blue') return 1;
      if (c0 === 'yellow') return 2;
      if (c0 === 'green') return 3;
      if (c0 === 'brown') return 4;
      if (c0 === 'gray') return 8;
      if (c0 === 'red') return 11;
      return 0;
    }
    var c1 = stack[1];
    if (len === 2) {
      if (c0 === 'brown') {
        if (c1 === 'brown') return 5;
        if (c1 === 'green') return 6;
        if (c1 === 'red') return 13;
      } else if (c0 === 'gray') {
        if (c1 === 'gray') return 9;
        if (c1 === 'red') return 12;
      } else if (c0 === 'red' && c1 === 'red') {
        return 14;
      }
      return 0;
    }
    if (len === 3) {
      if (c0 === 'brown' && c1 === 'brown' && stack[2] === 'green') return 7;
      if (c0 === 'gray' && c1 === 'gray' && stack[2] === 'gray') return 10;
    }
    return 0;
  }

  function encodeRequiredStack(req) {
    if (req.length === 2 && req[0] === 'base' && req[1] === 'red') {
      return REQ_BUILDING;
    }
    return encodeStack(req);
  }

  function encodeBoard(board, outCodes) {
    var codes = outCodes || new Uint8Array(NUM_CELLS);
    for (var i = 0; i < NUM_CELLS; i++) {
      codes[i] = encodeStack(board[i]);
    }
    return codes;
  }

  function encodeCubesMask(cubes) {
    var mask = 0;
    for (var i = 0; i < NUM_CELLS; i++) {
      if (cubes[i] !== null) mask |= 1 << i;
    }
    return mask;
  }

  /* =========================================================================
     2. Bitmask Graph Primitives (Ultra-Fast, Zero-Allocation)
     ========================================================================= */
  function popcount(x) {
    x = x - ((x >>> 1) & 0x55555555);
    x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
    return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
  }

  function expandComponent(seedBit, mask) {
    var comp = seedBit;
    var frontier = seedBit;
    while (frontier !== 0) {
      var next = 0;
      var f = frontier;
      while (f !== 0) {
        var b = f & -f;
        next |= NB_MASK[31 - Math.clz32(b)];
        f ^= b;
      }
      next &= mask & ~comp;
      comp |= next;
      frontier = next;
    }
    return comp;
  }

  function countComponents(mask) {
    var count = 0;
    var rem = mask;
    while (rem !== 0) {
      var lsb = rem & -rem;
      rem ^= expandComponent(lsb, rem);
      count++;
    }
    return count;
  }

  function riverDiameter(blueMask) {
    if (blueMask === 0) return 0;
    var best = 1;
    var rem = blueMask;
    while (rem !== 0) {
      var lsb = rem & -rem;
      rem ^= lsb;
      var visited = lsb;
      var frontier = lsb;
      var depth = 1;
      while (frontier !== 0) {
        var next = 0;
        var f = frontier;
        while (f !== 0) {
          var b = f & -f;
          next |= NB_MASK[31 - Math.clz32(b)];
          f ^= b;
        }
        next &= blueMask & ~visited;
        if (next === 0) break;
        visited |= next;
        frontier = next;
        depth++;
      }
      if (depth > best) best = depth;
    }
    return best;
  }

  /* =========================================================================
     3. Side B Verified Minimal Island Cut Templates & Land Reservation Maps
     ========================================================================= */
  function cellsToMask(arr) {
    var m = 0;
    for (var i = 0; i < arr.length; i++) m |= 1 << arr[i];
    return m;
  }

  var CORNER_MASK = cellsToMask([0, 4, 18, 22]);
  var TIP_MASK = cellsToMask([9, 13]);

  // Verified minimal cut-sets on the 5/4/5/4/5 hex grid:
  // Corner cuts cost only 2 blue tokens for +5 pts (+7 more with h41!).
  // Tip cuts share 2 boundary cells with corner cuts (1 extra blue -> +5 pts!).
  var ISLAND_CUTS = [
    // 2-blue corner cuts (highest efficiency: 2.5 pts/blue base, 6.0 pts/blue with h41)
    { id: 'c0', water: [1, 5], island: [0], kind: 'corner', weight: 1.25 },
    { id: 'c4', water: [3, 8], island: [4], kind: 'corner', weight: 1.25 },
    { id: 'c18', water: [14, 19], island: [18], kind: 'corner', weight: 1.25 },
    { id: 'c22', water: [17, 21], island: [22], kind: 'corner', weight: 1.25 },
    // 3-blue tip cuts (share {5,14} or {8,17} with corner cuts -> 1 blue finishers!)
    { id: 't9', water: [5, 10, 14], island: [9], kind: 'tip', weight: 1.1 },
    { id: 't13', water: [8, 12, 17], island: [13], kind: 'tip', weight: 1.1 },
    // 3-blue 2-cell corner islands (room for yellow/mountain pair + island bonus)
    { id: 'p01', water: [2, 5, 6], island: [0, 1], kind: 'pair', weight: 1.05 },
    { id: 'p34', water: [2, 7, 8], island: [3, 4], kind: 'pair', weight: 1.05 },
    { id: 'p1819', water: [14, 15, 20], island: [18, 19], kind: 'pair', weight: 1.05 },
    { id: 'p2122', water: [16, 17, 20], island: [21, 22], kind: 'pair', weight: 1.05 },
    // 4-blue cross-board splits (create large multi-cell land islands)
    { id: 'col1', water: [5, 6, 7, 8], island: [0, 1, 2, 3, 4], kind: 'split', weight: 0.95 },
    { id: 'col3', water: [14, 15, 16, 17], island: [18, 19, 20, 21, 22], kind: 'split', weight: 0.95 },
    { id: 'dtl', water: [2, 6, 10, 14], island: [0, 1, 5, 9], kind: 'split', weight: 0.9 },
    { id: 'dbl', water: [2, 7, 12, 17], island: [3, 4, 8, 13], kind: 'split', weight: 0.9 },
    { id: 'dtr', water: [5, 10, 15, 20], island: [9, 14, 18, 19], kind: 'split', weight: 0.9 },
    { id: 'dbr', water: [8, 12, 16, 20], island: [13, 17, 21, 22], kind: 'split', weight: 0.9 },
  ].map(function (t) {
    return {
      id: t.id,
      waterMask: cellsToMask(t.water),
      islandMask: cellsToMask(t.island),
      waterCount: t.water.length,
      islandSize: t.island.length,
      kind: t.kind,
      weight: t.weight,
    };
  });

  /* =========================================================================
     4. Precomputed Card Metadata & 10-Spirit Strategic Profiles
     ========================================================================= */
  // Detailed strategic profiles for all 10 Nature's Spirits based on real engine scoring
  var SPIRIT_PROFILES = {
    // h33 狮灵: Each yellow group: 10 pts at size 3+, else 2. Pattern: [brown/green]-[yellow]*-[yellow]
    h33: {
      baseA: 18.0,
      baseB: 20.5,
      primaryColor: 4, // yellow
      soloGroupBonus: 1,
      scoreColors: [0, 0, 0.25, 0.25, 1.0, 0],
      synergyThemes: { yellow: 1.6, green: 0.6 },
    },
    // h34 蝶灵: 5 pts per yellow group incl singletons. Pattern: yellow, blue, blue, yellow* (flat!)
    h34: {
      baseA: 25,
      baseB: 27.0,
      primaryColor: 4, // yellow
      soloGroupBonus: 1,
      scoreColors: [0.4, 0, 0, 0, 1.0, 0],
      synergyThemes: { yellow: 1.5, blue: 0.8 },
    },
    // h35 鹿灵: 4 pts per tree of height 2 or 3. Pattern: [b/b/g]-[b/g]*-[g] (6 tokens)
    h35: {
      baseA: 19.5,
      baseB: 21.0,
      primaryColor: 3, // green (needs brown+green)
      soloGroupBonus: 0,
      scoreColors: [0, 0, 0.95, 0.95, 0, 0],
      synergyThemes: { green: 1.5, brown: 1.0 },
    },
    // h36 鸮灵: Each tree: 3 pts at height 1 or 2, else 1. Pattern: [g]-[b/b/g]*-[g] (5 tokens)
    h36: {
      baseA: 20.0,
      baseB: 21.5,
      primaryColor: 3,
      soloGroupBonus: 0,
      scoreColors: [0, 0, 0.55, 1.0, 0, 0],
      synergyThemes: { green: 1.6 },
    },
    // h37 猫灵: 4 pts per connected building group incl singletons. Pattern: [base/red]-[g]-[base/red]*
    h37: {
      baseA: 14.5,
      baseB: 13.5,
      primaryColor: 5, // red
      soloGroupBonus: 1,
      scoreColors: [0, 0.3, 0.3, 0.2, 0, 1.0],
      synergyThemes: { red: 1.5, green: 0.4 },
    },
    // h38 鹳灵: 6 pts per connected group of >=2 buildings (corrected printing).
    h38: {
      baseA: 9.5,
      baseB: 8.5,
      primaryColor: 5,
      soloGroupBonus: 1,
      scoreColors: [0, 0.25, 0.25, 0, 0.2, 1.0],
      synergyThemes: { red: 1.4, yellow: 0.4 },
    },
    // h39 羊灵: 4 pts per mountain of height 2 or 3, incl isolated. Pattern: [g/g]-[g/g/g]* (5 grays)
    h39: {
      baseA: 17.5,
      baseB: 18.5,
      primaryColor: 1, // gray
      soloGroupBonus: 0,
      scoreColors: [0, 1.0, 0, 0, 0, 0],
      synergyThemes: { gray: 1.6 },
    },
    // h40 旱獭灵: Each mountain: 3 pts at height 1 or 2, else 1, incl isolated. Pattern: [g]-[g/g]*-[g] (4 grays)
    h40: {
      baseA: 18.5,
      baseB: 20.0,
      primaryColor: 1,
      soloGroupBonus: 0,
      scoreColors: [0, 1.0, 0, 0, 0, 0],
      synergyThemes: { gray: 1.6 },
    },
    // h41 蜻蜓灵: 7 pts per connected group of >=2 water tokens.
    // On Side A river (1 group) = only 7 pts! On Side B 2-blue corner cuts = 21–28 pts!
    h41: {
      baseA: 7.5,
      baseB: 21.5,
      primaryColor: 0, // blue
      soloGroupBonus: 1,
      scoreColors: [1.0, 0, 0.35, 0.35, 0, 0],
      synergyThemes: { blue: 1.6, green: 0.7 },
    },
    // h42 龟灵: 2 pts per water token. Pattern: [gray/gray]-[blue]*-[blue] (4 tokens)
    h42: {
      baseA: 19.0,
      baseB: 19.0,
      primaryColor: 0,
      soloGroupBonus: 0,
      scoreColors: [1.0, 0.45, 0, 0, 0, 0],
      synergyThemes: { blue: 1.5, gray: 0.5 },
    },
  };

  var CARD_META = Object.create(null);
  (function initCardMeta() {
    var ids = Object.keys(E.CARDS);
    for (var i = 0; i < ids.length; i++) {
      var id = ids[i];
      var def = E.CARDS[id];
      var pat = def.pattern;
      var patLen = pat.length;
      var reqCodes = new Uint8Array(patLen);
      var targetPos = 0;
      var effort = 0;
      var colorCounts = new Uint8Array(6); // exact token demand per color
      var hasBaseRed = false;
      var maxReqHeight = 1;

      for (var k = 0; k < patLen; k++) {
        var st = pat[k].stack;
        reqCodes[k] = encodeRequiredStack(st);
        if (pat[k].animal) targetPos = k;
        effort += st.length;
        if (st.length > maxReqHeight) maxReqHeight = st.length;
        if (st.length === 2 && st[0] === 'base' && st[1] === 'red') {
          hasBaseRed = true;
          colorCounts[5] += 1;
        } else {
          for (var s = 0; s < st.length; s++) {
            colorCounts[COLOR_INDEX[st[s]]] += 1;
          }
        }
      }

      var rawPlacements = E.patternPlacements(id, null, { allowMirror: false });
      var pCount = rawPlacements.length;
      var flatTargets = new Uint8Array(pCount);
      var flatCells = new Uint8Array(pCount * patLen);
      for (var p = 0; p < pCount; p++) {
        flatTargets[p] = rawPlacements[p].target;
        var cs = rawPlacements[p].cells;
        for (var c = 0; c < patLen; c++) {
          flatCells[p * patLen + c] = cs[c];
        }
      }

      var rawPlacementsMir = E.patternPlacements(id, null, { allowMirror: true });
      var pCountMir = rawPlacementsMir.length;
      var flatTargetsMir = new Uint8Array(pCountMir);
      var flatCellsMir = new Uint8Array(pCountMir * patLen);
      for (var pm = 0; pm < pCountMir; pm++) {
        flatTargetsMir[pm] = rawPlacementsMir[pm].target;
        var csm = rawPlacementsMir[pm].cells;
        for (var cm = 0; cm < patLen; cm++) {
          flatCellsMir[pm * patLen + cm] = csm[cm];
        }
      }

      CARD_META[id] = {
        id: id,
        spirit: !!def.spirit,
        whisper: !!def.whisper,
        points: def.points,
        maxPoints: def.whisper ? 10 : def.points[def.points.length - 1],
        firstPoints: def.whisper ? 4 : def.points[0],
        patLen: patLen,
        reqCodes: reqCodes,
        targetPos: targetPos,
        effort: effort,
        colorCounts: colorCounts,
        hasBaseRed: hasBaseRed,
        maxReqHeight: maxReqHeight,
        theme: def.theme,
        pCount: pCount,
        flatTargets: flatTargets,
        flatCells: flatCells,
        pCountMir: pCountMir,
        flatTargetsMir: flatTargetsMir,
        flatCellsMir: flatCellsMir,
      };
    }
  })();

  /* =========================================================================
     5. Fast Habitat Matching & Cost Queries on Encoded Boards
     ========================================================================= */
  function bestCardHabitatFast(codes, cubeMask, cardId, ctx) {
    var meta = CARD_META[cardId];
    var useMirror = ctx && ctx.allowMirror;
    var blockMask = ctx && ctx.blockedMask ? ctx.blockedMask : 0;
    var lockMask = ctx && ctx.lockedMask ? ctx.lockedMask : cubeMask;
    var targetOccMask = meta.whisper
      ? ((ctx && ctx.whisperMask) || 0) | ((ctx && ctx.sanctuaryCellMask) || 0) | blockMask
      : cubeMask | ((ctx && ctx.sanctuaryCellMask) || 0) | blockMask;
    var pCount = useMirror ? meta.pCountMir : meta.pCount;
    var patLen = meta.patLen;
    var reqCodes = meta.reqCodes;
    var flatTargets = useMirror ? meta.flatTargetsMir : meta.flatTargets;
    var flatCells = useMirror ? meta.flatCellsMir : meta.flatCells;

    var bestCost = 99;
    var secondCost = 99;
    var readyCount = 0;
    var bestTarget = -1;

    for (var p = 0; p < pCount; p++) {
      var target = flatTargets[p];
      if ((targetOccMask & (1 << target)) !== 0) continue;

      var base = p * patLen;
      var totalCost = 0;
      for (var k = 0; k < patLen; k++) {
        var cell = flatCells[base + k];
        if ((blockMask & (1 << cell)) !== 0) {
          totalCost = 99;
          break;
        }
        var sc = codes[cell];
        var rq = reqCodes[k];
        var c = STACK_COST_TABLE[sc * 16 + rq];
        if (c >= 99) {
          totalCost = 99;
          break;
        }
        if (c > 0 && (lockMask & (1 << cell)) !== 0) {
          totalCost = 99;
          break;
        }
        totalCost += c;
        if (totalCost > 0 && totalCost >= secondCost) {
          totalCost = 99;
          break;
        }
      }
      if (totalCost === 0) readyCount++;
      if (totalCost < bestCost) {
        secondCost = bestCost;
        bestCost = totalCost;
        bestTarget = target;
      } else if (totalCost < secondCost) {
        secondCost = totalCost;
      }
    }

    return {
      minCost: bestCost,
      secondCost: secondCost,
      readyCount: readyCount,
      bestTarget: bestTarget,
    };
  }

  function findFirstReadyTargetFast(codes, cubeMask, cardId, ctx) {
    var meta = CARD_META[cardId];
    var useMirror = ctx && ctx.allowMirror;
    var blockMask = ctx && ctx.blockedMask ? ctx.blockedMask : 0;
    var targetOccMask = meta.whisper
      ? ((ctx && ctx.whisperMask) || 0) | ((ctx && ctx.sanctuaryCellMask) || 0) | blockMask
      : cubeMask | ((ctx && ctx.sanctuaryCellMask) || 0) | blockMask;
    var pCount = useMirror ? meta.pCountMir : meta.pCount;
    var patLen = meta.patLen;
    var reqCodes = meta.reqCodes;
    var flatTargets = useMirror ? meta.flatTargetsMir : meta.flatTargets;
    var flatCells = useMirror ? meta.flatCellsMir : meta.flatCells;

    for (var p = 0; p < pCount; p++) {
      var target = flatTargets[p];
      if ((targetOccMask & (1 << target)) !== 0) continue;
      var base = p * patLen;
      var ok = true;
      for (var k = 0; k < patLen; k++) {
        var cell = flatCells[base + k];
        if ((blockMask & (1 << cell)) !== 0) {
          ok = false;
          break;
        }
        var sc = codes[cell];
        if (STACK_COST_TABLE[sc * 16 + reqCodes[k]] !== 0) {
          ok = false;
          break;
        }
      }
      if (ok) return target;
    }
    return -1;
  }

  // Public compatibility helper
  function bestCardHabitatInfo(board, cubes, cardId) {
    var codes = encodeBoard(board);
    var cubeMask = encodeCubesMask(cubes);
    var res = bestCardHabitatFast(codes, cubeMask, cardId);
    return {
      minCost: res.minCost,
      secondCost: res.secondCost,
      readyCount: res.readyCount,
    };
  }

  function nextCardPointGain(cardEntry) {
    var meta = CARD_META[cardEntry.id];
    if (cardEntry.placed >= meta.points.length) return 0;
    var prev = cardEntry.placed > 0 ? meta.points[cardEntry.placed - 1] : 0;
    return meta.points[cardEntry.placed] - prev;
  }

  /* =========================================================================
     6. Exact Zero-Allocation Fast Scorer (100% Identical to HarmoniesEngine)
     ========================================================================= */
  function spiritScoreFast(cardId, codes, blueMask, grayMask, greenMask, yellowMask, buildingMask) {
    var rem, comp, sz, sum, idx, h;
    if (cardId === 'h33') {
      sum = 0;
      rem = yellowMask;
      while (rem !== 0) {
        comp = expandComponent(rem & -rem, rem);
        rem ^= comp;
        sum += popcount(comp) >= 3 ? 10 : 2;
      }
      return sum;
    }
    if (cardId === 'h34') {
      return 5 * countComponents(yellowMask);
    }
    if (cardId === 'h35' || cardId === 'h39') {
      rem = cardId === 'h35' ? greenMask : grayMask;
      sum = 0;
      while (rem !== 0) {
        var b1 = rem & -rem;
        rem ^= b1;
        idx = 31 - Math.clz32(b1);
        if (STACK_HEIGHT[codes[idx]] >= 2) sum += 4;
      }
      return sum;
    }
    if (cardId === 'h36' || cardId === 'h40') {
      rem = cardId === 'h36' ? greenMask : grayMask;
      sum = 0;
      while (rem !== 0) {
        var b2 = rem & -rem;
        rem ^= b2;
        idx = 31 - Math.clz32(b2);
        h = STACK_HEIGHT[codes[idx]];
        sum += h <= 2 ? 3 : 1;
      }
      return sum;
    }
    if (cardId === 'h37') {
      return 4 * countComponents(buildingMask);
    }
    if (cardId === 'h38') {
      sum = 0;
      rem = buildingMask;
      while (rem !== 0) {
        comp = expandComponent(rem & -rem, rem);
        rem ^= comp;
        if (popcount(comp) >= 2) sum += 6;
      }
      return sum;
    }
    if (cardId === 'h41') {
      sum = 0;
      rem = blueMask;
      while (rem !== 0) {
        comp = expandComponent(rem & -rem, rem);
        rem ^= comp;
        if (popcount(comp) >= 2) sum += 7;
      }
      return sum;
    }
    if (cardId === 'h42') {
      return 2 * popcount(blueMask);
    }
    return 0;
  }

  // Pre-allocated scratch buffers for fast evaluation (safe because JS is single-threaded)
  var _compSize = new Uint8Array(NUM_CELLS);

  /* =========================================================================
     7. Master Board Evaluator: Real Score + Side B Islands + 10 Spirits + Horizon
     ========================================================================= */
  function evaluateFast(codes, cubeMask, cards, boardSide, ctx) {
    var blueMask = 0;
    var grayMask = 0;
    var brownMask = 0;
    var greenMask = 0;
    var yellowMask = 0;
    var redMask = 0;
    var buildingMask = 0;
    var emptyMask = 0;
    var blockedMask = ctx.blockedMask || 0;
    var nonBaseOccupiedMask = ctx.nonBaseOccupiedMask || 0;
    var whisperMask = ctx.whisperMask || 0;
    var i, sc, top, h, bit, rem, comp, sz;

    for (i = 0; i < NUM_CELLS; i++) {
      bit = 1 << i;
      if ((blockedMask & bit) !== 0) continue;
      if ((nonBaseOccupiedMask & bit) !== 0) {
        // Sanctuary or non-base sanctuary prefix: still contribute top color for neighbor checks
        var nbTop = ctx.nonBaseTopColors && ctx.nonBaseTopColors[i];
        if (nbTop === 0) blueMask |= bit;
        else if (nbTop === 1) grayMask |= bit;
        else if (nbTop === 2) brownMask |= bit;
        else if (nbTop === 3) greenMask |= bit;
        else if (nbTop === 4) yellowMask |= bit;
        else if (nbTop === 5) redMask |= bit;
        continue;
      }
      sc = codes[i];
      if (sc === 0) {
        emptyMask |= bit;
      } else {
        top = STACK_TOP[sc];
        if (top === 0) blueMask |= bit;
        else if (top === 1) grayMask |= bit;
        else if (top === 2) brownMask |= bit;
        else if (top === 3) greenMask |= bit;
        else if (top === 4) yellowMask |= bit;
        else {
          redMask |= bit;
          if (STACK_IS_BUILDING[sc]) buildingMask |= bit;
        }
      }
    }

    var ownGreenMask = greenMask & ~nonBaseOccupiedMask;
    var ownGrayMask = grayMask & ~nonBaseOccupiedMask;
    var ownYellowMask = yellowMask & ~nonBaseOccupiedMask;
    var ownBlueMask = blueMask & ~nonBaseOccupiedMask;
    var ownBuildingMask = buildingMask & ~nonBaseOccupiedMask;

    var emptyCount = popcount(emptyMask);
    var isFinalTurn = ctx.isFinalTurn || emptyCount <= 2;
    var futureFactor = isFinalTurn
      ? 0.0
      : ctx.estTurnsLeft <= 1
      ? 0.35
      : ctx.estTurnsLeft === 2
      ? 0.72
      : 1.0;

    // Side D irrigation mask: 6 initial ordinary cells + any cell adjacent to blue top token
    var irrigatedMask = ALL_MASK;
    if (boardSide === 'D') {
      irrigatedMask = SIDE_D_ORDINARY_MASK;
      rem = blueMask;
      while (rem !== 0) {
        bit = rem & -rem;
        rem ^= bit;
        irrigatedMask |= NB_MASK[31 - Math.clz32(bit)];
      }
    }

    // --- A. Exact Real Engine Score ---
    // 1. Trees
    var treesScore = 0;
    var dryTreesPotential = 0;
    var treeTbl = boardSide === 'D' ? HEIGHT_SCORE_D : HEIGHT_SCORE;
    rem = ownGreenMask;
    while (rem !== 0) {
      bit = rem & -rem;
      rem ^= bit;
      i = 31 - Math.clz32(bit);
      if (boardSide === 'D' && (irrigatedMask & bit) === 0) {
        if ((NB_MASK[i] & emptyMask) !== 0) dryTreesPotential += treeTbl[STACK_HEIGHT[codes[i]]];
      } else {
        treesScore += treeTbl[STACK_HEIGHT[codes[i]]];
      }
    }

    // 2. Mountains (must be adjacent to another mountain top)
    var mountainsScore = 0;
    rem = ownGrayMask;
    while (rem !== 0) {
      bit = rem & -rem;
      rem ^= bit;
      i = 31 - Math.clz32(bit);
      if ((NB_MASK[i] & grayMask) !== 0) {
        mountainsScore += HEIGHT_SCORE[STACK_HEIGHT[codes[i]]];
      }
    }

    // 3. Fields (connected yellow groups of size >= 2)
    var fieldsScore = 0;
    var yellowGroupCount = 0;
    var yellowSize2Count = 0;
    var yellowSize3Count = 0;
    var yellowOver3Excess = 0;
    rem = ownYellowMask;
    while (rem !== 0) {
      comp = expandComponent(rem & -rem, rem);
      rem ^= comp;
      sz = popcount(comp);
      yellowGroupCount++;
      if (sz >= 2) {
        if (boardSide === 'D') {
          if ((comp & irrigatedMask) !== 0) fieldsScore += 6;
        } else {
          fieldsScore += 5;
        }
      }
      if (sz === 2) yellowSize2Count++;
      else if (sz === 3) yellowSize3Count++;
      else if (sz > 3) {
        yellowSize3Count++;
        yellowOver3Excess += sz - 3;
      }
    }

    // 4. Buildings (A/B/D: >=3 distinct top colors -> 5; Side C: >=4 -> 8)
    var buildingsScore = 0;
    var nearBuildings = 0;
    var bReq = boardSide === 'C' ? 4 : 3;
    var bPts = boardSide === 'C' ? 8 : 5;
    rem = ownBuildingMask;
    while (rem !== 0) {
      bit = rem & -rem;
      rem ^= bit;
      i = 31 - Math.clz32(bit);
      var nb = NB_MASK[i];
      var colorBits = 0;
      if (nb & blueMask) colorBits |= 1;
      if (nb & grayMask) colorBits |= 2;
      if (nb & brownMask) colorBits |= 4;
      if (nb & greenMask) colorBits |= 8;
      if (nb & yellowMask) colorBits |= 16;
      if (nb & redMask) colorBits |= 32;
      var distColors = popcount(colorBits);
      if (distColors >= bReq) buildingsScore += bPts;
      else if (distColors === bReq - 1 && (nb & emptyMask) !== 0) nearBuildings++;
    }

    // 5. Water (Side B islands vs Sides A/C/D river)
    var waterScore = 0;
    var islandCount = 0;
    var nonWaterMask = (ALL_MASK ^ blockedMask) & ~ownBlueMask;
    if (boardSide === 'B') {
      // Compute exact island count AND per-cell island sizes in a single pass
      rem = nonWaterMask;
      while (rem !== 0) {
        comp = expandComponent(rem & -rem, rem);
        rem ^= comp;
        sz = popcount(comp);
        islandCount++;
        var cm = comp;
        while (cm !== 0) {
          bit = cm & -cm;
          cm ^= bit;
          _compSize[31 - Math.clz32(bit)] = sz;
        }
      }
      waterScore = 5 * islandCount;
    } else {
      var rLen = riverDiameter(ownBlueMask);
      waterScore = RIVER_SCORE[rLen < 6 ? rLen : 6] + 4 * (rLen > 6 ? rLen - 6 : 0);
    }

    // 6. Animals, Spirits, Whispers, Completed Sanctuaries
    var animalsScore = 0;
    var spiritsScore = 0;
    var spiritId = null;
    var spiritPlaced = false;
    var incompleteAnimals = 0;

    for (i = 0; i < cards.length; i++) {
      var entry = cards[i];
      var cMeta = CARD_META[entry.id];
      if (cMeta.spirit) {
        spiritId = entry.id;
        if (entry.placed > 0) {
          spiritPlaced = true;
          spiritsScore += spiritScoreFast(
            entry.id,
            codes,
            ownBlueMask,
            ownGrayMask,
            ownGreenMask,
            ownYellowMask,
            ownBuildingMask
          );
        }
      } else if (!cMeta.whisper) {
        if (entry.placed > 0) {
          animalsScore += cMeta.points[entry.placed - 1];
        }
        if (entry.placed < cMeta.points.length) {
          incompleteAnimals++;
        }
      }
    }

    var whispersScore = 0;
    if (whisperMask !== 0) {
      var sharedW = popcount(whisperMask & cubeMask);
      var loneW = popcount(whisperMask & ~cubeMask);
      whispersScore = sharedW * 5 + loneW * 2;
    }

    var sanctuariesScore = 0;
    if (ctx.completedSanctuaries && ctx.completedSanctuaries.length > 0) {
      for (i = 0; i < ctx.completedSanctuaries.length; i++) {
        var cs = ctx.completedSanctuaries[i];
        var sNb = NB_MASK[cs.cell];
        var matchMask = 0;
        for (var bc = 0; bc < 2; bc++) {
          var colIdx = cs.bonusIndices[bc];
          if (colIdx === 0) matchMask |= sNb & blueMask;
          else if (colIdx === 1) matchMask |= sNb & grayMask;
          else if (colIdx === 2) matchMask |= sNb & brownMask;
          else if (colIdx === 3) matchMask |= sNb & greenMask;
          else if (colIdx === 4) matchMask |= sNb & yellowMask;
          else if (colIdx === 5) matchMask |= sNb & redMask;
        }
        sanctuariesScore += popcount(matchMask) * 3;
      }
    }

    var realTotal =
      treesScore +
      mountainsScore +
      fieldsScore +
      buildingsScore +
      waterScore +
      animalsScore +
      spiritsScore +
      whispersScore +
      sanctuariesScore;

    // Base score: 1 real point = 10.0 eval units
    var value = realTotal * 10.0 + (spiritId && !ctx.isFinalTurn ? animalsScore * 3 : 0);

    // Tie-breaker gentle nudge: more animal cubes (non-spirit) breaks score ties
    var animalCubeCount = popcount(cubeMask) - (spiritPlaced ? 1 : 0);
    value += animalCubeCount * 0.15;

    // Once the round is over there is no value in reserving future cuts.
    // During search partial positions still need the score of ready habitats.
    if (ctx.isFinalTurn) {
      for (var ci = 0; ci < cards.length; ci++) {
        var card = cards[ci];
        if (CARD_META[card.id].whisper) continue;
        if (card.placed >= CARD_META[card.id].points.length) continue;
        if (findFirstReadyTargetFast(codes, cubeMask, card.id, ctx) >= 0) {
          var settled = cloneCardsShallow(cards);
          var done = settleGreedyFast(codes, cubeMask, settled, boardSide, ctx);
          return evaluateFast(codes, done, settled, boardSide, ctx);
        }
      }
      return value;
    }

    // Side D dry-tree irrigation potential bonus
    if (boardSide === 'D' && futureFactor > 0) {
      value += dryTreesPotential * 2.2 * futureFactor;
      value += popcount(irrigatedMask & (emptyMask | ownGreenMask | ownYellowMask)) * 1.6 * futureFactor;
    }

    // --- B. Habitat Progress for Incomplete Animal Cards & Spirit Activation ---
    var spiritMinCost = 99;
    var projectedSpiritPts = 0;

    if (spiritId !== null) {
      projectedSpiritPts = spiritPlaced
        ? spiritsScore
        : spiritScoreFast(
            spiritId,
            codes,
            ownBlueMask,
            ownGrayMask,
            ownGreenMask,
            ownYellowMask,
            ownBuildingMask
          );

      if (!spiritPlaced) {
        var spInfo = bestCardHabitatFast(codes, cubeMask, spiritId, ctx);
        spiritMinCost = spInfo.minCost;
        // Until activation, discount speculative points and charge for work
        // remaining. No progress credit is carried into final scoring.
        if (spiritMinCost === 0) {
          value += projectedSpiritPts * 10;
        } else if (futureFactor > 0) {
          var effort = CARD_META[spiritId].effort;
          var cost = Math.min(effort + 1, spiritMinCost);
          value += ((cost <= effort ? projectedSpiritPts * 5 : 0) - cost * 23) * futureFactor;
        }
      }
    }

    for (i = 0; i < cards.length; i++) {
      var cEntry = cards[i];
      var cm = CARD_META[cEntry.id];
      if (cm.spirit || cEntry.placed >= cm.points.length) continue;

      var hInfo = bestCardHabitatFast(codes, cubeMask, cEntry.id, ctx);
      var gain = cm.whisper ? 4.2 : nextCardPointGain(cEntry);
      var completesCard = cEntry.placed + 1 === cm.points.length;

      if (hInfo.minCost === 0) {
        value += gain * 9.4 + (completesCard ? 10 * futureFactor + 3 : 4);
      } else if (futureFactor > 0) {
        if (hInfo.minCost === 1) {
          value += gain * 4.5 * futureFactor + (completesCard ? 4 * futureFactor : 0);
        } else if (hInfo.minCost === 2) {
          value += gain * 1.9 * futureFactor;
        } else if (hInfo.minCost === 3) {
          value += gain * 0.7 * futureFactor;
        } else if (hInfo.minCost >= 99) {
          value -= 10 * futureFactor;
        }

        // Second viable habitat bonus for multi-cube animal cards
        var remCubes = cm.points.length - cEntry.placed;
        if (remCubes >= 2 && hInfo.secondCost <= 2) {
          var nextGain2 =
            cEntry.placed + 1 < cm.points.length
              ? cm.points[cEntry.placed + 1] - cm.points[cEntry.placed]
              : gain;
          value +=
            nextGain2 *
            (hInfo.secondCost === 0 ? 2.8 : hInfo.secondCost === 1 ? 1.3 : 0.45) *
            futureFactor;
        }
      }
    }

    // --- C. Side B Island Layout Lookahead, Reservation & Interior Optimization ---
    if (boardSide === 'B') {
      var nonBlueOccupiedMask = (ALL_MASK ^ emptyMask) & ~blueMask;
      var reservedIslandMask = 0;
      var startedCutWaterMask = 0;
      var blueCount = popcount(blueMask);
      var hasH41 = spiritId === 'h41';
      var hasH42 = spiritId === 'h42';
      var hasH34 = spiritId === 'h34';
      var hasH33 = spiritId === 'h33';
      var hasH37 = spiritId === 'h37';
      var hasH39or40 = spiritId === 'h39' || spiritId === 'h40';

      if (futureFactor > 0) {
        var oneAwayCellsMask = 0;
        var intactCornerCuts = 0;
        var templateBonus = 0;

        for (i = 0; i < ISLAND_CUTS.length; i++) {
          var cut = ISLAND_CUTS[i];
          // Viable iff no non-blue token blocks cut boundary and island land isn't fully drowned
          if ((cut.waterMask & nonBlueOccupiedMask) !== 0) continue;
          if ((cut.islandMask & blueMask) !== 0) continue;

          var missingMask = cut.waterMask & ~blueMask;
          var missing = popcount(missingMask);
          var have = cut.waterCount - missing;

          if (missing === 0) {
            // Completed cut — its interior is already separated!
            reservedIslandMask |= cut.islandMask;
            continue;
          }

          if (have === 0) {
            if (cut.kind === 'corner' && emptyCount >= 7 && blueCount < 8) {
              intactCornerCuts++;
              reservedIslandMask |= cut.islandMask;
            }
            continue;
          }

          // Actively started cut (have >= 1 blue on boundary!)
          reservedIslandMask |= cut.islandMask;
          startedCutWaterMask |= missingMask;

          if (missing === 1) {
            // 1 blue token away from completing this +5 pt island!
            var alreadyCounted = (oneAwayCellsMask & missingMask) !== 0;
            oneAwayCellsMask |= missingMask;
            var cutReward = (alreadyCounted ? 14 : 26) * cut.weight;
            // Extra bonus for tip cuts sharing two blues from corner cuts (5 pts for 1 blue!)
            if (cut.kind === 'tip') cutReward += 10;
            if (cut.islandSize >= 2) cutReward += 4;

            // h41 Dragonfly Spirit interaction on completing this cut!
            if (hasH41) {
              var missCell = 31 - Math.clz32(missingMask);
              var adjBlue = NB_MASK[missCell] & blueMask;
              // Count distinct qualifying bodies, including connections outside
              // this hex's neighborhood. A singleton has no points to lose.
              var touching = adjBlue, mergedGroups = 0;
              while (touching) {
                var body = expandComponent(touching & -touching, blueMask);
                if (popcount(body) >= 2) mergedGroups++;
                touching &= ~body;
              }
              if (mergedGroups >= 2) {
                // Completing this cut would merge two blue groups (-7 spirit pts!)
                cutReward -= spiritPlaced ? 34 : 20;
              } else if (cut.waterCount === 2 && mergedGroups === 0 && adjBlue !== 0) {
                // Completes an isolated 2-blue corner cut (+5 island + 7 spirit = +12 pts!)
                cutReward += spiritPlaced ? 26 : 16;
              }
            }
            templateBonus += cutReward;
          } else if (missing === 2 && emptyCount >= 5) {
            templateBonus += (cut.kind === 'tip' ? 12 : 9) * cut.weight;
          }
        }

        // Cap stacked template optimism slightly so real completed islands always beat partial ones
        if (templateBonus > 72) templateBonus = 72 + (templateBonus - 72) * 0.4;
        value += templateBonus * futureFactor;

        // Small reservation bonus for keeping 2-blue corner cuts intact early
        value += Math.min(4, intactCornerCuts) * 3.8 * futureFactor;

        // Dynamic 1-blue-away cut-vertex check for emergent non-template splits
        if (blueMask !== 0 && emptyCount >= 4) {
          var adjEmptyToBlue = 0;
          rem = blueMask;
          while (rem !== 0) {
            bit = rem & -rem;
            rem ^= bit;
            adjEmptyToBlue |= NB_MASK[31 - Math.clz32(bit)];
          }
          adjEmptyToBlue &= emptyMask & ~oneAwayCellsMask;
          var extraCuts = 0;
          rem = adjEmptyToBlue;
          while (rem !== 0) {
            bit = rem & -rem;
            rem ^= bit;
            var newIslands = countComponents(nonWaterMask ^ bit);
            if (newIslands > islandCount) {
              extraCuts += (newIslands - islandCount) * 20;
              if (extraCuts >= 36) break;
            }
          }
          value += extraCuts * futureFactor;
        }
      }

      // Penalize drowning corner cells with blue (destroys cheapest 2-token +5 island!)
      var drownedCorners = blueMask & CORNER_MASK & ~cubeMask;
      if (drownedCorners !== 0) {
        value -= popcount(drownedCorners) * (hasH42 ? 8 : 16);
      }

      // Penalize useless interior blue tokens that neither border multiple islands nor advance cuts
      if (blueCount > 0 && !hasH42) {
        rem = blueMask & ~cubeMask;
        while (rem !== 0) {
          bit = rem & -rem;
          rem ^= bit;
          i = 31 - Math.clz32(bit);
          var nbNonWater = NB_MASK[i] & nonWaterMask;
          // If removing this blue would NOT reduce island count and it's not part of a started cut
          if (nbNonWater !== 0 && countComponents(nonWaterMask | bit) === islandCount) {
            if ((NB_MASK[i] & startedCutWaterMask) === 0 && (bit & CORNER_MASK) === 0) {
              // Mildly discourage wasted redundant blue unless helping h41 pair
              if (!hasH41 || (NB_MASK[i] & blueMask) === 0) {
                value -= 5.5;
              }
            }
          }
        }
      }

      // Optimize terrain INSIDE small islands (1-cell & reserved 1-cell islands!)
      var tinyLandMask = nonWaterMask & ~emptyMask;
      rem = tinyLandMask;
      while (rem !== 0) {
        bit = rem & -rem;
        rem ^= bit;
        i = 31 - Math.clz32(bit);
        var isOneCellIsland = _compSize[i] === 1;
        var isReservedCorner =
          !isOneCellIsland &&
          ((bit & (CORNER_MASK | TIP_MASK)) !== 0) &&
          ((bit & reservedIslandMask) !== 0);

        if (isOneCellIsland || isReservedCorner) {
          sc = codes[i];
          top = STACK_TOP[sc];
          var hasCube = (cubeMask & bit) !== 0;
          var w = isOneCellIsland ? 1.0 : 0.55;

          // Trees shine on 1-cell islands (no land neighbors needed, up to 7 pts!)
          if (top === 3 || (top === 2 && !hasCube)) {
            value += 3.2 * w;
          } else if (top === 4) {
            // Yellow on 1-cell island: AWESOME with h34 (+5 pts safely isolated!), DEAD without h33/h34!
            if (hasH34) value += 4.5 * w;
            else if (!hasH33 && !hasCube) value -= 11.0 * w;
          } else if (top === 1) {
            // Gray on 1-cell island: valid with h39/h40 (isolated mountains score!), DEAD otherwise!
            if (hasH39or40) value += 2.5 * w;
            else if (!hasCube) value -= 11.0 * w;
          } else if (top === 5) {
            // Building on 1-cell island: surrounded only by water (<=1 color) -> 0 base pts!
            if (hasH37 && STACK_IS_BUILDING[sc]) value += 3.0 * w;
            else if (!hasCube) value -= 10.5 * w;
          }
        }
      }
    } else {
      // Side A / C / D river shaping: keep river linear, avoid wasteful 3-neighbor blue clumps
      if (ownBlueMask !== 0 && futureFactor > 0) {
        var blueGroupsA = countComponents(ownBlueMask);
        if (blueGroupsA >= 2 && spiritId !== 'h41' && boardSide !== 'D') {
          // Encourage merging river pieces rather than scattered disconnected water
          value -= (blueGroupsA - 1) * 4.5 * futureFactor;
        }
        rem = ownBlueMask;
        while (rem !== 0) {
          bit = rem & -rem;
          rem ^= bit;
          i = 31 - Math.clz32(bit);
          var bAdj = popcount(NB_MASK[i] & ownBlueMask);
          if (bAdj >= 3) value -= 3.2;
        }
      }
    }

    // --- D. Dedicated 10-Spirit Terrain Shaping ---
    if (spiritId !== null && (spiritPlaced || (spiritMinCost <= 3 && futureFactor > 0))) {
      var spWeight = spiritPlaced ? 1.0 : spiritMinCost <= 1 ? 0.85 : spiritMinCost === 2 ? 0.55 : 0.3;
      var spFut = spWeight * futureFactor;

      if (spiritId === 'h33') {
        // 狮灵: Grow size-2 yellow groups to size 3 (+8 spirit!), NEVER waste yellows above size 3!
        value -= yellowOver3Excess * 8.5 * spWeight;
        if (spFut > 0) {
          rem = yellowMask;
          while (rem !== 0) {
            comp = expandComponent(rem & -rem, rem);
            rem ^= comp;
            sz = popcount(comp);
            if (sz === 2) {
              // Check if adjacent to empty cell (ready to grow to size 3 = +8 pts!)
              var compNb = 0;
              var cc = comp;
              while (cc !== 0) {
                bit = cc & -cc;
                cc ^= bit;
                compNb |= NB_MASK[31 - Math.clz32(bit)];
              }
              if ((compNb & emptyMask) !== 0) value += 22 * spFut;
            } else if (sz === 1) {
              if ((NB_MASK[31 - Math.clz32(comp)] & emptyMask) !== 0) value += 5 * spFut;
            }
          }
        }
      } else if (spiritId === 'h34') {
        // 蝶灵: Keep yellow groups separated (size 1 or 2 = 5.0 pts/tok!), penalize size >= 3!
        rem = yellowMask;
        while (rem !== 0) {
          comp = expandComponent(rem & -rem, rem);
          rem ^= comp;
          sz = popcount(comp);
          if (sz >= 3) value -= (sz - 2) * 14 * spWeight;
        }
      } else if (spiritId === 'h35') {
        // 鹿灵: Love brown trunks (height 1/2) -> become 2/3-tall trees (+4 spirit + 3/7 base)!
        if (spFut > 0) {
          rem = brownMask & ~cubeMask;
          while (rem !== 0) {
            bit = rem & -rem;
            rem ^= bit;
            h = STACK_HEIGHT[codes[31 - Math.clz32(bit)]];
            value += (h === 2 ? 14 : 9) * spFut;
          }
        }
      } else if (spiritId === 'h36') {
        // 鸮灵: Love height 1-2 trees (+3 spirit!); discourage extra height-3 trees once active
        if (spiritPlaced) {
          rem = greenMask;
          while (rem !== 0) {
            bit = rem & -rem;
            rem ^= bit;
            if (STACK_HEIGHT[codes[31 - Math.clz32(bit)]] === 3) {
              // Height 3 drops spirit from +3 to +1; mild efficiency nudge
              value -= 3.5;
            }
          }
        }
        if (spFut > 0) {
          // Single brown is good for height-2 tree, double brown less efficient once spirit active
          rem = brownMask & ~cubeMask;
          while (rem !== 0) {
            bit = rem & -rem;
            rem ^= bit;
            h = STACK_HEIGHT[codes[31 - Math.clz32(bit)]];
            value += (h === 1 ? 6 : spiritPlaced ? -2 : 4) * spFut;
          }
        }
      } else if (spiritId === 'h37') {
        // 猫灵: Separate 2-high buildings (+4 each); penalize adjacent buildings merging groups!
        rem = buildingMask;
        while (rem !== 0) {
          comp = expandComponent(rem & -rem, rem);
          rem ^= comp;
          sz = popcount(comp);
          if (sz >= 2) value -= (sz - 1) * 14 * spWeight;
        }
      } else if (spiritId === 'h38') {
        // 鹳灵: Pairs of adjacent buildings (+6 per pair); reward singleton building with buildable neighbor
        rem = buildingMask;
        while (rem !== 0) {
          comp = expandComponent(rem & -rem, rem);
          rem ^= comp;
          sz = popcount(comp);
          if (sz === 1 && spFut > 0) {
            var bIdx = 31 - Math.clz32(comp);
            var buildableMask = emptyMask | ((grayMask | brownMask | redMask) & ~buildingMask & ~cubeMask);
            if ((NB_MASK[bIdx] & buildableMask) !== 0) value += 16 * spFut;
          } else if (sz >= 3) {
            value -= (sz - 2) * 10 * spWeight;
          }
        }
      } else if (spiritId === 'h39') {
        // 羊灵: Height 2/3 mountains (+4 each, even isolated); love stacking grays!
        if (spFut > 0) {
          rem = grayMask & ~cubeMask;
          while (rem !== 0) {
            bit = rem & -rem;
            rem ^= bit;
            h = STACK_HEIGHT[codes[31 - Math.clz32(bit)]];
            if (h === 1) value += 9 * spFut;
            else if (h === 2) value += 5 * spFut;
          }
        }
      } else if (spiritId === 'h40') {
        // 旱獭灵: Height 1/2 mountains (+3 each, even isolated); discourage height-3 once active
        if (spiritPlaced) {
          rem = grayMask;
          while (rem !== 0) {
            bit = rem & -rem;
            rem ^= bit;
            if (STACK_HEIGHT[codes[31 - Math.clz32(bit)]] === 3) value -= 3.5;
          }
        }
      } else if (spiritId === 'h41') {
        // 蜻蜓灵: Multiple separate size-2+ water groups (+7 each!)
        // Reward size-1 blue with an empty neighbor (ready to become +7 pair!), penalize size >= 3 on Side B!
        rem = blueMask;
        while (rem !== 0) {
          comp = expandComponent(rem & -rem, rem);
          rem ^= comp;
          sz = popcount(comp);
          if (sz === 1 && spFut > 0) {
            var wIdx = 31 - Math.clz32(comp);
            if ((NB_MASK[wIdx] & emptyMask) !== 0) value += 20 * spFut;
          } else if (boardSide === 'B' && sz >= 3) {
            // Avoid merging separate 2-blue island cuts into one giant water blob!
            value -= (sz - 2) * 11 * spWeight;
          }
        }
      }
    }

    // --- E. General Landscape Development Shaping (Scaled by futureFactor!) ---
    if (futureFactor > 0) {
      // Bare brown trunks ready for green canopy (height 2 -> +7 pts, height 1 -> +3 pts)
      rem = brownMask & ~cubeMask;
      while (rem !== 0) {
        bit = rem & -rem;
        rem ^= bit;
        h = STACK_HEIGHT[codes[31 - Math.clz32(bit)]];
        value += (h === 2 ? 12.5 : 5.5) * futureFactor;
      }

      // Mountains: isolated gray with empty neighbor, or height-2 adjacent mountain ready for height 3 (+4 pts)
      rem = grayMask;
      while (rem !== 0) {
        bit = rem & -rem;
        rem ^= bit;
        i = 31 - Math.clz32(bit);
        h = STACK_HEIGHT[codes[i]];
        var adjG = (NB_MASK[i] & grayMask) !== 0;
        if (!adjG && (NB_MASK[i] & emptyMask) !== 0) {
          value += h * 3.8 * futureFactor;
        } else if (adjG && h === 2 && (cubeMask & bit) === 0 && spiritId !== 'h40') {
          value += 5.0 * futureFactor;
        }
      }

      // Fields: singleton yellow with empty neighbor (halfway to +5 field!)
      rem = yellowMask;
      while (rem !== 0) {
        bit = rem & -rem;
        rem ^= bit;
        i = 31 - Math.clz32(bit);
        if ((NB_MASK[i] & yellowMask) === 0 && (NB_MASK[i] & emptyMask) !== 0) {
          value += (spiritId === 'h34' ? 2.0 : 8.0) * futureFactor;
        }
      }

      // Buildings: 1-high red waiting for top red, or 2-high red with 2 neighbor colors waiting for 3rd
      var singleRedMask = redMask & ~buildingMask & ~cubeMask;
      rem = singleRedMask;
      while (rem !== 0) {
        bit = rem & -rem;
        rem ^= bit;
        i = 31 - Math.clz32(bit);
        var nbR = NB_MASK[i];
        var rc = 0;
        if (nbR & blueMask) rc++;
        if (nbR & grayMask) rc++;
        if (nbR & brownMask) rc++;
        if (nbR & greenMask) rc++;
        if (nbR & yellowMask) rc++;
        if (nbR & redMask) rc++;
        value += (4.0 + Math.min(3, rc) * 2.2) * futureFactor;
      }
      value += nearBuildings * 8.5 * futureFactor;
    }

    // --- F. Empty Space Conservation & Endgame Timing ---
    if (ctx.isSolo) {
      // In Solo mode, preserving empty spaces gives more turns & much higher final score!
      if (emptyCount > 2) {
        value += emptyCount * 1.45;
      } else {
        value -= 28.0;
      }
    } else if (emptyCount > 4) {
      value += (emptyCount - 4) * 4 + 3;
    } else if (emptyCount === 3 || emptyCount === 4) {
      value += emptyCount * 0.55;
    } else {
      // emptyCount <= 2 triggers final round!
      if (ctx.scoreMargin >= 8) value += 16.0;
      else if (ctx.scoreMargin >= 2) value += 5.0;
      else value -= 22.0;
    }

    return value;
  }

  /* =========================================================================
     8. Fast Greedy Settlement Simulator & Deduplicated Beam Search
     ========================================================================= */
  function settleGreedyFast(codes, cubeMask, cards, boardSide, ctx) {
    var settled = true;
    while (settled) {
      settled = false;
      var bestIdx = -1;
      var bestCell = -1;
      var bestWeight = -1;

      for (var i = 0; i < cards.length; i++) {
        var entry = cards[i];
        var meta = CARD_META[entry.id];
        if (meta.whisper || entry.placed >= meta.points.length) continue;

        var target = findFirstReadyTargetFast(codes, cubeMask, entry.id, ctx);
        if (target === -1) continue;

        var w = meta.spirit ? 100 : nextCardPointGain(entry);
        if (!ctx.isFinalTurn && !meta.spirit && entry.placed + 1 === meta.points.length) w += 5;
        if (w > bestWeight) {
          bestWeight = w;
          bestIdx = i;
          bestCell = target;
        }
      }

      if (bestIdx !== -1) {
        cubeMask |= 1 << bestCell;
        cards[bestIdx].placed += 1;
        settled = true;
      }
    }
    return cubeMask;
  }

  function cloneCardsShallow(cards) {
    var out = new Array(cards.length);
    for (var i = 0; i < cards.length; i++) {
      out[i] = { id: cards[i].id, placed: cards[i].placed };
    }
    return out;
  }

  function makeStateKey(codes, pendingColorCounts) {
    // Compact unique string key for transposition deduplication of 23 stack codes
    var s = '';
    for (var i = 0; i < NUM_CELLS; i++) {
      s += codes[i].toString(16);
    }
    return (
      s +
      '|' +
      pendingColorCounts[0] +
      pendingColorCounts[1] +
      pendingColorCounts[2] +
      pendingColorCounts[3] +
      pendingColorCounts[4] +
      pendingColorCounts[5]
    );
  }

  function searchPendingTokensFast(
    baseCodes,
    cubeMask,
    pendingColors,
    cards,
    boardSide,
    ctx,
    beamWidth
  ) {
    if (pendingColors.length === 0) {
      var k0 = cloneCardsShallow(cards);
      var cm0 = settleGreedyFast(baseCodes, cubeMask, k0, boardSide, ctx);
      return {
        score: evaluateFast(baseCodes, cm0, k0, boardSide, ctx),
        firstAction: null,
        finalCodes: baseCodes,
      };
    }

    var initCounts = new Uint8Array(6);
    for (var p = 0; p < pendingColors.length; p++) {
      initCounts[COLOR_INDEX[pendingColors[p]]] += 1;
    }

    var width = beamWidth || 10;
    var beam = [
      {
        codes: baseCodes.slice(),
        counts: initCounts,
        firstAction: null,
        score: 0,
      },
    ];

    var depth = pendingColors.length;
    for (var step = 0; step < depth; step++) {
      var isLast = step === depth - 1;
      var seen = Object.create(null);
      var candidates = [];

      for (var bi = 0; bi < beam.length; bi++) {
        var node = beam[bi];
        var codes = node.codes;
        var counts = node.counts;

        for (var colIdx = 0; colIdx < 6; colIdx++) {
          if (counts[colIdx] === 0) continue;
          counts[colIdx] -= 1;

          var searchBlockMask = (ctx.lockedMask || cubeMask) | (ctx.blockedMask || 0) | (ctx.nonBaseOccupiedMask || 0);
          for (var cell = 0; cell < NUM_CELLS; cell++) {
            if ((searchBlockMask & (1 << cell)) !== 0) continue;
            var prevCode = codes[cell];
            var nextCode = STACK_PUSH[prevCode * 6 + colIdx];
            if (nextCode === -1) continue;

            // Mutate in-place, dedup & evaluate, then undo!
            codes[cell] = nextCode;
            var key = makeStateKey(codes, counts);
            if (!seen[key]) {
              seen[key] = true;
              var ev;
              if (isLast) {
                var kTmp = cloneCardsShallow(cards);
                var cmTmp = settleGreedyFast(codes, cubeMask, kTmp, boardSide, ctx);
                ev = evaluateFast(codes, cmTmp, kTmp, boardSide, ctx);
              } else {
                ev = evaluateFast(codes, cubeMask, cards, boardSide, ctx);
              }

              var act =
                node.firstAction || {
                  type: 'place_token',
                  color: INDEX_COLOR[colIdx],
                  cell: cell,
                };
              candidates.push({
                score: ev,
                firstAction: act,
                parentNode: node,
                cell: cell,
                nextCode: nextCode,
                colIdx: colIdx,
              });
            }
            codes[cell] = prevCode;
          }

          counts[colIdx] += 1;
        }
      }

      if (candidates.length === 0) {
        return { score: -1e9, firstAction: null, finalCodes: null };
      }

      candidates.sort(function (a, b) {
        return b.score - a.score;
      });

      var keep = isLast ? 1 : Math.min(width, candidates.length);
      var nextBeam = new Array(keep);
      for (var ki = 0; ki < keep; ki++) {
        var cand = candidates[ki];
        var nextCodes = cand.parentNode.codes.slice();
        nextCodes[cand.cell] = cand.nextCode;
        var nextCounts = cand.parentNode.counts.slice();
        nextCounts[cand.colIdx] -= 1;
        nextBeam[ki] = {
          codes: nextCodes,
          counts: nextCounts,
          firstAction: cand.firstAction,
          score: cand.score,
        };
      }
      beam = nextBeam;
    }

    return {
      score: beam[0].score,
      firstAction: beam[0].firstAction,
      finalCodes: beam[0].codes,
    };
  }

  /* =========================================================================
     9. Context Extraction (Strictly Public State + Own Seat Only!)
     ========================================================================= */
  function buildPublicContext(state, seat) {
    var me = state.players[seat];
    var myEmpty = E.emptySpacesCount(me, state.board_side);
    var minOppEmpty = 23;
    var maxOppScore = -1;

    for (var i = 0; i < state.players.length; i++) {
      if (i === seat) continue;
      var opp = state.players[i];
      var oe = E.emptySpacesCount(opp, state.board_side);
      if (oe < minOppEmpty) minOppEmpty = oe;
      if (opp.score > maxOppScore) maxOppScore = opp.score;
    }

    var isSolo = state.player_count === 1;
    var isFinalTurn = state.final_round !== null;
    var bagCount =
      typeof state.bag_count === 'number'
        ? state.bag_count
        : state.bag
        ? state.bag.length
        : 60; // public bag_count only!
    var tokensPerRound = isSolo ? 9 : state.player_count * 3;
    var estByBag = Math.max(1, Math.ceil(bagCount / tokensPerRound));
    var limitingEmpty = isSolo ? myEmpty : Math.min(myEmpty, minOppEmpty);
    var estByBoard = Math.max(1, Math.ceil(Math.max(0, limitingEmpty - 2) / 2.2));
    var estTurnsLeft = isFinalTurn ? 0 : Math.min(estByBag, estByBoard);

    var mySpiritId = null;
    var mySpiritPlaced = false;
    for (var c = 0; c < me.cards.length; c++) {
      if (CARD_META[me.cards[c].id].spirit) {
        mySpiritId = me.cards[c].id;
        mySpiritPlaced = me.cards[c].placed > 0;
        break;
      }
    }

    var blockedMask = state.board_side === 'C' ? SIDE_C_BLOCKED_MASK : 0;
    var whisperMask = 0;
    var wArr = me.whisper_cubes || [];
    for (var wi = 0; wi < NUM_CELLS; wi++) {
      if (wArr[wi] !== null && wArr[wi] !== undefined) whisperMask |= 1 << wi;
    }

    var sanctuaryCellMask = 0;
    var completedSanctuaries = [];
    var sancts = me.sanctuaries || [];
    for (var si = 0; si < sancts.length; si++) {
      var sEntry = sancts[si];
      if (sEntry.completed && sEntry.cell !== null) {
        sanctuaryCellMask |= 1 << sEntry.cell;
        var sDef = E.SANCTUARIES[sEntry.id];
        if (sDef) {
          completedSanctuaries.push({
            id: sEntry.id,
            cell: sEntry.cell,
            bonusIndices: [COLOR_INDEX[sDef.bonusColors[0]], COLOR_INDEX[sDef.bonusColors[1]]],
          });
        }
      }
    }

    var nonBaseOccupiedMask = sanctuaryCellMask;
    var nonBaseTopColors = new Int8Array(NUM_CELLS);
    for (var nbi = 0; nbi < NUM_CELLS; nbi++) {
      nonBaseTopColors[nbi] = -1;
      var st = me.board[nbi];
      if (st.length > 0) {
        if ((sanctuaryCellMask & (1 << nbi)) !== 0 || encodeStack(st) === 0) {
          nonBaseOccupiedMask |= 1 << nbi;
          nonBaseTopColors[nbi] = COLOR_INDEX[st[st.length - 1]];
        }
      }
    }

    var lockedMask = encodeCubesMask(me.cubes) | whisperMask | sanctuaryCellMask | blockedMask;

    return {
      isSolo: isSolo,
      isFinalTurn: isFinalTurn,
      estTurnsLeft: estTurnsLeft,
      myEmpty: myEmpty,
      scoreMargin: isSolo ? 0 : me.score - maxOppScore,
      mySpiritId: mySpiritId,
      mySpiritPlaced: mySpiritPlaced,
      allowMirror: !!state.pulse,
      blockedMask: blockedMask,
      whisperMask: whisperMask,
      sanctuaryCellMask: sanctuaryCellMask,
      nonBaseOccupiedMask: nonBaseOccupiedMask,
      nonBaseTopColors: nonBaseTopColors,
      lockedMask: lockedMask,
      completedSanctuaries: completedSanctuaries,
    };
  }

  /* =========================================================================
     10. Opening 2-Choose-1 Spirit Evaluator (Real Yield + Visible Resources)
     ========================================================================= */
  function evaluateSpiritChoice(state, seat, cardId) {
    var profile = SPIRIT_PROFILES[cardId];
    var meta = CARD_META[cardId];
    if (!profile || !meta) return 0;

    // 1. Real expected endgame score for this board side
    var score = state.board_side === 'B' ? profile.baseB : profile.baseA;

    // Activation effort discount (4-token spirits activate ~1-2 turns faster than 6-token h35)
    score -= (meta.effort - 4) * 1.15;

    // Player count adjustments (red is 15/120 in bag -> scarcer in 3-4p games)
    if (state.player_count >= 3 && profile.primaryColor === 5) {
      score -= 2.2;
    }
    if (state.player_count >= 3 && (cardId === 'h39' || cardId === 'h35')) {
      score -= 0.8; // 5-6 token single-theme activations face slightly higher draft contention
    }
    if (state.player_count === 1) {
      // Solo sun rating tie-breaker: group spirits earn +1 sun over individual spirits
      score += profile.soloGroupBonus * 0.9;
    }

    // 2. Visible opening token_groups resource analysis (100% public!)
    var visibleColorCounts = new Uint8Array(6);
    var bestSingleGroupActivationHits = 0;
    for (var g = 0; g < state.token_groups.length; g++) {
      var grp = state.token_groups[g];
      var grpCounts = new Uint8Array(6);
      for (var t = 0; t < grp.length; t++) {
        var ci = COLOR_INDEX[grp[t]];
        visibleColorCounts[ci] += 1;
        grpCounts[ci] += 1;
      }
      // How many activation tokens does this single group supply?
      var hits = 0;
      for (var c = 0; c < 6; c++) {
        hits += Math.min(grpCounts[c], meta.colorCounts[c]);
      }
      if (meta.hasBaseRed) {
        var extraBase =
          Math.max(0, grpCounts[1] - meta.colorCounts[1]) +
          Math.max(0, grpCounts[2] - meta.colorCounts[2]) +
          Math.max(0, grpCounts[5] - meta.colorCounts[5]);
        hits += Math.min(2, extraBase);
      }
      if (hits > bestSingleGroupActivationHits) {
        bestSingleGroupActivationHits = hits;
      }
    }

    // Immediate Turn-1 activation jumpstart bonus
    score += bestSingleGroupActivationHits * 1.85;

    // Overall visible token supply matching spirit's scoring engine
    var supplyScore = 0;
    for (var sc = 0; sc < 6; sc++) {
      supplyScore += visibleColorCounts[sc] * profile.scoreColors[sc];
    }
    score += supplyScore * 0.7;

    // Penalize hard single-color activations (e.g. h39 needing 5 grays) if Turn-1 supply is dry
    if (cardId === 'h39' && visibleColorCounts[1] <= 1) score -= 2.4;
    if (cardId === 'h40' && visibleColorCounts[1] === 0) score -= 1.6;
    if (cardId === 'h35' && visibleColorCounts[2] + visibleColorCounts[3] <= 2) score -= 2.0;

    // 3. Visible opening market animal synergy (100% public!)
    var marketSynergy = 0;
    for (var m = 0; m < state.market.length; m++) {
      var mMeta = CARD_META[state.market[m]];
      if (profile.synergyThemes[mMeta.theme]) {
        marketSynergy += profile.synergyThemes[mMeta.theme];
      }
      // Check color overlap between market card pattern and spirit scoring colors
      for (var mc = 0; mc < 6; mc++) {
        if (mMeta.colorCounts[mc] > 0 && profile.scoreColors[mc] >= 0.8) {
          marketSynergy += 0.45;
        }
      }
    }
    score += Math.min(6.0, marketSynergy);

    return score;
  }

  /* =========================================================================
     11. Market Card Drafting Evaluator (Board + Spirit + Visible Tokens)
     ========================================================================= */
  function evaluateMarketCard(state, seat, cardId, codes, cubeMask, ctx) {
    var meta = CARD_META[cardId];
    var hInfo = bestCardHabitatFast(codes, cubeMask, cardId, ctx);
    var score = (meta.maxPoints / Math.max(1, meta.effort)) * 3.4 + meta.firstPoints * 1.45;
    if (meta.whisper) score += 2.5;

    if (hInfo.minCost === 0) {
      score += 42 + meta.firstPoints * 3.2;
    } else if (hInfo.minCost === 1) {
      score += 19 + meta.firstPoints * 1.3;
    } else if (hInfo.minCost === 2) {
      score += 8.5;
    } else if (hInfo.minCost === 3) {
      score += 2.0;
    } else if (hInfo.minCost >= 99) {
      score -= 40;
    }

    // Second habitat feasibility bonus for multi-cube cards
    if (meta.points.length >= 3 && hInfo.secondCost <= 2) {
      score += hInfo.secondCost === 0 ? 7 : hInfo.secondCost === 1 ? 3.5 : 1.5;
    }

    // Synergy with currently pending tokens OR best visible token group
    var pendingHits = 0;
    for (var p = 0; p < state.pending_tokens.length; p++) {
      var pc = COLOR_INDEX[state.pending_tokens[p]];
      if (meta.colorCounts[pc] > 0) pendingHits++;
    }
    score += pendingHits * 4.2;

    if (state.taken_group === null) {
      var bestGrpMatch = 0;
      for (var g = 0; g < state.token_groups.length; g++) {
        var grp = state.token_groups[g];
        var mHits = 0;
        for (var t = 0; t < grp.length; t++) {
          if (meta.colorCounts[COLOR_INDEX[grp[t]]] > 0) mHits++;
        }
        if (mHits > bestGrpMatch) bestGrpMatch = mHits;
      }
      score += bestGrpMatch * 2.2;
    }

    // Board side synergy
    if (state.board_side === 'A') {
      if (meta.colorCounts[0] > 0) score += 2.6;
    } else {
      // On Side B, water-adjacent animals double-dip on island boundary blues!
      if (meta.colorCounts[0] >= 1) score += 3.2;
      if (meta.colorCounts[0] >= 2) score += 1.8;
      // Trees also flourish on small Side B islands
      if (meta.colorCounts[3] > 0) score += 1.5;
    }

    // The board search already rewards spirit terrain. A second theme
    // bonus here would crowd out readily finishable animal cards.
    // Endgame filter: if <= 1 turn left, only 0-cost (or 1-cost with pending tokens) cards matter!
    if (ctx.estTurnsLeft <= 1 && hInfo.minCost > 0) {
      if (hInfo.minCost > state.pending_tokens.length) {
        score -= 35;
      }
    }

    return { score: score, minCost: hInfo.minCost };
  }

  /* =========================================================================
     12. Master Action Selector (100% Strictly Legal Actions)
     ========================================================================= */
  function chooseAction(state, seat) {
    var legal = E.legalActions(state, seat);
    if (legal.length === 0) return null;
    if (legal.length === 1) return legal[0];

    var player = state.players[seat];
    var ctx = buildPublicContext(state, seat);

    // 1. Choose Spirit (turn 1 opening 2-choose-1)
    if (legal[0].type === 'choose_spirit') {
      var bestSpirit = legal[0];
      var bestSpiritScore = -1e9;
      for (var si = 0; si < legal.length; si++) {
        var sc = evaluateSpiritChoice(state, seat, legal[si].card_id);
        if (sc > bestSpiritScore) {
          bestSpiritScore = sc;
          bestSpirit = legal[si];
        }
      }
      return bestSpirit;
    }

    var placeAnimals = [];
    var placeSanctuaryAnimals = [];
    var takeAnimals = [];
    var takeSanctuaries = [];
    var takeGroups = [];
    var placeTokens = [];
    var endTurns = [];

    for (var i = 0; i < legal.length; i++) {
      var a = legal[i];
      if (a.type === 'place_animal') placeAnimals.push(a);
      else if (a.type === 'place_animal_sanctuary') placeSanctuaryAnimals.push(a);
      else if (a.type === 'take_animal') takeAnimals.push(a);
      else if (a.type === 'take_sanctuary') takeSanctuaries.push(a);
      else if (a.type === 'take_tokens') takeGroups.push(a);
      else if (a.type === 'place_token') placeTokens.push(a);
      else if (a.type === 'end_turn') endTurns.push(a);
    }

    // 1.5. Free Final-Cube Placement on Completed Sanctuary (always highest priority!)
    if (placeSanctuaryAnimals.length > 0) {
      var bestSA = placeSanctuaryAnimals[0];
      var bestSGain = -1;
      for (var sai = 0; sai < placeSanctuaryAnimals.length; sai++) {
        var sAct = placeSanctuaryAnimals[sai];
        for (var sck = 0; sck < player.cards.length; sck++) {
          if (player.cards[sck].id === sAct.card_id) {
            var sg = nextCardPointGain(player.cards[sck]);
            if (sg > bestSGain) {
              bestSGain = sg;
              bestSA = sAct;
            }
            break;
          }
        }
      }
      return bestSA;
    }

    var codes = encodeBoard(player.board);
    var cubeMask = encodeCubesMask(player.cubes);
    var cards = player.cards;

    // 2. Settle Animals & Whispers (with mid-turn pending-token lookahead!)
    if (placeAnimals.length > 0) {
      var bestAnimal = null;
      var bestAnimalRank = -1e9;
      var bestAnimalRawVal = -1e9;
      var waitBaseline = -1e9;

      // If we still have pending tokens, compare settling now vs waiting until after tokens
      // (in case settling now would lock a cell that pending tokens want to stack on!)
      var hasPending = state.pending_tokens.length > 0;
      if (hasPending) {
        waitBaseline = searchPendingTokensFast(
          codes,
          cubeMask,
          state.pending_tokens,
          cards,
          state.board_side,
          ctx,
          8
        ).score;
      }

      for (var ai = 0; ai < placeAnimals.length; ai++) {
        var act = placeAnimals[ai];
        var isWhisperAct = CARD_META[act.card_id].whisper;
        var actBit = 1 << act.cell;
        var nextCubeMask = isWhisperAct ? cubeMask : (cubeMask | actBit);
        var actCtx = isWhisperAct
          ? Object.assign({}, ctx, {
              whisperMask: ctx.whisperMask | actBit,
              lockedMask: ctx.lockedMask | actBit,
            })
          : Object.assign({}, ctx, {
              lockedMask: ctx.lockedMask | actBit,
            });
        var nextCards = cloneCardsShallow(cards);
        var completes = false;
        for (var ci = 0; ci < nextCards.length; ci++) {
          if (nextCards[ci].id === act.card_id) {
            nextCards[ci].placed += 1;
            if (nextCards[ci].placed === CARD_META[act.card_id].points.length) {
              completes = true;
            }
            break;
          }
        }

        var rawVal;
        if (hasPending) {
          var afterPending = searchPendingTokensFast(
            codes,
            nextCubeMask,
            state.pending_tokens,
            nextCards,
            state.board_side,
            actCtx,
            8
          );
          if (afterPending.score <= -1e8) continue; // Would strand pending tokens!
          rawVal = afterPending.score;
        } else {
          rawVal = evaluateFast(codes, nextCubeMask, nextCards, state.board_side, actCtx);
        }

        var rankVal = rawVal;
        if (!ctx.isFinalTurn && CARD_META[act.card_id].spirit) rankVal += 35;
        if (isWhisperAct && (cubeMask & actBit) !== 0) rankVal += 25; // Coexistence 5 pts!
        if (!isWhisperAct && (ctx.whisperMask & actBit) !== 0) rankVal += 25; // Coexistence 5 pts!
        if (completes && ctx.estTurnsLeft >= 1) rankVal += 8;

        if (rankVal > bestAnimalRank) {
          bestAnimalRank = rankVal;
          bestAnimalRawVal = rawVal;
          bestAnimal = act;
        }
      }

      // If no pending tokens, always settle the best animal!
      // If pending tokens exist, settle now unless waiting yields strictly higher post-turn value.
      if (bestAnimal && (!hasPending || bestAnimalRawVal >= waitBaseline - 0.5)) {
        return bestAnimal;
      }
    }

    // 2.5. Opportunistic Sanctuary Draft (if Crescendo active, room in hand, and enough turns left)
    if (takeSanctuaries.length > 0 && ctx.estTurnsLeft >= 4 && state.taken_group === null) {
      var incompleteSancts = 0;
      var mySancts = player.sanctuaries || [];
      for (var ms = 0; ms < mySancts.length; ms++) {
        if (!mySancts[ms].completed) incompleteSancts++;
      }
      if (incompleteSancts === 0 && E.incompleteCount(player) <= 2) {
        var bestSAct = null;
        var bestSScore = 8;
        for (var ts = 0; ts < takeSanctuaries.length; ts++) {
          var sId = takeSanctuaries[ts].sanctuary_id;
          var sDef = E.SANCTUARIES[sId];
          if (!sDef) continue;
          var sScore = 0;
          // Check best existing prefix match on board
          for (var bc = 0; bc < NUM_CELLS; bc++) {
            if ((ctx.lockedMask & (1 << bc)) !== 0) continue;
            var st = player.board[bc];
            if (st.length > 0 && st.length < 4) {
              var okPre = true;
              for (var sp = 0; sp < st.length; sp++) {
                if (st[sp] !== sDef.stack[sp]) { okPre = false; break; }
              }
              if (okPre) sScore = Math.max(sScore, st.length * 8);
            }
          }
          // Check bonus color match with hand cards & existing board
          for (var hc = 0; hc < player.cards.length; hc++) {
            var hDef = E.CARDS[player.cards[hc].id];
            if (hDef && !hDef.spirit && !hDef.whisper && sDef.bonusColors.indexOf(hDef.theme) !== -1) {
              sScore += 5;
            }
          }
          if (sScore > bestSScore) {
            bestSScore = sScore;
            bestSAct = takeSanctuaries[ts];
          }
        }
        if (bestSAct) return bestSAct;
      }
    }

    // 3. Opportunistic Immediate-Settle or Pre-Token Card Draft
    var activeAnimalCount = E.incompleteCount(player) - (ctx.mySpiritId && !ctx.mySpiritPlaced ? 1 : 0);
    if (takeAnimals.length > 0) {
      var bestCardAct = null;
      var bestCardEval = -1e9;
      var bestCardCost = 99;

      for (var ti = 0; ti < takeAnimals.length; ti++) {
        var evCard = evaluateMarketCard(
          state,
          seat,
          takeAnimals[ti].card_id,
          codes,
          cubeMask,
          ctx
        );
        if (evCard.score > bestCardEval) {
          bestCardEval = evCard.score;
          bestCardAct = takeAnimals[ti];
          bestCardCost = evCard.minCost;
        }
      }

      // Always grab a 0-cost immediately settleable card (even on final turn — free points!)
      if (bestCardAct && bestCardCost === 0) {
        return bestCardAct;
      }

      // Before taking tokens: draft if we need targets (<2 cards) or have a very strong match
      var beforeTokens = state.taken_group === null;
      var afterTokens = state.taken_group !== null && state.pending_tokens.length === 0;
      if (bestCardAct && ctx.estTurnsLeft >= 1 && (beforeTokens || afterTokens)) {
        // Count animal demand separately from the spirit slot.
        var shouldTake =
          (activeAnimalCount === 0 && bestCardEval > 2) ||
          (activeAnimalCount === 1 && (bestCardCost <= 2 || bestCardEval > 13)) ||
          (activeAnimalCount === 2 && (bestCardCost <= 1 || (bestCardCost <= 2 && bestCardEval > 19))) ||
          (activeAnimalCount === 3 &&
            ctx.estTurnsLeft >= 2 &&
            (bestCardCost <= 1 && bestCardEval > 26));

        // On afterTokens (right before end_turn), be slightly more willing to take a 1-cost card for next turn
        if (
          !shouldTake &&
          afterTokens &&
          ctx.estTurnsLeft >= 2 &&
          activeAnimalCount <= 2 &&
          bestCardCost <= 2 &&
          bestCardEval > 15
        ) {
          shouldTake = true;
        }

        if (shouldTake) {
          return bestCardAct;
        }
      }
    }

    // 4. Choose Token Group (Joint evaluation with beam search + potential market-card draft!)
    if (takeGroups.length > 0) {
      var bestGroupAct = takeGroups[0];
      var bestGroupScore = -1e9;

      // Identify best candidate market card if we haven't drafted yet and have a free slot
      var canStillDraft = !state.took_card && activeAnimalCount < 4 && state.market.length > 0;
      var candidateMarketIds = [];
      if (canStillDraft) {
        var scoredMarket = [];
        for (var m = 0; m < state.market.length; m++) {
          var mid = state.market[m];
          scoredMarket.push({
            id: mid,
            sc: evaluateMarketCard(state, seat, mid, codes, cubeMask, ctx).score,
          });
        }
        scoredMarket.sort(function (a, b) {
          return b.sc - a.sc;
        });
        for (var sm = 0; sm < Math.min(2, scoredMarket.length); sm++) {
          candidateMarketIds.push(scoredMarket[sm].id);
        }
      }

      for (var gi = 0; gi < takeGroups.length; gi++) {
        var grpIdx = takeGroups[gi].group;
        var grpTokens = state.token_groups[grpIdx];
        var plan = searchPendingTokensFast(
          codes,
          cubeMask,
          grpTokens,
          cards,
          state.board_side,
          ctx,
          9
        );
        var grpScore = plan.score;

        // Bonus if this token group unlocks an immediate free settlement on a top market card!
        if (plan.finalCodes && candidateMarketIds.length > 0) {
          var bestDraftBoost = 0;
          for (var cmIdx = 0; cmIdx < candidateMarketIds.length; cmIdx++) {
            var mCardId = candidateMarketIds[cmIdx];
            var afterH = bestCardHabitatFast(plan.finalCodes, cubeMask, mCardId, ctx);
            if (afterH.minCost === 0) {
              var boost = CARD_META[mCardId].firstPoints * 7.5 + 8;
              if (boost > bestDraftBoost) bestDraftBoost = boost;
            } else if (afterH.minCost === 1 && ctx.estTurnsLeft >= 2) {
              var boost1 = CARD_META[mCardId].firstPoints * 2.2;
              if (boost1 > bestDraftBoost) bestDraftBoost = boost1;
            }
          }
          grpScore += bestDraftBoost;
        }

        if (grpScore > bestGroupScore) {
          bestGroupScore = grpScore;
          bestGroupAct = takeGroups[gi];
        }
      }
      return bestGroupAct;
    }

    // 5. Place Pending Tokens (sanctuary completion check + deduplicated wider beam search)
    if (placeTokens.length > 0) {
      // Check if any legal placement completes or reaches height 3 on an owned incomplete Sanctuary
      var hasIncSanct = false;
      var pSancts = player.sanctuaries || [];
      for (var psi = 0; psi < pSancts.length; psi++) {
        if (!pSancts[psi].completed) { hasIncSanct = true; break; }
      }
      if (hasIncSanct) {
        var bestSanctMove = null;
        var bestSanctVal = 0;
        for (var spt = 0; spt < placeTokens.length; spt++) {
          var spAct = placeTokens[spt];
          var curSt = player.board[spAct.cell];
          if (curSt.length < 1) continue;
          // Check if placing this color advances an incomplete sanctuary to height 2, 3, or 4
          var advancesSanct = false;
          var completesSanct = false;
          var isNonBaseStep = !E.canStack(curSt, spAct.color, null);
          for (var psk = 0; psk < pSancts.length; psk++) {
            if (pSancts[psk].completed) continue;
            var sDefCheck = E.SANCTUARIES[pSancts[psk].id];
            if (sDefCheck && sDefCheck.stack[curSt.length] === spAct.color) {
              var preOk = true;
              for (var z = 0; z < curSt.length; z++) {
                if (curSt[z] !== sDefCheck.stack[z]) { preOk = false; break; }
              }
              if (preOk) {
                advancesSanct = true;
                if (curSt.length === 3) completesSanct = true;
              }
            }
          }
          if (advancesSanct && (completesSanct || curSt.length === 2 || isNonBaseStep)) {
            var nextSt = E.applyAction(state, seat, spAct).state;
            // Ensure remaining pending tokens still have legal moves
            if (nextSt.pending_tokens.length === 0 || E.legalActions(nextSt, seat).some(function (x) { return x.type === 'place_token'; })) {
              var sVal = completesSanct
                ? (nextSt.players[seat].score - player.score) * 10 + 90
                : curSt.length === 2
                ? 55
                : 32;
              if (sVal > bestSanctVal) {
                bestSanctVal = sVal;
                bestSanctMove = spAct;
              }
            }
          }
        }
        if (bestSanctMove && bestSanctVal >= 30) {
          return bestSanctMove;
        }
      }

      var tokenPlan = searchPendingTokensFast(
        codes,
        cubeMask,
        state.pending_tokens,
        cards,
        state.board_side,
        ctx,
        12
      );
      if (tokenPlan.firstAction) {
        for (var pt = 0; pt < placeTokens.length; pt++) {
          if (
            placeTokens[pt].color === tokenPlan.firstAction.color &&
            placeTokens[pt].cell === tokenPlan.firstAction.cell
          ) {
            return placeTokens[pt];
          }
        }
      }
      return placeTokens[0];
    }

    // 6. End Turn (in solo mode, replace least-synergistic market card if no card taken)
    if (endTurns.length > 0) {
      if (endTurns.length > 1) {
        var worstDiscard = null;
        var worstScore = 1e9;
        for (var ei = 0; ei < endTurns.length; ei++) {
          if (!endTurns[ei].discard_card) continue;
          var mEval = evaluateMarketCard(
            state,
            seat,
            endTurns[ei].discard_card,
            codes,
            cubeMask,
            ctx
          );
          if (mEval.score < worstScore) {
            worstScore = mEval.score;
            worstDiscard = endTurns[ei];
          }
        }
        if (worstDiscard && worstScore < 16) {
          return worstDiscard;
        }
      }
      return endTurns[0];
    }

    return legal[0];
  }

  // Planning simulates many candidate moves. If any simulation fails, keep the
  // original position and try a simple move through the same rules engine.
  function playStep(state, seat) {
    function apply(action) {
      return { action: action, state: E.applyAction(state, seat, action).state };
    }
    try {
      var action = HarmoniesAI.chooseAction(state, seat);
      if (!action) throw new Error('AI did not choose an action');
      return apply(action);
    } catch (err) {
      console.warn('[harmonies-ai] planning failed, round %d seat %d', state.round, seat, err);
      var legal = E.legalActions(state, seat);
      for (var i = 0; i < legal.length; i++) {
        var move = legal[i];
        if (move.type !== 'choose_spirit' && move.type !== 'take_tokens' &&
            move.type !== 'place_token' && move.type !== 'end_turn') continue;
        try {
          return apply(move);
        } catch (_invalidMove) {
          // Try another move without committing a partial state.
        }
      }
      throw err;
    }
  }

  function describeActionZh(action) {
    if (!action) return '';
    if (action.type === 'choose_spirit') {
      var sp = E.CARDS[action.card_id];
      return '选择了自然之灵「' + (sp ? sp.name : action.card_id) + '」';
    }
    if (action.type === 'take_tokens') {
      return '拿取了第 ' + (action.group + 1) + ' 组地形圆片';
    }
    if (action.type === 'place_token') {
      var cm = E.COLOR_META[action.color];
      return '放置了' + (cm ? cm.name : action.color) + '（格 ' + (action.cell + 1) + '）';
    }
    if (action.type === 'take_animal') {
      var ac = E.CARDS[action.card_id];
      return (ac && ac.whisper ? '拿取了低语牌「' : '拿取了「') + (ac ? ac.name : action.card_id) + '」';
    }
    if (action.type === 'take_sanctuary') {
      var sc = E.SANCTUARIES[action.sanctuary_id];
      return '拿取了圣所「' + (sc ? sc.name : action.sanctuary_id) + '」';
    }
    if (action.type === 'place_animal') {
      var pc = E.CARDS[action.card_id];
      return (pc && pc.whisper ? '安置了低语「' : '安置了「') + (pc ? pc.name : action.card_id) + '」方块';
    }
    if (action.type === 'place_animal_sanctuary') {
      var pac = E.CARDS[action.card_id];
      var pas = E.SANCTUARIES[action.sanctuary_id];
      return '将「' + (pac ? pac.name : action.card_id) + '」末枚方块安置于圣所「' + (pas ? pas.name : action.sanctuary_id) + '」';
    }
    if (action.type === 'end_turn') {
      return '结束了本回合';
    }
    return '';
  }

  var HarmoniesAI = {
    AI_NAMES: AI_NAMES,
    chooseAction: chooseAction,
    playStep: playStep,
    describeActionZh: describeActionZh,
    bestCardHabitatInfo: bestCardHabitatInfo,
  };

  root.HarmoniesAI = HarmoniesAI;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = HarmoniesAI;
  }
})(typeof window !== 'undefined' ? window : globalThis);
