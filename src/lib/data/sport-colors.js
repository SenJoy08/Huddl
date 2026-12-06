/** Shared presentation tokens. Keep sport colours independent from avatar colours. */
export const SPORT_COLORS = Object.freeze({
  "Football": "sport-football",
  "Basketball": "sport-basketball",
  "Badminton": "sport-badminton",
  "Tennis": "sport-tennis",
  "Volleyball": "sport-volleyball",
  "Cricket": "sport-cricket",
  "Chess": "sport-chess",
  "Pool": "sport-pool",
  "Table Tennis": "sport-table-tennis",
  "Futsal": "sport-futsal",
  "Squash": "sport-squash",
  "Box Cricket": "sport-box-cricket"
});

/** @param {string} sport */
export function colorForSport(sport) {
  return Object.hasOwn(SPORT_COLORS, sport) ? SPORT_COLORS[/** @type {keyof typeof SPORT_COLORS} */ (sport)] : 'mint';
}
