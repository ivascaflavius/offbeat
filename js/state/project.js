// The project format and every pure function that changes it.
// Projects are never mutated: each edit returns a new object, which is what makes undo exact.

export const PPQ = 96;
export const STEP = PPQ / 4; // one sixteenth
export const BEAT = PPQ;
export const BAR = PPQ * 4;
export const LOOP_BARS = [1, 2, 4, 8];
export const BPM_MIN = 60;
export const BPM_MAX = 180;

const LIMITS = { tracks: 16, patterns: 512, blocks: 2048, notes: 20000, bars: 256 };

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const secondsPerTick = (bpm) => 60 / bpm / PPQ;

/* ---------- reading ---------- */

export const getTrack = (project, id) => project.tracks.find((t) => t.id === id);

const blockFor = (project, trackId) => project.blocks.find((b) => b.track === trackId);

/** Notes of the pattern a track plays (in this version, one pattern per track). */
export function getNotes(project, trackId) {
  const block = blockFor(project, trackId);
  return project.patterns.find((p) => p.id === block?.pattern)?.notes ?? [];
}

const songNoteCache = new WeakMap();

/** Every note a track plays, in song time: blocks laid out, patterns repeated and clipped. */
export function songNotes(project, trackId) {
  let perTrack = songNoteCache.get(project);
  if (!perTrack) songNoteCache.set(project, (perTrack = new Map()));
  if (perTrack.has(trackId)) return perTrack.get(trackId);

  const out = [];
  for (const block of project.blocks) {
    if (block.track !== trackId) continue;
    const pattern = project.patterns.find((p) => p.id === block.pattern);
    if (!pattern) continue;
    for (let offset = 0; offset < block.length; offset += pattern.length) {
      for (const n of pattern.notes) {
        const start = offset + n.start;
        if (n.start >= pattern.length || start >= block.length) continue;
        const length = Math.min(n.length, pattern.length - n.start, block.length - start);
        out.push({ pitch: n.pitch, start: block.start + start, length, velocity: n.velocity });
      }
    }
  }
  out.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  perTrack.set(trackId, out);
  return out;
}

/* ---------- editing ---------- */

/** Sort, clip to the pattern, and drop notes stacked on the same pitch and start. */
export function tidyNotes(notes, length) {
  const byCell = new Map();
  for (const n of notes) {
    if (n.start < 0 || n.start >= length) continue;
    const fits = n.start + n.length <= length;
    byCell.set(`${n.pitch}:${n.start}`, fits ? n : { ...n, length: length - n.start });
  }
  return [...byCell.values()].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
}

export function withNotes(project, trackId, notes) {
  const patternId = blockFor(project, trackId).pattern;
  return {
    ...project,
    patterns: project.patterns.map((p) =>
      p.id === patternId ? { ...p, notes: tidyNotes(notes, p.length) } : p),
  };
}

export const withTrack = (project, trackId, changes) => ({
  ...project,
  tracks: project.tracks.map((t) => (t.id === trackId ? { ...t, ...changes } : t)),
});

/** Growing the loop repeats what is there. Shrinking it removes the bars past the end. */
export function withLoopBars(project, bars) {
  const length = bars * BAR;
  const old = project.loop.length;
  if (length === old) return project;
  return {
    ...project,
    loop: { ...project.loop, length },
    patterns: project.patterns.map((p) => {
      const notes = [];
      for (let offset = 0; offset < length; offset += old) {
        for (const n of p.notes) notes.push(offset ? { ...n, start: n.start + offset } : n);
      }
      return { ...p, length, notes: tidyNotes(notes, length) };
    }),
    blocks: project.blocks.map((b) => ({ ...b, length })),
  };
}

/** Copy one bar of a track over every other bar in the loop. */
export function withBarRepeated(project, trackId, bar) {
  const from = bar * BAR;
  const source = getNotes(project, trackId).filter((n) => n.start >= from && n.start < from + BAR);
  const notes = [];
  for (let start = 0; start < project.loop.length; start += BAR) {
    for (const n of source) {
      notes.push(start === from ? n : { ...n, start: n.start - from + start });
    }
  }
  return withNotes(project, trackId, notes);
}

/* ---------- checking files and saved data ---------- */

const num = (v, lo, hi, fallback) =>
  (typeof v === 'number' && Number.isFinite(v) ? clamp(v, lo, hi) : fallback);
const int = (v, lo, hi, fallback) => Math.round(num(v, lo, hi, fallback));
const text = (v, max, fallback) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : fallback);
const list = (v, max, name) => {
  if (!Array.isArray(v)) throw new Error(`This project has no ${name}.`);
  if (v.length > max) throw new Error(`This project has too many ${name}.`);
  return v;
};

/** Returns a clean copy, or throws an Error whose message can be shown to the person. */
export function checkProject(raw, instruments) {
  if (raw?.format !== 'offbeat') throw new Error('This is not an Offbeat project.');
  if (raw.version !== 1) throw new Error('This project was made with a newer version of Offbeat.');

  const loopBars = LOOP_BARS.includes(raw.loop?.length / BAR) ? raw.loop.length / BAR : 4;
  const maxTick = LIMITS.bars * BAR;

  const tracks = list(raw.tracks, LIMITS.tracks, 'tracks').map((t) => {
    if (!instruments[t?.instrument]) throw new Error('This project uses an unknown instrument.');
    const params = {};
    for (const [key, fallback] of Object.entries(instruments[t.instrument].params)) {
      params[key] = num(t.params?.[key], 0, 1, fallback);
    }
    return {
      id: String(t.id), name: text(t.name, 40, 'Track'), instrument: t.instrument, params,
      volume: num(t.volume, 0, 1, 0.8), pan: num(t.pan, -1, 1, 0),
      mute: t.mute === true, solo: t.solo === true,
    };
  });

  const patterns = list(raw.patterns, LIMITS.patterns, 'patterns').map((p) => {
    const length = int(p.length, STEP, maxTick, loopBars * BAR);
    const notes = list(p.notes, LIMITS.notes, 'notes').map((n) => ({
      pitch: int(n.pitch, 0, 127, 60),
      start: int(n.start, 0, maxTick, 0),
      length: int(n.length, 1, maxTick, STEP),
      velocity: num(n.velocity, 0.05, 1, 0.8),
    }));
    return { id: String(p.id), length, notes: tidyNotes(notes, length) };
  });

  const blocks = list(raw.blocks, LIMITS.blocks, 'blocks').map((b) => ({
    track: String(b.track), pattern: String(b.pattern),
    start: int(b.start, 0, maxTick, 0), length: int(b.length, STEP, maxTick, loopBars * BAR),
  }));
  for (const t of tracks) {
    const block = blocks.find((b) => b.track === t.id);
    if (!block || !patterns.some((p) => p.id === block.pattern)) {
      throw new Error('Part of this project is missing.');
    }
  }

  return {
    format: 'offbeat', version: 1,
    title: text(raw.title, 60, 'Untitled'),
    bpm: int(raw.bpm, BPM_MIN, BPM_MAX, 136),
    swing: num(raw.swing, 0, 1, 0),
    key: {
      root: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'].includes(raw.key?.root)
        ? raw.key.root : 'A',
      scale: raw.key?.scale === 'major' ? 'major' : 'minor',
    },
    loop: { start: 0, length: loopBars * BAR },
    tracks, patterns, blocks,
    automation: Array.isArray(raw.automation) ? raw.automation : [],
    sections: Array.isArray(raw.sections) ? raw.sections : [],
  };
}
