/**
 * Arranque en frío del backend (Cloud Run).
 *
 * Cuando el servicio escala desde cero, el backend abre el puerto antes de
 * terminar de conectar con PostgreSQL y, mientras tanto, responde a todo
 * `/api` con `503 { status: "starting" }`. La primera petición del usuario
 * (normalmente el inicio de sesión) cae justo en esa ventana.
 *
 * Este módulo:
 *  - despierta el backend en cuanto se abre la pantalla de acceso;
 *  - reconoce la respuesta "API iniciando";
 *  - espera, consultando `/api/health/live`, a que el backend quede listo.
 */

const BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000'
).replace(/\/$/, '')

const HEALTH_LIVE_URL = `${BASE_URL}/api/health/live`

/** Tiempo máximo que se espera a que el backend termine de arrancar. */
export const API_BOOT_MAX_WAIT_MS = 60_000
const API_BOOT_POLL_INTERVAL_MS = 1_500

export type ApiBootStatus = 'ready' | 'starting' | 'failed' | 'unknown'

export type WaitForApiReadyOptions = {
  /** Momento (epoch ms) a partir del cual se deja de esperar. */
  deadline?: number
  intervalMs?: number
  signal?: AbortSignal
}

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms))

/** Estado de arranque del backend; `unknown` ante error de red o respuesta rara. */
export async function fetchApiBootStatus(
  signal?: AbortSignal,
): Promise<ApiBootStatus> {
  try {
    const res = await fetch(HEALTH_LIVE_URL, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    })
    if (!res.ok) return 'unknown'
    const body = (await res.json()) as { ok?: unknown; status?: unknown }
    if (body.ok === true || body.status === 'ready') return 'ready'
    if (body.status === 'starting' || body.status === 'failed') {
      return body.status
    }
    return 'unknown'
  } catch {
    return 'unknown'
  }
}

/**
 * Consulta el estado hasta que el backend esté listo, falle o venza el plazo.
 * Devuelve el último estado visto.
 */
export async function waitForApiReady(
  options: WaitForApiReadyOptions = {},
): Promise<ApiBootStatus> {
  const deadline = options.deadline ?? Date.now() + API_BOOT_MAX_WAIT_MS
  const intervalMs = options.intervalMs ?? API_BOOT_POLL_INTERVAL_MS

  let status: ApiBootStatus = 'unknown'
  for (;;) {
    if (options.signal?.aborted) return status
    status = await fetchApiBootStatus(options.signal)
    if (status === 'ready' || status === 'failed') return status
    if (Date.now() + intervalMs >= deadline) return status
    await sleep(intervalMs)
  }
}

/** ¿Es la respuesta 503 que da el backend mientras termina de arrancar? */
export function isApiStartingResponse(status: number, body: unknown): boolean {
  return (
    status === 503 &&
    typeof body === 'object' &&
    body !== null &&
    (body as { status?: unknown }).status === 'starting'
  )
}

let warmUpStarted = false

/**
 * Despierta el backend sin esperar respuesta. Se llama al abrir la pantalla
 * de acceso para que el arranque avance mientras el usuario elige su cuenta.
 */
export function warmUpApi(): void {
  if (warmUpStarted) return
  warmUpStarted = true
  void fetchApiBootStatus()
}
