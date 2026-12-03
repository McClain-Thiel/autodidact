import {Component, StrictMode, type ReactNode} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter, Route, Routes} from 'react-router-dom';
import CourseShell from './components/CourseShell';
import {ProgressProvider} from './progress';
import CourseMap from './pages/CourseMap';
import DiagnosticPage from './pages/DiagnosticPage';
import Library from './pages/Library';
import {ContentPage, ProgressPage, UnitCheckPage, WarmupPage} from './pages/misc';
import NotesPage from './pages/NotesPage';
import SessionPage from './pages/SessionPage';
import './themes/base.css';
import './themes/8bit.css';
import './themes/plain.css';

/** Shows render errors on screen (with the message) instead of a blank page. */
class ErrorBoundary extends Component<{children: ReactNode}, {error: Error | null}> {
  state = {error: null as Error | null};
  static getDerivedStateFromError(error: Error) { return {error}; }
  componentDidCatch(error: Error) { console.error('Render error', error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="page">
        <h1>Something broke</h1>
        <pre className="code">{this.state.error.message}</pre>
        <p className="muted">Your progress is saved. Reload, or export a backup from Progress if this keeps happening.</p>
        <button className="btn" onClick={() => location.reload()}>Reload</button>
      </main>
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ProgressProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Library/>}/>
            <Route path="/c/:courseId" element={<CourseShell/>}>
              <Route index element={<CourseMap/>}/>
              <Route path="s/:sessionId" element={<SessionPage/>}/>
              <Route path="warmup" element={<WarmupPage/>}/>
              <Route path="unit/:unitIndex" element={<UnitCheckPage/>}/>
              <Route path="diagnostic/:diagId" element={<DiagnosticPage/>}/>
              <Route path="page/:pageId" element={<ContentPage/>}/>
              <Route path="notes" element={<NotesPage/>}/>
              <Route path="progress" element={<ProgressPage/>}/>
            </Route>
            <Route path="*" element={<main className="page"><p>Not found.</p></main>}/>
          </Routes>
        </BrowserRouter>
      </ProgressProvider>
    </ErrorBoundary>
  </StrictMode>,
);
