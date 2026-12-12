import type { SectorCollegeRef } from "../infrastructure/schools.provider";
import type { SchoolsService } from "./schools.service";
import type { NearbySchools } from "../domain/schools.types";
import type { SchoolsProvider } from "../infrastructure/schools.provider";

export class SchoolsServiceImpl implements SchoolsService {
  constructor(private readonly provider: SchoolsProvider) {}

  getNearbySchools(
    lat: number,
    lon: number,
    options: { codeCommune?: string; sectorColleges?: SectorCollegeRef[] } = {},
  ): Promise<NearbySchools | null> {
    const { codeCommune, sectorColleges = [] } = options;
    return this.provider.getNearbySchools(
      codeCommune
        ? { scope: "commune", lat, lon, codeCommune, sectorColleges }
        : { scope: "rayon", lat, lon, sectorColleges },
    );
  }
}
