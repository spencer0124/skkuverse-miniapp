/**
 * The miniapp ↔ app contract, and nothing else: no DOM at import time, no
 * React, no dependencies. The app imports it for the parser and the scripts it
 * injects, skkuverse-server for the manifest parser, and the SDK for the types.
 *
 * The methods are in `methods.ts`, the messages around them in `messages.ts`
 * and `events.ts`, the shell manifest in `shell.ts`, capabilities in
 * `capability.ts`, safe areas in `viewport.ts`, and the injected
 * `window.skkuverse` in `host.ts`.
 */
export {
  MESSAGE_EVENT,
  GAME_EVENTS,
  parseGameEvent,
  type HapticStyle,
  type GamePhase,
  type GameRect,
  type GameStats,
  type GameOver,
  type GameInit,
  type HostEvents,
  type PageHostEvents,
  type GameHostEvents,
  type HostEvent,
  type PageHostEvent,
  type GameHostEvent,
  type GameEventMessage,
} from './events';
export {
  parseMessage,
  type ErrorCode,
  type ProtocolError,
  type Notification,
  type Request,
  type Cancel,
  type PageMessage,
  type Response,
  type EventMessage,
  type HostMessage,
} from './messages';
export {
  METHODS,
  MAX_PARAMS_BYTES,
  findMethod,
  grantState,
  type Grant,
  type Method,
  type MethodEntry,
  type NotifyMethod,
  type RequestMethod,
  type NotifyParams,
  type RequestParams,
  type PageGrants,
} from './methods';
export {
  CAPABILITIES,
  capabilityState,
  resolveCapabilities,
  type Capability,
  type CapabilityMap,
  type CapabilityState,
  type Presentation,
} from './capability';
export { ID_PATTERN, FUNCTION_NAME_PATTERN, callableName } from './callable';
export {
  DEFAULT_SHELL,
  parseShellFields,
  parseShellPatch,
  mergeShell,
  type ShellBar,
  type ShellHeader,
  type ShellStatusBar,
  type ShellConfig,
  type ShellPatch,
} from './shell';
export {
  ZERO_INSETS,
  ZERO_VIEWPORT,
  viewportCssVars,
  sameViewport,
  isViewport,
  type Insets,
  type Chrome,
  type Viewport,
} from './viewport';
export { hostBootstrapScript, hostDeliverScript, type HostBootstrapOptions, type HostGlobal } from './host';
