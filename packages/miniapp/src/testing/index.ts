/**
 * For tests, never for a page: a fake host built from one manifest, with handlers
 * for the requests it answers, the protocol contract every game keeps, and the
 * pinned bound points of the ranked games.
 */
export { createFakeHost, type ContractEntry, type FakeHost } from './fake-host';
export {
  CallableError,
  FAILURE_NOTES,
  type FakeBackend,
  type FakeFailure,
  type FakeFailures,
  type FakeHandlers,
  type FakeHostOptions,
  type FakeManifest,
  type HandlerContext,
} from './options';
export { IPHONE_VIEWPORT } from './viewport';
export {
  assertGameContract,
  checkGameContract,
  GameContractError,
  type ContractRule,
  type ContractViolation,
} from './contract';
export { BOUND_FIXTURES, type BoundFixtures } from './bounds';
