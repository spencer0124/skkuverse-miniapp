import { CAPABILITIES, METHODS, SDK_DOMAINS, type Capability } from '@skkuverse/miniapp/protocol';
import type { Add } from './check.ts';
import type { Spot } from './scan.ts';

interface MethodGrant {
  readonly name: string;
  readonly grant: string;
}

export function domainCapabilities(
  methods: readonly MethodGrant[] = METHODS,
  known: readonly string[] = CAPABILITIES,
): ReadonlyMap<string, readonly Capability[]> {
  const domains = new Map<string, Capability[]>();
  for (const { name, grant } of methods) {
    const namespace = name.slice(0, name.indexOf('.'));
    if (!known.includes(grant)) continue;
    if (!Object.hasOwn(SDK_DOMAINS, namespace)) throw new Error(`${name}: SDK_DOMAINS has no domain for the namespace "${namespace}"`);
    const domain = SDK_DOMAINS[namespace as keyof typeof SDK_DOMAINS];
    const capabilities = domains.get(domain) ?? [];
    if (!capabilities.includes(grant as Capability)) capabilities.push(grant as Capability);
    domains.set(domain, capabilities);
  }
  return domains;
}

export interface DomainUses {
  file: string;
  domains: ReadonlyMap<string, Spot>;
}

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
