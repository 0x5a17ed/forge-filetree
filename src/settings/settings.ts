import { type Layout, loadLayout } from './layout';
import { loadPreferences, type Preferences } from './preferences';

/** Everything that the sidebar needs to know before it can appear. */
export interface Settings {
  readonly layout: Layout;
  readonly preferences: Preferences;
}

export async function loadSettings(): Promise<Settings> {
  const [layout, preferences] = await Promise.all([loadLayout(), loadPreferences()]);
  return { layout, preferences };
}
