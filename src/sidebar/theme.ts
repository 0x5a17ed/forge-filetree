import { type Accessor, createSignal, onCleanup } from 'solid-js';

/** Every theme of Forgejo sets this property. It is empty until the style sheets have loaded. */
const readIsDark = (): string =>
  getComputedStyle(document.documentElement).getPropertyValue('--is-dark-theme').trim();

/** Follows whether the page uses a light theme. Automatic themes change with the system. */
export function createIsLight(): Accessor<boolean> {
  const [isLight, setIsLight] = createSignal(true);
  const update = (): void => {
    setIsLight(readIsDark() !== 'true');
  };

  // The sidebar can be there before the style sheets. Asking for a style that early would make
  // Firefox paint an empty page. The observer reports as soon as the browser has laid out the page
  // on its own and before it paints, so the first picture already has the right icons.
  const observer = new ResizeObserver(() => {
    update();
    if (readIsDark() !== '') observer.disconnect();
  });
  if (document.readyState === 'loading') observer.observe(document.documentElement);
  else update();

  const systemTheme = matchMedia('(prefers-color-scheme: dark)');
  systemTheme.addEventListener('change', update);
  onCleanup(() => {
    observer.disconnect();
    systemTheme.removeEventListener('change', update);
  });
  return isLight;
}
