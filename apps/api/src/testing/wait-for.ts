/** Waits for work the request did not await, such as an email sent after the response. */
export async function waitFor(check: () => boolean, timeoutMs = 3000) {
  const end = Date.now() + timeoutMs;
  while (!check()) {
    if (Date.now() > end) throw new Error('waitFor: timed out');
    await new Promise((done) => setTimeout(done, 20));
  }
}
