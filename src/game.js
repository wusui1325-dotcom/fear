import { applyPhysicalMaterials, buildWardDoors, updateDoors, doorBlocksSight, updatePhysicalAnisotropy } from './physical-ward.js';
import { FilmPass } from './film-pass.js';
import * as THREE from 'three';
import { HorrorAudio } from './audio.js';
import { UnifiedControls } from './controls.js';
import { TRANSLATIONS } from './i18n.js';
import {
  CELL_SIZE,
  EXIT_GATE_POS,
  GRID_H,
  GRID_W,
  MAP_GRID,
  PLAYER_SPAWN,
  buildWardLevel,
  getRoomKey,
  gridToWorld,
  hasLineOfSight,
  resolveWallCollision,
  worldToGrid
} from './map.js';
import { GATE_OPEN_TIME, gatePhase, gateTravel, isNoisyRoom } from './ward-rules.js';
import { TheHollow } from './monster.js';
import { createProceduralTextures } from './textures.js';

export class HorrorGame {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.audio = new HorrorAudio();
    this.lang = 'zh';
    this.difficulty = 'normal';
    this.quality = 'medium';
    this.state = 'MENU';

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.textures = null;
    this.level = null;
    this.monster = null;
    this.flashlight = null;
    this.flashFill = null;
    this.flashTarget = null;
    this.handFlashlight = null;
    this.ambientLight = null;
    this.jsFaceLight = null;

    this.playerPos = new THREE.Vector3();
    this._tmpForward = new THREE.Vector3();
    this._tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    this._tmpVec = new THREE.Vector3();
    this._tmpTarget = new THREE.Vector3();
    this._tmpFill = new THREE.Vector3();
    this._flareGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.3, 8);
    this._flareMat = new THREE.MeshBasicMaterial({ color: 0xff3b3b });

    this._needsStaticRender = true;
    this._lastRenderedState = null;
    this._lastRadarDraw = 0;
    this._lastGridX = -1;
    this._lastGridZ = -1;
    this._hudCache = {};

    this.eyeHeight = 1.65;
    this.bobTime = 0;
    this.stepTimer = 0;
    this.strafeRoll = 0;
    this.stamina = 100;
    this.battery = 100;
    this.flashlightOn = true;
    this.partsCollected = 0;
    this.totalParts = 4;
    this.exitUnlocked = false;
    this.gateElapsed = null;
    this.hiddenLocker = null;
    this.hidesCount = 0;
    this.elapsedTime = 0;
    this.flaresLeft = 2;
    this.activeFlares = [];
    this.adrenalineTimer = 0;

    this.jsTime = 0;
    this.jsBaseYaw = 0;
    this.jsBasePitch = 0;
    this.jsTurn = 0;
    this.jsScreamed = false;
    this.jsDemoMode = false;

    this.visitedRooms = new Set();
    this.heartbeatTimer = 0;
    this.breathTimer = 0;
    this.sonarPingTimer = 0;
    this.creakTimer = 11;
    this.blackoutTimer = 0;
    this.introWarned = false;
    this.toastTimer = 0;
    this.lowBatWarned = false;
    this.radarVisible = true;
    this.explored = new Uint8Array(GRID_W * GRID_H);
    this.currentTarget = null;

    this.hudEl = document.getElementById('hud');
    this.hudRoom = document.getElementById('hud-room');
    this.hudObj = document.getElementById('hud-objective');
    this.hudCells = document.getElementById('hud-cells');
    this.hudTimer = document.getElementById('hud-timer');
    this.hudFlares = document.getElementById('hud-flares');
    this.tbtnFlareCnt = document.getElementById('tbtn-flare-cnt');
    this.emfRow = document.getElementById('emf-row');
    this.emfLabel = document.getElementById('emf-label');
    this.emfBars = Array.from(document.querySelectorAll('#emf-bars span'));
    this.threatArcWrap = document.getElementById('threat-arc-wrap');
    this.barBattery = document.getElementById('bar-battery');
    this.valBattery = document.getElementById('val-battery');
    this.barStamina = document.getElementById('bar-stamina');
    this.valStamina = document.getElementById('val-stamina');
    this.hudStance = document.getElementById('hud-stance');
    this.crosshair = document.getElementById('crosshair');
    this.interactPrompt = document.getElementById('interact-prompt');
    this.promptText = document.getElementById('prompt-text');
    this.toastEl = document.getElementById('toast-msg');
    this.dangerOverlay = document.getElementById('danger-overlay');
    this.scanlineOverlay = document.getElementById('scanline-overlay');
    this.lockerOverlay = document.getElementById('locker-overlay');
    this.jumpscareOverlay = document.getElementById('jumpscare-overlay');
    this.radarWrap = document.getElementById('radar-wrap');
    this.radarCanvas = document.getElementById('radar-canvas');
    this.radarCtx = this.radarCanvas.getContext('2d');
    this.radarStatus = document.getElementById('radar-status');

    this.interactPrompt.addEventListener('click', (e) => {
      e.stopPropagation();
      this.handleInteract();
    });
    const lockerHintBtn = document.getElementById('locker-hint-btn');
    if (lockerHintBtn) {
      lockerHintBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.hiddenLocker) this.handleInteract();
      });
    }

    this.controls = new UnifiedControls(this.canvas, {
      onToggleLight: () => this.toggleFlashlight(),
      onThrowFlare: () => this.throwFlare(),
      onInteract: () => this.handleInteract(),
      onToggleMap: () => this.toggleRadar(),
      onEscape: () => this.handleEscape(),
      onPointerUnlock: () => {
        if (this.state === 'PLAYING') this.pauseGame();
      },
      onVisibilityHide: () => {
        if (this.state === 'PLAYING') this.pauseGame();
      },
      onNoteClose: () => {
        if (this.state === 'NOTE') this.closeNote();
      }
    });

    this._initRenderer();
    this._lastFrame = performance.now();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  t() {
    return TRANSLATIONS[this.lang] || TRANSLATIONS.zh;
  }

  isPeaceful() {
    return this.difficulty === 'peaceful';
  }

  // Nightmare (normal/hard) and Abyss remove ALL hints, radar, EMF, threat arcs & toast tips!
  isNoHintsMode() {
    return this.difficulty === 'normal' || this.difficulty === 'abyss';
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.film = new FilmPass(this.renderer);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050608);
    this.scene.fog = new THREE.FogExp2(0x050608, 0.046);

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.06, 60);
    this.textures = createProceduralTextures();

    this.applyQuality(this.quality);
    this._handleResize();

    window.addEventListener('resize', () => this._handleResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this._handleResize(), 120));
  }

  _renderFrame(fear = 0) {
    if (this.quality === 'low') {
      this.renderer.render(this.scene, this.camera);
    } else {
      this.film.render(this.scene, this.camera, this.isPeaceful(), fear);
    }
  }

  _buildHandFlashlight() {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x121519, roughness: 0.48, metalness: 0.82 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0x1b2026, roughness: 0.72, metalness: 0.45 });
    const bezelMat = new THREE.MeshStandardMaterial({ color: 0x2c343d, roughness: 0.32, metalness: 0.9 });
    const switchMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.6, metalness: 0.2 });
    const lensMat = new THREE.MeshBasicMaterial({ color: 0xfff3d1 });

    // Main anodized barrel + tailcap
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.016, 0.20, 14), bodyMat);
    body.rotation.x = Math.PI / 2;
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.095, 14), gripMat);
    grip.rotation.x = Math.PI / 2;
    grip.position.z = 0.01;
    // Cooling heatsink rings near lamp head
    const finGeo = new THREE.CylinderGeometry(0.023, 0.023, 0.008, 14);
    for (let i = 0; i < 3; i++) {
      const fin = new THREE.Mesh(finGeo, bezelMat);
      fin.rotation.x = Math.PI / 2;
      fin.position.z = -0.088 - i * 0.014;
      group.add(fin);
    }
    // Tactical click switch
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.008, 0.016), switchMat);
    btn.position.set(0, 0.019, -0.048);
    // Flared crenellated bezel head + recessed lens
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.021, 0.048, 14), bezelMat);
    head.rotation.x = Math.PI / 2;
    head.position.z = -0.145;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.024, 14), lensMat);
    lens.position.z = -0.17;
    lens.rotation.y = Math.PI;

    const coneGeo = new THREE.ConeGeometry(0.68, 3.2, 24, 1, true);
    const coneMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
      uniforms: { color: { value: new THREE.Color(0xf4ecd8) } },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }`,
      fragmentShader: `
        uniform vec3 color;
        varying vec2 vUv;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        void main() {
          // Soft axial fade (zero at far rim vUv.y=0 and at lens vUv.y=1) + soft Fresnel edge fade
          float axial = smoothstep(0.0, 0.55, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
          float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 2.2);
          float alpha = axial * edge * 0.085;
          gl_FragColor = vec4(color, alpha);
        }`
    });
    const beamCone = new THREE.Mesh(coneGeo, coneMat);
    beamCone.rotation.x = Math.PI / 2;
    beamCone.position.z = -1.78;

    group.add(body, grip, btn, head, lens, beamCone);
    group.position.set(0.22, -0.24, -0.36);
    group.rotation.set(0.04, 0.06, 0);
    group.userData = { lens, beamCone };
    return group;
  }

  applyQuality(q) {
    this.quality = q;
    const maxDpr = q === 'high' ? 2.0 : q === 'medium' ? 1.5 : 1.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    const shadowsEnabled = q !== 'low';
    this.renderer.shadowMap.enabled = shadowsEnabled;
    if (this.flashlight) this.flashlight.castShadow = shadowsEnabled;
    document.body.classList.toggle('low-quality', q === 'low');
    updatePhysicalAnisotropy(q);
    this._handleResize();
    this._needsStaticRender = true;
  }

  _handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    // FilmPass sizes its render target from the drawing buffer during render.
    const aspect = w / Math.max(1, h);
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.85 ? 82 : 72;
    this.camera.updateProjectionMatrix();
    this._needsStaticRender = true;
  }

  _disposeWorld() {
    const disposedGeos = new Set();
    const disposedMats = new Set();
    const disposeObject = (obj) => {
      if (obj.geometry && obj.geometry !== this._flareGeo && !disposedGeos.has(obj.geometry)) {
        obj.geometry.dispose();
        disposedGeos.add(obj.geometry);
      }
      if (obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (!m || m === this._flareMat || disposedMats.has(m)) continue;
          for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'bumpMap']) {
            const tex = m[key];
            if (tex && !tex.userData?.shared) tex.dispose();
          }
          m.dispose();
          disposedMats.add(m);
        }
      }
      if (obj.shadow?.map) {
        obj.shadow.map.dispose();
        obj.shadow.map = null;
      }
    };
    this.scene.traverse(disposeObject);
    this.camera.traverse(disposeObject);
    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]);
    }
    this.camera.clear();
  }

  _setupWorld(peaceful = false) {
    this._disposeWorld();

    if (peaceful) {
      this.scene.background = new THREE.Color(0x1b2228);
      this.scene.fog = new THREE.FogExp2(0x1b2228, 0.01);
      this.renderer.toneMappingExposure = 1.38;
      this.ambientLight = new THREE.AmbientLight(0xdbeafe, 2.05);
      const hemi = new THREE.HemisphereLight(0xf8fafc, 0x475569, 1.35);
      this.scene.add(this.ambientLight, hemi);
    } else {
      this.scene.background = new THREE.Color(0x030406);
      this.scene.fog = new THREE.FogExp2(0x030406, 0.048);
      this.renderer.toneMappingExposure = 1.24;
      this.ambientLight = new THREE.AmbientLight(0x3e4954, 0.24);
      this.scene.add(this.ambientLight);
    }

    this.level = buildWardLevel(this.scene, this.textures, this.quality, peaceful);
    applyPhysicalMaterials(this.level, this.quality, peaceful);
    this.wardDoors = buildWardDoors(this.level);

    this.flashlight = new THREE.SpotLight(0xfff4e0, peaceful ? 14 : 52, 48, Math.PI / 2.8, 0.72, 1.05);
    this.flashFill = new THREE.PointLight(0xffedd4, peaceful ? 1.2 : 3.2, 13, 1.3);
    this.flashTarget = new THREE.Object3D();
    this.jsFaceLight = new THREE.PointLight(0xcfdce0, 0, 4.5, 1.8);
    this.jsRimLight = new THREE.PointLight(0x991b1b, 0, 4.2, 1.7);
    this.scene.add(this.flashlight, this.flashFill, this.flashTarget, this.jsFaceLight, this.jsRimLight);
    this.flashlight.target = this.flashTarget;
    this.flashlight.castShadow = this.quality !== 'low';
    const shadowSize = this.quality === 'high' ? 1024 : 512;
    this.flashlight.shadow.mapSize.set(shadowSize, shadowSize);
    this.flashlight.shadow.bias = -0.0004;
    this.flashlight.shadow.normalBias = 0.025;

    this.handFlashlight = this._buildHandFlashlight();
    this.camera.add(this.handFlashlight);
    this.scene.add(this.camera);

    const spawn = gridToWorld(PLAYER_SPAWN.gx, PLAYER_SPAWN.gz);
    this.playerPos.set(spawn.x, 0, spawn.z);
    this.eyeHeight = 1.65;
    this.camera.position.set(spawn.x, this.eyeHeight, spawn.z);
    // Snap flashlight & target straight ahead from frame 0 so the beam never starts pointed at origin
    this.flashlight.position.copy(this.camera.position);
    this.flashTarget.position.set(spawn.x, this.eyeHeight - 0.15, spawn.z - 6);
    this.flashFill.position.set(spawn.x, this.eyeHeight, spawn.z - 0.6);
    this.controls.yaw = 0;
    this.controls.pitch = 0;
    this.monster = peaceful ? null : new TheHollow(this.scene, this.difficulty);
    if (this.monster) this.monster.doors = this.wardDoors;
    this._needsStaticRender = true;
  }

  startGame(difficulty) {
    this.difficulty = difficulty || this.difficulty;
    this.jsDemoMode = false;
    const peaceful = this.isPeaceful();
    const noHints = this.isNoHintsMode();
    document.body.classList.toggle('peaceful-mode', peaceful);
    document.body.classList.toggle('no-hints-mode', noHints);
    this.audio.resume();
    this.audio.stopAmbient();
    this.audio.startAmbient(peaceful);

    this._setupWorld(peaceful);

    this.strafeRoll = 0;
    this.controls.setCrouch(false);
    this.stamina = 100;
    this.battery = 100;
    this.flashlightOn = true;
    this.controls.setLightActive(true);
    this.partsCollected = 0;
    this.exitUnlocked = false;
    this.gateElapsed = null;
    this.hiddenLocker = null;
    this.hidesCount = 0;
    this.elapsedTime = 0;
    this.flaresLeft = 2;
    this.activeFlares = [];
    this.adrenalineTimer = 0;
    this.blackoutTimer = 0;
    this.creakTimer = 9 + Math.random() * 5;
    this.visitedRooms = new Set(['lobby', 'corridor']);
    this.lowBatWarned = false;
    this.introWarned = peaceful || noHints;
    this.explored.fill(0);
    this._lastGridX = -1;
    this._lastGridZ = -1;
    this._lastRadarDraw = 0;
    this._hudCache = {};

    this.state = 'PLAYING';
    if (document.activeElement && document.activeElement !== document.body) {
      document.activeElement.blur?.();
    }
    this.hudEl.classList.remove('hidden');
    this.lockerOverlay.classList.add('hidden');
    this.jumpscareOverlay.classList.add('hidden');
    this.dangerOverlay.style.opacity = '0';
    this.threatArcWrap.style.opacity = '0';
    this.scanlineOverlay.classList.remove('glitch');
    document.getElementById('menu-screen').classList.add('hidden');
    document.getElementById('pause-screen').classList.add('hidden');
    document.getElementById('end-screen').classList.add('hidden');
    document.getElementById('note-screen').classList.add('hidden');

    this.controls.setEnabled(true);
    this.controls.requestDesktopLock();
    this._updateObjectiveUI();
    this._updateFlareUI();
    this._updateEmfUI(Infinity, 'PATROL');
    this.barBattery.style.width = '100%';
    this.barBattery.classList.remove('low');
    this.valBattery.textContent = peaceful ? '∞' : '100%';
    this.barStamina.style.width = '100%';
    this.barStamina.classList.remove('boost');
    this.valStamina.textContent = '100%';
    this.hudStance.textContent = peaceful ? this.t().stancePeaceful : '';
    if (!noHints) {
      this.showToast(peaceful ? this.t().toastStartPeaceful : this.t().toastStart, 4.5);
    }
  }

  refreshLocale() {
    this._hudCache = {};
    this._updateObjectiveUI();
    this._updateFlareUI();
    if (this.level) {
      const pg = worldToGrid(this.playerPos.x, this.playerPos.z);
      const roomKey = getRoomKey(pg.gx, pg.gz);
      this.hudRoom.textContent = this.t().rooms[roomKey] || this.t().rooms.corridor;
    }
  }

  // Title Screen Demo: shows normal active HUD + buttons during freeze, then the capture reveal.
  playJumpscareDemo() {
    this.audio.init();
    this.audio.resume();
    this.audio.stopAmbient();
    document.body.classList.remove('peaceful-mode');
    document.body.classList.add('no-hints-mode');
    this.difficulty = 'normal';
    this._setupWorld(false);

    document.getElementById('menu-screen').classList.add('hidden');
    document.getElementById('pause-screen').classList.add('hidden');
    document.getElementById('end-screen').classList.add('hidden');

    // Keep HUD & touch controls visible during the 0.85s Beat 1 freeze so it looks 100% like real gameplay!
    this.hudEl.classList.remove('hidden');
    this.hudRoom.textContent = this.t().rooms.corridor;
    this._updateObjectiveUI();
    this._updateFlareUI();

    const demoSpot = gridToWorld(12, 18);
    this.playerPos.set(demoSpot.x, 0, demoSpot.z);
    this.camera.position.set(demoSpot.x, 1.65, demoSpot.z);
    this.controls.yaw = 0;
    this.controls.pitch = 0;
    this.flashlightOn = true;

    this._triggerJumpscare(true);
  }

  pauseGame() {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
    this.audio.suspend();
    this.controls.setEnabled(false);
    this.controls.exitDesktopLock();
    document.getElementById('pause-screen').classList.remove('hidden');
    this._needsStaticRender = true;
  }

  resumeGame() {
    if (this.state !== 'PAUSED') return;
    this.state = 'PLAYING';
    this.audio.resume();
    if (document.activeElement && document.activeElement !== document.body) {
      document.activeElement.blur?.();
    }
    document.getElementById('pause-screen').classList.add('hidden');
    this.controls.setEnabled(true);
    this.controls.requestDesktopLock();
  }

  returnToMenu() {
    this.state = 'MENU';
    this.jsDemoMode = false;
    this.audio.stopAmbient();
    this.controls.setEnabled(false);
    this.controls.exitDesktopLock();
    document.body.classList.remove('peaceful-mode', 'no-hints-mode');
    this.hudEl.classList.add('hidden');
    this.lockerOverlay.classList.add('hidden');
    this.jumpscareOverlay.classList.add('hidden');
    this.dangerOverlay.style.opacity = '0';
    this.threatArcWrap.style.opacity = '0';
    document.getElementById('pause-screen').classList.add('hidden');
    document.getElementById('end-screen').classList.add('hidden');
    document.getElementById('note-screen').classList.add('hidden');
    document.getElementById('menu-screen').classList.remove('hidden');
    this._needsStaticRender = true;
  }

  handleEscape() {
    if (this.state === 'PLAYING') this.pauseGame();
    else if (this.state === 'PAUSED') this.resumeGame();
    else if (this.state === 'NOTE') this.closeNote();
  }

  toggleFlashlight() {
    if (this.state !== 'PLAYING' || this.hiddenLocker) return;
    if (!this.flashlightOn && this.battery <= 0.5) return;
    this.flashlightOn = !this.flashlightOn;
    this.controls.setLightActive(this.flashlightOn);
    this.audio.playClick();
  }

  throwFlare() {
    if (this.state !== 'PLAYING' || this.hiddenLocker) return;
    if (this.flaresLeft <= 0) {
      this.audio.playClick();
      this.showToast(this.t().toastFlareEmpty, 2.0);
      return;
    }
    this.flaresLeft--;
    this._updateFlareUI();
    this.audio.playFlareIgnite();

    this._tmpVec.set(-Math.sin(this.controls.yaw), 0, -Math.cos(this.controls.yaw));
    const dropPos = this.playerPos.clone().addScaledVector(this._tmpVec, 1.2);
    resolveWallCollision(dropPos, 0.3);

    const mesh = new THREE.Mesh(this._flareGeo, this._flareMat);
    mesh.position.set(dropPos.x, 0.06, dropPos.z);
    mesh.rotation.z = Math.PI / 2;
    mesh.rotation.y = Math.random() * Math.PI;

    const light = new THREE.PointLight(0xff2626, 15, 18, 1.35);
    light.position.set(dropPos.x, 0.45, dropPos.z);

    this.scene.add(mesh, light);
    this.activeFlares.push({
      mesh, light,
      position: new THREE.Vector3(dropPos.x, 0.2, dropPos.z),
      life: 18.0,
      stunnedMonster: false
    });

    this.showToast(this.t().toastFlareThrow, 3.0);
  }

  _updateFlareUI() {
    if (this.hudFlares) this.hudFlares.textContent = this.t().flareHud(this.flaresLeft);
    if (this.tbtnFlareCnt) this.tbtnFlareCnt.textContent = String(this.flaresLeft);
  }

  toggleRadar() {
    if (this.isNoHintsMode()) return;
    this.radarVisible = !this.radarVisible;
    this.radarWrap.classList.toggle('hidden', !this.radarVisible);
  }

  showToast(msg, duration = 3.8) {
    if (this.isNoHintsMode()) return;
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    this.toastTimer = duration;
  }

  openNote(noteIndex) {
    const notes = this.t().notes;
    const note = notes[noteIndex] || notes[0];
    document.getElementById('note-title').textContent = note.title;
    document.getElementById('note-body').textContent = note.body;
    document.getElementById('note-screen').classList.remove('hidden');
    this.state = 'NOTE';
    this.controls.setEnabled(false);
    this.controls.exitDesktopLock();
    this.audio.playClick();
    this._needsStaticRender = true;
  }

  closeNote() {
    if (this.state !== 'NOTE') return;
    document.getElementById('note-screen').classList.add('hidden');
    this.state = 'PLAYING';
    this.controls.setEnabled(true);
    this.controls.requestDesktopLock();
  }

  handleInteract() {
    if (this.state !== 'PLAYING') return;

    if (this.hiddenLocker) {
      this.hiddenLocker.mesh.visible = true;
      this.playerPos.copy(this.hiddenLocker.exitPos);
      this.controls.yaw = this.hiddenLocker.peekYaw;
      this.hiddenLocker = null;
      this.lockerOverlay.classList.add('hidden');
      this.audio.playLocker(false);
      return;
    }

    const tgt = this._findInteractTarget();
    if (!tgt) return;
    const item = tgt.ref;

    if (tgt.type === 'door') {
      item.target = item.target ? 0 : 1;
      this.audio.playLocker(Boolean(item.target));
      if (this.monster && this.monster.position.distanceTo(item.position) < 11) this.monster.alertToPosition(item.position);
      return;
    }

    if (tgt.type === 'part') {
      if (item.collected) return;
      item.collected = true;
      item.mesh.visible = false;
      if (item.light) item.light.visible = false;
      this.partsCollected++;

      if (this.monster) {
        this.monster.setEscalation(this.partsCollected);
      }
      this.audio.playPickup(true);
      this._updateObjectiveUI();

      if (!this.isPeaceful() && this.partsCollected === 2) {
        this.blackoutTimer = 3.5;
        this.audio.playPowerOutage();
        this.showToast(this.t().toastBlackout, 4.8);
        return;
      }

      if (this.partsCollected >= this.totalParts) {
        this.level.exit.beaconMat.color.setHex(0xeaaa52);
        this.level.exit.exitLight.color.setHex(0xeaaa52);
        this.level.exit.exitLight.intensity = 4.2;
      }

      const partName = this.t().partNames[item.partKey] || item.partKey;
      const msg = this.isPeaceful()
        ? this.t().toastPartPeaceful(partName, this.partsCollected, this.totalParts)
        : this.t().toastPart(partName, this.partsCollected, this.totalParts);
      this.showToast(msg, 4.8);
    } else if (tgt.type === 'battery') {
      if (item.collected) return;
      item.collected = true;
      item.mesh.visible = false;
      this.battery = Math.min(100, this.battery + 45);
      this.lowBatWarned = false;
      this.audio.playPickup(false);
      this.showToast(this.t().toastBattery, 2.8);
    } else if (tgt.type === 'flare') {
      if (item.collected) return;
      item.collected = true;
      item.mesh.visible = false;
      this.flaresLeft++;
      this._updateFlareUI();
      this.audio.playPickup(false);
      this.showToast(this.t().toastFlarePickup, 3.2);
    } else if (tgt.type === 'syringe') {
      if (item.collected) return;
      item.collected = true;
      item.mesh.visible = false;
      this.stamina = 100;
      this.adrenalineTimer = 7.0;
      this.audio.playPickup(true);
      this.showToast(this.t().toastSyringe, 3.2);
    } else if (tgt.type === 'note') {
      this.openNote(item.noteIndex);
    } else if (tgt.type === 'locker') {
      let seenEntering = false;
      if (this.monster) {
        seenEntering = Boolean(this.monster.playerInSight) &&
          hasLineOfSight(this.monster.position.x, this.monster.position.z, this.playerPos.x, this.playerPos.z) &&
          !doorBlocksSight(this.wardDoors || [], this.monster.position.x, this.monster.position.z, this.playerPos.x, this.playerPos.z);
        this.monster.sawPlayerHide = seenEntering;
      }
      this.hiddenLocker = item;
      this.hiddenLocker.mesh.visible = false;
      this.hidesCount++;
      this.flashlightOn = false;
      this.controls.setLightActive(false);
      this.controls.yaw = item.peekYaw;
      this.controls.pitch = 0;
      this.lockerOverlay.classList.remove('hidden');
      this.audio.playLocker(true);
      if (seenEntering) this.showToast(this.t().toastLockerSaw, 3.4);
    } else if (tgt.type === 'exit') {
      const phase = gatePhase(this.partsCollected, this.totalParts, this.gateElapsed);
      if (phase === 'ready') {
        this.gateElapsed = 0;
        this.audio.playDoorSlam();
        this.monster?.alertToPosition(this.level.exit.position);
        this._updateObjectiveUI();
      } else if (phase === 'locked') {
        this.audio.playClick();
        this.showToast(this.t().toastLocked(this.totalParts - this.partsCollected), 2.8);
      }
    }
  }

  // Hold the current frame before turning toward the actual attacker.
  _triggerJumpscare(isDemo = false) {
    this.state = 'JUMPSCARE';
    this.jsDemoMode = isDemo;
    this.jsTime = 0;
    this.jsScreamed = false;
    this.jsBaseYaw = this.controls.yaw;
    this.jsBasePitch = this.controls.pitch;
    const dx = this.monster.mesh.position.x - this.camera.position.x;
    const dz = this.monster.mesh.position.z - this.camera.position.z;
    const bearing = Math.hypot(dx, dz) > 0.001 ? Math.atan2(-dx, -dz) : this.jsBaseYaw;
    this.jsTurn = Math.atan2(Math.sin(bearing - this.jsBaseYaw), Math.cos(bearing - this.jsBaseYaw));
    this.jsReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (this.hiddenLocker) {
      this.hiddenLocker.mesh.visible = true;
      this.hiddenLocker = null;
    }

    // Preserve current HUD, touch buttons, and active screen effects during Beat 1 freeze!
    this.lockerOverlay.classList.add('hidden');
    this.jumpscareOverlay.classList.add('hidden');
    this.controls.setEnabled(false, true); // Lock input while KEEPING touch buttons visible!
    this.controls.exitDesktopLock();

    this.audio.stopAmbient();
    if (this.jsFaceLight) this.jsFaceLight.intensity = 0;
    if (this.jsRimLight) this.jsRimLight.intensity = 0;

    this.monster.mesh.visible = false;
    this.camera.rotation.set(this.jsBasePitch, this.jsBaseYaw, 0, 'YXZ');
  }

  _updateJumpscare(dt) {
    this.jsTime += dt;
    const t = this.jsTime - 0.85;
    // No motion, warning UI or visible attacker during the opening hold.
    if (t >= 0) {
      if (!this.jsScreamed) {
        this.jsScreamed = true;
        this.hudEl.classList.add('hidden');
        this.controls.setEnabled(false, false);
        this.threatArcWrap.style.opacity = '0';
        this.monster.mesh.visible = true;
        if (this.handFlashlight) this.handFlashlight.visible = false;
        this.audio.playJumpscare();
        this.jumpscareOverlay.classList.remove('hidden');
      }

      const ease = THREE.MathUtils.smoothstep;
      const quiet = this.jsReducedMotion;
      const turn = quiet ? 1 : ease(t, 0, 0.38);
      const strike = quiet ? 0 : ease(t, 0.20, 0.68);
      const settle = ease(t, 0.68, 0.99);
      const fade = ease(t, 1.12, 1.60);
      const yaw = this.jsBaseYaw + this.jsTurn;
      const dist = quiet ? 1.04 : 1.48 - 0.72 * strike + 0.08 * settle;
      const pos = this.camera.position;
      const mesh = this.monster.mesh;
      mesh.position.set(pos.x - Math.sin(yaw) * dist, pos.y - 2.24, pos.z - Math.cos(yaw) * dist);
      mesh.rotation.set(0, yaw, 0);
      this.camera.rotation.set(this.jsBasePitch * (1 - turn), this.jsBaseYaw + this.jsTurn * turn,
        quiet ? 0 : -0.055 * Math.sin(Math.PI * turn) * Math.sign(this.jsTurn), 'YXZ');
      this.monster.setJumpscarePose(0.24 + 0.78 * ease(t, 0.18, 0.67) - 0.16 * settle, t);

      // Dramatic horror under-lighting & crimson rim to carve deep shadows into eye sockets and fangs
      const rightX = Math.cos(yaw), rightZ = -Math.sin(yaw);
      const fwdX = -Math.sin(yaw), fwdZ = -Math.cos(yaw);
      this.jsFaceLight.position.set(
        pos.x + rightX * 0.34 + fwdX * 0.28,
        pos.y - 0.18,
        pos.z + rightZ * 0.34 + fwdZ * 0.28
      );
      this.jsFaceLight.intensity = 2.4 + (quiet ? 0 : Math.sin(t * 42) * 0.25);
      if (this.jsRimLight) {
        this.jsRimLight.position.set(
          pos.x - rightX * 0.42 + fwdX * (dist + 0.12),
          pos.y + 0.28,
          pos.z - rightZ * 0.42 + fwdZ * (dist + 0.12)
        );
        this.jsRimLight.intensity = 3.2;
      }
      this.flashlight.visible = false;
      this.flashFill.visible = false;
      this.flashlight.intensity = 0;
      this.flashFill.intensity = 0;
      this.jumpscareOverlay.style.backgroundColor = `rgba(0,0,0,${fade})`;

      if (t >= 1.60) {
        this.jumpscareOverlay.classList.add('hidden');
        this.jumpscareOverlay.style.backgroundColor = '';
        this.dangerOverlay.style.opacity = '0';
        this.jsFaceLight.intensity = 0;
        if (this.jsRimLight) this.jsRimLight.intensity = 0;
        if (this.jsDemoMode) { this.audio.stopAmbient(); this.returnToMenu(); }
        else this._showEndScreen(false);
        return;
      }
    }
    this._renderFrame(t >= 0 ? 1.0 : 0.35);
  }

  _triggerVictory() {
    this.state = 'END';
    this.audio.stopAmbient();
    this.audio.playVictory();
    this.controls.setEnabled(false);
    this.controls.exitDesktopLock();
    this.hudEl.classList.add('hidden');

    const key = `ward09_best_${this.difficulty}`;
    try {
      const prev = parseFloat(localStorage.getItem(key) || '0');
      if (!prev || this.elapsedTime < prev) {
        localStorage.setItem(key, String(this.elapsedTime));
      }
    } catch (_) {}

    this._showEndScreen(true);
  }

  _showEndScreen(won) {
    this.state = 'END';
    this._needsStaticRender = true;
    const tr = this.t();
    const badge = document.getElementById('end-badge');
    badge.textContent = won ? tr.endWinBadge : tr.endLoseBadge;
    badge.classList.toggle('lose', !won);

    document.getElementById('end-title').textContent = won ? tr.endWinTitle : tr.endLoseTitle;
    document.getElementById('end-desc').textContent = won
      ? (this.isPeaceful() ? tr.endWinDescPeaceful : tr.endWinDesc)
      : tr.endLoseDesc;

    let rank = 'C';
    if (won) {
      if (this.elapsedTime < 150) rank = 'S';
      else if (this.elapsedTime < 240) rank = 'A';
      else if (this.elapsedTime < 360) rank = 'B';
    } else {
      rank = 'F';
    }

    const statsEl = document.getElementById('end-stats');
    statsEl.innerHTML = `
      <div class="stat-card"><div class="k">${tr.statTime}</div><div class="v">${this._formatTime(this.elapsedTime)}</div></div>
      <div class="stat-card"><div class="k">${tr.statCells}</div><div class="v">${this.partsCollected} / ${this.totalParts}</div></div>
      <div class="stat-card"><div class="k">${tr.statHides}</div><div class="v">${this.hidesCount}</div></div>
      <div class="stat-card"><div class="k">${tr.statRank}</div><div class="v">${rank}</div></div>
    `;

    this.jumpscareOverlay.classList.add('hidden');
    this.dangerOverlay.style.opacity = '0';
    this.threatArcWrap.style.opacity = '0';
    this.hudEl.classList.add('hidden');
    document.getElementById('end-screen').classList.remove('hidden');
  }

  _gateLabel() {
    const zh = this.lang === 'zh';
    const phase = gatePhase(this.partsCollected, this.totalParts, this.gateElapsed);
    if (phase === 'ready') return zh ? '啟動出口閘門' : 'Activate the exit gate';
    if (phase === 'opening') return zh ? '閘門開啟中……' : 'Gate opening…';
    if (phase === 'open') return this.t().promptExitOpen;
    return this.t().promptExitLocked(this.totalParts - this.partsCollected);
  }

  _updateObjectiveUI() {
    const tr = this.t();
    this.hudObj.textContent = this.exitUnlocked
      ? (this.lang === 'zh' ? '閘門已開啟｜穿過出口' : 'GATE OPEN — Get out')
      : this.partsCollected >= this.totalParts
        ? this._gateLabel()
        : tr.objCollect(this.partsCollected, this.totalParts);
    const dots = this.hudCells.querySelectorAll('.cell-dot');
    dots.forEach((d, idx) => d.classList.toggle('collected', idx < this.partsCollected));
  }

  _updateEmfUI(monsterDist, monsterState) {
    if (this.isNoHintsMode()) return;
    const tr = this.t();

    let key = '';
    let rowClass = '';
    let label = '';
    let level = 1;
    let barClass = 'on-low';

    if (this.isPeaceful()) {
      key = 'peaceful';
      rowClass = 'peaceful';
      label = tr.emfPeaceful;
      level = 1;
      barClass = 'on-peace';
    } else if (monsterState === 'STUNNED') {
      key = 'stunned';
      rowClass = 'warn';
      label = tr.emfStunned;
      level = 2;
      barClass = 'on-mid';
    } else {
      if (monsterState === 'CHASE' || monsterDist < 8) level = 5;
      else if (monsterDist < 13) level = 4;
      else if (monsterDist < 19) level = 3;
      else if (monsterDist < 26) level = 2;

      if (level >= 4) {
        rowClass = 'danger';
        label = monsterState === 'CHASE' ? tr.emfHunt : tr.emfNear;
        barClass = 'on-high';
      } else if (level >= 2) {
        rowClass = 'warn';
        label = tr.emfNear;
        barClass = 'on-mid';
      } else {
        label = tr.emfSafe;
      }
      key = `${rowClass}_${level}_${label}`;
    }

    if (this._hudCache.emfKey === key) return;
    this._hudCache.emfKey = key;

    this.emfRow.classList.remove('warn', 'danger', 'peaceful');
    if (rowClass) this.emfRow.classList.add(rowClass);
    this.emfLabel.textContent = label;
    for (let i = 0; i < this.emfBars.length; i++) {
      this.emfBars[i].className = i < level ? barClass : '';
    }
  }

  _formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  _findInteractTarget() {
    if (this.hiddenLocker) {
      return { type: 'locker_exit', ref: this.hiddenLocker, label: this.t().promptLockerOut };
    }

    this._tmpEuler.set(this.controls.pitch, this.controls.yaw, 0, 'YXZ');
    const forward = this._tmpForward.set(0, 0, -1).applyEuler(this._tmpEuler);
    const toObj = this._tmpVec;
    const doors = this.wardDoors || [];
    let best = null;
    let bestScore = Infinity;

    const consider = (obj, pos, maxDist, label) => {
      toObj.subVectors(pos, this.camera.position);
      const dist = toObj.length();
      if (dist > maxDist) return;
      if (!hasLineOfSight(this.playerPos.x, this.playerPos.z, pos.x, pos.z)) return;
      if (obj.type !== 'door' && doorBlocksSight(doors, this.playerPos.x, this.playerPos.z, pos.x, pos.z)) return;
      if (dist > 0.0001) toObj.multiplyScalar(1 / dist);
      const dot = forward.dot(toObj);
      if (dot < 0.72) return;
      const score = dist * (1.4 - dot);
      if (score < bestScore) {
        bestScore = score;
        best = { type: obj.type, ref: obj, label };
      }
    };

    const tr = this.t();
    for (const item of this.level.interactables) {
      if (item.collected) continue;
      let lbl = '';
      if (item.type === 'part') lbl = tr.promptPart(tr.partNames[item.partKey] || item.partKey);
      else if (item.type === 'battery') lbl = tr.promptBattery;
      else if (item.type === 'flare') lbl = tr.promptFlare;
      else if (item.type === 'syringe') lbl = tr.promptSyringe;
      else lbl = tr.promptNote;
      consider(item, item.position, 2.85, lbl);
    }

    for (const door of doors) {
      consider(door, door.position, 2.8, this.lang === 'zh' ? (door.target ? '關閉病房門' : '推開病房門') : (door.target ? 'Close ward door' : 'Open ward door'));
    }
    for (const lk of this.level.lockers) {
      consider(lk, lk.position, 2.75, tr.promptLockerIn);
    }

    if (!this.exitUnlocked) consider(
      { type: 'exit' },
      this.level.exit.position,
      3.3,
      this._gateLabel()
    );

    return best;
  }

  _onMonsterForceDoor(door) {
    if (this.audio.muted) return;
    const dx = door.position.x - this.playerPos.x;
    const dz = door.position.z - this.playerPos.z;
    const distance = Math.hypot(dx, dz);
    if (distance > 26) return;
    const yaw = this.controls.yaw;
    const pan = distance > 0.01 ? 0.9 * (dx * Math.cos(yaw) + dz * (-Math.sin(yaw))) / distance : 0;
    this.audio.playWardCue({
      pan,
      distance,
      occluded: !hasLineOfSight(this.playerPos.x, this.playerPos.z, door.position.x, door.position.z),
      kind: 'metal'
    });
  }

  _drawRadar(monsterDist, nowSec) {
    if (!this.radarVisible || this.isNoHintsMode()) return;
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const cellPx = w / GRID_W;
    const interference = this.monster ? Math.max(0, 1 - monsterDist / 13) : 0;
    const warn = interference > 0.2;
    const statusText = warn ? this.t().radarWarn : this.t().radarOk;
    if (this._hudCache.radarStatus !== statusText) {
      this._hudCache.radarStatus = statusText;
      this.radarStatus.textContent = statusText;
      this.radarStatus.classList.toggle('warn', warn);
    }

    for (let gz = 0; gz < GRID_H; gz++) {
      const rowOffset = gz * GRID_W;
      const rowStr = MAP_GRID[gz];
      for (let gx = 0; gx < GRID_W; gx++) {
        if (!this.explored[rowOffset + gx]) continue;
        ctx.fillStyle = rowStr[gx] === '#' ? 'rgba(148, 163, 184, 0.36)' : 'rgba(15, 23, 42, 0.86)';
        ctx.fillRect(gx * cellPx, gz * cellPx, cellPx + 0.4, cellPx + 0.4);
      }
    }

    for (const item of this.level.interactables) {
      if (item.collected || item.type !== 'part') continue;
      if (this.explored[item.gz * GRID_W + item.gx]) {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc((item.gx + 0.5) * cellPx, (item.gz + 0.5) * cellPx, 3.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.fillStyle = this.exitUnlocked ? '#22c55e' : '#ef4444';
    ctx.fillRect(EXIT_GATE_POS.gx * cellPx - 1, EXIT_GATE_POS.gz * cellPx, cellPx + 2, cellPx);

    if (this.monster && (monsterDist < 22 || this.monster.state === 'CHASE')) {
      const mx = (this.monster.position.x / CELL_SIZE) * cellPx;
      const mz = (this.monster.position.z / CELL_SIZE) * cellPx;
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 9);
      ctx.strokeStyle = `rgba(239, 68, 68, ${0.35 + pulse * 0.55})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx, mz, 3.8 + pulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ff2a2a';
      ctx.beginPath();
      ctx.arc(mx, mz, 3.0, 0, Math.PI * 2);
      ctx.fill();
    }

    const px = (this.playerPos.x / CELL_SIZE) * cellPx;
    const pz = (this.playerPos.z / CELL_SIZE) * cellPx;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(px, pz, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, pz);
    ctx.lineTo(px - Math.sin(this.controls.yaw) * 9, pz - Math.cos(this.controls.yaw) * 9);
    ctx.stroke();

    if (interference > 0.28) {
      const dots = Math.floor(interference * 100);
      ctx.fillStyle = `rgba(239, 68, 68, ${0.28 + interference * 0.35})`;
      for (let i = 0; i < dots; i++) ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  }

  playWardAmbience() {
    if (this.hiddenLocker || this.audio.muted) return;

    const { x, z } = this.playerPos;
    const yaw = this.controls.yaw;
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const nearby = [];

    for (const { light, flicker } of this.level.flickerLights) {
      const dx = light.position.x - x;
      const dz = light.position.z - z;
      const distance = Math.hypot(dx, dz);
      if (distance < 2.5 || distance > 19) continue;
      nearby.push({ dx, dz, distance, flicker });
    }

    if (!nearby.length) return;
    const { dx, dz, distance, flicker } = nearby[Math.floor(Math.random() * nearby.length)];
    const roll = Math.random();
    const kind = roll < 0.28 ? 'whisper' : roll < 0.56 ? 'drag' : (flicker ? 'metal' : 'vent');
    this.audio.playWardCue({
      pan: 0.9 * (dx * rightX + dz * rightZ) / distance,
      distance,
      occluded: !hasLineOfSight(x, z, x + dx, z + dz),
      kind
    });
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, (now - this._lastFrame) / 1000);
    this._lastFrame = now;
    const tSec = now * 0.001;

    if (this.state === 'JUMPSCARE') {
      this._lastRenderedState = 'JUMPSCARE';
      this._updateJumpscare(dt);
      return;
    }

    if (this.state !== 'PLAYING') {
      if (this.scene && this.camera && this.level && (this._needsStaticRender || this._lastRenderedState !== this.state)) {
        this._renderFrame();
        this._needsStaticRender = false;
        this._lastRenderedState = this.state;
      }
      return;
    }

    this._lastRenderedState = 'PLAYING';
    this.elapsedTime += dt;
    const timeText = this._formatTime(this.elapsedTime);
    if (this._hudCache.timer !== timeText) {
      this._hudCache.timer = timeText;
      this.hudTimer.textContent = timeText;
    }

    const noHints = this.isNoHintsMode();

    if (!this.introWarned && this.elapsedTime > 3.2 && this.monster) {
      this.introWarned = true;
      this.audio.playMonsterGrowl(0.48);
      this.showToast(this.t().toastMonsterIntro, 5.4);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.add('hidden');
    }

    if (this.adrenalineTimer > 0) this.adrenalineTimer = Math.max(0, this.adrenalineTimer - dt);
    if (this.blackoutTimer > 0) this.blackoutTimer = Math.max(0, this.blackoutTimer - dt);

    for (let i = this.activeFlares.length - 1; i >= 0; i--) {
      const fl = this.activeFlares[i];
      fl.life -= dt;
      fl.light.intensity = fl.life > 2 ? (13 + Math.sin(tSec * 28 + i) * 3.5) : Math.max(0, fl.life * 6);
      if (fl.life <= 0) {
        this.scene.remove(fl.mesh, fl.light);
        this.activeFlares.splice(i, 1);
      }
    }

    const peaceful = this.isPeaceful();
    const move = this.controls.getMoveVector();
    const startX = this.playerPos.x;
    const startZ = this.playerPos.z;
    const feet = worldToGrid(startX, startZ);
    const noisyFloor = isNoisyRoom(getRoomKey(feet.gx, feet.gz));
    let sprinting = this.controls.isSprinting() && move.moving && (this.stamina > 4 || this.adrenalineTimer > 0) && !this.hiddenLocker;
    if (sprinting && this.adrenalineTimer <= 0) {
      this.stamina = Math.max(0, this.stamina - (peaceful ? 5 : 22) * dt);
      if (this.stamina <= 1) sprinting = false;
    } else {
      this.stamina = Math.min(100, this.stamina + (peaceful ? 34 : (move.moving ? 12 : 22)) * dt);
    }

    const targetRoll = (!this.hiddenLocker && move.moving) ? -move.x * 0.028 : 0;
    this.strafeRoll += (targetRoll - this.strafeRoll) * Math.min(1, dt * 10);

    let movedDist = 0;
    if (!this.hiddenLocker) {
      const adrMult = this.adrenalineTimer > 0 ? 1.32 : 1.0;
      const baseSpeed = (this.controls.crouching ? 1.95 : (sprinting ? 5.3 : 3.3)) * adrMult;
      if (move.moving) {
        const sinY = Math.sin(this.controls.yaw);
        const cosY = Math.cos(this.controls.yaw);
        const vx = (-sinY * move.y + cosY * move.x) * baseSpeed * dt;
        const vz = (-cosY * move.y - sinY * move.x) * baseSpeed * dt;
        this.playerPos.x += vx;
        this.playerPos.z += vz;
        resolveWallCollision(this.playerPos, 0.44);
      }
      updateDoors(this.wardDoors || [], dt, this.playerPos, this.monster, (door) => this._onMonsterForceDoor(door));

      const gate = this.level.exit.door.position;
      if (Math.abs(this.playerPos.x - gate.x) < CELL_SIZE * 0.5) {
        if (!this.exitUnlocked) {
          this.playerPos.z = Math.min(this.playerPos.z, gate.z - 0.55);
        } else if (this.playerPos.z > gate.z + 0.9) {
          this._triggerVictory();
          return;
        }
      }

      movedDist = Math.hypot(this.playerPos.x - startX, this.playerPos.z - startZ);
      if (movedDist > 0.01) {
        this.bobTime += dt * (sprinting ? 13.5 : this.controls.crouching ? 5.5 : 8.5);
        this.stepTimer -= movedDist;
        if (this.stepTimer <= 0) {
          const crouch = this.controls.crouching;
          this.stepTimer = crouch ? 0.85 : sprinting ? 1.85 : 1.25;
          this.audio.playFootstep(sprinting, noisyFloor, crouch);
        }
      }

      const targetEye = this.controls.crouching ? 1.02 : 1.65;
      this.eyeHeight += (targetEye - this.eyeHeight) * Math.min(1, dt * 10);
      const bobOffset = movedDist > 0.01 ? Math.sin(this.bobTime) * (sprinting ? 0.078 : 0.04) : 0;
      this.camera.position.set(this.playerPos.x, this.eyeHeight + bobOffset, this.playerPos.z);
    } else {
      updateDoors(this.wardDoors || [], dt, null, this.monster, (door) => this._onMonsterForceDoor(door));
      const baseYaw = this.hiddenLocker.peekYaw;
      let diff = this.controls.yaw - baseYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      diff = Math.max(-0.92, Math.min(0.92, diff));
      this.controls.yaw = baseYaw + diff;
      this.controls.pitch = Math.max(-0.32, Math.min(0.32, this.controls.pitch));
      this.camera.position.copy(this.hiddenLocker.hidePos);
    }

    if (!peaceful && this.flashlightOn && !this.hiddenLocker) {
      const drainRate = this.difficulty === 'abyss' ? 1.4 : this.difficulty === 'story' ? 0.6 : 0.9;
      this.battery = Math.max(0, this.battery - drainRate * dt);
      if (this.battery <= 18 && !this.lowBatWarned) {
        this.lowBatWarned = true;
        this.showToast(this.t().toastBatteryLow, 3.5);
      }
      if (this.battery <= 0) {
        this.flashlightOn = false;
        this.controls.setLightActive(false);
        this.audio.playClick();
      }
    }

    let mDist = Infinity;
    let mState = 'PATROL';
    if (this.monster) {
      const mRes = this.monster.update(dt, {
        position: this.playerPos,
        yaw: this.controls.yaw,
        flashlightOn: this.flashlightOn,
        crouching: this.controls.crouching,
        sprinting,
        moving: movedDist > 0.25 * dt,
        noisyFloor,
        hidden: Boolean(this.hiddenLocker)
      }, this.audio, this.activeFlares);

      mDist = mRes.distToPlayer;
      mState = mRes.state;
      if (mRes.caught) {
        this._triggerJumpscare(false);
        return;
      }
    }

    this._updateEmfUI(mDist, mState);

    const terror = this.monster ? Math.max(0, Math.min(1, 1 - (mDist - 2.2) / 16)) : 0;
    const dangerOpacity = (!noHints && mState === 'CHASE' ? terror * 0.45 : 0).toFixed(3);
    if (this._hudCache.dangerOpacity !== dangerOpacity) {
      this._hudCache.dangerOpacity = dangerOpacity;
      this.dangerOverlay.style.opacity = dangerOpacity;
    }
    const glitchOn = !noHints && (mState === 'CHASE' || this.blackoutTimer > 0);
    if (this._hudCache.glitchOn !== glitchOn) {
      this._hudCache.glitchOn = glitchOn;
      this.scanlineOverlay.classList.toggle('glitch', glitchOn);
    }

    if (!noHints && this.monster && mDist < 22) {
      const dx = this.monster.position.x - this.playerPos.x;
      const dz = this.monster.position.z - this.playerPos.z;
      const worldAngle = Math.atan2(-dx, -dz);
      const relAngle = this.controls.yaw - worldAngle;
      const deg = (relAngle * 180) / Math.PI;
      const arcAlpha = Math.max(0.18, Math.min(0.95, 1 - mDist / 22)).toFixed(2);
      if (this._hudCache.arcAlpha !== arcAlpha) {
        this._hudCache.arcAlpha = arcAlpha;
        this.threatArcWrap.style.opacity = arcAlpha;
      }
      this.threatArcWrap.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    } else if (this._hudCache.arcAlpha !== '0') {
      this._hudCache.arcAlpha = '0';
      this.threatArcWrap.style.opacity = '0';
    }

    const shakeAmp = terror > 0.35 ? (terror - 0.35) * 0.034 : 0;
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.controls.yaw + Math.sin(tSec * 4.7) * shakeAmp * 0.35;
    this.camera.rotation.x = this.controls.pitch + Math.sin(tSec * 6.1 + 0.8) * shakeAmp * 0.5;
    this.camera.rotation.z = this.strafeRoll + Math.sin(tSec * 3.2) * shakeAmp * 0.25;

    const lightActive = this.flashlightOn && !this.hiddenLocker;
    this.flashlight.visible = lightActive;
    this.flashFill.visible = lightActive;
    if (lightActive) {
      this.flashlight.position.copy(this.camera.position);
      this._tmpEuler.set(this.controls.pitch, this.controls.yaw, 0, 'YXZ');
      this._tmpVec.set(0, 0, -6).applyEuler(this._tmpEuler);
      this._tmpTarget.copy(this.camera.position).add(this._tmpVec);
      this.flashTarget.position.lerp(this._tmpTarget, Math.min(1, dt * 18));

      this._tmpFill.copy(this._tmpVec).multiplyScalar(0.1);
      this.flashFill.position.copy(this.camera.position).add(this._tmpFill);

      let flMult = 1.0;
      if (!peaceful && (this.battery < 20 || this.blackoutTimer > 0)) {
        const sag = Math.pow(Math.max(0, Math.sin(tSec * 2.7) * Math.sin(tSec * 1.1 + 0.4)), 2);
        flMult = 1 - (this.blackoutTimer > 0 ? 0.8 : 0.55) * sag;
      }
      if (!peaceful && terror > 0.45) {
        flMult *= 1 - 0.18 * terror * Math.pow(Math.max(0, Math.sin(tSec * 29.0) * Math.sin(tSec * 13.7)), 4);
      }
      this.flashlight.intensity = (peaceful ? 14 : 52) * flMult;
      this.flashFill.intensity = (peaceful ? 1.2 : 3.2) * flMult;
    }

    if (this.handFlashlight) {
      this.handFlashlight.visible = !this.hiddenLocker;
      const swayX = move.moving ? Math.cos(this.bobTime * 0.5) * 0.013 : Math.sin(tSec * 1.35) * 0.0025;
      const swayY = move.moving ? Math.abs(Math.sin(this.bobTime)) * 0.015 : Math.cos(tSec * 1.15) * 0.0025;
      this.handFlashlight.position.set(0.22 + swayX, -0.24 - swayY, -0.36);
      this.handFlashlight.userData.lens.visible = lightActive;
      this.handFlashlight.userData.beamCone.visible = lightActive && !peaceful;
    }

    if (terror > 0.12) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.audio.playHeartbeat(terror);
        if (terror > 0.6 && navigator.vibrate) navigator.vibrate(25);
        this.heartbeatTimer = Math.max(0.36, 1.15 - terror * 0.78);
      }
    }

    if (!peaceful && (terror > 0.45 || this.stamina < 25)) {
      this.breathTimer -= dt;
      if (this.breathTimer <= 0) {
        this.audio.playPlayerBreath(Math.max(terror, 1 - this.stamina / 100));
        this.breathTimer = 1.65;
      }
    }

    if (!noHints && this.monster && mDist < 19) {
      this.sonarPingTimer -= dt;
      if (this.sonarPingTimer <= 0) {
        const inten = Math.max(0.15, 1 - mDist / 19);
        this.audio.playMotionPing(inten);
        this.sonarPingTimer = Math.max(0.45, 1.65 - inten * 1.15);
      }
    }

    if (!peaceful) {
      this.creakTimer -= dt;
      if (this.creakTimer <= 0) {
        this.creakTimer = 12 + Math.random() * 14;
        this.playWardAmbience();
      }
    }

    if (this.gateElapsed !== null && !this.exitUnlocked) {
      this.gateElapsed = Math.min(GATE_OPEN_TIME, this.gateElapsed + dt);
      const gate = this.level.exit;
      gate.door.position.y = 1.4 + 2.85 * gateTravel(this.gateElapsed);
      if (this.gateElapsed >= GATE_OPEN_TIME) {
        this.exitUnlocked = true;
        gate.beaconMat.color.setHex(0x22c55e);
        gate.exitLight.color.setHex(0x22c55e);
        gate.exitLight.intensity = 5;
        this.audio.playExitUnlocked();
        this._updateObjectiveUI();
      }
    }

    if (!peaceful) {
      const alarm = this.gateElapsed !== null;
      const dark = this.blackoutTimer > 0;
      const pulse = alarm ? 0.78 + 0.22 * Math.sin(tSec * 2.1) : 1;
      for (const fl of this.level.flickerLights) {
        const color = alarm ? 0xef4444 : fl.origColor;
        const sag = fl.flicker
          ? 1 - 0.52 * Math.pow(Math.max(0, Math.sin(tSec * 1.3 + fl.phase) * Math.sin(tSec * 0.47 + fl.phase)), 3)
          : 1;
        fl.light.color.setHex(color);
        fl.light.intensity = dark ? 0.05 : (alarm ? 3.2 : fl.baseIntensity) * pulse * sag;
        fl.tube.material.color.setHex(dark ? 0x111317 : color);
        if (!dark) fl.tube.material.color.multiplyScalar(sag * pulse);
      }
    }

    if (this.level.dustPoints) {
      this.level.dustPoints.position.y = Math.sin(tSec * 0.45) * 0.09;
    }

    for (const item of this.level.interactables) {
      if (item.collected) continue;
      if (item.type === 'part') {
        item.mesh.rotation.y += dt * 1.5;
        item.mesh.position.y = 1.15 + Math.sin(tSec * 3 + item.gx) * 0.08;
      } else if (item.type === 'battery' || item.type === 'syringe' || item.type === 'flare') {
        item.mesh.rotation.y += dt * 1.1;
      }
    }

    const pg = worldToGrid(this.playerPos.x, this.playerPos.z);
    if (pg.gx !== this._lastGridX || pg.gz !== this._lastGridZ) {
      this._lastGridX = pg.gx;
      this._lastGridZ = pg.gz;
      for (let dz = -2; dz <= 2; dz++) {
        for (let dx = -2; dx <= 2; dx++) {
          const nx = pg.gx + dx;
          const nz = pg.gz + dz;
          if (nx >= 0 && nz >= 0 && nx < GRID_W && nz < GRID_H) {
            this.explored[nz * GRID_W + nx] = 1;
          }
        }
      }
    }

    const tr = this.t();
    const roomKey = getRoomKey(pg.gx, pg.gz);
    const roomLabel = tr.rooms[roomKey] || tr.rooms.corridor;
    if (this._hudCache.roomLabel !== roomLabel) {
      this._hudCache.roomLabel = roomLabel;
      this.hudRoom.textContent = roomLabel;
    }
    if (!this.visitedRooms.has(roomKey)) {
      this.visitedRooms.add(roomKey);
      if (!noHints && tr.roomIntros[roomKey] && this.toastTimer <= 0.4) {
        this.showToast(tr.roomIntros[roomKey], 4.6);
      }
    }

    const batPct = Math.round(this.battery);
    const staPct = Math.round(this.stamina);
    const batLow = !peaceful && batPct < 22;
    const staBoost = this.adrenalineTimer > 0;
    const batLabel = peaceful ? '∞' : `${batPct}%`;

    if (this._hudCache.batPct !== batPct || this._hudCache.batLabel !== batLabel) {
      this._hudCache.batPct = batPct;
      this._hudCache.batLabel = batLabel;
      this.barBattery.style.width = `${batPct}%`;
      this.valBattery.textContent = batLabel;
    }
    if (this._hudCache.batLow !== batLow) {
      this._hudCache.batLow = batLow;
      this.barBattery.classList.toggle('low', batLow);
    }
    if (this._hudCache.staPct !== staPct) {
      this._hudCache.staPct = staPct;
      this.barStamina.style.width = `${staPct}%`;
      this.valStamina.textContent = `${staPct}%`;
    }
    if (this._hudCache.staBoost !== staBoost) {
      this._hudCache.staBoost = staBoost;
      this.barStamina.classList.toggle('boost', staBoost);
    }

    let stance = '';
    if (this.hiddenLocker) stance = tr.stanceHidden;
    else if (staBoost) stance = tr.stanceAdrenaline;
    else if (peaceful) stance = tr.stancePeaceful;
    else if (this.controls.crouching) stance = tr.stanceCrouch;
    else if (sprinting) stance = tr.stanceSprint;
    else if (!this.flashlightOn) stance = tr.stanceLightOff;
    if (this._hudCache.stance !== stance) {
      this._hudCache.stance = stance;
      this.hudStance.textContent = stance;
    }

    this.currentTarget = this._findInteractTarget();
    const hasTarget = Boolean(this.currentTarget);
    const promptLabel = hasTarget ? this.currentTarget.label : '';
    if (this._hudCache.hasTarget !== hasTarget) {
      this._hudCache.hasTarget = hasTarget;
      this.crosshair.classList.toggle('active', hasTarget);
      this.controls.setInteractHighlight(hasTarget);
      this.interactPrompt.classList.toggle('hidden', !hasTarget);
    }
    if (hasTarget && this._hudCache.promptLabel !== promptLabel) {
      this._hudCache.promptLabel = promptLabel;
      this.promptText.textContent = promptLabel;
    }

    if (now - this._lastRadarDraw >= 66) {
      this._lastRadarDraw = now;
      this._drawRadar(mDist, tSec);
    }
    this._renderFrame(terror);
  }
}
