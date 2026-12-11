import { getAccessToken } from '../../../auth/authStorage'
import type {
  GeneralAreaSummary,
  OrgChartSearchHit,
  OrgChartNodeVacancyListResponse,
  OrgChartVacancy,
  OrgChartVacancyListResponse,
  OrgNode,
  OrgPersonDetail,
  OrgPersonLocationsResponse,
  OrgSummaryResponse,
  PersonCvResponse,
  PersonVideoResponse,
  WorkforceEventListResponse,
} from '../types'
import type {
  CreateOrgChartSnapshotPayload,
  OrgChartRequestOptions,
  OrgChartVersion,
} from '../types/orgChartVersion'
import { buildVersionQuery } from '../utils/orgChartVersionQuery'
import { buildNodeVacanciesPath } from '../utils/orgChartNodeVacancies'
import type {
  DirectoryExportAccess,
  DirectoryExportFormat,
} from '../utils/directoryExportAccess'
import { assertSafePersonVideoStreamPath } from '../utils/personVideoStreamUrl'
import type {
  OrgSkillCatalogParams,
  OrgSkillCatalogResponse,
  OrgSkillTreeSearchParams,
  OrgSkillTreeSearchResponse,
} from '../types/orgSkillTree'
import {
  buildSkillCatalogPath,
  buildSkillTreeSearchPath,
} from '../utils/orgSkillFilter'

/**
 * Origen del API. En desarrollo suele ser el Nest en :3000.
 * En despliegue, definir `VITE_API_BASE_URL` (sin slash final).
 */
const BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:3000'
).replace(/\/$/, '')

function withVersionQuery(path: string, options?: OrgChartRequestOptions): string {
  return buildVersionQuery(path, options)
}

/**
 * Error HTTP del API del organigrama. Conserva el mensaje de siempre y añade
 * el estado para distinguir, p. ej., falta de permisos (403) de un fallo de red.
 */
export class OrgChartHttpError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'OrgChartHttpError'
    this.status = status
  }
}

async function getJson<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAccessToken()
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init?.headers,
    },
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new OrgChartHttpError(
      res.status,
      `HTTP ${res.status} en ${path}${detail ? `: ${detail.slice(0, 200)}` : ''}`,
    )
  }
  return res.json() as Promise<T>
}

export async function fetchOrgChartVersions(): Promise<OrgChartVersion[]> {
  return getJson<OrgChartVersion[]>('/api/org-chart/versions')
}

export async function createOrgChartSnapshot(
  payload: CreateOrgChartSnapshotPayload,
): Promise<OrgChartVersion> {
  return getJson<OrgChartVersion>('/api/org-chart/versions/snapshot', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

/**
 * @deprecated Carga el árbol completo del organigrama (raíz + `children` recursivos)
 * y no debe usarse en la UI principal.
 * Reemplazo: {@link fetchOrgChartRoot} para la carga inicial y
 * {@link fetchOrgChartChildren} para expansión lazy por niveles.
 */
export async function fetchOrgChart(
  options?: OrgChartRequestOptions,
): Promise<OrgNode> {
  return getJson<OrgNode>(withVersionQuery('/api/org-chart', options))
}

/** Raíz del organigrama con solo hijos directos (`GET /api/org-chart/root`). */
export async function fetchOrgChartRoot(
  options?: OrgChartRequestOptions,
): Promise<OrgNode> {
  return getJson<OrgNode>(withVersionQuery('/api/org-chart/root', options))
}

/**
 * @deprecated Carga el subárbol completo con la persona como raíz
 * (`GET /api/org-chart/team/:id`, recursión sin límite).
 * Reemplazo: {@link fetchOrgChartNode} para el nodo raíz del lienzo y
 * {@link fetchOrgChartChildren} para expansión lazy por niveles.
 */
export async function fetchOrgChartSubtree(
  rootPersonId: string,
  options?: OrgChartRequestOptions,
): Promise<OrgNode> {
  const safeId = encodeURIComponent(rootPersonId)
  return getJson<OrgNode>(
    withVersionQuery(`/api/org-chart/team/${safeId}`, options),
  )
}

/** Persona como raíz del mapa + hijos directos (`GET /api/org-chart/node/:id`). */
export async function fetchOrgChartNode(
  personId: string,
  options?: OrgChartRequestOptions,
): Promise<OrgNode> {
  const safeId = encodeURIComponent(personId)
  return getJson<OrgNode>(
    withVersionQuery(`/api/org-chart/node/${safeId}`, options),
  )
}

/** Búsqueda de personas con ruta jerárquica. */
export async function fetchOrgChartSearch(
  q: string,
  options?: OrgChartRequestOptions,
): Promise<OrgChartSearchHit[]> {
  const query = new URLSearchParams({ q: q.trim() })
  return getJson<OrgChartSearchHit[]>(
    withVersionQuery(`/api/org-chart/search?${query.toString()}`, options),
  )
}

/**
 * Posiciones de una persona en el árbol visual de la versión (ruta desde la
 * raíz). Solo identidad del nodo y nombre.
 */
export async function fetchOrgPersonLocations(
  personId: string,
  options?: OrgChartRequestOptions,
  signal?: AbortSignal,
): Promise<OrgPersonLocationsResponse> {
  const safeId = encodeURIComponent(personId)
  return getJson<OrgPersonLocationsResponse>(
    withVersionQuery(`/api/org-chart/person/${safeId}/locations`, options),
    signal ? { signal } : undefined,
  )
}

/**
 * Skills en el árbol: coincidencias AND, marcas mínimas por nodo, conteos por
 * rama y coordinación y una página de la lista (fase 2 del buscador de skills).
 */
export async function fetchOrgSkillTreeSearch(
  params: OrgSkillTreeSearchParams,
  options?: OrgChartRequestOptions,
  signal?: AbortSignal,
): Promise<OrgSkillTreeSearchResponse> {
  return getJson<OrgSkillTreeSearchResponse>(
    withVersionQuery(buildSkillTreeSearchPath(params), options),
    signal ? { signal } : undefined,
  )
}

/** Autocompletado de skills de todas las especialidades autorizadas. */
export async function fetchOrgSkillCatalog(
  params: OrgSkillCatalogParams,
  options?: OrgChartRequestOptions,
  signal?: AbortSignal,
): Promise<OrgSkillCatalogResponse> {
  return getJson<OrgSkillCatalogResponse>(
    withVersionQuery(buildSkillCatalogPath(params), options),
    signal ? { signal } : undefined,
  )
}

/** Detalle ampliado de una persona. */
export async function fetchOrgPersonDetail(
  id: string,
  options?: OrgChartRequestOptions,
): Promise<OrgPersonDetail> {
  const safeId = encodeURIComponent(id)
  return getJson<OrgPersonDetail>(
    withVersionQuery(`/api/org-chart/person/${safeId}`, options),
  )
}

/**
 * Estado de la hoja de vida (CV) de una persona.
 * Llama a GET /api/org-chart/person/:personId/cv reutilizando getJson, que
 * adjunta automáticamente el JWT. NO consulta Google Drive desde el frontend.
 */
export async function getPersonCv(personId: number): Promise<PersonCvResponse> {
  const safeId = encodeURIComponent(String(personId))
  return getJson<PersonCvResponse>(`/api/org-chart/person/${safeId}/cv`)
}

/**
 * Historial de novedades de una persona (schema `workforce_events`, solo lectura).
 * GET /api/org-chart/person/:personId/workforce-events
 */
export async function getPersonWorkforceEvents(
  personId: string,
  options?: OrgChartRequestOptions,
): Promise<WorkforceEventListResponse> {
  const safeId = encodeURIComponent(personId)
  return getJson<WorkforceEventListResponse>(
    withVersionQuery(
      `/api/org-chart/person/${safeId}/workforce-events`,
      options,
    ),
  )
}

/**
 * Disponibilidad + ticket + streamUrl de video de presentación.
 * GET /api/org-chart/person/:personId/video (JWT de sesión).
 * El stream en sí usa solo el ticket embebido en streamUrl (sin Bearer).
 */
export async function getPersonVideo(
  personId: string,
): Promise<PersonVideoResponse> {
  const safeId = encodeURIComponent(personId)
  const data = await getJson<PersonVideoResponse>(
    `/api/org-chart/person/${safeId}/video`,
  )
  return parsePersonVideoResponse(data)
}

/** Parseo estricto del contrato de video (exportado para tests). */
export function parsePersonVideoResponse(data: unknown): PersonVideoResponse {
  if (!data || typeof data !== 'object') {
    throw new Error('Respuesta de video inválida')
  }
  const row = data as Record<string, unknown>
  if (row.hasVideo === false) {
    return { hasVideo: false }
  }
  if (row.hasVideo !== true) {
    throw new Error('Respuesta de video inválida')
  }
  if (
    typeof row.fileName !== 'string' ||
    typeof row.mimeType !== 'string' ||
    typeof row.streamTicket !== 'string' ||
    typeof row.streamTicketExpiresAt !== 'string' ||
    typeof row.streamUrl !== 'string'
  ) {
    throw new Error('Metadatos de video incompletos')
  }
  // Validación de seguridad del path (sin loguear ticket).
  assertSafePersonVideoStreamPath(row.streamUrl)
  return {
    hasVideo: true,
    fileName: row.fileName,
    mimeType: row.mimeType,
    sizeBytes:
      row.sizeBytes == null
        ? null
        : typeof row.sizeBytes === 'number' && Number.isFinite(row.sizeBytes)
          ? row.sizeBytes
          : null,
    lastSync: typeof row.lastSync === 'string' ? row.lastSync : null,
    streamTicket: row.streamTicket,
    streamTicketExpiresAt: row.streamTicketExpiresAt,
    streamUrl: row.streamUrl,
  }
}

/** Base URL del API (sin slash final). Exportada para resolver streamUrl del video. */
export function getOrgChartApiBaseUrl(): string {
  return BASE_URL
}

/** Comprueba que el backend responde; útil para indicadores en cabecera. */
export async function fetchHealth(): Promise<{ ok: boolean }> {
  return getJson<{ ok: boolean }>('/api/health')
}

export async function fetchOrgChartChildren(
  personId: string,
  options?: OrgChartRequestOptions,
): Promise<OrgNode[]> {
  const safeId = encodeURIComponent(personId)
  return getJson<OrgNode[]>(
    withVersionQuery(`/api/org-chart/children/${safeId}`, options),
  )
}

/** Resumen por áreas generales del organigrama principal. */
export async function fetchGeneralAreasSummary(
  options?: OrgChartRequestOptions,
): Promise<GeneralAreaSummary[]> {
  return getJson<GeneralAreaSummary[]>(
    withVersionQuery('/api/org-chart/summary/general-areas', options),
  )
}

/**
 * Vacantes reales del schema `vacancies` (solo `operation_status = requisition_sent`).
 * Consulta complementaria: no forma parte del árbol ni de las relaciones visuales.
 */
export async function fetchOrgChartVacancies(): Promise<OrgChartVacancy[]> {
  const res = await getJson<OrgChartVacancyListResponse>(
    '/api/org-chart/vacancies',
  )
  return res.items ?? []
}

/**
 * Requisiciones de Orbit (`requisition_sent`) con el alcance del nodo:
 * raíz → todas; cabeza de coordinación → las de su área; otro nodo → ninguna
 * (`scope.kind = 'none'`). El backend responde 400/404 ante un nodo inválido:
 * nunca se sustituye por la lista global.
 */
export async function fetchOrgChartNodeVacancies(
  personId: string,
  options?: OrgChartRequestOptions,
): Promise<OrgChartNodeVacancyListResponse> {
  return getJson<OrgChartNodeVacancyListResponse>(
    buildNodeVacanciesPath(personId, options),
  )
}

/**
 * Huella de los datos del mapa (personas, relaciones, Planta de Orbit,
 * versiones, vacantes). Si cambia, hay que recargar el organigrama.
 * `token: 'unavailable'` cuando el backend no pudo calcularla.
 */
export async function fetchOrgChartChangeToken(): Promise<{ token: string }> {
  return getJson<{ token: string }>('/api/org-chart/change-token')
}

/**
 * El backend rechazó la descarga por falta del permiso del formato
 * (ORG_DIRECTORY_EXPORT_HTML / _XLS / _PDF), p. ej. porque fue
 * revocado mientras el JWT seguía vigente.
 */
export class DirectoryExportForbiddenError extends Error {
  readonly format: DirectoryExportFormat

  constructor(format: DirectoryExportFormat) {
    super('Acceso denegado: no tienes permiso para descargar este informe.')
    this.name = 'DirectoryExportForbiddenError'
    this.format = format
  }
}

/**
 * Informes descargables. Cada uno se autoriza con el permiso de su formato:
 * el PDF «Docentes por líder» usa el mismo ORG_DIRECTORY_EXPORT_PDF.
 */
export type OrgChartExportReport = DirectoryExportFormat | 'pdfDocentes'

const REPORT_FORMAT: Record<OrgChartExportReport, DirectoryExportFormat> = {
  html: 'html',
  xls: 'xls',
  pdf: 'pdf',
  pdfDocentes: 'pdf',
}

const DIRECTORY_EXPORT_REQUEST: Record<
  OrgChartExportReport,
  { path: string; accept: string; fallbackFilename: string; label: string }
> = {
  html: {
    path: '/api/org-chart/export/html',
    accept: 'text/html',
    fallbackFilename: 'organigrama.html',
    label: 'el HTML',
  },
  xls: {
    path: '/api/org-chart/export/directory',
    accept: 'application/vnd.ms-excel',
    fallbackFilename: 'organigrama-activo.xls',
    label: 'el Excel',
  },
  pdf: {
    path: '/api/org-chart/export/pdf',
    accept: 'application/pdf',
    fallbackFilename: 'organigrama.pdf',
    label: 'el PDF',
  },
  pdfDocentes: {
    path: '/api/org-chart/export/pdf-docentes',
    accept: 'application/pdf',
    fallbackFilename: 'docentes-por-lider.pdf',
    label: 'el PDF de docentes',
  },
}

/**
 * Mensajes de los 503 del PDF según el código del backend (el detalle técnico
 * queda en la auditoría del servidor, nunca en la respuesta).
 */
const PDF_UNAVAILABLE_MESSAGE: Record<string, string> = {
  PDF_BUSY:
    'El generador de PDF está atendiendo otras solicitudes. Intenta de nuevo en un momento.',
  PDF_TIMEOUT:
    'El PDF tardó demasiado en generarse. Intenta de nuevo en un momento.',
}
const PDF_UNAVAILABLE_DEFAULT =
  'No se pudo generar el PDF en este momento. Intenta de nuevo más tarde.'

async function pdfUnavailableMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { code?: unknown }
    const code = typeof body.code === 'string' ? body.code : ''
    return PDF_UNAVAILABLE_MESSAGE[code] ?? PDF_UNAVAILABLE_DEFAULT
  } catch {
    return PDF_UNAVAILABLE_DEFAULT
  }
}

/**
 * Pide el archivo al backend (autorización y auditoría en el servidor).
 * 403 → DirectoryExportForbiddenError. Separado de la descarga en el
 * navegador para poder probarlo.
 */
export async function requestOrgChartExport(
  report: OrgChartExportReport,
): Promise<{ blob: Blob; filename: string; type: string }> {
  const { path, accept, fallbackFilename, label } =
    DIRECTORY_EXPORT_REQUEST[report]
  const format = REPORT_FORMAT[report]
  const token = getAccessToken()
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      Accept: accept,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  if (res.status === 403) {
    throw new DirectoryExportForbiddenError(format)
  }
  if (res.status === 401) {
    throw new Error('Tu sesión expiró. Inicia sesión de nuevo para descargar.')
  }
  if (format === 'pdf' && res.status === 503) {
    throw new Error(await pdfUnavailableMessage(res))
  }
  if (!res.ok) {
    throw new Error(`No se pudo descargar ${label} (HTTP ${res.status}).`)
  }

  const blob = await res.blob()
  const disposition = res.headers.get('content-disposition')
  const match = disposition?.match(/filename="?([^"]+)"?/i)
  return {
    blob,
    filename: match?.[1] ?? fallbackFilename,
    type: blob.type || accept,
  }
}

/** Formatos que la sesión puede descargar ahora (leído de la BD en el backend). */
export async function fetchDirectoryExportPermissions(): Promise<DirectoryExportAccess> {
  return getJson<DirectoryExportAccess>('/api/org-chart/export/permissions')
}

async function downloadOrgChartExport(
  report: OrgChartExportReport,
): Promise<void> {
  const { blob, filename, type } = await requestOrgChartExport(report)
  const file = new File([blob], filename, { type })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  // Chrome lee el archivo después del click; se revoca luego para no cortar la descarga.
  window.setTimeout(() => {
    link.remove()
    URL.revokeObjectURL(url)
  }, 60_000)
}

export function downloadOrgChartDirectoryExcel(): Promise<void> {
  return downloadOrgChartExport('xls')
}

export function downloadOrgChartHtml(): Promise<void> {
  return downloadOrgChartExport('html')
}

export function downloadOrgChartPdf(): Promise<void> {
  return downloadOrgChartExport('pdf')
}

/** PDF «Docentes por líder»: cada líder con sus docentes directos (sin fotos). */
export function downloadOrgChartTeachersPdf(): Promise<void> {
  return downloadOrgChartExport('pdfDocentes')
}

/** Resumen jerárquico de un nodo: general + desglose por hijos directos. */
export async function fetchOrgSummary(
  personId: string,
  options?: OrgChartRequestOptions,
): Promise<OrgSummaryResponse> {
  const safeId = encodeURIComponent(personId)
  return getJson<OrgSummaryResponse>(
    withVersionQuery(`/api/org-chart/summary/${safeId}`, options),
  )
}
