// quiet_hall_realistic.js
// Standalone Three.js realistic horror combat & survival engine in pure JavaScript.

export class QuietHallRealisticEngine {
  constructor(container, options = {}) {
    if (!container) throw new Error('A container element is required.');
    this.container = container;
    this.options = options;

    this.isTouchDevice =
      ('ontouchstart' in window) ||
      (navigator.maxTouchPoints > 0) ||
      (window.innerWidth <= 900);

    this.gameState = 'MENU';
    this.thirdPerson = true;

    this.MOUSE_LOCK_SENS = 0.0044;
    this.MOUSE_DRAG_SENS_X = 0.0078;
    this.MOUSE_DRAG_SENS_Y = 0.0072;
    this.TOUCH_LOOK_SENS_X = 0.0105;
    this.TOUCH_LOOK_SENS_Y = 0.0088;

    this.CELL = 4;
    this.WALL_H = 4.2;
    this.MAP_LAYOUT = [
      '111111112211111111',
      '100000100001000001',
      '101110101101011101',
      '101000000000000101',
      '101011110111110101',
      '100010000000010001',
      '111010111011010111',
      '100000100001000001',
      '101111103001111101',
      '100000000000000001',
      '101110111011101101',
      '101000100000100101',
      '101011101110110101',
      '100000001000000001',
      '111011111011111011',
      '100000000000000001',
      '101111100001111101',
      '111111111111111111'
    ];
    this.ROWS = this.MAP_LAYOUT.length;
    this.COLS = this.MAP_LAYOUT[0].length;
    this.grid = [];

    this.player = {
      pos: new THREE.Vector3(8.5 * this.CELL, 1.72, 16.5 * this.CELL),
      yaw: 0,
      pitch: -0.15,
      radius: 0.65,
      walkSpeed: 4.9,
      sprintSpeed: 8.3,
      health: 100,
      damageFlash: 0,
      knockbackVel: new THREE.Vector3(0, 0, 0),
      battery: 100,
      stamina: 100,
      guardEnergy: 100,
      blocking: false,
      blockStartTime: 0,
      comboStep: 0,
      comboResetTimer: 0,
      attackAnim: 0,
      attackCooldown: 0,
      flashlightOn: true,
      fuses: 0,
      powerOn: false,
      bobTimer: 0
    };

    this.audioCtx = null;
    this.stepTimer = 0;
    this.heartTimer = 0;
    this.exitDoorMeshes = [];
    this.flickeringLights = [];
    this.interactables = [];
    this.roamingEntities = [];
    this.chidoriBolts = [];
    this.hitBursts = [];
    this.hoveredItem = null;
    this.breakerLight = null;
    this.exitLight = null;

    this.keys = {};
    this.touchState = { moveX: 0, moveY: 0, sprinting: false };
    this.isMouseDragging = false;
    this.mouseDownPos = { x: 0, y: 0 };
    this.lastMouseX = 0;
    this.lastMouseY = 0;
    this.lastTime = performance.now();

    this._initRendererAndScene();
    this._initMaterialsAndRigs();
    this._bindEvents();
    this.buildWorld();
    this.spawnRoamingEntities();
    this._loop(performance.now());
  }

  _initRendererAndScene() {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x030407);
    this.scene.fog = new THREE.FogExp2(0x040509, 0.048);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(72, w / h, 0.1, 68);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.container.appendChild(this.renderer.domElement);

    this.hemiLight = new THREE.HemisphereLight(0x334155, 0x0b090c, 0.36);
    this.scene.add(this.hemiLight);

    this.flashlight = new THREE.SpotLight(0xfff4dc, 4.4, 38, Math.PI * 0.21, 0.45, 1.25);
    this.flashlight.castShadow = true;
    this.flashlight.shadow.mapSize.width = this.isTouchDevice ? 512 : 1024;
    this.flashlight.shadow.mapSize.height = this.isTouchDevice ? 512 : 1024;
    this.flashlight.shadow.camera.near = 0.3;
    this.flashlight.shadow.camera.far = 38;
    this.flashlight.shadow.bias = -0.0004;

    this.flashlightTarget = new THREE.Object3D();
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    this.playerAura = new THREE.PointLight(0x7dd3fc, 0.58, 6.0);
    this.scene.add(this.playerAura);
  }

  _createConcreteTextures() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');

    const b = document.createElement('canvas');
    b.width = 512; b.height = 512;
    const bctx = b.getContext('2d');

    ctx.fillStyle = '#363940';
    ctx.fillRect(0, 0, 512, 512);
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 24000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = 32 + Math.floor(Math.random() * 52);
      ctx.fillStyle = `rgb(${v},${v + 1},${v + 4})`;
      ctx.fillRect(x, y, 2, 2);

      const bv = 95 + Math.floor(Math.random() * 68);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, 2, 2);
    }

    ctx.strokeStyle = 'rgba(12,13,16,0.75)';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, 508, 508);
    ctx.beginPath();
    ctx.moveTo(0, 256); ctx.lineTo(512, 256);
    ctx.moveTo(256, 0); ctx.lineTo(256, 512);
    ctx.stroke();

    bctx.strokeStyle = '#303030';
    bctx.lineWidth = 4;
    bctx.strokeRect(2, 2, 508, 508);
    bctx.beginPath();
    bctx.moveTo(0, 256); bctx.lineTo(512, 256);
    bctx.moveTo(256, 0); bctx.lineTo(256, 512);
    bctx.stroke();

    ctx.fillStyle = 'rgba(18, 20, 24, 0.65)';
    ctx.fillRect(0, 326, 512, 186);
    ctx.fillStyle = 'rgba(127, 29, 29, 0.55)';
    ctx.fillRect(0, 320, 512, 6);

    const map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    const bumpMap = new THREE.CanvasTexture(b);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    return { map, bumpMap };
  }

  _createFloorTextures() {
    const c = document.createElement('canvas');
    c.width = 512; c.height = 512;
    const ctx = c.getContext('2d');

    const b = document.createElement('canvas');
    b.width = 512; b.height = 512;
    const bctx = b.getContext('2d');

    ctx.fillStyle = '#1b1d22';
    ctx.fillRect(0, 0, 512, 512);
    bctx.fillStyle = '#909090';
    bctx.fillRect(0, 0, 512, 512);

    const tileSize = 128;
    for (let y = 0; y < 512; y += tileSize) {
      for (let x = 0; x < 512; x += tileSize) {
        const shade = ((x + y) / tileSize) % 2 === 0 ? 29 : 24;
        ctx.fillStyle = `rgb(${shade}, ${shade + 2}, ${shade + 5})`;
        ctx.fillRect(x + 3, y + 3, tileSize - 6, tileSize - 6);

        ctx.strokeStyle = 'rgba(255,255,255,0.03)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 4, y + 4, tileSize - 8, tileSize - 8);

        bctx.strokeStyle = '#383838';
        bctx.lineWidth = 3;
        bctx.strokeRect(x + 1, y + 1, tileSize - 2, tileSize - 2);
      }
    }

    for (let i = 0; i < 12000; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const v = 14 + Math.floor(Math.random() * 28);
      ctx.fillStyle = `rgba(${v},${v},${v + 2},0.35)`;
      ctx.fillRect(x, y, 2, 2);
      const bv = 110 + Math.floor(Math.random() * 35);
      bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bctx.fillRect(x, y, 2, 2);
    }

    const map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(18, 18);

    const bumpMap = new THREE.CanvasTexture(b);
    bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
    bumpMap.repeat.set(18, 18);
    return { map, bumpMap };
  }

  _createBloodDecalTexture(isDrag = false) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);

    if (isDrag) {
      for (let s = 0; s < 7; s++) {
        const startX = 45 + s * 24 + (Math.random() - 0.5) * 10;
        const grad = ctx.createLinearGradient(0, 10, 0, 245);
        grad.addColorStop(0, 'rgba(105, 6, 6, 0.94)');
        grad.addColorStop(0.6, 'rgba(78, 4, 4, 0.68)');
        grad.addColorStop(1, 'rgba(50, 2, 2, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(startX, 12, 4 + Math.random() * 7, 230);
      }
    } else {
      const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 95);
      grad.addColorStop(0, 'rgba(92, 4, 4, 0.96)');
      grad.addColorStop(0.65, 'rgba(68, 3, 3, 0.85)');
      grad.addColorStop(1, 'rgba(45, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(128, 128, 95, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 50; i++) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 38 + Math.random() * 82;
        const r = 2 + Math.random() * 8;
        ctx.fillStyle = 'rgba(86, 5, 5, 0.88)';
        ctx.beginPath();
        ctx.arc(128 + Math.cos(ang) * dist, 128 + Math.sin(ang) * dist, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    return new THREE.CanvasTexture(c);
  }

  _initMaterialsAndRigs() {
    this.concreteTex = this._createConcreteTextures();
    this.floorTex = this._createFloorTextures();
    this.bloodPoolTex = this._createBloodDecalTexture(false);
    this.bloodDragTex = this._createBloodDecalTexture(true);

    this.wallMat = new THREE.MeshStandardMaterial({
      map: this.concreteTex.map,
      bumpMap: this.concreteTex.bumpMap,
      bumpScale: 0.045,
      roughness: 0.82,
      metalness: 0.12
    });
    this.floorMat = new THREE.MeshStandardMaterial({
      map: this.floorTex.map,
      bumpMap: this.floorTex.bumpMap,
      bumpScale: 0.03,
      roughness: 0.48,
      metalness: 0.22
    });
    this.ceilingMat = new THREE.MeshStandardMaterial({ color: 0x12141a, roughness: 0.9 });
    this.bloodMat = new THREE.MeshStandardMaterial({ map: this.bloodPoolTex, transparent: true, roughness: 0.16, metalness: 0.12, depthWrite: false });
    this.bloodDragMat = new THREE.MeshStandardMaterial({ map: this.bloodDragTex, transparent: true, roughness: 0.2, metalness: 0.12, depthWrite: false });

    this.leatherMat = new THREE.MeshStandardMaterial({ color: 0x3f2314, roughness: 0.52, metalness: 0.25 });
    this.steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.9 });

    const jacketMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.58, metalness: 0.18 });
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.32, metalness: 0.72 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe3be9f, roughness: 0.48 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x111318, roughness: 0.72 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x090a0d, roughness: 0.38, metalness: 0.42 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x171413, roughness: 0.78 });
    const torchBodyMat = new THREE.MeshStandardMaterial({ color: 0x18181b, metalness: 0.88, roughness: 0.22 });
    const torchLensMat = new THREE.MeshBasicMaterial({ color: 0xfff5d6 });

    this.playerAvatar = new THREE.Group();

    const avTorso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.72, 0.3), jacketMat);
    avTorso.position.y = 1.06;
    avTorso.castShadow = true;
    const avChestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.38, 0.34), armorMat);
    avChestPlate.position.set(0, 1.18, 0.01);
    avChestPlate.castShadow = true;
    const avBelt = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.1, 0.33), this.leatherMat);
    avBelt.position.y = 0.74;
    const avBuckle = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.35), this.steelMat);
    avBuckle.position.set(0, 0.74, 0.01);
    this.playerAvatar.add(avTorso, avChestPlate, avBelt, avBuckle);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.63, 0);
    const avHead = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.195, 0.38, 18), skinMat);
    avHead.castShadow = true;
    const avBrow = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.045, 0.38), skinMat);
    avBrow.position.set(0, 0.05, 0.03);
    const avNose = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.085, 0.08), skinMat);
    avNose.position.set(0, -0.02, 0.21);
    const avEarL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.08), skinMat);
    avEarL.position.set(-0.205, 0, 0);
    const avEarR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.08), skinMat);
    avEarR.position.set(0.205, 0, 0);
    const avHairCrown = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.42), hairMat);
    avHairCrown.position.set(0, 0.17, 0.01);
    const avHairBack = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.22, 0.12), hairMat);
    avHairBack.position.set(0, 0.08, -0.17);
    this.headGroup.add(avHead, avBrow, avNose, avEarL, avEarR, avHairCrown, avHairBack);

    const avPack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.46, 0.2), this.leatherMat);
    avPack.position.set(0, 1.1, 0.24);
    avPack.castShadow = true;
    const avRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.46, 12), armorMat);
    avRoll.rotation.z = Math.PI / 2;
    avRoll.position.set(0, 1.36, 0.26);
    this.playerAvatar.add(this.headGroup, avPack, avRoll);

    const buildLeg = (xOffset) => {
      const hipPivot = new THREE.Group();
      hipPivot.position.set(xOffset, 0.7, 0);

      const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.31, 0.24), pantsMat);
      thigh.position.y = -0.15;
      thigh.castShadow = true;

      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -0.3, 0);

      const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.26), armorMat);
      kneePad.position.set(0, 0, 0.02);

      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.31, 0.22), pantsMat);
      shin.position.y = -0.16;
      shin.castShadow = true;

      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.14, 0.31), bootMat);
      boot.position.set(0, -0.32, -0.02);
      boot.castShadow = true;

      kneePivot.add(kneePad, shin, boot);
      hipPivot.add(thigh, kneePivot);
      return { pivot: hipPivot, knee: kneePivot };
    };

    this.legL = buildLeg(-0.15);
    this.legR = buildLeg(0.15);
    this.playerAvatar.add(this.legL.pivot, this.legR.pivot);

    this.avArmLPivot = new THREE.Group();
    this.avArmLPivot.position.set(-0.41, 1.34, 0);
    const lPauldron = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.26), armorMat);
    lPauldron.position.set(-0.02, -0.02, 0);
    const avArmL = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.56, 0.2), jacketMat);
    avArmL.position.y = -0.28;
    avArmL.castShadow = true;
    const avHandL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 0.19), this.leatherMat);
    avHandL.position.y = -0.61;
    this.avArmLPivot.add(lPauldron, avArmL, avHandL);

    this.avArmRGroup = new THREE.Group();
    this.avArmRGroup.position.set(0.41, 1.34, 0);
    const rPauldron = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.26), armorMat);
    rPauldron.position.set(0.02, -0.02, 0);
    const avArmR = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.56, 0.2), jacketMat);
    avArmR.position.set(0, -0.24, -0.18);
    avArmR.rotation.x = Math.PI * 0.42;
    avArmR.castShadow = true;

    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 10), this.leatherMat);
    hilt.rotation.x = Math.PI / 2;
    hilt.position.set(0, -0.32, -0.45);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.05), this.steelMat);
    guard.position.set(0, -0.32, -0.54);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.07, 0.66), this.steelMat);
    blade.position.set(0, -0.32, -0.88);
    blade.castShadow = true;

    const torchMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.28, 12), torchBodyMat);
    torchMesh.rotation.x = Math.PI / 2;
    torchMesh.position.set(0.11, -0.36, -0.48);
    const torchLens = new THREE.Mesh(new THREE.CircleGeometry(0.042, 12), torchLensMat);
    torchLens.rotation.y = Math.PI;
    torchLens.position.set(0.11, -0.36, -0.621);

    this.avArmRGroup.add(rPauldron, avArmR, hilt, guard, blade, torchMesh, torchLens);
    this.playerAvatar.add(this.avArmLPivot, this.avArmRGroup);
  }

  _initAudio() {
    if (this.audioCtx) return;
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    this.audioCtx = new AudioContextClass();

    const osc1 = this.audioCtx.createOscillator();
    const osc2 = this.audioCtx.createOscillator();
    const gain = this.audioCtx.createGain();
    const filter = this.audioCtx.createBiquadFilter();

    osc1.type = 'sawtooth';
    osc2.type = 'sine';
    osc1.frequency.value = 38;
    osc2.frequency.value = 41.2;
    filter.type = 'lowpass';
    filter.frequency.value = 95;
    gain.gain.value = 0.12;

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gain);
    gain.connect(this.audioCtx.destination);
    osc1.start();
    osc2.start();
  }

  playSFX(freq, dur, type = 'sine', vol = 0.15, endFreq = null) {
    if (!this.audioCtx) return;
    const now = this.audioCtx.currentTime;
    const osc = this.audioCtx.createOscillator();
    const g = this.audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(this.audioCtx.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  _playSpotCue(kind) {
    if (!this.audioCtx) return;
    if (kind === 'krampus') this.playSFX(190, 0.28, 'sawtooth', 0.14, 95);
    else if (kind === 'silbon') this.playSFX(1350, 0.25, 'sine', 0.12, 1680);
    else if (kind === 'coyote') this.playSFX(620, 0.24, 'triangle', 0.14, 920);
    else if (kind === 'sasuke') {
      this.playSFX(1850, 0.12, 'sawtooth', 0.13, 2400);
      setTimeout(() => this.playSFX(2150, 0.14, 'square', 0.11, 1450), 90);
    } else this.playSFX(240, 0.22, 'square', 0.12, 70);
  }

  _playJumpscareAudio() {
    if (!this.audioCtx) return;
    this.playSFX(140, 1.3, 'sawtooth', 0.45, 42);
    this.playSFX(277, 1.2, 'square', 0.35, 55);
    this.playSFX(520, 0.9, 'sawtooth', 0.3, 110);
  }

  _emit(eventName, payload) {
    if (typeof this.options.onEvent === 'function') {
      this.options.onEvent(eventName, payload);
    }
  }

  buildWorld() {
    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]);
    }
    this.exitDoorMeshes.length = 0;
    this.flickeringLights.length = 0;
    this.interactables.length = 0;

    this.scene.add(this.hemiLight);
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.scene.add(this.playerAura);
    this.scene.add(this.playerAvatar);

    const worldW = this.COLS * this.CELL;
    const worldD = this.ROWS * this.CELL;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldD), this.floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(worldW / 2, 0, worldD / 2);
    floor.receiveShadow = true;
    this.scene.add(floor);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(worldW, worldD), this.ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(worldW / 2, this.WALL_H, worldD / 2);
    this.scene.add(ceiling);

    this.grid = this.MAP_LAYOUT.map((r) => r.split('').map(Number));
    const boxGeo = new THREE.BoxGeometry(this.CELL, this.WALL_H, this.CELL);
    const beamMat = new THREE.MeshStandardMaterial({ color: 0x262b36, metalness: 0.75, roughness: 0.35 });

    for (let r = 0; r < this.ROWS; r++) {
      for (let c = 0; c < this.COLS; c++) {
        const val = this.grid[r][c];
        const wx = (c + 0.5) * this.CELL;
        const wz = (r + 0.5) * this.CELL;

        if (val === 1) {
          const wall = new THREE.Mesh(boxGeo, this.wallMat);
          wall.position.set(wx, this.WALL_H / 2, wz);
          wall.castShadow = true;
          wall.receiveShadow = true;
          this.scene.add(wall);

          const trim = new THREE.Mesh(new THREE.BoxGeometry(this.CELL + 0.08, 0.16, this.CELL + 0.08), beamMat);
          trim.position.set(wx, 0.08, wz);
          this.scene.add(trim);
        } else if (val === 2) {
          const doorMat = new THREE.MeshStandardMaterial({ color: 0x5c1919, roughness: 0.38, metalness: 0.82 });
          const door = new THREE.Mesh(boxGeo, doorMat);
          door.position.set(wx, this.WALL_H / 2, wz);
          door.castShadow = true;
          door.receiveShadow = true;
          this.scene.add(door);
          this.exitDoorMeshes.push({ mesh: door, r, c });
        } else if (val === 3) {
          const genGroup = new THREE.Group();
          const genMat = new THREE.MeshStandardMaterial({ color: 0x2d333d, roughness: 0.36, metalness: 0.84 });
          const gen = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 1.4), genMat);
          gen.position.y = 1.1;
          gen.castShadow = true;
          gen.receiveShadow = true;

          const coil1 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.9, 12), this.leatherMat);
          coil1.position.set(-0.45, 1.35, 0.75);
          const coil2 = coil1.clone();
          coil2.position.set(0.45, 1.35, 0.75);

          genGroup.add(gen, coil1, coil2);
          genGroup.position.set(wx, 0, wz);
          this.scene.add(genGroup);

          this.breakerLight = new THREE.PointLight(0xff3322, 1.8, 9);
          this.breakerLight.position.set(wx, 2.5, wz);
          this.scene.add(this.breakerLight);

          this.interactables.push({
            type: 'breaker',
            mesh: gen,
            pos: new THREE.Vector3(wx, 1.1, wz),
            label: '[E / USE] Activate Main Breaker'
          });
        }
      }
    }

    this.exitLight = new THREE.PointLight(0xff1e1e, 2.2, 12);
    this.exitLight.position.set(9 * this.CELL, this.WALL_H - 0.4, 1.3 * this.CELL);
    this.scene.add(this.exitLight);

    const fixtureCoords = [
      [3.5 * this.CELL, 3.5 * this.CELL],
      [14.5 * this.CELL, 3.5 * this.CELL],
      [8.5 * this.CELL, 13.5 * this.CELL],
      [8.5 * this.CELL, 16.2 * this.CELL]
    ];
    fixtureCoords.forEach(([fx, fz]) => {
      const housing = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 0.32), beamMat);
      housing.position.set(fx, this.WALL_H - 0.1, fz);
      const tube = new THREE.Mesh(
        new THREE.BoxGeometry(1.4, 0.06, 0.18),
        new THREE.MeshBasicMaterial({ color: 0xb8cadc })
      );
      tube.position.set(fx, this.WALL_H - 0.17, fz);
      this.scene.add(housing, tube);

      const pLight = new THREE.PointLight(0x93a8be, 1.05, 11);
      pLight.position.set(fx, this.WALL_H - 0.45, fz);
      this.scene.add(pLight);
      this.flickeringLights.push({ light: pLight, tube, timer: Math.random() * 2 });
    });

    const addBloodPool = (x, z, scale = 2.6, isDrag = false, rotY = 0) => {
      const decal = new THREE.Mesh(
        new THREE.PlaneGeometry(scale, scale * (isDrag ? 1.8 : 1)),
        isDrag ? this.bloodDragMat : this.bloodMat
      );
      decal.rotation.x = -Math.PI / 2;
      decal.rotation.z = rotY;
      decal.position.set(x, 0.012, z);
      decal.receiveShadow = true;
      this.scene.add(decal);
    };

    const addWallBloodHandprint = (x, y, z, rotY) => {
      const decal = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), this.bloodMat);
      decal.position.set(x, y, z);
      decal.rotation.y = rotY;
      this.scene.add(decal);
    };

    addBloodPool(8.5 * this.CELL, 15.2 * this.CELL, 2.2, true, 0.15);
    addBloodPool(8.6 * this.CELL, 14.1 * this.CELL, 2.4, true, -0.1);
    addBloodPool(8.4 * this.CELL, 13.3 * this.CELL, 3.1, false, 0);
    addWallBloodHandprint(8.05 * this.CELL, 1.25, 13.5 * this.CELL, Math.PI / 2);

    const gurneyGroup = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.78, roughness: 0.34 });
    const mattressMat = new THREE.MeshStandardMaterial({ color: 0x3b2a2a, roughness: 0.85 });
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.18, 2.1), mattressMat);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.12, 2.15), frameMat);
    frame.position.y = -0.12;
    gurneyGroup.add(bed, frame);
    gurneyGroup.position.set(1.6 * this.CELL, 0.45, 7.5 * this.CELL);
    gurneyGroup.rotation.z = 1.15;
    gurneyGroup.rotation.y = 0.4;
    this.scene.add(gurneyGroup);
    addBloodPool(1.7 * this.CELL, 7.5 * this.CELL, 3.4, false, 0.5);
    addBloodPool(2.4 * this.CELL, 7.5 * this.CELL, 2.0, true, Math.PI / 2);

    addBloodPool(16.3 * this.CELL, 11.5 * this.CELL, 3.2, false, 1.2);
    addBloodPool(15.6 * this.CELL, 11.5 * this.CELL, 2.2, true, Math.PI / 2);
    addWallBloodHandprint(16.95 * this.CELL, 1.4, 11.5 * this.CELL, -Math.PI / 2);

    addBloodPool(9.0 * this.CELL, 2.2 * this.CELL, 3.0, false, 0.3);
    addBloodPool(9.2 * this.CELL, 3.1 * this.CELL, 2.3, true, 0);

    const fuseLocations = [
      [1.5 * this.CELL, 1.5 * this.CELL],
      [16.5 * this.CELL, 1.5 * this.CELL],
      [1.5 * this.CELL, 15.5 * this.CELL],
      [16.5 * this.CELL, 15.5 * this.CELL]
    ];

    const crateMat = new THREE.MeshStandardMaterial({ color: 0x453222, bumpMap: this.concreteTex.bumpMap, bumpScale: 0.03, roughness: 0.82 });
    const fuseGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 1.5,
      roughness: 0.22,
      metalness: 0.72
    });

    fuseLocations.forEach(([fx, fz], idx) => {
      const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.85, 1.1), crateMat);
      crate.position.set(fx, 0.425, fz);
      crate.castShadow = true;
      crate.receiveShadow = true;
      this.scene.add(crate);

      const fuseMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 14), fuseGlowMat);
      fuseMesh.position.set(fx, 1.06, fz);
      fuseMesh.rotation.z = Math.PI / 4;
      this.scene.add(fuseMesh);

      const fLight = new THREE.PointLight(0xf59e0b, 0.9, 3.8);
      fLight.position.set(fx, 1.35, fz);
      this.scene.add(fLight);

      this.interactables.push({
        type: 'fuse',
        mesh: fuseMesh,
        light: fLight,
        pos: new THREE.Vector3(fx, 1.06, fz),
        collected: false,
        label: `[E / USE] Take Breaker Fuse (${idx + 1})`
      });
    });

    const batteryLocations = [
      [8.5 * this.CELL, 5.5 * this.CELL],
      [3.5 * this.CELL, 11.5 * this.CELL],
      [14.5 * this.CELL, 7.5 * this.CELL]
    ];

    const batMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.35,
      roughness: 0.28,
      metalness: 0.45
    });

    batteryLocations.forEach(([bx, bz]) => {
      const batMesh = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.24), batMat);
      batMesh.position.set(bx, 0.2, bz);
      this.scene.add(batMesh);

      this.interactables.push({
        type: 'battery',
        mesh: batMesh,
        pos: new THREE.Vector3(bx, 0.3, bz),
        collected: false,
        label: '[E / USE] Pick Up Lithium Battery'
      });
    });
  }

  _createKrampusMesh() {
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: 0x1b1515, bumpMap: this.concreteTex.bumpMap, bumpScale: 0.05, roughness: 0.85 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xd6c39b, roughness: 0.36, metalness: 0.25 });
    const chainMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.88, roughness: 0.28 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2a11 });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.28, 1.95, 14), furMat);
    body.position.y = 1.65;
    body.castShadow = true;
    const ribArmor = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.52), chainMat);
    ribArmor.position.set(0, 2.02, 0.02);
    g.add(body, ribArmor);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.46, 0.46), furMat);
    head.position.set(0, 2.84, 0.06);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.22), hornMat);
    snout.position.set(0, 2.74, 0.32);
    g.add(head, snout);

    const hornL = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.78, 10), hornMat);
    hornL.position.set(-0.23, 3.3, 0.04);
    hornL.rotation.z = 0.4;
    const hornR = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.78, 10), hornMat);
    hornR.position.set(0.23, 3.3, 0.04);
    hornR.rotation.z = -0.4;
    g.add(hornL, hornR);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), eyeMat);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 10), eyeMat);
    eyeL.position.set(-0.11, 2.86, 0.295);
    eyeR.position.set(0.11, 2.86, 0.295);
    g.add(eyeL, eyeR);

    for (let i = 0; i < 3; i++) {
      const chain = new THREE.Mesh(new THREE.TorusGeometry(0.38 - i * 0.02, 0.032, 8, 16), chainMat);
      chain.position.set(0, 1.92 - i * 0.28, 0);
      chain.rotation.x = 0.55 - i * 0.35;
      g.add(chain);
    }

    const armLPivot = new THREE.Group();
    armLPivot.position.set(-0.5, 2.36, 0.06);
    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 1.75, 10), furMat);
    armL.position.set(0, -0.78, 0.12);
    armL.rotation.x = -0.3;
    const weaponShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.046, 1.48, 10), chainMat);
    weaponShaft.position.set(0, -1.42, 0.65);
    weaponShaft.rotation.x = Math.PI * 0.42;
    const clawBlade = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.52, 8), new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.85, roughness: 0.22 }));
    clawBlade.position.set(0, -1.58, 1.34);
    clawBlade.rotation.x = Math.PI * 0.5;
    armLPivot.add(armL, weaponShaft, clawBlade);

    const armRPivot = new THREE.Group();
    armRPivot.position.set(0.5, 2.36, 0.06);
    const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.06, 1.75, 10), furMat);
    armR.position.set(0, -0.78, 0.12);
    armR.rotation.x = -0.3;
    armRPivot.add(armR);
    g.add(armLPivot, armRPivot);

    const aura = new THREE.PointLight(0xff3b1f, 1.5, 7.0);
    aura.position.set(0, 2.3, 0.4);
    g.add(aura);

    return { group: g, head, armL: armLPivot, armR: armRPivot, eyeMat, aura };
  }

  _createElSilbonMesh() {
    const g = new THREE.Group();
    const ghostMat = new THREE.MeshStandardMaterial({
      color: 0xa8b4c4,
      emissive: 0x1e293b,
      emissiveIntensity: 0.55,
      roughness: 0.42,
      transparent: true,
      opacity: 0.9
    });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0x332d26, roughness: 0.82 });
    const sackMat = new THREE.MeshStandardMaterial({ color: 0x6b4f38, bumpMap: this.concreteTex.bumpMap, bumpScale: 0.03, roughness: 0.88 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x88e8ff });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.14, 2.45, 12), ghostMat);
    torso.position.y = 1.55;
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.03, 8, 16), hatMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 2.66;
    g.add(torso, collar);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 14), ghostMat);
    head.position.set(0, 2.9, 0.04);
    g.add(head);

    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.04, 18), hatMat);
    brim.position.set(0, 3.06, 0.04);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.24, 14), hatMat);
    crown.position.set(0, 3.18, 0.04);
    const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.265, 0.265, 0.05, 14), sackMat);
    hatBand.position.set(0, 3.09, 0.04);
    g.add(brim, crown, hatBand);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), eyeMat);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.042, 10, 10), eyeMat);
    eyeL.position.set(-0.08, 2.92, 0.255);
    eyeR.position.set(0.08, 2.92, 0.255);
    g.add(eyeL, eyeR);

    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 12), sackMat);
    sack.scale.set(0.92, 1.35, 0.86);
    sack.position.set(0, 1.95, -0.32);
    g.add(sack);

    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.032, 1.9, 10), ghostMat);
    armL.position.set(-0.36, 1.6, 0.1);
    const armR = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.032, 1.9, 10), ghostMat);
    armR.position.set(0.36, 1.6, 0.1);
    g.add(armL, armR);

    const aura = new THREE.PointLight(0x55bbee, 1.25, 6.8);
    aura.position.set(0, 2.4, 0.3);
    g.add(aura);

    return { group: g, head, armL, armR, eyeMat, aura };
  }

  _createCoyoteMesh() {
    const g = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: 0x785f47, bumpMap: this.concreteTex.bumpMap, bumpScale: 0.04, roughness: 0.78 });
    const darkFurMat = new THREE.MeshStandardMaterial({ color: 0x33281f, roughness: 0.85 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffaa00 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.56, 1.25), furMat);
    body.position.set(0, 0.85, 0);
    body.castShadow = true;
    const dorsalRidge = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 1.15), darkFurMat);
    dorsalRidge.position.set(0, 1.15, -0.02);
    g.add(body, dorsalRidge);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.18, 0.62);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.44), furMat);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.42), darkFurMat);
    snout.position.set(0, -0.05, 0.34);

    const earL = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.36, 8), darkFurMat);
    earL.position.set(-0.13, 0.32, -0.04);
    const earR = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.36, 8), darkFurMat);
    earR.position.set(0.13, 0.32, -0.04);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), eyeMat);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), eyeMat);
    eyeL.position.set(-0.12, 0.06, 0.215);
    eyeR.position.set(0.12, 0.06, 0.215);

    headGroup.add(skull, snout, earL, earR, eyeL, eyeR);
    g.add(headGroup);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.82, 10), darkFurMat);
    tail.position.set(0, 0.85, -0.88);
    tail.rotation.x = -0.85;
    g.add(tail);

    const legGeo = new THREE.CylinderGeometry(0.068, 0.052, 0.62, 10);
    const legFL = new THREE.Mesh(legGeo, furMat); legFL.position.set(-0.19, 0.31, 0.44);
    const legFR = new THREE.Mesh(legGeo, furMat); legFR.position.set(0.19, 0.31, 0.44);
    const legBL = new THREE.Mesh(legGeo, furMat); legBL.position.set(-0.19, 0.31, -0.44);
    const legBR = new THREE.Mesh(legGeo, furMat); legBR.position.set(0.19, 0.31, -0.44);
    g.add(legFL, legFR, legBL, legBR);

    const aura = new THREE.PointLight(0xff8811, 1.1, 6.0);
    aura.position.set(0, 1.3, 0.4);
    g.add(aura);

    return { group: g, head: headGroup, legs: [legFL, legFR, legBL, legBR], eyeMat, aura };
  }

  _createMimicMesh() {
    const g = new THREE.Group();
    const shellMat = new THREE.MeshStandardMaterial({ color: 0x2a1f28, roughness: 0.36, metalness: 0.62 });
    const fleshMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.24 });
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xf1ebd9, roughness: 0.32, metalness: 0.15 });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff1e56 });

    const shell = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 1), shellMat);
    shell.position.y = 1.25;
    shell.castShadow = true;
    g.add(shell);

    const maw = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 14), fleshMat);
    maw.position.set(0, 1.25, 0.35);
    g.add(maw);

    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.3, 8), toothMat);
      tooth.position.set(Math.cos(ang) * 0.43, 1.25 + Math.sin(ang) * 0.43, 0.64);
      tooth.rotation.z = ang - Math.PI / 2;
      tooth.rotation.x = Math.PI / 2;
      g.add(tooth);
    }

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), eyeMat);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), eyeMat);
    eyeL.position.set(-0.16, 1.48, 0.69);
    eyeR.position.set(0.16, 1.48, 0.69);
    g.add(eyeL, eyeR);

    const tendrilGeo = new THREE.CylinderGeometry(0.048, 0.02, 1.35, 8);
    const armL = new THREE.Mesh(tendrilGeo, shellMat);
    armL.position.set(-0.65, 1.05, 0.25);
    armL.rotation.z = 0.45;
    const armR = new THREE.Mesh(tendrilGeo, shellMat);
    armR.position.set(0.65, 1.05, 0.25);
    armR.rotation.z = -0.45;
    g.add(armL, armR);

    const aura = new THREE.PointLight(0xff2266, 1.3, 6.2);
    aura.position.set(0, 1.5, 0.5);
    g.add(aura);

    return { group: g, head: shell, armL, armR, eyeMat, aura };
  }

  _createCuteSasukeMesh() {
    const g = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf5d6c0, roughness: 0.52 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x111218, roughness: 0.72 });
    const shirtMat = new THREE.MeshStandardMaterial({ color: 0x1d2b53, roughness: 0.68 });
    const collarMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.6 });
    const shortsMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72 });
    const bandMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.58 });
    const plateMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.88, roughness: 0.22 });
    const sharinganMat = new THREE.MeshBasicMaterial({ color: 0xff1e27 });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xff859b });
    const chidoriMat = new THREE.MeshBasicMaterial({ color: 0x6be8ff });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.26), shirtMat);
    torso.position.y = 0.66;
    torso.castShadow = true;
    g.add(torso);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.14, 14, 1, true), collarMat);
    collar.position.set(0, 0.9, 0);
    g.add(collar);

    const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.18, 0.25), shortsMat);
    shorts.position.y = 0.38;
    g.add(shorts);

    const legGeo = new THREE.BoxGeometry(0.15, 0.3, 0.16);
    const legL = new THREE.Mesh(legGeo, skinMat);
    legL.position.set(-0.11, 0.15, 0);
    const legR = new THREE.Mesh(legGeo, skinMat);
    legR.position.set(0.11, 0.15, 0);
    g.add(legL, legR);

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.24, 0);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 0.52), skinMat);
    head.castShadow = true;
    headGroup.add(head);

    const headband = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.11, 0.54), bandMat);
    headband.position.set(0, 0.14, 0);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.03), plateMat);
    plate.position.set(0, 0.14, 0.275);
    headGroup.add(headband, plate);

    const hairTop = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.16, 0.56), hairMat);
    hairTop.position.set(0, 0.28, -0.02);
    headGroup.add(hairTop);

    const bangL = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 6), hairMat);
    bangL.position.set(-0.23, 0.02, 0.25);
    bangL.rotation.z = 0.12;
    const bangR = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 6), hairMat);
    bangR.position.set(0.23, 0.02, 0.25);
    bangR.rotation.z = -0.12;
    headGroup.add(bangL, bangR);

    for (let i = 0; i < 5; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.38, 8), hairMat);
      spike.position.set((i - 2) * 0.11, 0.14 + Math.abs(2 - i) * 0.03, -0.32);
      spike.rotation.x = -1.05;
      spike.rotation.z = (i - 2) * -0.18;
      headGroup.add(spike);
    }

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), sharinganMat);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 12), sharinganMat);
    eyeL.position.set(-0.14, -0.01, 0.255);
    eyeR.position.set(0.14, -0.01, 0.255);

    const pupilL = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), pupilMat);
    const pupilR = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), pupilMat);
    pupilL.position.set(-0.14, -0.01, 0.305);
    pupilR.position.set(0.14, -0.01, 0.305);

    const blushL = new THREE.Mesh(new THREE.CircleGeometry(0.045, 12), blushMat);
    blushL.position.set(-0.18, -0.09, 0.262);
    const blushR = new THREE.Mesh(new THREE.CircleGeometry(0.045, 12), blushMat);
    blushR.position.set(0.18, -0.09, 0.262);

    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.018, 0.01), pupilMat);
    mouth.position.set(0, -0.13, 0.262);

    headGroup.add(eyeL, eyeR, pupilL, pupilR, blushL, blushR, mouth);
    g.add(headGroup);

    const armGeo = new THREE.BoxGeometry(0.13, 0.36, 0.13);
    const armL = new THREE.Mesh(armGeo, skinMat);
    armL.position.set(-0.29, 0.68, 0.08);
    armL.rotation.x = -0.35;

    const chidori = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 14), chidoriMat);
    chidori.position.set(0, -0.22, 0.14);
    armL.add(chidori);

    const armR = new THREE.Mesh(armGeo, skinMat);
    armR.position.set(0.29, 0.68, 0);
    g.add(armL, armR);

    const aura = new THREE.PointLight(0x38bdf8, 1.5, 6.8);
    aura.position.set(0, 1.1, 0.35);
    g.add(aura);

    return { group: g, head: headGroup, armL, armR, legs: [legL, legR], chidori, eyeMat: sharinganMat, aura };
  }

  _spawnChidoriBolt(originPos, targetPos) {
    const boltGroup = new THREE.Group();
    const coreMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const shellMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 });
    const arcMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 14), coreMat);
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 14), shellMat);
    boltGroup.add(core, shell);

    const arcs = [];
    for (let i = 0; i < 6; i++) {
      const arc = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.74, 6), arcMat);
      arc.rotation.set(Math.random() * Math.PI * 2, Math.random() * Math.PI * 2, Math.random() * Math.PI * 2);
      boltGroup.add(arc);
      arcs.push(arc);
    }

    const boltLight = new THREE.PointLight(0x38bdf8, 3.4, 10.0);
    boltGroup.add(boltLight);

    const start = new THREE.Vector3(originPos.x, 1.05, originPos.z);
    const dir = new THREE.Vector3(targetPos.x - originPos.x, 0.25, targetPos.z - originPos.z).normalize();
    start.addScaledVector(dir, 0.65);
    boltGroup.position.copy(start);
    this.scene.add(boltGroup);

    this.playSFX(2400, 0.32, 'sawtooth', 0.34, 980);
    this.playSFX(3150, 0.26, 'square', 0.22, 1450);

    this.chidoriBolts.push({
      group: boltGroup,
      arcs,
      pos: start,
      vel: dir.multiplyScalar(16.5),
      life: 2.2
    });
  }

  spawnRoamingEntities() {
    this.roamingEntities.forEach((ent) => this.scene.remove(ent.parts.group));
    this.roamingEntities = [];
    this.chidoriBolts.forEach((b) => this.scene.remove(b.group));
    this.chidoriBolts = [];

    const configs = [
      {
        id: 'krampus',
        name: 'Krampus',
        build: () => this._createKrampusMesh(),
        startPos: new THREE.Vector3(2.5 * this.CELL, 0, 2.5 * this.CELL),
        targetPos: new THREE.Vector3(14.5 * this.CELL, 0, 2.5 * this.CELL),
        patrolSpeed: 3.1,
        chaseSpeed: 5.7,
        spotCue: 'Krampus spotted you! Run!'
      },
      {
        id: 'silbon',
        name: 'El Silbón',
        build: () => this._createElSilbonMesh(),
        startPos: new THREE.Vector3(16.5 * this.CELL, 0, 2.5 * this.CELL),
        targetPos: new THREE.Vector3(12.5 * this.CELL, 0, 8.5 * this.CELL),
        patrolSpeed: 3.3,
        chaseSpeed: 6.0,
        spotCue: 'El Silbón heard you and is chasing!'
      },
      {
        id: 'coyote',
        name: 'Coyote',
        build: () => this._createCoyoteMesh(),
        startPos: new THREE.Vector3(1.5 * this.CELL, 0, 13.5 * this.CELL),
        targetPos: new THREE.Vector3(6.5 * this.CELL, 0, 11.5 * this.CELL),
        patrolSpeed: 3.8,
        chaseSpeed: 6.6,
        spotCue: 'A Coyote locked onto you—sprint!'
      },
      {
        id: 'mimic',
        name: 'Mimic',
        build: () => this._createMimicMesh(),
        startPos: new THREE.Vector3(16.5 * this.CELL, 0, 14.5 * this.CELL),
        targetPos: new THREE.Vector3(11.5 * this.CELL, 0, 15.5 * this.CELL),
        patrolSpeed: 2.9,
        chaseSpeed: 5.9,
        spotCue: 'A Mimic revealed itself and is charging!'
      },
      {
        id: 'sasuke',
        name: 'Cute Sasuke Uchiha',
        build: () => this._createCuteSasukeMesh(),
        startPos: new THREE.Vector3(8.5 * this.CELL, 0, 7.5 * this.CELL),
        targetPos: new THREE.Vector3(12.5 * this.CELL, 0, 13.5 * this.CELL),
        patrolSpeed: 3.5,
        chaseSpeed: 6.4,
        spotCue: 'Cute Sasuke activated his Sharingan and Chidori — RUN!'
      }
    ];

    configs.forEach((cfg) => {
      const parts = cfg.build();
      this.scene.add(parts.group);
      this.roamingEntities.push({
        id: cfg.id,
        name: cfg.name,
        parts,
        pos: cfg.startPos.clone(),
        target: cfg.targetPos.clone(),
        patrolSpeed: cfg.patrolSpeed,
        chaseSpeed: cfg.chaseSpeed,
        spotCue: cfg.spotCue,
        state: 'PATROL',
        hp: cfg.id === 'sasuke' ? 220 : 120,
        maxHp: cfg.id === 'sasuke' ? 220 : 120,
        staggerTimer: 0,
        alertTimer: 0,
        attackCooldown: 0,
        attackSwing: 0,
        animTimer: Math.random() * 6
      });
    });
  }

  start() {
    this._initAudio();
    if (this.audioCtx && this.audioCtx.state === 'suspended') this.audioCtx.resume();
    this.buildWorld();
    this.spawnRoamingEntities();
    this.player.pos.set(8.5 * this.CELL, 1.72, 16.5 * this.CELL);
    this.player.yaw = 0;
    this.player.pitch = this.thirdPerson ? -0.18 : 0;
    this.player.health = 100;
    this.player.damageFlash = 0;
    this.player.knockbackVel.set(0, 0, 0);
    this.player.battery = 100;
    this.player.stamina = 100;
    this.player.guardEnergy = 100;
    this.player.blocking = false;
    this.player.comboStep = 0;
    this.player.comboResetTimer = 0;
    this.player.flashlightOn = true;
    this.player.fuses = 0;
    this.player.powerOn = false;
    this.playerAvatar.visible = this.thirdPerson;
    this.gameState = 'PLAYING';
    this._emit('stateChange', { state: this.gameState, player: this.player });
    this._emit('subtitle', { text: 'Krampus, El Silbón, a Coyote, Mimics, and Cute Sasuke roam the halls. Time your strikes and parries!', ms: 4500 });
  }

  setPaused(paused) {
    if (paused && this.gameState === 'PLAYING') {
      this.gameState = 'PAUSED';
      this.touchState.sprinting = false;
      if (document.exitPointerLock) try { document.exitPointerLock(); } catch (e) {}
      this._emit('stateChange', { state: this.gameState });
    } else if (!paused && this.gameState === 'PAUSED') {
      this.gameState = 'PLAYING';
      this._emit('stateChange', { state: this.gameState });
    }
  }

  toggleCameraMode() {
    this.thirdPerson = !this.thirdPerson;
    this.playerAvatar.visible = this.thirdPerson;
    this._emit('cameraMode', { thirdPerson: this.thirdPerson });
    this._emit('subtitle', {
      text: this.thirdPerson ? 'Switched to 3rd-Person Over-Shoulder Camera' : 'Switched to 1st-Person Camera',
      ms: 1800
    });
  }

  toggleFlashlight() {
    if (this.gameState !== 'PLAYING') return;
    if (this.player.battery > 0) {
      this.player.flashlightOn = !this.player.flashlightOn;
      this.playSFX(680, 0.05, 'square', 0.08, 220);
      this._emit('flashlight', { on: this.player.flashlightOn });
    } else {
      this._emit('subtitle', { text: 'Flashlight battery depleted.', ms: 2500 });
    }
  }

  setBlocking(active) {
    if (active && !this.player.blocking) {
      this.player.blocking = true;
      this.player.blockStartTime = performance.now();
    } else if (!active) {
      this.player.blocking = false;
    }
  }

  setSprinting(active) {
    this.touchState.sprinting = Boolean(active);
  }

  isBlocked(x, z, r) {
    const minC = Math.floor((x - r) / this.CELL);
    const maxC = Math.floor((x + r) / this.CELL);
    const minR = Math.floor((z - r) / this.CELL);
    const maxR = Math.floor((z + r) / this.CELL);
    for (let row = minR; row <= maxR; row++) {
      for (let col = minC; col <= maxC; col++) {
        if (row < 0 || row >= this.ROWS || col < 0 || col >= this.COLS) return true;
        const cell = this.grid[row][col];
        if (cell === 1 || cell === 2) return true;
      }
    }
    return false;
  }

  moveWithSlide(pos, dx, dz, radius) {
    if (!this.isBlocked(pos.x + dx, pos.z, radius)) pos.x += dx;
    if (!this.isBlocked(pos.x, pos.z + dz, radius)) pos.z += dz;
  }

  hasClearSight(p1, p2) {
    const dist = p1.distanceTo(p2);
    const steps = Math.ceil(dist / 0.8);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const sx = p1.x + (p2.x - p1.x) * t;
      const sz = p1.z + (p2.z - p1.z) * t;
      if (this.isBlocked(sx, sz, 0.15)) return false;
    }
    return true;
  }

  _spawnHitBurst(pos, colorHex = 0x38bdf8, count = 10) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(0.11, 0.11, 0.11),
        new THREE.MeshBasicMaterial({ color: colorHex })
      );
      m.position.set(pos.x, pos.y + 1.0, pos.z);
      this.scene.add(m);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = 4.5 + Math.random() * 6.5;
      this.hitBursts.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(ang) * spd, 2.5 + Math.random() * 5.5, Math.sin(ang) * spd),
        life: 0.38
      });
    }
  }

  playerMeleeStrike() {
    if (this.gameState !== 'PLAYING' || this.player.attackCooldown > 0 || this.player.stamina < 12) return;
    this.player.comboStep = (this.player.comboStep % 3) + 1;
    this.player.comboResetTimer = 1.15;
    const isFinisher = this.player.comboStep === 3;
    const staminaCost = isFinisher ? 18 : 11;
    this.player.stamina = Math.max(0, this.player.stamina - staminaCost);
    this.player.attackCooldown = isFinisher ? 0.52 : 0.34;
    this.player.attackAnim = 1.0;

    const fwd = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));
    const lungeDist = isFinisher ? 1.05 : 0.52;
    this.moveWithSlide(this.player.pos, fwd.x * lungeDist, fwd.z * lungeDist, this.player.radius);
    const pitchBoost = 1 + (this.player.comboStep - 1) * 0.18;
    this.playSFX(280 * pitchBoost, isFinisher ? 0.16 : 0.1, 'triangle', 0.24, 90);

    let hitAny = false;
    for (const ent of this.roamingEntities) {
      if (ent.hp <= 0) continue;
      const toEnt = new THREE.Vector3().subVectors(ent.pos, this.player.pos);
      toEnt.y = 0;
      const dist = toEnt.length();
      if (dist < (isFinisher ? 3.25 : 2.85)) {
        toEnt.normalize();
        if (fwd.dot(toEnt) > 0.22) {
          hitAny = true;
          const dmg = isFinisher ? 52 : 28;
          ent.hp = Math.max(0, ent.hp - dmg);
          ent.staggerTimer = isFinisher ? 0.95 : 0.55;
          ent.attackSwing = 0;

          const kbPush = isFinisher ? 2.1 : 1.05;
          this.moveWithSlide(ent.pos, toEnt.x * kbPush, toEnt.z * kbPush, 0.62);
          this._spawnHitBurst(ent.pos, ent.id === 'sasuke' ? 0x38bdf8 : 0xef4444, isFinisher ? 15 : 9);
          this.playSFX(isFinisher ? 105 : 140, isFinisher ? 0.26 : 0.16, 'square', 0.35, 42);

          if (ent.hp <= 0) {
            ent.parts.group.visible = false;
            this._emit('subtitle', { text: `${ent.name} knocked out on ${this.player.comboStep}-hit combo!`, ms: 2200 });
          } else {
            this._emit('subtitle', {
              text: `${this.player.comboStep}-Hit ${isFinisher ? 'FINISHER ' : ''}on ${ent.name}! (${ent.hp}/${ent.maxHp} HP)`,
              ms: 1400
            });
          }
        }
      }
    }

    for (let i = this.chidoriBolts.length - 1; i >= 0; i--) {
      const b = this.chidoriBolts[i];
      if (b.pos.distanceTo(this.player.pos) < 3.15) {
        this._spawnHitBurst(b.pos, 0x38bdf8, 14);
        this.playSFX(2800, 0.22, 'sawtooth', 0.35, 620);
        this.scene.remove(b.group);
        this.chidoriBolts.splice(i, 1);
        this._emit('subtitle', { text: 'Deflected Chidori!', ms: 1500 });
      }
    }

    if (!hitAny) {
      this._spawnHitBurst(this.player.pos.clone().addScaledVector(fwd, 1.4), 0xe2e8f0, 4);
    }
  }

  damagePlayer(amount, attackerName, attackerPos) {
    if (this.gameState !== 'PLAYING') return;

    const isOneHit = amount >= 100;
    const withinParry = this.player.blocking && ((performance.now() - this.player.blockStartTime) <= 320);
    if (withinParry) {
      this._spawnHitBurst(this.player.pos, 0xfacc15, 14);
      this.playSFX(1120, 0.18, 'triangle', 0.36, 540);
      if (attackerPos) {
        for (const ent of this.roamingEntities) {
          if (ent.hp > 0 && ent.pos.distanceTo(attackerPos) < 3.2) {
            ent.staggerTimer = 1.25;
            ent.attackCooldown = 1.4;
          }
        }
      }
      this._emit('subtitle', { text: `PERFECT PARRY on ${attackerName}!`, ms: 1600 });
      return;
    }

    let finalAmount = amount;
    let kbForce = 15.5;
    if (this.player.blocking && this.player.guardEnergy > 15 && !isOneHit) {
      finalAmount = Math.max(5, Math.round(amount * 0.25));
      this.player.guardEnergy = Math.max(0, this.player.guardEnergy - 28);
      kbForce = 5.5;
      this._spawnHitBurst(this.player.pos, 0x38bdf8, 8);
      this.playSFX(760, 0.14, 'triangle', 0.28, 320);
      this._emit('subtitle', { text: `Blocked ${attackerName}! -${finalAmount}% HP`, ms: 1500 });
    }

    this.player.health = Math.max(0, this.player.health - finalAmount);
    this.player.damageFlash = 0.95;

    if (attackerPos) {
      const pushDir = new THREE.Vector3().subVectors(this.player.pos, attackerPos);
      pushDir.y = 0;
      if (pushDir.lengthSq() > 0.001) {
        pushDir.normalize();
        this.player.knockbackVel.copy(pushDir).multiplyScalar(kbForce);
      }
    }

    this.player.pitch = Math.min(Math.PI * 0.38, this.player.pitch + 0.14);
    this._emit('hit', { amount: finalAmount, health: this.player.health });

    if (this.player.health <= 0) {
      this._triggerPlayerDeath(attackerName);
    } else if (!this.player.blocking || isOneHit) {
      this.playSFX(155, 0.16, 'sawtooth', 0.34, 48);
      this.playSFX(92, 0.26, 'square', 0.28, 36);
      this._emit('subtitle', {
        text: `${attackerName} hit you! -${finalAmount}% HP (${this.player.health}% remaining)`,
        ms: 2000
      });
    }
  }

  _triggerPlayerDeath(killerName) {
    this.gameState = 'GAMEOVER';
    this.touchState.sprinting = false;
    if (document.exitPointerLock) try { document.exitPointerLock(); } catch (e) {}
    this._playJumpscareAudio();
    this._emit('stateChange', { state: this.gameState, killerName });
  }

  _checkLookInteractable() {
    this.hoveredItem = null;
    const forwardDir = new THREE.Vector3(-Math.sin(this.player.yaw), 0, -Math.cos(this.player.yaw));

    let bestDist = 3.6;
    for (const item of this.interactables) {
      if (item.collected) continue;
      const toItem = new THREE.Vector3().subVectors(item.pos, this.player.pos);
      toItem.y = 0;
      const dist = toItem.length();
      if (dist < bestDist) {
        toItem.normalize();
        if (forwardDir.dot(toItem) > 0.55) {
          bestDist = dist;
          this.hoveredItem = item;
        }
      }
    }

    this._emit('interactHover', { item: this.hoveredItem });
  }

  tryInteract() {
    if (this.gameState !== 'PLAYING' || !this.hoveredItem) return;

    if (this.hoveredItem.type === 'fuse') {
      this.hoveredItem.collected = true;
      this.hoveredItem.mesh.visible = false;
      this.hoveredItem.light.visible = false;
      this.player.fuses++;
      this.playSFX(360, 0.16, 'triangle', 0.16, 720);
      this._emit('subtitle', { text: `Picked up Breaker Fuse (${this.player.fuses}/4).`, ms: 2500 });
    } else if (this.hoveredItem.type === 'battery') {
      this.hoveredItem.collected = true;
      this.hoveredItem.mesh.visible = false;
      this.player.battery = Math.min(100, this.player.battery + 55);
      this.playSFX(440, 0.14, 'sine', 0.14, 880);
      this._emit('subtitle', { text: 'Inserted fresh battery (+55% power).', ms: 2500 });
    } else if (this.hoveredItem.type === 'breaker') {
      if (this.player.powerOn) {
        this._emit('subtitle', { text: 'Power is already active! Head to the North Exit!', ms: 2500 });
      } else if (this.player.fuses >= 4) {
        this.player.powerOn = true;
        this.breakerLight.color.setHex(0x22ff55);
        this.exitLight.color.setHex(0x22ff55);
        this.playSFX(110, 0.7, 'sawtooth', 0.25, 240);

        this.exitDoorMeshes.forEach((d) => {
          this.grid[d.r][d.c] = 0;
          d.mesh.visible = false;
        });

        this.roamingEntities.forEach((ent) => {
          ent.state = 'CHASE';
          ent.target.copy(this.player.pos);
          ent.alertTimer = 10;
        });
        this._emit('subtitle', { text: 'BREAKER ONLINE! Everything is chasing you — RUN TO THE NORTH EXIT!', ms: 5000 });
      } else {
        this.playSFX(180, 0.12, 'square', 0.12, 120);
        this._emit('subtitle', { text: `Breaker requires ${4 - this.player.fuses} more fuse(s).`, ms: 2500 });
      }
    }
  }

  _bindEvents() {
    window.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'KeyF') this.toggleFlashlight();
      if (e.code === 'KeyE' && this.gameState === 'PLAYING') this.tryInteract();
      if (e.code === 'KeyV' && this.gameState === 'PLAYING') this.toggleCameraMode();
      if (e.code === 'Space' && this.gameState === 'PLAYING') {
        e.preventDefault();
        this.playerMeleeStrike();
      }
      if (e.code === 'KeyG' || e.code === 'ControlLeft') this.setBlocking(true);
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      if (e.code === 'KeyG' || e.code === 'ControlLeft') this.setBlocking(false);
    });

    this.renderer.domElement.addEventListener('mousedown', (e) => {
      if (this.gameState !== 'PLAYING') return;
      if (e.button === 2) {
        this.setBlocking(true);
        return;
      }
      this.isMouseDragging = true;
      this.mouseDownPos = { x: e.clientX, y: e.clientY };
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      if (!this.isTouchDevice && document.pointerLockElement !== this.renderer.domElement && this.renderer.domElement.requestPointerLock) {
        try {
          const p = this.renderer.domElement.requestPointerLock();
          if (p && p.catch) p.catch(() => {});
        } catch (err) {}
      }
    });

    window.addEventListener('mouseup', (e) => {
      if (e.button === 2) {
        this.setBlocking(false);
        return;
      }
      if (this.isMouseDragging && this.gameState === 'PLAYING') {
        const moved = Math.hypot(e.clientX - this.mouseDownPos.x, e.clientY - this.mouseDownPos.y);
        if (moved < 7) this.playerMeleeStrike();
      }
      this.isMouseDragging = false;
    });

    this.renderer.domElement.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('mousemove', (e) => {
      if (this.gameState !== 'PLAYING') return;
      if (document.pointerLockElement === this.renderer.domElement) {
        this.player.yaw -= e.movementX * this.MOUSE_LOCK_SENS;
        this.player.pitch -= e.movementY * this.MOUSE_LOCK_SENS;
        this.player.pitch = Math.max(-Math.PI * 0.42, Math.min(Math.PI * 0.38, this.player.pitch));
      } else if (this.isMouseDragging) {
        const dx = e.clientX - this.lastMouseX;
        const dy = e.clientY - this.lastMouseY;
        this.lastMouseX = e.clientX;
        this.lastMouseY = e.clientY;
        this.player.yaw -= dx * this.MOUSE_DRAG_SENS_X;
        this.player.pitch -= dy * this.MOUSE_DRAG_SENS_Y;
        this.player.pitch = Math.max(-Math.PI * 0.42, Math.min(Math.PI * 0.38, this.player.pitch));
      }
    });

    window.addEventListener('resize', () => {
      const w = this.container.clientWidth || window.innerWidth;
      const h = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;

    this.flickeringLights.forEach((fl) => {
      fl.timer -= dt;
      if (fl.timer <= 0) {
        const on = Math.random() > 0.28;
        fl.light.intensity = on ? (0.75 + Math.random() * 0.55) : 0.05;
        fl.tube.material.color.setHex(on ? 0xb8cadc : 0x22252a);
        fl.timer = on ? (0.08 + Math.random() * 0.9) : (0.04 + Math.random() * 0.14);
      }
    });

    this.interactables.forEach((it) => {
      if (!it.collected && it.type === 'fuse') {
        it.mesh.rotation.y += dt * 1.8;
      }
    });

    if (this.gameState === 'PLAYING') {
      let forward = this.touchState.moveY;
      let right = this.touchState.moveX;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) forward += 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) forward -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) right += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) right -= 1;

      const mag = Math.hypot(forward, right);
      const moving = mag > 0.12;
      const sprinting =
        moving &&
        (this.keys['ShiftLeft'] || this.keys['ShiftRight'] || this.touchState.sprinting) &&
        this.player.stamina > 3;

      if (sprinting) {
        this.player.stamina = Math.max(0, this.player.stamina - dt * 22);
      } else {
        this.player.stamina = Math.min(100, this.player.stamina + dt * 18);
      }

      if (this.player.knockbackVel.lengthSq() > 0.04) {
        this.moveWithSlide(this.player.pos, this.player.knockbackVel.x * dt, this.player.knockbackVel.z * dt, this.player.radius);
        this.player.knockbackVel.multiplyScalar(Math.max(0, 1 - dt * 9.5));
      } else {
        this.player.knockbackVel.set(0, 0, 0);
      }

      let noiseRange = 0;
      if (moving) {
        const nf = forward / Math.max(1, mag);
        const nr = right / Math.max(1, mag);
        const sinY = Math.sin(this.player.yaw);
        const cosY = Math.cos(this.player.yaw);

        const vx = -sinY * nf + cosY * nr;
        const vz = -cosY * nf - sinY * nr;

        const spd = sprinting ? this.player.sprintSpeed : this.player.walkSpeed;
        this.moveWithSlide(this.player.pos, vx * spd * dt, vz * spd * dt, this.player.radius);

        this.player.bobTimer += dt * (sprinting ? 14 : 9);
        this.stepTimer -= dt * (sprinting ? 1.65 : 1.0);
        if (this.stepTimer <= 0) {
          this.stepTimer = 0.48;
          this.playSFX(sprinting ? 85 : 62, 0.07, 'triangle', sprinting ? 0.1 : 0.04, 32);
        }
        noiseRange = sprinting ? 18 : 6.5;

        const swing = Math.sin(this.player.bobTimer) * (sprinting ? 0.68 : 0.42);
        this.legL.pivot.rotation.x = swing;
        this.legR.pivot.rotation.x = -swing;
        this.legL.knee.rotation.x = Math.max(0, -swing) * 0.65;
        this.legR.knee.rotation.x = Math.max(0, swing) * 0.65;
        if (!this.player.blocking) this.avArmLPivot.rotation.x = -swing * 0.85;
      } else {
        this.player.bobTimer = 0;
        this.legL.pivot.rotation.x *= 0.8;
        this.legR.pivot.rotation.x *= 0.8;
        this.legL.knee.rotation.x *= 0.8;
        this.legR.knee.rotation.x *= 0.8;
        this.avArmLPivot.rotation.x *= 0.8;
      }

      this.playerAvatar.position.set(this.player.pos.x, 0, this.player.pos.z);
      this.playerAvatar.rotation.y = this.player.yaw;
      this.headGroup.rotation.x = this.player.pitch * 0.35;

      if (this.player.attackCooldown > 0) this.player.attackCooldown = Math.max(0, this.player.attackCooldown - dt);
      if (this.player.attackAnim > 0) this.player.attackAnim = Math.max(0, this.player.attackAnim - dt * 4.5);
      if (this.player.comboResetTimer > 0) {
        this.player.comboResetTimer = Math.max(0, this.player.comboResetTimer - dt);
        if (this.player.comboResetTimer === 0) this.player.comboStep = 0;
      }
      if (!this.player.blocking) {
        this.player.guardEnergy = Math.min(100, this.player.guardEnergy + dt * 20);
      } else {
        this.player.guardEnergy = Math.max(0, this.player.guardEnergy - dt * 16);
        if (this.player.guardEnergy <= 0) this.player.blocking = false;
      }

      const punchSwing = this.player.attackAnim > 0 ? Math.sin(this.player.attackAnim * Math.PI) * 1.65 : 0;
      this.avArmRGroup.rotation.x = this.player.pitch * 0.65 - punchSwing;
      if (this.player.blocking) {
        this.avArmLPivot.rotation.x = -1.15;
        this.avArmRGroup.rotation.x = -1.05;
      }

      const targetFov = sprinting ? 78 : 72;
      if (Math.abs(this.camera.fov - targetFov) > 0.05) {
        this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 10);
        this.camera.updateProjectionMatrix();
      }

      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.y = this.player.yaw;
      this.camera.rotation.x = this.player.pitch;

      const aimDir = new THREE.Vector3(0, 0, -1).applyEuler(this.camera.rotation);
      const rightDir = new THREE.Vector3(Math.cos(this.player.yaw), 0, -Math.sin(this.player.yaw));

      if (this.thirdPerson) {
        const idealCamPos = new THREE.Vector3(this.player.pos.x, 1.85, this.player.pos.z)
          .addScaledVector(aimDir, -2.55)
          .addScaledVector(rightDir, 0.55);
        idealCamPos.y = Math.max(0.55, Math.min(this.WALL_H - 0.35, idealCamPos.y));

        const headOrigin = new THREE.Vector3(this.player.pos.x, 1.75, this.player.pos.z);
        const camVec = new THREE.Vector3().subVectors(idealCamPos, headOrigin);
        const targetDist = camVec.length();
        camVec.normalize();
        let safeDist = targetDist;
        for (let d = 0.25; d <= targetDist; d += 0.2) {
          const testX = headOrigin.x + camVec.x * d;
          const testZ = headOrigin.z + camVec.z * d;
          if (this.isBlocked(testX, testZ, 0.28)) {
            safeDist = Math.max(0.25, d - 0.25);
            break;
          }
        }
        this.camera.position.copy(headOrigin).addScaledVector(camVec, safeDist);
      } else {
        const bobOffset = moving ? Math.sin(this.player.bobTimer) * (sprinting ? 0.08 : 0.04) : 0;
        this.camera.position.set(this.player.pos.x, this.player.pos.y + bobOffset, this.player.pos.z);
      }

      this.playerAura.position.set(this.player.pos.x, 1.7, this.player.pos.z);

      if (this.player.flashlightOn && this.player.battery > 0) {
        this.player.battery -= dt * 1.85;
        if (this.player.battery <= 0) {
          this.player.battery = 0;
          this.player.flashlightOn = false;
          this._emit('flashlight', { on: false });
          this._emit('subtitle', { text: 'Your flashlight died!', ms: 2500 });
        }
      }

      const lowBatFlicker = this.player.battery < 22 && Math.random() < 0.08;
      this.flashlight.visible = this.player.flashlightOn && this.player.battery > 0 && !lowBatFlicker;

      if (this.thirdPerson) {
        this.flashlight.position.set(this.player.pos.x, 1.45, this.player.pos.z).addScaledVector(rightDir, 0.38);
      } else {
        this.flashlight.position.copy(this.camera.position);
      }
      this.flashlightTarget.position.copy(this.flashlight.position).addScaledVector(aimDir, 10);

      let closestThreatDist = Infinity;
      const detectDist = this.player.flashlightOn ? 20.0 : 8.5;

      for (const ent of this.roamingEntities) {
        if (ent.hp <= 0) continue;
        if (ent.staggerTimer > 0) {
          ent.staggerTimer = Math.max(0, ent.staggerTimer - dt);
          ent.parts.group.rotation.z = Math.sin(ent.staggerTimer * 35) * 0.25;
          continue;
        }
        ent.parts.group.rotation.z = 0;
        const distToPlayer = this.player.pos.distanceTo(ent.pos);
        if (distToPlayer < closestThreatDist) closestThreatDist = distToPlayer;

        const canSee = this.hasClearSight(ent.pos, this.player.pos);
        const wasChasing = ent.state === 'CHASE';

        if (canSee && distToPlayer < detectDist) {
          ent.state = 'CHASE';
          ent.target.copy(this.player.pos);
          ent.alertTimer = 5.5;
          if (!wasChasing) {
            this._playSpotCue(ent.id);
            this._emit('subtitle', { text: ent.spotCue, ms: 2400 });
          }
        } else if (distToPlayer < noiseRange) {
          if (ent.state !== 'CHASE') ent.state = 'INVESTIGATE';
          ent.target.copy(this.player.pos);
          ent.alertTimer = 3.5;
        }

        if (ent.state !== 'PATROL') {
          ent.alertTimer -= dt;
          if (ent.alertTimer <= 0 && !canSee) {
            ent.state = 'PATROL';
          }
        }

        if (ent.state === 'PATROL' && ent.pos.distanceTo(ent.target) < 2.2) {
          for (let tries = 0; tries < 25; tries++) {
            const rc = 1 + Math.floor(Math.random() * (this.COLS - 2));
            const rr = 1 + Math.floor(Math.random() * (this.ROWS - 2));
            if (this.grid[rr][rc] === 0) {
              ent.target.set((rc + 0.5) * this.CELL, 0, (rr + 0.5) * this.CELL);
              break;
            }
          }
        }

        const toTarget = new THREE.Vector3().subVectors(ent.target, ent.pos);
        toTarget.y = 0;
        if (toTarget.lengthSq() > 0.01) {
          toTarget.normalize();
          const speed = ent.state === 'CHASE' ? ent.chaseSpeed : ent.patrolSpeed;
          const oldX = ent.pos.x;
          const oldZ = ent.pos.z;
          this.moveWithSlide(ent.pos, toTarget.x * speed * dt, toTarget.z * speed * dt, 0.62);

          if (Math.hypot(ent.pos.x - oldX, ent.pos.z - oldZ) < 0.01) {
            const side = Math.sin(now * 0.0023 + ent.animTimer) > 0 ? 1 : -1;
            this.moveWithSlide(ent.pos, -toTarget.z * side * speed * dt, toTarget.x * side * speed * dt, 0.62);
          }
          ent.parts.group.rotation.y = Math.atan2(toTarget.x, toTarget.z);
        }

        if (ent.attackSwing > 0) ent.attackSwing = Math.max(0, ent.attackSwing - dt * 2.8);
        if (ent.attackCooldown > 0) ent.attackCooldown = Math.max(0, ent.attackCooldown - dt);

        if (ent.id === 'sasuke') {
          if (canSee && distToPlayer < 17.5 && ent.attackCooldown <= 0) {
            ent.state = 'CHASE';
            ent.attackSwing = 1.0;
            ent.attackCooldown = 2.15;
            this._spawnChidoriBolt(ent.pos, this.player.pos);
            this._emit('subtitle', { text: 'Cute Sasuke Uchiha launched CHIDORI — DODGE OR STRIKE!', ms: 1600 });
          }
          if (distToPlayer < 1.55 && canSee) {
            ent.attackSwing = 1.0;
            this.playSFX(2400, 0.38, 'sawtooth', 0.45, 420);
            this.damagePlayer(100, 'Cute Sasuke Uchiha (Chidori)', ent.pos);
            break;
          }
        } else if (distToPlayer < 2.15 && canSee && ent.attackCooldown <= 0) {
          ent.state = 'CHASE';
          ent.attackSwing = 1.0;
          ent.attackCooldown = 1.15;

          const lungeDir = new THREE.Vector3().subVectors(this.player.pos, ent.pos);
          lungeDir.y = 0;
          if (lungeDir.lengthSq() > 0.001) {
            lungeDir.normalize();
            this.moveWithSlide(ent.pos, lungeDir.x * 0.72, lungeDir.z * 0.72, 0.62);
          }

          this.damagePlayer(20, ent.name, ent.pos);
          if (this.gameState !== 'PLAYING') break;
        }

        ent.animTimer += dt * (ent.state === 'CHASE' ? 13 : 5.5);
        const lungeLift = ent.attackSwing > 0 ? Math.sin(ent.attackSwing * Math.PI) * 0.35 : 0;
        ent.parts.group.position.set(ent.pos.x, Math.abs(Math.sin(ent.animTimer)) * 0.14 + lungeLift, ent.pos.z);

        const strikeAngle = ent.attackSwing > 0 ? Math.sin(ent.attackSwing * Math.PI) * 1.45 : 0;

        if (ent.id === 'coyote' && ent.parts.legs) {
          const swing = Math.sin(ent.animTimer) * 0.65;
          ent.parts.legs[0].rotation.x = swing - strikeAngle * 0.8;
          ent.parts.legs[1].rotation.x = -swing - strikeAngle * 0.8;
          ent.parts.legs[2].rotation.x = -swing;
          ent.parts.legs[3].rotation.x = swing;
          ent.parts.group.rotation.x = -strikeAngle * 0.25;
        } else if (ent.id === 'sasuke') {
          const swing = Math.sin(ent.animTimer * 1.2) * 0.55;
          ent.parts.legs[0].rotation.x = swing;
          ent.parts.legs[1].rotation.x = -swing;
          ent.parts.head.rotation.z = Math.sin(ent.animTimer * 1.4) * 0.16;
          ent.parts.armL.rotation.x = -0.55 + Math.sin(ent.animTimer) * 0.2 - strikeAngle * 0.95;
          ent.parts.armR.rotation.x = -swing * 0.7 + strikeAngle * 0.5;
          const pulse = (ent.state === 'CHASE' ? 1.45 : 0.9) + strikeAngle * 1.6 + Math.sin(now * 0.03) * 0.25;
          ent.parts.chidori.scale.setScalar(pulse);
        } else {
          ent.parts.group.rotation.x = 0;
          if (ent.parts.head) ent.parts.head.rotation.z = Math.sin(ent.animTimer * 1.6) * 0.24;
          if (ent.parts.armL) ent.parts.armL.rotation.x = -0.25 + Math.sin(ent.animTimer) * 0.35 - strikeAngle;
          if (ent.parts.armR) ent.parts.armR.rotation.x = -0.25 - Math.sin(ent.animTimer) * 0.35 - strikeAngle;
        }
      }

      if (this.gameState === 'PLAYING') {
        for (let i = this.chidoriBolts.length - 1; i >= 0; i--) {
          const b = this.chidoriBolts[i];
          b.life -= dt;
          b.pos.addScaledVector(b.vel, dt);
          b.group.position.copy(b.pos);
          b.arcs.forEach((a) => {
            a.rotation.x += dt * 26;
            a.rotation.y += dt * 31;
          });

          const hitDist = Math.hypot(b.pos.x - this.player.pos.x, b.pos.z - this.player.pos.z);
          if (hitDist < 0.92) {
            const impactOrigin = b.pos.clone();
            this.scene.remove(b.group);
            this.chidoriBolts.splice(i, 1);
            this.playSFX(2600, 0.45, 'sawtooth', 0.48, 180);
            this.damagePlayer(100, 'Cute Sasuke Uchiha (Chidori)', impactOrigin);
            break;
          }

          if (b.life <= 0 || this.isBlocked(b.pos.x, b.pos.z, 0.2)) {
            this._spawnHitBurst(b.pos, 0x38bdf8, 5);
            this.scene.remove(b.group);
            this.chidoriBolts.splice(i, 1);
          }
        }

        for (let i = this.hitBursts.length - 1; i >= 0; i--) {
          const hb = this.hitBursts[i];
          hb.life -= dt;
          hb.vel.y -= 18 * dt;
          hb.mesh.position.addScaledVector(hb.vel, dt);
          hb.mesh.scale.setScalar(Math.max(0.01, hb.life / 0.38));
          if (hb.life <= 0) {
            this.scene.remove(hb.mesh);
            this.hitBursts.splice(i, 1);
          }
        }

        if (this.player.damageFlash > 0) {
          this.player.damageFlash = Math.max(0, this.player.damageFlash - dt * 1.9);
        }
        const threatOpacity = closestThreatDist < 16 ? (1 - closestThreatDist / 16) * 0.78 : 0;
        const lowHealthTint = this.player.health <= 40 ? ((40 - this.player.health) / 40) * 0.45 : 0;
        const bloodOpacity = Math.min(0.95, Math.max(threatOpacity, this.player.damageFlash, lowHealthTint));

        if (closestThreatDist < 16) {
          const threat = 1 - closestThreatDist / 16;
          this.heartTimer -= dt * (1 + threat * 2.2);
          if (this.heartTimer <= 0) {
            this.heartTimer = 0.85;
            this.playSFX(52, 0.14, 'sine', 0.25 * threat, 28);
            setTimeout(() => this.playSFX(44, 0.18, 'sine', 0.18 * threat, 24), 140);
          }
        }

        if (this.player.powerOn && this.player.pos.z < this.CELL * 0.85) {
          this.gameState = 'WIN';
          this.touchState.sprinting = false;
          if (document.exitPointerLock) try { document.exitPointerLock(); } catch (e) {}
          this.playSFX(440, 1.1, 'sine', 0.22, 660);
          this._emit('stateChange', { state: this.gameState });
        }

        this._checkLookInteractable();
        this._emit('hudUpdate', {
          player: this.player,
          bloodOpacity,
          hoveredItem: this.hoveredItem
        });
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}
