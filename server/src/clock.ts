import { DurableObject } from 'cloudflare:workers';
import { onTimer } from './app';
import type { Env } from './types';

export const EVERY = 30 * 60_000;

/** Wakes every 30 minutes and fetches new readings. It sets its next alarm first, so one bad run never stops it. */
export class Clock extends DurableObject<Env> {
  async start(): Promise<void> {
    if ((await this.ctx.storage.getAlarm()) == null) await this.ctx.storage.setAlarm(Date.now() + EVERY);
  }
  override async alarm(): Promise<void> {
    await this.ctx.storage.setAlarm(Date.now() + EVERY);
    try {
      await onTimer(this.env);
    } catch {
      /* The reason is kept in the status that the app shows. */
    }
  }
}
