// Themes are CSS-variable sets scoped by [data-theme] plus optional per-theme flourishes in CSS.
// To add one: add an entry here and a `[data-theme="<id>"]` block in themes/<id>.css (imported in main.tsx).
import {useEffect} from 'react';
import {keys, useStore, type GlobalSettings} from './progress';

export const themes = [
  {id: '8bit', name: '8-bit'},
  {id: 'plain', name: 'Plain'},
] as const;

export function useTheme(courseDefault?: string) {
  const store = useStore();
  const settings = store.get<GlobalSettings>(keys.settings, {});
  const active = settings.theme ?? courseDefault ?? '8bit';
  useEffect(() => { document.documentElement.dataset.theme = active; }, [active]);
  return {
    theme: active,
    setTheme: (theme: string) => store.set(keys.settings, {...settings, theme}),
  };
}
