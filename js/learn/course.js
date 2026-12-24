// The learner's track and how far they have come. Saved apart from their songs.
import { INSTRUMENTS } from '../../data/instruments.js';
import { LESSONS, newCourse } from '../../data/lessons.js';
import { checkProject } from '../state/project.js';
import { COURSE, loadRecord, saveRecord } from '../state/storage.js';

export class Course {
  project = checkProject(newCourse(), INSTRUMENTS);
  done = {}; // lesson id -> 'done' or 'skipped'
  at = null; // { lesson, step } where someone stopped halfway

  async load() {
    try {
      const saved = await loadRecord(COURSE);
      if (!saved) return;
      this.project = checkProject(saved.project, INSTRUMENTS);
      for (const { id } of LESSONS) {
        if (['done', 'skipped'].includes(saved.done?.[id])) this.done[id] = saved.done[id];
      }
      const lesson = LESSONS.find((l) => l.id === saved.at?.lesson);
      if (lesson && Number.isInteger(saved.at.step)) this.at = saved.at;
    } catch { /* unreadable: start afresh */ }
  }

  save(project = this.project) {
    this.project = project;
    return saveRecord(COURSE, { project, done: this.done, at: this.at, savedAt: Date.now() });
  }

  /** The first lesson not done yet. Lessons build on each other, so this is the one to take next. */
  get next() {
    const i = LESSONS.findIndex((l) => !this.done[l.id]);
    return i < 0 ? null : i;
  }

  get finished() { return LESSONS.filter((l) => this.done[l.id]).length; }
}
