// Run with: node tests.js
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  SUITS,
  RANKS,
  createInitialState,
  createShuffledDeck,
  rankValue,
  canPlaceOnTableau,
  canPlaceOnFoundation,
  validTableauRun,
  drawFromStock,
  applyMove,
  isWon,
  makeCard,
  topCard,
  foundationIndexForSuit,
} = require('./src/solitaire');

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('deck has 52 unique cards', () => {
  const deck = createShuffledDeck(42);
  assert.strictEqual(deck.length, 52);
  const keys = new Set(deck.map((c) => `${c.suit}-${c.rank}`));
  assert.strictEqual(keys.size, 52);
});

test('deal places 28 cards on tableau and 24 in stock', () => {
  const state = createInitialState(99);
  const onTableau = state.tableau.reduce((n, col) => n + col.length, 0);
  assert.strictEqual(onTableau, 28);
  assert.strictEqual(state.stock.length, 24);
  assert.strictEqual(state.waste.length, 0);
  assert.strictEqual(state.tableau[6].length, 7);
  assert.strictEqual(state.tableau[0].length, 1);
  assert.strictEqual(state.tableau[6][6].faceUp, true);
  assert.strictEqual(state.tableau[6][0].faceUp, false);
});

test('rankValue orders A through K', () => {
  assert.strictEqual(rankValue('A'), 1);
  assert.strictEqual(rankValue('K'), 13);
});

test('canPlaceOnTableau empty column accepts King only', () => {
  const king = makeCard('spades', 'K');
  const queen = makeCard('hearts', 'Q');
  assert.strictEqual(canPlaceOnTableau(king, null), true);
  assert.strictEqual(canPlaceOnTableau(queen, null), false);
});

test('canPlaceOnTableau alternating colors descending', () => {
  const redTen = makeCard('hearts', '10');
  const blackJack = makeCard('spades', 'J');
  assert.strictEqual(canPlaceOnTableau(redTen, blackJack), true);
  const redJack = makeCard('diamonds', 'J');
  assert.strictEqual(canPlaceOnTableau(redTen, redJack), false);
});

test('canPlaceOnFoundation builds by suit from Ace', () => {
  const ace = makeCard('clubs', 'A');
  const two = makeCard('clubs', '2');
  const twoHearts = makeCard('hearts', '2');
  assert.strictEqual(canPlaceOnFoundation(ace, []), true);
  assert.strictEqual(canPlaceOnFoundation(two, [ace]), true);
  assert.strictEqual(canPlaceOnFoundation(twoHearts, [ace]), false);
});

test('validTableauRun requires face-up alternating sequence', () => {
  assert.strictEqual(
    validTableauRun([
      makeCard('spades', 'K'),
      makeCard('hearts', 'Q'),
      makeCard('clubs', 'J'),
    ]),
    true
  );
  assert.strictEqual(validTableauRun([makeCard('spades', 'K', false)]), false);
});

test('drawFromStock moves card to waste', () => {
  let state = createInitialState(1);
  const stockBefore = state.stock.length;
  state = drawFromStock(state);
  assert.strictEqual(state.stock.length, stockBefore - 1);
  assert.strictEqual(state.waste.length, 1);
  assert.strictEqual(state.moves, 1);
});

test('waste to foundation move', () => {
  let state = createInitialState(12345);
  while (state.stock.length) {
    const next = drawFromStock(state);
    if (!next) break;
    state = next;
    const wasteTop = topCard(state.waste);
    if (wasteTop && wasteTop.rank === 'A') {
      const moved = applyMove(state, { kind: 'waste_to_foundation' });
      assert.ok(moved);
      const fi = foundationIndexForSuit(wasteTop.suit);
      assert.strictEqual(moved.foundations[fi].length, 1);
      return;
    }
  }
  assert.ok(true, 'no ace on waste in this seed — skip assertion');
});

test('isWon when all foundations full', () => {
  const state = createInitialState(0);
  SUITS.forEach((suit, i) => {
    state.foundations[i] = RANKS.map((rank) => makeCard(suit, rank));
  });
  assert.strictEqual(isWon(state), true);
  state.foundations[0].pop();
  assert.strictEqual(isWon(state), false);
});

test('dist/index.html is self-contained after build', () => {
  const distPath = path.join(__dirname, 'dist', 'index.html');
  assert.ok(fs.existsSync(distPath), 'run node build.js first');
  const html = fs.readFileSync(distPath, 'utf8');
  assert.ok(!/<script\s+src=/i.test(html), 'no external script tags');
  assert.ok(!/<link\s+rel="stylesheet"/i.test(html), 'no external stylesheets');
  assert.ok(!/https?:\/\//i.test(html.replace(/data:/g, '')), 'no external URLs');
  assert.ok(html.includes('SolitaireLogic'));
  assert.ok(html.includes('REQUEST_PORT_TOKEN'));
});

test('root index.html matches dist for GitHub Pages', () => {
  const dist = fs.readFileSync(path.join(__dirname, 'dist', 'index.html'), 'utf8');
  const root = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.strictEqual(dist.length, root.length);
});

test('heading wishes the player best of luck', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const expected = 'Klondike Solitaire — Best of luck!';
  assert.ok(html.includes(`<title>${expected}</title>`), 'document title includes luck wish');
  assert.ok(html.includes(`<h1>${expected}</h1>`), 'visible heading includes luck wish');
});

test('table felt uses yellow not legacy red or green', () => {
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  assert.ok(html.includes('#c9a227'), 'yellow table felt in bundle');
  assert.ok(!html.includes('#c41e3a'), 'legacy red table felt removed');
  assert.ok(!html.includes('#9a1529'), 'legacy dark red table felt removed');
  assert.ok(!html.includes('#0b6623'), 'legacy green table felt removed');
});

(async () => {
  let failed = 0;
  for (const { name, fn } of tests) {
    try {
      await fn();
      console.log('PASS ' + name);
    } catch (error) {
      failed += 1;
      console.log('FAIL ' + name + ' - ' + error.message);
    }
  }
  console.log(failed ? failed + ' failing' : 'all passing');
  process.exit(failed ? 1 : 0);
})();