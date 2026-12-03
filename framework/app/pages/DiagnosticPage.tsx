import {useEffect, useState} from 'react';
import {Link, useParams} from 'react-router-dom';
import {Check, Clock, Minus, X} from 'lucide-react';
import type {Question} from '../../schema';
import {useCourseCtx} from '../components/CourseShell';
import {Bar, Markdown, Panel} from '../components/ui';
import {diagnosticResults, isCorrect, recommendations} from '../engine';
import {keys, useStore, type DiagnosticState, type SessionState} from '../progress';

export default function DiagnosticPage() {
  const {diagId} = useParams();
  const {course} = useCourseCtx();
  const store = useStore();
  const diag = diagId ? course.diagnostics[diagId] : undefined;
  const key = keys.diagnostic(course.id, diagId ?? '');
  const state = store.get<DiagnosticState | undefined>(key, undefined);
  const [index, setIndex] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!state || state.finishedAt) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [state]);

  const limit = (diag?.minutes ?? 0) * 60_000;
  useEffect(() => {
    if (state && !state.finishedAt && now >= state.startedAt + limit) store.set(key, {...state, finishedAt: state.startedAt + limit});
  }, [now, state, limit, key, store]);

  if (!diag) return <p className="error">No diagnostic "{diagId}".</p>;

  // Answers are stored by position, so an attempt from an older version of this diagnostic can't be scored.
  const stale = state && (state.ids
    ? state.ids.length !== diag.questions.length || state.ids.some((id, i) => id !== diag.questions[i].id)
    : state.choices.length !== diag.questions.length);
  if (state && stale) {
    return (
      <div className="diagnostic">
        <h1>{diag.title}</h1>
        <Panel>
          <p>This check was rebuilt since your last attempt, so the old answers can't be scored against the new questions.</p>
          <button className="btn primary" onClick={() => store.remove(key)}>Start the new version</button>
        </Panel>
      </div>
    );
  }

  if (!state) {
    return (
      <div className="diagnostic">
        <h1>{diag.title}</h1>
        <Panel>
          <p><Clock size={16}/> {diag.questions.length} questions · {diag.minutes} minutes · auto-graded</p>
          <p className="muted">Skip anything you don't know. Skipped questions count as <em>unknown</em>, not wrong.
            You'll see explanations and what to practise next at the end.</p>
          <button className="btn primary big" onClick={() => store.set(key, {startedAt: Date.now(), choices: diag.questions.map(() => null), ids: diag.questions.map(q => q.id)})}>
            Start
          </button>
        </Panel>
      </div>
    );
  }

  if (state.finishedAt) return <Results state={state} diagId={diag.id}/>;

  const q = diag.questions[index];
  const remaining = Math.max(0, Math.round((state.startedAt + limit - now) / 1000));
  const choose = (value: unknown) => store.set(key, {...state, choices: state.choices.map((c, i) => i === index ? value : c)});
  const answeredCount = state.choices.filter(c => c !== null).length;

  return (
    <div className="diagnostic">
      <div className="diag-head">
        <h1>{diag.title}</h1>
        <span className={`timer ${remaining < 120 ? 'bad' : ''}`}><Clock size={16}/> {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</span>
      </div>
      <div className="diag-nav" aria-label="Questions">
        {diag.questions.map((_, i) => (
          <button key={i} className={`diag-dot ${i === index ? 'current' : ''} ${state.choices[i] !== null ? 'answered' : ''}`}
            onClick={() => setIndex(i)} aria-label={`Question ${i + 1}`}>{i + 1}</button>
        ))}
      </div>
      <Panel>
        <DiagnosticQuestion q={q} choice={state.choices[index]} onChoose={choose}/>
        <div className="toolbar">
          <button className="btn" disabled={index === 0} onClick={() => setIndex(index - 1)}>Back</button>
          {state.choices[index] !== null && <button className="btn" onClick={() => choose(null)}>Clear answer</button>}
          {index < diag.questions.length - 1
            ? <button className="btn primary" onClick={() => setIndex(index + 1)}>{state.choices[index] === null ? 'Skip' : 'Next'}</button>
            : <button className="btn primary" onClick={() => {
                if (answeredCount === diag.questions.length || confirm(`${diag.questions.length - answeredCount} unanswered. Finish anyway?`)) {
                  store.set(key, {...state, finishedAt: Date.now()});
                }
              }}>Finish</button>}
        </div>
      </Panel>
    </div>
  );
}

// Diagnostics support the choice-style question types; others fall back to mcq-like display.
function DiagnosticQuestion({q, choice, onChoose}: {q: Question; choice: unknown; onChoose: (v: unknown) => void}) {
  return (
    <div className="question">
      <Markdown text={q.prompt} className="question-prompt"/>
      {q.code && <pre className="code"><code>{q.code}</code></pre>}
      {(q.type === 'mcq') && (
        <div className="options">
          {q.options.map((opt, i) => (
            <button key={i} className={`option ${choice === i ? 'chosen' : ''}`} aria-pressed={choice === i} onClick={() => onChoose(i)}>
              <span className="option-key">{String.fromCharCode(65 + i)}</span><Markdown text={opt} inline/>
            </button>
          ))}
        </div>
      )}
      {q.type === 'shape' && (
        <input className="field" type="text" placeholder="(B, T, D) or error" value={(choice as string) ?? ''}
          onChange={e => onChoose(e.target.value.trim() === '' ? null : e.target.value)}/>
      )}
      {q.type === 'numeric' && (
        <input className="field" type="number" step="any" value={(choice as number) ?? ''}
          onChange={e => onChoose(e.target.value === '' ? null : Number(e.target.value))}/>
      )}
      {!['mcq', 'shape', 'numeric'].includes(q.type) && <p className="error">Question type "{q.type}" is not supported in diagnostics yet.</p>}
    </div>
  );
}

function Results({state, diagId}: {state: DiagnosticState; diagId: string}) {
  const {course} = useCourseCtx();
  const store = useStore();
  const diag = course.diagnostics[diagId];
  const results = diagnosticResults(course, diagId, state);
  const recs = recommendations(course, results, store.get);
  const other = diagId === 'entry' ? 'exit' : diagId === 'exit' ? 'entry' : undefined;
  const otherState = other ? store.get<DiagnosticState | undefined>(keys.diagnostic(course.id, other), undefined) : undefined;
  const otherResults = other && otherState?.finishedAt && course.diagnostics[other] ? diagnosticResults(course, other, otherState) : null;
  const total = results.reduce((n, r) => n + r.correct, 0);

  return (
    <div className="diagnostic">
      <h1>{diag.title}: results</h1>
      <p className="big-score">{total}/{diag.questions.length} correct · {diag.questions.length - state.choices.filter(c => c !== null).length} unanswered</p>
      <Panel title="By domain">
        <ul className="skills">
          {results.map(r => {
            const d = course.domains.find(x => x.id === r.domain)!;
            const before = otherResults?.find(o => o.domain === r.domain);
            return (
              <li key={r.domain}>
                <span className="skill-name">{d.name}</span>
                <span className="skill-lv">{r.correct}/{r.total}{r.answered < r.total ? ` · ${r.total - r.answered} unknown` : ''}
                  {before && ` · ${other}: ${before.correct}/${before.total}`}</span>
                <Bar value={r.correct} max={r.total} color={d.color} label={d.name}/>
              </li>
            );
          })}
        </ul>
      </Panel>
      {recs.length > 0 && (
        <Panel title="Practise next">
          <ul className="recs">
            {recs.map(({result, sessions}) => (
              <li key={result.domain}>
                <strong>{course.domains.find(d => d.id === result.domain)!.name}</strong>
                {sessions.length === 0 ? <span className="muted"> · all sessions cleared; use the review queue</span>
                  : sessions.map(s => <Link key={s.id} to={`/c/${course.id}/s/${s.id}`} className="rec-link">{s.title}</Link>)}
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {diagId === 'entry' && <Placement diagId={diagId} state={state}/>}
      <Panel title="Answers">
        <ol className="answer-review">
          {diag.questions.map((q, i) => {
            const c = state.choices[i];
            const status = c === null || c === undefined ? 'unknown' : isCorrect(q, c) ? 'right' : 'wrong';
            return (
              <li key={q.id} className={status}>
                <span className="answer-mark">{status === 'right' ? <Check size={14}/> : status === 'wrong' ? <X size={14}/> : <Minus size={14}/>}</span>
                <div>
                  <Markdown text={q.prompt}/>
                  {q.type === 'mcq' && <p className="small">Answer: <Markdown text={q.options[q.answer]} inline/>
                    {status === 'wrong' && <> · you chose: <Markdown text={q.options[c as number]} inline/></>}</p>}
                  <Markdown text={q.type === 'flashcard' ? q.answer : q.explanation} className="muted small"/>
                </div>
              </li>
            );
          })}
        </ol>
      </Panel>
      <button className="btn" onClick={() => { if (confirm('Discard this attempt and retake?')) store.remove(keys.diagnostic(course.id, diagId)); }}>
        Retake
      </button>
    </div>
  );
}

/** Placement: units whose placement questions were all right can have their lessons marked as known (no XP, reversible per lesson). */
function Placement({diagId, state}: {diagId: string; state: DiagnosticState}) {
  const {course} = useCourseCtx();
  const store = useStore();
  const diag = course.diagnostics[diagId];
  // A unit counts as known only with at least 2 placement questions, all answered and right: one lucky guess must not skip a unit.
  const known = course.units.flatMap((u, i) => {
    const idx = diag.questions.flatMap((q, j) => q.covers === i + 1 ? [j] : []);
    return idx.length >= 2 && idx.every(j => state.choices[j] !== null && state.choices[j] !== undefined && isCorrect(diag.questions[j], state.choices[j]))
      ? [{unit: u, n: i + 1}] : [];
  });
  const candidates = known.flatMap(({unit}) => unit.sessions.map(id => course.sessions[id])).filter(s =>
    !s.boss && !store.get<SessionState | undefined>(keys.session(course.id, s.id), undefined)?.completedAt);
  if (!known.length) return null;
  return (
    <Panel title="Already know this?">
      {candidates.length === 0 ? <p className="muted">Lessons in the units you aced are already done or marked known.</p> : (
        <>
          <p className="muted">You got every placement question right for unit{known.length > 1 ? 's' : ''} {known.map(k => `${k.n} (${k.unit.title})`).join(', ')}.
            Mark these {candidates.length} lessons as known to skip them? Boss lessons stay open, and each one can be reopened with "Study it anyway".</p>
          <ul className="recs">{candidates.map(s => <li key={s.id}>{s.title}</li>)}</ul>
          <button className="btn primary" onClick={() => {
            for (const s of candidates) store.update<SessionState>(keys.session(course.id, s.id), {completedAt: null, readings: []},
              cur => ({...cur, completedAt: Date.now(), known: true}));
          }}>Mark {candidates.length} as known</button>
        </>
      )}
    </Panel>
  );
}
