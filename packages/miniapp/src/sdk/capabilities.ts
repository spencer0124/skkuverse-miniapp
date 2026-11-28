import { CAPABILITIES, resolveCapabilities, type Capability, type CapabilityState } from '../protocol/capability';
import { host } from '../transport';

export interface HostInfo {
  /** Inside the skkuverse app's WebView. */
  inApp: boolean;
  /** The app's protocol version; 0 outside the app. */
  protocol: number;
  /** What the app says about each capability for this page. Every one is `unsupported` outside the app. */
  capabilities: Readonly<Record<Capability, CapabilityState>>;
}

const OUTSIDE_THE_APP = resolveCapabilities(CAPABILITIES, []);

/**
 * What the app can do for this page. Offer a feature only when its capability
 * is `granted`: the manifest declares what the page may use, and an older app
 * lacks newer capabilities.
 */
export function getCapabilities(): HostInfo {
  const h = host();
  if (!h) return { inApp: false, protocol: 0, capabilities: OUTSIDE_THE_APP };
  return { inApp: true, protocol: h.protocol, capabilities: h.capabilities };
}

/** Whether the app grants this page `capability`. */
export function hasCapability(capability: Capability): boolean {
  return host()?.capabilities[capability] === 'granted';
}
