// Etapa 4: load test HTTP cu autocannon pe aplicația pornită (npm start).
// Creează o sesiune temporară de administrator, trimite cereri concurente și șterge sesiunea la final.
// Rulare: npm run perf:load   (opțional: URL=http://localhost:3000 DURATA=10 CONEXIUNI=20)
require('dotenv').config();
const { createHash, randomBytes } = require('node:crypto');
const { Pool } = require('pg');
const autocannon = require('autocannon');

const URL_BAZA = process.env.URL || `http://localhost:${process.env.PORT || 3000}`;
const DURATA = Number(process.env.DURATA) || 10;
const CONEXIUNI = Number(process.env.CONEXIUNI) || 20;

const rute = [
    { nume: 'Pagina de login (fără bază de date)', cale: '/login', autentificat: false },
    { nume: 'Panoul principal (5 interogări SQL)', cale: '/', autentificat: true },
    { nume: 'Raport inventar CSV', cale: '/rapoarte/inventar/csv', autentificat: true },
    { nume: 'Raport alocări Excel', cale: '/rapoarte/alocari/xlsx', autentificat: true }
];

function ruleaza(optiuni) {
    return new Promise((rezolva, respinge) => {
        autocannon(optiuni, (err, rezultat) => (err ? respinge(err) : rezolva(rezultat)));
    });
}

async function main() {
    if (!process.env.DATABASE_URL) throw new Error('Completează DATABASE_URL în fișierul .env.');
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const token = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update('sesiune').update(token).digest('hex');
    try {
        const sesiune = await pool.query(`
            INSERT INTO sesiuni (token_hash, utilizator_id, expira_la)
            SELECT $1, u.id, NOW() + INTERVAL '15 minutes'
            FROM utilizatori u JOIN roluri r ON r.id = u.rol_id
            WHERE r.nume = 'ADMIN' ORDER BY u.id LIMIT 1
            RETURNING utilizator_id
        `, [tokenHash]);
        if (!sesiune.rowCount) throw new Error('Nu există niciun cont cu rolul ADMIN.');

        console.log(`Load test pe ${URL_BAZA}: ${CONEXIUNI} conexiuni simultane, ${DURATA} s pe fiecare rută.\n`);
        const rezultate = [];
        for (const ruta of rute) {
            process.stdout.write(`→ ${ruta.nume}... `);
            const r = await ruleaza({
                url: URL_BAZA + ruta.cale,
                connections: CONEXIUNI,
                duration: DURATA,
                headers: ruta.autentificat ? { cookie: `sesiune=${token}` } : {}
            });
            console.log('gata');
            rezultate.push({
                'Rută': ruta.cale,
                'Cereri/s (medie)': Math.round(r.requests.average),
                'Latență medie (ms)': r.latency.average.toFixed(1),
                'Latență p99 (ms)': r.latency.p99,
                'Total cereri': r.requests.total,
                'Răspunsuri 2xx': r['2xx'],
                'Erori / non-2xx': r.errors + r.timeouts + r.non2xx
            });
        }
        console.log();
        console.table(rezultate);
    } finally {
        await pool.query('DELETE FROM sesiuni WHERE token_hash = $1', [tokenHash]);
        await pool.end();
    }
}

main().catch(err => {
    console.error('Load test eșuat:', err.message);
    process.exitCode = 1;
});
