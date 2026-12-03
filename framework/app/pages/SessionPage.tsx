import {useEffect, useRef, useState} from 'react';
import {Link, useParams} from 'react-router-dom';
import {ArrowLeft, ArrowRight, BookOpen, Check, Crosshair, ExternalLink, NotebookPen, PlayCircle, Skull, Star} from 'lucide-react';
import type {Activity, CompiledCourse, Session} from '../../schema';
import {useCourseCtx} from '../components/CourseShell';
import ExerciseCard from '../components/ExerciseCard';
import LabCard from '../components/LabCard';
import OralCard from '../components/OralCard';
import NotesEditor from '../components/NotesEditor';
import SelectionCapture from '../components/SelectionCapture';
import QuestionCard from '../components/QuestionCard';
import {Chip, Markdown} from '../components/ui';
import {courseOrder, domainOf, sessionMinutes} from '../data';
import {lessonStars, stepDone, warmupQuestions, type CourseQuestion} from '../engine';
import {appendToNote, NOTE_APPEND, NOTE_FOCUS, type NoteAppendDetail} from '../notes';
import {bumpDay, keys, useStore, type CheckState, type DiagnosticState, type SessionState} from '../progress';

const emptySession: SessionState = {completedAt: null, readings: []};
const WARMUP_SIZE = 3;

const stepLabel: Record<Activity['type'] | 'warmup', string> = {
  warmup: 'Warm-up', reading: 'Read', video: 'Watch', note: 'Notes', project: 'Project', check: 'Check', interview: 'Interview Qs', exercise: 'Code', lab: 'Lab', oral: 'Explain', diagnostic: 'Diagnostic',
};

export default function SessionPage() {
  const {sessionId} = useParams();
  const {course} = useCourseCtx();
  const session = sessionId ? course.sessions[sessionId] : undefined;
  if (!session) return <p className="error">No lesson "{sessionId}" in this course.</p>;
  // Keyed so step position and the warm-up selection reset when you move between lessons.
  return <LessonPlayer key={session.id} course={course} session={session}/>;
}

function LessonPlayer({course, session}: {course: CompiledCourse; session: Session}) {
  const store = useStore();
  const key = keys.session(course.id, session.id);
  const state = store.get<SessionState>(key, emptySession);
  const [mountedAt] = useState(() => Date.now());
  // Warm-up is chosen once per visit so questions don't reshuffle as you answer them.
  const [warmup] = useState<CourseQuestion[]>(() => state.completedAt ? [] : warmupQuestions(course, store.get, session.id, WARMUP_SIZE));
  const steps: ('warmup' | number)[] = [...(warmup.length ? ['warmup' as const] : []), ...session.activities.map((_, i) => i)];
  const [step, setStep] = useState(() => {
    if (state.completedAt) return 0;
    const firstOpen = steps.findIndex(s => s !== 'warmup' && !stepDone(course, session, s, store.get));
    // Resume where you left off, but still offer the warm-up first if this is a fresh start.
    return firstOpen <= 0 || (warmup.length && firstOpen === 1) ? 0 : firstOpen;
  });

  const order = courseOrder(course);
  const nextId = order[order.indexOf(session.id) + 1];
  const base = `/c/${course.id}`;
  const domain = domainOf(course, session.domain);

  const warmupDone = warmup.every(({question}) =>
    (store.get<CheckState | undefined>(keys.check(course.id, question.id), undefined)?.answeredAt ?? 0) >= mountedAt);
  const isDone = (s: 'warmup' | number) => s === 'warmup' ? warmupDone : stepDone(course, session, s, store.get);
  // Optional projects never block completion.
  const allDone = session.activities.every((a, i) => a.type === 'project' || stepDone(course, session, i, store.get));
  const atEnd = step >= steps.length;

  // A lesson completes itself once every step is done.
  useEffect(() => {
    if (allDone && !state.completedAt) store.update<SessionState>(key, emptySession, cur => ({...cur, completedAt: Date.now()}));
  }, [allDone, state.completedAt, key, store]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
      if (e.key === 'ArrowRight') setStep(s => Math.min(steps.length, s + 1));
      if (e.key === 'ArrowLeft') setStep(s => Math.max(0, s - 1));
      if (e.key === 'n' && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        document.querySelector('.lesson-notes-panel')?.scrollIntoView({behavior: 'smooth', block: 'center'});
        window.dispatchEvent(new CustomEvent(NOTE_FOCUS, {detail: {noteId: session.id}}));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [steps.length, session.id]);

  const body = useRef<HTMLElement>(null);
  // Move focus with the step so keyboard and screen-reader users land on the new content, not the old button.
  useEffect(() => { window.scrollTo(0, 0); body.current?.focus({preventScroll: true}); }, [step]);

  const acknowledge = (i: number) => {
    if (!state.readings.includes(i)) bumpDay(store, course.id);
    store.update<SessionState>(key, emptySession, cur => cur.readings.includes(i) ? cur : {...cur, readings: [...cur.readings, i]});
    setStep(s => s + 1);
  };

  const current = steps[step];

  // Quote the selection with where it came from, so the note still makes sense when read on the Notes page.
  const capture = (text: string) => {
    const a = typeof current === 'number' ? session.activities[current] : undefined;
    const src = a && 'source' in a && a.source ? course.sources[a.source]?.title : undefined;
    const quote = text.split(/\n+/).map(l => `> ${l.trim()}`).filter(l => l !== '>').join('\n');
    const markdown = `${quote}${src ? `\n>\n> — ${src}` : ''}\n`;
    const detail: NoteAppendDetail = {noteId: session.id, markdown};
    window.dispatchEvent(new CustomEvent(NOTE_APPEND, {detail}));
    if (!detail.handled) appendToNote(store, course.id, session.id, markdown);
  };

  return (
    <article className={`lesson ${session.boss ? 'boss' : ''}`}>
      <Link to={base} className="back muted small"><ArrowLeft size={14}/> Lessons</Link>
      <header className="lesson-head">
        <div className="chips">
          {domain && <Chip color={domain.color}>{domain.name}</Chip>}
          {session.boss && <Chip><Skull size={12}/> Boss</Chip>}
          <Chip>~{sessionMinutes(course, session)} min</Chip>
        </div>
        <h1>{session.title}</h1>
        <p className="objective">{session.objective}</p>
      </header>

      {state.known && (
        <p className="banner">You marked this lesson as already known.{' '}
          <button className="link-btn" onClick={() => store.set(key, {...state, completedAt: null, known: false})}>Study it anyway</button>
        </p>
      )}

      <nav className="stepper" aria-label="Lesson steps">
        {steps.map((s, i) => (
          <button key={i} className={`step-dot ${i === step ? 'current' : ''} ${isDone(s) ? 'done' : ''}`}
            onClick={() => setStep(i)} aria-current={i === step ? 'step' : undefined}
            title={`${i + 1}. ${stepLabel[s === 'warmup' ? 'warmup' : session.activities[s].type]}${isDone(s) ? ' (done)' : ''}`}>
            <span className="step-icon">{isDone(s) ? <Check size={12}/> : i + 1}</span>
            <span className="step-name">{stepLabel[s === 'warmup' ? 'warmup' : session.activities[s].type]}</span>
          </button>
        ))}
        <button className={`step-dot ${atEnd ? 'current' : ''} ${state.completedAt ? 'done' : ''}`} onClick={() => setStep(steps.length)}>
          <span className="step-icon"><Star size={12}/></span><span className="step-name">Finish</span>
        </button>
      </nav>

      <section className="step-body" ref={body} tabIndex={-1}>
        {session.body && step === 0 && <Markdown text={session.body} className="lesson-notes"/>}
        {current === 'warmup' && (
          <div className="checks">
            <p className="muted">Quick recall from earlier lessons. Pulling it back up now is what makes it stick.</p>
            {warmup.map(({question}, n) => <QuestionCard key={question.id} courseId={course.id} question={question} index={n}/>)}
          </div>
        )}
        {typeof current === 'number' && (
          <Step course={course} session={session} index={current} acknowledged={state.readings.includes(current)}
            onAcknowledge={() => acknowledge(current)}/>
        )}
        {atEnd && (
          <Finish course={course} session={session} completed={!!state.completedAt} nextId={nextId} goTo={setStep}
            missing={steps.flatMap((s, i) => s !== 'warmup' && !isDone(s) ? [{i, label: stepLabel[session.activities[s].type]}] : [])}/>
        )}
      </section>

      {!atEnd && (
        <footer className="step-foot">
          <button className="btn" disabled={step === 0} onClick={() => setStep(step - 1)}><ArrowLeft size={14}/> Back</button>
          <span className="muted small">{step + 1} / {steps.length} <span className="kbd-hint">· <kbd>←</kbd> <kbd>→</kbd> steps · <kbd>n</kbd> notes</span></span>
          <button className="btn primary" onClick={() => setStep(step + 1)}>
            {step === steps.length - 1 ? 'Finish' : isDone(current) ? 'Next' : 'Skip for now'} <ArrowRight size={14}/>
          </button>
        </footer>
      )}

      <SelectionCapture container={body} onCapture={capture}/>
      <aside className="lesson-notes-panel" aria-label="Your notes for this lesson">
        <div className="lesson-notes-head">
          <span className="lesson-notes-title"><NotebookPen size={15}/> Notes</span>
          <span className="muted small">Select lesson text to quote it here · <Link to={`${base}/notes?n=${session.id}`}>All notes</Link></span>
        </div>
        <NotesEditor courseId={course.id} noteId={session.id} minHeight={72}
          placeholder="Your words, not the source's: what clicked, what didn't, what you'd say in an interview."/>
      </aside>
    </article>
  );
}

function Step({course, session, index, onAcknowledge, acknowledged}:
  {course: CompiledCourse; session: Session; index: number; onAcknowledge: () => void; acknowledged: boolean}) {
  const store = useStore();
  const a = session.activities[index];
  const ack = (label: string) => (
    <div className="question-actions">
      <button className={`btn ${acknowledged ? '' : 'primary'}`} onClick={onAcknowledge}>
        {acknowledged && <Check size={14}/>} {label}
      </button>
    </div>
  );
  switch (a.type) {
    case 'reading': {
      const src = course.sources[a.source];
      return (
        <div className="reading">
          <BookOpen size={22}/>
          <div className="reading-body">
            <a href={a.url ?? src.url} target="_blank" rel="noreferrer" className="reading-link"><strong>{src.title}</strong> <ExternalLink size={14}/></a>
            <span className="muted small">{src.author} · {a.minutes} min</span>
            <p><strong>Focus:</strong> {a.focus}</p>
            {ack("I've read it")}
          </div>
        </div>
      );
    }
    case 'video': return <><VideoStep video={a} sourceTitle={a.source ? course.sources[a.source]?.title : undefined}/>{ack("I've watched it")}</>;
    case 'note': return <><Markdown text={a.body}/>{ack('Got it')}</>;
    case 'project':
      return (
        <div className="project">
          <span className="label">Optional deep project · ~{Math.round(a.minutes / 60)} h</span>
          <h3><a href={a.url} target="_blank" rel="noreferrer">{a.title} <ExternalLink size={14}/></a></h3>
          {a.source && <p className="muted small">{course.sources[a.source]?.title}</p>}
          {a.note && <Markdown text={a.note}/>}
          <p className="label">Do these parts</p>
          <ul className="checklist">{a.parts.map((p, i) => <li key={i}><Markdown text={p} inline/></li>)}</ul>
          {ack('Project done')}
        </div>
      );
    case 'check':
      return <div className="checks">{a.questions.map((q, n) => <QuestionCard key={q.id} courseId={course.id} question={q} index={n}/>)}</div>;
    case 'interview':
      return (
        <div className="checks">
          <p className="muted">Questions people report being asked. Answer out loud (or on paper) before revealing, then grade yourself honestly.</p>
          {a.questions.map((q, n) => <QuestionCard key={q.id} courseId={course.id} question={q} index={n}/>)}
        </div>
      );
    case 'exercise': return <ExerciseCard courseId={course.id} exercise={course.exercises[a.id]}/>;
    case 'lab': return <LabCard courseId={course.id} lab={course.labs[a.id]} boss={session.boss}/>;
    case 'oral': return <OralCard courseId={course.id} sessionId={session.id} prompt={a.prompt} seconds={a.seconds} criteria={a.criteria}/>;
    case 'diagnostic': {
      const d = course.diagnostics[a.id];
      const ds = store.get<DiagnosticState | undefined>(keys.diagnostic(course.id, a.id), undefined);
      return (
        <Link className="continue-card alt" to={`/c/${course.id}/diagnostic/${a.id}`}>
          <span className="label"><Crosshair size={14}/> Diagnostic</span>
          <strong>{d.title}</strong>
          <span className="muted small">{ds?.finishedAt ? 'Finished · view results' : `${d.questions.length} questions · ${d.minutes} min`}</span>
        </Link>
      );
    }
  }
}

function youtubeId(url: string): string | null {
  const u = new URL(url);
  if (u.hostname === 'youtu.be') return u.pathname.slice(1) || null;
  if (u.hostname.endsWith('youtube.com')) return u.searchParams.get('v') ?? (u.pathname.startsWith('/embed/') ? u.pathname.split('/')[2] : null);
  return null;
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

function VideoStep({video, sourceTitle}: {video: Extract<Activity, {type: 'video'}>; sourceTitle?: string}) {
  const id = youtubeId(video.url);
  const range = video.start !== undefined || video.end !== undefined
    ? ` · ${fmt(video.start ?? 0)}${video.end !== undefined ? `–${fmt(video.end)}` : ''}` : '';
  const params = `rel=0${video.start !== undefined ? `&start=${video.start}` : ''}${video.end !== undefined ? `&end=${video.end}` : ''}`;
  return (
    <div className="video">
      <h3><PlayCircle size={18}/> {video.title}</h3>
      <p className="muted small">{sourceTitle ? `${sourceTitle} · ` : ''}{video.minutes} min{range}</p>
      {video.focus && <p><strong>Focus:</strong> {video.focus}</p>}
      {id ? (
        <div className="video-frame">
          <iframe src={`https://www.youtube-nocookie.com/embed/${id}?${params}`} title={video.title}
            allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen/>
        </div>
      ) : (
        <a className="btn" href={video.url} target="_blank" rel="noreferrer"><ExternalLink size={14}/> Open video</a>
      )}
    </div>
  );
}

function Finish({course, session, completed, missing, goTo, nextId}: {
  course: CompiledCourse; session: Session; completed: boolean; missing: {i: number; label: string}[];
  goTo: (i: number) => void; nextId?: string;
}) {
  const store = useStore();
  const stars = lessonStars(course, session, store.get);
  return (
    <div className="finish">
      {completed ? (
        <>
          <h2>Lesson complete</h2>
          <p className="stars" aria-label={`${stars} of 3 stars`}>
            {[1, 2, 3].map(n => <Star key={n} size={36} className={n <= stars ? 'on' : 'off'}/>)}
          </p>
          <p className="muted small">1 star: complete · 2: 80%+ of checks right first try · 3: also all code passing (labs with at most one hint)</p>
        </>
      ) : (
        <>
          <h2>Almost there</h2>
          <p>Finish these steps to complete the lesson:</p>
          <ul className="missing">
            {missing.map(m => <li key={m.i}><button className="link-btn" onClick={() => goTo(m.i)}>Step {m.i + 1}: {m.label}</button></li>)}
          </ul>
        </>
      )}
      <div className="toolbar center">
        <Link className="btn" to={`/c/${course.id}`}>Back to lessons</Link>
        {nextId && <Link className={`btn ${completed ? 'primary' : ''}`} to={`/c/${course.id}/s/${nextId}`}>Next: {course.sessions[nextId].title} <ArrowRight size={14}/></Link>}
      </div>
    </div>
  );
}
