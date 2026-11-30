import { RaceEngine } from '../core/RaceEngine';

export class CanvasRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly engine: RaceEngine;
  private roadOffset = 0;

  public width = 0;
  public height = 0;

  constructor(canvas: HTMLCanvasElement, engine: RaceEngine) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('2D Canvas context is unavailable');
    this.ctx = context;
    this.engine = engine;
  }

  public resize(): void {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = rect.width * dpr;
    this.canvas.height = rect.height * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = rect.width;
    this.height = rect.height;
  }

  public render(dt: number, highScore: number): void {
    const { ctx, width: w, height: h, engine } = this;
    const stage = engine.stage;
    const laneWidth = w / 3;

    ctx.save();

    if (engine.screenShake > 0.2) {
      const sx = (Math.random() - 0.5) * engine.screenShake;
      const sy = (Math.random() - 0.5) * engine.screenShake;
      ctx.translate(sx, sy);
    }

    ctx.fillStyle = stage.bgColor;
    ctx.fillRect(0, 0, w, h);

    if (engine.beatPulse > 0) {
      ctx.strokeStyle = stage.primaryColor;
      ctx.globalAlpha = engine.beatPulse * 0.4;
      ctx.lineWidth = 10 * engine.beatPulse;
      ctx.strokeRect(0, 0, w, h);
      ctx.globalAlpha = 1;
    }

    const speed = engine.status === 'RUNNING' ? engine.baseSpeed + engine.combo * 40 : 120;
    if (engine.status !== 'PAUSED') {
      this.roadOffset = (this.roadOffset + speed * dt) % 60;
    }

    ctx.strokeStyle = 'rgba(168, 178, 209, 0.14)';
    ctx.lineWidth = 2;
    for (let i = 1; i < 3; i++) {
      ctx.beginPath();
      ctx.setLineDash([28, 32]);
      ctx.lineDashOffset = -this.roadOffset;
      ctx.moveTo(laneWidth * i, 0);
      ctx.lineTo(laneWidth * i, h);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Метроном-прицел
    const barY = h - 42;
    const barW = w - 48;
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(24, barY, barW, 6);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(w / 2 - 2, barY - 4, 4, 14);

    const offset = (barW / 2) * (1 - engine.beatProgress);
    ctx.fillStyle = engine.combo >= 4 ? stage.secondaryColor : stage.primaryColor;
    ctx.fillRect(w / 2 - offset - 4, barY - 2, 8, 10);
    ctx.fillRect(w / 2 + offset - 4, barY - 2, 8, 10);

    // Неоновый шлейф
    for (const t of engine.trail) {
      const tx = t.x * laneWidth + laneWidth / 2;
      ctx.fillStyle = t.color;
      ctx.globalAlpha = Math.max(0, t.alpha * 0.5);
      ctx.beginPath();
      ctx.roundRect(tx - 14, t.y - 20, 28, 40, 8);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Бонусы (ORB, SHIELD, BOOST)
    for (const item of engine.pickups) {
      const ix = item.visualLane * laneWidth + laneWidth / 2;
      ctx.save();
      if (item.kind === 'ORB') {
        ctx.shadowColor = '#ffd180';
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#ffd180';
        ctx.beginPath();
        ctx.arc(ix, item.y, 11 + engine.beatPulse * 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.kind === 'SHIELD') {
        ctx.shadowColor = '#40c4ff';
        ctx.shadowBlur = 14;
        ctx.strokeStyle = '#40c4ff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ix, item.y, 13, 0, Math.PI * 2);
        ctx.stroke();
      } else if (item.kind === 'BOOST') {
        ctx.shadowColor = '#64ffda';
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#64ffda';
        ctx.beginPath();
        ctx.moveTo(ix, item.y - 14);
        ctx.lineTo(ix + 12, item.y + 10);
        ctx.lineTo(ix, item.y + 4);
        ctx.lineTo(ix - 12, item.y + 10);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Препятствия
    for (const obs of engine.obstacles) {
      const cx = obs.lane * laneWidth + laneWidth / 2;
      const boxW = laneWidth * 0.66;

      if (obs.kind === 'LASER') {
        ctx.save();
        ctx.shadowColor = '#64ffda';
        ctx.shadowBlur = 12;
        ctx.fillStyle = '#64ffda';
        ctx.fillRect(cx - boxW / 2, obs.y - 5, boxW, 10);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(cx - boxW / 2 + 6, obs.y - 2, boxW - 12, 4);
        ctx.restore();
      } else {
        const boxH = 34;
        const isBreakable = obs.kind === 'BREAKABLE';
        ctx.fillStyle = isBreakable ? 'rgba(179, 136, 255, 0.24)' : 'rgba(255, 158, 128, 0.28)';
        ctx.strokeStyle = isBreakable ? stage.secondaryColor : '#ff9e80';
        ctx.lineWidth = 2;

        ctx.beginPath();
        ctx.roundRect(cx - boxW / 2, obs.y - boxH / 2, boxW, boxH, 8);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Болид игрока
    const carX = engine.visualX * laneWidth + laneWidth / 2;
    const carY = h - 130 - engine.jumpZ * 35;
    const jumpScale = 1 + engine.jumpZ * 0.35;
    const isOverdrive = engine.combo >= 4 || engine.boostTimer > 0;

    ctx.save();
    ctx.translate(carX, carY);
    ctx.scale(jumpScale, jumpScale);
    ctx.rotate(engine.driftAngle);
    ctx.shadowColor = isOverdrive ? stage.secondaryColor : stage.primaryColor;
    ctx.shadowBlur = isOverdrive ? 24 : 14;

    ctx.fillStyle = isOverdrive ? stage.secondaryColor : stage.primaryColor;
    ctx.beginPath();
    ctx.roundRect(-18, -32, 36, 64, 10);
    ctx.fill();

    ctx.fillStyle = '#12131a';
    ctx.beginPath();
    ctx.roundRect(-13, -14, 26, 20, 4);
    ctx.fill();

    // Силовое поле щита вокруг болида
    if (engine.hasShield) {
      ctx.strokeStyle = '#40c4ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, 44 + engine.beatPulse * 3, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    // Частицы
    for (const p of engine.particles) {
      const baseX = p.laneX * laneWidth + laneWidth / 2;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.beginPath();
      ctx.arc(baseX + p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // HUD
    ctx.fillStyle = '#e6f1ff';
    ctx.font = '700 22px -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`${Math.floor(engine.score)}`, 20, 38);

    ctx.font = '500 11px -apple-system, sans-serif';
    ctx.fillStyle = '#8892b0';
    ctx.fillText(`РЕКОРД: ${highScore} • ${stage.bpm} BPM`, 20, 56);

    ctx.textAlign = 'right';
    ctx.font = '700 18px -apple-system, sans-serif';
    ctx.fillStyle = isOverdrive ? stage.secondaryColor : stage.primaryColor;
    ctx.fillText(`x${engine.combo} ${isOverdrive ? 'OVERDRIVE' : ''}`, w - 20, 38);

    ctx.font = '600 11px -apple-system, sans-serif';
    ctx.fillStyle = '#8892b0';
    ctx.fillText(engine.selectedCar.name, w - 20, 56);

    if (engine.feedback.alpha > 0) {
      ctx.save();
      ctx.globalAlpha = engine.feedback.alpha;
      ctx.fillStyle = engine.feedback.color;
      ctx.font = '700 16px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(engine.feedback.text, w / 2, carY - 62);
      ctx.restore();
    }

    if (engine.status === 'PAUSED') {
      ctx.fillStyle = 'rgba(18, 19, 26, 0.75)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#64ffda';
      ctx.font = '700 26px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('ПАУЗА', w / 2, h / 2);
      ctx.font = '500 13px -apple-system, sans-serif';
      ctx.fillStyle = '#a8b2d1';
      ctx.fillText('Нажми P или Esc чтобы продолжить', w / 2, h / 2 + 28);
    }

    ctx.restore();
  }
}
