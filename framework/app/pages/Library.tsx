import {Link} from 'react-router-dom';
import {ArrowRight} from 'lucide-react';
import {courseIndex} from '../data';
import {useTheme} from '../themes';

export default function Library() {
  useTheme();
  return (
    <main className="page library">
      <header className="library-head">
        <span className="brand-mark big">AD</span>
        <h1>Autodidact</h1>
        <p className="muted">Pick a course. Press start.</p>
      </header>
      <ul className="course-grid">
        {courseIndex.map(c => (
          <li key={c.id}>
            <Link className="course-card" to={`/c/${c.id}`}>
              <div className="course-cover"><span>{c.title}</span></div>
              <div className="course-body">
                <h2>{c.title}</h2>
                <p>{c.description}</p>
                <p className="muted small">{c.units} units · {c.sessions} sessions</p>
                <span className="btn primary">Start <ArrowRight size={14}/></span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {courseIndex.length === 0 && <p className="error">No courses compiled. Run <code>npm run content</code>.</p>}
    </main>
  );
}
