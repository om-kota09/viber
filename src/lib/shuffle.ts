// "Shuffle": a random order fixed when it's pressed, applied to a list that can change while it plays.

/** The ids in a random order (Fisher–Yates), every order equally likely. */
export function shuffledIds(ids: number[], random: () => number = Math.random): number[] {
  const order = [...ids];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * The songs as they are now, in a shuffled order chosen earlier. Songs added
 * since go at the end in their own order; songs removed since are simply gone.
 */
export function inShuffledOrder<T extends { id: number }>(songs: T[], order: number[]): T[] {
  const position = new Map(order.map((id, index) => [id, index]));
  const rank = (song: T, index: number) => position.get(song.id) ?? order.length + index;
  return songs
    .map((song, index) => ({ song, at: rank(song, index) }))
    .sort((a, b) => a.at - b.at)
    .map(({ song }) => song);
}
