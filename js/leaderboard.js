(function () {
  "use strict";

  var SUPABASE_URL = "https://sezgmfbffqhkthecvnxy.supabase.co";
  var API_KEY = "sb_publishable_0lwsffFqwabn7HA0iE9Qeg_H0hVb5py";
  var ENDPOINT = SUPABASE_URL + "/rest/v1/leaderboard";
  var ARCHIVE_URL = "./data/leaderboard-archive.json";
  var NAME_KEY = "escala_name_v1";
  var ID_KEY = "escala_id_v1";
  var SIG_KEY = "escala_sig_v1";

  var ANIMALS = [
    "Carpincho", "Hornero", "Cóndor", "Yaguareté", "Puma", "Guanaco",
    "Pingüino", "Ballena", "Tero", "Zorro", "Flamenco", "Ñandú"
  ];

  var lastRows = [];
  var lastHighlightName = "";

  function randomName() {
    var animal = ANIMALS[Math.floor(Math.random() * ANIMALS.length)];
    var number = Math.floor(100 + Math.random() * 900);
    return animal + " #" + number;
  }

  function headers(extra) {
    return Object.assign({
      apikey: API_KEY,
      Authorization: "Bearer " + API_KEY,
      "Content-Type": "application/json"
    }, extra || {});
  }

  function getPlayerName() {
    try {
      return (localStorage.getItem(NAME_KEY) || "").trim().slice(0, 24);
    } catch (e) {
      return "";
    }
  }

  function setPlayerName(name) {
    name = (name || "").replace(/\s+/g, " ").trim().slice(0, 24);
    if (name.length < 2) return false;
    try {
      localStorage.setItem(NAME_KEY, name);
    } catch (e) {}
    return true;
  }

  function generateId() {
    try {
      if (window.crypto && typeof window.crypto.randomUUID === "function") {
        return window.crypto.randomUUID();
      }
    } catch (e) {}

    var bytes = [];
    var i;
    try {
      if (window.crypto && typeof window.crypto.getRandomValues === "function") {
        var arr = new Uint8Array(16);
        window.crypto.getRandomValues(arr);
        for (i = 0; i < 16; i++) bytes.push(arr[i]);
      }
    } catch (e) {}

    if (bytes.length !== 16) {
      bytes = [];
      for (i = 0; i < 16; i++) bytes.push(Math.floor(Math.random() * 256));
    }

    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    var hex = bytes.map(function (b) {
      return (b + 0x100).toString(16).slice(1);
    });
    return hex.slice(0, 4).join("") + "-" +
      hex.slice(4, 6).join("") + "-" +
      hex.slice(6, 8).join("") + "-" +
      hex.slice(8, 10).join("") + "-" +
      hex.slice(10, 16).join("");
  }

  function getPlayerId() {
    try {
      return localStorage.getItem(ID_KEY);
    } catch (e) {
      return null;
    }
  }

  function getOrCreatePlayerId() {
    var id = getPlayerId();
    if (id) return id;
    id = generateId();
    try {
      localStorage.setItem(ID_KEY, id);
    } catch (e) {}
    return id;
  }

  function openPlayerModal() {
    var overlay = document.getElementById("player-modal-overlay");
    var input = document.getElementById("player-name-input");
    if (overlay && input) {
      input.value = getPlayerName();
      overlay.hidden = false;
      setTimeout(function () { input.focus(); }, 30);
    }
  }

  function closePlayerModal() {
    var overlay = document.getElementById("player-modal-overlay");
    if (overlay) overlay.hidden = true;
  }

  function renderStatus(message) {
    var status = document.getElementById("leaderboard-status");
    if (status) status.textContent = message;
  }

  function normalizeName(value) {
    return (value || "")
      .toString()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function toNumber(value) {
    var n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  function sortRows(rows) {
    return rows.slice().sort(function (a, b) {
      var scoreDiff = toNumber(b.total_score) - toNumber(a.total_score);
      if (scoreDiff !== 0) return scoreDiff;
      var aDate = Date.parse(a.created_at || "") || 0;
      var bDate = Date.parse(b.created_at || "") || 0;
      if (aDate !== bDate) return aDate - bDate;
      return normalizeName(a.player_name).localeCompare(normalizeName(b.player_name));
    });
  }

  function loadRows() {
    // Fuente principal: archivo local congelado (no depende de Supabase).
    return fetch(ARCHIVE_URL, { cache: "no-store" })
      .then(function (response) {
        if (!response.ok) throw new Error("HTTP " + response.status);
        return response.json();
      })
      .then(function (rows) {
        if (!Array.isArray(rows)) throw new Error("Formato inválido");
        return sortRows(rows);
      })
      .catch(function () {
        // Fallback opcional si el archivo local no está disponible.
        return fetch(
          ENDPOINT + "?select=id,player_name,part1_score,part2_score,total_score,created_at&order=total_score.desc,created_at.asc",
          { headers: headers() }
        ).then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        }).then(function (rows) {
          return sortRows(Array.isArray(rows) ? rows : []);
        });
      });
  }

  function findMatch(rows, myId, searchName) {
    var i;
    if (myId) {
      for (i = 0; i < rows.length; i++) {
        if (rows[i] && rows[i].id === myId) {
          return { row: rows[i], index: i, source: "id" };
        }
      }
    }

    var needle = normalizeName(searchName);
    if (!needle) return null;

    // Coincidencia exacta (normalizada) primero.
    for (i = 0; i < rows.length; i++) {
      if (normalizeName(rows[i].player_name) === needle) {
        return { row: rows[i], index: i, source: "name" };
      }
    }
    // Luego coincidencia parcial.
    for (i = 0; i < rows.length; i++) {
      var hay = normalizeName(rows[i].player_name);
      if (hay.indexOf(needle) !== -1 || needle.indexOf(hay) !== -1) {
        return { row: rows[i], index: i, source: "name" };
      }
    }
    return null;
  }

  function renderMyPos(rows, myId, searchName) {
    var posEl = document.getElementById("lb-mypos-pos");
    var ofEl = document.getElementById("lb-mypos-of");
    var metaEl = document.getElementById("lb-mypos-meta");
    if (!posEl || !ofEl || !metaEl) return null;

    var total = rows.length;
    ofEl.textContent = "de " + total;

    var match = findMatch(rows, myId, searchName);
    if (match) {
      var rank = match.index + 1;
      var row = match.row;
      posEl.textContent = "#" + rank;
      var pts = toNumber(row.total_score);
      var detail = "<strong>" + escapeHtml(row.player_name) + "</strong> — " + pts + " pts";
      if (match.source === "id") {
        metaEl.innerHTML = detail + " <span style=\"color:#94a3b8\">(tu resultado en este dispositivo)</span>";
      } else {
        metaEl.innerHTML = detail + " <span style=\"color:#94a3b8\">(encontrado por nombre)</span>";
      }
      return match;
    }

    posEl.textContent = "—";
    if (searchName && normalizeName(searchName)) {
      metaEl.innerHTML = "No encontramos <strong>" + escapeHtml(searchName) + "</strong> en el ranking final. Probá con otro nombre.";
    } else if (myId) {
      metaEl.textContent = "No encontramos tu ID en este dispositivo dentro del ranking final. Buscá tu nombre para ver tu puesto.";
    } else {
      metaEl.textContent = "Si jugaste en este dispositivo, tu posición aparece automáticamente. Si no, buscá tu nombre.";
    }
    return null;
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function renderRows(rows, highlightMatch) {
    var tbody = document.getElementById("leaderboard-list");
    if (!tbody) return;
    tbody.innerHTML = "";

    if (!rows || !rows.length) {
      renderStatus("No hay datos del ranking final disponibles.");
      return;
    }

    renderStatus("Ranking final: " + rows.length + " participantes");

    var myId = getPlayerId();
    var highlightId = highlightMatch && highlightMatch.row ? highlightMatch.row.id : null;

    rows.forEach(function (row, index) {
      var tr = document.createElement("tr");
      var isMe = !!myId && row.id === myId;
      var isFound = !!highlightId && row.id === highlightId && !isMe;
      if (isMe) tr.className = "lb-row-me";
      else if (isFound) tr.className = "lb-row-found";

      var rank = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : "#" + (index + 1);
      var total = toNumber(row.total_score);
      var p1 = toNumber(row.part1_score);
      var p2 = toNumber(row.part2_score);

      tr.innerHTML =
        '<td class="lb-col-rank">' + rank + "</td>" +
        '<td class="lb-col-name"></td>' +
        '<td class="lb-col-num">' + p1 + "</td>" +
        '<td class="lb-col-num">' + (p2 > 0 ? "+" + p2 : "—") + "</td>" +
        '<td class="lb-col-total">' + total + " pts</td>";

      var label = (row.player_name || "Sin nombre");
      if (isMe) label += " (Vos)";
      else if (isFound) label += " (Tu búsqueda)";
      tr.children[1].textContent = label;
      tbody.appendChild(tr);
    });
  }

  function scrollToMatch(match) {
    if (!match || !match.row) return;
    var tbody = document.getElementById("leaderboard-list");
    if (!tbody) return;
    var row = tbody.children[match.index];
    if (row && typeof row.scrollIntoView === "function") {
      row.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }

  function syncAndRender() {
    // Resultados congelados: no se envían puntajes nuevos a Supabase.
    renderStatus("Cargando ranking final...");
    return loadRows().then(function (rows) {
      lastRows = rows;
      var myId = getPlayerId();
      var storedName = getPlayerName();
      var searchName = lastHighlightName || (!myId ? storedName : "");
      var match = renderMyPos(rows, myId, searchName);
      renderRows(rows, match);
      return rows;
    }).catch(function () {
      renderStatus("No se pudo cargar el ranking final.");
      var posEl = document.getElementById("lb-mypos-pos");
      var metaEl = document.getElementById("lb-mypos-meta");
      if (posEl) posEl.textContent = "—";
      if (metaEl) metaEl.textContent = "No se pudo cargar el archivo de resultados.";
    });
  }

  function resetSubmissionTracking() {
    // Conservado por compatibilidad; los resultados están congelados.
    try {
      localStorage.removeItem(SIG_KEY);
    } catch (e) {}
  }

  function handleSearch() {
    var input = document.getElementById("lb-search-input");
    if (!input) return;
    var value = (input.value || "").replace(/\s+/g, " ").trim().slice(0, 40);
    lastHighlightName = value;
    if (!lastRows.length) {
      syncAndRender().then(function () {
        if (lastHighlightName) {
          var match = renderMyPos(lastRows, getPlayerId(), lastHighlightName);
          renderRows(lastRows, match);
          scrollToMatch(match);
        }
      });
      return;
    }
    var match = renderMyPos(lastRows, getPlayerId(), lastHighlightName);
    renderRows(lastRows, match);
    scrollToMatch(match);
  }

  document.addEventListener("DOMContentLoaded", function () {
    var form = document.getElementById("player-name-form");
    var input = document.getElementById("player-name-input");
    if (input) input.removeAttribute("required");

    if (form && input) {
      form.addEventListener("submit", function (event) {
        event.preventDefault();
        var value = (input.value || "").replace(/\s+/g, " ").trim().slice(0, 24);
        if (!value) value = randomName();
        if (!setPlayerName(value)) setPlayerName(randomName());
        closePlayerModal();
        if (window.__escalaSyncSummary) window.__escalaSyncSummary();
      });
    }

    var skip = document.getElementById("btn-player-skip");
    if (skip) {
      skip.addEventListener("click", function () {
        setPlayerName(randomName());
        closePlayerModal();
        if (window.__escalaSyncSummary) window.__escalaSyncSummary();
      });
    }

    var refresh = document.getElementById("btn-refresh-lb");
    if (refresh) {
      refresh.addEventListener("click", function () { syncAndRender(); });
    }

    var searchBtn = document.getElementById("btn-lb-search");
    if (searchBtn) {
      searchBtn.addEventListener("click", handleSearch);
    }
    var searchInput = document.getElementById("lb-search-input");
    if (searchInput) {
      // Prefill con nombre guardado para ayudar en otro dispositivo (si lo reescribe) / misma sesión.
      var stored = getPlayerName();
      if (stored) searchInput.value = stored;
      searchInput.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
          event.preventDefault();
          handleSearch();
        }
      });
    }

    // Resultados congelados: no forzamos modal de nombre.
    // Cargar ranking final al inicio.
    syncAndRender();
  });

  window.EscalaLeaderboard = {
    getPlayerName: getPlayerName,
    resetSubmissionTracking: resetSubmissionTracking,
    syncAndRender: syncAndRender
  };
})();