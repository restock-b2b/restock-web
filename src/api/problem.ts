/**
 * An error response from the API (RFC 7807 problem details). `code` is stable and safe to branch
 * on, for example `order.insufficient_stock`; `title` is a human-readable English sentence.
 */
export interface ProblemDetails {
  type?: string
  title?: string
  status?: number
  detail?: string
  /** Stable error code, such as `auth.invalid_credentials` or `validation_failed`. */
  code?: string
  /** For `validation_failed`: the problems per field, keyed by the camelCase field name. */
  errors?: Record<string, string[]>
  /** Identifies the request in the API log; worth showing on unexpected errors. */
  traceId?: string
}

/** Thrown by {@link unwrap} for any non-success response. */
export class ApiError extends Error {
  readonly status: number
  readonly problem: ProblemDetails

  constructor(status: number, problem: ProblemDetails) {
    super(problem.title ?? `Request failed with status ${status}`)
    this.name = 'ApiError'
    this.status = status
    this.problem = problem
  }

  /** The stable error code, if the API sent one. */
  get code(): string | undefined {
    return this.problem.code
  }
}

/**
 * Returns the data of an API call, or throws {@link ApiError}. Lets TanStack Query treat a failed
 * call as a failed query instead of checking `error` at every call site.
 *
 * ```ts
 * const orders = unwrap(await api.GET('/api/v1/orders', { params: { query: { page: 1 } } }))
 * ```
 */
export function unwrap<T>(result: { data?: T; error?: unknown; response: Response }): T {
  if (result.response.ok) {
    return result.data as T
  }
  const problem = isProblem(result.error) ? result.error : {}
  throw new ApiError(result.response.status, problem)
}

function isProblem(value: unknown): value is ProblemDetails {
  return typeof value === 'object' && value !== null
}
