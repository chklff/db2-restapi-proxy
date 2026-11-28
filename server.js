require('dotenv').config();
const crypto = require('node:crypto');
const express = require('express');
const ibmdb = require('ibm_db');
const app = express();

const apiKey = process.env.DB2_PROXY_API_KEY;

if (!apiKey || !/^[A-Za-z0-9\-._~+\/]+=*$/.test(apiKey) || apiKey.length < 32) {
    throw new Error('DB2_PROXY_API_KEY must be a Bearer-compatible value of at least 32 characters');
}

const apiKeyDigest = crypto.createHash('sha256').update(apiKey).digest();

function requireApiKey(req, res, next) {
    const authorization = req.get('authorization');
    const match = typeof authorization === 'string'
        ? /^Bearer ([A-Za-z0-9\-._~+\/]+=*)$/i.exec(authorization)
        : null;

    if (match) {
        const suppliedDigest = crypto.createHash('sha256').update(match[1]).digest();

        if (crypto.timingSafeEqual(suppliedDigest, apiKeyDigest)) {
            return next();
        }
    }

    res.set('WWW-Authenticate', 'Bearer');
    return res.status(401).json({ error: 'Unauthorized' });
}

app.use(requireApiKey);
app.use(express.json());

const dbConfig = `DATABASE=${process.env.DB_DATABASE};HOSTNAME=${process.env.DB_SERVER};UID=${process.env.DB_USER};PWD=${process.env.DB_PASSWORD};PORT=${process.env.DB_PORT};PROTOCOL=TCPIP`;

app.post('/query', async (req, res) => {
    ibmdb.open(dbConfig, function (err, conn) {
        if (err) return res.status(500).send(err.message);
        conn.query(req.body.sql, function (err, data) {
            if (err) {
                res.status(500).json({
                    error: err.message,
                    message: 'Failed to execute SQL query'
                });
            } else {
                res.status(200).json({
                    message: 'SQL command completed successfully',
                    data: data
                });
            }
        });
    });
});

app.get('/test-db', async (req, res) => {
    ibmdb.open(dbConfig, function (err, conn) {
        if (err) return res.status(500).send(err.message);
        conn.query("SELECT TABNAME FROM SYSCAT.TABLES WHERE TYPE='T'", function (err, data) {
            if (err) {
                res.status(500).send(err.message);
            } else {
                console.log(res)
                res.json(data);
            }
            conn.close(function () {
                console.log('Connection closed.');
            });
        });
    });
});

const PORT = process.env.PORT || 5478;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
