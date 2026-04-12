const REQUEST_TIMEOUT_MS = 15000;

function friendlyStatusMessage(status: number): string {
  if (status === 502 || status === 503 || status === 504) {
    return "Server is unavailable. Please try again in a moment.";
  }
  if (status >= 500) {
    return "Something went wrong on our side. Please try again.";
  }
  return `Request failed (${status})`;
}

export async function customFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const init: RequestInit = { ...options };
  if (options?.headers !== undefined) {
    init.headers = options.headers;
  }
  if (!init.signal) {
    init.signal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  }

  let res: Response;
  try {
    res = await fetch(url, init);
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      throw new Error("Server took too long to respond. Please try again.", { cause: err });
    }
    throw new Error("Cannot reach the server. Please check your connection.", { cause: err });
  }

  const text = await res.text();

  if (!res.ok) {
    const ct = res.headers.get("content-type") ?? "";
    let message = friendlyStatusMessage(res.status);

    if (ct.includes("application/json") && text) {
      try {
        const err = JSON.parse(text) as { message?: string };
        if (err.message) message = err.message;
      } catch {
        // keep friendly default
      }
    }

    throw new Error(message);
  }

  if (res.status === 204 || res.status === 205) return undefined as T;
  if (!text) return undefined as T;

  const ct = res.headers.get("content-type") ?? "";
  if (ct.includes("application/json") || text.trimStart().startsWith("{")) {
    return JSON.parse(text) as T;
  }
  return text as T;
}
