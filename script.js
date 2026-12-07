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
    const timerMessage = document.getElementById("watchTimerMessage");

    const timerMessages = [
        { after: 0, text: "You could've stretched your shoulders." },
        { after: 30, text: "You could've read a page or two." },
        { after: 60, text: "You could've cleared one small task from your list." },
        { after: 90, text: "You could've sent a thoughtful text." },
        { after: 120, text: "You could've packed your bag for tomorrow." },
        { after: 180, text: "You could've made a quick snack." },
        { after: 240, text: "You could've organized your notes for class." },
        { after: 300, text: "You could've read a short story or gone for a quick jog." },
        { after: 360, text: "You could've watered the plants and tidied up." },
        { after: 420, text: "You could've learned a few words in another language." },
        { after: 480, text: "You could've made a playlist for your next walk." },
        { after: 600, text: "You could've made a cup of tea and planned your day." },
        { after: 720, text: "You could've walked around the block." },
        { after: 900, text: "You could've finished a short chapter." },
        { after: 1200, text: "You could've finished a focused homework sprint." },
        { after: 1500, text: "You could've made and eaten a simple meal." },
        { after: 1800, text: "You could've taken a proper screen break outside." },
        { after: 2400, text: "You could've read a few chapters of a book." },
        { after: 3600, text: "You could've gone on a long walk." },
        { after: 5400, text: "You could've watched a whole movie." },
        { after: 7200, text: "You could've finished a big project in a few focused blocks." },
        { after: 10800, text: "You could've spent the afternoon learning a new skill." },
        { after: 14400, text: "You could've taken a day trip somewhere nearby." },
        { after: 21600, text: "You could've had a full night's sleep." }
    ];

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

    function updateWatchTimer() {
        const elapsedSeconds = Math.floor(spinCounter * SPIN_INTERVAL_MS / 1000);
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

    function showSpinCount() {
        spinCountElement.textContent = spinCounter;
        spinTextElement.textContent = spinCounter === 1 ? "spin" : "spins";
        updateWatchTimer();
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
    }, SPIN_INTERVAL_MS);
});
