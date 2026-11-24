// SPDX-License-Identifier: GPL-3.0-only
// Ids (docs/architecture.md 7.1): UUIDv7 (RFC 9562), lower-case, monotonic within a millisecond.
import { v7 } from 'uuid';
import type { Id } from '../domain/types';

export type IdGenerator = () => Id;

export const newId: IdGenerator = () => v7().toLowerCase();
