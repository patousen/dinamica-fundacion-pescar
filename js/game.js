/**
 * Escala Argentina - motor del juego.
 * Vanilla JS, sin dependencias. Todo el estado es determinista y persiste en localStorage.
 */
(function () {
  "use strict";

  // --------------------------------------------------
  // Constantes
  // --------------------------------------------------
  var STORAGE_KEY = "escala-argentina-v1";
  var STAGE_W = 900;
  var STAGE_H = 480;
  var GROUND_Y = 410;
  var REF_CENTER_X = Math.round(STAGE_W * 0.28);   // 252
  var TARGET_CENTER_X = Math.round(STAGE_W * 0.68); // 612
  var MIN_ZOOM = 0.01;
  var MAX_ZOOM = 12;
  var ZOOM_FACTOR = 1.35;
  var MIN_TARGET_PX = 2;
  var CLAMP_VISIBLE = 48;

  var data = window.GAME_DATA;
  var MATCHES = data.MATCHES;

  // --------------------------------------------------
  // Estado
  // --------------------------------------------------
  var state = {
    matchIndex: 0,          // 0 = Partida 1, 1 = Partida 2
    challengeIndex: 0,      // 0-4
    phase: "playing",       // playing | revealed | match-summary | all-done
    scores: [[], []],       // scores[matchIndex][challengeIndex] = number|null
    estimatedSizes: [[], []], // user estimates saved per challenge
    completed: [false, false]
  };

  // Estado volátil de la ronda actual (no persistido salvo estimate/score al confirmar)
  var round = {
    basePxPerUnit: 1,
    cameraZoom: 1,
    estimatedTargetSize: 0,
    targetOffsetUnitsX: 0,
    targetOffsetUnitsY: 0,
    dragging: false,
    resizing: false,
    dragPointerId: null,
    resizePointerId: null,
    dragStart: null,
    resizeStart: null,
    revealZoomAnim: null
  };

  // --------------------------------------------------
  // DOM
  // --------------------------------------------------
  var $ = function (id) { return document.getElementById(id); };

  var dom = {
    modeBadge: $("mode-badge"),
    btnReset: $("btn-reset"),
    btnHelp: $("btn-help"),
    challengeLabel: $("challenge-label"),
    pills: Array.prototype.slice.call(document.querySelectorAll(".pill")),
    scoreValue: $("score-value"),
    stage: $("stage"),
    groundLine: $("ground-line"),
    axisGuide: $("axis-guide"),
    axisGuideLabel: $("axis-guide-label"),
    btnZoomIn: $("btn-zoom-in"),
    btnZoomOut: $("btn-zoom-out"),
    refSilhouette: $("ref-silhouette"),
    refShape: $("ref-shape"),
    refTag: $("ref-tag"),
    targetSilhouette: $("target-silhouette"),
    targetShape: $("target-shape"),
    targetTag: $("target-tag"),
    resizeHandle: $("resize-handle"),
    grabHint: $("grab-hint"),
    answerSilhouette: $("answer-silhouette"),
    answerShape: $("answer-shape"),
    answerTag: $("answer-tag"),
    refNameBtn: $("ref-name-btn"),
    refNameText: $("ref-name-text"),
    refMeta: $("ref-meta"),
    targetNameBtn: $("target-name-btn"),
    targetNameText: $("target-name-text"),
    targetMeta: $("target-meta"),
    tooltipRef: $("tooltip-ref"),
    tooltipTarget: $("tooltip-target"),
    btnConfirm: $("btn-confirm"),
    resultPanel: $("result-panel"),
    resultScore: $("result-score"),
    resultMeasures: $("result-measures"),
    resultFact: $("result-fact"),
    summaryPanel: $("summary-panel"),
    summaryKicker: $("summary-kicker"),
    summaryTitle: $("summary-title"),
    summaryTotal: $("summary-total"),
    summaryNote: $("summary-note"),
    btnCopy: $("btn-copy"),
    copyFeedback: $("copy-feedback"),
    btnBonus: $("btn-bonus"),
    btnRestartAll: $("btn-restart-all"),
    summaryBreakdown: $("summary-breakdown"),
    accordionToggle: $("accordion-toggle"),
    accordionPlus: $("accordion-plus"),
    accordionBody: $("accordion-body"),
    modalOverlay: $("modal-overlay"),
    btnModalClose: $("btn-modal-close"),
    gameArea: $("game-area")
  };

  // --------------------------------------------------
  // Utilidades
  // --------------------------------------------------
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function axisLabel(axis, unit) {
    if (axis === "width") return "Largo";
    if (unit === "km") return "Altura";
    return "Altura";
  }

  function axisLabelLower(axis, unit) {
    if (axis === "width") return "largo";
    if (unit === "km") return "altura";
    return "altura";
  }

  function axisInstruction(axis, unit) {
    if (axis === "width") return "Ajustá el largo";
    if (unit === "km") return "Ajustá el altura";
    return "Ajustá la altura";
  }

  function fmtMeasure(n, unit) {
    if (unit === "km") {
      return Math.round(n).toLocaleString("es-AR") + " km";
    }
    var hasDecimal = Math.abs(n - Math.round(n)) > 0.0001;
    var opts = hasDecimal
      ? { minimumFractionDigits: 1, maximumFractionDigits: 2 }
      : { minimumFractionDigits: 1, maximumFractionDigits: 1 };
    return n.toLocaleString("es-AR", opts) + " m";
  }

  function fmtEstimate(n, unit) {
    if (unit === "km") {
      return Math.round(n).toLocaleString("es-AR") + " km";
    }
    var decimals = Math.abs(n) < 10 ? 2 : 1;
    var fixed = Number(n.toFixed(decimals));
    return fixed.toLocaleString("es-AR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + " m";
  }

  function getCurrentMatch() {
    return MATCHES[state.matchIndex];
  }

  function getCurrentChallenge() {
    return getCurrentMatch().challenges[state.challengeIndex];
  }

  function totalScore(matchIndex) {
    var arr = state.scores[matchIndex];
    var sum = 0;
    for (var i = 0; i < arr.length; i++) {
      if (typeof arr[i] === "number") sum += arr[i];
    }
    return sum;
  }

  function matchCompleted(matchIndex) {
    var arr = state.scores[matchIndex];
    for (var i = 0; i < 5; i++) {
      if (typeof arr[i] !== "number") return false;
    }
    return true;
  }

  // --------------------------------------------------
  // Persistencia (localStorage con try/catch)
  // --------------------------------------------------
  function defaultState() {
    return {
      matchIndex: 0,
      challengeIndex: 0,
      phase: "playing",
      scores: [[null, null, null, null, null], [null, null, null, null, null]],
      estimatedSizes: [[null, null, null, null, null], [null, null, null, null, null]],
      completed: [false, false]
    };
  }

  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return;
      var next = defaultState();
      if (parsed.matchIndex === 0 || parsed.matchIndex === 1) next.matchIndex = parsed.matchIndex;
      if (typeof parsed.challengeIndex === "number" && parsed.challengeIndex >= 0 && parsed.challengeIndex <= 4) {
        next.challengeIndex = Math.floor(parsed.challengeIndex);
      }
      if (parsed.phase === "playing" || parsed.phase === "revealed" || parsed.phase === "match-summary" || parsed.phase === "all-done") {
        next.phase = parsed.phase;
      }
      if (Array.isArray(parsed.scores)) {
        for (var m = 0; m < 2; m++) {
          if (Array.isArray(parsed.scores[m])) {
            for (var i = 0; i < 5; i++) {
              var v = parsed.scores[m][i];
              if (v === null || (typeof v === "number" && v >= 0 && v <= 100 && isFinite(v))) {
                next.scores[m][i] = v;
              }
            }
          }
        }
      }
      if (Array.isArray(parsed.estimatedSizes)) {
        for (var m2 = 0; m2 < 2; m2++) {
          if (Array.isArray(parsed.estimatedSizes[m2])) {
            for (var j = 0; j < 5; j++) {
              var ev = parsed.estimatedSizes[m2][j];
              if (ev === null || (typeof ev === "number" && ev > 0 && isFinite(ev))) {
                next.estimatedSizes[m2][j] = ev;
              }
            }
          }
        }
      }
      if (Array.isArray(parsed.completed)) {
        next.completed[0] = parsed.completed[0] === true;
        next.completed[1] = parsed.completed[1] === true;
      }
      // Coherencia básica
      for (var mm = 0; mm < 2; mm++) {
        if (matchCompletedFrom(next.scores[mm])) next.completed[mm] = true;
      }
      // Si la fase es summary pero no está completo, corregir
      if (next.phase === "match-summary" && !next.completed[next.matchIndex]) {
        next.phase = "playing";
      }
      if (next.phase === "all-done" && !next.completed[1]) {
        next.phase = next.completed[0] ? "match-summary" : "playing";
        if (!next.completed[0]) next.matchIndex = 0;
      }
      // Si la fase es playing pero el desafío actual ya tiene puntaje, mostrar revelado
      if (next.phase === "playing" && typeof next.scores[next.matchIndex][next.challengeIndex] === "number") {
        next.phase = "revealed";
      }
      // Si la fase es revealed pero el desafío actual no tiene puntaje, volver a playing
      if (next.phase === "revealed" && typeof next.scores[next.matchIndex][next.challengeIndex] !== "number") {
        next.phase = "playing";
      }
      state = next;
    } catch (e) {
      state = defaultState(); if(window.EscalaLeaderboard)window.EscalaLeaderboard.resetSubmissionTracking();
    }
  }

  function matchCompletedFrom(arr) {
    if (!Array.isArray(arr)) return false;
    for (var i = 0; i < 5; i++) {
      if (typeof arr[i] !== "number") return false;
    }
    return true;
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      // Silencioso: el juego sigue funcionando sin persistencia.
    }
  }

  function resetProgress() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (e) {
      // ignorar
    }
    state = defaultState(); if(window.EscalaLeaderboard)window.EscalaLeaderboard.resetSubmissionTracking();
    round.cameraZoom = 1;
    round.targetOffsetUnitsX = 0;
    round.targetOffsetUnitsY = 0;
    closeModal();
    hideSummary();
    loadChallenge();
    updateStatusUI();
  }
  // --------------------------------------------------
  // Formato de resultado / puntaje
  // --------------------------------------------------
  function calcPoints(estimated, real) {
    var ratio = Math.max(estimated, real) / Math.min(estimated, real);
    if (ratio <= 1.06) return 100;
    return Math.round(100 * Math.pow(1 / ratio, 1.6));
  }

  function pointsClass(points) {
    if (points >= 85) return "points-good";
    if (points >= 50) return "points-mid";
    return "points-bad";
  }

  function pointsEmoji(points) {
    if (points >= 85) return "\uD83D\uDFE9"; // 🟩
    if (points >= 50) return "\uD83D\uDFE8"; // 🟨
    return "\uD83D\uDFE5"; // 🟥
  }

  function gradeForScore(total) {
    if (total >= 450) return 10;
    if (total >= 375) return 8;
    if (total >= 275) return 6;
    return 4;
  }

  // --------------------------------------------------
  // Render / layout del escenario
  // --------------------------------------------------
  function currentPxPerUnit() {
    return round.basePxPerUnit * round.cameraZoom;
  }

  function getRefSize(challenge) {
    return challenge.ref.size;
  }

  function getTargetMeasuredDim(challenge, sizeValue) {
    return sizeValue;
  }

  function computeBasePxPerUnit(challenge) {
    // Ajusta la referencia para que se vea cómoda.
    var ref = challenge.ref;
    var maxH = GROUND_Y - 70; // margen superior
    var maxW = STAGE_W * 0.34;
    var refDim = ref.size;
    var ppuH;
    var ppuW;
    if (ref.measureAxis === "height") {
      ppuH = (maxH * 0.72) / refDim;
      // También limitar por ancho para que no se pase
      var refWidthAtPpu = refDim * ref.aspectRatio;
      ppuW = (maxW) / refWidthAtPpu;
      return Math.min(ppuH, ppuW);
    } else {
      // referencia medida por ancho
      ppuW = (maxW * 0.85) / refDim;
      var refHeightAtPpu = refDim / ref.aspectRatio;
      ppuH = (maxH * 0.72) / refHeightAtPpu;
      return Math.min(ppuH, ppuW);
    }
  }

  function silhouetteDims(item, sizeValue, ppu) {
    var w;
    var h;
    if (item.measureAxis === "height") {
      h = sizeValue * ppu;
      w = h * item.aspectRatio;
    } else {
      w = sizeValue * ppu;
      h = w / item.aspectRatio;
    }
    // Evitar 0 absoluto para no romper layout, pero permitir muy chico
    if (w < 0.5) w = 0.5;
    if (h < 0.5) h = 0.5;
    return { w: w, h: h };
  }

  function setSilhouetteBox(el, left, top, w, h) {
    el.style.left = left + "px";
    el.style.top = top + "px";
    el.style.width = w + "px";
    el.style.height = h + "px";
  }

  function applyMask(shapeEl, src) {
    var url = 'url("' + src + '")';
    shapeEl.style.webkitMaskImage = url;
    shapeEl.style.maskImage = url;
    shapeEl.style.webkitMaskRepeat = "no-repeat";
    shapeEl.style.maskRepeat = "no-repeat";
    shapeEl.style.webkitMaskPosition = "center bottom";
    shapeEl.style.maskPosition = "center bottom";
    shapeEl.style.webkitMaskSize = "100% 100%";
    shapeEl.style.maskSize = "100% 100%";
  }

  function positionGround() {
    dom.groundLine.style.top = (GROUND_Y - 1) + "px";
  }

  function renderRef(challenge) {
    var ppu = currentPxPerUnit();
    var ref = challenge.ref;
    var dims = silhouetteDims(ref, ref.size, ppu);
    var left = REF_CENTER_X - dims.w / 2;
    var top = GROUND_Y - dims.h;
    setSilhouetteBox(dom.refSilhouette, left, top, dims.w, dims.h);
    applyMask(dom.refShape, ref.src);
    dom.refTag.textContent = fmtMeasure(ref.size, ref.unit);
  }

  function getTargetDefaultCenterX() {
    return TARGET_CENTER_X;
  }

  function getTargetCenterX() {
    return getTargetDefaultCenterX() + round.targetOffsetUnitsX * currentPxPerUnit();
  }

  function getTargetBottomY() {
    return GROUND_Y - round.targetOffsetUnitsY * currentPxPerUnit();
  }

  function renderTarget(challenge) {
    var ppu = currentPxPerUnit();
    var target = challenge.target;
    var dims = silhouetteDims(target, round.estimatedTargetSize, ppu);
    var cx = getTargetCenterX();
    var bottomY = getTargetBottomY();
    var left = cx - dims.w / 2;
    var top = bottomY - dims.h;
    setSilhouetteBox(dom.targetSilhouette, left, top, dims.w, dims.h);
    applyMask(dom.targetShape, target.src);
    dom.targetTag.textContent = fmtEstimate(round.estimatedTargetSize, target.unit);
  }

  function renderAnswer(challenge) {
    var ppu = currentPxPerUnit();
    var target = challenge.target;
    var dims = silhouetteDims(target, target.size, ppu);
    var cx = getTargetCenterX();
    var bottomY = getTargetBottomY();
    var left = cx - dims.w / 2;
    var top = bottomY - dims.h;
    setSilhouetteBox(dom.answerSilhouette, left, top, dims.w, dims.h);
    applyMask(dom.answerShape, target.src);
    dom.answerTag.textContent = fmtMeasure(target.size, target.unit);
  }

  function renderAxisGuide(challenge) {
    var ppu = currentPxPerUnit();
    var ref = challenge.ref;
    var dims = silhouetteDims(ref, ref.size, ppu);
    var left = REF_CENTER_X - dims.w / 2;
    var top = GROUND_Y - dims.h;

    dom.axisGuideLabel.textContent = "";
    dom.axisGuide.classList.remove("axis-guide-vertical");
    dom.axisGuide.classList.remove("axis-guide-horizontal");

    if (ref.measureAxis === "height") {
      dom.axisGuide.classList.add("axis-guide-vertical");
      var guideLeft = left + dims.w + 14;
      // limitar dentro del escenario
      if (guideLeft > STAGE_W - 60) guideLeft = left + dims.w + 4;
      dom.axisGuide.style.left = guideLeft + "px";
      dom.axisGuide.style.top = top + "px";
      dom.axisGuide.style.height = Math.max(20, dims.h) + "px";
      dom.axisGuide.style.width = "0px";
    } else {
      dom.axisGuide.classList.add("axis-guide-horizontal");
      var guideTop = GROUND_Y + 14;
      if (guideTop > STAGE_H - 20) guideTop = GROUND_Y + 6;
      dom.axisGuide.style.left = left + "px";
      dom.axisGuide.style.top = guideTop + "px";
      dom.axisGuide.style.width = Math.max(20, dims.w) + "px";
      dom.axisGuide.style.height = "0px";
    }
  }

  function renderAll() {
    var challenge = getCurrentChallenge();
    positionGround();
    renderRef(challenge);
    renderTarget(challenge);
    if (state.phase === "revealed" || state.phase === "match-summary" || state.phase === "all-done") {
      renderAnswer(challenge);
    }
    renderAxisGuide(challenge);
  }
  // --------------------------------------------------
  // UI: leyenda, tooltips, estado, resultado
  // --------------------------------------------------
  function updateLegend(challenge) {
    dom.refNameText.textContent = challenge.ref.name;
    dom.targetNameText.textContent = challenge.target.name;
    dom.refMeta.textContent = "(Escala real — " + axisLabel(challenge.ref.measureAxis, challenge.ref.unit) + ")";
    dom.targetMeta.textContent = "(" + axisInstruction(challenge.target.measureAxis, challenge.target.unit) + ")";
    dom.tooltipRef.textContent = challenge.ref.tooltip;
    dom.tooltipTarget.textContent = challenge.target.tooltip;
  }

  function hideTooltips() {
    dom.tooltipRef.classList.remove("visible");
    dom.tooltipTarget.classList.remove("visible");
    dom.refNameBtn.setAttribute("aria-expanded", "false");
    dom.targetNameBtn.setAttribute("aria-expanded", "false");
  }

  function toggleTooltip(which) {
    var isRef = which === "ref";
    var tip = isRef ? dom.tooltipRef : dom.tooltipTarget;
    var btn = isRef ? dom.refNameBtn : dom.targetNameBtn;
    var otherTip = isRef ? dom.tooltipTarget : dom.tooltipRef;
    var otherBtn = isRef ? dom.targetNameBtn : dom.refNameBtn;
    var willShow = !tip.classList.contains("visible");
    otherTip.classList.remove("visible");
    otherBtn.setAttribute("aria-expanded", "false");
    tip.classList.toggle("visible", willShow);
    btn.setAttribute("aria-expanded", willShow ? "true" : "false");
  }

  function showTooltip(which) {
    var isRef = which === "ref";
    var tip = isRef ? dom.tooltipRef : dom.tooltipTarget;
    var btn = isRef ? dom.refNameBtn : dom.targetNameBtn;
    tip.classList.add("visible");
    btn.setAttribute("aria-expanded", "true");
  }

  function hideTooltip(which) {
    var isRef = which === "ref";
    var tip = isRef ? dom.tooltipRef : dom.tooltipTarget;
    var btn = isRef ? dom.refNameBtn : dom.targetNameBtn;
    tip.classList.remove("visible");
    btn.setAttribute("aria-expanded", "false");
  }

  function updateStatusUI() {
    var match = getCurrentMatch();
    dom.modeBadge.textContent = match.label;
    dom.modeBadge.classList.toggle("bonus", state.matchIndex === 1);

    dom.challengeLabel.textContent = "Desafío " + (state.challengeIndex + 1) + " de 5";
    dom.scoreValue.textContent = String(totalScore(state.matchIndex));

    for (var i = 0; i < dom.pills.length; i++) {
      var pill = dom.pills[i];
      var score = state.scores[state.matchIndex][i];
      pill.classList.remove("is-active", "is-done", "is-perfect");
      if (typeof score === "number") {
        pill.classList.add("is-done");
        if (score === 100) pill.classList.add("is-perfect");
      } else if (i === state.challengeIndex && state.phase !== "match-summary" && state.phase !== "all-done") {
        pill.classList.add("is-active");
      }
    }
  }

  function clearResultPanel() {
    dom.resultPanel.classList.remove("visible");
    while (dom.resultScore.firstChild) dom.resultScore.removeChild(dom.resultScore.firstChild);
    while (dom.resultMeasures.firstChild) dom.resultMeasures.removeChild(dom.resultMeasures.firstChild);
    while (dom.resultFact.firstChild) dom.resultFact.removeChild(dom.resultFact.firstChild);
  }

  function showResult(challenge, points, estimate) {
    dom.resultPanel.classList.add("visible");

    while (dom.resultScore.firstChild) dom.resultScore.removeChild(dom.resultScore.firstChild);
    var prefix = document.createTextNode("Puntaje: ");
    var strong = document.createElement("span");
    strong.className = pointsClass(points);
    strong.textContent = "+" + points + " / 100 pts";
    dom.resultScore.appendChild(prefix);
    dom.resultScore.appendChild(strong);

    dom.resultMeasures.textContent =
      challenge.ref.name + ": " + fmtMeasure(challenge.ref.size, challenge.ref.unit) +
      " — " + challenge.target.name + ": " + fmtMeasure(challenge.target.size, challenge.target.unit) +
      " | Tu estimación: " + fmtEstimate(estimate, challenge.target.unit);

    dom.resultFact.textContent = challenge.fact;
  }

  function setConfirmButton(mode) {
    if (mode === "confirm") {
      dom.btnConfirm.textContent = "Confirmar";
      dom.btnConfirm.disabled = false;
    } else if (mode === "next") {
      dom.btnConfirm.textContent = "Siguiente desafío \u2192";
      dom.btnConfirm.disabled = false;
    } else if (mode === "summary") {
      dom.btnConfirm.textContent = "Ver resultado \u2192";
      dom.btnConfirm.disabled = false;
    }
  }

  function setPlayingUI() {
    dom.targetSilhouette.classList.remove("locked");
    dom.answerSilhouette.classList.remove("visible");
    dom.refTag.classList.remove("visible");
    dom.targetTag.classList.remove("visible");
    dom.answerTag.classList.remove("visible");
    clearResultPanel();
    setConfirmButton("confirm");
  }

  function setRevealedUI() {
    dom.targetSilhouette.classList.add("locked");
    dom.answerSilhouette.classList.add("visible");
    dom.refTag.classList.add("visible");
    dom.targetTag.classList.add("visible");
    dom.answerTag.classList.add("visible");
  }


  // --------------------------------------------------
  // Carga de desafío / flujo
  // --------------------------------------------------
  function stopRevealAnim() {
    if (round.revealZoomAnim) {
      cancelAnimationFrame(round.revealZoomAnim);
      round.revealZoomAnim = null;
    }
  }

  function loadChallenge() {
    stopRevealAnim();
    var challenge = getCurrentChallenge();
    round.basePxPerUnit = computeBasePxPerUnit(challenge);
    round.cameraZoom = 1;
    round.targetOffsetUnitsX = 0;
    round.targetOffsetUnitsY = 0;
    round.dragging = false;
    round.resizing = false;
    round.dragStart = null;
    round.resizeStart = null;

    var savedEstimate = state.estimatedSizes[state.matchIndex][state.challengeIndex];
    var savedScore = state.scores[state.matchIndex][state.challengeIndex];

    if (typeof savedScore === "number" && typeof savedEstimate === "number") {
      round.estimatedTargetSize = savedEstimate;
      state.phase = "revealed";
    } else {
      round.estimatedTargetSize = (typeof challenge.initialEstimatedSize === "number")
        ? challenge.initialEstimatedSize
        : challenge.ref.size;
      state.phase = "playing";
    }

    hideTooltips();
    updateLegend(challenge);
    updateStatusUI();
    dom.summaryPanel.hidden = true;
    dom.gameArea.style.display = "";

    if (state.phase === "revealed") {
      setRevealedUI();
      renderAll();
      // Asegurar que entre en cuadro (sin animación al recargar)
      fitRevealInstant();
      renderAll();
      showResult(challenge, savedScore, round.estimatedTargetSize);
      if (state.challengeIndex === 4) {
        setConfirmButton("summary");
      } else {
        setConfirmButton("next");
      }
    } else {
      setPlayingUI();
      fitInitialTarget();
      renderAll();
    }
  }

  function nextChallengeOrSummary() {
    if (state.challengeIndex < 4) {
      state.challengeIndex += 1;
      state.phase = "playing";
      saveState();
      loadChallenge();
      return;
    }
    // Completar partida
    state.completed[state.matchIndex] = true;
    state.phase = "match-summary";
    saveState();
    showSummary();
  }

  function showSummary() {
    var matchIndex = state.matchIndex;
    var total = totalScore(matchIndex);
    dom.summaryPanel.hidden = false;
    dom.summaryKicker.textContent = matchIndex === 0 ? "Actividad completada" : "Bonus completado";
    dom.summaryTitle.textContent = "Tu ojo para las escalas";
    dom.summaryTotal.textContent = "Puntaje total: " + total + " / 500";

    // Nota solo para partida 1 (principal) como pide la consigna
    if (matchIndex === 0) {
      var g = gradeForScore(total);
      dom.summaryNote.textContent = "Nota: " + g;
      dom.summaryNote.style.display = "";
    } else {
      var acumulado = totalScore(0) + totalScore(1);
      dom.summaryNote.textContent = "Acumulado total: " + acumulado + " / 1000";
      dom.summaryNote.style.display = "";
    }

    // Botones
    dom.btnBonus.hidden = !(matchIndex === 0);
    dom.btnRestartAll.hidden = !(matchIndex === 1);

    // Feedback copy limpio
    dom.copyFeedback.textContent = "";
    dom.copyFeedback.className = "copy-feedback";

    renderBreakdown(matchIndex);
    updateStatusUI();

    var p1 = totalScore(0);
    var p2 = state.completed[1] ? totalScore(1) : 0;
    window.__escalaSyncSummary = function () {
      if (window.EscalaLeaderboard) {
        window.EscalaLeaderboard.syncAndRender(p1, p2);
      }
    };
    // Si todavía no hay nombre, el modal pre-juego se encarga de sincronizar al confirmarlo.
    if (window.EscalaLeaderboard && window.EscalaLeaderboard.getPlayerName()) {
      window.EscalaLeaderboard.syncAndRender(p1, p2);
    }

    // Scroll suave al resumen
    try {
      dom.summaryPanel.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (e) {
      // sin scroll suave si no está soportado
    }
  }

  function hideSummary() {
    dom.summaryPanel.hidden = true;
  }

  function renderBreakdown(matchIndex) {
    while (dom.summaryBreakdown.firstChild) dom.summaryBreakdown.removeChild(dom.summaryBreakdown.firstChild);
    var match = MATCHES[matchIndex];
    for (var i = 0; i < 5; i++) {
      var item = document.createElement("div");
      item.className = "breakdown-item";

      var roundLabel = document.createElement("span");
      roundLabel.className = "breakdown-round";
      roundLabel.textContent = "Desafío " + (i + 1);

      var points = document.createElement("span");
      points.className = "breakdown-points";
      var sc = state.scores[matchIndex][i];
      points.textContent = (typeof sc === "number" ? sc : 0) + " pts";

      var label = document.createElement("span");
      label.className = "breakdown-label";
      label.textContent = match.challenges[i].target.name;

      item.appendChild(roundLabel);
      item.appendChild(points);
      item.appendChild(label);
      dom.summaryBreakdown.appendChild(item);
    }
  }


  // --------------------------------------------------
  // Zoom y ajuste a escenario
  // --------------------------------------------------
  function setZoom(newZoom) {
    round.cameraZoom = clamp(newZoom, MIN_ZOOM, MAX_ZOOM);
    renderAll();
  }

  function zoomIn() {
    setZoom(round.cameraZoom * ZOOM_FACTOR);
  }

  function zoomOut() {
    setZoom(round.cameraZoom / ZOOM_FACTOR);
  }

  function getRevealBounds(challenge, zoom) {
    var ppu = round.basePxPerUnit * zoom;
    var target = challenge.target;
    // target actual (estimado)
    var dimsTarget = silhouetteDims(target, round.estimatedTargetSize, ppu);
    var dimsAnswer = silhouetteDims(target, target.size, ppu);
    var cx = getTargetDefaultCenterX() + round.targetOffsetUnitsX * ppu;
    var bottomY = GROUND_Y - round.targetOffsetUnitsY * ppu;

    var tLeft = cx - dimsTarget.w / 2;
    var tTop = bottomY - dimsTarget.h;
    var tRight = tLeft + dimsTarget.w;
    var tBottom = bottomY;

    var aLeft = cx - dimsAnswer.w / 2;
    var aTop = bottomY - dimsAnswer.h;
    var aRight = aLeft + dimsAnswer.w;
    var aBottom = bottomY;

    var minX = Math.min(tLeft, aLeft);
    var maxX = Math.max(tRight, aRight);
    var minY = Math.min(tTop, aTop);
    var maxY = Math.max(tBottom, aBottom);
    return { minX: minX, maxX: maxX, minY: minY, maxY: maxY };
  }

  function computeFitZoom(challenge) {
    var zoom = round.cameraZoom;
    var margin = 18;
    var minZoomAllowed = MIN_ZOOM;
    // iterar unas pocas veces para converger
    for (var i = 0; i < 30; i++) {
      var b = getRevealBounds(challenge, zoom);
      var overflowLeft = margin - b.minX;
      var overflowRight = b.maxX - (STAGE_W - margin);
      var overflowTop = margin - b.minY;
      var overflowBottom = b.maxY - (STAGE_H - margin);
      var overflow = Math.max(overflowLeft, overflowRight, overflowTop, overflowBottom);
      if (overflow <= 0.5) break;
      // reducir zoom proporcionalmente
      var width = b.maxX - b.minX;
      var height = b.maxY - b.minY;
      var availW = STAGE_W - margin * 2;
      var availH = STAGE_H - margin * 2;
      var scaleW = availW / Math.max(width, 1);
      var scaleH = availH / Math.max(height, 1);
      var factor = Math.min(scaleW, scaleH);
      if (factor >= 0.999) break;
      zoom = clamp(zoom * factor, minZoomAllowed, MAX_ZOOM);
    }
    return zoom;
  }

  function fitRevealInstant() {
    var challenge = getCurrentChallenge();
    var fitZoom = computeFitZoom(challenge);
    if (fitZoom < round.cameraZoom) {
      round.cameraZoom = fitZoom;
    }
  }

  function fitRevealSmooth() {
    var challenge = getCurrentChallenge();
    var targetZoom = computeFitZoom(challenge);
    if (targetZoom >= round.cameraZoom - 0.0001) {
      // no hace falta alejar
      renderAll();
      return;
    }
    stopRevealAnim();
    var startZoom = round.cameraZoom;
    var startTime = null;
    var duration = 260;
    function step(ts) {
      if (!startTime) startTime = ts;
      var t = Math.min(1, (ts - startTime) / duration);
      // easeOutCubic
      var eased = 1 - Math.pow(1 - t, 3);
      round.cameraZoom = startZoom + (targetZoom - startZoom) * eased;
      renderAll();
      if (t < 1) {
        round.revealZoomAnim = requestAnimationFrame(step);
      } else {
        round.cameraZoom = targetZoom;
        renderAll();
        round.revealZoomAnim = null;
      }
    }
    round.revealZoomAnim = requestAnimationFrame(step);
  }

  function fitInitialTarget() {
    var challenge = getCurrentChallenge();
    var target = challenge.target;
    var dims = silhouetteDims(target, round.estimatedTargetSize, currentPxPerUnit());
    var margin = 36;
    var factor = 1;
    var rightEdge = TARGET_CENTER_X + dims.w / 2;
    var topEdge = GROUND_Y - dims.h;

    if (rightEdge > STAGE_W - margin) {
      var availableHalfWidth = STAGE_W - margin - TARGET_CENTER_X;
      if (availableHalfWidth > 0) {
        factor = Math.min(factor, availableHalfWidth / (dims.w / 2));
      }
    }
    if (topEdge < margin) {
      var availableHeight = GROUND_Y - margin;
      if (availableHeight > 0) {
        factor = Math.min(factor, availableHeight / dims.h);
      }
    }
    if (factor < 1) {
      round.cameraZoom = clamp(round.cameraZoom * factor, MIN_ZOOM, MAX_ZOOM);
    }
  }


  // --------------------------------------------------
  // Interacción (mouse)
  // --------------------------------------------------
  function getMousePosInStage(evt) {
    var rect = dom.stage.getBoundingClientRect();
    return {
      x: evt.clientX - rect.left,
      y: evt.clientY - rect.top
    };
  }

  function canInteract() {
    return state.phase === "playing";
  }

  function onResizeStart(evt) {
    if (!canInteract()) return;
    if (evt.pointerType === "mouse" && evt.button !== 0) return;
    evt.preventDefault();
    evt.stopPropagation();
    hideTooltips();
    var ppu = currentPxPerUnit();
    var challenge = getCurrentChallenge();
    var dims = silhouetteDims(challenge.target, round.estimatedTargetSize, ppu);
    var centerX = getTargetCenterX();
    var left = centerX - dims.w / 2;
    round.resizing = true;
    round.resizePointerId = evt.pointerId;
    round.resizeStart = {
      pointerX: evt.clientX,
      pointerY: evt.clientY,
      startSize: round.estimatedTargetSize,
      startLeft: left,
      startBottomY: getTargetBottomY(),
      ppu: ppu
    };
    dom.targetSilhouette.classList.add("resizing");
  }

  function onTargetDragStart(evt) {
    if (!canInteract()) return;
    if (evt.pointerType === "mouse" && evt.button !== 0) return;
    // ignorar si fue en el handle
    if (evt.target === dom.resizeHandle || dom.resizeHandle.contains(evt.target)) return;
    evt.preventDefault();
    hideTooltips();
    round.dragging = true;
    round.dragPointerId = evt.pointerId;
    round.dragStart = {
      pointerX: evt.clientX,
      pointerY: evt.clientY,
      startOffsetX: round.targetOffsetUnitsX,
      startOffsetY: round.targetOffsetUnitsY,
      ppu: currentPxPerUnit()
    };
    dom.targetSilhouette.classList.add("dragging");
  }

  function onWindowMouseMove(evt) {
    if (round.resizing && round.resizeStart && evt.pointerId === round.resizePointerId) {
      evt.preventDefault();
      var rs = round.resizeStart;
      var dx = evt.clientX - rs.pointerX;
      var dy = evt.clientY - rs.pointerY;
      var deltaUnits = ((dx - dy) * 0.5) / rs.ppu;
      var newSize = rs.startSize + deltaUnits;
      var challenge = getCurrentChallenge();
      var target = challenge.target;
      // mínimo 2px en la dimensión medida
      var minSize = MIN_TARGET_PX / rs.ppu;
      if (newSize < minSize) newSize = minSize;
      // límite superior generoso para no romper (pero sin tope artificial de altura visible; usamos uno muy alto)
      var maxSize = (Math.max(STAGE_W, STAGE_H) * 20) / rs.ppu;
      if (newSize > maxSize) newSize = maxSize;
      round.estimatedTargetSize = newSize;

      // anclar vértice inferior izquierdo
      var newDims = silhouetteDims(target, newSize, rs.ppu);
      var newCenterX = rs.startLeft + newDims.w / 2;
      round.targetOffsetUnitsX = (newCenterX - getTargetDefaultCenterX()) / rs.ppu;
      // bottom se mantiene (offsetY igual)
      renderAll();
      return;
    }

    if (round.dragging && round.dragStart && evt.pointerId === round.dragPointerId) {
      evt.preventDefault();
      var ds = round.dragStart;
      var dx2 = evt.clientX - ds.pointerX;
      var dy2 = evt.clientY - ds.pointerY;
      round.targetOffsetUnitsX = ds.startOffsetX + (dx2 / ds.ppu);
      round.targetOffsetUnitsY = ds.startOffsetY - (dy2 / ds.ppu);
      clampTargetToStage();
      renderAll();
    }
  }

  function onWindowMouseUp(evt) {
    if (round.resizing && evt.pointerId === round.resizePointerId) {
      round.resizing = false;
      round.resizePointerId = null;
      round.resizeStart = null;
      dom.targetSilhouette.classList.remove("resizing");
    }
    if (round.dragging && evt.pointerId === round.dragPointerId) {
      round.dragging = false;
      round.dragPointerId = null;
      round.dragStart = null;
      dom.targetSilhouette.classList.remove("dragging");
    }
  }

  function clampTargetToStage() {
    var challenge = getCurrentChallenge();
    var ppu = currentPxPerUnit();
    var dims = silhouetteDims(challenge.target, round.estimatedTargetSize, ppu);
    var cx = getTargetCenterX();
    var bottomY = getTargetBottomY();
    var left = cx - dims.w / 2;
    var top = bottomY - dims.h;
    var right = left + dims.w;
    var bottom = bottomY;

    var minVisible = CLAMP_VISIBLE;
    // ajustar horizontal
    if (right < minVisible) {
      round.targetOffsetUnitsX += (minVisible - right) / ppu;
    } else if (left > STAGE_W - minVisible) {
      round.targetOffsetUnitsX -= (left - (STAGE_W - minVisible)) / ppu;
    }
    // ajustar vertical
    // bottom debe ser >= minVisible (al menos algo visible desde arriba)
    if (bottom < minVisible) {
      round.targetOffsetUnitsY -= (minVisible - bottom) / ppu;
    } else if (top > STAGE_H - minVisible) {
      round.targetOffsetUnitsY += (top - (STAGE_H - minVisible)) / ppu;
    }
  }

  function onStageWheel(evt) {
    // Permitir zoom siempre que se esté viendo el juego (incluso tras revelar, útil)
    if (state.phase === "match-summary" || state.phase === "all-done") return;
    evt.preventDefault();
    hideTooltips();
    if (evt.deltaY < 0) {
      zoomIn();
    } else if (evt.deltaY > 0) {
      zoomOut();
    }
  }


  // --------------------------------------------------
  // Confirmar / avanzar
  // --------------------------------------------------
  function confirmCurrent() {
    var challenge = getCurrentChallenge();
    var estimate = round.estimatedTargetSize;
    var real = challenge.target.size;
    var points = calcPoints(estimate, real);

    state.scores[state.matchIndex][state.challengeIndex] = points;
    state.estimatedSizes[state.matchIndex][state.challengeIndex] = estimate;
    state.phase = "revealed";
    saveState();

    setRevealedUI();
    renderAll();
    fitRevealSmooth();
    showResult(challenge, points, estimate);
    updateStatusUI();

    if (state.challengeIndex === 4) {
      setConfirmButton("summary");
    } else {
      setConfirmButton("next");
    }
  }

  function onConfirmClick() {
    if (state.phase === "playing") {
      confirmCurrent();
      return;
    }
    if (state.phase === "revealed") {
      // Si es el último y ya está revelado, ir a resumen
      if (state.challengeIndex === 4) {
        state.completed[state.matchIndex] = true;
        state.phase = "match-summary";
        saveState();
        showSummary();
        return;
      }
      nextChallengeOrSummary();
      return;
    }
    if (state.phase === "match-summary" || state.phase === "all-done") {
      showSummary();
    }
  }

  // --------------------------------------------------
  // Copiar resultado
  // --------------------------------------------------
  function buildShareText() {
    var matchIndex = state.matchIndex;
    var match = MATCHES[matchIndex];
    var total = totalScore(matchIndex);
    var emojis = "";
    for (var i = 0; i < 5; i++) {
      var sc = state.scores[matchIndex][i];
      emojis += pointsEmoji(typeof sc === "number" ? sc : 0);
    }

    var lines = [];
    if (matchIndex === 0) {
      lines.push("Escala Argentina (Partida 1)");
      lines.push(emojis + " " + total + "/500");
      lines.push("Nota: " + gradeForScore(total));
    } else {
      lines.push("Escala Argentina (Partida 2 - Bonus)");
      lines.push(emojis + " " + total + "/500");
      var acumulado = totalScore(0) + totalScore(1);
      lines.push("Acumulado: " + acumulado + "/1000");
    }
    lines.push("https://patousen.github.io/dinamica-fundacion-pescar/");
    return lines.join("\n");
  }

  function fallbackCopyText(text) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    ta.style.top = "0";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, text.length);
    var ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (e) {
      ok = false;
    }
    document.body.removeChild(ta);
    return ok;
  }

  function showCopyFeedback(message, isError) {
    dom.copyFeedback.textContent = message;
    dom.copyFeedback.className = "copy-feedback" + (isError ? " error" : "");
    window.setTimeout(function () {
      // borrar solo si sigue el mismo mensaje
      if (dom.copyFeedback.textContent === message) {
        dom.copyFeedback.textContent = "";
        dom.copyFeedback.className = "copy-feedback";
      }
    }, 2400);
  }

  function copyResult() {
    var text = buildShareText();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        navigator.clipboard.writeText(text).then(function () {
          showCopyFeedback("Resultado copiado.", false);
        }).catch(function () {
          var ok = fallbackCopyText(text);
          showCopyFeedback(ok ? "Resultado copiado." : "No se pudo copiar. Probá manualmente.", !ok);
        });
        return;
      } catch (e) {
        // caer al fallback
      }
    }
    var ok2 = fallbackCopyText(text);
    showCopyFeedback(ok2 ? "Resultado copiado." : "No se pudo copiar. Probá manualmente.", !ok2);
  }


  // --------------------------------------------------
  // Modal, acordeón y navegación
  // --------------------------------------------------
  function openModal() {
    dom.modalOverlay.hidden = false;
    dom.btnModalClose.focus();
  }

  function closeModal() {
    if (!dom.modalOverlay.hidden) {
      dom.modalOverlay.hidden = true;
      dom.btnHelp.focus();
    }
  }

  function onModalOverlayClick(evt) {
    if (evt.target === dom.modalOverlay) {
      closeModal();
    }
  }

  function onModalKeydown(evt) {
    if (evt.key === "Escape" && !dom.modalOverlay.hidden) {
      closeModal();
    }
  }

  function toggleAccordion() {
    var expanded = dom.accordionToggle.getAttribute("aria-expanded") === "true";
    dom.accordionToggle.setAttribute("aria-expanded", expanded ? "false" : "true");
    dom.accordionBody.hidden = expanded;
    dom.accordionPlus.textContent = expanded ? "+" : "\u2212";
  }

  function startBonusMatch() {
    state.matchIndex = 1;
    state.challengeIndex = 0;
    // si ya estaba completada, permitir rejugar desde el inicio? mantenemos scores si existen? mejor resetear partida 2
    state.scores[1] = [null, null, null, null, null];
    state.estimatedSizes[1] = [null, null, null, null, null];
    state.completed[1] = false;
    state.phase = "playing";
    saveState();
    hideSummary();
    loadChallenge();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function restartAll() {
    resetProgress();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function onGlobalClick(evt) {
    // cerrar tooltips si se hace click fuera
    var t = evt.target;
    if (!dom.refNameBtn.contains(t) && !dom.tooltipRef.contains(t) &&
        !dom.targetNameBtn.contains(t) && !dom.tooltipTarget.contains(t)) {
      hideTooltips();
    }
  }

  function onKeyDown(evt) {
    if (evt.key === "Escape") {
      if (!dom.modalOverlay.hidden) {
        closeModal();
        return;
      }
      hideTooltips();
    }
  }

  // --------------------------------------------------
  // Wiring
  // --------------------------------------------------
  function bindEvents() {
    dom.btnHelp.addEventListener("click", openModal);
    dom.btnModalClose.addEventListener("click", closeModal);
    dom.modalOverlay.addEventListener("click", onModalOverlayClick);
    window.addEventListener("keydown", onKeyDown);

    dom.btnReset.addEventListener("click", function () {
      resetProgress();
    });

    dom.btnZoomIn.addEventListener("click", function () { zoomIn(); });
    dom.btnZoomOut.addEventListener("click", function () { zoomOut(); });

    dom.btnConfirm.addEventListener("click", onConfirmClick);
    dom.btnCopy.addEventListener("click", copyResult);
    dom.btnBonus.addEventListener("click", startBonusMatch);
    dom.btnRestartAll.addEventListener("click", restartAll);

    dom.accordionToggle.addEventListener("click", toggleAccordion);

    // Tooltips: hover y click
    dom.refNameBtn.addEventListener("mouseenter", function () { showTooltip("ref"); });
    dom.refNameBtn.addEventListener("mouseleave", function () { hideTooltip("ref"); });
    dom.targetNameBtn.addEventListener("mouseenter", function () { showTooltip("target"); });
    dom.targetNameBtn.addEventListener("mouseleave", function () { hideTooltip("target"); });
    dom.refNameBtn.addEventListener("click", function (evt) { evt.preventDefault(); evt.stopPropagation(); toggleTooltip("ref"); });
    dom.targetNameBtn.addEventListener("click", function (evt) { evt.preventDefault(); evt.stopPropagation(); toggleTooltip("target"); });

    // Drag/resize
    dom.resizeHandle.addEventListener("pointerdown", onResizeStart);
    dom.targetShape.addEventListener("pointerdown", onTargetDragStart);
    dom.grabHint.addEventListener("pointerdown", onTargetDragStart);
    window.addEventListener("pointermove", onWindowMouseMove, { passive: false });
    window.addEventListener("pointerup", onWindowMouseUp);
    window.addEventListener("pointercancel", onWindowMouseUp);

    // Wheel zoom on stage
    dom.stage.addEventListener("wheel", onStageWheel, { passive: false });

    // Cerrar tooltips al click fuera
    document.addEventListener("click", onGlobalClick);

    // Evitar drag nativo de imágenes/SVG
    dom.stage.addEventListener("dragstart", function (evt) { evt.preventDefault(); });
  }

  function init() {
    loadState();
    bindEvents();
    // Asegurar que los tags de tamaño no se muestran antes de confirmar
    dom.refTag.classList.remove("visible");
    dom.targetTag.classList.remove("visible");
    dom.answerTag.classList.remove("visible");

    // Si la partida guardada estaba en summary
    if (state.phase === "match-summary" || state.phase === "all-done") {
      // Mostrar el último desafío revelado detrás del resumen
      state.challengeIndex = 4;
      var savedScore = state.scores[state.matchIndex][4];
      var savedEstimate = state.estimatedSizes[state.matchIndex][4];
      if (typeof savedScore === "number" && typeof savedEstimate === "number") {
        round.estimatedTargetSize = savedEstimate;
        round.basePxPerUnit = computeBasePxPerUnit(getCurrentChallenge());
        round.cameraZoom = 1;
        round.targetOffsetUnitsX = 0;
        round.targetOffsetUnitsY = 0;
        updateLegend(getCurrentChallenge());
        setRevealedUI();
        renderAll();
        fitRevealInstant();
        renderAll();
        showResult(getCurrentChallenge(), savedScore, round.estimatedTargetSize);
        setConfirmButton("summary");
      } else {
        loadChallenge();
      }
      updateStatusUI();
      showSummary();
      return;
    }

    loadChallenge();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

})();


