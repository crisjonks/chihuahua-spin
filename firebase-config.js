import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";

// Firebase's web app settings are public client settings. Access is controlled
// by Firebase Authentication and the Firestore rules in this repository.
const firebaseConfig = {
    apiKey: "AIzaSyAyn3kHJNOR1uVMglHdxP0dE9hncLa0ZeM",
    authDomain: "chihuahua-spin-178f1.firebaseapp.com",
    projectId: "chihuahua-spin-178f1",
    storageBucket: "chihuahua-spin-178f1.firebasestorage.app",
    messagingSenderId: "163511500729",
    appId: "1:163511500729:web:0d0765d0287f9d0da78068",
    measurementId: "G-TMM80MGK86"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const firebaseConfigured = true;
