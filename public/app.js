/* 《自然和弦》HARMONIES — Main Frontend Tabletop Controller
 * Pure browser JS (relative plain scripts, zero external dependencies, works via file://).
 */
(function (root) {
  'use strict';

  var E = root.HarmoniesEngine;
  var AI = root.HarmoniesAI;
  var SFX = root.HarmoniesAudio;
  var TUT = root.HarmoniesTutorial;

  var SAVE_KEY = 'harmonies_play_save_v1';
  var SVG_NS = 'http://www.w3.org/2000/svg';

  // Rich wood-disc palettes harmonized with the 42 SVG cards
  var DISC_STYLE = {
    blue: {
      top: '#5db7cf',
      hi: '#9ae0f2',
      side: '#236e86',
      sideDark: '#164d61',
      ink: '#0e3c4c',
      particle: '#7fd6eb',
    },
    gray: {
      top: '#a2acb6',
      hi: '#d2dae2',
      side: '#596674',
      sideDark: '#3b4550',
      ink: '#242e38',
      particle: '#c6d0da',
    },
    brown: {
      top: '#bb8456',
      hi: '#dba97f',
      side: '#754927',
      sideDark: '#523016',
      ink: '#3f230e',
      particle: '#d9a677',
    },
    green: {
      top: '#86b05c',
      hi: '#b4d68c',
      side: '#43692c',
      sideDark: '#2d491c',
      ink: '#1d3611',
      particle: '#9bd46c',
    },
    yellow: {
      top: '#f0c456',
      hi: '#fce598',
      side: '#a57317',
      sideDark: '#754f0b',
      ink: '#5c3c06',
      particle: '#ffe078',
    },
    red: {
      top: '#d76d5a',
      hi: '#f29e8f',
      side: '#8c3428',
      sideDark: '#612017',
      ink: '#4d160f',
      particle: '#f08d7b',
    },
  };

  var HEX_R = 54;
  var BOARD_PAD_X = 98;
  var BOARD_PAD_Y = 82;
  var BOARD_W = 520;
  var BOARD_H = 536;
  var SQRT3 = Math.sqrt(3);

  var app = {
    state: null,
    turnUndoStack: [],
    log: [],
    selectedColor: null,
    cancelDrag: null,
    placingAnimalCardId: null,
    hoveredCardId: null,
    hoveredCell: null,
    lastAnimated: null, // { cell, kind: 'token' | 'cube', tokenIdx }
    aiStatusBySeat: {},
    aiTimer: null,
    sessionToken: 0,
    inTutorial: false,
    savedMatchBackup: null,
    setupDraft: { players: 2, side: 'A', spirits: false, crescendo: false, pulse: false },
    onlineMode: false,
    onlineRoom: null,
    onlineSeats: null,
    onlineCanUndo: false,
    onlineLastRev: null,
    pendingPlacement: null,
    onlineLogOrder: null,
    singlePlayerBackup: null,
    viewSeat: 0,
  };

  var dom = {};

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

  function seatDisplayName(seat) {
    if (app.onlineMode && app.onlineSeats && app.onlineSeats[seat]) {
      return app.onlineSeats[seat].name;
    }
    if (seat === 0) return '你';
    return AI.AI_NAMES[(seat - 1) % AI.AI_NAMES.length] || 'AI ' + seat;
  }

  function hexCenter(cell) {
    return {
      x: BOARD_PAD_X + HEX_R * 1.5 * cell.q,
      y: BOARD_PAD_Y + HEX_R * SQRT3 * (cell.r + cell.q * 0.5),
    };
  }

  var CELL_CENTERS = E.CELLS.map(hexCenter);
  var RENDER_ORDER = E.CELLS.map(function (_c, idx) {
    return idx;
  }).sort(function (a, b) {
    if (Math.abs(CELL_CENTERS[a].y - CELL_CENTERS[b].y) > 0.5) {
      return CELL_CENTERS[a].y - CELL_CENTERS[b].y;
    }
    return CELL_CENTERS[a].x - CELL_CENTERS[b].x;
  });

  function hexPoints(cx, cy, r) {
    var pts = [];
    for (var i = 0; i < 6; i++) {
      var a = (Math.PI / 3) * i;
      pts.push((cx + r * Math.cos(a)).toFixed(1) + ',' + (cy + r * Math.sin(a)).toFixed(1));
    }
    return pts.join(' ');
  }

  function svgEl(tag, attrs) {
    var el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      var keys = Object.keys(attrs);
      for (var i = 0; i < keys.length; i++) {
        el.setAttribute(keys[i], String(attrs[keys[i]]));
      }
    }
    return el;
  }

  /* =========================================================================
     SVG 3D Wooden Disc & Isometric Cube Drawing Primitives
     ========================================================================= */
  function discIconMarkup(color, scale) {
    var st = DISC_STYLE[color];
    var s = scale || 1;
    var g = svgEl('g', {
      transform: s === 1 ? '' : 'scale(' + s + ')',
      'pointer-events': 'none',
    });
    if (color === 'blue') {
      g.appendChild(
        svgEl('path', {
          d: 'M-13,-2.5 Q-6.5,-8.5 0,-2.5 T13,-2.5 M-11,4.5 Q-5.5,-1.5 0,4.5 T11,4.5',
          fill: 'none',
          stroke: st.ink,
          'stroke-width': 2.6,
          'stroke-linecap': 'round',
          opacity: 0.85,
        })
      );
    } else if (color === 'gray') {
      g.appendChild(
        svgEl('polygon', {
          points: '0,-10 12,7.5 -12,7.5',
          fill: st.ink,
          'fill-opacity': 0.16,
          stroke: st.ink,
          'stroke-width': 2.5,
          'stroke-linejoin': 'round',
        })
      );
      g.appendChild(
        svgEl('polyline', {
          points: '-4.2,-2.2 0,0.6 4.2,-2.2',
          fill: 'none',
          stroke: '#edf2f7',
          'stroke-width': 1.7,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
          opacity: 0.72,
        })
      );
    } else if (color === 'brown') {
      g.appendChild(
        svgEl('ellipse', {
          cx: 0,
          cy: 0,
          rx: 13.5,
          ry: 8.2,
          fill: 'none',
          stroke: st.ink,
          'stroke-width': 2.1,
          opacity: 0.75,
        })
      );
      g.appendChild(
        svgEl('ellipse', {
          cx: 0,
          cy: 0,
          rx: 6.2,
          ry: 3.7,
          fill: 'none',
          stroke: st.ink,
          'stroke-width': 1.9,
          opacity: 0.82,
        })
      );
    } else if (color === 'green') {
      g.appendChild(
        svgEl('path', {
          d: 'M0,9.5 L0,-9.5 M0,-3.5 C-11,-9 -14,2 0,6 C14,2 11,-9 0,-3.5 Z',
          fill: st.ink,
          'fill-opacity': 0.22,
          stroke: st.ink,
          'stroke-width': 2.2,
          'stroke-linejoin': 'round',
          'stroke-linecap': 'round',
        })
      );
    } else if (color === 'yellow') {
      g.appendChild(
        svgEl('path', {
          d: 'M0,-9.5 L0,9.5 M-11,0 L11,0 M-7.5,-6.5 L7.5,6.5 M7.5,-6.5 L-7.5,6.5',
          stroke: st.ink,
          'stroke-width': 2.2,
          'stroke-linecap': 'round',
          opacity: 0.84,
        })
      );
      g.appendChild(
        svgEl('circle', {
          cx: 0,
          cy: 0,
          r: 2.8,
          fill: st.hi,
          stroke: st.ink,
          'stroke-width': 1.6,
        })
      );
    } else if (color === 'red') {
      g.appendChild(
        svgEl('path', {
          d: 'M-11,1.5 L0,-8.5 L11,1.5 M-7.5,0.5 V8 H7.5 V0.5',
          fill: st.ink,
          'fill-opacity': 0.16,
          stroke: st.ink,
          'stroke-width': 2.3,
          'stroke-linejoin': 'round',
          'stroke-linecap': 'round',
        })
      );
    }
    return g;
  }

  function buildWoodenDiscGroup(color, cx, cy, rx, ry, thickness, showIcon, animateDrop) {
    var st = DISC_STYLE[color];
    var g = svgEl('g', {
      transform: 'translate(' + cx.toFixed(1) + ',' + cy.toFixed(1) + ')',
      'pointer-events': 'none',
    });
    var inner = svgEl('g', animateDrop ? { class: 'anim-drop' } : {});
    g.appendChild(inner);

    // Contact shadow below disc
    inner.appendChild(
      svgEl('ellipse', {
        cx: 1.5,
        cy: thickness + 3.5,
        rx: rx * 1.03,
        ry: ry * 1.02,
        fill: '#1b1108',
        'fill-opacity': 0.28,
      })
    );

    // Cylinder base & wall
    inner.appendChild(
      svgEl('ellipse', {
        cx: 0,
        cy: thickness,
        rx: rx,
        ry: ry,
        fill: st.sideDark,
      })
    );
    inner.appendChild(
      svgEl('rect', {
        x: -rx,
        y: 0,
        width: rx * 2,
        height: thickness,
        fill: st.side,
      })
    );
    // Right-side shading arc on wall for crisp 3D depth
    inner.appendChild(
      svgEl('rect', {
        x: 0,
        y: 0,
        width: rx,
        height: thickness,
        fill: st.sideDark,
        'fill-opacity': 0.48,
      })
    );
    // Bottom curved rim highlight
    inner.appendChild(
      svgEl('path', {
        d:
          'M' +
          -rx +
          ',' +
          thickness +
          ' A' +
          rx +
          ',' +
          ry +
          ' 0 0,0 ' +
          rx +
          ',' +
          thickness,
        fill: 'none',
        stroke: '#000',
        'stroke-opacity': 0.22,
        'stroke-width': 1.1,
      })
    );

    // Top lacquered wooden face
    inner.appendChild(
      svgEl('ellipse', {
        cx: 0,
        cy: 0,
        rx: rx,
        ry: ry,
        fill: st.top,
        stroke: st.sideDark,
        'stroke-width': 1.2,
      })
    );

    // Subtle specular crescent & bevel ring on top
    inner.appendChild(
      svgEl('ellipse', {
        cx: -rx * 0.14,
        cy: -ry * 0.18,
        rx: rx * 0.72,
        ry: ry * 0.62,
        fill: st.hi,
        'fill-opacity': 0.34,
      })
    );
    inner.appendChild(
      svgEl('ellipse', {
        cx: 0,
        cy: -0.8,
        rx: rx * 0.84,
        ry: ry * 0.78,
        fill: 'none',
        stroke: st.hi,
        'stroke-opacity': 0.62,
        'stroke-width': 1.15,
      })
    );

    if (showIcon) {
      inner.appendChild(discIconMarkup(color, rx / 32));
    }
    return g;
  }

  function matchOptsForState(st) {
    var s = st || app.state;
    return {
      allowMirror: !!(s && s.pulse),
      boardSide: s ? s.board_side : 'A',
    };
  }

  function sideMeta(boardSide) {
    return (E.BOARD_SIDE_META && E.BOARD_SIDE_META[boardSide]) || {
      id: boardSide || 'A',
      name: boardSide === 'B' ? 'B面 · 岛屿' : 'A面 · 河流',
      badge: boardSide === 'B' ? 'B面 · 岛屿版图' : 'A面 · 河流版图',
      waterLabel: boardSide === 'B' ? '岛屿' : '河流',
      waterIcon: boardSide === 'B' ? '🏝' : '🌊',
      desc: '',
    };
  }

  function buildAnimalCubeGroup(cardId, cx, cy, scale, animateDrop) {
    var def = E.CARDS[cardId];
    var isSpirit = def && def.spirit;
    var isWhisper = def && def.whisper;
    var s = scale || 1;
    var g = svgEl('g', {
      transform: 'translate(' + cx.toFixed(1) + ',' + cy.toFixed(1) + ') scale(' + s + ')',
      'pointer-events': 'none',
    });
    var inner = svgEl('g', animateDrop ? { class: 'anim-drop' } : {});
    g.appendChild(inner);

    // Cast shadow
    inner.appendChild(
      svgEl('ellipse', {
        cx: 2,
        cy: 12.5,
        rx: 13.5,
        ry: 6.2,
        fill: '#1b1106',
        'fill-opacity': 0.35,
      })
    );

    var topFill = isWhisper ? '#ebd0ff' : isSpirit ? '#e0f7d0' : '#ffe38d';
    var leftFill = isWhisper ? '#b26ee8' : isSpirit ? '#88ce75' : '#f4a938';
    var rightFill = isWhisper ? '#7533ab' : isSpirit ? '#4f9442' : '#c67014';
    var strokeCol = isWhisper ? '#3d1561' : isSpirit ? '#265420' : '#633606';

    // Isometric wooden cube
    inner.appendChild(
      svgEl('polygon', {
        points: '0,-15 14,-7.5 0,0 -14,-7.5',
        fill: topFill,
        stroke: strokeCol,
        'stroke-width': 1.4,
        'stroke-linejoin': 'round',
      })
    );
    inner.appendChild(
      svgEl('polygon', {
        points: '-14,-7.5 0,0 0,14 -14,6.5',
        fill: leftFill,
        stroke: strokeCol,
        'stroke-width': 1.4,
        'stroke-linejoin': 'round',
      })
    );
    inner.appendChild(
      svgEl('polygon', {
        points: '14,-7.5 0,0 0,14 14,6.5',
        fill: rightFill,
        stroke: strokeCol,
        'stroke-width': 1.4,
        'stroke-linejoin': 'round',
      })
    );

    // Subtle sheen highlight on top edge
    inner.appendChild(
      svgEl('polyline', {
        points: '-10,-7.5 0,-12.5 10,-7.5',
        fill: 'none',
        stroke: '#ffffff',
        'stroke-opacity': 0.65,
        'stroke-width': 1.1,
        'stroke-linecap': 'round',
      })
    );

    // Engraved mark on top face
    if (isWhisper) {
      var wMark = svgEl('text', {
        x: 0,
        y: -4.2,
        'text-anchor': 'middle',
        fill: '#3a125e',
        'font-size': 10.5,
        'font-weight': 900,
      });
      wMark.textContent = '❖';
      inner.appendChild(wMark);
    } else if (isSpirit) {
      var star = svgEl('text', {
        x: 0,
        y: -4.2,
        'text-anchor': 'middle',
        fill: '#23521d',
        'font-size': 11,
        'font-weight': 900,
      });
      star.textContent = '✧';
      inner.appendChild(star);
    } else if (def) {
      var numTxt = svgEl('text', {
        x: 0,
        y: -4.6,
        'text-anchor': 'middle',
        fill: '#5a3106',
        'font-size': 8.2,
        'font-weight': 800,
        'font-family': '-apple-system, sans-serif',
      });
      numTxt.textContent = def.code;
      inner.appendChild(numTxt);
    }

    return g;
  }

  function makeMiniDiscSvg(color) {
    var svg = svgEl('svg', {
      viewBox: '-22 -16 44 38',
      class: 'pending-disc-svg',
      'aria-hidden': 'true',
    });
    svg.appendChild(buildWoodenDiscGroup(color, 0, -2, 18, 12.5, 6.5, true, false));
    return svg;
  }

  /* =========================================================================
     Particle Burst & Floating Score Popups
     ========================================================================= */
  function spawnBoardFx(cellIdx, text, color, isAnimal) {
    if (!dom.boardFxLayer) return;
    var pt = CELL_CENTERS[cellIdx];
    var pctX = (pt.x / BOARD_W) * 100;
    var pctY = (pt.y / BOARD_H) * 100;

    // Expanding tactile ripple ring on placement
    var rippleCol = isAnimal
      ? '#8ef2a8'
      : (DISC_STYLE[color] && DISC_STYLE[color].particle) || '#f4dca0';
    var rippleCount = isAnimal ? 2 : 1;
    for (var ri = 0; ri < rippleCount; ri++) {
      var ring = document.createElement('span');
      ring.className = 'fx-ripple' + (isAnimal ? ' fx-ripple-animal' : '') + (ri === 1 ? ' fx-ripple-delay' : '');
      ring.style.left = pctX + '%';
      ring.style.top = pctY + '%';
      ring.style.borderColor = ri === 1 ? '#ffe48f' : rippleCol;
      dom.boardFxLayer.appendChild(ring);
      setTimeout(
        (function (node) {
          return function () {
            if (node.parentNode) node.parentNode.removeChild(node);
          };
        })(ring),
        820
      );
    }

    // Burst particles
    var particleCol = isAnimal
      ? '#ffe078'
      : (DISC_STYLE[color] && DISC_STYLE[color].particle) || '#f4dca0';
    var count = isAnimal ? 16 : 9;
    for (var i = 0; i < count; i++) {
      var p = document.createElement('span');
      p.className = 'fx-particle' + (isAnimal && i % 3 === 0 ? ' fx-spark' : '');
      var angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      var dist = (isAnimal ? 36 : 24) + Math.random() * 26;
      p.style.left = pctX + '%';
      p.style.top = pctY + '%';
      p.style.background = i % 2 === 0 ? particleCol : '#fff3c4';
      p.style.setProperty('--dx', (Math.cos(angle) * dist).toFixed(1) + 'px');
      p.style.setProperty('--dy', (Math.sin(angle) * dist - 8).toFixed(1) + 'px');
      dom.boardFxLayer.appendChild(p);
      setTimeout(
        (function (node) {
          return function () {
            if (node.parentNode) node.parentNode.removeChild(node);
          };
        })(p),
        780
      );
    }

    if (text) {
      var pop = document.createElement('div');
      pop.className = 'fx-float-text' + (isAnimal ? ' fx-animal' : '');
      pop.textContent = text;
      pop.style.left = pctX + '%';
      pop.style.top = Math.max(8, pctY - 5) + '%';
      dom.boardFxLayer.appendChild(pop);
      setTimeout(function () {
        if (pop.parentNode) pop.parentNode.removeChild(pop);
      }, 1200);
    }
  }

  function showToast(msg) {
    if (!dom.toastStack) return;
    if (dom.toastStack.lastElementChild && dom.toastStack.lastElementChild.textContent === msg) {
      dom.toastStack.lastElementChild.remove();
    }
    var item = document.createElement('div');
    item.className = 'toast-item';
    item.textContent = msg;
    dom.toastStack.appendChild(item);
    setTimeout(function () {
      item.style.opacity = '0';
      item.style.transition = 'opacity 0.25s ease';
      setTimeout(function () {
        if (item.parentNode) item.parentNode.removeChild(item);
      }, 280);
    }, 2400);
  }

  /* =========================================================================
     Persistence & Logging
     ========================================================================= */
  function saveMatchToStorage() {
    if (app.inTutorial || app.onlineMode || !app.state) return;
    if (root.HarmoniesOnline && root.HarmoniesOnline.isPlayingOrFinished()) return;
    try {
      var payload = {
        version: 1,
        state: app.state,
        turnUndoStack: app.turnUndoStack,
        selectedColor: app.selectedColor,
        log: app.log.slice(0, 40),
        savedAt: Date.now(),
      };
      root.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    } catch (_e) {
      // Storage unavailable (private mode or quota)
    }
  }

  function loadMatchFromStorage() {
    try {
      var raw = root.localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.state) return null;
      E.validateState(parsed.state);
      return parsed;
    } catch (_e) {
      return null;
    }
  }

  function pushLog(seat, text, roundOverride) {
    app.log.unshift({
      seat: seat,
      actor: seatDisplayName(seat),
      round: typeof roundOverride === 'number' ? roundOverride : app.state ? app.state.round : 1,
      text: text,
    });
    if (app.log.length > 40) app.log.length = 40;
  }

  /* =========================================================================
     Core State Transitions (Human & AI)
     ========================================================================= */
  function cancelAiLoop() {
    app.sessionToken++;
    if (app.aiTimer) {
      clearTimeout(app.aiTimer);
      app.aiTimer = null;
    }
  }

  function getViewedSeat() {
    if (!app.state || app.state.player_count <= 1) return 0;
    if (
      typeof app.viewSeat !== 'number' ||
      app.viewSeat < 0 ||
      app.viewSeat >= app.state.player_count
    ) {
      app.viewSeat = 0;
    }
    return app.viewSeat;
  }

  function isViewingSelf() {
    return getViewedSeat() === 0;
  }

  function setViewSeat(seat) {
    if (!app.state) return;
    var next =
      typeof seat === 'number' && seat >= 0 && seat < app.state.player_count ? seat : 0;
    if (next === getViewedSeat()) return;
    if (app.cancelDrag) app.cancelDrag();
    app.viewSeat = next;
    app.placingAnimalCardId = null;
    app.hoveredCardId = null;
    app.hoveredCell = null;
    app.lastAnimated = null;
    renderAll();
  }

  function syncSelectedColor() {
    if (!app.state || app.state.active_seat !== 0) {
      app.selectedColor = null;
      return;
    }
    var pending = app.state.pending_tokens;
    if (pending.length === 0) {
      app.selectedColor = null;
      return;
    }
    if (app.inTutorial) {
      var step = TUT.computeStep(app.state);
      if (step && step.preferColor && pending.indexOf(step.preferColor) !== -1) {
        app.selectedColor = step.preferColor;
        return;
      }
    }
    if (!app.selectedColor || pending.indexOf(app.selectedColor) === -1) {
      app.selectedColor = pending[0];
    }
  }

  function executeHumanAction(action, fxInfo) {
    if (!app.state || app.state.status !== 'active' || app.state.active_seat !== 0) {
      return false;
    }
    if (!isViewingSelf()) {
      app.viewSeat = 0;
    }
    if (app.inTutorial) {
      var step = TUT.computeStep(app.state);
      if (!TUT.allowsAction(step, action)) {
        showToast(step.desc);
        return false;
      }
    }
    if (app.onlineMode) {
      if (root.HarmoniesOnline && root.HarmoniesOnline.sendAction(action)) {
        app.pendingPlacement = fxInfo && fxInfo.selectTarget ? action.card_id : null;
        if (fxInfo && fxInfo.closeModal) {
          closeModal(fxInfo.closeModal);
        }
        return true;
      }
      return false;
    }
    var prevState = app.state;
    var prevLog = app.log.slice();
    var actionRound = prevState.round;
    var prevBreakdown = E.scoreBreakdown(prevState.players[0], prevState.board_side);
    var res;
    try {
      res = E.applyAction(prevState, 0, action);
    } catch (err) {
      SFX.playError();
      showToast('此操作不符合规则：' + err.message);
      return false;
    }

    if (action.type === 'end_turn') {
      app.turnUndoStack = [];
      app.placingAnimalCardId = null;
      app.selectedColor = null;
    } else {
      app.turnUndoStack.push({
        state: prevState, log: prevLog,
        selectedColor: action.type === 'place_token' ? action.color : app.selectedColor,
      });
    }

    app.state = res.state;
    var nextBreakdown = E.scoreBreakdown(app.state.players[0], app.state.board_side);
    var delta = nextBreakdown.total - prevBreakdown.total;

    // Sound, Animation, Particles & Log
    if (action.type === 'choose_spirit') {
      var sp = E.CARDS[action.card_id];
      SFX.playSpiritAwaken();
      pushLog(0, '选择了自然之灵「' + sp.name + '」', actionRound);
      showToast('已选定自然之灵「' + sp.name + '」');
    } else if (action.type === 'take_tokens') {
      SFX.playGroupPickup();
      pushLog(0, '拿取第 ' + (action.group + 1) + ' 组圆片', actionRound);
    } else if (action.type === 'place_token') {
      var newStack = app.state.players[0].board[action.cell];
      SFX.playWoodTap(newStack.length, action.color);
      app.lastAnimated = { cell: action.cell, kind: 'token', stackLen: newStack.length };
      var popupTxt = '';
      if (delta > 0) {
        popupTxt = '+' + delta + ' 分';
      } else if (delta < 0) {
        popupTxt = delta + ' 分';
      }
      var completedSanctEvent = null;
      if (res.events) {
        for (var evi = 0; evi < res.events.length; evi++) {
          if (res.events[evi].type === 'harmonies_sanctuary_completed') {
            completedSanctEvent = res.events[evi];
            break;
          }
        }
      }
      if (completedSanctEvent) {
        var csDef = E.SANCTUARIES[completedSanctEvent.sanctuary_id];
        SFX.playCardComplete();
        popupTxt = '⛩ ' + (csDef ? csDef.name : '圣所') + '建成!' + (delta > 0 ? ' +' + delta : '');
        pushLog(0, '在格 ' + (action.cell + 1) + ' 建成4层圣所「' + (csDef ? csDef.name : '') + '」！', actionRound);
        showToast('⛩ 圣所「' + (csDef ? csDef.name : '') + '」已建成并释放手牌槽！');
      } else {
        pushLog(0, '放置' + E.COLOR_META[action.color].name + '于格 ' + (action.cell + 1), actionRound);
      }
      setTimeout(function () {
        spawnBoardFx(action.cell, popupTxt, action.color, !!completedSanctEvent);
      }, 20);
    } else if (action.type === 'take_animal') {
      var cardDef = E.CARDS[action.card_id];
      SFX.playCardFlip();
      pushLog(0, (cardDef.whisper ? '拿取低语牌「' : '拿取动物牌「') + cardDef.name + '」', actionRound);
      var readyNow = E.animalTargets(app.state.players[0], action.card_id, null, matchOptsForState(app.state)).length;
      if (readyNow > 0 && fxInfo && fxInfo.selectTarget) {
        app.placingAnimalCardId = action.card_id;
      } else if (readyNow > 0) {
        showToast('已拿取「' + cardDef.name + '」— 棋盘已有 ' + readyNow + ' 处栖息地可立即安置！');
      } else {
        showToast('已拿取「' + cardDef.name + '」');
      }
    } else if (action.type === 'take_sanctuary') {
      var sDef = E.SANCTUARIES[action.sanctuary_id];
      SFX.playCardFlip();
      pushLog(0, '拿取圣所「' + (sDef ? sDef.name : action.sanctuary_id) + '」', actionRound);
      showToast('已拿取圣所「' + (sDef ? sDef.name : '') + '」— 现可按其4层顺序打破常规堆叠！');
    } else if (action.type === 'place_animal_sanctuary') {
      var saCard = E.CARDS[action.card_id];
      var saSanct = E.SANCTUARIES[action.sanctuary_id];
      var saEntry = app.state.players[0].sanctuaries.filter(function (x) { return x.id === action.sanctuary_id; })[0];
      SFX.playCardComplete();
      app.placingAnimalCardId = null;
      pushLog(
        0,
        '将「' + saCard.name + '」末枚方块安置于圣所「' + saSanct.name + '」（已完成归档）',
        actionRound
      );
      if (saEntry && saEntry.cell !== null) {
        setTimeout(function () {
          spawnBoardFx(saEntry.cell, '⛩ ' + saCard.name + ' +' + delta + '分 ★', saCard.theme, true);
        }, 20);
      }
      showToast('「' + saCard.name + '」末枚方块已入驻圣所「' + saSanct.name + '」并完成归档！');
    } else if (action.type === 'place_animal') {
      var pCard = E.CARDS[action.card_id];
      var entry = app.state.players[0].cards.filter(function (c) {
        return c.id === action.card_id;
      })[0];
      var completed = entry && E.isCardComplete(entry);
      if (pCard.spirit) {
        SFX.playSpiritAwaken();
      } else if (completed) {
        SFX.playCardComplete();
      } else {
        SFX.playAnimalSettle();
      }
      app.placingAnimalCardId = null;
      app.lastAnimated = { cell: action.cell, kind: 'cube' };
      var animLabel = pCard.spirit
        ? '✧ ' + pCard.name + (delta > 0 ? ' +' + delta : ' 觉醒')
        : pCard.name + (delta > 0 ? ' +' + delta + '分' : '') + (completed ? ' ★完成!' : '');
      pushLog(0, '在格 ' + (action.cell + 1) + ' 安置「' + pCard.name + '」' + (completed ? '（已完成归档）' : ''), actionRound);
      setTimeout(function () {
        spawnBoardFx(action.cell, animLabel, pCard.theme, true);
      }, 20);
      if (completed && !pCard.spirit) {
        showToast('「' + pCard.name + '」全部完成并归档，释放 1 个手牌槽！');
      }
    } else if (action.type === 'end_turn') {
      SFX.playEndTurn();
      if (app.inTutorial && prevState.players[0].turns === 0 && TUT.computeStep(app.state).done) {
        showToast('首回合 ' + nextBreakdown.total + ' 分 · 树木 ' + nextBreakdown.trees +
          '、河流 ' + nextBreakdown.water + '、田野 ' + nextBreakdown.fields +
          '、狐獴 ' + nextBreakdown.animals + '。接下来可自由练习。');
      }
      pushLog(
        0,
        action.discard_card
          ? '替换「' + E.CARDS[action.discard_card].name + '」并结束回合'
          : '结束本回合（当前 ' + app.state.players[0].score + ' 分）',
        actionRound
      );
    }

    syncSelectedColor();
    saveMatchToStorage();
    renderAll();

    if (app.state.status === 'finished') {
      handleMatchFinished();
    } else if (app.state.active_seat !== 0) {
      scheduleAiStep();
    } else {
      maybeOpenSpiritModal();
    }

    if (fxInfo && fxInfo.closeModal) {
      closeModal(fxInfo.closeModal);
    }
    if (action.type === 'take_tokens' || (fxInfo && fxInfo.selectTarget)) revealBoard();
    if (app.inTutorial && narrowTable() && action.type === 'place_token' && TUT.computeStep(app.state).index === 4) {
      var market = dom.marketCardsRow.getBoundingClientRect();
      if (market.top < 0) dom.marketCardsRow.scrollIntoView({ block: 'center' });
    }
    if (action.type === 'end_turn' && app.state.status === 'active') revealSupply();
    return true;
  }

  function returnedToken(before, after) {
    if (after.length !== before.length + 1) return null;
    var remaining = after.slice();
    for (var i = 0; i < before.length; i++) {
      var index = remaining.indexOf(before[i]);
      if (index === -1) return null;
      remaining.splice(index, 1);
    }
    return remaining[0];
  }

  function undoHumanTurnStep() {
    if (app.onlineMode) {
      if (!app.onlineCanUndo) return;
      if (!app.state || app.state.active_seat !== 0 || app.state.status !== 'active') return;
      if (root.HarmoniesOnline) root.HarmoniesOnline.sendUndo();
      return;
    }
    if (app.turnUndoStack.length === 0) return;
    if (!app.state || app.state.active_seat !== 0 || app.state.status !== 'active') return;
    var snap = app.turnUndoStack.pop();
    var beforeUndo = app.state.pending_tokens;
    dom.boardFxLayer.replaceChildren();
    if (snap && snap.state && snap.state.schema_version) {
      app.state = snap.state;
      if (Array.isArray(snap.log)) {
        app.log = snap.log;
      }
    } else {
      app.state = snap;
    }
    app.placingAnimalCardId = null;
    app.lastAnimated = null;
    // Older saves only contain the board and log.
    app.selectedColor = snap.selectedColor || returnedToken(beforeUndo, app.state.pending_tokens) || app.selectedColor;
    SFX.playUndo();
    syncSelectedColor();
    saveMatchToStorage();
    renderAll();
    maybeOpenSpiritModal();
    showToast('已撤销本回合上一步操作');
  }

  function scheduleAiStep() {
    cancelAiLoop();
    if (!app.state || app.state.status !== 'active' || app.state.active_seat === 0) {
      return;
    }
    var token = app.sessionToken;
    var activeSeat = app.state.active_seat;
    app.aiStatusBySeat[activeSeat] = '正在思考地形与栖息地…';
    renderOpponentsAndMobileBar();
    renderTurnCommandBar();

    app.aiTimer = setTimeout(function () {
      if (token !== app.sessionToken) return;
      runSingleAiAction(token);
    }, 340);
  }

  function runSingleAiAction(token) {
    if (token !== app.sessionToken) return;
    if (!app.state || app.state.status !== 'active' || app.state.active_seat === 0) {
      return;
    }

    var seat = app.state.active_seat;
    var prevState = app.state;
    var actionRound = prevState.round;
    var res;
    try {
      res = AI.playStep(prevState, seat);
    } catch (err) {
      console.error('[harmonies-ai] paused', err);
      app.aiStatusBySeat[seat] = 'AI 行动暂停';
      renderTurnCommandBar();
      showToast('AI 行动暂停，当前棋盘已保留。');
      return;
    }
    var action = res.action;
    var desc = AI.describeActionZh(action);
    app.state = res.state;
    app.aiStatusBySeat[seat] = desc;

    var aiPendingFx = null;
    var watchingThisAi = seat === getViewedSeat();
    if (action.type === 'take_tokens') {
      if (watchingThisAi) SFX.playGroupPickup();
    } else if (action.type === 'take_animal' || action.type === 'take_sanctuary') {
      if (watchingThisAi) SFX.playCardFlip();
    } else if (action.type === 'place_token') {
      var aiStack = app.state.players[seat].board[action.cell] || [];
      SFX.playWoodTap(watchingThisAi ? aiStack.length : 1, action.color);
      if (watchingThisAi) {
        app.lastAnimated = { cell: action.cell, kind: 'token', stackLen: aiStack.length };
        var prevBdAi = E.scoreBreakdown(prevState.players[seat], prevState.board_side);
        var nextBdAi = E.scoreBreakdown(app.state.players[seat], app.state.board_side);
        var aiDelta = nextBdAi.total - prevBdAi.total;
        var aiColMeta = E.COLOR_META[action.color];
        var aiSanctEvent = null;
        if (res.events) {
          for (var evi = 0; evi < res.events.length; evi++) {
            if (res.events[evi].type === 'harmonies_sanctuary_completed') {
              aiSanctEvent = res.events[evi];
              break;
            }
          }
        }
        if (aiSanctEvent) {
          var aiCsDef = E.SANCTUARIES[aiSanctEvent.sanctuary_id];
          SFX.playCardComplete();
          aiPendingFx = {
            cell: action.cell,
            text: '⛩ ' + (aiCsDef ? aiCsDef.name : '圣所') + '建成!' + (aiDelta > 0 ? ' +' + aiDelta : ''),
            color: action.color,
            isAnimal: true,
          };
        } else {
          aiPendingFx = {
            cell: action.cell,
            text:
              aiDelta > 0
                ? '+' + aiDelta + ' 分'
                : aiDelta < 0
                ? aiDelta + ' 分'
                : aiColMeta
                ? aiColMeta.name
                : '',
            color: action.color,
            isAnimal: false,
          };
        }
      }
    } else if (action.type === 'place_animal') {
      var aiCard = E.CARDS[action.card_id];
      if (watchingThisAi && aiCard) {
        var aiEntry = app.state.players[seat].cards.filter(function (c) {
          return c.id === action.card_id;
        })[0];
        var aiCompleted = aiEntry && E.isCardComplete(aiEntry);
        if (aiCard.spirit) {
          SFX.playSpiritAwaken();
        } else if (aiCompleted) {
          SFX.playCardComplete();
        } else {
          SFX.playAnimalSettle();
        }
        app.lastAnimated = { cell: action.cell, kind: 'cube' };
        var prevBdA = E.scoreBreakdown(prevState.players[seat], prevState.board_side);
        var nextBdA = E.scoreBreakdown(app.state.players[seat], app.state.board_side);
        var aDiff = nextBdA.total - prevBdA.total;
        aiPendingFx = {
          cell: action.cell,
          text: aiCard.spirit
            ? '✧ ' + aiCard.name + (aDiff > 0 ? ' +' + aDiff : ' 觉醒')
            : aiCard.name + (aDiff > 0 ? ' +' + aDiff + '分' : '') + (aiCompleted ? ' ★完成!' : ''),
          color: aiCard.theme,
          isAnimal: true,
        };
      } else {
        SFX.playAnimalSettle();
      }
    } else if (action.type === 'place_animal_sanctuary') {
      var aiSaCard = E.CARDS[action.card_id];
      var aiSaEntry = (app.state.players[seat].sanctuaries || []).filter(function (x) {
        return x.id === action.sanctuary_id;
      })[0];
      if (watchingThisAi) {
        SFX.playCardComplete();
        if (aiSaCard && aiSaEntry && aiSaEntry.cell !== null) {
          var prevBdS = E.scoreBreakdown(prevState.players[seat], prevState.board_side);
          var nextBdS = E.scoreBreakdown(app.state.players[seat], app.state.board_side);
          var sDiff = nextBdS.total - prevBdS.total;
          aiPendingFx = {
            cell: aiSaEntry.cell,
            text: '⛩ ' + aiSaCard.name + (sDiff > 0 ? ' +' + sDiff + '分' : '') + ' ★',
            color: aiSaCard.theme,
            isAnimal: true,
          };
        }
      } else {
        SFX.playAnimalSettle();
      }
    } else if (action.type === 'end_turn') {
      app.aiStatusBySeat[seat] = '等待下一轮';
    }

    if (
      action.type === 'choose_spirit' ||
      action.type === 'take_animal' ||
      action.type === 'take_sanctuary' ||
      action.type === 'place_animal' ||
      action.type === 'place_animal_sanctuary' ||
      action.type === 'end_turn'
    ) {
      pushLog(seat, desc, actionRound);
    }

    saveMatchToStorage();
    renderAll();

    if (aiPendingFx) {
      setTimeout(function () {
        spawnBoardFx(aiPendingFx.cell, aiPendingFx.text, aiPendingFx.color, aiPendingFx.isAnimal);
      }, 20);
    }

    if (app.state.status === 'finished') {
      handleMatchFinished();
      return;
    }

    if (app.state.active_seat !== 0) {
      var delay = action.type === 'end_turn' ? 380 : 270;
      app.aiTimer = setTimeout(function () {
        if (token !== app.sessionToken) return;
        runSingleAiAction(token);
      }, delay);
    } else {
      app.aiStatusBySeat = {};
      if (app.viewSeat !== 0) {
        app.viewSeat = 0;
      }
      syncSelectedColor();
      renderAll();
      maybeOpenSpiritModal();
    }
  }

  function spawnVictoryCelebration() {
    if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var sheet = document.querySelector('#gameover-modal .modal-gameover');
    if (!sheet) return;
    var existing = sheet.querySelector('.victory-confetti-layer');
    if (existing) existing.remove();
    var layer = document.createElement('div');
    layer.className = 'victory-confetti-layer';
    layer.setAttribute('aria-hidden', 'true');
    var palette = ['#ffe48f', '#8ef2a8', '#7fd6eb', '#f5b07c', '#fff6d6', '#c8a6ff'];
    for (var i = 0; i < 28; i++) {
      var piece = document.createElement('span');
      piece.className = 'victory-confetti-piece';
      piece.style.left = (6 + Math.random() * 88).toFixed(1) + '%';
      piece.style.background = palette[i % palette.length];
      piece.style.setProperty('--drift', ((Math.random() - 0.5) * 90).toFixed(1) + 'px');
      piece.style.setProperty('--rot', ((Math.random() - 0.5) * 520).toFixed(0) + 'deg');
      piece.style.animationDelay = (Math.random() * 0.45).toFixed(2) + 's';
      piece.style.animationDuration = (1.35 + Math.random() * 0.7).toFixed(2) + 's';
      layer.appendChild(piece);
    }
    sheet.appendChild(layer);
    setTimeout(function () {
      if (layer.parentNode) layer.parentNode.removeChild(layer);
    }, 2600);
  }

  function handleMatchFinished() {
    cancelAiLoop();
    SFX.playVictory();
    renderGameOverModal();
    openModal('gameover-modal');
    if (app.state) {
      var ranks = E.rankings(app.state);
      var humanWon = app.state.player_count === 1 || ranks.some(function (r) { return r.rank === 1 && r.seat === 0; });
      if (humanWon) {
        spawnVictoryCelebration();
      }
    }
  }

  /* =========================================================================
     New Game & Tutorial Lifecycle
     ========================================================================= */
  function startNewGame(players, side, spirits, seedInput, crescendo, pulse) {
    if (app.onlineMode || (root.HarmoniesOnline && root.HarmoniesOnline.isInRoom())) {
      showToast('当前处于联机房间中，请先退出房间再开启单机新局');
      return;
    }
    cancelAiLoop();
    app.inTutorial = false;
    app.savedMatchBackup = null;
    var seed =
      typeof seedInput === 'number' && Number.isInteger(seedInput)
        ? seedInput
        : Math.floor(Math.random() * 900000000) + 100000;

    var useCrescendo = !!crescendo;
    var usePulse = !!pulse;

    app.state = E.newGame(players, seed, {
      board_side: side,
      nature_spirits: spirits,
      crescendo: useCrescendo,
      pulse: usePulse,
    });
    app.turnUndoStack = [];
    app.log = [];
    app.selectedColor = null;
    app.placingAnimalCardId = null;
    app.hoveredCardId = null;
    app.hoveredCell = null;
    app.lastAnimated = null;
    app.viewSeat = 0;
    app.aiStatusBySeat = {};

    var modeLabel =
      players === 1
        ? '单人挑战'
        : '人机 ' + players + ' 人局（' + (players - 1) + ' 位 AI）';
    var expParts = [];
    if (spirits) expParts.push('自然之灵');
    if (useCrescendo) expParts.push('共鸣渐强');
    if (usePulse) expParts.push('律动');
    pushLog(
      0,
      '开启新局：' +
        modeLabel +
        ' · ' +
        sideMeta(side).name +
        (expParts.length > 0 ? ' · ' + expParts.join(' + ') : '')
    );

    syncSelectedColor();
    saveMatchToStorage();
    closeAllModals();
    renderAll();
    revealSupply();
    maybeOpenSpiritModal();
  }

  function startInteractiveTutorial() {
    if (app.onlineMode || (root.HarmoniesOnline && root.HarmoniesOnline.isInRoom())) {
      showToast('联机房间中不可进入互动教程，请先退出房间');
      return;
    }
    cancelAiLoop();
    if (!app.inTutorial && app.state) {
      app.savedMatchBackup = {
        state: E.cloneState(app.state),
        turnUndoStack: E.cloneState(app.turnUndoStack),
        selectedColor: app.selectedColor,
        log: app.log.slice(),
      };
    }
    app.inTutorial = true;
    app.state = TUT.createTutorialState();
    app.turnUndoStack = [];
    app.log = [{ seat: 0, actor: '教程', round: 1, text: '进入 6 步互动实操教程' }];
    app.placingAnimalCardId = null;
    app.selectedColor = null;
    app.lastAnimated = null;
    app.viewSeat = 0;
    app.aiStatusBySeat = {};

    closeAllModals();
    syncSelectedColor();
    renderAll();
    revealSupply();
  }

  function exitInteractiveTutorial() {
    cancelAiLoop();
    app.inTutorial = false;
    app.placingAnimalCardId = null;
    app.lastAnimated = null;
    app.viewSeat = 0;
    if (app.savedMatchBackup) {
      app.state = app.savedMatchBackup.state;
      app.turnUndoStack = app.savedMatchBackup.turnUndoStack;
      app.log = app.savedMatchBackup.log;
      app.selectedColor = app.savedMatchBackup.selectedColor;
      app.savedMatchBackup = null;
      showToast('已恢复你的正式对局');
    } else {
      returnToLobby();
      showToast('已退出互动教程，返回大厅');
      return;
    }
    syncSelectedColor();
    renderAll();
    if (!(root.HarmoniesOnline && root.HarmoniesOnline.isInRoom())) {
      if (app.state.status === 'active' && app.state.active_seat !== 0) {
        scheduleAiStep();
      } else {
        maybeOpenSpiritModal();
      }
    }
  }

  /* =========================================================================
     Rendering: Top Bar, Supply, Board, Hand, Opponents, Modals
     ========================================================================= */
  function renderAll() {
    if (!app.state) return;
    renderTopBar();
    renderTutorialBanner();
    renderTokenSupply();
    renderMarketCards();
    renderSanctuarySupply();
    renderTurnCommandBar();
    renderBoardViewTabs();
    renderPlayerBoard();
    renderScoreRibbon();
    renderHandAndArchive();
    renderOpponentsAndMobileBar();
    renderActivityLog();
  }

  function renderTopBar() {
    var st = app.state;
    var bagLen =
      typeof st.bag_count === 'number'
        ? st.bag_count
        : Array.isArray(st.bag)
        ? st.bag.length
        : 0;
    var deckLen =
      typeof st.deck_count === 'number'
        ? st.deck_count
        : Array.isArray(st.deck)
        ? st.deck.length
        : 0;
    dom.roundPill.textContent = '第 ' + st.round + ' 轮';
    var score = '我 ' + st.players[0].score;
    if (st.players.length > 1) {
      var leader = 1;
      for (var seat = 2; seat < st.players.length; seat++) {
        if (st.players[seat].score > st.players[leader].score) leader = seat;
      }
      var name = Array.from(seatDisplayName(leader));
      score += ' · ' + name.slice(0, 4).join('') + (name.length > 4 ? '…' : '') + ' ' + st.players[leader].score;
    }
    [$('live-score'), $('mobile-live-score')].forEach(function (btn) {
      btn.textContent = score;
      btn.setAttribute('aria-label', score + '，查看我的得分细分');
    });
    dom.sidePill.textContent = sideMeta(st.board_side).name;
    dom.bagPill.textContent = '袋 ' + bagLen;
    dom.deckPill.textContent = '牌 ' + deckLen;

    if (dom.expPill) {
      var expBadges = [];
      if (st.nature_spirits) expBadges.push('✧灵');
      if (st.crescendo) expBadges.push('❖共鸣渐强');
      if (st.pulse) expBadges.push('♪律动');
      if (expBadges.length > 0) {
        dom.expPill.classList.remove('hidden');
        dom.expPill.textContent = expBadges.join(' · ');
        dom.expPill.title = '已启用扩展：' + expBadges.join(' / ');
      } else {
        dom.expPill.classList.add('hidden');
      }
    }

    if (st.final_round !== null && st.status === 'active') {
      dom.finalPill.classList.remove('hidden');
      dom.finalPill.textContent =
        st.end_reason === 'bag_empty' ? '终局轮 · 袋空' : '终局轮 · 满盘';
    } else if (st.status === 'active' && E.isLastTurn(st)) {
      var lowBoard = E.emptySpacesCount(st.players[st.active_seat], st.board_side) <= 2;
      dom.finalPill.classList.remove('hidden');
      dom.finalPill.textContent = lowBoard ? '终局预警 · 满盘' : '终局预警 · 袋空';
    } else if (st.status === 'finished') {
      dom.finalPill.classList.remove('hidden');
      dom.finalPill.textContent = '已结算';
    } else {
      dom.finalPill.classList.add('hidden');
    }

    var muted = SFX.isMuted();
    dom.soundIco.textContent = muted ? '🔇' : '🔊';
    dom.soundTxt.textContent = muted ? '静音' : '音效';
    if (dom.btnSound) {
      dom.btnSound.setAttribute('aria-pressed', muted ? 'true' : 'false');
    }
  }

  function renderTutorialBanner() {
    var step = app.inTutorial && TUT.computeStep(app.state);
    $('btn-exit-practice').classList.toggle('hidden', !(step && step.practice));
    if (!step || step.practice) {
      dom.tutorialBanner.classList.add('hidden');
      return;
    }
    dom.tutorialBanner.classList.remove('hidden');
    dom.tutorialStepBadge.textContent = '实操教程 ' + step.index + ' / ' + step.total;
    dom.tutorialTitle.textContent = step.title;
    dom.tutorialDesc.textContent = step.desc;
    dom.btnTutorialNext.classList.add('hidden');
  }

  function renderTokenSupply() {
    var st = app.state;
    var isHumanTurn = st.status === 'active' && st.active_seat === 0 && st.players[0].spirit_choices.length === 0;
    var canTakeGroup = isHumanTurn && st.taken_group === null;
    var tutStep = app.inTutorial ? TUT.computeStep(st) : null;

    dom.tokenSupplyHint.textContent =
      st.player_count === 1
        ? canTakeGroup
          ? '单人模式：选 1 组（其余 6 枚回合末弃置）'
          : '已拿取本回合地形'
        : canTakeGroup
        ? (tutStep && !tutStep.practice ? '请选择第 1 组圆片' : '点击任意圆片盘拿取 3 枚地形')
        : st.taken_group !== null
        ? '已拿取第 ' + (st.taken_group + 1) + ' 组圆片'
        : '等待对手行动';

    dom.tokenGroupsTray.innerHTML = '';
    var positions = [
      { x: 0, y: -20 },
      { x: -20, y: 14 },
      { x: 20, y: 14 },
    ];

    for (var g = 0; g < st.token_groups.length; g++) {
      var group = st.token_groups[g];
      var btn = document.createElement('button');
      btn.type = 'button';
      var isEmpty = group.length === 0;
      var selectable = canTakeGroup && !isEmpty &&
        TUT.allowsAction(tutStep, { type: 'take_tokens', group: g });
      btn.className =
        'token-coaster' +
        (isEmpty ? ' taken' : '') +
        (selectable ? ' selectable' : ' disabled') +
        (tutStep && tutStep.spotlight === 'group-' + g ? ' tutorial-spotlight' : '');
      btn.disabled = !canTakeGroup || isEmpty;
      if (!selectable) btn.setAttribute('aria-disabled', 'true');
      btn.title = isEmpty
        ? '本组圆片已被拿取'
        : '第 ' +
          (g + 1) +
          ' 组：' +
          group
            .map(function (c) {
              return E.COLOR_META[c].name;
            })
            .join(' + ') +
          (selectable ? '（快捷键 ' + (g + 1) + '）' : '');

      if (isEmpty) {
        var lbl = document.createElement('span');
        lbl.className = 'coaster-taken-lbl';
        lbl.textContent = '已拿取';
        btn.appendChild(lbl);
      } else {
        var svg = svgEl('svg', { viewBox: '-52 -46 104 94', class: 'coaster-svg' });
        for (var i = 0; i < group.length; i++) {
          var pos = positions[i] || { x: 0, y: 0 };
          svg.appendChild(buildWoodenDiscGroup(group[i], pos.x, pos.y, 20, 14, 6.5, true, false));
        }
        btn.appendChild(svg);
      }

      var numBadge = document.createElement('span');
      numBadge.className = 'coaster-num';
      numBadge.textContent = String(g + 1);
      btn.appendChild(numBadge);

      (function (groupIndex) {
        btn.addEventListener('click', function () {
          executeHumanAction({ type: 'take_tokens', group: groupIndex });
        });
      })(g);

      dom.tokenGroupsTray.appendChild(btn);
    }
  }

  function renderMarketCards() {
    var st = app.state;
    var p0 = st.players[0];
    var isHumanTurn = st.status === 'active' && st.active_seat === 0 && p0.spirit_choices.length === 0;
    var canDraft = isHumanTurn && !st.took_card && E.incompleteCount(p0) < 4;
    var tutStep = app.inTutorial ? TUT.computeStep(st) : null;

    dom.marketCardsRow.className =
      'market-cards-row' + (st.player_count === 1 ? ' solo-market' : '');

    if (tutStep && !tutStep.practice && !st.took_card) {
      dom.marketSupplyHint.textContent = tutStep.index === 4 ? '选择第 1 张「狐獴」' : '放完圆片后拿取狐獴';
    } else if (st.took_card && isHumanTurn) {
      dom.marketSupplyHint.textContent = '本回合已拿取 1 张牌（仍可点击放大查看）';
    } else if (E.incompleteCount(p0) >= 4) {
      dom.marketSupplyHint.textContent = '手牌已满 4 张（完成 1 张后释放槽位）';
    } else {
      dom.marketSupplyHint.textContent = '点卡面放大详情并拿取（每回合限 1 张）';
    }

    dom.marketCardsRow.innerHTML = '';
    for (var i = 0; i < st.market.length; i++) {
      var cardId = st.market[i];
      var def = E.CARDS[cardId];
      var canTakeCard = canDraft && TUT.allowsAction(tutStep, { type: 'take_animal', card_id: cardId });
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        'card-tile' +
        (canTakeCard ? ' can-take' : '') +
        (tutStep && tutStep.spotlight === 'market-' + cardId ? ' tutorial-spotlight' : '');
      btn.dataset.cardId = cardId;
      btn.title = def.code + ' ' + def.name + ' — 点击放大查看';

      var img = document.createElement('img');
      img.src = def.svg;
      img.alt = def.code + ' ' + def.name;
      btn.appendChild(img);

      var diagram = buildHabitatMiniDiagramSvg(def);
      if (diagram) {
        var summary = document.createElement('span');
        summary.className = 'market-pattern';
        summary.setAttribute('aria-hidden', 'true');
        summary.appendChild(diagram);
        var points = document.createElement('b');
        points.textContent = def.whisper ? '2/5' : '+' + def.points[0];
        summary.appendChild(points);
        btn.appendChild(summary);
        btn.title += def.whisper ? ' · 独居 2 分，共栖 5 分' : ' · 首次安置 ' + def.points[0] + ' 分';
      }
      if (canTakeCard) {
        var readyCount = E.animalTargets(p0, cardId, null, matchOptsForState(st)).length;
        var pill = document.createElement('span');
        pill.className = 'card-badge-pill ' + (readyCount > 0 ? 'badge-place' : 'badge-take');
        pill.textContent = readyCount > 0 ? '可拿·即放' : '可拿取';
        btn.appendChild(pill);
      }

      (function (cid) {
        btn.addEventListener('click', function () {
          SFX.playClick();
          openCardDetailModal(cid, 'market');
        });
      })(cardId);

      dom.marketCardsRow.appendChild(btn);
    }
  }

  function renderSanctuarySupply() {
    if (!dom.sanctuarySupplyBlock || !dom.sanctuaryCardsRow) return;
    var st = app.state;
    var show = !!(st && st.crescendo);
    dom.sanctuarySupplyBlock.classList.toggle('hidden', !show);
    if (dom.sanctuarySupplyDivider) {
      dom.sanctuarySupplyDivider.classList.toggle('hidden', !show);
    }
    if (!show) return;

    var p0 = st.players[0];
    var isHumanTurn = st.status === 'active' && st.active_seat === 0 && p0.spirit_choices.length === 0;
    var canDraft = isHumanTurn && !st.took_sanctuary && E.incompleteCount(p0) < 4;

    if (dom.sanctuarySupplyHint) {
      if (st.took_sanctuary && isHumanTurn) {
        dom.sanctuarySupplyHint.textContent = '本回合已拿取 1 枚圣所';
      } else if (E.incompleteCount(p0) >= 4) {
        dom.sanctuarySupplyHint.textContent = '手牌已满 4 张（与圣所共享槽位）';
      } else {
        dom.sanctuarySupplyHint.textContent = '点板块放大与拿取（剩 ' + (st.sanctuary_deck ? st.sanctuary_deck.length : 0) + ' 枚）';
      }
    }

    dom.sanctuaryCardsRow.innerHTML = '';
    var list = st.sanctuary_market || [];
    for (var i = 0; i < list.length; i++) {
      var sid = list[i];
      var sDef = E.SANCTUARIES[sid];
      if (!sDef) continue;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'card-tile sanctuary-tile' + (canDraft ? ' can-take' : '');
      btn.title = sDef.code + ' ' + sDef.name + ' — 点击查看 4 层圣所堆叠与拿取';

      var img = document.createElement('img');
      img.src = sDef.svg;
      img.alt = sDef.code + ' ' + sDef.name;
      btn.appendChild(img);

      if (canDraft) {
        var pill = document.createElement('span');
        pill.className = 'card-badge-pill badge-sanctuary';
        pill.textContent = '⛩ 可拿取';
        btn.appendChild(pill);
      }

      (function (sanctuaryId) {
        btn.addEventListener('click', function () {
          SFX.playClick();
          openSanctuaryDetailModal(sanctuaryId, 'market');
        });
      })(sid);

      dom.sanctuaryCardsRow.appendChild(btn);
    }
  }

  function narrowTable() {
    return root.matchMedia('(max-width: 860px)').matches;
  }

  function revealBoard() {
    if (!narrowTable()) return;
    var board = dom.playerBoardSvg.getBoundingClientRect();
    var top = Math.max(0, document.querySelector('.top-bar').getBoundingClientRect().bottom);
    var bottom = $('turn-command-bar').getBoundingClientRect().top;
    if (board.bottom > bottom || board.top < top) {
      root.scrollBy(0, board.top - top - Math.max(0, (bottom - top - board.height) / 2));
    }
  }

  function revealSupply() {
    if (narrowTable()) root.scrollTo(0, 0);
  }

  function stackTip(color, side) {
    switch (color) {
      case 'blue':
        return side === 'B' ? '放在空格，用水域分割岛屿' :
          side === 'D' ? '放在空格，连成河流并灌溉相邻干旱格' : '放在空格，连成更长的河流';
      case 'green':
        return '放在空格或 1–2 层树干上，树木 ' + (side === 'D' ? '1/4/9 分，干旱格 0 分' : '1/3/7 分');
      case 'yellow':
        return '放在空格，至少 2 格相连' + (side === 'D' ? '，灌溉后每组 6 分' : '，每组 5 分');
      case 'red':
        return '放在空格或单层灰、棕、红上，' + (side === 'C' ? '邻 4 色得 8 分' : '邻 3 色得 5 分');
      default:
        return E.COLOR_META[color].stackTip;
    }
  }

  function readyCards() {
    var st = app.state;
    var player = st.players[0];
    var opts = matchOptsForState(st);
    return player.cards.filter(function (card) {
      return !E.isCardComplete(card) && (E.animalTargets(player, card.id, null, opts).length > 0 ||
        (st.crescendo && E.sanctuaryAnimalTargets(player, card.id).length > 0));
    });
  }

  function showReadyCards() {
    var cards = readyCards();
    if (cards.length === 1) {
      openCardDetailModal(cards[0].id, 'hand');
      return;
    }
    var list = $('ready-list');
    list.replaceChildren();
    cards.forEach(function (card) {
      var button = document.createElement('button');
      button.className = 'tactile-btn btn-emerald';
      button.textContent = E.CARDS[card.id].name;
      button.addEventListener('click', function () {
        closeModal('ready-modal');
        openCardDetailModal(card.id, 'hand');
      });
      list.appendChild(button);
    });
    openModal('ready-modal');
  }

  // Pointer capture keeps the drag alive over SVG discs, labels and gaps.
  // A tap still uses the button's normal click path.
  function bindTokenDrag(button, color) {
    var start = null;
    var ghost = null;
    var hover = null;
    var dragged = false;

    function targetAt(ev) {
      var el = document.elementFromPoint(ev.clientX, ev.clientY);
      return el && el.closest('#player-board-svg .hex-cell.legal-token');
    }

    function clear() {
      if (hover) hover.classList.remove('drag-over');
      if (ghost) ghost.remove();
      start = ghost = hover = app.cancelDrag = null;
      button.classList.remove('is-dragging');
    }

    button.addEventListener('pointerdown', function (ev) {
      if (ev.button !== 0 || !ev.isPrimary || button.disabled) return;
      if (app.cancelDrag) app.cancelDrag();
      dragged = false;
      start = ev;
      button.setPointerCapture(ev.pointerId);
      app.cancelDrag = clear;
    });
    button.addEventListener('pointermove', function (ev) {
      if (!start || start.pointerId !== ev.pointerId) return;
      if (!dragged) {
        if (Math.hypot(ev.clientX - start.clientX, ev.clientY - start.clientY) < 6) return;
        dragged = true;
        app.selectedColor = color;
        dom.pendingDock.querySelectorAll('.pending-token-btn').forEach(function (token) {
          var selected = token.dataset.color === color;
          token.classList.toggle('active', selected);
          token.setAttribute('aria-pressed', String(selected));
        });
        dom.stackTipLine.textContent = E.COLOR_META[color].name + '叠放规则：' + stackTip(color, app.state.board_side);
        dom.turnGuideText.textContent = '把' + E.COLOR_META[color].name + '拖到金色高亮格，松开放置。';
        renderPlayerBoard();
        ghost = makeMiniDiscSvg(color);
        ghost.classList.add('drag-disc');
        document.body.appendChild(ghost);
        button.classList.add('is-dragging');
      }
      ghost.style.transform = 'translate(' + ev.clientX + 'px,' + ev.clientY + 'px)';
      if (hover) hover.classList.remove('drag-over');
      hover = targetAt(ev);
      if (hover) hover.classList.add('drag-over');
    });
    button.addEventListener('pointerup', function (ev) {
      if (!start || start.pointerId !== ev.pointerId) return;
      var target = dragged && targetAt(ev);
      clear();
      if (target) onBoardHexClicked(Number(target.dataset.cell));
      else if (dragged) renderTurnCommandBar();
    });
    button.addEventListener('lostpointercapture', function (ev) {
      if (!start || start.pointerId !== ev.pointerId) return;
      clear();
      if (dragged) renderTurnCommandBar();
    });
    button.addEventListener('click', function (ev) {
      if (dragged && ev.detail) return;
      SFX.playClick();
      app.placingAnimalCardId = null;
      app.selectedColor = color;
      saveMatchToStorage();
      renderTurnCommandBar();
      renderPlayerBoard();
      renderHandAndArchive();
    });
  }

  function renderPlayerTabsInto(container, st) {
    if (!container || !st) return;
    var viewedSeat = getViewedSeat();
    container.innerHTML = '';

    for (var s = 0; s < st.player_count; s++) {
      var p = st.players[s];
      var isSel = s === viewedSeat;
      var isTurn = st.status === 'active' && st.active_seat === s;
      var seatInfo = app.onlineMode && app.onlineSeats ? app.onlineSeats[s] : null;

      var tab = document.createElement('button');
      tab.type = 'button';
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', isSel ? 'true' : 'false');
      tab.className =
        'board-view-tab' +
        (isSel ? ' is-active' : '') +
        (isTurn ? ' is-turn' : '');

      var label = s === 0 ? '我的棋盘' : seatDisplayName(s);
      var statusBadge = '';
      if (seatInfo && s !== 0) {
        if (seatInfo.bot) statusBadge = 'AI';
        else if (seatInfo.autoBot) statusBadge = '托管';
        else if (seatInfo.online === false) statusBadge = '离线';
      }

      tab.innerHTML =
        (isTurn ? '<span class="bvt-turn-dot" aria-hidden="true"></span>' : '') +
        '<span class="bvt-name">' +
        escapeHtml(label) +
        '</span>' +
        (statusBadge ? '<span class="bvt-tag">' + statusBadge + '</span>' : '') +
        '<span class="bvt-score">' +
        p.score +
        '分</span>';

      (function (targetSeat) {
        tab.addEventListener('click', function () {
          SFX.playClick();
          setViewSeat(targetSeat);
        });
      })(s);

      container.appendChild(tab);
    }
  }

  function renderBoardViewTabs() {
    var st = app.state;
    if (!st || st.player_count <= 1) {
      if (dom.boardViewTabs) dom.boardViewTabs.classList.add('hidden');
      if (dom.spectateBanner) dom.spectateBanner.classList.add('hidden');
      return;
    }

    var viewedSeat = getViewedSeat();
    if (dom.boardViewTabs) {
      dom.boardViewTabs.classList.remove('hidden');
      renderPlayerTabsInto(dom.boardViewTabs, st);
    }

    if (dom.spectateBanner) {
      if (viewedSeat === 0) {
        dom.spectateBanner.classList.add('hidden');
      } else {
        dom.spectateBanner.classList.remove('hidden');
        var oppName = seatDisplayName(viewedSeat);
        var oppActive = st.status === 'active' && st.active_seat === viewedSeat;
        if (dom.spectateBannerTitle) {
          dom.spectateBannerTitle.textContent = '👁 正在观看「' + oppName + '」的棋盘';
        }
        if (dom.spectateBannerSub) {
          dom.spectateBannerSub.textContent = oppActive
            ? '对方正在行动中，每步落子与得分实时同步'
            : st.status === 'active' && st.active_seat === 0
            ? '现在已轮到你行动，点击右侧切回操作'
            : '实时观战视角（只读）';
        }
      }
    }
  }

  function renderTurnCommandBar() {
    if (app.cancelDrag) app.cancelDrag();
    var st = app.state;
    var p0 = st.players[0];
    var viewedSeat = getViewedSeat();
    var viewingSelf = viewedSeat === 0;
    var isHuman = st.status === 'active' && st.active_seat === 0;
    var tutStep = app.inTutorial ? TUT.computeStep(st) : null;

    dom.turnActorDot.className =
      'turn-actor-dot' +
      (st.status === 'finished' ? ' finished' : isHuman ? '' : ' ai-turn');

    if (st.status === 'finished') {
      dom.turnGuideText.textContent = '对局已结束！你可以切换上方标签查看各方棋盘或重新打开结算明细。';
    } else if (!isHuman) {
      var aiName = seatDisplayName(st.active_seat);
      if (app.onlineMode) {
        var activeSeatInfo = app.onlineSeats && app.onlineSeats[st.active_seat];
        var waitDetail = activeSeatInfo && activeSeatInfo.bot
          ? 'AI 思考中…'
          : activeSeatInfo && activeSeatInfo.autoBot
          ? '离线托管中…'
          : activeSeatInfo && activeSeatInfo.online === false
          ? '玩家离线，等待重连或托管…'
          : '等待对方操作…';
        dom.turnGuideText.textContent = '轮到「' + aiName + '」行动：' + waitDetail;
      } else {
        dom.turnGuideText.textContent =
          '轮到「' + aiName + '」行动：' + (app.aiStatusBySeat[st.active_seat] || '思考中…');
      }
    } else if (!viewingSelf) {
      dom.turnGuideText.textContent =
        '轮到你行动！当前正观看「' + seatDisplayName(viewedSeat) + '」的棋盘，点下方按钮可切回。';
    } else if (p0.spirit_choices.length > 0) {
      dom.turnGuideText.textContent = '开局阶段：请先从 2 张自然之灵中选择 1 张。';
    } else if (app.placingAnimalCardId) {
      dom.turnGuideText.textContent = '点绿色高亮格安置「' + E.CARDS[app.placingAnimalCardId].name + '」';
    } else if (tutStep && !tutStep.practice) {
      dom.turnGuideText.textContent = tutStep.index === 5 ? '点「可安置」选择狐獴，安置到第 13 格。' : tutStep.desc;
    } else if (st.taken_group === null) {
      dom.turnGuideText.textContent = '选一组圆片，也可以先拿牌或安置动物。';
    } else if (st.pending_tokens.length > 0) {
      dom.turnGuideText.textContent = '已选' + E.COLOR_META[app.selectedColor].name +
        '，点金色格放置 · 还剩 ' + st.pending_tokens.length + ' 枚';
    }

    // Pending tokens dock
    dom.pendingDock.innerHTML = '';
    if (isHuman && !viewingSelf) {
      var returnTurnBtn = document.createElement('button');
      returnTurnBtn.type = 'button';
      returnTurnBtn.className = 'tactile-btn btn-gold btn-sm turn-return-board-btn';
      returnTurnBtn.textContent = '返回我的棋盘操作';
      returnTurnBtn.addEventListener('click', function () {
        SFX.playClick();
        setViewSeat(0);
      });
      dom.pendingDock.appendChild(returnTurnBtn);
    } else if (isHuman && st.pending_tokens.length > 0) {
      // Group counts by color order in pending_tokens
      var seenOrder = [];
      var counts = {};
      for (var i = 0; i < st.pending_tokens.length; i++) {
        var c = st.pending_tokens[i];
        if (!counts[c]) {
          counts[c] = 0;
          seenOrder.push(c);
        }
        counts[c]++;
      }
      for (var k = 0; k < seenOrder.length; k++) {
        var color = seenOrder[k];
        var pBtn = document.createElement('button');
        pBtn.type = 'button';
        pBtn.disabled = !!(tutStep && tutStep.preferColor && tutStep.preferColor !== color);
        pBtn.setAttribute('data-color', color);
        var isActive = !app.placingAnimalCardId && app.selectedColor === color;
        pBtn.className =
          'pending-token-btn' +
          (isActive ? ' active' : '') +
          (tutStep && tutStep.spotlight === 'pending' && isActive ? ' tutorial-spotlight' : '');
        pBtn.title =
          E.COLOR_META[color].name +
          '：点击或拖拽到金色高亮六角格放置（快捷键 ' +
          (k + 1) +
          '）';
        pBtn.appendChild(makeMiniDiscSvg(color));
        var txt = document.createElement('span');
        txt.textContent =
          E.COLOR_META[color].name + (counts[color] > 1 ? ' ×' + counts[color] : '');
        pBtn.appendChild(txt);
        pBtn.setAttribute('aria-pressed', String(isActive));
        bindTokenDrag(pBtn, color);
        dom.pendingDock.appendChild(pBtn);
      }
    } else if (st.status === 'active' && isHuman) {
      var emptySpan = document.createElement('span');
      emptySpan.className = 'pending-empty-label';
      emptySpan.textContent =
        st.taken_group === null ? '待放圆片：请先从上方选组' : '✓ 本回合 3 枚圆片已放完';
      dom.pendingDock.appendChild(emptySpan);
    } else if (st.status === 'active') {
      // Show currently acting opponent's remaining pending tokens live!
      if (st.active_seat !== 0 && st.pending_tokens.length > 0) {
        var oppLbl = document.createElement('span');
        oppLbl.className = 'pending-empty-label';
        oppLbl.textContent = '对方待放：';
        dom.pendingDock.appendChild(oppLbl);

        var oppOrder = [];
        var oppCounts = {};
        for (var oi = 0; oi < st.pending_tokens.length; oi++) {
          var oc = st.pending_tokens[oi];
          if (!oppCounts[oc]) {
            oppCounts[oc] = 0;
            oppOrder.push(oc);
          }
          oppCounts[oc]++;
        }
        for (var ok = 0; ok < oppOrder.length; ok++) {
          var oCol = oppOrder[ok];
          var oPill = document.createElement('span');
          oPill.className = 'pending-token-readonly';
          oPill.appendChild(makeMiniDiscSvg(oCol));
          var oTxt = document.createElement('span');
          oTxt.textContent =
            E.COLOR_META[oCol].name + (oppCounts[oCol] > 1 ? ' ×' + oppCounts[oCol] : '');
          oPill.appendChild(oTxt);
          dom.pendingDock.appendChild(oPill);
        }
      }
    } else if (st.status === 'finished') {
      var resBtn = document.createElement('button');
      resBtn.type = 'button';
      resBtn.className = 'tactile-btn btn-gold btn-sm';
      resBtn.textContent = '查看最终结算细分';
      resBtn.addEventListener('click', function () {
        renderGameOverModal();
        openModal('gameover-modal');
      });
      dom.pendingDock.appendChild(resBtn);
    }

    // Animal placement mode bar
    if (app.placingAnimalCardId && isHuman && viewingSelf) {
      var cardObj = E.CARDS[app.placingAnimalCardId];
      dom.animalModeBar.classList.remove('hidden');
      dom.animalModeText.textContent = '正在安置「' + cardObj.name + '」— 点击绿色高亮格';
    } else {
      dom.animalModeBar.classList.add('hidden');
    }

    // Undo & End Turn buttons
    var canUndo = viewingSelf && (app.onlineMode
      ? isHuman && !!app.onlineCanUndo
      : isHuman && app.turnUndoStack.length > 0);
    dom.btnUndo.disabled = !canUndo;
    dom.btnUndo.innerHTML =
      !app.onlineMode && canUndo
        ? '<span>↶ 撤销<span class="undo-count"> (' + app.turnUndoStack.length + ')</span></span>'
        : '<span>↶ 撤销</span>';

    var canEndTurn =
      viewingSelf &&
      isHuman &&
      p0.spirit_choices.length === 0 &&
      st.taken_group !== null &&
      st.pending_tokens.length === 0 &&
      TUT.allowsAction(tutStep, { type: 'end_turn' });
    dom.btnEndTurn.disabled = !canEndTurn;
    var lastTurn = canEndTurn && E.isLastTurn(st);
    dom.btnEndTurn.textContent = lastTurn ? '结束我的最后一回合' : canEndTurn ? '结束回合 ✓' : '结束回合';
    dom.btnEndTurn.classList.toggle('last-turn', lastTurn);
    dom.btnEndTurn.title = lastTurn ? '结束后你将不再行动（Enter）' : '放完圆片后结束回合（Enter）';
    var ready = viewingSelf && isHuman && !p0.spirit_choices.length && !app.placingAnimalCardId ? readyCards() : [];
    var readyButton = $('btn-ready-animals');
    readyButton.classList.toggle('hidden', !ready.length);
    readyButton.textContent = '可安置 ' + ready.length;
    readyButton.setAttribute('aria-label', '可安置 ' + ready.length + ' 张手牌，' +
      ready.map(function (card) { return E.CARDS[card.id].name; }).join('、'));
    $('turn-command-bar').classList.toggle('is-my-turn', isHuman);
    $('turn-command-bar').classList.toggle('placing-animal', !!app.placingAnimalCardId && viewingSelf);
    $('turn-command-bar').classList.toggle('has-pending', !!st.pending_tokens.length && isHuman && viewingSelf);
    dom.btnEndTurn.classList.toggle(
      'tutorial-spotlight',
      !!(tutStep && tutStep.spotlight === 'end-turn' && canEndTurn)
    );

    if (!viewingSelf) {
      dom.stackTipLine.textContent = '观战模式：点击对手手牌或棋盘格子可查看栖息地与叠层，点上方标签随时切换视角。';
    } else if (app.placingAnimalCardId) {
      dom.stackTipLine.textContent = '放置方块后目标格锁定，周围的辅助格仍可改建。';
    } else if (isHuman && app.selectedColor) {
      dom.stackTipLine.textContent = E.COLOR_META[app.selectedColor].name + '叠放规则：' + stackTip(app.selectedColor, st.board_side);
    } else if (tutStep && !tutStep.practice && isHuman) {
      dom.stackTipLine.textContent = tutStep.title;
    } else if (canEndTurn) {
      dom.turnGuideText.textContent = lastTurn ? '这是你的最后一回合，结束后无法再行动。' :
        (ready.length ? '还有 ' + ready.length + ' 张手牌可安置，可继续或结束回合。' :
        (st.took_card ? '圆片已放完，可以结束回合。' : '圆片已放完，可再拿一张牌或结束回合。'));
      dom.stackTipLine.textContent = ready.length ? '点「可安置」查看落点。结束回合会跳过余下操作。' : '点牌面查看栖息地与得分。';
    } else {
      dom.stackTipLine.textContent = '点牌面查看栖息地与得分。快捷键 1–5 选盘或圆片，Z 撤销，Enter 结束回合。';
    }
  }

  /* =========================================================================
     Hex Board SVG Renderer (Shared by Main Parchment Board & Opponent Mini-Boards)
     ========================================================================= */
  function drawParchmentBackgroundArtwork(svg, boardSide) {
    var bgGroup = svgEl('g', { 'pointer-events': 'none', opacity: 0.45 });
    if (boardSide === 'A') {
      // Subtle flowing river ribbons along board margins
      bgGroup.appendChild(
        svgEl('path', {
          d: 'M14,132 Q42,165 24,225 T36,348 T18,465',
          fill: 'none',
          stroke: '#5a99a8',
          'stroke-width': 3.2,
          'stroke-linecap': 'round',
          opacity: 0.4,
        })
      );
      bgGroup.appendChild(
        svgEl('path', {
          d: 'M504,95 Q476,150 494,215 T480,350 T502,445',
          fill: 'none',
          stroke: '#5a99a8',
          'stroke-width': 3.2,
          'stroke-linecap': 'round',
          opacity: 0.4,
        })
      );
    } else {
      // Subtle archipelago wave ribbons along board margins
      bgGroup.appendChild(
        svgEl('path', {
          d: 'M18,472 Q42,460 66,472 T114,472 M404,472 Q428,460 452,472 T500,472',
          fill: 'none',
          stroke: '#4f8c9b',
          'stroke-width': 2.5,
          'stroke-linecap': 'round',
          opacity: 0.45,
        })
      );
      bgGroup.appendChild(
        svgEl('path', {
          d: 'M24,78 Q46,68 68,78 T112,78 M408,78 Q430,68 452,78 T496,78',
          fill: 'none',
          stroke: '#4f8c9b',
          'stroke-width': 2.1,
          'stroke-linecap': 'round',
          opacity: 0.34,
        })
      );
    }
    svg.appendChild(bgGroup);
  }

  function renderBoardIntoSvg(svg, player, boardSide, options) {
    var opts = options || {};
    var interactive = !!opts.interactive;
    var legalTokenSet = opts.legalTokenSet || {};
    var legalAnimalSet = opts.legalAnimalSet || {};
    var supportSet = opts.supportSet || {};
    var tutorialHintSet = opts.tutorialHintSet || {};
    var animInfo = opts.animInfo || null;
    var isMini = !!opts.mini;

    svg.innerHTML = '';

    if (!isMini) {
      drawParchmentBackgroundArtwork(svg, boardSide);
    }

    // Pass 1: Hex parchment sockets & highlight rings
    var socketsLayer = svgEl('g', { class: 'board-sockets-layer' });
    var sCellMap = E.sanctuaryCellMap ? E.sanctuaryCellMap(player) : {};
    for (var i = 0; i < E.CELLS.length; i++) {
      var cell = E.CELLS[i];
      var center = CELL_CENTERS[i];
      var isBlocked = E.isBlockedCell(i, boardSide);
      var isDryCell = boardSide === 'D' && !E.isCellIrrigated(i, player.board, 'D');
      var isInitFertile = boardSide === 'D' && E.isInitialOrdinaryCell(i, 'D');
      var isTokenLegal = !isBlocked && !!legalTokenSet[i];
      var isAnimalLegal = !isBlocked && !!legalAnimalSet[i];
      var isSupport = !isBlocked && !!supportSet[i];
      var isTutHint = !isBlocked && !!tutorialHintSet[i];

      var cellAttrs = {
        class:
          'hex-cell' +
          (isBlocked ? ' hex-blocked' : '') +
          (isDryCell ? ' hex-dry' : '') +
          (boardSide === 'D' && !isDryCell ? ' hex-irrigated' : '') +
          (interactive && (isTokenLegal || isAnimalLegal) ? ' interactive' : '') +
          (isTokenLegal ? ' legal-token' : '') +
          (isAnimalLegal ? ' legal-animal' : '') +
          (isSupport ? ' habitat-support' : '') +
          (isTutHint ? ' tutorial-focus' : ''),
        'data-cell': i,
      };
      if (interactive && !isBlocked) {
        var cStack = player.board[i];
        var cCube = player.cubes[i];
        var cWCube = player.whisper_cubes ? player.whisper_cubes[i] : null;
        var cDesc =
          cStack.length === 0
            ? '空格'
            : cStack
                .map(function (c) {
                  return E.COLOR_META[c].name;
                })
                .join('、') +
              '（' +
              cStack.length +
              '层）';
        cellAttrs.role = 'button';
        cellAttrs.tabindex = '0';
        cellAttrs['aria-label'] =
          '格 ' +
          (i + 1) +
          (boardSide === 'D' ? (isDryCell ? '（干旱）' : '（已灌溉）') : '') +
          '：' +
          cDesc +
          (cCube ? '，已安置' + E.CARDS[cCube].name : '') +
          (cWCube ? '，低语' + E.CARDS[cWCube].name : '') +
          (isAnimalLegal ? '，可安置动物' : isTokenLegal ? '，可放置圆片' : '');
      }
      var cellGroup = svgEl('g', cellAttrs);

      if (isBlocked) {
        // Side C blocked center chasm / carved stone medallion
        cellGroup.appendChild(
          svgEl('polygon', {
            points: hexPoints(center.x, center.y, HEX_R - 2.2),
            fill: '#403428',
            stroke: '#8b7350',
            'stroke-width': isMini ? 2.4 : 1.8,
          })
        );
        cellGroup.appendChild(
          svgEl('polygon', {
            points: hexPoints(center.x, center.y, HEX_R - 8),
            fill: '#2b221a',
            stroke: '#b59763',
            'stroke-opacity': 0.55,
            'stroke-width': 1.2,
            'stroke-dasharray': '4 3',
          })
        );
        if (!isMini) {
          var blkTxt = svgEl('text', {
            x: center.x,
            y: center.y + 4,
            'text-anchor': 'middle',
            fill: '#cdb07b',
            'fill-opacity': 0.78,
            'font-size': 12,
            'font-weight': 800,
            'pointer-events': 'none',
          });
          blkTxt.textContent = '禁放';
          cellGroup.appendChild(blkTxt);
        }
        socketsLayer.appendChild(cellGroup);
        continue;
      }

      var outerFill = isDryCell
        ? '#cfa875'
        : boardSide === 'D'
        ? '#b8cc9a'
        : '#d9c39a';
      var outerStroke = isDryCell
        ? '#9c7344'
        : boardSide === 'D'
        ? '#6a8e58'
        : '#a88c5e';
      var innerFill = isDryCell
        ? player.board[i].length === 0
          ? '#e8cfa4'
          : '#dfc08e'
        : boardSide === 'D'
        ? player.board[i].length === 0
          ? '#eaf2dc'
          : '#dce8c7'
        : player.board[i].length === 0
        ? '#f6ecd7'
        : '#efe1c2';

      // Outer subtle cardboard ridge
      cellGroup.appendChild(
        svgEl('polygon', {
          points: hexPoints(center.x, center.y, HEX_R - 2.2),
          fill: outerFill,
          stroke: outerStroke,
          'stroke-width': isMini ? 2.4 : 1.4,
        })
      );

      // Inner warm parchment recessed hex
      cellGroup.appendChild(
        svgEl('polygon', {
          points: hexPoints(center.x, center.y, HEX_R - 6),
          fill: innerFill,
          stroke: isDryCell ? '#b88c56' : boardSide === 'D' ? '#81a66d' : '#c7ae80',
          'stroke-width': isMini ? 1.4 : 1.1,
        })
      );

      if (!isMini && boardSide === 'D' && player.board[i].length === 0) {
        var soilMark = svgEl('text', {
          x: center.x,
          y: center.y + 4,
          'text-anchor': 'middle',
          fill: isDryCell ? '#9e703c' : '#4a7a42',
          'fill-opacity': isDryCell ? 0.55 : 0.7,
          'font-size': isDryCell ? 11 : 12,
          'font-weight': 700,
          'pointer-events': 'none',
        });
        soilMark.textContent = isDryCell ? '☀干' : isInitFertile ? '✦沃' : '💧润';
        cellGroup.appendChild(soilMark);
      }

      if (!isMini) {
        // Subtle hex index (1..23) in bottom corner
        var lbl = svgEl('text', {
          x: center.x,
          y: center.y + 37.5,
          'text-anchor': 'middle',
          fill: isDryCell ? '#825c30' : '#987c52',
          'fill-opacity': player.board[i].length === 0 ? 0.72 : 0.42,
          'font-size': 10,
          'font-weight': 700,
          'pointer-events': 'none',
        });
        lbl.textContent = String(i + 1);
        cellGroup.appendChild(lbl);
      }

      if (isSupport) {
        cellGroup.appendChild(
          svgEl('polygon', {
            points: hexPoints(center.x, center.y, HEX_R - 4),
            class: 'hex-support-ring',
            'pointer-events': 'none',
          })
        );
      }

      if (isTokenLegal || isAnimalLegal || isTutHint) {
        cellGroup.appendChild(
          svgEl('polygon', {
            points: hexPoints(center.x, center.y, HEX_R - 3.5),
            class: 'hex-highlight-ring',
            'pointer-events': 'none',
          })
        );
      }

      if (interactive) {
        (function (cellIndex, groupEl) {
          groupEl.addEventListener('click', function () {
            onBoardHexClicked(cellIndex);
          });
          groupEl.addEventListener('keydown', function (ev) {
            if (ev.key === 'Enter' || ev.key === ' ') {
              ev.preventDefault();
              onBoardHexClicked(cellIndex);
            }
          });
          groupEl.addEventListener('focus', function () {
            onBoardHexHover(cellIndex);
          });
          groupEl.addEventListener('blur', function () {
            onBoardHexLeave(cellIndex);
          });
          groupEl.addEventListener('mouseenter', function () {
            onBoardHexHover(cellIndex);
          });
          groupEl.addEventListener('mouseleave', function () {
            onBoardHexLeave(cellIndex);
          });
        })(i, cellGroup);
      }

      socketsLayer.appendChild(cellGroup);
    }
    svg.appendChild(socketsLayer);

    // Pass 2: Dedicated non-destructive hover/preview overlay layer
    var hoverLayer = svgEl('g', { class: 'board-hover-layer', 'pointer-events': 'none' });
    svg.appendChild(hoverLayer);

    // Pass 3: 3D Stacked Wooden Discs & Isometric Animal/Whisper Cubes in painter's top-to-bottom order
    var piecesLayer = svgEl('g', { class: 'board-pieces-layer', 'pointer-events': 'none' });
    var whisperArr = player.whisper_cubes || [];
    for (var rIdx = 0; rIdx < RENDER_ORDER.length; rIdx++) {
      var ci = RENDER_ORDER[rIdx];
      var stack = player.board[ci];
      var cube = player.cubes[ci];
      var wCube = whisperArr[ci] !== undefined ? whisperArr[ci] : null;
      var sanctAtCell = sCellMap[ci] || null;
      if (stack.length === 0 && cube === null && wCube === null) continue;

      var ctr = CELL_CENTERS[ci];
      var baseY = ctr.y + (stack.length >= 4 ? 7 : 4);
      var stepY = stack.length >= 4 ? 10 : 12;

      for (var layer = 0; layer < stack.length; layer++) {
        var shouldAnimDisc =
          animInfo &&
          animInfo.cell === ci &&
          animInfo.kind === 'token' &&
          layer === stack.length - 1;
        piecesLayer.appendChild(
          buildWoodenDiscGroup(
            stack[layer],
            ctr.x,
            baseY - layer * stepY,
            34,
            22.5,
            stack.length >= 4 ? 9.0 : 10.5,
            !isMini && layer === stack.length - 1,
            shouldAnimDisc
          )
        );
      }

      // Height badge for stacks of 2, 3, or 4 on main board
      if (!isMini && stack.length >= 2) {
        var badgeY = baseY - (stack.length - 1) * stepY - 19;
        var hPill = svgEl('g', {
          transform: 'translate(' + (ctr.x + 25).toFixed(1) + ',' + badgeY.toFixed(1) + ')',
        });
        hPill.appendChild(
          svgEl('rect', {
            x: -10,
            y: -8,
            width: 20,
            height: 15,
            rx: 7.5,
            fill: sanctAtCell ? '#4d320e' : '#2a1d12',
            'fill-opacity': 0.9,
            stroke: sanctAtCell ? '#ffd97a' : '#f0d394',
            'stroke-width': sanctAtCell ? 1.4 : 1,
          })
        );
        var hTxt = svgEl('text', {
          x: 0,
          y: 3,
          'text-anchor': 'middle',
          fill: '#fff2cc',
          'font-size': 9.5,
          'font-weight': 800,
        });
        hTxt.textContent = sanctAtCell ? '⛩4' : '×' + stack.length;
        hPill.appendChild(hTxt);
        piecesLayer.appendChild(hPill);
      }

      // Completed Sanctuary crown & hosted final animal count
      if (sanctAtCell) {
        var sTopY = baseY - (stack.length - 1) * stepY - 16;
        var sBadge = svgEl('g', {
          transform: 'translate(' + ctr.x.toFixed(1) + ',' + sTopY.toFixed(1) + ')',
        });
        sBadge.appendChild(
          svgEl('rect', {
            x: -18,
            y: -10,
            width: 36,
            height: 18,
            rx: 9,
            fill: '#23363f',
            stroke: '#f7d87c',
            'stroke-width': 1.5,
          })
        );
        var sLbl = svgEl('text', {
          x: 0,
          y: 3,
          'text-anchor': 'middle',
          fill: '#ffe89e',
          'font-size': 10,
          'font-weight': 800,
        });
        var hostedCnt = sanctAtCell.animals ? sanctAtCell.animals.length : 0;
        sLbl.textContent = hostedCnt > 0 ? '⛩×' + hostedCnt : '⛩圣所';
        sBadge.appendChild(sLbl);
        piecesLayer.appendChild(sBadge);
      }

      var topCubeY = baseY - Math.max(0, stack.length - 1) * stepY - 17;
      var shouldAnimCube = animInfo && animInfo.cell === ci && animInfo.kind === 'cube';
      if (cube !== null && wCube !== null) {
        // Coexisting Animal/Spirit + Purple Whisper cube side-by-side (+5 pts synergy!)
        piecesLayer.appendChild(
          buildAnimalCubeGroup(cube, ctr.x - 10, topCubeY, isMini ? 1.0 : 0.88, shouldAnimCube)
        );
        piecesLayer.appendChild(
          buildAnimalCubeGroup(wCube, ctr.x + 11, topCubeY + 1, isMini ? 1.0 : 0.88, shouldAnimCube)
        );
      } else if (cube !== null) {
        piecesLayer.appendChild(
          buildAnimalCubeGroup(cube, ctr.x, topCubeY, isMini ? 1.15 : 1.0, shouldAnimCube)
        );
      } else if (wCube !== null) {
        piecesLayer.appendChild(
          buildAnimalCubeGroup(wCube, ctr.x, topCubeY, isMini ? 1.15 : 1.0, shouldAnimCube)
        );
      }
    }
    svg.appendChild(piecesLayer);
  }

  function computeBoardHighlightSets() {
    var st = app.state;
    var p0 = st.players[0];
    var isHuman =
      isViewingSelf() &&
      st.status === 'active' &&
      st.active_seat === 0 &&
      p0.spirit_choices.length === 0;
    var legalTokenSet = {};
    var legalAnimalSet = {};
    var supportSet = {};
    var tutorialHintSet = {};
    var step = app.inTutorial ? TUT.computeStep(st) : null;

    if (isHuman) {
      if (app.placingAnimalCardId) {
        var matches = E.matchingHabitatPlacements(p0, app.placingAnimalCardId, null, matchOptsForState(st));
        for (var i = 0; i < matches.length; i++) {
          if (TUT.allowsAction(step, { type: 'place_animal', card_id: app.placingAnimalCardId, cell: matches[i].target })) {
            legalAnimalSet[matches[i].target] = true;
          }
        }
      } else if (app.selectedColor && st.pending_tokens.indexOf(app.selectedColor) !== -1) {
        for (var c = 0; c < E.CELLS.length; c++) {
          if (E.canStackForPlayer(p0, c, app.selectedColor, st.board_side) &&
              TUT.allowsAction(step, { type: 'place_token', color: app.selectedColor, cell: c })) {
            legalTokenSet[c] = true;
            if (step && !step.practice) tutorialHintSet[c] = true;
          }
        }
      }
    }

    return {
      legalTokenSet: legalTokenSet,
      legalAnimalSet: legalAnimalSet,
      supportSet: supportSet,
      tutorialHintSet: tutorialHintSet,
    };
  }

  function updateBoardHoverPreview() {
    var hoverLayer = dom.playerBoardSvg.querySelector('.board-hover-layer');
    if (!hoverLayer || !app.state) return;
    hoverLayer.innerHTML = '';

    var st = app.state;
    var viewedSeat = getViewedSeat();
    var vp = st.players[viewedSeat];
    var isHuman =
      viewedSeat === 0 &&
      st.status === 'active' &&
      st.active_seat === 0 &&
      vp.spirit_choices.length === 0;
    if (!isHuman && !app.hoveredCardId) return;

    var supportCells = {};
    var previewTargets = {};

    if (isHuman && app.placingAnimalCardId) {
      var matches = E.matchingHabitatPlacements(vp, app.placingAnimalCardId, null, matchOptsForState(st));
      var showOnlyMatch = matches.length === 1 && narrowTable();
      for (var i = 0; i < matches.length; i++) {
        if (matches[i].target === app.hoveredCell || showOnlyMatch) {
          for (var k = 0; k < matches[i].cells.length; k++) {
            supportCells[matches[i].cells[k]] = true;
          }
        }
      }
    } else if (!app.placingAnimalCardId && app.hoveredCardId && E.CARDS[app.hoveredCardId]) {
      var hMatches = E.matchingHabitatPlacements(vp, app.hoveredCardId, null, matchOptsForState(st));
      for (var hi = 0; hi < hMatches.length; hi++) {
        previewTargets[hMatches[hi].target] = true;
        for (var hk = 0; hk < hMatches[hi].cells.length; hk++) {
          supportCells[hMatches[hi].cells[hk]] = true;
        }
      }
    }

    var sKeys = Object.keys(supportCells);
    for (var s = 0; s < sKeys.length; s++) {
      var sc = Number(sKeys[s]);
      var sCtr = CELL_CENTERS[sc];
      hoverLayer.appendChild(
        svgEl('polygon', {
          points: hexPoints(sCtr.x, sCtr.y, HEX_R - 4),
          stroke: '#1e8a48',
          'stroke-width': 2.8,
          'stroke-dasharray': '5 3',
          fill: 'rgba(108, 224, 146, 0.18)',
        })
      );
    }

    var tKeys = Object.keys(previewTargets);
    for (var t = 0; t < tKeys.length; t++) {
      var tc = Number(tKeys[t]);
      var tCtr = CELL_CENTERS[tc];
      hoverLayer.appendChild(
        svgEl('polygon', {
          points: hexPoints(tCtr.x, tCtr.y, HEX_R - 3.5),
          stroke: '#1f9d52',
          'stroke-width': 3.6,
          fill: 'rgba(94, 214, 136, 0.28)',
        })
      );
    }
  }

  function renderPlayerBoard() {
    var st = app.state;
    var viewedSeat = getViewedSeat();
    var vp = st.players[viewedSeat];
    dom.parchmentFrame.setAttribute('data-side', st.board_side);
    dom.parchmentFrame.classList.toggle('is-spectating', viewedSeat !== 0);
    var sideLabel = sideMeta(st.board_side).name + '版图';
    dom.boardSideBadge.textContent =
      viewedSeat === 0 ? sideLabel : seatDisplayName(viewedSeat) + ' · ' + sideLabel;
    var emptyCnt = E.emptySpacesCount(vp, st.board_side);
    dom.boardEmptyBadge.textContent =
      '剩余空格 ' + emptyCnt + (emptyCnt <= 2 ? '（终局线！）' : '');

    var sets = computeBoardHighlightSets();
    renderBoardIntoSvg(dom.playerBoardSvg, vp, st.board_side, {
      interactive: true,
      legalTokenSet: sets.legalTokenSet,
      legalAnimalSet: sets.legalAnimalSet,
      supportSet: {},
      tutorialHintSet: viewedSeat === 0 ? sets.tutorialHintSet : {},
      animInfo: app.lastAnimated,
    });
    if (app.hoveredCell === null) {
      dom.boardHoverCaption.textContent =
        viewedSeat === 0
          ? '点选六角格查看地形与叠层'
          : '观战「' + seatDisplayName(viewedSeat) + '」：悬停或点击六角格查看叠层';
    }
    updateBoardHoverPreview();
    // Consume one-shot bounce animation flag after render
    app.lastAnimated = null;
  }

  function onBoardHexClicked(cellIdx) {
    var st = app.state;
    if (!st) return;
    if (E.isBlockedCell(cellIdx, st.board_side)) return;
    var viewedSeat = getViewedSeat();
    if (viewedSeat !== 0) {
      var vp = st.players[viewedSeat];
      if (vp) {
        var vSanctMap = E.sanctuaryCellMap(vp);
        if (vSanctMap[cellIdx]) {
          SFX.playClick();
          openSanctuaryDetailModal(vSanctMap[cellIdx].id, 'opponent', viewedSeat);
          return;
        }
        if (vp.cubes[cellIdx]) {
          SFX.playClick();
          openCardDetailModal(vp.cubes[cellIdx], 'opponent', viewedSeat);
          return;
        }
        if (vp.whisper_cubes && vp.whisper_cubes[cellIdx]) {
          SFX.playClick();
          openCardDetailModal(vp.whisper_cubes[cellIdx], 'opponent', viewedSeat);
          return;
        }
      }
      if (st.status === 'active' && st.active_seat === 0) {
        showToast('当前正观看「' + seatDisplayName(viewedSeat) + '」的棋盘，请先返回我的棋盘操作');
      }
      return;
    }
    if (st.status !== 'active' || st.active_seat !== 0) return;
    var p0 = st.players[0];
    if (p0.spirit_choices.length > 0) {
      maybeOpenSpiritModal();
      return;
    }

    if (app.placingAnimalCardId) {
      var targets = E.animalTargets(p0, app.placingAnimalCardId, null, matchOptsForState(st));
      if (targets.indexOf(cellIdx) !== -1) {
        executeHumanAction({
          type: 'place_animal',
          card_id: app.placingAnimalCardId,
          cell: cellIdx,
        });
      } else {
        SFX.playError();
        showToast('请点击绿色高亮的合法目标格，或点击「取消」退出安置');
      }
      return;
    }

    if (app.selectedColor && st.pending_tokens.indexOf(app.selectedColor) !== -1) {
      if (E.canStackForPlayer(p0, cellIdx, app.selectedColor, st.board_side)) {
        executeHumanAction({
          type: 'place_token',
          color: app.selectedColor,
          cell: cellIdx,
        });
      } else {
        SFX.playError();
        if (p0.cubes[cellIdx] !== null || (p0.whisper_cubes && p0.whisper_cubes[cellIdx] !== null)) {
          showToast('该格已有方块锁定，不可再叠放圆片');
        } else if (E.isSanctuaryCell(p0, cellIdx)) {
          showToast('该格已建成4层圣所，不可再叠放圆片');
        } else {
          showToast(
            E.COLOR_META[app.selectedColor].name +
              '无法叠放于此格：' +
              stackTip(app.selectedColor, st.board_side)
          );
        }
      }
      return;
    }

    // Clicking a hex with a completed sanctuary or cube inspects it!
    var sMap = E.sanctuaryCellMap(p0);
    if (sMap[cellIdx]) {
      SFX.playClick();
      openSanctuaryDetailModal(sMap[cellIdx].id, 'archive');
      return;
    }
    if (p0.cubes[cellIdx]) {
      SFX.playClick();
      openCardDetailModal(p0.cubes[cellIdx], 'hand');
      return;
    }
    if (p0.whisper_cubes && p0.whisper_cubes[cellIdx]) {
      SFX.playClick();
      openCardDetailModal(p0.whisper_cubes[cellIdx], 'hand');
      return;
    }

    if (st.taken_group === null) {
      showToast('请先点击上方中央盘的任意一组 3 枚圆片');
    }
  }

  function onBoardHexHover(cellIdx) {
    var prevHover = app.hoveredCell;
    app.hoveredCell = cellIdx;
    var st = app.state;
    var viewedSeat = getViewedSeat();
    var vp = st.players[viewedSeat];
    var cell = E.CELLS[cellIdx];
    var stack = vp.board[cellIdx];
    var cube = vp.cubes[cellIdx];
    var wCube = vp.whisper_cubes ? vp.whisper_cubes[cellIdx] : null;
    var sMap = E.sanctuaryCellMap(vp);

    var stackText =
      stack.length === 0
        ? '空格'
        : stack
            .map(function (c) {
              return E.COLOR_META[c].name;
            })
            .join(' → ') +
          '（' +
          stack.length +
          ' 层）';
    var soilTag =
      st.board_side === 'D'
        ? E.isCellIrrigated(cellIdx, vp.board, 'D')
          ? ' [沃土/已灌溉]'
          : ' [干旱·树田0分]'
        : '';
    var sanctTag = sMap[cellIdx]
      ? ' · ⛩ 圣所「' + E.SANCTUARIES[sMap[cellIdx].id].name + '」'
      : '';
    var cubeText = cube ? ' · 已安置「' + E.CARDS[cube].name + '」🔒' : '';
    var wText = wCube
      ? ' · ❖ 低语「' + E.CARDS[wCube].name + '」(' + (cube ? '共栖5分' : '独居2分') + ')'
      : '';
    dom.boardHoverCaption.textContent =
      '格 ' + (cellIdx + 1) + ' (' + cell.q + ',' + cell.r + ')' + soilTag + '：' + stackText + sanctTag + cubeText + wText;

    if (viewedSeat === 0 && app.placingAnimalCardId && prevHover !== cellIdx) {
      updateBoardHoverPreview();
    }
  }

  function onBoardHexLeave(cellIdx) {
    if (app.hoveredCell === cellIdx) {
      app.hoveredCell = null;
      var viewedSeat = getViewedSeat();
      dom.boardHoverCaption.textContent =
        viewedSeat === 0
          ? '点选六角格查看地形与叠层'
          : '观战「' + seatDisplayName(viewedSeat) + '」：悬停或点击六角格查看叠层';
      if (viewedSeat === 0 && app.placingAnimalCardId) {
        updateBoardHoverPreview();
      }
    }
  }

  function renderScoreRibbon() {
    var st = app.state;
    var bd = E.scoreBreakdown(st.players[getViewedSeat()], st.board_side);
    var sm = sideMeta(st.board_side);
    var items = [
      {
        key: 'trees',
        ico: '🌲',
        label: '树木',
        val: bd.trees,
        tip: st.board_side === 'D' ? 'D面沃土/灌溉树木：1/2/3层得 1/4/9 分（干旱格0分）' : '顶层绿色：1/2/3层得 1/3/7 分',
      },
      { key: 'mountains', ico: '⛰', label: '山脉', val: bd.mountains, tip: '须与他山相邻：1/2/3层得 1/3/7 分' },
      {
        key: 'fields',
        ico: '🌾',
        label: '田野',
        val: bd.fields,
        tip: st.board_side === 'D' ? 'D面田野：每组≥2格且含沃土/灌溉格得 6 分' : '每组≥2格相连黄色得 5 分',
      },
      {
        key: 'buildings',
        ico: '🏠',
        label: '建筑',
        val: bd.buildings,
        tip: st.board_side === 'C' ? 'C面建筑：2层红且相邻≥4种顶层颜色得 8 分' : '2层红且相邻≥3种顶层颜色得 5 分',
      },
      {
        key: 'water',
        ico: sm.waterIcon,
        label: sm.waterLabel,
        val: bd.water,
        tip:
          st.board_side === 'B'
            ? 'B面岛屿：每个相连的非水域陆地区域（含空格）各得 5 分，因此开局整块空板自带 5 分'
            : '河流计分：最长连续河道长度（任意两格沿水域最短步数最大值）0/2/5/8/11/15，超6每格+4',
      },
      { key: 'animals', ico: '🐾', label: '动物', val: bd.animals, tip: '每张动物牌取最高已解锁分值' },
    ];
    if (st.nature_spirits) {
      items.push({
        key: 'spirits',
        ico: '✧',
        label: '自然之灵',
        val: bd.spirits,
        tip: '安置绿色自然之灵方块后按专属规则计分',
      });
    }
    if (st.crescendo) {
      items.push({
        key: 'whispers',
        ico: '❖',
        label: '低语',
        val: bd.whispers,
        tip: '低语方块：独居得 2 分，与动物或自然之灵同格共栖得 5 分',
      });
      items.push({
        key: 'sanctuaries',
        ico: '⛩',
        label: '圣所',
        val: bd.sanctuaries,
        tip: '建成4层圣所后，周围每格匹配其双色之一的顶层圆片 +3 分',
      });
    }
    items.push({
      key: 'total',
      ico: '★',
      label: '总分',
      val: bd.total,
      tip: '当前总分（含所有景观与扩展计分）',
      isTotal: true,
    });

    dom.scoreRibbon.innerHTML = '';
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var cell = document.createElement('div');
      cell.className = 'score-cell' + (it.isTotal ? ' sc-total' : '');
      cell.title = it.tip;
      cell.innerHTML =
        '<span class="sc-lbl">' +
        it.ico +
        ' ' +
        it.label +
        '</span><span class="sc-val">' +
        it.val +
        '</span>';
      dom.scoreRibbon.appendChild(cell);
    }
  }

  function renderHandAndArchive() {
    var st = app.state;
    var viewedSeat = getViewedSeat();
    var viewingSelf = viewedSeat === 0;
    var vp = st.players[viewedSeat];
    var isHuman =
      viewingSelf &&
      st.status === 'active' &&
      st.active_seat === 0 &&
      vp.spirit_choices.length === 0;
    var tutStep = viewingSelf && app.inTutorial ? TUT.computeStep(st) : null;
    var mOpts = matchOptsForState(st);

    if (dom.handPanelTitle) {
      dom.handPanelTitle.textContent = viewingSelf
        ? '我的手牌'
        : '「' + seatDisplayName(viewedSeat) + '」的手牌';
    }
    if (dom.handHint) {
      dom.handHint.textContent = viewingSelf
        ? '点卡放大/安置'
        : '实时观战（只读）· 点卡面看栖息地';
    }

    var activeCards = [];
    var completedCards = [];
    for (var i = 0; i < vp.cards.length; i++) {
      if (E.isCardComplete(vp.cards[i])) {
        completedCards.push(vp.cards[i]);
      } else {
        activeCards.push(vp.cards[i]);
      }
    }

    var activeSanctuaries = [];
    var completedSanctuaries = [];
    var pSancts = vp.sanctuaries || [];
    for (var si = 0; si < pSancts.length; si++) {
      if (pSancts[si].completed) {
        completedSanctuaries.push(pSancts[si]);
      } else {
        activeSanctuaries.push(pSancts[si]);
      }
    }

    var totalActive = activeCards.length + activeSanctuaries.length;
    dom.handCountChip.textContent = totalActive + ' / 4';
    dom.archiveCountChip.textContent = String(completedCards.length + completedSanctuaries.length);

    dom.handCardsGrid.innerHTML = '';
    for (var a = 0; a < activeCards.length; a++) {
      var entry = activeCards[a];
      var def = E.CARDS[entry.id];
      var targets = isHuman ? E.animalTargets(vp, entry.id, null, mOpts) : [];
      var sanctTargets = isHuman && st.crescendo ? E.sanctuaryAnimalTargets(vp, entry.id) : [];
      var canPlace = targets.length > 0;
      var canPlaceSanct = sanctTargets.length > 0;
      var isSelected = viewingSelf && app.placingAnimalCardId === entry.id;

      var wrap = document.createElement('div');
      wrap.className = 'hand-card-wrap';

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className =
        'card-tile' +
        (canPlace || canPlaceSanct ? ' can-place-animal' : '') +
        (isSelected ? ' selected-for-place' : '') +
        (tutStep && tutStep.spotlight === 'hand-' + entry.id ? ' tutorial-spotlight' : '');
      btn.dataset.cardId = entry.id;
      btn.title = def.code + ' ' + def.name + '（已安置 ' + entry.placed + '/' + def.points.length + '）';

      var img = document.createElement('img');
      img.src = def.svg;
      img.alt = def.code + ' ' + def.name;
      btn.appendChild(img);

      // Live placed cube pips overlay
      var track = document.createElement('div');
      track.className = 'card-cube-track';
      var totalSlots = def.points.length;
      for (var s = totalSlots - 1; s >= 0; s--) {
        var pip = document.createElement('span');
        var isFilled = s < entry.placed;
        pip.className =
          'card-cube-pip' +
          (isFilled ? ' filled' : '') +
          (def.spirit ? ' spirit-pip' : '') +
          (def.whisper ? ' whisper-pip' : '');
        pip.textContent = def.spirit ? '✧' : def.whisper ? '❖' : isFilled ? '✓' : '';
        track.appendChild(pip);
      }
      btn.appendChild(track);

      if (canPlace) {
        var badge = document.createElement('span');
        badge.className = 'card-badge-pill badge-place';
        badge.textContent = isSelected ? '点击高亮格…' : '✨ 可安置 (' + targets.length + ')';
        btn.appendChild(badge);
      } else if (canPlaceSanct) {
        var sBadge = document.createElement('span');
        sBadge.className = 'card-badge-pill badge-sanctuary';
        sBadge.textContent = '⛩ 可入圣所';
        btn.appendChild(sBadge);
      } else {
        var prog = document.createElement('span');
        prog.className = 'card-badge-pill';
        prog.textContent = def.spirit
          ? '自然之灵 · 待唤醒'
          : def.whisper
          ? '低语 ' + entry.placed + '/2'
          : entry.placed + '/' + def.points.length + (entry.placed > 0 ? ' · ' + def.points[entry.placed - 1] + '分' : '');
        btn.appendChild(prog);
      }

      (function (cid, ownerSeat, isOwn) {
        btn.addEventListener('click', function () {
          SFX.playClick();
          openCardDetailModal(cid, isOwn ? 'hand' : 'opponent', ownerSeat);
        });
        btn.addEventListener('mouseenter', function () {
          if (!app.placingAnimalCardId) {
            app.hoveredCardId = cid;
            updateBoardHoverPreview();
          }
        });
        btn.addEventListener('mouseleave', function () {
          if (app.hoveredCardId === cid) {
            app.hoveredCardId = null;
            updateBoardHoverPreview();
          }
        });
      })(entry.id, viewedSeat, viewingSelf);

      wrap.appendChild(btn);

      if (canPlace) {
        var qBtn = document.createElement('button');
        qBtn.type = 'button';
        qBtn.className =
          'tactile-btn ' +
          (isSelected ? 'btn-gold' : 'btn-emerald') +
          ' hand-quick-place-btn';
        qBtn.textContent = isSelected ? '取消安置' : '选择落点 ▸';
        qBtn.setAttribute('aria-label', (isSelected ? '取消安置' : '选择落点，') + def.name);
        (function (cid, selected) {
          qBtn.addEventListener('click', function () {
            SFX.playClick();
            app.placingAnimalCardId = selected ? null : cid;
            renderTurnCommandBar();
            renderPlayerBoard();
            renderHandAndArchive();
            if (!selected) revealBoard();
          });
        })(entry.id, isSelected);
        wrap.appendChild(qBtn);
      } else if (canPlaceSanct) {
        var qsBtn = document.createElement('button');
        qsBtn.type = 'button';
        qsBtn.className = 'tactile-btn btn-gold hand-quick-place-btn';
        qsBtn.textContent = '⛩ 入驻圣所';
        (function (cid, sid) {
          qsBtn.addEventListener('click', function () {
            executeHumanAction({
              type: 'place_animal_sanctuary',
              card_id: cid,
              sanctuary_id: sid,
            });
          });
        })(entry.id, sanctTargets[0]);
        wrap.appendChild(qsBtn);
      }

      dom.handCardsGrid.appendChild(wrap);
    }

    // Active In-Progress Sanctuaries in hand
    for (var sa = 0; sa < activeSanctuaries.length; sa++) {
      var sEntry = activeSanctuaries[sa];
      var sDef = E.SANCTUARIES[sEntry.id];
      if (!sDef) continue;
      var sWrap = document.createElement('div');
      sWrap.className = 'hand-card-wrap';

      var sBtn = document.createElement('button');
      sBtn.type = 'button';
      sBtn.className = 'card-tile sanctuary-tile';
      sBtn.title = sDef.code + ' ' + sDef.name + '（建造中圣所）';
      var sImg = document.createElement('img');
      sImg.src = sDef.svg;
      sImg.alt = sDef.code + ' ' + sDef.name;
      sBtn.appendChild(sImg);

      var sPill = document.createElement('span');
      sPill.className = 'card-badge-pill badge-sanctuary';
      sPill.textContent = '⛩ 建造中';
      sBtn.appendChild(sPill);

      (function (sanctuaryId, ownerSeat, isOwn) {
        sBtn.addEventListener('click', function () {
          SFX.playClick();
          openSanctuaryDetailModal(sanctuaryId, isOwn ? 'hand' : 'opponent', ownerSeat);
        });
      })(sEntry.id, viewedSeat, viewingSelf);

      sWrap.appendChild(sBtn);
      dom.handCardsGrid.appendChild(sWrap);
    }

    // Empty slots up to 4
    for (var emptyIdx = totalActive; emptyIdx < 4; emptyIdx++) {
      var slot = document.createElement('div');
      slot.className = 'hand-empty-slot';
      slot.innerHTML = viewingSelf
        ? '<span>空槽 ' + (emptyIdx + 1) + '</span><span>可从上方拿牌</span>'
        : '<span>空槽 ' + (emptyIdx + 1) + '</span><span>暂无动物牌</span>';
      dom.handCardsGrid.appendChild(slot);
    }

    // Completed archive list (cards + completed sanctuaries)
    dom.archiveList.innerHTML = '';
    if (completedCards.length === 0 && completedSanctuaries.length === 0) {
      var emptyNote = document.createElement('span');
      emptyNote.className = 'archive-empty';
      emptyNote.textContent = viewingSelf
        ? '尚未有完成归档的牌；整张放满或圣所建成后自动归档并释放手牌槽。'
        : '该玩家尚无已完成归档的牌。';
      dom.archiveList.appendChild(emptyNote);
    } else {
      for (var c = 0; c < completedCards.length; c++) {
        var comp = completedCards[c];
        var cDef = E.CARDS[comp.id];
        var earned = E.currentCardScore(vp, comp, st.board_side);
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'archive-chip';
        chip.innerHTML =
          '<img src="' +
          cDef.svg +
          '" alt=""/><span>' +
          cDef.name +
          ' · ' +
          earned +
          '分</span>';
        (function (cid, ownerSeat, isOwn) {
          chip.addEventListener('click', function () {
            SFX.playClick();
            openCardDetailModal(cid, isOwn ? 'archive' : 'opponent', ownerSeat);
          });
        })(comp.id, viewedSeat, viewingSelf);
        dom.archiveList.appendChild(chip);
      }
      for (var cs = 0; cs < completedSanctuaries.length; cs++) {
        var csEntry = completedSanctuaries[cs];
        var csDef = E.SANCTUARIES[csEntry.id];
        if (!csDef) continue;
        var csScore = E.sanctuarySingleScore(vp, csEntry);
        var csChip = document.createElement('button');
        csChip.type = 'button';
        csChip.className = 'archive-chip archive-sanctuary';
        csChip.innerHTML =
          '<img src="' +
          csDef.svg +
          '" alt=""/><span>⛩ ' +
          csDef.name +
          ' · ' +
          csScore +
          '分' +
          (csEntry.animals && csEntry.animals.length > 0 ? ' (收' + csEntry.animals.length + ')' : '') +
          '</span>';
        (function (sid, ownerSeat, isOwn) {
          csChip.addEventListener('click', function () {
            SFX.playClick();
            openSanctuaryDetailModal(sid, isOwn ? 'archive' : 'opponent', ownerSeat);
          });
        })(csEntry.id, viewedSeat, viewingSelf);
        dom.archiveList.appendChild(csChip);
      }
    }
  }

  function renderOpponentsAndMobileBar() {
    var st = app.state;
    dom.opponentsList.innerHTML = '';

    if (st.player_count === 1) {
      dom.opponentsPanelTitle.textContent = '单人 · 太阳等级';
      dom.opponentsPanelHint.textContent = '冲击高分';

      var detail = E.soloSunsDetail(st);
      var p0 = st.players[0];
      var card = document.createElement('div');
      card.className = 'solo-panel-card';

      var sunsStr = detail.total > 0 ? '☀'.repeat(Math.min(11, detail.total)) : '—';
      var nextTxt =
        detail.nextThreshold !== null
          ? '距下一颗太阳（' + detail.nextThreshold + '分）还差 ' + Math.max(0, detail.nextThreshold - p0.score) + ' 分'
          : '已达最高 160 分满档！';

      var chipsHtml = detail.thresholds
        .map(function (t) {
          return (
            '<span class="solo-thresh-chip' +
            (p0.score >= t ? ' reached' : '') +
            '">' +
            t +
            '</span>'
          );
        })
        .join('');

      card.innerHTML =
        '<div class="solo-suns-big">☀ ' +
        detail.total +
        ' 太阳 <span style="font-size:13px;opacity:0.85">' +
        sunsStr +
        '</span></div>' +
        '<div class="solo-next-line">' +
        nextTxt +
        '</div>' +
        '<div class="solo-bonus-grid">' +
        '<span class="solo-bonus-pill" title="每达到一个分数档位 +1 ☀">得分 <b>+' +
        detail.scoreSuns +
        '</b></span>' +
        '<span class="solo-bonus-pill" title="A面河流 +1 ☀，B面岛屿 +0 ☀">版面 <b>+' +
        detail.mapBonus +
        '</b></span>' +
        '<span class="solo-bonus-pill" title="无自然之灵 +2 ☀，群组计分类灵 +1 ☀，其余灵 +0 ☀">自然之灵 <b>+' +
        detail.spiritBonus +
        '</b></span>' +
        '</div>' +
        '<div class="solo-thresholds">' +
        chipsHtml +
        '</div>' +
        '<div class="solo-rule-note"><span>每过一档 +1☀ · A面 +1☀</span><span>基础模式 +2☀ · 群组灵 +1☀</span></div>';
      dom.opponentsList.appendChild(card);

      dom.mobileOppSummary.classList.remove('is-tabs');
      dom.mobileOppSummary.textContent =
        '单人太阳：☀ ' + detail.total + ' · 当前 ' + p0.score + ' 分（剩 ' + E.emptySpacesCount(p0, st.board_side) + ' 空）';
      dom.btnMobileOppToggle.classList.remove('hidden');
      dom.btnMobileOppToggle.textContent = '太阳详情 ▾';
      return;
    }

    dom.opponentsPanelTitle.textContent = '对手与比分';
    dom.opponentsPanelHint.textContent = '点击对手切换主棋盘实时观战';

    var viewedSeat = getViewedSeat();
    var summaryParts = [];
    for (var seat = 1; seat < st.player_count; seat++) {
      var opp = st.players[seat];
      var name = seatDisplayName(seat);
      var bd = E.scoreBreakdown(opp, st.board_side);
      var emptyLeft = E.emptySpacesCount(opp, st.board_side);
      var cubes = E.countAnimalCubes(opp);
      var isTurn = st.status === 'active' && st.active_seat === seat;
      var isViewingThis = viewedSeat === seat;

      summaryParts.push(
        (isTurn ? '▶' : '') + name + ' ' + opp.score + '分'
      );

      var oppCard = document.createElement('div');
      oppCard.className =
        'opponent-card' +
        (isTurn ? ' is-active-turn' : '') +
        (isViewingThis ? ' is-viewing' : '');
      var oppSeatInfo = app.onlineMode && app.onlineSeats ? app.onlineSeats[seat] : null;
      var oppTagHtml = '';
      var oppStatsPillHtml = '';
      if (oppSeatInfo) {
        if (oppSeatInfo.bot) {
          oppTagHtml = '<span class="opp-online-tag">AI</span>';
        } else {
          if (oppSeatInfo.autoBot) {
            oppTagHtml = '<span class="opp-online-tag autobot">托管</span>';
          } else if (oppSeatInfo.online === false) {
            oppTagHtml = '<span class="opp-online-tag offline">离线</span>';
          }
          if (oppSeatInfo.opyUsername) {
            oppStatsPillHtml =
              '<span class="opp-stats-pill opy-ps-clickable" data-opy-username="' +
              escapeHtml(oppSeatInfo.opyUsername) +
              '" data-opy-name="' +
              escapeHtml(name) +
              '" title="点击查看 ' +
              escapeHtml(name) +
              ' 的 OpenPlayYard 各游戏胜率">📊</span>';
          }
        }
      }
      var safeName = escapeHtml(name);
      var safeInitial = escapeHtml(Array.from(name)[0] || '?');
      var oppTurnStatus = app.onlineMode
        ? oppSeatInfo && oppSeatInfo.bot
          ? '● AI 思考中…'
          : oppSeatInfo && oppSeatInfo.autoBot
          ? '● 离线托管中…'
          : oppSeatInfo && oppSeatInfo.online === false
          ? '● 玩家离线…'
          : '● 正在行动…'
        : '● ' + escapeHtml(app.aiStatusBySeat[seat] || '思考中…');
      oppCard.innerHTML =
        '<div class="opp-head">' +
        '<div class="opp-name-wrap"><span class="opp-avatar">' +
        safeInitial +
        '</span><span class="opp-name">' +
        safeName +
        oppTagHtml +
        '</span>' +
        oppStatsPillHtml +
        '</div>' +
        '<span class="opp-score-pill">' +
        opp.score +
        ' 分</span>' +
        '</div>' +
        '<div class="opp-status-line">' +
        (isTurn
          ? oppTurnStatus
          : '空位 ' + emptyLeft + ' · 动物方块 ' + cubes) +
        '</div>';

      var body = document.createElement('div');
      body.className = 'opp-body';

      var miniWrap = document.createElement('div');
      miniWrap.className = 'opp-mini-board';
      var miniSvg = svgEl('svg', { viewBox: '0 0 520 536', class: 'hex-board-svg' });
      renderBoardIntoSvg(miniSvg, opp, st.board_side, { mini: true });
      miniWrap.appendChild(miniSvg);
      body.appendChild(miniWrap);

      var stats = document.createElement('div');
      stats.className = 'opp-mini-stats';
      var oppSm = sideMeta(st.board_side);
      stats.innerHTML =
        '<div class="opp-mini-breakdown">' +
        '<span>🌲 ' + bd.trees + '</span>' +
        '<span>⛰ ' + bd.mountains + '</span>' +
        '<span>🌾 ' + bd.fields + '</span>' +
        '<span>🏠 ' + bd.buildings + '</span>' +
        '<span>' + oppSm.waterIcon + ' ' + bd.water + '</span>' +
        '<span>🐾 ' + (bd.animals + bd.spirits + bd.whispers + bd.sanctuaries) + '</span>' +
        '</div>';

      var cardsStrip = document.createElement('div');
      cardsStrip.className = 'opp-mini-cards';
      for (var c = 0; c < opp.cards.length && c < 4; c++) {
        var cDef = E.CARDS[opp.cards[c].id];
        var thumb = document.createElement('img');
        thumb.src = cDef.svg;
        thumb.alt = cDef.name;
        thumb.title = cDef.name + ' (' + opp.cards[c].placed + '/' + cDef.points.length + ')';
        cardsStrip.appendChild(thumb);
      }
      stats.appendChild(cardsStrip);
      body.appendChild(stats);
      oppCard.appendChild(body);

      (function (targetSeat) {
        oppCard.addEventListener('click', function (ev) {
          if (ev.target && ev.target.closest && ev.target.closest('[data-opy-username]')) return;
          SFX.playClick();
          setViewSeat(getViewedSeat() === targetSeat ? 0 : targetSeat);
        });
      })(seat);

      dom.opponentsList.appendChild(oppCard);
    }

    dom.mobileOppSummary.classList.add('is-tabs');
    renderPlayerTabsInto(dom.mobileOppSummary, st);
    dom.btnMobileOppToggle.classList.add('hidden');
  }

  function renderActivityLog() {
    dom.turnCounterChip.textContent = '第 ' + app.state.round + ' 轮';
    dom.activityLog.innerHTML = '';
    var items = app.log.slice(0, 14);
    for (var i = 0; i < items.length; i++) {
      var li = document.createElement('li');
      if (items[i].seat === 0) li.className = 'log-human';
      li.textContent = '[R' + items[i].round + '] ' + items[i].actor + '：' + items[i].text;
      dom.activityLog.appendChild(li);
    }
  }

  /* =========================================================================
     Modals: Card Detail, Spirit Choice, New Game, Solo Replace, Opponents, Game Over
     ========================================================================= */
  var modalStack = [];

  function topDialog() {
    var current = modalStack[modalStack.length - 1];
    return current ? current.el : document.querySelector('.modal-backdrop:not(.hidden)');
  }

  function dialogFocusables(el) {
    return Array.from(el.querySelectorAll('button:not(:disabled), input:not(:disabled), a[href], select, textarea, [tabindex="0"]'))
      .filter(function (node) { return node.getClientRects().length && !node.closest('.hidden'); });
  }

  function cycleDialogFocus(ev, dialog) {
    var items = dialogFocusables(dialog);
    var index = items.indexOf(document.activeElement);
    if (!items.length || index === -1 || (ev.shiftKey ? index === 0 : index === items.length - 1)) {
      ev.preventDefault();
      if (items.length) items[ev.shiftKey ? items.length - 1 : 0].focus();
    }
  }

  function openModal(id) {
    var el = $(id);
    if (el && el.classList.contains('hidden')) {
      var opener = document.activeElement;
      modalStack.push({ el: el, opener: opener });
      el.classList.remove('hidden');
      var sheet = el.querySelector('.modal-sheet');
      if (sheet) sheet.scrollTop = 0;
      el.tabIndex = -1;
      el.focus({ preventScroll: true });
    }
    if (el && id === 'online-modal' && root.HarmoniesOnline) {
      el.scrollTop = 0;
      if (root.HarmoniesOnline.syncHubBodyClass) root.HarmoniesOnline.syncHubBodyClass();
    }
  }

  function closeModal(id) {
    var el = $(id);
    if (el && !el.classList.contains('hidden')) {
      el.classList.add('hidden');
      var index = modalStack.findIndex(function (entry) { return entry.el === el; });
      if (index !== -1) {
        var opener = modalStack.splice(index, 1)[0].opener;
        if (!opener.isConnected && opener.dataset.cardId) {
          opener = document.querySelector('[data-card-id="' + opener.dataset.cardId + '"]') ||
            dom.marketCardsRow.querySelector('button');
        }
        if (index === modalStack.length && opener && opener.getClientRects().length) {
          opener.focus({ preventScroll: true });
        }
      }
    }
    if (id === 'opponent-modal' && dom.opponentModalBody) {
      dom.opponentModalBody.innerHTML = '';
    }
    if (id === 'online-modal' && root.HarmoniesOnline && root.HarmoniesOnline.syncHubBodyClass) {
      root.HarmoniesOnline.syncHubBodyClass();
    }
  }

  function closeAllModals() {
    modalStack.length = 0;
    var modals = document.querySelectorAll('.modal-backdrop');
    for (var i = 0; i < modals.length; i++) {
      modals[i].classList.add('hidden');
    }
    if (dom.opponentModalBody) {
      dom.opponentModalBody.innerHTML = '';
    }
    if (root.HarmoniesOnline && root.HarmoniesOnline.syncHubBodyClass) {
      root.HarmoniesOnline.syncHubBodyClass();
    }
  }

  function buildHabitatMiniDiagramSvg(def) {
    var pattern = def && Array.isArray(def.pattern) ? def.pattern : [];
    if (pattern.length === 0) return null;
    var r = 21;
    var pts = pattern.map(function (step) {
      return {
        step: step,
        x: r * 1.5 * step.q,
        y: r * SQRT3 * (step.r + step.q * 0.5),
      };
    });
    var minX = Infinity;
    var maxX = -Infinity;
    var minY = Infinity;
    var maxY = -Infinity;
    for (var i = 0; i < pts.length; i++) {
      if (pts[i].x < minX) minX = pts[i].x;
      if (pts[i].x > maxX) maxX = pts[i].x;
      if (pts[i].y < minY) minY = pts[i].y;
      if (pts[i].y > maxY) maxY = pts[i].y;
    }
    var padX = r + 8;
    var padY = r + 14;
    var vbX = minX - padX;
    var vbY = minY - padY;
    var vbW = Math.max(82, maxX - minX + padX * 2);
    var vbH = Math.max(66, maxY - minY + padY * 2);

    var svg = svgEl('svg', {
      viewBox: vbX.toFixed(1) + ' ' + vbY.toFixed(1) + ' ' + vbW.toFixed(1) + ' ' + vbH.toFixed(1),
      class: 'habitat-mini-svg',
      role: 'img',
      'aria-label': def.name + ' 栖息地平面拓扑示意',
    });

    // Draw hex sockets first
    for (var j = 0; j < pts.length; j++) {
      var p = pts[j];
      var isTarget = !!p.step.animal;
      svg.appendChild(
        svgEl('polygon', {
          points: hexPoints(p.x, p.y, r - 1),
          fill: isTarget ? '#f6e7be' : '#eadbc0',
          stroke: isTarget ? '#f7c95c' : '#9c8154',
          'stroke-width': isTarget ? 2.2 : 1.3,
        })
      );
    }

    // Draw stacks top-to-bottom for clean overlap
    var ordered = pts.slice().sort(function (a, b) {
      return a.y - b.y || a.x - b.x;
    });
    for (var k = 0; k < ordered.length; k++) {
      var item = ordered[k];
      var stack = item.step.stack || [];
      var isBldg = stack.length === 2 && stack[0] === 'base' && stack[1] === 'red';
      var layers = isBldg ? ['gray', 'red'] : stack;
      var baseY = item.y + 2;
      for (var l = 0; l < layers.length; l++) {
        var col = layers[l];
        if (!DISC_STYLE[col]) continue;
        svg.appendChild(
          buildWoodenDiscGroup(col, item.x, baseY - l * 5.2, 12.2, 8.2, 3.8, l === layers.length - 1, false)
        );
      }
      if (layers.length >= 2) {
        var pillY = baseY - (layers.length - 1) * 5.2 - 10;
        var pillG = svgEl('g', {
          transform: 'translate(' + (item.x + 11).toFixed(1) + ',' + pillY.toFixed(1) + ')',
        });
        pillG.appendChild(
          svgEl('rect', {
            x: -8.5,
            y: -6,
            width: 17,
            height: 11.5,
            rx: 5.5,
            fill: '#24180d',
            stroke: '#f0d394',
            'stroke-width': 0.9,
          })
        );
        var pillTxt = svgEl('text', {
          x: 0,
          y: 2.6,
          'text-anchor': 'middle',
          fill: '#fff3cf',
          'font-size': 7.5,
          'font-weight': 800,
        });
        pillTxt.textContent = '×' + layers.length;
        pillG.appendChild(pillTxt);
        svg.appendChild(pillG);
      }
      if (item.step.animal) {
        var starY = baseY - Math.max(0, layers.length - 1) * 5.2 - 9.5;
        var badgeG = svgEl('g', {
          transform: 'translate(' + item.x.toFixed(1) + ',' + starY.toFixed(1) + ')',
        });
        badgeG.appendChild(
          svgEl('circle', {
            cx: 0,
            cy: 0,
            r: 7.2,
            fill: def.spirit ? '#57a64c' : '#e6a02c',
            stroke: '#fff6d6',
            'stroke-width': 1.3,
          })
        );
        var starTxt = svgEl('text', {
          x: 0,
          y: 3.1,
          'text-anchor': 'middle',
          fill: '#1e1204',
          'font-size': 9.2,
          'font-weight': 900,
        });
        starTxt.textContent = def.spirit ? '✧' : '★';
        badgeG.appendChild(starTxt);
        svg.appendChild(badgeG);
      }
    }
    return svg;
  }

  function describeStackZh(stack) {
    if (stack.length === 2 && stack[0] === 'base' && stack[1] === 'red') {
      return '2层建筑（红在灰/棕/红上）';
    }
    if (stack.length === 1) return E.COLOR_META[stack[0]].name;
    if (stack[stack.length - 1] === 'green') {
      return stack.length + '层树木（' + (stack.length - 1) + '棕+绿）';
    }
    if (stack[stack.length - 1] === 'gray') {
      return stack.length + '层山脉';
    }
    return stack
      .map(function (c) {
        return E.COLOR_META[c].name;
      })
      .join('+');
  }

  function openCardDetailModal(cardId, sourceZone, ownerSeat) {
    var def = E.CARDS[cardId];
    var st = app.state;
    var p0 = st.players[0];
    var cardOwnerIdx =
      typeof ownerSeat === 'number' && ownerSeat >= 0 && ownerSeat < st.player_count
        ? ownerSeat
        : 0;
    var ownerPlayer = st.players[cardOwnerIdx] || p0;
    var mOpts = matchOptsForState(st);
    var isHumanTurn = st.status === 'active' && st.active_seat === 0 && p0.spirit_choices.length === 0;

    var handEntry = null;
    for (var i = 0; i < ownerPlayer.cards.length; i++) {
      if (ownerPlayer.cards[i].id === cardId) {
        handEntry = ownerPlayer.cards[i];
        break;
      }
    }

    dom.cardModalImg.src = def.svg;
    dom.cardModalImg.alt = def.code + ' ' + def.name;
    dom.cardModalTitle.textContent = def.code + ' ' + def.name;
    dom.cardModalSub.textContent =
      (def.enName ? def.enName + ' · ' : '') +
      (def.spirit
        ? '自然之灵卡牌（1 枚灵方块）'
        : def.whisper
        ? '共鸣渐强 · 低语生物（2 枚紫色低语方块，可与动物/灵共栖）'
        : (def.expansion === 'pulse' ? '律动 · 三色' : '') +
          '动物卡牌（共 ' +
          def.points.length +
          ' 枚动物方块）');

    var pawSvg =
      '<svg class="detail-tag-ico" viewBox="0 0 16 16" aria-hidden="true">' +
      '<circle cx="4.2" cy="6.2" r="1.5" fill="currentColor"/>' +
      '<circle cx="8" cy="4.4" r="1.6" fill="currentColor"/>' +
      '<circle cx="11.8" cy="6.2" r="1.5" fill="currentColor"/>' +
      '<path d="M4.6 11.4 C4.6 8.8 11.4 8.8 11.4 11.4 C11.4 13.1 9.8 13.6 8 13.2 C6.2 13.6 4.6 13.1 4.6 11.4 Z" fill="currentColor"/>' +
      '</svg>';
    var spiritSvg =
      '<svg class="detail-tag-ico" viewBox="0 0 16 16" aria-hidden="true">' +
      '<path d="M8 1.5 L9.8 6.2 L14.5 8 L9.8 9.8 L8 14.5 L6.2 9.8 L1.5 8 L6.2 6.2 Z" fill="currentColor"/>' +
      '</svg>';

    var typeBadgeHtml = def.spirit
      ? '<span class="detail-tag tag-spirit">' + spiritSvg + '自然之灵</span>'
      : def.whisper
      ? '<span class="detail-tag tag-whisper">❖ 低语生物</span>'
      : def.expansion === 'pulse'
      ? '<span class="detail-tag tag-pulse">♪ 律动三色动物</span>'
      : '<span class="detail-tag">' + pawSvg + '动物牌</span>';

    dom.cardModalBadges.innerHTML =
      typeBadgeHtml +
      '<span class="detail-tag">' +
      (sourceZone === 'market'
        ? '公共牌列'
        : sourceZone === 'archive'
        ? '已完成归档'
        : sourceZone === 'opponent'
        ? '对手持有'
        : '我的手牌') +
      '</span>';

    if (dom.cardModalPatternLabel) {
      dom.cardModalPatternLabel.textContent = st.pulse
        ? '栖息地构型（可 6 方向旋转，并支持镜像翻转 ♪）'
        : '栖息地构型（可 6 方向旋转，不可镜像）';
    }

    // Progress overlay slots aligned to SVG 280x420 score/cube boxes (x=234, y=16+36*i, w=30, h=30)
    dom.cardModalProgress.innerHTML = '';
    if (handEntry) {
      var totalSlots = def.points.length;
      for (var slotIdx = 0; slotIdx < totalSlots; slotIdx++) {
        var s = totalSlots - 1 - slotIdx;
        var pip = document.createElement('span');
        var filled = s < handEntry.placed;
        pip.className =
          'card-cube-pip' +
          (filled ? ' filled' : '') +
          (def.spirit ? ' spirit-pip' : '') +
          (def.whisper ? ' whisper-pip' : '');
        pip.style.left = ((234 / 280) * 100).toFixed(4) + '%';
        pip.style.top = (((16 + 36 * slotIdx) / 420) * 100).toFixed(4) + '%';
        pip.style.width = ((30 / 280) * 100).toFixed(4) + '%';
        pip.style.height = ((30 / 420) * 100).toFixed(4) + '%';
        pip.setAttribute('aria-label', filled ? '已解锁' : '未解锁');
        dom.cardModalProgress.appendChild(pip);
      }
    }

    // Habitat pattern diagram & chips
    if (dom.cardModalDiagram) {
      dom.cardModalDiagram.innerHTML = '';
      var miniDiag = buildHabitatMiniDiagramSvg(def);
      if (miniDiag) dom.cardModalDiagram.appendChild(miniDiag);
    }
    dom.cardModalPattern.innerHTML = '';
    for (var p = 0; p < def.pattern.length; p++) {
      var step = def.pattern[p];
      var pill = document.createElement('span');
      pill.className = 'pattern-pill' + (step.animal ? ' is-target' : '');
      pill.textContent =
        describeStackZh(step.stack) +
        (step.animal ? (def.whisper ? ' ❖放低语' : ' ★放方块') : '');
      dom.cardModalPattern.appendChild(pill);
    }

    // Points ladder or Spirit/Whisper scoring rule
    dom.cardModalPoints.innerHTML = '';
    if (def.spirit) {
      dom.cardModalScoreLabel.textContent = '自然之灵专属计分规则（安置后生效）';
      var ruleP = document.createElement('div');
      ruleP.style.fontSize = '13px';
      ruleP.style.color = '#e6ffec';
      ruleP.textContent = def.spiritRuleZh || E.SPIRIT_RULES_ZH[cardId] || '';
      dom.cardModalPoints.appendChild(ruleP);
    } else if (def.whisper) {
      dom.cardModalScoreLabel.textContent = '低语生物共栖计分（共 2 枚紫色低语方块）';
      var wRuleP = document.createElement('div');
      wRuleP.style.fontSize = '13px';
      wRuleP.style.color = '#f0dcff';
      wRuleP.textContent =
        '每枚低语方块：独居得 2 分；与动物或自然之灵方块同格共栖得 5 分（两枚皆共栖最高 10 分）！';
      dom.cardModalPoints.appendChild(wRuleP);
    } else {
      dom.cardModalScoreLabel.textContent = '得分阶梯（按最高已解锁值计分，非累加）';
      for (var k = 0; k < def.points.length; k++) {
        var ptChip = document.createElement('span');
        var unlocked = handEntry && handEntry.placed >= k + 1;
        ptChip.className = 'pt-step' + (unlocked ? ' unlocked' : '');
        ptChip.textContent = '第' + (k + 1) + '格: ' + def.points[k] + '分';
        dom.cardModalPoints.appendChild(ptChip);
      }
    }

    // Status note & Action buttons
    dom.cardModalActions.innerHTML = '';
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'tactile-btn btn-ghost';
    closeBtn.textContent = '关闭';
    closeBtn.addEventListener('click', function () {
      closeModal('card-modal');
    });

    if (sourceZone === 'opponent') {
      if (handEntry && E.isCardComplete(handEntry)) {
        var oppEarned = E.currentCardScore(ownerPlayer, handEntry, st.board_side);
        dom.cardModalStatus.textContent =
          '这是「' + seatDisplayName(cardOwnerIdx) + '」已完成归档的卡牌（当前贡献 ' + oppEarned + ' 分 · 只读观战）。';
      } else {
        dom.cardModalStatus.textContent =
          '这是「' + seatDisplayName(cardOwnerIdx) + '」持有的动物牌（只读观战）。';
      }
    } else if (sourceZone === 'market') {
      var inMarket = st.market.indexOf(cardId) !== -1;
      var readyOnBoard = E.animalTargets(p0, cardId, null, mOpts).length;
      var step = app.inTutorial ? TUT.computeStep(st) : null;
      if (!TUT.allowsAction(step, { type: 'take_animal', card_id: cardId })) {
        dom.cardModalStatus.textContent = '当前练习 · ' + step.desc;
      } else if (isHumanTurn && inMarket && !st.took_card && E.incompleteCount(p0) < 4) {
        dom.cardModalStatus.textContent =
          readyOnBoard > 0
            ? '✨ 你的棋盘当前已有 ' + readyOnBoard + ' 处完整匹配的栖息地，拿取后可立即安置！'
            : '当前可以拿取此牌加入你的手牌（每回合最多拿 1 张）。';
        var takeBtn = document.createElement('button');
        takeBtn.type = 'button';
        if (readyOnBoard > 0) {
          var selectBtn = document.createElement('button');
          selectBtn.type = 'button';
          selectBtn.className = 'tactile-btn btn-emerald';
          selectBtn.textContent = '拿取并选落点';
          selectBtn.addEventListener('click', function () {
            executeHumanAction({ type: 'take_animal', card_id: cardId },
              { closeModal: 'card-modal', selectTarget: true });
          });
          dom.cardModalActions.appendChild(selectBtn);
        }
        takeBtn.className = 'tactile-btn ' + (readyOnBoard ? 'btn-wood' : 'btn-gold');
        takeBtn.textContent = readyOnBoard ? '只拿牌' : (def.whisper ? '拿取此低语牌' : '拿取此动物牌');
        takeBtn.addEventListener('click', function () {
          executeHumanAction(
            { type: 'take_animal', card_id: cardId },
            { closeModal: 'card-modal' }
          );
        });
        dom.cardModalActions.appendChild(takeBtn);
      } else if (!isHumanTurn) {
        dom.cardModalStatus.textContent = '当前不是你的回合，请稍候。';
      } else if (st.took_card) {
        dom.cardModalStatus.textContent = '本回合已拿取过 1 张牌，下一回合可再拿取。';
      } else if (E.incompleteCount(p0) >= 4) {
        dom.cardModalStatus.textContent = '未完成手牌（含建造中圣所）已达 4 张上限，先完成 1 张后再拿取。';
      } else {
        dom.cardModalStatus.textContent = '该卡牌当前不在公共牌列中。';
      }
    } else if (handEntry) {
      if (E.isCardComplete(handEntry)) {
        var scoreNow = E.currentCardScore(p0, handEntry, st.board_side);
        dom.cardModalStatus.textContent =
          '✓ 该卡牌已全部完成并归档，当前贡献 ' + scoreNow + ' 分，不再占用手牌上限。';
      } else {
        var targets = isHumanTurn ? E.animalTargets(p0, cardId, null, mOpts) : [];
        var sanctTargets = isHumanTurn && st.crescendo ? E.sanctuaryAnimalTargets(p0, cardId) : [];
        if (isHumanTurn && (targets.length > 0 || sanctTargets.length > 0)) {
          var statusParts = [];
          if (targets.length > 0) {
            statusParts.push(
              '✨ 棋盘上有 ' +
                targets.length +
                ' 个合法六角格匹配栖息地（格 ' +
                targets
                  .map(function (t) {
                    return t + 1;
                  })
                  .join('、') +
                '）。'
            );
          }
          if (sanctTargets.length > 0) {
            statusParts.push('⛩ 仅剩最后 1 枚方块，可直接免费入驻已建成的同色圣所！');
          }
          dom.cardModalStatus.textContent = statusParts.join(' ');

          if (targets.length > 0) {
            var chooseCellBtn = document.createElement('button');
            chooseCellBtn.type = 'button';
            chooseCellBtn.className = 'tactile-btn btn-emerald';
            chooseCellBtn.textContent = '在棋盘上点选安置 (' + targets.length + '格)';
            chooseCellBtn.addEventListener('click', function () {
              SFX.playClick();
              app.placingAnimalCardId = cardId;
              closeModal('card-modal');
              renderTurnCommandBar();
              renderPlayerBoard();
              renderHandAndArchive();
              revealBoard();
            });
            dom.cardModalActions.appendChild(chooseCellBtn);

            if (targets.length === 1) {
              var directBtn = document.createElement('button');
              directBtn.type = 'button';
              directBtn.className = 'tactile-btn btn-gold';
              var delta = E.animalScoreDelta(p0, cardId, targets[0], st.board_side);
              directBtn.textContent = '安置到第 ' + (targets[0] + 1) + ' 格 · ' + (delta >= 0 ? '+' : '') + delta + ' 分';
              directBtn.addEventListener('click', function () {
                executeHumanAction(
                  { type: 'place_animal', card_id: cardId, cell: targets[0] },
                  { closeModal: 'card-modal' }
                );
              });
              dom.cardModalActions.appendChild(directBtn);
            }
          }

          for (var stIdx = 0; stIdx < sanctTargets.length; stIdx++) {
            var targetSid = sanctTargets[stIdx];
            var targetSDef = E.SANCTUARIES[targetSid];
            var sHostBtn = document.createElement('button');
            sHostBtn.type = 'button';
            sHostBtn.className = 'tactile-btn btn-gold';
            sHostBtn.textContent = '⛩ 末枚方块入驻「' + (targetSDef ? targetSDef.name : targetSid) + '」';
            (function (sid) {
              sHostBtn.addEventListener('click', function () {
                executeHumanAction(
                  { type: 'place_animal_sanctuary', card_id: cardId, sanctuary_id: sid },
                  { closeModal: 'card-modal' }
                );
              });
            })(targetSid);
            dom.cardModalActions.appendChild(sHostBtn);
          }
        } else if (!isHumanTurn) {
          dom.cardModalStatus.textContent = '等待轮到你的回合即可安置。';
        } else {
          dom.cardModalStatus.textContent = st.pulse
            ? '棋盘上尚无完全匹配的栖息地（已开启律动扩展：支持 6 方向旋转与镜像翻转）。'
            : '棋盘上尚无完全匹配的栖息地（可 6 方向旋转但不可镜像，目标格须无同类型方块）。';
        }
      }
    } else {
      dom.cardModalStatus.textContent = '这是对手持有的卡牌。';
    }

    dom.cardModalActions.appendChild(closeBtn);
    openModal('card-modal');
  }

  function openSanctuaryDetailModal(sanctuaryId, sourceZone, ownerSeat) {
    var sDef = E.SANCTUARIES[sanctuaryId];
    if (!sDef) return;
    var st = app.state;
    var p0 = st.players[0];
    var sanctOwnerIdx =
      typeof ownerSeat === 'number' && ownerSeat >= 0 && ownerSeat < st.player_count
        ? ownerSeat
        : 0;
    var ownerPlayer = st.players[sanctOwnerIdx] || p0;
    var isHumanTurn = st.status === 'active' && st.active_seat === 0 && p0.spirit_choices.length === 0;

    var ownedEntry = null;
    var pSancts = ownerPlayer.sanctuaries || [];
    for (var i = 0; i < pSancts.length; i++) {
      if (pSancts[i].id === sanctuaryId) {
        ownedEntry = pSancts[i];
        break;
      }
    }

    dom.cardModalImg.src = sDef.svg;
    dom.cardModalImg.alt = sDef.code + ' ' + sDef.name;
    dom.cardModalTitle.textContent = sDef.code + ' ' + sDef.name;
    dom.cardModalSub.textContent =
      (sDef.enName ? sDef.enName + ' · ' : '') + '共鸣渐强 · 4 层奇观圣所板块';

    dom.cardModalBadges.innerHTML =
      '<span class="detail-tag tag-sanctuary">⛩ 圣所板块</span>' +
      '<span class="detail-tag">' +
      (sourceZone === 'market'
        ? '公共圣所列'
        : sourceZone === 'opponent'
        ? ownedEntry && ownedEntry.completed
          ? '对手已建成（格 ' + (ownedEntry.cell + 1) + '）'
          : '对手建造中'
        : ownedEntry && ownedEntry.completed
        ? '已建成（格 ' + (ownedEntry.cell + 1) + '）'
        : '建造中（占手牌位）') +
      '</span>';

    dom.cardModalProgress.innerHTML = '';

    if (dom.cardModalPatternLabel) {
      dom.cardModalPatternLabel.textContent = '4 层圣所堆叠顺序（从底到顶，可打破常规叠放）';
    }
    if (dom.cardModalDiagram) {
      dom.cardModalDiagram.innerHTML = '';
      var sDiag = svgEl('svg', {
        viewBox: '-36 -56 72 86',
        class: 'habitat-mini-svg',
        role: 'img',
        'aria-label': sDef.name + ' 4层圣所堆叠示意',
      });
      sDiag.appendChild(
        svgEl('polygon', {
          points: hexPoints(0, 12, 24),
          fill: '#f6e7be',
          stroke: '#f7c95c',
          'stroke-width': 2,
        })
      );
      for (var dl = 0; dl < sDef.stack.length; dl++) {
        var dCol = sDef.stack[dl];
        if (DISC_STYLE[dCol]) {
          sDiag.appendChild(
            buildWoodenDiscGroup(dCol, 0, 12 - dl * 9.5, 16, 10.5, 5, dl === sDef.stack.length - 1, false)
          );
        }
      }
      dom.cardModalDiagram.appendChild(sDiag);
    }
    dom.cardModalPattern.innerHTML = '';
    for (var layer = 0; layer < sDef.stack.length; layer++) {
      var col = sDef.stack[layer];
      var pill = document.createElement('span');
      pill.className = 'pattern-pill' + (layer === 3 ? ' is-target' : '');
      pill.textContent = '第' + (layer + 1) + '层：' + E.COLOR_META[col].name;
      dom.cardModalPattern.appendChild(pill);
    }

    dom.cardModalScoreLabel.textContent = '圣所建成计分与收容能力';
    dom.cardModalPoints.innerHTML = '';
    var ruleDiv = document.createElement('div');
    ruleDiv.style.fontSize = '13px';
    ruleDiv.style.color = '#ffefc7';
    ruleDiv.textContent = sDef.ruleZh;
    dom.cardModalPoints.appendChild(ruleDiv);

    dom.cardModalActions.innerHTML = '';
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'tactile-btn btn-ghost';
    closeBtn.textContent = '关闭';
    closeBtn.addEventListener('click', function () {
      closeModal('card-modal');
    });

    if (sourceZone === 'opponent') {
      if (handEntry && E.isCardComplete(handEntry)) {
        var oppEarned = E.currentCardScore(ownerPlayer, handEntry, st.board_side);
        dom.cardModalStatus.textContent =
          '这是「' + seatDisplayName(cardOwnerIdx) + '」已完成归档的卡牌（当前贡献 ' + oppEarned + ' 分 · 只读观战）。';
      } else {
        dom.cardModalStatus.textContent =
          '这是「' + seatDisplayName(cardOwnerIdx) + '」持有的动物牌（只读观战）。';
      }
    } else if (sourceZone === 'market') {
      var inMarket = (st.sanctuary_market || []).indexOf(sanctuaryId) !== -1;
      if (isHumanTurn && inMarket && !st.took_sanctuary && E.incompleteCount(p0) < 4) {
        dom.cardModalStatus.textContent =
          '拿取后可按上述 4 层顺序在棋盘单格打破常规堆叠，建成自动归档并释放手牌槽（每回合限拿 1 枚）。';
        var takeSBtn = document.createElement('button');
        takeSBtn.type = 'button';
        takeSBtn.className = 'tactile-btn btn-gold';
        takeSBtn.textContent = '拿取此圣所板块';
        takeSBtn.addEventListener('click', function () {
          executeHumanAction(
            { type: 'take_sanctuary', sanctuary_id: sanctuaryId },
            { closeModal: 'card-modal' }
          );
        });
        dom.cardModalActions.appendChild(takeSBtn);
      } else if (!isHumanTurn) {
        dom.cardModalStatus.textContent = '当前不是你的回合，请稍候。';
      } else if (st.took_sanctuary) {
        dom.cardModalStatus.textContent = '本回合已拿取过 1 枚圣所，下一回合可再拿取。';
      } else if (E.incompleteCount(p0) >= 4) {
        dom.cardModalStatus.textContent = '未完成手牌（含圣所）已达 4 张上限，先完成 1 张后再拿取。';
      } else {
        dom.cardModalStatus.textContent = '该圣所当前不在公共圣所列中。';
      }
    } else if (sourceZone === 'opponent') {
      if (ownedEntry && ownedEntry.completed) {
        var oppCurPts = E.sanctuarySingleScore(ownerPlayer, ownedEntry);
        var oppHostedNames = (ownedEntry.animals || [])
          .map(function (aid) {
            return E.CARDS[aid] ? E.CARDS[aid].name : aid;
          })
          .join('、');
        dom.cardModalStatus.textContent =
          '「' +
          seatDisplayName(sanctOwnerIdx) +
          '」已建成于格 ' +
          (ownedEntry.cell + 1) +
          '，当前邻接加分 ' +
          oppCurPts +
          ' 分' +
          (oppHostedNames ? ' · 已收容末枚方块：' + oppHostedNames : ' · 尚未收容动物方块') +
          '（只读观战）。';
      } else {
        dom.cardModalStatus.textContent =
          '这是「' + seatDisplayName(sanctOwnerIdx) + '」正在建造中的圣所板块（只读观战）。';
      }
    } else if (ownedEntry && ownedEntry.completed) {
      var curPts = E.sanctuarySingleScore(p0, ownedEntry);
      var hostedNames = (ownedEntry.animals || [])
        .map(function (aid) {
          return E.CARDS[aid] ? E.CARDS[aid].name : aid;
        })
        .join('、');
      dom.cardModalStatus.textContent =
        '✓ 圣所已建成于格 ' +
        (ownedEntry.cell + 1) +
        '，当前邻接加分 ' +
        curPts +
        ' 分' +
        (hostedNames ? ' · 已收容末枚方块：' + hostedNames : ' · 尚未收容动物方块') +
        '。';
    } else {
      dom.cardModalStatus.textContent =
        '建造中：选好对应颜色圆片后，棋盘上符合当前层前缀的空格/叠层会自动金色高亮，叠至第 4 层即自动建成！';
    }

    dom.cardModalActions.appendChild(closeBtn);
    openModal('card-modal');
  }

  function maybeOpenSpiritModal() {
    if (!app.state || app.state.status !== 'active' || app.state.active_seat !== 0) return;
    var choices = app.state.players[0].spirit_choices;
    if (!choices || choices.length === 0) return;

    dom.spiritChoicesGrid.innerHTML = '';
    for (var i = 0; i < choices.length; i++) {
      var cid = choices[i];
      var def = E.CARDS[cid];
      var box = document.createElement('div');
      box.className = 'spirit-choice-card';
      box.innerHTML =
        '<img src="' +
        def.svg +
        '" alt="' +
        def.name +
        '"/>' +
        '<strong>' +
        def.code +
        ' ' +
        def.name +
        '</strong>' +
        '<div class="spirit-rule-desc">' +
        (def.spiritRuleZh || E.SPIRIT_RULES_ZH[cid]) +
        '</div>';

      var pickBtn = document.createElement('button');
      pickBtn.type = 'button';
      pickBtn.className = 'tactile-btn btn-gold';
      pickBtn.textContent = '选择「' + def.name + '」';
      (function (spiritId) {
        pickBtn.addEventListener('click', function () {
          executeHumanAction(
            { type: 'choose_spirit', card_id: spiritId },
            { closeModal: 'spirit-modal' }
          );
        });
      })(cid);
      box.appendChild(pickBtn);
      dom.spiritChoicesGrid.appendChild(box);
    }
    openModal('spirit-modal');
  }

  function openSoloReplaceModal() {
    var st = app.state;
    dom.soloReplaceCards.innerHTML = '';
    for (var i = 0; i < st.market.length; i++) {
      var cid = st.market[i];
      var def = E.CARDS[cid];
      var item = document.createElement('div');
      item.className = 'solo-replace-item';
      item.innerHTML = '<img src="' + def.svg + '" alt="' + def.name + '"/>';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tactile-btn btn-wood btn-sm';
      btn.textContent = '替换「' + def.name + '」';
      (function (discardId) {
        btn.addEventListener('click', function () {
          executeHumanAction(
            { type: 'end_turn', discard_card: discardId },
            { closeModal: 'solo-replace-modal' }
          );
        });
      })(cid);
      item.appendChild(btn);
      dom.soloReplaceCards.appendChild(item);
    }
    openModal('solo-replace-modal');
  }

  function openOpponentModal(focusSeat) {
    var st = app.state;
    dom.opponentModalBody.innerHTML = '';

    if (st.player_count === 1) {
      dom.opponentModalEyebrow.textContent = '单人挑战评级';
      dom.opponentModalTitle.textContent = '太阳勋章进度';
      var detail = E.soloSunsDetail(st);
      var p0 = st.players[0];
      var box = document.createElement('div');
      box.className = 'solo-panel-card';
      box.innerHTML =
        '<div class="solo-suns-big">当前：☀ ' +
        detail.total +
        ' 颗太阳</div>' +
        '<p style="margin:0;font-size:13px;color:#e8dcc0">总分 ' +
        p0.score +
        ' 分 → 得分太阳 ' +
        detail.scoreSuns +
        ' + 版面修正(' +
        st.board_side +
        '面) ' +
        detail.mapBonus +
        ' + 自然之灵修正 ' +
        detail.spiritBonus +
        '。</p>' +
        '<div class="solo-thresholds">' +
        detail.thresholds
          .map(function (t) {
            return (
              '<span class="solo-thresh-chip' +
              (p0.score >= t ? ' reached' : '') +
              '">' +
              t +
              '分</span>'
            );
          })
          .join('') +
        '</div>';
      dom.opponentModalBody.appendChild(box);
      openModal('opponent-modal');
      return;
    }

    var seatsToShow = [];
    if (typeof focusSeat === 'number' && focusSeat >= 1 && focusSeat < st.player_count) {
      seatsToShow.push(focusSeat);
      dom.opponentModalEyebrow.textContent = '对手棋盘详览';
      dom.opponentModalTitle.textContent = seatDisplayName(focusSeat) + ' 的生态版图';
    } else {
      for (var s = 1; s < st.player_count; s++) seatsToShow.push(s);
      dom.opponentModalEyebrow.textContent = '全部对手态势';
      dom.opponentModalTitle.textContent = '对手棋盘与比分';
    }

    for (var i = 0; i < seatsToShow.length; i++) {
      var seat = seatsToShow[i];
      var opp = st.players[seat];
      var bd = E.scoreBreakdown(opp, st.board_side);
      var block = document.createElement('div');
      block.className = 'opp-inspect-block';

      var head = document.createElement('div');
      head.className = 'opp-head';
      var oppFullName = seatDisplayName(seat);
      var inspectSeatInfo = app.onlineMode && app.onlineSeats ? app.onlineSeats[seat] : null;
      var inspectOpyAttr =
        inspectSeatInfo && !inspectSeatInfo.bot && inspectSeatInfo.opyUsername
          ? ' data-opy-username="' +
            escapeHtml(inspectSeatInfo.opyUsername) +
            '" data-opy-name="' +
            escapeHtml(oppFullName) +
            '" title="点击查看 ' +
            escapeHtml(oppFullName) +
            ' 的 OpenPlayYard 各游戏胜率"'
          : '';
      head.innerHTML =
        '<div class="opp-name-wrap' +
        (inspectOpyAttr ? ' opy-ps-clickable' : '') +
        '"' +
        inspectOpyAttr +
        '><span class="opp-avatar">' +
        escapeHtml(Array.from(oppFullName)[0] || '?') +
        '</span><span class="opp-name">' +
        escapeHtml(oppFullName) +
        (inspectOpyAttr ? ' <span class="opy-stats-hint" aria-hidden="true">📊</span>' : '') +
        '</span></div>' +
        '<span class="opp-score-pill">总分 ' +
        bd.total +
        ' 分 · 空位 ' +
        E.emptySpacesCount(opp, st.board_side) +
        '</span>';
      block.appendChild(head);

      var grid = document.createElement('div');
      grid.className = 'opp-inspect-grid';

      var bWrap = document.createElement('div');
      bWrap.className = 'opp-inspect-board';
      var bSvg = svgEl('svg', { viewBox: '0 0 520 536', class: 'hex-board-svg' });
      renderBoardIntoSvg(bSvg, opp, st.board_side, { interactive: false });
      bWrap.appendChild(bSvg);
      grid.appendChild(bWrap);

      var insSm = sideMeta(st.board_side);
      var rightCol = document.createElement('div');
      rightCol.innerHTML =
        '<div style="font-size:12.5px;color:#e5d8bc;line-height:1.7">' +
        '🌲 树木 <b>' + bd.trees + '</b> · ⛰ 山脉 <b>' + bd.mountains + '</b><br/>' +
        '🌾 田野 <b>' + bd.fields + '</b> · 🏠 建筑 <b>' + bd.buildings + '</b><br/>' +
        insSm.waterIcon + ' ' + insSm.waterLabel + ' ' +
        '<b>' + bd.water + '</b> · 🐾 动物 <b>' + bd.animals + '</b>' +
        (st.nature_spirits ? ' · ✧ 灵 <b>' + bd.spirits + '</b>' : '') +
        (st.crescendo ? '<br/>❖ 低语 <b>' + bd.whispers + '</b> · ⛩ 圣所 <b>' + bd.sanctuaries + '</b>' : '') +
        '<br/>动物方块数：<b>' + E.countAnimalCubes(opp) + '</b>' +
        '</div>';

      var cardsGrid = document.createElement('div');
      cardsGrid.className = 'opp-inspect-cards';
      for (var c = 0; c < opp.cards.length; c++) {
        var cEntry = opp.cards[c];
        var cDef = E.CARDS[cEntry.id];
        var cBtn = document.createElement('button');
        cBtn.type = 'button';
        cBtn.className = 'card-tile';
        cBtn.innerHTML =
          '<img src="' +
          cDef.svg +
          '" alt="' +
          cDef.name +
          '"/><span class="card-badge-pill">' +
          cEntry.placed +
          '/' +
          cDef.points.length +
          '</span>';
        (function (cid, ownerSeat) {
          cBtn.addEventListener('click', function () {
            openCardDetailModal(cid, 'opponent', ownerSeat);
          });
        })(cEntry.id, seat);
        cardsGrid.appendChild(cBtn);
      }
      rightCol.appendChild(cardsGrid);
      grid.appendChild(rightCol);
      block.appendChild(grid);
      dom.opponentModalBody.appendChild(block);
    }

    openModal('opponent-modal');
  }

  function renderGameOverModal() {
    var st = app.state;
    var ranks = E.rankings(st);
    var reasonText =
      st.end_reason === 'bag_empty'
        ? '布袋圆片耗尽触发终局 · 所有玩家已完成同等回合（共 ' + st.players[0].turns + ' 回合）'
        : '棋盘空位 ≤ 2 触发终局 · 所有玩家已完成同等回合（共 ' + st.players[0].turns + ' 回合）';

    var isOnlineHost = app.onlineMode && app.onlineRoom && app.onlineRoom.me === app.onlineRoom.host;
    if (app.onlineMode) {
      if (dom.btnGameoverLeave) dom.btnGameoverLeave.classList.remove('hidden');
      if (isOnlineHost) {
        dom.btnGameoverNew.classList.remove('hidden');
        dom.btnGameoverNew.textContent = '回房再来 ✦';
      } else {
        dom.btnGameoverNew.classList.add('hidden');
        reasonText += ' · 等待房主发起再来一局';
      }
    } else {
      if (dom.btnGameoverLeave) dom.btnGameoverLeave.classList.add('hidden');
      dom.btnGameoverNew.classList.remove('hidden');
      dom.btnGameoverNew.textContent = '再来一局 ✦';
    }

    var goSm = sideMeta(st.board_side);
    dom.gameoverReason.textContent = '✦ 终局结算 · ' + goSm.name;
    dom.gameoverSubtitle.textContent = reasonText;

    if (st.player_count === 1) {
      var solo = E.soloSunsDetail(st);
      dom.gameoverTitle.textContent = '单人挑战完成：' + ranks[0].score + ' 分！';
      dom.gameoverSoloBanner.classList.remove('hidden');
      dom.gameoverSoloBanner.innerHTML =
        '<div><div class="solo-suns-big">☀ 获得 ' +
        solo.total +
        ' 颗太阳</div><div style="font-size:12.5px;color:#f2e4c2">得分档位 ' +
        solo.scoreSuns +
        ' ☀ + ' +
        st.board_side +
        '面修正 ' +
        solo.mapBonus +
        ' ☀ + 自然之灵修正 ' +
        solo.spiritBonus +
        ' ☀</div></div>' +
        '<div style="font-size:22px;letter-spacing:2px">' +
        '☀'.repeat(Math.min(11, solo.total)) +
        '</div>';
    } else {
      dom.gameoverSoloBanner.classList.add('hidden');
      var winners = ranks.filter(function (r) {
        return r.rank === 1;
      });
      var humanWon = winners.some(function (w) {
        return w.seat === 0;
      });
      if (winners.length > 1) {
        dom.gameoverTitle.textContent =
          '平分秋色！' +
          winners
            .map(function (w) {
              return seatDisplayName(w.seat);
            })
            .join(' & ') +
          ' 并列第一（' +
          winners[0].score +
          ' 分）';
      } else if (humanWon) {
        dom.gameoverTitle.textContent = '恭喜获胜！你以 ' + winners[0].score + ' 分奏响自然和弦！';
      } else {
        dom.gameoverTitle.textContent =
          seatDisplayName(winners[0].seat) + ' 以 ' + winners[0].score + ' 分拔得头筹';
      }
    }

    var waterLabel = goSm.waterLabel;
    var comparison = $('score-comparison');
    comparison.textContent = '';
    if (ranks.length > 1) {
      var mine = ranks.find(function (rank) { return rank.seat === 0; });
      var rival = ranks.find(function (rank) { return rank.seat !== 0; });
      var labels = { trees: '树木', mountains: '山脉', fields: '田野', buildings: '建筑',
        water: waterLabel, animals: '动物', spirits: '自然之灵', whispers: '低语', sanctuaries: '圣所' };
      var ahead = mine.score >= rival.score;
      var differences = Object.keys(labels).map(function (key) {
        return { name: labels[key], value: (mine.score_breakdown[key] - rival.score_breakdown[key]) * (ahead ? 1 : -1) };
      }).filter(function (item) { return item.value > 0; }).sort(function (a, b) { return b.value - a.value; });
      if (differences.length) {
        var best = differences[0].value;
        var tied = differences.filter(function (item) { return item.value === best; });
        comparison.textContent = '与' + seatDisplayName(rival.seat) + '相比，你的' +
          tied.map(function (item) { return item.name; }).join('、') + (tied.length > 1 ? '各' : '') +
          (ahead ? '领先 ' : '落后 ') + best + ' 分。';
      }
    }
    var rowsHtml = ranks
      .map(function (r) {
        var bd = r.score_breakdown;
        var winCls = r.rank === 1 ? ' class="winner-row"' : '';
        var pName = seatDisplayName(r.seat);
        var seatMeta = app.onlineMode && app.onlineSeats ? app.onlineSeats[r.seat] : null;
        var canInspectOpy = Boolean(seatMeta && !seatMeta.bot && seatMeta.opyUsername);
        var playerCellHtml = canInspectOpy
          ? '<span class="settlement-player-link opy-ps-clickable" data-opy-username="' +
            escapeHtml(seatMeta.opyUsername) +
            '" data-opy-name="' +
            escapeHtml(pName) +
            '" title="点击查看 ' +
            escapeHtml(pName) +
            ' 的 OpenPlayYard 各游戏胜率"><b>' +
            escapeHtml(pName) +
            (r.seat === 0 ? ' (你)' : '') +
            '</b><span class="opy-stats-hint" aria-hidden="true">📊</span></span>'
          : '<b>' + escapeHtml(pName) + (app.onlineMode && r.seat === 0 ? ' (你)' : '') + '</b>';
        return (
          '<tr' +
          winCls +
          '>' +
          '<td><b>#' + r.rank + '</b></td>' +
          '<td>' + playerCellHtml + '</td>' +
          '<td>' + bd.trees + '</td>' +
          '<td>' + bd.mountains + '</td>' +
          '<td>' + bd.fields + '</td>' +
          '<td>' + bd.buildings + '</td>' +
          '<td>' + bd.water + '</td>' +
          '<td>' + bd.animals + '</td>' +
          (st.nature_spirits ? '<td>' + bd.spirits + '</td>' : '') +
          (st.crescendo ? '<td>' + bd.whispers + '</td><td>' + bd.sanctuaries + '</td>' : '') +
          '<td>' + r.animal_cubes + '</td>' +
          '<td class="total-col">' + r.score + '</td>' +
          '</tr>'
        );
      })
      .join('');

    dom.settlementTableWrap.innerHTML =
      '<table class="settlement-table">' +
      '<thead><tr>' +
      '<th>名次</th><th>玩家</th><th>🌲树木</th><th>⛰山脉</th><th>🌾田野</th><th>🏠建筑</th>' +
      '<th>' + goSm.waterIcon + waterLabel + '</th>' +
      '<th>🐾动物</th>' +
      (st.nature_spirits ? '<th>✧灵</th>' : '') +
      (st.crescendo ? '<th>❖低语</th><th>⛩圣所</th>' : '') +
      '<th>动物块</th><th>总分</th>' +
      '</tr></thead>' +
      '<tbody>' +
      rowsHtml +
      '</tbody></table>';
  }

  /* =========================================================================
     Setup Modal & Global Event Binding
     ========================================================================= */
  function syncSetupModalUI() {
    var pBtns = dom.setupPlayersGroup.querySelectorAll('.setup-opt');
    for (var i = 0; i < pBtns.length; i++) {
      pBtns[i].classList.toggle(
        'selected',
        Number(pBtns[i].getAttribute('data-players')) === app.setupDraft.players
      );
    }
    var sBtns = dom.setupSideGroup.querySelectorAll('.setup-opt');
    for (var j = 0; j < sBtns.length; j++) {
      sBtns[j].classList.toggle(
        'selected',
        sBtns[j].getAttribute('data-side') === app.setupDraft.side
      );
    }
    var spBtns = dom.setupSpiritsGroup.querySelectorAll('.setup-opt');
    for (var k = 0; k < spBtns.length; k++) {
      spBtns[k].classList.toggle(
        'selected',
        (spBtns[k].getAttribute('data-spirits') === 'true') === app.setupDraft.spirits
      );
    }
    if (dom.setupCrescendoGroup) {
      var crBtns = dom.setupCrescendoGroup.querySelectorAll('.setup-opt');
      for (var ck = 0; ck < crBtns.length; ck++) {
        crBtns[ck].classList.toggle(
          'selected',
          (crBtns[ck].getAttribute('data-crescendo') === 'true') === !!app.setupDraft.crescendo
        );
      }
    }
    if (dom.setupPulseGroup) {
      var plBtns = dom.setupPulseGroup.querySelectorAll('.setup-opt');
      for (var pk = 0; pk < plBtns.length; pk++) {
        plBtns[pk].classList.toggle(
          'selected',
          (plBtns[pk].getAttribute('data-pulse') === 'true') === !!app.setupDraft.pulse
        );
      }
    }
  }

  function bindEvents() {
    dom.btnSound.addEventListener('click', function () {
      SFX.toggleMuted();
      renderTopBar();
    });

    dom.btnNewGame.addEventListener('click', function () {
      SFX.playClick();
      if (app.onlineMode || (root.HarmoniesOnline && root.HarmoniesOnline.isInRoom())) {
        showToast('联机房间中请先退出房间，再开启单机新局');
        if (root.HarmoniesOnline) root.HarmoniesOnline.openOnlineModal();
        return;
      }
      if (app.state && !app.inTutorial) {
        app.setupDraft.players = app.state.player_count;
        app.setupDraft.side = app.state.board_side;
        app.setupDraft.spirits = app.state.nature_spirits;
        app.setupDraft.crescendo = !!app.state.crescendo;
        app.setupDraft.pulse = !!app.state.pulse;
      }
      dom.setupSeedInput.value = '';
      syncSetupModalUI();
      openModal('new-game-modal');
    });

    dom.btnTutorial.addEventListener('click', function () {
      SFX.playClick();
      openModal('rules-modal');
    });

    dom.btnStartInteractiveTutorial.addEventListener('click', function () {
      SFX.playClick();
      startInteractiveTutorial();
    });

    dom.btnTutorialRestart.addEventListener('click', function () {
      SFX.playClick();
      startInteractiveTutorial();
    });

    $('btn-exit-practice').addEventListener('click', exitInteractiveTutorial);
    dom.btnTutorialExit.addEventListener('click', function () {
      SFX.playClick();
      exitInteractiveTutorial();
    });

    $('btn-ready-animals').addEventListener('click', showReadyCards);
    [$('live-score'), $('mobile-live-score')].forEach(function (btn) {
      btn.addEventListener('click', function () {
        dom.scoreRibbon.focus({ preventScroll: true });
        dom.scoreRibbon.scrollIntoView({ block: 'center' });
      });
    });

    dom.btnUndo.addEventListener('click', function () {
      undoHumanTurnStep();
    });

    dom.btnCancelAnimal.addEventListener('click', function () {
      SFX.playClick();
      app.placingAnimalCardId = null;
      renderTurnCommandBar();
      renderPlayerBoard();
      renderHandAndArchive();
    });

    dom.btnEndTurn.addEventListener('click', function () {
      var st = app.state;
      if (!st || st.active_seat !== 0 || st.taken_group === null || st.pending_tokens.length > 0) {
        return;
      }
      if (st.player_count === 1 && !st.took_card && st.deck.length > 0) {
        SFX.playClick();
        openSoloReplaceModal();
      } else {
        executeHumanAction({ type: 'end_turn' });
      }
    });

    dom.btnSoloEndNoReplace.addEventListener('click', function () {
      executeHumanAction({ type: 'end_turn' }, { closeModal: 'solo-replace-modal' });
    });

    dom.btnMobileOppToggle.addEventListener('click', function () {
      SFX.playClick();
      if (!app.state) return;
      if (app.state.player_count === 1) {
        openOpponentModal(null);
        return;
      }
      if (getViewedSeat() !== 0) {
        setViewSeat(0);
      } else {
        var targetSeat = app.state.active_seat > 0 ? app.state.active_seat : 1;
        setViewSeat(targetSeat);
      }
    });

    if (dom.btnBackMyBoard) {
      dom.btnBackMyBoard.addEventListener('click', function () {
        SFX.playClick();
        setViewSeat(0);
      });
    }

    dom.btnGameoverNew.addEventListener('click', function () {
      SFX.playClick();
      if (app.onlineMode) {
        if (root.HarmoniesOnline) root.HarmoniesOnline.sendRematch();
        return;
      }
      closeModal('gameover-modal');
      syncSetupModalUI();
      openModal('new-game-modal');
    });

    if (dom.btnGameoverLeave) {
      dom.btnGameoverLeave.addEventListener('click', function () {
        SFX.playClick();
        closeModal('gameover-modal');
        if (root.HarmoniesOnline) root.HarmoniesOnline.sendLeave(true);
      });
    }

    // Setup option buttons
    dom.setupPlayersGroup.addEventListener('click', function (ev) {
      var btn = ev.target.closest('.setup-opt');
      if (!btn) return;
      SFX.playClick();
      app.setupDraft.players = Number(btn.getAttribute('data-players'));
      syncSetupModalUI();
    });

    dom.setupSideGroup.addEventListener('click', function (ev) {
      var btn = ev.target.closest('.setup-opt');
      if (!btn) return;
      SFX.playClick();
      app.setupDraft.side = btn.getAttribute('data-side');
      syncSetupModalUI();
    });

    dom.setupSpiritsGroup.addEventListener('click', function (ev) {
      var btn = ev.target.closest('.setup-opt');
      if (!btn) return;
      SFX.playClick();
      app.setupDraft.spirits = btn.getAttribute('data-spirits') === 'true';
      syncSetupModalUI();
    });

    if (dom.setupCrescendoGroup) {
      dom.setupCrescendoGroup.addEventListener('click', function (ev) {
        var btn = ev.target.closest('.setup-opt');
        if (!btn) return;
        SFX.playClick();
        app.setupDraft.crescendo = btn.getAttribute('data-crescendo') === 'true';
        syncSetupModalUI();
      });
    }

    if (dom.setupPulseGroup) {
      dom.setupPulseGroup.addEventListener('click', function (ev) {
        var btn = ev.target.closest('.setup-opt');
        if (!btn) return;
        SFX.playClick();
        app.setupDraft.pulse = btn.getAttribute('data-pulse') === 'true';
        syncSetupModalUI();
      });
    }

    dom.btnConfirmNewGame.addEventListener('click', function () {
      SFX.playClick();
      var rawSeed = dom.setupSeedInput.value.trim();
      var seedNum = rawSeed !== '' && /^-?\d+$/.test(rawSeed) ? parseInt(rawSeed, 10) : null;
      startNewGame(
        app.setupDraft.players,
        app.setupDraft.side,
        app.setupDraft.spirits,
        seedNum,
        app.setupDraft.crescendo,
        app.setupDraft.pulse
      );
    });

    // Modal close buttons & backdrop click
    document.addEventListener('click', function (ev) {
      var closeTarget = ev.target.getAttribute && ev.target.getAttribute('data-close-modal');
      if (closeTarget) {
        if (closeTarget === 'online-modal' && root.HarmoniesOnline && root.HarmoniesOnline.isHubLocked()) {
          return;
        }
        SFX.playClick();
        closeModal(closeTarget);
        return;
      }
      if (ev.target.classList && ev.target.classList.contains('modal-backdrop')) {
        // Don't dismiss mandatory Spirit choice modal or fullscreen Lobby/Waiting Room
        if (ev.target.id === 'spirit-modal' || (ev.target.id === 'online-modal' && root.HarmoniesOnline && root.HarmoniesOnline.isHubLocked())) return;
        SFX.playClick();
        closeModal(ev.target.id);
      }
    });

    document.addEventListener('keydown', function (ev) {
      if (ev.defaultPrevented) return;
      if (ev.key === 'Escape' && app.cancelDrag) {
        app.cancelDrag();
        renderTurnCommandBar();
        return;
      }
      var activeEl = document.activeElement;
      var tag = activeEl && activeEl.tagName ? activeEl.tagName.toUpperCase() : '';
      var inTextInput =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(activeEl && activeEl.isContentEditable);

      var dialog = topDialog();
      if (ev.key === 'Tab' && dialog) {
        cycleDialogFocus(ev, dialog);
        return;
      }
      if (ev.key === 'Escape') {
        if (root.HarmoniesOnline && root.HarmoniesOnline.isChatDrawerOpen && root.HarmoniesOnline.isChatDrawerOpen()) {
          SFX.playClick();
          root.HarmoniesOnline.closeChatDrawer();
          return;
        }
        if (dialog) {
          if (dialog.id === 'spirit-modal') return;
          if (dialog.id !== 'online-modal') {
            closeModal(dialog.id);
            SFX.playClick();
            return;
          }
          var onlineModal = $('online-modal');
          if (onlineModal && !onlineModal.classList.contains('hidden')) {
            if (root.HarmoniesOnline && root.HarmoniesOnline.isHubLocked()) {
              if (root.HarmoniesOnline.canEscapeToLocalMatch && root.HarmoniesOnline.canEscapeToLocalMatch()) {
                SFX.playClick();
                resumeLocal();
              }
            } else {
              SFX.playClick();
              closeModal('online-modal');
            }
          }
          return;
        }
        if (app.placingAnimalCardId) {
          SFX.playClick();
          app.placingAnimalCardId = null;
          renderTurnCommandBar();
          renderPlayerBoard();
          renderHandAndArchive();
          return;
        }
        return;
      }

      if (inTextInput) return;

      if (dialog) return;

      var lower = (ev.key || '').toLowerCase();
      if ((ev.ctrlKey || ev.metaKey) && lower === 'z' && !ev.shiftKey) {
        if (dom.btnUndo && !dom.btnUndo.disabled) {
          ev.preventDefault();
          undoHumanTurnStep();
        }
        return;
      }
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;

      if (lower === 'm') {
        ev.preventDefault();
        if (dom.btnSound) dom.btnSound.click();
        return;
      }
      if (lower === 'h' || ev.key === '?') {
        ev.preventDefault();
        if (dom.btnTutorial) dom.btnTutorial.click();
        return;
      }

      var st = app.state;
      if (!st || st.status !== 'active' || st.active_seat !== 0) return;
      var p0 = st.players[0];
      if (p0.spirit_choices.length > 0) return;

      if (lower === 'z') {
        if (dom.btnUndo && !dom.btnUndo.disabled) {
          ev.preventDefault();
          undoHumanTurnStep();
        }
        return;
      }

      if (ev.key === 'Enter') {
        var interactiveFocus =
          tag === 'BUTTON' ||
          tag === 'A' ||
          Boolean(activeEl && activeEl.getAttribute && activeEl.getAttribute('role') === 'button');
        if (!interactiveFocus && dom.btnEndTurn && !dom.btnEndTurn.disabled) {
          ev.preventDefault();
          dom.btnEndTurn.click();
        }
        return;
      }

      if (/^[1-5]$/.test(ev.key)) {
        var numIdx = Number(ev.key) - 1;
        if (st.taken_group === null) {
          if (numIdx < st.token_groups.length && st.token_groups[numIdx].length > 0) {
            ev.preventDefault();
            executeHumanAction({ type: 'take_tokens', group: numIdx });
          }
        } else if (st.pending_tokens.length > 0) {
          var pendingBtns = dom.pendingDock ? dom.pendingDock.querySelectorAll('.pending-token-btn') : [];
          if (numIdx < pendingBtns.length) {
            ev.preventDefault();
            pendingBtns[numIdx].click();
          }
        }
      }
    });
  }

  function cacheDom() {
    dom.roundPill = $('round-pill');
    dom.sidePill = $('side-pill');
    dom.expPill = $('exp-pill');
    dom.finalPill = $('final-pill');
    dom.bagPill = $('bag-pill');
    dom.deckPill = $('deck-pill');
    dom.btnTutorial = $('btn-tutorial');
    dom.btnSound = $('btn-sound');
    dom.soundIco = $('sound-ico');
    dom.soundTxt = $('sound-txt');
    dom.btnNewGame = $('btn-new-game');

    dom.tutorialBanner = $('tutorial-banner');
    dom.tutorialStepBadge = $('tutorial-step-badge');
    dom.tutorialTitle = $('tutorial-title');
    dom.tutorialDesc = $('tutorial-desc');
    dom.btnTutorialNext = $('btn-tutorial-next');
    dom.btnTutorialRestart = $('btn-tutorial-restart');
    dom.btnTutorialExit = $('btn-tutorial-exit');

    dom.tokenSupplyHint = $('token-supply-hint');
    dom.tokenGroupsTray = $('token-groups-tray');
    dom.marketSupplyHint = $('market-supply-hint');
    dom.marketCardsRow = $('market-cards-row');
    dom.sanctuarySupplyDivider = $('sanctuary-supply-divider');
    dom.sanctuarySupplyBlock = $('sanctuary-supply-block');
    dom.sanctuarySupplyHint = $('sanctuary-supply-hint');
    dom.sanctuaryCardsRow = $('sanctuary-cards-row');

    dom.mobileOppSummary = $('mobile-opp-summary');
    dom.btnMobileOppToggle = $('btn-mobile-opp-toggle');

    dom.handPanelTitle = $('hand-panel-title');
    dom.handHint = $('hand-hint');
    dom.handCountChip = $('hand-count-chip');
    dom.handCardsGrid = $('hand-cards-grid');
    dom.archiveCountChip = $('archive-count-chip');
    dom.archiveList = $('archive-list');

    dom.turnActorDot = $('turn-actor-dot');
    dom.turnGuideText = $('turn-guide-text');
    dom.pendingDock = $('pending-dock');
    dom.animalModeBar = $('animal-mode-bar');
    dom.animalModeText = $('animal-mode-text');
    dom.btnCancelAnimal = $('btn-cancel-animal');
    dom.btnUndo = $('btn-undo');
    dom.btnEndTurn = $('btn-end-turn');
    dom.stackTipLine = $('stack-tip-line');

    dom.boardViewTabs = $('board-view-tabs');
    dom.spectateBanner = $('spectate-banner');
    dom.spectateBannerTitle = $('spectate-banner-title');
    dom.spectateBannerSub = $('spectate-banner-sub');
    dom.btnBackMyBoard = $('btn-back-my-board');
    dom.parchmentFrame = $('parchment-frame');
    dom.boardSideBadge = $('board-side-badge');
    dom.boardEmptyBadge = $('board-empty-badge');
    dom.playerBoardSvg = $('player-board-svg');
    dom.boardFxLayer = $('board-fx-layer');
    dom.boardHoverCaption = $('board-hover-caption');
    dom.scoreRibbon = $('score-ribbon');

    dom.opponentsPanelTitle = $('opponents-panel-title');
    dom.opponentsPanelHint = $('opponents-panel-hint');
    dom.opponentsList = $('opponents-list');
    dom.turnCounterChip = $('turn-counter-chip');
    dom.activityLog = $('activity-log');
    dom.toastStack = $('toast-stack');

    dom.cardModalImg = $('card-modal-img');
    dom.cardModalProgress = $('card-modal-progress');
    dom.cardModalBadges = $('card-modal-badges');
    dom.cardModalTitle = $('card-modal-title');
    dom.cardModalSub = $('card-modal-sub');
    dom.cardModalPatternLabel = $('card-modal-pattern-label');
    dom.cardModalDiagram = $('card-modal-diagram');
    dom.cardModalPattern = $('card-modal-pattern');
    dom.cardModalScoreLabel = $('card-modal-score-label');
    dom.cardModalPoints = $('card-modal-points');
    dom.cardModalStatus = $('card-modal-status');
    dom.cardModalActions = $('card-modal-actions');

    dom.spiritChoicesGrid = $('spirit-choices-grid');
    dom.setupPlayersGroup = $('setup-players-group');
    dom.setupSideGroup = $('setup-side-group');
    dom.setupSpiritsGroup = $('setup-spirits-group');
    dom.setupCrescendoGroup = $('setup-crescendo-group');
    dom.setupPulseGroup = $('setup-pulse-group');
    dom.setupSeedInput = $('setup-seed-input');
    dom.btnConfirmNewGame = $('btn-confirm-new-game');

    dom.soloReplaceCards = $('solo-replace-cards');
    dom.btnSoloEndNoReplace = $('btn-solo-end-no-replace');

    dom.opponentModalEyebrow = $('opponent-modal-eyebrow');
    dom.opponentModalTitle = $('opponent-modal-title');
    dom.opponentModalBody = $('opponent-modal-body');

    dom.gameoverReason = $('gameover-reason');
    dom.gameoverTitle = $('gameover-title');
    dom.gameoverSubtitle = $('gameover-subtitle');
    dom.gameoverSoloBanner = $('gameover-solo-banner');
    dom.settlementTableWrap = $('settlement-table-wrap');
    dom.btnGameoverLeave = $('btn-gameover-leave');
    dom.btnGameoverNew = $('btn-gameover-new');

    dom.btnStartInteractiveTutorial = $('btn-start-interactive-tutorial');
  }

  /* =========================================================================
     Online Multiplayer Synchronization & Seat Rotation
     ========================================================================= */
  function rotateOnlineState(rawState, seats, me) {
    var n = rawState.player_count;
    var rotPlayers = [];
    var rotSeats = [];
    for (var i = 0; i < n; i++) {
      var realSeat = (me + i) % n;
      var p = E.cloneState(rawState.players[realSeat]);
      p.seat = i;
      rotPlayers.push(p);
      var sInfo = (seats && seats[realSeat]) || {};
      rotSeats.push({
        name: sInfo.name || '玩家 ' + (realSeat + 1),
        opyUsername: sInfo.bot ? '' : (sInfo.opyUsername || ''),
        bot: !!sInfo.bot,
        online: sInfo.online !== false,
        autoBot: !!sInfo.autoBot,
        realSeat: realSeat,
      });
    }
    var rotState = E.cloneState(rawState);
    rotState.players = rotPlayers;
    rotState.active_seat = (rawState.active_seat - me + n) % n;
    return { state: rotState, seats: rotSeats };
  }

  function convertOnlineLog(serverLog, seats, me, playerCount) {
    if (!Array.isArray(serverLog) || serverLog.length === 0) return [];
    var list = serverLog;
    if (app.onlineLogOrder === null) {
      if (list.length >= 2 && list[0].round > list[list.length - 1].round) {
        app.onlineLogOrder = 'desc';
      } else if (list.length >= 2 && list[0].round < list[list.length - 1].round) {
        app.onlineLogOrder = 'asc';
      }
    }
    var ordered = app.onlineLogOrder === 'desc' ? list.slice() : list.slice().reverse();
    var out = [];
    for (var i = 0; i < ordered.length && i < 40; i++) {
      var item = ordered[i] || {};
      var realSeat = item.seat;
      var hasSeat = typeof realSeat === 'number' && realSeat >= 0 && realSeat < playerCount;
      var rotSeat = hasSeat ? (realSeat - me + playerCount) % playerCount : -1;
      var actorName = hasSeat
        ? (seats[realSeat] && seats[realSeat].name) || '玩家 ' + (realSeat + 1)
        : '系统';
      out.push({
        seat: rotSeat,
        actor: actorName,
        round: typeof item.round === 'number' ? item.round : 1,
        text: String(item.text || ''),
      });
    }
    return out;
  }

  function returnToLobby() {
    cancelAiLoop();
    app.onlineMode = app.onlineCanUndo = app.inTutorial = false;
    app.onlineRoom = app.onlineSeats = app.onlineLastRev = app.onlineLogOrder = null;
    app.state = app.savedMatchBackup = app.singlePlayerBackup = null;
    app.placingAnimalCardId = app.selectedColor = app.lastAnimated = app.pendingPlacement = null;
    app.viewSeat = 0;
    app.turnUndoStack = [];
    app.log = [];
    app.aiStatusBySeat = {};
    closeAllModals();
    openModal('online-modal');
    root.HarmoniesOnline.renderOnlineUI();
  }

  function localSave() {
    var saved = loadMatchFromStorage();
    return saved && saved.state.status === 'active' ? saved : null;
  }

  function resumeLocal() {
    var saved = localSave();
    if (!saved || root.HarmoniesOnline.isInRoom()) return;
    closeAllModals();
    app.state = saved.state;
    app.viewSeat = 0;
    app.turnUndoStack = saved.turnUndoStack || [];
    app.log = saved.log || [];
    app.selectedColor = saved.selectedColor;
    syncSelectedColor();
    renderAll();
    if (app.state.active_seat !== 0) scheduleAiStep();
    else maybeOpenSpiritModal();
  }

  function triggerOnlineActionFx(act, actSeat, prevState, nextState) {
    if (!act || !act.type) return null;
    var isMe = actSeat === 0;
    var isViewed = actSeat === getViewedSeat();
    var targetPlayerNext = nextState && nextState.players ? nextState.players[actSeat] : null;
    var targetPlayerPrev = prevState && prevState.players ? prevState.players[actSeat] : null;
    var pendingFx = null;

    if (act.type === 'choose_spirit') {
      var sp = E.CARDS[act.card_id];
      if (isMe && sp) {
        SFX.playSpiritAwaken();
        showToast('已选定自然之灵「' + sp.name + '」');
      }
    } else if (act.type === 'take_tokens') {
      if (isViewed) SFX.playGroupPickup();
    } else if (act.type === 'place_token') {
      if (isViewed && targetPlayerNext) {
        var newStack = targetPlayerNext.board[act.cell] || [];
        SFX.playWoodTap(newStack.length, act.color);
        app.lastAnimated = { cell: act.cell, kind: 'token', stackLen: newStack.length };
        var popupTxt = '';
        var delta = 0;
        if (targetPlayerPrev) {
          var prevBd = E.scoreBreakdown(targetPlayerPrev, prevState.board_side);
          var nextBd = E.scoreBreakdown(targetPlayerNext, nextState.board_side);
          delta = nextBd.total - prevBd.total;
          if (delta > 0) popupTxt = '+' + delta + ' 分';
          else if (delta < 0) popupTxt = delta + ' 分';
        }
        var completedSanct = null;
        if (targetPlayerNext.sanctuaries) {
          var prevCompletedIds = {};
          var prevSancts = (targetPlayerPrev && targetPlayerPrev.sanctuaries) || [];
          for (var psi = 0; psi < prevSancts.length; psi++) {
            if (prevSancts[psi].completed) prevCompletedIds[prevSancts[psi].id] = true;
          }
          for (var nsi = 0; nsi < targetPlayerNext.sanctuaries.length; nsi++) {
            var ns = targetPlayerNext.sanctuaries[nsi];
            if (ns.completed && !prevCompletedIds[ns.id] && ns.cell === act.cell) {
              completedSanct = E.SANCTUARIES[ns.id];
              break;
            }
          }
        }
        if (completedSanct) {
          SFX.playCardComplete();
          popupTxt = '⛩ ' + completedSanct.name + '建成!' + (delta > 0 ? ' +' + delta : '');
          pendingFx = { cell: act.cell, text: popupTxt, color: act.color, isAnimal: true };
        } else {
          if (!popupTxt && !isMe && E.COLOR_META[act.color]) {
            popupTxt = E.COLOR_META[act.color].name;
          }
          pendingFx = { cell: act.cell, text: popupTxt, color: act.color, isAnimal: false };
        }
      } else {
        SFX.playWoodTap(1, act.color);
      }
    } else if (act.type === 'take_animal') {
      if (isMe) {
        var cardDef = E.CARDS[act.card_id];
        SFX.playCardFlip();
        if (cardDef) {
          var readyNow = E.animalTargets(nextState.players[0], act.card_id, null, matchOptsForState(nextState)).length;
          if (readyNow > 0 && app.pendingPlacement === act.card_id) {
            app.placingAnimalCardId = act.card_id;
          } else if (readyNow > 0) {
            showToast('已拿取「' + cardDef.name + '」— 棋盘已有 ' + readyNow + ' 处栖息地可立即安置！');
          } else {
            showToast('已拿取「' + cardDef.name + '」');
          }
        }
      } else if (isViewed) {
        SFX.playCardFlip();
      }
    } else if (act.type === 'take_sanctuary') {
      if (isMe) {
        var sDef = E.SANCTUARIES[act.sanctuary_id];
        SFX.playCardFlip();
        showToast('已拿取圣所「' + (sDef ? sDef.name : act.sanctuary_id) + '」');
      } else if (isViewed) {
        SFX.playCardFlip();
      }
    } else if (act.type === 'place_animal_sanctuary') {
      var saC = E.CARDS[act.card_id];
      var saS = E.SANCTUARIES[act.sanctuary_id];
      if (isViewed && targetPlayerNext) {
        SFX.playCardComplete();
        if (isMe) {
          app.placingAnimalCardId = null;
          showToast('「' + (saC ? saC.name : '') + '」末枚方块已入驻圣所「' + (saS ? saS.name : '') + '」！');
        }
        var saEntry = (targetPlayerNext.sanctuaries || []).filter(function (x) {
          return x.id === act.sanctuary_id;
        })[0];
        if (saC && saEntry && saEntry.cell !== null) {
          var sDelta = 0;
          if (targetPlayerPrev) {
            sDelta =
              E.scoreBreakdown(targetPlayerNext, nextState.board_side).total -
              E.scoreBreakdown(targetPlayerPrev, prevState.board_side).total;
          }
          pendingFx = {
            cell: saEntry.cell,
            text: '⛩ ' + saC.name + (sDelta > 0 ? ' +' + sDelta + '分' : '') + ' ★',
            color: saC.theme,
            isAnimal: true,
          };
        }
      } else {
        SFX.playAnimalSettle();
      }
    } else if (act.type === 'place_animal') {
      var pCard = E.CARDS[act.card_id];
      if (isViewed && pCard && targetPlayerNext) {
        var entry = targetPlayerNext.cards.filter(function (c) {
          return c.id === act.card_id;
        })[0];
        var completed = entry && E.isCardComplete(entry);
        if (pCard.spirit) {
          SFX.playSpiritAwaken();
        } else if (completed) {
          SFX.playCardComplete();
        } else {
          SFX.playAnimalSettle();
        }
        if (isMe) app.placingAnimalCardId = null;
        app.lastAnimated = { cell: act.cell, kind: 'cube' };
        var aDelta = 0;
        if (targetPlayerPrev) {
          aDelta =
            E.scoreBreakdown(targetPlayerNext, nextState.board_side).total -
            E.scoreBreakdown(targetPlayerPrev, prevState.board_side).total;
        }
        var animLabel = pCard.spirit
          ? '✧ ' + pCard.name + (aDelta > 0 ? ' +' + aDelta : ' 觉醒')
          : pCard.name + (aDelta > 0 ? ' +' + aDelta + '分' : '') + (completed ? ' ★完成!' : '');
        pendingFx = { cell: act.cell, text: animLabel, color: pCard.theme, isAnimal: true };
        if (isMe && completed && !pCard.spirit) {
          showToast('「' + pCard.name + '」全部完成并归档，释放 1 个手牌槽！');
        }
      } else {
        SFX.playAnimalSettle();
      }
    } else if (act.type === 'end_turn') {
      if (isMe) {
        SFX.playEndTurn();
        app.placingAnimalCardId = null;
        app.selectedColor = null;
      }
    }
    return pendingFx;
  }

  function handleOnlineRoomUpdate(room, prevRoom) {
    if (!room || room.phase === 'waiting' || !room.state) {
      if (app.onlineMode || app.state || app.inTutorial) {
        returnToLobby();
      }
      return;
    }

    if (!app.onlineMode) {
      cancelAiLoop();
      if (app.inTutorial) {
        app.inTutorial = false;
        if (app.savedMatchBackup) {
          app.singlePlayerBackup = app.savedMatchBackup;
          app.savedMatchBackup = null;
        }
      } else if (app.state) {
        app.singlePlayerBackup = {
          state: E.cloneState(app.state),
          turnUndoStack: E.cloneState(app.turnUndoStack),
          log: app.log.slice(),
        };
      }
      app.onlineMode = true;
      if (dom.toastStack) dom.toastStack.replaceChildren();
      app.onlineLastRev = null;
      app.onlineLogOrder = null;
      app.placingAnimalCardId = null;
      app.selectedColor = null;
      app.lastAnimated = null;
      app.aiStatusBySeat = {};
      closeModal('new-game-modal');
      closeModal('rules-modal');
      closeModal('solo-replace-modal');
      closeModal('opponent-modal');
      closeModal('ready-modal');
      closeModal('gameover-modal');
      closeModal('card-modal');
    }

    var prevState = app.state;
    var prevRev = app.onlineLastRev;
    var prevRoomCode = app.onlineRoom ? app.onlineRoom.code : null;
    var prevPhase = app.onlineRoom ? app.onlineRoom.phase : (prevRoom ? prevRoom.phase : null);

    var rotated = rotateOnlineState(room.state, room.seats, room.me);
    var nextState = rotated.state;

    // Auto-detect server log order when new items arrive on same room
    if (
      prevRoom &&
      prevRoom.code === room.code &&
      Array.isArray(prevRoom.log) &&
      Array.isArray(room.log) &&
      room.log.length > prevRoom.log.length &&
      prevRoom.log.length > 0 &&
      app.onlineLogOrder === null
    ) {
      if (
        prevRoom.log[0].text === room.log[0].text &&
        prevRoom.log[0].round === room.log[0].round
      ) {
        app.onlineLogOrder = 'asc';
      } else {
        app.onlineLogOrder = 'desc';
      }
    }

    app.log = convertOnlineLog(room.log, room.seats, room.me, room.state.player_count);

    var pendingFx = null;
    var isFreshJoin = prevRev === null || prevRoomCode !== room.code;
    if (isFreshJoin) {
      app.viewSeat = 0;
      app.lastAnimated = null;
      app.placingAnimalCardId = null;
    } else if (room.rev !== prevRev) {
      if (room.undo || room.rev < prevRev) {
        dom.boardFxLayer.replaceChildren();
        if (nextState.active_seat === 0 && prevState) {
          app.selectedColor = returnedToken(prevState.pending_tokens, nextState.pending_tokens) || app.selectedColor;
        }
        SFX.playUndo();
        app.placingAnimalCardId = null;
        app.lastAnimated = null;
        showToast('已撤销上一步操作');
      } else if (room.lastAction) {
        var rawAct = room.lastAction.action
          ? Object.assign({ seat: room.lastAction.seat }, room.lastAction.action)
          : room.lastAction;
        var nSeats = room.state.player_count;
        var actSeat =
          typeof rawAct.seat === 'number'
            ? (rawAct.seat - room.me + nSeats) % nSeats
            : -1;
        pendingFx = triggerOnlineActionFx(rawAct, actSeat, prevState, nextState);
      }
    }

    var mySeatAutoNow = Boolean(rotated.seats && rotated.seats[0] && rotated.seats[0].autoBot);
    if (
      !isFreshJoin &&
      prevState &&
      prevState.active_seat !== 0 &&
      nextState.status === 'active' &&
      nextState.active_seat === 0 &&
      !mySeatAutoNow &&
      app.viewSeat !== 0
    ) {
      app.viewSeat = 0;
      showToast('已轮到你的回合，自动切回我的棋盘');
    }

    if (room.rev !== prevRev || isFreshJoin) app.pendingPlacement = null;
    app.state = nextState;
    app.onlineSeats = rotated.seats;
    app.onlineRoom = room;
    app.onlineCanUndo = !!room.canUndo;
    app.onlineLastRev = room.rev;
    app.turnUndoStack = [];

    if (
      app.state.status !== 'active' ||
      app.state.active_seat !== 0 ||
      app.state.players[0].spirit_choices.length === 0
    ) {
      closeModal('spirit-modal');
    }

    syncSelectedColor();
    renderAll();

    if (room.rev !== prevRev && !room.undo && room.lastAction && room.lastAction.seat === room.me) {
      if (room.lastAction.type === 'take_tokens' || app.placingAnimalCardId) revealBoard();
      if (room.lastAction.type === 'end_turn' && room.phase === 'playing') revealSupply();
    }
    if (pendingFx) {
      setTimeout(function () {
        spawnBoardFx(pendingFx.cell, pendingFx.text, pendingFx.color, pendingFx.isAnimal);
      }, 20);
    }

    if (room.phase === 'finished' && (prevPhase === 'playing' || isFreshJoin)) {
      handleMatchFinished();
    } else if (app.state.status === 'active' && app.state.active_seat === 0) {
      maybeOpenSpiritModal();
    }
  }

  function bootstrap() {
    cacheDom();
    bindEvents();

    if (root.HarmoniesOnline) {
      root.HarmoniesOnline.init({
        onRoomUpdate: handleOnlineRoomUpdate,
        getLocalSaveInfo: function () { var saved = localSave(); return saved && saved.state; },
        hasActiveLocalMatch: function () {
          return Boolean(!app.onlineMode && !app.inTutorial && app.state && app.state.status === 'active');
        },
        onEnterLobbyFromLocal: returnToLobby,
        onResumeLocalSave: resumeLocal,
        onStartLocalNew: function () { dom.btnNewGame.click(); },
        onStartLocalTutorial: startInteractiveTutorial,
        onLeftRoom: function (message) {
          returnToLobby();
          if (message) showToast(message);
        },
        onError: function (message) {
          app.pendingPlacement = null;
          SFX.playError();
          if (message) showToast(message);
        },
        onReplaced: function () {
          SFX.playError();
          showToast('你的连接已被另一窗口接管，已停止自动重连');
        },
        openModal: openModal,
        closeModal: closeModal,
        showToast: showToast,
        playClick: SFX.playClick,
        playError: SFX.playError,
      });
    }

  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
})(window);
