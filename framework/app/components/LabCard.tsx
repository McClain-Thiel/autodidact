import {CheckCircle2, Download, Lightbulb, Skull} from 'lucide-react';
import type {Lab} from '../../schema';
import {bumpDay, keys, useStore, type LabState} from '../progress';
import {Markdown} from './ui';

const emptyLab: LabState = {attempted: false, completed: false, hints: 0};

export default function LabCard({courseId, lab, boss}: {courseId: string; lab: Lab; boss?: boolean}) {
  const store = useStore();
  const key = keys.lab(courseId, lab.id);
  const state = store.get<LabState>(key, emptyLab);
  const update = (patch: Partial<LabState>) => store.set(key, {...state, ...patch});

  return (
    <div className={`lab ${boss ? 'boss' : ''}`}>
      <div className="exercise-head">
        <h3>{boss && <Skull size={18} aria-label="Boss"/>} {lab.id} · {lab.title}</h3>
        <span className="muted small">{lab.minutes} min timebox{state.completed ? ' · cleared' : ''}</span>
      </div>
      <Markdown text={lab.scenario}/>
      <p className="label">Done when</p>
      <ul className="checklist">{lab.criteria.map((c, i) => <li key={i}><Markdown text={c} inline/></li>)}</ul>

      <div className="toolbar">
        <a className="btn primary" href={lab.notebook} download onClick={() => !state.attempted && update({attempted: true})}>
          <Download size={14}/> Starter notebook
        </a>
        <a className="btn" href={lab.solutionNotebook} download>Solution notebook</a>
        <span className="muted small">Run locally with PyTorch, or upload to Colab.</span>
      </div>

      <p className="label">Hints {state.hints > 0 && <span className="muted small">(each hint costs XP)</span>}</p>
      <ol className="hints">
        {lab.hints.slice(0, state.hints).map((h, i) => <li key={i}><Markdown text={h} inline/></li>)}
      </ol>
      {state.hints < lab.hints.length && !state.completed && (
        <button className="btn" onClick={() => update({hints: state.hints + 1})}>
          <Lightbulb size={14}/> Reveal hint {state.hints + 1}/{lab.hints.length}
        </button>
      )}

      {lab.rubric.length > 0 && (
        <details>
          <summary>Timebox and rubric</summary>
          <ul>{lab.rubric.map((r, i) => <li key={i}><Markdown text={r} inline/></li>)}</ul>
        </details>
      )}

      <div className="question-actions">
        {state.completed
          ? <button className="btn" onClick={() => update({completed: false, completedAt: undefined})}><CheckCircle2 size={14}/> Cleared (undo)</button>
          : <button className="btn primary" onClick={() => { update({completed: true, attempted: true, completedAt: Date.now()}); bumpDay(store, courseId); }}>
              All tests pass locally
            </button>}
      </div>
    </div>
  );
}
