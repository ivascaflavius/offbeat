// Renders music to samples with the same code that plays it live.
import { secondsPerTick, songEnd } from '../state/project.js';
import { Performer } from './performer.js';

const TAIL = 4.5; // seconds for reverb and echo to fade
const CHUNK = 0.5;
const AHEAD = 0.1;

/** Play stretches of the song one after another. Returns the whole recording as an AudioBuffer. */
async function record(project, stretches, frames, sampleRate, onProgress) {
  const ctx = new OfflineAudioContext(2, frames, sampleRate);
  const performer = new Performer(ctx, project);
  const perTick = secondsPerTick(project.bpm);
  const total = frames / sampleRate;
  let i = 0;
  let done = stretches[0].from;
  let base = 0; // when the current stretch began

  const scheduleUntil = (seconds) => {
    while (i < stretches.length) {
      const { from, to, cut } = stretches[i];
      const start = base;
      const options = { limit: cut ? to : Infinity, skipMuted: true };
      if (start > seconds) return;
      if (done === from) performer.enter(project, from, start, options);
      const until = Math.min(to, Math.ceil(from + (seconds - start) / perTick));
      if (until > done) performer.schedule(project, done, until, (tick) => start + (tick - from) * perTick, options);
      done = Math.max(done, until);
      if (done < to) return;
      base += (to - from) * perTick;
      i++;
      done = stretches[i]?.from;
    }
  };

  if (ctx.suspend) {
    // Pause every half second to add the next notes, so waiting notes don't slow the render down.
    scheduleUntil(CHUNK + AHEAD);
    for (let t = CHUNK; t < total; t += CHUNK) {
      ctx.suspend(t).then(() => {
        scheduleUntil(t + CHUNK + AHEAD);
        onProgress?.(t / total);
        ctx.resume();
      });
    }
  } else {
    scheduleUntil(Infinity);
  }
  return ctx.startRendering();
}

/**
 * One pass of the loop region that repeats without a gap. The region is played for a few seconds
 * first, so the echo and reverb from its end are already ringing at its start.
 */
export async function renderLoop(project, sampleRate = 44100, onProgress) {
  const { start, length } = project.loop;
  const seconds = length * secondsPerTick(project.bpm);
  const warmUp = Math.ceil(TAIL / seconds);
  const skip = Math.round(warmUp * seconds * sampleRate);
  const frames = Math.round(seconds * sampleRate);
  const pass = { from: start, to: start + length, cut: true };
  const buffer = await record(project, Array(warmUp + 1).fill(pass), skip + frames, sampleRate, onProgress);
  return [0, 1].map((ch) => buffer.getChannelData(ch).subarray(skip, skip + frames));
}

/** The whole song from bar 1, with room at the end for the last echoes. */
export async function renderSong(project, sampleRate = 44100, onProgress) {
  const end = songEnd(project);
  const frames = Math.ceil((end * secondsPerTick(project.bpm) + TAIL) * sampleRate);
  const buffer = await record(project, [{ from: 0, to: end, cut: false }], frames, sampleRate, onProgress);
  const fade = sampleRate;
  return [0, 1].map((ch) => {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < fade; i++) data[frames - 1 - i] *= i / fade;
    return data;
  });
}
