/**
 * Klondike solitaire (draw 1) — pure logic, no DOM.
 * @module SolitaireLogic
 */

const SUITS = ['hearts', 'diamonds', 'clubs', 'spades'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

/** @typedef {{ suit: string, rank: string, faceUp: boolean }} Card */

/**
 * @param {string} suit
 * @param {string} rank
 * @param {boolean} [faceUp]
 * @returns {Card}
 */
function makeCard(suit, rank, faceUp = true) {
  return { suit, rank, faceUp };
}

function rankValue(rank) {
  const i = RANKS.indexOf(rank);
  return i < 0 ? 0 : i + 1;
}

function isRedSuit(suit) {
  return suit === 'hearts' || suit === 'diamonds';
}

function colorsAlternate(a, b) {
  return isRedSuit(a.suit) !== isRedSuit(b.suit);
}

/**
 * @param {number} [seed] Optional seed for deterministic shuffle (tests).
 */
function createShuffledDeck(seed) {
  /** @type {Card[]} */
  const deck = [];
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      deck.push(makeCard(suit, rank, false));
    }
  }
  if (seed === undefined) {
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }
  let s = seed >>> 0;
  for (let i = deck.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** @typedef {{ tableau: Card[][], foundations: Card[][], stock: Card[], waste: Card[], moves: number }} GameState */

/**
 * @returns {GameState}
 */
function createInitialState(seed) {
  const deck = createShuffledDeck(seed);
  /** @type {Card[][]} */
  const tableau = [[], [], [], [], [], [], []];
  let idx = 0;
  for (let col = 0; col < 7; col++) {
    for (let row = 0; row <= col; row++) {
      const card = deck[idx++];
      card.faceUp = row === col;
      tableau[col].push(card);
    }
  }
  const stock = deck.slice(idx);
  return {
    tableau,
    foundations: [[], [], [], []],
    stock,
    waste: [],
    moves: 0,
  };
}

function cloneState(state) {
  return {
    tableau: state.tableau.map((col) => col.map((c) => ({ ...c }))),
    foundations: state.foundations.map((p) => p.map((c) => ({ ...c }))),
    stock: state.stock.map((c) => ({ ...c })),
    waste: state.waste.map((c) => ({ ...c })),
    moves: state.moves,
  };
}

function topCard(pile) {
  return pile.length ? pile[pile.length - 1] : null;
}

function canPlaceOnTableau(card, targetTop) {
  if (!targetTop) {
    return card.rank === 'K';
  }
  if (!targetTop.faceUp) return false;
  return (
    colorsAlternate(card, targetTop) && rankValue(card.rank) === rankValue(targetTop.rank) - 1
  );
}

function foundationIndexForSuit(suit) {
  return SUITS.indexOf(suit);
}

function canPlaceOnFoundation(card, foundationPile) {
  const top = topCard(foundationPile);
  if (!top) return card.rank === 'A';
  return (
    card.suit === top.suit && rankValue(card.rank) === rankValue(top.rank) + 1
  );
}

function validTableauRun(cards) {
  if (!cards.length) return false;
  for (let i = 0; i < cards.length; i++) {
    if (!cards[i].faceUp) return false;
    if (i === 0) continue;
    const prev = cards[i - 1];
    const cur = cards[i];
    if (!colorsAlternate(prev, cur) || rankValue(prev.rank) !== rankValue(cur.rank) + 1) {
      return false;
    }
  }
  return true;
}

/**
 * Draw one card from stock to waste, or recycle waste to stock.
 * @param {GameState} state
 */
function drawFromStock(state) {
  const next = cloneState(state);
  if (next.stock.length > 0) {
    const card = next.stock.pop();
    if (card) {
      card.faceUp = true;
      next.waste.push(card);
      next.moves += 1;
    }
    return next;
  }
  if (next.waste.length > 0) {
    while (next.waste.length) {
      const c = next.waste.pop();
      if (c) {
        c.faceUp = false;
        next.stock.unshift(c);
      }
    }
    next.moves += 1;
    return next;
  }
  return null;
}

/**
 * @param {GameState} state
 * @param {{ kind: string, fromCol?: number, fromIndex?: number, toCol?: number, toFoundation?: number }} move
 */
function applyMove(state, move) {
  const next = cloneState(state);
  if (move.kind === 'waste_to_tableau') {
    const card = topCard(next.waste);
    if (!card) return null;
    const col = next.tableau[move.toCol];
    if (!col || !canPlaceOnTableau(card, topCard(col))) return null;
    next.waste.pop();
    col.push(card);
    next.moves += 1;
    return next;
  }
  if (move.kind === 'waste_to_foundation') {
    const card = topCard(next.waste);
    if (!card) return null;
    const fi = foundationIndexForSuit(card.suit);
    const pile = next.foundations[fi];
    if (!canPlaceOnFoundation(card, pile)) return null;
    next.waste.pop();
    pile.push(card);
    next.moves += 1;
    return next;
  }
  if (move.kind === 'tableau_to_tableau') {
    const fromCol = next.tableau[move.fromCol];
    if (!fromCol) return null;
    const fromIdx = move.fromIndex;
    if (fromIdx < 0 || fromIdx >= fromCol.length) return null;
    const segment = fromCol.slice(fromIdx);
    if (!validTableauRun(segment)) return null;
    const moving = segment[0];
    const toCol = next.tableau[move.toCol];
    if (!toCol || move.fromCol === move.toCol) return null;
    if (!canPlaceOnTableau(moving, topCard(toCol))) return null;
    fromCol.splice(fromIdx);
    flipTopTableau(next, move.fromCol);
    toCol.push(...segment);
    next.moves += 1;
    return next;
  }
  if (move.kind === 'tableau_to_foundation') {
    const fromCol = next.tableau[move.fromCol];
    if (!fromCol || !fromCol.length) return null;
    const card = fromCol[fromCol.length - 1];
    if (!card.faceUp) return null;
    const fi = foundationIndexForSuit(card.suit);
    const pile = next.foundations[fi];
    if (!canPlaceOnFoundation(card, pile)) return null;
    fromCol.pop();
    flipTopTableau(next, move.fromCol);
    pile.push(card);
    next.moves += 1;
    return next;
  }
  return null;
}

function flipTopTableau(state, colIndex) {
  const col = state.tableau[colIndex];
  if (col.length && !col[col.length - 1].faceUp) {
    col[col.length - 1].faceUp = true;
  }
}

function isWon(state) {
  let count = 0;
  for (const pile of state.foundations) {
    count += pile.length;
  }
  return count === 52;
}

function cardLabel(card) {
  return `${card.rank}${card.suit[0].toUpperCase()}`;
}

const api = {
  SUITS,
  RANKS,
  makeCard,
  rankValue,
  isRedSuit,
  createShuffledDeck,
  createInitialState,
  cloneState,
  topCard,
  canPlaceOnTableau,
  canPlaceOnFoundation,
  validTableauRun,
  drawFromStock,
  applyMove,
  isWon,
  cardLabel,
  foundationIndexForSuit,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
} else {
  globalThis.SolitaireLogic = api;
}