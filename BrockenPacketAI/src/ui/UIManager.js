/**
 * UIManager.js
 * HUD estilo arcade, menú principal, interfaz del mapa de mundos,
 * modales de nivel completado / game over y etiquetas flotantes 2D proyectadas desde 3D.
 */
(function (global) {
  'use strict';

  const App = (global.ClasificadorApp = global.ClasificadorApp || {});

  class UIManager {
    constructor(options) {
      this.storage = options.storage;
      this.callbacks = options.callbacks || {};

      // Referencias DOM
      this.container = document.getElementById('game-container');
      this.feedbackLayer = document.getElementById('floating-feedback');
      this.transitionCurtain = document.getElementById('scene-transition');

      // Controles superiores globales
      this.btnTopBack = document.getElementById('btn-top-back');
      this.btnCamera = document.getElementById('btn-camera');
      this.btnSound = document.getElementById('btn-sound');
      this.btnMusic = document.getElementById('btn-music');

      // Menú Principal
      this.menuOverlay = document.getElementById('menu-overlay');
      this.menuHighscore = document.getElementById('menu-highscore');
      this.menuTotalMoney = document.getElementById('menu-total-money');
      this.menuTotalStars = document.getElementById('menu-total-stars');
      this.btnPlayStory = document.getElementById('btn-play-story');

      // UI del Mapa de Mundos
      this.worldMapUI = document.getElementById('world-map-ui');
      this.worldBannerCode = document.getElementById('world-banner-code');
      this.worldBannerName = document.getElementById('world-banner-name');
      this.worldStarsCount = document.getElementById('world-stars-count');
      this.btnMapMenu = document.getElementById('btn-map-menu');
      this.btnSwitchWorld = document.getElementById('btn-switch-world');
      this.mapNodeId = document.getElementById('map-node-id');
      this.mapNodeTitle = document.getElementById('map-node-title');
      this.mapNodeDesc = document.getElementById('map-node-desc');
      this.mapNodeGoal = document.getElementById('map-node-goal');
      this.mapNodeStars = document.getElementById('map-node-stars');
      this.btnEnterLevel = document.getElementById('btn-enter-level');
      this.btnMapPrev = document.getElementById('btn-map-prev');
      this.btnMapNext = document.getElementById('btn-map-next');

      // HUD de Juego
      this.hud = document.getElementById('hud');
      this.hudLevelTag = document.getElementById('hud-level-tag');
      this.hudLost = document.getElementById('hud-lost');
      this.hudMoney = document.getElementById('hud-money');
      this.hudHighscore = document.getElementById('hud-highscore');
      this.hudGoalWrap = document.getElementById('hud-goal-wrap');
      this.hudGoalText = document.getElementById('hud-goal-text');
      this.hudGoalFill = document.getElementById('hud-goal-fill');
      this.hudSpeedPill = document.getElementById('hud-speed-pill');
      this.bottomBar = document.getElementById('bottom-bar');
      this.hintPill = document.getElementById('hint-pill');

      // Modal Resultado (LEVEL_COMPLETE / GAME_OVER)
      this.resultModal = document.getElementById('result-modal');
      this.resultBadge = document.getElementById('result-badge');
      this.resultTitle = document.getElementById('result-title');
      this.resultDesc = document.getElementById('result-desc');
      this.resultStarsRow = document.getElementById('result-stars-row');
      this.resultMoney = document.getElementById('result-money');
      this.resultSorted = document.getElementById('result-sorted');
      this.resultHighscore = document.getElementById('result-highscore');
      this.resultUnlockBanner = document.getElementById('result-unlock-banner');
      this.btnResultPrimary = document.getElementById('btn-result-primary');
      this.btnResultSecondary = document.getElementById('btn-result-secondary');
      this.btnResultMenu = document.getElementById('btn-result-menu');

      this.bindEvents();
    }

    bindEvents() {
      this.btnPlayStory.addEventListener('click', () => this.callbacks.onOpenWorldMap && this.callbacks.onOpenWorldMap());

      document.querySelectorAll('.arcade-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const modeId = btn.dataset.arcadeMode;
          if (this.callbacks.onStartArcade) this.callbacks.onStartArcade(modeId);
        });
      });

      this.btnMapMenu.addEventListener('click', () => this.callbacks.onBackToMenu && this.callbacks.onBackToMenu());
      this.btnSwitchWorld.addEventListener('click', () => this.callbacks.onSwitchWorld && this.callbacks.onSwitchWorld());
      this.btnEnterLevel.addEventListener('click', () => this.callbacks.onEnterSelectedLevel && this.callbacks.onEnterSelectedLevel());
      this.btnMapPrev.addEventListener('click', () => this.callbacks.onMapStep && this.callbacks.onMapStep(-1));
      this.btnMapNext.addEventListener('click', () => this.callbacks.onMapStep && this.callbacks.onMapStep(1));

      this.btnTopBack.addEventListener('click', () => this.callbacks.onTopBack && this.callbacks.onTopBack());
      this.btnCamera.addEventListener('click', () => this.callbacks.onCycleCamera && this.callbacks.onCycleCamera());
      this.btnSound.addEventListener('click', () => this.callbacks.onToggleSound && this.callbacks.onToggleSound());
      this.btnMusic.addEventListener('click', () => this.callbacks.onToggleMusic && this.callbacks.onToggleMusic());

      document.querySelectorAll('.piston-btn').forEach((btn) => {
        btn.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          const key = btn.dataset.key;
          this.flashPistonButton(key);
          if (this.callbacks.onTriggerPiston) this.callbacks.onTriggerPiston(key);
        });
      });

      this.btnResultPrimary.addEventListener('click', () => this.callbacks.onResultPrimary && this.callbacks.onResultPrimary());
      this.btnResultSecondary.addEventListener('click', () => this.callbacks.onResultSecondary && this.callbacks.onResultSecondary());
      this.btnResultMenu.addEventListener('click', () => this.callbacks.onBackToMenu && this.callbacks.onBackToMenu());
    }

    flashPistonButton(key) {
      const btnEl = document.querySelector(`.piston-btn[data-key="${key.toLowerCase()}"]`);
      if (btnEl) {
        btnEl.classList.add('pressed');
        setTimeout(() => btnEl.classList.remove('pressed'), 130);
      }
    }

    setSoundIcon(enabled) {
      this.btnSound.textContent = enabled ? '🔊 Sonido' : '🔇 Silencio';
    }

    setMusicIcon(enabled) {
      this.btnMusic.textContent = enabled ? '🎵 Música: ON' : '🎵 Música: OFF';
    }

    playTransition(midCallback) {
      this.transitionCurtain.classList.add('active');
      setTimeout(() => {
        if (midCallback) midCallback();
        setTimeout(() => {
          this.transitionCurtain.classList.remove('active');
        }, 90);
      }, 220);
    }

    // --- Sincronización de vistas según StateManager ---
    showState(stateName, payload = {}) {
      const S = App.STATES;

      this.menuOverlay.classList.toggle('hidden', stateName !== S.MENU);
      this.worldMapUI.style.display = stateName === S.WORLD_MAP ? 'block' : 'none';
      this.hud.style.display = stateName === S.PLAYING ? 'flex' : 'none';
      this.bottomBar.style.display = stateName === S.PLAYING ? 'flex' : 'none';
      this.resultModal.classList.toggle('hidden', stateName !== S.LEVEL_COMPLETE && stateName !== S.GAME_OVER);

      // Controles superiores
      this.btnCamera.style.display = stateName === S.WORLD_MAP ? 'none' : 'inline-flex';
      this.btnTopBack.style.display = stateName === S.PLAYING ? 'inline-flex' : 'none';
      if (stateName === S.PLAYING) {
        this.btnTopBack.textContent = payload.modeType === 'story' ? '🗺️ Mapa' : '🏠 Menú';
      }

      if (stateName === S.MENU) {
        this.refreshMenuStats();
      } else if (stateName === S.LEVEL_COMPLETE) {
        this.renderLevelComplete(payload);
      } else if (stateName === S.GAME_OVER) {
        this.renderGameOver(payload);
      }
    }

    refreshMenuStats() {
      const maxStars = App.LevelConfig.ALL_LEVELS.length * 3;
      this.menuHighscore.textContent = `${this.storage.getHighScore()} €`;
      this.menuTotalMoney.textContent = `${this.storage.getTotalMoney()} €`;
      this.menuTotalStars.textContent = `${this.storage.getTotalStars()} / ${maxStars} ★`;
    }

    updateWorldMapHeader(worldConfig) {
      this.worldBannerCode.textContent = worldConfig.code;
      this.worldBannerName.textContent = worldConfig.name;
      const earned = this.storage.getWorldStars(worldConfig.id);
      const maxWorldStars = worldConfig.levels.length * 3;
      this.worldStarsCount.textContent = `★ ${earned} / ${maxWorldStars}`;

      const otherWorldId = worldConfig.id === 1 ? 2 : 1;
      const otherWorld = App.LevelConfig.getWorldById(otherWorldId);
      const otherUnlocked = this.storage.isWorldUnlocked(otherWorldId);
      this.btnSwitchWorld.textContent = otherUnlocked
        ? `🌍 ${otherWorld.code}`
        : `🔒 ${otherWorld.code}`;
      this.btnSwitchWorld.title = otherUnlocked
        ? `Cambiar a ${otherWorld.code}: ${otherWorld.name}`
        : `Completa el nivel 1-5 para desbloquear ${otherWorld.code}`;
    }

    updateSelectedMapNode(level) {
      const stars = this.storage.getLevelStars(level.id);
      const unlocked = this.storage.isLevelUnlocked(level.id);

      this.mapNodeId.textContent = level.isBoss ? `👑 JEFE ${level.id}` : `NIVEL ${level.id}`;
      this.mapNodeTitle.textContent = level.name;
      this.mapNodeDesc.textContent = level.description;
      this.mapNodeGoal.textContent = `Objetivo: ${level.targetMoney} €`;

      let starsHtml = '';
      for (let i = 0; i < 3; i++) {
        starsHtml += `<span class="mini-star ${i < stars ? 'earned' : ''}">★</span>`;
      }
      this.mapNodeStars.innerHTML = starsHtml;

      this.btnEnterLevel.disabled = !unlocked;
      this.btnEnterLevel.textContent = unlocked ? '▶ ENTRAR AL NIVEL' : '🔒 BLOQUEADO';
    }

    updateGameplayHUD(data) {
      const { modeType, config, money, lostPackages, maxLost, combo, speedLabel, flashType } = data;
      const infinite = config && config.infinite;

      if (modeType === 'story' && config) {
        this.hudLevelTag.textContent = `${config.isBoss ? '👑 ' : ''}NIVEL ${config.id} · ${config.name.toUpperCase()}`;
        this.hudGoalWrap.style.display = 'flex';
        const pct = Math.min(100, Math.round((money / config.targetMoney) * 100));
        this.hudGoalText.textContent = `Objetivo: ${money} / ${config.targetMoney} €`;
        this.hudGoalFill.style.width = `${pct}%`;
        this.hintPill.textContent = config.hint || 'Pulsa Q, W, E o toca los pistones para clasificar';
      } else if (config) {
        this.hudLevelTag.textContent = config.badge || 'MODO ARCADE';
        this.hudGoalWrap.style.display = 'none';
        this.hintPill.textContent = 'Pulsa Q (Azul), W (Rojo), E (Verde) o toca los pistones';
      }

      this.hudLost.textContent = infinite
        ? `Paquetes perdidos: ${lostPackages} / ∞`
        : `Paquetes perdidos: ${lostPackages} / ${maxLost}`;

      this.hudMoney.textContent = combo >= 3
        ? `Dinero: ${money} €  🔥x${combo}`
        : `Dinero: ${money} €`;

      this.hudHighscore.textContent = `HighScore: ${this.storage.getHighScore()} €`;

      if (config && config.variableSpeed) {
        this.hudSpeedPill.style.display = 'inline-block';
        this.updateSpeedBadge(speedLabel);
      } else {
        this.hudSpeedPill.style.display = 'none';
      }

      if (flashType === 'money') {
        this.hudMoney.classList.remove('pop');
        void this.hudMoney.offsetWidth;
        this.hudMoney.classList.add('pop');
        setTimeout(() => this.hudMoney.classList.remove('pop'), 220);
      } else if (flashType === 'lost') {
        this.hudLost.classList.remove('danger');
        void this.hudLost.offsetWidth;
        this.hudLost.classList.add('danger');
        setTimeout(() => this.hudLost.classList.remove('danger'), 280);
      }
    }

    updateSpeedBadge(speedLabel) {
      this.hudSpeedPill.textContent = `⚡ Cinta: ${speedLabel}`;
      this.hudSpeedPill.className = 'speed-pill ' + speedLabel.toLowerCase();
    }

    renderLevelComplete(payload) {
      const { level, money, sortedCount, stars, unlockedNext, nextLevelId } = payload;

      this.resultBadge.textContent = `NIVEL ${level.id} COMPLETADO`;
      this.resultTitle.textContent = '¡EXCELENTE TURNO!';
      this.resultDesc.textContent = stars === 3
        ? '¡Clasificación perfecta sin ningún paquete perdido!'
        : `Objetivo de ${level.targetMoney} € alcanzado con éxito.`;

      this.resultStarsRow.style.display = 'flex';
      this.resultStarsRow.innerHTML = [0, 1, 2]
        .map((i) => `<span class="big-star ${i < stars ? 'earned' : ''}" style="animation-delay:${i * 120}ms">★</span>`)
        .join('');

      this.resultMoney.textContent = `${money} €`;
      this.resultSorted.textContent = `${sortedCount}`;
      this.resultHighscore.textContent = `${this.storage.getHighScore()} €`;

      if (unlockedNext && nextLevelId) {
        this.resultUnlockBanner.style.display = 'block';
        this.resultUnlockBanner.textContent = `🔓 ¡Nivel ${nextLevelId} desbloqueado!`;
      } else {
        this.resultUnlockBanner.style.display = 'none';
      }

      this.btnResultPrimary.textContent = nextLevelId ? `▶ SIGUIENTE (${nextLevelId})` : '🗺️ VOLVER AL MAPA';
      this.btnResultSecondary.style.display = 'block';
      this.btnResultSecondary.textContent = '🗺️ Mapa de Mundos';
    }

    renderGameOver(payload) {
      const { modeType, config, money, sortedCount } = payload;

      this.resultBadge.textContent = modeType === 'story' && config
        ? `NIVEL ${config.id} · ${config.name.toUpperCase()}`
        : (config && config.badge) || 'TURNO TERMINADO';
      this.resultTitle.textContent = '¡TURNO TERMINADO!';
      this.resultDesc.textContent = 'Se han perdido 3 paquetes en la línea de montaje. ¡Inténtalo de nuevo!';

      this.resultStarsRow.style.display = 'none';
      this.resultUnlockBanner.style.display = 'none';

      this.resultMoney.textContent = `${money} €`;
      this.resultSorted.textContent = `${sortedCount}`;
      this.resultHighscore.textContent = `${this.storage.getHighScore()} €`;

      this.btnResultPrimary.textContent = '↻ REINTENTAR';
      this.btnResultSecondary.style.display = modeType === 'story' ? 'block' : 'none';
      this.btnResultSecondary.textContent = '🗺️ Volver al Mapa';
    }

    showFloatingText(ndcX, ndcY, text, colorCss) {
      const x = (ndcX * 0.5 + 0.5) * this.container.clientWidth;
      const y = (-ndcY * 0.5 + 0.5) * this.container.clientHeight;

      const label = document.createElement('div');
      label.className = 'float-label';
      label.textContent = text;
      label.style.left = `${x}px`;
      label.style.top = `${y}px`;
      label.style.color = colorCss;
      this.feedbackLayer.appendChild(label);

      setTimeout(() => label.remove(), 950);
    }
  }

  App.UIManager = UIManager;
})(window);
