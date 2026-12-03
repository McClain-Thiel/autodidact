// Course-agnostic learning logic: grading, spaced review, XP/levels, streaks, badges, diagnostics.
// Everything here is derived from saved records; nothing gamified is stored separately.
import type {CompiledCourse, Question, Session} from '../schema';
import {keys, type CheckState, type DayState, type CodeState, type DiagnosticState, type LabState, type OralState, type SessionState} from './progress';

type Get = <T>(key: string, fallback: T) => T;
const DAY = 86_400_000;

// ---------- Grading ----------

export function parseShape(text: string): number[] | 'error' | null {
  const t = text.trim().toLowerCase();
  if (!t) return null;
  if (/^(error|raises|shape ?error)$/.test(t)) return 'error';
  const inner = t.replace(/^(torch\.size)?\s*[([]/, '').replace(/[)\]]\s*$/, '');
  if (inner.trim() === '') return [];
  const parts = inner.split(',').map(p => p.trim()).filter(p => p !== '');
  if (!parts.every(p => /^\d+$/.test(p))) return null;
  return parts.map(Number);
}

export function isCorrect(q: Question, response: unknown): boolean {
  switch (q.type) {
    case 'mcq': return response === q.answer;
    case 'multi': {
      const r = [...(response as number[])].sort();
      const a = [...q.answer].sort();
      return r.length === a.length && r.every((v, i) => v === a[i]);
    }
    case 'numeric': return typeof response === 'number' && Math.abs(response - q.answer) <= q.tolerance + 1e-9 * Math.abs(q.answer);
    case 'shape': {
      const r = parseShape(String(response));
      if (r === 'error' || q.answer === 'error') return r === q.answer;
      return r !== null && r.length === q.answer.length && r.every((v, i) => v === (q.answer as number[])[i]);
    }
    case 'buggy-line': return q.answer.includes(response as number);
    case 'order': return (response as number[]).every((v, i) => v === i);
    case 'flashcard': return response === 'shaky' || response === 'solid';
  }
}

// ---------- Spaced review ----------

const MINUTE = 60_000;
const DEFAULT_EASE = 2.5;

/**
 * SM-2-style scheduling with a confidence signal (the learner says "sure" or "not sure" before seeing feedback).
 * - Wrong: relearn in 10 minutes, ease drops, lapse counted; a wrong answer given with confidence is a
 *   "confident miss" (hypercorrection: these are worth surfacing, they tend to get fixed when attended to).
 * - Right but unsure: short interval (1 day, then ×1.2) so shaky knowledge is re-tested soon.
 * - Right and sure: 3 days the first time, then interval × ease.
 * Flashcards map missed → wrong, shaky → right-unsure, solid → right-sure.
 */
export function recordAnswer(prev: CheckState | undefined, q: Question, response: unknown, sure = true, now = Date.now()): CheckState {
  const correct = isCorrect(q, response);
  const confident = q.type === 'flashcard' ? response === 'solid' : sure;
  const ease = prev?.ease ?? DEFAULT_EASE;
  let interval: number, dueAt: number, nextEase = ease;
  if (!correct) {
    interval = 0;
    dueAt = now + 10 * MINUTE;
    nextEase = Math.max(1.3, ease - 0.2);
  } else if (!confident) {
    interval = prev && prev.correct && prev.interval > 0 ? Math.max(1, Math.round(prev.interval * 1.2)) : 1;
    dueAt = now + interval * DAY;
  } else {
    interval = prev && prev.correct && prev.interval > 0 ? Math.round(prev.interval * ease) : 3;
    dueAt = now + interval * DAY;
    nextEase = Math.min(3, ease + 0.05);
  }
  const lapses = (prev?.lapses ?? 0) + (correct ? 0 : 1);
  const confidentMisses = (prev?.confidentMisses ?? 0) + (!correct && confident ? 1 : 0);
  const base = prev ?? {firstChoice: response, firstCorrect: correct, attempts: 0};
  return {...base, choice: response, correct, attempts: base.attempts + 1, answeredAt: now, interval, dueAt,
    sure: confident, lapses, confidentMisses, ease: nextEase};
}

/** Questions missed at least twice ("leeches") or missed while sure; worth revisiting the lesson, not just the card. */
export function troubleQuestions(course: CompiledCourse, get: Get): (CourseQuestion & {state: CheckState})[] {
  return courseQuestions(course)
    .map(q => ({...q, state: get<CheckState | undefined>(keys.check(course.id, q.question.id), undefined)}))
    .filter((x): x is CourseQuestion & {state: CheckState} => !!x.state && ((x.state.lapses ?? 0) >= 2 || (x.state.confidentMisses ?? 0) >= 1))
    .sort((a, b) => ((b.state.confidentMisses ?? 0) * 2 + (b.state.lapses ?? 0)) - ((a.state.confidentMisses ?? 0) * 2 + (a.state.lapses ?? 0)));
}

/** Activity per local day, from the day counters (falls back to nothing for days before counters existed). */
export function activityByDay(courseId: string, records: Record<string, {value: unknown}>): Map<string, number> {
  const out = new Map<string, number>();
  const prefix = `${courseId}/day/`;
  for (const [k, r] of Object.entries(records)) if (k.startsWith(prefix)) out.set(k.slice(prefix.length), (r.value as {n: number}).n);
  return out;
}

export const todayKey = (now = Date.now()) => new Date(now).toLocaleDateString('en-CA');

export interface CourseQuestion {question: Question; sessionId: string}

export function courseQuestions(course: CompiledCourse): CourseQuestion[] {
  return Object.values(course.sessions).flatMap(s =>
    s.activities.flatMap(a => a.type === 'check' || a.type === 'interview' ? a.questions.map(question => ({question, sessionId: s.id})) : []));
}

export function dueQuestions(course: CompiledCourse, get: Get, now = Date.now()): CourseQuestion[] {
  // Most overdue first, so a capped daily session always covers the oldest debt.
  return courseQuestions(course)
    .map(q => ({q, s: get<CheckState | undefined>(keys.check(course.id, q.question.id), undefined)}))
    .filter(x => x.s !== undefined && x.s.dueAt <= now)
    .sort((a, b) => a.s!.dueAt - b.s!.dueAt)
    .map(x => x.q);
}

// ---------- XP, levels, streak, badges ----------

export const XP = {firstTryCorrect: 10, laterCorrect: 3, exercise: 25, lab: 60, labHintCost: 10, labMin: 20, session: 20, oral: 15};

export const levelFor = (xp: number) => Math.floor(Math.sqrt(xp / 40)) + 1;
export const xpForLevel = (level: number) => 40 * (level - 1) ** 2;

export interface Badge {id: string; name: string; description: string; earned: boolean}

export interface Stats {
  total: number;
  level: number;
  byDomain: Record<string, number>;
  sessionsDone: number;
  sessionsTotal: number;
  streak: number;
  activeToday: boolean;
  badges: Badge[];
}

const dayKey = (t: number) => new Date(t).toLocaleDateString('en-CA');

export function computeStats(course: CompiledCourse, get: Get, now = Date.now()): Stats {
  const c = course.id;
  const byDomain: Record<string, number> = Object.fromEntries(course.domains.map(d => [d.id, 0]));
  const days = new Set<string>();
  const seenExercises = new Set<string>();
  const seenLabs = new Set<string>();
  let sessionsDone = 0, firstTryCorrect = 0, answered = 0, exercisesPassed = 0, cleanLabs = 0, bossesDone = 0;

  const add = (domain: string, xp: number) => { byDomain[domain] = (byDomain[domain] ?? 0) + xp; };

  for (const s of Object.values(course.sessions)) {
    const ss = get<SessionState | undefined>(keys.session(c, s.id), undefined);
    if (ss?.completedAt) {
      sessionsDone++;
      if (!ss.known) add(s.domain, XP.session); // placement skips earn no XP
      days.add(dayKey(ss.completedAt));
      if (s.boss) bossesDone++;
    }
    for (const a of s.activities) {
      if (a.type === 'check' || a.type === 'interview') {
        for (const q of a.questions) {
          const st = get<CheckState | undefined>(keys.check(c, q.id), undefined);
          if (!st) continue;
          answered++;
          days.add(dayKey(st.answeredAt));
          if (st.firstCorrect) { firstTryCorrect++; add(q.domain ?? s.domain, XP.firstTryCorrect); }
          else if (st.correct) add(q.domain ?? s.domain, XP.laterCorrect);
        }
      } else if (a.type === 'exercise' && !seenExercises.has(a.id)) {
        seenExercises.add(a.id);
        const st = get<CodeState | undefined>(keys.code(c, a.id), undefined);
        if (st?.passed) {
          exercisesPassed++;
          add(course.exercises[a.id]?.domain ?? s.domain, XP.exercise);
          if (st.passedAt) days.add(dayKey(st.passedAt));
        }
      } else if (a.type === 'lab' && !seenLabs.has(a.id)) {
        seenLabs.add(a.id);
        const st = get<LabState | undefined>(keys.lab(c, a.id), undefined);
        if (st?.completed) {
          if (st.hints === 0) cleanLabs++;
          add(s.domain, Math.max(XP.labMin, XP.lab - XP.labHintCost * st.hints) * (s.boss ? 2 : 1));
          if (st.completedAt) days.add(dayKey(st.completedAt));
        }
      } else if (a.type === 'oral') {
        const st = get<OralState | undefined>(keys.oral(c, s.id), undefined);
        if (st?.doneAt) { add(s.domain, XP.oral); days.add(dayKey(st.doneAt)); }
      }
    }
  }

  for (let d = 0; d < 400; d++) {
    const day = dayKey(now - d * DAY);
    if (get<DayState | undefined>(keys.day(c, day), undefined)) days.add(day);
  }
  // Streak: consecutive active days ending today (or yesterday, so it survives until you study today).
  let streak = 0;
  const today = dayKey(now);
  let cursor = days.has(today) ? now : now - DAY;
  while (days.has(dayKey(cursor))) { streak++; cursor -= DAY; }

  const entry = get<DiagnosticState | undefined>(keys.diagnostic(c, 'entry'), undefined);
  const unitCleared = course.units.some(u =>
    u.sessions.every(id => get<SessionState | undefined>(keys.session(c, id), undefined)?.completedAt));

  const badges: Badge[] = [
    {id: 'scout', name: 'Scout', description: 'Finish the entry diagnostic', earned: !!entry?.finishedAt},
    {id: 'first-check', name: 'First check', description: 'Answer a knowledge check', earned: answered > 0},
    {id: 'sharpshooter', name: 'Sharpshooter', description: '25 checks right on the first try', earned: firstTryCorrect >= 25},
    {id: 'test-pilot', name: 'Test pilot', description: 'Pass an exercise’s tests', earned: exercisesPassed > 0},
    {id: 'clean-run', name: 'Clean run', description: 'Finish a lab without hints', earned: cleanLabs > 0},
    {id: 'boss-slayer', name: 'Boss slayer', description: 'Clear a boss session', earned: bossesDone > 0},
    {id: 'unit-clear', name: 'Region cleared', description: 'Complete every session in a unit', earned: unitCleared},
    {id: 'on-fire', name: 'On fire', description: 'A 7-day streak', earned: streak >= 7},
  ];

  const total = Object.values(byDomain).reduce((a, b) => a + b, 0);
  return {total, level: levelFor(total), byDomain, sessionsDone, sessionsTotal: Object.keys(course.sessions).length,
    streak, activeToday: days.has(today), badges};
}

// ---------- Diagnostics ----------

export interface DomainResult {domain: string; total: number; answered: number; correct: number}

export function diagnosticResults(course: CompiledCourse, diagId: string, state: DiagnosticState | undefined): DomainResult[] {
  const diag = course.diagnostics[diagId];
  return course.domains.map(d => {
    const idx = diag.questions.flatMap((q, i) => q.domain === d.id ? [i] : []);
    const answered = idx.filter(i => state?.choices[i] !== null && state?.choices[i] !== undefined);
    return {domain: d.id, total: idx.length, answered: answered.length,
      correct: answered.filter(i => isCorrect(diag.questions[i], state!.choices[i])).length};
  }).filter(r => r.total > 0);
}

/** Weakest domains first: unanswered questions count as unknown, not as wrong. */
export function recommendations(course: CompiledCourse, results: DomainResult[], get: Get, perDomain = 2) {
  const score = (r: DomainResult) => r.answered === 0 ? 0.5 : r.correct / r.total;
  return [...results].sort((a, b) => score(a) - score(b)).filter(r => score(r) < 0.75).map(r => ({
    result: r,
    // Course order, so suggestions are the earliest unfinished lessons in that domain, not whatever file sorts first.
    sessions: course.units.flatMap(u => u.sessions).map(id => course.sessions[id])
      .filter(s => s.domain === r.domain && !s.boss && !get<SessionState | undefined>(keys.session(course.id, s.id), undefined)?.completedAt)
      .slice(0, perDomain),
  }));
}

// ---------- Lesson steps, stars, warm-up, unit checks ----------

const sessionState = (course: CompiledCourse, id: string, get: Get) =>
  get<SessionState>(keys.session(course.id, id), {completedAt: null, readings: []});

/** Whether step `i` of a session has been done. Acknowledged steps (reading/video/note) are tracked in `readings`. */
export function stepDone(course: CompiledCourse, s: Session, i: number, get: Get): boolean {
  const a = s.activities[i], c = course.id;
  switch (a.type) {
    case 'reading': case 'video': case 'note': case 'project': return sessionState(course, s.id, get).readings.includes(i);
    case 'check': case 'interview': return a.questions.every(q => get<CheckState | undefined>(keys.check(c, q.id), undefined) !== undefined);
    case 'exercise': return !!get<CodeState | undefined>(keys.code(c, a.id), undefined)?.passed;
    case 'lab': return !!get<LabState | undefined>(keys.lab(c, a.id), undefined)?.completed;
    case 'oral': return !!get<OralState | undefined>(keys.oral(c, s.id), undefined)?.doneAt;
    case 'diagnostic': return !!get<DiagnosticState | undefined>(keys.diagnostic(c, a.id), undefined)?.finishedAt;
  }
}

/**
 * 0-3 stars. 1: lesson completed. 2: at least 80% of its checks right on the first try.
 * 3: also every coding exercise passed and every lab cleared with at most one hint.
 * A lesson with no checks (or no code) gets that star for free once completed.
 */
export function lessonStars(course: CompiledCourse, s: Session, get: Get): number {
  const ss = sessionState(course, s.id, get);
  if (!ss.completedAt || ss.known) return 0;
  const c = course.id;
  const qs = s.activities.flatMap(a => a.type === 'check' ? a.questions : []);
  const firstRight = qs.filter(q => get<CheckState | undefined>(keys.check(c, q.id), undefined)?.firstCorrect).length;
  if (qs.length && firstRight / qs.length < 0.8) return 1;
  const codeOk = s.activities.every(a =>
    a.type === 'exercise' ? !!get<CodeState | undefined>(keys.code(c, a.id), undefined)?.passed
    : a.type === 'lab' ? (() => { const l = get<LabState | undefined>(keys.lab(c, a.id), undefined); return !!l?.completed && l.hints <= 1; })()
    : true);
  return codeOk ? 3 : 2;
}

/**
 * Up to `n` retrieval questions from OTHER lessons: due ones first, then the
 * least recently answered. Only questions you have seen before are used.
 */
export function warmupQuestions(course: CompiledCourse, get: Get, excludeSession: string | null, n: number, now = Date.now()): CourseQuestion[] {
  const seen = courseQuestions(course)
    .filter(q => q.sessionId !== excludeSession)
    .map(q => ({q, st: get<CheckState | undefined>(keys.check(course.id, q.question.id), undefined)}))
    .filter((x): x is {q: CourseQuestion; st: CheckState} => x.st !== undefined);
  const due = seen.filter(x => x.st.dueAt <= now).sort((a, b) => a.st.dueAt - b.st.dueAt);
  const rest = seen.filter(x => x.st.dueAt > now).sort((a, b) => a.st.answeredAt - b.st.answeredAt);
  return [...due, ...rest].slice(0, n).map(x => x.q);
}

/** Mixed check for a unit: round-robin one question per lesson, shuffled, up to `n`. */
export function unitCheckQuestions(course: CompiledCourse, unitIndex: number, n = 8, seed = Date.now()): CourseQuestion[] {
  const perLesson = course.units[unitIndex].sessions.map(id =>
    course.sessions[id].activities.flatMap(a => a.type === 'check' ? a.questions.map(question => ({question, sessionId: id})) : []));
  let r = seed % 2147483647 || 1;
  const rand = () => (r = (r * 16807) % 2147483647) / 2147483647;
  perLesson.forEach(list => list.sort(() => rand() - 0.5));
  const picked: CourseQuestion[] = [];
  for (let round = 0; picked.length < n && perLesson.some(l => l.length > round); round++) {
    for (const list of perLesson) if (list[round] && picked.length < n) picked.push(list[round]);
  }
  return picked.sort(() => rand() - 0.5);
}
