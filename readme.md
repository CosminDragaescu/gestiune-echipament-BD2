# Sistem Gestiune Echipament Fotbal

Aplicație web pentru gestionarea magaziei de echipamente a unui club de fotbal, conectată la o bază de date PostgreSQL (Neon DB).

Aplicația este construită pentru **SC Oțelul Galați**. Lotul din `fixtures.sql` conține cei 29 de jucători publicați pe [lpf.ro](https://lpf.ro/cluburi/sc-otelul-galati/34) la 12.12.2026. Mărimile la tricou și ghete sunt inventate, pentru că nu sunt publice. Pentru 7 jucători lpf.ro nu listează poziția, așa că poziția lor este estimată și marcată în fișier. Pe o bază de date existentă, `npm run lot:otelul` înlocuiește jucătorii vechi cu acest lot: echipamentul nereturnat revine întâi în stoc, apoi se adaugă câteva alocări demonstrative. Designul (sigla, roșu-albastru-negru, fonturile Bebas Neue și Poppins) urmează site-ul [ascotelul.ro](https://ascotelul.ro/).

## Descrierea temei (Etapa 0)
- În magazie intră echipamente de la diferiți furnizori, împărțite pe categorii și mărimi.
- Fiecare jucător din lot are salvate în baza de date numărul de pe tricou, poziția și mărimile lui la haine și ghete.
- Când un jucător primește echipament, se face o alocare în sistem și scade automat stocul disponibil din magazie.

Rolurile gândite pentru aplicație:
- **Admin:** Are acces la tot, gestionează utilizatorii, jucătorii, furnizorii și rapoartele.
- **Magazioner:** Se ocupă de stocul de echipamente și trece în sistem alocările către jucători.
- **Jucător:** Poate doar să își vadă profilul, mărimile și ce echipament a primit.

## Modelul de date și Fixtures (Etapa 1)
Baza de date este făcută în PostgreSQL și are 7 tabele legate între ele:
1. `roluri` - cele 3 roluri de acces (Admin, Magazioner, Jucător)
2. `utilizatori` - conturile de logare legate de roluri
3. `jucatori` - datele jucătorilor și mărimile lor, legate de contul de utilizator
4. `categorii_echipament` - tipul echipamentului (Meci, Antrenament, Prezentare, Accesorii)
5. `furnizori` - firmele de la care clubul cumpără echipamentul
6. `echipamente` - produsele din magazie, mărimea, prețul și stocul (total vs disponibil)
7. `alocari_echipament` - tabelul care leagă jucătorii de echipamentele primite



## Operații CRUD și descrierea paginilor (Etapa 2)
Interfața web (realizată cu EJS și Bootstrap 5) este organizată sub forma unui panou de administrare împărțit în 4 secțiuni în meniul din stânga, corespunzătoare tabelelor din baza de date:

1. **Secțiunea `jucatori`:**
   - **Read (`SELECT`):** Afișează tabelul cu toți jucătorii din lot ordonați crescător după `numar_tricou`.
   - **Create (`INSERT`):** Fereastră modală (`+ Adaugă în jucatori`) care inserează un jucător nou în baza de date.
   - **Update (`UPDATE`):** Butonul `Editează` de pe fiecare rând permite modificarea datelor și mărimilor jucătorului.
   - **Delete (`DELETE`):** Butonul `Șterge` elimină jucătorul din tabel (și alocările asociate prin `ON DELETE CASCADE`).

2. **Secțiunea `echipamente`:**
   - **Read (`SELECT` cu `INNER JOIN`):** Afișează inventarul din magazie, aducând numele categoriei din `categorii_echipament` și numele firmei din `furnizori`.
   - **Create (`INSERT`):** Adaugă un echipament nou în stoc (inițializând `stoc_disponibil` egal cu `stoc_total`).
   - **Update (`UPDATE`):** Permite actualizarea denumirii, mărimii, stocului total, stocului disponibil și a prețului unitar.
   - **Delete (`DELETE`):** Șterge un articol din magazie (operație blocată automat de baza de date prin `ON DELETE RESTRICT` dacă articolul este deja alocat unui jucător).

3. **Secțiunea `alocari_echipament`:**
   - **Read (`SELECT` cu `INNER JOIN`):** Afișează fișele de predare-primire, unind tabelele `alocari_echipament`, `jucatori` și `echipamente`.
   - **Create (`INSERT` + `UPDATE` stoc):** Când se alocă un echipament, serverul verifică dacă există stoc suficient (`stoc_disponibil >= cantitate`), scade automat bucățile din `echipamente` și inserează rândul în `alocari_echipament`.
   - **Update (`UPDATE`):** Permite modificarea jucătorului, a echipamentului sau a cantității de pe o fișă încă nereturnată. Într-o singură tranzacție, cantitatea veche revine în stoc și se scade cea nouă; dacă stocul nu ajunge, nu se modifică nimic.
   - **Returnare (`UPDATE`):** Butonul `Returnează` completează data returnării și starea echipamentului (bună, uzată, deteriorată, pierdută). Echipamentul revine în stoc, mai puțin cel pierdut. Coloana `stare` arată dacă echipamentul e la jucător sau a fost returnat.
   - **Delete (`DELETE`):** Șterge o înregistrare din tabelul de alocări. Dacă echipamentul nu fusese returnat, revine în stoc.

4. **Secțiunea `furnizori` & `categorii_echipament`:**
   - Conține două tabele alăturate cu formulare rapide pentru vizualizarea (`SELECT`), adăugarea (`INSERT`) și ștergerea (`DELETE`) furnizorilor și a categoriilor de echipament.
## Autentificare (Etapa 3)

Cu `DATABASE_URL` configurat în `.env`, rulează o singură dată `npm run admin:init` din folderul proiectului. Comanda activează contul `admin@echipa.ro` și afișează parola generată în terminal. Dacă acel cont este deja activ, comanda păstrează parola existentă.

Pornește aplicația cu `npm start` și deschide [pagina de autentificare](http://localhost:3000/login). Accesul la datele aplicației cere o sesiune validă, iar serverul verifică rolul și la trimiterea formularelor.

Dacă ai pierdut parola pentru `admin@echipa.ro`, rulează `npm run admin:reset`. Comanda afișează o parolă nouă și închide sesiunile existente ale contului.

Pentru a alege parola administratorului, rulează `npm run admin:reset -- --aleg-parola` și introdu aceeași parolă de două ori în terminal. Parola trebuie să aibă cel puțin 6 caractere, dintre care cel puțin un caracter special (de exemplu `!`, `@`, `#`, `.`).

| Rol | Acces |
| --- | --- |
| Administrator | Toate tabelele și pagina **Conturi**, unde creează și șterge conturi. |
| Magazioner | Consultă lotul și gestionează echipamentele și alocările. |
| Jucător | Își vede propriul profil și propriile alocări de echipament. |

Orice utilizator autentificat își poate schimba parola din **Schimbă parola** (sub adresa de email, în meniul din stânga). Trebuie să introducă parola actuală, iar celelalte sesiuni ale contului se închid. O parolă are cel puțin 6 caractere, dintre care cel puțin un caracter special (de exemplu `!`, `@`, `#`, `.`).

Pentru un jucător nou, adaugă-l mai întâi în lot. Deschide apoi **Conturi**, alege rolul **Jucător**, selectează persoana din listă și stabilește emailul și parola inițială. Conturile demonstrative din fixtures pot fi activate din același formular.

Când un jucător pleacă de la echipă, administratorul apasă **Șterge contul și jucătorul** în **Conturi**, sau **Șterge** în lotul de jucători. Ambele butoane fac același lucru, într-o singură tranzacție: echipamentul pe care jucătorul nu l-a returnat revine în magazie, apoi se șterg jucătorul, alocările lui, contul și sesiunile deschise. Conturile de magazioner și conturile fără jucător asociat se șterg singure. Un administrator nu își poate șterge propriul cont, iar aplicația păstrează mereu cel puțin un administrator.

## Performanță: indecși și load test (Etapa 4)

### Indecși
PostgreSQL creează automat indecși doar pentru `PRIMARY KEY` și `UNIQUE`, nu și pentru cheile străine (`REFERENCES`). La sfârșitul fișierului `init.sql` am adăugat indecși pe coloanele folosite în `JOIN`-uri și filtre. Serverul îi creează la pornire:

| Index | Pe ce interogare ajută |
| --- | --- |
| `alocari_jucator_data_idx` (`jucator_id, data_alocarii DESC`) | Pagina **Profilul meu**: alocările unui jucător, deja sortate după dată. |
| `alocari_nereturnate_idx` (`jucator_id`, parțial `WHERE data_returnarii IS NULL`) | Raportul **Situație pe jucător**: echipament încă nereturnat. |
| `alocari_echipament_idx` (`echipament_id`) | Verificarea `ON DELETE RESTRICT` la ștergerea unui echipament și `JOIN`-ul cu `echipamente`. |
| `echipamente_categorie_idx`, `echipamente_furnizor_idx` | `JOIN`-urile inventarului și verificarea `ON DELETE RESTRICT` la ștergerea unei categorii sau a unui furnizor. |
| `utilizatori_rol_idx`, `sesiuni_utilizator_idx` | Autentificarea (`JOIN` sesiune → utilizator → rol) și ștergerea sesiunilor unui cont. |

Cu datele din fixtures (câteva rânduri), PostgreSQL citește oricum tot tabelul. Ca să se vadă efectul indecșilor, `npm run perf:indecsi` generează **300.000 de alocări** și 20.000 de echipamente în tabele **temporare**, care dispar la deconectare, deci datele aplicației nu sunt atinse. Scriptul măsoară cu `EXPLAIN ANALYZE` aceleași interogări fără indecși și apoi cu ei (mediana din 7 rulări):

| Interogare | Fără index | Cu index | Mai rapid |
| --- | --- | --- | --- |
| Alocările unui jucător | 12,48 ms (Seq Scan) | 0,13 ms (Bitmap Index Scan) | **94x** |
| Echipament nereturnat al unui jucător | 13,97 ms (Seq Scan) | 0,08 ms (index parțial) | **179x** |
| Verificare `ON DELETE RESTRICT` pentru un echipament | 1,43 ms (Seq Scan) | 0,04 ms (Index Only Scan) | **38x** |
| Echipamentele unei categorii | 0,94 ms (Seq Scan) | 0,19 ms (Bitmap Index Scan) | **5x** |

### Load test
`npm run perf:load` (cu aplicația pornită prin `npm start`) folosește [autocannon](https://github.com/mcollina/autocannon): 20 de conexiuni simultane timp de 10 secunde pe fiecare rută. Scriptul creează o sesiune temporară de administrator și o șterge la final. Durata și numărul de conexiuni se pot schimba cu variabilele `DURATA` și `CONEXIUNI`.

Primul load test a arătat că panoul principal era limitat de numărul de conexiuni la baza de date, nu de interogări. `pg` deschide implicit cel mult 10 conexiuni, iar fiecare cerere face 6 interogări către Neon, cu circa 40 ms dus-întors fiecare. Am ridicat limita pool-ului la 25 (variabila `POOL_MAX`) și am trimis în paralel cele 5 interogări independente ale panoului (`Promise.all`):

| Rută | Înainte (cereri/s · latență medie) | După (cereri/s · latență medie) | Erori |
| --- | --- | --- | --- |
| `/` (panoul principal, 6 interogări) | 42 · 464 ms | **81 · 246 ms** | 0 |
| `/rapoarte/inventar/csv` | 133 · 149 ms | **273 · 73 ms** | 0 |
| `/rapoarte/alocari/xlsx` | 103 · 188 ms | **129 · 154 ms** | 0 |

Rezultatele depind de calculator și de distanța până la serverul Neon. Pagina `/login` nu folosește baza de date, așa că rezultatele ei variază doar cu cât de ocupat e procesorul.

## Rapoarte (Etapa 5)
Pagina **Rapoarte** (meniul din stânga) exportă datele în **Excel (.xlsx)**, generat cu biblioteca `exceljs`, și în **CSV**. Fiecare utilizator vede doar rapoartele permise rolului său, iar serverul verifică rolul și la descărcare:

| Raport | Conținut | Roluri |
| --- | --- | --- |
| Inventar magazie | Articolele cu categoria, furnizorul, stocul (total / disponibil / alocat) și valoarea stocului. | Administrator, Magazioner |
| Fișe de alocare | Toate alocările, cu jucătorul, cantitatea, valoarea și starea la returnare. | Administrator, Magazioner |
| Situație pe jucător | Pentru fiecare jucător: numărul de alocări, bucățile și valoarea echipamentului nereturnat (`GROUP BY` + `SUM ... FILTER`). | Administrator, Magazioner |
| Echipamentul meu | Echipamentul primit de jucătorul autentificat. | Jucător |

- **Excel:** foaie cu titlu, data generării, antet fixat și filtre pe coloane. Prețurile au format numeric, iar datele format calendaristic.
- **CSV:** codificare UTF-8 cu BOM, ca Excel să afișeze corect diacriticele. Celulele care încep cu `=`, `+`, `-` sau `@` primesc un apostrof în față, ca să nu fie interpretate drept formule (protecție la *CSV injection*).
- **Adrese:** `/rapoarte/<raport>/xlsx` sau `/rapoarte/<raport>/csv`. Un raport al altui rol întoarce `403`, iar unul inexistent `404`.
