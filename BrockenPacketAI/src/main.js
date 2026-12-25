/**
 * main.js
 * Punto de entrada de "Clasificador Express 3D".
 * Conecta Renderer Three.js, StateManager, WorldMapScene, FactoryGameplayScene, UIManager, Audio y Storage.
 */
(function (global) {
  'use strict';

  const App = (global.ClasificadorApp = global.ClasificadorApp || {});

  function bootstrap() {
    const container = document.getElementById('game-container');
    const S = App.STATES;

    // 1. Renderer WebGL compartido
    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.insertBefore(renderer.domElement, container.firstChild);

    // 2. Servicios base
    const storage = new App.StorageManager();
    const audio = new App.AudioManager();
    const stateManager = new App.StateManager();

    let currentSessionMeta = { modeType: 'demo', config: null };
    let lastResultPayload = null;

    // 3. UIManager
    const ui = new App.UIManager({
      storage,
      callbacks: {
        onOpenWorldMap: () => openWorldMap(storage.data.lastWorldId || 1),
        onStartArcade: (modeId) => startArcadeMode(modeId),
        onBackToMenu: () => goToMenu(),
        onSwitchWorld: () => handleSwitchWorld(),
        onEnterSelectedLevel: () => worldMapScene.enterSelectedLevel(),
        onMapStep: (delta) => worldMapScene.moveSelectionStep(delta),
        onTopBack: () => {
          if (currentSessionMeta.modeType === 'story') {
            openWorldMap(currentSessionMeta.config.worldId);
          } else {
            goToMenu();
          }
        },
        onCycleCamera: () => factoryScene.cycleCamera(),
        onToggleSound: () => {
          const enabled = audio.toggleSound();
          ui.setSoundIcon(enabled);
        },
        onToggleMusic: () => {
          const enabled = audio.toggleMusic();
          ui.setMusicIcon(enabled);
        },
        onTriggerPiston: (key) => factoryScene.triggerPiston(key),
        onResultPrimary: () => handleResultPrimary(),
        onResultSecondary: () => {
          const targetWorld = (lastResultPayload && lastResultPayload.level && lastResultPayload.level.worldId)
            || (currentSessionMeta.config && currentSessionMeta.config.worldId)
            || 1;
          openWorldMap(targetWorld);
        }
      }
    });

    // 4. Escena 3D de Fábrica (Gameplay + Demo Menú)
    const factoryScene = new App.FactoryGameplayScene({
      audio,
      onHudUpdate: (data) => {
        if (data.modeType === 'arcade' && data.config && !data.config.infinite) {
          storage.updateHighScore(data.money);
        }
        ui.updateGameplayHUD(data);
      },
      onFloatingText: (nx, ny, text, color) => ui.showFloatingText(nx, ny, text, color),
      onSpeedStateChange: (label) => ui.updateSpeedBadge(label),
      onLevelComplete: (summary) => {
        const res = storage.recordLevelCompletion(summary.level.id, summary.money, summary.stars);
        lastResultPayload = { ...summary, ...res };
        stateManager.transition(S.LEVEL_COMPLETE, lastResultPayload);
      },
      onGameOver: (summary) => {
        if (summary.modeType === 'arcade' && summary.config && !summary.config.infinite) {
          storage.updateHighScore(summary.money);
          storage.addMoney(summary.money);
        }
        lastResultPayload = summary;
        stateManager.transition(S.GAME_OVER, summary);
      }
    });

    // 5. Escena 3D de Mapa de Mundos estilo Diorama
    const worldMapScene = new App.WorldMapScene({
      storage,
      audio,
      onNodeSelected: (level) => ui.updateSelectedMapNode(level),
      onEnterLevel: (level) => startStoryLevel(level)
    });

    // Sincronizar aspect ratio inicial
    factoryScene.onResize(container.clientWidth, container.clientHeight);
    worldMapScene.onResize(container.clientWidth, container.clientHeight);

    // 6. Suscripción de StateManager
    stateManager.subscribe((nextState, prevState, payload) => {
      ui.showState(nextState, payload);
      if (nextState === S.MENU) {
        audio.startMusic('map');
      } else if (nextState === S.WORLD_MAP) {
        audio.startMusic('map');
      } else if (nextState === S.PLAYING) {
        const isNight = factoryScene.theme === 'night';
        audio.startMusic(isNight ? 'factory_night' : 'factory_day');
      }
    });

    // --- Navegación entre pantallas ---
    function goToMenu() {
      currentSessionMeta = { modeType: 'demo', config: null };
      ui.playTransition(() => {
        factoryScene.startDemo();
        stateManager.transition(S.MENU);
      });
    }

    function openWorldMap(worldId = 1) {
      audio.init();
      ui.playTransition(() => {
        worldMapScene.loadWorld(worldId);
        worldMapScene.refreshProgress();
        ui.updateWorldMapHeader(worldMapScene.worldConfig);
        ui.updateSelectedMapNode(worldMapScene.getSelectedLevel());
        stateManager.transition(S.WORLD_MAP, { worldId });
      });
    }

    function handleSwitchWorld() {
      const nextWorldId = worldMapScene.worldId === 1 ? 2 : 1;
      if (!storage.isWorldUnlocked(nextWorldId)) {
        audio.playLocked();
        ui.showFloatingText(0, 0.35, '🔒 Completa el Nivel 1-5 para desbloquear Mundo 2', '#fbbf24');
        return;
      }
      audio.playNodeSelect();
      openWorldMap(nextWorldId);
    }

    function startStoryLevel(level) {
      audio.init();
      currentSessionMeta = { modeType: 'story', config: level };
      ui.playTransition(() => {
        factoryScene.startLevel(level);
        stateManager.transition(S.PLAYING, currentSessionMeta);
      });
    }

    function startArcadeMode(modeId) {
      audio.init();
      const modeCfg = App.LevelConfig.ARCADE_MODES[modeId] || App.LevelConfig.ARCADE_MODES.normal;
      currentSessionMeta = { modeType: 'arcade', config: modeCfg };
      ui.playTransition(() => {
        factoryScene.startArcade(modeCfg);
        stateManager.transition(S.PLAYING, currentSessionMeta);
      });
    }

    function handleResultPrimary() {
      if (stateManager.is(S.LEVEL_COMPLETE)) {
        if (lastResultPayload && lastResultPayload.nextLevelId) {
          const nextLv = App.LevelConfig.getLevelById(lastResultPayload.nextLevelId);
          startStoryLevel(nextLv);
        } else {
          openWorldMap(worldMapScene.worldId);
        }
      } else if (stateManager.is(S.GAME_OVER)) {
        if (currentSessionMeta.modeType === 'story') {
          startStoryLevel(currentSessionMeta.config);
        } else if (currentSessionMeta.modeType === 'arcade') {
          startArcadeMode(currentSessionMeta.config.id);
        }
      }
    }

    // --- Controles de teclado ---
    global.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();

      if (stateManager.is(S.PLAYING)) {
        if (key === 'q' || key === 'w' || key === 'e') {
          ui.flashPistonButton(key);
          factoryScene.triggerPiston(key);
        } else if (key === 'escape') {
          if (currentSessionMeta.modeType === 'story') {
            openWorldMap(currentSessionMeta.config.worldId);
          } else {
            goToMenu();
          }
        }
      } else if (stateManager.is(S.WORLD_MAP)) {
        if (key === 'arrowright' || key === 'd' || key === 'arrowup' || key === 'w') {
          worldMapScene.moveSelectionStep(1);
        } else if (key === 'arrowleft' || key === 'a' || key === 'arrowdown' || key === 's') {
          worldMapScene.moveSelectionStep(-1);
        } else if (key === 'enter' || key === ' ') {
          e.preventDefault();
          worldMapScene.enterSelectedLevel();
        } else if (key === 'escape') {
          goToMenu();
        }
      } else if (stateManager.is(S.LEVEL_COMPLETE) || stateManager.is(S.GAME_OVER)) {
        if (key === 'enter' || key === ' ') {
          e.preventDefault();
          handleResultPrimary();
        }
      }
    });

    // --- Interacción directa con el canvas 3D (pistones y nodos del mapa) ---
    renderer.domElement.addEventListener('pointerdown', (e) => {
      const rect = renderer.domElement.getBoundingClientRect();
      const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      if (stateManager.is(S.PLAYING)) {
        const hitKey = factoryScene.handlePointerDown(ndcX, ndcY);
        if (hitKey) ui.flashPistonButton(hitKey);
      } else if (stateManager.is(S.WORLD_MAP)) {
        worldMapScene.handlePointerDown(ndcX, ndcY);
      }
    });

    // --- Redimensionado responsivo ---
    global.addEventListener('resize', () => {
      const w = container.clientWidth;
      const h = container.clientHeight;
      renderer.setSize(w, h);
      factoryScene.onResize(w, h);
      worldMapScene.onResize(w, h);
    });

    // --- Bucle de renderizado ---
    const clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);

      if (stateManager.is(S.WORLD_MAP)) {
        worldMapScene.update(dt);
        worldMapScene.render(renderer);
      } else {
        factoryScene.update(dt);
        factoryScene.render(renderer);
      }
    }

    // Estado inicial: Menú Principal sobre fábrica viva en modo demo
    factoryScene.startDemo();
    stateManager.transition(S.MENU);
    ui.setSoundIcon(true);
    ui.setMusicIcon(false);
    animate();
  }

  global.addEventListener('DOMContentLoaded', bootstrap);
})(window);
