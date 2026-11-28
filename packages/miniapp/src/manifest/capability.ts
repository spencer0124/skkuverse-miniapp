import { z } from 'zod';
import { CAPABILITIES } from '../protocol';

export { CAPABILITIES, type Capability } from '../protocol';

export const capabilitySchema = z.enum(CAPABILITIES);
