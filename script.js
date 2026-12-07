import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, increment, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, db, firebaseConfigured } from "./firebase-config.js";

document.addEventListener("DOMContentLoaded", () => {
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
    const timerMessage = document.getElementById("watchTimerMessage");

    const timerMessages = [
        { after: 0, text: "You could have taken one slow breath." },
        { after: 30, text: "You could have stretched your fingers." },
        { after: 60, text: "You could have refilled your water." },
        { after: 90, text: "You could have checked the weather." },
        { after: 120, text: "You could have made a quick snack." },
        { after: 180, text: "You could have put one thing away." },
        { after: 240, text: "You could have read a page of a book." },
        { after: 300, text: "You could have found a new song." },
        { after: 360, text: "You could have watered a plant." },
        { after: 420, text: "You could have sent a friend a hello." },
        { after: 480, text: "You could have cleared a little desk space." },
        { after: 600, text: "You could have made a cup of tea." },
        { after: 720, text: "You could have walked around for a bit." },
        { after: 900, text: "You could have read a short chapter." },
        { after: 1200, text: "You could have finished a small chore." },
        { after: 1500, text: "You could have sorted one drawer." },
        { after: 1800, text: "You could have taken a screen break." },
        { after: 2400, text: "You could have made a simple meal." },
        { after: 3600, text: "You could have watched a whole episode." },
        { after: 5400, text: "You could have watched a movie." },
        { after: 7200, text: "You could have gone for a long walk." },
        { after: 10800, text: "You could have finished a big project." },
        { after: 14400, text: "You could have spent an afternoon outside." },
        { after: 21600, text: "You could have gotten a good night's sleep." }
    ];

    let timerStartedAt = Date.now();
    try {
        const savedStart = Number(sessionStorage.getItem("chihuahuaTimerStartedAt"));
        if (Number.isFinite(savedStart) && savedStart > 0) {
            timerStartedAt = savedStart;
        } else {
            sessionStorage.setItem("chihuahuaTimerStartedAt", String(timerStartedAt));
        }
    } catch {
        // Keep the timer running for this page even if session storage is unavailable.
    }

    function updateWatchTimer() {
        const elapsedSeconds = Math.max(0, Math.floor((Date.now() - timerStartedAt) / 1000));
        const minutes = Math.floor(elapsedSeconds / 60);
        const seconds = String(elapsedSeconds % 60).padStart(2, "0");
        timerTime.textContent = `${minutes}m ${seconds}s`;

        let currentMessage = timerMessages[0].text;
        for (const item of timerMessages) {
            if (elapsedSeconds < item.after) break;
            currentMessage = item.text;
        }
        timerMessage.textContent = currentMessage;
    }

    updateWatchTimer();
    setInterval(updateWatchTimer, 1000);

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
    }, 4200);
});
