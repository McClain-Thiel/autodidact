// Runs exercise code + tests in Pyodide. Uses runner.py so the browser and the
// local content check (framework/check/check_courses.py) grade identically.
import {loadPyodide} from 'https://cdn.jsdelivr.net/pyodide/v0.28.3/full/pyodide.mjs';

let pyodide;
const ready = (async () => {
  pyodide = await loadPyodide({indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.28.3/full/'});
  await pyodide.loadPackage('numpy');
  const runner = await (await fetch(new URL('./runner.py', import.meta.url))).text();
  pyodide.runPython(runner);
})();
ready.then(
  () => self.postMessage({type: 'ready'}),
  error => self.postMessage({type: 'fatal', message: `Python failed to load: ${error.message}. Check your connection.`}),
);

self.onmessage = async ({data}) => {
  await ready;
  const output = [];
  const capture = line => { if (output.length < 500) output.push(line); };
  pyodide.setStdout({batched: capture});
  pyodide.setStderr({batched: capture});
  try {
    const run = pyodide.globals.get('run_exercise');
    const json = pyodide.globals.get('__import__')('json');
    const results = JSON.parse(json.dumps(run(data.code, data.tests)));
    run.destroy(); json.destroy();
    self.postMessage({type: 'result', id: data.id, results, output: output.join('\n')});
  } catch (error) {
    self.postMessage({type: 'result', id: data.id, results: [{name: 'Runner', passed: false, error: String(error.message ?? error)}], output: output.join('\n')});
  }
};
