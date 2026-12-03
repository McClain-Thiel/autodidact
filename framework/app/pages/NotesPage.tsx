import {useState} from 'react';
import {Link, useSearchParams} from 'react-router-dom';
import {ArrowLeft, Download, ExternalLink, Search} from 'lucide-react';
import {useCourseCtx} from '../components/CourseShell';
import NotesEditor from '../components/NotesEditor';
import {download} from '../components/ui';
import {QUICK_NOTES, snippet, timeAgo, useNoteList} from '../notes';

/** Apple Notes-style two pane: every note on the left (quick notes pinned, then most recent), the editor on the right. */
export default function NotesPage() {
  const {course} = useCourseCtx();
  const notes = useNoteList(course);
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const selectedId = params.get('n') ?? undefined;
  const selected = notes.find(n => n.id === selectedId)
    ?? (selectedId && course.sessions[selectedId] ? {id: selectedId, title: course.sessions[selectedId].title, text: '', updatedAt: 0, lessonId: selectedId} : undefined);
  const active = selected ?? notes[0];

  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = words.length ? notes.filter(n => words.every(w => `${n.title}\n${n.text}`.toLowerCase().includes(w))) : notes;
  const open = (id: string) => setParams({n: id});

  const exportAll = () => {
    const parts = [`# ${course.title} notes`, ''];
    for (const n of notes) if (n.text.trim()) parts.push(`## ${n.title}`, '', n.text.trim(), '');
    download(`${course.id}-notes-${new Date().toISOString().slice(0, 10)}.md`, parts.join('\n'), 'text/markdown');
  };

  return (
    <div className={`notes-app ${selected ? 'has-selection' : ''}`}>
      <aside className="notes-list-pane">
        <div className="notes-list-head">
          <h1>Notes</h1>
          <button className="icon-btn" onClick={exportAll} title="Export all as Markdown" aria-label="Export all notes as Markdown"><Download size={16}/></button>
        </div>
        <label className="notes-search">
          <Search size={14}/>
          <input type="search" placeholder="Search notes" value={query} onChange={e => setQuery(e.target.value)}/>
        </label>
        <ul className="notes-list">
          {shown.map(n => (
            <li key={n.id}>
              <button className={`notes-row ${n.id === active?.id ? 'active' : ''}`} onClick={() => open(n.id)} aria-current={n.id === active?.id}>
                <span className="notes-row-title">{n.title}</span>
                <span className="notes-row-snippet muted small">
                  {n.updatedAt ? <span className="notes-row-time">{timeAgo(n.updatedAt)}</span> : null}
                  {snippet(n.text) || (n.id === QUICK_NOTES ? 'Anything not tied to one lesson' : '')}
                </span>
              </button>
            </li>
          ))}
          {shown.length === 0 && <li className="muted small notes-empty">No notes match “{query}”.</li>}
          {!words.length && notes.length === 1 && (
            <li className="muted small notes-empty">Lesson notes show up here. In any lesson, write in the Notes box or select text and choose Add to notes.</li>
          )}
        </ul>
      </aside>

      {active && (
        <section className="notes-editor-pane">
          <div className="notes-editor-head">
            <button className="link-btn small notes-back" onClick={() => setParams({})}><ArrowLeft size={14}/> All notes</button>
            <h2>{active.title}</h2>
            {active.lessonId && <Link to={`/c/${course.id}/s/${active.lessonId}`} className="small">Open lesson <ExternalLink size={12}/></Link>}
          </div>
          <NotesEditor key={active.id} courseId={course.id} noteId={active.id} minHeight={320}
            placeholder={active.id === QUICK_NOTES ? 'Interview prep lists, questions to look up, cheat sheets…' : undefined}/>
        </section>
      )}
    </div>
  );
}
