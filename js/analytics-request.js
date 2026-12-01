const RETRY_KEY = "vladlin-api-retry-until-v1";
let retryUntil = 0;

// Share server-requested pauses across this portfolio's tabs and API consumers.
export function analyticsRetryDelay() {
  const now = Date.now();
  try {
    const stored = Number(localStorage.getItem(RETRY_KEY));
    if (Number.isFinite(stored) && stored <= now + 60000) retryUntil = Math.max(retryUntil, stored);
  } catch { /* In-memory backoff still works when storage is unavailable. */ }
  return Math.max(0, retryUntil - now);
}

const retryMessage = (delay) => "Too many requests. Retrying in " + Math.ceil(delay / 1000) + " seconds.";

// Bound both the request and JSON body read, including stalled connections.
export async function analyticsRequest(url, options = {}, timeout = 8000) {
  const delay = analyticsRetryDelay();
  if (delay) throw new Error(retryMessage(delay));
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
        let result = await response.json();
        if (response.status === 429 && result?.code !== "session_event_limit") {
          const header = response.headers.get("Retry-After");
          const requested = header && /^\d+$/.test(header) ? Number(header) * 1000
            : Date.parse(header) - Date.now();
          const pause = Math.min(60000, Math.max(1000, Number.isFinite(requested) ? requested : 1000));
          retryUntil = Math.max(retryUntil, Date.now() + pause);
          try { localStorage.setItem(RETRY_KEY, String(retryUntil)); } catch { /* Keep memory backoff. */ }
          result = { ...result, error: retryMessage(analyticsRetryDelay()) };
        }
        return { response, result };
      })(),
      expired
    ]);
  } finally {
    clearTimeout(timer);
  }
}
