require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const fs = require('fs');
const path = require('node:path');
const readline = require('node:readline/promises');
const { Writable } = require('node:stream');
const { adaugaAutentificare, creeazaPrimulAdmin, reseteazaParolaAdmin } = require('./autentificare');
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
    try {
        await pool.query('DELETE FROM jucatori WHERE id = $1', [req.params.id]);
        res.redirect('/');
    } catch (err) {
        res.redirect('/?eroare=' + encodeURIComponent('Nu se poate sterge jucatorul: ' + err.message));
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
        const updateStoc = await pool.query(
            `UPDATE echipamente SET stoc_disponibil = stoc_disponibil - $1 
             WHERE id = $2 AND stoc_disponibil >= $1 RETURNING id`,
            [cantitate, echipament_id]
        );
        if (updateStoc.rowCount === 0) {
            return res.redirect('/?eroare=' + encodeURIComponent('Stoc disponibil insuficient pentru acest echipament!'));
        }
        await pool.query(
            `INSERT INTO alocari_echipament (jucator_id, echipament_id, cantitate, data_alocarii)
             VALUES ($1, $2, $3, CURRENT_DATE)`,
            [jucator_id, echipament_id, cantitate]
        );
        res.redirect('/');
    } catch (err) {
        res.redirect('/?eroare=' + encodeURIComponent('Eroare la alocare: ' + err.message));
    }
});

app.post('/alocari/returneaza/:id', async (req, res) => {
    const { stare_returnare } = req.body;
    try {
        const alocare = await pool.query('SELECT * FROM alocari_echipament WHERE id = $1', [req.params.id]);
        if (alocare.rows.length > 0 && !alocare.rows[0].data_returnarii) {
            await pool.query(
                `UPDATE alocari_echipament SET data_returnarii = CURRENT_DATE, stare_returnare = $1 WHERE id = $2`,
                [stare_returnare, req.params.id]
            );
            if (stare_returnare !== 'Pierduta') {
                await pool.query(
                    `UPDATE echipamente SET stoc_disponibil = stoc_disponibil + $1 WHERE id = $2`,
                    [alocare.rows[0].cantitate, alocare.rows[0].echipament_id]
                );
            }
        }
        res.redirect('/');
    } catch (err) {
        res.redirect('/?eroare=' + encodeURIComponent('Eroare la returnare: ' + err.message));
    }
});

app.post('/alocari/sterge/:id', async (req, res) => {
    try {
        await pool.query('DELETE FROM alocari_echipament WHERE id = $1', [req.params.id]);
        res.redirect('/');
    } catch (err) {
        res.redirect('/?eroare=' + encodeURIComponent('Eroare stergere alocare: ' + err.message));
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
        process.stdout.write('Parolă nouă (12–128 de caractere, introducere ascunsă): ');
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
