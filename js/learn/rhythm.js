// The rhythm trainer's timing: what to tap, and how a set of taps is judged. No screen, no sound.

export const ON_TIME = 40; // ms either side
export const CLOSE = 80;
export const TEMPOS = [90, 100, 112, 124, 136];
export const COUNT_IN = 1; // bars of clicks
export const LISTEN = 1; // bars in which the pattern is played for you
export const TAP = 4; // bars you play yourself

/** Steps are sixteenths, 0 to 15. `quiet` are the bars where the click drops out in faster rounds. */
export const LEVELS = [
  { id: 'pulse', name: 'Steady pulse', about: 'Tap with every kick.', steps: [0, 4, 8, 12] },
  { id: 'backbeat', name: 'Clap on 2 and 4', about: 'Tap only where the crowd claps.', steps: [4, 12] },
  { id: 'offbeat', name: 'Off-beats', about: 'Tap exactly between the kicks.', steps: [2, 6, 10, 14] },
  { id: 'eighths', name: 'Eighth notes', about: 'Two even taps for every kick.', steps: [0, 2, 4, 6, 8, 10, 12, 14] },
  { id: 'syncopation', name: 'Three, three, two', about: 'The pattern behind many trance melodies.', steps: [0, 3, 6, 8, 11, 14] },
  { id: 'sixteenths', name: 'Sixteenth notes', about: 'Four quick taps, then a rest.', steps: [0, 1, 2, 3, 8, 9, 10, 11] },
];

export const stepSeconds = (bpm) => 60 / bpm / 4;

/** Every sound and target of a round, in seconds from its start. */
export function planRound(level, bpm) {
  const step = stepSeconds(bpm);
  const bar = step * 16;
  const clicks = [];
  const examples = [];
  const targets = [];
  // Faster rounds take the click away for a bar, so you have to hold the beat yourself.
  const fades = bpm > TEMPOS[1];
  for (let b = 0; b < COUNT_IN + LISTEN + TAP; b++) {
    const mine = b - COUNT_IN - LISTEN;
    const silent = fades && (mine === 1 || mine === 3);
    if (!silent) for (const s of [0, 4, 8, 12]) clicks.push({ time: b * bar + s * step, strong: s === 0 });
    if (b < COUNT_IN) continue;
    for (const s of level.steps) (mine < 0 ? examples : targets).push(b * bar + s * step);
  }
  return { clicks, examples, targets, step, bar, seconds: (COUNT_IN + LISTEN + TAP) * bar };
}

export function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** How early (negative) or late a tap is against the nearest of evenly spaced clicks. */
export function calibrate(taps, clicks) {
  const gap = clicks[1] - clicks[0];
  const offsets = [];
  // The first four clicks are for finding the beat.
  for (const click of clicks.slice(4)) {
    // Delay only ever makes taps late, so look further after the click than before it.
    const near = taps.filter((t) => t - click > -gap * 0.3 && t - click < gap * 0.7);
    if (near.length) offsets.push(near.reduce((a, b) => (Math.abs(b - click) < Math.abs(a - click) ? b : a)) - click);
  }
  if (offsets.length < 8) return null;
  const middle = median(offsets);
  const spread = median(offsets.map((o) => Math.abs(o - middle)));
  return spread > 0.06 ? null : middle;
}

/** Which target a tap belongs to, or -1. Used while tapping, for instant feedback. */
export function nearestTarget(tap, targets, step) {
  let best = -1;
  let far = Math.min(0.15, step * 1.1);
  targets.forEach((t, i) => {
    if (Math.abs(tap - t) < far) {
      far = Math.abs(tap - t);
      best = i;
    }
  });
  return best;
}

/** taps and targets in seconds, with the calibration already taken off the taps. */
export function judge(taps, targets, step) {
  const found = new Map(); // target index -> offset in ms
  let extra = 0;
  for (const tap of taps) {
    const i = nearestTarget(tap, targets, step);
    const off = (tap - targets[i]) * 1000;
    if (i < 0 || (found.has(i) && Math.abs(found.get(i)) <= Math.abs(off))) extra++;
    else {
      if (found.has(i)) extra++;
      found.set(i, off);
    }
  }
  const offsets = [...found.values()];
  const onTime = offsets.filter((o) => Math.abs(o) <= ON_TIME).length;
  const close = offsets.filter((o) => Math.abs(o) > ON_TIME && Math.abs(o) <= CLOSE).length;
  const score = Math.max(0, (onTime + close * 0.6 - extra * 0.25) / targets.length);
  return {
    onTime, close, off: offsets.length - onTime - close, missed: targets.length - offsets.length, extra,
    tendency: offsets.length ? Math.round(median(offsets)) : 0,
    steadiness: offsets.length ? Math.round(median(offsets.map((o) => Math.abs(o - median(offsets))))) : 0,
    score, passed: score >= 0.7,
  };
}

/** A kind, specific sentence about a round. Never a verdict on the person. */
export function describe({ tendency, steadiness, missed, extra, score, onTime, close, off }) {
  const total = onTime + close + off + missed;
  if (missed > total / 2) return 'Many taps were missed. Listen to one more round, then join in when you feel the beat.';
  const lean = Math.abs(tendency) < 12 ? 'You are right in the middle of the beat.'
    : `You are usually ${Math.abs(tendency)} ms ${tendency < 0 ? 'early' : 'late'}.`;
  if (extra > total / 4) return `${lean} There were some extra taps, so try tapping less.`;
  if (score >= 0.9) return `${lean} Very steady.`;
  if (Math.abs(tendency) >= 25) return `${lean} ${tendency < 0 ? 'Wait for the sound a moment longer.' : 'Try to feel the beat coming, rather than reacting to it.'}`;
  if (steadiness > 35) return `${lean} The gaps between your taps vary, so nod your head along to even them out.`;
  return `${lean} Getting steady.`;
}

/** After a passed round, the next tempo. After the fastest one, the level is done. */
export const nextTempo = (bpm) => TEMPOS[TEMPOS.indexOf(bpm) + 1] ?? null;

/** Pull a time towards the grid. help: 0 leaves it alone, 1 puts it exactly on the step. */
export const quantize = (tick, help, grid = 24) => {
  const target = Math.round(tick / grid) * grid;
  return Math.round(tick + (target - tick) * help);
};
