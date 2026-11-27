// ============================================================================
// Firebase Configuration (Spark Free Plan)
// ============================================================================
// リアルタイム同期を有効にするには、Firebaseコンソールで発行された設定値を
// 下の firebaseConfig に貼り付けてください。
// 未設定（apiKeyが空）のままでも、ローカル保存モードで全機能が動作します。
// ============================================================================

export const firebaseConfig = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
}

let cachedServices = null;

export async function initFirebaseServices() {
  if (!isFirebaseConfigured()) return null;
  if (cachedServices) return cachedServices;

  const [appMod, authMod, fsMod] = await Promise.all([
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js"),
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js"),
    import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js")
  ]);

  const app = appMod.initializeApp(firebaseConfig);
  const auth = authMod.getAuth(app);

  // Enable persistent IndexedDB offline cache (multi-tab safe)
  let db;
  try {
    db = fsMod.initializeFirestore(app, {
      localCache: fsMod.persistentLocalCache({
        tabManager: fsMod.persistentMultipleTabManager()
      })
    });
  } catch (err) {
    // Fallback if browser restricts IndexedDB multi-tab lock
    db = fsMod.getFirestore(app);
  }

  cachedServices = {
    app,
    auth,
    db,
    authMod,
    fsMod
  };
  return cachedServices;
}
