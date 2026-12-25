/** Copies through a temporary selection, which works without a secure connection. */
function copyThroughSelection(text: string): void {
  const field = document.createElement('textarea');
  field.value = text;
  field.style.position = 'fixed';
  field.style.opacity = '0';
  document.body.append(field);
  field.select();
  // There is no replacement for this on pages that were loaded over HTTP.
  // eslint-disable-next-line @typescript-eslint/no-deprecated
  document.execCommand('copy');
  field.remove();
}

/**
 * Copies text in response to a click or a key press.
 *
 * Browsers hide the clipboard interface from pages that were loaded over HTTP. This is common
 * for forges on a local network.
 */
export async function copyText(text: string): Promise<void> {
  if (window.isSecureContext) await navigator.clipboard.writeText(text);
  else copyThroughSelection(text);
}
