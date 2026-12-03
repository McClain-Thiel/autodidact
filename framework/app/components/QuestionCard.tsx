import {useState, type KeyboardEvent} from 'react';
import {ArrowDown, ArrowUp, Check, X} from 'lucide-react';
import type {Question} from '../../schema';
import {isCorrect, parseShape, recordAnswer} from '../engine';
import {bumpDay, keys, useStore, type CheckState} from '../progress';
import {Markdown} from './ui';

// Deterministic shuffle so "order" questions look the same on every visit.
function shuffled(n: number, seed: string): number[] {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const idx = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx.every((v, i) => v === i) && n > 1 ? [idx[1], idx[0], ...idx.slice(2)] : idx;
}

function initialDraft(q: Question): unknown {
  switch (q.type) {
    case 'multi': return [];
    case 'order': return shuffled(q.items.length, q.id);
    case 'shape': return '';
    case 'numeric': return '';
    default: return null;
  }
}

function hasAnswer(q: Question, draft: unknown): boolean {
  if (q.type === 'multi') return (draft as number[]).length > 0;
  if (q.type === 'shape') return parseShape(String(draft)) !== null;
  if (q.type === 'numeric') return String(draft).trim() !== '' && Number.isFinite(Number(draft));
  if (q.type === 'order') return true;
  return draft !== null;
}

type CardProps = {courseId: string; question: Question; index?: number; onAnswer?: (correct: boolean) => void};

export default function QuestionCard(props: CardProps) {
  return props.question.type === 'flashcard'
    ? <Flashcard {...props} question={props.question}/>
    : <ObjectiveCard {...props}/>;
}

const GRADES = [
  {id: 'missed', label: 'Missed', hint: 'back now'},
  {id: 'shaky', label: 'Shaky', hint: 'back tomorrow'},
  {id: 'solid', label: 'Solid', hint: 'back in days'},
] as const;

function Flashcard({courseId, question: q, index, onAnswer}: Omit<CardProps, 'question'> & {question: Extract<Question, {type: 'flashcard'}>}) {
  const store = useStore();
  const key = keys.check(courseId, q.id);
  const saved = store.get<CheckState | undefined>(key, undefined);
  const [revealed, setRevealed] = useState(false);
  const [graded, setGraded] = useState<string | null>(null);
  const grade = (g: string) => {
    const next = recordAnswer(saved, q, g);
    store.set(key, next);
    bumpDay(store, courseId);
    setGraded(g);
    onAnswer?.(next.correct);
  };
  return (
    <div className={`question flashcard ${graded === 'missed' ? 'is-wrong' : graded ? 'is-correct' : ''}`}>
      <div className="question-head">
        {index !== undefined && <span className="question-num">Q{index + 1}</span>}
        <Markdown text={q.prompt} className="question-prompt"/>
        {saved && !graded && <span className="question-status muted">last: {String(saved.choice)}</span>}
      </div>
      {q.code && <pre className="code"><code>{q.code}</code></pre>}
      {!revealed
        ? <div className="question-actions"><button className="btn" onClick={() => setRevealed(true)}>Reveal answer</button></div>
        : (
          <>
            <div className="feedback">
              <Markdown text={q.answer}/>
              {q.source && <p className="small"><a href={q.source} target="_blank" rel="noreferrer">Source</a></p>}
            </div>
            <div className="question-actions grades">
              {GRADES.map(g => (
                <button key={g.id} className={`btn ${graded === g.id ? 'primary' : ''}`} onClick={() => grade(g.id)} title={g.hint}>{g.label}</button>
              ))}
              <span className="muted small">How close was your answer?</span>
            </div>
          </>
        )}
    </div>
  );
}

function ObjectiveCard({courseId, question: q, index, onAnswer}: CardProps) {
  if (q.type === 'flashcard') throw new Error('ObjectiveCard cannot render flashcards');
  const store = useStore();
  const key = keys.check(courseId, q.id);
  const saved = store.get<CheckState | undefined>(key, undefined);
  const [draft, setDraft] = useState<unknown>(() => initialDraft(q));
  const [revealed, setRevealed] = useState(false);

  const submit = (sure: boolean) => {
    if (!hasAnswer(q, draft)) return;
    const response = q.type === 'numeric' ? Number(draft) : draft;
    const next = recordAnswer(saved, q, response, sure);
    store.set(key, next);
    bumpDay(store, courseId);
    setRevealed(true);
    onAnswer?.(next.correct);
  };

  // Keyboard: A–H or 1–9 pick an option or code line, Enter checks (sure), Shift+Enter checks (not sure), R retries.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';
    if (e.key === 'Enter') {
      if (revealed) return;
      e.preventDefault();
      submit(!e.shiftKey);
      return;
    }
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (revealed) {
      if (e.key.toLowerCase() === 'r') { e.preventDefault(); retry(); }
      return;
    }
    const letter = /^[a-h]$/i.test(e.key) ? e.key.toLowerCase().charCodeAt(0) - 97 : /^[1-9]$/.test(e.key) ? Number(e.key) - 1 : -1;
    if (letter < 0) return;
    if (q.type === 'mcq' && letter < q.options.length) { e.preventDefault(); setDraft(letter); }
    if (q.type === 'multi' && letter < q.options.length) {
      e.preventDefault();
      const cur = draft as number[];
      setDraft(cur.includes(letter) ? cur.filter(x => x !== letter) : [...cur, letter]);
    }
    if (q.type === 'buggy-line' && /^[1-9]$/.test(e.key) && letter < q.code.replace(/\n$/, '').split('\n').length) { e.preventDefault(); setDraft(letter + 1); }
  };
  const retry = () => { setDraft(initialDraft(q)); setRevealed(false); };

  const lastCorrect = revealed && saved ? isCorrect(q, saved.choice) : null;
  const confidentMiss = lastCorrect === false && saved?.sure;
  const locked = revealed;

  return (
    <div className={`question ${lastCorrect === true ? 'is-correct' : lastCorrect === false ? 'is-wrong' : ''}`}
      tabIndex={-1} onKeyDown={onKeyDown}>
      <div className="question-head">
        {index !== undefined && <span className="question-num">Q{index + 1}</span>}
        <Markdown text={q.prompt} className="question-prompt"/>
        {saved && !revealed && (
          <span className={`question-status ${saved.firstCorrect ? 'ok' : 'bad'}`} title="First attempt result">
            {saved.firstCorrect ? 'first try: correct' : 'first try: wrong'}
          </span>
        )}
      </div>

      {q.code && q.type !== 'buggy-line' && <pre className="code"><code>{q.code}</code></pre>}

      {(q.type === 'mcq' || q.type === 'multi') && (
        <div className="options" role={q.type === 'mcq' ? 'radiogroup' : 'group'}>
          {q.options.map((opt, i) => {
            const chosen = q.type === 'mcq' ? draft === i : (draft as number[]).includes(i);
            const isAnswer = q.type === 'mcq' ? q.answer === i : q.answer.includes(i);
            return (
              <button key={i} disabled={locked}
                className={`option ${chosen ? 'chosen' : ''} ${locked && isAnswer ? 'answer' : ''}`}
                aria-pressed={chosen}
                onClick={() => setDraft(q.type === 'mcq' ? i
                  : chosen ? (draft as number[]).filter(x => x !== i) : [...(draft as number[]), i])}>
                <span className="option-key">{String.fromCharCode(65 + i)}</span>
                <Markdown text={opt} inline/>
              </button>
            );
          })}
          {q.type === 'multi' && <p className="muted small">Select all that apply.</p>}
        </div>
      )}

      {q.type === 'numeric' && (
        <label className="field">
          <input type="number" step="any" value={String(draft)} disabled={locked}
            onChange={e => setDraft(e.target.value)} />
          {q.unit && <span>{q.unit}</span>}
        </label>
      )}

      {q.type === 'shape' && (
        <label className="field">
          <span className="muted small">Shape, e.g. <code>(32, 4, 8)</code>, or <code>error</code></span>
          <input type="text" value={String(draft)} disabled={locked} placeholder="(B, T, D)"
            onChange={e => setDraft(e.target.value)} />
        </label>
      )}

      {q.type === 'buggy-line' && (
        <pre className="code code-lines" role="radiogroup" aria-label="Pick the buggy line">
          {q.code.replace(/\n$/, '').split('\n').map((line, i) => {
            const n = i + 1;
            return (
              <button key={n} disabled={locked} aria-pressed={draft === n}
                className={`code-line ${draft === n ? 'chosen' : ''} ${locked && q.answer.includes(n) ? 'answer' : ''}`}
                onClick={() => setDraft(n)}>
                <span className="line-no">{n}</span><code>{line || ' '}</code>
              </button>
            );
          })}
        </pre>
      )}

      {q.type === 'order' && (
        <ol className="order-list">
          {(draft as number[]).map((item, pos, arr) => (
            <li key={item} className={locked ? (item === pos ? 'answer' : 'wrong') : ''}>
              <Markdown text={q.items[item]} inline/>
              {!locked && (
                <span className="order-buttons">
                  <button aria-label="Move up" disabled={pos === 0}
                    onClick={() => setDraft(arr.map((v, i) => i === pos - 1 ? item : i === pos ? arr[pos - 1] : v))}><ArrowUp size={14}/></button>
                  <button aria-label="Move down" disabled={pos === arr.length - 1}
                    onClick={() => setDraft(arr.map((v, i) => i === pos + 1 ? item : i === pos ? arr[pos + 1] : v))}><ArrowDown size={14}/></button>
                </span>
              )}
            </li>
          ))}
        </ol>
      )}

      <div className="question-actions">
        {!revealed && (
          <>
            <button className="btn primary" disabled={!hasAnswer(q, draft)} onClick={() => submit(true)} title="Enter">Check — I'm sure</button>
            <button className="btn" disabled={!hasAnswer(q, draft)} onClick={() => submit(false)} title="Shift+Enter">Check — not sure</button>
            <span className="muted small kbd-hint">{q.type === 'mcq' || q.type === 'multi' ? 'Keys: A–D to pick, ' : q.type === 'buggy-line' ? 'Keys: 1–9 to pick a line, ' : ''}Enter = sure, Shift+Enter = not sure</span>
          </>
        )}
        {revealed && <button className="btn" onClick={retry} title="R">Try again</button>}
      </div>

      <div aria-live="polite">
      {revealed && saved && (
        <div className={`feedback ${confidentMiss ? 'confident-miss' : ''}`}>
          <strong>{lastCorrect ? <><Check size={16}/> Correct{saved.sure ? '' : ', and worth re-checking soon'}</> : <><X size={16}/> Not quite</>}</strong>
          {confidentMiss && <p className="small"><strong>You were sure about this one.</strong> Read the explanation carefully: confident misses are the ones that stick once corrected.</p>}
          {q.type === 'numeric' && !lastCorrect && <span> Answer: {q.answer}{q.unit ? ` ${q.unit}` : ''}</span>}
          {q.type === 'shape' && !lastCorrect && <span> Answer: {q.answer === 'error' ? 'error' : `(${q.answer.join(', ')})`}</span>}
          <Markdown text={q.explanation}/>
          <p className="muted small">Next review: {saved.interval === 0 ? 'in 10 minutes' : `in ${saved.interval} day${saved.interval === 1 ? '' : 's'}`}</p>
        </div>
      )}
      </div>
    </div>
  );
}
