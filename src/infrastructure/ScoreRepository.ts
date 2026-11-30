import type { Result } from '../core/Result';
import { ok, err } from '../core/Result';

export class ScoreRepository {
  private readonly storageKey: string;

  constructor(storageKey = 'beatline_highscore_v1') {
    this.storageKey = storageKey;
  }

  public getHighScore(): Result<number, Error> {
    try {
      const raw = window.localStorage.getItem(this.storageKey);
      const parsed = raw ? parseInt(raw, 10) : 0;
      return ok(Number.isNaN(parsed) ? 0 : parsed);
    } catch (e) {
      return err(e instanceof Error ? e : new Error('Storage read failed'));
    }
  }

  public saveHighScore(score: number): Result<number, Error> {
    try {
      const currentRes = this.getHighScore();
      const current = currentRes.ok ? currentRes.value : 0;
      const best = Math.max(Math.floor(score), current);
      window.localStorage.setItem(this.storageKey, String(best));
      return ok(best);
    } catch (e) {
      return err(e instanceof Error ? e : new Error('Storage write failed'));
    }
  }
}
