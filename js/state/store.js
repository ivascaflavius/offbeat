// Holds the current project and its undo history. Every edit goes through commit().

const HISTORY_LIMIT = 200;
const MERGE_MS = 900;

export class Store extends EventTarget {
  #past = [];
  #future = [];
  #lastMerge = null;

  constructor(project) {
    super();
    this.project = project;
  }

  /** Switch to another project. Undo starts afresh. */
  open(project) {
    this.#past = [];
    this.#future = [];
    this.#lastMerge = null;
    this.project = project;
    this.dispatchEvent(new Event('open'));
    this.dispatchEvent(new Event('change'));
  }

  get canUndo() { return this.#past.length > 0; }
  get canRedo() { return this.#future.length > 0; }

  /**
   * Replace the project as one undoable step.
   * Steps that share a mergeKey in quick succession, such as tempo taps, undo together.
   */
  commit(next, { mergeKey = null } = {}) {
    if (next === this.project) return;
    const now = performance.now();
    const merges = mergeKey && this.#lastMerge?.key === mergeKey && now - this.#lastMerge.at < MERGE_MS;
    if (!merges) {
      this.#past.push(this.project);
      if (this.#past.length > HISTORY_LIMIT) this.#past.shift();
    }
    this.#lastMerge = mergeKey ? { key: mergeKey, at: now } : null;
    this.#future = [];
    this.#set(next);
  }

  undo() { this.#step(this.#past, this.#future); }
  redo() { this.#step(this.#future, this.#past); }

  #step(from, to) {
    if (!from.length) return;
    to.push(this.project);
    this.#lastMerge = null;
    this.#set(from.pop());
  }

  #set(project) {
    this.project = project;
    this.dispatchEvent(new Event('edit'));
    this.dispatchEvent(new Event('change'));
  }
}
