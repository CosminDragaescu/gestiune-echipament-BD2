const { createHash, randomBytes, scrypt, timingSafeEqual } = require('node:crypto');
const { promisify } = require('node:util');

const scryptAsync = promisify(scrypt);
const optiuniScrypt = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const durataSesiunii = 8 * 60 * 60 * 1000;
const durataLimitarii = 15 * 60 * 1000;
const optiuniCookie = {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production' || process.env.HTTPS === 'true',
    path: '/'
};
const roluri = { ADMIN: 'Administrator', MAGAZIONER: 'Magazioner', JUCATOR: 'Jucător' };
const formatHash = /^scrypt-v1\$([a-f0-9]{32})\$([a-f0-9]{64})$/;
const emailAdmin = 'admin@echipa.ro';

function tokenNou() {
    return randomBytes(32).toString('hex');
}

function amprenta(token, scop) {
    return createHash('sha256').update(scop).update(token).digest('hex');
}

function cookie(req, nume) {
    const antet = req.get('cookie') || '';
    const intrare = antet.split(';').map(element => element.trim())
        .find(element => element.startsWith(nume + '='));
    const valoare = intrare?.slice(nume.length + 1);
    return /^[a-f0-9]{64}$/.test(valoare) ? valoare : null;
}

function csrfValid(token, csrf) {
    return token && typeof csrf === 'string' && /^[a-f0-9]{64}$/.test(csrf)
        && timingSafeEqual(Buffer.from(csrf), Buffer.from(amprenta(token, 'csrf')));
}

function emailValid(email) {
    return typeof email === 'string' && email.length <= 100 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function hashParola(parola) {
    const salt = randomBytes(16).toString('hex');
    const hash = await scryptAsync(parola, salt, 32, optiuniScrypt);
    return ['scrypt-v1', salt, hash.toString('hex')].join('$');
}

async function verificaParola(parola, parolaSalvata) {
    const dateHash = formatHash.exec(parolaSalvata || '');
    const salt = dateHash?.[1] || '0'.repeat(32);
    const calculat = await scryptAsync(parola, salt, 32, optiuniScrypt);
    return dateHash !== null && timingSafeEqual(calculat, Buffer.from(dateHash[2], 'hex'));
}

async function creeazaPrimulAdmin(pool) {
    const parola = randomBytes(18).toString('base64url');
    const hash = await hashParola(parola);
    const rezultat = await pool.query(`
        INSERT INTO utilizatori (email, parola, rol_id)
        SELECT $1, $2, id FROM roluri WHERE nume = 'ADMIN'
        ON CONFLICT (email) DO UPDATE SET parola = EXCLUDED.parola
        WHERE utilizatori.rol_id = EXCLUDED.rol_id AND utilizatori.parola = 'parola_hash_admin'
        RETURNING email
    `, [emailAdmin, hash]);
    return rezultat.rows[0] ? { email: rezultat.rows[0].email, parola } : null;
}

async function reseteazaParolaAdmin(pool, parola = randomBytes(18).toString('base64url')) {
    const email = await schimbaParola(pool, emailAdmin, parola, ['ADMIN']);
    return email ? { email, parola } : null;
}

async function schimbaParola(pool, email, parola, roluriPermise) {
    if (!parolaValida(parola)) throw new Error('Parola trebuie să aibă între 12 și 128 de caractere.');
    const hash = await hashParola(parola);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const rezultat = await client.query(`
            UPDATE utilizatori u SET parola = $2
            FROM roluri r
            WHERE u.email = $1 AND r.id = u.rol_id AND r.nume = ANY($3::text[])
            RETURNING u.id, u.email
        `, [email, hash, roluriPermise]);
        const cont = rezultat.rows[0];
        if (cont) await client.query('DELETE FROM sesiuni WHERE utilizator_id = $1', [cont.id]);
        await client.query('COMMIT');
        return cont?.email ?? null;
    } catch (err) {
        await client.query('ROLLBACK');
        throw err;
    } finally {
        client.release();
    }
}

function parolaValida(parola) {
    return typeof parola === 'string' && parola.length >= 12 && parola.length <= 128;
}

function adaugaAutentificare(app, pool) {
    const incercari = new Map();
    const curatare = setInterval(() => {
        for (const [ip, intrare] of incercari) {
            if (intrare.expira <= Date.now()) incercari.delete(ip);
        }
    }, durataLimitarii);
    curatare.unref();

    async function cautaSesiune(token) {
        if (!token) return null;
        const rezultat = await pool.query(`
            SELECT u.id, u.email, r.nume AS rol
            FROM sesiuni s
            JOIN utilizatori u ON u.id = s.utilizator_id
            JOIN roluri r ON r.id = u.rol_id
            WHERE s.token_hash = $1 AND s.expira_la > NOW()
        `, [amprenta(token, 'sesiune')]);
        const utilizator = rezultat.rows[0];
        return utilizator && Object.hasOwn(roluri, utilizator.rol) ? utilizator : null;
    }

    function afiseazaLogin(res, status, email = '', eroare = null) {
        const token = tokenNou();
        res.cookie('formular_login', token, { ...optiuniCookie, maxAge: 30 * 60 * 1000 });
        return res.status(status).render('login', {
            email, eroare, csrf: amprenta(token, 'csrf')
        });
    }

    app.use((req, res, next) => {
        res.set('Cache-Control', 'no-store');
        next();
    });

    app.get('/login', async (req, res) => {
        if (await cautaSesiune(cookie(req, 'sesiune'))) return res.redirect('/');
        return afiseazaLogin(res, 200);
    });

    app.post('/login', async (req, res) => {
        if (!csrfValid(cookie(req, 'formular_login'), req.body?._csrf)) {
            return afiseazaLogin(res, 403, '', 'Formularul a expirat. Încearcă din nou.');
        }
        const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const parola = req.body.parola;
        if (!emailValid(email) || typeof parola !== 'string' || parola.length < 1 || parola.length > 128) {
            return afiseazaLogin(res, 400, email, 'Introdu adresa de email și parola.');
        }
        const acum = Date.now();
        let incercare = incercari.get(req.ip);
        if (!incercare || incercare.expira <= acum) {
            incercare = { numar: 0, expira: acum + durataLimitarii };
            incercari.set(req.ip, incercare);
        }
        if (incercare.numar >= 15) {
            return afiseazaLogin(res, 429, email, 'Prea multe încercări. Revino peste câteva minute.');
        }
        incercare.numar++;

        const rezultat = await pool.query(`
            SELECT u.id, u.parola, r.nume AS rol
            FROM utilizatori u JOIN roluri r ON r.id = u.rol_id WHERE u.email = $1
        `, [email]);
        const utilizator = rezultat.rows[0];
        if (!(await verificaParola(parola, utilizator?.parola)) || !Object.hasOwn(roluri, utilizator.rol)) {
            return afiseazaLogin(res, 401, email, 'Email sau parolă incorectă.');
        }
        const token = tokenNou();
        const anterior = cookie(req, 'sesiune');
        const sesiune = await pool.query(`
            WITH noua AS (
                INSERT INTO sesiuni (token_hash, utilizator_id, expira_la)
                SELECT $1, id, $4 FROM utilizatori WHERE id = $2 AND parola = $5 FOR SHARE
                RETURNING token_hash
            ), curatare AS (
                DELETE FROM sesiuni
                WHERE (expira_la <= NOW() OR token_hash = $3) AND EXISTS (SELECT 1 FROM noua)
            )
            SELECT token_hash FROM noua
        `, [amprenta(token, 'sesiune'), utilizator.id, anterior && amprenta(anterior, 'sesiune'),
            new Date(acum + durataSesiunii), utilizator.parola]);
        if (!sesiune.rowCount) return afiseazaLogin(res, 401, email, 'Email sau parolă incorectă.');
        res.clearCookie('formular_login', optiuniCookie);
        res.cookie('sesiune', token, { ...optiuniCookie, maxAge: durataSesiunii });
        return res.redirect(303, '/');
    });

    app.use(async (req, res, next) => {
        const token = cookie(req, 'sesiune');
        const utilizator = await cautaSesiune(token);
        if (!utilizator) {
            if (req.method === 'GET' || req.method === 'HEAD') return res.redirect('/login');
            return res.status(401).send('Autentifică-te pentru a continua.');
        }
        if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !csrfValid(token, req.body?._csrf)) {
            return res.status(403).send('Formularul a expirat. Reîncarcă pagina și încearcă din nou.');
        }
        req.tokenSesiune = token;
        res.locals.utilizator = utilizator;
        res.locals.esteAdmin = utilizator.rol === 'ADMIN';
        res.locals.numeRol = roluri[utilizator.rol];
        res.locals.csrf = amprenta(token, 'csrf');
        next();
    });

    app.post('/logout', async (req, res) => {
        await pool.query('DELETE FROM sesiuni WHERE token_hash = $1', [amprenta(req.tokenSesiune, 'sesiune')]);
        res.clearCookie('sesiune', optiuniCookie);
        res.redirect(303, '/login');
    });

    app.use(['/jucatori', '/furnizori', '/categorii', '/conturi'], (req, res, next) => {
        if (!res.locals.esteAdmin) return res.status(403).send('Această secțiune este rezervată administratorului.');
        next();
    });

    app.use(['/echipamente', '/alocari'], (req, res, next) => {
        if (res.locals.utilizator.rol === 'JUCATOR') {
            return res.status(403).send('Nu ai acces la operațiile de magazie.');
        }
        next();
    });

    async function afiseazaConturi(res, { status = 200, eroare = null, email = '', rol = 'JUCATOR', jucatorId = '', creat = false, resetat = false } = {}) {
        const conturi = await pool.query(`
            SELECT u.email, r.nume AS rol, j.nume, j.prenume,
                   left(u.parola, 12) <> 'parola_hash_' AS activ
            FROM utilizatori u JOIN roluri r ON r.id = u.rol_id
            LEFT JOIN jucatori j ON j.utilizator_id = u.id
            ORDER BY u.email
        `);
        const jucatori = await pool.query(`
            SELECT j.id, j.nume, j.prenume, j.numar_tricou
            FROM jucatori j LEFT JOIN utilizatori u ON u.id = j.utilizator_id
            WHERE u.id IS NULL OR left(u.parola, 12) = 'parola_hash_'
            ORDER BY j.numar_tricou
        `);
        return res.status(status).render('conturi', {
            conturi: conturi.rows, jucatori: jucatori.rows, roluri, eroare, email, rol, jucatorId, creat, resetat
        });
    }

    app.get('/conturi', (req, res) => afiseazaConturi(res, {
        creat: req.query.creat === '1', resetat: req.query.resetat === '1'
    }));

    app.post('/conturi/parola', async (req, res) => {
        const { email, parola } = req.body;
        if (!emailValid(email) || !parolaValida(parola)) {
            return afiseazaConturi(res, { status: 400, eroare: 'Verifică adresa și folosește o parolă de 12–128 de caractere.' });
        }
        const actualizat = await schimbaParola(pool, email, parola, ['MAGAZIONER', 'JUCATOR']);
        if (!actualizat) {
            return afiseazaConturi(res, { status: 404, eroare: 'Nu a fost găsit un cont de magazioner sau de jucător cu această adresă.' });
        }
        return res.redirect(303, '/conturi?resetat=1');
    });

    app.post('/conturi', async (req, res) => {
        const email = typeof req.body.email === 'string' ? req.body.email.trim().toLowerCase() : '';
        const { rol, parola, jucator_id: jucatorId } = req.body;
        const dateFormular = { email, rol, jucatorId };
        if (!emailValid(email) || typeof rol !== 'string' || !Object.hasOwn(roluri, rol)
            || !parolaValida(parola)) {
            return afiseazaConturi(res, { ...dateFormular, status: 400,
                eroare: 'Verifică emailul, rolul și parola. Parola trebuie să aibă între 12 și 128 de caractere.' });
        }
        if (rol === 'JUCATOR' && (typeof jucatorId !== 'string' || !/^[1-9]\d{0,9}$/.test(jucatorId)
            || Number(jucatorId) > 2147483647)) {
            return afiseazaConturi(res, { ...dateFormular, status: 400, eroare: 'Selectează un jucător din lot.' });
        }

        const hash = await hashParola(parola);
        const client = await pool.connect();
        let eroare;
        try {
            await client.query('BEGIN');
            if (rol === 'JUCATOR') {
                const rezultat = await client.query('SELECT utilizator_id FROM jucatori WHERE id = $1 FOR UPDATE', [jucatorId]);
                if (!rezultat.rows[0]) {
                    eroare = 'Jucătorul selectat nu mai există în lot.';
                } else if (rezultat.rows[0].utilizator_id) {
                    const actualizat = await client.query(`
                        UPDATE utilizatori SET email = $1, parola = $2
                        WHERE id = $3 AND left(parola, 12) = 'parola_hash_'
                          AND rol_id = (SELECT id FROM roluri WHERE nume = 'JUCATOR')
                    `, [email, hash, rezultat.rows[0].utilizator_id]);
                    if (!actualizat.rowCount) eroare = 'Jucătorul are deja un cont activ.';
                } else {
                    const cont = await client.query(`
                        INSERT INTO utilizatori (email, parola, rol_id)
                        SELECT $1, $2, id FROM roluri WHERE nume = 'JUCATOR' RETURNING id
                    `, [email, hash]);
                    await client.query('UPDATE jucatori SET utilizator_id = $1 WHERE id = $2', [cont.rows[0].id, jucatorId]);
                }
            } else {
                const cont = await client.query(`
                    INSERT INTO utilizatori (email, parola, rol_id)
                    SELECT $1, $2, id FROM roluri WHERE nume = $3
                    ON CONFLICT (email) DO UPDATE SET parola = EXCLUDED.parola
                    WHERE utilizatori.rol_id = EXCLUDED.rol_id
                      AND left(utilizatori.parola, 12) = 'parola_hash_'
                `, [email, hash, rol]);
                if (!cont.rowCount) eroare = 'Adresa de email este folosită de alt cont.';
            }
            await client.query(eroare ? 'ROLLBACK' : 'COMMIT');
        } catch (err) {
            await client.query('ROLLBACK');
            if (err.code !== '23505') throw err;
            eroare = 'Adresa de email este folosită de alt cont.';
        } finally {
            client.release();
        }
        if (eroare) return afiseazaConturi(res, { ...dateFormular, status: 409, eroare });
        return res.redirect(303, '/conturi?creat=1');
    });
}

module.exports = { adaugaAutentificare, creeazaPrimulAdmin, reseteazaParolaAdmin };
