import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, increment, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, db, firebaseConfigured } from "./firebase-config.js";

document.addEventListener("DOMContentLoaded", () => {
    const spinCountElement = document.getElementById("spinCount");
    const spinTextElement = document.getElementById("spinText");
    const spinStatusElement = document.getElementById("spinStatus");
    const loginButton = document.getElementById("loginButton");
    const accountArea = document.getElementById("accountArea");
    const accountEmail = document.getElementById("accountEmail");
    const logoutButton = document.getElementById("logoutButton");
    const resetSpinsButton = document.getElementById("resetSpinsButton");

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

    function setSpinStatus(message) {
        spinStatusElement.textContent = message;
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

    if (!firebaseConfigured) {
        setSpinStatus("Sign in is not set up yet. Add your Firebase web app settings first.");
    }

    loginButton.addEventListener("click", () => {
        window.location.href = "login.html";
    });

    logoutButton.addEventListener("click", async () => {
        try {
            await signOut(auth);
        } catch {
            setSpinStatus("Could not log out. Please try again.");
        }
    });

    resetSpinsButton.addEventListener("click", () => {
        window.location.href = "reset.html";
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
                setSpinStatus("Sign in to save your spins to your account.");
                return;
            }

            loginButton.hidden = true;
            accountArea.hidden = false;
            accountEmail.textContent = `Signed in as ${user.email}`;
            setSpinStatus("");

            const userSpins = doc(db, "users", user.uid);
            stopListeningToSpins = onSnapshot(userSpins, snapshot => {
                const savedSpins = snapshot.data()?.spins ?? 0;
                if (Number.isInteger(savedSpins) && savedSpins >= 0) {
                    spinCounter = savedSpins;
                    showSpinCount();
                }
            }, () => {
                setSpinStatus("Could not load your saved spins. Check your Firestore setup.");
            });

            if (pendingGuestSpins > 0) {
                const guestSpinsToSave = pendingGuestSpins;
                pendingGuestSpins = 0;
                try {
                    await setDoc(userSpins, { spins: increment(guestSpinsToSave) }, { merge: true });
                } catch {
                    pendingGuestSpins = guestSpinsToSave;
                    savePendingGuestSpins();
                    setSpinStatus("Could not save your guest spins. Check your Firestore setup.");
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
        setDoc(userSpins, { spins: increment(1) }, { merge: true }).catch(() => {
            setSpinStatus("Could not save your latest spin. Check your connection and Firestore setup.");
        });
    }, 4200);
});
