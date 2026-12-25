/**
 * FactoryGameplayScene.js
 * Escena 3D de la planta industrial de clasificación de paquetes y físicas.
 * Soporta modo demo (Menú), Modo Historia (Mundo 1 diurno y Mundo 2 nocturno/neón)
 * y Modos Arcade (Normal, Hora Punta, Práctica).
 */
(function (global) {
  'use strict';

  const App = (global.ClasificadorApp = global.ClasificadorApp || {});

  class FactoryGameplayScene {
    constructor(options) {
      this.audio = options.audio;
      this.onHudUpdate = options.onHudUpdate || (() => {});
      this.onFloatingText = options.onFloatingText || (() => {});
      this.onLevelComplete = options.onLevelComplete || (() => {});
      this.onGameOver = options.onGameOver || (() => {});
      this.onSpeedStateChange = options.onSpeedStateChange || (() => {});

      const { COLORS, COLOR_LIST } = App.LevelConfig;
      this.COLORS = COLORS;
      this.COLOR_LIST = COLOR_LIST;

      // Escena y cámara
      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 100);
      this.cameraPresets = [
        { pos: new THREE.Vector3(-4.8, 9.6, 12.6), look: new THREE.Vector3(0.4, 1.3, -1.6) },
        { pos: new THREE.Vector3(0.0, 14.5, 11.2), look: new THREE.Vector3(0.2, 0.8, -0.8) },
        { pos: new THREE.Vector3(-8.5, 7.2, 8.8),  look: new THREE.Vector3(1.2, 1.4, -0.5) }
      ];
      this.cameraPresetIndex = 0;
      this.applyCameraPreset(0);

      // Estado de sesión
      this.modeType = 'demo'; // 'demo' | 'story' | 'arcade'
      this.activeConfig = null;
      this.theme = 'day';
      this.paused = false;
      this.elapsed = 0;

      // Métricas de partida
      this.money = 0;
      this.sortedCount = 0;
      this.lostPackages = 0;
      this.maxLost = 3;
      this.combo = 0;
      this.maxCombo = 0;
      this.beltSpeed = 4.2;
      this.effectiveBeltSpeed = 4.2;
      this.spawnInterval = 2.3;
      this.spawnTimer = 0.6;
      this.burstRemaining = 0;
      this.shakeTime = 0;
      this.speedLabel = 'NORMAL';

      // Entidades 3D
      this.rollers = [];
      this.hoppers = [];
      this.pistons = {};
      this.clickablePistonMeshes = [];
      this.activePackages = [];
      this.particles = [];
      this.neonMeshes = [];
      this.neonLights = [];

      // Texturas cacheadas
      this.mysteryTex = this.createSymbolTexture('?', '#9333ea', '#f5d0fe');
      this.bombTex = this.createSymbolTexture('!', '#dc2626', '#fef08a');

      this.raycaster = new THREE.Raycaster();
      this.pointer = new THREE.Vector2();

      this.buildLights();
      this.buildEnvironment();
      this.applyTheme('day');
    }

    buildLights() {
      this.hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x475569, 0.78);
      this.scene.add(this.hemiLight);

      this.dirLight = new THREE.DirectionalLight(0xfffbeb, 0.98);
      this.dirLight.position.set(-11, 18, 9);
      this.dirLight.castShadow = true;
      this.dirLight.shadow.mapSize.width = 2048;
      this.dirLight.shadow.mapSize.height = 2048;
      this.dirLight.shadow.camera.near = 2;
      this.dirLight.shadow.camera.far = 45;
      const d = 16;
      this.dirLight.shadow.camera.left = -d;
      this.dirLight.shadow.camera.right = d;
      this.dirLight.shadow.camera.top = d;
      this.dirLight.shadow.camera.bottom = -d;
      this.dirLight.shadow.bias = -0.0008;
      this.scene.add(this.dirLight);

      // Luces de neón (solo visibles en tema nocturno Mundo 2 / Hora Punta)
      const neonCyan = new THREE.PointLight(0x22d3ee, 0, 22);
      neonCyan.position.set(-2, 5.5, -8.5);
      const neonMagenta = new THREE.PointLight(0xf472b6, 0, 20);
      neonMagenta.position.set(6.4, 4.2, 0);
      const neonAmber = new THREE.PointLight(0xfbbf24, 0, 18);
      neonAmber.position.set(-5.5, 4.0, 2.5);
      this.scene.add(neonCyan, neonMagenta, neonAmber);
      this.neonLights.push(neonCyan, neonMagenta, neonAmber);
    }

    buildEnvironment() {
      const worldGroup = new THREE.Group();
      this.scene.add(worldGroup);

      // Materiales compartidos low-poly
      this.matFloor = new THREE.MeshStandardMaterial({ color: 0x9aa3b2, roughness: 0.85, metalness: 0.05, flatShading: true });
      this.matWall = new THREE.MeshStandardMaterial({ color: 0x5c6473, roughness: 0.82, flatShading: true });
      this.matTrimYellow = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45, flatShading: true });
      this.matMetalDark = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.5, metalness: 0.35, flatShading: true });
      this.matMetalLight = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.45, metalness: 0.25, flatShading: true });
      this.matRollerGold = new THREE.MeshStandardMaterial({ color: 0xc2a856, roughness: 0.4, metalness: 0.3, flatShading: true });
      this.matRollerDark = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.45, metalness: 0.35, flatShading: true });
      this.matBoxCardboard = new THREE.MeshStandardMaterial({ color: 0xd97b43, roughness: 0.75, flatShading: true });
      this.matBoxTape = new THREE.MeshStandardMaterial({ color: 0xf3b37a, roughness: 0.6, flatShading: true });
      this.matBoxGold = new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xb45309,
        emissiveIntensity: 0.35,
        roughness: 0.25,
        metalness: 0.65,
        flatShading: true
      });
      this.matWindowGlass = new THREE.MeshStandardMaterial({
        color: 0xdbeafe,
        emissive: 0x93c5fd,
        emissiveIntensity: 0.35,
        roughness: 0.2
      });

      // Suelo
      const floor = new THREE.Mesh(new THREE.BoxGeometry(36, 0.5, 36), this.matFloor);
      floor.position.set(0, -0.25, 0);
      floor.receiveShadow = true;
      worldGroup.add(floor);

      // Paredes trasera e izquierda
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(36, 11, 0.8), this.matWall);
      backWall.position.set(0, 5.2, -13.5);
      backWall.receiveShadow = true;
      worldGroup.add(backWall);

      const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 11, 36), this.matWall);
      leftWall.position.set(-14.5, 5.2, 0);
      leftWall.receiveShadow = true;
      worldGroup.add(leftWall);

      const backStripe = new THREE.Mesh(new THREE.BoxGeometry(35.8, 0.55, 0.9), this.matTrimYellow);
      backStripe.position.set(0, 5.4, -13.45);
      worldGroup.add(backStripe);

      const leftStripe = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 35.8), this.matTrimYellow);
      leftStripe.position.set(-14.45, 5.4, 0);
      worldGroup.add(leftStripe);

      // Tiras de neón decorativas (se encienden en Mundo 2)
      const neonMatCyan = new THREE.MeshStandardMaterial({
        color: 0x22d3ee,
        emissive: 0x22d3ee,
        emissiveIntensity: 1.6,
        roughness: 0.2
      });
      const neonMatPink = new THREE.MeshStandardMaterial({
        color: 0xf472b6,
        emissive: 0xf472b6,
        emissiveIntensity: 1.6,
        roughness: 0.2
      });
      const backNeon = new THREE.Mesh(new THREE.BoxGeometry(34, 0.22, 0.2), neonMatCyan);
      backNeon.position.set(0, 6.2, -13.0);
      const leftNeon = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.22, 34), neonMatPink);
      leftNeon.position.set(-14.0, 6.2, 0);
      const tunnelNeon = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 0.2), neonMatCyan);
      tunnelNeon.position.set(0, 3.15, -6.55);
      worldGroup.add(backNeon, leftNeon, tunnelNeon);
      this.neonMeshes.push(backNeon, leftNeon, tunnelNeon);

      // Ventanas industriales
      const matWindowFrame = new THREE.MeshStandardMaterial({ color: 0x3b4250, roughness: 0.6, flatShading: true });
      [-8.5, -1.5, 5.5].forEach((wx) => {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.0, 0.25), matWindowFrame);
        frame.position.set(wx, 7.6, -13.05);
        const glass = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.5, 0.3), this.matWindowGlass);
        glass.position.set(wx, 7.6, -13.03);
        worldGroup.add(frame, glass);
      });

      // Barandilla amarilla de seguridad izquierda
      const railGroup = new THREE.Group();
      const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 22), this.matTrimYellow);
      topRail.position.set(-7.2, 1.65, -1.5);
      topRail.castShadow = true;
      const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 22), this.matTrimYellow);
      midRail.position.set(-7.2, 0.95, -1.5);
      railGroup.add(topRail, midRail);

      for (let z = -11.5; z <= 8.5; z += 2.5) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.85, 0.22), this.matMetalDark);
        post.position.set(-7.2, 0.92, z);
        post.castShadow = true;
        railGroup.add(post);
      }
      worldGroup.add(railGroup);

      // Cinta secundaria decorativa
      const sideBeltFrame = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.55, 21), this.matMetalLight);
      sideBeltFrame.position.set(-8.6, 0.75, -1.8);
      sideBeltFrame.castShadow = true;
      sideBeltFrame.receiveShadow = true;
      worldGroup.add(sideBeltFrame);

      // Cinta transportadora principal
      const beltGroup = new THREE.Group();
      worldGroup.add(beltGroup);

      const railLeft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.75, 22.5), this.matMetalLight);
      railLeft.position.set(-1.35, 0.42, -1.2);
      railLeft.castShadow = true;
      railLeft.receiveShadow = true;

      const railRight = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.75, 22.5), this.matMetalLight);
      railRight.position.set(1.35, 0.42, -1.2);
      railRight.castShadow = true;
      railRight.receiveShadow = true;

      const beltBed = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.45, 22.5), this.matMetalDark);
      beltBed.position.set(0, 0.25, -1.2);
      beltBed.receiveShadow = true;
      beltGroup.add(railLeft, railRight, beltBed);

      // Rodillos giratorios (alternando dorado y gris oscuro)
      const rollerGeo = new THREE.CylinderGeometry(0.22, 0.22, 2.38, 12);
      rollerGeo.rotateZ(Math.PI / 2);
      let rollerIndex = 0;
      for (let z = -12.0; z <= 9.8; z += 0.48) {
        const mat = rollerIndex % 2 === 0 ? this.matRollerGold : this.matRollerDark;
        const roller = new THREE.Mesh(rollerGeo, mat);
        roller.position.set(0, 0.54, z);
        roller.receiveShadow = true;
        roller.castShadow = true;
        beltGroup.add(roller);
        this.rollers.push(roller);
        rollerIndex++;
      }

      // Túnel dispensador al fondo
      const tunnelGroup = new THREE.Group();
      tunnelGroup.position.set(0, 0, -9.2);

      const tunnelLeftWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.8, 5.2), this.matMetalLight);
      tunnelLeftWall.position.set(-1.45, 1.4, 0);
      tunnelLeftWall.castShadow = true;
      tunnelLeftWall.receiveShadow = true;

      const tunnelRightWall = new THREE.Mesh(new THREE.BoxGeometry(0.45, 2.8, 5.2), this.matMetalLight);
      tunnelRightWall.position.set(1.45, 1.4, 0);
      tunnelRightWall.castShadow = true;
      tunnelRightWall.receiveShadow = true;

      const tunnelRoof = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.5, 5.2), this.matMetalLight);
      tunnelRoof.position.set(0, 2.85, 0);
      tunnelRoof.castShadow = true;

      const tunnelBack = new THREE.Mesh(new THREE.BoxGeometry(3.35, 3.1, 0.4), this.matMetalDark);
      tunnelBack.position.set(0, 1.55, -2.5);

      const trimL = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.45, 0.35), this.matTrimYellow);
      trimL.position.set(-1.45, 0.65, 2.48);
      const trimR = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.45, 0.35), this.matTrimYellow);
      trimR.position.set(1.45, 0.65, 2.48);

      const topHopperBase = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.55, 1.7), this.matMetalDark);
      topHopperBase.position.set(0, 3.35, 0.5);
      const topHopperRim = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 2.2), this.matMetalLight);
      topHopperRim.position.set(0, 3.8, 0.5);
      topHopperRim.castShadow = true;

      tunnelGroup.add(
        tunnelLeftWall, tunnelRightWall, tunnelRoof, tunnelBack,
        trimL, trimR, topHopperBase, topHopperRim
      );
      worldGroup.add(tunnelGroup);

      // Pila de cajas decorativas al fondo derecha
      const decorBoxes = [
        { x: 5.5, y: 0.55, z: -8.5, s: 1.1 },
        { x: 6.8, y: 0.55, z: -8.3, s: 1.15 },
        { x: 8.1, y: 0.55, z: -8.6, s: 1.1 },
        { x: 5.8, y: 0.55, z: -7.1, s: 1.05 },
        { x: 7.2, y: 0.55, z: -7.0, s: 1.2 },
        { x: 8.5, y: 0.55, z: -7.2, s: 1.05 },
        { x: 6.1, y: 1.65, z: -8.2, s: 1.05 },
        { x: 7.4, y: 1.65, z: -8.0, s: 1.1 },
        { x: 6.6, y: 1.65, z: -6.9, s: 1.0 },
        { x: 6.8, y: 2.65, z: -7.8, s: 0.95 },
        { x: 4.3, y: 0.45, z: -6.5, s: 0.85 },
        { x: 5.2, y: 0.45, z: -6.1, s: 0.85 }
      ];
      decorBoxes.forEach((b, idx) => {
        const boxGroup = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(b.s, b.s, b.s), this.matBoxCardboard);
        body.castShadow = true;
        body.receiveShadow = true;
        const tape = new THREE.Mesh(new THREE.BoxGeometry(b.s * 1.02, b.s * 0.22, b.s * 1.02), this.matBoxTape);
        boxGroup.add(body, tape);
        boxGroup.position.set(b.x, b.y, b.z);
        boxGroup.rotation.y = ((idx % 5) - 2) * 0.08;
        worldGroup.add(boxGroup);
      });

      // Carriles y tolvas receptoras (Azul, Rojo, Verde)
      this.COLOR_LIST.forEach((c) => this.createLaneAndHopper(worldGroup, c));

      // Pistones neumáticos (Q, W, E)
      this.COLOR_LIST.forEach((c) => this.createPiston(worldGroup, c));
    }

    createLaneAndHopper(parent, colorObj) {
      const z = colorObj.z;
      const laneGroup = new THREE.Group();
      const borderMat = new THREE.MeshStandardMaterial({ color: colorObj.hex, roughness: 0.45, flatShading: true });
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.65 });
      const darkStripeMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.65 });

      const laneWidth = 2.4;
      const laneLength = 4.3;
      const laneX = 3.85;

      const topBorder = new THREE.Mesh(new THREE.BoxGeometry(laneLength, 0.04, 0.26), borderMat);
      topBorder.position.set(laneX, 0.02, z - laneWidth / 2);
      topBorder.receiveShadow = true;

      const bottomBorder = new THREE.Mesh(new THREE.BoxGeometry(laneLength, 0.04, 0.26), borderMat);
      bottomBorder.position.set(laneX, 0.02, z + laneWidth / 2);
      bottomBorder.receiveShadow = true;

      const stripe1 = new THREE.Mesh(new THREE.BoxGeometry(laneLength, 0.03, 0.62), whiteMat);
      stripe1.position.set(laneX, 0.015, z - 0.62);
      stripe1.receiveShadow = true;

      const stripe2 = new THREE.Mesh(new THREE.BoxGeometry(laneLength, 0.03, 0.62), darkStripeMat);
      stripe2.position.set(laneX, 0.015, z);
      stripe2.receiveShadow = true;

      const stripe3 = new THREE.Mesh(new THREE.BoxGeometry(laneLength, 0.03, 0.62), whiteMat);
      stripe3.position.set(laneX, 0.015, z + 0.62);
      stripe3.receiveShadow = true;

      laneGroup.add(topBorder, bottomBorder, stripe1, stripe2, stripe3);

      // Tolva receptora
      const hopperGroup = new THREE.Group();
      hopperGroup.position.set(6.4, 0, z);

      const legGeo = new THREE.BoxGeometry(0.45, 1.5, 2.2);
      const legLeft = new THREE.Mesh(legGeo, this.matMetalLight);
      legLeft.position.set(-0.75, 0.75, 0);
      legLeft.castShadow = true;
      legLeft.receiveShadow = true;

      const legRight = new THREE.Mesh(legGeo, this.matMetalLight);
      legRight.position.set(0.75, 0.75, 0);
      legRight.castShadow = true;
      legRight.receiveShadow = true;

      const funnelBase = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.55, 2.1), this.matMetalDark);
      funnelBase.position.set(0, 1.65, 0);
      funnelBase.castShadow = true;

      const rimY = 2.15;
      const rimThickness = 0.36;
      const rimHeight = 0.55;
      const rimSize = 2.55;

      const rimN = new THREE.Mesh(new THREE.BoxGeometry(rimSize, rimHeight, rimThickness), this.matMetalLight);
      rimN.position.set(0, rimY, -rimSize / 2 + rimThickness / 2);
      rimN.castShadow = true;

      const rimS = new THREE.Mesh(new THREE.BoxGeometry(rimSize, rimHeight, rimThickness), this.matMetalLight);
      rimS.position.set(0, rimY, rimSize / 2 - rimThickness / 2);
      rimS.castShadow = true;

      const rimW = new THREE.Mesh(new THREE.BoxGeometry(rimThickness, rimHeight, rimSize), this.matMetalLight);
      rimW.position.set(-rimSize / 2 + rimThickness / 2, rimY, 0);
      rimW.castShadow = true;

      const rimE = new THREE.Mesh(new THREE.BoxGeometry(rimThickness, rimHeight, rimSize), this.matMetalLight);
      rimE.position.set(rimSize / 2 - rimThickness / 2, rimY, 0);
      rimE.castShadow = true;

      const indicatorMat = new THREE.MeshStandardMaterial({
        color: colorObj.hex,
        emissive: colorObj.hex,
        emissiveIntensity: 0.25,
        roughness: 0.35
      });
      const indicatorRim = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.25, rimSize * 0.85), indicatorMat);
      indicatorRim.position.set(-rimSize / 2 - 0.05, rimY - 0.1, 0);

      const chuteHole = new THREE.Mesh(
        new THREE.BoxGeometry(1.75, 0.1, 1.75),
        new THREE.MeshBasicMaterial({ color: 0x111827 })
      );
      chuteHole.position.set(0, 1.95, 0);

      hopperGroup.add(legLeft, legRight, funnelBase, rimN, rimS, rimW, rimE, indicatorRim, chuteHole);
      parent.add(laneGroup, hopperGroup);

      this.hoppers.push({
        colorObj,
        group: hopperGroup,
        indicatorMat,
        flashTimer: 0,
        x: 6.4,
        z
      });
    }

    createKeyBadgeTexture(letter) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');

      ctx.beginPath();
      ctx.arc(128, 128, 118, 0, Math.PI * 2);
      ctx.fillStyle = '#1f242d';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(128, 128, 104, 0, Math.PI * 2);
      const grad = ctx.createLinearGradient(0, 20, 0, 236);
      grad.addColorStop(0, '#f59e0b');
      grad.addColorStop(1, '#b45309');
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.lineWidth = 8;
      ctx.strokeStyle = '#fde68a';
      ctx.stroke();

      ctx.font = '900 135px "Alfa Slab One", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 18;
      ctx.strokeStyle = '#16181d';
      ctx.strokeText(letter.toUpperCase(), 128, 136);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(letter.toUpperCase(), 128, 136);

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      return tex;
    }

    createSymbolTexture(symbol, bgHex, fgHex) {
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 128;
      const ctx = canvas.getContext('2d');

      ctx.fillStyle = bgHex;
      ctx.fillRect(0, 0, 128, 128);

      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, 118, 118);

      ctx.font = '900 76px "Alfa Slab One", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#111827';
      ctx.strokeText(symbol, 64, 68);
      ctx.fillStyle = fgHex;
      ctx.fillText(symbol, 64, 68);

      return new THREE.CanvasTexture(canvas);
    }

    createPiston(parent, colorObj) {
      const group = new THREE.Group();
      group.position.set(-4.1, 0, colorObj.z);

      const pedestal = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.1), this.matMetalDark);
      pedestal.position.set(-0.3, 0.45, 0);
      pedestal.castShadow = true;
      pedestal.receiveShadow = true;

      const housingGeo = new THREE.CylinderGeometry(0.68, 0.68, 2.35, 14);
      housingGeo.rotateZ(Math.PI / 2);
      const housing = new THREE.Mesh(housingGeo, this.matMetalDark);
      housing.position.set(0, 1.25, 0);
      housing.castShadow = true;
      housing.receiveShadow = true;

      const armGroup = new THREE.Group();
      armGroup.position.set(0.85, 1.25, 0);

      const shaftGeo = new THREE.CylinderGeometry(0.24, 0.24, 3.4, 12);
      shaftGeo.rotateZ(Math.PI / 2);
      const shaft = new THREE.Mesh(shaftGeo, this.matMetalLight);
      shaft.position.set(-1.35, 0, 0);
      shaft.castShadow = true;
      armGroup.add(shaft);

      [-0.6, -1.3, -2.0].forEach((rx) => {
        const ringGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.16, 12);
        ringGeo.rotateZ(Math.PI / 2);
        const ring = new THREE.Mesh(ringGeo, this.matTrimYellow);
        ring.position.set(rx, 0, 0);
        armGroup.add(ring);
      });

      const headMat = new THREE.MeshStandardMaterial({ color: colorObj.hex, roughness: 0.35, flatShading: true });
      const headGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.52, 16);
      headGeo.rotateZ(Math.PI / 2);
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(0.32, 0, 0);
      head.castShadow = true;
      armGroup.add(head);

      const badgeTex = this.createKeyBadgeTexture(colorObj.key);
      const badgeMat = new THREE.SpriteMaterial({ map: badgeTex, transparent: true });
      const badge = new THREE.Sprite(badgeMat);
      badge.position.set(0.15, 2.85, 0);
      badge.scale.set(1.45, 1.45, 1);

      group.add(pedestal, housing, armGroup, badge);
      parent.add(group);

      housing.userData.pistonKey = colorObj.key;
      head.userData.pistonKey = colorObj.key;
      badge.userData.pistonKey = colorObj.key;
      this.clickablePistonMeshes.push(housing, head, badge);

      this.pistons[colorObj.key] = {
        colorObj,
        group,
        arm: armGroup,
        badge,
        extension: 0,
        phase: 'idle',
        hitApplied: false
      };
    }

    applyTheme(theme) {
      this.theme = theme === 'night' ? 'night' : 'day';
      const isNight = this.theme === 'night';

      if (isNight) {
        this.scene.background = new THREE.Color(0x161a2e);
        this.scene.fog = new THREE.Fog(0x161a2e, 22, 48);
        this.hemiLight.color.setHex(0x6366f1);
        this.hemiLight.groundColor.setHex(0x1e293b);
        this.hemiLight.intensity = 0.62;
        this.dirLight.color.setHex(0xe0e7ff);
        this.dirLight.intensity = 0.68;
        this.matFloor.color.setHex(0x334155);
        this.matWall.color.setHex(0x1e2538);
        this.matWindowGlass.color.setHex(0x38bdf8);
        this.matWindowGlass.emissive.setHex(0x0284c7);
        this.matWindowGlass.emissiveIntensity = 0.85;
      } else {
        this.scene.background = new THREE.Color(0x525a69);
        this.scene.fog = new THREE.Fog(0x525a69, 24, 52);
        this.hemiLight.color.setHex(0xdbeafe);
        this.hemiLight.groundColor.setHex(0x475569);
        this.hemiLight.intensity = 0.78;
        this.dirLight.color.setHex(0xfffbeb);
        this.dirLight.intensity = 0.98;
        this.matFloor.color.setHex(0x9aa3b2);
        this.matWall.color.setHex(0x5c6473);
        this.matWindowGlass.color.setHex(0xdbeafe);
        this.matWindowGlass.emissive.setHex(0x93c5fd);
        this.matWindowGlass.emissiveIntensity = 0.35;
      }

      this.neonMeshes.forEach((m) => {
        m.visible = isNight;
      });
      this.neonLights.forEach((l) => {
        l.intensity = isNight ? 1.55 : 0;
      });
    }

    applyCameraPreset(index) {
      this.cameraPresetIndex = index % this.cameraPresets.length;
      const preset = this.cameraPresets[this.cameraPresetIndex];
      this.camera.position.copy(preset.pos);
      this.camera.lookAt(preset.look);
    }

    cycleCamera() {
      this.applyCameraPreset(this.cameraPresetIndex + 1);
      return this.cameraPresetIndex;
    }

    onResize(width, height) {
      if (!width || !height) return;
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }

    clearEntities() {
      this.activePackages.forEach((p) => this.scene.remove(p.mesh));
      this.activePackages.length = 0;

      this.particles.forEach((pt) => this.scene.remove(pt.mesh));
      this.particles.length = 0;

      Object.values(this.pistons).forEach((p) => {
        p.extension = 0;
        p.phase = 'idle';
        p.arm.position.x = 0.85;
      });
      this.burstRemaining = 0;
      this.shakeTime = 0;
    }

    startDemo() {
      this.clearEntities();
      this.modeType = 'demo';
      this.activeConfig = null;
      this.paused = false;
      this.beltSpeed = 3.9;
      this.effectiveBeltSpeed = 3.9;
      this.spawnInterval = 2.45;
      this.spawnTimer = 0.4;
      this.applyTheme('day');
    }

    startLevel(levelConfig) {
      this.clearEntities();
      const world = App.LevelConfig.getWorldById(levelConfig.worldId);
      this.modeType = 'story';
      this.activeConfig = levelConfig;
      this.paused = false;
      this.money = 0;
      this.sortedCount = 0;
      this.lostPackages = 0;
      this.maxLost = levelConfig.maxLost;
      this.combo = 0;
      this.maxCombo = 0;
      this.beltSpeed = levelConfig.baseSpeed;
      this.effectiveBeltSpeed = levelConfig.baseSpeed;
      this.spawnInterval = levelConfig.spawnInterval;
      this.spawnTimer = 0.55;
      this.speedLabel = 'NORMAL';

      this.applyTheme(world.theme);
      this.applyCameraPreset(this.cameraPresetIndex);
      this.emitHud();
    }

    startArcade(arcadeModeConfig) {
      this.clearEntities();
      this.modeType = 'arcade';
      this.activeConfig = arcadeModeConfig;
      this.paused = false;
      this.money = 0;
      this.sortedCount = 0;
      this.lostPackages = 0;
      this.maxLost = arcadeModeConfig.maxLost;
      this.combo = 0;
      this.maxCombo = 0;
      this.beltSpeed = arcadeModeConfig.baseSpeed;
      this.effectiveBeltSpeed = arcadeModeConfig.baseSpeed;
      this.spawnInterval = arcadeModeConfig.baseSpawn;
      this.spawnTimer = 0.5;
      this.speedLabel = 'NORMAL';

      this.applyTheme(arcadeModeConfig.theme || 'day');
      this.applyCameraPreset(this.cameraPresetIndex);
      this.emitHud();
    }

    setPaused(isPaused) {
      this.paused = isPaused;
    }

    // --- Creación de paquetes ---
    createPackageMesh(pkgType, colorObj) {
      const pkgGroup = new THREE.Group();
      const boxSize = 0.96;

      if (pkgType === 'bomb') {
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.4, metalness: 0.5, flatShading: true });
        const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 0), bodyMat);
        body.castShadow = true;
        body.receiveShadow = true;

        const bandMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.5, flatShading: true });
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.16, 12), bandMat);
        const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.22, 8), this.matMetalLight);
        cap.position.y = 0.55;

        const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
        const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), sparkMat);
        spark.position.set(0.06, 0.78, 0);

        const warnSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.bombTex, transparent: true }));
        warnSprite.position.set(0, 1.15, 0);
        warnSprite.scale.set(0.7, 0.7, 1);

        pkgGroup.add(body, band, cap, spark, warnSprite);
        pkgGroup.userData.spark = spark;
        return pkgGroup;
      }

      if (pkgType === 'mystery') {
        const bodyMat = new THREE.MeshStandardMaterial({
          color: 0x7e22ce,
          emissive: 0x581c87,
          emissiveIntensity: 0.45,
          roughness: 0.35,
          flatShading: true
        });
        const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(boxSize, boxSize, boxSize), bodyMat);
        boxMesh.castShadow = true;
        boxMesh.receiveShadow = true;

        const qRibbonMat = new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xc026d3, emissiveIntensity: 0.35 });
        const ribbonX = new THREE.Mesh(new THREE.BoxGeometry(boxSize * 1.03, boxSize * 1.03, 0.2), qRibbonMat);
        const ribbonZ = new THREE.Mesh(new THREE.BoxGeometry(0.2, boxSize * 1.03, boxSize * 1.03), qRibbonMat);

        const qSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.mysteryTex, transparent: true }));
        qSprite.position.set(0, 0.95, 0);
        qSprite.scale.set(0.75, 0.75, 1);

        pkgGroup.add(boxMesh, ribbonX, ribbonZ, qSprite);
        pkgGroup.userData.boxMesh = boxMesh;
        pkgGroup.userData.ribbonX = ribbonX;
        pkgGroup.userData.ribbonZ = ribbonZ;
        pkgGroup.userData.qSprite = qSprite;
        return pkgGroup;
      }

      const isGold = pkgType === 'golden';
      const boxMesh = new THREE.Mesh(
        new THREE.BoxGeometry(boxSize, boxSize, boxSize),
        isGold ? this.matBoxGold : this.matBoxCardboard
      );
      boxMesh.castShadow = true;
      boxMesh.receiveShadow = true;

      const ribbonMat = new THREE.MeshStandardMaterial({
        color: colorObj.hex,
        emissive: isGold ? colorObj.hex : 0x000000,
        emissiveIntensity: isGold ? 0.25 : 0,
        roughness: 0.35,
        flatShading: true
      });
      const ribbonX = new THREE.Mesh(new THREE.BoxGeometry(boxSize * 1.03, boxSize * 1.03, 0.2), ribbonMat);
      const ribbonZ = new THREE.Mesh(new THREE.BoxGeometry(0.2, boxSize * 1.03, boxSize * 1.03), ribbonMat);

      const bowLeft = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.22), ribbonMat);
      bowLeft.position.set(-0.14, boxSize * 0.54, 0);
      bowLeft.rotation.z = 0.35;

      const bowRight = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.22), ribbonMat);
      bowRight.position.set(0.14, boxSize * 0.54, 0);
      bowRight.rotation.z = -0.35;

      pkgGroup.add(boxMesh, ribbonX, ribbonZ, bowLeft, bowRight);
      return pkgGroup;
    }

    revealMysteryPackage(pkg) {
      if (pkg.revealed) return;
      pkg.revealed = true;

      const { boxMesh, ribbonX, ribbonZ, qSprite } = pkg.mesh.userData;
      if (boxMesh) boxMesh.material = this.matBoxCardboard;
      const ribbonMat = new THREE.MeshStandardMaterial({
        color: pkg.colorObj.hex,
        emissive: pkg.colorObj.hex,
        emissiveIntensity: 0.35,
        roughness: 0.35
      });
      if (ribbonX) ribbonX.material = ribbonMat;
      if (ribbonZ) ribbonZ.material = ribbonMat;
      if (qSprite) qSprite.visible = false;

      this.audio.playMysteryReveal();
      this.spawnBurstParticles(pkg.mesh.position.clone().add(new THREE.Vector3(0, 0.4, 0)), pkg.colorObj.hex, 10);
      this.projectFloatingText(pkg.mesh.position.clone().add(new THREE.Vector3(0, 1.3, 0)), `¡${pkg.colorObj.name}!`, pkg.colorObj.css);
    }

    spawnPackage() {
      const cfg = this.activeConfig;
      let pkgType = 'normal';

      if (this.modeType !== 'demo' && cfg) {
        const r = Math.random();
        const bombP = cfg.bombChance || 0;
        const mysteryP = cfg.mysteryChance || 0;
        const goldP = cfg.goldChance || 0;

        if (r < bombP) {
          pkgType = 'bomb';
        } else if (r < bombP + mysteryP) {
          pkgType = 'mystery';
        } else if (r < bombP + mysteryP + goldP) {
          pkgType = 'golden';
        }
      }

      const colorObj = this.COLOR_LIST[Math.floor(Math.random() * this.COLOR_LIST.length)];
      const mesh = this.createPackageMesh(pkgType, colorObj);
      mesh.position.set(0, 1.24, -10.4);
      this.scene.add(mesh);

      this.activePackages.push({
        mesh,
        type: pkgType,
        colorObj,
        revealed: pkgType !== 'mystery',
        state: 'on_belt',
        vx: 0,
        vy: 0,
        vz: 0,
        rotSpeed: new THREE.Vector3(0, 0, 0)
      });
    }

    spawnBurstParticles(worldPos, hexColor, count = 16) {
      const geo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
      const mat = new THREE.MeshBasicMaterial({ color: hexColor });

      for (let i = 0; i < count; i++) {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.copy(worldPos);
        this.scene.add(mesh);

        const angle = Math.random() * Math.PI * 2;
        const speed = 2.2 + Math.random() * 4.5;
        this.particles.push({
          mesh,
          vx: Math.cos(angle) * speed,
          vy: 3.5 + Math.random() * 4.5,
          vz: Math.sin(angle) * speed,
          life: 0.55 + Math.random() * 0.3
        });
      }
    }

    projectFloatingText(worldPos, text, colorCss) {
      const projected = worldPos.clone().project(this.camera);
      this.onFloatingText(projected.x, projected.y, text, colorCss);
    }

    // --- Controles de pistones ---
    triggerPiston(key, isDemo = false) {
      if (this.paused) return false;
      if (this.modeType === 'demo' && !isDemo) return false;

      const k = key.toLowerCase();
      const piston = this.pistons[k];
      if (!piston) return false;

      if (piston.phase === 'idle') {
        piston.phase = 'extending';
        piston.hitApplied = false;
        if (!isDemo) this.audio.playPiston();
        return true;
      }
      return false;
    }

    handlePointerDown(ndcX, ndcY) {
      if (this.paused || this.modeType === 'demo') return null;
      this.pointer.set(ndcX, ndcY);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.clickablePistonMeshes, false);
      if (hits.length > 0 && hits[0].object.userData.pistonKey) {
        const key = hits[0].object.userData.pistonKey;
        this.triggerPiston(key, false);
        return key;
      }
      return null;
    }

    // --- Puntuación y reglas ---
    emitHud(flashType = null) {
      this.onHudUpdate({
        modeType: this.modeType,
        config: this.activeConfig,
        money: this.money,
        sortedCount: this.sortedCount,
        lostPackages: this.lostPackages,
        maxLost: this.maxLost,
        combo: this.combo,
        speedLabel: this.speedLabel,
        flashType
      });
    }

    registerSuccess(pkg, hopper) {
      if (this.modeType === 'demo' || this.paused) return;

      this.combo += 1;
      if (this.combo > this.maxCombo) this.maxCombo = this.combo;
      this.sortedCount += 1;

      const isGolden = pkg.type === 'golden';
      const rewardMult = (this.activeConfig && this.activeConfig.rewardMult) || 1.0;

      let baseReward = 10;
      if (isGolden) {
        baseReward = this.combo >= 3 ? 30 : 25;
      } else {
        baseReward = this.combo >= 3 ? 15 : 10;
      }

      const earned = Math.round(baseReward * rewardMult);
      this.money += earned;
      hopper.flashTimer = 0.38;

      // Escalado progresivo de velocidad
      if (this.modeType === 'story') {
        const progress = Math.min(1, this.money / this.activeConfig.targetMoney);
        this.beltSpeed = this.activeConfig.baseSpeed + (this.activeConfig.maxSpeed - this.activeConfig.baseSpeed) * progress;
        this.spawnInterval = this.activeConfig.spawnInterval - (this.activeConfig.spawnInterval - this.activeConfig.minSpawnInterval) * progress;
      } else if (this.modeType === 'arcade') {
        this.beltSpeed = Math.min(9.4, this.activeConfig.baseSpeed + this.money * 0.012);
        this.spawnInterval = Math.max(0.88, this.activeConfig.baseSpawn - this.money * 0.0035);
      }

      const hopperPos = hopper.group.position;
      this.audio.playSuccess(this.combo, isGolden);
      this.spawnBurstParticles(
        hopperPos.clone().add(new THREE.Vector3(0, 2.3, 0)),
        isGolden ? 0xfacc15 : pkg.colorObj.hex,
        isGolden ? 26 : 18
      );

      let label = `+${earned} €`;
      if (isGolden) label = `★ +${earned} €`;
      else if (this.combo >= 3) label = `+${earned} € (x${this.combo})`;

      this.projectFloatingText(
        hopperPos.clone().add(new THREE.Vector3(0, 2.9, 0)),
        label,
        isGolden ? '#fde047' : '#4ade80'
      );

      this.emitHud('money');

      // Comprobar objetivo de nivel en Modo Historia
      if (this.modeType === 'story' && this.money >= this.activeConfig.targetMoney) {
        this.paused = true;
        const stars = this.lostPackages === 0 ? 3 : this.lostPackages === 1 ? 2 : 1;
        this.audio.playLevelComplete();
        this.onLevelComplete({
          level: this.activeConfig,
          money: this.money,
          sortedCount: this.sortedCount,
          lostPackages: this.lostPackages,
          maxCombo: this.maxCombo,
          stars
        });
      }
    }

    registerLoss(worldPos, reason = '¡Perdido!', isBomb = false) {
      if (this.modeType === 'demo' || this.paused) return;

      this.combo = 0;
      this.lostPackages += 1;
      this.shakeTime = isBomb ? 0.36 : 0.22;

      if (isBomb) {
        this.audio.playExplosion();
        this.spawnBurstParticles(worldPos, 0xf97316, 24);
        this.spawnBurstParticles(worldPos, 0xef4444, 16);
      } else {
        this.audio.playError();
        this.spawnBurstParticles(worldPos, 0xff4d4d, 14);
      }

      this.projectFloatingText(worldPos.clone().add(new THREE.Vector3(0, 1.3, 0)), reason, '#ff6b6b');
      this.emitHud('lost');

      const infinite = this.activeConfig && this.activeConfig.infinite;
      if (!infinite && this.lostPackages >= this.maxLost) {
        this.paused = true;
        this.onGameOver({
          modeType: this.modeType,
          config: this.activeConfig,
          money: this.money,
          sortedCount: this.sortedCount,
          maxCombo: this.maxCombo
        });
      }
    }

    // --- Bucle de simulación ---
    update(dt) {
      this.elapsed += dt;

      // Flotación suave de insignias Q, W, E
      Object.values(this.pistons).forEach((p, idx) => {
        p.badge.position.y = 2.85 + Math.sin(this.elapsed * 3 + idx) * 0.08;
      });

      // Destello de tolvas
      this.hoppers.forEach((h) => {
        if (h.flashTimer > 0) {
          h.flashTimer -= dt;
          h.indicatorMat.emissiveIntensity = 0.25 + Math.max(0, h.flashTimer) * 2.6;
        }
      });

      // Cámara: orbital en menú, sacudida en fallo
      const basePreset = this.cameraPresets[this.cameraPresetIndex];
      if (this.modeType === 'demo') {
        this.camera.position.x = basePreset.pos.x + Math.sin(this.elapsed * 0.42) * 1.1;
        this.camera.position.y = basePreset.pos.y + Math.cos(this.elapsed * 0.32) * 0.3;
        this.camera.position.z = basePreset.pos.z + Math.sin(this.elapsed * 0.25) * 0.5;
        this.camera.lookAt(basePreset.look);
      } else if (this.shakeTime > 0) {
        this.shakeTime -= dt;
        const mag = this.shakeTime * 0.72;
        this.camera.position.set(
          basePreset.pos.x + (Math.random() - 0.5) * mag,
          basePreset.pos.y + (Math.random() - 0.5) * mag,
          basePreset.pos.z
        );
      } else {
        this.camera.position.lerp(basePreset.pos, 0.14);
        this.camera.lookAt(basePreset.look);
      }

      if (this.paused) {
        this.updateParticles(dt);
        return;
      }

      // Velocidad efectiva de cinta (soporta velocidad variable en Mundo 2)
      let speedMult = 1.0;
      if (this.modeType !== 'demo' && this.activeConfig && this.activeConfig.variableSpeed) {
        const wave = Math.sin(this.elapsed * 0.85);
        speedMult = 1.0 + wave * 0.28;
        const nextLabel = speedMult > 1.14 ? 'TURBO' : speedMult < 0.86 ? 'LENTA' : 'NORMAL';
        if (nextLabel !== this.speedLabel) {
          this.speedLabel = nextLabel;
          this.onSpeedStateChange(nextLabel);
        }
      }
      this.effectiveBeltSpeed = this.beltSpeed * speedMult;

      // Girar rodillos
      const rollerSpin = (this.effectiveBeltSpeed / 0.22) * dt;
      for (let i = 0; i < this.rollers.length; i++) {
        this.rollers[i].rotation.x += rollerSpin;
      }

      // Generación de paquetes (y ráfagas de 3 en jefes/niveles avanzados)
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnPackage();
        if (this.burstRemaining > 0) {
          this.burstRemaining -= 1;
          this.spawnTimer = 0.52;
        } else if (
          this.modeType !== 'demo' &&
          this.activeConfig &&
          this.activeConfig.burstChance > 0 &&
          Math.random() < this.activeConfig.burstChance
        ) {
          this.burstRemaining = 2; // 1 ya salió + 2 más = ráfaga de 3
          this.spawnTimer = 0.52;
          this.projectFloatingText(new THREE.Vector3(0, 3.6, -7.2), '⚡ ¡RÁFAGA x3!', '#38bdf8');
        } else {
          this.spawnTimer = this.modeType === 'demo' ? 2.45 : this.spawnInterval;
        }
      }

      // Auto-clasificación en modo demo del menú
      if (this.modeType === 'demo') {
        for (const pkg of this.activePackages) {
          if (pkg.state === 'on_belt' && Math.abs(pkg.mesh.position.z - pkg.colorObj.z) < 0.28) {
            this.triggerPiston(pkg.colorObj.key, true);
          }
        }
      }

      // Actualizar pistones
      const maxReach = 3.25;
      Object.values(this.pistons).forEach((p) => {
        if (p.phase === 'extending') {
          p.extension += dt * 11.8;
          if (p.extension >= 1) {
            p.extension = 1;
            p.phase = 'retracting';
          }

          if (!p.hitApplied && p.extension > 0.35) {
            for (let i = 0; i < this.activePackages.length; i++) {
              const pkg = this.activePackages[i];
              if (pkg.state === 'on_belt') {
                const dz = Math.abs(pkg.mesh.position.z - p.colorObj.z);
                if (dz <= 1.25) {
                  p.hitApplied = true;

                  // Si golpea una BOMBA -> explota y resta vida
                  if (pkg.type === 'bomb') {
                    const pos = pkg.mesh.position.clone();
                    this.scene.remove(pkg.mesh);
                    this.activePackages.splice(i, 1);
                    this.registerLoss(pos, '💥 ¡BOMBA!', true);
                    break;
                  }

                  pkg.state = 'launched';
                  pkg.vx = 10.2;
                  pkg.vy = 5.4;
                  pkg.vz = (p.colorObj.z - pkg.mesh.position.z) * 2.2;
                  pkg.rotSpeed.set(
                    (Math.random() - 0.5) * 6,
                    (Math.random() - 0.5) * 6,
                    -6.5
                  );
                  if (this.modeType !== 'demo') this.audio.playHit();
                  break;
                }
              }
            }
          }
        } else if (p.phase === 'retracting') {
          p.extension -= dt * 5.4;
          if (p.extension <= 0) {
            p.extension = 0;
            p.phase = 'idle';
          }
        }

        p.arm.position.x = 0.85 + p.extension * maxReach;
      });

      // Actualizar paquetes activos
      for (let i = this.activePackages.length - 1; i >= 0; i--) {
        const pkg = this.activePackages[i];

        // Animación de chispa de bomba
        if (pkg.type === 'bomb' && pkg.mesh.userData.spark) {
          const s = 0.8 + Math.sin(this.elapsed * 22) * 0.35;
          pkg.mesh.userData.spark.scale.setScalar(s);
        }

        if (pkg.state === 'on_belt') {
          pkg.mesh.position.z += this.effectiveBeltSpeed * dt;

          // Revelar paquete misterioso a mitad de camino antes de los pistones
          if (pkg.type === 'mystery' && !pkg.revealed && pkg.mesh.position.z >= -6.6) {
            this.revealMysteryPackage(pkg);
          }

          if (pkg.mesh.position.z > 10.1) {
            if (pkg.type === 'bomb') {
              // Dejar pasar una bomba es seguro
              this.audio.playBombSafe();
              this.projectFloatingText(pkg.mesh.position.clone().add(new THREE.Vector3(0, 1.0, 0)), '✓ Bomba evitada', '#94a3b8');
              this.scene.remove(pkg.mesh);
              this.activePackages.splice(i, 1);
              continue;
            }
            pkg.state = 'falling_end';
            pkg.vy = -1.5;
            pkg.vz = this.effectiveBeltSpeed * 0.75;
            pkg.rotSpeed.x = 4.5;
          }
        } else if (pkg.state === 'launched') {
          pkg.mesh.position.x += pkg.vx * dt;
          pkg.mesh.position.y += pkg.vy * dt;
          pkg.mesh.position.z += pkg.vz * dt;
          pkg.vy -= 14.5 * dt;

          pkg.mesh.rotation.x += pkg.rotSpeed.x * dt;
          pkg.mesh.rotation.y += pkg.rotSpeed.y * dt;
          pkg.mesh.rotation.z += pkg.rotSpeed.z * dt;

          if (pkg.mesh.position.x >= 5.5 && pkg.mesh.position.y <= 2.35) {
            let matchedHopper = null;
            for (const h of this.hoppers) {
              if (Math.abs(pkg.mesh.position.z - h.z) < 1.35) {
                matchedHopper = h;
                break;
              }
            }

            if (matchedHopper && matchedHopper.colorObj.id === pkg.colorObj.id) {
              if (this.modeType !== 'demo') {
                this.registerSuccess(pkg, matchedHopper);
              } else {
                matchedHopper.flashTimer = 0.3;
                this.spawnBurstParticles(
                  matchedHopper.group.position.clone().add(new THREE.Vector3(0, 2.3, 0)),
                  pkg.colorObj.hex,
                  12
                );
              }
            } else {
              this.registerLoss(pkg.mesh.position.clone(), '¡Tolva incorrecta!');
            }

            this.scene.remove(pkg.mesh);
            this.activePackages.splice(i, 1);
            continue;
          }

          if (pkg.mesh.position.y < 0.4) {
            this.registerLoss(pkg.mesh.position.clone(), '¡Caído!');
            this.scene.remove(pkg.mesh);
            this.activePackages.splice(i, 1);
            continue;
          }
        } else if (pkg.state === 'falling_end') {
          pkg.mesh.position.y += pkg.vy * dt;
          pkg.mesh.position.z += pkg.vz * dt;
          pkg.vy -= 15.0 * dt;
          pkg.mesh.rotation.x += pkg.rotSpeed.x * dt;

          if (pkg.mesh.position.y < 0.35) {
            this.registerLoss(pkg.mesh.position.clone(), '¡Se escapó!');
            this.scene.remove(pkg.mesh);
            this.activePackages.splice(i, 1);
            continue;
          }
        }
      }

      this.updateParticles(dt);
    }

    updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const pt = this.particles[i];
        pt.life -= dt;
        pt.mesh.position.x += pt.vx * dt;
        pt.mesh.position.y += pt.vy * dt;
        pt.mesh.position.z += pt.vz * dt;
        pt.vy -= 12 * dt;
        pt.mesh.rotation.x += 5 * dt;
        pt.mesh.rotation.y += 5 * dt;
        pt.mesh.scale.setScalar(Math.max(0.01, pt.life));

        if (pt.life <= 0) {
          this.scene.remove(pt.mesh);
          this.particles.splice(i, 1);
        }
      }
    }

    render(renderer) {
      renderer.render(this.scene, this.camera);
    }
  }

  App.FactoryGameplayScene = FactoryGameplayScene;
})(window);
