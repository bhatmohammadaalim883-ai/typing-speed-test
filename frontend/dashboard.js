
// ======================================
// TYPEMASTER DASHBOARD
// ======================================

const API_URL = "";

// ======================================
// CHECK SHARED AUTHENTICATION SYSTEM
// ======================================

if (!window.TypeMasterAuth) {
    throw new Error(
        "TypeMasterAuth is missing. Load auth.js before dashboard.js."
    );
}

// ======================================
// INITIALIZE DASHBOARD
// ======================================

document.addEventListener("DOMContentLoaded", () => {

    const logoutBtn = document.getElementById("logoutBtn");

    if (logoutBtn) {
        logoutBtn.addEventListener("click", logout);
    }

    loadDashboard();

});

// ======================================
// LOAD DASHBOARD
// ======================================

async function loadDashboard() {

    try {

        // Automatically refresh the access token when necessary.
        const userResponse = await TypeMasterAuth.authFetch(
            `${API_URL}/api/auth/me`,
            {
                method: "GET"
            }
        );

        if (userResponse.status === 401) {
            window.location.replace("account.html");
            return;
        }

        const userData = await userResponse.json();

        if (!userResponse.ok || !userData.success) {
            throw new Error(
                userData.message || "Could not load user profile."
            );
        }

        displayUser(userData.user);

        await loadTypingStatistics();

    } catch (error) {

        console.error("Dashboard error:", error);

        showActivityMessage(
            "Could not load your dashboard. Please refresh."
        );

    }

}

// ======================================
// DISPLAY USER INFORMATION
// ======================================

function displayUser(user) {

    const username = user.username || "User";

    const usernameElement = document.getElementById("username");
    const welcomeElement = document.getElementById("welcomeName");
    const avatarElement = document.getElementById("userAvatar");

    if (usernameElement) {
        usernameElement.textContent = username;
    }

    if (welcomeElement) {
        welcomeElement.textContent = username;
    }

    if (avatarElement) {
        avatarElement.textContent =
            username.charAt(0).toUpperCase();
    }

}

// ======================================
// LOAD TYPING STATISTICS
// ======================================

async function loadTypingStatistics() {

    try {

        const response = await TypeMasterAuth.authFetch(
            `${API_URL}/api/typing-tests/stats`,
            {
                method: "GET"
            }
        );

        if (response.status === 401) {
            window.location.replace("account.html");
            return;
        }

        const data = await response.json();

        if (!response.ok || !data.success) {
            throw new Error(
                data.message || "Could not retrieve typing statistics."
            );
        }

        displayStatistics(data.stats);

        displayRecentActivity(data.recentTests);

    } catch (error) {

        console.error("Statistics error:", error);

        showActivityMessage(
            "Typing statistics are temporarily unavailable."
        );

    }

}

// ======================================
// DISPLAY STATISTICS
// ======================================

function displayStatistics(stats) {

    const totalTests = Number(stats.total_tests) || 0;
    const averageWpm = Number(stats.average_wpm) || 0;
    const averageAccuracy = Number(stats.average_accuracy) || 0;

    const totalTestsElement = document.getElementById("totalTests");
    const averageWpmElement = document.getElementById("averageWpm");
    const averageAccuracyElement =
        document.getElementById("averageAccuracy");
    const membershipElement = document.getElementById("membership");

    if (totalTestsElement) {
        totalTestsElement.textContent = totalTests;
    }

    if (averageWpmElement) {
        averageWpmElement.textContent = averageWpm.toFixed(1);
    }

    if (averageAccuracyElement) {
        averageAccuracyElement.textContent =
            averageAccuracy.toFixed(1) + "%";
    }

    if (membershipElement) {
        membershipElement.textContent = "Free";
    }

}

// ======================================
// DISPLAY RECENT ACTIVITY
// ======================================

function displayRecentActivity(tests) {

    const activityContainer =
        document.getElementById("recentActivity");

    if (!activityContainer) return;

    activityContainer.replaceChildren();

    if (!Array.isArray(tests) || tests.length === 0) {
        showActivityMessage("No typing tests completed yet.");
        return;
    }

    tests.forEach(test => {

        const item = document.createElement("div");
        item.className = "activity-item";

        const details = document.createElement("div");
        details.className = "activity-details";

        const title = document.createElement("h3");
        title.textContent = `${test.language} Typing Test`;

        const date = document.createElement("p");
        const parsedDate = new Date(test.created_at);

        date.textContent = Number.isNaN(parsedDate.getTime())
            ? "Date unavailable"
            : parsedDate.toLocaleString("en-IN");

        const score = document.createElement("div");
        score.className = "activity-score";

        const wpm = document.createElement("span");
        wpm.textContent = `${Number(test.wpm).toFixed(1)} WPM`;

        const accuracy = document.createElement("span");
        accuracy.textContent =
            `${Number(test.accuracy).toFixed(1)}% Accuracy`;

        details.append(title, date);
        score.append(wpm, accuracy);
        item.append(details, score);

        activityContainer.appendChild(item);

    });

}

// ======================================
// ACTIVITY MESSAGE
// ======================================

function showActivityMessage(message) {

    const container = document.getElementById("recentActivity");

    if (!container) return;

    const paragraph = document.createElement("p");
    paragraph.textContent = message;

    container.replaceChildren(paragraph);

}

// ======================================
// LOGOUT
// ======================================

async function logout() {

    await TypeMasterAuth.logout();

}

console.log("TypeMaster dashboard initialized successfully!");
