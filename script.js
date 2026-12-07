import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, increment, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, db, firebaseConfigured } from "./firebase-config.js";

document.addEventListener("DOMContentLoaded", () => {
    const SPIN_INTERVAL_MS = 4200;
    const spinCountElement = document.getElementById("spinCount");
    const spinTextElement = document.getElementById("spinText");
    const loginButton = document.getElementById("loginButton");
    const accountArea = document.getElementById("accountArea");
    const accountEmail = document.getElementById("accountEmail");
    const logoutButton = document.getElementById("logoutButton");
    const saveStatus = document.getElementById("saveStatus");
    const menuToggle = document.getElementById("menuToggle");
    const menuPanel = document.getElementById("menuPanel");
    const timerTime = document.getElementById("timerTime");

    let pendingGuestSpins = 0;
    if (firebaseConfigured) {
        try {
            const savedGuestSpins = Number(sessionStorage.getItem("chihuahuaGuestSpins"));
            if (Number.isSafeInteger(savedGuestSpins) && savedGuestSpins >= 0) {
                pendingGuestSpins = savedGuestSpins;
            }
        } catch {
            // Session storage may be unavailable in some browser privacy modes.
        }
    }

    let spinCounter = pendingGuestSpins;
    let currentUser = null;
    let authReady = !firebaseConfigured;
    let stopListeningToSpins = null;

    let timerStartedAt = Date.now();
    try {
        const savedStart = Number(sessionStorage.getItem("chihuahuaVisitStartedAt"));
        if (Number.isFinite(savedStart) && savedStart > 0) {
            timerStartedAt = savedStart;
        } else {
            sessionStorage.setItem("chihuahuaVisitStartedAt", String(timerStartedAt));
        }
    } catch {
        // The timer still works for this page if session storage is unavailable.
    }

    function updateWatchTimer() {
        const elapsedSeconds = Math.max(0, Math.floor((Date.now() - timerStartedAt) / 1000));
        const hours = Math.floor(elapsedSeconds / 3600);
        const minutes = Math.floor((elapsedSeconds % 3600) / 60);
        const seconds = elapsedSeconds % 60;
        timerTime.textContent = `${hours}h ${String(minutes).padStart(2, "0")}m ${String(seconds).padStart(2, "0")}s`;
    }

    function showSpinCount() {
        spinCountElement.textContent = spinCounter;
        spinTextElement.textContent = spinCounter === 1 ? "spin" : "spins";
    }

    function showSaveProblem(error) {
        console.error("Firebase spin save failed:", error);
        if (error?.code?.includes("permission-denied")) {
            saveStatus.textContent = "Firestore denied saving. Publish firestore.rules in Firebase.";
        } else {
            saveStatus.textContent = "Could not save spins. Check your Firebase Firestore setup.";
        }
    }

    function savePendingGuestSpins() {
        try {
            if (pendingGuestSpins > 0) {
                sessionStorage.setItem("chihuahuaGuestSpins", String(pendingGuestSpins));
            } else {
                sessionStorage.removeItem("chihuahuaGuestSpins");
            }
        } catch {
            // The spin counter still works if session storage is unavailable.
        }
    }

    showSpinCount();
    updateWatchTimer();
    setInterval(updateWatchTimer, 1000);

    menuToggle.addEventListener("click", () => {
        menuPanel.hidden = !menuPanel.hidden;
        menuToggle.setAttribute("aria-expanded", String(!menuPanel.hidden));
        menuToggle.setAttribute("aria-label", menuPanel.hidden ? "Open menu" : "Close menu");
    });

    loginButton.addEventListener("click", () => {
        window.location.href = "login.html";
    });

    logoutButton.addEventListener("click", async event => {
        event.preventDefault();
        try {
            await signOut(auth);
        } catch (error) {
            showSaveProblem(error);
        }
    });

    if (firebaseConfigured) {
        onAuthStateChanged(auth, async user => {
            authReady = true;
            currentUser = user;

            if (stopListeningToSpins) {
                stopListeningToSpins();
                stopListeningToSpins = null;
            }

            if (!user) {
                loginButton.hidden = false;
                accountArea.hidden = true;
                spinCounter = pendingGuestSpins;
                showSpinCount();
                return;
            }

            loginButton.hidden = true;
            accountArea.hidden = false;
            accountEmail.textContent = `Signed in as ${user.email}`;

            const userSpins = doc(db, "users", user.uid);
            stopListeningToSpins = onSnapshot(userSpins, snapshot => {
                const savedSpins = snapshot.data()?.spins ?? 0;
                if (Number.isInteger(savedSpins) && savedSpins >= 0) {
                    spinCounter = savedSpins;
                    showSpinCount();
                }
            }, error => showSaveProblem(error));

            if (pendingGuestSpins > 0) {
                const guestSpinsToSave = pendingGuestSpins;
                pendingGuestSpins = 0;
                try {
                    await setDoc(userSpins, { spins: increment(guestSpinsToSave) }, { merge: true });
                } catch (error) {
                    pendingGuestSpins = guestSpinsToSave;
                    savePendingGuestSpins();
                    showSaveProblem(error);
                    return;
                }
                savePendingGuestSpins();
            }
        });
    }

    setInterval(() => {
        if (!authReady) return;

        spinCounter += 1;
        showSpinCount();

        if (!currentUser) {
            if (firebaseConfigured) {
                pendingGuestSpins += 1;
                savePendingGuestSpins();
            }
            return;
        }

        const userSpins = doc(db, "users", currentUser.uid);
        setDoc(userSpins, { spins: increment(1) }, { merge: true }).catch(showSaveProblem);
    }, SPIN_INTERVAL_MS);
});
