import { Outlet } from "react-router-dom";
import { OrgPerfLiteProvider } from "../context/OrgPerfLiteContext";
import { OrgChartVersionProvider } from "../context/OrgChartVersionContext";
import { OrgSkillFilterProvider } from "../context/OrgSkillFilterProvider";
import { useOrgChartHealthQuery } from "../../../lib/react-query/hooks/useOrgChartHealth";

function OrgChartLayoutBody() {
  useOrgChartHealthQuery();
  return <Outlet />;
}

/**
 * Layout persistente del organigrama: versiones, health check, modo lite global
 * y filtro de skills del árbol (persiste entre el mapa y las páginas de equipo).
 */
export function OrgChartLayout() {
  return (
    <OrgChartVersionProvider>
      <OrgPerfLiteProvider>
        <OrgSkillFilterProvider>
          <OrgChartLayoutBody />
        </OrgSkillFilterProvider>
      </OrgPerfLiteProvider>
    </OrgChartVersionProvider>
  );
}
