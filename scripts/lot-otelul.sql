-- Înlocuiește lotul demonstrativ cu lotul actual SC Oțelul Galați (sursa: lpf.ro/cluburi/sc-otelul-galati/34, 12.12.2026).
-- Mărimile la tricou și ghete sunt inventate: lpf.ro nu le publică.
-- Rulare o singură dată pe o bază existentă: npm run lot:otelul  (o bază nouă primește lotul direct din fixtures.sql)
BEGIN;

-- 1. Echipamentul nereturnat de jucătorii vechi revine în magazie înainte de ștergere.
UPDATE echipamente e SET stoc_disponibil = e.stoc_disponibil + n.bucati
FROM (SELECT echipament_id, SUM(cantitate) AS bucati FROM alocari_echipament
      WHERE data_returnarii IS NULL GROUP BY echipament_id) n
WHERE e.id = n.echipament_id;

-- 2. Jucătorii vechi (alocările lor se șterg prin ON DELETE CASCADE; conturile rămân, fără profil asociat).
DELETE FROM jucatori;

-- 3. Lotul nou.
INSERT INTO jucatori (nume, prenume, numar_tricou, pozitie, marime_tricou, marime_ghete) VALUES
('Dur Bozoanca', 'Cosmin Andrei', 1, 'Portar', 'L', 39.5),
('Zhelev', 'Milen', 2, 'Fundas', 'XL', 43.0),
('Christopoulos', 'Ioannis', 3, 'Fundas', 'L', 41.0),
('Cunha Lopes', 'Manuel Alberto', 4, 'Fundas', 'M', 44.5),
('Sylla', 'Habib', 5, 'Fundas', 'L', 42.5), -- poziție estimată (lpf.ro nu o listează)
('Iacob', 'Paul Alexandru', 6, 'Fundas', 'XL', 40.5),
('Moreira Fernandes', 'Joao Paulino', 7, 'Mijlocas', 'M', 44.0), -- poziție estimată (lpf.ro nu o listează)
('De Sousa Gancho de Brito', 'Rafael Alexandre', 8, 'Mijlocas', 'L', 42.0), -- poziție estimată (lpf.ro nu o listează)
('Dos Reis dos Santos Fernandes', 'Fabio Patrick', 9, 'Atacant', 'M', 40.0),
('Pinto Lopes', 'Andre Miguel', 10, 'Atacant', 'L', 43.5),
('Correia', 'Jose', 11, 'Atacant', 'M', 41.5), -- poziție estimată (lpf.ro nu o listează)
('Paharnicu', 'Darius Ionut', 12, 'Portar', 'XL', 39.5),
('Contra', 'Mario Roberto Mihai', 13, 'Portar', 'L', 43.0),
('Cojoc', 'Robert Adrian', 14, 'Mijlocas', 'S', 41.0),
('Neicu', 'Dan Cristian', 15, 'Atacant', 'M', 44.5),
('Neicu', 'Dan Emilian', 16, 'Fundas', 'M', 42.5),
('Ciobanu', 'Virgil Andrei', 17, 'Mijlocas', 'M', 40.5),
('Aftene', 'Dragos Andrei', 18, 'Mijlocas', 'S', 44.0),
('Postelnicu', 'Radu', 19, 'Atacant', 'M', 42.0),
('Olteanu', 'Robert Cristian', 20, 'Fundas', 'M', 40.0),
('Ursu', 'Gabriel', 22, 'Portar', 'L', 43.5),
('Bordun', 'Denis Marian', 24, 'Atacant', 'L', 41.5),
('Fernandes Ferreira', 'Pedro Nuno', 27, 'Mijlocas', 'M', 39.5),
('Gomes Silva', 'Miguel Angelo', 28, 'Fundas', 'M', 43.0),
('Frunza', 'Matei', 30, 'Mijlocas', 'M', 41.0),
('Lungu', 'Teodor', 39, 'Fundas', 'XL', 44.5), -- poziție estimată (lpf.ro nu o listează)
('Zator', 'Dominick Lukasz', 44, 'Fundas', 'L', 42.5), -- poziție estimată (lpf.ro nu o listează)
('Balanica', 'Alexandru Viorel', 77, 'Mijlocas', 'L', 40.5), -- poziție estimată (lpf.ro nu o listează)
('Wagatsuma Ferreira', 'Christian Kendji', 88, 'Fundas', 'L', 44.0);

-- 4. Câteva alocări demonstrative pentru rapoarte și panou, cu stocul scăzut corespunzător.
WITH noi (tricou, denumire, marime, cantitate, data_alocarii, data_returnarii, stare) AS (VALUES
    (10, 'Tricou Oficial Acasa Alb-Rosu', 'L', 2, DATE '2026-11-02', NULL::date, NULL),
    (9,  'Tricou Oficial Acasa Alb-Rosu', 'M', 2, DATE '2026-11-02', NULL, NULL),
    (39, 'Trening Prezentare Bumbac', 'XL', 1, DATE '2026-11-10', NULL, NULL),
    (8,  'Ghete Nike Tiempo Legend', '42.0', 1, DATE '2026-11-15', NULL, NULL),
    (22, 'Ghete Nike Mercurial Vapor', '43.5', 1, DATE '2026-11-15', NULL, NULL),
    (3,  'Vesta Antrenament Verde Neon', 'L', 1, DATE '2026-11-20', NULL, NULL),
    (24, 'Tricou Oficial Acasa Alb-Rosu', 'L', 1, DATE '2026-10-01', DATE '2026-11-28', 'Buna')
), inserate AS (
    INSERT INTO alocari_echipament (jucator_id, echipament_id, cantitate, data_alocarii, data_returnarii, stare_returnare)
    SELECT j.id, e.id, n.cantitate, n.data_alocarii, n.data_returnarii, n.stare
    FROM noi n
    JOIN jucatori j ON j.numar_tricou = n.tricou
    JOIN echipamente e ON e.denumire = n.denumire AND e.marime = n.marime
    RETURNING echipament_id, cantitate, data_returnarii
)
UPDATE echipamente e SET stoc_disponibil = e.stoc_disponibil - i.bucati
FROM (SELECT echipament_id, SUM(cantitate) AS bucati FROM inserate
      WHERE data_returnarii IS NULL GROUP BY echipament_id) i
WHERE e.id = i.echipament_id;

COMMIT;
