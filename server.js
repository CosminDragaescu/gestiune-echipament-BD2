require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const fs = require('fs');
const path = require('node:path');
const readline = require('node:readline/promises');
const { Writable } = require('node:stream');
const { adaugaAutentificare, creeazaPrimulAdmin, reseteazaParolaAdmin, stergeJucator } = require('./autentificare');
const { adaugaRapoarte } = require('./rapoarte');

const app = express();
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.use(express.urlencoded({ extended: true }));

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    connectionTimeoutMillis: 10000,
    // Etapa 4: implicit pg deschide maximum 10 conexiuni; load test-ul a arătat că ele limitau debitul.
    max: Number(process.env.POOL_MAX) || 25
});

async function pornesteBazaDeDate() {
    if (!process.env.DATABASE_URL) throw new Error('Completează DATABASE_URL în fișierul .env.');
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        await client.query('SELECT pg_advisory_xact_lock(23002)');
        const schemaSql = fs.readFileSync(path.join(__dirname, 'init.sql'), 'utf8');
        await client.query(schemaSql);

        const rezultat = await client.query('SELECT COUNT(*) FROM roluri');
        if (parseInt(rezultat.rows[0].count) === 0) {
            const fixturesSql = fs.readFileSync(path.join(__dirname, 'fixtures.sql'), 'utf8');
            await client.query(fixturesSql);
            console.log('Fixtures au fost introduse automat in baza de date!');
        }
        await client.query('COMMIT');
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

// Fișierele statice (sigla) sunt publice: pagina de login le folosește înainte de autentificare.
app.use(express.static(path.join(__dirname, 'public'), { maxAge: '7d' }));
adaugaAutentificare(app, pool);
adaugaRapoarte(app, pool);

app.get('/', async (req, res) => {
    try {
        if (res.locals.utilizator.rol === 'JUCATOR') {
            const profil = await pool.query(`
                SELECT nume, prenume, numar_tricou, pozitie, marime_tricou, marime_ghete
                FROM jucatori WHERE utilizator_id = $1
            `, [res.locals.utilizator.id]);
            const alocari = await pool.query(`
                SELECT e.denumire, e.marime, a.cantitate, a.data_alocarii, a.data_returnarii
                FROM alocari_echipament a
                JOIN jucatori j ON j.id = a.jucator_id
                JOIN echipamente e ON e.id = a.echipament_id
                WHERE j.utilizator_id = $1
                ORDER BY a.data_alocarii DESC, a.id DESC
            `, [res.locals.utilizator.id]);
            return res.render('profil', { profil: profil.rows[0], alocari: alocari.rows });
        }
        // Etapa 4: interogările sunt independente, așa că le trimitem în paralel pe conexiuni din pool.
        const [jucatori, categorii, furnizori, echipamente, alocari] = await Promise.all([
            pool.query('SELECT * FROM jucatori ORDER BY numar_tricou ASC'),
            pool.query('SELECT * FROM categorii_echipament ORDER BY id ASC'),
            pool.query(res.locals.esteAdmin
                ? 'SELECT * FROM furnizori ORDER BY id ASC'
                : 'SELECT id, nume_firma FROM furnizori ORDER BY id ASC'),
            pool.query(`
                SELECT e.*, c.nume AS categorie_nume, f.nume_firma AS furnizor_nume
                FROM echipamente e
                JOIN categorii_echipament c ON e.categorie_id = c.id
                JOIN furnizori f ON e.furnizor_id = f.id
                ORDER BY e.id ASC
            `),
            pool.query(`
                SELECT a.*, j.nume, j.prenume, j.numar_tricou, e.denumire, e.marime
                FROM alocari_echipament a
                JOIN jucatori j ON a.jucator_id = j.id
                JOIN echipamente e ON a.echipament_id = e.id
                ORDER BY a.id DESC
            `)
        ]);

        res.render('index', {
            jucatori: jucatori.rows,
            echipamente: echipamente.rows,
            alocari: alocari.rows,
            categorii: categorii.rows,
            furnizori: furnizori.rows,
            eroare: typeof req.query.eroare === 'string' ? req.query.eroare : null
        });
    } catch (err) {
        console.error('Eroare la citirea bazei de date:', err.code || err.name);
        res.status(500).send('Nu s-au putut încărca datele.');
    }
});

// CRUD JUCATORI 
app.post('/jucatori/adauga', async (req, res) => {
    const { nume, prenume, numar_tricou, pozitie, marime_tricou, marime_ghete } = req.body;
    try {
        await pool.query(
            `INSERT INTO jucatori (nume, prenume, numar_tricou, pozitie, marime_tricou, marime_ghete)
             VALUES ($1, $2, $3, $4, $5, $6)`,
            [nume, prenume, numar_tricou, pozitie, marime_tricou, marime_ghete]
        );
        res.redirect('/');
    } catch (err) {
        res.redirect('/?eroare=' + encodeURIComponent('Eroare adaugare jucator: ' + err.message));
    }
});

app.post('/jucatori/editeaza/:id', async (req, res) => {
    const { nume, prenume, numar_tricou, pozitie, marime_tricou, marime_ghete } = req.body;
    try {
        await pool.query(
            `UPDATE jucatori 
             SET nume = $1, prenume = $2, numar_tricou = $3, pozitie = $4, marime_tricou = $5, marime_ghete = $6
             WHERE id = $7`,
            [nume, prenume, numar_tricou, pozitie, marime_tricou, marime_ghete, req.params.id]
        );
        res.redirect('/');
    } catch (err) {
        res.redirect('/?eroare=' + encodeURIComponent('Eroare editare jucator: ' + err.message));
    }
});

app.post('/jucatori/sterge/:id', async (req, res) => {
    const client = await pool.connect();
    try {
        // Jucătorul pleacă de la echipă: dispare din lot împreună cu contul lui.
        await client.query('BEGIN');
        await stergeJucator(client, req.params.id);
        await client.query('COMMIT');
        res.redirect('/');
    } catch (err) {
        await client.query('ROLLBACK');
        res.redirect('/?eroare=' + encodeURIComponent('Nu se poate sterge jucatorul: ' + err.message));
    } finally {
        client.release();
    }
});

//  CRUD ECHIPAMENTE
app.post('/echipamente/adauga', async (req, res) => {
    const { categorie_id, furnizor_id, denumire, marime, stoc_total, pret_unitar } = req.body;
    try {
        await pool.query(
            `INSERT INTO echipamente (categorie_id, furnizor_id, denumire, marime, stoc_total, stoc_disponibil, pret_unitar)
             VALUES ($1, $2, $3, $4, $5, $5, $6)`,
            [categorie_id, furnizor_id, denumire, marime, stoc_total, pret_unitar]
        );
        res.redirect('/');
    } catch (err) {
        res.redirect('/?eroare=' + encodeURIComponent('Eroare adaugare echipament: ' + err.message));
    }
});

app.post('/echipamente/editeaza/:id', async (req, res) => {
    const { denumire, marime, stoc_total, stoc_disponibil, pret_unitar } = req.body;
    try {
        await pool.query(
            `UPDATE echipamente 
             SET denumire = $1, marime = $2, stoc_total = $3, stoc_disponibil = $4, pret_unitar = $5
             WHERE id = $6`,
            [denumire, marime, stoc_total, stoc_disponibil, pret_unitar, req.params.id]
        );
        res.redirect('/');
    } catch (err) {
        res.redirect('/?eroare=' + encodeURIComponent('Eroare actualizare stoc: ' + err.message));
    }
});

app.post('/echipamente/sterge/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM echipamente WHERE id = $1', [req.params.id]);
        res.redirect('/');
    } catch (err) {
        res.redirect('/?eroare=' + encodeURIComponent('Echipamentul este alocat unor jucatori si nu poate fi sters!'));
    }
});

//  CRUD ALOCARI ECHIPAMENT 
app.post('/alocari/adauga', async (req, res) => {
    const { jucator_id, echipament_id, cantitate } = req.body;
    try {
        await inTranzactie(async client => {
            const updateStoc = await client.query(
                `UPDATE echipamente SET stoc_disponibil = stoc_disponibil - $1
                 WHERE id = $2 AND stoc_disponibil >= $1 RETURNING id`,
                [cantitate, echipament_id]
            );
            if (updateStoc.rowCount === 0) throw new EroareUtilizator('Stoc disponibil insuficient pentru acest echipament!');
            await client.query(
                `INSERT INTO alocari_echipament (jucator_id, echipament_id, cantitate, data_alocarii)
                 VALUES ($1, $2, $3, CURRENT_DATE)`,
                [jucator_id, echipament_id, cantitate]
            );
        });
        res.redirect('/');
    } catch (err) {
        res.redirect(mesajEroare('Alocarea nu a putut fi salvată.', err));
    }
});

// Rulează `lucru(client)` într-o tranzacție; orice eroare anulează tot.
async function inTranzactie(lucru) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const rezultat = await lucru(client);
        await client.query('COMMIT');
        return rezultat;
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

class EroareUtilizator extends Error {}
const mesajEroare = (prefix, err) => '/?eroare=' + encodeURIComponent(err instanceof EroareUtilizator ? err.message : prefix);
const STARI_RETURNARE = ['Buna', 'Uzata', 'Deteriorata', 'Pierduta'];

app.post('/alocari/editeaza/:id', async (req, res) => {
    const jucatorId = Number(req.body.jucator_id);
    const echipamentId = Number(req.body.echipament_id);
    const cantitate = Number(req.body.cantitate);
    try {
        if (![jucatorId, echipamentId, cantitate].every(n => Number.isInteger(n) && n > 0)) {
            throw new EroareUtilizator('Completează jucătorul, echipamentul și o cantitate pozitivă.');
        }
        await inTranzactie(async client => {
            const { rows } = await client.query('SELECT * FROM alocari_echipament WHERE id = $1 FOR UPDATE', [req.params.id]);
            const alocare = rows[0];
            if (!alocare) throw new EroareUtilizator('Alocarea nu mai există.');
            if (alocare.data_returnarii) throw new EroareUtilizator('Alocarea a fost deja returnată și nu mai poate fi modificată.');
            // Echipamentul vechi revine în magazie, apoi se scade cel nou (poate fi același articol).
            await client.query('UPDATE echipamente SET stoc_disponibil = stoc_disponibil + $1 WHERE id = $2',
                [alocare.cantitate, alocare.echipament_id]);
            const scazut = await client.query(`
                UPDATE echipamente SET stoc_disponibil = stoc_disponibil - $1
                WHERE id = $2 AND stoc_disponibil >= $1 RETURNING id`, [cantitate, echipamentId]);
            if (!scazut.rowCount) throw new EroareUtilizator('Stoc disponibil insuficient pentru echipamentul ales.');
            await client.query('UPDATE alocari_echipament SET jucator_id = $1, echipament_id = $2, cantitate = $3 WHERE id = $4',
                [jucatorId, echipamentId, cantitate, req.params.id]);
        });
        res.redirect('/');
    } catch (err) {
        res.redirect(mesajEroare('Alocarea nu a putut fi modificată.', err));
    }
});

app.post('/alocari/returneaza/:id', async (req, res) => {
    const { stare_returnare } = req.body;
    try {
        if (!STARI_RETURNARE.includes(stare_returnare)) throw new EroareUtilizator('Alege starea echipamentului la returnare.');
        await inTranzactie(async client => {
            const { rows } = await client.query('SELECT * FROM alocari_echipament WHERE id = $1 FOR UPDATE', [req.params.id]);
            const alocare = rows[0];
            if (!alocare) throw new EroareUtilizator('Alocarea nu mai există.');
            if (alocare.data_returnarii) throw new EroareUtilizator('Echipamentul a fost deja returnat.');
            await client.query(
                `UPDATE alocari_echipament SET data_returnarii = CURRENT_DATE, stare_returnare = $1 WHERE id = $2`,
                [stare_returnare, req.params.id]);
            // Un echipament pierdut nu mai revine în magazie.
            if (stare_returnare !== 'Pierduta') {
                await client.query('UPDATE echipamente SET stoc_disponibil = stoc_disponibil + $1 WHERE id = $2',
                    [alocare.cantitate, alocare.echipament_id]);
            }
        });
        res.redirect('/');
    } catch (err) {
        res.redirect(mesajEroare('Echipamentul nu a putut fi returnat.', err));
    }
});

app.post('/alocari/sterge/:id', async (req, res) => {
    try {
        await inTranzactie(async client => {
            const { rows } = await client.query('DELETE FROM alocari_echipament WHERE id = $1 RETURNING *', [req.params.id]);
            // O alocare ștearsă înainte de returnare nu trebuie să blocheze stocul.
            if (rows[0] && !rows[0].data_returnarii) {
                await client.query('UPDATE echipamente SET stoc_disponibil = stoc_disponibil + $1 WHERE id = $2',
                    [rows[0].cantitate, rows[0].echipament_id]);
            }
        });
        res.redirect('/');
    } catch (err) {
        res.redirect(mesajEroare('Alocarea nu a putut fi ștearsă.', err));
    }
});

// CRUD FURNIZORI si CATEGORII
app.post('/furnizori/adauga', async (req, res) => {
    const { nume_firma, telefon, email } = req.body;
    try {
        await pool.query('INSERT INTO furnizori (nume_firma, telefon, email) VALUES ($1, $2, $3)', [nume_firma, telefon, email]);
        res.redirect('/');
    } catch (err) {
        res.redirect('/?eroare=' + encodeURIComponent('Eroare furnizor: ' + err.message));
    }
});

app.post('/furnizori/editeaza/:id', async (req, res) => {
    const { nume_firma, telefon, email } = req.body;
    try {
        await pool.query('UPDATE furnizori SET nume_firma = $1, telefon = $2, email = $3 WHERE id = $4',
            [nume_firma, telefon, email, req.params.id]);
        res.redirect('/');
    } catch (err) {
        res.redirect('/?eroare=' + encodeURIComponent(err.code === '23505'
            ? 'Există deja un furnizor cu acest nume sau email.' : 'Furnizorul nu a putut fi modificat.'));
    }
});

app.post('/furnizori/sterge/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM furnizori WHERE id = $1', [req.params.id]);
        res.redirect('/');
    } catch (err) {
        res.redirect('/?eroare=' + encodeURIComponent('Furnizorul are echipamente asociate si nu poate fi sters!'));
    }
});

app.post('/categorii/adauga', async (req, res) => {
    const { nume, tip } = req.body;
    try {
        await pool.query('INSERT INTO categorii_echipament (nume, tip) VALUES ($1, $2)', [nume, tip]);
        res.redirect('/');
    } catch (err) {
        res.redirect('/?eroare=' + encodeURIComponent('Eroare categorie: ' + err.message));
    }
});

app.post('/categorii/editeaza/:id', async (req, res) => {
    const { nume, tip } = req.body;
    try {
        await pool.query('UPDATE categorii_echipament SET nume = $1, tip = $2 WHERE id = $3', [nume, tip, req.params.id]);
        res.redirect('/');
    } catch (err) {
        res.redirect('/?eroare=' + encodeURIComponent(err.code === '23505'
            ? 'Există deja o categorie cu acest nume.' : 'Categoria nu a putut fi modificată.'));
    }
});

app.post('/categorii/sterge/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM categorii_echipament WHERE id = $1', [req.params.id]);
        res.redirect('/');
    } catch (err) {
        res.redirect('/?eroare=' + encodeURIComponent('Categoria este folosita si nu poate fi stearsa!'));
    }
});

app.use((err, req, res, next) => {
    console.error('Eroare aplicație:', err.code || err.name);
    if (res.headersSent) return next(err);
    res.status(500).send('Cererea nu a putut fi procesată.');
});

async function citesteParolaAdmin() {
    if (!process.stdin.isTTY) throw new Error('Rulează comanda într-un terminal interactiv.');
    const iesireAscunsa = new Writable({ write(_date, _codificare, gata) { gata(); } });
    const terminal = readline.createInterface({ input: process.stdin, output: iesireAscunsa, terminal: true });
    const anulare = new AbortController();
    terminal.once('SIGINT', () => terminal.close());
    terminal.once('close', () => anulare.abort());
    try {
        process.stdout.write('Parolă nouă (minimum 6 caractere, cel puțin unul special; introducere ascunsă): ');
        const parola = await terminal.question('', { signal: anulare.signal });
        process.stdout.write('\nConfirmă parola: ');
        const confirmare = await terminal.question('', { signal: anulare.signal });
        if (parola !== confirmare) throw new Error('Parolele introduse nu coincid.');
        return parola;
    } finally {
        terminal.close();
        process.stdout.write('\n');
    }
}

async function porneste() {
    if (process.argv.includes('--resetare-admin')) {
        const parolaAleasa = process.argv.includes('--aleg-parola');
        const parola = parolaAleasa ? await citesteParolaAdmin() : undefined;
        await pornesteBazaDeDate();
        const cont = await reseteazaParolaAdmin(pool, parola);
        if (!cont) throw new Error('Contul admin@echipa.ro nu a fost găsit cu rolul ADMIN.');
        console.log('Email administrator:', cont.email);
        if (parolaAleasa) console.log('Parola aleasă a fost salvată.');
        else console.log('Parola nouă:', cont.parola);
        await pool.end();
        return;
    }
    await pornesteBazaDeDate();
    if (process.argv.includes('--initializare-admin')) {
        const cont = await creeazaPrimulAdmin(pool);
        if (cont) {
            console.log('Email administrator:', cont.email);
            console.log('Parola inițială:', cont.parola);
        } else {
            console.log('Contul admin@echipa.ro există deja. Dacă ai uitat parola, rulează npm run admin:reset.');
        }
        await pool.end();
        return;
    }

    const port = process.env.PORT || 3000;
    app.listen(port, () => console.log(`Serverul ruleaza pe http://localhost:${port}`));
}

porneste().catch(async err => {
    console.error('Pornirea a eșuat:', err.code || err.message);
    await pool.end();
    process.exitCode = 1;
});
