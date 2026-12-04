import { OrgChartHttpError } from "../services/orgChartService";

/** 400/401/403/404 no mejoran reintentando; un fallo de red o 5xx sí, una vez. */
export function retryOrgSkillQuery(failureCount: number, error: unknown): boolean {
  if (error instanceof OrgChartHttpError && error.status < 500) return false;
  return failureCount < 1;
}

/** Sesión sin permiso para consultar competencias. */
export function isOrgSkillForbidden(error: unknown): boolean {
  return (
    error instanceof OrgChartHttpError &&
    (error.status === 401 || error.status === 403)
  );
}
