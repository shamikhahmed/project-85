/**
 * Claude connector (MCP over HTTP). Read-only. Strava data is left out on purpose: its API agreement
 * limits use with AI tools, and Strava has its own Claude connector for that.
 */
import { readDays } from './store';
import { mainSleep, today } from './today';
import { daysBetween, isDate, localDate } from './time';
import type { Env } from './types';

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26'];
const RANGE = {
  type: 'object',
  properties: { from: { type: 'string', description: 'First day, YYYY-MM-DD' }, to: { type: 'string', description: 'Last day, YYYY-MM-DD' } },
  required: ['from', 'to'],
  additionalProperties: false,
};
const READ = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };

export const TOOLS = [
  { name: 'get_today', title: 'Today at a glance', description: "Shamikh's recovery, sleep, load, steps, weight and body age for today, from his Fitbit Air and Project 85. Missing values are null, never zero.", inputSchema: { type: 'object', properties: {}, additionalProperties: false }, annotations: READ },
  { name: 'get_days', title: 'Daily numbers', description: 'Steps, resting heart rate, heart rate variability, cardio fitness, breathing rate and sleep for each day in a range, up to 90 days.', inputSchema: RANGE, annotations: READ },
  { name: 'get_workouts', title: 'Workouts', description: 'Workouts the band or iPhone recorded in a range of up to 90 days, with times, average heart rate, calories and distance.', inputSchema: RANGE, annotations: READ },
];

function range(args: unknown): { from: string; to: string } {
  const a = (args ?? {}) as { from?: unknown; to?: unknown };
  if (!isDate(a.from) || !isDate(a.to)) throw new Error('Give from and to as YYYY-MM-DD.');
  if (a.from > a.to) throw new Error('from must be on or before to.');
  if (daysBetween(a.from, a.to).length > 90) throw new Error('90 days at most.');
  return { from: a.from, to: a.to };
}

export async function runTool(env: Env, name: string, args: unknown): Promise<unknown> {
  if (name === 'get_today') return today(env);
  const { from, to } = range(args);
  const days = await readDays(env, from, to);
  if (name === 'get_days') {
    return {
      days: days.map((d) => {
        const s = mainSleep(d);
        const mins = (k: string) => (s?.stages.length ? Math.round(s.stages.filter((x) => x.stage === k).reduce((t, x) => t + (Date.parse(x.end) - Date.parse(x.start)) / 60_000, 0)) : null);
        return {
          date: d.date,
          steps: d.google?.steps ?? d.apple?.steps ?? null,
          active_kcal: d.google?.activeKcal ?? d.apple?.activeKcal ?? null,
          resting_heart_rate: d.google?.restingHr ?? d.apple?.restingHr ?? null,
          hrv_ms: d.google?.hrvMs ?? null,
          vo2_max: d.google?.vo2Max ?? d.apple?.vo2Max ?? null,
          breathing_rate: d.google?.breathing ?? null,
          sleep: s && { bedtime: s.start, wake: s.end, asleep_minutes: s.asleepMin, deep_minutes: mins('deep'), rem_minutes: mins('rem'), light_minutes: mins('light') },
        };
      }),
    };
  }
  if (name === 'get_workouts') return { workouts: days.flatMap((d) => (d.google?.workouts ?? d.apple?.workouts ?? []).map((w) => ({ date: d.date, ...w, id: undefined }))) };
  throw new Error(`No tool called ${name}.`);
}

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, any> };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export async function handleMcp(req: Request, env: Env): Promise<Response> {
  if (req.method === 'GET') return new Response(null, { status: 405, headers: { Allow: 'POST' } }); // no server-sent stream
  if (req.method === 'DELETE') return new Response(null, { status: 204 });
  if (req.method !== 'POST') return new Response(null, { status: 405 });
  let msg: Rpc | Rpc[];
  try {
    msg = await req.json();
  } catch {
    return json({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Not valid JSON' } }, 400);
  }
  const many = Array.isArray(msg);
  const answers = (await Promise.all((many ? (msg as Rpc[]) : [msg as Rpc]).map((m) => answer(m, env)))).filter((a) => a != null);
  if (!answers.length) return new Response(null, { status: 202 });
  return json(many ? answers : answers[0]);
}

async function answer(m: Rpc, env: Env): Promise<unknown> {
  if (m.id === undefined) return null; // a notification
  const ok = (result: unknown) => ({ jsonrpc: '2.0', id: m.id, result });
  switch (m.method) {
    case 'initialize': {
      const asked = String(m.params?.protocolVersion ?? '');
      return ok({
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'project-85', title: 'Project 85', version: '1.0.0' },
        instructions: `Read-only health data for one person. Today is ${localDate(Date.now(), env.TIME_ZONE)} in ${env.TIME_ZONE}. Null means not measured. Estimates, not medical advice.`,
      });
    }
    case 'ping':
      return ok({});
    case 'tools/list':
      return ok({ tools: TOOLS });
    case 'tools/call':
      try {
        const data = await runTool(env, String(m.params?.name), m.params?.arguments);
        return ok({ content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data });
      } catch (e) {
        return ok({ isError: true, content: [{ type: 'text', text: e instanceof Error ? e.message : 'Could not read that.' }] });
      }
    default:
      return { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: `Unknown method ${m.method}` } };
  }
}
