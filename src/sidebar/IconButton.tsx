import type { JSX } from 'solid-js';

export interface IconButtonProps {
  /** Names the action for the tooltip and for screen readers. */
  readonly label: string;
  /** Whether a toggle is on. Leave it out for ordinary buttons. */
  readonly isPressed?: boolean;
  readonly onClick: () => void;
  readonly children: JSX.Element;
}

export const IconButton = (props: IconButtonProps): JSX.Element => (
  <button
    type="button"
    class="icon-button"
    title={props.label}
    aria-label={props.label}
    aria-pressed={props.isPressed}
    onClick={() => {
      props.onClick();
    }}
  >
    {props.children}
  </button>
);
