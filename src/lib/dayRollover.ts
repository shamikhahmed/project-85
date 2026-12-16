/**
 * The app can stay in memory overnight. When it comes back on a new day, the day being
 * logged has to move on too — unless the user had picked some other date on purpose.
 */
export function rolledDate(selected: string, lastToday: string, today: string): string | null {
  return today !== lastToday && selected === lastToday ? today : null;
}
