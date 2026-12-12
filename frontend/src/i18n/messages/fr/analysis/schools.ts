import type { SchoolOfferCodeDto, SchoolVoieDto } from "@/types/location-analysis";
import { createFormat } from "../../../format";

const f = createFormat("fr");

/** « 650 m », « 1,2 km ». */
const distance = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${f.decimal(m / 1000, 1)} km`);

/** Valeur ajoutée signée : « +3 », « −2 », « 0 ». Le signe moins typographique, pas le trait d'union. */
const signed = (v: number) => (v > 0 ? `+${f.decimal(v, 1)}` : v < 0 ? `−${f.decimal(-v, 1)}` : "0");

/** Section « Enseignement » : carte des établissements, card Collèges, card Lycées. */
export const schools = {
  /** Carte en tête de chaque card : la ligne de tête dit déjà ce qu'elle montre. */
  map: {
    hint: "Cliquez sur un point pour afficher l'établissement et sa réussite à l'examen.",
    sectorHint:
      "La zone colorée est le secteur du collège cerclé de noir : toutes les adresses qu'elle contient y sont rattachées.",
  },
  titles: { college: "Collèges", lycee: "Lycées" },
  /** Card « Écoles de secteur » (Paris), en tête de la section. */
  primary: {
    title: "Écoles de secteur",
    lead: "Les écoles publiques auxquelles l'adresse est rattachée, selon la carte scolaire de la Ville de Paris.",
    levels: { maternelle: "Maternelle", elementaire: "Élémentaire" },
    /** Une école se désigne par son type, puis son nom propre quand elle en a un. */
    schoolName: (type: "maternelle" | "elementaire" | "polyvalente", nom: string | null) =>
      ({
        maternelle: "École maternelle",
        elementaire: "École élémentaire",
        polyvalente: "École maternelle et élémentaire",
      })[type] + (nom ? ` ${nom}` : ""),
    /** Sous un niveau dont le secteur regroupe plusieurs écoles. */
    shared: (count: number) =>
      `Secteur partagé entre ${count} écoles : la mairie d'arrondissement affecte l'enfant dans l'une d'elles.`,
    /** Niveau sans secteur connu à cette adresse, quand l'autre en a un. */
    missing: (level: "maternelle" | "elementaire") =>
      `Aucun secteur ${level === "maternelle" ? "de maternelle" : "d'élémentaire"} connu à cette adresse.`,
    /** Choix du secteur montré par la carte. */
    mapChoice: "Secteur affiché",
    mapHint: "La zone colorée est le secteur : toutes les adresses qu'elle contient sont rattachées aux écoles marquées sur la carte.",
    note: (annee: string | null) =>
      `Carte scolaire de la Ville de Paris${annee ? `, rentrée ${annee}` : ""} ; adresses des écoles : annuaire de l'Éducation nationale. ` +
      "L'inscription se fait à la mairie d'arrondissement, qui peut accorder une dérogation.",
    /** Fiche PDF : une ligne par niveau. */
    pdfLine: (names: string[]) => names.join(" ou "),
  },
  /** Ligne de tête de chaque card. */
  lead: (level: "college" | "lycee", count: number, rayon: number) => {
    const noun = level === "college" ? (count > 1 ? "collèges" : "collège") : count > 1 ? "lycées" : "lycée";
    return `${count} ${noun} à moins de ${distance(rayon)} ou parmi les plus proches.`;
  },
  /** Mode commune : ceux de la commune, puis, s'il en manque, les plus proches hors commune. */
  leadCommune: (level: "college" | "lycee", inside: number, outside: number) => {
    const noun = (n: number) => (level === "college" ? (n > 1 ? "collèges" : "collège") : n > 1 ? "lycées" : "lycée");
    const plusProche = (n: number) => (n > 1 ? `les ${n} plus proches` : "le plus proche");
    if (outside === 0) return `${inside} ${noun(inside)} dans la commune.`;
    if (inside === 0) return `Aucun ${noun(1)} dans la commune ; ${plusProche(outside)} hors de la commune :`;
    return `${inside} ${noun(inside)} dans la commune, et ${plusProche(outside)} hors de la commune.`;
  },
  /** Sous le nom d'un établissement pris hors de la commune analysée. */
  outside: (commune: string | null, dist: number) =>
    `${commune ? `À ${commune}, ` : "Hors de la commune, "}${distance(dist)} du centre`,
  /** Entre un terme et sa définition : le français met une espace avant les deux-points. */
  labelSeparator: " : ",
  /** Bouton qui déplie les définitions, sur téléphone seulement. */
  explainToggle: { show: "Comment lire ce tableau", hide: "Masquer les explications" },
  /** Définitions affichées au-dessus de chaque tableau : terme, puis explication. */
  explain: (level: "college" | "lycee") => [
    {
      term: "Valeur ajoutée",
      definition:
        `écart, en points, entre la réussite ${level === "college" ? "au brevet" : "au bac"} de l'établissement et celle qu'on attendait de ses élèves, compte tenu de leur âge, de leur milieu social et de leur niveau ${level === "college" ? "à l'entrée en 6e" : "au brevet"}. ` +
        "+3 : il fait réussir mieux que prévu ; −3 : moins bien ; 0 : comme attendu. C'est ce qui mesure l'apport de l'établissement, plus que le taux de réussite brut.",
    },
    {
      term: "IPS",
      definition:
        "indice de position sociale des élèves, calculé d'après la profession de leurs parents. Autour de 100 en moyenne nationale ; plus il est élevé, plus le public est favorisé. Il décrit le recrutement, pas la qualité de l'enseignement.",
    },
    {
      term: "dép.",
      definition:
        level === "college"
          ? "moyenne des collèges du département."
          : "moyenne des lycées du même type dans le département — général et technologique, ou professionnel ; un lycée professionnel se compare aux lycées professionnels.",
    },
  ],
  /** Défini sous les autres termes quand le tableau compte au moins une valeur absente. */
  explainNotPublished: {
    term: "n. p.",
    definition:
      "non publié. Le ministère ne calcule pas la valeur ajoutée sous un nombre minimal de candidats, et ne publie pas toujours les autres chiffres (établissement récent, privé, ou sans élèves à cet examen).",
  },
  none: { college: "Aucun collège trouvé à proximité.", lycee: "Aucun lycée trouvé à proximité." },
  /** En-têtes du tableau ; les colonnes numériques sont des boutons de tri. */
  columns: {
    name: "Établissement",
    distance: "Distance",
    reussite: "Réussite",
    va: "Valeur ajoutée",
    ips: "IPS",
    eleves: "Élèves / classe",
  },
  /** Intitulés des chiffres sur téléphone, où les quatre tiennent sur une rangée. */
  columnsShort: {
    reussite: "Réussite",
    va: "VA",
    ips: "IPS",
    eleves: "Élèves/cl.",
  },
  /** Sur téléphone, au-dessus de la liste : les moyennes du département identiques sur chaque ligne. */
  departmentSummary: (refs: { reussite: string | null; ips: string | null; eleves: string | null }) =>
    "Moyennes du département : " +
    [
      refs.reussite && `réussite ${refs.reussite}`,
      refs.ips && `IPS ${refs.ips}`,
      refs.eleves && `${refs.eleves} élèves par classe`,
    ]
      .filter(Boolean)
      .join(" · "),
  /** Infobulle des en-têtes. */
  columnHelp: {
    reussite: "Taux de réussite au dernier brevet ou baccalauréat publié",
    va: "Écart en points entre la réussite observée et celle qu'attendait le profil des élèves",
    ips: "Indice de position sociale des élèves : plus il est élevé, plus le milieu est favorisé",
    eleves: "Nombre moyen d'élèves par division",
  },
  sortBy: (column: string) => `Trier par ${column.toLowerCase()}`,
  distance,
  percent: (v: number) => `${f.decimal(v, 1)} %`,
  signed,
  ips: (v: number) => f.decimal(v, 1),
  eleves: (v: number) => f.decimal(v, 1),
  /** Référence sous une valeur : la moyenne du département. */
  department: (formatted: string) => `dép. ${formatted}`,
  notPublished: "n. p.",
  notPublishedHelp: "Non publié : effectif trop faible ou établissement non concerné",
  /** Bac d'un lycée : la voie, quand le lycée en a deux. */
  exam: { brevet: "Brevet", bacGt: "Bac général et techno.", bacPro: "Bac pro" },
  secteur: { public: "Public", prive: "Privé" },
  educationPrioritaire: { REP: "REP", "REP+": "REP+" } as Record<"REP" | "REP+", string>,
  sectorBadge: "Collège de secteur",
  voies: {
    generale: "Général",
    technologique: "Technologique",
    professionnelle: "Professionnel",
  } satisfies Record<SchoolVoieDto, string>,
  offre: {
    cantine: "Cantine",
    internat: "Internat",
    post_bac: "Post-bac",
    apprentissage: "Apprentissage",
    agricole: "Lycée agricole",
    metiers: "Lycée des métiers",
    europeenne: "Section européenne",
    internationale: "Section internationale",
    sport: "Section sportive",
    arts: "Section arts",
    cinema: "Section cinéma",
    theatre: "Section théâtre",
  } satisfies Record<SchoolOfferCodeDto, string>,
  /** « Section sportive : rugby, football ». */
  sports: (list: string[]) => `Section sportive : ${list.join(", ").toLowerCase()}`,
  langues: {
    lv1: (list: string[]) => `LV1 : ${list.join(", ")}`,
    lv2: (list: string[]) => `LV2 : ${list.join(", ")}`,
    lca: (list: string[]) => `Langues anciennes : ${list.join(", ")}`,
  },
  /** Lycée professionnel : insertion des sortants. */
  insertion: (taux: number, annee: number) => `${f.decimal(taux, 0)} % en emploi 6 mois après la sortie (${annee})`,
  links: { onisep: "Fiche ONISEP" },
  /**
   * Pied de card : la source, puis l'exclusion du privé hors contrat — sans elle, le lecteur
   * qui compte trois lycées ici et quatre dans « Équipements de la commune » (BPE de
   * l'INSEE, qui les inclut) croit à une erreur.
   */
  note: (level: "college" | "lycee") =>
    `${level === "college" ? "Réussite au brevet" : "Réussite au baccalauréat"}, valeur ajoutée et indice de position sociale (IPS) : ministère de l'Éducation nationale (DEPP), dernière session publiée. ` +
    "Les établissements privés hors contrat ne sont pas listés : le ministère ne publie aucun résultat pour eux.",
  /** Fiche PDF : une ligne par établissement, les plus proches. */
  /** `lieu` : la distance en mode adresse, la commune voisine en mode commune, rien sinon. */
  pdfLine: (nom: string, lieu: string | null, reussite: number | null, va: number | null) =>
    nom +
    (lieu ? ` — ${lieu}` : "") +
    (reussite !== null ? ` · réussite ${f.decimal(reussite, 0)} %` : "") +
    (va !== null ? ` · VA ${signed(va)}` : ""),
};

export type SchoolsMessages = typeof schools;
