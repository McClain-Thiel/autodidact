import {useState} from 'react';
import {Link} from 'react-router-dom';
import {Check, ChevronRight, Crosshair, Flag, Flame, RotateCcw, Skull, Star} from 'lucide-react';
import type {CompiledCourse, Session} from '../../schema';
import {useCourseCtx} from '../components/CourseShell';
import {Bar} from '../components/ui';
import {courseOrder, domainOf} from '../data';
import {dueQuestions, lessonStars, todayKey} from '../engine';
import {keys, useStore, type DayState, type DiagnosticState, type SessionState, type UnitCheckState} from '../progress';

export const WARMUP_CAP = 20;

/** Core minutes (reading, video, checks, exercises, explain) vs hands-on lab minutes; optional projects excluded. */
export function timeSplit(course: CompiledCourse, s: Session): {core: number; lab: number} {
  let core = 0, lab = 0;
  for (const a of s.activities) {
    if (a.type === 'reading' || a.type === 'video') core += a.minutes;
    else if (a.type === 'check') core += a.questions.length;
    else if (a.type === 'interview') core += 2 * a.questions.length;
    else if (a.type === 'exercise') core += course.exercises[a.id]?.minutes ?? 0;
    else if (a.type === 'oral') core += Math.ceil(a.seconds / 60);
    else if (a.type === 'diagnostic') core += course.diagnostics[a.id]?.minutes ?? 0;
    else if (a.type === 'lab') lab += course.labs[a.id]?.minutes ?? 0;
  }
  return {core, lab};
}

const fmtMin = (m: number) => m >= 90 ? `${(m / 60).toFixed(m % 60 ? 1 : 0)} h` : `${m} min`;

export default function CourseMap() {
  const {course, stats} = useCourseCtx();
  const store = useStore();
  const sessionState = (id: string) => store.get<SessionState | undefined>(keys.session(course.id, id), undefined);
  const done = (id: string) => !!sessionState(id)?.completedAt;
  const order = courseOrder(course);
  const nextId = order.find(id => !done(id));
  const nextUnit = course.units.findIndex(u => nextId && u.sessions.includes(nextId));
  const entry = course.diagnostics.entry;
  const entryState = store.get<DiagnosticState | undefined>(keys.diagnostic(course.id, 'entry'), undefined);
  const due = dueQuestions(course, store.get).length;
  const today = store.get<DayState | undefined>(keys.day(course.id, todayKey()), undefined)?.n ?? 0;
  const [open, setOpen] = useState<Set<number>>(() => new Set(nextUnit >= 0 ? [nextUnit] : [0]));
  const toggle = (u: number) => setOpen(prev => { const n = new Set(prev); if (n.has(u)) n.delete(u); else n.add(u); return n; });
  const allOpen = open.size === course.units.length;
  let counter = 0;
  const next = nextId ? course.sessions[nextId] : undefined;
  const nextTime = next ? timeSplit(course, next) : undefined;

  return (
    <div className="lessons-page">
      <header className="lessons-head">
        <h1>{course.title}</h1>
        <p className="muted">{course.description}</p>
      </header>

      <section className="today" aria-label="Today">
        <div className="today-stats">
          <span className={`today-streak ${stats.activeToday ? 'lit' : ''}`}><Flame size={18}/> {stats.streak}-day streak</span>
          <span className="muted small">{today ? `${today} things done today` : 'Nothing yet today'} · {stats.sessionsDone}/{stats.sessionsTotal} lessons</span>
        </div>
        <ol className="today-plan">
          {due > 0 && (
            <li>
              <Link to={`/c/${course.id}/warmup`} className="plan-item">
                <RotateCcw size={18}/>
                <span><strong>Warm-up</strong><span className="muted small">{Math.min(due, WARMUP_CAP)} review question{due === 1 ? '' : 's'} · ~{Math.max(1, Math.round(Math.min(due, WARMUP_CAP) * 0.75))} min{due > WARMUP_CAP ? ` · ${due - WARMUP_CAP} more queued` : ''}</span></span>
                <ChevronRight size={18}/>
              </Link>
            </li>
          )}
          {next && nextTime && (
            <li>
              <Link to={`/c/${course.id}/s/${next.id}`} className="plan-item primary">
                <span className="plan-num">{order.indexOf(next.id) + 1}</span>
                <span><strong>{nextId === order[0] ? 'Start: ' : 'Continue: '}{next.title}</strong>
                  <span className="muted small">{fmtMin(nextTime.core)} core{nextTime.lab ? ` + ${fmtMin(nextTime.lab)} lab` : ''} · unit {nextUnit + 1}: {course.units[nextUnit].title}</span></span>
                <ChevronRight size={18}/>
              </Link>
            </li>
          )}
          {entry && !entryState?.finishedAt && (
            <li>
              <Link to={`/c/${course.id}/diagnostic/entry`} className="plan-item">
                <Crosshair size={18}/>
                <span><strong>Placement check</strong><span className="muted small">{entry.minutes} min · find what to skip and what to drill</span></span>
                <ChevronRight size={18}/>
              </Link>
            </li>
          )}
        </ol>
      </section>

      <div className="units-toolbar">
        <h2 className="units-heading">Units</h2>
        <button className="link-btn small" onClick={() => setOpen(allOpen ? new Set(nextUnit >= 0 ? [nextUnit] : []) : new Set(course.units.map((_, i) => i)))}>
          {allOpen ? 'Collapse all' : 'Expand all'}
        </button>
      </div>

      {course.units.map((unit, u) => {
        const cleared = unit.sessions.filter(done).length;
        const hasChecks = unit.sessions.some(id => course.sessions[id].activities.some(a => a.type === 'check'));
        const uc = store.get<UnitCheckState | undefined>(keys.unitCheck(course.id, u), undefined);
        const minutes = unit.sessions.reduce((m, id) => { const t = timeSplit(course, course.sessions[id]); return m + t.core + t.lab; }, 0);
        const isOpen = open.has(u);
        const first = counter;
        counter += unit.sessions.length;
        return (
          <section key={u} className={`unit ${isOpen ? 'open' : ''} ${cleared === unit.sessions.length ? 'complete' : ''} ${u === nextUnit ? 'current' : ''}`}>
            <button className="unit-title" onClick={() => toggle(u)} aria-expanded={isOpen}>
              <span className="unit-num">{cleared === unit.sessions.length ? <Check size={16}/> : u + 1}</span>
              <span className="unit-name">{unit.title}{u === nextUnit && <span className="unit-badge">you are here</span>}</span>
              <span className="unit-meta">
                <span className="muted small">{cleared}/{unit.sessions.length} · ~{fmtMin(minutes)}</span>
                <span className="unit-bar"><Bar value={cleared} max={unit.sessions.length} label={`${unit.title} progress`}/></span>
              </span>
              <ChevronRight size={18} className="unit-chevron"/>
            </button>
            {isOpen && (
              <ol className="lesson-list">
                {unit.sessions.map((id, k) => {
                  const s = course.sessions[id];
                  const n = first + k + 1;
                  const ss = sessionState(id);
                  const state = ss?.known ? 'known' : ss?.completedAt ? 'done' : id === nextId ? 'next' : 'open';
                  const stars = lessonStars(course, s, store.get);
                  const t = timeSplit(course, s);
                  return (
                    <li key={id}>
                      <Link to={`/c/${course.id}/s/${id}`} className={`lesson-row ${state} ${s.boss ? 'boss' : ''}`}>
                        <span className="lesson-num" style={{borderColor: domainOf(course, s.domain)?.color}}>
                          {state === 'done' || state === 'known' ? <Check size={16}/> : s.boss ? <Skull size={16}/> : n}
                        </span>
                        <span className="lesson-title">{s.title}{state === 'next' && <span className="unit-badge">next</span>}</span>
                        {state === 'known'
                          ? <span className="muted small">known</span>
                          : state === 'done'
                            ? <span className="lesson-stars" aria-label={`${stars} of 3 stars`}>{[1, 2, 3].map(j => <Star key={j} size={13} className={j <= stars ? 'on' : 'off'}/>)}</span>
                            : <span className="lesson-meta muted small">{fmtMin(t.core)}{t.lab ? ` + ${fmtMin(t.lab)} lab` : ''}</span>}
                      </Link>
                    </li>
                  );
                })}
                {hasChecks && (
                  <li>
                    <Link to={`/c/${course.id}/unit/${u}`} className="lesson-row unit-check">
                      <span className="lesson-num"><Flag size={15}/></span>
                      <span className="lesson-title">Unit check</span>
                      <span className="lesson-meta muted small">{uc ? `best ${uc.best}/${uc.total}` : '8 mixed questions'}</span>
                    </Link>
                  </li>
                )}
              </ol>
            )}
          </section>
        );
      })}

      {course.pages.length > 0 && (
        <p className="muted small course-pages">More: {course.pages.map((p, i) => (
          <span key={p.id}>{i > 0 && ' · '}<Link to={`/c/${course.id}/page/${p.id}`}>{p.title}</Link></span>
        ))}</p>
      )}
    </div>
  );
}
