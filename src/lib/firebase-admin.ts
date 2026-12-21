import { cert, initializeApp, getApps, getApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json';

function initAdminApp() {
  if (getApps().length) return getApp();
  const rawServiceAccount = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawServiceAccount) {
    if (rawServiceAccount.startsWith('{')) {
      try {
        const parsed = JSON.parse(rawServiceAccount);
        if (parsed && typeof parsed === 'object' && parsed.private_key && parsed.client_email) {
          return initializeApp({
            credential: cert(parsed),
            projectId: parsed.project_id || firebaseConfig.projectId,
          });
        }
        console.warn('FIREBASE_SERVICE_ACCOUNT_JSON is missing required service account fields; using default credentials.');
      } catch {
        console.warn('FIREBASE_SERVICE_ACCOUNT_JSON could not be parsed as JSON; using default credentials.');
      }
    } else {
      console.warn('FIREBASE_SERVICE_ACCOUNT_JSON is not a JSON service account key (leave it blank on Google Cloud or set OWNER_EMAIL for your admin email); using default credentials.');
    }
  }
  return initializeApp({
    projectId: firebaseConfig.projectId,
  });
}

const adminApp = initAdminApp();

export const adminAuth = getAuth(adminApp);
