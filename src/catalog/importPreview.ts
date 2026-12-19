import type { ProductInput } from './backoffice';

/** What importing a sheet would do (server/importRows.ts), shown before the shop confirms. Rows are the sheet's own row numbers. */
export interface ImportPreview {
  add: { row: number; code: string; name: string; input: ProductInput }[];
  update: { row: number; code: string; listingId: string; changes: { field: string; from: string; to: string }[] }[];
  library: { row: number; code: string; name: string; productId: string }[];
  errors: { row: number; issues: string[] }[];
  unchanged: number;
}
