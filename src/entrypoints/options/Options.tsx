import {
  type Accessor,
  createResource,
  createSignal,
  For,
  type JSX,
  onCleanup,
  Show,
} from 'solid-js';
import { browser } from 'wxt/browser';

import {
  loadPreferences,
  type Preferences,
  savePreferences,
  watchPreferences,
} from '../../settings/preferences';
import { PreferencesForm } from '../../settings/PreferencesForm';
import { describeOrigin, parseForgeAddress } from '../../sites/origins';
import {
  listAllowedOrigins,
  listBuiltInOrigins,
  requestAccess,
  revokeAccess,
} from '../../sites/site-access';
import { About } from './About';

/** The part of the address that selects the view. This makes the back button work. */
const ABOUT_HASH = '#about';

function createHash(): Accessor<string> {
  const [hash, setHash] = createSignal(location.hash);
  const update = (): void => {
    setHash(location.hash);
  };
  window.addEventListener('hashchange', update);
  onCleanup(() => {
    window.removeEventListener('hashchange', update);
  });
  return hash;
}

/** The settings page of the extension, including the view with its version and licences. */
export function Options(): JSX.Element {
  const hash = createHash();
  const isAbout = (): boolean => hash() === ABOUT_HASH;
  const { name, version } = browser.runtime.getManifest();

  return (
    <main class="options">
      <header>
        <h1>
          {name}
          <Show when={isAbout()}>
            {' '}
            <span class="version">{version}</span>
          </Show>
        </h1>
        <a href={isAbout() ? '#' : ABOUT_HASH}>{isAbout() ? 'Settings' : 'About'}</a>
      </header>
      <Show
        when={isAbout()}
        fallback={
          <>
            <ForgeSection />
            <PreferencesSection />
          </>
        }
      >
        <About />
      </Show>
    </main>
  );
}

function ForgeSection(): JSX.Element {
  const [origins, { refetch }] = createResource(listAllowedOrigins);
  const refresh = (): void => void refetch();
  browser.permissions.onAdded.addListener(refresh);
  browser.permissions.onRemoved.addListener(refresh);
  onCleanup(() => {
    browser.permissions.onAdded.removeListener(refresh);
    browser.permissions.onRemoved.removeListener(refresh);
  });

  return (
    <section>
      <h2>Forges</h2>
      <p class="muted">The file tree only runs on these forges. Pages elsewhere stay untouched.</p>
      <ul class="forges">
        <For each={origins()}>
          {(origin) => (
            <li>
              <span class="forge-name">{describeOrigin(origin)}</span>
              <Show
                when={!listBuiltInOrigins().includes(origin)}
                fallback={<span class="muted">Built in</span>}
              >
                <button
                  type="button"
                  class="button"
                  aria-label={`Remove ${describeOrigin(origin)}`}
                  onClick={() => void revokeAccess(origin)}
                >
                  Remove
                </button>
              </Show>
            </li>
          )}
        </For>
      </ul>
      <AddForgeForm />
    </section>
  );
}

function AddForgeForm(): JSX.Element {
  const [address, setAddress] = createSignal('');
  const [error, setError] = createSignal<string>();

  // The browser only asks for permission in direct response to the submission.
  const submit = (event: SubmitEvent): void => {
    event.preventDefault();
    const origin = parseForgeAddress(address());
    if (!origin) {
      setError('Enter an address such as git.example.org.');
      return;
    }

    requestAccess(origin).then(
      (isGranted) => {
        setError(isGranted ? undefined : 'The browser did not get your permission for this forge.');
        if (isGranted) setAddress('');
      },
      (cause: unknown) => {
        console.error('request access:', cause);
        setError('The browser does not allow access to this address.');
      },
    );
  };

  return (
    <form class="add-forge" onSubmit={submit}>
      <input
        type="text"
        inputmode="url"
        placeholder="git.example.org"
        aria-label="Address of a forge"
        aria-invalid={error() !== undefined}
        autocomplete="off"
        spellcheck={false}
        value={address()}
        onInput={(event) => {
          setAddress(event.currentTarget.value);
          setError(undefined);
        }}
      />
      <button type="submit" class="button primary">
        Add forge
      </button>
      <Show when={error()}>
        <p class="error" role="alert">
          {error()}
        </p>
      </Show>
    </form>
  );
}

function PreferencesSection(): JSX.Element {
  const [preferences, { mutate }] = createResource(loadPreferences);
  onCleanup(watchPreferences((next) => mutate(next)));

  const save = (next: Preferences): void => {
    mutate(next);
    savePreferences(next).catch((error: unknown) => {
      console.error('save preferences:', error);
    });
  };

  return (
    <section>
      <h2>Appearance and behaviour</h2>
      <Show when={preferences()}>
        {(current) => <PreferencesForm preferences={current()} onChange={save} />}
      </Show>
    </section>
  );
}
