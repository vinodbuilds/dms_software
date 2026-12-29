/**
 * Inferno-inspired scientific thermal colormap:
 * Deep Blue -> Indigo/Purple -> Magenta -> Orange -> Bright Yellow
 */
const INFERNO_STOPS: Array<[number, [number, number, number]]> = [
  [0.0, [14, 18, 86]],      // Deep Blue
  [0.2, [68, 16, 128]],     // Deep Purple
  [0.42, [152, 34, 118]],   // Magenta
  [0.65, [224, 92, 38]],    // Burnt Orange
  [0.85, [249, 174, 24]],   // Warm Amber-Yellow
  [1.0, [252, 248, 152]],   // Hot Yellow
];

export function tempToInfernoColor(tempC: number, minTemp = 26, maxTemp = 39.5): string {
  const t = Math.max(0, Math.min(1, (tempC - minTemp) / (maxTemp - minTemp)));
  let lower = INFERNO_STOPS[0];
  let upper = INFERNO_STOPS[INFERNO_STOPS.length - 1];

  for (let i = 0; i < INFERNO_STOPS.length - 1; i++) {
    if (t >= INFERNO_STOPS[i][0] && t <= INFERNO_STOPS[i + 1][0]) {
      lower = INFERNO_STOPS[i];
      upper = INFERNO_STOPS[i + 1];
      break;
    }
  }

  const span = upper[0] - lower[0] || 1;
  const localT = (t - lower[0]) / span;
  const r = Math.round(lower[1][0] + (upper[1][0] - lower[1][0]) * localT);
  const g = Math.round(lower[1][1] + (upper[1][1] - lower[1][1]) * localT);
  const b = Math.round(lower[1][2] + (upper[1][2] - lower[1][2]) * localT);
  return `rgb(${r}, ${g}, ${b})`;
}

/** Anatomical cabin thermal zone names mapped over the 8×8 IR array. */
export function getThermalZoneName(row: number, col: number): string {
  if (row === 0 || row === 7 || col === 0 || col === 7) {
    if (row === 0) return 'Cabin Upper';
    if (row === 7) return 'Lower Trim';
    return col === 0 ? 'Side Glass L' : 'Cabin Trim R';
  }
  if (row === 1) {
    if (col >= 2 && col <= 5) return 'Forehead';
    return 'Temple Zone';
  }
  if (row === 2) {
    if (col === 2 || col === 3) return 'Inner Canthus L';
    if (col === 4 || col === 5) return 'Inner Canthus R';
    return 'Periorbital';
  }
  if (row === 3) {
    if (col === 3 || col === 4) return 'Nasal Bridge';
    return col < 3 ? 'Cheek Left' : 'Cheek Right';
  }
  if (row === 4) {
    if (col === 3 || col === 4) return 'Mouth / Nose';
    return col < 3 ? 'Jaw Left' : 'Jaw Right';
  }
  if (row === 5) {
    if (col >= 3 && col <= 4) return 'Neck Core';
    return 'Neck Side';
  }
  if (col >= 2 && col <= 5) return 'Upper Chest';
  return 'Shoulder Zone';
}
