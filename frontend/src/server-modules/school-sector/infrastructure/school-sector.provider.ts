import type { SchoolSector } from "../domain/school-sector.types";

export interface SchoolSectorProvider {
  /**
   * Tous les secteurs (collège, maternelle, élémentaire) qui couvrent un point (lat, lon) ;
   * vide hors des territoires sectorisés importés (Paris, Métropole de Lyon).
   */
  getSectorsForPoint(lat: number, lon: number): Promise<SchoolSector[]>;
}
