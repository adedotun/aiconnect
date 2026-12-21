// The open panel, popup or full page mode in the browser's top layer, as the connect window is with showModal().
// A fixed box takes the viewport for its containing block unless an ancestor has a transform, a filter, a backdrop
// filter, a perspective, paint or layout containment or a container type. A site's sticky header with a backdrop blur
// is such an ancestor, and a module placed in it opened squashed into the header (#590). The top layer lays the box
// out against the viewport whatever its ancestors are, and stacks it above the page in the order the layers opened,
// so z-index and --aic-layer no longer place the open module. The layer stays where it is in the DOM, inside the
// element's shadow root for the Web Components, so its stylesheet, the --aic-* tokens an ancestor sets and its
// events stay as they are. A browser without popovers keeps the fixed box.

import { useLayoutEffect } from 'react';
import type { RefObject } from 'react';

/**
 * Shows the module's layer as a manual popover while it is open. A manual popover has no light dismiss and no close
 * watcher, so the module's own Escape, Back, page lock and focus return stay in charge (useOverlay.ts). It is shown
 * in a layout effect, once React removed `hidden` and before the paint and the focus move, so the layer never shows
 * in its trapped place. The browser's own popover box is undone in forms.css.
 */
export function useTopLayer(layerRef: RefObject<HTMLElement | null>, open: boolean): void {
  useLayoutEffect(() => {
    const layer = layerRef.current;
    if (!open || !layer || typeof layer.showPopover !== 'function') {
      return undefined;
    }
    layer.popover = 'manual';
    // showPopover() throws on a layer the browser already shows.
    if (!layer.matches(':popover-open')) {
      layer.showPopover();
    }
    return () => {
      if (layer.matches(':popover-open')) {
        layer.hidePopover();
      }
    };
  }, [layerRef, open]);
}
