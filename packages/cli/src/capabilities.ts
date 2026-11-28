import { CAPABILITIES, METHODS, type Capability } from '@skkuverse/miniapp/protocol';
import type { Add } from './check.ts';
import type { Spot } from './scan.ts';

/**
 * WHY: the SDK exports the `map.*` methods as `CampusMap`, because an exported
 * `Map` would shadow the built-in one, and a page's own `new Map()` must never
 * count as a use of the `map` capability. The method and its capability keep
 * the name `map`, so this is the one domain name the registry cannot give.
 */
const DOMAIN_NAMES: Readonly<Record<string, string>> = { map: 'CampusMap' };

/** The part of a registry entry the mapping reads. */
interface MethodGrant {
  readonly name: string;
  readonly grant: string;
}

/**
 * The SDK domains that a manifest has to declare something for, and what. A
 * domain is the namespace of a wire method, capitalised: `haptic.impact` is
 * `Haptic.impact()` in the SDK, and `ads.showRewarded` is `Ads.showRewarded()`.
 * A domain needs the capability each of its methods is granted under. A method
 * granted to every page, or to the game lifecycle, needs none, so its domain
 * is left out and a page may use it with nothing declared. The map is read from
 * the registry, so a method added there is found with no change here.
 *
 * WHY: `App` is left out by name. It is the handshake every page makes, so it
 * needs nothing declared, whatever grant the registry gives `app.ready`.
 */
export function domainCapabilities(
  methods: readonly MethodGrant[] = METHODS,
  known: readonly string[] = CAPABILITIES,
): ReadonlyMap<string, readonly Capability[]> {
  const domains = new Map<string, Capability[]>();
  for (const { name, grant } of methods) {
    const namespace = name.slice(0, name.indexOf('.'));
    if (namespace === 'app' || !known.includes(grant)) continue;
    const domain = DOMAIN_NAMES[namespace] ?? namespace.charAt(0).toUpperCase() + namespace.slice(1);
    const capabilities = domains.get(domain) ?? [];
    if (!capabilities.includes(grant as Capability)) capabilities.push(grant as Capability);
    domains.set(domain, capabilities);
  }
  return domains;
}

/** What one source file uses: the SDK domains it calls, each at its first use. */
export interface DomainUses {
  /** The file, as a path from the package. */
  file: string;
  domains: ReadonlyMap<string, Spot>;
}

/**
 * C1 and C2: the capabilities the sources need against the ones the manifest
 * declares. A capability a source needs and the manifest lacks is an error,
 * because the host would refuse the call. A capability declared and never
 * needed is a warning, because the host grants more than the page uses.
 */
export function checkCapabilities(
  declared: readonly string[],
  uses: readonly DomainUses[],
  add: Add,
  map: ReadonlyMap<string, readonly Capability[]> = domainCapabilities(),
): void {
  const needed = new Set<string>();
  const reported = new Set<string>();
  for (const { file, domains } of uses) {
    for (const [domain, spot] of domains) {
      for (const capability of map.get(domain) ?? []) {
        needed.add(capability);
        if (declared.includes(capability) || reported.has(capability)) continue;
        reported.add(capability);
        add('C1', `${file}:${spot.line} uses ${domain}, which needs the capability "${capability}"; add it to capabilities in public/skkuverse.json`);
      }
    }
  }
  for (const capability of declared) {
    if (needed.has(capability)) continue;
    const domains = [...map].filter(([, grants]) => grants.includes(capability as Capability)).map(([domain]) => domain);
    if (domains.length === 0) continue;
    add('C2', `capabilities lists "${capability}", and no file under src/ uses ${domains.join(' or ')}; remove it, or the host grants more than the page uses`, 'warn');
  }
}
