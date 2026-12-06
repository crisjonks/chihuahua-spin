import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, setDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, db } from "./firebase-config.js";

const question = document.getElementById("question");
const choices = document.getElementById("choices");
const yesLink = document.getElementById("yesLink");
const message = document.getElementById("message");
const doneLink = document.getElementById("doneLink");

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
    message.textContent = "";
}

onAuthStateChanged(auth, user => {
    if (!user) {
        window.location.href = "index.html";
        return;
    }

    signedInUser = user;
    showStep();
});

yesLink.addEventListener("click", async event => {
    event.preventDefault();
    if (!signedInUser || resetting) return;

    if (step < questions.length - 1) {
        step += 1;
        showStep();
        return;
    }

    resetting = true;
    choices.hidden = true;
    question.textContent = "Resetting your spins...";

    try {
        await setDoc(doc(db, "users", signedInUser.uid), { spins: 0 }, { merge: true });
        question.textContent = "Your spins have been reset.";
        doneLink.hidden = false;
    } catch {
        question.textContent = "Could not reset your spins.";
        message.textContent = "Check your Firestore setup and rules, then try again.";
        choices.hidden = false;
        yesLink.textContent = "Try again";
    } finally {
        resetting = false;
    }
});
