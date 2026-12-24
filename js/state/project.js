// The project format and every pure function that changes it.
// Projects are never mutated: each edit returns a new object, which is what makes undo exact.

export const PPQ = 96;
export const STEP = PPQ / 4; // one sixteenth
export const BEAT = PPQ;
export const BAR = PPQ * 4;
export const PATTERN_BARS = [1, 2, 4, 8];
export const BPM_MIN = 60;
export const BPM_MAX = 180;

export const LIMITS = { tracks: 16, patterns: 512, blocks: 2048, notes: 20000, samples: 24, points: 2000, bars: 256 };

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const secondsPerTick = (bpm) => 60 / bpm / PPQ;

/* ---------- reading ---------- */

export const getTrack = (project, id) => project.tracks.find((t) => t.id === id);

export const getPattern = (project, id) => project.patterns.find((p) => p.id === id);
export const trackBlocks = (project, trackId) => project.blocks.filter((b) => b.track === trackId);

/** Where the last block ends, in ticks. */
export const songEnd = (project) => project.blocks.reduce((end, b) => Math.max(end, b.start + b.length), 0);

const memo = (build) => {
  const cache = new WeakMap();
  return (project, trackId) => {
    let perTrack = cache.get(project);
    if (!perTrack) cache.set(project, (perTrack = new Map()));
    if (!perTrack.has(trackId)) perTrack.set(trackId, build(project, trackId));
    return perTrack.get(trackId);
  };
};

/**
 * A block plays its pattern over and over until it is full. Each time through is a pass:
 * { start: song tick, from: first tick used inside the pattern, length, notes: the pattern's }.
 */
export const songPasses = memo((project, trackId) => {
  const out = [];
  for (const block of trackBlocks(project, trackId)) {
    const pattern = getPattern(project, block.pattern);
    if (!pattern) continue;
    let from = block.offset % pattern.length;
    for (let done = 0; done < block.length;) {
      const length = Math.min(pattern.length - from, block.length - done);
      out.push({ start: block.start + done, from, length, notes: pattern.notes });
      done += length;
      from = 0;
    }
  }
  return out.sort((a, b) => a.start - b.start);
});

/** The notes of one pass, counted from its start and cut at its end. */
export const passNotes = ({ from, length, notes }) => notes
  .filter((n) => n.start >= from && n.start < from + length)
  .map((n) => ({ ...n, start: n.start - from, length: Math.min(n.length, from + length - n.start) }));

/** Every note a track plays, in song time. */
export const songNotes = memo((project, trackId) => songPasses(project, trackId)
  .flatMap((pass) => passNotes(pass).map((n) => ({ ...n, start: n.start + pass.start })))
  .sort((a, b) => a.start - b.start || a.pitch - b.pitch));

/** The index of the first item that starts at or after a tick. */
export function firstFrom(items, tick) {
  let lo = 0;
  let hi = items.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (items[mid].start < tick) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/* ---------- curves (automation) ---------- */

export const CURVES = ['filter', 'volume', 'reverb', 'echo'];

export const getCurve = (project, trackId, param) =>
  project.automation.find((c) => c.track === trackId && c.param === param);

export function curveValue(points, tick) {
  const after = points.findIndex((p) => p.tick > tick);
  if (after === 0) return points[0].value;
  if (after < 0) return points.at(-1).value;
  const a = points[after - 1];
  const b = points[after];
  return a.value + ((b.value - a.value) * (tick - a.tick)) / (b.tick - a.tick);
}

/** Points on the same tick keep the last one. No points means no curve. */
export function withCurve(project, trackId, param, points) {
  const others = project.automation.filter((c) => c.track !== trackId || c.param !== param);
  if (!points.length) return { ...project, automation: others };
  const clean = [...new Map(points.map((p) => [p.tick, p])).values()].sort((a, b) => a.tick - b.tick);
  return { ...project, automation: [...others, { track: trackId, param, points: clean }] };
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

export const withNotes = (project, patternId, notes) => ({
  ...project,
  patterns: project.patterns.map((p) =>
    (p.id === patternId ? { ...p, notes: tidyNotes(notes, p.length) } : p)),
});

export const withTrack = (project, trackId, changes) => ({
  ...project,
  tracks: project.tracks.map((t) => (t.id === trackId ? { ...t, ...changes } : t)),
});

/** Copy one bar of a pattern over every other bar in it. */
export function withBarRepeated(project, patternId, bar) {
  const pattern = getPattern(project, patternId);
  const from = bar * BAR;
  const source = pattern.notes.filter((n) => n.start >= from && n.start < from + BAR);
  const notes = [];
  for (let start = 0; start < pattern.length; start += BAR) {
    for (const n of source) notes.push(start === from ? n : { ...n, start: n.start - from + start });
  }
  return withNotes(project, patternId, notes);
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
      mute: t.mute === true, solo: t.solo === true, note: text(t.note, 200, ''), frozen: t.frozen === true,
    };
  });

  const known = new Set(tracks.map((t) => t.id));
  if (!tracks.length || known.size !== tracks.length) throw new Error('This project has no usable tracks.');

  // Blocks first: older projects don't say which track a pattern belongs to.
  const ids = new Set();
  const blocks = list(raw.blocks, LIMITS.blocks, 'blocks').map((b, i) => {
    let id = String(b.id ?? `b${i + 1}`);
    while (ids.has(id)) id += 'x';
    ids.add(id);
    return {
      id, track: String(b.track), pattern: String(b.pattern),
      start: int(b.start, 0, maxTick - STEP, 0),
      length: int(b.length, STEP, maxTick, 4 * BAR),
      offset: int(b.offset, 0, maxTick, 0),
    };
  });
  const patterns = list(raw.patterns, LIMITS.patterns, 'patterns').map((p) => {
    const length = int(p.length, STEP, maxTick, 4 * BAR);
    const notes = list(p.notes, LIMITS.notes, 'notes').map((n) => ({
      pitch: int(n.pitch, 0, 127, 60),
      start: int(n.start, 0, maxTick, 0),
      length: int(n.length, 1, maxTick, STEP),
      velocity: num(n.velocity, 0.05, 1, 0.8),
    }));
    const id = String(p.id);
    const track = p.track === undefined ? blocks.find((b) => b.pattern === id)?.track : String(p.track);
    return { id, track, length, notes: tidyNotes(notes, length) };
  }).filter((p) => known.has(p.track));

  const owner = new Map(patterns.map((p) => [p.id, p.track]));
  if (blocks.some((b) => !known.has(b.track) || owner.get(b.pattern) !== b.track)
    || tracks.some((t) => !patterns.some((p) => p.track === t.id))) {
    throw new Error('Part of this project is missing.');
  }

  const automation = (Array.isArray(raw.automation) ? raw.automation : [])
    .filter((c) => known.has(c?.track) && CURVES.includes(c.param) && Array.isArray(c.points) && c.points.length)
    .map((c) => ({
      track: c.track, param: c.param,
      points: c.points.slice(0, LIMITS.points).map((p) => ({
        tick: int(p?.tick, 0, maxTick, 0), value: num(p?.value, 0, 1, 0.5),
      })).sort((a, b) => a.tick - b.tick),
    }));
  const sections = (Array.isArray(raw.sections) ? raw.sections : []).slice(0, 64)
    .map((x) => ({ name: text(x?.name, 30, 'Section'), start: int(x?.start, 0, maxTick, 0) }))
    .sort((a, b) => a.start - b.start);

  const pitches = new Set();
  const samples = (Array.isArray(raw.samples) ? raw.samples : []).slice(0, LIMITS.samples)
    .map((x) => ({ id: String(x?.id), name: text(x?.name, 40, 'Sound'), pitch: int(x?.pitch, 0, 127, 60), seconds: num(x?.seconds, 0, 600, 1) }))
    .filter((x) => /^[a-f0-9]{16}$/.test(x.id) && !pitches.has(x.pitch) && pitches.add(x.pitch));

  const loopStart = int(raw.loop?.start, 0, maxTick - BAR, 0);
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
    loop: {
      start: loopStart,
      length: int(raw.loop?.length, BEAT, maxTick - loopStart, 4 * BAR),
      on: raw.loop?.on !== false,
    },
    tracks, patterns, blocks, automation, sections, samples,
  };
}
