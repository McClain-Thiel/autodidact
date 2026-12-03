// Course content schema. Shared by the compiler (validates authored YAML/Markdown)
// and the app (types for the compiled JSON bundle).
import {z} from 'zod';

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/, 'ids use letters, digits, ".", "_" or "-"');
const minutes = z.number().int().positive().max(600);

export const DomainSchema = z.object({
  id,
  name: z.string(),
  color: z.string().optional(),
});

// ---------- Questions ----------

const questionBase = {
  id,
  domain: id.optional(),
  prompt: z.string(), // Markdown
  code: z.string().optional(),
  explanation: z.string(), // Markdown, shown after answering
};

export const QuestionSchema = z.discriminatedUnion('type', [
  z.object({...questionBase, type: z.literal('mcq'), options: z.array(z.string()).min(2).max(8), answer: z.number().int().min(0)}),
  z.object({...questionBase, type: z.literal('multi'), options: z.array(z.string()).min(2).max(8), answer: z.array(z.number().int().min(0)).min(1)}),
  z.object({...questionBase, type: z.literal('numeric'), answer: z.number(), tolerance: z.number().min(0).default(0), unit: z.string().optional()}),
  // Predict a tensor shape. `answer: error` means the operation raises.
  z.object({...questionBase, type: z.literal('shape'), answer: z.union([z.array(z.number().int().min(0)), z.literal('error')])}),
  // Click the buggy line in `code`. Lines are 1-based; any listed line counts as correct.
  z.object({...questionBase, type: z.literal('buggy-line'), code: z.string(), answer: z.array(z.number().int().min(1)).min(1)}),
  // Put `items` (authored in the correct order) back in order.
  z.object({...questionBase, type: z.literal('order'), items: z.array(z.string()).min(2).max(10)}),
  // Open interview question: answer aloud, reveal the model answer, self-grade (missed / shaky / solid).
  z.object({id, domain: id.optional(), type: z.literal('flashcard'), prompt: z.string(), code: z.string().optional(),
    answer: z.string(), source: z.string().url().optional()}),
]).superRefine((q, ctx) => {
  if ((q.type === 'mcq') && q.answer >= q.options.length) ctx.addIssue({code: 'custom', message: `answer ${q.answer} out of range`});
  if (q.type === 'multi' && q.answer.some(a => a >= q.options.length)) ctx.addIssue({code: 'custom', message: 'answer out of range'});
  if (q.type === 'buggy-line') {
    const lines = q.code.replace(/\n$/, '').split('\n').length;
    if (q.answer.some(a => a > lines)) ctx.addIssue({code: 'custom', message: `buggy line beyond ${lines} lines of code`});
  }
});

// ---------- Activities inside a session ----------

// Video timestamps accept seconds or "m:ss" / "h:mm:ss".
const timestamp = z.union([
  z.number().int().min(0),
  z.string().regex(/^\d+(:\d{2}){1,2}$/, 'use seconds or m:ss').transform(t => t.split(':').reduce((acc, part) => acc * 60 + Number(part), 0)),
]);

export const ActivitySchema = z.discriminatedUnion('type', [
  z.object({type: z.literal('reading'), source: id, focus: z.string(), minutes, url: z.string().url().optional()}),
  z.object({type: z.literal('check'), questions: z.array(QuestionSchema).min(1)}),
  z.object({type: z.literal('interview'), questions: z.array(QuestionSchema).min(1)}), // usually flashcards
  z.object({type: z.literal('exercise'), id}),
  z.object({type: z.literal('lab'), id}),
  z.object({type: z.literal('oral'), prompt: z.string(), seconds: z.number().int().positive(), criteria: z.array(z.string()).min(1)}),
  z.object({type: z.literal('diagnostic'), id}),
  // YouTube URLs are embedded (clipped to start/end); anything else renders as a link.
  z.object({type: z.literal('video'), title: z.string(), url: z.string().url(), minutes, source: id.optional(),
    start: timestamp.optional(), end: timestamp.optional(), focus: z.string().optional()}),
  z.object({type: z.literal('note'), body: z.string()}), // short Markdown written by the course author
  // A multi-hour external assignment (e.g. a CS336 assignment). Optional: it never blocks lesson completion.
  z.object({type: z.literal('project'), title: z.string(), url: z.string().url(), minutes: z.number().int().positive().max(6000), source: id.optional(),
    parts: z.array(z.string()).min(1), note: z.string().optional()}),
]);

export const SessionFrontmatterSchema = z.object({
  id,
  title: z.string(),
  domain: id,
  objective: z.string(),
  boss: z.boolean().default(false), // timed mock / checkpoint, rendered as a boss node
  activities: z.array(ActivitySchema).min(1),
});

// ---------- Course-level files ----------

export const SourceSchema = z.object({
  title: z.string(),
  author: z.string(),
  url: z.string().url(),
  type: z.string(),
});

// A unit (module) is a titled, ordered group of sessions. The course is the units in order.
export const UnitSchema = z.object({title: z.string(), sessions: z.array(id).min(1)});

export const CourseManifestSchema = z.object({
  id, // also the progress-key prefix; never rename without migrating saved progress
  title: z.string(),
  description: z.string(),
  theme: z.string().default('8bit'),
  domains: z.array(DomainSchema).min(1),
  units: z.array(UnitSchema).min(1),
  diagnostics: z.array(id).default([]), // files in diagnostics/<id>.yaml
  pages: z.array(z.object({id, title: z.string()})).default([]), // files in pages/<id>.md
});

export const DiagnosticSchema = z.object({
  id,
  title: z.string(),
  minutes,
  // `covers` (1-based unit number) lets placement mark a whole unit known; domain alone is too coarse to skip lessons on.
  questions: z.array(QuestionSchema.and(z.object({covers: z.number().int().min(1).optional()}))).min(1),
});

export const ExerciseMetaSchema = z.object({
  title: z.string(),
  prompt: z.string(),
  minutes,
  hint: z.string(),
  domain: id.optional(),
});

export const LabMetaSchema = z.object({
  title: z.string(),
  scenario: z.string(),
  minutes,
  criteria: z.array(z.string()).min(1),
  hints: z.array(z.string()).min(1),
  rubric: z.array(z.string()).default([]),
});

// ---------- Compiled bundle (what the app loads) ----------

export type Domain = z.infer<typeof DomainSchema>;
export type Question = z.infer<typeof QuestionSchema>;
export type Activity = z.infer<typeof ActivitySchema>;
export type Source = z.infer<typeof SourceSchema>;
export type Unit = z.infer<typeof UnitSchema>;
export type Diagnostic = z.infer<typeof DiagnosticSchema>;

export type Session = z.infer<typeof SessionFrontmatterSchema> & {body: string};

export type Exercise = z.infer<typeof ExerciseMetaSchema> & {
  id: string;
  starter: string;
  solution: string;
  tests: string; // Python defining test_* functions with plain asserts
};

export type Lab = z.infer<typeof LabMetaSchema> & {
  id: string;
  starter: string;
  solution: string;
  tests: string; // Python defining unittest.TestCase classes
  notebook: string; // public URL of the starter notebook
  solutionNotebook: string;
};

export interface CompiledCourse {
  id: string;
  title: string;
  description: string;
  theme: string;
  domains: Domain[];
  units: Unit[];
  sessions: Record<string, Session>;
  sources: Record<string, Source>;
  exercises: Record<string, Exercise>;
  labs: Record<string, Lab>;
  diagnostics: Record<string, Diagnostic>;
  pages: {id: string; title: string; body: string}[];
}

export interface CourseSummary {
  id: string;
  title: string;
  description: string;
  sessions: number;
  units: number;
}
