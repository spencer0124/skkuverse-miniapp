import { describe, expect, it } from 'vitest';
import * as sdk from '../src';
import { METHODS, SDK_DOMAINS } from '../src/protocol';

describe('SDK_DOMAINS', () => {
  it('has one entry for each method namespace', () => {
    const namespaces = [...new Set(METHODS.map(({ name }) => name.slice(0, name.indexOf('.'))))].sort();
    expect(Object.keys(SDK_DOMAINS).sort()).toEqual(namespaces);
  });

  it('names a domain the SDK exports', () => {
    for (const name of Object.values(SDK_DOMAINS)) {
      expect(typeof (sdk as Record<string, unknown>)[name], name).toBe('object');
    }
  });
});
