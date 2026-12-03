import {useEffect, useState} from 'react';
import type {CompiledCourse, CourseSummary, Session} from '../schema';
import summaries from '../generated/index.json';

export const courseIndex = summaries as CourseSummary[];

const loaders = import.meta.glob<CompiledCourse>('../generated/courses/*.json', {import: 'default'});

export function useCourse(courseId: string | undefined): {course: CompiledCourse | null; error: string | null} {
  const [state, setState] = useState<{course: CompiledCourse | null; error: string | null}>({course: null, error: null});
  useEffect(() => {
    if (!courseId) return;
    const load = loaders[`../generated/courses/${courseId}.json`];
    if (!load) {
      setState({course: null, error: `No course with id "${courseId}". Run \`npm run content\` after adding a course.`});
      return;
    }
    let live = true;
    load().then(
      course => live && setState({course, error: null}),
      (e: Error) => live && setState({course: null, error: `Course failed to load: ${e.message}`}),
    );
    return () => { live = false; };
  }, [courseId]);
  return state;
}

/** All session ids in course order. */
export const courseOrder = (course: CompiledCourse): string[] => course.units.flatMap(u => u.sessions);

export const domainOf = (course: CompiledCourse, id: string) => course.domains.find(d => d.id === id);

export function sessionMinutes(course: CompiledCourse, s: Session): number {
  return s.activities.reduce((total, a) => {
    if (a.type === 'reading') return total + a.minutes;
    if (a.type === 'exercise') return total + (course.exercises[a.id]?.minutes ?? 0);
    if (a.type === 'lab') return total + (course.labs[a.id]?.minutes ?? 0);
    if (a.type === 'oral') return total + Math.ceil(a.seconds / 60);
    if (a.type === 'check') return total + a.questions.length;
    if (a.type === 'interview') return total + 2 * a.questions.length;
    if (a.type === 'diagnostic') return total + (course.diagnostics[a.id]?.minutes ?? 0);
    if (a.type === 'video') return total + a.minutes;
    if (a.type === 'project') return total; // optional, counted separately
    return total;
  }, 0);
}
