/** Runs `fn` over `items` with at most `limit` in flight. Never rejects; failures are collected. */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<R>
): Promise<{ results: R[]; errors: Array<{ item: T; error: string }> }> {
  const results: R[] = [];
  const errors: Array<{ item: T; error: string }> = [];
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const item = items[index++];
      try {
        results.push(await fn(item));
      } catch (e) {
        errors.push({ item, error: e instanceof Error ? e.message : String(e) });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return { results, errors };
}
