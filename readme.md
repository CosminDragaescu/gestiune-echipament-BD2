# Gestiune Echipament Fotbal - SC Otelul Galati

Proiect pentru Baze de Date II. Aplicatie web pentru magazia de echipament a clubului SC Otelul Galati.

Tehnologii: Node.js (Express), EJS, Bootstrap, PostgreSQL.

## Despre aplicatie

Aplicatia tine evidenta echipamentului din magazie: ce exista in stoc, de la ce furnizor vine si ce a primit fiecare jucator. Cand un jucator primeste echipament stocul scade, iar cand il returneaza stocul creste la loc (in afara de cazul in care a fost pierdut). Lotul de jucatori este cel actual al echipei, luat de pe lpf.ro.

## Modelul de date

Baza de date are 8 tabele: roluri, utilizatori, sesiuni, jucatori, categorii_echipament, furnizori, echipamente si alocari_echipament. Tabelul alocari_echipament leaga jucatorii de echipamente. Am folosit chei straine, UNIQUE (email, numar tricou) si CHECK (pozitie, marimi, stoc, date).

## Fixtures

La prima pornire se creeaza tabelele din `init.sql` si se incarca datele de test din `fixtures.sql`: roluri, conturi, cei 29 de jucatori, echipamente, furnizori si cateva alocari.

## CRUD

Jucatorii, echipamentele, alocarile, furnizorii, categoriile si conturile se pot adauga, vedea, edita si sterge. Operatiile care schimba stocul se fac in tranzactii.

## Autentificare

Parolele sunt salvate ca hash (scrypt), nu in clar, si trebuie sa aiba minim 6 caractere si un caracter special. Dupa login, sesiunea e tinuta intr-un cookie si expira dupa 8 ore. Fiecare utilizator isi poate schimba parola.

## Roluri

- Administrator: are acces la tot, inclusiv la conturi
- Magazioner: se ocupa de echipamente si alocari
- Jucator: isi vede profilul si echipamentul primit

## Indecsi

Am adaugat indecsi pe coloanele folosite des la cautari. I-am testat cu EXPLAIN ANALYZE pe 300.000 de randuri: de exemplu, cautarea alocarilor unui jucator a scazut de la 12,7 ms la 0,1 ms.

## Load test

Am testat aplicatia cu autocannon, cu 20 de utilizatori simultan. Dupa optimizari, pagina principala a trecut de la 42 la 81 de cereri pe secunda, fara erori.

## Rapoarte

Se pot descarca in Excel sau CSV: inventarul magaziei, alocarile si situatia pe fiecare jucator. Jucatorii isi pot descarca doar echipamentul lor.
