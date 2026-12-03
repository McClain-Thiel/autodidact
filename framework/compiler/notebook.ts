import type {Lab} from '../schema';

const lines = (text: string) => text.replace(/\n$/, '').split('\n').map((l, i, all) => i < all.length - 1 ? l + '\n' : l);
const markdown = (text: string) => ({cell_type: 'markdown', metadata: {}, source: lines(text)});
const code = (text: string) => ({cell_type: 'code', metadata: {}, execution_count: null, outputs: [], source: lines(text)});

/** Starter or solution notebook: brief, code, tests, then hints and rubric. */
export function labNotebook(lab: Lab, solution: boolean) {
  const brief = [
    `# ${lab.id} · ${lab.title}${solution ? ' (reference solution)' : ''}`,
    '',
    lab.scenario,
    '',
    `**Timebox:** ${lab.minutes} min`,
    '',
    '**Done when:**',
    ...lab.criteria.map(c => `- ${c}`),
  ].join('\n');
  const runner = `${lab.tests.replace(/\n$/, '')}\n\nimport unittest\nunittest.main(argv=["lab"], exit=False, verbosity=2)\n`;
  return {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {kernelspec: {display_name: 'Python 3', language: 'python', name: 'python3'}, language_info: {name: 'python'}},
    cells: [
      markdown(brief),
      code(solution ? lab.solution : lab.starter),
      markdown('## Tests\nDo not edit the tests; fix the code above until they pass.'),
      code(runner),
      markdown('## Hints\n' + lab.hints.map((h, i) => `${i + 1}. ${h}`).join('\n')),
      ...(lab.rubric.length ? [markdown('## Rubric\n' + lab.rubric.map(r => `- ${r}`).join('\n'))] : []),
    ],
  };
}
