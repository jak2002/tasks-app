import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyCFXINzoasg8mJkHHUYtpg4p8VSxEKl3xk",
  authDomain: "taskflow-cc9c3.firebaseapp.com",
  projectId: "taskflow-cc9c3",
  storageBucket: "taskflow-cc9c3.firebasestorage.app",
  messagingSenderId: "940853565827",
  appId: "1:940853565827:web:bad154fbddacc854e87eb6",
  measurementId: "G-KT4XELBY8R",
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

export default app;