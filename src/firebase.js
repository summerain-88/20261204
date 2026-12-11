import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { initializeFirestore } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyB4fjwTIiqsK4AXtwRfrq904OWQpW5lId8',
  authDomain: 'web-library-20261204.firebaseapp.com',
  projectId: 'web-library-20261204',
  storageBucket: 'web-library-20261204.firebasestorage.app',
  messagingSenderId: '1051430368974',
  appId: '1:1051430368974:web:9939b6606733512d07829f',
  measurementId: 'G-4CTKM0L2EF',
};

export const firebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
export const db = initializeFirestore(firebaseApp, {}, 'web-library-data');
export { onAuthStateChanged, signInWithPopup, signOut };
