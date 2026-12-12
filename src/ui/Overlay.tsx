import { createPortal } from 'react-dom';
import type { ReactNode } from 'react';

/**
 * The layer for what covers the whole screen (the catalog, the fine settings): rendered at the page's top, not
 * where its owner sits. (2026-12-12: inside the bottom bar it was caught by the bar's box: a `position: fixed`
 * child of anything with a transform, filter or containment is fixed to that box, not to the screen; on a computer
 * the bar was centred with a transform and the fine panel came out 46 px tall.) Events still reach the owner the
 * React way. Its height in the stack is `--z-panel`.
 */
export function Overlay(props: { children: ReactNode }) {
  return createPortal(props.children, document.body);
}
