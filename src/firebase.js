import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDoxDl3PHqE1BHB3EY-KY2Tw-QVp-nryxA",
  authDomain: "oku-yorum-89aba.firebaseapp.com",
  projectId: "oku-yorum-89aba",
  storageBucket: "oku-yorum-89aba.firebasestorage.app",
  messagingSenderId: "53846050661",
  appId: "1:53846050661:web:2ac4d0fcffc2858113838c",
  measurementId: "G-5D5ZXWSSZH"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
