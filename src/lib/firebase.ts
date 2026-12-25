import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyAkqxo2Di7wzBLltYYah5vf1JNZSQRo13g',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'gavina-candles.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'gavina-candles',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'gavina-candles.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '246075347474',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:246075347474:web:a01e6cace40c13b6743ecb',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || 'G-7D3N22LB1K',
};

const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
