export type GameStatus = 'IDLE' | 'RUNNING' | 'PAUSED' | 'GAMEOVER';
export type ObstacleKind = 'SOLID' | 'BREAKABLE' | 'LASER';
export type PickupKind = 'ORB' | 'SHIELD' | 'BOOST';
export type CarId = 'PULSE' | 'PHANTOM' | 'TITAN';

export interface CarSpec {
  id: CarId;
  name: string;
  tagline: string;
  rhythmToleranceSec: number;
  scoreMultiplier: number;
  magnetRange: number;
  autoShieldAtCombo: number | null;
}

export const CARS: Record<CarId, CarSpec> = {
  PULSE: {
    id: 'PULSE',
    name: 'PULSE-01',
    tagline: 'Баланс • Окно ±145мс',
    rhythmToleranceSec: 0.145,
    scoreMultiplier: 1.0,
    magnetRange: 0,
    autoShieldAtCombo: null,
  },
  PHANTOM: {
    id: 'PHANTOM',
    name: 'PHANTOM-X',
    tagline: 'Магнит сфер • Очки x1.5 • ±110мс',
    rhythmToleranceSec: 0.11,
    scoreMultiplier: 1.5,
    magnetRange: 1.2,
    autoShieldAtCombo: null,
  },
  TITAN: {
    id: 'TITAN',
    name: 'TITAN-V8',
    tagline: 'Щит на x6 • Широкий бит ±185мс',
    rhythmToleranceSec: 0.185,
    scoreMultiplier: 0.9,
    magnetRange: 0,
    autoShieldAtCombo: 6,
  },
};

export interface StageConfig {
  name: string;
  minScore: number;
  bpm: number;
  primaryColor: string;
  secondaryColor: string;
  bgColor: string;
}

export const STAGES: readonly StageConfig[] = [
  {
    name: 'STAGE 1 • CHILL GROOVE',
    minScore: 0,
    bpm: 112,
    primaryColor: '#64ffda',
    secondaryColor: '#b388ff',
    bgColor: '#141622',
  },
  {
    name: 'STAGE 2 • NIGHT SYNTH',
    minScore: 1500,
    bpm: 128,
    primaryColor: '#b388ff',
    secondaryColor: '#ff80ab',
    bgColor: '#1a1325',
  },
  {
    name: 'STAGE 3 • HYPER DNB',
    minScore: 4000,
    bpm: 146,
    primaryColor: '#ff9e80',
    secondaryColor: '#ffd180',
    bgColor: '#21151a',
  },
];

export interface Obstacle {
  lane: number;
  y: number;
  kind: ObstacleKind;
}

export interface PickupItem {
  lane: number;
  visualLane: number;
  y: number;
  kind: PickupKind;
}

export interface TrailPoint {
  x: number;
  y: number;
  alpha: number;
  color: string;
}

export interface Particle {
  laneX: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

export interface FeedbackBanner {
  text: string;
  color: string;
  alpha: number;
}

export class RaceEngine {
  public status: GameStatus = 'IDLE';
  public selectedCar: CarSpec = CARS.PULSE;

  public lane = 1;
  public visualX = 1;
  public driftAngle = 0;

  public jumpZ = 0;
  private jumpVelocity = 0;

  public hasShield = false;
  public boostTimer = 0;

  public score = 0;
  public combo = 1;
  public maxCombo = 1;
  public readonly baseSpeed = 400;

  public currentStageIndex = 0;
  public obstacles: Obstacle[] = [];
  public pickups: PickupItem[] = [];
  public trail: TrailPoint[] = [];
  public particles: Particle[] = [];

  public beatPulse = 0;
  public beatProgress = 0;
  public screenShake = 0;
  public feedback: FeedbackBanner = { text: '', color: '#64ffda', alpha: 0 };

  private spawnTimer = 0;
  private trailTimer = 0;
  private lastBeatTimestamp = 0;

  public get stage(): StageConfig {
    return STAGES[this.currentStageIndex];
  }

  public get beatDuration(): number {
    return 60 / this.stage.bpm;
  }

  public selectCar(carId: CarId): void {
    this.selectedCar = CARS[carId];
  }

  public start(nowSec: number): void {
    this.status = 'RUNNING';
    this.lane = 1;
    this.visualX = 1;
    this.driftAngle = 0;
    this.jumpZ = 0;
    this.jumpVelocity = 0;
    this.hasShield = false;
    this.boostTimer = 0;
    this.score = 0;
    this.combo = 1;
    this.maxCombo = 1;
    this.currentStageIndex = 0;
    this.obstacles = [];
    this.pickups = [];
    this.trail = [];
    this.particles = [];
    this.spawnTimer = 0.4;
    this.beatPulse = 0;
    this.beatProgress = 0;
    this.screenShake = 0;
    this.feedback.alpha = 0;
    this.lastBeatTimestamp = nowSec;
  }

  public togglePause(nowSec: number): GameStatus {
    if (this.status === 'RUNNING') {
      this.status = 'PAUSED';
    } else if (this.status === 'PAUSED') {
      this.status = 'RUNNING';
      this.lastBeatTimestamp = nowSec;
    }
    return this.status;
  }

  public registerBeat(nowSec: number): void {
    this.lastBeatTimestamp = nowSec;
    this.beatPulse = 1.0;
  }

  public shiftLane(direction: -1 | 1, nowSec: number): boolean | null {
    if (this.status !== 'RUNNING') return null;

    const target = Math.max(0, Math.min(2, this.lane + direction));
    if (target === this.lane) return null;

    this.lane = target;
    this.driftAngle = direction * 0.38;

    return this.evaluateRhythmAction(nowSec, 'В ТАКТ!');
  }

  public jump(nowSec: number): boolean | null {
    if (this.status !== 'RUNNING' || this.jumpZ > 0.02) return null;

    this.jumpVelocity = 3.6;
    return this.evaluateRhythmAction(nowSec, 'BEAT JUMP!');
  }

  private evaluateRhythmAction(nowSec: number, label: string): boolean {
    const dur = this.beatDuration;
    const elapsed = Math.max(0, (nowSec - this.lastBeatTimestamp) % dur);
    const distanceToBeat = Math.min(elapsed, dur - elapsed);
    const isPerfect = distanceToBeat <= this.selectedCar.rhythmToleranceSec;

    if (isPerfect) {
      this.combo = Math.min(8, this.combo + 1);
      this.maxCombo = Math.max(this.maxCombo, this.combo);
      this.score += Math.round(50 * this.combo * this.selectedCar.scoreMultiplier);

      if (
        this.selectedCar.autoShieldAtCombo !== null &&
        this.combo >= this.selectedCar.autoShieldAtCombo &&
        !this.hasShield
      ) {
        this.hasShield = true;
        this.triggerFeedback('ЩИТ АКТИВИРОВАН!', '#40c4ff');
      } else {
        this.triggerFeedback(`${label} x${this.combo}`, this.stage.primaryColor);
      }
    } else {
      this.combo = 1;
      this.triggerFeedback('МИМО РИТМА', '#ff9e80');
    }

    return isPerfect;
  }

  public update(
    dt: number,
    viewportHeight: number,
    nowSec: number
  ): { stageChanged: boolean; pickedUp: PickupKind | null } {
    if (this.status !== 'RUNNING') {
      return { stageChanged: false, pickedUp: null };
    }

    let stageChanged = false;
    let pickedUp: PickupKind | null = null;

    const nextIdx = this.currentStageIndex + 1;
    if (nextIdx < STAGES.length && this.score >= STAGES[nextIdx].minScore) {
      this.currentStageIndex = nextIdx;
      stageChanged = true;
      this.screenShake = 10;
      this.triggerFeedback(this.stage.name, this.stage.secondaryColor);
    }

    this.boostTimer = Math.max(0, this.boostTimer - dt);
    const boostMult = this.boostTimer > 0 ? 1.35 : 1.0;
    const speedMultiplier = (1 + this.currentStageIndex * 0.15) * boostMult;
    const currentSpeed = (this.baseSpeed + this.combo * 40) * speedMultiplier;

    this.score += currentSpeed * dt * 0.05 * this.combo * this.selectedCar.scoreMultiplier;

    this.visualX += (this.lane - this.visualX) * Math.min(1, dt * 16);
    this.driftAngle *= Math.pow(0.05, dt);

    if (this.jumpZ > 0 || this.jumpVelocity > 0) {
      this.jumpZ += this.jumpVelocity * dt;
      this.jumpVelocity -= 11.5 * dt;
      if (this.jumpZ <= 0) {
        this.jumpZ = 0;
        this.jumpVelocity = 0;
      }
    }

    this.beatPulse = Math.max(0, this.beatPulse - dt * 3.2);
    const elapsedSinceBeat = Math.max(0, nowSec - this.lastBeatTimestamp);
    this.beatProgress = Math.min(1, elapsedSinceBeat / this.beatDuration);
    this.screenShake = Math.max(0, this.screenShake - dt * 28);
    this.feedback.alpha = Math.max(0, this.feedback.alpha - dt * 1.3);

    // Неоновый шлейф
    this.trailTimer -= dt;
    if (this.trailTimer <= 0) {
      this.trailTimer = 0.025;
      this.trail.push({
        x: this.visualX,
        y: viewportHeight - 130 - this.jumpZ * 28,
        alpha: 0.45,
        color:
          this.boostTimer > 0
            ? '#ffffff'
            : this.combo >= 4
            ? this.stage.secondaryColor
            : this.stage.primaryColor,
      });
    }
    for (let i = this.trail.length - 1; i >= 0; i--) {
      this.trail[i].y += currentSpeed * dt * 0.5;
      this.trail[i].alpha -= dt * 1.8;
      if (this.trail[i].alpha <= 0) this.trail.splice(i, 1);
    }

    // Спавн объектов
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnWave();
      this.spawnTimer = Math.max(0.52, (1.22 - this.combo * 0.05) / (1 + this.currentStageIndex * 0.15));
    }

    const playerY = viewportHeight - 130;
    const isOverdrive = this.combo >= 4 || this.boostTimer > 0;
    const isAirborne = this.jumpZ > 0.22;

    // Сбор бонусов (ORB, SHIELD, BOOST) + магнит Phantom
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const item = this.pickups[i];
      item.y += currentSpeed * dt;

      if (
        item.kind === 'ORB' &&
        this.selectedCar.magnetRange > 0 &&
        Math.abs(item.y - playerY) < 170 &&
        Math.abs(item.visualLane - this.visualX) <= this.selectedCar.magnetRange
      ) {
        item.visualLane += (this.visualX - item.visualLane) * Math.min(1, dt * 10);
      }

      const sameLane = Math.abs(this.visualX - item.visualLane) < 0.38;
      const yOverlap = Math.abs(item.y - playerY) < 44;

      if (sameLane && yOverlap) {
        pickedUp = item.kind;
        if (item.kind === 'ORB') {
          this.combo = Math.min(8, this.combo + 1);
          this.maxCombo = Math.max(this.maxCombo, this.combo);
          this.score += Math.round(200 * this.selectedCar.scoreMultiplier);
          this.spawnExplosion(item.visualLane, item.y, '#ffd180');
          this.triggerFeedback('ORB +200!', '#ffd180');
        } else if (item.kind === 'SHIELD') {
          this.hasShield = true;
          this.score += 100;
          this.spawnExplosion(item.visualLane, item.y, '#40c4ff');
          this.triggerFeedback('ЩИТ ПОЛУЧЕН!', '#40c4ff');
        } else if (item.kind === 'BOOST') {
          this.boostTimer = 2.6;
          this.score += 150;
          this.screenShake = 6;
          this.spawnExplosion(item.visualLane, item.y, '#64ffda');
          this.triggerFeedback('TURBO BOOST!', '#64ffda');
        }
        this.pickups.splice(i, 1);
        continue;
      }
      if (item.y > viewportHeight + 60) this.pickups.splice(i, 1);
    }

    // Коллизии с препятствиями
    for (let i = this.obstacles.length - 1; i >= 0; i--) {
      const obs = this.obstacles[i];
      obs.y += currentSpeed * dt;

      const sameLane = Math.abs(this.visualX - obs.lane) < 0.35;
      const yOverlap = Math.abs(obs.y - playerY) < 38;

      if (sameLane && yOverlap) {
        if (obs.kind === 'LASER' && isAirborne) {
          continue;
        }

        if (isOverdrive && obs.kind === 'BREAKABLE') {
          this.score += 150;
          this.screenShake = 8;
          this.spawnExplosion(obs.lane, obs.y, this.stage.secondaryColor);
          this.obstacles.splice(i, 1);
          continue;
        }

        if (this.hasShield) {
          this.hasShield = false;
          this.screenShake = 12;
          this.spawnExplosion(obs.lane, obs.y, '#40c4ff');
          this.triggerFeedback('ЩИТ СПАС!', '#40c4ff');
          this.obstacles.splice(i, 1);
          continue;
        }

        this.status = 'GAMEOVER';
        this.screenShake = 16;
        this.spawnExplosion(this.visualX, playerY, '#ff9e80');
        return { stageChanged, pickedUp };
      }

      if (obs.y > viewportHeight + 60) {
        this.obstacles.splice(i, 1);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt * 2.2;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    return { stageChanged, pickedUp };
  }

  private triggerFeedback(text: string, color: string): void {
    this.feedback = { text, color, alpha: 1.0 };
  }

  private spawnWave(): void {
    const blockedLane = Math.floor(Math.random() * 3);
    const roll = Math.random();
    const kind: ObstacleKind =
      roll < 0.3 ? 'LASER' : roll < 0.72 ? 'BREAKABLE' : 'SOLID';

    this.obstacles.push({
      lane: blockedLane,
      y: -50,
      kind,
    });

    const freeLanes = [0, 1, 2].filter((l) => l !== blockedLane);
    const itemRoll = Math.random();
    if (itemRoll > 0.5) {
      const itemLane = freeLanes[Math.floor(Math.random() * freeLanes.length)];
      const pickupKind: PickupKind =
        itemRoll > 0.9 && !this.hasShield
          ? 'SHIELD'
          : itemRoll > 0.8
          ? 'BOOST'
          : 'ORB';
      this.pickups.push({
        lane: itemLane,
        visualLane: itemLane,
        y: -50,
        kind: pickupKind,
      });
    } else if (this.combo >= 3 && Math.random() > 0.45) {
      this.obstacles.push({
        lane: freeLanes[0],
        y: -50,
        kind: 'BREAKABLE',
      });
    }
  }

  private spawnExplosion(lanePos: number, y: number, color: string): void {
    for (let i = 0; i < 18; i++) {
      const angle = (Math.PI * 2 * i) / 18;
      const speed = 80 + Math.random() * 180;
      this.particles.push({
        laneX: lanePos,
        x: 0,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1.0,
        color,
      });
    }
  }
}
