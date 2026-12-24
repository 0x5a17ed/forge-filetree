import { type Accessor, createSignal, onCleanup } from 'solid-js';

const readIsLight = (): boolean =>
  getComputedStyle(document.documentElement).getPropertyValue('--is-dark-theme').trim() !== 'true';

/** Follows whether the page uses a light theme. Automatic themes change with the system. */
export function createIsLight(): Accessor<boolean> {
  const [isLight, setIsLight] = createSignal(readIsLight());
  const systemTheme = matchMedia('(prefers-color-scheme: dark)');
  const update = (): void => {
    setIsLight(readIsLight());
  };
  systemTheme.addEventListener('change', update);
  onCleanup(() => {
    systemTheme.removeEventListener('change', update);
  });
  return isLight;
}
