export function normalizeBrowserOrigin(value: string): string | null {
  // Check the raw authority before URL parsing can discard credentials or resolve dot segments.
  const input = value.trim();
  if (!/^https?:\/\/[^/?#@\\*%\s\p{Cc}]+\/?$/iu.test(input) || /:\/?$/.test(input)) {
    return null;
  }

  try {
    const { hostname, origin } = new URL(input);
    if (!hostname.startsWith('[')) {
      const domain = hostname.replace(/\.$/, '');
      if (
        domain.length > 253 ||
        domain.split('.').some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
      ) {
        return null;
      }
    }
    return origin;
  } catch {
    return null;
  }
}
