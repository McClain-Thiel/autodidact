import {useEffect, useState, type RefObject} from 'react';
import {Quote} from 'lucide-react';

/** Readwise-style capture: select text inside `container` and a small button offers to quote it into your notes. */
export default function SelectionCapture({container, onCapture}: {container: RefObject<HTMLElement>; onCapture: (text: string) => void}) {
  const [pos, setPos] = useState<{top: number; left: number; text: string} | null>(null);

  useEffect(() => {
    const check = () => {
      const sel = window.getSelection();
      const text = sel?.toString().trim() ?? '';
      const root = container.current;
      if (!sel || !text || !root || sel.rangeCount === 0 || !root.contains(sel.getRangeAt(0).commonAncestorContainer)) {
        setPos(null);
        return;
      }
      // Don't offer to quote what you're typing into an answer box or the code editor.
      const anchor = sel.anchorNode instanceof Element ? sel.anchorNode : sel.anchorNode?.parentElement;
      if (anchor?.closest('input, textarea, [contenteditable]')) { setPos(null); return; }
      const r = sel.getRangeAt(0).getBoundingClientRect();
      setPos({top: Math.max(8, r.top - 40), left: Math.min(window.innerWidth - 150, Math.max(8, r.left + r.width / 2 - 70)), text});
    };
    const onUp = () => setTimeout(check, 0);
    const hide = () => setPos(null);
    document.addEventListener('mouseup', onUp);
    document.addEventListener('keyup', onUp);
    window.addEventListener('scroll', hide, true);
    return () => {
      document.removeEventListener('mouseup', onUp);
      document.removeEventListener('keyup', onUp);
      window.removeEventListener('scroll', hide, true);
    };
  }, [container]);

  if (!pos) return null;
  return (
    <button className="capture-btn" style={{top: pos.top, left: pos.left}}
      onMouseDown={e => e.preventDefault() /* keep the selection alive until click */}
      onClick={() => { onCapture(pos.text); window.getSelection()?.removeAllRanges(); setPos(null); }}>
      <Quote size={14}/> Add to notes
    </button>
  );
}
