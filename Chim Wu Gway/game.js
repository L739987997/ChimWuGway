(() => {
  "use strict";

  const SUITS = [
    { name: "spades", symbol: "♠", color: "black" },
    { name: "hearts", symbol: "♥", color: "red" },
    { name: "diamonds", symbol: "♦", color: "red" },
    { name: "clubs", symbol: "♣", color: "black" }
  ];
  const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
  const MIN_INITIAL_HAND = 7;
  const DEAL_ANIMATION_MS = 1400;
  const DRAW_SETTLE_MS = 500;
  const CARD_REVEAL_MS = 2400;
  const TURN_PAUSE_MS = 1100;
  const AI_THINK_MIN_MS = 1300;
  const AI_THINK_RANGE_MS = 700;
  const RESULT_DELAY_MS = 1200;

  const elements = {
    startScreen: document.querySelector("#startScreen"),
    gameScreen: document.querySelector("#gameScreen"),
    startButton: document.querySelector("#startButton"),
    homeButton: document.querySelector("#homeButton"),
    restartButton: document.querySelector("#restartButton"),
    aiHand: document.querySelector("#aiHand"),
    playerHand: document.querySelector("#playerHand"),
    aiCardCount: document.querySelector("#aiCardCount"),
    playerCardCount: document.querySelector("#playerCardCount"),
    playerPairs: document.querySelector("#playerPairs"),
    aiPairs: document.querySelector("#aiPairs"),
    turnBadge: document.querySelector("#turnBadge"),
    statusMessage: document.querySelector("#statusMessage"),
    drawPreview: document.querySelector("#drawPreview"),
    hiddenCard: document.querySelector("#hiddenCard"),
    hiddenCardFace: document.querySelector("#hiddenCardFace"),
    discardPile: document.querySelector("#discardPile"),
    discardCount: document.querySelector("#discardCount"),
    rulesOverlay: document.querySelector("#rulesOverlay"),
    resultOverlay: document.querySelector("#resultOverlay"),
    resultIcon: document.querySelector("#resultIcon"),
    resultTitle: document.querySelector("#resultTitle"),
    resultText: document.querySelector("#resultText"),
    turtleReveal: document.querySelector("#turtleReveal"),
    playAgainButton: document.querySelector("#playAgainButton"),
    resultHomeButton: document.querySelector("#resultHomeButton")
  };

  const state = {
    playerHand: [],
    aiHand: [],
    removedCard: null,
    playerTurn: true,
    gameOver: false,
    inputLocked: true,
    aiTimer: null,
    previewTimer: null,
    playerPairCount: 0,
    aiPairCount: 0,
    gameStarted: false
  };

  function createDeck() {
    let id = 0;
    return SUITS.flatMap((suit) =>
      RANKS.map((rank) => ({ id: id++, rank, ...suit }))
    );
  }

  function shuffle(cards) {
    const result = [...cards];
    for (let i = result.length - 1; i > 0; i -= 1) {
      const randomIndex = Math.floor(Math.random() * (i + 1));
      [result[i], result[randomIndex]] = [result[randomIndex], result[i]];
    }
    return result;
  }

  function removePairs(hand) {
    const groups = new Map();
    hand.forEach((card) => {
      const group = groups.get(card.rank) || [];
      group.push(card);
      groups.set(card.rank, group);
    });

    const remaining = [];
    let pairCount = 0;
    groups.forEach((cards) => {
      pairCount += Math.floor(cards.length / 2);
      if (cards.length % 2 === 1) remaining.push(cards[0]);
    });
    return { hand: remaining, pairCount };
  }

  function createPlayableDeal() {
    while (true) {
      const deck = shuffle(createDeck());
      const removedCard = deck.pop();
      const playerCards = [];
      const aiCards = [];
      deck.forEach((card, index) => {
        (index % 2 === 0 ? playerCards : aiCards).push(card);
      });

      const playerResult = removePairs(playerCards);
      const aiResult = removePairs(aiCards);
      if (playerResult.hand.length >= MIN_INITIAL_HAND && aiResult.hand.length >= MIN_INITIAL_HAND) {
        return { removedCard, playerResult, aiResult };
      }
    }
  }

  function sortHand(hand) {
    return [...hand].sort((a, b) => {
      const rankDifference = RANKS.indexOf(a.rank) - RANKS.indexOf(b.rank);
      return rankDifference || SUITS.findIndex((suit) => suit.name === a.name) -
        SUITS.findIndex((suit) => suit.name === b.name);
    });
  }

  function clearTimers() {
    window.clearTimeout(state.aiTimer);
    window.clearTimeout(state.previewTimer);
    state.aiTimer = null;
    state.previewTimer = null;
  }

  function resetDrawPreview() {
    elements.drawPreview.className = "draw-preview";
    elements.drawPreview.textContent = "";
    elements.drawPreview.setAttribute("aria-hidden", "true");
  }

  function setStatus(message, badge) {
    elements.statusMessage.textContent = message;
    elements.turnBadge.textContent = badge;
  }

  function createCard(card, faceDown, index, animateDeal = false) {
    const cardElement = document.createElement(faceDown ? "button" : "div");
    cardElement.className = `card ${faceDown ? "card-back" : `card-face ${card.color}`}`;
    cardElement.dataset.index = String(index);
    if (animateDeal) {
      cardElement.classList.add("is-dealing");
      cardElement.style.setProperty("--deal-delay", `${Math.min(index * 42, 420)}ms`);
      cardElement.style.setProperty("--deal-rotation", `${index % 2 ? 7 : -7}deg`);
    }

    if (faceDown) {
      cardElement.type = "button";
      cardElement.setAttribute("aria-label", `抽取对手第 ${index + 1} 张牌`);
      cardElement.disabled = !state.playerTurn || state.inputLocked || state.gameOver;
    } else {
      cardElement.setAttribute("aria-label", `${card.rank}${card.symbol}`);
      cardElement.innerHTML = `
        <span class="card-corner">${card.rank}<small>${card.symbol}</small></span>
        <span class="card-center">${card.symbol}</span>
        <span class="card-corner bottom">${card.rank}<small>${card.symbol}</small></span>
      `;
    }
    return cardElement;
  }

  function renderHand(container, hand, faceDown, animateDeal = false) {
    container.replaceChildren();
    if (hand.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-hand";
      empty.textContent = state.gameOver ? "手牌已清空" : "没有手牌";
      container.append(empty);
      return;
    }

    const displayHand = faceDown ? hand : sortHand(hand);
    displayHand.forEach((card, index) => container.append(createCard(card, faceDown, index, animateDeal)));
  }

  function render(animateDeal = false) {
    renderHand(elements.aiHand, state.aiHand, true, animateDeal);
    renderHand(elements.playerHand, state.playerHand, false, animateDeal);
    elements.aiCardCount.textContent = String(state.aiHand.length);
    elements.playerCardCount.textContent = String(state.playerHand.length);
    elements.playerPairs.textContent = String(state.playerPairCount);
    elements.aiPairs.textContent = String(state.aiPairCount);
    const discardedCards = (state.playerPairCount + state.aiPairCount) * 2;
    elements.discardCount.textContent = String(discardedCards);
    elements.discardPile.classList.toggle("has-cards", discardedCards > 0);

    const canDraw = state.playerTurn && !state.inputLocked && !state.gameOver;
    elements.aiHand.classList.toggle("can-draw", canDraw);
    elements.aiHand.classList.toggle("is-disabled", !canDraw);
    elements.playerHand.classList.toggle("is-disabled", !state.playerTurn && !state.gameOver);
  }

  function createPreviewCard(card) {
    const previewCard = document.createElement("div");
    previewCard.className = `preview-card ${card.color}`;
    previewCard.textContent = `${card.rank}${card.symbol}`;
    return previewCard;
  }

  function showDrawPreview(drawnCard, pairedCard = null) {
    window.clearTimeout(state.previewTimer);
    elements.drawPreview.replaceChildren(createPreviewCard(drawnCard));
    elements.drawPreview.className = `draw-preview ${pairedCard ? "is-pairing" : "is-showing"}`;
    if (pairedCard) elements.drawPreview.append(createPreviewCard(pairedCard));
    elements.drawPreview.setAttribute("aria-hidden", "false");
    state.previewTimer = window.setTimeout(() => {
      elements.drawPreview.className = "draw-preview";
      elements.drawPreview.replaceChildren();
      elements.drawPreview.setAttribute("aria-hidden", "true");
    }, CARD_REVEAL_MS);
  }

  function bumpDiscardPile() {
    elements.discardPile.classList.remove("has-cards");
    void elements.discardPile.offsetWidth;
    elements.discardPile.classList.add("has-cards");
  }

  function addOrPair(hand, drawnCard) {
    const pairIndex = hand.findIndex((card) => card.rank === drawnCard.rank);
    if (pairIndex === -1) {
      hand.push(drawnCard);
      return null;
    }
    return hand.splice(pairIndex, 1)[0];
  }

  function checkGameOver() {
    if (state.playerHand.length > 0 && state.aiHand.length > 0) return false;

    state.gameOver = true;
    state.inputLocked = true;
    clearTimers();
    render();

    const playerWon = state.playerHand.length === 0;
    const turtleCard = playerWon ? state.aiHand[0] : state.playerHand[0];
    setStatus(playerWon ? "你成功清空了手牌！" : "AI 先清空了手牌。", "游戏结束");
    state.aiTimer = window.setTimeout(() => showResult(playerWon, turtleCard), RESULT_DELAY_MS);
    return true;
  }

  function showResult(playerWon, turtleCard) {
    elements.hiddenCardFace.textContent = `${state.removedCard.rank}${state.removedCard.symbol}`;
    elements.hiddenCardFace.className = `hidden-card-face ${state.removedCard.color}`;
    elements.hiddenCard.classList.add("is-revealed");
    elements.resultIcon.textContent = playerWon ? "🏆" : "🐢";
    elements.resultTitle.textContent = playerWon ? "你赢了！" : "这局你输了";
    elements.resultText.textContent = playerWon
      ? "AI 留下了无法配对的王八牌。"
      : "王八牌留在了你的手中，下局再避开它。";
    elements.turtleReveal.replaceChildren();

    if (turtleCard) {
      const comparison = document.createElement("div");
      comparison.className = "turtle-comparison";
      const turtleGroup = document.createElement("div");
      const turtleLabel = document.createElement("p");
      turtleLabel.textContent = "输家留下";
      const card = document.createElement("div");
      card.className = `turtle-card ${turtleCard.color}`;
      card.textContent = `${turtleCard.rank}${turtleCard.symbol}`;
      turtleGroup.append(turtleLabel, card);
      const matchMark = document.createElement("span");
      matchMark.className = "match-mark";
      matchMark.textContent = "=";
      const hiddenGroup = document.createElement("div");
      const hiddenLabel = document.createElement("p");
      hiddenLabel.textContent = "左侧底牌";
      const hiddenCard = document.createElement("div");
      hiddenCard.className = `turtle-card ${state.removedCard.color}`;
      hiddenCard.textContent = `${state.removedCard.rank}${state.removedCard.symbol}`;
      hiddenGroup.append(hiddenLabel, hiddenCard);
      comparison.append(turtleGroup, matchMark, hiddenGroup);
      const note = document.createElement("p");
      note.className = "turtle-note";
      note.textContent = `两张牌点数同为 ${turtleCard.rank}，验证本轮乌龟身份。`;
      elements.turtleReveal.append(comparison, note);
    }
    elements.resultOverlay.classList.remove("is-hidden");
    elements.playAgainButton.focus();
  }

  function playerDraw(index) {
    if (!state.playerTurn || state.inputLocked || state.gameOver || state.aiHand.length === 0) return;

    const safeIndex = Number.isInteger(index) && index >= 0 && index < state.aiHand.length
      ? index
      : Math.floor(Math.random() * state.aiHand.length);
    state.inputLocked = true;
    const [drawnCard] = state.aiHand.splice(safeIndex, 1);
    const pairedCard = addOrPair(state.playerHand, drawnCard);
    setStatus("正在把抽到的牌放到桌面...", "抽牌中");

    state.aiTimer = window.setTimeout(() => {
      showDrawPreview(drawnCard, pairedCard);
      if (pairedCard) {
        state.playerPairCount += 1;
        bumpDiscardPile();
        setStatus(`配对成功：${drawnCard.rank}${drawnCard.symbol} 与 ${pairedCard.rank}${pairedCard.symbol} 已丢弃`, "配对成功");
      } else {
        setStatus(`你抽到了 ${drawnCard.rank}${drawnCard.symbol}，已加入手牌`, "抽牌完成");
      }
      render();

      state.aiTimer = window.setTimeout(() => {
        if (checkGameOver()) return;
        state.playerTurn = false;
        setStatus("AI 正在观察你的手牌...", "AI 思考中");
        render();
        state.aiTimer = window.setTimeout(
          aiDraw,
          AI_THINK_MIN_MS + Math.random() * AI_THINK_RANGE_MS
        );
      }, CARD_REVEAL_MS + TURN_PAUSE_MS);
    }, DRAW_SETTLE_MS);
  }

  function aiDraw() {
    if (state.playerTurn || state.gameOver || state.playerHand.length === 0) return;

    const index = Math.floor(Math.random() * state.playerHand.length);
    const [drawnCard] = state.playerHand.splice(index, 1);
    const pairedCard = addOrPair(state.aiHand, drawnCard);
    setStatus("AI 把抽到的牌放到桌面...", "AI 抽牌中");

    state.aiTimer = window.setTimeout(() => {
      showDrawPreview(drawnCard, pairedCard);
      if (pairedCard) {
        state.aiPairCount += 1;
        bumpDiscardPile();
        setStatus(`AI 抽到 ${drawnCard.rank}${drawnCard.symbol} 并完成配对`, "AI 配对成功");
      } else {
        setStatus("AI 查看后留下了这张牌，没有完成配对", "AI 抽牌完成");
      }
      render();

      state.aiTimer = window.setTimeout(() => {
        if (checkGameOver()) return;
        state.playerTurn = true;
        state.inputLocked = false;
        setStatus("轮到你了，慢慢选一张牌", "你的回合");
        render();
      }, CARD_REVEAL_MS + TURN_PAUSE_MS);
    }, DRAW_SETTLE_MS);
  }

  function startGame() {
    clearTimers();
    resetDrawPreview();
    elements.resultOverlay.classList.add("is-hidden");
    elements.startScreen.classList.add("is-hidden");
    elements.gameScreen.classList.remove("is-hidden");
    state.gameStarted = true;
    state.gameOver = false;
    state.inputLocked = true;
    state.playerPairCount = 0;
    state.aiPairCount = 0;

    const { removedCard, playerResult, aiResult } = createPlayableDeal();
    state.removedCard = removedCard;
    state.playerHand = playerResult.hand;
    state.aiHand = aiResult.hand;
    state.playerPairCount = playerResult.pairCount;
    state.aiPairCount = aiResult.pairCount;
    state.playerTurn = Math.random() < 0.5;
    elements.hiddenCard.classList.remove("is-revealed", "is-dealt");
    elements.hiddenCardFace.className = "hidden-card-face";
    elements.hiddenCardFace.textContent = "";
    void elements.hiddenCard.offsetWidth;
    elements.hiddenCard.classList.add("is-dealt");
    setStatus("底牌已藏好，正在发牌并自动配对...", "准备阶段");
    render(true);

    if (checkGameOver()) return;
    state.aiTimer = window.setTimeout(() => {
      if (state.playerTurn) {
        state.inputLocked = false;
        setStatus("点击 AI 的任意一张牌背", "你的回合");
        render();
      } else {
        setStatus("AI 获得先手，正在选择...", "AI 回合");
        state.aiTimer = window.setTimeout(
          aiDraw,
          AI_THINK_MIN_MS + Math.random() * AI_THINK_RANGE_MS
        );
      }
    }, DEAL_ANIMATION_MS);
  }

  function goHome() {
    clearTimers();
    resetDrawPreview();
    state.gameStarted = false;
    state.gameOver = true;
    state.inputLocked = true;
    elements.resultOverlay.classList.add("is-hidden");
    elements.rulesOverlay.classList.add("is-hidden");
    elements.gameScreen.classList.add("is-hidden");
    elements.startScreen.classList.remove("is-hidden");
    elements.startButton.focus();
  }

  function openRules() {
    elements.rulesOverlay.classList.remove("is-hidden");
    elements.rulesOverlay.querySelector("[data-close-rules]").focus();
  }

  function closeRules() {
    elements.rulesOverlay.classList.add("is-hidden");
  }

  elements.startButton.addEventListener("click", startGame);
  elements.restartButton.addEventListener("click", startGame);
  elements.playAgainButton.addEventListener("click", startGame);
  elements.homeButton.addEventListener("click", goHome);
  elements.resultHomeButton.addEventListener("click", goHome);

  elements.aiHand.addEventListener("click", (event) => {
    const selectedCard = event.target.closest(".card-back");
    if (selectedCard) playerDraw(Number(selectedCard.dataset.index));
  });

  document.querySelectorAll("[data-open-rules]").forEach((button) => {
    button.addEventListener("click", openRules);
  });
  document.querySelectorAll("[data-close-rules]").forEach((button) => {
    button.addEventListener("click", closeRules);
  });

  elements.rulesOverlay.addEventListener("click", (event) => {
    if (event.target === elements.rulesOverlay) closeRules();
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !elements.rulesOverlay.classList.contains("is-hidden")) {
      closeRules();
      return;
    }
    if (!elements.rulesOverlay.classList.contains("is-hidden")) return;
    if (!state.gameStarted || !elements.resultOverlay.classList.contains("is-hidden")) return;
    if (event.key.toLowerCase() === "r" && !event.ctrlKey && !event.metaKey) startGame();
    if (event.code === "Space" && state.playerTurn && !state.inputLocked) {
      event.preventDefault();
      playerDraw();
    }
  });
})();
