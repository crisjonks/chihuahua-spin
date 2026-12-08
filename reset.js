import {
    EmailAuthProvider,
    onAuthStateChanged,
    reauthenticateWithCredential
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, setDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, db } from "./firebase-config.js";
import { ensureUsername } from "./profiles.js";

const question = document.getElementById("question");
const choices = document.getElementById("choices");
const yesLink = document.getElementById("yesLink");
const message = document.getElementById("message");
const doneLink = document.getElementById("doneLink");
const passwordForm = document.getElementById("passwordForm");
const passwordInput = document.getElementById("password");
const confirmResetButton = document.getElementById("confirmReset");

const questions = [
    "Reset your spins?",
    "Are you really sure?",
    "Are you sure you're really sure?",
    "Are you sure? There's no going back.",
    "Reset them for real?"
];

let step = 0;
let signedInUser = null;
let resetting = false;

function showStep() {
    question.textContent = questions[step];
    choices.hidden = false;
    passwordForm.hidden = true;
    message.textContent = "";
}

function showPasswordEntry(messageText = "") {
    question.textContent = "Enter your password to reset your spins.";
    choices.hidden = true;
    passwordForm.hidden = false;
    passwordInput.value = "";
    message.textContent = messageText;
    passwordInput.focus();
}

onAuthStateChanged(auth, async user => {
    if (!user) {
        signedInUser = null;
        window.location.href = "index.html";
        return;
    }

    signedInUser = user;
    question.textContent = "Preparing your account...";
    try {
        await ensureUsername(db, user);
        if (signedInUser?.uid !== user.uid) return;
        showStep();
    } catch (error) {
        if (signedInUser?.uid !== user.uid) return;
        question.textContent = "Could not prepare your account.";
        message.textContent = error?.code?.includes("permission-denied")
            ? "Publish the updated firestore.rules file in Firebase, then try again."
            : "Check your connection and Firebase setup, then try again.";
    }
});

yesLink.addEventListener("click", async event => {
    event.preventDefault();
    if (!signedInUser || resetting) return;

    if (step < questions.length - 1) {
        step += 1;
        showStep();
        return;
    }

    showPasswordEntry();
});

passwordForm.addEventListener("submit", async event => {
    event.preventDefault();
    if (!signedInUser || resetting) return;

    resetting = true;
    confirmResetButton.disabled = true;
    question.textContent = "Checking your password...";

    try {
        const credential = EmailAuthProvider.credential(signedInUser.email, passwordInput.value);
        await reauthenticateWithCredential(signedInUser, credential);
        question.textContent = "Resetting your spins...";
        await setDoc(doc(db, "users", signedInUser.uid), { spins: 0 }, { merge: true });
        question.textContent = "Your spins have been reset.";
        passwordForm.hidden = true;
        doneLink.hidden = false;
    } catch (error) {
        const wrongPasswordCodes = [
            "auth/invalid-credential",
            "auth/invalid-login-credentials",
            "auth/wrong-password"
        ];

        if (wrongPasswordCodes.includes(error.code)) {
            step = 0;
            passwordForm.hidden = true;
            showStep();
            message.textContent = "That password was incorrect. Start the confirmations again.";
        } else {
            question.textContent = "Could not reset your spins.";
            showPasswordEntry("Please check your connection and Firebase rules, then try again.");
        }
    } finally {
        resetting = false;
        confirmResetButton.disabled = false;
    }
});
