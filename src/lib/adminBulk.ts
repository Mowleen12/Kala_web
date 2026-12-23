export async function runBulk(
  ids: string[],
  worker: (id: string) => Promise<{ error: string | null }>,
  concurrency = 4
): Promise<{ succeeded: string[]; failed: { id: string; error: string }[] }> {
  const succeeded: string[] = [];
  const failed: { id: string; error: string }[] = [];
  let cursor = 0;
  const size = Math.max(1, Math.min(concurrency, ids.length || 1));
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (cursor < ids.length) {
        const id = ids[cursor++];
        const { error } = await worker(id);
        if (error) failed.push({ id, error });
        else succeeded.push(id);
      }
    })
  );
  return { succeeded, failed };
}
