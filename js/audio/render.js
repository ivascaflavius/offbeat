// Renders the loop to samples with the same code that plays it live.
import { secondsPerTick } from '../state/project.js';
import { Performer } from './performer.js';

const TAIL = 4.5; // seconds for reverb and echo to settle
const CHUNK = 0.5;
const AHEAD = 0.1;

/**
 * One pass of the loop that repeats without a gap. The loop is played for a few seconds first,
 * so the echo and reverb from the end of the loop are already ringing at its start.
 */
export async function renderLoop(project, sampleRate = 44100) {
  const { length } = project.loop;
  const loopSeconds = length * secondsPerTick(project.bpm);
  const warmUp = Math.ceil(TAIL / loopSeconds);
  const skip = Math.round(warmUp * loopSeconds * sampleRate);
  const frames = Math.round(loopSeconds * sampleRate);

  const ctx = new OfflineAudioContext(2, skip + frames, sampleRate);
  const performer = new Performer(ctx, project);
  const perTick = secondsPerTick(project.bpm);
  const end = (warmUp + 1) * length;
  let done = 0;
  const scheduleUntil = (seconds) => {
    const to = Math.min(end, Math.ceil(seconds / perTick));
    if (to <= done) return;
    performer.schedule(project, done, to, (tick) => tick * perTick, { skipMuted: true });
    done = to;
  };
  if (ctx.suspend) {
    // Pause every half second to add the next notes, so waiting notes don't slow the render down.
    const total = (skip + frames) / sampleRate;
    scheduleUntil(CHUNK + AHEAD);
    for (let t = CHUNK; t < total; t += CHUNK) {
      ctx.suspend(t).then(() => { scheduleUntil(t + CHUNK + AHEAD); ctx.resume(); });
    }
  } else {
    scheduleUntil(Infinity);
  }
  const buffer = await ctx.startRendering();
  return [0, 1].map((ch) => buffer.getChannelData(ch).slice(skip, skip + frames));
}
