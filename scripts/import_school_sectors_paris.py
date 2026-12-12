#!/usr/bin/env python3
"""
Import des secteurs scolaires de Paris dans PostgreSQL/PostGIS : collèges, écoles élémentaires
et écoles maternelles.

Sources : opendata.paris.fr, jeux « secteurs-scolaires-colleges »,
« secteurs-scolaires-ecoles-elementaires » et « secteurs-scolaires-maternelles » (GeoJSON).
Chaque jeu porte toutes les rentrées depuis 2020-2021 : on ne garde que la dernière.

Les écoles n'ont pas de code UAI dans ces jeux, seulement un libellé bâti sur leur adresse
(« PIERRE GIRARD (9) ELEM », « Z PLAINE(9)/PLAINE(11)/PLANCHAT(54) » pour un secteur partagé
entre plusieurs écoles). On rapproche chaque école de l'annuaire de l'Éducation nationale
(écoles publiques de Paris) par numéro et nom de voie, pour son adresse complète, son UAI et
sa position ; à défaut (~2 %), l'adresse est reconstruite depuis le libellé.

Usage:
    python import_school_sectors_paris.py

Prérequis : migrations 012 et 031.
Environment:
    POSTGRES_URL - chaîne de connexion PostgreSQL
"""

import collections
import json
import os
import re
import sys
import unicodedata

import psycopg2
import requests
from dotenv import load_dotenv
from psycopg2.extras import execute_values

load_dotenv()

PARIS_API = "https://opendata.paris.fr/api/explore/v2.1/catalog/datasets"
DATASETS = {
    "college": "secteurs-scolaires-colleges",
    "elementaire": "secteurs-scolaires-ecoles-elementaires",
    "maternelle": "secteurs-scolaires-maternelles",
}
TERRITOIRE = "paris"

ANNUAIRE_URL = (
    "https://data.education.gouv.fr/api/explore/v2.1/catalog/datasets/fr-en-annuaire-education/exports/json"
    "?where=type_etablissement%3D%22Ecole%22%20and%20code_departement%3D%22075%22"
    "%20and%20statut_public_prive%3D%22Public%22%20and%20etat%3D%22OUVERT%22"
    "&select=identifiant_de_l_etablissement,adresse_1,libelle_nature,latitude,longitude"
)

# Libellé d'une école dans les jeux de la Ville : « VOIE (numéro[s]) TYPE [lettre] [- Nom] ».
SCHOOL_LABEL = re.compile(
    r"^(?P<voie>.*?)\s*\((?P<num>[\d\-/ ]+)\s*(?:B|BIS|T|TER)?\)\s*(?P<type>ELEM|MAT|POLY)\b[^-]*(?:-\s*(?P<nom>.+))?$",
    re.I,
)
SCHOOL_TYPES = {"ELEM": "elementaire", "MAT": "maternelle", "POLY": "polyvalente"}

VOIE_TYPES = {"RUE", "AVENUE", "AV", "BOULEVARD", "BD", "PLACE", "PASSAGE", "IMPASSE", "VILLA", "QUAI",
              "SQUARE", "ALLEE", "COUR", "CITE", "SENTIER", "CHEMIN", "ROUTE", "PORTE", "GALERIE",
              "HAMEAU", "RUELLE", "PARVIS", "ROND", "POINT", "PROMENADE", "JARDIN", "VOIE", "CARREFOUR"}
STOP_WORDS = {"DE", "DU", "DES", "D", "LA", "LE", "LES", "L", "ST", "SAINT", "STE", "SAINTE"}


def get_connection():
    url = os.environ.get("POSTGRES_URL")
    if not url:
        print("Error: POSTGRES_URL environment variable is required.")
        sys.exit(1)
    return psycopg2.connect(url)


def download(dataset):
    url = f"{PARIS_API}/{dataset}/exports/geojson"
    print(f"Downloading {url} …")
    response = requests.get(url, timeout=120)
    response.raise_for_status()
    data = response.json()
    if data.get("type") != "FeatureCollection":
        print(f"Error: unexpected GeoJSON root type: {data.get('type')}")
        sys.exit(1)
    features = data.get("features", [])
    print(f"  Loaded {len(features)} feature(s).")
    return features


def latest_school_year(features):
    """Ne garde que la dernière année scolaire publiée, et la renvoie.

    Le jeu de la Ville porte toutes les rentrées depuis 2020-2021 (770 lignes de collèges au
    12/12/2026, 110 par rentrée). Les importer ensemble superposait d'anciens secteurs aux
    actuels : pour 7 % des adresses, `LIMIT 1` pouvait rendre le collège d'une rentrée passée.
    """
    years = {(f.get("properties") or {}).get("annee_scol") for f in features} - {None, ""}
    if not years:
        return features, None
    latest = max(years)
    kept = [f for f in features if (f.get("properties") or {}).get("annee_scol") == latest]
    print(f"  Année scolaire {latest} : {len(kept)} secteur(s) gardé(s) sur {len(features)}.")
    return kept, latest


def present(value):
    """Les jeux de la Ville écrivent parfois l'absence en toutes lettres (« None »)."""
    return value not in (None, "", "None", [])


def extract_first(props, *keys):
    """Récupère la première valeur non-vide parmi les clés possibles (insensible à la casse)."""
    lowered = {k.lower(): v for k, v in props.items()}
    for k in keys:
        v = lowered.get(k.lower())
        if present(v):
            if isinstance(v, list):
                v = v[0] if v else None
            return v
    return None


# --- Rapprochement des écoles avec l'annuaire ------------------------------------------------

def normalize(text):
    text = unicodedata.normalize("NFD", text).encode("ascii", "ignore").decode().upper()
    return re.sub(r"[^A-Z0-9 ]", " ", text.replace("'", " "))


def voie_key(voie):
    """Nom de voie sans son type ni ses articles : « boulevard de Belleville » → « BELLEVILLE »."""
    return " ".join(w for w in normalize(voie).split() if w not in VOIE_TYPES and w not in STOP_WORDS)


def load_annuaire():
    print("Downloading annuaire de l'Éducation nationale (écoles publiques de Paris) …")
    response = requests.get(ANNUAIRE_URL, timeout=120)
    response.raise_for_status()
    rows = response.json()
    index = collections.defaultdict(list)
    for row in rows:
        m = re.match(r"\s*(\d+)(?:\s*(?:BIS|TER|B|T)\b)?(?:\s*[-/]\s*\d+)?\s*(.*)", row.get("adresse_1") or "", re.I)
        if m:
            index[(m.group(1), voie_key(m.group(2)))].append(row)
    print(f"  {len(rows)} école(s).")
    return index


def find_school(index, voie, numbers, school_type):
    """L'école de l'annuaire à cette adresse, ou None.

    D'abord numéro et voie exacts ; sinon le même numéro ou un voisin (±4) sur une voie dont le dernier
    mot coïncide, pour les abréviations de la Ville (« CHAT.DES RENTIERS », « L.M. NORDMANN »)
    et les écoles dont l'entrée est à un autre numéro.
    """
    key = voie_key(voie)

    def pick(candidates):
        if school_type == "polyvalente" or len(candidates) == 1:
            return candidates[0]
        maternelle = school_type == "maternelle"
        same = [c for c in candidates if ("MATERNELLE" in (c.get("libelle_nature") or "")) == maternelle]
        return (same or candidates)[0]

    for n in numbers:
        if (n, key) in index:
            return pick(index[(n, key)])
    last = key.split()[-1:]
    if not last:
        return None
    for n in numbers:
        for delta in (0, 2, -2, 4, -4):
            for (num, k), candidates in index.items():
                if num == str(int(n) + delta) and k.split()[-1:] == last:
                    return pick(candidates)
    return None


def school_entry(index, label):
    """Une école du secteur, telle que la stocke `etablissements` (migration 031)."""
    m = SCHOOL_LABEL.match(label.strip())
    if not m:
        return None
    voie, school_type = m.group("voie").strip(), SCHOOL_TYPES[m.group("type").upper()]
    numbers = re.findall(r"\d+", m.group("num"))
    nom = m.group("nom").strip() if m.group("nom") else None
    found = find_school(index, voie, numbers, school_type)
    if found:
        return {
            "type": school_type,
            "nom": nom,
            "adresse": found["adresse_1"].strip(),
            "uai": found["identifiant_de_l_etablissement"],
            "lat": found["latitude"],
            "lon": found["longitude"],
        }
    # Libellé seul : « 21 Tournelles ». Le type de voie manque, mais l'école reste trouvable.
    return {
        "type": school_type,
        "nom": nom,
        "adresse": f"{numbers[0]} {voie.title()}" if numbers else voie.title(),
        "uai": None,
        "lat": None,
        "lon": None,
    }


# --- Lignes à insérer ----------------------------------------------------------------------

def college_row(feature, year):
    props = feature.get("properties") or {}
    nom = extract_first(props, "nom_etablissement", "nom_etab", "c_nom", "cnom", "nom_college", "nom",
                        "libelle", "label")
    if not nom:
        return None
    adresse = extract_first(props, "adresse_etablissement", "adresse", "c_adres", "adr_etab", "address")
    code_uai = extract_first(props, "code_uai", "uai", "c_etab", "cetab", "numero_uai", "rne", "id_etab")
    return (str(code_uai).strip() if code_uai else None, str(nom).strip(),
            str(adresse).strip() if adresse else None, None, year)


def ecole_row(feature, year, index, stats):
    props = feature.get("properties") or {}
    labels = [props.get(f"lib_etab_{i}") for i in range(1, 5)]
    schools = [school_entry(index, l) for l in labels if present(l)]
    schools = [s for s in schools if s]
    if not schools:
        stats["sans école"] += 1
        return None
    for s in schools:
        stats["annuaire" if s["uai"] else "libellé seul"] += 1
    nom = props.get("libelle") or labels[0]
    return (None, str(nom).strip(), schools[0]["adresse"], json.dumps(schools, ensure_ascii=False), year)


def insert(conn, niveau, rows, geometries):
    with conn.cursor() as cur:
        # Purge du jeu (territoire + niveau) avant ré-import : la sectorisation bouge entre deux
        # rentrées, on ne veut pas de polygones orphelins.
        cur.execute("DELETE FROM school_sector WHERE niveau = %s AND territoire = %s", (niveau, TERRITOIRE))
        deleted = cur.rowcount
        execute_values(
            cur,
            """
            INSERT INTO school_sector
                (niveau, territoire, code_uai, nom_etablissement, adresse, etablissements, annee_scolaire, geometry)
            VALUES %s
            """,
            [(niveau, TERRITOIRE, *row, geom) for row, geom in zip(rows, geometries)],
            template="(%s, %s, %s, %s, %s, %s, %s, ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326)))",
        )
    conn.commit()
    print(f"  {niveau} : {deleted} ligne(s) supprimée(s), {len(rows)} insérée(s).")


def import_niveau(conn, niveau, index):
    features, year = latest_school_year(download(DATASETS[niveau]))
    rows, geometries = [], []
    stats = collections.Counter()
    for feature in features:
        geom = feature.get("geometry")
        if not geom or geom.get("type") not in ("Polygon", "MultiPolygon"):
            stats["sans géométrie"] += 1
            continue
        row = college_row(feature, year) if niveau == "college" else ecole_row(feature, year, index, stats)
        if row:
            rows.append(row)
            geometries.append(json.dumps(geom))
    if stats:
        print(f"  {dict(stats)}")
    if not rows:
        print(f"  Aucun secteur valide pour {niveau}, table inchangée.")
        return
    insert(conn, niveau, rows, geometries)


def print_stats(conn):
    with conn.cursor() as cur:
        cur.execute(
            """
            SELECT niveau, territoire, annee_scolaire, COUNT(*)
            FROM school_sector
            GROUP BY niveau, territoire, annee_scolaire
            ORDER BY territoire, niveau
            """
        )
        rows = cur.fetchall()
    print("\nSchool sectors in DB:")
    for niveau, territoire, annee, n in rows:
        print(f"  {territoire:8} / {niveau:12} / {annee or '?':9} : {n} secteurs")


def main():
    print("=== Import secteurs scolaires Paris (collèges, élémentaires, maternelles) ===")
    index = load_annuaire()
    conn = get_connection()
    try:
        for niveau in DATASETS:
            import_niveau(conn, niveau, index)
        print_stats(conn)
    finally:
        conn.close()
    print("Done.")


if __name__ == "__main__":
    main()
