import * as THREE from 'three';
import {
  MONSTER_SPAWN,
  PATROL_WAYPOINTS,
  findGridPath,
  gridToWorld,
  hasLineOfSight,
  worldToGrid
} from './map.js';

export class TheHollow {
  constructor(scene, difficulty = 'normal') {
    this.scene = scene;
    this.difficulty = difficulty;

    const presets = {
      story:  { patrolSpeed: 1.95, chaseSpeed: 3.35, sightRange: 12.0, hearRange: 9.0, loseTime: 4.0 },
      normal: { patrolSpeed: 2.35, chaseSpeed: 4.15, sightRange: 15.0, hearRange: 12.0, loseTime: 5.5 },
      abyss:  { patrolSpeed: 2.75, chaseSpeed: 4.75, sightRange: 18.0, hearRange: 15.0, loseTime: 7.0 }
    };
    this.cfg = presets[difficulty] || presets.normal;

    this.state = 'PATROL';
    this.position = gridToWorld(MONSTER_SPAWN.gx, MONSTER_SPAWN.gz);
    this.yaw = 0;

    this.path = [];
    this.repathTimer = 0;
    this.loseSightTimer = 0;
    this.investigateTarget = null;
    this.stepTimer = 0;
    this.growlTimer = 4.5;
    this.animTime = 0;
    this.escalation = 0;
    this.sawPlayerHide = false;

    this.mesh = this._buildModel();
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);
  }

  _buildModel() {
    const root = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x111318,
      roughness: 0.8,
      metalness: 0.18
    });
    const ribMat = new THREE.MeshStandardMaterial({
      color: 0x3b3532,
      roughness: 0.65
    });
    const maskMat = new THREE.MeshStandardMaterial({
      color: 0xe6e0d4,
      emissive: 0x451a1a,
      emissiveIntensity: 0.72,
      roughness: 0.45
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2626 });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 1.15, 10), bodyMat);
    torso.position.y = 1.48;
    root.add(torso);

    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.21 - i * 0.012, 0.02, 6, 12, Math.PI), ribMat);
      rib.position.set(0, 1.78 - i * 0.13, 0.05);
      rib.rotation.x = Math.PI / 2;
      root.add(rib);
    }

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 2.24, 0.08);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), bodyMat);
    skull.scale.set(0.88, 1.18, 0.95);
    this.headGroup.add(skull);

    const mask = new THREE.Mesh(
      new THREE.SphereGeometry(0.21, 12, 10, -Math.PI * 0.42, Math.PI * 0.84, 0.25, Math.PI * 0.65),
      maskMat
    );
    mask.scale.set(0.88, 1.16, 1.0);
    mask.position.z = 0.035;
    this.headGroup.add(mask);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
    eyeL.position.set(-0.075, 0.03, 0.218);
    eyeR.position.set(0.075, 0.03, 0.218);
    this.headGroup.add(eyeL, eyeR);

    const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), new THREE.MeshBasicMaterial({ color: 0x050101 }));
    mouth.scale.set(0.7, 1.5, 0.5);
    mouth.position.set(0, -0.1, 0.208);
    this.headGroup.add(mouth);

    root.add(this.headGroup);

    const armGeo = new THREE.CylinderGeometry(0.055, 0.035, 1.25, 8);
    this.armL = new THREE.Mesh(armGeo, bodyMat);
    this.armL.position.set(-0.34, 1.45, 0.06);
    this.armL.rotation.z = 0.14;
    this.armR = new THREE.Mesh(armGeo, bodyMat);
    this.armR.position.set(0.34, 1.45, 0.06);
    this.armR.rotation.z = -0.14;
    root.add(this.armL, this.armR);

    const legGeo = new THREE.CylinderGeometry(0.08, 0.055, 1.0, 8);
    this.legL = new THREE.Mesh(legGeo, bodyMat);
    this.legL.position.set(-0.15, 0.5, 0);
    this.legR = new THREE.Mesh(legGeo, bodyMat);
    this.legR.position.set(0.15, 0.5, 0);
    root.add(this.legL, this.legR);

    // Stronger ominous red corner-spilling aura so player sees red glow before it rounds a corner
    this.auraLight = new THREE.PointLight(0xef2323, 4.4, 12.5, 1.4);
    this.auraLight.position.set(0, 2.0, 0.35);
    root.add(this.auraLight);

    return root;
  }

  setEscalation(cellsCollected) {
    this.escalation = cellsCollected;
  }

  alertToPosition(worldPos) {
    if (this.state === 'CHASE') return;
    this.state = 'INVESTIGATE';
    this.investigateTarget = worldPos.clone();
    this.repathTimer = 0;
  }

  _pickNewPatrolTarget(playerPos) {
    const cur = worldToGrid(this.position.x, this.position.z);
    const pg = worldToGrid(playerPos.x, playerPos.z);

    // 55% of the time, bias patrol toward a waypoint in the player's general region (min 4 tiles away)
    // so the monster feels genuinely active and stalking the ward
    if (Math.random() < 0.55) {
      const candidates = PATROL_WAYPOINTS
        .map((w) => ({
          w,
          dPlayer: Math.hypot(w.gx - pg.gx, w.gz - pg.gz),
          dSelf: Math.hypot(w.gx - cur.gx, w.gz - cur.gz)
        }))
        .filter((item) => item.dSelf > 3 && item.dPlayer >= 4 && item.dPlayer <= 11);

      if (candidates.length > 0) {
        const pick = candidates[Math.floor(Math.random() * candidates.length)].w;
        this.path = findGridPath(cur.gx, cur.gz, pick.gx, pick.gz);
        return;
      }
    }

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

  update(dt, playerState, audio) {
    this.animTime += dt;
    const pPos = playerState.position;
    const dx = pPos.x - this.position.x;
    const dz = pPos.z - this.position.z;
    const distToPlayer = Math.hypot(dx, dz);

    const lightMult = playerState.flashlightOn ? 1.2 : 0.62;
    const crouchMult = playerState.crouching ? 0.72 : 1.0;
    const effSight = (this.cfg.sightRange + this.escalation * 0.9) * lightMult * crouchMult;
    const effHear = (this.cfg.hearRange + this.escalation * 0.7) * (playerState.sprinting ? 1.25 : 0.45);

    const canSee = !playerState.hidden && distToPlayer < effSight && hasLineOfSight(this.position.x, this.position.z, pPos.x, pPos.z);
    const canHear = !playerState.hidden && !playerState.crouching && playerState.moving && distToPlayer < effHear;

    const prevState = this.state;

    if (canSee) {
      this.state = 'CHASE';
      this.loseSightTimer = this.cfg.loseTime;
      this.investigateTarget = pPos.clone();
    } else if (playerState.hidden && this.sawPlayerHide) {
      this.state = 'CHASE';
    } else if (this.state === 'CHASE') {
      if (playerState.hidden && !this.sawPlayerHide) {
        this.loseSightTimer -= dt * 2.4;
      } else {
        this.loseSightTimer -= dt;
      }
      if (this.loseSightTimer <= 0) {
        this.state = 'PATROL';
        this.sawPlayerHide = false;
        this.path = [];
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
        this._pickNewPatrolTarget(pPos);
      }
      this._followPath(speed, dt);
    }

    // Spatial footsteps
    this.stepTimer -= dt * (this.state === 'CHASE' ? 1.75 : 1.0);
    if (this.stepTimer <= 0) {
      this.stepTimer = 0.6;
      const prox = Math.max(0, 1 - distToPlayer / 24);
      if (prox > 0.04) audio.playMonsterStep(prox);
    }

    // Periodic eerie growl when within 24m so player knows it's out there
    this.growlTimer -= dt;
    if (this.growlTimer <= 0) {
      this.growlTimer = (this.state === 'CHASE' ? 3.5 : 7.5) + Math.random() * 5;
      const prox = Math.max(0, 1 - distToPlayer / 26);
      if (prox > 0.08) audio.playMonsterGrowl(prox);
    }

    // Procedural Horror Animation
    const stride = this.state === 'CHASE' ? 10.5 : 5.2;
    const swing = Math.sin(this.animTime * stride);
    this.legL.rotation.x = swing * 0.55;
    this.legR.rotation.x = -swing * 0.55;
    this.armL.rotation.x = this.state === 'CHASE' ? -0.95 + swing * 0.25 : -swing * 0.35;
    this.armR.rotation.x = this.state === 'CHASE' ? -0.95 - swing * 0.25 : swing * 0.35;

    const twitch = Math.sin(this.animTime * 19) > 0.94 ? (Math.random() - 0.5) * 0.55 : 0;
    this.headGroup.rotation.z = Math.sin(this.animTime * 2.1) * 0.14 + twitch;
    this.headGroup.rotation.y = Math.sin(this.animTime * 1.3) * 0.12;

    this.auraLight.intensity = this.state === 'CHASE'
      ? 6.8 + Math.sin(this.animTime * 16) * 1.4
      : 4.0 + Math.sin(this.animTime * 3) * 0.5;

    this.mesh.position.set(this.position.x, Math.abs(swing) * 0.05, this.position.z);
    this.mesh.rotation.y = this.yaw;

    const catchDist = playerState.hidden ? (this.sawPlayerHide ? 1.55 : 0) : 1.18;
    const caught = catchDist > 0 && distToPlayer < catchDist;

    return {
      distToPlayer,
      state: this.state,
      caught
    };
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
