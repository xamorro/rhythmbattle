(function () {
  const { WIDTH, HEIGHT, ROOMS, LEVEL_SELECT_ROOM, CHALLENGE_LEVELS } = window.LINT_LEVELS;
  const audio = window.LintAudio;

  const HS_STORAGE_KEY = "lint_game_highscores_v1";
  const COMPLETED_LEVELS_KEY = "lint_completed_levels_v1";

  function loadCompletedLevels() {
    try {
      const raw = localStorage.getItem(COMPLETED_LEVELS_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function isLevelCompleted(levelId) {
    return Boolean(loadCompletedLevels()[String(levelId)]);
  }

  function markLevelCompleted(levelId) {
    try {
      const data = loadCompletedLevels();
      data[String(levelId)] = true;
      localStorage.setItem(COMPLETED_LEVELS_KEY, JSON.stringify(data));
    } catch {
      // ignore storage errors
    }
  }

  function getRoom(idx) {
    if (activeChallengeId !== null && CHALLENGE_LEVELS[activeChallengeId]) {
      return CHALLENGE_LEVELS[activeChallengeId];
    }
    return idx === -1 ? LEVEL_SELECT_ROOM : ROOMS[idx];
  }

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  // Modals & UI elements
  const hsModal = document.getElementById("highscore-modal");
  const hsListEl = document.getElementById("hs-list");
  const closeHsBtn = document.getElementById("close-hs-btn");
  const closeHsBtn2 = document.getElementById("close-hs-btn-2");
  const clearHsBtn = document.getElementById("clear-hs-btn");

  const vicModal = document.getElementById("victory-modal");
  const vicTimeEl = document.getElementById("vic-time");
  const vicDeathsEl = document.getElementById("vic-deaths");
  const vicRecordBadge = document.getElementById("vic-record-badge");
  const playerNameInput = document.getElementById("player-name-input");
  const saveScoreBtn = document.getElementById("save-score-btn");
  const vicHsListEl = document.getElementById("vic-hs-list");
  const playAgainBtn = document.getElementById("play-again-btn");

  // Physics constants
  const PLAYER_R = 9;
  const MOVE_ACCEL = 2200;
  const AIR_ACCEL = 1650;
  const FRICTION = 2100;
  const MAX_SPEED = 275;
  const GRAVITY = 1350;
  const MAX_FALL = 760;
  const JUMP_VEL = 498;
  const DOUBLE_JUMP_VEL = 470;
  const WALL_SLIDE_MAX = 38;
  const WALL_JUMP_VX = 285;
  const WALL_JUMP_VY = 492;
  const COYOTE_TIME = 0.095;
  const JUMP_BUFFER = 0.11;

  // Game state
  let roomIndex = 0;
  let activeChallengeId = null;
  let ovumEnterAnim = null; // { targetLevelId, cx, cy, timer, duration }
  let challengeWinBanner = null; // { levelId, title, timer }
  let lockedToast = null; // { text, x, y, timer }
  let timerStarted = false;
  let timerRunning = false;
  let elapsedTime = 0;
  let worldTime = 0;
  let deaths = 0;
  let runFinished = false;
  let scoreSavedForRun = false;
  let lastSavedId = null;

  // Player state
  const player = {
    x: ROOMS[0].checkpoint.x,
    y: ROOMS[0].checkpoint.y,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    wallDir: 0, // -1 touching left wall, 1 touching right wall
    wallHanging: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    doubleJumpAvailable: true,
    walkCycle: 0,
    headAngle: 0,
    tailWhip: 0,
    tailPhase: 0,
    tail: [],
    dead: false,
    respawnTimer: 0,
    squashX: 1,
    squashY: 1,
  };

  const TAIL_SEGMENTS = 13;
  const TAIL_SEG_LEN = 3.2;

  function resetTail() {
    player.tail = [];
    const dir = player.facing || 1;
    player.headAngle = dir >= 0 ? 0 : Math.PI;
    for (let i = 0; i < TAIL_SEGMENTS; i++) {
      player.tail.push({
        x: player.x - dir * (7 + i * TAIL_SEG_LEN),
        y: player.y,
      });
    }
  }

  function updateTail(dt) {
    if (player.tail.length !== TAIL_SEGMENTS) {
      resetTail();
    }

    // Target head orientation: follows horizontal facing and tilts with jump/fall
    let targetAngle = player.facing >= 0 ? 0 : Math.PI;
    const speed = Math.hypot(player.vx, player.vy);
    if (!player.onGround && speed > 45) {
      const vxEff = Math.abs(player.vx) > 25 ? player.vx : player.facing * 90;
      const vyClamped = Math.max(-360, Math.min(360, player.vy * 0.65));
      targetAngle = Math.atan2(vyClamped, vxEff);
    } else if (player.wallHanging) {
      targetAngle = -Math.PI / 2 + player.wallDir * 0.25;
    }

    // Smooth shortest-angle interpolation for rigid head tilt
    let diff = targetAngle - player.headAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    player.headAngle += diff * Math.min(1, dt * 15);

    // Decay jump whip impulse
    player.tailWhip = Math.max(0, player.tailWhip - dt * 2.4);

    // Advance swimming wave phase faster when moving or jumping
    const waveSpeed = 7.5 + Math.min(14, speed * 0.032) + player.tailWhip * 16;
    player.tailPhase += dt * waveSpeed;

    // Anchor tail[0] at the rear neck of the rigid head
    const cosA = Math.cos(player.headAngle);
    const sinA = Math.sin(player.headAngle);
    player.tail[0].x = player.x - cosA * 8;
    player.tail[0].y = player.y - sinA * 8;

    const waveAmp = 0.8 + Math.min(2.2, speed * 0.0055) + player.tailWhip * 3.6;

    for (let i = 1; i < TAIL_SEGMENTS; i++) {
      const prev = player.tail[i - 1];
      const cur = player.tail[i];
      const frac = i / (TAIL_SEGMENTS - 1);

      // Gentle resting backward drift + jump/fall inertia
      cur.x -= cosA * (28 * dt);
      cur.y -= sinA * (22 * dt);
      if (!player.onGround) {
        cur.y -= player.vy * 0.035 * dt * (0.4 + frac);
      }

      // Direction from prev to cur
      let dx = cur.x - prev.x;
      let dy = cur.y - prev.y;
      let d = Math.hypot(dx, dy);
      if (d < 0.0001) {
        dx = -cosA;
        dy = -sinA;
        d = 1;
      }
      dx /= d;
      dy /= d;

      // Apply traveling wave perpendicular to segment direction
      const perpX = -dy;
      const perpY = dx;
      const wave = Math.sin(player.tailPhase - i * 0.62) * waveAmp * frac * (dt * 24);

      const nx = prev.x + dx * TAIL_SEG_LEN + perpX * wave;
      const ny = prev.y + dy * TAIL_SEG_LEN + perpY * wave;

      // Re-constrain exact segment length so the tail stays cohesive
      let cdx = nx - prev.x;
      let cdy = ny - prev.y;
      const cd = Math.hypot(cdx, cdy) || 1;
      cur.x = prev.x + (cdx / cd) * TAIL_SEG_LEN;
      cur.y = prev.y + (cdy / cd) * TAIL_SEG_LEN;
    }
  }

  // Dynamic room state
  let moversState = [];
  let trampolinesState = [];
  let particles = [];
  let screenFlash = 0;

  // Input state
  const keys = {
    left: false,
    right: false,
    up: false,
    upJustPressed: false,
  };

  // Interactive canvas hitboxes
  const uiHitboxes = {
    mute: { x: 8, y: 6, w: 26, h: 30 },
    restart: { x: 38, y: 6, w: 26, h: 30 },
    backToHub: { x: 68, y: 6, w: 72, h: 30 },
    viewHighscores: { x: 540, y: 292, w: 175, h: 38 },
  };
  let mousePos = { x: -1, y: -1 };

  // =========================================================================
  // HIGHSCORES STORAGE
  // =========================================================================
  function loadHighscores() {
    try {
      const raw = localStorage.getItem(HS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function saveHighscores(list) {
    try {
      localStorage.setItem(HS_STORAGE_KEY, JSON.stringify(list.slice(0, 10)));
    } catch {
      // ignore storage errors
    }
  }

  function addHighscore(name, timeSec, deathCount) {
    const cleanName = (name || "Lint").trim().slice(0, 14) || "Lint";
    const list = loadHighscores();
    const id = Date.now() + "-" + Math.random().toString(36).slice(2, 6);
    list.push({
      id,
      name: cleanName,
      time: Number(timeSec.toFixed(2)),
      deaths: deathCount,
    });
    list.sort((a, b) => a.time - b.time || a.deaths - b.deaths);
    const trimmed = list.slice(0, 10);
    saveHighscores(trimmed);
    return { id, list: trimmed };
  }

  function getBestTime() {
    const list = loadHighscores();
    return list.length > 0 ? list[0].time : null;
  }

  function renderHighscoresInto(container, highlightId) {
    const list = loadHighscores();
    if (list.length === 0) {
      container.innerHTML = `<div class="hs-empty">Todavía no hay récords. ¡Completa las ${ROOMS.length - 1} salas cronometradas!</div>`;
      return;
    }
    let html = `
      <div class="hs-row header">
        <span>#</span>
        <span>Jugador</span>
        <span style="text-align:right">Tiempo</span>
        <span style="text-align:right">Muertes</span>
      </div>
    `;
    list.forEach((entry, idx) => {
      const hl = highlightId && entry.id === highlightId ? " highlight" : "";
      html += `
        <div class="hs-row${hl}">
          <span class="hs-rank">${idx + 1}.</span>
          <span>${escapeHtml(entry.name)}</span>
          <span class="hs-time">${entry.time.toFixed(2)}s</span>
          <span class="hs-deaths">${entry.deaths} ☠</span>
        </div>
      `;
    });
    container.innerHTML = html;
  }

  function escapeHtml(str) {
    return str.replace(/[&<>"']/g, (m) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    }[m]));
  }

  function openHighscoreModal() {
    renderHighscoresInto(hsListEl, lastSavedId);
    hsModal.classList.remove("hidden");
  }

  function closeHighscoreModal() {
    hsModal.classList.add("hidden");
  }

  function openVictoryModal() {
    const bestBefore = getBestTime();
    const isNewRecord = bestBefore === null || elapsedTime < bestBefore;
    vicTimeEl.textContent = `${elapsedTime.toFixed(2)}s`;
    vicDeathsEl.textContent = String(deaths);
    vicRecordBadge.classList.toggle("hidden", !isNewRecord);
    saveScoreBtn.disabled = false;
    saveScoreBtn.textContent = "Guardar";
    scoreSavedForRun = false;
    renderHighscoresInto(vicHsListEl, null);
    vicModal.classList.remove("hidden");
    setTimeout(() => playerNameInput.focus(), 50);
  }

  function closeVictoryModal() {
    vicModal.classList.add("hidden");
  }

  // Modal event listeners
  closeHsBtn.addEventListener("click", closeHighscoreModal);
  closeHsBtn2.addEventListener("click", closeHighscoreModal);
  clearHsBtn.addEventListener("click", () => {
    saveHighscores([]);
    lastSavedId = null;
    renderHighscoresInto(hsListEl, null);
  });

  saveScoreBtn.addEventListener("click", () => {
    if (scoreSavedForRun) return;
    const { id } = addHighscore(playerNameInput.value, elapsedTime, deaths);
    lastSavedId = id;
    scoreSavedForRun = true;
    saveScoreBtn.disabled = true;
    saveScoreBtn.textContent = "Guardado ✓";
    renderHighscoresInto(vicHsListEl, id);
  });

  playerNameInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      saveScoreBtn.click();
    }
  });

  playAgainBtn.addEventListener("click", () => {
    closeVictoryModal();
    restartRun();
  });

  // =========================================================================
  // ROOM LOADING & RESET
  // =========================================================================
  function initRoomObjects(idx) {
    const room = getRoom(idx);
    moversState = room.movers.map((m) => ({
      ...m,
      cx: m.x,
      cy: m.y,
      prevX: m.x,
      prevY: m.y,
      dx: 0,
      dy: 0,
      angle: 0,
    }));
    trampolinesState = room.trampolines.map((t) => ({
      ...t,
      compression: 0,
    }));
    particles = [];
  }

  function enterRoom(newIdx, fromSide) {
    const prevRoomIdx = roomIndex;
    roomIndex = newIdx;
    initRoomObjects(roomIndex);
    const room = getRoom(roomIndex);

    // Start timer when entering a timed room (index >= 1) for the first time
    if (roomIndex >= 1 && !timerStarted && !runFinished) {
      timerStarted = true;
      timerRunning = true;
      elapsedTime = 0;
    }

    if (fromSide === "left") {
      player.x = PLAYER_R + 5;
      if (room.leftOpen) {
        const minY = room.leftOpen.y + PLAYER_R + 2;
        const maxY = room.leftOpen.y + room.leftOpen.h - PLAYER_R - 1;
        player.y = Math.max(minY, Math.min(maxY, player.y));
      }
    } else if (fromSide === "right") {
      player.x = WIDTH - PLAYER_R - 5;
      if (room.rightOpen) {
        const minY = room.rightOpen.y + PLAYER_R + 2;
        const maxY = room.rightOpen.y + room.rightOpen.h - PLAYER_R - 1;
        player.y = Math.max(minY, Math.min(maxY, player.y));
      }
    } else {
      player.x = room.checkpoint.x;
      player.y = room.checkpoint.y;
      player.vx = 0;
      player.vy = 0;
    }

    if (prevRoomIdx !== roomIndex) {
      audio.roomChange();
    }
    resetTail();
  }

  function enterChallengeLevel(levelId) {
    if (!CHALLENGE_LEVELS[levelId]) return;
    activeChallengeId = levelId;
    ovumEnterAnim = null;
    challengeWinBanner = null;
    initRoomObjects(roomIndex);
    const room = getRoom(roomIndex);
    player.dead = false;
    player.x = room.checkpoint.x;
    player.y = room.checkpoint.y;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.doubleJumpAvailable = true;
    player.tailWhip = 0;
    resetTail();
    audio.roomChange();
  }

  function exitChallengeToHub() {
    activeChallengeId = null;
    ovumEnterAnim = null;
    challengeWinBanner = null;
    roomIndex = -1;
    initRoomObjects(-1);
    const hub = LEVEL_SELECT_ROOM;
    player.dead = false;
    player.x = hub.checkpoint.x;
    player.y = hub.checkpoint.y;
    player.vx = 0;
    player.vy = 0;
    player.facing = -1;
    player.doubleJumpAvailable = true;
    resetTail();
    audio.roomChange();
  }

  function restartRun() {
    closeVictoryModal();
    closeHighscoreModal();
    if (activeChallengeId !== null) {
      enterChallengeLevel(activeChallengeId);
      return;
    }
    activeChallengeId = null;
    ovumEnterAnim = null;
    challengeWinBanner = null;
    roomIndex = 0;
    timerStarted = false;
    timerRunning = false;
    elapsedTime = 0;
    deaths = 0;
    runFinished = false;
    scoreSavedForRun = false;
    player.dead = false;
    player.respawnTimer = 0;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.doubleJumpAvailable = true;
    initRoomObjects(0);
  resetTail();
    player.x = ROOMS[0].checkpoint.x;
    player.y = ROOMS[0].checkpoint.y;
    resetTail();
  }

  function killPlayer() {
    if (player.dead || runFinished) return;
    player.dead = true;
    player.respawnTimer = 0.24;
    deaths++;
    screenFlash = 0.16;
    audio.death();
    spawnParticles(player.x, player.y, "#c9d2ca", 18, 220);
    spawnParticles(player.x, player.y, "#22251e", 10, 160);
  }

  function respawnAtRoomCheckpoint() {
    const room = getRoom(roomIndex);
    player.dead = false;
    player.x = room.checkpoint.x;
    player.y = room.checkpoint.y;
    player.vx = 0;
    player.vy = 0;
    player.onGround = false;
    player.wallDir = 0;
    player.wallHanging = false;
    player.coyoteTimer = 0;
    player.jumpBufferTimer = 0;
    player.doubleJumpAvailable = true;
    player.tailWhip = 0;
    resetTail();
    spawnParticles(player.x, player.y, "#eef4ef", 8, 90);
  }

  function spawnParticles(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = (0.3 + Math.random() * 0.7) * speed;
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 40,
        size: 2 + Math.random() * 3.2,
        life: 0.22 + Math.random() * 0.28,
        maxLife: 0.5,
        color,
      });
    }
  }

  // =========================================================================
  // INPUT HANDLING
  // =========================================================================
  function isModalOpen() {
    return !hsModal.classList.contains("hidden") || !vicModal.classList.contains("hidden");
  }

  window.addEventListener("keydown", (e) => {
    if (document.activeElement === playerNameInput) {
      if (e.key === "Escape") closeVictoryModal();
      return;
    }

    if (e.key === "Escape") {
      if (isModalOpen()) {
        closeHighscoreModal();
        closeVictoryModal();
      } else if (activeChallengeId !== null) {
        exitChallengeToHub();
      }
      return;
    }

    if (e.key === "r" || e.key === "R") {
      restartRun();
      return;
    }

    if (e.key === "m" || e.key === "M") {
      audio.init();
      audio.toggleMute();
      return;
    }

    if (isModalOpen()) return;

    audio.init();

    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") {
      keys.left = true;
      e.preventDefault();
    }
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") {
      keys.right = true;
      e.preventDefault();
    }
    if (e.key === "ArrowUp" || e.key === "w" || e.key === "W" || e.key === " ") {
      if (!keys.up) {
        keys.upJustPressed = true;
      }
      keys.up = true;
      e.preventDefault();
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") keys.left = false;
    if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") keys.right = false;
    if (e.key === "ArrowUp" || e.key === "w" || e.key === "W" || e.key === " ") keys.up = false;
  });

  window.addEventListener("blur", () => {
    keys.left = false;
    keys.right = false;
    keys.up = false;
  });

  function getCanvasCoords(evt) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((evt.clientX - rect.left) / rect.width) * WIDTH,
      y: ((evt.clientY - rect.top) / rect.height) * HEIGHT,
    };
  }

  function pointInRect(px, py, r) {
    return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h;
  }

  canvas.addEventListener("mousemove", (e) => {
    mousePos = getCanvasCoords(e);
    const overMute = pointInRect(mousePos.x, mousePos.y, uiHitboxes.mute);
    const overRestart = pointInRect(mousePos.x, mousePos.y, uiHitboxes.restart);
    const overBack = activeChallengeId !== null && pointInRect(mousePos.x, mousePos.y, uiHitboxes.backToHub);
    const overHs =
      getRoom(roomIndex).isTitleRoom &&
      pointInRect(mousePos.x, mousePos.y, uiHitboxes.viewHighscores);
    canvas.style.cursor = overMute || overRestart || overBack || overHs ? "pointer" : "default";
  });

  canvas.addEventListener("click", (e) => {
    if (isModalOpen()) return;
    audio.init();
    const pos = getCanvasCoords(e);
    if (pointInRect(pos.x, pos.y, uiHitboxes.mute)) {
      audio.toggleMute();
      return;
    }
    if (pointInRect(pos.x, pos.y, uiHitboxes.restart)) {
      restartRun();
      return;
    }
    if (activeChallengeId !== null && pointInRect(pos.x, pos.y, uiHitboxes.backToHub)) {
      exitChallengeToHub();
      return;
    }
    if (getRoom(roomIndex).isTitleRoom && pointInRect(pos.x, pos.y, uiHitboxes.viewHighscores)) {
      openHighscoreModal();
    }
  });

  // =========================================================================
  // COLLISION HELPERS
  // =========================================================================
  function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function getPlayerBox() {
    return {
      x: player.x - PLAYER_R,
      y: player.y - PLAYER_R,
      w: PLAYER_R * 2,
      h: PLAYER_R * 2,
    };
  }

  function getAllSolidRects() {
    const room = getRoom(roomIndex);
    const rects = room.solids.slice();
    for (const m of moversState) {
      if (m.kind === "pusher") {
        rects.push({ x: m.cx, y: m.cy, w: m.w, h: m.h, isPusher: true, mover: m });
      }
    }
    return rects;
  }

  // =========================================================================
  // UPDATE LOOP
  // =========================================================================
  function update(dt) {
    worldTime += dt;

    if (screenFlash > 0) {
      screenFlash = Math.max(0, screenFlash - dt);
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 520 * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    // Relax trampoline compression
    for (const t of trampolinesState) {
      if (t.compression > 0) {
        t.compression = Math.max(0, t.compression - dt * 5.5);
      }
    }

    // Relax squash & stretch
    player.squashX += (1 - player.squashX) * Math.min(1, dt * 14);
    player.squashY += (1 - player.squashY) * Math.min(1, dt * 14);

    if (isModalOpen() || runFinished) {
      keys.upJustPressed = false;
      return;
    }

    if (lockedToast) {
      lockedToast.timer -= dt;
      if (lockedToast.timer <= 0) lockedToast = null;
    }

    // Handle ovum penetration animation before entering a challenge level
    if (ovumEnterAnim) {
      ovumEnterAnim.timer -= dt;
      player.x += (ovumEnterAnim.cx - player.x) * Math.min(1, dt * 14);
      player.y += (ovumEnterAnim.cy - player.y) * Math.min(1, dt * 14);
      player.tailWhip = 1.4;
      updateTail(dt);
      if (ovumEnterAnim.timer <= 0) {
        enterChallengeLevel(ovumEnterAnim.targetLevelId);
      }
      keys.upJustPressed = false;
      return;
    }

    // Handle brief victory celebration at end of a challenge level before returning to Hub
    if (challengeWinBanner) {
      challengeWinBanner.timer -= dt;
      if (challengeWinBanner.timer <= 0) {
        exitChallengeToHub();
      }
      keys.upJustPressed = false;
      return;
    }

    // Advance timer if running (only for main Highscore speedrun mode)
    if (timerRunning && activeChallengeId === null) {
      elapsedTime += dt;
    }

    // Update movers
    for (const m of moversState) {
      m.prevX = m.cx;
      m.prevY = m.cy;
      const dist = Math.hypot(m.bx - m.ax, m.by - m.ay);
      if (dist > 0.001) {
        const period = (dist * 2) / m.speed;
        const t = ((worldTime / period + (m.phase || 0)) % 1 + 1) % 1;
        // Smooth ease-in-out ping-pong
        const wave = 0.5 - 0.5 * Math.cos(t * Math.PI * 2);
        m.cx = m.ax + (m.bx - m.ax) * wave;
        m.cy = m.ay + (m.by - m.ay) * wave;
      }
      m.dx = m.cx - m.prevX;
      m.dy = m.cy - m.prevY;
      m.angle += dt * 7;
    }

    // Handle respawn delay if dead
    if (player.dead) {
      player.respawnTimer -= dt;
      if (player.respawnTimer <= 0) {
        respawnAtRoomCheckpoint();
      }
      keys.upJustPressed = false;
      return;
    }

    // Carry player if standing on a moving pusher
    for (const m of moversState) {
      if (m.kind !== "pusher") continue;
      const pb = getPlayerBox();
      const onTop =
        pb.x + pb.w > m.prevX + 1 &&
        pb.x < m.prevX + m.w - 1 &&
        Math.abs(pb.y + pb.h - m.prevY) <= 3;
      if (onTop) {
        player.x += m.dx;
        player.y += m.dy;
      }
    }

    // Jump buffer & coyote timers
    if (keys.upJustPressed) {
      player.jumpBufferTimer = JUMP_BUFFER;
    } else if (player.jumpBufferTimer > 0) {
      player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
    }
    keys.upJustPressed = false;

    if (player.onGround) {
      player.coyoteTimer = COYOTE_TIME;
      player.doubleJumpAvailable = true;
    } else if (player.coyoteTimer > 0) {
      player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
    }

    // Horizontal movement
    const moveDir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (moveDir !== 0) {
      player.facing = moveDir;
      const accel = player.onGround ? MOVE_ACCEL : AIR_ACCEL;
      player.vx += moveDir * accel * dt;
      if (Math.abs(player.vx) > MAX_SPEED) {
        player.vx = Math.sign(player.vx) * MAX_SPEED;
      }
    } else {
      const decel = player.onGround ? FRICTION : FRICTION * 0.35;
      if (Math.abs(player.vx) <= decel * dt) {
        player.vx = 0;
      } else {
        player.vx -= Math.sign(player.vx) * decel * dt;
      }
    }

    // Wall hang check (pressing into wall while airborne)
    player.wallHanging =
      !player.onGround &&
      player.wallDir !== 0 &&
      moveDir === player.wallDir;

    // Gravity
    player.vy += GRAVITY * dt;
    if (player.wallHanging && player.vy > WALL_SLIDE_MAX) {
      player.vy = WALL_SLIDE_MAX;
    } else if (player.vy > MAX_FALL) {
      player.vy = MAX_FALL;
    }

    // Jump, Wall Jump & Double Jump
    if (player.jumpBufferTimer > 0) {
      if (player.coyoteTimer > 0) {
        // Normal ground jump
        player.vy = -JUMP_VEL;
        player.onGround = false;
        player.coyoteTimer = 0;
        player.jumpBufferTimer = 0;
        player.squashX = 0.8;
        player.squashY = 1.24;
        player.tailWhip = Math.min(1.5, player.tailWhip + 0.85);
        audio.jump();
        spawnParticles(player.x, player.y + PLAYER_R, "#dce4de", 5, 80);
      } else if (player.wallDir !== 0) {
        // Wall jump away from wall
        player.vx = -player.wallDir * WALL_JUMP_VX;
        player.vy = -WALL_JUMP_VY;
        player.facing = -player.wallDir;
        player.wallDir = 0;
        player.wallHanging = false;
        player.doubleJumpAvailable = true;
        player.jumpBufferTimer = 0;
        player.squashX = 0.78;
        player.squashY = 1.25;
        player.tailWhip = Math.min(1.6, player.tailWhip + 1.0);
        audio.wallJump();
        spawnParticles(player.x, player.y, "#dce4de", 6, 95);
      } else if (player.doubleJumpAvailable) {
        // Mid-air double jump
        player.vy = -DOUBLE_JUMP_VEL;
        player.doubleJumpAvailable = false;
        player.jumpBufferTimer = 0;
        player.squashX = 0.76;
        player.squashY = 1.28;
        player.tailWhip = 1.45;
        audio.doubleJump();
        spawnParticles(player.x, player.y + PLAYER_R, "#ffffff", 9, 115);
      }
    }

    // Variable jump height when releasing jump early
    if (!keys.up && player.vy < -220) {
      player.vy += GRAVITY * 1.45 * dt;
    }

    const solids = getAllSolidRects();

    // Move & resolve X
    player.x += player.vx * dt;
    player.wallDir = 0;
    let pb = getPlayerBox();
    for (const s of solids) {
      if (rectsOverlap(pb.x, pb.y, pb.w, pb.h, s.x, s.y, s.w, s.h)) {
        if (player.vx > 0) {
          player.x = s.x - PLAYER_R;
          player.vx = 0;
          player.wallDir = 1;
        } else if (player.vx < 0) {
          player.x = s.x + s.w + PLAYER_R;
          player.vx = 0;
          player.wallDir = -1;
        } else if (s.isPusher) {
          // Pushed by horizontal mover
          if (s.mover.dx > 0) {
            player.x = s.x + s.w + PLAYER_R;
          } else if (s.mover.dx < 0) {
            player.x = s.x - PLAYER_R;
          }
        }
        pb = getPlayerBox();
      }
    }

    // Also detect adjacent wall within 2px for smooth wall-hang / wall-jump
    if (!player.onGround && player.wallDir === 0) {
      for (const s of solids) {
        if (pb.y + pb.h > s.y + 3 && pb.y < s.y + s.h - 3) {
          if (Math.abs(pb.x + pb.w - s.x) <= 2.5) {
            player.wallDir = 1;
            break;
          }
          if (Math.abs(pb.x - (s.x + s.w)) <= 2.5) {
            player.wallDir = -1;
            break;
          }
        }
      }
    }

    // Move & resolve Y
    const wasOnGround = player.onGround;
    player.onGround = false;
    player.y += player.vy * dt;
    pb = getPlayerBox();
    for (const s of solids) {
      if (rectsOverlap(pb.x, pb.y, pb.w, pb.h, s.x, s.y, s.w, s.h)) {
        if (player.vy > 0) {
          player.y = s.y - PLAYER_R;
          if (!wasOnGround && player.vy > 220) {
            player.squashX = 1.22;
            player.squashY = 0.8;
          }
          player.vy = 0;
          player.onGround = true;
        } else if (player.vy < 0) {
          player.y = s.y + s.h + PLAYER_R;
          player.vy = 0;
        } else if (s.isPusher) {
          if (s.mover.dy > 0) {
            player.y = s.y + s.h + PLAYER_R;
          } else if (s.mover.dy < 0) {
            player.y = s.y - PLAYER_R;
            player.onGround = true;
          }
        }
        pb = getPlayerBox();
      }
    }

    // Check if crushed inside a static solid by a moving pusher
    const room = getRoom(roomIndex);
    pb = getPlayerBox();
    for (const s of room.solids) {
      if (rectsOverlap(pb.x + 3, pb.y + 3, pb.w - 6, pb.h - 6, s.x, s.y, s.w, s.h)) {
        killPlayer();
        return;
      }
    }

    // Trampolines (white spring pads)
    for (const t of trampolinesState) {
      if (
        player.vy >= -40 &&
        rectsOverlap(pb.x, pb.y + 4, pb.w, pb.h - 2, t.x - 2, t.y - 3, t.w + 4, t.h + 4)
      ) {
        player.y = t.y - PLAYER_R - 1;
        player.vy = -(t.power || 800);
        player.onGround = false;
        player.coyoteTimer = 0;
        player.doubleJumpAvailable = true;
        player.squashX = 0.72;
        player.squashY = 1.35;
        player.tailWhip = 1.7;
        t.compression = 1;
        audio.trampoline();
        spawnParticles(t.x + t.w / 2, t.y, "#ffffff", 10, 140);
        break;
      }
    }

    // Spikes collision (slightly forgiving hitbox)
    pb = getPlayerBox();
    for (const sp of room.spikes) {
      const margin = 3;
      if (
        rectsOverlap(
          pb.x + margin,
          pb.y + margin,
          pb.w - margin * 2,
          pb.h - margin * 2,
          sp.x + 2,
          sp.y + 2,
          sp.w - 4,
          sp.h - 2
        )
      ) {
        killPlayer();
        return;
      }
    }

    // Moving hazards collision
    for (const m of moversState) {
      if (m.kind !== "hazard") continue;
      const cx = m.cx + m.w / 2;
      const cy = m.cy + m.h / 2;
      const hr = m.w * 0.45;
      const dist = Math.hypot(player.x - cx, player.y - cy);
      if (dist < PLAYER_R + hr - 2) {
        killPlayer();
        return;
      }
    }

    // Walk animation & flexible tail physics
    if (player.onGround && Math.abs(player.vx) > 18) {
      player.walkCycle += dt * Math.abs(player.vx) * 0.085;
    } else {
      player.walkCycle = 0;
    }
    updateTail(dt);

    // Floating Ovum collision in Level Select Hub (collide with ovum to enter level!)
    if (room.isLevelSelect && room.ova) {
      for (const ov of room.ova) {
        const oy = ov.y + Math.sin(worldTime * 2.2 + ov.phase) * 5.5;
        const dist = Math.hypot(player.x - ov.x, player.y - oy);
        if (dist < PLAYER_R + ov.r - 2) {
          if (ov.unlocked && CHALLENGE_LEVELS[ov.levelId]) {
            ovumEnterAnim = {
              targetLevelId: ov.levelId,
              cx: ov.x,
              cy: oy,
              timer: 0.28,
              duration: 0.28,
            };
            player.headAngle = Math.atan2(oy - player.y, ov.x - player.x);
            audio.trampoline();
            spawnParticles(ov.x, oy, "#ffe4ec", 16, 150);
            spawnParticles(ov.x, oy, "#ffffff", 10, 120);
            return;
          } else {
            // Bounce gently off locked upcoming ovum
            const nx = (player.x - ov.x) / (dist || 1);
            const ny = (player.y - oy) / (dist || 1);
            player.x = ov.x + nx * (PLAYER_R + ov.r + 2);
            player.y = oy + ny * (PLAYER_R + ov.r + 2);
            player.vx = nx * 190;
            player.vy = ny * 190 - 60;
            lockedToast = {
              text: `${ov.title}: Próximamente (${ov.difficulty})`,
              x: ov.x,
              y: oy - ov.r - 18,
              timer: 1.4,
            };
          }
        }
      }
    }

    // Goal Ovum collision inside a Challenge Level!
    if (room.isChallengeLevel && room.goalOvum) {
      const go = room.goalOvum;
      const gy = go.y + Math.sin(worldTime * 2.5) * 5;
      const dist = Math.hypot(player.x - go.x, player.y - gy);
      if (dist < PLAYER_R + go.r - 2) {
        markLevelCompleted(room.levelId);
        audio.victory();
        spawnParticles(go.x, gy, "#ffe8f0", 24, 210);
        spawnParticles(go.x, gy, "#c7e6ff", 16, 170);
        challengeWinBanner = {
          levelId: room.levelId,
          title: `¡NIVEL ${room.levelId} COMPLETADO!`,
          timer: 1.45,
        };
        return;
      }
    }

    // Room transitions via left & right edges
    if (player.x > WIDTH + 2) {
      if (roomIndex === -1) {
        // Returning from Level Select Hub back to Room 0 (Inicio)
        enterRoom(0, "left");
      } else if (roomIndex < ROOMS.length - 1) {
        enterRoom(roomIndex + 1, "left");
      } else {
        // Finished the final room!
        timerRunning = false;
        runFinished = true;
        audio.victory();
        openVictoryModal();
      }
    } else if (player.x < -2) {
      if (roomIndex === 0) {
        // Left door on Room 0 leads to Level Select Hub!
        enterRoom(-1, "right");
      } else if (roomIndex > 0) {
        enterRoom(roomIndex - 1, "right");
      } else {
        player.x = PLAYER_R;
        player.vx = 0;
      }
    }
  }

  // =========================================================================
  // RENDERING (Lint aesthetic)
  // =========================================================================
  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    grad.addColorStop(0, "#70867f");
    grad.addColorStop(0.55, "#677c74");
    grad.addColorStop(1, "#5c6e62");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }

  function drawSolids(room) {
    // Fill all solids first so seams blend cleanly, then outline
    ctx.fillStyle = "#3c3f34";
    for (const s of room.solids) {
      ctx.fillRect(s.x, s.y, s.w, s.h);
    }

    ctx.strokeStyle = "#0d0e0b";
    ctx.lineWidth = 2.5;
    for (const s of room.solids) {
      ctx.strokeRect(s.x + 1, s.y + 1, s.w - 2, s.h - 2);
    }
  }

  function drawArrow(a) {
    ctx.save();
    ctx.translate(a.x, a.y);
    if (a.dir === "up") ctx.rotate(-Math.PI / 2);
    else if (a.dir === "left") ctx.rotate(Math.PI);
    else if (a.dir === "down") ctx.rotate(Math.PI / 2);

    ctx.beginPath();
    ctx.moveTo(-36, -13);
    ctx.lineTo(18, -13);
    ctx.lineTo(34, 0);
    ctx.lineTo(18, 13);
    ctx.lineTo(-36, 13);
    ctx.closePath();

    ctx.fillStyle = "#5f6554";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#0d0e0b";
    ctx.stroke();
    ctx.restore();
  }

  function drawTrampolines() {
    for (const t of trampolinesState) {
      const squash = t.compression * 4;
      const y = t.y + squash;
      const h = Math.max(4, t.h - squash);

      // Dark base recess
      ctx.fillStyle = "#191b16";
      ctx.fillRect(t.x - 1, t.y + t.h - 3, t.w + 2, 4);

      // White/light-grey spring pad (like Lint screenshots)
      const grad = ctx.createLinearGradient(t.x, y, t.x, y + h);
      grad.addColorStop(0, "#f5f7f5");
      grad.addColorStop(0.65, "#cfd6d2");
      grad.addColorStop(1, "#9aa39e");
      ctx.fillStyle = grad;
      ctx.fillRect(t.x, y, t.w, h);

      ctx.strokeStyle = "#0d0e0b";
      ctx.lineWidth = 2;
      ctx.strokeRect(t.x, y, t.w, h);
    }
  }

  function drawSpikes(room) {
    ctx.fillStyle = "#d5dbd6";
    ctx.strokeStyle = "#0d0e0b";
    ctx.lineWidth = 1.8;

    for (const sp of room.spikes) {
      const toothW = 14;
      const count = Math.max(1, Math.round(sp.w / toothW));
      const actualW = sp.w / count;

      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const x0 = sp.x + i * actualW;
        const xMid = x0 + actualW / 2;
        const x1 = x0 + actualW;
        if (sp.dir === "up") {
          ctx.moveTo(x0, sp.y + sp.h);
          ctx.lineTo(xMid, sp.y);
          ctx.lineTo(x1, sp.y + sp.h);
        } else {
          ctx.moveTo(x0, sp.y);
          ctx.lineTo(xMid, sp.y + sp.h);
          ctx.lineTo(x1, sp.y);
        }
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawMovers() {
    for (const m of moversState) {
      if (m.kind === "pusher") {
        // Track rail behind mover
        ctx.save();
        ctx.strokeStyle = "rgba(15, 17, 14, 0.35)";
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(m.ax + m.w / 2, m.ay + m.h / 2);
        ctx.lineTo(m.bx + m.w / 2, m.by + m.h / 2);
        ctx.stroke();
        ctx.restore();

        // Pusher block body (distinct olive-steel color)
        ctx.fillStyle = "#525747";
        ctx.fillRect(m.cx, m.cy, m.w, m.h);

        // Subtle inner bevel stripes
        ctx.fillStyle = "#45493b";
        ctx.fillRect(m.cx + 5, m.cy + 5, m.w - 10, m.h - 10);

        ctx.strokeStyle = "#0d0e0b";
        ctx.lineWidth = 2.2;
        ctx.strokeRect(m.cx + 1, m.cy + 1, m.w - 2, m.h - 2);
      } else if (m.kind === "hazard") {
        // Track rail
        ctx.save();
        ctx.strokeStyle = "rgba(15, 17, 14, 0.3)";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(m.ax + m.w / 2, m.ay + m.h / 2);
        ctx.lineTo(m.bx + m.w / 2, m.by + m.h / 2);
        ctx.stroke();
        ctx.restore();

        // Spinning spiky saw / danger orb
        const cx = m.cx + m.w / 2;
        const cy = m.cy + m.h / 2;
        const outerR = m.w * 0.56;
        const innerR = m.w * 0.34;
        const teeth = 8;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(m.angle);
        ctx.beginPath();
        for (let i = 0; i < teeth * 2; i++) {
          const r = i % 2 === 0 ? outerR : innerR;
          const a = (i * Math.PI) / teeth;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = "#262822";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#0a0b09";
        ctx.stroke();

        // Red/amber danger core
        ctx.beginPath();
        ctx.arc(0, 0, innerR * 0.55, 0, Math.PI * 2);
        ctx.fillStyle = "#c85245";
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawTitleRoomOverlay() {
    // Hand-drawn chunky "Lint" logo (inspired by screenshot 1)
    ctx.save();
    ctx.translate(78, 128);
    ctx.font = "900 94px 'Trebuchet MS', 'Arial Black', sans-serif";
    ctx.lineJoin = "round";

    // Slight quirky tilt per letter
    const letters = [
      { ch: "L", x: 0, y: 0, rot: -0.05 },
      { ch: "i", x: 64, y: 2, rot: 0.03 },
      { ch: "n", x: 100, y: 4, rot: -0.03 },
      { ch: "t", x: 168, y: 2, rot: 0.04 },
    ];
    for (const l of letters) {
      ctx.save();
      ctx.translate(l.x, l.y);
      ctx.rotate(l.rot);
      ctx.lineWidth = 10;
      ctx.strokeStyle = "#0d0e0b";
      ctx.strokeText(l.ch, 0, 0);
      ctx.fillStyle = "#3f4239";
      ctx.fillText(l.ch, 0, 0);
      ctx.restore();
    }
    ctx.restore();

    // Controls panel on the right dark solid block (x: 430..800, y: 40..400)
    const cx = 468;
    ctx.fillStyle = "#e8ede6";
    ctx.font = "15px 'Trebuchet MS', sans-serif";

    drawKeyIcon(cx, 92, "↑");
    ctx.fillText("jump / double jump", cx + 32, 108);

    drawKeyIcon(cx, 126, "←");
    ctx.fillText("move left", cx + 32, 142);

    drawKeyIcon(cx, 160, "→");
    ctx.fillText("move right", cx + 32, 176);

    drawKeyIcon(cx, 198, "✱");
    ctx.fillText("wall hang:", cx + 32, 212);
    ctx.fillStyle = "#c8d1c7";
    ctx.font = "13.5px 'Trebuchet MS', sans-serif";
    ctx.fillText("press ← / → against wall", cx + 32, 232);
    ctx.fillText("while in air, then jump", cx + 32, 250);

    // Subtle note about timer
    ctx.fillStyle = "#aab5aa";
    ctx.font = "12.5px 'Trebuchet MS', sans-serif";
    ctx.fillText("Sal por la derecha para empezar el tiempo →", cx, 366);

    // Subtle door sign near the left Level Select opening
    ctx.save();
    ctx.fillStyle = "#e8ede6";
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillText("← NIVELES", 48, 224);
    ctx.restore();

    // "view highscores" arrow button (inspired by screenshot 1)
    const b = uiHitboxes.viewHighscores;
    const hovered = pointInRect(mousePos.x, mousePos.y, b);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(b.x + b.w - 18, b.y);
    ctx.lineTo(b.x + b.w, b.y + b.h / 2);
    ctx.lineTo(b.x + b.w - 18, b.y + b.h);
    ctx.lineTo(b.x, b.y + b.h);
    ctx.closePath();
    ctx.fillStyle = hovered ? "#727966" : "#5e6453";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#0d0e0b";
    ctx.stroke();

    ctx.fillStyle = "#f2f5f0";
    ctx.font = "bold 14px 'Trebuchet MS', sans-serif";
    ctx.fillText("view highscores", b.x + 18, b.y + 24);
    ctx.restore();
  }

  function drawKeyIcon(x, y, symbol) {
    ctx.save();
    ctx.fillStyle = "#2b2e26";
    ctx.strokeStyle = "#d9e0d7";
    ctx.lineWidth = 1.5;
    ctx.fillRect(x, y, 22, 22);
    ctx.strokeRect(x, y, 22, 22);
    ctx.fillStyle = "#f2f6f0";
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(symbol, x + 11, y + 16);
    ctx.restore();
  }

  function drawOvum(cx, cy, r, opts) {
    const { completed, unlocked, label, subtitle, difficulty, isGoal } = opts;
    ctx.save();
    ctx.translate(cx, cy);

    // Outer translucent corona radiata halo (small organic bumps)
    const bumps = 12;
    ctx.fillStyle = !unlocked
      ? "rgba(200, 210, 205, 0.16)"
      : completed
      ? "rgba(200, 245, 215, 0.28)"
      : isGoal
      ? "rgba(255, 224, 236, 0.38)"
      : "rgba(255, 214, 228, 0.30)";
    for (let i = 0; i < bumps; i++) {
      const a = (i / bumps) * Math.PI * 2 + worldTime * 0.25;
      // Leave a gap if opened/completed
      if (completed && a % (Math.PI * 2) > 5.3) continue;
      const bx = Math.cos(a) * (r + 3);
      const by = Math.sin(a) * (r + 3);
      ctx.beginPath();
      ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Main ovum body
    const openStart = completed ? 0.32 : 0;
    const openEnd = completed ? Math.PI * 2 - 0.32 : Math.PI * 2;

    ctx.beginPath();
    if (completed) {
      // Opened membrane curving inward at the entry breach
      ctx.arc(0, 0, r, openStart, openEnd);
      ctx.quadraticCurveTo(r * 0.45, -r * 0.25, r * 0.45, 0);
      ctx.quadraticCurveTo(r * 0.45, r * 0.25, Math.cos(openStart) * r, Math.sin(openStart) * r);
    } else {
      ctx.arc(0, 0, r, 0, Math.PI * 2);
    }
    ctx.closePath();

    const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.15, 0, 0, r);
    if (!unlocked) {
      grad.addColorStop(0, "rgba(185, 195, 190, 0.55)");
      grad.addColorStop(1, "rgba(120, 130, 125, 0.55)");
    } else if (completed) {
      grad.addColorStop(0, "#eefaf0");
      grad.addColorStop(0.6, "#c6e9cf");
      grad.addColorStop(1, "#8fc5a2");
    } else {
      grad.addColorStop(0, "#fff5f8");
      grad.addColorStop(0.55, "#f5cad8");
      grad.addColorStop(1, "#df9cb3");
    }
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.lineWidth = unlocked ? 2.4 : 1.8;
    ctx.strokeStyle = unlocked ? "#0d0e0b" : "rgba(13, 14, 11, 0.45)";
    ctx.stroke();

    // Inner nucleus (when closed) OR mini sperm inside (when completed/opened!)
    if (completed) {
      // Draw a cute little sperm nestled inside the opened ovum!
      ctx.save();
      const wiggle = Math.sin(worldTime * 5) * 2.2;
      // Mini tail curving inside
      ctx.strokeStyle = "#0d0e0b";
      ctx.lineWidth = 3.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(2, 2);
      ctx.bezierCurveTo(-8, 6 + wiggle, -14, -4 - wiggle, -4, -12);
      ctx.stroke();

      ctx.strokeStyle = "#dce9ff";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(2, 2);
      ctx.bezierCurveTo(-8, 6 + wiggle, -14, -4 - wiggle, -4, -12);
      ctx.stroke();

      // Mini rigid sperm head inside
      ctx.translate(4, 2);
      ctx.rotate(-0.35);
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.5, 4, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#e8f2ff";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = "#0d0e0b";
      ctx.stroke();
      ctx.restore();
    } else {
      // Inner soft nucleus
      ctx.beginPath();
      ctx.arc(-3, -2, r * 0.42, 0, Math.PI * 2);
      ctx.fillStyle = !unlocked
        ? "rgba(220, 225, 222, 0.25)"
        : "rgba(255, 255, 255, 0.42)";
      ctx.fill();

      // Label inside ovum
      ctx.fillStyle = unlocked ? "#1d1a1c" : "rgba(235, 240, 236, 0.7)";
      ctx.font = unlocked ? "bold 18px 'Trebuchet MS', sans-serif" : "15px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(unlocked ? (label || "★") : "🔒", 0, 1);
    }

    // Labels above/below the floating ovum
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    if (label && !isGoal) {
      ctx.fillStyle = unlocked ? "#f5f8f3" : "rgba(220, 228, 222, 0.6)";
      ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
      ctx.fillText(completed ? `${subtitle} ✓` : subtitle, 0, -r - 12);

      if (difficulty) {
        ctx.fillStyle = unlocked ? "#ffe4a8" : "rgba(210, 215, 210, 0.5)";
        ctx.font = "11px 'Trebuchet MS', sans-serif";
        ctx.fillText(difficulty, 0, r + 17);
      }
    } else if (isGoal) {
      ctx.fillStyle = "#fff4f8";
      ctx.font = "bold 12.5px 'Trebuchet MS', sans-serif";
      ctx.fillText(completed ? "¡FECUNDADO! ✓" : "¡CHOCA PARA COMPLETAR!", 0, -r - 14);
    }

    ctx.restore();
  }

  function drawLevelSelectOverlay(room) {
    // Title banner
    ctx.save();
    ctx.fillStyle = "#f2f6f0";
    ctx.font = "bold 23px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("SELECCIÓN DE NIVELES", WIDTH / 2, 78);
    ctx.fillStyle = "#dce5de";
    ctx.font = "13px 'Trebuchet MS', sans-serif";
    ctx.fillText("Salta y choca contra un óvulo flotante para entrar al nivel", WIDTH / 2, 100);

    // Return to start label near right opening
    ctx.textAlign = "right";
    ctx.fillStyle = "#e8ede6";
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.fillText("INICIO →", WIDTH - 48, 224);
    ctx.restore();

    // Draw floating ova
    for (const ov of room.ova) {
      const oy = ov.y + Math.sin(worldTime * 2.2 + ov.phase) * 5.5;
      const completed = isLevelCompleted(ov.levelId);
      drawOvum(ov.x, oy, ov.r, {
        completed,
        unlocked: ov.unlocked,
        label: String(ov.levelId),
        subtitle: ov.title,
        difficulty: ov.difficulty,
        isGoal: false,
      });
    }

    // Locked toast feedback
    if (lockedToast) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, lockedToast.timer * 1.4);
      ctx.fillStyle = "#181a15";
      ctx.strokeStyle = "#dce5de";
      ctx.lineWidth = 1.5;
      ctx.font = "bold 12px 'Trebuchet MS', sans-serif";
      const tw = ctx.measureText(lockedToast.text).width + 18;
      ctx.fillRect(lockedToast.x - tw / 2, lockedToast.y - 20, tw, 24);
      ctx.strokeRect(lockedToast.x - tw / 2, lockedToast.y - 20, tw, 24);
      ctx.fillStyle = "#f2f6f0";
      ctx.textAlign = "center";
      ctx.fillText(lockedToast.text, lockedToast.x, lockedToast.y - 4);
      ctx.restore();
    }
  }

  function drawChallengeLevelOverlay(room) {
    if (room.goalOvum) {
      const go = room.goalOvum;
      const gy = go.y + Math.sin(worldTime * 2.5) * 5;
      drawOvum(go.x, gy, go.r, {
        completed: Boolean(challengeWinBanner),
        unlocked: true,
        label: "★",
        subtitle: "",
        difficulty: "",
        isGoal: true,
      });
    }

    if (challengeWinBanner) {
      ctx.save();
      ctx.fillStyle = "rgba(18, 21, 16, 0.82)";
      ctx.fillRect(WIDTH / 2 - 190, HEIGHT / 2 - 44, 380, 88);
      ctx.strokeStyle = "#f3cad8";
      ctx.lineWidth = 3;
      ctx.strokeRect(WIDTH / 2 - 190, HEIGHT / 2 - 44, 380, 88);

      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 24px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(challengeWinBanner.title, WIDTH / 2, HEIGHT / 2 - 4);
      ctx.fillStyle = "#cfe9d5";
      ctx.font = "13px 'Trebuchet MS', sans-serif";
      ctx.fillText("Volviendo a Selección de Niveles...", WIDTH / 2, HEIGHT / 2 + 24);
      ctx.restore();
    }
  }

  function drawFinalRoomFinishBanner() {
    const rx = WIDTH - 38;
    const open = ROOMS[roomIndex].rightOpen;
    // Checkered finish strip on right edge
    const sq = 12;
    const cols = 2;
    const rows = Math.ceil(open.h / sq);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        ctx.fillStyle = (r + c) % 2 === 0 ? "#f2f5f1" : "#1c1e19";
        ctx.fillRect(rx + c * sq, open.y + r * sq, sq, sq);
      }
    }
    ctx.save();
    ctx.fillStyle = "#f2f6f0";
    ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("META →", WIDTH - 48, open.y + 22);
    ctx.restore();
  }

  function drawPlayer() {
    if (player.dead) return;

    // 1. Flexible swimming tail (drawn behind rigid head)
    if (player.tail.length >= 2) {
      ctx.save();
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Outer dark outline pass (tapered from neck to tip)
      for (let i = 0; i < player.tail.length - 1; i++) {
        const a = player.tail[i];
        const b = player.tail[i + 1];
        const frac = i / (player.tail.length - 1);
        ctx.strokeStyle = "#0d0e0b";
        ctx.lineWidth = Math.max(2.0, (1 - frac) * 5.6 + 1.8);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      // Inner bright translucent white-blue core pass
      for (let i = 0; i < player.tail.length - 1; i++) {
        const a = player.tail[i];
        const b = player.tail[i + 1];
        const frac = i / (player.tail.length - 1);
        ctx.strokeStyle = frac < 0.35 ? "#e6efff" : "#c7d9ff";
        ctx.lineWidth = Math.max(0.9, (1 - frac) * 3.4 + 0.6);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Rigid streamlined head (matches physical collision hitbox)
    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.headAngle);
    ctx.scale(player.squashX, player.squashY);

    // Subtle neck collar connecting head to tail
    ctx.fillStyle = "#c9daff";
    ctx.strokeStyle = "#0d0e0b";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.rect(-10.5, -2.5, 4.5, 5);
    ctx.fill();
    ctx.stroke();

    // Streamlined oval/teardrop head shape
    ctx.beginPath();
    ctx.moveTo(11.5, 0);
    ctx.bezierCurveTo(11.5, -5.8, 2, -8.8, -5.5, -6.2);
    ctx.bezierCurveTo(-8.8, -5.0, -9.2, -2.4, -9.2, 0);
    ctx.bezierCurveTo(-9.2, 2.4, -8.8, 5.0, -5.5, 6.2);
    ctx.bezierCurveTo(2, 8.8, 11.5, 5.8, 11.5, 0);
    ctx.closePath();

    // Translucent luminous white-blue gradient (inspired by reference image)
    const grad = ctx.createRadialGradient(1, -1, 1.5, 0, 0, 12);
    grad.addColorStop(0, "#9ab5f0");
    grad.addColorStop(0.55, "#d8e6ff");
    grad.addColorStop(1, "#ffffff");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#0d0e0b";
    ctx.stroke();

    // Glossy upper rim highlight
    ctx.beginPath();
    ctx.ellipse(2.5, -3.3, 5.2, 1.6, -0.08, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(255, 255, 255, 0.72)";
    ctx.fill();

    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawHUD() {
    // Top-left music note icon (mute/unmute)
    ctx.save();
    ctx.fillStyle = audio.muted ? "#7d857b" : "#f2f5f0";
    ctx.font = "bold 22px 'Segoe UI Symbol', 'Trebuchet MS', sans-serif";
    ctx.fillText("♩", 14, 28);
    if (audio.muted) {
      ctx.strokeStyle = "#d96055";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(11, 10);
      ctx.lineTo(28, 30);
      ctx.stroke();
    }

    // Top-left "r" restart icon (shown on rooms >= 1 or challenge levels)
    if (roomIndex >= 1 || activeChallengeId !== null) {
      ctx.fillStyle = "#f2f5f0";
      ctx.font = "24px 'Trebuchet MS', sans-serif";
      ctx.fillText("r", 42, 27);
    }

    // Top-left back button when inside a Challenge Level
    if (activeChallengeId !== null) {
      ctx.fillStyle = "#dce5de";
      ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
      ctx.fillText("← Niveles", 72, 24);
    }

    // Room progress pill (subtle, centered top)
    if (activeChallengeId !== null) {
      const ch = getRoom(roomIndex);
      ctx.fillStyle = "rgba(242, 245, 240, 0.9)";
      ctx.font = "bold 13px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`${ch.name}  ${ch.difficulty}`, WIDTH / 2, 24);
    } else if (roomIndex === -1) {
      ctx.fillStyle = "rgba(242, 245, 240, 0.85)";
      ctx.font = "13px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("Selector de Niveles", WIDTH / 2, 24);
    } else if (roomIndex >= 1) {
      ctx.fillStyle = "rgba(242, 245, 240, 0.85)";
      ctx.font = "13px 'Trebuchet MS', sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(`Sala ${roomIndex} / ${ROOMS.length - 1} — ${ROOMS[roomIndex].name}`, WIDTH / 2, 24);
    }

    // Top-right timer (only in main Highscore speedrun mode, never in challenge levels)
    if (activeChallengeId === null && (timerStarted || roomIndex >= 1)) {
      ctx.textAlign = "right";
      ctx.fillStyle = "#f5f8f3";
      ctx.font = "bold 17px 'Consolas', 'Trebuchet MS', monospace";
      ctx.fillText(`time = ${elapsedTime.toFixed(2)}`, WIDTH - 14, 25);

      const best = getBestTime();
      if (best !== null) {
        ctx.fillStyle = "rgba(225, 235, 222, 0.72)";
        ctx.font = "11.5px 'Consolas', monospace";
        ctx.fillText(`best = ${best.toFixed(2)}`, WIDTH - 14, 38);
      }
    }
    ctx.restore();
  }

  function render() {
    const room = getRoom(roomIndex);
    drawBackground();
    drawSolids(room);

    for (const a of room.arrows) {
      drawArrow(a);
    }

    if (room.isTitleRoom) {
      drawTitleRoomOverlay();
    }

    if (room.isLevelSelect) {
      drawLevelSelectOverlay(room);
    }

    if (room.isChallengeLevel) {
      drawChallengeLevelOverlay(room);
    }

    if (room.isFinalRoom) {
      drawFinalRoomFinishBanner();
    }

    drawTrampolines();
    drawSpikes(room);
    drawMovers();
    drawPlayer();
    drawParticles();

    if (screenFlash > 0) {
      ctx.fillStyle = `rgba(210, 75, 65, ${screenFlash * 1.4})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    drawHUD();
  }

  // =========================================================================
  // MAIN LOOP
  // =========================================================================
  initRoomObjects(0);
  resetTail();

  let lastTs = performance.now();
  function loop(ts) {
    const dt = Math.min(0.033, (ts - lastTs) / 1000);
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();
