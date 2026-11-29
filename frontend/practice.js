
"use strict";

// ======================================
// TYPEMASTER PRACTICE ZONE
// ======================================

const practiceExercises = {
    sentences: {
        title: "Sentence Practice",
        text: "Practice every day to improve your typing speed."
    },

    numbers: {
        title: "Number Practice",
        text: "1234567890 9876543210 202620272028"
    },

    symbols: {
        title: "Symbol Practice",
        text: "! @ # $ % ^ & * ( ) _ + = { } [ ]"
    },

    difficult: {
        title: "Difficult Words",
        text: "Entrepreneurship responsibility communication extraordinary development"
    },

    custom: {
        title: "Custom Text",
        text: "Welcome to TypeMaster. Start practising today."
    }
};

// ======================================
// DOM ELEMENTS
// ======================================

const practiceTitle = document.getElementById("practiceTitle");
const practiceText = document.getElementById("practiceText");
const practiceInput = document.getElementById("practiceInput");

const practiceWpm = document.getElementById("practiceWpm");
const practiceAccuracy = document.getElementById("practiceAccuracy");
const practiceErrors = document.getElementById("practiceErrors");

const practiceReset = document.getElementById("practiceReset");

const practiceButtons = document.querySelectorAll("[data-practice]");

// ======================================
// PRACTICE STATE
// ======================================

let currentPractice = "sentences";
let practiceStartedAt = null;

// ======================================
// LOAD PRACTICE
// ======================================

function loadPractice(type) {
    if (!practiceExercises[type]) return;

    currentPractice = type;

    practiceTitle.textContent = practiceExercises[type].title;
    practiceText.textContent = practiceExercises[type].text;

    practiceButtons.forEach(button => {
        const isActive = button.dataset.practice === type;

        button.classList.toggle("active", isActive);
        button.setAttribute("aria-pressed", String(isActive));
    });

    resetPractice();
}

// ======================================
// RESET PRACTICE
// ======================================

function resetPractice() {
    practiceInput.value = "";

    practiceWpm.textContent = "0";
    practiceAccuracy.textContent = "100%";
    practiceErrors.textContent = "0";

    practiceStartedAt = null;

    practiceInput.disabled = false;
    practiceInput.focus();
}

// ======================================
// SELECT PRACTICE EXERCISE
// ======================================

practiceButtons.forEach(button => {
    button.addEventListener("click", () => {
        loadPractice(button.dataset.practice);
    });
});

// ======================================
// RESTART PRACTICE
// ======================================

if (practiceReset) {
    practiceReset.addEventListener("click", resetPractice);
}

// ======================================
// CALCULATE TYPING STATISTICS
// ======================================

practiceInput.addEventListener("input", () => {
    const targetText = practiceExercises[currentPractice].text;

    let typedText = practiceInput.value;

    // Prevent typing beyond the target text.
    if (typedText.length > targetText.length) {
        typedText = typedText.slice(0, targetText.length);
        practiceInput.value = typedText;
    }

    // Start timer on first typed character.
    if (typedText.length > 0 && practiceStartedAt === null) {
        practiceStartedAt = Date.now();
    }

    let correct = 0;
    let errors = 0;

    for (let i = 0; i < typedText.length; i++) {
        if (typedText[i] === targetText[i]) {
            correct++;
        } else {
            errors++;
        }
    }

    const totalTyped = typedText.length;

    const accuracy = totalTyped > 0
        ? Math.round((correct / totalTyped) * 100)
        : 100;

    // Calculate WPM.
    let wpm = 0;

    if (practiceStartedAt !== null) {
        const elapsedMinutes =
            (Date.now() - practiceStartedAt) / 60000;

        if (elapsedMinutes > 0) {
            wpm = Math.round((correct / 5) / elapsedMinutes);
        }
    }

    // Update statistics.
    practiceWpm.textContent = wpm;
    practiceAccuracy.textContent = accuracy + "%";
    practiceErrors.textContent = errors;

    // Finish exercise.
    if (typedText.length === targetText.length) {
        practiceInput.disabled = true;
        practiceTitle.textContent =
            practiceExercises[currentPractice].title + " - Completed!";
    }
});

// ======================================
// INITIALIZE PRACTICE ZONE
// ======================================

loadPractice("sentences");

console.log("TypeMaster Practice Zone loaded successfully.");
