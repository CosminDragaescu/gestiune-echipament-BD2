// Etapa 4: măsoară efectul indecșilor din init.sql pe un volum mare de date.
// Lucrează doar pe tabele TEMPORARE (dispar la deconectare), deci nu atinge datele aplicației.
// Rulare: npm run perf:indecsi
require('dotenv').config();
const { Client } = require('pg');

const NR_JUCATORI = 5000;
const NR_ECHIPAMENTE = 20000;
const NR_ALOCARI = 300000;
const REPETARI = 7;

const interogari = [
    {
        nume: 'Alocările unui jucător (pagina Profilul meu)',
        sql: `SELECT * FROM t_alocari WHERE jucator_id = 1234 ORDER BY data_alocarii DESC`
    },
    {
        nume: 'Echipament nereturnat al unui jucător (raport)',
        sql: `SELECT SUM(cantitate) FROM t_alocari WHERE jucator_id = 1234 AND data_returnarii IS NULL`
    },
    {
        nume: 'Verificare ON DELETE RESTRICT la ștergerea unui echipament',
        sql: `SELECT 1 FROM t_alocari WHERE echipament_id = 555 LIMIT 1`
    },
    {
        nume: 'Echipamentele unei categorii',
        sql: `SELECT * FROM t_echipamente WHERE categorie_id = 7`
    }
];

async function masoara(client, sql) {
    const timpi = [];
    let plan;
    for (let i = 0; i < REPETARI; i++) {
        const { rows } = await client.query(`EXPLAIN (ANALYZE, FORMAT JSON) ${sql}`);
        const rezultat = rows[0]['QUERY PLAN'][0];
        timpi.push(rezultat['Execution Time']);
        plan = rezultat.Plan;
    }
    timpi.sort((a, b) => a - b);
    return { ms: timpi[Math.floor(timpi.length / 2)], scanare: tipScanare(plan) };
}

function tipScanare(nod) {
    if (/Scan/.test(nod['Node Type'])) return nod['Node Type'];
    for (const copil of nod.Plans || []) {
        const gasit = tipScanare(copil);
        if (gasit) return gasit;
    }
    return nod['Node Type'];
}

async function main() {
    if (!process.env.DATABASE_URL) throw new Error('Completează DATABASE_URL în fișierul .env.');
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
        console.log(`Generez ${NR_ALOCARI} alocări și ${NR_ECHIPAMENTE} echipamente în tabele temporare...`);
        await client.query(`
            CREATE TEMP TABLE t_echipamente AS
            SELECT g AS id, 1 + (g % 50) AS categorie_id, 1 + (g % 30) AS furnizor_id,
                   'Articol ' || g AS denumire, 100 AS stoc_total
            FROM generate_series(1, ${NR_ECHIPAMENTE}) g;

            CREATE TEMP TABLE t_alocari AS
            SELECT g AS id,
                   1 + (random() * ${NR_JUCATORI - 1})::int AS jucator_id,
                   1 + (random() * ${NR_ECHIPAMENTE - 1})::int AS echipament_id,
                   1 + (random() * 3)::int AS cantitate,
                   CURRENT_DATE - (random() * 1000)::int AS data_alocarii,
                   CASE WHEN random() < 0.7 THEN CURRENT_DATE END AS data_returnarii
            FROM generate_series(1, ${NR_ALOCARI}) g;

            ANALYZE t_echipamente;
            ANALYZE t_alocari;
        `);

        const fara = [];
        for (const q of interogari) fara.push(await masoara(client, q.sql));

        await client.query(`
            CREATE INDEX ON t_alocari (jucator_id, data_alocarii DESC);
            CREATE INDEX ON t_alocari (echipament_id);
            CREATE INDEX ON t_alocari (jucator_id) WHERE data_returnarii IS NULL;
            CREATE INDEX ON t_echipamente (categorie_id);
            ANALYZE t_echipamente;
            ANALYZE t_alocari;
        `);

        const cu = [];
        for (const q of interogari) cu.push(await masoara(client, q.sql));

        console.log(`\nMediana din ${REPETARI} rulări (EXPLAIN ANALYZE, timp de execuție în PostgreSQL):\n`);
        console.table(interogari.map((q, i) => ({
            'Interogare': q.nume,
            'Fără index (ms)': fara[i].ms.toFixed(3),
            'Plan fără': fara[i].scanare,
            'Cu index (ms)': cu[i].ms.toFixed(3),
            'Plan cu': cu[i].scanare,
            'De câte ori mai rapid': (fara[i].ms / cu[i].ms).toFixed(1) + 'x'
        })));

        const { rows } = await client.query(`
            SELECT tablename, indexname FROM pg_indexes
            WHERE schemaname = 'public' AND indexname LIKE '%_idx' ORDER BY tablename, indexname
        `);
        console.log('\nIndecșii din init.sql prezenți în baza aplicației:');
        console.table(rows);
    } finally {
        await client.end();
    }
}

main().catch(err => {
    console.error('Benchmark eșuat:', err.message);
    process.exitCode = 1;
});
