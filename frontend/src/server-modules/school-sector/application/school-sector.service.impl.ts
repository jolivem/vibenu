import type { SchoolSectorService } from "./school-sector.service";
import type { SchoolSectors } from "../domain/school-sector.types";
import type { SchoolSectorProvider } from "../infrastructure/school-sector.provider";

export class SchoolSectorServiceImpl implements SchoolSectorService {
  constructor(private readonly provider: SchoolSectorProvider) {}

  async getSectors(lat: number, lon: number): Promise<SchoolSectors> {
    const sectors = await this.provider.getSectorsForPoint(lat, lon);
    return {
      colleges: sectors.filter((s) => s.niveau === "college"),
      maternelle: sectors.find((s) => s.niveau === "maternelle") ?? null,
      elementaire: sectors.find((s) => s.niveau === "elementaire") ?? null,
    };
  }
}
