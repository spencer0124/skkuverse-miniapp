import type { Backend, Presentation } from '@skkuverse/miniapp/manifest';

/** What the platform needs of a package to write its files: the part of its manifest they follow from. */
export interface PageKind {
  presentation: Presentation;
  backend: Backend;
}

export const CONTENT_SECURITY_POLICY = "script-src 'self'; object-src 'none'; base-uri 'self'";

const gameContentSecurityPolicy = (connectSrc: string) =>
  `default-src 'self'; script-src 'self'; connect-src ${connectSrc}; img-src 'self' data:; media-src 'self' data:; frame-src 'none'; object-src 'none'; base-uri 'self'`;

export const GAME_CONTENT_SECURITY_POLICY = gameContentSecurityPolicy("'self'");

/**
 * `_headers` rules are additive and a header applied twice is comma-joined, so
 * each header appears under exactly one path pattern.
 */
const headersFile = (policy: string) => `/*
  Content-Security-Policy: ${policy}

/assets/*
  Cache-Control: public, max-age=31536000, immutable
`;

export const HEADERS_FILE = headersFile(CONTENT_SECURITY_POLICY);
export const GAME_HEADERS_FILE = headersFile(GAME_CONTENT_SECURITY_POLICY);

/** The policy a deploy of `page` is served with. */
export function contentSecurityPolicy({ presentation, backend }: PageKind): string {
  if (presentation === 'shell') return CONTENT_SECURITY_POLICY;
  return backend.kind === 'http' ? gameContentSecurityPolicy(["'self'", ...backend.origins].join(' ')) : GAME_CONTENT_SECURITY_POLICY;
}

export const REDIRECTS_FILE = `/*    /index.html   200
`;

/** The files `ship` writes into the deploy of `page`, by name. */
export function platformFiles(page: PageKind): Readonly<Record<'_headers' | '_redirects', string>> {
  return { _headers: headersFile(contentSecurityPolicy(page)), _redirects: REDIRECTS_FILE };
}
