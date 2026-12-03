// Compiles every course found in the content directories into a JSON bundle the app loads,
// plus downloadable lab notebooks. Fails with every problem listed, not just the first.
// Content directories: AUTODIDACT_CONTENT (path-delimiter separated), else autodidact.config.json, else courses/.
import {existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {delimiter, join, relative, resolve} from 'node:path';
import {parse as parseYaml} from 'yaml';
import type {ZodType} from 'zod';
import {
  CourseManifestSchema, DiagnosticSchema, ExerciseMetaSchema, LabMetaSchema, SessionFrontmatterSchema, SourceSchema,
  type CompiledCourse, type CourseSummary, type Diagnostic, type Exercise, type Lab, type Question, type Session, type Source,
} from '../schema';
import {labNotebook} from './notebook';

const root = resolve(import.meta.dirname, '../..');
const configFile = join(root, 'autodidact.config.json');
const generatedDir = join(root, 'framework/generated');
const publicGeneratedDir = join(root, 'framework/public/generated');

class ContentError extends Error {}
const errors: string[] = [];
const fail = (file: string, message: string) => errors.push(`${relative(root, file)}: ${message}`);

function read(file: string): string {
  if (!existsSync(file)) throw new ContentError(`${relative(root, file)}: missing file`);
  return readFileSync(file, 'utf8');
}

function validate<T>(schema: ZodType<T, any, any>, data: unknown, file: string): T | null {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  for (const issue of result.error.issues) fail(file, `${issue.path.join('.') || '(root)'}: ${issue.message}`);
  return null;
}

function yamlFile(file: string): unknown {
  try {
    return parseYaml(read(file));
  } catch (e) {
    if (e instanceof ContentError) throw e;
    throw new ContentError(`${relative(root, file)}: invalid YAML: ${(e as Error).message}`);
  }
}

function splitFrontmatter(text: string, file: string): {data: unknown; body: string} {
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (!match) throw new ContentError(`${relative(root, file)}: expected YAML frontmatter between --- lines`);
  try {
    return {data: parseYaml(match[1]), body: match[2].trim()};
  } catch (e) {
    throw new ContentError(`${relative(root, file)}: invalid frontmatter YAML: ${(e as Error).message}`);
  }
}

const subdirs = (dir: string) => existsSync(dir) ? readdirSync(dir).filter(d => statSync(join(dir, d)).isDirectory()).sort() : [];
const files = (dir: string, ext: string) => existsSync(dir) ? readdirSync(dir).filter(f => f.endsWith(ext)).sort() : [];

function compileCourse(dir: string): CompiledCourse | null {
  const manifestFile = join(dir, 'course.yaml');
  const manifest = validate(CourseManifestSchema, yamlFile(manifestFile), manifestFile);
  if (!manifest) return null;

  const sourcesFile = join(dir, 'sources.yaml');
  const sources: Record<string, Source> = {};
  for (const [key, value] of Object.entries((yamlFile(sourcesFile) ?? {}) as Record<string, unknown>)) {
    const source = validate(SourceSchema, value, `${sourcesFile}#${key}`);
    if (source) sources[key] = source;
  }

  const sessions: Record<string, Session> = {};
  for (const name of files(join(dir, 'sessions'), '.md')) {
    const file = join(dir, 'sessions', name);
    const {data, body} = splitFrontmatter(read(file), file);
    const session = validate(SessionFrontmatterSchema, data, file);
    if (!session) continue;
    if (sessions[session.id]) fail(file, `duplicate session id ${session.id}`);
    sessions[session.id] = {...session, body};
  }

  const exercises: Record<string, Exercise> = {};
  for (const exId of subdirs(join(dir, 'exercises'))) {
    const exDir = join(dir, 'exercises', exId);
    const meta = validate(ExerciseMetaSchema, yamlFile(join(exDir, 'exercise.yaml')), join(exDir, 'exercise.yaml'));
    if (!meta) continue;
    const tests = read(join(exDir, 'tests.py'));
    if (!/^def test_/m.test(tests)) fail(join(exDir, 'tests.py'), 'defines no test_* functions');
    exercises[exId] = {...meta, id: exId, starter: read(join(exDir, 'starter.py')), solution: read(join(exDir, 'solution.py')), tests};
  }

  const labs: Record<string, Lab> = {};
  for (const labId of subdirs(join(dir, 'labs'))) {
    const labDir = join(dir, 'labs', labId);
    const meta = validate(LabMetaSchema, yamlFile(join(labDir, 'lab.yaml')), join(labDir, 'lab.yaml'));
    if (!meta) continue;
    const tests = read(join(labDir, 'tests.py'));
    if (!/unittest\.TestCase/.test(tests)) fail(join(labDir, 'tests.py'), 'defines no unittest.TestCase');
    const base = `/generated/${manifest.id}/labs/${labId}`;
    labs[labId] = {
      ...meta, id: labId, tests,
      starter: read(join(labDir, 'starter.py')), solution: read(join(labDir, 'solution.py')),
      notebook: `${base}.ipynb`, solutionNotebook: `${base}-solution.ipynb`,
    };
  }

  const diagnostics: Record<string, Diagnostic> = {};
  for (const diagId of manifest.diagnostics) {
    const file = join(dir, 'diagnostics', `${diagId}.yaml`);
    const diag = validate(DiagnosticSchema, yamlFile(file), file);
    if (diag && diag.id !== diagId) fail(file, `id ${diag.id} does not match file name ${diagId}`);
    if (diag) diagnostics[diagId] = diag;
  }

  const pages = manifest.pages.map(p => ({...p, body: read(join(dir, 'pages', `${p.id}.md`))}));

  // ---- Cross-references ----
  const domainIds = new Set(manifest.domains.map(d => d.id));
  const questionIds = new Map<string, string>();
  const checkQuestion = (q: Question, where: string) => {
    if (questionIds.has(q.id)) fail(where, `question id ${q.id} also used in ${questionIds.get(q.id)}`);
    questionIds.set(q.id, relative(root, where));
    if (q.domain && !domainIds.has(q.domain)) fail(where, `question ${q.id}: unknown domain ${q.domain}`);
  };
  for (const s of Object.values(sessions)) {
    const where = join(dir, 'sessions', s.id);
    if (!domainIds.has(s.domain)) fail(where, `unknown domain ${s.domain}`);
    for (const a of s.activities) {
      if (a.type === 'reading' && !sources[a.source]) fail(where, `unknown source ${a.source}`);
      if ((a.type === 'video' || a.type === 'project') && a.source && !sources[a.source]) fail(where, `unknown source ${a.source}`);
      if (a.type === 'video' && a.start !== undefined && a.end !== undefined && a.end <= a.start) fail(where, `video "${a.title}" ends before it starts`);
      if (a.type === 'exercise' && !exercises[a.id]) fail(where, `unknown exercise ${a.id}`);
      if (a.type === 'lab' && !labs[a.id]) fail(where, `unknown lab ${a.id}`);
      if (a.type === 'diagnostic' && !diagnostics[a.id]) fail(where, `unknown diagnostic ${a.id}`);
      if (a.type === 'check' || a.type === 'interview') a.questions.forEach(q => checkQuestion(q, where));
    }
  }
  for (const d of Object.values(diagnostics)) {
    for (const q of d.questions) {
      checkQuestion(q, join(dir, 'diagnostics', d.id));
      if (!q.domain) fail(join(dir, 'diagnostics', d.id), `question ${q.id} needs a domain for scoring`);
      if (q.covers !== undefined && q.covers > manifest.units.length) fail(join(dir, "diagnostics", d.id), `question ${q.id}: covers unit ${q.covers}, which does not exist`);
    }
  }
  const placed = new Set<string>();
  for (const u of manifest.units) for (const sid of u.sessions) {
    if (placed.has(sid)) fail(manifestFile, `session ${sid} appears in more than one unit`);
    placed.add(sid);
    if (!sessions[sid]) fail(manifestFile, `unit "${u.title}" references unknown session ${sid}`);
  }
  for (const sid of Object.keys(sessions)) if (!placed.has(sid)) fail(manifestFile, `session ${sid} is not in any unit`);

  const {diagnostics: _d, pages: _p, ...rest} = manifest;
  return {...rest, sessions, sources, exercises, labs, diagnostics, pages};
}

/** Each entry is a folder of course folders, or a single course folder (one with a course.yaml). */
function contentDirs(): string[] {
  let dirs: string[];
  let origin: string;
  if (process.env.AUTODIDACT_CONTENT) {
    dirs = process.env.AUTODIDACT_CONTENT.split(delimiter).filter(Boolean);
    origin = 'AUTODIDACT_CONTENT';
  } else if (existsSync(configFile)) {
    const config = JSON.parse(readFileSync(configFile, 'utf8')) as {content?: unknown};
    if (!Array.isArray(config.content) || !config.content.every(d => typeof d === 'string')) {
      throw new Error(`${relative(root, configFile)}: "content" must be an array of paths`);
    }
    dirs = config.content;
    origin = relative(root, configFile);
  } else {
    dirs = ['courses'];
    origin = 'default';
  }
  const resolved = dirs.map(d => resolve(root, d.replace(/^~(?=\/|$)/, process.env.HOME ?? '~')));
  const missing = resolved.filter(d => !existsSync(d) || !statSync(d).isDirectory());
  if (missing.length) throw new Error(`Content directory not found (from ${origin}): ${missing.join(', ')}`);
  console.log(`Content (${origin}): ${resolved.map(d => relative(root, d) || '.').join(', ')}`);
  return resolved;
}

function main() {
  const courses: CompiledCourse[] = [];
  const courseDirs = contentDirs().flatMap(dir =>
    existsSync(join(dir, 'course.yaml')) ? [dir] : subdirs(dir).map(name => join(dir, name)).filter(d => existsSync(join(d, 'course.yaml'))));
  for (const courseDir of courseDirs) {
    try {
      const course = compileCourse(courseDir);
      if (course) courses.push(course);
    } catch (e) {
      if (!(e instanceof ContentError)) throw e;
      errors.push(e.message);
    }
  }
  if (!courses.length && !errors.length) errors.push('no courses found: each content directory should hold course folders with a course.yaml');
  const ids = courses.map(c => c.id);
  if (new Set(ids).size !== ids.length) errors.push(`duplicate course ids: ${ids.join(', ')}`);

  if (errors.length) {
    console.error(`Content build failed with ${errors.length} problem(s):\n` + errors.map(e => `  - ${e}`).join('\n'));
    process.exit(1);
  }

  rmSync(generatedDir, {recursive: true, force: true});
  rmSync(publicGeneratedDir, {recursive: true, force: true});
  mkdirSync(join(generatedDir, 'courses'), {recursive: true});
  const summaries: CourseSummary[] = [];
  for (const course of courses) {
    writeFileSync(join(generatedDir, 'courses', `${course.id}.json`), JSON.stringify(course));
    const labDir = join(publicGeneratedDir, course.id, 'labs');
    mkdirSync(labDir, {recursive: true});
    for (const lab of Object.values(course.labs)) {
      writeFileSync(join(labDir, `${lab.id}.ipynb`), JSON.stringify(labNotebook(lab, false), null, 1));
      writeFileSync(join(labDir, `${lab.id}-solution.ipynb`), JSON.stringify(labNotebook(lab, true), null, 1));
    }
    summaries.push({
      id: course.id, title: course.title, description: course.description,
      sessions: Object.keys(course.sessions).length,
      units: course.units.length,
    });
    console.log(`${course.id}: ${summaries.at(-1)!.sessions} sessions, ${Object.keys(course.exercises).length} exercises, ` +
      `${Object.keys(course.labs).length} labs, ${Object.keys(course.diagnostics).length} diagnostics`);
  }
  writeFileSync(join(generatedDir, 'index.json'), JSON.stringify(summaries));
}

main();
