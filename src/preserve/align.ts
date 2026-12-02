/** A matched pair of indices: [index in a, index in b]. */
export type Pair = readonly [number, number]

/** Above this many DP cells we fall back to a linear diagonal match. */
export const DP_CELL_LIMIT = 4_000_000

/**
 * Order-preserving alignment of two sequences that maximises the summed score
 * (weighted LCS). `score` returns 0 for "cannot match"; pairs scoring `exact`
 * are trimmed off both ends first so a typical local edit costs almost nothing.
 */
export function align<A, B>(
  a: readonly A[],
  b: readonly B[],
  score: (x: A, y: B) => number,
  exact: number,
): Pair[] {
  let head = 0
  while (head < a.length && head < b.length && score(a[head], b[head]) >= exact) head++

  let tailA = a.length
  let tailB = b.length
  while (tailA > head && tailB > head && score(a[tailA - 1], b[tailB - 1]) >= exact) {
    tailA--
    tailB--
  }

  const prefix: Pair[] = Array.from({ length: head }, (_, i) => [i, i] as const)
  const suffix: Pair[] = Array.from(
    { length: a.length - tailA },
    (_, k) => [tailA + k, tailB + k] as const,
  )
  const middle = alignMiddle(a, b, score, exact, head, tailA, head, tailB)
  return [...prefix, ...middle, ...suffix]
}

function alignMiddle<A, B>(
  a: readonly A[],
  b: readonly B[],
  score: (x: A, y: B) => number,
  exact: number,
  a0: number,
  a1: number,
  b0: number,
  b1: number,
): Pair[] {
  const n = a1 - a0
  const m = b1 - b0
  if (n === 0 || m === 0) return []
  if ((n + 1) * (m + 1) > DP_CELL_LIMIT) return diagonal(a, b, score, exact, a0, b0, Math.min(n, m))

  const width = m + 1
  const dp = new Int32Array((n + 1) * width)
  const cell = (i: number, j: number) => score(a[a0 + i], b[b0 + j])
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const s = cell(i, j)
      const take = s > 0 ? s + dp[(i + 1) * width + j + 1] : 0
      dp[i * width + j] = Math.max(take, dp[(i + 1) * width + j], dp[i * width + j + 1])
    }
  }

  const pairs: Pair[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    const s = cell(i, j)
    if (s > 0 && dp[i * width + j] === s + dp[(i + 1) * width + j + 1]) {
      pairs.push([a0 + i, b0 + j])
      i++
      j++
    } else if (dp[(i + 1) * width + j] >= dp[i * width + j + 1]) {
      i++
    } else {
      j++
    }
  }
  return pairs
}

function diagonal<A, B>(
  a: readonly A[],
  b: readonly B[],
  score: (x: A, y: B) => number,
  exact: number,
  a0: number,
  b0: number,
  count: number,
): Pair[] {
  // Positional pairing is only trusted for exact matches; anything else stays unmatched.
  const pairs: Pair[] = []
  for (let k = 0; k < count; k++) {
    if (score(a[a0 + k], b[b0 + k]) >= exact) pairs.push([a0 + k, b0 + k])
  }
  return pairs
}
