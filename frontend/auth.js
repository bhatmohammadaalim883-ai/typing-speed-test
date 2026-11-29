
// ======================================
// TYPEMASTER SHARED AUTHENTICATION
// ======================================

(() => {
    "use strict";

    const API_URL = "";
    const TOKEN_KEY = "typemaster_token";

    let refreshPromise = null;

    // ======================================
    // TOKEN STORAGE
    // ======================================

    function getToken() {
        return (
            localStorage.getItem(TOKEN_KEY) ||
            sessionStorage.getItem(TOKEN_KEY)
        );
    }

    function saveToken(token) {
        if (!token || typeof token !== "string") {
            throw new Error("Invalid authentication token.");
        }

        localStorage.setItem(TOKEN_KEY, token);
        sessionStorage.removeItem(TOKEN_KEY);
    }

    function clearToken() {
        localStorage.removeItem(TOKEN_KEY);
        sessionStorage.removeItem(TOKEN_KEY);
    }

    // ======================================
    // REFRESH ACCESS TOKEN
    // ======================================

    async function refreshAccessToken() {
        if (refreshPromise) {
            return refreshPromise;
        }

        refreshPromise = (async () => {
            try {
                const response = await fetch(
                    `${API_URL}/api/auth/refresh`,
                    {
                        method: "POST",
                        credentials: "same-origin",
                        headers: {
                            "Content-Type": "application/json"
                        }
                    }
                );

                if (!response.ok) {
                    clearToken();
                    return null;
                }

                const data = await response.json();

                if (!data.success || !data.token) {
                    clearToken();
                    return null;
                }

                saveToken(data.token);
                return data.token;

            } catch (error) {
                console.error("Token refresh failed:", error);
                return null;
            }
        })();

        try {
            return await refreshPromise;
        } finally {
            refreshPromise = null;
        }
    }

    // ======================================
    // AUTHENTICATED FETCH
    // ======================================

    async function authFetch(input, init = {}) {
        const request = new Request(input, {
            ...init,
            credentials: "same-origin"
        });

        let token = getToken();

        if (!token) {
            token = await refreshAccessToken();

            if (!token) {
                return new Response(
                    JSON.stringify({
                        success: false,
                        message: "Authentication required."
                    }),
                    {
                        status: 401,
                        headers: {
                            "Content-Type": "application/json"
                        }
                    }
                );
            }
        }

        async function sendRequest(accessToken) {
            const headers = new Headers(request.headers);

            headers.set(
                "Authorization",
                `Bearer ${accessToken}`
            );

            return fetch(
                new Request(request.clone(), { headers })
            );
        }

        let response = await sendRequest(token);

        if (response.status !== 401) {
            return response;
        }

        const newToken = await refreshAccessToken();

        if (!newToken) {
            clearToken();
            return response;
        }

        response = await sendRequest(newToken);

        if (response.status === 401) {
            clearToken();
        }

        return response;
    }

    // ======================================
    // LOGOUT
    // ======================================

    async function logout() {
        try {
            await fetch(`${API_URL}/api/auth/logout`, {
                method: "POST",
                credentials: "same-origin"
            });
        } catch (error) {
            console.error("Server logout request failed:", error);
        } finally {
            clearToken();
            window.location.href = "account.html";
        }
    }

    // ======================================
    // PUBLIC AUTHENTICATION API
    // ======================================

    window.TypeMasterAuth = {
        getToken,
        saveToken,
        clearToken,
        refreshAccessToken,
        authFetch,
        logout
    };

})();
