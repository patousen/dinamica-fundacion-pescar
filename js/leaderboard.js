(function () {
  "use strict";

  var SUPABASE_URL = "https://sezgmfbffqhkthecvnxy.supabase.co";
  var API_KEY = "sb_publishable_0lwsffFqwabn7HA0iE9Qeg_H0hVb5py";
  var ENDPOINT = SUPABASE_URL + "/rest/v1/leaderboard";
  var NAME_KEY = "escala_name_v1";
  var ID_KEY = "escala_id_v1";
  var SIG_KEY = "escala_sig_v1";

  var ANIMALS = [
    "Carpincho", "Hornero", "Cóndor", "Yaguareté", "Puma", "Guanaco",
    "Pingüino", "Ballena", "Tero", "Zorro", "Flamenco", "Ñandú"
  ];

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

  function saveScore(p1, p2) {
    var name = getPlayerName();
    if (name.length < 2) {
      name = randomName();
      setPlayerName(name);
    }
    p1 = Math.max(0, Math.min(500, Math.round(+p1 || 0)));
    p2 = Math.max(0, Math.min(500, Math.round(+p2 || 0)));

    var playerId = getOrCreatePlayerId();
    var encodedId = encodeURIComponent(playerId);
    var recordUrl = ENDPOINT + "?id=eq." + encodedId;

    return fetch(
      recordUrl + "&select=id,part1_score,part2_score,total_score",
      { headers: headers() }
    ).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    }).then(function (rows) {
      var existing = rows && rows[0];

      if (!existing) {
        var safeName = (name || "").replace(/\s+/g, " ").trim().slice(0, 24) || randomName();
        if (safeName.length < 2) safeName = randomName();
        var safeP1 = Math.max(0, Math.min(500, Math.round(Number(p1) || 0)));
        var safeP2 = Math.max(0, Math.min(500, Math.round(Number(p2) || 0)));
        var payload = {
          id: playerId,
          player_name: safeName,
          part1_score: safeP1,
          part2_score: safeP2
        };

        return fetch(ENDPOINT, {
          method: "POST",
          headers: headers({ Prefer: "return=representation" }),
          body: JSON.stringify(payload)
        }).then(async function (response) {
          if (!response.ok) {
            var errorText = await response.text();
            console.error("Leaderboard POST failed:", response.status, errorText);
            throw new Error("HTTP " + response.status);
          }
          return response;
        });
      }

      var existingP1 = Math.max(0, Math.min(500, Math.round(Number(existing.part1_score) || 0)));
      var existingP2 = Math.max(0, Math.min(500, Math.round(Number(existing.part2_score) || 0)));
      var newP1 = Math.max(0, Math.min(500, Math.round(Number(p1) || 0)));
      var newP2 = Math.max(0, Math.min(500, Math.round(Number(p2) || 0)));
      var nextPart1 = Math.max(existingP1, newP1);
      var nextPart2 = Math.max(existingP2, newP2);
      var safePatchName = (name || "").replace(/\s+/g, " ").trim().slice(0, 24) || randomName();
      if (safePatchName.length < 2) safePatchName = randomName();
      return fetch(recordUrl, {
        method: "PATCH",
        headers: headers({ Prefer: "return=representation" }),
        body: JSON.stringify({
          player_name: safePatchName,
          part1_score: nextPart1,
          part2_score: nextPart2
        })
      });
    }).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      try {
        localStorage.setItem(SIG_KEY, name + "|" + p1 + "|" + p2);
      } catch (e) {}
    });
  }

  function renderRows(rows) {
    var tbody = document.getElementById("leaderboard-list");
    if (!tbody) return;
    tbody.innerHTML = "";
    if (!rows || !rows.length) {
      renderStatus("Todavía no hay puntajes. ¡Sé el primero!");
      return;
    }
    renderStatus("Top " + rows.length + " en vivo");
    var myId = getPlayerId();
    rows.forEach(function (row, index) {
      var tr = document.createElement("tr");
      var isMe = !!myId && row.id === myId;
      if (isMe) tr.className = "lb-row-me";
      var rank = index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : "#" + (index + 1);
      tr.innerHTML =
        '<td class="lb-col-rank">' + rank + "</td>" +
        '<td class="lb-col-name"></td>' +
        '<td class="lb-col-num">' + row.part1_score + "</td>" +
        '<td class="lb-col-num">' + (row.part2_score > 0 ? "+" + row.part2_score : "—") + "</td>" +
        '<td class="lb-col-total">' + row.total_score + " pts</td>";
      tr.children[1].textContent = row.player_name + (isMe ? " (Vos)" : "");
      tbody.appendChild(tr);
    });
  }

  function syncAndRender(p1, p2) {
    renderStatus("Sincronizando ranking...");
    var save = typeof p1 === "number"
      ? saveScore(p1, p2 || 0).catch(function () {})
      : Promise.resolve();
    return save.then(function () {
      return fetch(
        ENDPOINT + "?select=id,player_name,part1_score,part2_score,total_score&order=total_score.desc,created_at.asc&limit=15",
        { headers: headers() }
      );
    }).then(function (response) {
      if (!response.ok) throw new Error("HTTP " + response.status);
      return response.json();
    }).then(renderRows).catch(function () {
      renderStatus("Sin conexión al ranking en vivo.");
    });
  }

  function resetSubmissionTracking() {
    // Conserva ID y nombre para que el próximo envío actualice la misma fila.
    try {
      localStorage.removeItem(SIG_KEY);
    } catch (e) {}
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

    if (!getPlayerName()) openPlayerModal();
  });

  window.EscalaLeaderboard = {
    getPlayerName: getPlayerName,
    resetSubmissionTracking: resetSubmissionTracking,
    syncAndRender: syncAndRender
  };
})();
