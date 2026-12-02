// SPDX-License-Identifier: GPL-3.0-only
// Operations: one function per user action that spans stores, each a single read-write transaction
// (docs/architecture.md 3.3). The UI reaches them through ui/hooks only.
export { addStock, addStockForLine, addStockInputFromFlow, type AddStockInput, type AddStockResult } from './addStock';
export {
  addManual,
  addProduct,
  cleanUpShopping,
  clearAfterAdd,
  editLine,
  removeLine,
  requestBagSupplies,
  restoreLine,
  setChecked,
  setLeftOut,
  setPack,
  setShoppingMeta,
  shoppingMeta,
  type ClearedLine,
  type LineEdit,
  type ManualInput,
  type ProductLineInput,
} from './shopping';
export { forgetLabelCorrection, restoreOffValues, saveLabel } from './label';
export {
  deleteProduct,
  editBatch,
  editTarget,
  expiringAction,
  moveAllBatches,
  moveBatch,
  refill,
  removeBatch,
  undo,
  undoSnooze,
  useStock,
  type BatchEdit,
  type EditResult,
  type ExpiringAction,
  type ExpiringActionResult,
  type RemoveBatchType,
  type UndoResult,
} from './stock';
export {
  completeOnboarding,
  dismissBagSplit,
  moveUnits,
  saveLocation,
  setBagFlag,
  type LocationInput,
  type MoveLine,
} from './bags';
export { applyImport, deleteAllData, type ImportCounts, type ImportPlan, type ImportWrite } from './admin';
export { DataError, isStorageFullError } from '../errors';
