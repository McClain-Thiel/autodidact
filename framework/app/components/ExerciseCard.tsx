import {useEffect, useState} from 'react';
import {Download, Lightbulb, Play, RotateCcw, Square} from 'lucide-react';
import type {Exercise} from '../../schema';
import {bumpDay, keys, useStore, type CodeState} from '../progress';
import {run, stop, subscribe, type PythonStatus, type RunResult} from '../python';
import {download, Markdown} from './ui';

export default function ExerciseCard({courseId, exercise: ex}: {courseId: string; exercise: Exercise}) {
  const store = useStore();
  const key = keys.code(courseId, ex.id);
  const saved = store.get<CodeState | undefined>(key, undefined);
  const [code, setCode] = useState(saved?.code ?? ex.starter);
  const [status, setStatus] = useState<PythonStatus>('loading');
  const [fatal, setFatal] = useState<string>();
  const [result, setResult] = useState<RunResult | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);
  const [showSolution, setShowSolution] = useState(false);

  useEffect(() => subscribe((s, message) => { setStatus(s); setFatal(message); }), []);

  // Save drafts as you type (debounced) so nothing is lost on navigation.
  useEffect(() => {
    if (code === (saved?.code ?? ex.starter)) return;
    const t = setTimeout(() => store.update<CodeState>(key, {code, passed: false, attempts: 0}, cur => ({...cur, code})), 600);
    return () => clearTimeout(t);
  }, [code]);

  const runTests = async () => {
    setRunError(null);
    try {
      const r = await run(code, ex.tests);
      setResult(r);
      const passed = r.results.length > 0 && r.results.every(t => t.passed);
      bumpDay(store, courseId);
      store.update<CodeState>(key, {code, passed: false, attempts: 0}, cur => ({
        code, attempts: cur.attempts + 1,
        passed: passed || cur.passed,
        passedAt: cur.passedAt ?? (passed ? Date.now() : undefined),
      }));
    } catch (e) {
      setRunError((e as Error).message);
    }
  };

  const passedCount = result?.results.filter(t => t.passed).length ?? 0;

  return (
    <div className="exercise">
      <div className="exercise-head">
        <h3>{ex.title}</h3>
        <span className="muted small">{ex.minutes} min{saved?.passed ? ' · passed' : ''}</span>
      </div>
      <Markdown text={ex.prompt}/>
      <textarea className="code-editor" spellCheck={false} value={code} rows={Math.min(24, Math.max(8, code.split('\n').length + 1))}
        aria-label={`Code for ${ex.title}`}
        onChange={e => setCode(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Tab') {
            e.preventDefault();
            const el = e.currentTarget, s = el.selectionStart;
            setCode(code.slice(0, s) + '    ' + code.slice(el.selectionEnd));
            requestAnimationFrame(() => { el.selectionStart = el.selectionEnd = s + 4; });
          }
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); runTests(); }
        }}/>
      <div className="toolbar">
        <button className="btn primary" disabled={status !== 'ready'} onClick={runTests}><Play size={14}/> Run tests</button>
        {status === 'running' && <button className="btn" onClick={stop}><Square size={14}/> Stop</button>}
        <button className="btn" onClick={() => setShowHint(h => !h)}><Lightbulb size={14}/> Hint</button>
        <button className="btn" onClick={() => { if (confirm('Reset to the starter code? Your draft will be replaced.')) setCode(ex.starter); }}><RotateCcw size={14}/> Reset</button>
        <button className="btn" onClick={() => download(`${ex.id}.py`, `${code}\n\n# ---- tests ----\n${ex.tests}`)}><Download size={14}/> .py</button>
        <span className="muted small python-status">
          {status === 'loading' && 'Loading Python…'}{status === 'running' && 'Running…'}{status === 'ready' && 'Python ready · Ctrl/Cmd+Enter to run'}
        </span>
      </div>
      {fatal && <p className="error">{fatal}</p>}
      {runError && <p className="error">{runError}</p>}
      {showHint && <div className="hint"><Markdown text={ex.hint}/></div>}
      {result && (
        <div className="results">
          <p className={passedCount === result.results.length ? 'ok' : 'bad'}>
            <strong>{passedCount}/{result.results.length} tests passed</strong>
          </p>
          <ul>
            {result.results.map((t, i) => (
              <li key={i} className={t.passed ? 'ok' : 'bad'}>
                {t.passed ? 'PASS' : 'FAIL'} · {t.name}
                {t.error && <pre className="code small">{t.error}</pre>}
              </li>
            ))}
          </ul>
          {result.output && <><p className="muted small">Output</p><pre className="code small">{result.output}</pre></>}
        </div>
      )}
      {(saved?.attempts ?? 0) > 0 && (
        <details open={showSolution} onToggle={e => setShowSolution(e.currentTarget.open)}>
          <summary>Reference solution</summary>
          <pre className="code"><code>{ex.solution}</code></pre>
        </details>
      )}
    </div>
  );
}
