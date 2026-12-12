// Etapa 5: rapoarte exportabile în CSV și Excel (.xlsx), filtrate după rolul utilizatorului.
const ExcelJS = require('exceljs');

const MAGAZIE = ['ADMIN', 'MAGAZIONER'];

// tip: 'text' | 'numar' | 'bani' | 'data'
const rapoarte = {
    inventar: {
        titlu: 'Inventar magazie',
        descriere: 'Toate articolele din magazie cu categoria, furnizorul, stocul și valoarea stocului.',
        roluri: MAGAZIE,
        coloane: [
            ['denumire', 'Denumire', 'text'], ['marime', 'Mărime', 'text'], ['categorie', 'Categorie', 'text'],
            ['tip', 'Tip', 'text'], ['furnizor', 'Furnizor', 'text'], ['stoc_total', 'Stoc total', 'numar'],
            ['stoc_disponibil', 'Stoc disponibil', 'numar'], ['stoc_alocat', 'Stoc alocat', 'numar'],
            ['pret_unitar', 'Preț unitar (RON)', 'bani'], ['valoare_stoc', 'Valoare stoc (RON)', 'bani']
        ],
        sql: `
            SELECT e.denumire, e.marime, c.nume AS categorie, c.tip, f.nume_firma AS furnizor,
                   e.stoc_total, e.stoc_disponibil, e.stoc_total - e.stoc_disponibil AS stoc_alocat,
                   e.pret_unitar, e.stoc_total * e.pret_unitar AS valoare_stoc
            FROM echipamente e
            JOIN categorii_echipament c ON c.id = e.categorie_id
            JOIN furnizori f ON f.id = e.furnizor_id
            ORDER BY c.nume, e.denumire, e.marime`
    },
    alocari: {
        titlu: 'Fișe de alocare',
        descriere: 'Toate alocările de echipament către jucători, cu valoarea și starea la returnare.',
        roluri: MAGAZIE,
        coloane: [
            ['data_alocarii', 'Data alocării', 'data'], ['numar_tricou', 'Nr. tricou', 'numar'],
            ['jucator', 'Jucător', 'text'], ['denumire', 'Echipament', 'text'], ['marime', 'Mărime', 'text'],
            ['cantitate', 'Cantitate', 'numar'], ['valoare', 'Valoare (RON)', 'bani'],
            ['data_returnarii', 'Data returnării', 'data'], ['stare_returnare', 'Stare la returnare', 'text']
        ],
        sql: `
            SELECT a.data_alocarii, j.numar_tricou, j.nume || ' ' || j.prenume AS jucator,
                   e.denumire, e.marime, a.cantitate, a.cantitate * e.pret_unitar AS valoare,
                   a.data_returnarii, a.stare_returnare
            FROM alocari_echipament a
            JOIN jucatori j ON j.id = a.jucator_id
            JOIN echipamente e ON e.id = a.echipament_id
            ORDER BY a.data_alocarii DESC, a.id DESC`
    },
    'pe-jucator': {
        titlu: 'Situație pe jucător',
        descriere: 'Pentru fiecare jucător din lot: câte alocări are și ce echipament nu a returnat încă.',
        roluri: MAGAZIE,
        coloane: [
            ['numar_tricou', 'Nr. tricou', 'numar'], ['jucator', 'Jucător', 'text'], ['pozitie', 'Poziție', 'text'],
            ['nr_alocari', 'Nr. alocări', 'numar'], ['bucati_nereturnate', 'Bucăți nereturnate', 'numar'],
            ['valoare_nereturnata', 'Valoare nereturnată (RON)', 'bani']
        ],
        sql: `
            SELECT j.numar_tricou, j.nume || ' ' || j.prenume AS jucator, j.pozitie,
                   COUNT(a.id) AS nr_alocari,
                   COALESCE(SUM(a.cantitate) FILTER (WHERE a.data_returnarii IS NULL), 0) AS bucati_nereturnate,
                   COALESCE(SUM(a.cantitate * e.pret_unitar) FILTER (WHERE a.data_returnarii IS NULL), 0) AS valoare_nereturnata
            FROM jucatori j
            LEFT JOIN alocari_echipament a ON a.jucator_id = j.id
            LEFT JOIN echipamente e ON e.id = a.echipament_id
            GROUP BY j.id
            ORDER BY j.numar_tricou`
    },
    'echipamentul-meu': {
        titlu: 'Echipamentul meu',
        descriere: 'Echipamentul primit de tine, cu datele de alocare și returnare.',
        roluri: ['JUCATOR'],
        parametri: utilizator => [utilizator.id],
        coloane: [
            ['data_alocarii', 'Data alocării', 'data'], ['denumire', 'Echipament', 'text'],
            ['marime', 'Mărime', 'text'], ['cantitate', 'Cantitate', 'numar'],
            ['data_returnarii', 'Data returnării', 'data'], ['stare_returnare', 'Stare la returnare', 'text']
        ],
        sql: `
            SELECT a.data_alocarii, e.denumire, e.marime, a.cantitate, a.data_returnarii, a.stare_returnare
            FROM alocari_echipament a
            JOIN jucatori j ON j.id = a.jucator_id
            JOIN echipamente e ON e.id = a.echipament_id
            WHERE j.utilizator_id = $1
            ORDER BY a.data_alocarii DESC, a.id DESC`
    }
};

function dataIso(data) {
    const zz = String(data.getDate()).padStart(2, '0');
    const ll = String(data.getMonth() + 1).padStart(2, '0');
    return `${data.getFullYear()}-${ll}-${zz}`;
}

// pg întoarce NUMERIC și COUNT ca text; le convertim după tipul coloanei.
function valoare(rand, [cheie, , tip]) {
    const v = rand[cheie];
    if (v === null || v === undefined) return null;
    if (tip === 'numar' || tip === 'bani') return Number(v);
    return v;
}

// Protecție la „CSV injection”: o celulă care începe cu = + - @ ar fi interpretată ca formulă în Excel.
function celulaCsv(v, tip) {
    if (v === null) return '';
    let text = tip === 'data' ? dataIso(v) : tip === 'bani' ? v.toFixed(2) : String(v);
    if (tip === 'text' && /^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function genereazaCsv(raport, randuri) {
    const linii = [raport.coloane.map(([, eticheta]) => celulaCsv(eticheta, 'text')).join(',')];
    for (const rand of randuri) {
        linii.push(raport.coloane.map(col => celulaCsv(valoare(rand, col), col[2])).join(','));
    }
    return '﻿' + linii.join('\r\n') + '\r\n'; // BOM: Excel afișează corect diacriticele
}

async function genereazaExcel(raport, randuri, utilizator) {
    const carte = new ExcelJS.Workbook();
    carte.creator = 'Gestiune Echipament Fotbal';
    carte.created = new Date();
    const foaie = carte.addWorksheet(raport.titlu.slice(0, 31), { views: [{ state: 'frozen', ySplit: 3 }] });

    foaie.mergeCells(1, 1, 1, raport.coloane.length);
    foaie.getCell(1, 1).value = raport.titlu;
    foaie.getCell(1, 1).font = { bold: true, size: 14 };
    foaie.getCell(2, 1).value = `Generat la ${new Date().toLocaleString('ro-RO')} de ${utilizator.email}`;
    foaie.getCell(2, 1).font = { italic: true, color: { argb: 'FF6B7280' } };

    foaie.columns = raport.coloane.map(([cheie, eticheta, tip]) => ({
        key: cheie,
        width: Math.max(eticheta.length + 2, tip === 'text' ? 22 : 14),
        style: tip === 'bani' ? { numFmt: '#,##0.00' } : tip === 'data' ? { numFmt: 'dd.mm.yyyy' } : {}
    }));
    const antet = foaie.getRow(3);
    antet.values = raport.coloane.map(([, eticheta]) => eticheta);
    antet.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    antet.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF111827' } };

    for (const rand of randuri) {
        foaie.addRow(Object.fromEntries(raport.coloane.map(col => {
            const v = valoare(rand, col);
            // ExcelJS scrie datele în UTC; mutăm data locală la miezul nopții UTC ca să nu se schimbe ziua.
            return [col[0], col[2] === 'data' && v ? new Date(Date.UTC(v.getFullYear(), v.getMonth(), v.getDate())) : v];
        })));
    }
    if (randuri.length) {
        foaie.autoFilter = { from: { row: 3, column: 1 }, to: { row: 3 + randuri.length, column: raport.coloane.length } };
    }
    return carte.xlsx.writeBuffer();
}

function rapoartePermise(utilizator) {
    return Object.entries(rapoarte)
        .filter(([, r]) => r.roluri.includes(utilizator.rol))
        .map(([id, r]) => ({ id, titlu: r.titlu, descriere: r.descriere }));
}

function adaugaRapoarte(app, pool) {
    async function citeste(raport, utilizator) {
        const { rows } = await pool.query(raport.sql, raport.parametri ? raport.parametri(utilizator) : []);
        return rows;
    }

    app.get('/rapoarte', async (req, res, next) => {
        try {
            const utilizator = res.locals.utilizator;
            const lista = rapoartePermise(utilizator);
            for (const r of lista) r.randuri = (await citeste(rapoarte[r.id], utilizator)).length;
            res.render('rapoarte', { rapoarte: lista });
        } catch (err) {
            next(err);
        }
    });

    app.get('/rapoarte/:id/:format', async (req, res, next) => {
        const utilizator = res.locals.utilizator;
        const raport = Object.hasOwn(rapoarte, req.params.id) ? rapoarte[req.params.id] : null;
        if (!raport || !['csv', 'xlsx'].includes(req.params.format)) return res.status(404).send('Raportul nu există.');
        if (!raport.roluri.includes(utilizator.rol)) return res.status(403).send('Nu ai acces la acest raport.');
        try {
            const randuri = await citeste(raport, utilizator);
            const fisier = `${req.params.id}-${dataIso(new Date())}.${req.params.format}`;
            res.attachment(fisier);
            if (req.params.format === 'csv') {
                res.type('text/csv; charset=utf-8').send(genereazaCsv(raport, randuri));
            } else {
                res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
                    .send(Buffer.from(await genereazaExcel(raport, randuri, utilizator)));
            }
        } catch (err) {
            next(err);
        }
    });
}

module.exports = { adaugaRapoarte, genereazaCsv, genereazaExcel, rapoarte };
