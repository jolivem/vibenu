import type { MobilityLabel, RiskCategoryLevel, RiskLevel } from "../domain/common.types";

/**
 * Les mini-synthèses des cards voyagent sur la même frontière client/serveur que
 * l'analyse : le ré-export les rend disponibles via `@/types/location-analysis`,
 * comme le reste du contrat, sans nouvel import dans les composants.
 */
export * from "./card-insights";

export type AddressSuggestionTypeDto =
  | "housenumber"
  | "street"
  | "locality"
  | "municipality";

export interface AddressSuggestionDto {
  id: string;
  label: string;
  street?: string;
  city: string;
  postcode: string;
  citycode?: string;
  type?: AddressSuggestionTypeDto;
  latitude: number;
  longitude: number;
}

export interface SelectedAddressDto {
  label: string;
  city: string;
  postcode: string;
  latitude: number;
  longitude: number;
}

export interface TransportStopDto {
  id: string;
  name: string;
  distanceMeters: number;
  mode: string;
}

export interface StationDto {
  id: string;
  name: string;
  distanceMeters: number;
  mode: string; // "train", "métro/RER", "rer", "metro", ...
}

export interface MobilityAnalysisDto {
  nearestStops: TransportStopDto[];
  /** Gares/métros/RER les plus proches, triés par distance (max 8). */
  nearestStations: StationDto[];
  label: MobilityLabel;
  /**
   * Arrêts (bus, tram) et gares (métro, RER, train) dans `radiusMeters`, comptés sur les
   * listes complètes. `null` ou absent quand le comptage n'a pas pu se faire.
   */
  counts?: { radiusMeters: number; stops: number; stations: number } | null;
}

export interface RiskCategoryDto {
  code: string;
  name: string;
  level: RiskCategoryLevel;
  /** Message rédigé en français ; les pages traduites le recomposent depuis les champs ci-dessous. */
  message: string;
  /**
   * Statut tel que Géorisques le publie (« Risque Existant - important »), à l'échelle
   * retenue. Texte source, en français : il se cite, il ne se traduit pas. `null` si absent.
   */
  statusDetail?: string | null;
  /**
   * Vrai quand Géorisques ne donne pas de niveau à l'adresse mais en donne un à la commune.
   * Le niveau (`level`) reste alors « inconnu », comme sur la page Géorisques de l'adresse ;
   * celui de la commune est dans `communeLevel`, et `statusDetail` porte son statut.
   */
  communeFallback?: boolean;
  /** Niveau publié pour la commune, quand celui de l'adresse manque (`communeFallback`). */
  communeLevel?: "élevé" | "modéré" | "présent" | "faible";
  /** Vrai quand l'appel à Géorisques a échoué : le niveau « inconnu » est alors un repli. */
  unavailable?: boolean;
  /** Niveau lu dans la carte des argiles importée, faute de rapport Géorisques. */
  localSource?: "argiles-2026";
}

export interface RiskAnalysisDto {
  level: RiskLevel;
  categories: RiskCategoryDto[];
  /**
   * Emprises des PPR d'inondation autour du lieu, pour la carte des risques.
   *
   * Optionnel, et pas seulement par prudence : les pages commune SEO construisent un
   * `RiskAnalysisDto` à partir du seul rapport Géorisques, sans géométrie — elles listent
   * les risques en texte et n'ont pas de carte où les poser.
   */
  floodZones?: FloodZoneDto[];
  /** Reconnaissances de catastrophe naturelle de la commune (GASPAR) ; voir `CatnatHistory`. */
  catnat?: CatnatHistoryDto | null;
}

export interface CatnatHistoryDto {
  total: number;
  perils: { code: string; count: number; lastYear: number }[];
  villeEntiere: boolean;
  dataUpTo: string | null;
}

/** Une assiette de PPR inondation : le nom du plan, et son emprise. */
export interface FloodZoneDto {
  label: string;
  /** `perimeter` : seul le périmètre du plan est publié, pas son zonage (voir `FloodZone`). */
  kind: "zone" | "perimeter";
  geometry: GeoJsonGeometryDto;
}

/** Période de construction, au découpage du Registre national des copropriétés. */
export type BuildingPeriodCodeDto =
  | "AVANT_1949"
  | "DE_1949_A_1960"
  | "DE_1961_A_1974"
  | "DE_1975_A_1993"
  | "DE_1994_A_2000"
  | "DE_2001_A_2010"
  | "APRES_2011";

/** Un contour de parcelle, coloré par la médiane des ventes qu'elle porte. */
export interface DvfTransactionFeatureDto {
  type: "Feature";
  geometry: GeoJsonGeometryDto;
  properties: {
    /** Clé de l'immeuble dans `RealEstateAnalysisDto.buildings`. */
    buildingKey: string;
    pricePerSqm: number;
    salesCount: number;
  };
}

export interface DvfSaleDto {
  date: string;
  propertyType: string;
  surface: number;
  price: number;
  pricePerSqm: number;
  dwellings: number | null;
}

/** Fiche de l'immeuble (BDNB). `usage` est le libellé des Fichiers fonciers, en français. */
export interface BuildingInfoDto {
  usage: string | null;
  dwellings: number | null;
  floors: number | null;
  periodCode: BuildingPeriodCodeDto | null;
  periodSource: "rnc" | "fichiers-fonciers" | null;
  address: string | null;
}

/** Les ventes d'une même parcelle — le plus souvent, d'un même immeuble. */
export interface DvfBuildingDto {
  key: string;
  parcelId: string | null;
  distanceMeters: number;
  medianPricePerSqm: number;
  /** De la plus récente à la plus ancienne. */
  sales: DvfSaleDto[];
  building: BuildingInfoDto | null;
}

export type PropertyKindDto = "appartement" | "maison";

/** Territoires absents de DVF (Alsace-Moselle : Livre foncier ; Mayotte : hors DVF). */
export type DvfNotPublishedDto = "alsace-moselle" | "mayotte";

/** Le marché d'un type de bien. `medianPricePerSqm` est `null` sous 10 ventes. */
export interface PropertyKindMarketDto {
  count: number;
  medianPricePerSqm: number | null;
}

export interface RealEstateAnalysisDto {
  /** Ventes non publiées pour ce territoire. */
  notPublished?: DvfNotPublishedDto;
  /** Ventes retenues, tous types confondus. */
  nearbyTransactionsCount?: number;
  /** Une médiane par type de bien ; `null` quand aucune vente de ce type. */
  markets?: Record<PropertyKindDto, PropertyKindMarketDto | null>;
  /** Millésimes DVF retenus, en mode adresse. */
  period?: { from: number; to: number };
  /** Distance de la vente retenue la plus lointaine, en mode adresse. */
  radiusMeters?: number;
  transactionFeatures?: DvfTransactionFeatureDto[];
  buildings?: DvfBuildingDto[];
}

export type AnnualPollutantCode = "no2" | "pm25" | "pm10" | "o3";

/** `ugm3` : moyenne annuelle. `days` : jours de dépassement par an (ozone). */
export type AnnualUnit = "ugm3" | "days";

/** `who` : valeur guide OMS 2021. `euTarget` : valeur cible européenne (ozone). */
export type AnnualReferenceKind = "who" | "euTarget";

export type StationArea = "urban" | "suburban" | "rural";

/** Indicateur annuel à la station de fond la plus proche (EEA). */
export interface AnnualPollutantStatDto {
  code: AnnualPollutantCode;
  value: number;
  unit: AnnualUnit;
  year: number;
  stationName: string;
  distanceKm: number;
  area: StationArea;
  /** `true` quand aucune station n'est à < 20 km : station rurale de référence, à < 80 km. */
  ruralFallback: boolean;
  /** Moyenne des stations de fond françaises la même année, même unité. */
  nationalMean: number;
  /** Seuil de référence (OMS ou cible UE selon `referenceKind`), même unité. */
  reference: number;
  referenceKind: AnnualReferenceKind;
  /** Série annuelle de la station retenue et moyenne France, alignées sur `years`. */
  history: { years: number[]; station: (number | null)[]; national: (number | null)[] };
}

export interface AirQualityAnalysisDto {
  /** `false` quand aucune station de mesure n'est assez proche : l'UI masque alors la card. */
  available: boolean;
  /** Indicateurs annuels par polluant ; vide si aucune station retenue. */
  annual: AnnualPollutantStatDto[];
}

export type RentTypeDto = "app" | "app12" | "app3" | "maison";
export type RentLevelDto = "commune" | "maille" | "epci";

export interface RentIndicatorDto {
  type: RentTypeDto;
  /** €/m², charges comprises, hors meublé. */
  loyerM2: number;
  /** Intervalle de prédiction à 95 %. */
  icBas: number | null;
  icHaut: number | null;
  /** `maille` : estimé sur un groupe de communes voisines ; `epci` : sur l'intercommunalité. */
  niveau: RentLevelDto;
  nbAnnonces: number;
  /** Au moins 30 annonces et un R² ajusté d'au moins 0,5 (seuils du producteur). */
  fiable: boolean;
}

export interface RentAreaFeatureDto {
  type: "Feature";
  geometry: GeoJsonGeometryDto;
  properties: {
    code: string;
    nom: string;
    /** Loyer des appartements tous types, €/m². */
    loyerM2: number;
    niveau: RentLevelDto;
    courante: boolean;
  };
}

/** « Carte des loyers » (ANIL, ministère du Logement) : une édition par an, sans série. */
export interface RentAnalysisDto {
  codeCommune: string;
  nomCommune: string | null;
  annee: number;
  indicateurs: RentIndicatorDto[];
  /** Communes à moins de 8 km, pour la carte. */
  alentour: RentAreaFeatureDto[];
  /**
   * Zonage « zone tendue » : `tendue` = règles de location (préavis, loyer à la relocation) et
   * fiscalité ; `touristique` = fiscalité seulement ; `non` = hors zonage. `null` si inconnu.
   */
  zoneTendue: { zonage: RentZoningDto; decret: string } | null;
}

export type RentZoningDto = "tendue" | "touristique" | "non";

/** Étiquettes du DPE, de la meilleure à la pire. */
export type DpeClassDto = "A" | "B" | "C" | "D" | "E" | "F" | "G";
export type DpeCountsDto = Record<DpeClassDto, number>;

export interface DpeDistributionDto {
  total: number;
  counts: DpeCountsDto;
}

/** Un DPE de l'adresse : sans étage, porte ni complément d'adresse. */
export interface DpeRecordDto {
  /** Numéro ADEME, vérifiable sur l'observatoire DPE-Audit. */
  numero: string;
  /** Date d'établissement, ISO. */
  date: string;
  energie: DpeClassDto;
  ges: DpeClassDto | null;
  surface: number | null;
  /** kWh d'énergie primaire par m² et par an, cinq usages. */
  consoM2: number | null;
  /** Texte français de la source (« avant 1948 »…). */
  periodeConstruction: string | null;
  /** DPE plus anciens du même logement, écartés au profit de celui-ci. */
  anterieurs: number;
}

/**
 * DPE des logements existants (ADEME), réalisés depuis juillet 2021 : des diagnostics faits
 * à la vente ou à la location, pas un inventaire du parc.
 */
export interface EnergyAnalysisDto {
  /**
   * Mode adresse sur un numéro de rue : un DPE par logement (le plus récent), du plus récent
   * au plus ancien ; les comptes portent sur ces DPE-là.
   */
  adresse: { total: number; counts: DpeCountsDto; diagnostics: DpeRecordDto[] } | null;
  codeCommune: string | null;
  commune: DpeDistributionDto | null;
  france: DpeDistributionDto | null;
  /** Date ISO de dernière mise à jour du jeu chez l'ADEME. */
  miseAJour: string | null;
}

export interface NeighborhoodPoiDto {
  name: string;
  category: string;
  distanceMeters: number;
}

export interface NeighborhoodAnalysisDto {
  pois: NeighborhoodPoiDto[];
  label: string;
  /**
   * Équipements par catégorie dans `radiusMeters`, dédoublonnés sans plafond — `pois` est
   * plafonnée et ne se compte pas. `null` en mode commune ou si le comptage a échoué.
   */
  counts?: { radiusMeters: number; byCategory: Partial<Record<string, number>> } | null;
}

export interface SummaryDto {
  strengths: string[];
  warnings: string[];
  shortText: string;
}

export interface ElectionsCandidateDto {
  candidat: string;
  parti: string;
  panneau: number;
  pctCommune: number;
  pctNational: number;
}

/** Profil sur 12 mois d'une série. Index 0 = janvier ; `null` = mesure absente. */
export interface ClimateMonthlySeriesDto {
  name: string;
  climateType?: string;
  stationName?: string;
  temperatureC: (number | null)[];
  precipitationMm: (number | null)[];
  sunshineHours: (number | null)[];
}

export interface ClimateAnalysisDto {
  periodStart: number;
  periodEnd: number;
  /** Température annuelle moyenne (°C). Peut être null si la station ne fournit pas T. */
  temperatureC: number | null;
  /** Cumul annuel moyen de précipitations (mm). Peut être null. */
  precipitationMm: number | null;
  /** Cumul annuel moyen d'ensoleillement (h). Souvent null (stations héliographes rares). */
  sunshineHours: number | null;
  /** Normale France. Plus affichée par la card ; reprise dans le PDF. */
  national: {
    temperatureC: number;
    /** Pas de normale nationale publiée par Météo-France : toujours null. */
    precipitationMm: number | null;
    sunshineHours: number | null;
  };
  /** Station Météo-France de référence (mode adresse). */
  station?: {
    name: string;
    distanceKm: number;
  };
  /** Station retenue par mesure — rayons différents, donc stations parfois différentes. */
  stationsByMetric?: {
    temperature?: { name: string; distanceKm: number };
    precipitation?: { name: string; distanceKm: number };
    sunshine?: { name: string; distanceKm: number };
  };
  /** Profil mensuel local, comparé à trois villes de climats types. */
  monthly?: {
    local: ClimateMonthlySeriesDto;
    references: ClimateMonthlySeriesDto[];
  } | null;
}

/** Une liste candidate aux municipales 2026, dans le tour décisif. */
export interface MunicipalesListeDto {
  panneau: number;
  /** `null` dans 91 % des communes : l'État ne nuance que les communes d'une certaine taille. */
  nuance: string | null;
  libelle: string;
  teteDeListe: string | null;
  voix: number;
  pctExprimes: number;
  /** Score national de la nuance. `null` quand la liste n'est pas nuancée. */
  pctNational: number | null;
  siegesCm: number | null;
}

export interface MunicipalesAnalysisDto {
  /** Tour décisif : le 2 si la commune y est allée, le 1 sinon. */
  tour: 1 | 2;
  inscrits: number;
  participationPct: number;
  /** Pilote le mode d'affichage : barres colorées, ou listes sans couleur politique. */
  nuancee: boolean;
  /** Résultat de la ville entière alors que l'adresse est dans un arrondissement (PLM). */
  villeEntiere: boolean;
  listes: MunicipalesListeDto[];
}

/**
 * Une mesure de délinquance suivie sur 10 ans, avec ses repères : département, communes de
 * même taille (tracées par la card d'analyse) et France (pages commune, « En bref »).
 */
export interface SecurityIndicatorDto {
  indicateur: string;
  /** Dénominateur du taux : cambriolages par logement, le reste par habitant. */
  base: "habitants" | "logements";
  /**
   * Taux communal par année, index 0 = première année. `null` = valeur masquée par le
   * secret statistique, ce qui signifie 1 à 4 faits — l'encadrement est alors donné par
   * `borneBasse` / `borneHaute`, et l'écran le rend en bande d'incertitude.
   */
  commune: (number | null)[];
  /** Nombre de faits publié, aux mêmes années ; `null` quand le taux est masqué. */
  faits: (number | null)[];
  borneBasse: (number | null)[];
  borneHaute: (number | null)[];
  departement: (number | null)[];
  france: (number | null)[];
  /** Taux de l'ensemble des communes de la même tranche de population (`tranche`). */
  memeTaille: (number | null)[];
}

/** Tranche de population : 1 < 2 000 hab., 2 < 10 000, 3 < 50 000, 4 < 200 000, 5 au-delà. */
export type SecurityTrancheDto = 1 | 2 | 3 | 4 | 5;

export interface SecurityAnalysisDto {
  annees: number[];
  codeDepartement: string;
  tranche: SecurityTrancheDto | null;
  indicateurs: SecurityIndicatorDto[];
}

export interface ElectionsAnalysisDto {
  scrutin: "presidentielle-2022-t1";
  inscrits: number;
  votants: number;
  exprimes: number;
  participationPct: number;
  nationalParticipationPct: number;
  candidates: ElectionsCandidateDto[];
}

export interface GeoJsonGeometryDto {
  type: "Polygon" | "MultiPolygon";
  coordinates: number[][][] | number[][][][];
}

export interface CadastreParcelDto {
  section: string;
  numero: string;
  contenance: number;
  commune: string;
  geometry: GeoJsonGeometryDto;
}

export interface UrbanZoneDto {
  code: string;
  label: string;
  type: string;
}

export interface UrbanPrescriptionDto {
  label: string;
  type: string;
}

export interface CadastreAnalysisDto {
  parcel: CadastreParcelDto | null;
  urbanZone: UrbanZoneDto | null;
  prescriptions: UrbanPrescriptionDto[];
}

export type SchoolSectorNiveauDto = "college" | "lycee" | "maternelle" | "elementaire";

/** Une école d'un secteur du premier degré (Paris). */
export interface SectorSchoolDto {
  /** « polyvalente » : maternelle et élémentaire dans la même école. */
  type: "maternelle" | "elementaire" | "polyvalente";
  /** Nom propre quand l'école en a un (« Anne Sylvestre ») ; sinon elle se désigne par son adresse. */
  nom: string | null;
  /** « 73 boulevard Davout » ; reconstruit depuis le libellé de la Ville (sans type de voie) si l'annuaire ne la connaît pas. */
  adresse: string;
  uai: string | null;
  lat: number | null;
  lon: number | null;
}

export interface SchoolSectorDto {
  niveau: SchoolSectorNiveauDto;
  territoire: string;
  codeUai: string | null;
  nomEtablissement: string;
  adresse: string | null;
  geometry: GeoJsonGeometryDto;
  /** Écoles du secteur (premier degré) : plusieurs quand la mairie répartit les élèves entre elles. */
  etablissements?: SectorSchoolDto[];
  /** Rentrée de la carte scolaire (« 2026-2027 »). */
  anneeScolaire?: string | null;
}

/** École maternelle et école élémentaire de secteur d'une adresse ; Paris seulement. */
export interface PrimarySchoolSectorsDto {
  maternelle: SchoolSectorDto | null;
  elementaire: SchoolSectorDto | null;
}

/** Niveau d'un établissement du second degré. */
export type SchoolLevelDto = "college" | "lycee";

/** Voies d'un lycée, selon l'annuaire de l'éducation. */
export type SchoolVoieDto = "generale" | "technologique" | "professionnelle";

/**
 * Codes de l'offre d'un établissement (annuaire, sections sportives, lycées des métiers) ;
 * le libellé est produit à l'affichage, dans la langue de la page.
 */
export type SchoolOfferCodeDto =
  | "cantine"
  | "internat"
  | "post_bac"
  | "apprentissage"
  | "agricole"
  | "metiers"
  | "europeenne"
  | "internationale"
  | "sport"
  | "arts"
  | "cinema"
  | "theatre";

/**
 * Résultats à un examen (brevet, bac général et technologique, bac professionnel), dernière
 * session publiée. Les valeurs ajoutées (`va*`) sont l'écart en points entre le résultat
 * observé et celui qu'attendait le profil des élèves ; `null` = non publié sous le seuil
 * d'effectif de la DEPP, jamais 0.
 */
export interface SchoolExamResultDto {
  annee: number;
  candidats: number | null;
  tauxReussite: number | null;
  vaReussite: number | null;
  /** Moyenne des établissements du département, pondérée par les candidats. */
  tauxReussiteDepartement: number | null;
  tauxMentions: number | null;
  vaMentions: number | null;
  /** Brevet seulement : note moyenne aux épreuves écrites, sur 20. */
  noteEcrit: number | null;
  vaNote: number | null;
}

/** Une valeur et la moyenne départementale à laquelle la comparer. */
export interface SchoolIndicatorDto {
  annee: number;
  valeur: number;
  departement: number | null;
}

export interface NearbySchoolDto {
  uai: string;
  nom: string;
  level: SchoolLevelDto;
  secteur: "public" | "prive";
  educationPrioritaire: "REP" | "REP+" | null;
  voies: SchoolVoieDto[];
  offre: SchoolOfferCodeDto[];
  /** Disciplines des sections sportives, texte source (« Rugby »). */
  sports: string[];
  /** Langues proposées, texte source ; `lca` = langues et cultures de l'Antiquité. */
  langues: { lv1: string[]; lv2: string[]; lca: string[] };
  /** Intitulé du label « lycée des métiers », texte source. */
  labelMetiers: string | null;
  lat: number;
  lon: number;
  /** Distance au point analysé, en mètres. */
  distance: number;
  /** Collège du secteur de l'adresse (Paris seulement, là où la sectorisation est connue). */
  estSecteur: boolean;
  /** Commune de l'établissement (annuaire). */
  nomCommune: string | null;
  /**
   * Mode commune : établissement pris hors de la commune analysée, parce qu'elle en a moins
   * de trois. Sa distance est alors mesurée depuis le centre de la commune.
   */
  horsCommune: boolean;
  brevet: SchoolExamResultDto | null;
  bacGt: SchoolExamResultDto | null;
  bacPro: SchoolExamResultDto | null;
  /** Indice de position sociale ; la référence est celle du département (et du type de lycée). */
  ips: SchoolIndicatorDto | null;
  /** Élèves par division (E/S), pour le niveau de l'établissement. */
  elevesParDivision: SchoolIndicatorDto | null;
  /** Lycées professionnels : insertion des sortants (Inserjeunes), en %. */
  insertion: {
    annee: number;
    tauxEmploi6Mois: number | null;
    vaEmploi6Mois: number | null;
    tauxPoursuiteEtudes: number | null;
  } | null;
  ficheOnisep: string | null;
  siteWeb: string | null;
}

export interface NearbySchoolsDto {
  /** `rayon` autour de l'adresse, ou établissements de la `commune` analysée. */
  scope: "rayon" | "commune";
  /** Rayons de recherche en mètres (mode `rayon`). */
  rayonColleges: number;
  rayonLycees: number;
  colleges: NearbySchoolDto[];
  lycees: NearbySchoolDto[];
}

export interface MapContextDto {
  center: {
    lat: number;
    lon: number;
  };
  zoom: number;
  /** Contour de la commune si l'analyse a été lancée sur un nom de commune (type=municipality). */
  communeContour?: GeoJsonGeometryDto;
}

export interface AgeDistributionDto {
  pct0_14: number;
  pct15_29: number;
  pct30_44: number;
  pct45_59: number;
  pct60_74: number;
  pct75Plus: number;
}

export interface AggregateStatsDto {
  population: number | null;
  /** Habitants par km², sur toute la surface des IRIS du périmètre. */
  density: number | null;
  ageDistribution: AgeDistributionDto | null;
  revenuMedian: number | null;
  tauxPauvrete: number | null;
}

/**
 * Une mesure aux trois échelles de la rubrique Population.
 *
 * `iris` est le quartier consulté ; `commune` et `france` sont ses repères, agrégés
 * en rapport de sommes (jamais en moyenne de taux) et pré-calculés en base. `null`
 * signifie « donnée absente de la source à cette échelle », pas « zéro ».
 */
export interface ScopedStatsDto<T> {
  iris: T | null;
  commune: T | null;
  france: T | null;
}

/**
 * Parc de logements et statut d'occupation — INSEE, recensement 2021, maille IRIS.
 * Tous les `pct*` vont de 0 à 100, au dixième.
 */
export interface HousingStatsDto {
  logements: number | null;
  /** Dénominateur du statut d'occupation et de la répartition par nombre de pièces. */
  residencesPrincipales: number | null;
  pctProprietaires: number | null;
  /** Hors parc social : le fichier INSEE compte les HLM *dans* les locataires. */
  pctLocatairesPrives: number | null;
  pctHlm: number | null;
  pctLogesGratuitement: number | null;
  /** Rapportés au parc total, pas aux résidences principales. */
  pctVacants: number | null;
  pctResidencesSecondaires: number | null;
  /** Ne bouclent pas à 100 % : il reste les « autres logements ». */
  pctMaisons: number | null;
  pctAppartements: number | null;
  /** 1, 2, 3, 4, 5 pièces et plus. */
  pieces: (number | null)[] | null;
  /**
   * Avant 1919, 1919-45, 1946-70, 1971-90, 1991-2005, 2006-18 — rapportées aux
   * résidences principales construites avant 2019, seul périmètre que l'INSEE ventile.
   */
  epoques: (number | null)[] | null;
}

/** Emploi et qualifications — INSEE, recensement 2021, maille IRIS. */
export interface EmploymentStatsDto {
  /** Au sens du recensement (déclaratif) : pas le taux BIT, et 1 à 2 points au-dessus. */
  tauxChomage: number | null;
  tauxActivite: number | null;
  /** Actifs occupés par CSP, dans l'ordre de la nomenclature INSEE (CS1 à CS6). */
  csp: (number | null)[] | null;
  /** Bac+2 et plus, parmi les non-scolarisés de 15 ans ou plus. */
  pctDiplomesSuperieur: number | null;
  /** Sans diplôme, BEPC, CAP-BEP, Bac, Bac+2, Bac+3/4, Bac+5 et plus. */
  diplomes: (number | null)[] | null;
}

/** Ménages et familles — INSEE, recensement 2021, maille IRIS. */
export interface HouseholdsStatsDto {
  nombreMenages: number | null;
  tailleMoyenne: number | null;
  pctPersonnesSeules: number | null;
  pctCouplesSansEnfant: number | null;
  pctCouplesAvecEnfants: number | null;
  pctFamillesMonoparentales: number | null;
  /** Ménages sans famille, hors personnes seules. Complète la partition. */
  pctAutresMenages: number | null;
  /** Familles par nombre d'enfants de moins de 25 ans : 0, 1, 2, 3, 4 et plus. */
  enfantsParFamille: (number | null)[] | null;
}

export interface DemographicsAnalysisDto {
  codeIris: string;
  nomIris: string;
  nomCommune: string;
  population: number | null;
  density: number | null;
  ageDistribution: AgeDistributionDto | null;
  revenuMedian: number | null;
  tauxPauvrete: number | null;
  irisGeojson: string | null;
  communeStats: AggregateStatsDto | null;
  nationalStats: AggregateStatsDto | null;
  communeIrisCount: number;
  /**
   * Les trois axes ajoutés suivent la forme régulière `{ iris, commune, france }`,
   * là où les champs ci-dessus déplient le quartier à plat. L'irrégularité est
   * héritée : la forme plate est consommée telle quelle par la card, le PDF et le
   * narratif, et l'aligner coûterait leur réécriture pour rien de visible.
   */
  housing?: ScopedStatsDto<HousingStatsDto> | null;
  employment?: ScopedStatsDto<EmploymentStatsDto> | null;
  households?: ScopedStatsDto<HouseholdsStatsDto> | null;
}

/**
 * Mode d'analyse :
 *  - "address" : recherche par adresse précise (housenumber, street, locality)
 *  - "commune" : recherche par nom de commune (municipality)
 *
 * Détermine le comportement de plusieurs services (DVF en commune entière vs rayon,
 * affichage du contour communal sur la carte, masquage des distances de mobilité, etc.).
 */
export type AnalysisMode = "address" | "commune";

/**
 * Équipements de la commune entière (BPE 2025), en mode commune : nombre par rubrique et
 * densité pour 10 000 habitants, comparée à la France.
 */
export interface CommuneEquipmentDto {
  codeCommune: string;
  population: number;
  /** Arrondissement de Paris, Lyon ou Marseille : les nombres y sont moins sûrs. */
  isArrondissement: boolean;
  families: Array<{
    /** Clé technique de la famille ; `title` et `label` sont les libellés français. */
    key: string;
    title: string;
    rubrics: Array<{
      key: string;
      label: string;
      count: number;
      per10k: number;
      francePer10k: number | null;
      /** Concentration anormale dans l'arrondissement : la comparaison à la France est masquée. */
      locationUncertain: boolean;
    }>;
  }>;
}

/** Taxe foncière sur le bâti : taux global voté, en % de la base, hors ordures ménagères. */
export interface LocalTaxPropertyTaxDto {
  annees: number[];
  tauxGlobal: (number | null)[];
  /** Médiane des communes du département ; tout à `null` s'il en compte trop peu (Paris). */
  medianeDepartement: (number | null)[];
  medianeFrance: (number | null)[];
  /** Parts du dernier exercice. `autres` = syndicats et taxes spéciales (TSE, GEMAPI, TASA). */
  decomposition: {
    commune: number | null;
    intercommunalite: number | null;
    autres: number | null;
  };
  nomEpci: string | null;
  /** `null` : aucun taux publié, le service des déchets est financé autrement. Jamais « 0 % ». */
  teom: { taux: number; medianeFrance: number | null; medianeDepartement: number | null } | null;
}

export interface LocalTaxSecondHomesDto {
  /** Taux global de taxe d'habitation, qui ne porte plus que sur les résidences secondaires. */
  tauxTh: {
    taux: number;
    annee: number;
    medianeFrance: number | null;
    medianeDepartement: number | null;
  } | null;
  majoration: {
    appliquee: boolean;
    tauxPct: number | null;
    annee: number;
    /** Communes de France ayant voté une majoration, et leur taux médian. */
    nbCommunesFrance: number | null;
    medianeFrance: number | null;
  } | null;
  /** Commune dans le périmètre de la taxe sur les logements vacants. */
  tlv: {
    soumise: boolean;
    annee: number;
    /** Communes du périmètre, sur le total. Le département manque s'il en compte trop peu. */
    france: { nb: number; total: number } | null;
    departement: { nb: number; total: number } | null;
  } | null;
}

/** Droits de mutation : la part départementale des « frais de notaire ». */
export interface LocalTaxTransferDutyDto {
  tauxDepartemental: number;
  /** Renseigné seulement quand il est inférieur au taux courant. */
  tauxPrimoAccedant: number | null;
  /** Date de validité du barème, au format ISO. */
  valableAu: string;
  sourceUrl: string;
}

export type LocalFinanceKeyDto = "dette" | "impots" | "equipement" | "caf";

/** Comptes de la commune, en euros par habitant, sur les derniers exercices. */
export interface LocalTaxFinancesDto {
  /** Exercices couverts, croissants. */
  annees: number[];
  /** Faux quand la commune est seule dans sa strate (Paris) : la moyenne est alors elle-même. */
  strateComparable: boolean;
  indicateurs: Array<{
    cle: LocalFinanceKeyDto;
    /** Une valeur par exercice. */
    parHabitant: (number | null)[];
    /** Moyenne des communes de taille comparable ; tout à `null` si non comparable. */
    moyenneStrate: (number | null)[];
  }>;
}

/**
 * Fiscalité locale (DGFiP). Ce sont des taux : le montant d'une taxe dépend de la valeur
 * locative du logement, qui n'est pas publique. Chaque bloc peut manquer seul.
 */
export interface LocalTaxAnalysisDto {
  codeCommune: string;
  /** Chiffres de la ville entière alors que l'adresse est dans un arrondissement (PLM). */
  villeEntiere: boolean;
  codeDepartement: string;
  taxeFonciere: LocalTaxPropertyTaxDto | null;
  residencesSecondaires: LocalTaxSecondHomesDto | null;
  dmto: LocalTaxTransferDutyDto | null;
  finances: LocalTaxFinancesDto | null;
}

export interface LocationAnalysisDto {
  mode: AnalysisMode;
  address: SelectedAddressDto;
  map: MapContextDto;
  mobility: MobilityAnalysisDto;
  risks: RiskAnalysisDto;
  realEstate: RealEstateAnalysisDto;
  airQuality: AirQualityAnalysisDto;
  neighborhood: NeighborhoodAnalysisDto;
  demographics: DemographicsAnalysisDto | null;
  cadastre: CadastreAnalysisDto;
  summary: SummaryDto;
  elections?: ElectionsAnalysisDto | null;
  climate?: ClimateAnalysisDto | null;
  /** Collège de secteur (le premier, quand deux secteurs se superposent comme à Lyon). */
  schoolSector?: SchoolSectorDto | null;
  /** Écoles de secteur ; `null` hors des territoires couverts ou en mode commune. */
  primarySchoolSectors?: PrimarySchoolSectorsDto | null;
  security?: SecurityAnalysisDto | null;
  municipales?: MunicipalesAnalysisDto | null;
  localTax?: LocalTaxAnalysisDto | null;
  /** Loyers d'annonce de la commune ; `null` si la source ne la connaît pas. */
  rents?: RentAnalysisDto | null;
  energy?: EnergyAnalysisDto | null;
  /** Mode commune uniquement ; `null` en mode adresse ou si la BPE ne connaît pas le code. */
  communeEquipment?: CommuneEquipmentDto | null;
  /** Collèges et lycées alentour (ou de la commune) ; `null` si la base ne répond pas. */
  schools?: NearbySchoolsDto | null;
}
