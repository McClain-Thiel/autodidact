import {createContext, useContext, useEffect, useMemo, useRef, useState} from 'react';
import {Link, NavLink, Outlet, useParams} from 'react-router-dom';
import {ArrowLeft, Flame} from 'lucide-react';
import type {CompiledCourse} from '../../schema';
import {useCourse} from '../data';
import {computeStats, levelFor, xpForLevel, type Stats} from '../engine';
import {useStore} from '../progress';
import {useTheme} from '../themes';
import SearchPalette from './SearchPalette';
import {Bar} from './ui';

interface CourseCtx {course: CompiledCourse; stats: Stats}
const Ctx = createContext<CourseCtx | null>(null);

export function useCourseCtx(): CourseCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useCourseCtx must be used inside <CourseShell>');
  return ctx;
}

export default function CourseShell() {
  const {courseId} = useParams();
  const {course, error} = useCourse(courseId);
  useTheme(course?.theme);
  if (error) return <main className="page"><p className="error">{error}</p></main>;
  if (!course) return <main className="page"><p className="loading">Loading course…</p></main>;
  return <LoadedShell course={course}/>;
}

function LoadedShell({course}: {course: CompiledCourse}) {
  const store = useStore();
  const stats = useMemo(() => computeStats(course, store.get), [course, store.get]);
  const toast = useXpToast(stats.total);
  const base = `/c/${course.id}`;
  const levelStart = xpForLevel(stats.level), levelEnd = xpForLevel(stats.level + 1);

  return (
    <Ctx.Provider value={{course, stats}}>
      <div className="shell">
        <header className="topbar">
          <Link to="/" className="icon-btn" aria-label="All courses" title="All courses"><ArrowLeft size={20}/></Link>
          <span className="course-name">{course.title}</span>
          <nav className="tabs" aria-label="Course">
            <NavLink to={base} end>Lessons</NavLink>
            <NavLink to={`${base}/notes`}>Notes</NavLink>
            <NavLink to={`${base}/progress`}>Progress</NavLink>
          </nav>
          <SearchPalette course={course}/>
          <div className="hud">
            <span className="hud-level" title={`${stats.total} XP total`}>LV {stats.level}</span>
            <div className="hud-xp" title={`${stats.total - levelStart}/${levelEnd - levelStart} XP to level ${stats.level + 1}`}>
              <Bar value={stats.total - levelStart} max={levelEnd - levelStart} label="XP to next level"/>
            </div>
            <span className={`hud-streak ${stats.activeToday ? 'lit' : ''}`} title={`${stats.streak}-day streak`}><Flame size={16}/> {stats.streak}</span>
          </div>
        </header>
        {store.storageError && <p className="error banner">{store.storageError}</p>}
        <main className="page" id="main"><Outlet/></main>
        {toast && <div className={`toast ${toast.levelUp ? 'level-up' : ''}`} role="status">{toast.text}</div>}
      </div>
    </Ctx.Provider>
  );
}

/** Pops "+N XP" (and "LEVEL UP") when XP increases during this visit. */
function useXpToast(total: number) {
  const prev = useRef<number | null>(null);
  const [toast, setToast] = useState<{text: string; levelUp: boolean} | null>(null);
  useEffect(() => {
    const before = prev.current;
    prev.current = total;
    if (before === null || total <= before) return;
    const levelUp = levelFor(total) > levelFor(before);
    setToast({text: levelUp ? `LEVEL UP! LV ${levelFor(total)}` : `+${total - before} XP`, levelUp});
    const t = setTimeout(() => setToast(null), levelUp ? 2600 : 1400);
    return () => clearTimeout(t);
  }, [total]);
  return toast;
}
