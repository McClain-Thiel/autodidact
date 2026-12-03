import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {useStore} from '../progress';
import {NOTE_APPEND, NOTE_FOCUS, readNote, saveNote, timeAgo, type NoteAppendDetail} from '../notes';
import {Markdown} from './ui';

/**
 * One writing surface (Bear / iA Writer style): rendered Markdown until you click, then a plain auto-growing
 * textarea in the same typography. Autosaves; Esc or Cmd/Ctrl+Enter returns to the rendered view.
 */
export default function NotesEditor({courseId, noteId, placeholder, minHeight = 120}:
  {courseId: string; noteId: string; placeholder?: string; minHeight?: number}) {
  const store = useStore();
  const saved = readNote(store, courseId, noteId);
  const savedText = saved?.text ?? '';
  const [text, setText] = useState(savedText);
  const [editing, setEditing] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const dirty = text !== savedText;

  // Switching notes (Notes page) or an external write (capture while not editing) replaces the local text.
  useEffect(() => { setText(readNote(store, courseId, noteId)?.text ?? ''); setEditing(false); }, [courseId, noteId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!editing && !dirty) setText(savedText); }, [savedText]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => saveNote(store, courseId, noteId, text), 400);
    return () => clearTimeout(t);
  }, [text, dirty, courseId, noteId, store]);

  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(minHeight, el.scrollHeight)}px`;
  }, [text, editing, minHeight]);

  useEffect(() => {
    const onFocus = (e: Event) => {
      if ((e as CustomEvent<{noteId: string}>).detail.noteId !== noteId) return;
      setEditing(true);
      setTimeout(() => { const el = input.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }, 0);
    };
    const onAppend = (e: Event) => {
      const d = (e as CustomEvent<NoteAppendDetail>).detail;
      if (d.noteId !== noteId) return;
      d.handled = true;
      // Append to local text so an in-progress edit isn't overwritten by the debounced save.
      setText(cur => (cur.trim() ? `${cur.replace(/\s+$/, '')}\n\n${d.markdown}` : d.markdown));
    };
    window.addEventListener(NOTE_FOCUS, onFocus);
    window.addEventListener(NOTE_APPEND, onAppend);
    return () => { window.removeEventListener(NOTE_FOCUS, onFocus); window.removeEventListener(NOTE_APPEND, onAppend); };
  }, [noteId]);

  const startEditing = () => { setEditing(true); setTimeout(() => input.current?.focus(), 0); };
  const status = dirty ? 'Saving…' : saved?.updatedAt ? `Saved ${timeAgo(saved.updatedAt)}` : '';

  return (
    <div className={`note ${editing ? 'editing' : ''}`}>
      {editing || !text.trim()
        ? <textarea ref={input} className="note-input" value={text} spellCheck
            placeholder={placeholder ?? 'Write anything. Markdown works: # heading, - list, `code`, ```blocks```.'}
            onFocus={() => setEditing(true)}
            onBlur={() => { if (text.trim()) setEditing(false); }}
            onChange={e => setText(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); e.currentTarget.blur(); }
            }}/>
        : <div className="note-view" role="button" tabIndex={0} aria-label="Edit note"
            onClick={e => { if (!(e.target as HTMLElement).closest('a')) startEditing(); }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); startEditing(); } }}>
            <Markdown text={text}/>
          </div>}
      <div className="note-meta muted small" aria-live="polite">{status}{editing && text.trim() ? ' · Esc to finish' : ''}</div>
    </div>
  );
}
