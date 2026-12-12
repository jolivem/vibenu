"use client";

import { useState, type ReactNode } from "react";
import type { PrimarySchoolSectorsDto, SchoolSectorDto } from "@/types/location-analysis";
import type { SchoolsMessages } from "@/i18n/messages/fr/analysis/schools";
import { CardDetailToggle, useCardDetail } from "./readingMode";
import { PRIMARY_LEVELS, primaryLevels, type PrimaryLevel } from "./primarySchoolSectorsModel";

/**
 * Card « Écoles de secteur » de la section Enseignement (Paris) : l'école maternelle et
 * l'école élémentaire auxquelles l'adresse est rattachée.
 *
 * Elle répond à une seule question — « à quelle école va mon enfant ? » — et ne montre rien
 * de l'école elle-même (pas d'IPS ni d'effectifs à ce stade). Un secteur peut regrouper
 * plusieurs écoles, entre lesquelles la mairie d'arrondissement répartit les élèves : elles
 * sont alors toutes listées.
 *
 * En mode « L'essentiel » : les écoles seules. La carte, qui montre un secteur à la fois, et
 * la note de source passent dans le détail.
 */
export function PrimarySchoolSectorsCard({
  sectors,
  m,
  renderMap,
}: {
  sectors: PrimarySchoolSectorsDto;
  m: SchoolsMessages["primary"];
  /** Carte du secteur d'un niveau, construite par l'écran (client). */
  renderMap?: (level: PrimaryLevel) => ReactNode;
}) {
  const detail = useCardDetail();
  const available = primaryLevels(sectors);
  const [mapLevel, setMapLevel] = useState<PrimaryLevel>(available[available.length - 1] ?? "elementaire");
  const annee = (sectors.elementaire ?? sectors.maternelle)?.anneeScolaire ?? null;

  return (
    <section className="card school-sectors-card">
      <h2>{m.title}</h2>
      <p className="schools-lead">{m.lead}</p>
      <dl className="school-sectors-list">
        {PRIMARY_LEVELS.map((level) => (
          <div key={level} className="school-sectors-level">
            <dt>{m.levels[level]}</dt>
            <dd>
              {sectors[level] ? <SectorSchools sector={sectors[level]} m={m} /> : <p className="school-sectors-missing">{m.missing(level)}</p>}
            </dd>
          </div>
        ))}
      </dl>
      {detail.open && renderMap && available.length > 0 && (
        <div className="card-map card-map--inline">
          {available.length > 1 && (
            <div className="reading-mode school-sectors-switch" role="group" aria-label={m.mapChoice}>
              {available.map((level) => (
                <button
                  key={level}
                  type="button"
                  className="reading-mode-option"
                  aria-pressed={mapLevel === level}
                  onClick={() => setMapLevel(level)}
                >
                  {m.levels[level]}
                </button>
              ))}
            </div>
          )}
          {/* Une carte par niveau, recréée au changement : le cadrage suit le secteur. */}
          <div key={mapLevel}>{renderMap(available.includes(mapLevel) ? mapLevel : available[0])}</div>
          <p className="card-map-hint">{m.mapHint}</p>
        </div>
      )}
      {detail.open && <p className="elections-footnote">{m.note(annee)}</p>}
      {detail.enabled && <CardDetailToggle open={detail.open} onToggle={detail.toggle} />}
    </section>
  );
}

function SectorSchools({ sector, m }: { sector: SchoolSectorDto; m: SchoolsMessages["primary"] }) {
  const schools = sector.etablissements ?? [];
  return (
    <>
      <ul className="school-sectors-schools">
        {schools.map((s) => (
          <li key={`${s.uai ?? ""}-${s.adresse}`}>
            <span className="school-sectors-name">{m.schoolName(s.type, s.nom)}</span>
            <span className="school-sectors-address">{s.adresse}</span>
          </li>
        ))}
      </ul>
      {schools.length > 1 && <p className="school-sectors-shared">{m.shared(schools.length)}</p>}
    </>
  );
}
