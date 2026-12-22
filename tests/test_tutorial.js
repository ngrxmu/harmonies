'use strict';

const assert = require('node:assert/strict');
const E = global.HarmoniesEngine = require('../public/engine.js');
require('../public/tutorial.js');
const T = global.HarmoniesTutorial;

for (const yellowFirst of [false, true]) {
  let state = T.createTutorialState();
  function take(action, expectedStep) {
    const step = T.computeStep(state);
    assert.equal(step.index, expectedStep);
    if (expectedStep < 6) assert.equal(T.allowsAction(step, { type: 'end_turn' }), false);
    assert.equal(T.allowsAction(step, action), true);
    state = E.applyAction(state, 0, action).state;
    E.validateState(state);
  }

  assert.equal(T.allowsAction(T.computeStep(state), { type: 'take_tokens', group: 2 }), false);
  assert.equal(T.allowsAction(T.computeStep(state), { type: 'take_animal', card_id: 'h26' }), false);
  take({ type: 'take_tokens', group: 0 }, 1);
  assert.equal(T.allowsAction(T.computeStep(state), { type: 'place_token', color: 'green', cell: 1 }), false);
  take({ type: 'place_token', color: 'green', cell: 11 }, 2);
  const blue = { type: 'place_token', color: 'blue', cell: 7 };
  const yellow = { type: 'place_token', color: 'yellow', cell: 8 };
  take(yellowFirst ? yellow : blue, 3);
  assert.deepEqual(T.computeStep(state).actions, [yellowFirst ? blue : yellow]);
  take(yellowFirst ? blue : yellow, 3);
  const skipped = E.applyAction(state, 0, { type: 'end_turn' }).state;
  assert.equal(T.computeStep(skipped).done, false);
  assert.equal(T.allowsAction(T.computeStep(state), { type: 'take_animal', card_id: state.market[1] }), false);
  take({ type: 'take_animal', card_id: 'h26' }, 4);
  assert.equal(E.animalScoreDelta(state.players[0], 'h26', 12, 'A'), 2);
  assert.equal(state.players[0].cards[0].placed, 0);
  take({ type: 'place_animal', card_id: 'h26', cell: 12 }, 5);
  assert.equal(state.players[0].score, 12);
  assert.equal(E.isLastTurn(state), false);
  assert.equal(E.isLastTurn({ ...state, bag_count: 2 }), true);
  assert.equal(E.isLastTurn({ ...state, bag_count: 3 }), false);
  assert.equal(E.isLastTurn({ ...state, final_round: 1 }), true);
  take({ type: 'end_turn' }, 6);
  assert.equal(T.computeStep(state).done, true);
  assert.equal(T.allowsAction(T.computeStep(state), { type: 'take_tokens', group: 2 }), true);
}
// In solo play every group is discarded. The whole tray must be refilled.
const solo = E.newGame(1, 202601, { board_side: 'A' });
assert.equal(E.isLastTurn({ ...solo, bag_count: 8 }), true);
assert.equal(E.isLastTurn({ ...solo, bag_count: 9 }), false);
const endgame = T.createTutorialState();
endgame.players[0].board = E.CELLS.map((_, i) => i < 2 ? [] : ['blue']);
assert.equal(E.isLastTurn(endgame), true);
endgame.players[0].board[2] = [];
assert.equal(E.isLastTurn(endgame), false);

console.log('Tutorial, placement score preview and final turn checks passed.');
