import { cert, initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json';

function initAdminApp() {
  if (getApps().length) return getApp();
  const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawServiceAccount) {
    try {
      const parsed = JSON.parse(rawServiceAccount);
      return initializeApp({
        credential: cert(parsed),
        projectId: parsed.project_id || firebaseConfig.projectId,
      });
    } catch (err) {
      console.error('Invalid FIREBASE_SERVICE_ACCOUNT_JSON; falling back to default credentials:', err);
    }
  }
  return initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

const adminApp = initAdminApp();

export const adminAuth = getAuth(adminApp);
