// Notes API used by every notes surface. Notes are ordinary records (`<course>/note/<id>`), so they export,
// import and sync with the rest of progress through the same Persistence adapter.
import {useMemo} from 'react';
import type {CompiledCourse} from '../schema';
import {keys, useStore, type NoteState, type Store} from './progress';

export const QUICK_NOTES = '_scratchpad'; // stable id; shown as "Quick notes"

export interface NoteSummary {id: string; title: string; text: string; updatedAt: number; lessonId?: string}

export function readNote(store: Store, courseId: string, id: string): NoteState | undefined {
  return store.get<NoteState | undefined>(keys.note(courseId, id), undefined);
}

export function saveNote(store: Store, courseId: string, id: string, text: string) {
  store.update<NoteState>(keys.note(courseId, id), {text: '', updatedAt: 0}, () => ({text, updatedAt: Date.now()}));
}

export function appendToNote(store: Store, courseId: string, id: string, markdown: string) {
  store.update<NoteState>(keys.note(courseId, id), {text: '', updatedAt: 0}, cur => ({
    text: cur.text.trim() ? `${cur.text.replace(/\s+$/, '')}\n\n${markdown}` : markdown,
    updatedAt: Date.now(),
  }));
}

/** All non-empty notes in a course, quick notes first, then most recently edited. */
export function useNoteList(course: CompiledCourse): NoteSummary[] {
  const store = useStore();
  return useMemo(() => {
    const prefix = `${course.id}/note/`;
    const out: NoteSummary[] = [];
    for (const [key, entry] of Object.entries(store.records)) {
      if (!key.startsWith(prefix)) continue;
      const id = key.slice(prefix.length);
      const note = entry.value as NoteState;
      if (!note.text.trim() && id !== QUICK_NOTES) continue;
      const lesson = course.sessions[id];
      if (id !== QUICK_NOTES && !lesson) continue; // note for a lesson that no longer exists stays in the export, not the list
      out.push({id, text: note.text, updatedAt: note.updatedAt, title: id === QUICK_NOTES ? 'Quick notes' : lesson.title, lessonId: lesson?.id});
    }
    if (!out.some(n => n.id === QUICK_NOTES)) out.push({id: QUICK_NOTES, title: 'Quick notes', text: '', updatedAt: 0});
    return out.sort((a, b) => (a.id === QUICK_NOTES ? -1 : b.id === QUICK_NOTES ? 1 : b.updatedAt - a.updatedAt));
  }, [course, store.records]);
}

export function timeAgo(t: number, now = Date.now()): string {
  if (!t) return '';
  const s = Math.round((now - t) / 1000);
  if (s < 45) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  return d < 14 ? `${d} d ago` : new Date(t).toLocaleDateString();
}

/** Plain-text preview of Markdown for list rows. */
export function snippet(text: string, max = 110): string {
  const plain = text.replace(/```[\s\S]*?```/g, ' ').replace(/[#>*_`[\]()-]+/g, ' ').replace(/\s+/g, ' ').trim();
  return plain.length > max ? plain.slice(0, max - 1) + '…' : plain;
}

// Window events let lesson-page capture and the "n" shortcut talk to whichever editor is mounted.
export const NOTE_FOCUS = 'rr:note-focus';
export const NOTE_APPEND = 'rr:note-append';
export interface NoteAppendDetail {noteId: string; markdown: string; handled?: boolean}
