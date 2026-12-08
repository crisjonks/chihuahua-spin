import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, increment, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, db, firebaseConfigured } from "./firebase-config.js";
import { ensureUsername } from "./profiles.js";

document.addEventListener("DOMContentLoaded", () => {
    const SPIN_INTERVAL_MS = 4200;
    const spinCountElement = document.getElementById("spinCount");
    const spinTextElement = document.getElementById("spinText");
    const loginLink = document.getElementById("loginButton");
    const accountArea = document.getElementById("accountArea");
    const settingsLink = document.getElementById("settingsLink");
    const menuToggle = document.getElementById("menuToggle");
    const menuPanel = document.getElementById("menuPanel");

    function readCount(key) {
        try {
            const value = Number(localStorage.getItem(key));
            return Number.isSafeInteger(value) && value >= 0 ? value : 0;
        } catch {
            return 0;
        }
    }

    function writeCount(key, value) {
        try {
            if (value > 0) localStorage.setItem(key, String(value));
            else localStorage.removeItem(key);
        } catch {
            // The visible counter still works if browser storage is unavailable.
        }
    }

    function pendingKey(uid) {
        return `chihuahuaPendingSpins:${uid}`;
    }

    function errorKey(uid) {
        return `chihuahuaSpinSyncError:${uid}`;
    }

    function showSpinCount() {
        spinCountElement.textContent = String(spinCounter);
        spinTextElement.textContent = spinCounter === 1 ? "spin" : "spins";
    }

    function rememberSyncError(uid, error) {
        const key = errorKey(uid);
        try {
            localStorage.setItem(key, error?.code || "unknown");
        } catch {
            // Keep the error in the console if storage is blocked.
        }
        console.error("Firebase spin save failed:", error);
    }

    let pendingGuestSpins = 0;
    try {
        const guestSpins = Number(sessionStorage.getItem("chihuahuaGuestSpins"));
        if (Number.isSafeInteger(guestSpins) && guestSpins >= 0) pendingGuestSpins = guestSpins;
    } catch {
        // Session storage may be unavailable in some browser privacy modes.
    }

    let spinCounter = pendingGuestSpins;
    let currentUser = null;
    let authReady = !firebaseConfigured;
    let profileReady = false;
    let canWriteSpins = false;
    let pendingUserSpins = 0;
    let writeInProgress = false;
    let stopListeningToSpins = null;

    function saveGuestSpins() {
        try {
            if (pendingGuestSpins > 0) {
                sessionStorage.setItem("chihuahuaGuestSpins", String(pendingGuestSpins));
            } else {
                sessionStorage.removeItem("chihuahuaGuestSpins");
            }
        } catch {
            // The counter continues if session storage is unavailable.
        }
    }

    function flushPendingSpins() {
        if (!currentUser || !canWriteSpins || writeInProgress || pendingUserSpins === 0) return;

        const user = currentUser;
        const amount = pendingUserSpins;
        pendingUserSpins = 0;
        writeCount(pendingKey(user.uid), 0);
        writeInProgress = true;

        setDoc(doc(db, "users", user.uid), { spins: increment(amount) }, { merge: true })
            .then(() => {
                try {
                    localStorage.removeItem(errorKey(user.uid));
                } catch {
                    // A successful save does not depend on local storage.
                }
            })
            .catch(error => {
                const queued = readCount(pendingKey(user.uid)) + amount;
                writeCount(pendingKey(user.uid), queued);
                if (currentUser?.uid === user.uid) pendingUserSpins += amount;
                rememberSyncError(user.uid, error);
            })
            .finally(() => {
                writeInProgress = false;
            });
    }

    showSpinCount();

    menuToggle.addEventListener("click", () => {
        menuPanel.hidden = !menuPanel.hidden;
        menuToggle.setAttribute("aria-expanded", String(!menuPanel.hidden));
        menuToggle.setAttribute("aria-label", menuPanel.hidden ? "Open menu" : "Close menu");
    });

    if (firebaseConfigured) {
        onAuthStateChanged(auth, async user => {
            authReady = true;
            currentUser = user;
            profileReady = false;
            canWriteSpins = false;

            if (stopListeningToSpins) {
                stopListeningToSpins();
                stopListeningToSpins = null;
            }

            if (!user) {
                pendingUserSpins = 0;
                loginLink.hidden = false;
                accountArea.hidden = true;
                spinCounter = pendingGuestSpins;
                showSpinCount();
                return;
            }

            loginLink.hidden = true;
            accountArea.hidden = false;
            pendingUserSpins = readCount(pendingKey(user.uid));

            if (pendingGuestSpins > 0) {
                pendingUserSpins += pendingGuestSpins;
                writeCount(pendingKey(user.uid), pendingUserSpins);
                pendingGuestSpins = 0;
                saveGuestSpins();
            }

            spinCounter = pendingUserSpins;
            showSpinCount();

            const userSpins = doc(db, "users", user.uid);
            stopListeningToSpins = onSnapshot(userSpins, snapshot => {
                const data = snapshot.data();
                const hasProfile = typeof data?.username === "string"
                    && typeof data?.usernameLower === "string";
                const isLegacySpinDocument = snapshot.exists()
                    && Object.keys(data || {}).every(key => key === "spins");
                canWriteSpins = profileReady || hasProfile || isLegacySpinDocument;

                const savedSpins = data?.spins ?? 0;
                if (Number.isSafeInteger(savedSpins) && savedSpins >= 0) {
                    spinCounter = savedSpins + pendingUserSpins;
                    showSpinCount();
                }
                flushPendingSpins();
            }, error => rememberSyncError(user.uid, error));

            try {
                await ensureUsername(db, user);
                if (currentUser?.uid !== user.uid) return;
                profileReady = true;
                canWriteSpins = true;
                flushPendingSpins();
            } catch (error) {
                if (currentUser?.uid !== user.uid) return;
                rememberSyncError(user.uid, error);
                // Keep listening to saved spins and keep new spins queued locally.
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
                saveGuestSpins();
            }
            return;
        }

        pendingUserSpins += 1;
        writeCount(pendingKey(currentUser.uid), pendingUserSpins);
        flushPendingSpins();
    }, SPIN_INTERVAL_MS);
});
