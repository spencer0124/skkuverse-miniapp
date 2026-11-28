/** Where a URL in the page points, as the game headers see it. */
export function originOf(url: string): 'self' | 'data' | 'other' {
  const u = url.trim();
  if (/^data:/i.test(u)) return 'data';
  // Protocol-relative, including the backslash forms a browser reads as `//`.
  if (/^[\\/]{2}/.test(u)) return 'other';
  return /^[a-z][a-z0-9+.-]*:/i.test(u) ? 'other' : 'self';
}

/** An attribute's value, quoted or bare; `undefined` when the tag has none. */
export function attribute(attrs: string, name: string): string | undefined {
  const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(attrs);
  return match ? (match[1] ?? match[2] ?? match[3] ?? '') : undefined;
}

export function shorten(url: string): string {
  return url.length > 60 ? `${url.slice(0, 57)}...` : url;
}

/** The text of an HTML document with its comments blanked out. A space, not nothing: the text on either side of a comment must not join into a tag. */
export function withoutHtmlComments(source: string): string {
  return source.replace(/<!--[\s\S]*?-->/g, ' ');
}
