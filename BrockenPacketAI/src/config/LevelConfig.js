/**
 * LevelConfig.js
 * Definición de colores, modos arcade, mundos y niveles de "Clasificador Express 3D".
 */
(function (global) {
  'use strict';

  const App = (global.ClasificadorApp = global.ClasificadorApp || {});

  const COLORS = {
    BLUE:  { id: 'BLUE',  key: 'q', hex: 0x4aa8f0, css: '#4aa8f0', z: -4.2, name: 'Azul' },
    RED:   { id: 'RED',   key: 'w', hex: 0xd94151, css: '#e04858', z:  0.0, name: 'Rojo' },
    GREEN: { id: 'GREEN', key: 'e', hex: 0x52c95a, css: '#52c95a', z:  4.2, name: 'Verde' }
  };

  const COLOR_LIST = [COLORS.BLUE, COLORS.RED, COLORS.GREEN];

  const ARCADE_MODES = {
    normal: {
      id: 'normal',
      name: 'Turno Normal',
      badge: 'ARCADE · TURNO NORMAL',
      maxLost: 3,
      baseSpeed: 4.4,
      baseSpawn: 2.3,
      rewardMult: 1.0,
      infinite: false,
      theme: 'day',
      goldChance: 0.12,
      bombChance: 0,
      mysteryChance: 0,
      variableSpeed: false,
      burstChance: 0
    },
    rush: {
      id: 'rush',
      name: 'Hora Punta',
      badge: 'ARCADE · HORA PUNTA',
      maxLost: 3,
      baseSpeed: 6.3,
      baseSpawn: 1.55,
      rewardMult: 1.5,
      infinite: false,
      theme: 'night',
      goldChance: 0.18,
      bombChance: 0.08,
      mysteryChance: 0.1,
      variableSpeed: false,
      burstChance: 0.12
    },
    practice: {
      id: 'practice',
      name: 'Modo Práctica',
      badge: 'ARCADE · PRÁCTICA',
      maxLost: Infinity,
      baseSpeed: 4.1,
      baseSpawn: 2.35,
      rewardMult: 1.0,
      infinite: true,
      theme: 'day',
      goldChance: 0.15,
      bombChance: 0,
      mysteryChance: 0,
      variableSpeed: false,
      burstChance: 0
    }
  };

  const WORLDS = [
    {
      id: 1,
      code: 'MUNDO 1',
      name: 'Praderas Logísticas',
      subtitle: 'Fábrica diurna · Ritmo creciente',
      theme: 'day',
      mapPalette: {
        sky: 0x6fd0ff,
        fog: 0x8ad9ff,
        water: 0x22c3d8,
        sand: 0xf4d58d,
        grassA: 0x57c84d,
        grassB: 0x48b53f,
        path: 0xd9a86c,
        hillA: 0x62d458,
        hillB: 0x3ea136,
        accent: 0xfbbf24
      },
      levels: [
        {
          id: '1-1',
          worldId: 1,
          index: 0,
          name: 'Introducción',
          description: 'Aprende el ritmo de la cinta y clasifica cada paquete en su tolva.',
          targetMoney: 100,
          maxLost: 3,
          baseSpeed: 3.7,
          maxSpeed: 4.5,
          spawnInterval: 2.5,
          minSpawnInterval: 2.0,
          goldChance: 0,
          bombChance: 0,
          mysteryChance: 0,
          variableSpeed: false,
          burstChance: 0,
          isBoss: false,
          mapPos: { x: -6.2, z: 3.4 },
          hint: 'Usa Q (Azul), W (Rojo) y E (Verde) o toca los pistones.'
        },
        {
          id: '1-2',
          worldId: 1,
          index: 1,
          name: 'Turno de Mañana',
          description: 'Aumenta el volumen de envíos. ¡Mantén rachas de 3 o más para ganar +15 €!',
          targetMoney: 180,
          maxLost: 3,
          baseSpeed: 4.4,
          maxSpeed: 5.5,
          spawnInterval: 2.05,
          minSpawnInterval: 1.55,
          goldChance: 0,
          bombChance: 0,
          mysteryChance: 0,
          variableSpeed: false,
          burstChance: 0,
          isBoss: false,
          mapPos: { x: -2.8, z: 0.8 },
          hint: 'Encadena 3 aciertos seguidos para activar el bonus de combo.'
        },
        {
          id: '1-3',
          worldId: 1,
          index: 2,
          name: 'Paquetes Express',
          description: '¡Llegan los Paquetes Dorados! Valen 25 € cada uno al clasificarlos.',
          targetMoney: 250,
          maxLost: 3,
          baseSpeed: 4.8,
          maxSpeed: 6.1,
          spawnInterval: 1.9,
          minSpawnInterval: 1.4,
          goldChance: 0.28,
          bombChance: 0,
          mysteryChance: 0,
          variableSpeed: false,
          burstChance: 0,
          isBoss: false,
          mapPos: { x: 0.6, z: 3.2 },
          hint: 'Los Paquetes Dorados tienen lazo de color y otorgan doble recompensa (25 €).'
        },
        {
          id: '1-4',
          worldId: 1,
          index: 3,
          name: 'Cadena Acelerada',
          description: 'La cinta corre a máxima eficiencia. ¡Reflejos afinados!',
          targetMoney: 320,
          maxLost: 3,
          baseSpeed: 5.7,
          maxSpeed: 7.2,
          spawnInterval: 1.65,
          minSpawnInterval: 1.18,
          goldChance: 0.24,
          bombChance: 0,
          mysteryChance: 0,
          variableSpeed: false,
          burstChance: 0.12,
          isBoss: false,
          mapPos: { x: 3.4, z: -0.2 },
          hint: 'Anticipa el golpe un instante antes de que el paquete cruce el pistón.'
        },
        {
          id: '1-5',
          worldId: 1,
          index: 4,
          name: 'Inspección Final',
          description: 'JEFE DE MUNDO: Ráfagas de 3 paquetes y Paquetes Bomba que NO debes golpear.',
          targetMoney: 450,
          maxLost: 3,
          baseSpeed: 5.9,
          maxSpeed: 7.5,
          spawnInterval: 1.55,
          minSpawnInterval: 1.15,
          goldChance: 0.25,
          bombChance: 0.2,
          mysteryChance: 0,
          variableSpeed: false,
          burstChance: 0.35,
          isBoss: true,
          mapPos: { x: 6.4, z: -3.2 },
          hint: '¡Deja pasar los Paquetes Bomba sin pulsar ningún pistón!'
        }
      ]
    },
    {
      id: 2,
      code: 'MUNDO 2',
      name: 'Puerto Industrial',
      subtitle: 'Turno nocturno · Neón y cintas variables',
      theme: 'night',
      mapPalette: {
        sky: 0x1e1b4b,
        fog: 0x26215c,
        water: 0x0e4d7a,
        sand: 0x64748b,
        grassA: 0x3b4861,
        grassB: 0x303b52,
        path: 0xc0843d,
        hillA: 0x475569,
        hillB: 0x334155,
        accent: 0x38bdf8
      },
      levels: [
        {
          id: '2-1',
          worldId: 2,
          index: 0,
          name: 'Muelle de Neón',
          description: 'Turno nocturno en el puerto. La cinta alterna su velocidad periódicamente.',
          targetMoney: 500,
          maxLost: 3,
          baseSpeed: 5.4,
          maxSpeed: 7.4,
          spawnInterval: 1.6,
          minSpawnInterval: 1.15,
          goldChance: 0.25,
          bombChance: 0.1,
          mysteryChance: 0,
          variableSpeed: true,
          burstChance: 0.12,
          isBoss: false,
          mapPos: { x: -6.2, z: 3.4 },
          hint: 'Atento al indicador de velocidad: la cinta acelera y frena en oleadas.'
        },
        {
          id: '2-2',
          worldId: 2,
          index: 1,
          name: 'Carga Misteriosa',
          description: 'Introduce Paquetes Misteriosos que revelan su color real a mitad de cinta.',
          targetMoney: 600,
          maxLost: 3,
          baseSpeed: 5.6,
          maxSpeed: 7.6,
          spawnInterval: 1.5,
          minSpawnInterval: 1.1,
          goldChance: 0.25,
          bombChance: 0.12,
          mysteryChance: 0.3,
          variableSpeed: true,
          burstChance: 0.15,
          isBoss: false,
          mapPos: { x: -2.6, z: 0.6 },
          hint: 'Los paquetes morados con "?" cambian a su color definitivo al avanzar.'
        },
        {
          id: '2-3',
          worldId: 2,
          index: 2,
          name: 'Fiebre del Contenedor',
          description: 'Alta frecuencia con paquetes dorados, misteriosos y bombas intercaladas.',
          targetMoney: 700,
          maxLost: 3,
          baseSpeed: 6.1,
          maxSpeed: 8.1,
          spawnInterval: 1.42,
          minSpawnInterval: 1.02,
          goldChance: 0.28,
          bombChance: 0.16,
          mysteryChance: 0.32,
          variableSpeed: true,
          burstChance: 0.22,
          isBoss: false,
          mapPos: { x: 0.8, z: 3.0 },
          hint: 'Prioriza los paquetes dorados y no toques las bombas.'
        },
        {
          id: '2-4',
          worldId: 2,
          index: 3,
          name: 'Turbina Nocturna',
          description: 'Cinta turbo con ráfagas frecuentes y cambios de ritmo bruscos.',
          targetMoney: 800,
          maxLost: 3,
          baseSpeed: 6.5,
          maxSpeed: 8.6,
          spawnInterval: 1.32,
          minSpawnInterval: 0.96,
          goldChance: 0.3,
          bombChance: 0.18,
          mysteryChance: 0.35,
          variableSpeed: true,
          burstChance: 0.28,
          isBoss: false,
          mapPos: { x: 3.6, z: -0.4 },
          hint: 'Mantén la racha activa para alcanzar los 800 € rápidamente.'
        },
        {
          id: '2-5',
          worldId: 2,
          index: 4,
          name: 'Gran Despacho Portuario',
          description: 'JEFE FINAL: Ráfagas relámpago, velocidad variable, paquetes misteriosos y bombas.',
          targetMoney: 900,
          maxLost: 3,
          baseSpeed: 6.8,
          maxSpeed: 9.0,
          spawnInterval: 1.25,
          minSpawnInterval: 0.9,
          goldChance: 0.34,
          bombChance: 0.22,
          mysteryChance: 0.36,
          variableSpeed: true,
          burstChance: 0.4,
          isBoss: true,
          mapPos: { x: 6.4, z: -3.2 },
          hint: '¡Demuestra que eres el maestro logístico del Puerto Industrial!'
        }
      ]
    }
  ];

  // Lista plana de todos los niveles en orden de progresión
  const ALL_LEVELS = WORLDS.reduce((acc, w) => acc.concat(w.levels), []);

  function getWorldById(worldId) {
    return WORLDS.find((w) => w.id === worldId) || WORLDS[0];
  }

  function getLevelById(levelId) {
    return ALL_LEVELS.find((l) => l.id === levelId) || ALL_LEVELS[0];
  }

  function getNextLevelId(levelId) {
    const idx = ALL_LEVELS.findIndex((l) => l.id === levelId);
    if (idx === -1 || idx + 1 >= ALL_LEVELS.length) return null;
    return ALL_LEVELS[idx + 1].id;
  }

  App.LevelConfig = {
    COLORS,
    COLOR_LIST,
    ARCADE_MODES,
    WORLDS,
    ALL_LEVELS,
    getWorldById,
    getLevelById,
    getNextLevelId
  };
})(window);
