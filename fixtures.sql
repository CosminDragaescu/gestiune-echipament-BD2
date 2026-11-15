INSERT INTO roluri (nume, descriere) VALUES
('ADMIN', 'Acces complet la toate sectiunile si rapoartele aplicatiei'),
('MAGAZIONER', 'Gestioneaza stocurile de echipamente si alocarile catre jucatori'),
('JUCATOR', 'Vizualizeaza propriul profil si echipamentele primite');

INSERT INTO utilizatori (email, parola, rol_id) VALUES
('admin@echipa.ro', 'parola_hash_admin', 1),
('magazie@echipa.ro', 'parola_hash_magazie', 2),
('popescu.andrei@echipa.ro', 'parola_hash_jucator1', 3),
('ionescu.vlad@echipa.ro', 'parola_hash_jucator2', 3),
('stan.matei@echipa.ro', 'parola_hash_jucator3', 3);

INSERT INTO jucatori (utilizator_id, nume, prenume, numar_tricou, pozitie, marime_tricou, marime_ghete) VALUES
(3, 'Popescu', 'Andrei', 10, 'Mijlocas', 'M', 42.0),
(4, 'Ionescu', 'Vlad', 9, 'Atacant', 'L', 43.5),
(5, 'Stan', 'Matei', 1, 'Portar', 'XL', 45.0),
(NULL, 'Marin', 'Cristian', 4, 'Fundas', 'L', 43.0),
(NULL, 'Dumitru', 'Alex', 7, 'Mijlocas', 'S', 40.5);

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
(1, 1, 'Tricou Oficial Acasa Alb-Rosu', 'L', 20, 19, 190.00),
(3, 1, 'Trening Prezentare Bumbac', 'XL', 15, 14, 320.00),
(4, 2, 'Ghete Nike Tiempo Legend', '42.0', 10, 9, 750.00),
(4, 2, 'Ghete Nike Mercurial Vapor', '43.5', 10, 9, 820.00),
(5, 3, 'Vesta Antrenament Verde Neon', 'L', 30, 30, 35.00);

INSERT INTO alocari_echipament (jucator_id, echipament_id, cantitate, data_alocarii, data_returnarii, stare_returnare) VALUES
(1, 1, 2, '2026-09-01', NULL, NULL),
(1, 4, 1, '2026-09-01', NULL, NULL),
(2, 2, 1, '2026-09-02', NULL, NULL),
(2, 5, 1, '2026-09-02', '2026-10-15', 'Uzata'),
(3, 3, 1, '2026-09-05', NULL, NULL);