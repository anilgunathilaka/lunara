/**
 * Saree and jacket lengths are shown and entered in yards (founder decision
 * 2026-12-03), the unit customers buy sarees in. The database keeps metres
 * (lengthMetres, pieceLengthMetres), so this is the only place that converts.
 */

const METRES_PER_YARD = 0.9144;

/**
 * Stored metres to yards for display and form values, to the nearest 0.05
 * yard, so what was entered comes back (5.49 m → 6, 1.14 m → 1.25).
 */
export function metresToYards(metres: number): number {
  return Math.round((metres / METRES_PER_YARD) * 20) / 20;
}

/** Entered yards to metres for storage, to the column's two decimals (6 yd → 5.49 m). */
export function yardsToMetres(yards: number): number {
  return Math.round(yards * METRES_PER_YARD * 100) / 100;
}
