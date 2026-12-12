-- Secteurs des écoles (maternelles, élémentaires) de Paris et des collèges de Lyon, dans la
-- table des secteurs de collège (012). Importés par scripts/import_school_sectors_paris.py et
-- scripts/import_school_sectors_lyon.py.
--
-- Un secteur d'école peut regrouper plusieurs écoles, entre lesquelles la mairie
-- d'arrondissement répartit les élèves : `etablissements` les liste, chacune avec son
-- adresse et sa position tirées de l'annuaire de l'Éducation nationale :
--   [{"type": "maternelle" | "elementaire" | "polyvalente", "nom": "Anne Sylvestre" | null,
--     "adresse": "73 boulevard Davout", "uai": "0751234A" | null, "lat": 48.8, "lon": 2.4}]
-- Les secteurs de collège n'en ont pas besoin (un collège par secteur) : NULL.

ALTER TABLE school_sector ADD COLUMN IF NOT EXISTS etablissements JSONB;

-- Rentrée de la carte scolaire importée (« 2026-2027 »), pour la ligne de source.
ALTER TABLE school_sector ADD COLUMN IF NOT EXISTS annee_scolaire VARCHAR(9);

CREATE INDEX IF NOT EXISTS idx_school_sector_niveau ON school_sector (niveau);
