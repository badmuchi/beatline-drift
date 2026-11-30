import { describe, it, expect } from 'vitest';
import { RaceEngine } from './RaceEngine';

describe('RaceEngine', () => {
  it('увеличивает комбо при перестроении в окно ритма', () => {
    const engine = new RaceEngine(120);
    engine.start(10.0);
    engine.registerBeat(10.5);

    const hit = engine.shiftLane(1, 10.58);
    expect(hit).toBe(true);
    expect(engine.combo).toBe(2);
    expect(engine.lane).toBe(2);
  });

  it('сбрасывает комбо при промахе по ритму', () => {
    const engine = new RaceEngine(120);
    engine.start(10.0);
    engine.registerBeat(10.5);
    engine.shiftLane(1, 10.52);

    const miss = engine.shiftLane(-1, 10.75);
    expect(miss).toBe(false);
    expect(engine.combo).toBe(1);
  });
});
