import { query } from "@/server-shared/infrastructure/database/postgres";
import { toDisplayName } from "@/server-modules/neighborhood/infrastructure/poi-display-name";
import type { GeoJsonGeometryDto } from "@/server-shared/types/location-analysis.dto";
import type {
  SchoolSector,
  SchoolSectorNiveau,
  SectorSchool,
} from "../domain/school-sector.types";
import type { SchoolSectorProvider } from "./school-sector.provider";

interface SchoolSectorRow {
  niveau: SchoolSectorNiveau;
  territoire: string;
  code_uai: string | null;
  nom_etablissement: string;
  adresse: string | null;
  etablissements: SectorSchool[] | null;
  annee_scolaire: string | null;
  geometry: GeoJsonGeometryDto;
}

export class PostgisSchoolSectorProvider implements SchoolSectorProvider {
  async getSectorsForPoint(lat: number, lon: number): Promise<SchoolSector[]> {
    try {
      const rows = await query<SchoolSectorRow>(
        `SELECT niveau,
                territoire,
                code_uai,
                nom_etablissement,
                adresse,
                etablissements,
                annee_scolaire,
                ST_AsGeoJSON(geometry)::json AS geometry
         FROM school_sector
         WHERE ST_Contains(geometry, ST_SetSRID(ST_MakePoint($1, $2), 4326))
         ORDER BY niveau, nom_etablissement`,
        [lon, lat],
      );
      return rows.map((row) => ({
        niveau: row.niveau,
        territoire: row.territoire,
        codeUai: row.code_uai,
        // Même mise en casse que les équipements de la card Voisinage : les sources de
        // sectorisation écrivent souvent tout en capitales (« MADAME DE STAEL »). Un nom
        // déjà en casse normale est rendu tel quel. L'adresse n'y passe pas : la règle
        // capitaliserait « Rue » et « Avenue ».
        nomEtablissement: toDisplayName(row.nom_etablissement),
        adresse: row.adresse,
        geometry: row.geometry,
        ...(row.etablissements
          ? {
              etablissements: row.etablissements.map((e) => ({
                ...e,
                nom: e.nom ? toDisplayName(e.nom) : null,
              })),
            }
          : {}),
        anneeScolaire: row.annee_scolaire,
      }));
    } catch (error) {
      console.warn(`school_sector lookup error for (${lat}, ${lon}):`, error);
      return [];
    }
  }
}
