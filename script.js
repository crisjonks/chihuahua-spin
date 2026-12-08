import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, increment, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, db, firebaseConfigured } from "./firebase-config.js";
import { ensureUsername, saveUsername } from "./profiles.js";

document.addEventListener("DOMContentLoaded", () => {
    const SPIN_INTERVAL_MS = 4200;
    const spinCountElement = document.getElementById("spinCount");
    const spinTextElement = document.getElementById("spinText");
    const loginButton = document.getElementById("loginButton");
    const accountArea = document.getElementById("accountArea");
    const accountName = document.getElementById("accountName");
    const logoutButton = document.getElementById("logoutButton");
    const saveStatus = document.getElementById("saveStatus");
    const menuToggle = document.getElementById("menuToggle");
    const menuPanel = document.getElementById("menuPanel");
    const usernameForm = document.getElementById("usernameForm");
    const newUsernameInput = document.getElementById("newUsername");
    const saveUsernameButton = document.getElementById("saveUsernameButton");
    const usernameStatus = document.getElementById("usernameStatus");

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
    let profileReady = false;
    let pendingUserSpins = 0;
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

    logoutButton.addEventListener("click", async event => {
        event.preventDefault();
        try {
            await signOut(auth);
        } catch (error) {
            showSaveProblem(error);
        }
    });

    usernameForm.addEventListener("submit", async event => {
        event.preventDefault();
        if (!currentUser || !profileReady) return;

        saveUsernameButton.disabled = true;
        usernameStatus.textContent = "Checking username...";
        try {
            const profile = await saveUsername(db, currentUser, newUsernameInput.value);
            accountName.textContent = `Signed in as ${profile.username}`;
            newUsernameInput.value = profile.username;
            usernameStatus.textContent = "Username saved.";
        } catch (error) {
            usernameStatus.textContent = error?.code?.includes("permission-denied")
                ? "Firebase blocked the username save. Publish the updated firestore.rules file, then try again."
                : error?.message || "Could not save that username. Please try again.";
        } finally {
            saveUsernameButton.disabled = false;
        }
    });

    if (firebaseConfigured) {
        onAuthStateChanged(auth, async user => {
            authReady = true;
            if (currentUser?.uid !== user?.uid) {
                pendingUserSpins = 0;
            }
            profileReady = false;
            currentUser = user;

            if (stopListeningToSpins) {
                stopListeningToSpins();
                stopListeningToSpins = null;
            }

            if (!user) {
                profileReady = false;
                pendingUserSpins = 0;
                loginButton.hidden = false;
                accountArea.hidden = true;
                spinCounter = pendingGuestSpins;
                showSpinCount();
                return;
            }

            loginButton.hidden = true;
            accountArea.hidden = false;
            accountName.textContent = "Loading account...";
            usernameStatus.textContent = "";

            let profile;
            try {
                profile = await ensureUsername(db, user);
            } catch (error) {
                if (currentUser?.uid !== user.uid) return;
                accountName.textContent = "Signed in";
                showSaveProblem(error);
                return;
            }
            if (currentUser?.uid !== user.uid) return;

            profileReady = true;
            accountName.textContent = `Signed in as ${profile.username}`;
            newUsernameInput.value = profile.username;

            const userSpins = doc(db, "users", user.uid);

            if (pendingGuestSpins > 0) {
                const guestSpinsToSave = pendingGuestSpins;
                pendingGuestSpins = 0;
                try {
                    await setDoc(userSpins, { spins: increment(guestSpinsToSave) }, { merge: true });
                } catch (error) {
                    pendingGuestSpins = guestSpinsToSave;
                    savePendingGuestSpins();
                    showSaveProblem(error);
                }
                if (pendingGuestSpins === 0) savePendingGuestSpins();
            }

            if (pendingUserSpins > 0) {
                const spinsToSave = pendingUserSpins;
                pendingUserSpins = 0;
                try {
                    await setDoc(userSpins, { spins: increment(spinsToSave) }, { merge: true });
                } catch (error) {
                    pendingUserSpins += spinsToSave;
                    showSaveProblem(error);
                }
            }

            stopListeningToSpins = onSnapshot(userSpins, snapshot => {
                const savedSpins = snapshot.data()?.spins ?? 0;
                if (Number.isInteger(savedSpins) && savedSpins >= 0) {
                    spinCounter = savedSpins;
                    showSpinCount();
                }
            }, error => showSaveProblem(error));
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

        if (!profileReady) {
            pendingUserSpins += 1;
            return;
        }

        const userSpins = doc(db, "users", currentUser.uid);
        const spinsToSave = pendingUserSpins + 1;
        pendingUserSpins = 0;
        setDoc(userSpins, { spins: increment(spinsToSave) }, { merge: true }).catch(error => {
            pendingUserSpins += spinsToSave;
            showSaveProblem(error);
        });
    }, SPIN_INTERVAL_MS);
});
