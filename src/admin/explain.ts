import { T } from '../text';
import { ApiError } from './api';

/** What went wrong, said so a person knows what happened and what to do next (no raw codes or English). */
export function explain(e: unknown): string {
  const E = T.admin.errors;
  if (e instanceof ApiError) {
    if (e.status === 403) return E.noRight;
    if (e.status === 413) return E.tooBig;
    if (e.status === 409) return E.conflict;
    if (e.status === 404) return E.notFound;
    if (e.status === 400 && T.admin.settings.why[e.message]) return T.admin.settings.why[e.message];
    return E.other(e.status);
  }
  if (e instanceof TypeError) return E.offline;
  return E.other(0);
}
