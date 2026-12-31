// For the tuning tools: a team's share of the goals, and how far off luck alone could put it.
export function shareOf(theirs, goals) {
  const share = theirs / goals;
  const luck = Math.sqrt((share * (1 - share)) / goals);
  return `${(share * 100).toFixed(0)}% (give or take ${(luck * 100).toFixed(0)})`;
}
