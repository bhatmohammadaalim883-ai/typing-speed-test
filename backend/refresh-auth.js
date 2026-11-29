
const crypto = require("crypto");

const COOKIE_NAME = "typemaster_refresh";
const REFRESH_DAYS = 30;
const COOKIE_MAX_AGE = REFRESH_DAYS * 24 * 60 * 60 * 1000;

// ======================================
// TOKEN HELPERS
// ======================================

function createRefreshToken() {
    return crypto.randomBytes(48).toString("base64url");
}

function hashToken(token) {
    return crypto
        .createHash("sha256")
        .update(token)
        .digest("hex");
}

function createAccessToken(userId, jwt, secret) {
    return jwt.sign({}, secret, {
        subject: String(userId),
        expiresIn: "1h",
        issuer: "typemaster-api",
        audience: "typemaster-users",
        algorithm: "HS256"
    });
}

// ======================================
// COOKIE HELPERS
// ======================================

function createCookie(token) {
    return [
        `${COOKIE_NAME}=${token}`,
        "HttpOnly",
        "Secure",
        "SameSite=Strict",
        "Path=/api/auth",
        `Max-Age=${REFRESH_DAYS * 24 * 60 * 60}`
    ].join("; ");
}

function clearCookie() {
    return [
        `${COOKIE_NAME}=`,
        "HttpOnly",
        "Secure",
        "SameSite=Strict",
        "Path=/api/auth",
        "Max-Age=0"
    ].join("; ");
}

function getRefreshCookie(req) {
    const cookies = req.headers.cookie || "";

    const cookie = cookies
        .split(";")
        .map(value => value.trim())
        .find(value => value.startsWith(`${COOKIE_NAME}=`));

    return cookie
        ? cookie.substring(COOKIE_NAME.length + 1)
        : null;
}

// ======================================
// REQUEST ORIGIN VALIDATION
// ======================================

function validateSameOrigin(req, res) {
    const origin = req.get("origin");
    const host = req.get("host");
    const fetchSite = req.get("sec-fetch-site");

    if (!origin || !host) {
        res.status(403).json({
            success: false,
            message: "Invalid request origin."
        });
        return false;
    }

    try {
        const originHost = new URL(origin).host;

        if (originHost !== host) {
            res.status(403).json({
                success: false,
                message: "Cross-origin requests are not allowed."
            });
            return false;
        }
    } catch {
        res.status(403).json({
            success: false,
            message: "Invalid request origin."
        });
        return false;
    }

    if (fetchSite && fetchSite !== "same-origin") {
        res.status(403).json({
            success: false,
            message: "Cross-site requests are not allowed."
        });
        return false;
    }

    return true;
}

// ======================================
// DATABASE INITIALIZATION
// ======================================

async function initializeRefreshSessions(pool) {
    await pool.query(`
        CREATE TABLE IF NOT EXISTS refresh_sessions (
            id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

            user_id BIGINT NOT NULL
                REFERENCES users(id) ON DELETE CASCADE,

            family_id UUID NOT NULL,

            token_hash CHAR(64) NOT NULL UNIQUE,

            expires_at TIMESTAMPTZ NOT NULL,

            revoked_at TIMESTAMPTZ,

            replaced_by_hash CHAR(64),

            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS
        idx_refresh_sessions_user
        ON refresh_sessions(user_id);
    `);

    await pool.query(`
        CREATE INDEX IF NOT EXISTS
        idx_refresh_sessions_family
        ON refresh_sessions(family_id);
    `);

    console.log("Refresh-token sessions initialized.");
}

// ======================================
// INSTALL REFRESH AUTHENTICATION
// ======================================

function installRefreshAuth(app, pool, jwt, JWT_SECRET) {

    // ==================================
    // CREATE REFRESH SESSION ON LOGIN
    // ==================================

    app.use("/api/auth/login", (req, res, next) => {

        const originalJson = res.json.bind(res);

        res.json = function (body) {

            if (
                !body ||
                !body.success ||
                !body.token ||
                !body.user ||
                !body.user.id
            ) {
                return originalJson(body);
            }

            (async () => {

                const refreshToken = createRefreshToken();
                const tokenHash = hashToken(refreshToken);
                const familyId = crypto.randomUUID();

                await pool.query(
                    `INSERT INTO refresh_sessions
                        (user_id, family_id, token_hash, expires_at)
                     VALUES (
                        $1,
                        $2,
                        $3,
                        NOW() + INTERVAL '30 days'
                     )`,
                    [
                        body.user.id,
                        familyId,
                        tokenHash
                    ]
                );

                res.setHeader(
                    "Set-Cookie",
                    createCookie(refreshToken)
                );

                originalJson(body);

            })().catch(error => {

                console.error(
                    "Refresh session creation error:",
                    error.message
                );

                if (!res.headersSent) {
                    originalJson({
                        success: false,
                        message: "Login could not create a secure session."
                    });
                }

            });

            return res;
        };

        next();
    });

    // ==================================
    // REFRESH TOKEN RATE LIMITER
    // ==================================

    const rateLimit = require("express-rate-limit");

    const refreshLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        limit: 30,
        standardHeaders: true,
        legacyHeaders: false,
        message: {
            success: false,
            message: "Too many refresh attempts. Try again later."
        }
    });

    // ==================================
    // REFRESH ACCESS TOKEN
    // ==================================

    app.post(
        "/api/auth/refresh",
        refreshLimiter,
        async (req, res) => {

            if (!validateSameOrigin(req, res)) {
                return;
            }

            const refreshToken = getRefreshCookie(req);

            if (!refreshToken) {
                res.setHeader("Set-Cookie", clearCookie());

                return res.status(401).json({
                    success: false,
                    message: "Refresh session not found."
                });
            }

            const tokenHash = hashToken(refreshToken);
            const client = await pool.connect();

            try {

                await client.query("BEGIN");

                const result = await client.query(
                    `SELECT *
                     FROM refresh_sessions
                     WHERE token_hash = $1
                     FOR UPDATE`,
                    [tokenHash]
                );

                if (result.rows.length === 0) {
                    await client.query("ROLLBACK");

                    res.setHeader("Set-Cookie", clearCookie());

                    return res.status(401).json({
                        success: false,
                        message: "Invalid refresh session."
                    });
                }

                const session = result.rows[0];

                // Detect reuse of a previously rotated token.
                if (session.revoked_at) {

                    await client.query(
                        `UPDATE refresh_sessions
                         SET revoked_at = COALESCE(revoked_at, NOW())
                         WHERE family_id = $1`,
                        [session.family_id]
                    );

                    await client.query("COMMIT");

                    res.setHeader("Set-Cookie", clearCookie());

                    return res.status(401).json({
                        success: false,
                        message: "Refresh session reuse detected. Please log in again."
                    });
                }

                if (new Date(session.expires_at) <= new Date()) {

                    await client.query(
                        `UPDATE refresh_sessions
                         SET revoked_at = NOW()
                         WHERE family_id = $1
                           AND revoked_at IS NULL`,
                        [session.family_id]
                    );

                    await client.query("COMMIT");

                    res.setHeader("Set-Cookie", clearCookie());

                    return res.status(401).json({
                        success: false,
                        message: "Refresh session expired. Please log in again."
                    });
                }

                const newRefreshToken = createRefreshToken();
                const newTokenHash = hashToken(newRefreshToken);

                await client.query(
                    `UPDATE refresh_sessions
                     SET revoked_at = NOW(),
                         replaced_by_hash = $1
                     WHERE id = $2`,
                    [
                        newTokenHash,
                        session.id
                    ]
                );

                await client.query(
                    `INSERT INTO refresh_sessions
                        (user_id, family_id, token_hash, expires_at)
                     VALUES (
                        $1,
                        $2,
                        $3,
                        NOW() + INTERVAL '30 days'
                     )`,
                    [
                        session.user_id,
                        session.family_id,
                        newTokenHash
                    ]
                );

                await client.query("COMMIT");

                const accessToken = createAccessToken(
                    session.user_id,
                    jwt,
                    JWT_SECRET
                );

                res.setHeader(
                    "Set-Cookie",
                    createCookie(newRefreshToken)
                );

                return res.json({
                    success: true,
                    token: accessToken,
                    expiresIn: "1h"
                });

            } catch (error) {

                await client.query("ROLLBACK");

                console.error(
                    "Token refresh error:",
                    error.message
                );

                return res.status(500).json({
                    success: false,
                    message: "Could not refresh your session."
                });

            } finally {
                client.release();
            }
        }
    );

    // ==================================
    // SERVER-SIDE LOGOUT
    // ==================================

    app.post("/api/auth/logout", async (req, res) => {

        if (!validateSameOrigin(req, res)) {
            return;
        }

        const refreshToken = getRefreshCookie(req);

        try {

            if (refreshToken) {
                const tokenHash = hashToken(refreshToken);

                await pool.query(
                    `UPDATE refresh_sessions
                     SET revoked_at = COALESCE(revoked_at, NOW())
                     WHERE token_hash = $1`,
                    [tokenHash]
                );
            }

            res.setHeader("Set-Cookie", clearCookie());

            return res.json({
                success: true,
                message: "Logged out successfully."
            });

        } catch (error) {

            console.error(
                "Logout error:",
                error.message
            );

            res.setHeader("Set-Cookie", clearCookie());

            return res.status(500).json({
                success: false,
                message: "Could not complete server logout."
            });
        }
    });
}

module.exports = {
    installRefreshAuth,
    initializeRefreshSessions
};
