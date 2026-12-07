const margin = 12;
const gap = 12;

/**
 * @param {{left: number, top: number, right: number, bottom: number} | null} spot
 * @param {{width: number, height: number}} viewport
 * @param {{width: number, height: number}} panel
 */
export function placeWalkthrough(spot, viewport, panel) {
  const {width, height} = viewport;
  const centerX = (width - panel.width) / 2;
  const centered = {x: centerX, y: Math.max(margin, (height - panel.height) / 2), maxHeight: height - 2 * margin, spotlight: false};
  if (!spot || spot.right <= spot.left || spot.bottom <= spot.top) return centered;

  const above = spot.top - gap - margin;
  const below = height - spot.bottom - gap - margin;
  const left = spot.left - gap - margin;
  const right = width - spot.right - gap - margin;
  const x = Math.max(margin, Math.min(width - panel.width - margin, (spot.left + spot.right - panel.width) / 2));
  if (below >= panel.height) return {x, y: spot.bottom + gap, maxHeight: below, spotlight: true};
  if (above >= panel.height) return {x, y: spot.top - gap - panel.height, maxHeight: above, spotlight: true};
  if (Math.max(left, right) >= panel.width) {
    return {
      x: right >= panel.width ? spot.right + gap : spot.left - gap - panel.width,
      y: Math.max(margin, Math.min(height - panel.height - margin, (spot.top + spot.bottom - panel.height) / 2)),
      maxHeight: height - 2 * margin,
      spotlight: true
    };
  }
  const available = Math.max(above, below);
  if (available < 170) return centered;
  return {x, y: below >= above ? spot.bottom + gap : margin, maxHeight: available, spotlight: true};
}
