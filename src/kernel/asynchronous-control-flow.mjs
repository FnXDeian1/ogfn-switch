export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function timed(fn) {
  const started = Date.now();
  const value = await fn();
  return { value, ms: Date.now() - started };
}
