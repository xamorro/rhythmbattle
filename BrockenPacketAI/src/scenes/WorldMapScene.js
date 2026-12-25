/**
 * WorldMapScene.js
 * Escena 3D de mapa de mundos estilo diorama isométrico (Super Mario 3D World).
 * Soporta Mundo 1 (Praderas Logísticas) y Mundo 2 (Puerto Industrial) navegables con avatar 3D.
 */
(function (global) {
  'use strict';

  const App = (global.ClasificadorApp = global.ClasificadorApp || {});

  class WorldMapScene {
    constructor(options) {
      this.storage = options.storage;
      this.audio = options.audio;
      this.onNodeSelected = options.onNodeSelected || (() => {});
      this.onEnterLevel = options.onEnterLevel || (() => {});

      this.scene = new THREE.Scene();
      this.camera = new THREE.PerspectiveCamera(36, 16 / 9, 0.1, 140);
      this.cameraTarget = new THREE.Vector3(0, 0.8, 0);
      this.cameraBaseOffset = new THREE.Vector3(0, 14.8, 17.5);
      this.camera.position.copy(this.cameraBaseOffset);
      this.camera.lookAt(this.cameraTarget);

      this.worldId = 1;
      this.worldConfig = App.LevelConfig.getWorldById(1);
      this.selectedLevelId = '1-1';
      this.elapsed = 0;

      // Grupos de escena
      this.worldRoot = new THREE.Group();
      this.scene.add(this.worldRoot);

      this.nodeEntries = []; // { level, group, topMesh, ringMesh, starMeshes, pos }
      this.clickableMeshes = [];
      this.animatedWater = null;
      this.floatingProps = [];

      // Avatar del operario low-poly
      this.avatar = null;
      this.avatarPos = new THREE.Vector3(-6.2, 0.65, 3.4);
      this.avatarQueue = []; // lista de puntos Vector3 para caminar por el camino
      this.avatarMove = null; // { from, to, t, duration }

      this.raycaster = new THREE.Raycaster();
      this.pointer = new THREE.Vector2();

      this.buildLights();
      this.loadWorld(1);
    }

    buildLights() {
      this.hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x3b82f6, 0.85);
      this.scene.add(this.hemiLight);

      this.dirLight = new THREE.DirectionalLight(0xfffbeb, 1.05);
      this.dirLight.position.set(12, 22, 14);
      this.dirLight.castShadow = true;
      this.dirLight.shadow.mapSize.width = 2048;
      this.dirLight.shadow.mapSize.height = 2048;
      this.dirLight.shadow.camera.near = 2;
      this.dirLight.shadow.camera.far = 55;
      const d = 18;
      this.dirLight.shadow.camera.left = -d;
      this.dirLight.shadow.camera.right = d;
      this.dirLight.shadow.camera.top = d;
      this.dirLight.shadow.camera.bottom = -d;
      this.dirLight.shadow.bias = -0.0006;
      this.scene.add(this.dirLight);
    }

    clearWorldRoot() {
      while (this.worldRoot.children.length > 0) {
        this.worldRoot.remove(this.worldRoot.children[0]);
      }
      this.nodeEntries = [];
      this.clickableMeshes = [];
      this.floatingProps = [];
      this.animatedWater = null;
      this.avatar = null;
      this.avatarQueue = [];
      this.avatarMove = null;
    }

    createCheckerTexture(hexA, hexB, squares = 10) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');
      const size = canvas.width / squares;
      const colA = '#' + hexA.toString(16).padStart(6, '0');
      const colB = '#' + hexB.toString(16).padStart(6, '0');

      for (let y = 0; y < squares; y++) {
        for (let x = 0; x < squares; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? colA : colB;
          ctx.fillRect(x * size, y * size, size, size);
        }
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.anisotropy = 4;
      return tex;
    }

    createNodeTopTexture(level, unlocked, stars) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');

      // Fondo de la plataforma
      if (!unlocked) {
        ctx.fillStyle = '#475569';
      } else if (stars > 0) {
        ctx.fillStyle = '#22c55e';
      } else if (level.isBoss) {
        ctx.fillStyle = '#ef4444';
      } else {
        ctx.fillStyle = '#3b82f6';
      }
      ctx.fillRect(0, 0, 256, 256);

      // Marco interior amarillo
      ctx.strokeStyle = unlocked ? '#facc15' : '#94a3b8';
      ctx.lineWidth = 22;
      ctx.strokeRect(11, 11, 234, 234);

      // Símbolo principal
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 14;
      ctx.strokeStyle = '#18181b';

      if (!unlocked) {
        ctx.font = '900 100px "Inter", sans-serif';
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText('🔒', 128, 124);
      } else if (stars > 0) {
        ctx.font = '900 72px "Alfa Slab One", Georgia, serif';
        ctx.strokeText(level.id, 128, 96);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(level.id, 128, 96);

        ctx.font = '900 64px "Inter", sans-serif';
        ctx.strokeText('✓', 128, 178);
        ctx.fillStyle = '#fef08a';
        ctx.fillText('✓', 128, 178);
      } else {
        ctx.font = '900 130px "Alfa Slab One", Georgia, serif';
        const sym = level.isBoss ? '★' : '?';
        ctx.strokeText(sym, 128, 134);
        ctx.fillStyle = '#fef08a';
        ctx.fillText(sym, 128, 134);
      }

      const tex = new THREE.CanvasTexture(canvas);
      tex.anisotropy = 4;
      return tex;
    }

    loadWorld(worldId) {
      this.clearWorldRoot();
      this.worldId = worldId;
      this.worldConfig = App.LevelConfig.getWorldById(worldId);
      const pal = this.worldConfig.mapPalette;
      const isNight = this.worldConfig.theme === 'night';

      // Fondo y niebla
      this.scene.background = new THREE.Color(pal.sky);
      this.scene.fog = new THREE.Fog(pal.fog, 28, 72);

      // Ajuste de iluminación según mundo
      if (isNight) {
        this.hemiLight.color.setHex(0x818cf8);
        this.hemiLight.groundColor.setHex(0x0f172a);
        this.hemiLight.intensity = 0.72;
        this.dirLight.color.setHex(0xc7d2fe);
        this.dirLight.intensity = 0.85;
      } else {
        this.hemiLight.color.setHex(0xe0f2fe);
        this.hemiLight.groundColor.setHex(0x22c3d8);
        this.hemiLight.intensity = 0.88;
        this.dirLight.color.setHex(0xfffbeb);
        this.dirLight.intensity = 1.05;
      }

      this.buildWaterAndIsland(pal, isNight);
      this.buildPaths(pal);
      this.buildDecorations(pal, isNight);
      this.buildLevelNodes();
      this.buildAvatar();

      // Colocar avatar en el último nodo visitado (o primero desbloqueado)
      const lastId = this.storage.getLastNode(worldId);
      const targetLevel = this.worldConfig.levels.find((l) => l.id === lastId && this.storage.isLevelUnlocked(l.id))
        || this.worldConfig.levels[0];

      this.selectedLevelId = targetLevel.id;
      this.avatarPos.set(targetLevel.mapPos.x, 0.72, targetLevel.mapPos.z);
      this.avatar.position.copy(this.avatarPos);
      this.updateNodeHighlights();
      this.onNodeSelected(targetLevel);
    }

    refreshProgress() {
      this.nodeEntries.forEach((entry) => {
        const unlocked = this.storage.isLevelUnlocked(entry.level.id);
        const stars = this.storage.getLevelStars(entry.level.id);
        entry.topMesh.material.map = this.createNodeTopTexture(entry.level, unlocked, stars);
        entry.topMesh.material.needsUpdate = true;

        entry.starMeshes.forEach((sMesh, idx) => {
          const earned = idx < stars;
          sMesh.material.color.setHex(earned ? 0xfacc15 : 0x475569);
          sMesh.material.emissive.setHex(earned ? 0xd97706 : 0x000000);
          sMesh.material.emissiveIntensity = earned ? 0.55 : 0;
          sMesh.material.opacity = earned ? 1.0 : 0.45;
        });
      });
      this.updateNodeHighlights();
    }

    buildWaterAndIsland(pal, isNight) {
      // Agua turquesa brillante alrededor
      const waterGeo = new THREE.PlaneGeometry(90, 90, 24, 24);
      waterGeo.rotateX(-Math.PI / 2);
      const waterMat = new THREE.MeshStandardMaterial({
        color: pal.water,
        roughness: 0.25,
        metalness: 0.15,
        flatShading: true
      });
      const water = new THREE.Mesh(waterGeo, waterMat);
      water.position.y = -0.85;
      water.receiveShadow = true;
      this.worldRoot.add(water);
      this.animatedWater = water;

      // Espuma / borde brillante alrededor de la isla
      const foamMat = new THREE.MeshBasicMaterial({
        color: isNight ? 0x38bdf8 : 0xe0f2fe,
        transparent: true,
        opacity: isNight ? 0.4 : 0.65
      });
      const foam = new THREE.Mesh(new THREE.CylinderGeometry(12.3, 12.6, 0.08, 12), foamMat);
      foam.scale.set(1.22, 1, 0.86);
      foam.position.set(0, -0.78, 0.2);
      this.worldRoot.add(foam);

      // Base de playa de arena / muelle con bordes redondeados (cilindro low-poly ancho)
      const sandMat = new THREE.MeshStandardMaterial({ color: pal.sand, roughness: 0.85, flatShading: true });
      const beachBase = new THREE.Mesh(new THREE.CylinderGeometry(11.3, 12.0, 1.0, 12), sandMat);
      beachBase.scale.set(1.2, 1, 0.84);
      beachBase.position.set(0, -0.45, 0.2);
      beachBase.receiveShadow = true;
      beachBase.castShadow = true;
      this.worldRoot.add(beachBase);

      // Terreno principal con césped cuadriculado (checkerboard suave)
      const grassTex = this.createCheckerTexture(pal.grassA, pal.grassB, 14);
      const grassTopMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.8 });
      const grassSideMat = new THREE.MeshStandardMaterial({ color: pal.grassB, roughness: 0.85, flatShading: true });

      const grassIsland = new THREE.Mesh(
        new THREE.CylinderGeometry(10.2, 10.6, 0.72, 12),
        [grassSideMat, grassTopMat, grassSideMat]
      );
      grassIsland.scale.set(1.18, 1, 0.82);
      grassIsland.position.set(0, 0.14, 0.2);
      grassIsland.receiveShadow = true;
      grassIsland.castShadow = true;
      this.worldRoot.add(grassIsland);

      // Isla flotante secundaria decorativa al fondo
      const miniBase = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.9, 8), sandMat);
      miniBase.position.set(-13.2, -0.35, -7.2);
      const miniTop = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 0.55, 8), grassSideMat);
      miniTop.position.set(-13.2, 0.2, -7.2);
      this.worldRoot.add(miniBase, miniTop);
    }

    buildPaths(pal) {
      const pathMat = new THREE.MeshStandardMaterial({ color: pal.path, roughness: 0.9, flatShading: true });
      const levels = this.worldConfig.levels;

      for (let i = 0; i < levels.length - 1; i++) {
        const a = levels[i].mapPos;
        const b = levels[i + 1].mapPos;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        const steps = Math.max(4, Math.floor(dist / 0.75));

        for (let s = 0; s <= steps; s++) {
          const t = s / steps;
          const px = a.x + dx * t;
          const pz = a.z + dz * t;
          const tile = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.14, 7), pathMat);
          tile.position.set(px, 0.52, pz);
          tile.receiveShadow = true;
          this.worldRoot.add(tile);
        }
      }
    }

    buildDecorations(pal, isNight) {
      // Bloques de terreno escalonados (colinas low-poly)
      const hillTopMat = new THREE.MeshStandardMaterial({ color: pal.hillA, roughness: 0.75, flatShading: true });
      const hillSideMat = new THREE.MeshStandardMaterial({ color: pal.hillB, roughness: 0.85, flatShading: true });

      const hills = [
        { x: -7.6, z: -4.2, w: 3.4, h: 1.4, d: 2.8 },
        { x: -6.8, z: -4.6, w: 2.0, h: 2.2, d: 1.8 },
        { x: -1.4, z: -4.8, w: 3.6, h: 1.5, d: 2.6 },
        { x:  8.5, z:  2.8, w: 3.0, h: 1.3, d: 2.6 },
        { x:  9.0, z:  2.9, w: 1.7, h: 2.1, d: 1.5 }
      ];
      hills.forEach((h) => {
        const block = new THREE.Mesh(new THREE.BoxGeometry(h.w, h.h, h.d), hillSideMat);
        block.position.set(h.x, 0.5 + h.h / 2, h.z);
        block.castShadow = true;
        block.receiveShadow = true;
        const cap = new THREE.Mesh(new THREE.BoxGeometry(h.w + 0.14, 0.28, h.d + 0.14), hillTopMat);
        cap.position.set(h.x, 0.5 + h.h + 0.08, h.z);
        cap.castShadow = true;
        cap.receiveShadow = true;
        this.worldRoot.add(block, cap);
      });

      if (!isNight) {
        // MUNDO 1: Árboles cúbicos, vallas blancas, flores y camión de reparto
        const treeCoords = [
          [-9.0, 1.0], [-8.2, -1.8], [-4.5, -3.5], [1.8, -4.4],
          [4.8, 4.2], [7.8, -0.5], [-3.2, 5.1], [-13.0, -7.0]
        ];
        treeCoords.forEach(([tx, tz], i) => {
          this.worldRoot.add(this.createCubicTree(tx, tz, 0.85 + (i % 3) * 0.18));
        });

        // Vallas blancas
        this.createWhiteFence(-7.6, 5.1, 4, 0);
        this.createWhiteFence(2.8, 5.2, 4, 0.15);
        this.createWhiteFence(2.2, -5.0, 4, -0.1);

        // Grupos de flores blancas y amarillas
        const flowerClusters = [
          [-4.8, 3.8], [-1.2, 2.6], [2.4, 2.4], [5.4, 1.5],
          [-5.2, -0.6], [0.5, -1.8], [4.5, -2.5]
        ];
        flowerClusters.forEach(([fx, fz]) => this.createFlowerCluster(fx, fz));

        // Vehículo inicial: Camión de reparto low-poly junto al nodo 1-1
        const truck = this.createDeliveryTruck();
        truck.position.set(-8.6, 0.5, 4.2);
        truck.rotation.y = 0.55;
        this.worldRoot.add(truck);
      } else {
        // MUNDO 2: Contenedores portuarios, farolas de neón y barco de carga
        const containers = [
          { x: -8.2, z: -2.0, color: 0x0284c7, rot: 0.2 },
          { x: -4.2, z: -3.8, color: 0xd946ef, rot: -0.1 },
          { x:  4.5, z:  4.2, color: 0xf59e0b, rot: 0.35 },
          { x:  8.2, z: -0.8, color: 0x10b981, rot: -0.25 }
        ];
        containers.forEach((c) => {
          const mat = new THREE.MeshStandardMaterial({ color: c.color, roughness: 0.45, flatShading: true });
          const box = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.1), mat);
          box.position.set(c.x, 1.1, c.z);
          box.rotation.y = c.rot;
          box.castShadow = true;
          box.receiveShadow = true;
          this.worldRoot.add(box);
        });

        // Farolas de neón cian
        const lampCoords = [[-5.0, 4.8], [-0.8, 4.8], [3.0, -3.5], [7.5, -4.6]];
        lampCoords.forEach(([lx, lz]) => this.worldRoot.add(this.createNeonLamp(lx, lz)));

        // Barco carguero low-poly flotando cerca del muelle
        const ship = this.createCargoShip();
        ship.position.set(-10.8, -0.55, 6.2);
        ship.rotation.y = 0.6;
        this.worldRoot.add(ship);
        this.floatingProps.push({ mesh: ship, baseY: -0.55, phase: 0 });
      }
    }

    createCubicTree(x, z, scale = 1) {
      const g = new THREE.Group();
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.9, flatShading: true });
      const leafA = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.7, flatShading: true });
      const leafB = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7, flatShading: true });

      const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.1, 0.42), trunkMat);
      trunk.position.y = 0.55;
      trunk.castShadow = true;

      const crown1 = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.0, 1.35), leafA);
      crown1.position.y = 1.45;
      crown1.castShadow = true;

      const crown2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.75, 0.95), leafB);
      crown2.position.y = 2.2;
      crown2.castShadow = true;

      g.add(trunk, crown1, crown2);
      g.position.set(x, 0.5, z);
      g.scale.setScalar(scale);
      return g;
    }

    createWhiteFence(startX, startZ, postsCount = 4, rotY = 0) {
      const g = new THREE.Group();
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6, flatShading: true });
      const spacing = 0.75;
      const totalLen = (postsCount - 1) * spacing;

      for (let i = 0; i < postsCount; i++) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.65, 0.14), whiteMat);
        post.position.set(i * spacing, 0.32, 0);
        post.castShadow = true;
        g.add(post);
      }

      const bar1 = new THREE.Mesh(new THREE.BoxGeometry(totalLen + 0.15, 0.1, 0.08), whiteMat);
      bar1.position.set(totalLen / 2, 0.48, 0);
      const bar2 = new THREE.Mesh(new THREE.BoxGeometry(totalLen + 0.15, 0.1, 0.08), whiteMat);
      bar2.position.set(totalLen / 2, 0.24, 0);
      g.add(bar1, bar2);

      g.position.set(startX, 0.5, startZ);
      g.rotation.y = rotY;
      this.worldRoot.add(g);
    }

    createFlowerCluster(cx, cz) {
      const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
      const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.5 });
      const stemMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.8 });

      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + cx;
        const r = 0.25 + (i % 2) * 0.2;
        const fx = cx + Math.cos(ang) * r;
        const fz = cz + Math.sin(ang) * r;

        const stem = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.06), stemMat);
        stem.position.set(fx, 0.59, fz);
        const petal = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.18), i % 2 === 0 ? whiteMat : yellowMat);
        petal.position.set(fx, 0.72, fz);
        this.worldRoot.add(stem, petal);
      }
    }

    createDeliveryTruck() {
      const g = new THREE.Group();
      const cargoMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5, flatShading: true });
      const cabMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45, flatShading: true });
      const stripeMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
      const glassMat = new THREE.MeshStandardMaterial({ color: 0x93c5fd, roughness: 0.2 });
      const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });

      const cargo = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.15, 1.15), cargoMat);
      cargo.position.set(-0.35, 0.82, 0);
      cargo.castShadow = true;

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.22, 1.18), stripeMat);
      stripe.position.set(-0.35, 0.65, 0);

      const cab = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.85, 1.08), cabMat);
      cab.position.set(0.76, 0.66, 0);
      cab.castShadow = true;

      const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.35, 0.88), glassMat);
      windshield.position.set(1.12, 0.78, 0);

      const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.18, 10);
      wheelGeo.rotateX(Math.PI / 2);
      [[-0.75, 0.55], [-0.75, -0.55], [0.72, 0.55], [0.72, -0.55]].forEach(([wx, wz]) => {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.position.set(wx, 0.24, wz);
        g.add(w);
      });

      g.add(cargo, stripe, cab, windshield);
      return g;
    }

    createNeonLamp(x, z) {
      const g = new THREE.Group();
      const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.4, roughness: 0.5 });
      const bulbMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x22d3ee, emissiveIntensity: 1.5 });
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.2, 8), poleMat);
      pole.position.y = 1.1;
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.2, 0.45), bulbMat);
      bulb.position.y = 2.25;
      g.add(pole, bulb);
      g.position.set(x, 0.5, z);
      return g;
    }

    createCargoShip() {
      const g = new THREE.Group();
      const hullMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, flatShading: true });
      const trimMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5, flatShading: true });
      const cabinMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, flatShading: true });
      const c1Mat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.4 });
      const c2Mat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });

      const hull = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.75, 1.5), hullMat);
      hull.position.y = 0.2;
      const trim = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.18, 1.54), trimMat);
      trim.position.y = 0.5;
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.0, 1.2), cabinMat);
      cabin.position.set(-1.05, 1.0, 0);
      const cont1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 1.1), c1Mat);
      cont1.position.set(0.15, 0.88, 0);
      const cont2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.65, 1.1), c2Mat);
      cont2.position.set(1.18, 0.88, 0);

      g.add(hull, trim, cabin, cont1, cont2);
      return g;
    }

    buildLevelNodes() {
      const levels = this.worldConfig.levels;
      const borderMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, flatShading: true });
      const lockedBorderMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6, flatShading: true });

      levels.forEach((level) => {
        const unlocked = this.storage.isLevelUnlocked(level.id);
        const stars = this.storage.getLevelStars(level.id);

        const group = new THREE.Group();
        group.position.set(level.mapPos.x, 0.52, level.mapPos.z);

        // Plataforma cuadrada elevada con borde amarillo
        const baseSize = level.isBoss ? 2.1 : 1.75;
        const base = new THREE.Mesh(
          new THREE.BoxGeometry(baseSize, 0.34, baseSize),
          unlocked ? borderMat : lockedBorderMat
        );
        base.position.y = 0.17;
        base.castShadow = true;
        base.receiveShadow = true;

        // Cara superior con textura (? / ✓ / 🔒)
        const topTex = this.createNodeTopTexture(level, unlocked, stars);
        const topMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.4 });
        const topMesh = new THREE.Mesh(new THREE.PlaneGeometry(baseSize - 0.18, baseSize - 0.18), topMat);
        topMesh.rotation.x = -Math.PI / 2;
        topMesh.position.y = 0.35;

        // Aro de selección pulsante
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xffffff,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide
        });
        const ringMesh = new THREE.Mesh(new THREE.RingGeometry(baseSize * 0.66, baseSize * 0.78, 4), ringMat);
        ringMesh.rotation.x = -Math.PI / 2;
        ringMesh.rotation.z = Math.PI / 4;
        ringMesh.position.y = 0.06;
        ringMesh.visible = false;

        // 3 estrellas 3D flotando encima del nodo
        const starMeshes = [];
        const starGeo = new THREE.OctahedronGeometry(0.2, 0);
        [-0.52, 0, 0.52].forEach((sx, idx) => {
          const earned = idx < stars;
          const sMat = new THREE.MeshStandardMaterial({
            color: earned ? 0xfacc15 : 0x475569,
            emissive: earned ? 0xd97706 : 0x000000,
            emissiveIntensity: earned ? 0.55 : 0,
            roughness: 0.25,
            transparent: true,
            opacity: earned ? 1.0 : 0.45,
            flatShading: true
          });
          const star = new THREE.Mesh(starGeo, sMat);
          star.position.set(sx, 2.2 + (idx === 1 ? 0.22 : 0), 0);
          group.add(star);
          starMeshes.push(star);
        });

        base.userData.levelId = level.id;
        topMesh.userData.levelId = level.id;
        this.clickableMeshes.push(base, topMesh);

        group.add(base, topMesh, ringMesh);
        this.worldRoot.add(group);

        this.nodeEntries.push({
          level,
          group,
          topMesh,
          ringMesh,
          starMeshes,
          pos: new THREE.Vector3(level.mapPos.x, 0.72, level.mapPos.z)
        });
      });
    }

    buildAvatar() {
      // Robot operario low-poly con gorra
      const g = new THREE.Group();

      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.45, flatShading: true });
      const headMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5, flatShading: true });
      const capMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4, flatShading: true });
      const visorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.2 });
      const bootMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 });

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.56, 0.42), bodyMat);
      torso.position.y = 0.62;
      torso.castShadow = true;

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.46, 0.46), headMat);
      head.position.y = 1.14;
      head.castShadow = true;

      const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.08), visorMat);
      eyes.position.set(0, 1.15, 0.23);

      const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.18, 0.52), capMat);
      capCrown.position.set(0, 1.44, 0);
      capCrown.castShadow = true;

      const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.07, 0.3), capMat);
      capBrim.position.set(0, 1.36, 0.34);

      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.2), bootMat);
      legL.position.set(-0.15, 0.17, 0);
      const legR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.34, 0.2), bootMat);
      legR.position.set(0.15, 0.17, 0);

      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.42, 0.16), bodyMat);
      armL.position.set(-0.38, 0.65, 0);
      const armR = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.42, 0.16), bodyMat);
      armR.position.set(0.38, 0.65, 0);

      g.add(torso, head, eyes, capCrown, capBrim, legL, legR, armL, armR);
      g.userData = { legL, legR, armL, armR };

      this.worldRoot.add(g);
      this.avatar = g;
    }

    updateNodeHighlights() {
      this.nodeEntries.forEach((entry) => {
        entry.ringMesh.visible = entry.level.id === this.selectedLevelId;
      });
    }

    getSelectedLevel() {
      return this.worldConfig.levels.find((l) => l.id === this.selectedLevelId) || this.worldConfig.levels[0];
    }

    selectNodeById(levelId, enterIfAlreadySelected = false) {
      const targetIdx = this.worldConfig.levels.findIndex((l) => l.id === levelId);
      if (targetIdx === -1) return;

      const targetLevel = this.worldConfig.levels[targetIdx];
      if (!this.storage.isLevelUnlocked(targetLevel.id)) {
        this.audio.playLocked();
        return;
      }

      if (this.selectedLevelId === targetLevel.id) {
        if (enterIfAlreadySelected && !this.avatarMove && this.avatarQueue.length === 0) {
          this.audio.playNodeSelect();
          this.onEnterLevel(targetLevel);
        }
        return;
      }

      const currentIdx = this.worldConfig.levels.findIndex((l) => l.id === this.selectedLevelId);
      const step = targetIdx > currentIdx ? 1 : -1;

      this.avatarQueue = [];
      for (let i = currentIdx + step; step > 0 ? i <= targetIdx : i >= targetIdx; i += step) {
        const lv = this.worldConfig.levels[i];
        this.avatarQueue.push(new THREE.Vector3(lv.mapPos.x, 0.72, lv.mapPos.z));
      }

      this.selectedLevelId = targetLevel.id;
      this.storage.setLastNode(this.worldId, targetLevel.id);
      this.updateNodeHighlights();
      this.audio.playMapHop();
      this.onNodeSelected(targetLevel);
    }

    moveSelectionStep(delta) {
      const levels = this.worldConfig.levels;
      const currentIdx = levels.findIndex((l) => l.id === this.selectedLevelId);
      const nextIdx = Math.max(0, Math.min(levels.length - 1, currentIdx + delta));
      if (nextIdx !== currentIdx) {
        this.selectNodeById(levels[nextIdx].id, false);
      }
    }

    enterSelectedLevel() {
      const level = this.getSelectedLevel();
      if (!level || !this.storage.isLevelUnlocked(level.id)) {
        this.audio.playLocked();
        return;
      }
      this.audio.playNodeSelect();
      this.onEnterLevel(level);
    }

    handlePointerDown(ndcX, ndcY) {
      this.pointer.set(ndcX, ndcY);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hits = this.raycaster.intersectObjects(this.clickableMeshes, false);
      if (hits.length > 0 && hits[0].object.userData.levelId) {
        this.selectNodeById(hits[0].object.userData.levelId, true);
        return true;
      }
      return false;
    }

    onResize(width, height) {
      if (!width || !height) return;
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }

    update(dt) {
      this.elapsed += dt;

      // Animación suave del agua
      if (this.animatedWater) {
        this.animatedWater.position.y = -0.85 + Math.sin(this.elapsed * 1.6) * 0.06;
      }

      // Barco u otros objetos flotantes
      this.floatingProps.forEach((p) => {
        p.mesh.position.y = p.baseY + Math.sin(this.elapsed * 2.0 + p.phase) * 0.1;
        p.mesh.rotation.z = Math.sin(this.elapsed * 1.4 + p.phase) * 0.05;
      });

      // Rotación de estrellas y pulso del anillo seleccionado
      this.nodeEntries.forEach((entry, nIdx) => {
        entry.starMeshes.forEach((star, sIdx) => {
          star.rotation.y = this.elapsed * 2.1 + sIdx * 0.7;
          star.position.y = 2.15 + (sIdx === 1 ? 0.22 : 0) + Math.sin(this.elapsed * 3.0 + nIdx + sIdx) * 0.09;
        });
        if (entry.ringMesh.visible) {
          const s = 1.0 + Math.sin(this.elapsed * 5.0) * 0.08;
          entry.ringMesh.scale.set(s, s, 1);
        }
      });

      // Movimiento del avatar saltando por el camino de tierra
      if (!this.avatarMove && this.avatarQueue.length > 0) {
        const nextTarget = this.avatarQueue.shift();
        this.avatarMove = {
          from: this.avatarPos.clone(),
          to: nextTarget,
          t: 0,
          duration: 0.36
        };
      }

      if (this.avatarMove && this.avatar) {
        this.avatarMove.t += dt / this.avatarMove.duration;
        const t = Math.min(1, this.avatarMove.t);
        const hopHeight = Math.sin(t * Math.PI) * 1.15;

        this.avatarPos.lerpVectors(this.avatarMove.from, this.avatarMove.to, t);
        this.avatar.position.set(this.avatarPos.x, this.avatarPos.y + hopHeight, this.avatarPos.z);

        // Girar hacia la dirección de avance
        const dx = this.avatarMove.to.x - this.avatarMove.from.x;
        const dz = this.avatarMove.to.z - this.avatarMove.from.z;
        this.avatar.rotation.y = Math.atan2(dx, dz);

        // Balanceo de brazos y piernas
        const swing = Math.sin(t * Math.PI * 2) * 0.6;
        this.avatar.userData.legL.rotation.x = swing;
        this.avatar.userData.legR.rotation.x = -swing;
        this.avatar.userData.armL.rotation.x = -swing;
        this.avatar.userData.armR.rotation.x = swing;

        if (t >= 1) {
          this.avatarPos.copy(this.avatarMove.to);
          this.avatar.position.copy(this.avatarPos);
          this.avatarMove = null;
          if (this.avatarQueue.length > 0) {
            this.audio.playMapHop();
          }
        }
      } else if (this.avatar) {
        // Respiración/idle suave cuando está parado sobre un nodo
        this.avatar.position.y = this.avatarPos.y + Math.abs(Math.sin(this.elapsed * 3.2)) * 0.08;
        this.avatar.userData.legL.rotation.x = 0;
        this.avatar.userData.legR.rotation.x = 0;
        this.avatar.userData.armL.rotation.x = 0;
        this.avatar.userData.armR.rotation.x = 0;
      }

      // Cámara isométrica con seguimiento suave hacia el avatar
      const desiredTarget = new THREE.Vector3(this.avatarPos.x * 0.38, 0.8, this.avatarPos.z * 0.35);
      this.cameraTarget.lerp(desiredTarget, 0.06);
      const desiredCamPos = this.cameraTarget.clone().add(this.cameraBaseOffset);
      this.camera.position.lerp(desiredCamPos, 0.06);
      this.camera.lookAt(this.cameraTarget);
    }

    render(renderer) {
      renderer.render(this.scene, this.camera);
    }
  }

  App.WorldMapScene = WorldMapScene;
})(window);
