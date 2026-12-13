import { BarresHorizontales } from "@/components/articles/BarresHorizontales";
import { Chiffre, Chiffres } from "@/components/articles/Chiffre";
import { communeHref } from "@/components/articles/liens";
import { getCommuneByCodeInsee } from "@/lib/commune-slugs";
import { createFormat } from "@/i18n/format";
import data from "./data.json";

const fmt = createFormat("fr");

const ecart = (n: number | null) => (n === null ? "—" : `${n > 0 ? "+" : n < 0 ? "−" : ""}${fmt.int(Math.abs(n))} %`);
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
      <Chiffre valeur={`${c.nbMoinsCheres} / ${data.nbCommunes}`}>
        communes moins chères à l'achat que l'arrondissement voisin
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

/**
 * L'écart de loyer de chaque commune avec son arrondissement voisin, du plus fort au plus
 * faible ; l'écart de prix en précision, pour la comparaison du texte. Les barres partent de
 * zéro dans un seul sens : un loyer plus élevé que le voisin est mis en évidence. Même échelle
 * que `EcartsPrix`, sinon −30 % remplirait la piste comme −55 % et contredirait le texte.
 */
export function EcartsLoyers() {
  return (
    <BarresHorizontales
      titre="Écart du loyer d'annonce au m² avec l'arrondissement voisin, à la même échelle que les prix (en foncé : loyer plus élevé)"
      rangees={data.communes
        .filter((c) => c.ecartLoyerPct !== null)
        .sort((a, b) => (a.ecartLoyerPct ?? 0) - (b.ecartLoyerPct ?? 0))
        .map((c) => ({
          id: c.code,
          libelle: c.nom,
          precision: `face à ${nomArr(c.arrondissement)} · prix ${ecart(c.ecartPrixPct)}`,
          href: communeHref(c.code),
          valeur: Math.abs(c.ecartLoyerPct ?? 0),
          texte: ecart(c.ecartLoyerPct),
          souligne: (c.ecartLoyerPct ?? 0) > 0,
        }))}
      echelleMax={Math.max(...data.communes.map((c) => Math.abs(c.ecartPrixPct ?? 0)))}
    />
  );
}
