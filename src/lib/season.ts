/** Karachi is hot from March to October. Outside that, a heat warning is just wrong. */
export function isHotSeason(isoDate: string): boolean {
  const month = Number(isoDate.slice(5, 7));
  return month >= 3 && month <= 10;
}
