import type { SlotIcon } from "../core";

/** Small monochrome glyphs for tile badges (24×24 viewBox, filled with currentColor). */
const PATHS: Record<SlotIcon, string> = {
  // Pistol silhouette.
  weapon:
    "M2 6h17l1-1h2v5h-6l-1.6 2.4H11L9.5 19H5l1.8-7H4.5L2 10z",
  // Four-point burst inside a ring: the specialization "ability" card.
  specialization:
    "M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z",
  // Wrench: utility gadget.
  gadget:
    "M21 7.5a5 5 0 0 1-6.6 4.7l-7.2 7.2a2 2 0 0 1-2.8-2.8l7.2-7.2A5 5 0 0 1 16.5 3l-3 3 .9 3.6 3.6.9z",
};

export function slotIconSvg(icon: SlotIcon): string {
  return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="${PATHS[icon]}" fill="currentColor"/></svg>`;
}
