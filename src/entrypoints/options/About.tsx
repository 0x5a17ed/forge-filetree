import { For, type JSX } from 'solid-js';
import software, { type Software } from 'virtual:bundled-software';

import licenceText from '../../../LICENSE?raw';

/** Shows the licences of the extension and of everything that it contains. */
export const About = (): JSX.Element => (
  <>
    <section>
      <h2>Licence</h2>
      <details class="licence">
        <summary>
          <span class="software-name">MIT No Attribution</span>
          <span class="licence-name muted">MIT-0</span>
        </summary>
        <pre>{licenceText.trim()}</pre>
      </details>
    </section>
    <section>
      <h2>Dependencies</h2>
      <p class="muted">The extension contains the work of these projects.</p>
      <For each={software}>{(item) => <SoftwareLicence software={item} />}</For>
    </section>
  </>
);

const SoftwareLicence = (props: { readonly software: Software }): JSX.Element => (
  <details class="licence">
    <summary>
      <span class="software-name">{props.software.name}</span>
      <span class="muted">{props.software.version}</span>
      <span class="licence-name muted">{props.software.licence}</span>
    </summary>
    <a href={props.software.link}>{props.software.link}</a>
    <pre>{props.software.licenceText}</pre>
  </details>
);
