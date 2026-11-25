// SPDX-License-Identifier: GPL-3.0-only
// Writes (docs/architecture.md 3.3, 11.1 rule 2): screens call an operation or a repository and do
// not keep a local copy; the live queries deliver the new state.
//   useOperations()    data/operations: addStock, useStock, undo, refill, moveBatch, editBatch,
//                      expiringAction, deleteAllData, … (each one rw transaction). Call them as
//                      `ops.useStock(...)` in event handlers; they are not React hooks.
//   useRepositories()  the synced-store repositories (household, settings, pets, categories,
//                      locations, products, batches, stockEvents, kitReviews)
import * as operations from '../../data/operations';
import type { Repositories } from '../../services/types';
import { useServices } from './useServices';

export type Operations = typeof operations;

export function useOperations(): Operations {
  return operations;
}

export function useRepositories(): Repositories {
  return useServices().repositories;
}
