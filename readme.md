# Sistem Gestiune Echipament Fotbal

Aplicație web pentru gestionarea magaziei de echipamente a unui club de fotbal, conectată la o bază de date PostgreSQL (Neon DB).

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
   - **Update (`UPDATE`):** Permite modificarea jucătorului, a echipamentului sau a cantității de pe o fișă.
   - **Delete (`DELETE`):** Șterge o înregistrare din tabelul de alocări.

4. **Secțiunea `furnizori` & `categorii_echipament`:**
   - Conține două tabele alăturate cu formulare rapide pentru vizualizarea (`SELECT`), adăugarea (`INSERT`) și ștergerea (`DELETE`) furnizorilor și a categoriilor de echipament.