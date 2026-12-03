// Smaller course pages: warm-up (spaced review), unit checks, Markdown pages, progress/backup.
import {useMemo, useRef, useState} from 'react';
import {Link, useParams} from 'react-router-dom';
import {ArrowLeft, Award, Download, Upload} from 'lucide-react';
import {useCourseCtx} from '../components/CourseShell';
import QuestionCard from '../components/QuestionCard';
import {WARMUP_CAP} from './CourseMap';
import {Bar, download, Markdown, Panel} from '../components/ui';
import {activityByDay, courseQuestions, dueQuestions, levelFor, troubleQuestions, unitCheckQuestions, xpForLevel} from '../engine';
import {keys, parseExport, useStore, type CheckState, type SessionState, type UnitCheckState} from '../progress';
import {themes, useTheme} from '../themes';

export function WarmupPage() {
  const {course} = useCourseCtx();
  const store = useStore();
  // Snapshot the queue on entry so cards don't vanish the moment you answer them; cap it so a backlog
  // never turns into an hour-long session (the oldest-due questions come first).
  const [all] = useState(() => dueQuestions(course, store.get));
  const [limit, setLimit] = useState(WARMUP_CAP);
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const queue = all.slice(0, limit);
  const right = Object.values(answered).filter(Boolean).length;
  const finished = queue.length > 0 && Object.keys(answered).length >= queue.length;
  return (
    <div className="narrow">
      <Link to={`/c/${course.id}`} className="back muted small"><ArrowLeft size={14}/> Lessons</Link>
      <h1>Warm-up</h1>
      <p className="muted">Spaced review, oldest due first. Say whether you were sure before checking: missed questions come back
        in 10 minutes, unsure-but-right ones tomorrow, sure-and-right ones in 3 days and then increasingly longer.</p>
      {queue.length > 0 && (
        <div className="warmup-progress">
          <Bar value={Object.keys(answered).length} max={queue.length} label="Warm-up progress"/>
          <span className="muted small">{Object.keys(answered).length}/{queue.length} done · {right} right{all.length > limit ? ` · ${all.length - limit} more due` : ''}</span>
        </div>
      )}
      {queue.length === 0
        ? <Panel><p>Nothing due right now. Questions you answer in lessons will show up here when they're due.</p></Panel>
        : <div className="checks">{queue.map(({question, sessionId}, i) => (
            <div key={question.id}>
              <Link className="muted small" to={`/c/${course.id}/s/${sessionId}`}>{course.sessions[sessionId].title}</Link>
              <QuestionCard courseId={course.id} question={question} index={i}
                onAnswer={c => setAnswered(a => question.id in a ? a : {...a, [question.id]: c})}/>
            </div>
          ))}</div>}
      {finished && (
        <Panel className="finish">
          <h2>Warm-up done: {right}/{queue.length}</h2>
          <div className="toolbar center">
            <Link className="btn primary" to={`/c/${course.id}`}>Back to lessons</Link>
            {all.length > limit && <button className="btn" onClick={() => setLimit(l => l + WARMUP_CAP)}>Do {Math.min(WARMUP_CAP, all.length - limit)} more</button>}
          </div>
        </Panel>
      )}
    </div>
  );
}

export function UnitCheckPage() {
  const {unitIndex} = useParams();
  const {course} = useCourseCtx();
  const store = useStore();
  const u = Number(unitIndex);
  const unit = course.units[u];
  const [attempt, setAttempt] = useState(0);
  const questions = useMemo(() => unit ? unitCheckQuestions(course, u, 8, Date.now() + attempt) : [], [course, u, unit, attempt]);
  const [results, setResults] = useState<Record<string, boolean>>({});
  if (!unit) return <p className="error">No unit {unitIndex}.</p>;

  const key = keys.unitCheck(course.id, u);
  const best = store.get<UnitCheckState | undefined>(key, undefined);
  const answered = Object.keys(results).length;
  const score = Object.values(results).filter(Boolean).length;
  const finished = answered === questions.length && questions.length > 0;

  const record = (id: string, correct: boolean) => {
    if (id in results) return; // first answer in this attempt counts
    const next = {...results, [id]: correct};
    setResults(next);
    if (Object.keys(next).length === questions.length) {
      const s = Object.values(next).filter(Boolean).length;
      if (!best || s / questions.length > best.best / best.total) store.set(key, {best: s, total: questions.length, at: Date.now()});
    }
  };

  return (
    <div className="narrow">
      <Link to={`/c/${course.id}`} className="back muted small"><ArrowLeft size={14}/> Lessons</Link>
      <h1>Unit check: {unit.title}</h1>
      <p className="muted">{questions.length} mixed questions from this unit.{best ? ` Best so far: ${best.best}/${best.total}.` : ''}</p>
      <div className="checks" key={attempt}>
        {questions.map(({question}, i) => (
          <QuestionCard key={question.id} courseId={course.id} question={question} index={i} onAnswer={c => record(question.id, c)}/>
        ))}
      </div>
      {finished && (
        <Panel className="finish">
          <h2>{score}/{questions.length}</h2>
          <p className="muted">{score / questions.length >= 0.8 ? 'Solid. Move on.' : 'Revisit the lessons behind the misses, then retry.'}</p>
          <button className="btn" onClick={() => { setResults({}); setAttempt(a => a + 1); }}>New attempt</button>
        </Panel>
      )}
    </div>
  );
}

export function ContentPage() {
  const {pageId} = useParams();
  const {course} = useCourseCtx();
  const page = course.pages.find(p => p.id === pageId);
  if (!page) return <p className="error">No page "{pageId}".</p>;
  return <article className="content-page"><Markdown text={page.body}/></article>;
}

export function ProgressPage() {
  const {course, stats} = useCourseCtx();
  const store = useStore();
  const {theme, setTheme} = useTheme(course.theme);
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<{ok: boolean; text: string} | null>(null);

  const all = courseQuestions(course).map(cq => ({...cq, state: store.get<CheckState | undefined>(keys.check(course.id, cq.question.id), undefined)}));
  const checks = all.map(x => x.state);
  const attempted = checks.filter(Boolean) as CheckState[];
  const activity = activityByDay(course.id, store.records);
  const trouble = troubleQuestions(course, store.get).slice(0, 12);
  const byDomain = course.domains.map(d => {
    const mine = all.filter(x => x.state && (x.question.domain ?? course.sessions[x.sessionId].domain) === d.id).map(x => x.state!);
    return {d, n: mine.length, first: mine.filter(c => c.firstCorrect).length};
  });

  const importFile = async (file: File) => {
    try {
      const records = parseExport(await file.text());
      if (!confirm(`Import ${Object.keys(records).length} records? Matching records on this device will be replaced.`)) return;
      const n = store.importRecords(records);
      setMessage({ok: true, text: `Imported ${n} records.`});
    } catch (e) {
      setMessage({ok: false, text: `Import failed: ${(e as Error).message}`});
    }
  };

  return (
    <div>
      <h1>Progress</h1>
      <div className="stat-grid">
        <Panel title="Sessions"><p className="big-score">{stats.sessionsDone}/{stats.sessionsTotal}</p><Bar value={stats.sessionsDone} max={stats.sessionsTotal}/></Panel>
        <Panel title="Checks attempted"><p className="big-score">{attempted.length}/{checks.length}</p></Panel>
        <Panel title="First-try accuracy">
          <p className="big-score">{attempted.length ? `${Math.round(100 * attempted.filter(c => c.firstCorrect).length / attempted.length)}%` : '—'}</p>
          <p className="muted small">Now correct: {attempted.filter(c => c.correct).length}/{attempted.length}</p>
        </Panel>
        <Panel title="XP"><p className="big-score">{stats.total}</p><p className="muted small">Level {stats.level} · {stats.streak}-day streak</p></Panel>
      </div>

      <Panel title="Activity (last 16 weeks)">
        <Heatmap activity={activity}/>
      </Panel>

      <div className="two-col">
        <Panel title="First-try accuracy by domain">
          <ul className="skills">
            {byDomain.map(({d, n, first}) => (
              <li key={d.id}>
                <span className="skill-name">{d.name}</span>
                <span className="skill-lv">{n ? `${Math.round(100 * first / n)}% of ${n}` : 'not started'}</span>
                <Bar value={first} max={Math.max(1, n)} color={d.color} label={`${d.name} first-try accuracy`}/>
              </li>
            ))}
          </ul>
          <p className="muted small">First-try accuracy is the honest signal; retries and reviews don't count here.</p>
        </Panel>
        <Panel title="Needs attention">
          {trouble.length === 0
            ? <p className="muted">Questions you miss twice, or miss while sure, show up here.</p>
            : <ul className="trouble">{trouble.map(({question, sessionId, state}) => (
                <li key={question.id}>
                  <Link to={`/c/${course.id}/s/${sessionId}`}>{course.sessions[sessionId].title}</Link>
                  <span className="muted small"> · missed {state.lapses ?? 0}×{state.confidentMisses ? ` (${state.confidentMisses} while sure)` : ''}</span>
                  <Markdown text={question.prompt} className="small trouble-prompt"/>
                </li>
              ))}</ul>}
        </Panel>
      </div>

      <Panel title="Units">
        <ul className="skills">
          {course.units.map((u, i) => {
            const n = u.sessions.filter(id => store.get<SessionState | undefined>(keys.session(course.id, id), undefined)?.completedAt).length;
            return (
              <li key={i}>
                <span className="skill-name">{i + 1}. {u.title}</span><span className="skill-lv">{n}/{u.sessions.length}</span>
                <Bar value={n} max={u.sessions.length} label={u.title}/>
              </li>
            );
          })}
        </ul>
      </Panel>

      <div className="two-col">
        <Panel title="Skills">
          <ul className="skills">
            {course.domains.map(d => {
              const xp = stats.byDomain[d.id] ?? 0, lv = levelFor(xp);
              return (
                <li key={d.id}>
                  <span className="skill-name">{d.name}</span><span className="skill-lv">LV {lv}</span>
                  <Bar value={xp - xpForLevel(lv)} max={xpForLevel(lv + 1) - xpForLevel(lv)} color={d.color} label={d.name}/>
                </li>
              );
            })}
          </ul>
        </Panel>
        <Panel title="Badges">
          <ul className="badges">
            {stats.badges.map(b => (
              <li key={b.id} className={b.earned ? 'earned' : 'locked'} title={b.description}>
                <Award size={18}/><span>{b.name}<br/><span className="muted small">{b.description}</span></span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel title="Settings">
        <label className="setting">Theme
          <select value={theme} onChange={e => setTheme(e.target.value)}>
            {themes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
      </Panel>

      <Panel title="Backup">
        <p className="muted">Progress and code drafts are saved <strong>on this device only</strong> (browser storage). There is no account sync yet.
          Export regularly.</p>
        {store.storageError && <p className="error">{store.storageError}</p>}
        <div className="toolbar">
          <button className="btn primary" onClick={() => download(`autodidact-${new Date().toISOString().slice(0, 10)}.json`, store.exportJson(), 'application/json')}>
            <Download size={14}/> Export
          </button>
          <button className="btn" onClick={() => fileInput.current?.click()}><Upload size={14}/> Import</button>
          <input ref={fileInput} type="file" accept="application/json,.json" hidden
            onChange={e => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ''; }}/>
        </div>
        {message && <p className={message.ok ? 'ok' : 'error'}>{message.text}</p>}
      </Panel>
    </div>
  );
}

/** GitHub-style activity grid: one cell per day, columns are weeks, darker = more done that day. */
function Heatmap({activity}: {activity: Map<string, number>}) {
  const weeks = 16;
  const today = new Date();
  const start = new Date(today);
  start.setDate(today.getDate() - (weeks * 7 - 1) - today.getDay());
  const days: {key: string; n: number; future: boolean}[] = [];
  for (let d = new Date(start); days.length < weeks * 7; d.setDate(d.getDate() + 1)) {
    const key = d.toLocaleDateString('en-CA');
    days.push({key, n: activity.get(key) ?? 0, future: d > today});
  }
  const level = (n: number) => n === 0 ? 0 : n < 5 ? 1 : n < 15 ? 2 : n < 30 ? 3 : 4;
  const activeDays = days.filter(d => d.n > 0).length;
  return (
    <div>
      <div className="heatmap" role="img" aria-label={`${activeDays} active days in the last ${weeks} weeks`}>
        {Array.from({length: weeks}, (_, w) => (
          <div key={w} className="heatmap-col">
            {days.slice(w * 7, w * 7 + 7).map(d => (
              <span key={d.key} className={`heat heat-${d.future ? 'f' : level(d.n)}`} title={`${d.key}: ${d.n}`}/>
            ))}
          </div>
        ))}
      </div>
      <p className="muted small">{activeDays} active day{activeDays === 1 ? '' : 's'} · counts answers, passed tests, cleared labs and completed steps</p>
    </div>
  );
}
