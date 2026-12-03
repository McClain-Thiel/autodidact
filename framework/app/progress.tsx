// Progress store: flat `key -> {value, modifiedAt}` records, exported as "research-room-v1" JSON. Persistence is pluggable (see Persistence).
import {createContext, useCallback, useContext, useMemo, useState, type ReactNode} from 'react';

export interface RecordEntry {value: unknown; modifiedAt: number}
export type RecordMap = Record<string, RecordEntry>;

export const EXPORT_FORMAT = 'research-room-v1'; // legacy name: changing it breaks importing older backups
const STORAGE_KEY = 'research-room:records'; // legacy name kept so existing saved progress still loads

// ---- Record shapes (keys are `<courseId>/<kind>/<id>`) ----
// `readings` = indexes of acknowledged reading/video/note steps; `known` = marked as already known (placement).
export interface SessionState {completedAt: number | null; readings: number[]; known?: boolean}
export interface NoteState {text: string; updatedAt: number}
export interface UnitCheckState {best: number; total: number; at: number}
export interface CheckState {
  choice: unknown; firstChoice: unknown; correct: boolean; firstCorrect: boolean;
  attempts: number; answeredAt: number; dueAt: number; interval: number;
  /** Learner's confidence on the latest answer, wrong answers given with confidence ("confident misses"), and SM-2-style ease. */
  sure?: boolean; lapses?: number; confidentMisses?: number; ease?: number;
}
/** Per-day activity counter (answers, passes, completions) for the streak and heatmap. */
export interface DayState {n: number}
export interface CodeState {code: string; passed: boolean; attempts: number; passedAt?: number}
export interface LabState {attempted: boolean; completed: boolean; hints: number; completedAt?: number}
// `ids` records which questions the answers belong to, so a rebuilt diagnostic can't score old answers.
export interface DiagnosticState {startedAt: number; finishedAt?: number; choices: unknown[]; ids?: string[]}
export interface OralState {checks: boolean[]; doneAt?: number}
export interface CourseSettings {duration?: number}
export interface GlobalSettings {theme?: string}

export const keys = {
  session: (c: string, id: string) => `${c}/session/${id}`,
  check: (c: string, id: string) => `${c}/quiz/${id}`,
  code: (c: string, id: string) => `${c}/code/${id}`,
  lab: (c: string, id: string) => `${c}/lab/${id}`,
  diagnostic: (c: string, id: string) => `${c}/diagnostic/${id}`,
  oral: (c: string, id: string) => `${c}/oral/${id}`,
  unitCheck: (c: string, unit: number) => `${c}/unitcheck/${unit}`,
  note: (c: string, id: string) => `${c}/note/${id}`,
  day: (c: string, date: string) => `${c}/day/${date}`,
  courseSettings: (c: string) => `${c}/settings`,
  settings: 'settings',
};

export interface Store {
  records: RecordMap;
  storageError: string | null;
  get<T>(key: string, fallback: T): T;
  set(key: string, value: unknown): void;
  remove(key: string): void;
  /** Read-modify-write against the latest saved value (safe for debounced or async writers). */
  update<T>(key: string, fallback: T, fn: (current: T) => T): void;
  importRecords(records: RecordMap): number;
  exportJson(): string;
}

const StoreContext = createContext<Store | null>(null);

/**
 * Where records live. Everything (progress and notes) goes through this one adapter, so a hosted backend can
 * replace localStorage without touching the app. Records carry `modifiedAt`, which is enough for a
 * last-writer-wins merge when syncing two devices.
 */
export interface Persistence {
  load(): {records: RecordMap; error: string | null; writable: boolean};
  save(records: RecordMap): void; // throws on failure; the provider surfaces it as storageError
}

export const localPersistence: Persistence = {
  load() {
    let raw: string | null = null;
    try {
      raw = window.localStorage.getItem(STORAGE_KEY);
      return {records: raw ? validateRecords(JSON.parse(raw)) : {}, error: null, writable: true};
    } catch (e) {
      console.error('Could not load saved progress', e);
      // Never let a fresh write overwrite data we failed to read: park the raw blob first.
      const backupKey = `${STORAGE_KEY}:unreadable-${Date.now()}`;
      try {
        if (raw !== null) window.localStorage.setItem(backupKey, raw);
      } catch (backupError) {
        console.error('Could not back up unreadable progress', backupError);
        return {records: {}, writable: false,
          error: `Saved progress could not be read (${(e as Error).message}) or backed up, so saving is disabled to protect it.`};
      }
      return {records: {}, writable: true,
        error: `Saved progress could not be read (${(e as Error).message}). The original was kept in localStorage under "${backupKey}".`};
    }
  },
  save(records) {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  },
};

export function validateRecords(input: unknown): RecordMap {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) throw new Error('progress records must be an object');
  for (const [key, entry] of Object.entries(input as Record<string, unknown>)) {
    const e = entry as RecordEntry | null;
    if (typeof e !== 'object' || e === null || !('value' in e) || typeof e.modifiedAt !== 'number') {
      throw new Error(`record "${key}" is malformed`);
    }
  }
  return input as RecordMap;
}

/** Count one unit of activity for today (used for the streak and the activity heatmap). */
export function bumpDay(store: {update: Store['update']}, courseId: string, now = Date.now()) {
  store.update<DayState>(keys.day(courseId, new Date(now).toLocaleDateString('en-CA')), {n: 0}, d => ({n: d.n + 1}));
}

export function parseExport(text: string): RecordMap {
  const data = JSON.parse(text) as {format?: unknown; records?: unknown};
  if (data.format !== EXPORT_FORMAT) throw new Error(`Not an Autodidact export (expected format "${EXPORT_FORMAT}").`);
  return validateRecords(data.records);
}

export function ProgressProvider({children, persistence = localPersistence}: {children: ReactNode; persistence?: Persistence}) {
  const [initial] = useState(() => persistence.load());
  const [records, setRecords] = useState<RecordMap>(initial.records);
  const [storageError, setStorageError] = useState<string | null>(initial.error);

  const persist = useCallback((next: RecordMap) => {
    if (!initial.writable) return; // storageError already says saving is disabled
    try {
      persistence.save(next);
    } catch (e) {
      console.error('Could not save progress', e);
      setStorageError(`Progress is NOT being saved: ${(e as Error).message}. Export a backup now.`);
    }
  }, [initial.writable, persistence]);

  const set = useCallback((key: string, value: unknown) => {
    if (value === undefined) throw new Error(`Refusing to save undefined for "${key}"; use remove().`);
    setRecords(prev => {
      const next = {...prev, [key]: {value, modifiedAt: Date.now()}};
      persist(next);
      return next;
    });
  }, [persist]);

  const remove = useCallback((key: string) => {
    setRecords(prev => {
      const {[key]: _removed, ...next} = prev;
      persist(next);
      return next;
    });
  }, [persist]);

  const update = useCallback(<T,>(key: string, fallback: T, fn: (current: T) => T) => {
    setRecords(prev => {
      const current = key in prev ? prev[key].value as T : fallback;
      const next = {...prev, [key]: {value: fn(current), modifiedAt: Date.now()}};
      persist(next);
      return next;
    });
  }, [persist]);

  const importRecords = useCallback((incoming: RecordMap) => {
    setRecords(prev => {
      const next = {...prev, ...incoming};
      persist(next);
      return next;
    });
    return Object.keys(incoming).length;
  }, [persist]);

  const store = useMemo<Store>(() => ({
    records,
    storageError,
    get: <T,>(key: string, fallback: T) => (key in records ? records[key].value as T : fallback),
    set,
    remove,
    update,
    importRecords,
    exportJson: () => JSON.stringify({format: EXPORT_FORMAT, exportedAt: new Date().toISOString(), records}, null, 1),
  }), [records, storageError, set, remove, update, importRecords]);

  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error('useStore must be used inside <ProgressProvider>');
  return store;
}
