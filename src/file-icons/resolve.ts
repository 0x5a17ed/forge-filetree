import theme from './theme.json';

/** Lookup tables as maps, because file names such as `constructor` exist on plain objects. */
const fileNames = new Map(Object.entries(theme.fileNames));
const suffixes = new Map(Object.entries(theme.suffixes));
const directoryNames = new Map(Object.entries(theme.directoryNames));
const lightVariants = new Map(Object.entries(theme.lightVariants));

export type FileIconPath = `/file-icons/${string}.svg`;

export interface IconContext {
  /** Whether the icon appears on a light background. */
  readonly isLight: boolean;
}

/** Lists the suffixes of a name from the longest to the shortest: `d.ts` and then `ts`. */
function listSuffixes(name: string): string[] {
  const [, ...parts] = name.split('.');
  return parts.map((_, index) => parts.slice(index).join('.'));
}

function toPath(name: string, { isLight }: IconContext): FileIconPath {
  const variant = isLight ? lightVariants.get(name) : undefined;
  return `/file-icons/${variant ?? name}.svg`;
}

export function resolveFileIcon(fileName: string, context: IconContext): FileIconPath {
  const name = fileName.toLowerCase();
  const suffix = listSuffixes(name).find((candidate) => suffixes.has(candidate)) ?? '';
  return toPath(fileNames.get(name) ?? suffixes.get(suffix) ?? 'default-file', context);
}

export function resolveDirectoryIcon(
  directoryName: string,
  context: IconContext & { readonly isOpen: boolean },
): FileIconPath {
  const name = directoryNames.get(directoryName.toLowerCase()) ?? 'default-folder';
  return toPath(context.isOpen ? `${name}-opened` : name, context);
}
