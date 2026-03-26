// Firebase configuration
const firebaseConfig = {
    apiKey: "AIzaSyCzzXc_FDunSEV7Iz6DhuTnBXiiSPdVzGM",
    authDomain: "road-damage-reduction-sy-279ae.firebaseapp.com",
    projectId: "road-damage-reduction-sy-279ae",
    appId: "1:968761229836:web:e2a077376c77c67d992429"
};

// Initialize Firebase
const app = firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
const storage = firebase.storage();

export { db, storage };
// Note: collection, addDoc, etc. are now accessible via db.collection() in v8
