import { doorBlocksSight } from './physical-ward.js';
import { hearingRadius, sightStrength } from './ward-rules.js';
import { buildPatient, posePatient, updateMouthTendons } from './patient-rig.js';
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
    this.gaitPhase = 0;
    this.gaitWeight = 0;
    this.growlTimer = 4.5;
    this.animTime = 0;
    this.escalation = 0;
    this.sawPlayerHide = false;

    this.mesh = buildPatient(this);
    this.mesh.position.copy(this.position);
    this.scene.add(this.mesh);
  }

  setJumpscarePose(jawOpen, t) {
    posePatient(this, 0, 0);
    const quiver = Math.sin(t * 36) * 0.035;
    this.jawGroup.rotation.x = 0.14 + jawOpen * 0.94 + quiver;
    updateMouthTendons(this);
    this.headGroup.rotation.set(
      -0.06 + Math.sin(t * 14) * 0.025,
      0.065 * Math.sin(t * 3.8),
      -0.14 + Math.sin(t * 19) * 0.03
    );
    for (const arm of this.limbs) {
      arm.shoulder.rotation.set(-1.42 - jawOpen * 0.22, -arm.s * 0.18, arm.s * 0.14);
      arm.elbow.rotation.x = -0.34;
      arm.hand.rotation.set(-0.25, 0, -arm.s * 0.22);
    }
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
    const lastX = this.position.x, lastZ = this.position.z;
    const pPos = playerState.position;
    const dx = pPos.x - this.position.x;
    const dz = pPos.z - this.position.z;
    const distToPlayer = Math.hypot(dx, dz);
    const pYaw = playerState.yaw || 0;
    const pan = distToPlayer > 0.01
      ? 0.9 * ((-dx) * Math.cos(pYaw) + (-dz) * (-Math.sin(pYaw))) / distToPlayer
      : 0;

    for (const fl of activeFlares) {
      if (this.position.distanceTo(fl.position) < 4.2 && !fl.stunnedMonster) {
        fl.stunnedMonster = true;
        this.stunFromFlare(4.5);
        audio.playMonsterGrowl(0.85, pan, false);
      }
    }

    if (this.stunTimer > 0) {
      this.playerInSight = false;
      this.stunTimer -= dt;
      posePatient(this, dt, 0, true);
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
      audio.playMonsterGrowl(Math.max(0.25, 1 - distToPlayer / 24), pan, !clear);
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

    const travel = Math.hypot(this.position.x - lastX, this.position.z - lastZ);
    if (posePatient(this, dt, travel)) {
      const prox = Math.max(0, 1 - distToPlayer / 24);
      if (prox > .04) audio.playMonsterStep(prox, pan, !clear);
    }

    this.growlTimer -= dt;
    if (this.growlTimer <= 0) {
      this.growlTimer = (this.state === 'CHASE' ? 3.5 : 7.0) + Math.random() * 5;
      const prox = Math.max(0, 1 - distToPlayer / 26);
      if (prox > 0.08) audio.playMonsterGrowl(prox, pan, !clear);
    }

    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.yaw;
    const catchDist = playerState.hidden ? (this.sawPlayerHide ? 1.55 : 0) : 1.22;
    const caught = catchDist > 0 && distToPlayer < catchDist && clear;

    return { distToPlayer, state: this.state, caught };
  }

  _followPath(speed, dt) {
    if (!this.path.length) return false;
    const nextCell = this.path[0];
    const tx = (nextCell.gx + 0.5) * CELL_SIZE;
    const tz = (nextCell.gz + 0.5) * CELL_SIZE;
    const d = Math.hypot(tx - this.position.x, tz - this.position.z);
    if (d < 0.25) {
      this.path.shift();
      return this.path.length > 0;
    }
    this._moveToward(tx, tz, speed, dt);
    return true;
  }

  _moveToward(tx, tz, speed, dt) {
    // A closed barrier delays pursuit; the creature must force it open.
    for (const door of this.doors || []) {
      if (door.openness < 0.85 &&
          Math.abs(this.position.x - door.position.x) < 1.75 &&
          Math.abs(this.position.z - door.position.z) < 2.2) {
        door.target = 1;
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
