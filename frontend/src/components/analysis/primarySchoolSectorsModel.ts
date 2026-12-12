import type { MapPlace } from "@/components/map/Map";
import type { PrimarySchoolSectorsDto } from "@/types/location-analysis";

export const PRIMARY_LEVELS = ["maternelle", "elementaire"] as const;
export type PrimaryLevel = (typeof PRIMARY_LEVELS)[number];

/** La card « Écoles de secteur » a-t-elle quelque chose à montrer ? */
export function hasPrimarySectors(
  sectors: PrimarySchoolSectorsDto | null | undefined,
): sectors is PrimarySchoolSectorsDto {
  return !!sectors && (sectors.maternelle !== null || sectors.elementaire !== null);
}

/** Les niveaux dont le secteur est connu, dans l'ordre de la scolarité. */
export function primaryLevels(sectors: PrimarySchoolSectorsDto): PrimaryLevel[] {
  return PRIMARY_LEVELS.filter((level) => sectors[level] !== null);
}

/**
 * Les écoles localisées d'un secteur, en marqueurs de carte. Une école que l'annuaire n'a
 * pas permis de situer (~2 %) n'est que dans la liste.
 */
export function sectorPlaces(
  sectors: PrimarySchoolSectorsDto,
  level: PrimaryLevel,
  name: (type: "maternelle" | "elementaire" | "polyvalente", nom: string | null) => string,
): MapPlace[] {
  return (sectors[level]?.etablissements ?? []).flatMap((s) =>
    s.lat !== null && s.lon !== null ? [{ lat: s.lat, lon: s.lon, label: `${name(s.type, s.nom)}, ${s.adresse}` }] : [],
  );
}
