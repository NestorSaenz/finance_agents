// Single typed API client. Components never call fetch directly — they go
// through here so error handling, base path, and auth headers stay consistent.

import type {
  AccumulatedSurplus,
  BudgetCreatePayload,
  BudgetStatusList,
  CardPaymentsList,
  ChatRequest,
  ChatResponse,
  CreditCardCreatePayload,
  CreditCardStatusList,
  GoalContributionsList,
  GoalList,
  GoalMonthlyHistory,
  GoalPlanStatusList,
  LoginPayload,
  OnboardingPayload,
  RecurringCreatePayload,
  RecurringList,
  SessionResponse,
  SignupPayload,
  SpendingSummary,
  TransactionList,
  UserProfile,
} from "./types";

const BASE = "/api/v1"; // same-origin; Next rewrites proxy this to the backend.

/** Error carrying the HTTP status so callers can react (e.g. 401 -> logout). */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface RequestOptions {
  method?: "GET" | "POST";
  body?: unknown;
  token?: string | null;
}

/** Wait before the single retry of a cut read (a stale keep-alive socket is gone by then). */
export const RETRY_DELAY_MS = 300;
/** Gateway statuses that mean "the proxy / backend hop failed", worth one retry on a GET. */
export const RETRYABLE_STATUS: readonly number[] = [502, 503, 504];

/** What happened on one attempt, as far as the retry decision cares. */
export type Attempt =
  | { error: unknown }
  | {
      status: number;
      /** For a 500: the body has the JSON shape of OUR API's errors (a real backend 500). */
      bodyIsApiError?: boolean;
    };

const NETWORK_ERROR_MESSAGE = /failed to fetch|fetch failed|network|socket hang up|econnreset/i;

function isNetworkError(error: unknown): boolean {
  if (!(error instanceof Error) || error.name === "AbortError") return false;
  return error instanceof TypeError || NETWORK_ERROR_MESSAGE.test(error.message);
}

/**
 * Whether a failed attempt may be repeated ONCE. Only GETs (idempotent) qualify:
 * a repeated POST could duplicate a write or rotate a refresh token twice.
 *  - a network error (not an abort);
 *  - 502/503/504;
 *  - a 500 whose body is NOT our API's JSON error (the Next proxy answers a plain
 *    "Internal Server Error"); a real backend 500 carries JSON and is not retried.
 * A 503 is retried even when its body is our API's JSON: on purpose, since a 503 means
 * "temporarily unavailable" (e.g. a cold or restarting instance) and a GET is safe to repeat.
 */
export function isRetryable(attempt: Attempt, method: string): boolean {
  if (method.toUpperCase() !== "GET") return false;
  if ("error" in attempt) return isNetworkError(attempt.error);
  if (RETRYABLE_STATUS.includes(attempt.status)) return true;
  return attempt.status === 500 && attempt.bodyIsApiError === false;
}

/** True when the response body looks like one of our API's JSON errors. */
async function hasApiErrorBody(res: Response): Promise<boolean> {
  try {
    const data: unknown = await res.clone().json();
    return (
      typeof data === "object" &&
      data !== null &&
      ("message" in data || "detail" in data || "code" in data || "error" in data)
    );
  } catch {
    return false; // plain text / HTML: not our API
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, token } = options;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  for (let attempt = 0; ; attempt += 1) {
    const canRetry = attempt === 0;
    try {
      res = await fetch(`${BASE}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (error) {
      if (canRetry && isRetryable({ error }, method)) {
        await sleep(RETRY_DELAY_MS);
        continue;
      }
      throw new ApiError(0, "No se pudo conectar con el servidor. Revisa tu conexión.");
    }
    // Only GETs get here: the check also avoids cloning a response for writes.
    if (!res.ok && canRetry && method === "GET") {
      const bodyIsApiError = res.status === 500 ? await hasApiErrorBody(res) : undefined;
      if (isRetryable({ status: res.status, bodyIsApiError }, method)) {
        res.body?.cancel().catch(() => undefined); // free the discarded response before waiting
        await sleep(RETRY_DELAY_MS);
        continue;
      }
    }
    break;
  }

  if (!res.ok) {
    throw new ApiError(res.status, await extractErrorMessage(res));
  }
  return (await res.json()) as T;
}

async function extractErrorMessage(res: Response): Promise<string> {
  try {
    const data: unknown = await res.json();
    if (data && typeof data === "object" && "message" in data) {
      const message = (data as { message?: unknown }).message;
      if (typeof message === "string") return message;
    }
    if (data && typeof data === "object" && "detail" in data) {
      const detail = (data as { detail?: unknown }).detail;
      if (typeof detail === "string") return detail;
    }
  } catch {
    /* fall through to a generic message */
  }
  if (res.status === 401) return "Credenciales inválidas o sesión expirada.";
  return "Ocurrió un error. Inténtalo de nuevo.";
}

export const api = {
  signup: (payload: SignupPayload): Promise<SessionResponse> =>
    request("/auth/signup", { method: "POST", body: payload }),

  login: (payload: LoginPayload): Promise<SessionResponse> =>
    request("/auth/login", { method: "POST", body: payload }),

  refresh: (refreshToken: string): Promise<SessionResponse> =>
    request("/auth/refresh", {
      method: "POST",
      body: { refresh_token: refreshToken },
    }),

  chat: (payload: ChatRequest, token: string | null): Promise<ChatResponse> =>
    request("/chat", { method: "POST", body: payload, token }),

  spendingSummary: (
    period: string,
    token: string | null,
  ): Promise<SpendingSummary> =>
    request(`/analysis/summary?period=${encodeURIComponent(period)}`, { token }),

  transactions: (
    period: string,
    token: string | null,
    /** 'transaction_date' (default, what was bought) or 'budget_date' (what
     *  impacts that period's budget — a credit charge paid this month even if
     *  bought another one, and excludes one bought this month but paid next). */
    by?: "transaction_date" | "budget_date",
  ): Promise<TransactionList> =>
    request(
      `/transactions?period=${encodeURIComponent(period)}` +
        (by ? `&by=${by}` : ""),
      { token },
    ),

  budgetStatus: (token: string | null): Promise<BudgetStatusList> =>
    request("/budgets/status", { token }),

  goals: (period: string | undefined, token: string | null): Promise<GoalList> =>
    request(
      period ? `/goals?period=${encodeURIComponent(period)}` : "/goals",
      { token },
    ),

  cardsStatus: (
    period: string,
    token: string | null,
  ): Promise<CreditCardStatusList> =>
    request(`/cards/status?period=${encodeURIComponent(period)}`, { token }),

  cardPayments: (
    period: string,
    token: string | null,
  ): Promise<CardPaymentsList> =>
    request(`/cards/payments?period=${encodeURIComponent(period)}`, { token }),

  goalContributions: (
    period: string,
    token: string | null,
  ): Promise<GoalContributionsList> =>
    request(`/goals/contributions?period=${encodeURIComponent(period)}`, { token }),

  goalPlanStatus: (
    period: string,
    token: string | null,
  ): Promise<GoalPlanStatusList> =>
    request(`/goals/plan-status?period=${encodeURIComponent(period)}`, { token }),

  /** Month-by-month plan vs contributed; `to` ("YYYY-MM") defaults to the current month. */
  goalMonthly: (
    months: number,
    to: string | undefined,
    token: string | null,
  ): Promise<GoalMonthlyHistory> =>
    request(
      `/goals/monthly?months=${months}${to ? `&to=${encodeURIComponent(to)}` : ""}`,
      { token },
    ),

  excedente: (
    period: string,
    token: string | null,
  ): Promise<AccumulatedSurplus> =>
    request(`/analysis/excedente?period=${encodeURIComponent(period)}`, { token }),

  createCard: (payload: CreditCardCreatePayload, token: string | null): Promise<unknown> =>
    request("/cards", { method: "POST", body: payload, token }),

  profile: (token: string | null): Promise<UserProfile> =>
    request("/users/me/profile", { token }),

  completeOnboarding: (
    payload: OnboardingPayload,
    token: string | null,
  ): Promise<UserProfile> =>
    request("/users/me/onboarding", { method: "POST", body: payload, token }),

  createBudget: (payload: BudgetCreatePayload, token: string | null): Promise<unknown> =>
    request("/budgets", { method: "POST", body: payload, token }),

  recurring: (token: string | null): Promise<RecurringList> =>
    request("/recurring", { token }),

  createRecurring: (
    payload: RecurringCreatePayload,
    token: string | null,
  ): Promise<unknown> =>
    request("/recurring", { method: "POST", body: payload, token }),
};
