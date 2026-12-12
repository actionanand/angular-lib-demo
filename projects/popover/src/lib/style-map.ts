/** Normalize legacy NgStyle-style keys such as width.px for native style binding. */
export function toStyleMap(styles: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(styles).map(([key, value]) => {
    const separator = key.indexOf('.');
    return separator < 0 || value == null
      ? [key, value]
      : [key.slice(0, separator), value + key.slice(separator + 1)];
  }));
}
