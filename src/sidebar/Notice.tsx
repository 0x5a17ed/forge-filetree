import type { JSX } from 'solid-js';

import type { RequestFailure } from '../forge/client';
import { describeFailure } from './failure-text';

/** Explains why there is no tree. */
export const Notice = (props: { readonly children: JSX.Element }): JSX.Element => (
  <div class="notice" role="status">
    {props.children}
  </div>
);

export const FailureNotice = (props: {
  readonly failure: RequestFailure;
  readonly onRetry: () => void;
}): JSX.Element => (
  <Notice>
    <p>{describeFailure(props.failure)}</p>
    <button
      type="button"
      class="button"
      onClick={() => {
        props.onRetry();
      }}
    >
      Try again
    </button>
  </Notice>
);

/** Stands in for the tree while it loads. Appears with a delay to avoid flicker. */
export const LoadingNotice = (): JSX.Element => (
  <div class="skeleton" role="status" aria-label="Loading files">
    <span />
    <span />
    <span />
    <span />
    <span />
  </div>
);
