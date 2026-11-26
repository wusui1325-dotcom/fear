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
    this.state = 'MENU'; // MENU | PLAYING | PAUSED | NOTE | JUMPSCARE | END

    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.textures = null;
    this.level = null;
    this.monster = null;
    this.flashlight = null;
    this.flashTarget = null;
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
    this.creakTimer = 14;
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

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x040507);
    this.scene.fog = new THREE.FogExp2(0x040507, 0.088);

    this.camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.08, 42);
    this.textures = createProceduralTextures();

    this.applyQuality(this.quality);
    this._handleResize();

    window.addEventListener('resize', () => this._handleResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this._handleResize(), 120));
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
    // Widen vertical FOV slightly in portrait mode so players never feel tunnel-visioned
    this.camera.fov = aspect < 0.85 ? 82 : 72;
    this.camera.updateProjectionMatrix();
  }

  startGame(difficulty) {
    this.difficulty = difficulty || this.difficulty;
    this.audio.startAmbient();

    // Clear old scene contents
    while (this.scene.children.length > 0) {
      this.scene.remove(this.scene.children[0]);
    }

    // Subtle cold ambient light so player is never 100% blind even with flashlight off
    this.ambientLight = new THREE.AmbientLight(0x1f2833, 0.42);
    this.scene.add(this.ambientLight);

    // Build level
    this.level = buildWardLevel(this.scene, this.textures, this.quality);

    // Player flashlight (SpotLight attached via smooth lerp target)
    this.flashlight = new THREE.SpotLight(0xfff4dc, 6.2, 23, Math.PI / 4.4, 0.55, 1.4);
    this.flashTarget = new THREE.Object3D();
    this.scene.add(this.flashlight, this.flashTarget);
    this.flashlight.target = this.flashTarget;

    // Reset player state
    const spawn = gridToWorld(PLAYER_SPAWN.gx, PLAYER_SPAWN.gz);
    this.playerPos.set(spawn.x, 0, spawn.z);
    this.eyeHeight = 1.65;
    this.controls.yaw = 0; // facing North into ward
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
    this.explored.fill(0);

    // Monster
    this.monster = new TheHollow(this.scene, this.difficulty);

    // UI setup
    this.state = 'PLAYING';
    this.hudEl.classList.remove('hidden');
    this.lockerOverlay.classList.add('hidden');
    this.jumpscareOverlay.classList.add('hidden');
    this.dangerOverlay.style.opacity = '0';
    this.scanlineOverlay.classList.remove('glitch');
    document.getElementById('menu-screen').classList.add('hidden');
    document.getElementById('pause-screen').classList.add('hidden');
    document.getElementById('end-screen').classList.add('hidden');
    document.getElementById('note-screen').classList.add('hidden');

    this.controls.setEnabled(true);
    this.controls.requestDesktopLock();
    this._updateObjectiveUI();
    this.showToast(this.t().toastStart, 4.5);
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
    this.hudEl.classList.add('hidden');
    this.lockerOverlay.classList.add('hidden');
    this.jumpscareOverlay.classList.add('hidden');
    this.dangerOverlay.style.opacity = '0';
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

    // Exit locker if currently hiding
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
      this.monster.setEscalation(this.cellsCollected);
      this.monster.alertToPosition(this.playerPos);
      this.audio.playPickup(true);
      this._updateObjectiveUI();

      if (this.cellsCollected >= this.totalCells) {
        this.exitUnlocked = true;
        this.level.exit.beaconMat.color.setHex(0x22c55e);
        this.level.exit.exitLight.color.setHex(0x22c55e);
        this.level.exit.exitLight.intensity = 4.2;
        this.audio.playExitUnlocked();
      }
      this.showToast(this.t().toastCell(this.cellsCollected, this.totalCells), 4.6);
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
      // Check if monster has direct line of sight right now
      const mDist = this.monster.position.distanceTo(this.playerPos);
      const seenEntering = mDist < 13.5 && hasLineOfSight(
        this.monster.position.x, this.monster.position.z,
        this.playerPos.x, this.playerPos.z
      );
      this.monster.sawPlayerHide = seenEntering;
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
    this.controls.setEnabled(false);
    this.controls.exitDesktopLock();
    this.jumpscareOverlay.classList.remove('hidden');
    this.audio.playJumpscare();

    // Snap monster directly in front of camera for visceral scare
    const forward = new THREE.Vector3(0, 0, -1).applyAxisAngle(new THREE.Vector3(0, 1, 0), this.controls.yaw);
    this.monster.mesh.position.set(
      this.camera.position.x + forward.x * 0.92,
      this.camera.position.y - 2.1,
      this.camera.position.z + forward.z * 0.92
    );
    this.monster.mesh.lookAt(this.camera.position.x, this.monster.mesh.position.y, this.camera.position.z);
    this.monster.auraLight.intensity = 6.5;
  }

  _triggerVictory() {
    this.state = 'END';
    this.audio.stopAmbient();
    this.audio.playVictory();
    this.controls.setEnabled(false);
    this.controls.exitDesktopLock();
    this.hudEl.classList.add('hidden');

    // Save best time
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
    document.getElementById('end-desc').textContent = won ? tr.endWinDesc : tr.endLoseDesc;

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
      consider(item, item.position, 2.7, lbl);
    }

    for (const lk of this.level.lockers) {
      consider(lk, lk.position, 2.6, tr.promptLockerIn);
    }

    consider(
      { type: 'exit' },
      this.level.exit.position,
      3.1,
      this.exitUnlocked ? tr.promptExitOpen : tr.promptExitLocked(this.totalCells - this.cellsCollected)
    );

    return best;
  }

  _drawRadar(monsterDist) {
    if (!this.radarVisible) return;
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const cellPx = w / GRID_W;

    // Interference glitch when monster is close
    const interference = Math.max(0, 1 - monsterDist / 11);
    this.radarStatus.textContent = interference > 0.25 ? this.t().radarWarn : this.t().radarOk;
    this.radarStatus.classList.toggle('warn', interference > 0.25);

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

    // Show uncollected cells if explored nearby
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
    ctx.fillRect(
      EXIT_GATE_POS.gx * cellPx - 1,
      EXIT_GATE_POS.gz * cellPx,
      cellPx + 2,
      cellPx
    );

    // Player dot & facing direction
    const px = (this.playerPos.x / CELL_SIZE) * cellPx;
    const pz = (this.playerPos.z / CELL_SIZE) * cellPx;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(px, pz, 3.3, 0, Math.PI * 2);
    ctx.fill();

    // Facing cone
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(px, pz);
    ctx.lineTo(px - Math.sin(this.controls.yaw) * 10, pz - Math.cos(this.controls.yaw) * 10);
    ctx.stroke();

    // Static snow if monster is near
    if (interference > 0.15) {
      const dots = Math.floor(interference * 140);
      ctx.fillStyle = `rgba(239, 68, 68, ${0.35 + interference * 0.4})`;
      for (let i = 0; i < dots; i++) {
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    }
  }

  _loop(now) {
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, (now - this._lastFrame) / 1000);
    this._lastFrame = now;

    if (this.state === 'JUMPSCARE') {
      this.jumpscareTimer -= dt;
      // Intense camera shake during scare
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

    // Toast timer
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastEl.classList.add('hidden');
    }

    // Player movement
    const move = this.controls.getMoveVector();
    let sprinting = this.controls.isSprinting() && move.moving && this.stamina > 4 && !this.hiddenLocker;
    if (sprinting) {
      this.stamina = Math.max(0, this.stamina - 24 * dt);
      if (this.stamina <= 1) sprinting = false;
    } else {
      this.stamina = Math.min(100, this.stamina + (move.moving ? 11 : 20) * dt);
    }

    if (!this.hiddenLocker) {
      const baseSpeed = this.controls.crouching ? 1.85 : (sprinting ? 5.1 : 3.15);
      if (move.moving) {
        const sinY = Math.sin(this.controls.yaw);
        const cosY = Math.cos(this.controls.yaw);
        // Forward is (-sinY, -cosY), Right is (cosY, -sinY)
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
      // Inside locker: limit peek yaw
      const baseYaw = this.hiddenLocker.peekYaw;
      let diff = this.controls.yaw - baseYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      diff = Math.max(-0.55, Math.min(0.55, diff));
      this.controls.yaw = baseYaw + diff;
      this.controls.pitch = Math.max(-0.28, Math.min(0.28, this.controls.pitch));
      this.camera.position.copy(this.hiddenLocker.hidePos);
    }

    // Battery drain & flashlight update
    const drainRate = this.difficulty === 'abyss' ? 1.65 : this.difficulty === 'story' ? 0.75 : 1.15;
    if (this.flashlightOn && !this.hiddenLocker) {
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
    const mRes = this.monster.update(dt, {
      position: this.playerPos,
      flashlightOn: this.flashlightOn,
      crouching: this.controls.crouching,
      sprinting,
      moving: move.moving,
      hidden: Boolean(this.hiddenLocker)
    }, this.audio);

    if (mRes.caught) {
      this._triggerJumpscare();
      return;
    }

    // Proximity terror effects (heartbeat, red vignette, camera micro-shake, glitch)
    const terror = Math.max(0, Math.min(1, 1 - (mRes.distToPlayer - 2.2) / 14));
    this.dangerOverlay.style.opacity = String((terror * 0.82).toFixed(3));
    this.scanlineOverlay.classList.toggle('glitch', terror > 0.55 || mRes.state === 'CHASE');

    const shakeAmp = terror > 0.35 ? (terror - 0.35) * 0.032 : 0;
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.controls.yaw + (Math.random() - 0.5) * shakeAmp;
    this.camera.rotation.x = this.controls.pitch + (Math.random() - 0.5) * shakeAmp;
    this.camera.rotation.z = (Math.random() - 0.5) * shakeAmp * 0.6;

    // Flashlight follows camera with slight organic lag & low-battery flicker
    this.flashlight.position.copy(this.camera.position);
    const lookDir = new THREE.Vector3(0, 0, -5).applyEuler(new THREE.Euler(this.controls.pitch, this.controls.yaw, 0, 'YXZ'));
    const desiredTarget = this.camera.position.clone().add(lookDir);
    this.flashTarget.position.lerp(desiredTarget, Math.min(1, dt * 16));

    let flIntensity = this.flashlightOn && !this.hiddenLocker ? 6.2 : 0;
    if (flIntensity > 0 && this.battery < 20) {
      if (Math.sin(now * 0.045) > 0.68) flIntensity *= 0.25;
    }
    this.flashlight.intensity = flIntensity;

    // Heartbeat cadence
    if (terror > 0.12) {
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.audio.playHeartbeat(terror);
        this.heartbeatTimer = Math.max(0.36, 1.15 - terror * 0.78);
      }
    }

    // Occasional distant eerie pipe creak
    this.creakTimer -= dt;
    if (this.creakTimer <= 0) {
      this.creakTimer = 14 + Math.random() * 18;
      this.audio.playDistantCreak();
    }

    // Animate flickering ceiling tubes & floating cells
    const tSec = now * 0.001;
    for (const fl of this.level.flickerLights) {
      if (fl.flicker) {
        const n = Math.sin(tSec * 14 + fl.phase) * Math.sin(tSec * 3.7 + fl.phase);
        const on = n > -0.45 ? 1 : 0.12;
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

    // Mark explored fog-of-war cells (radius 2 around player)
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
    this.barBattery.classList.toggle('low', batPct < 22);
    this.valBattery.textContent = `${batPct}%`;
    this.barStamina.style.width = `${staPct}%`;
    this.valStamina.textContent = `${staPct}%`;

    if (this.hiddenLocker) this.hudStance.textContent = tr.stanceHidden;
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

    // Radar render
    this._drawRadar(mRes.distToPlayer);

    // Final 3D render
    this.renderer.render(this.scene, this.camera);
  }
}
