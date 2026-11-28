export function jsonError(
  status: number,
  message: string,
  extraHeaders: Record<string, string> = {},
): Response {
  return Response.json(
    { status: "error", message },
    { status, headers: { "Cache-Control": "no-store", ...extraHeaders } },
  );
}

export function tooManyRequests(retryAfterSeconds: number): Response {
  return jsonError(
    429,
    "Too many requests. Please wait a moment and try again.",
    {
      "Retry-After": String(retryAfterSeconds),
    },
  );
}
