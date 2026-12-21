// Firebase 專案設定（專案 pokerclub-3c462，詳見 docs/firebase.md）
// 這些值本來就是公開的（會出現在網頁裡），不是密碼；安全靠 firestore.rules 規則。
// 何時用真後端：這裡有填設定、網頁是用 http(s):// 開的（例如 http://localhost 或 GitHub Pages）、而且載得到 SDK。
// 其他情況（雙擊 index.html 的 file://、沒網路載不到 SDK、apiKey 清空）自動改用「模擬後端」。
// 想強制用模擬後端測試：網址加 ?mock=1（只有在自己電腦 localhost 有效，線上加了沒用）
const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDOxxsKMoCZrTWO7cdYIKtkyvf1Ux-I6bk',
  authDomain: 'pokerclub-3c462.firebaseapp.com',
  projectId: 'pokerclub-3c462',
  storageBucket: 'pokerclub-3c462.firebasestorage.app',
  messagingSenderId: '924178370066',
  appId: '1:924178370066:web:a7ac50acc73e420344d2cb',
};
