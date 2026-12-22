import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { repoDir } from '@pokevidgen/core';

export type Job = { id: string; label: string; status: 'running' | 'done' | 'failed'; log: string[]; startedAt: number; teamId?: string };

/** Only these commands can be started from the dashboard; nothing from the request becomes an argument. */
export const JOBS = {
  'sync-all': { label: 'Sync all data (PokeAPI + Smogon)', steps: [['data:sync']] },
  'sync-encounters': { label: 'Sync encounters', steps: [['data:sync', '--only', 'encounters']] },
  'sync-species': { label: 'Sync species and sprites', steps: [['data:sync', '--only', 'species']] },
  'sync-sets': { label: 'Sync Smogon sets', steps: [['data:sync', '--only', 'sets']] },
  'voice-setup': { label: 'Set up voice (Python environment and about 500 MB of models)', steps: [['voice', 'setup']] },
  'import-gen1': {
    label: 'Re-import Gen 1 curated data from pokered',
    steps: ['learnsets', 'bosses', 'tms'].map((n) => ['--filter', '@pokevidgen/cli', 'exec', 'tsx', `src/curated/import-gen1-${n}.ts`]),
  },
} as const satisfies Record<string, { label: string; steps: ReadonlyArray<readonly string[]> }>;
export type JobName = keyof typeof JOBS;

export { isRenderMode, renderSteps, voicePreviewSteps, voiceSteps, type RenderMode } from '@pokevidgen/core';

/**
 * Turns a stream's chunks into whole lines. A chunk can end in the middle of a line, so the tail is held
 * until the next chunk (or `flush`) instead of being logged as a line of its own.
 */
export const lineSplitter = (onLine: (line: string) => void) => {
  let rest = '';
  return {
    push: (chunk: Buffer | string): void => {
      const parts = (rest + chunk.toString()).split(/\r?\n/);
      rest = parts.pop() ?? '';
      for (const line of parts) if (line.trim()) onLine(line);
    },
    flush: (): void => {
      if (rest.trim()) onLine(rest);
      rest = '';
    },
  };
};

export const isJobName = (s: string): s is JobName => s in JOBS;

/** `onFinish` runs when a job ends, so callers can drop caches built from data the job just changed. */
export const createJobs = (onFinish: () => void = () => {}) => {
  const jobs = new Map<string, Job>();

  const start = (name: JobName, teamId?: string): Job => startSteps(JOBS[name].label, JOBS[name].steps, teamId);

  const startSteps = (label: string, steps: ReadonlyArray<readonly string[]>, teamId?: string): Job => {
    const job: Job = { id: randomUUID(), label, status: 'running', log: [], startedAt: Date.now(), teamId };
    jobs.set(job.id, job);

    const run = (steps: ReadonlyArray<readonly string[]>): void => {
      const [step, ...rest] = steps;
      if (!step) { job.status = 'done'; onFinish(); return; }
      job.log.push(`$ pnpm ${step.join(' ')}`);
      const child = spawn('pnpm', [...step], { cwd: repoDir() });
      const out = lineSplitter((line) => job.log.push(line));
      const err = lineSplitter((line) => job.log.push(line));
      child.stdout.on('data', out.push);
      child.stderr.on('data', err.push);
      // A failed spawn emits 'error' and then 'close'; only the first one ends the step.
      let ended = false;
      const fail = (message: string) => {
        if (ended) return;
        ended = true;
        out.flush();
        err.flush();
        job.log.push(message);
        job.status = 'failed';
        onFinish();
      };
      child.on('error', (e) => fail(`error: ${e.message}`));
      child.on('close', (code) => {
        if (ended) return;
        if (code !== 0) return fail(`exited with code ${code}`);
        ended = true;
        out.flush();
        err.flush();
        run(rest);
      });
    };
    run(steps);
    return job;
  };

  return {
    start,
    startSteps,
    get: (id: string) => jobs.get(id),
    latest: (): Job | undefined => [...jobs.values()].at(-1),
    latestFor: (teamId: string): Job | undefined => [...jobs.values()].filter((j) => j.teamId === teamId).at(-1),
  };
};
export type Jobs = ReturnType<typeof createJobs>;
