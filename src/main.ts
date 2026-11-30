import './style.css';
import type { CarId } from './core/RaceEngine';
import { RaceEngine, STAGES } from './core/RaceEngine';
import { ScoreRepository } from './infrastructure/ScoreRepository';
import { SynthAudioEngine } from './infrastructure/SynthAudioEngine';
import { CanvasRenderer } from './presentation/CanvasRenderer';
import { InputController } from './presentation/InputController';

const canvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
const overlay = document.getElementById('ui-overlay') as HTMLDivElement;
const titleEl = document.getElementById('overlay-title') as HTMLHeadingElement;
const descEl = document.getElementById('overlay-desc') as HTMLParagraphElement;
const startBtn = document.getElementById('start-btn') as HTMLButtonElement;
const carCards = document.querySelectorAll<HTMLDivElement>('.car-card');

const repo = new ScoreRepository();
const audio = new SynthAudioEngine(STAGES[0].bpm);
const engine = new RaceEngine();
const renderer = new CanvasRenderer(canvas, engine);

const initialScoreRes = repo.getHighScore();
let highScore = initialScoreRes.ok ? initialScoreRes.value : 0;
let lastTime = performance.now();

window.addEventListener('resize', () => renderer.resize());
renderer.resize();

carCards.forEach((card) => {
  card.addEventListener('click', () => {
    carCards.forEach((c) => c.classList.remove('active'));
    card.classList.add('active');
    const id = card.dataset.car as CarId;
    engine.selectCar(id);
  });
});

new InputController(
  canvas,
  (dir) => {
    const nowSec = performance.now() / 1000;
    const hit = engine.shiftLane(dir, nowSec);
    if (hit !== null) {
      audio.playShiftFx(hit);
    }
  },
  () => {
    const nowSec = performance.now() / 1000;
    const hit = engine.jump(nowSec);
    if (hit !== null) {
      audio.playShiftFx(hit);
    }
  },
  () => {
    const nowSec = performance.now() / 1000;
    const status = engine.togglePause(nowSec);
    if (status === 'PAUSED') {
      audio.pause();
    } else if (status === 'RUNNING') {
      audio.resume(() => engine.registerBeat(performance.now() / 1000));
    }
  }
);

startBtn.addEventListener('click', () => {
  overlay.classList.add('hidden');
  const nowSec = performance.now() / 1000;
  engine.start(nowSec);
  audio.start(engine.stage.bpm, () => engine.registerBeat(performance.now() / 1000));
});

function loop(now: number): void {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  const nowSec = now / 1000;
  lastTime = now;

  const prevStatus = engine.status;
  const { stageChanged, pickedUp } = engine.update(dt, renderer.height, nowSec);

  audio.setOverdrive(engine.combo >= 4 || engine.boostTimer > 0);

  if (stageChanged) {
    audio.setStage(engine.stage.bpm, engine.currentStageIndex);
  }

  if (pickedUp !== null && engine.status === 'RUNNING') {
    audio.playPickupFx(pickedUp);
  }

  if (prevStatus === 'RUNNING' && engine.status === 'GAMEOVER') {
    audio.stop();
    const saved = repo.saveHighScore(engine.score);
    if (saved.ok) highScore = saved.value;

    titleEl.textContent = 'ЗАЕЗД ОКОНЧЕН';
    descEl.innerHTML = `Счёт: <b>${Math.floor(engine.score)}</b> • Макс. комбо: <b>x${engine.maxCombo}</b><br>Стадия: <b>${engine.stage.name}</b> • Рекорд: <b>${highScore}</b>`;
    startBtn.textContent = 'ЕЩЁ РАЗ';
    overlay.classList.remove('hidden');
  }

  renderer.render(dt, highScore);
  requestAnimationFrame(loop);
}

requestAnimationFrame(loop);
