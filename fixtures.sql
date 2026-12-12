INSERT INTO roluri (nume, descriere) VALUES
('ADMIN', 'Acces complet la toate sectiunile si rapoartele aplicatiei'),
('MAGAZIONER', 'Gestioneaza stocurile de echipamente si alocarile catre jucatori'),
('JUCATOR', 'Vizualizeaza propriul profil si echipamentele primite');

INSERT INTO utilizatori (email, parola, rol_id) VALUES
('admin@echipa.ro', 'parola_hash_admin', 1),
('magazie@echipa.ro', 'parola_hash_magazie', 2),
('dur.bozoanca@echipa.ro', 'parola_hash_jucator1', 3),
('pinto.lopes@echipa.ro', 'parola_hash_jucator2', 3),
('bordun.denis@echipa.ro', 'parola_hash_jucator3', 3);

-- Lotul SC Oțelul Galați (sursa: lpf.ro, 12.12.2026). Mărimile la tricou și ghete sunt inventate.
INSERT INTO jucatori (utilizator_id, nume, prenume, numar_tricou, pozitie, marime_tricou, marime_ghete) VALUES
(3, 'Dur Bozoanca', 'Cosmin Andrei', 1, 'Portar', 'L', 39.5),
(NULL, 'Zhelev', 'Milen', 2, 'Fundas', 'XL', 43.0),
(NULL, 'Christopoulos', 'Ioannis', 3, 'Fundas', 'L', 41.0),
(NULL, 'Cunha Lopes', 'Manuel Alberto', 4, 'Fundas', 'M', 44.5),
(NULL, 'Sylla', 'Habib', 5, 'Fundas', 'L', 42.5), -- poziție estimată (lpf.ro nu o listează)
(NULL, 'Iacob', 'Paul Alexandru', 6, 'Fundas', 'XL', 40.5),
(NULL, 'Moreira Fernandes', 'Joao Paulino', 7, 'Mijlocas', 'M', 44.0), -- poziție estimată (lpf.ro nu o listează)
(NULL, 'De Sousa Gancho de Brito', 'Rafael Alexandre', 8, 'Mijlocas', 'L', 42.0), -- poziție estimată (lpf.ro nu o listează)
(NULL, 'Dos Reis dos Santos Fernandes', 'Fabio Patrick', 9, 'Atacant', 'M', 40.0),
(4, 'Pinto Lopes', 'Andre Miguel', 10, 'Atacant', 'L', 43.5),
(NULL, 'Correia', 'Jose', 11, 'Atacant', 'M', 41.5), -- poziție estimată (lpf.ro nu o listează)
(NULL, 'Paharnicu', 'Darius Ionut', 12, 'Portar', 'XL', 39.5),
(NULL, 'Contra', 'Mario Roberto Mihai', 13, 'Portar', 'L', 43.0),
(NULL, 'Cojoc', 'Robert Adrian', 14, 'Mijlocas', 'S', 41.0),
(NULL, 'Neicu', 'Dan Cristian', 15, 'Atacant', 'M', 44.5),
(NULL, 'Neicu', 'Dan Emilian', 16, 'Fundas', 'M', 42.5),
(NULL, 'Ciobanu', 'Virgil Andrei', 17, 'Mijlocas', 'M', 40.5),
(NULL, 'Aftene', 'Dragos Andrei', 18, 'Mijlocas', 'S', 44.0),
(NULL, 'Postelnicu', 'Radu', 19, 'Atacant', 'M', 42.0),
(NULL, 'Olteanu', 'Robert Cristian', 20, 'Fundas', 'M', 40.0),
(NULL, 'Ursu', 'Gabriel', 22, 'Portar', 'L', 43.5),
(5, 'Bordun', 'Denis Marian', 24, 'Atacant', 'L', 41.5),
(NULL, 'Fernandes Ferreira', 'Pedro Nuno', 27, 'Mijlocas', 'M', 39.5),
(NULL, 'Gomes Silva', 'Miguel Angelo', 28, 'Fundas', 'M', 43.0),
(NULL, 'Frunza', 'Matei', 30, 'Mijlocas', 'M', 41.0),
(NULL, 'Lungu', 'Teodor', 39, 'Fundas', 'XL', 44.5), -- poziție estimată (lpf.ro nu o listează)
(NULL, 'Zator', 'Dominick Lukasz', 44, 'Fundas', 'L', 42.5), -- poziție estimată (lpf.ro nu o listează)
(NULL, 'Balanica', 'Alexandru Viorel', 77, 'Mijlocas', 'L', 40.5), -- poziție estimată (lpf.ro nu o listează)
(NULL, 'Wagatsuma Ferreira', 'Christian Kendji', 88, 'Fundas', 'L', 44.0);

INSERT INTO categorii_echipament (nume, tip) VALUES
('Kit Joc Acasa', 'Meci'),
('Kit Joc Deplasare', 'Meci'),
('Trening Oficial', 'Prezentare'),
('Ghete Teren Iarba', 'Meci'),
('Veste Departajare', 'Antrenament');

INSERT INTO furnizori (nume_firma, telefon, email) VALUES
('Macron Sport Romania', '0721000111', 'contact@macronsport.ro'),
('Nike Team Distribution', '0722333444', 'comenzi@niketeam.ro'),
('Hervis Corporate SRL', '0744555666', 'b2b@hervis.ro');

INSERT INTO echipamente (categorie_id, furnizor_id, denumire, marime, stoc_total, stoc_disponibil, pret_unitar) VALUES
(1, 1, 'Tricou Oficial Acasa Alb-Rosu', 'M', 20, 18, 190.00),
(1, 1, 'Tricou Oficial Acasa Alb-Rosu', 'L', 20, 18, 190.00),
(3, 1, 'Trening Prezentare Bumbac', 'XL', 15, 14, 320.00),
(4, 2, 'Ghete Nike Tiempo Legend', '42.0', 10, 9, 750.00),
(4, 2, 'Ghete Nike Mercurial Vapor', '43.5', 10, 9, 820.00),
(5, 3, 'Vesta Antrenament Verde Neon', 'L', 30, 29, 35.00);

-- jucator_id = ordinea din lista de mai sus (ex.: 10 = Pinto Lopes #10, 26 = Lungu #39)
INSERT INTO alocari_echipament (jucator_id, echipament_id, cantitate, data_alocarii, data_returnarii, stare_returnare) VALUES
(10, 2, 2, '2026-11-02', NULL, NULL),
(9, 1, 2, '2026-11-02', NULL, NULL),
(26, 3, 1, '2026-11-10', NULL, NULL),
(8, 4, 1, '2026-11-15', NULL, NULL),
(21, 5, 1, '2026-11-15', NULL, NULL),
(3, 6, 1, '2026-11-20', NULL, NULL),
(22, 2, 1, '2026-10-01', '2026-11-28', 'Buna');