// 10 interconnected Lint-style rooms (800 x 560)
// Room 0 = Title / Tutorial room (timer paused)
// Rooms 1..9 = Timed speedrun rooms (timer starts upon entering Room 1)
// Exiting right -> next room; exiting left -> previous room.
// Adjacent rooms always share matching exit/entry opening heights.

(function () {
  const W = 800;
  const H = 560;
  const WALL = 40;

  // Helper to build perimeter walls with optional left and right openings
  // opening = { y, h } (open gap from y to y+h)
  function buildPerimeter(leftOpen, rightOpen) {
    const solids = [];
    // Top ceiling
    solids.push({ x: 0, y: 0, w: W, h: WALL });
    // Bottom floor
    solids.push({ x: 0, y: H - WALL, w: W, h: WALL });

    // Left wall
    if (!leftOpen) {
      solids.push({ x: 0, y: WALL, w: WALL, h: H - WALL * 2 });
    } else {
      if (leftOpen.y > WALL) {
        solids.push({ x: 0, y: WALL, w: WALL, h: leftOpen.y - WALL });
      }
      const bottomStart = leftOpen.y + leftOpen.h;
      if (bottomStart < H - WALL) {
        solids.push({ x: 0, y: bottomStart, w: WALL, h: H - WALL - bottomStart });
      }
    }

    // Right wall
    if (!rightOpen) {
      solids.push({ x: W - WALL, y: WALL, w: WALL, h: H - WALL * 2 });
    } else {
      if (rightOpen.y > WALL) {
        solids.push({ x: W - WALL, y: WALL, w: WALL, h: rightOpen.y - WALL });
      }
      const bottomStart = rightOpen.y + rightOpen.h;
      if (bottomStart < H - WALL) {
        solids.push({ x: W - WALL, y: bottomStart, w: WALL, h: H - WALL - bottomStart });
      }
    }
    return solids;
  }

  const ROOMS = [
    // =========================================================================
    // ROOM 0: TITLE SCREEN (No timer)
    // Left exit: y=190..310 -> Level Select Hub!
    // Right exit: y=400..520 (floor at 520) -> Room 1 (starts timer)
    // =========================================================================
    {
      id: 0,
      name: "Inicio",
      isTitleRoom: true,
      leftOpen: { y: 190, h: 120 },
      rightOpen: { y: 400, h: 120 },
      checkpoint: { x: 115, y: 505 },
      solids: [
        ...buildPerimeter({ y: 190, h: 120 }, { y: 400, h: 120 }),
        // Upper-right dark panel (holds instructions & highscore button, Lint style)
        { x: 430, y: 40, w: 370, h: 360 },
        // Small practice platform on the left-center
        { x: 250, y: 430, w: 110, h: 24 },
        // Elevated walkway connected to the left Level Select door
        { x: 0, y: 310, w: 225, h: 24 },
      ],
      trampolines: [
        // Practice white trampoline on the floor
        { x: 320, y: 510, w: 42, h: 10, power: 780 },
      ],
      spikes: [],
      movers: [],
      arrows: [
        { x: 640, y: 455, dir: "right" },
      ],
    },

    // =========================================================================
    // ROOM 1: FIRST TIMED ROOM (Timer starts here! Inspired by screenshot 2)
    // Left entry: y=400..520 | Right exit: y=100..220 (floor ledge at 220)
    // =========================================================================
    {
      id: 1,
      name: "Calentamiento",
      leftOpen: { y: 400, h: 120 },
      rightOpen: { y: 100, h: 120 },
      checkpoint: { x: 52, y: 505 },
      solids: [
        ...buildPerimeter({ y: 400, h: 120 }, { y: 100, h: 120 }),
        // Tall pillar near left (like screenshot 2)
        { x: 145, y: 260, w: 135, h: 185 },
        // Floating central block
        { x: 415, y: 185, w: 135, h: 105 },
        // Right upper exit ledge
        { x: 610, y: 220, w: 190, h: 42 },
        // Small trampoline pedestal on lower right
        { x: 585, y: 405, w: 64, h: 34 },
      ],
      trampolines: [
        { x: 470, y: 510, w: 42, h: 10, power: 820 },
        { x: 596, y: 395, w: 42, h: 10, power: 820 },
      ],
      spikes: [],
      movers: [],
      arrows: [
        { x: 162, y: 405, dir: "right" },
        { x: 685, y: 160, dir: "right" },
      ],
    },

    // =========================================================================
    // ROOM 2: FIRST SPIKES & GAPS
    // Left entry: y=100..220 | Right exit: y=400..520
    // =========================================================================
    {
      id: 2,
      name: "Pinchos",
      leftOpen: { y: 100, h: 120 },
      rightOpen: { y: 400, h: 120 },
      checkpoint: { x: 52, y: 205 },
      solids: [
        ...buildPerimeter({ y: 100, h: 120 }, { y: 400, h: 120 }),
        // Left entry shelf
        { x: 0, y: 220, w: 150, h: 34 },
        // Stepping islands over floor spikes
        { x: 225, y: 310, w: 95, h: 28 },
        { x: 390, y: 380, w: 95, h: 28 },
        // Tall divider wall with spikes on top? No, clear top for trampoline jump!
        { x: 540, y: 290, w: 44, h: 230 },
        // Safe landing pad after divider
        { x: 640, y: 460, w: 120, h: 60 },
      ],
      trampolines: [
        { x: 416, y: 370, w: 42, h: 10, power: 790 },
      ],
      spikes: [
        // Floor spikes along bottom pit
        { x: 150, y: 506, w: 390, h: 14, dir: "up" },
        // Small spike cluster on left wall of divider
        { x: 540, y: 276, w: 44, h: 14, dir: "up" },
      ],
      movers: [],
      arrows: [
        { x: 670, y: 478, dir: "right" },
      ],
    },

    // =========================================================================
    // ROOM 3: MOVING BLOCKS THAT SLOW / BLOCK YOU (PUSHERS)
    // Left entry: y=400..520 | Right exit: y=400..520
    // =========================================================================
    {
      id: 3,
      name: "Obstáculos Móviles",
      leftOpen: { y: 400, h: 120 },
      rightOpen: { y: 400, h: 120 },
      checkpoint: { x: 52, y: 505 },
      solids: [
        ...buildPerimeter({ y: 400, h: 120 }, { y: 400, h: 120 }),
        // Low ceiling section in middle to make timing matter
        { x: 190, y: 40, w: 420, h: 185 },
        // Mid-air speed platform (upper route)
        { x: 310, y: 360, w: 180, h: 26 },
      ],
      trampolines: [
        { x: 140, y: 510, w: 42, h: 10, power: 720 },
      ],
      spikes: [
        // Spikes on top of upper route ceiling? No, small floor hazard in center
        { x: 350, y: 506, w: 100, h: 14, dir: "up" },
      ],
      movers: [
        // Vertical pusher gate 1 (blocks lower corridor, rides up & down)
        {
          kind: "pusher",
          x: 245,
          y: 250,
          w: 36,
          h: 130,
          ax: 245,
          ay: 235,
          bx: 245,
          by: 390,
          speed: 140,
          phase: 0,
        },
        // Horizontal pusher block pushing back toward the left on upper platform
        {
          kind: "pusher",
          x: 340,
          y: 280,
          w: 44,
          h: 64,
          ax: 315,
          ay: 285,
          bx: 445,
          by: 285,
          speed: 155,
          phase: 0.4,
        },
        // Vertical pusher gate 2
        {
          kind: "pusher",
          x: 530,
          y: 360,
          w: 36,
          h: 130,
          ax: 530,
          ay: 235,
          bx: 530,
          by: 390,
          speed: 155,
          phase: 0.5,
        },
      ],
      arrows: [
        { x: 645, y: 455, dir: "right" },
      ],
    },

    // =========================================================================
    // ROOM 4: WALL HANG & CHIMNEY CLIMB
    // Left entry: y=400..520 | Right exit: y=100..220
    // =========================================================================
    {
      id: 4,
      name: "Escalada",
      leftOpen: { y: 400, h: 120 },
      rightOpen: { y: 100, h: 120 },
      checkpoint: { x: 52, y: 505 },
      solids: [
        ...buildPerimeter({ y: 400, h: 120 }, { y: 100, h: 120 }),
        // Left wall of chimney
        { x: 240, y: 170, w: 42, h: 255 },
        // Right wall of chimney
        { x: 395, y: 240, w: 42, h: 280 },
        // Upper connecting bridge to exit
        { x: 437, y: 220, w: 363, h: 36 },
        // Small helper step on left
        { x: 120, y: 450, w: 68, h: 22 },
      ],
      trampolines: [
        // Trampoline inside chimney base to rocket partway up
        { x: 300, y: 510, w: 46, h: 10, power: 830 },
      ],
      spikes: [
        // Spikes on top of left chimney wall
        { x: 240, y: 156, w: 42, h: 14, dir: "up" },
        // Spikes on the upper bridge to jump over
        { x: 535, y: 206, w: 56, h: 14, dir: "up" },
      ],
      movers: [
        // Slow horizontal hazard patrolling above the upper bridge
        {
          kind: "hazard",
          x: 635,
          y: 130,
          w: 28,
          h: 28,
          ax: 510,
          ay: 148,
          bx: 690,
          by: 148,
          speed: 135,
          phase: 0.2,
        },
      ],
      arrows: [
        { x: 318, y: 310, dir: "up" },
        { x: 675, y: 155, dir: "right" },
      ],
    },

    // =========================================================================
    // ROOM 5: MOVING HAZARDS & PATROLS
    // Left entry: y=100..220 | Right exit: y=260..380
    // =========================================================================
    {
      id: 5,
      name: "Patrullas",
      leftOpen: { y: 100, h: 120 },
      rightOpen: { y: 260, h: 120 },
      checkpoint: { x: 52, y: 205 },
      solids: [
        ...buildPerimeter({ y: 100, h: 120 }, { y: 260, h: 120 }),
        // Entry platform
        { x: 0, y: 220, w: 145, h: 32 },
        // Mid platforms
        { x: 195, y: 320, w: 165, h: 28 },
        { x: 425, y: 395, w: 155, h: 28 },
        // Exit platform
        { x: 630, y: 380, w: 170, h: 36 },
      ],
      trampolines: [
        { x: 482, y: 385, w: 42, h: 10, power: 700 },
      ],
      spikes: [
        // Floor spikes across the bottom
        { x: 40, y: 506, w: 720, h: 14, dir: "up" },
      ],
      movers: [
        // Saw 1 patrolling vertically between entry and platform 1
        {
          kind: "hazard",
          x: 165,
          y: 220,
          w: 28,
          h: 28,
          ax: 165,
          ay: 120,
          bx: 165,
          by: 340,
          speed: 150,
          phase: 0,
        },
        // Saw 2 patrolling horizontally above platform 1
        {
          kind: "hazard",
          x: 260,
          y: 270,
          w: 28,
          h: 28,
          ax: 200,
          ay: 265,
          bx: 340,
          by: 265,
          speed: 145,
          phase: 0.35,
        },
        // Saw 3 patrolling vertically before exit
        {
          kind: "hazard",
          x: 595,
          y: 260,
          w: 28,
          h: 28,
          ax: 595,
          ay: 180,
          bx: 595,
          by: 390,
          speed: 165,
          phase: 0.6,
        },
      ],
      arrows: [
        { x: 685, y: 320, dir: "right" },
      ],
    },

    // =========================================================================
    // ROOM 6: TRAMPOLINE CHAIN OVER SPIKES
    // Left entry: y=260..380 | Right exit: y=100..220
    // =========================================================================
    {
      id: 6,
      name: "Rebotes",
      leftOpen: { y: 260, h: 120 },
      rightOpen: { y: 100, h: 120 },
      checkpoint: { x: 52, y: 365 },
      solids: [
        ...buildPerimeter({ y: 260, h: 120 }, { y: 100, h: 120 }),
        // Entry ledge
        { x: 0, y: 380, w: 125, h: 32 },
        // Three small trampoline pillars
        { x: 185, y: 430, w: 68, h: 90 },
        { x: 370, y: 390, w: 68, h: 130 },
        { x: 545, y: 350, w: 68, h: 170 },
        // Exit ledge
        { x: 655, y: 220, w: 145, h: 36 },
      ],
      trampolines: [
        { x: 198, y: 420, w: 42, h: 10, power: 810 },
        { x: 383, y: 380, w: 42, h: 10, power: 820 },
        { x: 558, y: 340, w: 42, h: 10, power: 840 },
      ],
      spikes: [
        { x: 40, y: 506, w: 145, h: 14, dir: "up" },
        { x: 253, y: 506, w: 117, h: 14, dir: "up" },
        { x: 438, y: 506, w: 107, h: 14, dir: "up" },
        { x: 613, y: 506, w: 147, h: 14, dir: "up" },
      ],
      movers: [
        // Mid-air pusher block trying to knock you off rhythm
        {
          kind: "pusher",
          x: 295,
          y: 195,
          w: 38,
          h: 95,
          ax: 290,
          ay: 130,
          bx: 290,
          by: 270,
          speed: 130,
          phase: 0.1,
        },
        // Hazard oscillating between pillar 2 and 3
        {
          kind: "hazard",
          x: 475,
          y: 230,
          w: 28,
          h: 28,
          ax: 475,
          ay: 145,
          bx: 475,
          by: 325,
          speed: 155,
          phase: 0.5,
        },
      ],
      arrows: [
        { x: 685, y: 160, dir: "right" },
      ],
    },

    // =========================================================================
    // ROOM 7: THE GAUNTLET CORRIDOR
    // Left entry: y=100..220 | Right exit: y=400..520
    // =========================================================================
    {
      id: 7,
      name: "El Pasillo",
      leftOpen: { y: 100, h: 120 },
      rightOpen: { y: 400, h: 120 },
      checkpoint: { x: 52, y: 205 },
      solids: [
        ...buildPerimeter({ y: 100, h: 120 }, { y: 400, h: 120 }),
        // Entry shelf
        { x: 0, y: 220, w: 145, h: 34 },
        // Upper ceiling overhang
        { x: 210, y: 40, w: 460, h: 165 },
        // Small floor blocks to hop over spikes
        { x: 180, y: 455, w: 72, h: 65 },
        { x: 365, y: 455, w: 72, h: 65 },
        { x: 550, y: 455, w: 72, h: 65 },
      ],
      trampolines: [],
      spikes: [
        { x: 252, y: 506, w: 113, h: 14, dir: "up" },
        { x: 437, y: 506, w: 113, h: 14, dir: "up" },
      ],
      movers: [
        // Three rhythmic pushers / hazards
        {
          kind: "pusher",
          x: 285,
          y: 250,
          w: 44,
          h: 120,
          ax: 285,
          ay: 210,
          bx: 285,
          by: 345,
          speed: 170,
          phase: 0,
        },
        {
          kind: "hazard",
          x: 475,
          y: 340,
          w: 30,
          h: 30,
          ax: 475,
          ay: 235,
          bx: 475,
          by: 445,
          speed: 185,
          phase: 0.35,
        },
        {
          kind: "pusher",
          x: 645,
          y: 290,
          w: 40,
          h: 120,
          ax: 645,
          ay: 230,
          bx: 645,
          by: 395,
          speed: 175,
          phase: 0.7,
        },
      ],
      arrows: [
        { x: 695, y: 455, dir: "right" },
      ],
    },

    // =========================================================================
    // ROOM 8: TECHNICAL ASCENT
    // Left entry: y=400..520 | Right exit: y=100..220
    // =========================================================================
    {
      id: 8,
      name: "Ascenso Técnico",
      leftOpen: { y: 400, h: 120 },
      rightOpen: { y: 100, h: 120 },
      checkpoint: { x: 52, y: 505 },
      solids: [
        ...buildPerimeter({ y: 400, h: 120 }, { y: 100, h: 120 }),
        // Lower-mid block
        { x: 185, y: 400, w: 95, h: 28 },
        // Center wall for wall-jump
        { x: 355, y: 180, w: 38, h: 250 },
        // Right lower trampoline base
        { x: 455, y: 410, w: 90, h: 110 },
        // High central perch
        { x: 465, y: 235, w: 95, h: 26 },
        // Exit platform
        { x: 640, y: 220, w: 160, h: 36 },
      ],
      trampolines: [
        { x: 212, y: 390, w: 42, h: 10, power: 780 },
        { x: 479, y: 400, w: 42, h: 10, power: 830 },
      ],
      spikes: [
        { x: 265, y: 506, w: 190, h: 14, dir: "up" },
        { x: 545, y: 506, w: 215, h: 14, dir: "up" },
        { x: 355, y: 166, w: 38, h: 14, dir: "up" },
      ],
      movers: [
        {
          kind: "hazard",
          x: 295,
          y: 240,
          w: 28,
          h: 28,
          ax: 295,
          ay: 145,
          bx: 295,
          by: 345,
          speed: 160,
          phase: 0.15,
        },
        {
          kind: "hazard",
          x: 590,
          y: 165,
          w: 28,
          h: 28,
          ax: 585,
          ay: 120,
          bx: 585,
          by: 295,
          speed: 175,
          phase: 0.65,
        },
      ],
      arrows: [
        { x: 685, y: 158, dir: "right" },
      ],
    },

    // =========================================================================
    // ROOM 9: FINAL SPRINT -> FINISH!
    // Left entry: y=100..220 | Right exit: y=360..480 (FINISH LINE)
    // =========================================================================
    {
      id: 9,
      name: "Meta Final",
      isFinalRoom: true,
      leftOpen: { y: 100, h: 120 },
      rightOpen: { y: 360, h: 120 },
      checkpoint: { x: 52, y: 205 },
      solids: [
        ...buildPerimeter({ y: 100, h: 120 }, { y: 360, h: 120 }),
        // Entry shelf
        { x: 0, y: 220, w: 125, h: 32 },
        // Mid landing + trampoline island
        { x: 190, y: 390, w: 110, h: 30 },
        // Second high island
        { x: 395, y: 285, w: 115, h: 28 },
        // Final sprint runway to exit
        { x: 580, y: 480, w: 220, h: 40 },
      ],
      trampolines: [
        { x: 224, y: 380, w: 42, h: 10, power: 830 },
      ],
      spikes: [
        { x: 40, y: 506, w: 540, h: 14, dir: "up" },
      ],
      movers: [
        {
          kind: "hazard",
          x: 335,
          y: 260,
          w: 28,
          h: 28,
          ax: 335,
          ay: 140,
          bx: 335,
          by: 360,
          speed: 170,
          phase: 0.25,
        },
        {
          kind: "hazard",
          x: 535,
          y: 340,
          w: 28,
          h: 28,
          ax: 535,
          ay: 190,
          bx: 535,
          by: 425,
          speed: 185,
          phase: 0.75,
        },
        // Final blocker trying to slow your sprint to the finish
        {
          kind: "pusher",
          x: 645,
          y: 375,
          w: 36,
          h: 95,
          ax: 645,
          ay: 290,
          bx: 645,
          by: 385,
          speed: 155,
          phase: 0.1,
        },
      ],
      arrows: [
        { x: 700, y: 418, dir: "right" },
      ],
    },
  ];

  // =========================================================================
  // SPECIAL ROOM (-1): LEVEL SELECT HUB (Accessed via left door on Room 0)
  // Floating Ovum (egg) portals! Jump and collide with an ovum to enter.
  // Right exit: y=190..310 -> returns to Room 0 (Inicio)
  // =========================================================================
  const LEVEL_SELECT_ROOM = {
    id: -1,
    name: "Selección de Niveles",
    isLevelSelect: true,
    leftOpen: null,
    rightOpen: { y: 190, h: 120 },
    checkpoint: { x: 740, y: 295 },
    solids: [
      ...buildPerimeter(null, { y: 190, h: 120 }),
      // Right entry/exit ledge connected to Room 0
      { x: 645, y: 310, w: 155, h: 24 },
      // Stepping platforms to reach the floating ova by jumping
      { x: 470, y: 405, w: 120, h: 24 },
      { x: 255, y: 445, w: 130, h: 24 },
      { x: 85, y: 360, w: 110, h: 24 },
    ],
    trampolines: [
      // Trampoline on lower-right to bounce back up to Inicio
      { x: 695, y: 510, w: 46, h: 10, power: 790 },
    ],
    spikes: [],
    movers: [],
    arrows: [
      { x: 720, y: 250, dir: "right" },
    ],
    ova: [
      // Level 1 (Playable!) — floating above the right-center stepping platform
      {
        levelId: 1,
        x: 530,
        y: 295,
        r: 28,
        title: "Nivel 1",
        subtitle: "Primer Impulso",
        difficulty: "★☆☆☆",
        unlocked: true,
        phase: 0,
      },
      // Upcoming levels (incremental difficulty, locked for now)
      {
        levelId: 2,
        x: 345,
        y: 315,
        r: 26,
        title: "Nivel 2",
        subtitle: "Próximamente",
        difficulty: "★★☆☆",
        unlocked: false,
        phase: 1.4,
      },
      {
        levelId: 3,
        x: 195,
        y: 235,
        r: 26,
        title: "Nivel 3",
        subtitle: "Próximamente",
        difficulty: "★★★☆",
        unlocked: false,
        phase: 2.8,
      },
      {
        levelId: 4,
        x: 410,
        y: 165,
        r: 26,
        title: "Nivel 4",
        subtitle: "Próximamente",
        difficulty: "★★★★",
        unlocked: false,
        phase: 4.1,
      },
    ],
  };

  // =========================================================================
  // CHALLENGE LEVELS (Separate from the Highscore speedrun rooms!)
  // Incremental difficulty. Each ends by colliding with the Goal Ovum.
  // =========================================================================
  const CHALLENGE_LEVELS = {
    1: {
      levelId: 1,
      name: "Nivel 1 — Primer Impulso",
      difficulty: "★☆☆☆",
      isChallengeLevel: true,
      leftOpen: null,
      rightOpen: null,
      checkpoint: { x: 82, y: 505 },
      goalOvum: { x: 145, y: 145, r: 30 },
      solids: [
        ...buildPerimeter(null, null),
        // Starting stepping platform
        { x: 170, y: 445, w: 95, h: 24 },
        // Mid-right landing island
        { x: 430, y: 430, w: 125, h: 26 },
        // Right tower wall + upper platform
        { x: 640, y: 315, w: 120, h: 26 },
        // Central upper bridge
        { x: 350, y: 235, w: 185, h: 24 },
        // Goal chamber ledge (upper left)
        { x: 40, y: 210, w: 215, h: 26 },
      ],
      trampolines: [
        { x: 325, y: 510, w: 44, h: 10, power: 760 },
        { x: 678, y: 510, w: 46, h: 10, power: 840 },
      ],
      spikes: [
        // Floor spikes in the middle pit (jumpable with double jump or trampoline)
        { x: 245, y: 506, w: 72, h: 14, dir: "up" },
        { x: 377, y: 506, w: 110, h: 14, dir: "up" },
        // Small spike patch on central upper bridge
        { x: 422, y: 221, w: 42, h: 14, dir: "up" },
      ],
      movers: [
        // Slow pusher moving horizontally above the right platform
        {
          kind: "pusher",
          x: 565,
          y: 255,
          w: 36,
          h: 82,
          ax: 565,
          ay: 185,
          bx: 565,
          by: 320,
          speed: 115,
          phase: 0,
        },
        // Slow hazard patrolling between central bridge and goal ledge
        {
          kind: "hazard",
          x: 295,
          y: 170,
          w: 26,
          h: 26,
          ax: 295,
          ay: 110,
          bx: 295,
          by: 245,
          speed: 120,
          phase: 0.3,
        },
      ],
      arrows: [
        { x: 695, y: 410, dir: "up" },
        { x: 440, y: 170, dir: "left" },
      ],
    },
  };

  window.LINT_LEVELS = {
    WIDTH: W,
    HEIGHT: H,
    WALL,
    ROOMS,
    LEVEL_SELECT_ROOM,
    CHALLENGE_LEVELS,
  };
})();
