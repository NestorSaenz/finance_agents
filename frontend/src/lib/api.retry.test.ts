import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError, api, isRetryable, RETRY_DELAY_MS, RETRYABLE_STATUS } from "./api";

const ok = (body: unknown = { transactions: [] }) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const text = (status: number, body = "Internal Server Error") => new Response(body, { status });

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.useFakeTimers();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Run a call, letting the retry delay elapse, and return how it settled. */
async function settle<T>(call: Promise<T>): Promise<{ value?: T; error?: unknown }> {
  const result = call.then(
    (value) => ({ value }),
    (error: unknown) => ({ error }),
  );
  await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS + 50);
  return result;
}

const read = () => api.transactions("este_mes", "tok");

describe("isRetryable (pure)", () => {
  const net = new TypeError("Failed to fetch");

  it("retries GETs on network errors, but not aborts or unrelated errors", () => {
    expect(isRetryable({ error: net }, "GET")).toBe(true);
    expect(isRetryable({ error: new TypeError("fetch failed") }, "GET")).toBe(true);
    expect(isRetryable({ error: new Error("socket hang up") }, "GET")).toBe(true);
    expect(isRetryable({ error: new DOMException("aborted", "AbortError") }, "GET")).toBe(false);
    const abort = new Error("x");
    abort.name = "AbortError";
    expect(isRetryable({ error: abort }, "GET")).toBe(false);
    expect(isRetryable({ error: new Error("boom") }, "GET")).toBe(false);
    expect(isRetryable({ error: "string" }, "GET")).toBe(false);
  });

  it("retries 502/503/504 on GET", () => {
    expect(RETRYABLE_STATUS).toEqual([502, 503, 504]);
    for (const status of RETRYABLE_STATUS) expect(isRetryable({ status }, "GET")).toBe(true);
  });

  it("retries a 500 only when its body is not our API's JSON error", () => {
    expect(isRetryable({ status: 500, bodyIsApiError: false }, "GET")).toBe(true);
    expect(isRetryable({ status: 500, bodyIsApiError: true }, "GET")).toBe(false);
    expect(isRetryable({ status: 500 }, "GET")).toBe(false); // unknown body: do not risk it
  });

  it("never retries other statuses", () => {
    for (const status of [400, 401, 403, 404, 409, 422, 429, 501]) {
      expect(isRetryable({ status, bodyIsApiError: false }, "GET")).toBe(false);
    }
  });

  it("never retries a write, whatever happened", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "post"]) {
      expect(isRetryable({ error: net }, method)).toBe(false);
      expect(isRetryable({ status: 502 }, method)).toBe(false);
      expect(isRetryable({ status: 500, bodyIsApiError: false }, method)).toBe(false);
    }
    expect(isRetryable({ error: net }, "get")).toBe(true);
  });
});

describe("request retry", () => {
  it("GET + network error: retries once after the delay and returns the second result", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(ok());
    const call = read();
    await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS - 1);
    expect(fetchMock).toHaveBeenCalledTimes(1); // still waiting
    await vi.advanceTimersByTimeAsync(2);
    await expect(call).resolves.toEqual({ transactions: [] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("GET + 502 (and 503/504): retries", async () => {
    for (const status of [502, 503, 504]) {
      fetchMock.mockReset();
      fetchMock.mockResolvedValueOnce(text(status, "Bad Gateway")).mockResolvedValueOnce(ok());
      const { value } = await settle(read());
      expect(value).toEqual({ transactions: [] });
      expect(fetchMock).toHaveBeenCalledTimes(2);
    }
  });

  it("GET + 500 plain text (the Next proxy): retries", async () => {
    fetchMock.mockResolvedValueOnce(text(500)).mockResolvedValueOnce(ok());
    const { value } = await settle(read());
    expect(value).toEqual({ transactions: [] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("GET + 500 with our API's JSON: no retry and the usual error, with no wait", async () => {
    fetchMock.mockResolvedValue(json(500, { message: "Error interno de la cuenta" }));
    const call = read();
    const outcome = call.then(
      () => null,
      (e: unknown) => e,
    );
    // No timer was scheduled: the error is already there without advancing time.
    await vi.advanceTimersByTimeAsync(0);
    const error = await outcome;
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 500, message: "Error interno de la cuenta" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("GET + 400/401/404/422: no retry, same errors as ever", async () => {
    for (const [status, body] of [
      [400, { detail: "mal" }],
      [401, { message: "sesión" }],
      [404, { detail: "no existe" }],
      [422, { detail: "inválido" }],
    ] as const) {
      fetchMock.mockReset();
      fetchMock.mockResolvedValue(json(status, body));
      const outcome = read().then(
        () => null,
        (e: unknown) => e,
      );
      await vi.advanceTimersByTimeAsync(0);
      expect(await outcome).toMatchObject({ status });
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(vi.getTimerCount()).toBe(0);
    }
  });

  it("POST + network error: a single call, no retry", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const outcome = api.login({ email: "a@b.c", password: "x" }).then(
      () => null,
      (e: unknown) => e,
    );
    await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2);
    expect(await outcome).toMatchObject({ status: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("/auth/refresh and /chat are never retried (network error or 502)", async () => {
    for (const reject of [true, false]) {
      fetchMock.mockReset();
      if (reject) fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
      else fetchMock.mockImplementation(async () => text(502, "Bad Gateway"));
      const refresh = api.refresh("r").then(
        () => null,
        (e: unknown) => e,
      );
      await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2);
      await refresh;
      expect(fetchMock).toHaveBeenCalledTimes(1);

      fetchMock.mockClear();
      const chat = api.chat({ message: "hola" }, "tok").then(
        () => null,
        (e: unknown) => e,
      );
      await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS * 2);
      await chat;
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  });

  it("if the retry also fails, the final error is the second attempt's and there were only 2 calls", async () => {
    fetchMock
      .mockResolvedValueOnce(text(502, "Bad Gateway"))
      .mockResolvedValueOnce(json(404, { detail: "segundo intento" }));
    const { error } = await settle(read());
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 404, message: "segundo intento" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("two network errors in a row: ApiError(0) after exactly 2 calls", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    const { error } = await settle(read());
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(0);
    expect((error as ApiError).message).toBe(
      "No se pudo conectar con el servidor. Revisa tu conexión.",
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("500 plain text twice: ApiError(500) with the generic message after exactly 2 calls", async () => {
    fetchMock.mockImplementation(async () => text(500));
    const { error } = await settle(read());
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(500);
    expect((error as ApiError).message).toBe("Ocurrió un error. Inténtalo de nuevo.");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("502 then 502: exactly 2 calls (never a third)", async () => {
    fetchMock.mockImplementation(async () => text(502, "Bad Gateway"));
    const { error } = await settle(read());
    expect(error).toMatchObject({ status: 502 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("an aborted request is not retried", async () => {
    fetchMock.mockRejectedValue(new DOMException("The operation was aborted.", "AbortError"));
    const outcome = read().then(
      () => null,
      (e: unknown) => e,
    );
    await vi.advanceTimersByTimeAsync(0);
    expect(await outcome).toMatchObject({ status: 0 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a successful GET makes one call and never waits", async () => {
    fetchMock.mockResolvedValue(ok());
    await expect(read()).resolves.toEqual({ transactions: [] });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
