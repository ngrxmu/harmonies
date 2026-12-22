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

  function computeStep(state, hasSavedMatch) {
    if (!state) return null;
    var p0 = state.players[0];

    // Step 6: Completed turn (round >= 2 or p0.turns >= 1)
    if (p0.turns >= 1) {
      return {
        index: 6,
        total: 6,
        title: '教程完成！你已掌握《自然和弦》全部核心规则',
        desc:
          hasSavedMatch === false
            ? '随时可点击顶栏「教程」重温或查看规则速查。点击「退出教程」返回大厅开始新局！'
            : '随时可点击顶栏「教程」重温或查看规则速查。点击「退出教程」立即回到你的正式对局！',
        spotlight: null,
        hintCells: [],
        done: true,
      };
    }

    // Step 1: Take a token group
    if (state.taken_group === null) {
      return {
        index: 1,
        total: 6,
        title: '第 1 步：从中央盘拿取一组三枚地形圆片',
        desc: '点击上方发光的第 1 组圆片盘（含绿树冠、蓝水域、黄田野），将三枚圆片拿到手边。',
        spotlight: 'group-0',
        hintCells: [],
      };
    }

    // Step 2: Stack green onto brown trunk at cell 11
    if (state.pending_tokens.indexOf('green') !== -1 && p0.board[11].length === 1 && p0.board[11][0] === 'brown') {
      return {
        index: 2,
        total: 6,
        title: '第 2 步：叠放圆片，种出一棵 2 层树木',
        desc: '选中「树冠（绿）」，点击棋盘中央棕色树干（格 12，橙金闪烁格）叠放成 2 层大树，立即获得 +3 分！',
        spotlight: 'cell-11',
        preferColor: 'green',
        hintCells: [11],
      };
    }

    // Step 3: Place remaining pending tokens
    if (state.pending_tokens.length > 0) {
      var hints = [];
      if (state.pending_tokens.indexOf('blue') !== -1 && p0.board[7].length === 0) hints.push(7);
      if (state.pending_tokens.indexOf('yellow') !== -1 && p0.board[8].length === 0) hints.push(8);
      return {
        index: 3,
        total: 6,
        title: '第 3 步：放完剩余 ' + state.pending_tokens.length + ' 枚圆片',
        desc: '把蓝色水域连成河流（如格 8），把黄色田野紧挨已有黄格拼成 2 格田野（如格 9 立刻 +5 分）！',
        spotlight: 'pending',
        hintCells: hints,
      };
    }

    // Step 4: Draft h26 animal card from public market
    var hasAnyCard = p0.cards.length > 0;
    if (!hasAnyCard && !state.took_card) {
      return {
        index: 4,
        total: 6,
        title: '第 4 步：拿取 1 张公共动物牌',
        desc: '点击上方第 1 张「#26 狐獴」放大查看栖息地（黄田野 + 灰山脉*），然后点击弹窗中的「拿取此动物牌」。',
        spotlight: 'market-h26',
        hintCells: [],
      };
    }

    // Step 5: Settle an animal cube onto matching habitat
    var placedAnyCube = false;
    for (var i = 0; i < p0.cards.length; i++) {
      if (p0.cards[i].placed > 0) {
        placedAnyCube = true;
        break;
      }
    }
    var hasPlaceable = false;
    var readyCardId = null;
    for (var j = 0; j < p0.cards.length; j++) {
      var cid = p0.cards[j].id;
      if (E.animalTargets(p0, cid).length > 0) {
        hasPlaceable = true;
        readyCardId = cid;
        break;
      }
    }

    if (!placedAnyCube && hasPlaceable) {
      return {
        index: 5,
        total: 6,
        title: '第 5 步：在匹配的栖息地上安置动物方块',
        desc: '你的棋盘已满足栖息地！点击手牌中绿色发光的卡片（或点「直接安置」），再点击绿色高亮格放上动物方块得分！',
        spotlight: 'hand-' + readyCardId,
        hintCells: E.animalTargets(p0, readyCardId),
      };
    }

    // Step 6 (ready to end turn)
    return {
      index: 6,
      total: 6,
      title: '第 6 步：结束回合，观察补牌与对手行动',
      desc: '点击「结束回合 ✓」按钮结算本回合；中央盘将自动补齐圆片与动物牌，随后 AI 对手林溪行动。',
      spotlight: 'end-turn',
      hintCells: [],
    };
  }

  root.HarmoniesTutorial = {
    createTutorialState: createTutorialState,
    computeStep: computeStep,
  };
})(typeof window !== 'undefined' ? window : globalThis);
