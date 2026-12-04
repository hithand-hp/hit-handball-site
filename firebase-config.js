// Firebase Console > Project settings > Your apps > SDK setup and configuration
// で表示される firebaseConfig に差し替えてください。
export const firebaseConfig = {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
    messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
    appId: "YOUR_APP_ID"
};

// 部員・マネージャーとしてログインを許可する Google アカウント。
// 例: ["member@example.com", "manager@example.com"]
// 空配列のままだと、Google アカウントを持つ人ならログイン表示できます。
export const allowedMemberEmails = [];
