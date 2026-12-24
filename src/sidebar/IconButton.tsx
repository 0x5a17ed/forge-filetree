import type { JSX } from 'solid-js';

export interface IconButtonProps {
  /** Names the action for the tooltip and for screen readers. */
  readonly label: string;
  /** Whether a toggle is on. Leave it out for ordinary buttons. */
  readonly isPressed?: boolean;
  /** Explains why the action is not available. The button is out of order as long as this is set. */
  readonly obstacle?: string | undefined;
  readonly onClick: () => void;
  readonly children: JSX.Element;
}

/**
 * A button that only consists of an icon.
 *
 * It never uses the `disabled` attribute. Browsers may keep the tooltip of a disabled button to
 * themselves, and the keyboard skips it. Nobody would learn about the obstacle.
 */
export const IconButton = (props: IconButtonProps): JSX.Element => (
  <button
    type="button"
    class="icon-button"
    title={props.obstacle ?? props.label}
    aria-label={props.label}
    aria-pressed={props.isPressed}
    aria-disabled={props.obstacle !== undefined}
    onClick={() => {
      if (props.obstacle === undefined) props.onClick();
    }}
  >
    {props.children}
  </button>
);
