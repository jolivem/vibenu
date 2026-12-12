import type { NearbySchools } from "../domain/schools.types";

export type SchoolsQuery = (
  | { scope: "rayon"; lat: number; lon: number }
  | { scope: "commune"; lat: number; lon: number; codeCommune: string }
) & {
  /**
   * Collèges de secteur de l'adresse (deux quand des secteurs se superposent, à Lyon).
   * Par UAI quand la carte scolaire le donne (Lyon) ; sinon par le nom qu'elle écrit
   * (Paris, « MADAME DE STAEL »).
   */
  sectorColleges?: SectorCollegeRef[];
};

export interface SectorCollegeRef {
  uai: string | null;
  nom: string;
}

export interface SchoolsProvider {
  /** `null` si la base ne répond pas. Ne lève jamais. */
  getNearbySchools(query: SchoolsQuery): Promise<NearbySchools | null>;
}
