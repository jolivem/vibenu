import type { ArticleMeta } from "../types";
import { REDACTION } from "../authors";

export const meta: ArticleMeta = {
  slug: "vivre-a-cote-de-paris-communes-limitrophes",
  kind: "palmares",
  title: "Vivre juste à côté de Paris : prix, loyers et habitants des 29 communes limitrophes",
  description:
    "Dans les 29 communes qui touchent Paris, le m² coûte 32 % de moins que dans l'arrondissement voisin, le loyer 19 % de moins. Commune par commune.",
  lead:
    "Chaque commune limitrophe face à l'arrondissement parisien d'en face : prix de vente, loyers d'annonce, revenus et familles, d'après les ventes DVF, l'ANIL et l'INSEE.",
  published: "2026-12-13",
  updated: "2026-12-13",
  author: REDACTION,
  sources: [
    { nom: "Demandes de valeurs foncières (DVF), DGFiP, millésime d'octobre 2026", url: "https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees/" },
    { nom: "« Carte des loyers », ANIL et ministère du Logement, 2025", url: "https://www.data.gouv.fr/datasets/693aa2feed1bf4da603faa49/" },
    { nom: "INSEE, Filosofi 2021 (revenus) et recensement 2021" },
  ],
  related: [
    { href: "/articles/prix-m2-arrondissements-paris-lyon-marseille", libelle: "Prix au m² par arrondissement à Paris, Lyon et Marseille" },
    { href: "/articles/loyer-m2-50-plus-grandes-villes", libelle: "Loyer au m² des 50 plus grandes villes de France" },
    { href: "/commune/paris/arrondissements", libelle: "Les 20 arrondissements de Paris comparés" },
  ],
};
