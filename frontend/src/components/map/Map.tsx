"use client";

import { useCallback, useEffect, useRef, useState, useMemo } from "react";
import maplibregl, { Map as MapLibreMap, type StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { RISK_LAYERS, buildWmsTileUrl } from "./riskLayers";
import {
  BASE_CHOICES,
  BASE_OVERLAYS,
  IGN_PLAN_RASTER_STYLE,
  LOCATOR_BASEMAP,
  PLAN_CHOICE_ID,
  ignRasterSource,
  ignTransformRequest,
  loadIgnStyle,
  type IgnStyleName,
} from "./basemaps";
import { LayerTogglePanel } from "./RiskLayerToggle";
import type { OverlayLayerConfig } from "./RiskLayerToggle";
import type { CadastreParcelDto, DvfBuildingDto, DvfTransactionFeatureDto, FloodZoneDto, GeoJsonGeometryDto, RentAreaFeatureDto, RiskAnalysisDto } from "@/types/location-analysis";
import { useI18n } from "@/i18n/client";
import { RENT_CLASS_COLORS } from "@/components/analysis/rentsModel";

/** Exportés pour que les cartes thématiques puissent les passer en `initialLayers`. */
export const DVF_LAYER_ID = "dvf-transactions";
export const IRIS_LAYER_ID = "iris-boundary";
export const SCHOOL_SECTOR_LAYER_ID = "school-sector";
/** Loyers des communes alentour (card Loyers). Les features portent leur couleur en `fill`. */
export const RENT_LAYER_ID = "rent-areas";
/**
 * Marqueur de l'adresse analysée : le vert du logo (`--accent` dans globals.css). MapLibre
 * le dessine en SVG inline, hors de portée des variables CSS : d'où la copie ici.
 */
export const ADDRESS_MARKER_COLOR = "#4B9319";
/** Cases de la carte « Collèges et lycées » ; le secteur de collège suit la première. */
export const SCHOOLS_COLLEGES_LAYER_ID = "schools-colleges";
export const SCHOOLS_LYCEES_LAYER_ID = "schools-lycees";
const SCHOOLS_SOURCE = "schools";
/** Couleurs des points : celle des collèges reprend l'orangé du secteur qu'ils desservent. */
export const SCHOOL_COLORS = { college: "#d97706", lycee: "#7c3aed" } as const;
/**
 * Les zonages PPR d'inondation. Nommé hors de l'espace `risk-*` **exprès** : ces ids sont
 * réservés aux rasters WMS de `RISK_LAYERS`, sur lesquels `applyLayerVisibility` appelle
 * `setLayoutProperty` sans garde `getLayer`. Une couche vectorielle qui s'y glisserait
 * lèverait une erreur au premier clic.
 */
export const FLOOD_ZONES_LAYER_ID = "flood-zones";
const COMMUNE_LAYER_ID = "commune-contour";

/**
 * Zoom minimal des zonages PPR.
 *
 * Ils sont chargés sur une fenêtre de 6 km autour du lieu, donc leur bord est une **coupe
 * rectiligne** et non une limite réelle. Au zoom d'arrivée (14) la fenêtre dépasse
 * l'écran, mais en dézoomant la coupe entre dans le cadre : un liseré bleu parfaitement
 * droit se lit comme un bug de données. Même arbitrage que les créneaux d'échelle des
 * couches WMS — mieux vaut ne rien montrer que montrer une limite fausse.
 */
const FLOOD_ZONES_MINZOOM = 12;

/**
 * Les PPR publiés par leur seul périmètre (`kind: "perimeter"`) : un contour en pointillés,
 * sans aplat. Peints en bleu plein, ils teintaient en « zone inondable » des bassins
 * versants entiers, collines comprises. Calque à part parce que `line-dasharray` ne se
 * règle pas par objet.
 */
const FLOOD_PERIMETER_LAYER = `${FLOOD_ZONES_LAYER_ID}-perimeter`;
const IS_FLOOD_PERIMETER: maplibregl.FilterSpecification = ["==", ["get", "kind"], "perimeter"];
const IS_FLOOD_ZONE: maplibregl.FilterSpecification = ["!=", ["get", "kind"], "perimeter"];

/**
 * Premier calque applicatif de la pile, quelle que soit la configuration : les couches
 * de `RISK_LAYERS` sont ajoutées inconditionnellement, et en tête du bloc de
 * surcouches.
 *
 * Point d'insertion pour toute couche ajoutée après coup qui doit masquer le fond mais
 * rester **sous** nos surcouches — un fond historique opaque doit couvrir l'ortho, mais
 * surtout pas le contour de parcelle : « où était ma parcelle en 1750 » n'a de sens que
 * si le liseré reste visible par-dessus.
 */
export const FIRST_OVERLAY_LAYER_ID = RISK_LAYERS[0].id;

type LngLatBounds = [[number, number], [number, number]];

/**
 * Défaut stable pour `transports`.
 *
 * Un `= []` en valeur par défaut fabrique un tableau neuf à chaque rendu. Comme `transports`
 * est dans les dépendances de l'effet d'initialisation, la carte serait détruite et
 * reconstruite à chaque rendu du parent — et `map.remove()` annulant les requêtes de tuiles
 * en vol, la console se remplirait d'`AbortError`.
 */
const NO_TRANSPORTS: NonNullable<MapProps["transports"]> = [];

/**
 * Applique l'état des cases à cocher aux calques de la carte.
 *
 * Hors composant, pour être appelée aussi bien à l'initialisation (les couches passées en
 * `initialLayers` doivent être allumées dès la construction) qu'au fil des clics.
 */
function applyLayerVisibility(m: MapLibreMap, visibleLayers: Set<string>): void {
  for (const overlay of BASE_OVERLAYS) {
    if (!m.getLayer(overlay.id)) continue;
    m.setLayoutProperty(
      overlay.id,
      "visibility",
      visibleLayers.has(overlay.id) ? "visible" : "none",
    );
  }

  for (const layer of RISK_LAYERS) {
    m.setLayoutProperty(layer.id, "visibility", visibleLayers.has(layer.id) ? "visible" : "none");
  }

  const pairs: Array<[string, string]> = [
    [DVF_LAYER_ID, DVF_LAYER_ID],
    [IRIS_LAYER_ID, IRIS_LAYER_ID],
    [SCHOOL_SECTOR_LAYER_ID, SCHOOL_SECTOR_LAYER_ID],
    [FLOOD_ZONES_LAYER_ID, FLOOD_ZONES_LAYER_ID],
    [RENT_LAYER_ID, RENT_LAYER_ID],
  ];

  for (const [toggleId, layerPrefix] of pairs) {
    if (!m.getLayer(`${layerPrefix}-fill`)) continue;
    const visibility = visibleLayers.has(toggleId) ? "visible" : "none";
    m.setLayoutProperty(`${layerPrefix}-fill`, "visibility", visibility);
    m.setLayoutProperty(`${layerPrefix}-outline`, "visibility", visibility);
  }

  // Établissements : un calque de points par case. Le secteur de collège, quand la carte
  // montre aussi les collèges, suit leur case : c'est le même sujet.
  for (const id of [SCHOOLS_COLLEGES_LAYER_ID, SCHOOLS_LYCEES_LAYER_ID]) {
    if (m.getLayer(`${id}-points`)) {
      m.setLayoutProperty(`${id}-points`, "visibility", visibleLayers.has(id) ? "visible" : "none");
    }
  }
  if (m.getLayer(`${SCHOOLS_COLLEGES_LAYER_ID}-points`) && m.getLayer(`${SCHOOL_SECTOR_LAYER_ID}-fill`)) {
    const visibility =
      visibleLayers.has(SCHOOLS_COLLEGES_LAYER_ID) || visibleLayers.has(SCHOOL_SECTOR_LAYER_ID) ? "visible" : "none";
    m.setLayoutProperty(`${SCHOOL_SECTOR_LAYER_ID}-fill`, "visibility", visibility);
    m.setLayoutProperty(`${SCHOOL_SECTOR_LAYER_ID}-outline`, "visibility", visibility);
  }

  // Troisième calque des zonages PPR, sous la même case que leur aplat.
  if (m.getLayer(FLOOD_PERIMETER_LAYER)) {
    m.setLayoutProperty(
      FLOOD_PERIMETER_LAYER,
      "visibility",
      visibleLayers.has(FLOOD_ZONES_LAYER_ID) ? "visible" : "none",
    );
  }
}

export function computeBbox(geometry: GeoJsonGeometryDto): LngLatBounds | null {
  let minLon = Infinity;
  let minLat = Infinity;
  let maxLon = -Infinity;
  let maxLat = -Infinity;

  const visit = (coords: unknown): void => {
    if (!Array.isArray(coords)) return;
    if (typeof coords[0] === "number" && typeof coords[1] === "number") {
      const lon = coords[0] as number;
      const lat = coords[1] as number;
      if (lon < minLon) minLon = lon;
      if (lat < minLat) minLat = lat;
      if (lon > maxLon) maxLon = lon;
      if (lat > maxLat) maxLat = lat;
      return;
    }
    for (const c of coords) visit(c);
  };

  visit(geometry.coordinates);
  if (!Number.isFinite(minLon) || !Number.isFinite(minLat)) return null;
  return [
    [minLon, minLat],
    [maxLon, maxLat],
  ];
}

/** Un lieu nommé (`places`). */
export interface MapPlace {
  lat: number;
  lon: number;
  label: string;
}

/** Les écoles d'un secteur : ni le vert de l'adresse, ni les couleurs des collèges et lycées. */
const PLACE_MARKER_COLOR = "#7c3aed";

/** Un établissement sur la carte « Collèges et lycées ». */
export interface SchoolPoint {
  uai: string;
  level: "college" | "lycee";
  nom: string;
  lat: number;
  lon: number;
  distance: number;
  reussite: number | null;
  estSecteur: boolean;
}

/**
 * Cadre la carte sur le point analysé, les établissements des cases cochées et, s'il est
 * affiché, le secteur de collège. `animate` : au fil des clics, pas à l'ouverture.
 */
function fitSchools(
  m: MapLibreMap,
  schools: SchoolPoint[],
  visibleLayers: Set<string>,
  center: [number, number],
  sector: GeoJsonGeometryDto | null | undefined,
  animate: boolean,
): void {
  const points: Array<[number, number]> = [center];
  for (const s of schools) {
    const id = s.level === "college" ? SCHOOLS_COLLEGES_LAYER_ID : SCHOOLS_LYCEES_LAYER_ID;
    if (visibleLayers.has(id)) points.push([s.lon, s.lat]);
  }
  if (sector && visibleLayers.has(SCHOOLS_COLLEGES_LAYER_ID)) {
    const bbox = computeBbox(sector);
    if (bbox) points.push(bbox[0] as [number, number], bbox[1] as [number, number]);
  }
  if (points.length < 2) return;
  const lons = points.map((p) => p[0]);
  const lats = points.map((p) => p[1]);
  m.fitBounds(
    [
      [Math.min(...lons), Math.min(...lats)],
      [Math.max(...lons), Math.max(...lats)],
    ],
    // Marges inégales : le marqueur de l'adresse dépasse de 40 px au-dessus de son point, et
    // les boutons de zoom occupent le bord droit.
    { padding: { top: 52, right: 60, bottom: 36, left: 36 }, maxZoom: 16, duration: animate ? 600 : 0 },
  );
}

/** Texte inséré dans une bulle MapLibre (`setHTML`) : l'adresse vient d'une source externe. */
function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

interface MapProps {
  lat: number;
  lon: number;
  label: string;
  transports?: Array<{ lat: number; lon: number; type: string; name: string }>;
  cadastreParcel?: CadastreParcelDto | null;
  dvfTransactions?: DvfTransactionFeatureDto[];
  /** Les ventes de chaque immeuble, que la bulle d'une parcelle DVF liste toutes. */
  dvfBuildings?: DvfBuildingDto[];
  irisGeojson?: string | null;
  communeContour?: GeoJsonGeometryDto | null;
  schoolSector?: GeoJsonGeometryDto | null;
  /**
   * Lieux nommés posés en marqueurs, avec leur nom au clic : les écoles d'un secteur du
   * premier degré. Marqueurs DOM comme les transports — cette carte ne va pas dans le PDF.
   * Référence stable attendue (la carte se reconstruit quand elle change).
   */
  places?: MapPlace[];
  risks?: RiskAnalysisDto;
  /**
   * Zonages PPR d'inondation, en surcouche de la carte des risques.
   *
   * Sans valeur par défaut, et surtout pas `= []` : ce défaut fabriquerait un tableau neuf
   * à chaque rendu, donc une carte détruite et reconstruite à chaque rendu du parent —
   * exactement le piège documenté sur `NO_TRANSPORTS`.
   */
  floodZones?: FloodZoneDto[];
  /**
   * Communes alentour colorées par loyer : la couleur arrive déjà calculée dans la propriété
   * `fill` (`rentMapFeatures`). Sans valeur par défaut, pour la même raison que `floodZones`.
   */
  rentAreas?: Array<RentAreaFeatureDto & { properties: { fill: string } }>;
  /**
   * Collèges et lycées, en points, avec une case par niveau. Sans valeur par défaut, pour
   * la même raison que `floodZones` ; le parent le mémorise.
   */
  schools?: SchoolPoint[];
  onReady?: (map: MapLibreMap) => void;
  height?: string;
  showLayerToggle?: boolean;
  /**
   * Avec `showLayerToggle`, propose aussi les couches de risques (BRGM). Faux pour une carte
   * thématique dont les cases ne concernent que ses propres surcouches (établissements).
   */
  showRiskToggles?: boolean;
  /**
   * Ajoute les fonds optionnels — photo aérienne, relief LiDAR — et leurs cases.
   *
   * Séparé de `showLayerToggle` parce que les deux répondent à des questions différentes :
   * la carte de localisation veut choisir son fond sans proposer les zones de risque, que
   * la card Risques affiche déjà plus bas avec ses propres explications.
   */
  showBaseLayers?: boolean;
  /** Consigne affichée à côté du titre du panneau de calques. */
  layerToggleHint?: string;
  /**
   * Fond de carte. `standard` (numéros de rue) pour la localisation, `gris` sous les
   * couches thématiques, ou un style complet pour un fond raster — `IGN_ORTHO_RASTER_STYLE`
   * sous les cartes historiques.
   *
   * ⚠️ Un style passé en objet doit être une **constante de module**. Un littéral inline
   * fabriquerait un objet neuf à chaque rendu, donc un `baseStyle` d'identité neuve, donc
   * une carte détruite et reconstruite à chaque rendu du parent — le même piège que celui
   * documenté pour `transports` sur `NO_TRANSPORTS`.
   */
  basemap?: IgnStyleName | StyleSpecification;
  /**
   * Couches allumées au montage (`dvf-transactions`, `iris-boundary`, ids de `RISK_LAYERS`…).
   * Les cartes thématiques de l'écran d'analyse illustrent une donnée précise : leur couche
   * doit être visible d'emblée, pas derrière une case à cocher.
   */
  initialLayers?: string[];
  /**
   * Zoom d'arrivée, quand le défaut déduit du contenu ne convient pas.
   *
   * Sans contour communal ni parcelle, le défaut vaut 14 ; une parcelle le pousse à 17,
   * ce qui est trop serré pour une couche qui s'arrête au zoom 14 (Cassini).
   */
  zoom?: number;
}

export function Map({ lat, lon, label, transports = NO_TRANSPORTS, cadastreParcel, dvfTransactions, dvfBuildings, irisGeojson, communeContour, schoolSector, places, risks, floodZones, rentAreas, schools, onReady, height = "400px", showLayerToggle = true, showRiskToggles = true, showBaseLayers = false, layerToggleHint, basemap = LOCATOR_BASEMAP, initialLayers, zoom }: MapProps) {
  const { map: m } = useI18n();
  // Les infobulles sont construites dans des gestionnaires posés une fois à la création
  // de la carte : ils lisent les messages par cette ref, sans dépendre du rendu.
  const messagesRef = useRef(m);
  messagesRef.current = m;
  // Lu au clic seulement : inutile de reconstruire la carte quand il change.
  const dvfBuildingsRef = useRef(dvfBuildings);
  dvfBuildingsRef.current = dvfBuildings;
  const mapContainer = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  // `initialLayers` n'est lu qu'à l'initialisation : ensuite l'utilisateur est maître des cases.
  const [visibleLayers, setVisibleLayers] = useState<Set<string>>(() => new Set(initialLayers));
  // Lu par l'effet d'init, qui doit appliquer l'état courant sans en dépendre — en dépendre
  // reconstruirait la carte à chaque case cochée.
  const visibleLayersRef = useRef(visibleLayers);
  visibleLayersRef.current = visibleLayers;

  /**
   * Le fond retenu, déduit de la même `Set` que les calques.
   *
   * Un second état serait un doublon à tenir d'accord : c'est bien la visibilité d'un
   * raster qu'on manipule, le bouton radio n'en est que la commande. Aucun des deux
   * allumés signifie « Plan », l'état par défaut.
   */
  const baseChoice =
    BASE_OVERLAYS.find((o) => visibleLayers.has(o.id))?.id ?? PLAN_CHOICE_ID;

  const handleBaseChoice = useCallback((id: string) => {
    setVisibleLayers((prev) => {
      const next = new Set(prev);
      for (const overlay of BASE_OVERLAYS) next.delete(overlay.id);
      if (id !== PLAN_CHOICE_ID) next.add(id);
      return next;
    });
  }, []);

  const handleToggle = useCallback((layerId: string) => {
    setVisibleLayers((prev) => {
      const next = new Set(prev);
      if (next.has(layerId)) {
        next.delete(layerId);
      } else {
        next.add(layerId);
      }
      return next;
    });
  }, []);

  // La couche WMS "Zonage sismique" n'apporte rien quand le risque est faible/absent
  // (la France entière est en zone sismique 1+ : Géorisques renvoie toujours "Existant").
  const availableRiskLayers = useMemo<OverlayLayerConfig[]>(() => {
    const seismeLevel = risks?.categories.find((c) => c.code === "seisme")?.level;
    const layers: OverlayLayerConfig[] = RISK_LAYERS.filter((layer) => {
      if (layer.riskCode !== "seisme") return true;
      return seismeLevel === "modéré" || seismeLevel === "élevé";
    }).map((layer) => ({ id: layer.id, label: m.riskLayers[layer.id] ?? layer.id, color: layer.color }));

    // La case n'existe que s'il y a des zones à montrer. Une case cochable et vide se lit
    // comme « aucun risque d'inondation », alors que la couverture du Géoportail de
    // l'Urbanisme dépend des servitudes effectivement téléversées par chaque département.
    // L'absence est dite par la consigne du panneau, pas par une case morte.
    if (floodZones?.length) {
      const hasZones = floodZones.some((zone) => zone.kind !== "perimeter");
      layers.push({
        id: FLOOD_ZONES_LAYER_ID,
        label: hasZones ? m.floodZonesLayer : m.floodPerimeterLayer,
        color: "#3498db",
      });
    }
    return layers;
  }, [risks, floodZones, m]);

  const overlayLayers = useMemo<OverlayLayerConfig[]>(() => {
    const layers: OverlayLayerConfig[] = [];
    if (dvfTransactions?.length) {
      layers.push({ id: DVF_LAYER_ID, label: m.overlays.dvf, color: "#eab308" });
    }
    if (irisGeojson) {
      layers.push({ id: IRIS_LAYER_ID, label: m.overlays.iris, color: "#8b5cf6" });
    }
    if (schools?.length) {
      // Le secteur de collège n'a pas sa propre case ici : il suit celle des collèges.
      if (schools.some((s) => s.level === "college")) {
        layers.push({ id: SCHOOLS_COLLEGES_LAYER_ID, label: m.overlays.colleges, color: SCHOOL_COLORS.college });
      }
      if (schools.some((s) => s.level === "lycee")) {
        layers.push({ id: SCHOOLS_LYCEES_LAYER_ID, label: m.overlays.lycees, color: SCHOOL_COLORS.lycee });
      }
    } else if (schoolSector) {
      layers.push({ id: SCHOOL_SECTOR_LAYER_ID, label: m.overlays.schoolSector, color: "#d97706" });
    }
    if (rentAreas?.length) {
      layers.push({ id: RENT_LAYER_ID, label: m.overlays.rents, color: RENT_CLASS_COLORS[RENT_CLASS_COLORS.length - 1] });
    }
    return layers;
  }, [dvfTransactions, irisGeojson, schoolSector, rentAreas, schools, m]);

  // Le style IGN est chargé à part : c'est un fetch (~288 Ko), mutualisé entre les cartes
  // de la page par le cache de `loadIgnStyle`. Tant qu'il n'est pas là, la carte n'est pas
  // construite — d'où le garde dans l'effet d'init ci-dessous.
  const [baseStyle, setBaseStyle] = useState<StyleSpecification | null>(null);

  useEffect(() => {
    // Style déjà constitué (fond raster) : rien à charger. Le clone est celui que fait
    // `loadIgnStyle` sur sa branche : l'init étale `baseStyle.sources`, et sans lui les
    // objets de source seraient partagés par référence entre toutes les cartes de la page.
    if (typeof basemap !== "string") {
      setBaseStyle(structuredClone(basemap));
      return;
    }

    let cancelled = false;

    loadIgnStyle(basemap)
      .then((style) => {
        if (!cancelled) setBaseStyle(style);
      })
      .catch((error) => {
        // Repli sur le Plan IGN en raster : même cartographie, aucun fetch de style.
        // On ne retombe volontairement pas sur OSM, dont l'usage en production est
        // contraire à la tile usage policy de l'OSMF.
        console.error("[Map] style IGN indisponible, repli sur le raster:", error);
        if (!cancelled) setBaseStyle(IGN_PLAN_RASTER_STYLE);
      });

    return () => {
      cancelled = true;
    };
  }, [basemap]);

  // Initialize map
  useEffect(() => {
    if (!mapContainer.current || !baseStyle) return;

    // Fonds optionnels (photo, relief). En tête des surcouches : ils doivent masquer le
    // plan vectoriel, mais surtout pas le contour de parcelle ni les zones de risque, qui
    // n'auraient plus de sens sous une image opaque.
    const baseOverlaySources: Record<string, maplibregl.SourceSpecification> = {};
    const baseOverlayLayers: maplibregl.LayerSpecification[] = [];

    if (showBaseLayers) {
      for (const overlay of BASE_OVERLAYS) {
        baseOverlaySources[overlay.id] = ignRasterSource(overlay.layer, {
          format: overlay.format,
          maxzoom: overlay.maxzoom,
        });
        baseOverlayLayers.push({
          id: overlay.id,
          type: "raster",
          source: overlay.id,
          paint: { "raster-opacity": overlay.opacity },
          layout: { visibility: "none" },
        });
      }
    }

    // Build WMS sources and layers
    const wmsSources: Record<string, maplibregl.SourceSpecification> = {};
    const wmsLayers: maplibregl.LayerSpecification[] = [];

    for (const layer of RISK_LAYERS) {
      // `minzoom` / `maxzoom` : le créneau d'échelle du serveur, cf. `RiskLayerConfig`.
      // Sans eux l'aplat s'évanouissait en zoom serré, le serveur répondant des tuiles
      // transparentes en 200 hors de son créneau.
      wmsSources[layer.id] = {
        type: "raster",
        tiles: [buildWmsTileUrl(layer)],
        tileSize: 256,
        minzoom: layer.minzoom,
        maxzoom: layer.maxzoom,
      };
      wmsLayers.push({
        id: layer.id,
        type: "raster",
        source: layer.id,
        paint: { "raster-opacity": 0.5 },
        layout: { visibility: "none" },
      });
    }

    // Loyers des communes alentour : un aplat par commune, contour épais pour la commune analysée.
    const rentSources: Record<string, maplibregl.SourceSpecification> = {};
    const rentLayers: maplibregl.LayerSpecification[] = [];
    if (rentAreas?.length) {
      rentSources[RENT_LAYER_ID] = {
        type: "geojson",
        data: { type: "FeatureCollection", features: rentAreas as unknown as GeoJSON.Feature[] },
      };
      rentLayers.push(
        {
          id: `${RENT_LAYER_ID}-fill`,
          type: "fill",
          source: RENT_LAYER_ID,
          paint: { "fill-color": ["get", "fill"], "fill-opacity": 0.7 },
          layout: { visibility: "none" },
        },
        {
          id: `${RENT_LAYER_ID}-outline`,
          type: "line",
          source: RENT_LAYER_ID,
          paint: {
            "line-color": "#1f2937",
            "line-width": ["case", ["get", "courante"], 2.5, 0.6],
          },
          layout: { visibility: "none" },
        },
      );
    }

    // Build DVF transaction sources and layers
    const dvfSources: Record<string, maplibregl.SourceSpecification> = {};
    const dvfLayers: maplibregl.LayerSpecification[] = [];

    if (dvfTransactions?.length) {
      dvfSources[DVF_LAYER_ID] = {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: dvfTransactions as unknown as GeoJSON.Feature[],
        },
      };
      dvfLayers.push(
        {
          id: `${DVF_LAYER_ID}-fill`,
          type: "fill",
          source: DVF_LAYER_ID,
          paint: {
            "fill-color": [
              "interpolate",
              ["linear"],
              ["get", "pricePerSqm"],
              2000, "#22c55e",
              5000, "#eab308",
              10000, "#ef4444",
            ],
            "fill-opacity": 0.5,
          },
          layout: { visibility: "none" },
        },
        {
          id: `${DVF_LAYER_ID}-outline`,
          type: "line",
          source: DVF_LAYER_ID,
          paint: {
            "line-color": "#374151",
            "line-width": 1,
          },
          layout: { visibility: "none" },
        },
      );
    }

    // Build cadastre source if available
    const cadastreSources: Record<string, maplibregl.SourceSpecification> = {};
    const cadastreLayers: maplibregl.LayerSpecification[] = [];

    if (cadastreParcel?.geometry) {
      cadastreSources["cadastre-parcel"] = {
        type: "geojson",
        data: {
          type: "Feature",
          geometry: cadastreParcel.geometry as GeoJSON.Geometry,
          properties: {
            section: cadastreParcel.section,
            numero: cadastreParcel.numero,
            contenance: cadastreParcel.contenance,
          },
        },
      };
      cadastreLayers.push(
        {
          id: "cadastre-parcel-fill",
          type: "fill",
          source: "cadastre-parcel",
          paint: {
            "fill-color": "#0066cc",
            "fill-opacity": 0.15,
          },
        },
        {
          // Liseré blanc sous le contour : sur le Plan IGN, un trait bleu seul se confond avec
          // les bordures de bâti et les filets de voirie. Le halo détache la parcelle du fond.
          id: "cadastre-parcel-casing",
          type: "line",
          source: "cadastre-parcel",
          paint: {
            "line-color": "#ffffff",
            "line-width": 6,
            "line-opacity": 0.9,
          },
        },
        {
          id: "cadastre-parcel-outline",
          type: "line",
          source: "cadastre-parcel",
          paint: {
            "line-color": "#0066cc",
            "line-width": 3,
          },
        },
      );
    }

    // Build commune contour source (always visible when provided)
    const communeSources: Record<string, maplibregl.SourceSpecification> = {};
    const communeLayers: maplibregl.LayerSpecification[] = [];

    if (communeContour) {
      communeSources[COMMUNE_LAYER_ID] = {
        type: "geojson",
        data: {
          type: "Feature",
          geometry: communeContour as GeoJSON.Geometry,
          properties: {},
        },
      };
      communeLayers.push(
        {
          id: `${COMMUNE_LAYER_ID}-fill`,
          type: "fill",
          source: COMMUNE_LAYER_ID,
          paint: {
            "fill-color": "#2563eb",
            "fill-opacity": 0.1,
          },
        },
        {
          id: `${COMMUNE_LAYER_ID}-outline`,
          type: "line",
          source: COMMUNE_LAYER_ID,
          paint: {
            "line-color": "#1d4ed8",
            "line-width": 2,
          },
        },
      );
    }

    // Build IRIS source if available
    const irisSources: Record<string, maplibregl.SourceSpecification> = {};
    const irisLayers: maplibregl.LayerSpecification[] = [];

    // Build school sector source if available (toggleable polygon)
    const schoolSectorSources: Record<string, maplibregl.SourceSpecification> = {};
    const schoolSectorLayers: maplibregl.LayerSpecification[] = [];

    if (schoolSector) {
      schoolSectorSources[SCHOOL_SECTOR_LAYER_ID] = {
        type: "geojson",
        data: {
          type: "Feature",
          geometry: schoolSector as GeoJSON.Geometry,
          properties: {},
        },
      };
      schoolSectorLayers.push(
        {
          id: `${SCHOOL_SECTOR_LAYER_ID}-fill`,
          type: "fill",
          source: SCHOOL_SECTOR_LAYER_ID,
          paint: {
            "fill-color": "#f59e0b",
            "fill-opacity": 0.15,
          },
          layout: { visibility: "none" },
        },
        {
          id: `${SCHOOL_SECTOR_LAYER_ID}-outline`,
          type: "line",
          source: SCHOOL_SECTOR_LAYER_ID,
          paint: {
            "line-color": "#d97706",
            "line-width": 2,
          },
          layout: { visibility: "none" },
        },
      );
    }

    // Établissements : un point par collège ou lycée, cerclé de noir s'il est le collège de
    // secteur. Dessinés dans le canvas, et non en marqueurs DOM, pour figurer aussi dans
    // les captures (PDF).
    const schoolSources: Record<string, maplibregl.SourceSpecification> = {};
    const schoolLayers: maplibregl.LayerSpecification[] = [];

    if (schools?.length) {
      schoolSources[SCHOOLS_SOURCE] = {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: schools.map((s) => ({
            type: "Feature",
            geometry: { type: "Point", coordinates: [s.lon, s.lat] },
            properties: { uai: s.uai, level: s.level, nom: s.nom, distance: s.distance, reussite: s.reussite ?? -1, secteur: s.estSecteur },
          })),
        },
      };
      for (const [id, level] of [
        [SCHOOLS_COLLEGES_LAYER_ID, "college"],
        [SCHOOLS_LYCEES_LAYER_ID, "lycee"],
      ] as const) {
        schoolLayers.push({
          id: `${id}-points`,
          type: "circle",
          source: SCHOOLS_SOURCE,
          filter: ["==", ["get", "level"], level],
          paint: {
            "circle-color": SCHOOL_COLORS[level],
            "circle-radius": ["case", ["get", "secteur"], 9, 6.5],
            "circle-stroke-color": ["case", ["get", "secteur"], "#1f2937", "#ffffff"],
            "circle-stroke-width": ["case", ["get", "secteur"], 3, 1.5],
          },
          layout: { visibility: "none" },
        });
      }
    }

    // Les zonages PPR d'inondation : une seule source, un `Feature` par assiette, parce
    // que le nom du plan doit rester attaché à sa géométrie pour la popup. Les fusionner
    // en une géométrie unique rendrait l'aplat plus léger mais muet.
    const floodZoneSources: Record<string, maplibregl.SourceSpecification> = {};
    const floodZoneLayers: maplibregl.LayerSpecification[] = [];

    if (floodZones?.length) {
      floodZoneSources[FLOOD_ZONES_LAYER_ID] = {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: floodZones.map((zone) => ({
            type: "Feature" as const,
            geometry: zone.geometry as GeoJSON.Geometry,
            properties: { label: zone.label, kind: zone.kind },
          })),
        },
      };
      floodZoneLayers.push(
        {
          id: `${FLOOD_ZONES_LAYER_ID}-fill`,
          type: "fill",
          source: FLOOD_ZONES_LAYER_ID,
          filter: IS_FLOOD_ZONE,
          minzoom: FLOOD_ZONES_MINZOOM,
          paint: {
            "fill-color": "#3498db",
            "fill-opacity": 0.3,
          },
          layout: { visibility: "none" },
        },
        {
          id: `${FLOOD_ZONES_LAYER_ID}-outline`,
          type: "line",
          source: FLOOD_ZONES_LAYER_ID,
          filter: IS_FLOOD_ZONE,
          minzoom: FLOOD_ZONES_MINZOOM,
          paint: {
            "line-color": "#1f6fb2",
            "line-width": 1.5,
          },
          layout: { visibility: "none" },
        },
        {
          id: FLOOD_PERIMETER_LAYER,
          type: "line",
          source: FLOOD_ZONES_LAYER_ID,
          filter: IS_FLOOD_PERIMETER,
          minzoom: FLOOD_ZONES_MINZOOM,
          paint: {
            "line-color": "#1f6fb2",
            "line-width": 2,
            "line-dasharray": [3, 2],
          },
          layout: { visibility: "none" },
        },
      );
    }

    if (irisGeojson) {
      try {
        const geom = JSON.parse(irisGeojson);
        irisSources[IRIS_LAYER_ID] = {
          type: "geojson",
          data: {
            type: "Feature",
            geometry: geom,
            properties: {},
          },
        };
        irisLayers.push(
          {
            id: `${IRIS_LAYER_ID}-fill`,
            type: "fill",
            source: IRIS_LAYER_ID,
            paint: {
              "fill-color": "#8b5cf6",
              "fill-opacity": 0.1,
            },
            layout: { visibility: "none" },
          },
          {
            id: `${IRIS_LAYER_ID}-outline`,
            type: "line",
            source: IRIS_LAYER_ID,
            paint: {
              "line-color": "#8b5cf6",
              "line-width": 2,
              "line-dasharray": [4, 2],
            },
            layout: { visibility: "none" },
          },
        );
      } catch {
        // Invalid GeoJSON, skip
      }
    }

    // Nos couches se posent **au-dessus de toute la géométrie du fond** (voirie, bâti, hydro)
    // mais **sous les libellés**, pour que toponymes et numéros de rue restent lisibles.
    //
    // On ne peut pas viser le *premier* calque symbol : dans `PLAN.IGN/standard` il arrive dès
    // l'index 51 sur 425 (une cote de courbe de niveau), ce qui enterrait la parcelle sous le
    // bâti (index ~122) et la voirie. On vise donc la fin de la géométrie : le dernier calque
    // non-symbol. Seuls 15 libellés mineurs passent alors dessous, contre 374 calques avant.
    // (`sans_toponymes` n'a aucun symbol : l'insertion tombe naturellement à la fin.)
    const overlaySpecs: maplibregl.LayerSpecification[] = [
      ...baseOverlayLayers,
      ...wmsLayers,
      // Juste après les aléas raster : les zonages PPR sont de même nature — une emprise
      // de risque — et doivent donc rester sous les surcouches qui désignent un objet
      // précis (transaction, quartier, parcelle), lesquelles se liraient mal sous un aplat.
      ...floodZoneLayers,
      // Aplats communaux : sous tout ce qui désigne un objet plus précis.
      ...rentLayers,
      ...dvfLayers,
      ...irisLayers,
      ...schoolSectorLayers,
      ...schoolLayers,
      ...communeLayers,
      ...cadastreLayers, // cadastre on top of DVF
    ];

    const layers = [...baseStyle.layers];
    let lastGeometryIndex = -1;
    for (let i = layers.length - 1; i >= 0; i--) {
      if (layers[i].type !== "symbol") {
        lastGeometryIndex = i;
        break;
      }
    }
    layers.splice(lastGeometryIndex + 1, 0, ...overlaySpecs);

    map.current = new maplibregl.Map({
      container: mapContainer.current,
      preserveDrawingBuffer: true,
      locale: messagesRef.current.controls,
      transformRequest: ignTransformRequest,
      style: {
        ...baseStyle,
        sources: {
          ...baseStyle.sources,
          ...baseOverlaySources,
          ...wmsSources,
          ...floodZoneSources,
          ...rentSources,
          ...dvfSources,
          ...irisSources,
          ...schoolSectorSources,
          ...schoolSources,
          ...communeSources,
          ...cadastreSources,
        },
        layers,
      },
      center: [lon, lat],
      zoom: zoom ?? (communeContour ? 10 : cadastreParcel ? 17 : 14),
    });

    // Les calques naissent en `visibility: none` : c'est ici qu'`initialLayers` prend effet.
    // Le faire depuis l'effet de synchronisation ne marcherait pas — ses dépendances n'ont
    // pas bougé entre le rendu sans carte et celui où elle existe, il ne se relancerait pas.
    {
      const m = map.current;
      m.once("style.load", () => applyLayerVisibility(m, visibleLayersRef.current));
    }

    /**
     * Une tuile illisible ne doit pas remonter en dizaines d'erreurs de console.
     *
     * Les WMS publics tombent en panne sans prévenir, et MapServer sert ses messages
     * d'erreur en `HTTP 200 / text/html` : MapLibre les décode comme des images et lève
     * une `InvalidStateError` **par tuile**, soit des dizaines de lignes pour une seule
     * case cochée. C'est ainsi que la panne du mapfile `risques` de Géorisques s'est
     * manifestée (voir `riskLayers.ts`).
     *
     * On garde une trace par source — un calque silencieusement vide est un piège pour le
     * prochain qui le déboguera — mais une seule, en `warn` : la carte continue de
     * fonctionner sans ce calque.
     *
     * Les erreurs sans `sourceId` (style, sprite, glyphs) sont relayées telles quelles :
     * MapLibre ne les écrit en console que s'il n'a **aucun** écouteur `error`, si bien
     * qu'installer celui-ci les rendrait muettes.
     */
    {
      const sourcesEnErreur = new Set<string>();
      map.current.on("error", (e) => {
        const sourceId = (e as { sourceId?: string }).sourceId;
        if (!sourceId) {
          console.error(e.error);
          return;
        }
        if (sourcesEnErreur.has(sourceId)) return;
        sourcesEnErreur.add(sourceId);
        console.warn(`Carte : la source « ${sourceId} » ne répond pas correctement.`, e.error);
      });
    }

    // Add navigation controls
    map.current.addControl(new maplibregl.NavigationControl(), "top-right");

    onReadyRef.current?.(map.current);

    // Pas de marker en mode commune — le contour est l'élément central
    if (communeContour) {
      const bbox = computeBbox(communeContour);
      if (bbox) {
        map.current.fitBounds(bbox, { padding: 24, duration: 0 });
      }
    } else {
      new maplibregl.Marker({ color: ADDRESS_MARKER_COLOR })
        .setLngLat([lon, lat])
        .setPopup(new maplibregl.Popup().setText(label))
        .addTo(map.current);

      // Le secteur est le sujet de sa carte, pas une surcouche : il doit tenir dans le cadre.
      // Le zoom 14 par défaut couvre ~3 km, ce qui suffit en ville mais coupe un secteur rural.
      // Sur la carte des établissements, c'est `fitSchools` qui cadre (plus bas).
      // Les lieux nommés (écoles d'un secteur) entrent dans le cadre : un secteur d'école
      // partagé n'est parfois qu'un pâté de maisons, loin des écoles qu'il dessert.
      if (schoolSector && !schools?.length) {
        const sectorBox = computeBbox(schoolSector);
        if (sectorBox) {
          const bbox: [[number, number], [number, number]] = [[...sectorBox[0]], [...sectorBox[1]]];
          for (const place of places ?? []) {
            bbox[0] = [Math.min(bbox[0][0], place.lon), Math.min(bbox[0][1], place.lat)];
            bbox[1] = [Math.max(bbox[1][0], place.lon), Math.max(bbox[1][1], place.lat)];
          }
          const m = map.current;
          m.fitBounds(bbox, { padding: 40, duration: 0 });
          // Monté en différé (LazyMap), le conteneur n'a pas toujours sa largeur définitive
          // à la construction : redimensionner et recadrer une fois la carte chargée.
          m.once("load", () => {
            m.resize();
            m.fitBounds(bbox, { padding: 40, duration: 0 });
          });
        }
      }
    }

    if (!communeContour) {
      places?.forEach((place) => {
        new maplibregl.Marker({ color: PLACE_MARKER_COLOR, scale: 0.8 })
          .setLngLat([place.lon, place.lat])
          .setPopup(new maplibregl.Popup().setText(place.label))
          .addTo(map.current!);
      });
    }

    // Pas de markers transport en mode commune
    // (ils seraient tous empilés sur le centroïde, sans valeur informative)
    if (!communeContour) {
      transports.forEach((transport) => {
        const markerColor = transport.type === "train" ? "#ff6b6b" : "#ffc107";
        const marker = new maplibregl.Marker({ color: markerColor });
        marker.setLngLat([transport.lon, transport.lat]);
        marker.setPopup(new maplibregl.Popup().setText(`${transport.type}: ${transport.name}`));
        marker.addTo(map.current!);
      });
    }

    // Établissements : cadrer sur ceux des cases cochées, nommer l'établissement au clic.
    if (schools?.length) {
      const m = map.current;
      fitSchools(m, schools, visibleLayersRef.current, [lon, lat], schoolSector, false);
      // Recadrer une fois la carte chargée : monté en différé (LazyMap), le conteneur n'a
      // pas toujours sa largeur définitive à la construction, et sur téléphone le premier
      // cadrage coupait des établissements.
      m.once("load", () => {
        m.resize();
        fitSchools(m, schools, visibleLayersRef.current, [lon, lat], schoolSector, false);
      });
      for (const id of [SCHOOLS_COLLEGES_LAYER_ID, SCHOOLS_LYCEES_LAYER_ID]) {
        const layerId = `${id}-points`;
        m.on("click", layerId, (e) => {
          const props = e.features?.[0]?.properties;
          if (!props) return;
          const reussite = Number(props.reussite);
          const popup = messagesRef.current.schoolPopup({
            nom: String(props.nom),
            distance: Number(props.distance),
            reussite: reussite >= 0 ? reussite : null,
            secteur: props.secteur === true || props.secteur === "true",
          });
          const html = document.createElement("div");
          const title = document.createElement("strong");
          title.textContent = popup.title;
          html.append(title, ...popup.lines.flatMap((line) => [document.createElement("br"), line]));
          new maplibregl.Popup().setLngLat(e.lngLat).setDOMContent(html).addTo(m);
        });
        m.on("mouseenter", layerId, () => {
          m.getCanvas().style.cursor = "pointer";
        });
        m.on("mouseleave", layerId, () => {
          m.getCanvas().style.cursor = "";
        });
      }
    }

    // Loyers : nommer la commune et son loyer au clic.
    if (rentAreas?.length) {
      const m = map.current;
      m.on("click", `${RENT_LAYER_ID}-fill`, (e) => {
        const props = e.features?.[0]?.properties;
        if (!props) return;
        const popup = messagesRef.current.rentPopup({
          nom: String(props.nom),
          loyerM2: Number(props.loyerM2),
          groupe: props.niveau !== "commune",
        });
        new maplibregl.Popup()
          .setLngLat(e.lngLat)
          .setHTML(`<strong>${popup.title}</strong><br/>${popup.lines.join("<br/>")}`)
          .addTo(m);
      });
      m.on("mouseenter", `${RENT_LAYER_ID}-fill`, () => {
        m.getCanvas().style.cursor = "pointer";
      });
      m.on("mouseleave", `${RENT_LAYER_ID}-fill`, () => {
        m.getCanvas().style.cursor = "";
      });
    }

    // DVF popup on click
    if (dvfTransactions?.length) {
      const m = map.current;
      m.on("click", `${DVF_LAYER_ID}-fill`, (e) => {
        if (!e.features?.length) return;
        // Une parcelle = un immeuble : la bulle liste toutes ses ventes, lues par sa clé.
        const key = String(e.features[0].properties.buildingKey);
        const building = dvfBuildingsRef.current?.find((b) => b.key === key);
        if (!building?.sales.length) return;
        const years = building.sales.map((s) => Number(s.date.slice(0, 4)));
        const popup = messagesRef.current.dvfPopup({
          address: building.building?.address ?? null,
          salesCount: building.sales.length,
          from: Math.min(...years),
          to: Math.max(...years),
          medianPricePerSqm: building.medianPricePerSqm,
          sales: building.sales,
        });
        // Les ventes en tableau : une ligne par vente, des colonnes alignées, aucune coupure
        // au milieu d'un prix (« 5 638 / €/m² »).
        const table = popup.rows.length
          ? `<table class="dvf-popup-sales">${popup.rows
              .map((cells) => `<tr>${cells.map((c, i) => `<td${i >= 2 ? ' class="num"' : ""}>${escapeHtml(c)}</td>`).join("")}</tr>`)
              .join("")}</table>`
          : "";
        const html = `<strong>${escapeHtml(popup.title)}</strong><br/>${popup.lines.map(escapeHtml).join("<br/>")}${table}`;
        new maplibregl.Popup({ className: "dvf-popup", maxWidth: "460px" })
          .setLngLat(e.lngLat)
          .setHTML(html)
          .addTo(m);
      });
      m.on("mouseenter", `${DVF_LAYER_ID}-fill`, () => {
        m.getCanvas().style.cursor = "pointer";
      });
      m.on("mouseleave", `${DVF_LAYER_ID}-fill`, () => {
        m.getCanvas().style.cursor = "";
      });
    }

    // Nommer le plan au clic : un aplat bleu ne dit pas *lequel* des PPR concerne le lieu,
    // et c'est précisément ce que le lecteur doit pouvoir aller vérifier.
    if (floodZones?.length) {
      const m = map.current;
      m.on("click", `${FLOOD_ZONES_LAYER_ID}-fill`, (e) => {
        if (!e.features?.length) return;
        const labels = [...new Set(e.features.map((f) => String(f.properties?.label ?? "")))]
          .filter(Boolean)
          .map((l) => `<div>${l}</div>`)
          .join("");
        new maplibregl.Popup()
          .setLngLat(e.lngLat)
          .setHTML(`<strong>${messagesRef.current.floodZonePopupTitle}</strong>${labels}`)
          .addTo(m);
      });
      // Le périmètre n'a pas d'aplat : seul son trait répond au clic.
      m.on("click", FLOOD_PERIMETER_LAYER, (e) => {
        const label = String(e.features?.[0]?.properties?.label ?? "");
        new maplibregl.Popup()
          .setLngLat(e.lngLat)
          .setHTML(
            `<strong>${messagesRef.current.floodPerimeterPopup.title}</strong>${label ? `<div>${label}</div>` : ""}` +
              `<div>${messagesRef.current.floodPerimeterPopup.note}</div>`,
          )
          .addTo(m);
      });
      for (const layerId of [`${FLOOD_ZONES_LAYER_ID}-fill`, FLOOD_PERIMETER_LAYER]) {
        m.on("mouseenter", layerId, () => {
          m.getCanvas().style.cursor = "pointer";
        });
        m.on("mouseleave", layerId, () => {
          m.getCanvas().style.cursor = "";
        });
      }
    }

    return () => {
      if (map.current) {
        map.current.remove();
        map.current = null;
      }
    };
  }, [baseStyle, lat, lon, label, transports, cadastreParcel, dvfTransactions, irisGeojson, communeContour, schoolSector, places, floodZones, rentAreas, schools, zoom]);

  // Répercute les clics sur les cases. Le cas « la carte n'existe pas encore » est traité par
  // l'effet d'init lui-même, pas ici : cet effet ne se relancerait pas, ses dépendances ne
  // bougeant pas entre le rendu sans carte et celui où elle apparaît.
  useEffect(() => {
    const m = map.current;
    if (!m) return;

    if (m.isStyleLoaded()) {
      applyLayerVisibility(m, visibleLayers);
      // Cocher « Lycées » élargit le cadre à leur rayon ; décocher le resserre.
      if (schools?.length) fitSchools(m, schools, visibleLayers, [lon, lat], schoolSector, true);
    } else {
      const handler = () => applyLayerVisibility(m, visibleLayers);
      m.once("style.load", handler);
      return () => {
        m.off("style.load", handler);
      };
    }
    // `schools`, `lat`, `lon` et `schoolSector` ne bougent pas sans recréer la carte : seul
    // un clic sur une case doit relancer cet effet.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleLayers]);

  return (
    <div className="map-wrapper">
      <div
        ref={mapContainer}
        className="map-container"
        style={{
          width: "100%",
          height,
          borderRadius: "8px",
          overflow: "hidden",
        }}
      />
      {(showLayerToggle || showBaseLayers) && (
        <LayerTogglePanel
          riskLayers={showLayerToggle && showRiskToggles ? availableRiskLayers : []}
          overlayLayers={showLayerToggle ? overlayLayers : []}
          baseChoices={
            showBaseLayers ? BASE_CHOICES.map((c) => ({ id: c.id, label: m.basemaps[c.id] ?? c.id })) : []
          }
          titles={m.layerPanel}
          baseChoice={baseChoice}
          onBaseChoice={handleBaseChoice}
          visibleLayers={visibleLayers}
          onToggle={handleToggle}
          hint={layerToggleHint}
        />
      )}
    </div>
  );
}
