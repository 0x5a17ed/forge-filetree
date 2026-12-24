import { For, type JSX } from 'solid-js';

import type { Preferences } from './preferences';

interface PreferenceText {
  readonly name: keyof Preferences;
  readonly title: string;
  readonly hint: string;
}

const PREFERENCE_TEXTS: readonly PreferenceText[] = [
  {
    name: 'colouredIcons',
    title: 'Coloured file icons',
    hint: 'Turn off to use plain outlines.',
  },
  {
    name: 'mergeDirectories',
    title: 'Merge nested folders',
    hint: 'Show folders that only contain one folder as a single row.',
  },
  {
    name: 'fullNamesOnHover',
    title: 'Full names on hover',
    hint: 'Extend long names past the edge of the sidebar.',
  },
  {
    name: 'openOnHover',
    title: 'Open on hover',
    hint: 'Slide out when the pointer touches the edge button.',
  },
  {
    name: 'showOnAllPages',
    title: 'Show on every repository page',
    hint: 'Turn off to only show it for code, commits and pull requests.',
  },
  {
    name: 'replaceDiffTree',
    title: 'Replace the built-in diff tree',
    hint: 'Hide Forgejo’s own file tree while the sidebar is open.',
  },
];

export interface PreferencesFormProps {
  readonly preferences: Preferences;
  readonly onChange: (preferences: Preferences) => void;
}

/** The form behind the settings button of the sidebar and on the options page. */
export function PreferencesForm(props: PreferencesFormProps): JSX.Element {
  return (
    <div class="preferences">
      <For each={PREFERENCE_TEXTS}>
        {({ name, title, hint }) => (
          <label class="preference">
            <span class="preference-text">
              <span class="preference-title">{title}</span>
              <span class="preference-hint">{hint}</span>
            </span>
            <input
              type="checkbox"
              role="switch"
              class="switch"
              name={name}
              checked={props.preferences[name]}
              onChange={(event) => {
                props.onChange({ ...props.preferences, [name]: event.currentTarget.checked });
              }}
            />
          </label>
        )}
      </For>
    </div>
  );
}
