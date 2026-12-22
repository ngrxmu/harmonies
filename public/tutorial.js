/* Repeatable 6-Step Interactive Hands-on Tutorial for Harmonies (自然和弦).
 * Builds a token- and card-conserved valid HarmoniesEngine state so the player
 * practices real actions without affecting their live match.
 */
(function (root) {
  'use strict';

  var E = root.HarmoniesEngine;
  if (!E) {
    throw new Error('HarmoniesTutorial requires engine.js to be loaded first.');
  }

  function pullTokenFromPools(state, color) {
    var idx = state.bag.indexOf(color);
    if (idx !== -1) {
      state.bag.splice(idx, 1);
      return color;
    }
    for (var g = 1; g < state.token_groups.length; g++) {
      var gi = state.token_groups[g].indexOf(color);
      if (gi !== -1) {
        state.token_groups[g].splice(gi, 1);
        state.token_groups[g].push(state.bag.pop());
        return color;
      }
    }
    throw new Error('Could not pull token for tutorial: ' + color);
  }

  function ensureCardInMarket(state, cardId, slotIndex) {
    var existing = state.market.indexOf(cardId);
    if (existing !== -1) {
      if (existing !== slotIndex) {
        var tmp = state.market[slotIndex];
        state.market[slotIndex] = cardId;
        state.market[existing] = tmp;
      }
      return;
    }
    var deckIdx = state.deck.indexOf(cardId);
    if (deckIdx !== -1) {
      var displaced = state.market[slotIndex];
      state.market[slotIndex] = cardId;
      state.deck[deckIdx] = displaced;
    }
  }

  function createTutorialState() {
    var state = E.newGame(2, 202601, {
      board_side: 'A',
      nature_spirits: false,
    });

    // Return token_groups[0] back into bag and craft ['green', 'blue', 'yellow']
    while (state.token_groups[0].length > 0) {
      state.bag.push(state.token_groups[0].pop());
    }
    state.token_groups[0] = [
      pullTokenFromPools(state, 'green'),
      pullTokenFromPools(state, 'blue'),
      pullTokenFromPools(state, 'yellow'),
    ];

    // Stage Player 0 board with 4 foundational tokens (token-conserved):
    // Cell 11 (2,1): ['brown'] -> ready to stack green canopy (+3 pts tree!)
    // Cell 6  (1,1): ['blue']  -> river head, ready to extend with blue (+2 pts river!)
    // Cell 12 (2,2): ['gray']  -> adjacent to cell 13 yellow -> exact h26 狐獴 habitat!
    // Cell 13 (2,3): ['yellow']-> adjacent to cell 12 gray, and ready to pair with yellow (+5 pts field!)
    var p0 = state.players[0];
    p0.board[11] = [pullTokenFromPools(state, 'brown')];
    p0.board[6] = [pullTokenFromPools(state, 'blue')];
    p0.board[12] = [pullTokenFromPools(state, 'gray')];
    p0.board[13] = [pullTokenFromPools(state, 'yellow')];

    // Guarantee h26 (狐獴: yellow + gray*) is at market slot 0
    ensureCardInMarket(state, 'h26', 0);

    E.updateScores(state);
    E.validateState(state);
    return state;
  }

  // Derive both the instruction and the permitted actions from the same board.
  // Undo needs no separate tutorial cursor.
  function computeStep(state) {
    if (!state) return null;
    var player = state.players[0];
    var meerkat = player.cards.find(function (card) { return card.id === 'h26'; });
    if (player.turns > 0) {
      var completed = player.board[11][1] === 'green' && player.board[7][0] === 'blue' &&
        player.board[8][0] === 'yellow' && !!meerkat && meerkat.placed > 0;
      return { done: completed, practice: true, index: 6, total: 6 };
    }

    function step(index, title, desc, spotlight, actions) {
      return { index: index, total: 6, title: title, desc: desc, spotlight: spotlight, actions: actions };
    }
    if (state.taken_group === null) {
      return step(1, '拿取第 1 组圆片', '请选择第 1 组，用绿色树冠在第 12 格种树。', 'group-0',
        [{ type: 'take_tokens', group: 0 }]);
    }
    if (state.pending_tokens.indexOf('green') !== -1) {
      var tree = step(2, '把树冠叠到树干上', '点第 12 格的棕色树干，种出两层树木，得 3 分。', 'cell-11',
        [{ type: 'place_token', color: 'green', cell: 11 }]);
      tree.preferColor = 'green';
      return tree;
    }
    if (state.pending_tokens.length) {
      var actions = [];
      var tips = [];
      if (state.pending_tokens.indexOf('blue') !== -1) {
        actions.push({ type: 'place_token', color: 'blue', cell: 7 });
        tips.push('蓝色水域放第 8 格，河流 +2');
      }
      if (state.pending_tokens.indexOf('yellow') !== -1) {
        actions.push({ type: 'place_token', color: 'yellow', cell: 8 });
        tips.push('黄色田野放第 9 格，田野 +5');
      }
      return step(3, '放好剩余 ' + actions.length + ' 枚圆片', tips.join('。') + '。', 'pending', actions);
    }
    if (!meerkat) {
      return step(4, '拿取狐獴', '点第 1 张公共牌「狐獴」，查看田野和山脉组成的栖息地，再拿牌。', 'market-h26',
        [{ type: 'take_animal', card_id: 'h26' }]);
    }
    if (!meerkat.placed) {
      return step(5, '安置狐獴', '选择狐獴的落点，点绿色高亮的第 13 格山脉，得 2 分。', 'hand-h26',
        [{ type: 'place_animal', card_id: 'h26', cell: 12 }]);
    }
    return step(6, '结束回合', '点「结束回合」补齐圆片和动物牌，接着观察林溪的行动。', 'end-turn',
      [{ type: 'end_turn' }]);
  }

  function allowsAction(step, action) {
    if (!step || step.practice) return true;
    return step.actions.some(function (expected) {
      return Object.keys(expected).every(function (key) { return action[key] === expected[key]; });
    });
  }

  root.HarmoniesTutorial = {
    createTutorialState: createTutorialState,
    computeStep: computeStep,
    allowsAction: allowsAction,
  };
})(typeof window !== 'undefined' ? window : globalThis);
