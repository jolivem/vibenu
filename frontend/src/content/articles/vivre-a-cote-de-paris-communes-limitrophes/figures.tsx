import { BarresHorizontales } from "@/components/articles/BarresHorizontales";
import { Chiffre, Chiffres } from "@/components/articles/Chiffre";
import { communeHref } from "@/components/articles/liens";
import { ComparisonTable } from "@/components/commune/ComparisonTable";
import { getCommuneByCodeInsee } from "@/lib/commune-slugs";
import { createFormat } from "@/i18n/format";
import data from "./data.json";

const fmt = createFormat("fr");

const euros = (n: number | null) => (n === null ? "—" : `${fmt.spaced(n)} €/m²`);
const loyer = (n: number | null) => (n === null ? "—" : `${fmt.decimal(n, 1, 1)} €/m²`);
const ecart = (n: number | null) => (n === null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt.int(Math.abs(n))} %`);
const part = (n: number | null) => (n === null ? "—" : `${fmt.int(n)} %`);
const nomArr = (code: string) => getCommuneByCodeInsee(code)?.nomCourt ?? code;

/** Les trois chiffres clés, en tête d'article. */
export function ChiffresCles() {
  const c = data.constats;
  return (
    <Chiffres>
      <Chiffre valeur={ecart(c.ecartPrixMedianPct)}>
        écart médian du prix au m² entre une commune limitrophe et l'arrondissement voisin
      </Chiffre>
      <Chiffre valeur={ecart(c.ecartLoyerMedianPct)}>écart médian du loyer d'annonce au m²</Chiffre>
      <Chiffre valeur={`${c.nbPlusFamiliales} / ${data.nbCommunes}`}>
        communes où les ménages avec enfants pèsent plus que dans l'arrondissement voisin
      </Chiffre>
    </Chiffres>
  );
}

/** L'écart de prix de chaque commune avec son arrondissement voisin, du plus fort au plus faible. */
export function EcartsPrix() {
  return (
    <BarresHorizontales
      titre="Écart du prix médian au m² des appartements avec l'arrondissement voisin"
      rangees={data.communes
        .filter((c) => c.ecartPrixPct !== null)
        .map((c) => ({
          id: c.code,
          libelle: c.nom,
          precision: `face à ${nomArr(c.arrondissement)}`,
          href: communeHref(c.code),
          valeur: Math.abs(c.ecartPrixPct ?? 0),
          texte: ecart(c.ecartPrixPct),
        }))}
    />
  );
}

/** Le tableau complet : une ligne par commune, avec son arrondissement voisin. */
export function TableauCommunes() {
  return (
    <ComparisonTable
      caption={`Les ${data.nbCommunes} communes limitrophes de Paris face à l'arrondissement voisin`}
      enteteLieu="Commune"
      ordreInitial="Ordre de l'article"
      colonnes={[
        { id: "voisin", label: "Voisin", definition: "Arrondissement avec la plus longue frontière commune", trier: "Trier par arrondissement" },
        { id: "prix", label: "€/m²", definition: "Prix médian au m² des appartements vendus (DVF)", trier: "Trier par prix" },
        { id: "ecartPrix", label: "vs voisin", definition: "Écart du prix avec l'arrondissement voisin", trier: "Trier par écart de prix" },
        { id: "loyer", label: "Loyer", definition: `Loyer d'annonce au m², charges comprises (ANIL ${data.anneeLoyers})`, trier: "Trier par loyer" },
        { id: "ecartLoyer", label: "vs voisin", definition: "Écart du loyer avec l'arrondissement voisin", trier: "Trier par écart de loyer" },
        { id: "revenu", label: "Revenu", definition: `Revenu médian disponible par unité de consommation (INSEE ${data.anneeRevenus})`, trier: "Trier par revenu" },
        { id: "locataires", label: "Locataires", definition: `Part des ménages locataires (recensement ${data.anneeRecensement})`, trier: "Trier par part de locataires" },
        { id: "enfants", label: "Avec enfants", definition: `Part des ménages avec enfant(s) (recensement ${data.anneeRecensement})`, trier: "Trier par part de ménages avec enfants" },
      ]}
      lignes={data.communes.map((c) => ({
        id: c.code,
        nom: `${c.nom} (${c.departement})`,
        href: communeHref(c.code),
        cellules: [
          { texte: nomArr(c.arrondissement), valeur: Number(c.arrondissement) },
          { texte: euros(c.prixM2), valeur: c.prixM2 },
          { texte: ecart(c.ecartPrixPct), valeur: c.ecartPrixPct },
          { texte: loyer(c.loyerM2), valeur: c.loyerM2 },
          { texte: ecart(c.ecartLoyerPct), valeur: c.ecartLoyerPct },
          { texte: c.revenuMedian === null ? "—" : `${fmt.spaced(c.revenuMedian)} €`, valeur: c.revenuMedian },
          { texte: part(c.partLocatairesPct), valeur: c.partLocatairesPct },
          { texte: part(c.partMenagesEnfantsPct), valeur: c.partMenagesEnfantsPct },
        ],
      }))}
      references={[
        ...data.arrondissements.map((a) => ({
          id: a.code,
          nom: nomArr(a.code),
          cellules: [
            "",
            euros(a.prixM2),
            "",
            loyer(a.loyerM2),
            "",
            a.revenuMedian === null ? "—" : `${fmt.spaced(a.revenuMedian)} €`,
            part(a.partLocatairesPct),
            part(a.partMenagesEnfantsPct),
          ],
        })),
        {
          id: "paris",
          nom: "Paris (ensemble)",
          cellules: [
            "",
            euros(data.paris.prixM2),
            "",
            loyer(data.paris.loyerM2),
            "",
            `${fmt.spaced(data.paris.revenuMedian)} €`,
            part(data.paris.partLocatairesPct),
            part(data.paris.partMenagesEnfantsPct),
          ],
        },
      ]}
    />
  );
}
