#!/usr/bin/env python3
"""
Import des secteurs des collèges de la Métropole de Lyon dans PostgreSQL/PostGIS
(table `school_sector`, niveau « college », territoire « lyon »).

Source : Métropole de Lyon, « Secteurs des collèges de la Métropole de Lyon »
(data.grandlyon.com, service WFS, GeoJSON en EPSG:4326), Licence Ouverte. Une ligne par
collège, avec son code UAI : le collège de secteur se retrouve dans la liste des collèges
par ce code, sans rapprochement par le nom comme à Paris.

La Métropole prévient que certains secteurs sont couverts par plusieurs collèges : leurs
zones se superposent alors, et une adresse peut avoir deux collèges de secteur.

Usage:
    python import_school_sectors_lyon.py

Prérequis : migrations 012 et 031.
Environment:
    POSTGRES_URL - chaîne de connexion PostgreSQL
"""

import json
import os
import sys

import psycopg2
import requests
from dotenv import load_dotenv
from psycopg2.extras import execute_values

load_dotenv()

DATASET_URL = (
    "https://data.grandlyon.com/geoserver/metropole-de-lyon/ows?SERVICE=WFS&VERSION=2.0.0"
    "&request=GetFeature&typename=metropole-de-lyon:edu_education.college_secteur"
    "&outputFormat=application/json&SRSNAME=EPSG:4326"
)
NIVEAU = "college"
TERRITOIRE = "lyon"


def get_connection():
    url = os.environ.get("POSTGRES_URL")
    if not url:
        print("Error: POSTGRES_URL environment variable is required.")
        sys.exit(1)
    return psycopg2.connect(url)


def school_year(date_maj):
    """Rentrée couverte par une mise à jour : juillet 2026 → « 2026-2027 »."""
    if not date_maj or len(date_maj) < 7:
        return None
    year, month = int(date_maj[:4]), int(date_maj[5:7])
    start = year if month >= 6 else year - 1
    return f"{start}-{start + 1}"


def main():
    print("=== Import secteurs des collèges de la Métropole de Lyon ===")
    response = requests.get(DATASET_URL, timeout=120)
    response.raise_for_status()
    features = response.json().get("features", [])
    print(f"  {len(features)} secteur(s).")

    rows = []
    for f in features:
        props = f.get("properties") or {}
        geom = f.get("geometry")
        if not geom or geom.get("type") not in ("Polygon", "MultiPolygon") or not props.get("nomcollege"):
            continue
        rows.append((
            NIVEAU,
            TERRITOIRE,
            (props.get("codeuai") or "").strip() or None,
            props["nomcollege"].strip(),
            None,
            school_year(props.get("datemaj")),
            json.dumps(geom),
        ))

    if not rows:
        print("Aucun secteur valide, table inchangée.")
        return

    conn = get_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM school_sector WHERE niveau = %s AND territoire = %s", (NIVEAU, TERRITOIRE))
            deleted = cur.rowcount
            execute_values(
                cur,
                """
                INSERT INTO school_sector
                    (niveau, territoire, code_uai, nom_etablissement, adresse, annee_scolaire, geometry)
                VALUES %s
                """,
                rows,
                template="(%s, %s, %s, %s, %s, %s, ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(%s), 4326)))",
            )
        conn.commit()
        print(f"  {deleted} ligne(s) supprimée(s), {len(rows)} insérée(s).")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
