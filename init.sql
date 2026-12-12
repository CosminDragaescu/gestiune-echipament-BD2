CREATE TABLE IF NOT EXISTS roluri (
    id SERIAL PRIMARY KEY,
    nume VARCHAR(30) NOT NULL UNIQUE,
    descriere VARCHAR(200)
);

CREATE TABLE IF NOT EXISTS utilizatori (
    id SERIAL PRIMARY KEY,
    email VARCHAR(100) NOT NULL UNIQUE,
    parola VARCHAR(255) NOT NULL,
    rol_id INT NOT NULL REFERENCES roluri(id) ON DELETE RESTRICT,
    creat_la TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS sesiuni (
    token_hash CHAR(64) PRIMARY KEY,
    utilizator_id INT NOT NULL REFERENCES utilizatori(id) ON DELETE CASCADE,
    expira_la TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS sesiuni_expira_idx ON sesiuni (expira_la);

CREATE TABLE IF NOT EXISTS jucatori (
    id SERIAL PRIMARY KEY,
    utilizator_id INT UNIQUE REFERENCES utilizatori(id) ON DELETE SET NULL,
    nume VARCHAR(50) NOT NULL,
    prenume VARCHAR(50) NOT NULL,
    numar_tricou INT NOT NULL UNIQUE CHECK (numar_tricou BETWEEN 1 AND 99),
    pozitie VARCHAR(20) NOT NULL CHECK (pozitie IN ('Portar', 'Fundas', 'Mijlocas', 'Atacant')),
    marime_tricou VARCHAR(5) NOT NULL CHECK (marime_tricou IN ('S', 'M', 'L', 'XL', 'XXL')),
    marime_ghete NUMERIC(3,1) NOT NULL CHECK (marime_ghete BETWEEN 36.0 AND 48.0)
);

CREATE TABLE IF NOT EXISTS categorii_echipament (
    id SERIAL PRIMARY KEY,
    nume VARCHAR(80) NOT NULL UNIQUE,
    tip VARCHAR(30) NOT NULL CHECK (tip IN ('Meci', 'Antrenament', 'Prezentare', 'Accesorii'))
);

CREATE TABLE IF NOT EXISTS furnizori (
    id SERIAL PRIMARY KEY,
    nume_firma VARCHAR(100) NOT NULL UNIQUE,
    telefon VARCHAR(20) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS echipamente (
    id SERIAL PRIMARY KEY,
    categorie_id INT NOT NULL REFERENCES categorii_echipament(id) ON DELETE RESTRICT,
    furnizor_id INT NOT NULL REFERENCES furnizori(id) ON DELETE RESTRICT,
    denumire VARCHAR(120) NOT NULL,
    marime VARCHAR(10) NOT NULL,
    stoc_total INT NOT NULL CHECK (stoc_total >= 0),
    stoc_disponibil INT NOT NULL CHECK (stoc_disponibil >= 0),
    pret_unitar NUMERIC(7,2) NOT NULL CHECK (pret_unitar > 0),
    CONSTRAINT verificare_stoc CHECK (stoc_disponibil <= stoc_total)
);

CREATE TABLE IF NOT EXISTS alocari_echipament (
    id SERIAL PRIMARY KEY,
    jucator_id INT NOT NULL REFERENCES jucatori(id) ON DELETE CASCADE,
    echipament_id INT NOT NULL REFERENCES echipamente(id) ON DELETE RESTRICT,
    cantitate INT NOT NULL CHECK (cantitate > 0),
    data_alocarii DATE NOT NULL DEFAULT CURRENT_DATE,
    data_returnarii DATE,
    stare_returnare VARCHAR(30) CHECK (stare_returnare IN ('Buna', 'Uzata', 'Deteriorata', 'Pierduta')),
    CONSTRAINT verificare_date CHECK (data_returnarii IS NULL OR data_returnarii >= data_alocarii)
);

-- Etapa 4: indecși pentru cheile străine folosite în JOIN-uri și filtre
-- (PostgreSQL indexează automat doar PRIMARY KEY și UNIQUE, nu și REFERENCES)
CREATE INDEX IF NOT EXISTS utilizatori_rol_idx ON utilizatori (rol_id);
CREATE INDEX IF NOT EXISTS sesiuni_utilizator_idx ON sesiuni (utilizator_id);
CREATE INDEX IF NOT EXISTS echipamente_categorie_idx ON echipamente (categorie_id);
CREATE INDEX IF NOT EXISTS echipamente_furnizor_idx ON echipamente (furnizor_id);
CREATE INDEX IF NOT EXISTS alocari_jucator_data_idx ON alocari_echipament (jucator_id, data_alocarii DESC);
CREATE INDEX IF NOT EXISTS alocari_echipament_idx ON alocari_echipament (echipament_id);
CREATE INDEX IF NOT EXISTS alocari_nereturnate_idx ON alocari_echipament (jucator_id) WHERE data_returnarii IS NULL;
