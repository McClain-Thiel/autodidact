import {useEffect, useState} from 'react';
import {Mic, Pause, Play} from 'lucide-react';
import {bumpDay, keys, useStore, type OralState} from '../progress';
import {Markdown} from './ui';

export default function OralCard({courseId, sessionId, prompt, seconds, criteria}:
  {courseId: string; sessionId: string; prompt: string; seconds: number; criteria: string[]}) {
  const store = useStore();
  const key = keys.oral(courseId, sessionId);
  const state = store.get<OralState>(key, {checks: criteria.map(() => false)});
  const [left, setLeft] = useState(seconds);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setLeft(l => {
      if (l <= 1) { setRunning(false); return 0; }
      return l - 1;
    }), 1000);
    return () => clearInterval(t);
  }, [running]);

  const toggle = (i: number) => store.set(key, {...state, checks: state.checks.map((c, j) => j === i ? !c : c)});
  const mmss = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;

  return (
    <div className="oral">
      <div className="exercise-head">
        <h3><Mic size={18}/> Explain it out loud</h3>
        <span className={`timer ${left === 0 ? 'bad' : ''}`}>{mmss}</span>
      </div>
      <Markdown text={prompt}/>
      <div className="toolbar">
        <button className="btn primary" onClick={() => { if (left === 0) setLeft(seconds); setRunning(r => !r); }}>
          {running ? <><Pause size={14}/> Pause</> : <><Play size={14}/> {left === seconds ? 'Start' : left === 0 ? 'Restart' : 'Resume'}</>}
        </button>
        <span className="muted small">Talk to a rubber duck or record yourself, then tick what you covered.</span>
      </div>
      <ul className="checklist">
        {criteria.map((c, i) => (
          <li key={i}>
            <label><input type="checkbox" checked={!!state.checks[i]} onChange={() => toggle(i)}/> <Markdown text={c} inline/></label>
          </li>
        ))}
      </ul>
      <div className="question-actions">
        {state.doneAt
          ? <span className="ok small">Done · {state.checks.filter(Boolean).length}/{criteria.length} covered</span>
          : <button className="btn" onClick={() => { store.set(key, {...state, doneAt: Date.now()}); bumpDay(store, courseId); }}>Mark done</button>}
      </div>
    </div>
  );
}
