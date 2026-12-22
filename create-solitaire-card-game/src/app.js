(function () {
  const Logic = globalThis.SolitaireLogic;
  const Host = globalThis.SolitairePortHost;

  /** @type {import('./solitaire').GameState} */
  let gameState = Logic.createInitialState();
  /** @type {{ source: string, col?: number, index?: number } | null} */
  let selection = null;

  const suitSymbol = {
    hearts: '♥',
    diamonds: '♦',
    clubs: '♣',
    spades: '♠',
  };

  const els = {
    moves: null,
    newGame: null,
    stock: null,
    waste: null,
    foundations: [],
    tableau: [],
    winBanner: null,
  };

  function suitClass(suit) {
    return Logic.isRedSuit(suit) ? 'red' : 'black';
  }

  function renderCardEl(card, opts = {}) {
    const div = document.createElement('div');
    div.className = 'card';
    div.draggable = !!card.faceUp && !opts.ghost;
    div.dataset.suit = card.suit;
    div.dataset.rank = card.rank;
    if (!card.faceUp) {
      div.classList.add('face-down');
      div.draggable = false;
    } else {
      div.classList.add(suitClass(card.suit));
      const rank = document.createElement('span');
      rank.className = 'rank';
      rank.textContent = card.rank;
      const suit = document.createElement('span');
      suit.className = 'suit';
      suit.textContent = suitSymbol[card.suit] || '';
      div.append(rank, suit);
    }
    if (opts.selected) div.classList.add('selected');
    return div;
  }

  function clearEl(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function renderStockWaste() {
    clearEl(els.stock);
    clearEl(els.waste);
    if (gameState.stock.length) {
      const back = document.createElement('div');
      back.className = 'card face-down';
      back.setAttribute('role', 'button');
      back.setAttribute('tabindex', '0');
      back.setAttribute('aria-label', 'Draw from stock');
      els.stock.appendChild(back);
    } else if (gameState.waste.length) {
      els.stock.classList.add('empty');
      els.stock.setAttribute('role', 'button');
      els.stock.setAttribute('aria-label', 'Recycle waste to stock');
    } else {
      els.stock.classList.add('empty');
    }

    const wasteTop = Logic.topCard(gameState.waste);
    if (wasteTop) {
      const cardEl = renderCardEl(wasteTop, {
        selected: selection?.source === 'waste',
      });
      bindCardActions(cardEl, 'waste', 0, gameState.waste.length - 1);
      els.waste.appendChild(cardEl);
    } else {
      els.waste.classList.add('empty');
    }
  }

  function renderFoundations() {
    Logic.SUITS.forEach((suit, i) => {
      const slot = els.foundations[i];
      clearEl(slot);
      slot.classList.remove('empty');
      const pile = gameState.foundations[i];
      const top = Logic.topCard(pile);
      if (top) {
        slot.appendChild(renderCardEl(top));
      } else {
        slot.classList.add('empty');
        slot.dataset.suit = suit;
      }
      slot.onclick = () => tryFoundationDrop(i);
    });
  }

  function renderTableau() {
    const stackOffset = 22;
    gameState.tableau.forEach((col, colIndex) => {
      const columnEl = els.tableau[colIndex];
      clearEl(columnEl);
      col.forEach((card, cardIndex) => {
        const cardEl = renderCardEl(card, {
          selected:
            selection?.source === 'tableau' &&
            selection.col === colIndex &&
            selection.index === cardIndex,
        });
        cardEl.classList.add('stacked');
        cardEl.style.top = `${cardIndex * stackOffset}px`;
        columnEl.style.minHeight = `${100 + cardIndex * stackOffset}px`;
        bindCardActions(cardEl, 'tableau', colIndex, cardIndex);
        columnEl.appendChild(cardEl);
      });
      columnEl.onclick = (e) => {
        if (e.target === columnEl && selection) {
          tryTableauDrop(colIndex);
        }
      };
    });
  }

  function bindCardActions(el, source, col, index) {
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      onCardClick(source, col, index);
    });
    el.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      tryAutoFoundation(source, col, index);
    });
    el.addEventListener('dragstart', (e) => onDragStart(e, source, col, index));
    el.addEventListener('dragend', onDragEnd);
  }

  function onCardClick(source, col, index) {
    if (selection) {
      if (source === 'tableau' && selection.source === 'tableau') {
        if (selection.col === col) {
          clearSelection();
          return;
        }
        if (tryTableauDrop(col)) return;
      }
      if (source === 'waste' && selection.source === 'waste') {
        clearSelection();
        return;
      }
      if (source === 'tableau' && tryTableauDrop(col)) return;
      if (source === 'waste') {
        select('waste', col, index);
        return;
      }
    }
    if (source === 'waste') {
      select('waste', 0, index);
      return;
    }
    const colCards = gameState.tableau[col];
    const card = colCards[index];
    if (!card?.faceUp) return;
    select('tableau', col, index);
  }

  function select(source, col, index) {
    selection = { source, col, index };
    renderAll();
  }

  function clearSelection() {
    selection = null;
    renderAll();
  }

  function tryTableauDrop(toCol) {
    if (!selection) return false;
    let next = null;
    if (selection.source === 'waste') {
      next = Logic.applyMove(gameState, { kind: 'waste_to_tableau', toCol });
    } else if (selection.source === 'tableau' && selection.col !== undefined && selection.index !== undefined) {
      next = Logic.applyMove(gameState, {
        kind: 'tableau_to_tableau',
        fromCol: selection.col,
        fromIndex: selection.index,
        toCol,
      });
    }
    if (next) {
      gameState = next;
      clearSelection();
      return true;
    }
    return false;
  }

  function tryFoundationDrop(foundationIndex) {
    if (!selection) return;
    let next = null;
    if (selection.source === 'waste') {
      const card = Logic.topCard(gameState.waste);
      if (card && Logic.foundationIndexForSuit(card.suit) === foundationIndex) {
        next = Logic.applyMove(gameState, { kind: 'waste_to_foundation' });
      }
    } else if (selection.source === 'tableau' && selection.col !== undefined) {
      next = Logic.applyMove(gameState, {
        kind: 'tableau_to_foundation',
        fromCol: selection.col,
      });
    }
    if (next) {
      gameState = next;
      clearSelection();
    }
  }

  function tryAutoFoundation(source, col, index) {
    if (source === 'waste') {
      const next = Logic.applyMove(gameState, { kind: 'waste_to_foundation' });
      if (next) gameState = next;
    } else if (source === 'tableau') {
      const colCards = gameState.tableau[col];
      if (index !== colCards.length - 1) return;
      const next = Logic.applyMove(gameState, { kind: 'tableau_to_foundation', fromCol: col });
      if (next) gameState = next;
    }
    clearSelection();
  }

  let dragPayload = null;

  function onDragStart(e, source, col, index) {
    if (source === 'tableau') {
      const segment = gameState.tableau[col].slice(index);
      if (!Logic.validTableauRun(segment)) {
        e.preventDefault();
        return;
      }
    }
    dragPayload = { source, col, index };
    e.dataTransfer?.setData('text/plain', JSON.stringify(dragPayload));
    e.dataTransfer.effectAllowed = 'move';
  }

  function onDragEnd() {
    dragPayload = null;
  }

  function setupDropZone(el, onDrop) {
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    });
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      let payload = dragPayload;
      if (!payload && e.dataTransfer) {
        try {
          payload = JSON.parse(e.dataTransfer.getData('text/plain'));
        } catch {
          payload = null;
        }
      }
      if (!payload) return;
      selection = payload;
      onDrop();
      dragPayload = null;
    });
  }

  function renderAll() {
    els.moves.textContent = String(gameState.moves);
    els.stock.classList.remove('empty');
    els.waste.classList.remove('empty');
    renderStockWaste();
    renderFoundations();
    renderTableau();
    const won = Logic.isWon(gameState);
    els.winBanner.hidden = !won;
  }

  function newGame() {
    gameState = Logic.createInitialState();
    selection = null;
    renderAll();
  }

  function onStockClick() {
    const next = Logic.drawFromStock(gameState);
    if (next) {
      gameState = next;
      clearSelection();
    }
  }

  function initDom() {
    els.moves = document.getElementById('move-count');
    els.newGame = document.getElementById('btn-new-game');
    els.stock = document.getElementById('pile-stock');
    els.waste = document.getElementById('pile-waste');
    els.winBanner = document.getElementById('win-banner');
    for (let i = 0; i < 4; i++) {
      els.foundations.push(document.getElementById(`pile-foundation-${i}`));
    }
    for (let i = 0; i < 7; i++) {
      els.tableau.push(document.getElementById(`tableau-${i}`));
    }

    els.newGame.addEventListener('click', newGame);
    els.stock.addEventListener('click', onStockClick);
    els.stock.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStockClick();
      }
    });

    setupDropZone(els.waste, () => {});
    for (let i = 0; i < 7; i++) {
      const colIndex = i;
      setupDropZone(els.tableau[i], () => {
        tryTableauDrop(colIndex);
      });
    }
    for (let i = 0; i < 4; i++) {
      const fi = i;
      setupDropZone(els.foundations[i], () => tryFoundationDrop(fi));
    }
  }

  function boot() {
    initDom();
    Host.init();
    Host.subscribe((hostState) => {
      if (hostState.theme?.mode) {
        document.documentElement.dataset.theme = hostState.theme.mode;
      }
      Host.applyThemeCss();
    });
    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();