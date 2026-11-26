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

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0e1015, roughness: 0.82, metalness: 0.2 });
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x423834, roughness: 0.65 });
    const maskMat = new THREE.MeshStandardMaterial({
      color: 0xebe5d8,
      emissive: 0x4d1818,
      emissiveIntensity: 0.78,
      roughness: 0.42
    });
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xff1e1e });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.18, 1.25, 10), bodyMat);
    torso.position.y = 1.54;
    root.add(torso);

    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.22 - i * 0.012, 0.022, 6, 12, Math.PI), ribMat);
      rib.position.set(0, 1.86 - i * 0.14, 0.05);
      rib.rotation.x = Math.PI / 2;
      root.add(rib);
    }

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 2.36, 0.1);
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 12), bodyMat);
    skull.scale.set(0.88, 1.2, 0.96);
    this.headGroup.add(skull);

    const mask = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 10, -Math.PI * 0.42, Math.PI * 0.84, 0.24, Math.PI * 0.66),
      maskMat
    );
    mask.scale.set(0.88, 1.18, 1.02);
    mask.position.z = 0.036;
    this.headGroup.add(mask);

    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMat);
    const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 8), eyeMat);
    eyeL.position.set(-0.078, 0.035, 0.226);
    eyeR.position.set(0.078, 0.035, 0.226);
    this.headGroup.add(eyeL, eyeR);

    const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 8), new THREE.MeshBasicMaterial({ color: 0x050000 }));
    mouth.scale.set(0.72, 1.65, 0.5);
    mouth.position.set(0, -0.105, 0.215);
    this.headGroup.add(mouth);

    root.add(this.headGroup);

    const armGeo = new THREE.CylinderGeometry(0.058, 0.032, 1.38, 8);
    this.armL = new THREE.Mesh(armGeo, bodyMat);
    this.armL.position.set(-0.36, 1.5, 0.08);
    this.armL.rotation.z = 0.14;
    this.armR = new THREE.Mesh(armGeo, bodyMat);
    this.armR.position.set(0.36, 1.5, 0.08);
    this.armR.rotation.z = -0.14;
    root.add(this.armL, this.armR);

    const legGeo = new THREE.CylinderGeometry(0.082, 0.056, 1.05, 8);
    this.legL = new THREE.Mesh(legGeo, bodyMat);
    this.legL.position.set(-0.15, 0.52, 0);
    this.legR = new THREE.Mesh(legGeo, bodyMat);
    this.legR.position.set(0.15, 0.52, 0);
    root.add(this.legL, this.legR);

    this.auraLight = new THREE.PointLight(0xef2323, 4.6, 13.0, 1.4);
    this.auraLight.position.set(0, 2.05, 0.36);
    root.add(this.auraLight);

    return root;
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

  stunFromFlare(duration = 4.2) {
    this.stunTimer = Math.max(this.stunTimer, duration);
    this.state = 'PATROL';
    this.loseSightTimer = 0;
    this.sawPlayerHide = false;
  }

  _pickNewPatrolTarget(playerPos) {
    const cur = worldToGrid(this.position.x, this.position.z);
    const pg = worldToGrid(playerPos.x, playerPos.z);

    if (Math.random() < 0.55) {
      const candidates = PATROL_WAYPOINTS
        .map((w) => ({
          w,
          dPlayer: Math.hypot(w.gx - pg.gx, w.gz - pg.gz),
          dSelf: Math.hypot(w.gx - cur.gx, w.gz - cur.gz)
        }))
        .filter((item) => item.dSelf > 3 && item.dPlayer >= 4 && item.dPlayer <= 12);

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

  update(dt, playerState, audio, activeFlares = []) {
    this.animTime += dt;
    const pPos = playerState.position;
    const dx = pPos.x - this.position.x;
    const dz = pPos.z - this.position.z;
    const distToPlayer = Math.hypot(dx, dz);

    // Check active flares blinding/stunning The Hollow
    for (const fl of activeFlares) {
      if (this.position.distanceTo(fl.position) < 4.2 && !fl.stunnedMonster) {
        fl.stunnedMonster = true;
        this.stunFromFlare(4.5);
        audio.playMonsterGrowl(0.85);
      }
    }

    if (this.stunTimer > 0) {
      this.stunTimer -= dt;
      // Writhing blinded animation
      this.headGroup.rotation.z = Math.sin(this.animTime * 24) * 0.45;
      this.armL.rotation.x = -1.6;
      this.armR.rotation.x = -1.6;
      this.auraLight.intensity = 2.0 + Math.sin(this.animTime * 22) * 1.5;
      return { distToPlayer, state: 'STUNNED', caught: false };
    }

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
        this.loseSightTimer -= dt * 2.5;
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

    const stride = this.state === 'CHASE' ? 10.5 : 5.2;
    const swing = Math.sin(this.animTime * stride);
    this.legL.rotation.x = swing * 0.55;
    this.legR.rotation.x = -swing * 0.55;
    this.armL.rotation.x = this.state === 'CHASE' ? -0.95 + swing * 0.25 : -swing * 0.35;
    this.armR.rotation.x = this.state === 'CHASE' ? -0.95 - swing * 0.25 : swing * 0.35;

    const twitch = Math.sin(this.animTime * 19) > 0.94 ? (Math.random() - 0.5) * 0.58 : 0;
    this.headGroup.rotation.z = Math.sin(this.animTime * 2.1) * 0.14 + twitch;
    this.headGroup.rotation.y = Math.sin(this.animTime * 1.3) * 0.12;

    this.auraLight.intensity = this.state === 'CHASE'
      ? 7.2 + Math.sin(this.animTime * 16) * 1.6
      : 4.2 + Math.sin(this.animTime * 3) * 0.5;

    this.mesh.position.set(this.position.x, Math.abs(swing) * 0.05, this.position.z);
    this.mesh.rotation.y = this.yaw;

    const catchDist = playerState.hidden ? (this.sawPlayerHide ? 1.55 : 0) : 1.18;
    const caught = catchDist > 0 && distToPlayer < catchDist;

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
