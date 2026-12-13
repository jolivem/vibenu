"""
Article « Vivre juste à côté de Paris : prix et loyers des 29 communes limitrophes ».

Chaque commune de petite couronne qui touche Paris est mise en face de l'arrondissement avec
lequel elle partage la plus longue frontière (contours `commune_shape`, en Lambert-93, tampon
de 40 m : les contours sont reconstitués depuis les IRIS et ne se touchent pas exactement).

- Prix : médiane du prix au m² des appartements vendus sur les douze derniers mois en base
  (DVF), mêmes filtres que les pages commune ; pas de médiane sous 30 ventes.
- Loyers : loyer d'annonce au m² des appartements (ANIL, `rent_commune`, type `app`),
  charges comprises, hors meublé ; « fiable » avec au moins 30 annonces et un R² ≥ 0,5.
  Paris entier : moyenne des arrondissements pondérée par leurs annonces.

    python scripts/articles/vivre_cote_paris.py
"""

from statistics import median

from common import DEPARTEMENTS, connect, fetch, noms_communes, write_snapshot

SLUG = "vivre-a-cote-de-paris-communes-limitrophes"
SEUIL_VENTES = 30
MIN_ANNONCES = 30
MIN_R2 = 0.5
TAMPON_M = 40
# Un contact plus court n'est qu'un coin commun, pas une frontière.
FRONTIERE_MIN_M = 200

FILTRES = """
  type_local = 'Appartement'
  AND surface_bati BETWEEN 9 AND 300
  AND valeur_fonciere IS NOT NULL
  AND (valeur_fonciere / surface_bati) BETWEEN 1000 AND 30000
"""


def ecart(a, b):
    """Écart de a par rapport à b, en %, arrondi à l'unité."""
    if a is None or not b:
        return None
    return round((a - b) / b * 100)


def main():
    conn = connect()
    noms = noms_communes(conn)

    frontieres = fetch(
        conn,
        f"""
        WITH a AS (SELECT code_commune, ST_Transform(geom, 2154) g FROM commune_shape WHERE code_commune LIKE '751%%'),
             c AS (SELECT code_commune, ST_Transform(geom, 2154) g FROM commune_shape
                   WHERE left(code_commune, 2) IN ('92', '93', '94'))
        SELECT c.code_commune AS commune, a.code_commune AS arrondissement,
               round(ST_Length(ST_Intersection(ST_Boundary(c.g), ST_Buffer(a.g, {TAMPON_M}))))::int AS longueur
        FROM c JOIN a ON ST_DWithin(c.g, a.g, {TAMPON_M})
        ORDER BY 1, 3 DESC
        """,
    )
    voisins = {}  # commune -> [arrondissements, du plus long contact au plus court]
    for f in frontieres:
        if f["longueur"] >= FRONTIERE_MIN_M:
            voisins.setdefault(f["commune"], []).append(f["arrondissement"])
    communes = sorted(voisins)
    arrondissements = sorted({v[0] for v in voisins.values()})
    codes = communes + arrondissements

    # Période des prix : les douze derniers mois en base.
    fin = fetch(conn, "SELECT max(date_mutation) AS d FROM dvf_transactions")[0]["d"]
    periode = fetch(
        conn,
        "SELECT (%s::date - INTERVAL '12 months' + INTERVAL '1 day')::date AS debut",
        (fin,),
    )[0]["debut"]

    def prix(where, params):
        return fetch(
            conn,
            f"""
            SELECT {where[0]} AS code, count(*)::int AS ventes,
                   round(percentile_cont(0.5) WITHIN GROUP (ORDER BY valeur_fonciere / surface_bati))::int AS median
            FROM dvf_transactions
            WHERE {where[1]} AND date_mutation BETWEEN %s AND %s AND {FILTRES}
            GROUP BY 1
            """,
            (*params, periode, fin),
        )

    prix_par = {r["code"]: r for r in prix(("code_commune", "code_commune = ANY(%s)"), (codes,))}
    prix_paris = prix(("'75056'", "code_commune LIKE '751%%'"), ())[0]

    annee_loyers = fetch(conn, "SELECT max(annee) AS a FROM rent_commune")[0]["a"]
    loyers = {
        r["code_commune"]: r
        for r in fetch(
            conn,
            """SELECT code_commune, loyer_m2, nb_annonces, r2 FROM rent_commune
               WHERE annee = %s AND type_bien = 'app' AND (code_commune = ANY(%s) OR code_commune LIKE '751%%')""",
            (annee_loyers, codes),
        )
    }
    paris_l = [l for c, l in loyers.items() if c.startswith("751")]
    loyer_paris = round(
        sum(float(l["loyer_m2"]) * l["nb_annonces"] for l in paris_l) / sum(l["nb_annonces"] for l in paris_l), 1
    )

    def fiche(code):
        p, l = prix_par.get(code), loyers.get(code)
        prix_ok = p is not None and p["ventes"] >= SEUIL_VENTES
        return {
            "code": code,
            "nom": noms.get(code, code),
            "ventes": p["ventes"] if p else 0,
            "prixM2": p["median"] if prix_ok else None,
            "loyerM2": round(float(l["loyer_m2"]), 1) if l else None,
            "loyerFiable": bool(l and l["nb_annonces"] >= MIN_ANNONCES and l["r2"] is not None and float(l["r2"]) >= MIN_R2),
        }

    fiches_arr = {c: fiche(c) for c in arrondissements}
    paires = []
    for c in communes:
        com = fiche(c)
        arr = fiches_arr[voisins[c][0]]
        com.update({
            "departement": c[:2],
            "arrondissement": arr["code"],
            "autresArrondissements": voisins[c][1:],
            "ecartPrixPct": ecart(com["prixM2"], arr["prixM2"]),
            "ecartLoyerPct": ecart(com["loyerM2"], arr["loyerM2"]),
        })
        paires.append(com)
    paires.sort(key=lambda p: (p["ecartPrixPct"] is None, p["ecartPrixPct"]))

    # Faits dérivés cités par la prose : calculés ici, jamais à la main.
    avec_prix = [p for p in paires if p["ecartPrixPct"] is not None]
    avec_loyer = [p for p in avec_prix if p["ecartLoyerPct"] is not None]
    moins_cheres = [p for p in avec_prix if p["ecartPrixPct"] < 0]
    plus_cheres = [p for p in avec_prix if p["ecartPrixPct"] > 0]
    loyer_resiste = [p for p in avec_loyer if p["ecartPrixPct"] < 0 and p["ecartLoyerPct"] > p["ecartPrixPct"]]
    tri_prix = sorted(avec_prix, key=lambda p: p["prixM2"])
    par_dep = []
    for dep in ("92", "93", "94"):
        ps = [p for p in avec_prix if p["departement"] == dep]
        par_dep.append({
            "code": dep,
            "nom": DEPARTEMENTS[dep],
            "nbCommunes": len([p for p in paires if p["departement"] == dep]),
            "ecartPrixMedianPct": round(median(p["ecartPrixPct"] for p in ps)) if ps else None,
        })

    write_snapshot(SLUG, {
        "periodePrix": {"debut": periode.isoformat(), "fin": fin.isoformat()},
        "anneeLoyers": annee_loyers,
        "seuilVentes": SEUIL_VENTES,
        "filtres": {"surfaceMin": 9, "surfaceMax": 300, "prixM2Min": 1000, "prixM2Max": 30000},
        "nbCommunes": len(paires),
        "nbArrondissementsVoisins": len(arrondissements),
        "paris": {
            "prixM2": prix_paris["median"],
            "ventes": prix_paris["ventes"],
            "loyerM2": loyer_paris,
        },
        "constats": {
            "nbMoinsCheres": len(moins_cheres),
            "nbPlusCheres": len(plus_cheres),
            "plusGrandEcart": avec_prix[0]["code"] if avec_prix else None,
            "plusPetitEcart": max(moins_cheres, key=lambda p: p["ecartPrixPct"])["code"] if moins_cheres else None,
            "ecartPrixMedianPct": round(median(p["ecartPrixPct"] for p in avec_prix)),
            "ecartLoyerMedianPct": round(median(p["ecartLoyerPct"] for p in avec_loyer)) if avec_loyer else None,
            "nbLoyerResiste": len(loyer_resiste),
            "nbDeuxArrondissements": len([p for p in paires if p["autresArrondissements"]]),
            "communeMoinsChere": tri_prix[0]["code"],
            "communePlusChere": tri_prix[-1]["code"],
            "rapportPrix": round(tri_prix[-1]["prixM2"] / tri_prix[0]["prixM2"], 1),
            "parDepartement": par_dep,
        },
        "arrondissements": list(fiches_arr.values()),
        "communes": paires,
    })


if __name__ == "__main__":
    main()
