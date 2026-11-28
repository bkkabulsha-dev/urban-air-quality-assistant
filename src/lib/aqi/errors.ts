import type { SourceId } from "./types";

/**
 * An error from a data source whose message is safe to show to users.
 * Never put URLs, API keys or raw response bodies in the message.
 */
export class SourceError extends Error {
  constructor(
    readonly source: SourceId,
    message: string,
  ) {
    super(message);
    this.name = "SourceError";
  }
}

export type FetchFn = typeof fetch;

/** fetch with a timeout; maps network failures to a safe SourceError. */
export async function fetchWithTimeout(
  source: SourceId,
  fetchFn: FetchFn,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  try {
    return await fetchFn(url, {
      ...init,
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (error) {
    const timedOut =
      error instanceof Error &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    throw new SourceError(
      source,
      timedOut ? "The service took too long to respond" : "Could not connect",
    );
  }
}

export function describeHttpStatus(status: number): string {
  if (status === 401 || status === 403) return "API key was rejected";
  if (status === 429) return "Too many requests to the service";
  if (status >= 500) return "The service is having problems";
  return `Unexpected response (HTTP ${status})`;
}
