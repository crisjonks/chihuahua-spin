import {
    createUserWithEmailAndPassword,
    sendPasswordResetEmail,
    signInWithEmailAndPassword
} from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { auth, firebaseConfigured } from "./firebase-config.js";

const form = document.getElementById("authForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const submitButton = document.getElementById("submitButton");
const message = document.getElementById("message");
const resetButton = document.getElementById("resetPassword");
const loginModeButton = document.getElementById("loginMode");
const signupModeButton = document.getElementById("signupMode");

let mode = "login";

function showMessage(text) {
    message.textContent = text;
}

function setMode(nextMode) {
    mode = nextMode;
    submitButton.textContent = mode === "login" ? "Log in" : "Sign up";
    passwordInput.autocomplete = mode === "login" ? "current-password" : "new-password";
    showMessage("");
}

loginModeButton.addEventListener("click", event => {
    event.preventDefault();
    setMode("login");
});
signupModeButton.addEventListener("click", event => {
    event.preventDefault();
    setMode("signup");
});

if (!firebaseConfigured) {
    showMessage("Firebase is not connected yet. Follow the setup steps in README.md, then try again.");
}

const friendlyErrors = {
    "auth/email-already-in-use": "That email already has an account. Try logging in.",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/invalid-credential": "That email and password did not match.",
    "auth/user-not-found": "That email and password did not match.",
    "auth/wrong-password": "That email and password did not match.",
    "auth/operation-not-allowed": "Email and password sign-in is not enabled in Firebase yet.",
    "auth/weak-password": "Use a password with at least 6 characters.",
    "auth/too-many-requests": "Too many tries. Wait a little, then try again."
};

form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!firebaseConfigured) return;

    showMessage("");
    submitButton.disabled = true;

    try {
        if (mode === "login") {
            await signInWithEmailAndPassword(auth, emailInput.value.trim(), passwordInput.value);
        } else {
            await createUserWithEmailAndPassword(auth, emailInput.value.trim(), passwordInput.value);
        }
        window.location.href = "index.html";
    } catch (error) {
        showMessage(friendlyErrors[error.code] ?? "Something went wrong. Please try again.");
    } finally {
        submitButton.disabled = false;
    }
});

resetButton.addEventListener("click", async event => {
    event.preventDefault();
    if (!firebaseConfigured) return;

    const email = emailInput.value.trim();
    if (!email) {
        showMessage("Enter your email above, then choose Forgot your password again.");
        emailInput.focus();
        return;
    }

    try {
        await sendPasswordResetEmail(auth, email);
        showMessage("If an account uses that email, Firebase will send a password reset link.");
    } catch (error) {
        showMessage(friendlyErrors[error.code] ?? "Could not send a reset email. Please try again.");
    }
});
