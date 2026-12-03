/**
 * Saree and jacket lengths are shown and entered in yards (founder decision
 * 2026-12-03), the unit customers buy sarees in. The database keeps metres
 * (lengthMetres, pieceLengthMetres), so this is the only place that converts.
 */

const METRES_PER_YARD = 0.9144;

/** Stored metres to yards for display and form values, to one decimal (5.49 m → 6). */
export function metresToYards(metres: number): number {
  return Math.round((metres / METRES_PER_YARD) * 10) / 10;
}

/** Entered yards to metres for storage, to the column's two decimals (6 yd → 5.49 m). */
export function yardsToMetres(yards: number): number {
  return Math.round(yards * METRES_PER_YARD * 100) / 100;
}
