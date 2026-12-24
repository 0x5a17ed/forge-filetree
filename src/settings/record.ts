/** Opens up a value of unknown origin, so that each of its properties can be checked. */
export const toRecord = (value: unknown): Partial<Record<string, unknown>> =>
  typeof value === 'object' && value !== null ? { ...value } : {};
