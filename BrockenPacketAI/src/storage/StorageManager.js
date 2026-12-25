/**
 * StorageManager.js
 * Persistencia en localStorage para récords, dinero acumulado, niveles desbloqueados y estrellas.
 */
(function (global) {
  'use strict';

  const App = (global.ClasificadorApp = global.ClasificadorApp || {});

  const STORAGE_KEY = 'clasificador_express_3d_save_v1';
  const LEGACY_HIGHSCORE_KEY = 'factory_sorter_highscore';

  function createDefaultData() {
    const legacyHigh = parseInt(localStorage.getItem(LEGACY_HIGHSCORE_KEY) || '0', 10) || 0;
    return {
      highScore: legacyHigh,
      totalMoney: 0,
      unlockedLevels: ['1-1'],
      levelStars: {},     // { '1-1': 3, ... }
      levelBestMoney: {}, // { '1-1': 125, ... }
      lastWorldId: 1,
      lastNodeByWorld: { 1: '1-1', 2: '2-1' }
    };
  }

  class StorageManager {
    constructor() {
      this.data = this.load();
    }

    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return createDefaultData();
        const parsed = JSON.parse(raw);
        const def = createDefaultData();
        return {
          ...def,
          ...parsed,
          unlockedLevels: Array.isArray(parsed.unlockedLevels) && parsed.unlockedLevels.length > 0
            ? parsed.unlockedLevels
            : ['1-1'],
          levelStars: parsed.levelStars || {},
          levelBestMoney: parsed.levelBestMoney || {},
          lastNodeByWorld: { ...def.lastNodeByWorld, ...(parsed.lastNodeByWorld || {}) }
        };
      } catch (err) {
        return createDefaultData();
      }
    }

    save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
        localStorage.setItem(LEGACY_HIGHSCORE_KEY, String(this.data.highScore));
      } catch (err) {
        // Ignorar errores de cuota/modo privado
      }
    }

    getHighScore() {
      return this.data.highScore;
    }

    getTotalMoney() {
      return this.data.totalMoney;
    }

    updateHighScore(score) {
      if (score > this.data.highScore) {
        this.data.highScore = score;
        this.save();
        return true;
      }
      return false;
    }

    addMoney(amount) {
      if (amount > 0) {
        this.data.totalMoney += amount;
        this.save();
      }
    }

    isLevelUnlocked(levelId) {
      return this.data.unlockedLevels.includes(levelId);
    }

    unlockLevel(levelId) {
      if (levelId && !this.data.unlockedLevels.includes(levelId)) {
        this.data.unlockedLevels.push(levelId);
        this.save();
        return true;
      }
      return false;
    }

    getLevelStars(levelId) {
      return this.data.levelStars[levelId] || 0;
    }

    getLevelBestMoney(levelId) {
      return this.data.levelBestMoney[levelId] || 0;
    }

    getTotalStars() {
      return Object.values(this.data.levelStars).reduce((sum, s) => sum + s, 0);
    }

    getWorldStars(worldId) {
      const world = App.LevelConfig.getWorldById(worldId);
      return world.levels.reduce((sum, lv) => sum + this.getLevelStars(lv.id), 0);
    }

    isWorldUnlocked(worldId) {
      if (worldId === 1) return true;
      const world = App.LevelConfig.getWorldById(worldId);
      return world.levels.some((lv) => this.isLevelUnlocked(lv.id));
    }

    recordLevelCompletion(levelId, moneyEarned, starsEarned) {
      const prevStars = this.data.levelStars[levelId] || 0;
      if (starsEarned > prevStars) {
        this.data.levelStars[levelId] = starsEarned;
      }
      const prevBest = this.data.levelBestMoney[levelId] || 0;
      if (moneyEarned > prevBest) {
        this.data.levelBestMoney[levelId] = moneyEarned;
      }
      this.data.totalMoney += moneyEarned;
      if (moneyEarned > this.data.highScore) {
        this.data.highScore = moneyEarned;
      }
      const nextId = App.LevelConfig.getNextLevelId(levelId);
      let unlockedNext = false;
      if (nextId) {
        unlockedNext = this.unlockLevel(nextId);
      }
      this.save();
      return { unlockedNext, nextLevelId: nextId };
    }

    setLastNode(worldId, levelId) {
      this.data.lastWorldId = worldId;
      this.data.lastNodeByWorld[worldId] = levelId;
      this.save();
    }

    getLastNode(worldId) {
      const world = App.LevelConfig.getWorldById(worldId);
      const saved = this.data.lastNodeByWorld[worldId];
      if (saved && world.levels.some((l) => l.id === saved)) {
        return saved;
      }
      return world.levels[0].id;
    }

    resetProgress() {
      this.data = createDefaultData();
      this.save();
    }
  }

  App.StorageManager = StorageManager;
})(window);
