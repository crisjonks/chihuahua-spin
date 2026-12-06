// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyAyn3kHJNOR1uVMglHdxP0dE9hncLa0ZeM",
  authDomain: "chihuahua-spin-178f1.firebaseapp.com",
  projectId: "chihuahua-spin-178f1",
  storageBucket: "chihuahua-spin-178f1.firebasestorage.app",
  messagingSenderId: "163511500729",
  appId: "1:163511500729:web:0d0765d0287f9d0da78068",
  measurementId: "G-TMM80MGK86"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);
