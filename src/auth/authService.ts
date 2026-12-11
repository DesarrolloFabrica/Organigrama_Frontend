import type { AuthUser, GoogleLoginResult } from './types'
import {
  API_BOOT_MAX_WAIT_MS,
  isApiStartingResponse,
  waitForApiReady,
} from './apiWarmup'

const BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000'
).replace(/\/$/, '')

export function getGoogleClientId(): string {
  return (
    import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ||
    '550902908078-fvabjtle954fqr6alhofdv7fvvr4bcbv.apps.googleusercontent.com'
  )
}

export type LoginOptions = {
  /** Se avisa cuando el backend está arrancando y el login queda en espera. */
  onApiStarting?: () => void
  /** Solo para pruebas: plazo e intervalo de la espera del arranque. */
  bootWait?: { maxWaitMs?: number; intervalMs?: number }
}

const API_BOOT_FAILED_MESSAGE =
  'El servicio no pudo iniciar. Intenta de nuevo en unos minutos.'
const API_BOOT_SLOW_MESSAGE =
  'El servicio está tardando en iniciar. Intenta de nuevo en unos segundos.'

function errorMessageFromBody(bodyText: string, parsed: unknown): string {
  const fallback = 'No se pudo iniciar sesión'
  if (parsed && typeof parsed === 'object') {
    const raw = (parsed as { message?: string | string[] }).message
    return Array.isArray(raw) ? raw.join('. ') : raw || fallback
  }
  return bodyText ? bodyText.slice(0, 240) : fallback
}

function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/**
 * POST de inicio de sesión. Si el backend responde "API iniciando" (arranque
 * en frío de Cloud Run), espera a que quede listo y reintenta, en lugar de
 * mostrar el error y obligar al usuario a intentarlo de nuevo.
 */
async function postLogin(
  path: string,
  payload: unknown,
  options: LoginOptions = {},
): Promise<GoogleLoginResult> {
  const deadline =
    Date.now() + (options.bootWait?.maxWaitMs ?? API_BOOT_MAX_WAIT_MS)

  for (;;) {
    const res = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })

    const bodyText = await res.text().catch(() => '')
    if (res.ok) {
      return JSON.parse(bodyText) as GoogleLoginResult
    }

    const parsed = tryParseJson(bodyText)
    if (!isApiStartingResponse(res.status, parsed)) {
      throw new Error(errorMessageFromBody(bodyText, parsed))
    }

    if (Date.now() >= deadline) {
      throw new Error(API_BOOT_SLOW_MESSAGE)
    }
    options.onApiStarting?.()
    const status = await waitForApiReady({
      deadline,
      intervalMs: options.bootWait?.intervalMs,
    })
    if (status === 'failed') {
      throw new Error(API_BOOT_FAILED_MESSAGE)
    }
    if (status !== 'ready') {
      throw new Error(API_BOOT_SLOW_MESSAGE)
    }
    // Listo: se repite el POST con la misma credencial (vigente ~1 h).
  }
}

export async function loginWithGoogleIdToken(
  idToken: string,
  options?: LoginOptions,
): Promise<GoogleLoginResult> {
  return postLogin('/api/auth/google', { idToken }, options)
}

/**
 * ¿El backend conectado acepta el login dev? Solo se consulta en builds de
 * desarrollo. Cualquier error (404 en producción, red, respuesta inesperada)
 * cuenta como "no disponible": el formulario no se muestra.
 */
export async function fetchDevLoginAvailable(): Promise<boolean> {
  try {
    const res = await fetch(`${BASE_URL}/api/auth/dev-login/status`, {
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) return false
    const body = (await res.json()) as { enabled?: unknown }
    return body.enabled === true
  } catch {
    return false
  }
}

export async function loginWithDevEmail(
  email: string,
  options?: LoginOptions,
): Promise<GoogleLoginResult> {
  return postLogin('/api/auth/dev-login', { email }, options)
}

export async function fetchCurrentUser(
  accessToken: string,
): Promise<AuthUser> {
  const res = await fetch(`${BASE_URL}/api/auth/me`, {
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
    },
  })

  if (!res.ok) {
    throw new Error('Sesión inválida')
  }

  return res.json() as Promise<AuthUser>
}
