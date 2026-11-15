require('dotenv').config();
const express = require('express');
const { Pool } = require('pg');
const fs = require('fs');

const app = express();
app.set('view engine', 'ejs');
app.use(express.urlencoded({ extended: true }));

const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

async function pornesteBazaDeDate() {
    try {
        const schemaSql = fs.readFileSync('./init.sql', 'utf8');
        await pool.query(schemaSql);

        const rezultat = await pool.query('SELECT COUNT(*) FROM roluri');
        if (parseInt(rezultat.rows[0].count) === 0) {
            const fixturesSql = fs.readFileSync('./fixtures.sql', 'utf8');
            await pool.query(fixturesSql);
            console.log('Fixtures au fost introduse automat in baza de date!');
        }
    } catch (err) {
        console.error('Eroare initializare DB:', err.message);
    }
}

app.get('/', async (req, res) => {
    try {
        const jucatori = await pool.query('SELECT * FROM jucatori ORDER BY numar_tricou ASC');
        const categorii = await pool.query('SELECT * FROM categorii_echipament ORDER BY id ASC');
        const furnizori = await pool.query('SELECT * FROM furnizori ORDER BY id ASC');
        
        const echipamente = await pool.query(`
            SELECT e.*, c.nume AS categorie_nume, f.nume_firma AS furnizor_nume
            FROM echipamente e
            JOIN categorii_echipament c ON e.categorie_id = c.id
            JOIN furnizori f ON e.furnizor_id = f.id
            ORDER BY e.id ASC
        `);

        const alocari = await pool.query(`
            SELECT a.*, j.nume, j.prenume, j.numar_tricou, e.denumire, e.marime
            FROM alocari_echipament a
            JOIN jucatori j ON a.jucator_id = j.id
            JOIN echipamente e ON a.echipament_id = e.id
            ORDER BY a.id DESC
        `);

        res.render('index', {
            jucatori: jucatori.rows,
            echipamente: echipamente.rows,
            alocari: alocari.rows,
            categorii: categorii.rows,
            furnizori: furnizori.rows,
            eroare: req.query.eroare || null
        });
    } catch (err) {
        res.status(500).send('Eroare la citirea bazei de date: ' + err.message);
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

app.listen(3000, async () => {
    await pornesteBazaDeDate();
    console.log('Serverul ruleaza pe http://localhost:3000');
});