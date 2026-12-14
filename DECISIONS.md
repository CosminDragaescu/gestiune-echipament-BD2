# Decision log

Deciziile importante luate in proiect si de ce.

## 1. PostgreSQL ca baza de date 

Am ales PostgreSQL, gazduit pe Neon. Are tot ce trebuie pentru proiect: constrangeri CHECK, chei straine cu ON DELETE, tranzactii si EXPLAIN ANALYZE pentru indecsi. Neon e gratuit si merge si de pe calculator si de pe Render.

## 2. Tabel separat pentru alocari 

Un jucator poate primi mai multe echipamente si un echipament poate fi dat la mai multi jucatori, asa ca am facut tabelul `alocari_echipament` intre ele. Tot acolo tin data, cantitatea si starea la returnare.

## 3. Doua coloane de stoc 

`stoc_total` si `stoc_disponibil`, cu regula `stoc_disponibil <= stoc_total`. Asa se vede imediat cat e in magazie si cat e dat la jucatori, fara sa adun alocarile de fiecare data.

## 4. ON DELETE diferit pe fiecare relatie 

- RESTRICT pe echipamente, categorii si furnizori: nu se poate sterge ceva ce e inca folosit.
- CASCADE pe alocari cand se sterge un jucator: alocarile lui nu mai au sens fara el.
- SET NULL pe contul jucatorului: daca se sterge doar contul, jucatorul ramane in lot.

## 5. Tranzactii la operatiile cu stoc 

Alocarea, editarea, returnarea si stergerea unei alocari modifica si stocul. Le fac intr-o tranzactie ca sa nu ramana stocul gresit daca un pas da eroare.

## 6. Parole cu scrypt 
Parolele se salveaza ca hash scrypt cu sare, nu in clar. Scrypt e incet intentionat, deci ghicirea parolelor dureaza mult. E inclus in Node, nu trebuie alta biblioteca.

## 7. Sesiuni in baza de date, nu JWT 

Tokenul sta intr-un cookie, iar in baza tin doar hash-ul lui. Avantajul fata de JWT e ca pot inchide o sesiune imediat (la delogare sau la schimbarea parolei).

## 8. Trei roluri 

Administrator, Magazioner si Jucator, pentru ca asa se imparte munca intr-un club: conducerea, omul de la magazie si jucatorii. Drepturile se verifica pe server, nu doar ascunzand butoanele.

## 9. Indecsi pe cheile straine 

PostgreSQL nu face singur index pe cheile straine. I-am adaugat pe cele folosite la cautari si am verificat cu EXPLAIN ANALYZE pe 300.000 de randuri. Pentru echipamentul nereturnat am folosit un index partial (`WHERE data_returnarii IS NULL`), care e mai mic.

## 10. Pool de 25 de conexiuni 

La load test pagina principala ducea doar 42 cereri/s pentru ca implicit sunt doar 10 conexiuni la baza. Am marit pool-ul la 25 si am rulat interogarile paginii in paralel: am ajuns la 81 cereri/s.

## 11. Rapoarte in Excel si CSV 

Excel pentru cine vrea sa le deschida direct, CSV pentru import in alte programe. In CSV am pus BOM ca sa apara corect diacriticele in Excel.

## 12. Lotul real SC Otelul Galati 

Am inlocuit jucatorii de test cu lotul actual de pe lpf.ro, ca aplicatia sa arate ca un caz real.

## 13. Parola minim 6 caractere + caracter special 

Initial era minim 12 caractere, dar era incomod pentru jucatori. Am ales 6 caractere si cel putin un caracter special.

## 14. Stergerea contului sterge si jucatorul 

Cand un jucator pleaca de la echipa, adminul ii sterge contul si jucatorul dispare si din lot. Inainte de stergere, echipamentul nereturnat se pune inapoi in stoc.
