import { randomInt } from "../crypto/random";

/** F1: Fisher–Yates with a cryptographic RNG. Returns a new array. */
export function secureShuffle<T>(items: readonly T[], rand: (n: number) => number = randomInt): T[] {
  const a = items.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
