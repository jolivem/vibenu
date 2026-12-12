import type { SchoolSectors } from "../domain/school-sector.types";

export interface SchoolSectorService {
  /** Secteurs attribués à un point, par niveau ; listes vides et `null` si non sectorisé. */
  getSectors(lat: number, lon: number): Promise<SchoolSectors>;
}
