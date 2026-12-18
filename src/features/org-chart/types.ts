/**
 * Tipos alineados con el backend (`Organigrama_Backend/src/org-chart/types/org-node.type.ts`
 * y las respuestas de los controladores). Sirven como contrato único en el cliente.
 */

/** Elemento de GET /api/org-chart/summary/general-areas */
export interface GeneralAreaSummary {
  id: string
  name: string
  roleName?: string | null
  totalPeople: number
  vacancies: number
}

export type OrgNodeRole = {
  id: string
  name: string
  description: string | null
}

export type OrgNodeHierarchy = {
  id: string
  name: string
  description: string | null
}

export type OrgNodeArea = {
  id: string
  name: string
  description: string | null
}

export type OrgNodeSchool = {
  id: string
  name: string
  description: string | null
}

export type OrgNodeProgram = {
  id: string
  name: string
  description: string | null
  school_id: string | null
}

export type OrgNodeCity = {
  id: string
  name: string
}

export type OrgNodeCampus = {
  id: number
  name: string
}

export type OrgNodeContractType = {
  id: string
  name: string
  description: string | null
}

export type OrgNodeRegion = {
  id: number
  name: string
}

export type OrgNodeLocation = {
  region: OrgNodeRegion | null
  city: OrgNodeCity | null
  campus: OrgNodeCampus | null
}

export type OrgNodeKind = "person" | "vacancy"

/**
 * Estado de asignación de una posición (proviene de un override por relación).
 * `MATERNITY_LEAVE` = licencia de maternidad (píldora rosa en el nodo).
 */
export type OrgAssignmentStatus =
  | "TEMPORAL"
  | "PERMANENT"
  | "MATERNITY_LEAVE"

/** Novedad vigente de `workforce_events` (schema Orbit, solo lectura). */
export type OrgNodeWorkforceEvent = {
  id: string
  eventTypeName: string
  status: string
  startDate: string | null
  endDate: string | null
}

export type WorkforceEventStatus =
  | "NOT_TAKEN"
  | "PENDING"
  | "APPROVED"
  | "TAKEN"
  | "REJECTED"
  | "CANCELLED"

/** Ítem de GET /api/org-chart/person/:id/workforce-events */
export type WorkforceEventItem = {
  id: string
  eventTypeId: string
  eventTypeName: string
  observation: string | null
  status: string
  startDate: string | null
  endDate: string | null
  startTime: string | null
  endTime: string | null
  createdAt: string
  updatedAt: string
  createdByPerson: { id: string; name: string | null } | null
  isCurrent: boolean
}

export type WorkforceEventListResponse = {
  items: WorkforceEventItem[]
}

/**
 * Nodo del árbol devuelto por GET /api/org-chart.
 * `children` contiene los reportes directos; vacío en hojas.
 */
export type OrgNode = {
  id: string
  document: string
  name: string
  /**
   * `person`: colaborador real; `vacancy`: placeholder en core.person.
   * La vacante hereda el NIVEL del puesto (2–5); no es un NIVEL 6.
   */
  nodeKind?: OrgNodeKind
  role_id: string | null
  role: OrgNodeRole | null
  /**
   * Identidad visual de la posición: `org_visual_relation.id` (arista padre→persona).
   * `null`/ausente para el nodo raíz y para nodos resueltos por fallback de rol.
   * Permite diferenciar posiciones distintas de la misma persona (multi-padre).
   */
  relation_id?: string | null
  /** Persona padre de ESTA posición (de la relación). `null` si no hay arista. */
  parent_person_id?: string | null
  /**
   * Estado de asignación visible para ESTA posición (override por relación).
   * `null`/ausente cuando la posición no tiene override.
   */
  assignment_status?: OrgAssignmentStatus | null
  /** Etiqueta visible de la asignación (override por relación). */
  assignment_label?: string | null
  /**
   * Novedad vigente hoy (licencia, incapacidad, permiso, etc.).
   * Ausente/`null` si la persona no tiene eventos activos.
   */
  current_workforce_event?: OrgNodeWorkforceEvent | null
  /** Cantidad de novedades vigentes (el badge muestra +N si es > 1). */
  current_workforce_event_count?: number
  /**
   * Unidades en las que la persona es segunda al mando de su responsable
   * (Planta Activa de Orbit). Vacío/ausente si no lo es o si la versión
   * mostrada no es la vigente.
   */
  second_in_command_scopes?: string[]
  hierarchy_id: string | null
  area_id: string | null
  school_id: string | null
  program_id: string | null
  email: string | null
  edu_email: string | null
  phone: string | null
  /**
   * Número de reportes directos en BD (puede ser > 0 aunque `children` esté vacío
   * por corte de profundidad o datos parciales).
   */
  direct_reports_count?: number
  children: OrgNode[]
  hierarchy: OrgNodeHierarchy | null
  area: OrgNodeArea | null
  school: OrgNodeSchool | null
  program: OrgNodeProgram | null
  city: OrgNodeCity | null
  campus: OrgNodeCampus | null
  contract_type: OrgNodeContractType | null
  region_id: number | null
  location: OrgNodeLocation | null
  /** URL provisional de foto; null si no hay imagen disponible. */
  photoUrl?: string | null
  /**
   * Indica que existen reportes bajo este nodo pero fueron omitidos por un límite
   * de profundidad de vista (exploración en `/org-chart/team/:id`).
   */
  deferred_team?: boolean
}

/** Un eslabón de la ruta jerárquica (search / detalle de persona). */
export type OrgHierarchyPathSegment = {
  id: string
  name: string
  role_id: string | null
  role: OrgNodeRole | null
  hierarchy_id: string | null
  hierarchy: OrgNodeHierarchy | null
}

/**
 * Ubicaciones de una persona en el árbol visual
 * (`GET /api/org-chart/person/:id/locations`). Solo identidad del nodo y
 * nombre: lo mismo que el árbol ya muestra a cualquier sesión.
 */
export type OrgPersonLocationStatus = 'LOCATED' | 'NOT_IN_TREE' | 'NOT_FOUND'

export type OrgPersonLocationPathStep = {
  personId: string
  /** `OrgNode.relation_id` de ese nodo en el lienzo (null: raíz o hijo por posición). */
  relationId: string | null
  name: string
}

export type OrgPersonLocation = {
  /** Clave del nodo en el lienzo (`orgMapNodeKey`). */
  nodeKey: string
  relationId: string | null
  parentPersonId: string | null
  /** Saltos desde la raíz (raíz = 0). */
  depth: number
  /** Raíz → persona, ambas incluidas. */
  path: OrgPersonLocationPathStep[]
  coordination: {
    kind: 'direction' | 'coordination'
    areaName: string
    headPersonId: string
  } | null
}

export type OrgPersonLocationsResponse = {
  personId: string
  status: OrgPersonLocationStatus
  rootPersonId: string
  locations: OrgPersonLocation[]
  truncated: boolean
}

/** Elemento de GET /api/org-chart/search?q= */
export type OrgChartSearchHit = {
  id: string
  document: string
  name: string
  nodeKind?: OrgNodeKind
  role_id: string | null
  role: OrgNodeRole | null
  hierarchy_id: string | null
  hierarchy: OrgNodeHierarchy | null
  area_id: string | null
  school_id: string | null
  program_id: string | null
  email: string | null
  edu_email: string | null
  phone: string | null
  path: OrgHierarchyPathSegment[]
}

/** Bloque extendido cuando `canViewFullProfile === true`. */
export type OrgPersonFullProfile = {
  document: string
  type_document: string | null
  full_name: string
  role_id: string | null
  role: OrgNodeRole | null
  hierarchy_id: string | null
  hierarchy: OrgNodeHierarchy | null
  area_id: string | null
  area: OrgNodeArea | null
  school_id: string | null
  school: OrgNodeSchool | null
  program_id: string | null
  program: OrgNodeProgram | null
  contract_type_id: string | null
  contract_type: OrgNodeContractType | null
  email: string | null
  edu_email: string | null
  phone: string | null
  address: string | null
  emergency_contact?: {
    name: string | null
    phone: string | null
    relationship: string | null
  }
  gender: string | null
  marital_status: string | null
  born_date: string | null
  born_city: string | null
  location: OrgNodeLocation
  hierarchy_path: OrgHierarchyPathSegment[]
  direct_reports_count: number
  direct_reports: Array<{
    id: string
    full_name: string
    role_id: string | null
    hierarchy_id: string | null
  }>
}

/**
 * Respuesta de GET /api/org-chart/person/:id con visibilidad jerárquica.
 */
export type OrgPersonDetail = {
  id: string
  name: string
  institutionalEmail: string | null
  canViewFullProfile: boolean
  photoUrl?: string | null
  nodeKind?: OrgNodeKind
  /**
   * Teléfono que el backend autorizó para este viewer.
   *
   * Con ficha completa coincide con `profile.phone`. Con ficha redactada es
   * `null`, salvo que el viewer tenga ORG_CONTACT_READ_ALL. La UI solo comprueba
   * si viene informado: la decisión de permisos es exclusivamente del backend.
   */
  phone?: string | null
  profile: OrgPersonFullProfile | null
}

export function orgPersonDisplayName(detail: OrgPersonDetail): string {
  return detail.profile?.full_name?.trim() || detail.name?.trim() || '—'
}

export function orgPersonHasFullProfile(
  detail: OrgPersonDetail,
): detail is OrgPersonDetail & { profile: OrgPersonFullProfile } {
  return detail.canViewFullProfile === true && detail.profile != null
}

/**
 * Texto de cargo para UI. Si la posición tiene `assignment_label`, se muestra
 * como distinción del cargo base (`CARGO / distinción`) para poder separar
 * dos equipos de la misma persona. Si la etiqueta ya incluye el cargo, no se
 * duplica.
 */
export function formatRoleLabel(node: OrgNode): string {
  const roleName = node.role?.name?.trim() ?? ''
  const assignmentLabel = node.assignment_label?.trim() ?? ''
  if (!assignmentLabel) {
    return roleName || 'Sin cargo asignado'
  }
  if (!roleName) return assignmentLabel
  const roleNorm = roleName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase()
  const labelNorm = assignmentLabel
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
  if (labelNorm.includes(roleNorm)) return assignmentLabel
  return `${roleName} / ${assignmentLabel}`
}

/** True si la posición es una asignación temporal (encargo). */
export function isTemporalAssignment(
  node: Pick<OrgNode, 'assignment_status'> | undefined,
): boolean {
  return node?.assignment_status === 'TEMPORAL'
}

/** True si la posición está en licencia de maternidad. */
export function isMaternityLeaveAssignment(
  node: Pick<OrgNode, 'assignment_status'> | undefined,
): boolean {
  return node?.assignment_status === 'MATERNITY_LEAVE'
}

/** Texto de la píldora de asignación temporal. */
export function temporalBadgeLabel(): string {
  return 'TEMPORAL'
}

/** Texto de la píldora de licencia de maternidad. */
export function maternityLeaveBadgeLabel(): string {
  return 'LICENCIA DE MATERNIDAD'
}

export type AssignmentBadgeTone = 'temporal' | 'maternity'

export type AssignmentBadgeInfo = {
  label: string
  title: string
  tone: AssignmentBadgeTone
}

/** Píldora visible de estado de asignación (null si no aplica). */
export function getAssignmentBadge(
  node: Pick<OrgNode, 'assignment_status'> | undefined,
): AssignmentBadgeInfo | null {
  if (isTemporalAssignment(node)) {
    return {
      label: temporalBadgeLabel(),
      title: 'Asignación temporal',
      tone: 'temporal',
    }
  }
  if (isMaternityLeaveAssignment(node)) {
    return {
      label: maternityLeaveBadgeLabel(),
      title: 'Licencia de maternidad',
      tone: 'maternity',
    }
  }
  return null
}

export const WORKFORCE_EVENT_STATUS_LABEL: Record<WorkforceEventStatus, string> = {
  NOT_TAKEN: 'No tomado',
  PENDING: 'Pendiente',
  APPROVED: 'Aprobado',
  TAKEN: 'Tomado',
  REJECTED: 'Rechazado',
  CANCELLED: 'Cancelado',
}

export function formatWorkforceEventStatus(status: string): string {
  if (status in WORKFORCE_EVENT_STATUS_LABEL) {
    return WORKFORCE_EVENT_STATUS_LABEL[status as WorkforceEventStatus]
  }
  return status
}

export type WorkforceEventBadgeTone =
  | 'health'
  | 'leave'
  | 'sanction'
  | 'remote'
  | 'other'

export type WorkforceEventBadgeInfo = {
  label: string
  title: string
  tone: WorkforceEventBadgeTone
}

function normalizeEventTypeName(name: string): string {
  return name.trim().toUpperCase()
}

/** Agrupa el tipo de novedad para color del badge (sin hardcodear ids). */
export function workforceEventBadgeTone(
  eventTypeName: string,
): WorkforceEventBadgeTone {
  const name = normalizeEventTypeName(eventTypeName)
  if (
    name.includes('INCAPACIDAD') ||
    name.includes('CITA MEDICA') ||
    name.includes('CITA MÉDICA')
  ) {
    return 'health'
  }
  if (
    name.includes('SANCION') ||
    name.includes('SANCIÓN') ||
    name.includes('SUSPENSION') ||
    name.includes('SUSPENSIÓN')
  ) {
    return 'sanction'
  }
  if (name.includes('TELETRABAJO') || name.includes('TRABAJO EN CASA')) {
    return 'remote'
  }
  if (
    name.includes('LICENCIA') ||
    name.includes('PERMISO') ||
    name.includes('AUSENCIA') ||
    name.includes('CALAMIDAD') ||
    name.includes('ESTUDIO') ||
    name.includes('CUMPLEA')
  ) {
    return 'leave'
  }
  return 'other'
}

/**
 * Píldora visible de novedad vigente en el nodo (null si no hay evento actual).
 */
export function getWorkforceEventBadge(
  node: Pick<
    OrgNode,
    'current_workforce_event' | 'current_workforce_event_count'
  > | undefined,
): WorkforceEventBadgeInfo | null {
  const event = node?.current_workforce_event
  if (!event?.eventTypeName) return null

  const extra =
    (node?.current_workforce_event_count ?? 1) > 1
      ? ` +${(node?.current_workforce_event_count ?? 1) - 1}`
      : ''
  const statusLabel = formatWorkforceEventStatus(event.status)
  const range = formatWorkforceEventRange(event.startDate, event.endDate)

  return {
    label: `${event.eventTypeName}${extra}`,
    title: [event.eventTypeName, statusLabel, range].filter(Boolean).join(' · '),
    tone: workforceEventBadgeTone(event.eventTypeName),
  }
}

export type SecondInCommandBadgeInfo = {
  label: string
  title: string
}

/**
 * Píldora «2.º al mando» (null si la persona no es segunda al mando).
 * El alcance (la unidad) va en el título para no ensanchar el nodo.
 */
export function getSecondInCommandBadge(
  node: Pick<OrgNode, 'second_in_command_scopes'> | undefined,
): SecondInCommandBadgeInfo | null {
  const scopes = (node?.second_in_command_scopes ?? [])
    .map((scope) => (typeof scope === 'string' ? scope.trim() : ''))
    .filter(Boolean)
  if (scopes.length === 0) return null
  return {
    label: '2.º al mando',
    title: `Segundo al mando · ${scopes.join(', ')}`,
  }
}

/** Formatea `YYYY-MM-DD` a `DD/MM/YYYY` sin usar Date (evita desfase TZ). */
export function formatWorkforceEventDate(
  value: string | null | undefined,
): string {
  if (!value) return ''
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return value
  return `${match[3]}/${match[2]}/${match[1]}`
}

export function formatWorkforceEventRange(
  startDate: string | null | undefined,
  endDate: string | null | undefined,
): string {
  const start = formatWorkforceEventDate(startDate)
  const end = formatWorkforceEventDate(endDate)
  if (start && end) return start === end ? start : `${start} – ${end}`
  if (start) return `Desde ${start}`
  if (end) return `Hasta ${end}`
  return ''
}

/**
 * Indica si la persona tiene equipo directo a cargo, aunque `children` no venga poblado
 * (p. ej. `truncateTreeToMaxLevels` + `deferred_team`) o haya huecos en el árbol.
 */
export function orgNodeHasDirectReports(node: OrgNode): boolean {
  if (node.deferred_team === true) return true
  const n = node.direct_reports_count
  if (typeof n === 'number' && n > 0) return true
  return node.children.length > 0
}

export function isOrgNodeVacancy(
  node: Pick<OrgNode, 'nodeKind'> | Pick<OrgChartSearchHit, 'nodeKind'> | Pick<OrgPersonDetail, 'nodeKind'> | undefined,
): boolean {
  return node?.nodeKind === 'vacancy'
}

/** Rol docente en Core (p. ej. DOCENTE, DOCENTES, DOCENTE FACILITADOR). */
export function isOrgNodeDocenteRole(
  node: Pick<OrgNode, 'role'> | undefined,
): boolean {
  const name = node?.role?.name?.trim().toLowerCase()
  if (!name) return false
  return name.includes('docente')
}

/** Nombre de plaza placeholder en Core (p. ej. «VACANTE - COORDINADOR …»). */
export function isVacancyDisplayName(fullName: string | null | undefined): boolean {
  return (fullName ?? '').trim().toUpperCase().startsWith('VACANTE')
}

export function isOrgSummaryVacancy(item: OrgSummaryItem): boolean {
  if (item.nodeKind === 'vacancy') return true
  if (item.nodeKind === 'person') return false
  return isVacancyDisplayName(item.name)
}

/**
 * Recorre el subárbol y acumula ids de persona sin duplicar (multi-padre en UI).
 */
function collectUniquePeopleUnder(
  node: OrgNode,
  ids: Set<string>,
  maxDepth?: number,
  depthFromNode = 0,
): void {
  if (maxDepth !== undefined && depthFromNode >= maxDepth) return;
  for (const child of node.children) {
    ids.add(child.id);
    collectUniquePeopleUnder(child, ids, maxDepth, depthFromNode + 1);
  }
}

/**
 * Cuenta personas únicas bajo un nodo (no incluye al nodo mismo).
 */
export function countPeopleUnder(node: OrgNode): number {
  const ids = new Set<string>();
  collectUniquePeopleUnder(node, ids);
  return ids.size;
}

/**
 * Cuenta personas únicas bajo un nodo respetando un tope de profundidad.
 */
export function countPeopleUnderWithinDepth(
  node: OrgNode,
  maxDepth: number,
  depthFromNode = 0,
): number {
  const ids = new Set<string>();
  collectUniquePeopleUnder(node, ids, maxDepth, depthFromNode);
  return ids.size;
}

// ─── Resumen jerárquico por nodo ──────────────────────────────────────────────

export type OrgSummaryNodeKind = 'person' | 'vacancy'

export interface OrgSummaryItem {
  id: string
  name: string
  roleName?: string | null
  totalPeople: number
  vacancies: number
  nodeKind?: OrgSummaryNodeKind
}

export interface OrgSummaryResponse {
  general: OrgSummaryItem
  areas: OrgSummaryItem[]
  /** Vacantes según nivel: nivel 1 = subárbol; nivel 2+ = flujo directo. */
  vacancyItems?: OrgSummaryItem[]
}

// ─── Vacantes reales (schema `vacancies`) ─────────────────────────────────────

/**
 * Vacante proveniente de `GET /api/org-chart/vacancies`.
 * Fuente: schema externo `vacancies.vacancy` (solo lectura, sin nodos en el mapa).
 */
export interface OrgChartVacancy {
  id: number
  areaId: number | null
  schoolId: number | null
  programId: number | null
  positionName: string | null
  curricularLine: string | null
  quantity: number | null
  operationStatus: string | null
  createdAt: string | null
  updatedAt?: string | null
  areaName?: string | null
  schoolName?: string | null
  programName?: string | null
  /**
   * Grupo al que pertenece el área de la requisición (solo con `?personId=`).
   * `null`/ausente: el área no corresponde a ninguna coordinación.
   */
  coordination?: OrgChartVacancyCoordination | null
  /** Nodo de Organigrama dueño de la requisición (solo con `?personId=`). */
  placement?: OrgChartVacancyPlacement
  /**
   * Respecto del nodo pedido: `direct` (su tarjeta), `descendant` (de un nodo
   * de su rama) o `unresolved` (solo suma al total de la rama).
   */
  relation?: 'direct' | 'descendant' | 'unresolved'
}

/** Motivo por el que una requisición no tiene un nodo inequívoco. */
export type OrgChartVacancyUnresolvedReason =
  | 'school-without-node'
  | 'school-ambiguous'
  | 'multiple-heads'
  | 'node-outside-branch'

/**
 * Ubicación de la requisición: el área delimita la rama y la escuela (o la
 * escuela oficial del programa) ubica el nodo.
 */
export interface OrgChartVacancyPlacement {
  status: 'placed' | 'unresolved' | 'unassigned'
  /** Nodo dueño; null si no está ubicada. */
  personId: string | null
  /** Camino desde la cabeza de la coordinación (o la raíz) hasta el nodo. */
  path: string[]
  /**
   * `school-majority`: escuela repartida en varios equipos; se ubicó en el
   * nodo que reúne a la mayoría de sus personas (su escuela es otra).
   */
  via: 'area' | 'school' | 'program-school' | 'school-majority' | 'direction' | null
  reason: OrgChartVacancyUnresolvedReason | null
  schoolId: string | null
  /** Nombre oficial de la escuela usada (también la del programa). */
  schoolName?: string | null
  candidateIds: string[]
}

/** Coordinación (o Dirección) de una requisición, según su área. */
export interface OrgChartVacancyCoordination {
  kind: 'coordination' | 'direction'
  /** Área oficial del grupo. */
  areaName: string
  /** Cabezas de la coordinación, o raíz de la Dirección. */
  headPersonIds: string[]
}

export interface OrgChartVacancyListResponse {
  items: OrgChartVacancy[]
}

/**
 * Alcance que aplicó el backend a `GET /api/org-chart/vacancies?personId=`.
 * - `global`: raíz del mapa (todas las requisiciones).
 * - `coordination`: cabeza de coordinación (requisiciones de su área).
 * - `direction`: jefe de coordinaciones en la Dirección (Coordinación
 *   General): requisiciones de esas coordinaciones y de su área.
 * - `branch`: nodo dentro de una coordinación (p. ej. la cabeza de una
 *   escuela): requisiciones ubicadas en él o debajo de él.
 * - `none`: otro nodo; sin regla de asignación, el panel omite el bloque.
 */
export interface OrgChartVacancyScope {
  kind: 'global' | 'coordination' | 'direction' | 'branch' | 'none'
  personId: string
  areaName: string | null
}

export interface OrgChartNodeVacancyListResponse
  extends OrgChartVacancyListResponse {
  scope: OrgChartVacancyScope
}

// ─── Hoja de vida (CV) ────────────────────────────────────────────────────────

/**
 * Respuesta de GET /api/org-chart/person/:personId/cv.
 * Las URLs ya están almacenadas en el backend; el frontend NO consulta Drive.
 */
export type PersonCvResponse = {
  /** true si la persona tiene hoja de vida (person_cv activo o enlace de Planta Activa). */
  hasCv: boolean
  /** De dónde salió el enlace (solo si hasCv = true). */
  source?: PersonCvSource
  /** Nombre del archivo (solo con source = 'organigrama'). */
  fileName?: string
  /** URL para abrir la hoja de vida (solo si hasCv = true). */
  viewUrl?: string
  /** Última sincronización en ISO 8601 (solo con source = 'organigrama'). */
  lastSync?: string
}

/**
 * Origen del enlace de hoja de vida:
 * - 'organigrama': archivo sincronizado desde la carpeta oficial de Drive (el que procesa MC1).
 * - 'orbit': enlace registrado en Planta Activa de Orbit (core.person.cv_url).
 */
export type PersonCvSource = 'organigrama' | 'orbit'

// ─── Video de presentación ────────────────────────────────────────────────────

export type PersonVideoUnavailableResponse = {
  hasVideo: false
}

export type PersonVideoAvailableResponse = {
  hasVideo: true
  fileName: string
  mimeType: string
  sizeBytes: number | null
  lastSync: string | null
  streamTicket: string
  streamTicketExpiresAt: string
  streamUrl: string
}

export type PersonVideoResponse =
  | PersonVideoUnavailableResponse
  | PersonVideoAvailableResponse
