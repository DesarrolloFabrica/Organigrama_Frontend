import type { MouseEvent } from "react";

import type { OrgNode } from "../types";
import { OrgMapTeamMemberMiniCard } from "./OrgMapTeamMemberMiniCard";

import type { OrgMapRenderMode } from "../utils/orgMapDisplayPolicy";
import type { CoordinationCardThemeIdentity } from "../utils/coordinationCardTheme";

type Props = {
  leaderName: string;
  members: OrgNode[];
  /** Profundidad de layout del miembro en el mapa (p. ej. padre depth + 1). */
  memberLayoutDepth: number;
  renderMode: OrgMapRenderMode;
  passiveSiblingIdentity?: CoordinationCardThemeIdentity | null;
  onOpenDetail: (id: string, relationId?: string | null) => void;
  onExploreTeam?: (nodeId: string, relationId?: string | null) => void;
  stopMouse: (e: MouseEvent) => void;
  /** Integrantes con requisiciones de Orbit propias (pueden abrirse). */
  orbitOwnerIds?: ReadonlySet<string>;
};

/**
 * Panel interno del hub: grilla de mini-cards (sólo se monta cuando el padre está expandido).
 */
export function OrgMapExpandedTeamPanel({
  leaderName,
  members,
  memberLayoutDepth,
  renderMode,
  passiveSiblingIdentity = null,
  onOpenDetail,
  onExploreTeam,
  stopMouse,
  orbitOwnerIds,
}: Props) {
  if (members.length === 0) {
    return null;
  }

  return (
    <div
      className="org-map-team-panel w-full min-w-0 px-0.5 pt-0.5"
      role="region"
      aria-label={`Equipo directo de ${leaderName}`}
    >
      <div className="org-map-team-panel__divider mb-3 mt-1" aria-hidden />
      <p className="org-map-team-panel__heading mb-2.5 font-mono text-[10px] font-semibold uppercase tracking-[0.2em]">
        Equipo
      </p>
      <div className="grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {members.map((m) => (
          <OrgMapTeamMemberMiniCard
            key={m.id}
            member={m}
            memberLayoutDepth={memberLayoutDepth}
            renderMode={renderMode}
            passiveCoordinationIdentity={passiveSiblingIdentity}
            onOpenDetail={onOpenDetail}
            onExploreTeam={onExploreTeam}
            stopMouse={stopMouse}
            hasOrbitRequisitions={orbitOwnerIds?.has(m.id) ?? false}
          />
        ))}
      </div>
    </div>
  );
}
