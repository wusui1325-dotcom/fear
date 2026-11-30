import { doorBlocksSight } from './physical-ward.js';
import { hearingRadius, sightStrength } from './ward-rules.js';
import * as THREE from 'three';
import {
  MONSTER_SPAWN,
  PATROL_WAYPOINTS,
  findGridPath,
  gridToWorld,
  hasLineOfSight,
  worldToGrid
} from './map.js';

function createBloodyMaskTexture() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');

  // Pale sickly cracked bone/porcelain skin
  ctx.fillStyle = '#d6cebe';
  ctx.fillRect(0, 0, 512, 512);

  // Grime & rot mottling
  for (let i = 0; i < 350; i++) {
    ctx.fillStyle = Math.random() > 0.5
      ? `rgba(40, 22, 18, ${0.04 + Math.random() * 0.08})`
      : `rgba(110, 12, 12, ${0.03 + Math.random() * 0.08})`;
    ctx.beginPath();
    ctx.arc(Math.random() * 512, Math.random() * 512, 5 + Math.random() * 24, 0, Math.PI * 2);
    ctx.fill();
  }

  // Deep dark blood splatters around lower face & eye sockets
  const bloodGrad = ctx.createRadialGradient(256, 390, 20, 256, 390, 210);
  bloodGrad.addColorStop(0, 'rgba(120, 6, 6, 0.95)');
  bloodGrad.addColorStop(0.55, 'rgba(85, 5, 5, 0.65)');
  bloodGrad.addColorStop(1, 'rgba(50, 2, 2, 0)');
  ctx.fillStyle = bloodGrad;
  ctx.fillRect(0, 180, 512, 332);

  // Dark veins & porcelain cracks
  ctx.strokeStyle = 'rgba(20, 4, 4, 0.85)';
  ctx.lineWidth = 4;
  const cracks = [
    [[110, 40], [160, 145], [140, 215], [190, 290]],
    [[390, 55], [340, 155], [372, 230], [320, 310]],
    [[256, 20], [268, 120], [244, 185]]
  ];
  cracks.forEach((pts) => {
    ctx.beginPath();
    pts.forEach(([x, y], idx) => (idx === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    ctx.stroke();
  });

  // Crimson tear streaks running down from eyes
  [175, 337].forEach((ex) => {
    for (let k = -12; k <= 12; k += 8) {
      const g = ctx.createLinearGradient(ex + k, 200, ex + k, 410);
      g.addColorStop(0, 'rgba(115, 6, 6, 0.95)');
      g.addColorStop(1, 'rgba(60, 2, 2, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(ex + k - 3, 205, 6, 175 + Math.random() * 45);
    }
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class TheHollow {
  constructor(scene, difficulty = 'normal') {
    this.scene = scene;
    this.difficulty = difficulty;

    const presets = {
      story:  { patrolSpeed: 2.0, chaseSpeed: 3.4, sightRange: 12.0, hearRange: 9.0, loseTime: 4.0 },
      normal: { patrolSpeed: 2.4, chaseSpeed: 4.2, sightRange: 15.0, hearRange: 12.0, loseTime: 5.5 },
      abyss:  { patrolSpeed: 2.8, chaseSpeed: 4.8, sightRange: 18.0, hearRange: 15.0, loseTime: 7.0 }
    };
    this.cfg = presets[difficulty] || presets.normal;

    this.state = 'PATROL';
    this.position = gridToWorld(MONSTER_SPAWN.gx, MONSTER_SPAWN.gz);
    this.yaw = 0;

    this.path = [];
    this.repathTimer = 0;
    this.loseSightTimer = 0;
    this.stunTimer = 0;
    this.investigateTarget = null;
    this.notice = 0;
    this.stepTimer = 0;
    this.growlTimer = 4.5;
    this.animTime = 0;
    this.escalation = 0;
    this.sawPlayerHide = false;

    this.mesh = this._buildTerrifyingModel();
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);
  }

  _buildTerrifyingModel() {
    const root = new THREE.Group();

    const fleshMat = new THREE.MeshStandardMaterial({ color: 0x1a0b0b, roughness: 0.72, metalness: 0.15 });
    const bloodFleshMat = new THREE.MeshStandardMaterial({
      color: 0x5c0808,
      emissive: 0x260202,
      emissiveIntensity: 0.55,
      roughness: 0.35,
      metalness: 0.2
    });
    const ragMat = new THREE.MeshStandardMaterial({ color: 0x16171a, roughness: 0.92 });
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xc2b7a3, roughness: 0.6 });
    const maskTex = createBloodyMaskTexture();
    const maskMat = new THREE.MeshStandardMaterial({
      map: maskTex,
      emissive: 0x3b0c0c,
      emissiveIntensity: 0.45,
      roughness: 0.42
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff1a1a });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xdfd3bc, roughness: 0.35 });

    // Hunched emaciated torso + bloody exposed chest cavity
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.15, 1.18, 10), fleshMat);
    torso.position.set(0, 1.52, 0.04);
    torso.rotation.x = 0.12;
    root.add(torso);

    const chestBlood = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), bloodFleshMat);
    chestBlood.scale.set(1.0, 1.35, 0.6);
    chestBlood.position.set(0, 1.68, 0.14);
    root.add(chestBlood);

    // Protruding curved ribs
    for (let i = 0; i < 5; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.22 - i * 0.014, 0.02, 6, 12, Math.PI), boneMat);
      rib.position.set(0, 1.9 - i * 0.12, 0.08);
      rib.rotation.x = Math.PI / 2 + 0.1;
      root.add(rib);
    }

    // Tattered dark hospital coat strips
    for (let i = 0; i < 4; i++) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.95, 0.04), ragMat);
      const ang = (i - 1.5) * 0.65;
      strip.position.set(Math.sin(ang) * 0.24, 1.05, -0.06 + Math.cos(ang) * 0.12);
      strip.rotation.y = ang;
      strip.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.08;
      root.add(strip);
    }

    // ===== HORRIFYING HEAD WITH ARTICULATED BLOODY UNHINGING JAW =====
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 2.24, 0.14);

    // Upper cranium (bloodied porcelain restraint mask)
    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 14), maskMat);
    cranium.scale.set(0.92, 1.08, 1.02);
    cranium.position.y = 0.06;
    this.headGroup.add(cranium);

    // Deep sunken black eye sockets
    const sockMat = new THREE.MeshBasicMaterial({ color: 0x040000 });
    const sockL = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), sockMat);
    const sockR = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 10), sockMat);
    sockL.scale.set(1.15, 0.85, 0.6);
    sockR.scale.set(1.15, 0.85, 0.6);
    sockL.position.set(-0.088, 0.1, 0.21);
    sockR.position.set(0.088, 0.1, 0.21);
    this.headGroup.add(sockL, sockR);

    // Glowing red pinpoint eyes with tiny stark white glare
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeMat);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeMat);
    eyeL.position.set(-0.088, 0.1, 0.242);
    eyeR.position.set(0.088, 0.1, 0.242);
    const pupL = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), pupilMat);
    const pupR = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), pupilMat);
    pupL.position.set(-0.088, 0.1, 0.262);
    pupR.position.set(0.088, 0.1, 0.262);
    this.headGroup.add(eyeL, eyeR, pupL, pupR);

    // Dark bloody throat interior (visible when jaw unhinges!)
    const throat = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), bloodFleshMat);
    throat.position.set(0, -0.06, 0.06);
    this.headGroup.add(throat);

    // Upper jagged teeth row (9 sharp bloodstained fangs)
    const toothGeo = new THREE.ConeGeometry(0.015, 0.062, 5);
    for (let i = -4; i <= 4; i++) {
      const ang = i * 0.24;
      const tooth = new THREE.Mesh(toothGeo, toothMat);
      tooth.rotation.x = Math.PI; // point down
      tooth.position.set(Math.sin(ang) * 0.135, -0.055, 0.09 + Math.cos(ang) * 0.135);
      this.headGroup.add(tooth);
    }

    // Articulated Lower Bloody Jaw (hinges wide open during Jumpscare!)
    this.jawGroup = new THREE.Group();
    this.jawGroup.position.set(0, -0.07, 0.04);

    const lowerJaw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.24), maskMat);
    lowerJaw.position.set(0, -0.06, 0.09);
    const jawBlood = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.08, 0.25), bloodFleshMat);
    jawBlood.position.set(0, -0.02, 0.09);
    this.jawGroup.add(lowerJaw, jawBlood);

    // Lower jagged teeth row (9 sharp fangs pointing UP)
    for (let i = -4; i <= 4; i++) {
      const ang = i * 0.24;
      const tooth = new THREE.Mesh(toothGeo, toothMat);
      tooth.position.set(Math.sin(ang) * 0.125, 0.015, 0.06 + Math.cos(ang) * 0.125);
      this.jawGroup.add(tooth);
    }

    // Dripping bloody tongue inside jaw
    const tongue = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.02, 0.16, 8), bloodFleshMat);
    tongue.rotation.x = Math.PI / 2.2;
    tongue.position.set(0, -0.01, 0.11);
    this.jawGroup.add(tongue);

    this.headGroup.add(this.jawGroup);
    root.add(this.headGroup);

    // ===== ELONGATED CLAWED ARMS (reaching out during Jumpscare!) =====
    const buildArm = (side) => {
      const armPivot = new THREE.Group();
      armPivot.position.set(side * 0.34, 1.98, 0.06);

      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.68, 8), fleshMat);
      upper.position.y = -0.34;
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.028, 0.68, 8), bloodFleshMat);
      fore.position.set(0, -0.95, 0.14);
      fore.rotation.x = -0.35;

      // 5 Long Splayed Bloody Claws
      const clawGeo = new THREE.ConeGeometry(0.012, 0.24, 5);
      for (let c = -2; c <= 2; c++) {
        const claw = new THREE.Mesh(clawGeo, boneMat);
        claw.rotation.x = Math.PI - 0.3;
        claw.rotation.z = c * 0.16;
        claw.position.set(c * 0.028, -1.32, 0.28);
        armPivot.add(claw);
      }

      armPivot.add(upper, fore);
      return armPivot;
    };

    this.armL = buildArm(-1);
    this.armR = buildArm(1);
    root.add(this.armL, this.armR);

    // Legs
    const legGeo = new THREE.CylinderGeometry(0.08, 0.052, 1.08, 8);
    this.legL = new THREE.Mesh(legGeo, fleshMat);
    this.legL.position.set(-0.15, 0.54, 0);
    this.legR = new THREE.Mesh(legGeo, fleshMat);
    this.legR.position.set(0.15, 0.54, 0);
    root.add(this.legL, this.legR);

    // Ominous crimson aura light
    this.auraLight = new THREE.PointLight(0xef2323, 4.6, 13.0, 1.4);
    this.auraLight.position.set(0, 2.05, 0.38);
    root.add(this.auraLight);

    return root;
  }

  // Called during the cinematic 3-beat jumpscare lunge!
  setJumpscarePose(jawOpen, t) {
    // Snap jaw terrifyingly wide open + subtle chomping tremor
    this.jawGroup.rotation.x = jawOpen * 0.88 + Math.sin(t * 48) * 0.08;
    // Head violently twitching right at camera
    this.headGroup.rotation.z = Math.sin(t * 34) * 0.18;
    this.headGroup.rotation.y = Math.cos(t * 27) * 0.12;
    this.headGroup.rotation.x = -0.06;
    // Both bloody clawed arms thrust straight forward toward player's face!
    this.armL.rotation.x = -1.55 + Math.sin(t * 32) * 0.15;
    this.armL.rotation.z = -0.25;
    this.armR.rotation.x = -1.55 - Math.sin(t * 32) * 0.15;
    this.armR.rotation.z = 0.25;
    this.auraLight.intensity = 9.5 + Math.sin(t * 50) * 3.5;
  }

  setEscalation(partsCollected) {
    this.escalation = partsCollected;
  }

  alertToPosition(worldPos) {
    if (this.state === 'CHASE' || this.stunTimer > 0) return;
    this.state = 'INVESTIGATE';
    this.investigateTarget = worldPos.clone();
    this.repathTimer = 0;
  }

  stunFromFlare(duration = 4.5) {
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.state = 'PATROL';
    this.loseSightTimer = 0;
    this.sawPlayerHide = false;
  }

  _pickNewPatrolTarget() {
    const cur = worldToGrid(this.position.x, this.position.z);
    let best = PATROL_WAYPOINTS[Math.floor(Math.random() * PATROL_WAYPOINTS.length)];
    for (let tries = 0; tries < 5; tries++) {
      const cand = PATROL_WAYPOINTS[Math.floor(Math.random() * PATROL_WAYPOINTS.length)];
      if (Math.hypot(cand.gx - cur.gx, cand.gz - cur.gz) > 4) {
        best = cand;
        break;
      }
    }
    this.path = findGridPath(cur.gx, cur.gz, best.gx, best.gz);
  }

  update(dt, playerState, audio, activeFlares = []) {
    this.animTime += dt;
    const pPos = playerState.position;
    const dx = pPos.x - this.position.x;
    const dz = pPos.z - this.position.z;
    const distToPlayer = Math.hypot(dx, dz);

    for (const fl of activeFlares) {
      if (this.position.distanceTo(fl.position) < 4.2 && !fl.stunnedMonster) {
        fl.stunnedMonster = true;
        this.stunFromFlare(4.5);
        audio.playMonsterGrowl(0.85);
      }
    }

    if (this.stunTimer > 0) {
      this.playerInSight = false;
      this.stunTimer -= dt;
      this.headGroup.rotation.z = Math.sin(this.animTime * 24) * 0.45;
      this.jawGroup.rotation.x = 0.55;
      this.armL.rotation.x = -1.6;
      this.armR.rotation.x = -1.6;
      this.auraLight.intensity = 2.0 + Math.sin(this.animTime * 22) * 1.5;
      return { distToPlayer, state: 'STUNNED', caught: false };
    }

    const lightMult = playerState.flashlightOn ? 1.2 : 0.62;
    const crouchMult = playerState.crouching ? 0.72 : 1.0;
    const effSight = (this.cfg.sightRange + this.escalation * 0.9) * lightMult * crouchMult;
    const facing = (Math.sin(this.yaw) * dx + Math.cos(this.yaw) * dz) / Math.max(0.001, distToPlayer);
    const clear = hasLineOfSight(this.position.x, this.position.z, pPos.x, pPos.z) && !doorBlocksSight(this.doors || [], this.position.x, this.position.z, pPos.x, pPos.z);
    const strength = !playerState.hidden && clear
      ? sightStrength(facing, distToPlayer, effSight, this.state === 'CHASE')
      : 0;
    this.notice = Math.max(0, Math.min(1, this.notice + dt * (strength ? strength * 2.6 : -2.2)));
    const canSee = strength > 0 && (distToPlayer < 1.8 || this.notice >= 1 || this.state === 'CHASE');
    const effHear = hearingRadius(this.cfg.hearRange + this.escalation * 0.7, { ...playerState, clear });
    const canHear = !playerState.hidden && playerState.moving && distToPlayer < effHear;

    this.playerInSight = canSee;
    const prevState = this.state;

    if (canSee) {
      this.state = 'CHASE';
      this.loseSightTimer = this.cfg.loseTime;
      this.investigateTarget = pPos.clone();
    } else if (playerState.hidden && this.sawPlayerHide) {
      this.state = 'CHASE';
    } else if (this.state === 'CHASE') {
      if (playerState.hidden && !this.sawPlayerHide) {
        this.loseSightTimer -= dt * 2.5;
      } else {
        this.loseSightTimer -= dt;
      }
      if (this.loseSightTimer <= 0) {
        this.state = this.investigateTarget ? 'INVESTIGATE' : 'PATROL';
        this.sawPlayerHide = false;
        this.path = [];
        this.repathTimer = 0;
      }
    } else if (canHear) {
      this.state = 'INVESTIGATE';
      this.investigateTarget = pPos.clone();
    }

    if (prevState !== 'CHASE' && this.state === 'CHASE') {
      audio.playChaseSting();
      if (navigator.vibrate) navigator.vibrate([80, 40, 140]);
    } else if (prevState === 'PATROL' && this.state === 'INVESTIGATE') {
      audio.playMonsterGrowl(Math.max(0.25, 1 - distToPlayer / 24));
    }

    const speedBoost = 1 + this.escalation * 0.065;
    const speed = (this.state === 'CHASE' ? this.cfg.chaseSpeed : this.cfg.patrolSpeed) * speedBoost;

    this.repathTimer -= dt;
    if (this.state === 'CHASE') {
      if (canSee && distToPlayer < 8.0) {
        this._moveToward(pPos.x, pPos.z, speed, dt);
      } else if (this.repathTimer <= 0 || this.path.length === 0) {
        const cur = worldToGrid(this.position.x, this.position.z);
        const target = this.investigateTarget ? worldToGrid(this.investigateTarget.x, this.investigateTarget.z) : worldToGrid(pPos.x, pPos.z);
        this.path = findGridPath(cur.gx, cur.gz, target.gx, target.gz);
        this.repathTimer = 0.45;
      }
      if (!(canSee && distToPlayer < 8.0)) {
        this._followPath(speed, dt);
      }
    } else if (this.state === 'INVESTIGATE') {
      if (this.repathTimer <= 0 && this.investigateTarget) {
        const cur = worldToGrid(this.position.x, this.position.z);
        const tgt = worldToGrid(this.investigateTarget.x, this.investigateTarget.z);
        this.path = findGridPath(cur.gx, cur.gz, tgt.gx, tgt.gz);
        this.repathTimer = 0.8;
      }
      if (!this._followPath(speed * 1.1, dt)) {
        this.state = 'PATROL';
        this.investigateTarget = null;
      }
    } else {
      if (this.path.length === 0) {
        this._pickNewPatrolTarget();
      }
      this._followPath(speed, dt);
    }

    this.stepTimer -= dt * (this.state === 'CHASE' ? 1.75 : 1.0);
    if (this.stepTimer <= 0) {
      this.stepTimer = 0.6;
      const prox = Math.max(0, 1 - distToPlayer / 24);
      if (prox > 0.04) audio.playMonsterStep(prox);
    }

    this.growlTimer -= dt;
    if (this.growlTimer <= 0) {
      this.growlTimer = (this.state === 'CHASE' ? 3.5 : 7.0) + Math.random() * 5;
      const prox = Math.max(0, 1 - distToPlayer / 26);
      if (prox > 0.08) audio.playMonsterGrowl(prox);
    }

    // Procedural Horror Animation
    const stride = this.state === 'CHASE' ? 10.5 : 5.2;
    const swing = Math.sin(this.animTime * stride);
    this.legL.rotation.x = swing * 0.55;
    this.legR.rotation.x = -swing * 0.55;
    this.armL.rotation.x = this.state === 'CHASE' ? -1.05 + swing * 0.25 : -swing * 0.32;
    this.armL.rotation.z = 0.1;
    this.armR.rotation.x = this.state === 'CHASE' ? -1.05 - swing * 0.25 : swing * 0.32;
    this.armR.rotation.z = -0.1;

    // Jaw twitches open when chasing!
    this.jawGroup.rotation.x = this.state === 'CHASE'
      ? 0.42 + Math.sin(this.animTime * 14) * 0.14
      : 0.12 + Math.max(0, Math.sin(this.animTime * 4)) * 0.08;

    const twitch = Math.sin(this.animTime * 19) > 0.94 ? (Math.random() - 0.5) * 0.58 : 0;
    this.headGroup.rotation.z = Math.sin(this.animTime * 2.1) * 0.14 + twitch;
    this.headGroup.rotation.y = Math.sin(this.animTime * 1.3) * 0.12;
    this.headGroup.rotation.x = 0;

    this.auraLight.intensity = this.state === 'CHASE'
      ? 7.2 + Math.sin(this.animTime * 16) * 1.6
      : 4.2 + Math.sin(this.animTime * 3) * 0.5;

    this.mesh.position.set(this.position.x, Math.abs(swing) * 0.05, this.position.z);
    this.mesh.rotation.y = this.yaw;

    const catchDist = playerState.hidden ? (this.sawPlayerHide ? 1.55 : 0) : 1.22;
    const caught = catchDist > 0 && distToPlayer < catchDist && clear;

    return { distToPlayer, state: this.state, caught };
  }

  _followPath(speed, dt) {
    if (!this.path.length) return false;
    const nextCell = this.path[0];
    const target = gridToWorld(nextCell.gx, nextCell.gz);
    const d = Math.hypot(target.x - this.position.x, target.z - this.position.z);
    if (d < 0.25) {
      this.path.shift();
      return this.path.length > 0;
    }
    this._moveToward(target.x, target.z, speed, dt);
    return true;
  }

  _moveToward(tx, tz, speed, dt) {
    // A closed barrier delays pursuit; the creature must force it open.
    for (const door of this.doors || []) {
      if (door.openness < 0.85 &&
          Math.hypot(this.position.x - door.position.x, this.position.z - door.position.z) < 2.4) {
        door.open = true;
        return;
      }
    }
    const dx = tx - this.position.x;
    const dz = tz - this.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.001) return;
    const step = Math.min(d, speed * dt);
    this.position.x += (dx / d) * step;
    this.position.z += (dz / d) * step;

    const targetYaw = Math.atan2(dx, dz);
    let diff = targetYaw - this.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.yaw += diff * Math.min(1, dt * 8.5);
  }
}
