import {useEffect, useMemo, useRef, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {Search} from 'lucide-react';
import type {CompiledCourse} from '../../schema';
import {NOTE_FOCUS, QUICK_NOTES} from '../notes';
import {keys, useStore, type NoteState} from '../progress';

interface Hit {label: string; detail: string; to: string; focusNote?: string}

/** Ctrl/Cmd+K (or "/") jumps to any lesson, unit check or page; matches titles, objectives, units and your notes. */
export default function SearchPalette({course}: {course: CompiledCourse}) {
  const store = useStore();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input, textarea, select, [contenteditable]');
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        setOpen(true);
      }
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => { if (open) { setQuery(''); setActive(0); setTimeout(() => input.current?.focus(), 0); } }, [open]);

  const index = useMemo<(Hit & {haystack: string})[]>(() => {
    const base = `/c/${course.id}`;
    const items: (Hit & {haystack: string})[] = [
      {label: 'Quick note', detail: 'Jot something down now', to: `${base}/notes?n=${QUICK_NOTES}`, focusNote: QUICK_NOTES, haystack: 'quick note new write jot capture'},
      {label: 'Lessons', detail: 'Home', to: base, haystack: 'lessons home today'},
      {label: 'Warm-up', detail: 'Spaced review', to: `${base}/warmup`, haystack: 'warm-up review spaced repetition'},
      {label: 'Notes', detail: 'Browse and search all notes', to: `${base}/notes`, haystack: 'notes all browse'},
      {label: 'Progress', detail: 'Stats, settings and backup', to: `${base}/progress`, haystack: 'progress stats settings backup theme export'},
    ];
    course.units.forEach((u, i) => {
      items.push({label: `Unit check: ${u.title}`, detail: `Unit ${i + 1}`, to: `${base}/unit/${i}`, haystack: `unit check ${u.title}`.toLowerCase()});
      for (const id of u.sessions) {
        const s = course.sessions[id];
        const note = store.get<NoteState | undefined>(keys.note(course.id, id), undefined)?.text ?? '';
        items.push({label: s.title, detail: `Unit ${i + 1} · ${u.title}`, to: `${base}/s/${id}`,
          haystack: `${s.title} ${s.objective} ${u.title}`.toLowerCase()});
        if (note.trim()) items.push({label: `Note: ${s.title}`, detail: note.replace(/\s+/g, ' ').slice(0, 60), to: `${base}/notes?n=${id}`,
          haystack: `note ${s.title} ${note}`.toLowerCase()});
      }
    });
    return items;
  }, [course, store]);

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = (words.length ? index.filter(h => words.every(w => h.haystack.includes(w))) : index.slice(0, 8)).slice(0, 12);

  const go = (h: Hit) => {
    setOpen(false);
    navigate(h.to);
    // The editor mounts after navigation; wait a tick so its listener exists.
    if (h.focusNote) setTimeout(() => window.dispatchEvent(new CustomEvent(NOTE_FOCUS, {detail: {noteId: h.focusNote}})), 50);
  };

  return (
    <>
      <button className="icon-btn search-btn" onClick={() => setOpen(true)} aria-label="Search lessons" title="Search (Ctrl/Cmd+K or /)">
        <Search size={18}/><span className="search-label muted small">Search</span><kbd className="kbd">⌘K</kbd>
      </button>
      {open && (
        <div className="palette-scrim" onClick={() => setOpen(false)}>
          <div className="palette" role="dialog" aria-label="Search" onClick={e => e.stopPropagation()}>
            <input ref={input} className="palette-input" placeholder="Search lessons, topics, your notes…" value={query}
              onChange={e => { setQuery(e.target.value); setActive(0); }}
              onKeyDown={e => {
                if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(hits.length - 1, a + 1)); }
                if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, a - 1)); }
                if (e.key === 'Enter' && hits[active]) go(hits[active]);
              }}/>
            <ul className="palette-list" role="listbox">
              {hits.map((h, i) => (
                <li key={h.to} role="option" aria-selected={i === active}>
                  <button className={`palette-item ${i === active ? 'active' : ''}`} onMouseEnter={() => setActive(i)} onClick={() => go(h)}>
                    <span>{h.label}</span><span className="muted small">{h.detail}</span>
                  </button>
                </li>
              ))}
              {hits.length === 0 && <li className="muted small palette-empty">No matches.</li>}
            </ul>
            <p className="muted small palette-foot">↑↓ to move · Enter to open · Esc to close</p>
          </div>
        </div>
      )}
    </>
  );
}
