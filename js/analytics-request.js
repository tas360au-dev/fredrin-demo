// Bound both the request and JSON body read, including stalled connections.
export async function analyticsRequest(url, options = {}, timeout = 8000) {
  const controller = new AbortController();
  let timer;
  const expired = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("Analytics request timed out. Please retry."));
    }, timeout);
  });
  try {
    return await Promise.race([
      (async () => {
        const response = await fetch(url, { ...options, signal: controller.signal });
        return { response, result: await response.json() };
      })(),
      expired
    ]);
  } finally {
    clearTimeout(timer);
  }
}
