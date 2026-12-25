/**
 * StateManager.js
 * Gestión centralizada de estados de pantalla:
 * MENU | WORLD_MAP | PLAYING | LEVEL_COMPLETE | GAME_OVER
 */
(function (global) {
  'use strict';

  const App = (global.ClasificadorApp = global.ClasificadorApp || {});

  const STATES = {
    MENU: 'MENU',
    WORLD_MAP: 'WORLD_MAP',
    PLAYING: 'PLAYING',
    LEVEL_COMPLETE: 'LEVEL_COMPLETE',
    GAME_OVER: 'GAME_OVER'
  };

  class StateManager {
    constructor() {
      this.currentState = STATES.MENU;
      this.previousState = null;
      this.payload = {};
      this.listeners = [];
    }

    getState() {
      return this.currentState;
    }

    getPayload() {
      return this.payload;
    }

    is(stateName) {
      return this.currentState === stateName;
    }

    subscribe(listener) {
      this.listeners.push(listener);
      return () => {
        this.listeners = this.listeners.filter((l) => l !== listener);
      };
    }

    transition(nextState, payload = {}) {
      if (!Object.values(STATES).includes(nextState)) {
        throw new Error(`Estado desconocido: ${nextState}`);
      }
      this.previousState = this.currentState;
      this.currentState = nextState;
      this.payload = payload;

      for (const listener of this.listeners) {
        listener(nextState, this.previousState, payload);
      }
    }
  }

  App.STATES = STATES;
  App.StateManager = StateManager;
})(window);
