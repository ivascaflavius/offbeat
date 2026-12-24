// The Learn screen: the sixteen lessons as one path, with the next one marked.
import { LESSONS, STAGES } from '../../data/lessons.js';
import { $, make } from './dom.js';

export function drawLearn(course, onOpen) {
  const { next, finished } = course;
  const halfway = course.at && LESSONS[next]?.id === course.at.lesson;
  $('learn-say').textContent = next === null
    ? 'You finished the path. Your track is yours to change, and every lesson is open for practice.'
    : finished ? `${finished} of ${LESSONS.length} lessons done. Your track grows with each one.`
      : 'Build one real trance track, a small step at a time. You need no experience, and each lesson takes a few minutes.';
  $('learn-next').hidden = next === null;
  if (next !== null) $('learn-next').textContent = `${halfway ? 'Continue' : finished ? 'Next' : 'Start'}: ${LESSONS[next].title}`;
  $('learn-next').onclick = () => onOpen(next);
  $('learn-open').hidden = !finished;

  $('path').replaceChildren(...STAGES.flatMap((stage, s) => [
    make('h2', { textContent: stage.name }),
    make('p', { textContent: stage.about }),
    ...LESSONS.map((lesson, i) => [lesson, i]).filter(([lesson]) => lesson.stage === s).map(([lesson, i]) => {
      const state = course.done[lesson.id];
      const status = state === 'done' ? 'Practise' : state === 'skipped' ? 'Skipped' : `${lesson.minutes} min`;
      const row = make('button', { className: `lesson-row${state ? ' done' : i === next ? ' next' : ''}`, onclick: () => onOpen(i) },
        make('span', { textContent: state === 'done' ? '✓' : i + 1 }),
        make('span', {}, make('b', { textContent: lesson.title }), make('small', { textContent: lesson.idea })),
        make('small', { textContent: status }));
      return row;
    }),
  ]));
}
