import { DurableObject } from 'cloudflare:workers';
import { onTimer, pullAll } from './app';
import { nextStep, PIECE, type HistoryState } from './history';
import { pullGoogle } from './google';
import { addDays, localDate } from './time';
import type { Env } from './types';

export const EVERY = 30 * 60_000;
const SOON = 2_000;

/**
 * Does the fetching. It wakes every 30 minutes for new readings, and piece by piece for old ones.
 * It sets its next alarm first, so one bad run never stops it. One job per wake keeps each run small.
 */
export class Clock extends DurableObject<Env> {
  async start(): Promise<void> {
    if ((await this.ctx.storage.getAlarm()) == null) await this.ctx.storage.setAlarm(Date.now() + EVERY);
  }

  async pull(from: string, to: string): Promise<{ days: number; notes: string[] }> {
    await this.start();
    return pullAll(this.env, from, to);
  }

  /** Go back from today to the first reading there is. */
  async history(again: boolean): Promise<void> {
    const h = await this.ctx.storage.get<HistoryState>('history');
    if (h && !again && !(h.done && h.problem)) {
      if (!h.done) await this.ctx.storage.setAlarm(Date.now() + SOON);
      return;
    }
    await this.save({ next: localDate(Date.now(), this.env.TIME_ZONE), first: null, empty: 0, days: 0, done: false, problem: null, fails: 0, wait: 0, today: '', writes: 0 });
    await this.ctx.storage.setAlarm(Date.now() + SOON);
  }

  private async save(h: HistoryState): Promise<void> {
    await this.ctx.storage.put('history', h);
    await this.env.STORE.put('history', JSON.stringify({ first: h.first, reached: h.next, days: h.days, done: h.done, problem: h.problem }));
  }

  override async alarm(): Promise<void> {
    const now = Date.now();
    await this.ctx.storage.setAlarm(now + EVERY);
    const due = (await this.ctx.storage.get<number>('due')) ?? 0;
    let h = await this.ctx.storage.get<HistoryState>('history');
    if (now >= due - 5_000) {
      await this.ctx.storage.put('due', now + EVERY);
      try {
        await onTimer(this.env, now);
      } catch {
        /* The reason is kept in the status that the app shows. */
      }
    } else if (h && !h.done && now >= h.wait) {
      const from = addDays(h.next, -(PIECE - 1));
      const got = await pullGoogle(this.env, from, h.next, { old: true }).then(
        (r) => ({ ...r, error: null }),
        (e: unknown) => ({ days: 0, any: false, first: null, notes: [], error: e instanceof Error ? e.message : 'failed' }),
      );
      h = nextStep(h, got, Date.now());
      await this.save(h);
    }
    if (h && !h.done) await this.ctx.storage.setAlarm(Math.max(Date.now() + SOON, h.wait));
    else await this.ctx.storage.setAlarm((await this.ctx.storage.get<number>('due')) ?? now + EVERY);
  }
}
