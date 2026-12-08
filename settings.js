import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, onSnapshot } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, db } from "./firebase-config.js";
import { ensureUsername, saveUsername } from "./profiles.js";

const signedOutArea = document.getElementById("signedOutArea");
const signedInArea = document.getElementById("signedInArea");
const accountEmail = document.getElementById("accountEmail");
const currentUsername = document.getElementById("currentUsername");
const accountSpinCount = document.getElementById("accountSpinCount");
const spinTime = document.getElementById("spinTime");
const syncStatus = document.getElementById("syncStatus");
const usernameForm = document.getElementById("usernameForm");
const newUsernameInput = document.getElementById("newUsername");
const saveUsernameButton = document.getElementById("saveUsernameButton");
const usernameStatus = document.getElementById("usernameStatus");
const logoutLink = document.getElementById("logoutLink");

let currentUser = null;
let stopListeningToSpins = null;

function showSyncStatus(user, hasLoadedSpins) {
    const pending = readLocalNumber(`chihuahuaPendingSpins:${user.uid}`);
    if (pending > 0) {
        syncStatus.textContent = `${pending} new spins are waiting to sync from this device.`;
        return;
    }

    let lastError = "";
    try {
        lastError = localStorage.getItem(`chihuahuaSpinSyncError:${user.uid}`) || "";
    } catch {
        // The page can still show the Firestore snapshot without local storage.
    }

    if (lastError.includes("permission-denied")) {
        syncStatus.textContent = "Firebase denied the last save. Publish the current firestore.rules file, then reload.";
    } else if (lastError) {
        syncStatus.textContent = "The last spin save failed. Check your connection, then reload to retry.";
    } else if (hasLoadedSpins) {
        syncStatus.textContent = "Your spins are saved to your account.";
    } else {
        syncStatus.textContent = "Waiting for your saved spins...";
    }
}

function readLocalNumber(key) {
    try {
        const value = Number(localStorage.getItem(key));
        return Number.isSafeInteger(value) && value >= 0 ? value : 0;
    } catch {
        return 0;
    }
}

function formatSpinTime(spins) {
    const totalSeconds = Math.floor((spins * 4200) / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${hours}h ${minutes}m ${seconds}s`;
}

onAuthStateChanged(auth, async user => {
    currentUser = user;
    if (stopListeningToSpins) {
        stopListeningToSpins();
        stopListeningToSpins = null;
    }

    if (!user) {
        signedOutArea.hidden = false;
        signedInArea.hidden = true;
        return;
    }

    signedOutArea.hidden = true;
    signedInArea.hidden = false;
    accountEmail.textContent = `Signed in as ${user.email || "your account"}`;
    currentUsername.textContent = "Loading...";
    accountSpinCount.textContent = "Loading...";
    usernameStatus.textContent = "Checking username...";

    let hasLoadedSpins = false;
    const userSpins = doc(db, "users", user.uid);
    stopListeningToSpins = onSnapshot(userSpins, snapshot => {
        if (currentUser?.uid !== user.uid) return;
        hasLoadedSpins = true;
        const profile = snapshot.data();
        const savedSpins = profile?.spins;
        const validSavedSpins = Number.isSafeInteger(savedSpins) && savedSpins >= 0 ? savedSpins : 0;
        const visibleSpins = validSavedSpins + readLocalNumber(`chihuahuaPendingSpins:${user.uid}`);
        accountSpinCount.textContent = String(visibleSpins);
        spinTime.textContent = formatSpinTime(visibleSpins);
        if (typeof profile?.username === "string") {
            currentUsername.textContent = profile.username;
            newUsernameInput.value = profile.username;
        }
        showSyncStatus(user, hasLoadedSpins);
    }, error => {
        accountSpinCount.textContent = "Could not load";
        syncStatus.textContent = error?.code?.includes("permission-denied")
            ? "Firebase denied reading this account. Check the users read rule."
            : "Could not load spins. Check your connection, then reload.";
        console.error("Could not load saved spins:", error);
    });

    try {
        const profile = await ensureUsername(db, user);
        if (currentUser?.uid !== user.uid) return;
        currentUsername.textContent = profile.username;
        newUsernameInput.value = profile.username;
        usernameStatus.textContent = "";
    } catch (error) {
        if (currentUser?.uid !== user.uid) return;
        usernameStatus.textContent = error?.code?.includes("permission-denied")
            ? "Firebase blocked the username setup. Publish the current firestore.rules file, then reload. Your saved spins are still being read above."
            : error?.message || "Could not load the username. Check your connection, then reload.";
    }
});

usernameForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!currentUser) return;

    saveUsernameButton.disabled = true;
    usernameStatus.textContent = "Checking username...";
    try {
        const profile = await saveUsername(db, currentUser, newUsernameInput.value);
        currentUsername.textContent = profile.username;
        newUsernameInput.value = profile.username;
        usernameStatus.textContent = "Username saved.";
    } catch (error) {
        usernameStatus.textContent = error?.code?.includes("permission-denied")
            ? "Firebase blocked the username save. Publish the current firestore.rules file, then reload."
            : error?.message || "Could not save that username. Please try again.";
    } finally {
        saveUsernameButton.disabled = false;
    }
});

logoutLink.addEventListener("click", async event => {
    event.preventDefault();
    try {
        await signOut(auth);
        window.location.href = "index.html";
    } catch (error) {
        usernameStatus.textContent = "Could not log out. Check your connection, then try again.";
        console.error("Could not log out:", error);
    }
});
