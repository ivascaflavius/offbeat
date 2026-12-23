// An editor for the notes of one pattern: the base of the beat grid and the piano roll.
import { getPattern, getTrack, withNotes } from '../state/project.js';
import { INSTRUMENTS } from '../../data/instruments.js';
import { GridView } from './grid-view.js';

export class PatternView extends GridView {
  draft = null; // notes shown while a gesture is in progress

  /** blockId is the place in the song this pattern was opened from, or null. */
  show(trackId, patternId, blockId) {
    const same = this.patternId === patternId;
    this.trackId = trackId;
    this.patternId = patternId;
    this.blockId = blockId;
    if (same) return;
    this.draft = null;
    this.onTrack?.();
    this.limit();
    this.draw();
  }

  get ready() { return Boolean(this.pattern && this.track); }
  get track() { return getTrack(this.store.project, this.trackId); }
  get pattern() { return getPattern(this.store.project, this.patternId); }
  get color() { return INSTRUMENTS[this.track.instrument].color; }
  get notes() { return this.draft ?? this.pattern.notes; }
  get length() { return this.pattern?.length ?? 384; }
  get block() { return this.store.project.blocks.find((b) => b.id === this.blockId); }

  songTick(tick) {
    const { block, length } = this;
    if (!block) return tick;
    return block.start + ((tick - block.offset + length) % length);
  }

  /** The playhead inside the pattern, or -1 while other music plays. */
  get playheadTick() {
    const at = this.engine.position;
    const block = this.store.project.blocks.find((b) =>
      b.pattern === this.patternId && at >= b.start && at < b.start + b.length);
    return block ? (at - block.start + block.offset) % this.length : -1;
  }

  commit(notes, options) {
    this.draft = null;
    this.onEdit?.();
    this.store.commit(withNotes(this.store.project, this.patternId, notes), options);
  }
}
