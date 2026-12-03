// One shared Pyodide worker for all exercises. `stop()` kills a runaway run and starts fresh.
export interface TestResult {name: string; passed: boolean; error?: string}
export interface RunResult {results: TestResult[]; output: string}
export type PythonStatus = 'loading' | 'ready' | 'running' | 'failed';

type Listener = (status: PythonStatus, message?: string) => void;

let worker: Worker | null = null;
let status: PythonStatus = 'loading';
let fatal: string | undefined;
let nextId = 0;
const pending = new Map<number, {resolve: (r: RunResult) => void; reject: (e: Error) => void}>();
const listeners = new Set<Listener>();

function setStatus(s: PythonStatus, message?: string) {
  status = s;
  fatal = message;
  listeners.forEach(l => l(s, message));
}

function start() {
  setStatus('loading');
  worker = new Worker('/py/worker.mjs', {type: 'module'});
  worker.onmessage = ({data}) => {
    if (data.type === 'ready') setStatus('ready');
    else if (data.type === 'fatal') setStatus('failed', data.message);
    else if (data.type === 'result') {
      pending.get(data.id)?.resolve({results: data.results, output: data.output});
      pending.delete(data.id);
      if (!pending.size) setStatus('ready');
    }
  };
  worker.onerror = e => setStatus('failed', `Python worker crashed: ${e.message}`);
}

export function subscribe(listener: Listener): () => void {
  if (!worker) start();
  listeners.add(listener);
  listener(status, fatal);
  return () => { listeners.delete(listener); };
}

export function run(code: string, tests: string): Promise<RunResult> {
  if (!worker) start();
  const id = nextId++;
  setStatus('running');
  return new Promise((resolve, reject) => {
    pending.set(id, {resolve, reject});
    worker!.postMessage({id, code, tests});
  });
}

export function stop() {
  worker?.terminate();
  worker = null;
  pending.forEach(p => p.reject(new Error('Stopped. Check for an infinite loop.')));
  pending.clear();
  start();
}
