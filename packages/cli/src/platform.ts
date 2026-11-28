/**
 * The files the platform writes into every deploy, after the check passes.
 *
 * A miniapp never ships these itself (spec rule O2): the CSP is the point of
 * hosting a miniapp, so the miniapp must not be able to weaken it.
 *
 * The files follow from the package's manifest: its `presentation` picks the
 * policy, and its `backend` adds the origins a page may call.
 *
 * Only `script-src` is restricted for a `shell` page. Every miniapp loads the
 * Tossface stylesheet from a CDN and `@skkuverse/ui` injects an inline
 * `<style>`, so a `style-src` would break them while adding little: the risk
 * worth closing is code that changes after review, which means scripts.
 *
 * `_headers` rules are additive and a header applied twice is comma-joined, so
 * each header appears under exactly one path pattern.
 *
 * A `game` page gets its own headers (spec G4). It loads nothing from anywhere
 * else, so everything is closed to its own origin, with inline data allowed for
 * images and media. `connect-src` is its own origin, which is what lets a game
 * fetch its own hashed sound files and call a Pages Functions backend, plus
 * the origins `backend.origins` names when `backend.kind` is `http`. A
 * `firebase` backend is the host's call, so it opens nothing. `default-src`
 * also covers styles and fonts, so a game keeps those in files too: no inline
 * `<style>`, no `style=` attribute, and no font inlined as data. `frame-src
 * 'none'` closes frames outright rather than leaving them to `default-src`: a
 * game embeds no other page. `check` holds the built output to all of this
 * (spec G5).
 */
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

// Pages already falls back to index.html when a project ships no 404.html.
// Pinning it here keeps the fallback if that default ever changes. A game is
// one page, so the same fallback serves it.
export const REDIRECTS_FILE = `/*    /index.html   200
`;

/** The files `ship` writes into the deploy of `page`, by name. */
export function platformFiles(page: PageKind): Readonly<Record<'_headers' | '_redirects', string>> {
  return { _headers: headersFile(contentSecurityPolicy(page)), _redirects: REDIRECTS_FILE };
}
