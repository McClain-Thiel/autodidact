import {marked} from 'marked';
import type {ReactNode} from 'react';

export function Markdown({text, inline = false, className}: {text: string; inline?: boolean; className?: string}) {
  // Course content is authored locally and compiled at build time, so rendering its HTML is trusted.
  const html = inline ? marked.parseInline(text, {async: false}) : marked.parse(text, {async: false});
  return inline
    ? <span className={className} dangerouslySetInnerHTML={{__html: html}}/>
    : <div className={`md ${className ?? ''}`} dangerouslySetInnerHTML={{__html: html}}/>;
}

export function Bar({value, max, color, label}: {value: number; max: number; color?: string; label?: string}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="bar" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={max} aria-label={label}>
      <div className="bar-fill" style={{width: `${pct}%`, background: color}}/>
    </div>
  );
}

export function Panel({title, icon, children, className}: {title?: ReactNode; icon?: ReactNode; children: ReactNode; className?: string}) {
  return (
    <section className={`panel ${className ?? ''}`}>
      {title && <h2 className="panel-title">{icon}{title}</h2>}
      {children}
    </section>
  );
}

export const Chip = ({children, color}: {children: ReactNode; color?: string}) =>
  <span className="chip" style={color ? {borderColor: color, color} : undefined}>{children}</span>;

export function download(filename: string, text: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], {type}));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
