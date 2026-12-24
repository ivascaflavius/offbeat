// Moving music around in time: blocks, sections and tracks. Every function returns a new project.
import { INSTRUMENTS } from '../../data/instruments.js';
import {
  BAR, LIMITS, getPattern, songEnd, tidyNotes, trackBlocks,
} from './project.js';

const MAX_TICK = LIMITS.bars * BAR;

function newIds(items, prefix) {
  const used = new Set(items.map((x) => x.id));
  let n = 1;
  return () => {
    while (used.has(prefix + n)) n++;
    used.add(prefix + n);
    return prefix + n;
  };
}

const end = (b) => b.start + b.length;
const patternLength = (project, block) => getPattern(project, block.pattern).length;

/** The part of a block between two ticks, still playing the same moment of its pattern. */
function slice(project, block, from, to) {
  const start = Math.max(block.start, from);
  const stop = Math.min(end(block), to);
  if (stop <= start) return null;
  const offset = (block.offset + start - block.start) % patternLength(project, block);
  return { ...block, start, length: stop - start, offset };
}

/** Put blocks down. Whatever they land on in the same track is trimmed or cut. */
function place(project, others, placed) {
  const id = newIds(project.blocks.concat(placed), 'b');
  let kept = others;
  for (const p of placed) {
    kept = kept.flatMap((b) => {
      if (b.track !== p.track || end(b) <= p.start || b.start >= end(p)) return [b];
      const before = slice(project, b, 0, p.start);
      const after = slice(project, b, end(p), Infinity);
      if (before && after) after.id = id();
      return [before, after].filter(Boolean);
    });
  }
  return [...kept, ...placed];
}

/** Swap in new blocks, forget unused patterns, and keep a whole-song loop around the whole song. */
function withBlocks(project, blocks) {
  const inSong = blocks.filter((b) => b.start < MAX_TICK)
    .map((b) => (end(b) > MAX_TICK ? { ...b, length: MAX_TICK - b.start } : b));
  const used = new Set(inSong.map((b) => b.pattern));
  const patterns = project.patterns.filter((p, i, all) => used.has(p.id)
    // A track with no blocks keeps one pattern, so there is something to put back.
    || (!all.some((q) => q.track === p.track && used.has(q.id)) && all.find((q) => q.track === p.track) === p));
  const next = { ...project, blocks: inSong, patterns };
  const whole = project.loop.start === 0 && project.loop.length === songEnd(project);
  const now = songEnd(next);
  return whole && now ? { ...next, loop: { ...next.loop, length: now } } : next;
}

/* ---------- blocks ---------- */

const pick = (project, ids) => [
  project.blocks.filter((b) => ids.has(b.id)),
  project.blocks.filter((b) => !ids.has(b.id)),
];

export function moveBlocks(project, ids, by) {
  const [moving, others] = pick(project, ids);
  const shift = Math.max(by, -Math.min(...moving.map((b) => b.start)));
  if (!shift) return project;
  return withBlocks(project, place(project, others, moving.map((b) => ({ ...b, start: b.start + shift }))));
}

export function resizeBlocks(project, ids, by, min) {
  const [sizing, others] = pick(project, ids);
  const sized = sizing.map((b) => ({ ...b, length: Math.max(Math.min(min, b.length), b.length + by) }));
  // Growing never swallows the start of another block that is being resized too.
  return withBlocks(project, place(project, others, sized.map((b) => {
    const next = sized.filter((o) => o.track === b.track && o.start > b.start).map((o) => o.start);
    return { ...b, length: Math.min(b.length, ...next.map((s) => s - b.start)) };
  })));
}

export const deleteBlocks = (project, ids) => withBlocks(project, pick(project, ids)[1]);

/** Returns { project, ids } with the new blocks' ids. */
export function pasteBlocks(project, blocks, by) {
  const id = newIds(project.blocks, 'b');
  const owners = new Map(project.patterns.map((p) => [p.id, p.track]));
  const fresh = blocks
    .filter((b) => owners.get(b.pattern) === b.track && b.start + by < MAX_TICK)
    .map((b) => ({ ...b, id: id(), start: b.start + by }));
  if (!fresh.length) return null;
  return {
    project: withBlocks(project, place(project, project.blocks, fresh)),
    ids: new Set(fresh.map((b) => b.id)),
  };
}

export function duplicateBlocks(project, ids) {
  const [picked] = pick(project, ids);
  const from = Math.floor(Math.min(...picked.map((b) => b.start)) / BAR) * BAR;
  const to = Math.ceil(Math.max(...picked.map(end)) / BAR) * BAR;
  return pasteBlocks(project, picked, to - from);
}

/** Put a track's pattern at a tick, up to the next block. Returns { project, ids }, or null if full. */
export function addBlock(project, trackId, patternId, start) {
  const { length } = getPattern(project, patternId);
  const mine = trackBlocks(project, trackId);
  if (mine.some((b) => b.start <= start && end(b) > start)) return null;
  const next = Math.min(MAX_TICK, ...mine.filter((b) => b.start > start).map((b) => b.start));
  const block = {
    id: newIds(project.blocks, 'b')(), track: trackId, pattern: patternId,
    start, length: Math.min(length, next - start), offset: 0,
  };
  return { project: withBlocks(project, [...project.blocks, block]), ids: new Set([block.id]) };
}

export function splitBlocks(project, ids, tick) {
  const id = newIds(project.blocks, 'b');
  let cut = false;
  const blocks = project.blocks.flatMap((b) => {
    if (!ids.has(b.id) || tick <= b.start || tick >= end(b)) return [b];
    cut = true;
    return [slice(project, b, 0, tick), { ...slice(project, b, tick, Infinity), id: id() }];
  });
  return cut ? { ...project, blocks } : project;
}

/** Give these blocks their own copy of the pattern, so editing it leaves other blocks alone. */
export function makeUnique(project, ids) {
  const [picked, others] = pick(project, ids);
  const id = newIds(project.patterns, 'p');
  const copies = new Map();
  for (const b of picked) {
    if (others.some((o) => o.pattern === b.pattern) && !copies.has(b.pattern)) {
      copies.set(b.pattern, { ...getPattern(project, b.pattern), id: id() });
    }
  }
  if (!copies.size) return project;
  return {
    ...project,
    patterns: [...project.patterns, ...copies.values()],
    blocks: project.blocks.map((b) =>
      (ids.has(b.id) && copies.has(b.pattern) ? { ...b, pattern: copies.get(b.pattern).id } : b)),
  };
}

/**
 * Change how long a pattern is. Growing repeats what is there; shrinking removes the end.
 * Blocks that held exactly one pass grow too, where there is room.
 */
export function withPatternBars(project, patternId, bars) {
  const pattern = getPattern(project, patternId);
  const length = bars * BAR;
  const old = pattern.length;
  if (length === old) return project;
  const notes = [];
  for (let offset = 0; offset < length; offset += old) {
    for (const n of pattern.notes) notes.push(offset ? { ...n, start: n.start + offset } : n);
  }
  const next = {
    ...project,
    patterns: project.patterns.map((p) => (p === pattern ? { ...p, length, notes: tidyNotes(notes, length) } : p)),
  };
  if (length < old) return next;
  return withBlocks(next, next.blocks.map((b) => {
    if (b.pattern !== patternId || b.length !== old || b.offset) return b;
    const room = trackBlocks(next, b.track).filter((o) => o.start > b.start).map((o) => o.start - b.start);
    return { ...b, length: Math.min(length, ...room) };
  }));
}

/* ---------- sections ---------- */

/** The song as a list of { name, from, to }. Music before the first marker has no name. */
export function sectionRanges(project) {
  const last = Math.ceil(songEnd(project) / BAR) * BAR;
  const marks = project.sections;
  const ranges = marks.map((s, i) => ({ name: s.name, from: s.start, to: marks[i + 1]?.start ?? Math.max(last, s.start + BAR) }));
  if (marks.length && marks[0].start > 0) ranges.unshift({ name: null, from: 0, to: marks[0].start });
  return ranges.filter((r) => r.to > r.from);
}

/** Rebuild the song from pieces of itself, in this order. Blocks and curves travel with them. */
function assemble(project, ranges) {
  const id = newIds([], 'b');
  const blocks = [];
  const sections = [];
  const curves = new Map(project.automation.map((c) => [c, []]));
  let at = 0;
  for (const { name, from, to } of ranges) {
    const shift = at - from;
    for (const b of project.blocks) {
      const piece = slice(project, b, from, to);
      if (!piece) continue;
      piece.start += shift;
      // Pieces that were one block and are still side by side become one block again.
      const joins = blocks.find((o) => o.track === piece.track && o.pattern === piece.pattern && end(o) === piece.start
        && (o.offset + o.length) % patternLength(project, o) === piece.offset);
      if (joins && b.start < from) joins.length += piece.length;
      else blocks.push({ ...piece, id: id() });
    }
    for (const [curve, points] of curves) {
      points.push(...curve.points.filter((p) => p.tick >= from && p.tick < to).map((p) => ({ ...p, tick: p.tick + shift })));
    }
    if (name !== null) sections.push({ name, start: at });
    at += to - from;
  }
  if (at > MAX_TICK || !blocks.length) return null;
  return withBlocks({
    ...project, sections,
    automation: [...curves].filter(([, points]) => points.length).map(([curve, points]) => ({ ...curve, points })),
  }, blocks);
}

const rangeIndex = (project, start) => sectionRanges(project).findIndex((r) => r.from === start);

/** These return null when the result would be empty or too long. */
export function duplicateSection(project, start) {
  const ranges = sectionRanges(project);
  const i = rangeIndex(project, start);
  return assemble(project, [...ranges.slice(0, i + 1), ...ranges.slice(i)]);
}

export function deleteSection(project, start) {
  const i = rangeIndex(project, start);
  return assemble(project, sectionRanges(project).filter((_, j) => j !== i));
}

/** by: -1 for earlier, 1 for later. */
export function moveSection(project, start, by) {
  const ranges = sectionRanges(project);
  const i = rangeIndex(project, start);
  if (!ranges[i + by]) return null;
  [ranges[i], ranges[i + by]] = [ranges[i + by], ranges[i]];
  return assemble(project, ranges);
}

export const withSection = (project, start, name) => ({
  ...project,
  sections: [...project.sections.filter((s) => s.start !== start), { name, start }].sort((a, b) => a.start - b.start),
});
export const withoutMarker = (project, start) =>
  ({ ...project, sections: project.sections.filter((s) => s.start !== start) });

/* ---------- tracks ---------- */

export function addTrack(project, instrument) {
  if (project.tracks.length >= LIMITS.tracks) return null;
  const preset = INSTRUMENTS[instrument];
  const same = project.tracks.filter((t) => t.instrument === instrument).length;
  const id = newIds(project.tracks, 't')();
  const pattern = newIds(project.patterns, 'p')();
  const length = 4 * BAR;
  return {
    project: {
      ...project,
      tracks: [...project.tracks, {
        id, name: same ? `${preset.name} ${same + 1}` : preset.name, instrument, params: { ...preset.params },
        volume: 0.7, pan: 0, mute: false, solo: false, note: '', frozen: false,
      }],
      patterns: [...project.patterns, { id: pattern, track: id, length, notes: [] }],
      blocks: [...project.blocks, {
        id: newIds(project.blocks, 'b')(), track: id, pattern, start: 0,
        length: Math.min(length, songEnd(project) || length), offset: 0,
      }],
    },
    id,
  };
}

export function removeTrack(project, id) {
  if (project.tracks.length < 2) return project;
  const rest = (list) => list.filter((x) => x.track !== id);
  return withBlocks({
    ...project,
    tracks: project.tracks.filter((t) => t.id !== id),
    patterns: rest(project.patterns), automation: rest(project.automation),
  }, rest(project.blocks));
}

