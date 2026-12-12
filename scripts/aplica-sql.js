// Rulează un fișier SQL pe baza din DATABASE_URL: node scripts/aplica-sql.js <fisier.sql>
require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const { Client } = require('pg');

(async () => {
    const fisier = process.argv[2];
    if (!fisier) throw new Error('Indică fișierul SQL.');
    const client = new Client({ connectionString: process.env.DATABASE_URL });
    await client.connect();
    try {
        await client.query(fs.readFileSync(fisier, 'utf8'));
        const { rows } = await client.query('SELECT COUNT(*)::int AS jucatori, (SELECT COUNT(*)::int FROM alocari_echipament) AS alocari FROM jucatori');
        console.log(`Gata: ${rows[0].jucatori} jucători, ${rows[0].alocari} alocări.`);
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        await client.end();
    }
})().catch(err => {
    console.error('Eroare:', err.message);
    process.exitCode = 1;
});
