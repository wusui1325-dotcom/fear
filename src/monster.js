import * as THREE from 'three';
import {
  CELL_SIZE,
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

    // Difficulty tuning
    const presets = {
      story:  { patrolSpeed: 1.95, chaseSpeed: 3.35, sightRange: 11.5, hearRange: 8.5, loseTime: 4.0 },
      normal: { patrolSpeed: 2.35, chaseSpeed: 4.15, sightRange: 14.5, hearRange: 11.5, loseTime: 5.5 },
      abyss:  { patrolSpeed: 2.75, chaseSpeed: 4.75, sightRange: 17.5, hearRange: 14.5, loseTime: 7.0 }
    };
    this.cfg = presets[difficulty] || presets.normal;

    this.state = 'PATROL'; // PATROL | INVESTIGATE | CHASE
    this.position = gridToWorld(MONSTER_SPAWN.gx, MONSTER_SPAWN.gz);
    this.yaw = 0;

    this.path = [];
    this.repathTimer = 0;
    this.loseSightTimer = 0;
    this.investigateTarget = null;
    this.stepTimer = 0;
    this.animTime = 0;
    this.escalation = 0; // 0..4 based on cells collected
    this.sawPlayerHide = false;

    this.mesh = this._buildModel();
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);
  }

  _buildModel() {
    const root = new THREE.Group();

    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x101215,
      roughness: 0.85,
      metalness: 0.15
    });
    const ribMat = new THREE.MeshStandardMaterial({
      color: 0x2c2927,
      roughness: 0.7
    });
    const maskMat = new THREE.MeshStandardMaterial({
      color: 0xd8d3c8,
      emissive: 0x261a1a,
      emissiveIntensity: 0.35,
      roughness: 0.5
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });

    // Gaunt elongated torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 1.15, 10), bodyMat);
    torso.position.y = 1.48;
    root.add(torso);

    // Subtle exposed ribs
    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.21 - i * 0.012, 0.02, 6, 12, Math.PI), ribMat);
      rib.position.set(0, 1.78 - i * 0.13, 0.05);
      rib.rotation.x = Math.PI / 2;
      root.add(rib);
    }

    // Head group (for eerie twitching)
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 2.24, 0.08);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), bodyMat);
    skull.scale.set(0.88, 1.18, 0.95);
    this.headGroup.add(skull);

    // Pale cracked porcelain mask on front
    const mask = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10, -Math.PI * 0.42, Math.PI * 0.84, 0.25, Math.PI * 0.65), maskMat);
    mask.scale.set(0.88, 1.16, 1.0);
    mask.position.z = 0.035;
    this.headGroup.add(mask);

    // Glowing crimson pinprick eyes
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), eyeMat);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), eyeMat);
    eyeL.position.set(-0.075, 0.03, 0.215);
    eyeR.position.set(0.075, 0.03, 0.215);
    this.headGroup.add(eyeL, eyeR);

    // Hollow gaping mouth
    const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshBasicMaterial({ color: 0x050101 }));
    mouth.scale.set(0.7, 1.5, 0.5);
    mouth.position.set(0, -0.1, 0.205);
    this.headGroup.add(mouth);

    root.add(this.headGroup);

    // Long unnerving arms
    const armGeo = new THREE.CylinderGeometry(0.055, 0.035, 1.25, 8);
    this.armL = new THREE.Mesh(armGeo, bodyMat);
    this.armL.position.set(-0.34, 1.45, 0.06);
    this.armL.rotation.z = 0.14;
    this.armR = new THREE.Mesh(armGeo, bodyMat);
    this.armR.position.set(0.34, 1.45, 0.06);
    this.armR.rotation.z = -0.14;
    root.add(this.armL, this.armR);

    // Legs
    const legGeo = new THREE.CylinderGeometry(0.08, 0.055, 1.0, 8);
    this.legL = new THREE.Mesh(legGeo, bodyMat);
    this.legL.position.set(-0.15, 0.5, 0);
    this.legR = new THREE.Mesh(legGeo, bodyMat);
    this.legR.position.set(0.15, 0.5, 0);
    root.add(this.legL, this.legR);

    // Subtle crimson terror aura light
    this.auraLight = new THREE.PointLight(0xdc2626, 1.1, 6.5, 2.0);
    this.auraLight.position.set(0, 2.0, 0.3);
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

  _pickNewPatrolTarget() {
    const cur = worldToGrid(this.position.x, this.position.z);
    // Pick a waypoint not too close to current position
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

    // Effective detection range based on flashlight & crouch
    const lightMult = playerState.flashlightOn ? 1.2 : 0.62;
    const crouchMult = playerState.crouching ? 0.72 : 1.0;
    const effSight = (this.cfg.sightRange + this.escalation * 0.9) * lightMult * crouchMult;
    const effHear = (this.cfg.hearRange + this.escalation * 0.7) * (playerState.sprinting ? 1.25 : 0.45);

    const canSee = !playerState.hidden && distToPlayer < effSight && hasLineOfSight(this.position.x, this.position.z, pPos.x, pPos.z);
    const canHear = !playerState.hidden && !playerState.crouching && playerState.moving && distToPlayer < effHear;

    const prevState = this.state;

    // Detection logic
    if (canSee) {
      this.state = 'CHASE';
      this.loseSightTimer = this.cfg.loseTime;
      this.investigateTarget = pPos.clone();
    } else if (playerState.hidden && this.sawPlayerHide) {
      // Monster saw player enter locker -> keeps chasing!
      this.state = 'CHASE';
    } else if (this.state === 'CHASE') {
      if (playerState.hidden && !this.sawPlayerHide) {
        // Player slipped into locker unseen -> lose aggro quickly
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
    }

    // Speed & Pathing
    const speedBoost = 1 + this.escalation * 0.065;
    const speed = (this.state === 'CHASE' ? this.cfg.chaseSpeed : this.cfg.patrolSpeed) * speedBoost;

    this.repathTimer -= dt;
    if (this.state === 'CHASE') {
      if (canSee && distToPlayer < 8.0) {
        // Direct pursuit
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

    // Footstep sound scaled by proximity
    this.stepTimer -= dt * (this.state === 'CHASE' ? 1.75 : 1.0);
    if (this.stepTimer <= 0) {
      this.stepTimer = 0.62;
      const prox = Math.max(0, 1 - distToPlayer / 20);
      if (prox > 0.05) audio.playMonsterStep(prox);
    }

    // Procedural Horror Animation
    const stride = this.state === 'CHASE' ? 10.5 : 5.2;
    const swing = Math.sin(this.animTime * stride);
    this.legL.rotation.x = swing * 0.55;
    this.legR.rotation.x = -swing * 0.55;
    this.armL.rotation.x = this.state === 'CHASE' ? -0.95 + swing * 0.25 : -swing * 0.35;
    this.armR.rotation.x = this.state === 'CHASE' ? -0.95 - swing * 0.25 : swing * 0.35;

    // Eerie head twitch
    const twitch = Math.sin(this.animTime * 19) > 0.94 ? (Math.random() - 0.5) * 0.55 : 0;
    this.headGroup.rotation.z = Math.sin(this.animTime * 2.1) * 0.14 + twitch;
    this.headGroup.rotation.y = Math.sin(this.animTime * 1.3) * 0.12;

    this.auraLight.intensity = this.state === 'CHASE' ? 2.4 + Math.sin(this.animTime * 16) * 0.6 : 0.85;

    this.mesh.position.set(this.position.x, Math.abs(swing) * 0.05, this.position.z);
    this.mesh.rotation.y = this.yaw;

    // Catch check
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
