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

    // Player runtime state
    this.playerPos = new THREE.Vector3();
    this.eyeHeight = 1.65;
    this.bobTime = 0;
    this.stepTimer = 0;
    this.stamina = 100;
    this.battery = 100;
    this.flashlightOn = true;
    this.cellsCollected = 0;
    this.totalCells = 4;
    this.exitUnlocked = false;
    this.hiddenLocker = null;
    this.hidesCount = 0;
    this.elapsedTime = 0;

    // Effects & timers
    this.heartbeatTimer = 0;
    this.sonarPingTimer = 0;
    this.creakTimer = 14;
    this.introWarned = false;
    this.toastTimer = 0;
    this.jumpscareTimer = 0;
    this.lowBatWarned = false;
    this.radarVisible = true;
    this.explored = new Uint8Array(GRID_W * GRID_H);
    this.currentTarget = null;

    // UI Elements
    this.hudEl = document.getElementById('hud');
    this.hudRoom = document.getElementById('hud-room');
    this.hudObj = document.getElementById('hud-objective');
    this.hudCells = document.getElementById('hud-cells');
    this.hudTimer = document.getElementById('hud-timer');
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

    // Allow direct tap on center interact prompt and locker hint pill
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
      onInteract: () => this.handleInteract(),
      onToggleMap: () => this.toggleRadar(),
      onEscape: () => this.handleEscape(),
      onPointerUnlock: () => {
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

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050608);
    this.scene.fog = new THREE.FogExp2(0x050608, 0.048);

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 56);
    this.textures = createProceduralTextures();

    this.applyQuality(this.quality);
    this._handleResize();

    window.addEventListener('resize', () => this._handleResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this._handleResize(), 120));
  }

  _buildHandFlashlight() {
    const group = new THREE.Group();
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.4, metalness: 0.8 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.3, metalness: 0.85 });
    const lensMat = new THREE.MeshBasicMaterial({ color: 0xfff7db });

    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.021, 0.22, 12), metalMat);
    body.rotation.x = Math.PI / 2;
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.025, 0.06, 12), rimMat);
    head.rotation.x = Math.PI / 2;
    head.position.z = -0.13;
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.032, 12), lensMat);
    lens.position.z = -0.161;
    lens.rotation.y = Math.PI;

    // Soft translucent volumetric beam cone
    const coneGeo = new THREE.ConeGeometry(0.95, 4.2, 16, 1, true);
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xfff4d6,
      transparent: true,
      opacity: 0.042,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const beamCone = new THREE.Mesh(coneGeo, coneMat);
    beamCone.rotation.x = Math.PI / 2;
    beamCone.position.z = -2.28;

    group.add(body, head, lens, beamCone);
    group.position.set(0.24, -0.22, -0.34);
    group.userData = { lens, beamCone };
    return group;
  }

  applyQuality(q) {
    this.quality = q;
    const maxDpr = q === 'high' ? 2.0 : q === 'medium' ? 1.5 : 1.0;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    this._handleResize();
  }

  _handleResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    const aspect = w / Math.max(1, h);
    this.camera.aspect = aspect;
    this.camera.fov = aspect < 0.85 ? 82 : 72;
    this.camera.updateProjectionMatrix();
  }

  startGame(difficulty) {
    this.difficulty = difficulty || this.difficulty;
    const peaceful = this.isPeaceful();
    document.body.classList.toggle('peaceful-mode', peaceful);
    this.audio.startAmbient(peaceful);

    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]);
    }
    this.camera.clear();

    // Lighting & Fog configuration
    if (peaceful) {
      this.scene.background = new THREE.Color(0x1b2228);
      this.scene.fog = new THREE.FogExp2(0x1b2228, 0.011);
      this.renderer.toneMappingExposure = 1.38;
      this.ambientLight = new THREE.AmbientLight(0xdbeafe, 2.05);
      const hemi = new THREE.HemisphereLight(0xf8fafc, 0x475569, 1.35);
      this.scene.add(this.ambientLight, hemi);
    } else {
      this.scene.background = new THREE.Color(0x050608);
      this.scene.fog = new THREE.FogExp2(0x050608, 0.048);
      this.renderer.toneMappingExposure = 1.24;
      this.ambientLight = new THREE.AmbientLight(0x283342, 0.68);
      this.scene.add(this.ambientLight);
    }

    // Build level
    this.level = buildWardLevel(this.scene, this.textures, this.quality, peaceful);

    // High-power tactical flashlight (bright beam + long range + close-range fill light)
    this.flashlight = new THREE.SpotLight(0xfff6e5, 32, 46, Math.PI / 3.3, 0.58, 1.05);
    this.flashFill = new THREE.PointLight(0xffefd6, 2.8, 12.5, 1.3);
    this.flashTarget = new THREE.Object3D();
    this.scene.add(this.flashlight, this.flashFill, this.flashTarget);
    this.flashlight.target = this.flashTarget;

    // Handheld 3D flashlight viewmodel
    this.handFlashlight = this._buildHandFlashlight();
    this.camera.add(this.handFlashlight);
    this.scene.add(this.camera);

    // Reset player state
    const spawn = gridToWorld(PLAYER_SPAWN.gx, PLAYER_SPAWN.gz);
    this.playerPos.set(spawn.x, 0, spawn.z);
    this.eyeHeight = 1.65;
    this.controls.yaw = 0;
    this.controls.pitch = 0;
    this.controls.setCrouch(false);
    this.stamina = 100;
    this.battery = 100;
    this.flashlightOn = true;
    this.controls.setLightActive(true);
    this.cellsCollected = 0;
    this.exitUnlocked = false;
    this.hiddenLocker = null;
    this.hidesCount = 0;
    this.elapsedTime = 0;
    this.lowBatWarned = false;
    this.introWarned = peaceful;
    this.explored.fill(0);

    // Monster (none in peaceful mode)
    this.monster = peaceful ? null : new TheHollow(this.scene, this.difficulty);

    // UI setup
    this.state = 'PLAYING';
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
    this._updateEmfUI(Infinity, 'PATROL');
    this.showToast(peaceful ? this.t().toastStartPeaceful : this.t().toastStart, 4.2);
  }

  pauseGame() {
    if (this.state !== 'PLAYING') return;
    this.state = 'PAUSED';
    this.controls.setEnabled(false);
    this.controls.exitDesktopLock();
    document.getElementById('pause-screen').classList.remove('hidden');
  }

  resumeGame() {
    if (this.state !== 'PAUSED') return;
    this.state = 'PLAYING';
    document.getElementById('pause-screen').classList.add('hidden');
    this.controls.setEnabled(true);
    this.controls.requestDesktopLock();
  }

  returnToMenu() {
    this.state = 'MENU';
    this.audio.stopAmbient();
    this.controls.setEnabled(false);
    this.controls.exitDesktopLock();
    document.body.classList.remove('peaceful-mode');
    this.hudEl.classList.add('hidden');
    this.lockerOverlay.classList.add('hidden');
    this.jumpscareOverlay.classList.add('hidden');
    this.dangerOverlay.style.opacity = '0';
    this.threatArcWrap.style.opacity = '0';
    document.getElementById('pause-screen').classList.add('hidden');
    document.getElementById('end-screen').classList.add('hidden');
    document.getElementById('note-screen').classList.add('hidden');
    document.getElementById('menu-screen').classList.remove('hidden');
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

  toggleRadar() {
    this.radarVisible = !this.radarVisible;
    this.radarWrap.classList.toggle('hidden', !this.radarVisible);
  }

  showToast(msg, duration = 3.6) {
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
      this.playerPos.copy(this.hiddenLocker.exitPos);
      this.controls.yaw = this.hiddenLocker.peekYaw;
      this.hiddenLocker = null;
      this.lockerOverlay.classList.add('hidden');
      this.audio.playLocker(false);
      return;
    }

    const tgt = this.currentTarget;
    if (!tgt) return;

    if (tgt.type === 'cell') {
      tgt.collected = true;
      tgt.mesh.visible = false;
      if (tgt.light) tgt.light.visible = false;
      this.cellsCollected++;
      if (this.monster) {
        this.monster.setEscalation(this.cellsCollected);
        this.monster.alertToPosition(this.playerPos);
      }
      this.audio.playPickup(true);
      this._updateObjectiveUI();

      if (this.cellsCollected >= this.totalCells) {
        this.exitUnlocked = true;
        this.level.exit.beaconMat.color.setHex(0x22c55e);
        this.level.exit.exitLight.color.setHex(0x22c55e);
        this.level.exit.exitLight.intensity = 5.5;
        this.audio.playExitUnlocked();
      }
      const msg = this.isPeaceful()
        ? this.t().toastCellPeaceful(this.cellsCollected, this.totalCells)
        : this.t().toastCell(this.cellsCollected, this.totalCells);
      this.showToast(msg, 4.6);
    } else if (tgt.type === 'battery') {
      tgt.collected = true;
      tgt.mesh.visible = false;
      this.battery = Math.min(100, this.battery + 45);
      this.lowBatWarned = false;
      this.audio.playPickup(false);
      this.showToast(this.t().toastBattery, 2.8);
    } else if (tgt.type === 'note') {
      this.openNote(tgt.noteIndex);
    } else if (tgt.type === 'locker') {
      let seenEntering = false;
      if (this.monster) {
        const mDist = this.monster.position.distanceTo(this.playerPos);
        seenEntering = mDist < 14.0 && hasLineOfSight(
          this.monster.position.x, this.monster.position.z,
          this.playerPos.x, this.playerPos.z
        );
        this.monster.sawPlayerHide = seenEntering;
      }
      this.hiddenLocker = tgt;
      this.hidesCount++;
      this.flashlightOn = false;
      this.controls.setLightActive(false);
      this.controls.yaw = tgt.peekYaw;
      this.controls.pitch = 0;
      this.lockerOverlay.classList.remove('hidden');
      this.audio.playLocker(true);
      if (seenEntering) {
        this.showToast(this.t().toastLockerSaw, 3.2);
      }
    } else if (tgt.type === 'exit') {
      if (this.exitUnlocked) {
        this._triggerVictory();
      } else {
        this.audio.playClick();
        this.showToast(this.t().toastLocked(this.totalCells - this.cellsCollected), 2.8);
      }
    }
  }

  _triggerJumpscare() {
    this.state = 'JUMPSCARE';
    this.jumpscareTimer = 1.05;
    this.hiddenLocker = null;
    this.lockerOverlay.classList.add('hidden');
    this.threatArcWrap.style.opacity = '0';
    this.controls.setEnabled(false);
    this.controls.exitDesktopLock();
    this.jumpscareOverlay.classList.remove('hidden');
    this.audio.playJumpscare();
    if (navigator.vibrate) navigator.vibrate([220, 60, 260]);

    const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.controls.yaw);
    this.monster.mesh.position.set(
      this.camera.position.x + forward.x * 0.92,
      this.camera.position.y - 2.1,
      this.camera.position.z + forward.z * 0.92
    );
    this.monster.mesh.lookAt(this.camera.position.x, this.monster.mesh.position.y, this.camera.position.z);
    this.monster.auraLight.intensity = 8.0;
  }

  _triggerVictory() {
    this.state = 'END';
    this.audio.stopAmbient();
    this.audio.playVictory();
    this.controls.setEnabled(false);
    this.controls.exitDesktopLock();
    this.hudEl.classList.add('hidden');

    const key = `ward09_best_${this.difficulty}`;
    const prev = parseFloat(localStorage.getItem(key) || '0');
    if (!prev || this.elapsedTime < prev) {
      localStorage.setItem(key, String(this.elapsedTime));
    }

    this._showEndScreen(true);
  }

  _showEndScreen(won) {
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
      if (this.elapsedTime < 120) rank = 'S';
      else if (this.elapsedTime < 210) rank = 'A';
      else if (this.elapsedTime < 320) rank = 'B';
    } else {
      rank = 'F';
    }

    const statsEl = document.getElementById('end-stats');
    statsEl.innerHTML = `
      <div class="stat-card"><div class="k">${tr.statTime}</div><div class="v">${this._formatTime(this.elapsedTime)}</div></div>
      <div class="stat-card"><div class="k">${tr.statCells}</div><div class="v">${this.cellsCollected} / ${this.totalCells}</div></div>
      <div class="stat-card"><div class="k">${tr.statHides}</div><div class="v">${this.hidesCount}</div></div>
      <div class="stat-card"><div class="k">${tr.statRank}</div><div class="v">${rank}</div></div>
    `;

    this.jumpscareOverlay.classList.add('hidden');
    this.dangerOverlay.style.opacity = '0';
    this.threatArcWrap.style.opacity = '0';
    this.hudEl.classList.add('hidden');
    document.getElementById('end-screen').classList.remove('hidden');
  }

  _updateObjectiveUI() {
    const tr = this.t();
    this.hudObj.textContent = this.exitUnlocked
      ? tr.objEscape
      : tr.objCollect(this.cellsCollected, this.totalCells);
    const dots = this.hudCells.querySelectorAll('.cell-dot');
    dots.forEach((d, idx) => d.classList.toggle('collected', idx < this.cellsCollected));
  }

  _updateEmfUI(monsterDist, monsterState) {
    const tr = this.t();
    this.emfRow.classList.remove('warn', 'danger', 'peaceful');

    if (this.isPeaceful()) {
      this.emfRow.classList.add('peaceful');
      this.emfLabel.textContent = tr.emfPeaceful;
      this.emfBars.forEach((b, i) => {
        b.className = i === 0 ? 'on-peace' : '';
      });
      return;
    }

    let level = 1;
    if (monsterState === 'CHASE' || monsterDist < 8) level = 5;
    else if (monsterDist < 13) level = 4;
    else if (monsterDist < 19) level = 3;
    else if (monsterDist < 26) level = 2;

    if (level >= 4) {
      this.emfRow.classList.add('danger');
      this.emfLabel.textContent = monsterState === 'CHASE' ? tr.emfHunt : tr.emfNear;
    } else if (level >= 2) {
      this.emfRow.classList.add('warn');
      this.emfLabel.textContent = tr.emfNear;
    } else {
      this.emfLabel.textContent = tr.emfSafe;
    }

    this.emfBars.forEach((b, idx) => {
      if (idx < level) {
        b.className = level >= 4 ? 'on-high' : level >= 2 ? 'on-mid' : 'on-low';
      } else {
        b.className = '';
      }
    });
  }

  _formatTime(sec) {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  _findInteractTarget() {
    if (this.hiddenLocker) {
      return { type: 'locker_exit', label: this.t().promptLockerOut };
    }

    const forward = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(this.controls.pitch, this.controls.yaw, 0, 'YXZ'));
    let best = null;
    let bestScore = Infinity;

    const consider = (obj, pos, maxDist, label) => {
      const toObj = new THREE.Vector3().subVectors(pos, this.camera.position);
      const dist = toObj.length();
      if (dist > maxDist) return;
      toObj.normalize();
      const dot = forward.dot(toObj);
      if (dot < 0.72) return;
      const score = dist * (1.4 - dot);
      if (score < bestScore) {
        bestScore = score;
        best = { ...obj, label };
      }
    };

    const tr = this.t();
    for (const item of this.level.interactables) {
      if (item.collected) continue;
      const lbl = item.type === 'cell' ? tr.promptCell
        : item.type === 'battery' ? tr.promptBattery : tr.promptNote;
      consider(item, item.position, 2.8, lbl);
    }

    for (const lk of this.level.lockers) {
      consider(lk, lk.position, 2.7, tr.promptLockerIn);
    }

    consider(
      { type: 'exit' },
      this.level.exit.position,
      3.2,
      this.exitUnlocked ? tr.promptExitOpen : tr.promptExitLocked(this.totalCells - this.cellsCollected)
    );

    return best;
  }

  _drawRadar(monsterDist, nowSec) {
    if (!this.radarVisible) return;
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const cellPx = w / GRID_W;
    const interference = this.monster ? Math.max(0, 1 - monsterDist / 13) : 0;
    this.radarStatus.textContent = interference > 0.2 ? this.t().radarWarn : this.t().radarOk;
    this.radarStatus.classList.toggle('warn', interference > 0.2);

    for (let gz = 0; gz < GRID_H; gz++) {
      for (let gx = 0; gx < GRID_W; gx++) {
        const exp = this.explored[gz * GRID_W + gx];
        if (!exp) continue;
        if (MAP_GRID[gz][gx] === '#') {
          ctx.fillStyle = 'rgba(148, 163, 184, 0.35)';
        } else {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
        }
        ctx.fillRect(gx * cellPx, gz * cellPx, cellPx + 0.4, cellPx + 0.4);
      }
    }

    // Uncollected cells if explored
    for (const item of this.level.interactables) {
      if (item.collected || item.type !== 'cell') continue;
      if (this.explored[item.gz * GRID_W + item.gx]) {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc((item.gx + 0.5) * cellPx, (item.gz + 0.5) * cellPx, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Exit gate marker
    ctx.fillStyle = this.exitUnlocked ? '#22c55e' : '#ef4444';
    ctx.fillRect(EXIT_GATE_POS.gx * cellPx - 1, EXIT_GATE_POS.gz * cellPx, cellPx + 2, cellPx);

    // Monster pulsing motion-tracker blip when within 20m (or chasing)
    if (this.monster && (monsterDist < 20 || this.monster.state === 'CHASE')) {
      const mx = (this.monster.position.x / CELL_SIZE) * cellPx;
      const mz = (this.monster.position.z / CELL_SIZE) * cellPx;
      const pulse = 0.5 + 0.5 * Math.sin(nowSec * 9);
      ctx.strokeStyle = `rgba(239, 68, 68, ${0.35 + pulse * 0.55})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx, mz, 4 + pulse * 5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#ff2a2a';
      ctx.beginPath();
      ctx.arc(mx, mz, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Player dot & facing direction
    const px = (this.playerPos.x / CELL_SIZE) * cellPx;
    const pz = (this.playerPos.z / CELL_SIZE) * cellPx;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(px, pz, 3.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px, pz);
    ctx.lineTo(px - Math.sin(this.controls.yaw) * 10, pz - Math.cos(this.controls.yaw) * 10);
    ctx.stroke();

    // Static snow interference when monster is very close
    if (interference > 0.28) {
      const dots = Math.floor(interference * 110);
      ctx.fillStyle = `rgba(239, 68, 68, ${0.28 + interference * 0.35})`;
      for (let i = 0; i < dots; i++) {
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    }
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, (now - this._lastFrame) / 1000);
    this._lastFrame = now;
    const tSec = now * 0.001;

    if (this.state === 'JUMPSCARE') {
      this.jumpscareTimer -= dt;
      this.camera.rotation.z = (Math.random() - 0.5) * 0.28;
      this.renderer.render(this.scene, this.camera);
      if (this.jumpscareTimer <= 0) {
        this.camera.rotation.z = 0;
        this.audio.stopAmbient();
        this._showEndScreen(false);
      }
      return;
    }

    if (this.state !== 'PLAYING') {
      if (this.scene && this.camera && this.level) {
        this.renderer.render(this.scene, this.camera);
      }
      return;
    }

    this.elapsedTime += dt;
    this.hudTimer.textContent = this._formatTime(this.elapsedTime);

    // Opening monster presence cue at 3.2s so players immediately know a stalker is hunting
    if (!this.introWarned && this.elapsedTime > 3.2 && this.monster) {
      this.introWarned = true;
      this.audio.playMonsterGrowl(0.45);
      this.showToast(this.t().toastMonsterIntro, 5.2);
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.add('hidden');
    }

    // Player movement
    const peaceful = this.isPeaceful();
    const move = this.controls.getMoveVector();
    let sprinting = this.controls.isSprinting() && move.moving && this.stamina > 4 && !this.hiddenLocker;
    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - (peaceful ? 6 : 22) * dt);
      if (this.stamina <= 1) sprinting = false;
    } else {
      this.stamina = Math.min(100, this.stamina + (peaceful ? 34 : (move.moving ? 12 : 22)) * dt);
    }

    if (!this.hiddenLocker) {
      const baseSpeed = this.controls.crouching ? 1.9 : (sprinting ? 5.25 : 3.25);
      if (move.moving) {
        const sinY = Math.sin(this.controls.yaw);
        const cosY = Math.cos(this.controls.yaw);
        const vx = (-sinY * move.y + cosY * move.x) * baseSpeed * dt;
        const vz = (-cosY * move.y - sinY * move.x) * baseSpeed * dt;
        this.playerPos.x += vx;
        this.playerPos.z += vz;
        resolveWallCollision(this.playerPos, 0.44);

        this.bobTime += dt * (sprinting ? 13 : this.controls.crouching ? 5.5 : 8.5);
        this.stepTimer -= dt * (sprinting ? 1.55 : 1.0);
        if (!this.controls.crouching && this.stepTimer <= 0) {
          this.stepTimer = 0.48;
          this.audio.playFootstep(sprinting);
        }
      }

      const targetEye = this.controls.crouching ? 1.02 : 1.65;
      this.eyeHeight += (targetEye - this.eyeHeight) * Math.min(1, dt * 10);
      const bobOffset = move.moving ? Math.sin(this.bobTime) * (sprinting ? 0.075 : 0.04) : 0;
      this.camera.position.set(this.playerPos.x, this.eyeHeight + bobOffset, this.playerPos.z);
    } else {
      const baseYaw = this.hiddenLocker.peekYaw;
      let diff = this.controls.yaw - baseYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      diff = Math.max(-0.55, Math.min(0.55, diff));
      this.controls.yaw = baseYaw + diff;
      this.controls.pitch = Math.max(-0.28, Math.min(0.28, this.controls.pitch));
      this.camera.position.copy(this.hiddenLocker.hidePos);
    }

    // Battery drain (infinite in peaceful mode)
    if (!peaceful && this.flashlightOn && !this.hiddenLocker) {
      const drainRate = this.difficulty === 'abyss' ? 1.45 : this.difficulty === 'story' ? 0.65 : 0.95;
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

    // Update Monster AI
    let mDist = Infinity;
    let mState = 'PATROL';
    if (this.monster) {
      const mRes = this.monster.update(dt, {
        position: this.playerPos,
        flashlightOn: this.flashlightOn,
        crouching: this.controls.crouching,
        sprinting,
        moving: move.moving,
        hidden: Boolean(this.hiddenLocker)
      }, this.audio);

      mDist = mRes.distToPlayer;
      mState = mRes.state;
      if (mRes.caught) {
        this._triggerJumpscare();
        return;
      }
    }

    // Proximity terror effects + 360 Directional Threat Arc + EMF HUD
    this._updateEmfUI(mDist, mState);

    const terror = this.monster ? Math.max(0, Math.min(1, 1 - (mDist - 2.2) / 16)) : 0;
    this.dangerOverlay.style.opacity = String((terror * 0.82).toFixed(3));
    this.scanlineOverlay.classList.toggle('glitch', terror > 0.5 || mState === 'CHASE');

    if (this.monster && mDist < 20) {
      // Angle from player forward to monster in screen space
      const dx = this.monster.position.x - this.playerPos.x;
      const dz = this.monster.position.z - this.playerPos.z;
      const worldAngle = Math.atan2(-dx, -dz); // 0 when monster is directly North (-Z)
      const relAngle = this.controls.yaw - worldAngle; // 0 = straight ahead
      const deg = (relAngle * 180) / Math.PI;
      const arcAlpha = Math.max(0.18, Math.min(0.95, 1 - mDist / 20));
      this.threatArcWrap.style.opacity = String(arcAlpha.toFixed(2));
      this.threatArcWrap.style.transform = `rotate(${deg.toFixed(1)}deg)`;
    } else {
      this.threatArcWrap.style.opacity = '0';
    }

    const shakeAmp = terror > 0.35 ? (terror - 0.35) * 0.032 : 0;
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.controls.yaw + (Math.random() - 0.5) * shakeAmp;
    this.camera.rotation.x = this.controls.pitch + (Math.random() - 0.5) * shakeAmp;
    this.camera.rotation.z = (Math.random() - 0.5) * shakeAmp * 0.6;

    // Supercharged Flashlight + Fill Light + 3D Viewmodel Sway
    const lightActive = this.flashlightOn && !this.hiddenLocker;
    this.flashlight.position.copy(this.camera.position);
    const lookDir = new THREE.Vector3(0, 0, -6).applyEuler(new THREE.Euler(this.controls.pitch, this.controls.yaw, 0, 'YXZ'));
    const desiredTarget = this.camera.position.clone().add(lookDir);
    this.flashTarget.position.lerp(desiredTarget, Math.min(1, dt * 18));

    // Close-range fill light slightly ahead of camera so walls/floor nearby are clearly illuminated
    const fillOffset = lookDir.clone().normalize().multiplyScalar(0.6);
    this.flashFill.position.copy(this.camera.position).add(fillOffset);

    let flMult = lightActive ? 1.0 : 0;
    if (flMult > 0 && !peaceful && this.battery < 20) {
      if (Math.sin(now * 0.045) > 0.68) flMult = 0.25;
    }
    this.flashlight.intensity = (peaceful ? 14 : 32) * flMult;
    this.flashFill.intensity = (peaceful ? 1.2 : 2.8) * flMult;

    if (this.handFlashlight) {
      this.handFlashlight.visible = !this.hiddenLocker;
      const swayX = move.moving ? Math.cos(this.bobTime * 0.5) * 0.014 : Math.sin(tSec * 1.4) * 0.003;
      const swayY = move.moving ? Math.abs(Math.sin(this.bobTime)) * 0.016 : Math.cos(tSec * 1.2) * 0.003;
      this.handFlashlight.position.set(0.24 + swayX, -0.22 - swayY, -0.34);
      this.handFlashlight.userData.lens.visible = lightActive;
      this.handFlashlight.userData.beamCone.visible = lightActive && !peaceful;
    }

    // Heartbeat & Radar Motion Ping
    if (terror > 0.12) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.audio.playHeartbeat(terror);
        if (terror > 0.62 && navigator.vibrate) navigator.vibrate(25);
        this.heartbeatTimer = Math.max(0.36, 1.15 - terror * 0.78);
      }
    }

    if (this.monster && mDist < 17) {
      this.sonarPingTimer -= dt;
      if (this.sonarPingTimer <= 0) {
        const inten = Math.max(0.15, 1 - mDist / 17);
        this.audio.playMotionPing(inten);
        this.sonarPingTimer = Math.max(0.45, 1.65 - inten * 1.15);
      }
    }

    if (!peaceful) {
      this.creakTimer -= dt;
      if (this.creakTimer <= 0) {
        this.creakTimer = 14 + Math.random() * 18;
        this.audio.playDistantCreak();
      }
    }

    // Animate ceiling lights & collectibles
    for (const fl of this.level.flickerLights) {
      if (fl.flicker) {
        const n = Math.sin(tSec * 14 + fl.phase) * Math.sin(tSec * 3.7 + fl.phase);
        const on = n > -0.45 ? 1 : 0.15;
        fl.light.intensity = fl.baseIntensity * on;
        fl.tube.material.color.setHex(on > 0.5 ? 0xb7d4dc : 0x242c30);
      }
    }
    for (const item of this.level.interactables) {
      if (item.collected) continue;
      if (item.type === 'cell') {
        item.mesh.rotation.y += dt * 1.4;
        item.mesh.position.y = 1.12 + Math.sin(tSec * 3 + item.gx) * 0.08;
      } else if (item.type === 'battery') {
        item.mesh.rotation.y += dt * 1.1;
      }
    }

    // Mark explored fog-of-war cells
    const pg = worldToGrid(this.playerPos.x, this.playerPos.z);
    for (let dz = -2; dz <= 2; dz++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nx = pg.gx + dx;
        const nz = pg.gz + dz;
        if (nx >= 0 && nz >= 0 && nx < GRID_W && nz < GRID_H) {
          this.explored[nz * GRID_W + nx] = 1;
        }
      }
    }

    // Update Room Name & Vitals HUD
    const tr = this.t();
    const roomKey = getRoomKey(pg.gx, pg.gz);
    this.hudRoom.textContent = tr.rooms[roomKey] || tr.rooms.corridor;

    const batPct = Math.round(this.battery);
    const staPct = Math.round(this.stamina);
    this.barBattery.style.width = `${batPct}%`;
    this.barBattery.classList.toggle('low', !peaceful && batPct < 22);
    this.valBattery.textContent = peaceful ? '∞' : `${batPct}%`;
    this.barStamina.style.width = `${staPct}%`;
    this.valStamina.textContent = `${staPct}%`;

    if (this.hiddenLocker) this.hudStance.textContent = tr.stanceHidden;
    else if (peaceful) this.hudStance.textContent = tr.stancePeaceful;
    else if (this.controls.crouching) this.hudStance.textContent = tr.stanceCrouch;
    else if (sprinting) this.hudStance.textContent = tr.stanceSprint;
    else if (!this.flashlightOn) this.hudStance.textContent = tr.stanceLightOff;
    else this.hudStance.textContent = '';

    // Interactable prompt
    this.currentTarget = this._findInteractTarget();
    const hasTarget = Boolean(this.currentTarget);
    this.crosshair.classList.toggle('active', hasTarget);
    this.controls.setInteractHighlight(hasTarget);
    if (hasTarget) {
      this.promptText.textContent = this.currentTarget.label;
      this.interactPrompt.classList.remove('hidden');
    } else {
      this.interactPrompt.classList.add('hidden');
    }

    this._drawRadar(mDist, tSec);
    this.renderer.render(this.scene, this.camera);
  }
}
