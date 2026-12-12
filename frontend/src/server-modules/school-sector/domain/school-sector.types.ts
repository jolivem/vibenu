import type {
  SchoolSectorDto,
  SchoolSectorNiveauDto,
  SectorSchoolDto,
} from "@/server-shared/types/location-analysis.dto";

export type SchoolSectorNiveau = SchoolSectorNiveauDto;

/** Une école d'un secteur du premier degré. */
export type SectorSchool = SectorSchoolDto;

/**
 * Secteur scolaire attribué à un point géographique.
 * Contient le polygone du secteur pour affichage cartographique
 * + identité de l'établissement attribué (ou des écoles, au premier degré).
 */
export type SchoolSector = SchoolSectorDto;

/** Tous les secteurs qui couvrent un point, par niveau. */
export interface SchoolSectors {
  /** Plusieurs quand des secteurs se superposent (Métropole de Lyon). */
  colleges: SchoolSector[];
  maternelle: SchoolSector | null;
  elementaire: SchoolSector | null;
}
