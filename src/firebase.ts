import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';
import { AssessmentSheet, BaremMap, CenterRecord, GroupCount, SchoolLinesConfig } from './types/pacbal';

const app = initializeApp(firebaseConfig);
const firestoreDatabaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-5c1fcb5d-ce5d-47ba-bd6a-e5c3c3ed8414';
export const db = getFirestore(app, firestoreDatabaseId);
export const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();

export const SCOPES = ['https://www.googleapis.com/auth/gmail.send'];
const gmailProvider = new GoogleAuthProvider();
SCOPES.forEach((scope) => gmailProvider.addScope(scope));

// In-memory only Gmail access token (never stored in localStorage/sessionStorage)
let cachedGmailAccessToken: string | null = null;

onAuthStateChanged(auth, (firebaseUser) => {
  if (!firebaseUser) {
    cachedGmailAccessToken = null;
  }
});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Comprova la configuració de Firebase: el client està fora de línia.');
    }
  }
}
testConnection();

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signInWithGmailPermission(): Promise<{ user: User; accessToken: string }> {
  const result = await signInWithPopup(auth, gmailProvider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  if (!credential?.accessToken) {
    throw new Error('No s’ha pogut obtenir el permís d’enviament de Gmail.');
  }
  cachedGmailAccessToken = credential.accessToken;
  return { user: result.user, accessToken: cachedGmailAccessToken };
}

export function getCachedGmailToken(): string | null {
  return cachedGmailAccessToken;
}

export async function signOutUser() {
  cachedGmailAccessToken = null;
  return signOut(auth);
}

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function encodeUtf8Base64Url(text: string): string {
  return encodeUtf8Base64(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sendInviteEmailViaGmail(params: {
  accessToken: string;
  toEmail: string;
  schoolName: string;
  centerUrl: string;
}): Promise<void> {
  const subject = `Accés PACBAL Escolar · ${params.schoolName}`;
  const encodedSubject = `=?UTF-8?B?${encodeUtf8Base64(subject)}?=`;
  const bodyLines = [
    `Hola,`,
    ``,
    `Us compartim l'enllaç propi i independent de l'aplicació PACBAL Escolar per al centre ${params.schoolName}:`,
    ``,
    params.centerUrl,
    ``,
    `Com funciona:`,
    `1. Obriu l'enllaç i connecteu el compte de Google del centre (${params.toEmail}).`,
    `2. Configureu els grups que teniu a I5, 1r i 2n i introduïu els resultats del 1r i 3r trimestre.`,
    `3. Les dades del vostre centre queden aïllades al vostre espai privat.`,
    ``,
    `Salutacions,`,
    `Coordinació PACBAL Escolar`,
  ];

  const rawMime = [
    `To: ${params.toEmail}`,
    `Subject: ${encodedSubject}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/plain; charset="UTF-8"`,
    `Content-Transfer-Encoding: base64`,
    ``,
    encodeUtf8Base64(bodyLines.join('\r\n')),
  ].join('\r\n');

  const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${params.accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      raw: encodeUtf8Base64Url(rawMime),
    }),
  });

  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      cachedGmailAccessToken = null;
    }
    const errText = await res.text();
    throw new Error(`Error Gmail API (${res.status}): ${errText}`);
  }
}

export function makeAssessmentDocId(
  uid: string,
  academicYear: string,
  course: string,
  line: string,
  trimester: string
): string {
  const safeUid = uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const safeYear = academicYear.replace(/[^0-9-]/g, '');
  return `${safeUid}_${safeYear}_${course}_${line}_${trimester}`;
}

export function makeCenterAssessmentDocId(
  centreId: string,
  academicYear: string,
  course: string,
  line: string,
  trimester: string
): string {
  const safeCentre = centreId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  const safeYear = academicYear.replace(/[^0-9-]/g, '');
  return `${safeCentre}_${safeYear}_${course}_${line}_${trimester}`;
}

function parseGroupCount(val: unknown): GroupCount {
  const n = Number(val);
  if (n === 0 || n === 1 || n === 2 || n === 3) return n;
  return 2;
}

function parseMode(val: unknown): SchoolLinesConfig['defaultLinesMode'] {
  return val === '1' || val === '2' || val === '3' || val === 'custom' ? val : '2';
}

export async function loadUserWorkspace(uid: string): Promise<SchoolLinesConfig | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      schoolName: String(data.schoolName || 'Escola Sant Jordi'),
      defaultLinesMode: parseMode(data.defaultLinesMode),
      p5Lines: parseGroupCount(data.p5Lines),
      r1Lines: parseGroupCount(data.r1Lines),
      r2Lines: parseGroupCount(data.r2Lines),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveUserWorkspace(uid: string, config: SchoolLinesConfig): Promise<void> {
  const path = `users/${uid}`;
  try {
    const docRef = doc(db, 'users', uid);
    const existing = await getDoc(docRef);
    const sanitizedName = config.schoolName.trim().slice(0, 120) || 'Escola';
    if (existing.exists()) {
      await setDoc(
        docRef,
        {
          ownerId: uid,
          schoolName: sanitizedName,
          defaultLinesMode: config.defaultLinesMode,
          p5Lines: config.p5Lines,
          r1Lines: config.r1Lines,
          r2Lines: config.r2Lines,
          createdAt: existing.data().createdAt,
          updatedAt: serverTimestamp(),
        },
        { merge: false }
      );
    } else {
      await setDoc(docRef, {
        ownerId: uid,
        schoolName: sanitizedName,
        defaultLinesMode: config.defaultLinesMode,
        p5Lines: config.p5Lines,
        r1Lines: config.r1Lines,
        r2Lines: config.r2Lines,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Multi-Center Shared Workspaces (Coordinator + Invited School) ---

function mapCenterDoc(id: string, data: Record<string, unknown>): CenterRecord {
  return {
    centreId: String(data.centreId || id),
    coordinatorId: String(data.coordinatorId || ''),
    coordinatorEmail: String(data.coordinatorEmail || ''),
    schoolName: String(data.schoolName || ''),
    schoolEmail: String(data.schoolEmail || ''),
    defaultLinesMode: parseMode(data.defaultLinesMode),
    p5Lines: parseGroupCount(data.p5Lines),
    r1Lines: parseGroupCount(data.r1Lines),
    r2Lines: parseGroupCount(data.r2Lines),
    inviteSentAt: String(data.inviteSentAt || ''),
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  };
}

export async function loadManagedCenters(coordinatorUid: string): Promise<CenterRecord[]> {
  const path = 'centers';
  try {
    const q = query(collection(db, path), where('coordinatorId', '==', coordinatorUid), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapCenterDoc(d.id, d.data()))
      .sort((a, b) => a.schoolName.localeCompare(b.schoolName, 'ca'));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadCentersForSchoolEmail(email: string): Promise<CenterRecord[]> {
  const path = 'centers';
  try {
    const q = query(collection(db, path), where('schoolEmail', '==', email.trim().toLowerCase()), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapCenterDoc(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadCenterWorkspace(centreId: string): Promise<CenterRecord | null> {
  const path = `centers/${centreId}`;
  try {
    const snap = await getDoc(doc(db, 'centers', centreId));
    if (!snap.exists()) return null;
    return mapCenterDoc(snap.id, snap.data());
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createCenterWorkspace(params: {
  centreId: string;
  coordinatorUid: string;
  coordinatorEmail: string;
  schoolName: string;
  schoolEmail: string;
  config: SchoolLinesConfig;
  inviteSentAt: string;
}): Promise<CenterRecord> {
  const path = `centers/${params.centreId}`;
  try {
    const sanitizedName = params.schoolName.trim().slice(0, 120) || 'Nou centre';
    const sanitizedEmail = params.schoolEmail.trim().toLowerCase().slice(0, 160);
    const payload = {
      centreId: params.centreId.slice(0, 64),
      coordinatorId: params.coordinatorUid,
      coordinatorEmail: params.coordinatorEmail.trim().toLowerCase().slice(0, 160),
      schoolName: sanitizedName,
      schoolEmail: sanitizedEmail,
      defaultLinesMode: params.config.defaultLinesMode,
      p5Lines: params.config.p5Lines,
      r1Lines: params.config.r1Lines,
      r2Lines: params.config.r2Lines,
      inviteSentAt: params.inviteSentAt.slice(0, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'centers', params.centreId), payload);
    return {
      centreId: payload.centreId,
      coordinatorId: payload.coordinatorId,
      coordinatorEmail: payload.coordinatorEmail,
      schoolName: payload.schoolName,
      schoolEmail: payload.schoolEmail,
      defaultLinesMode: payload.defaultLinesMode,
      p5Lines: payload.p5Lines,
      r1Lines: payload.r1Lines,
      r2Lines: payload.r2Lines,
      inviteSentAt: payload.inviteSentAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCenterWorkspaceConfig(params: {
  centreId: string;
  isCoordinator: boolean;
  config: SchoolLinesConfig;
  schoolEmail?: string;
  inviteSentAt?: string;
}): Promise<void> {
  const path = `centers/${params.centreId}`;
  try {
    const docRef = doc(db, 'centers', params.centreId);
    const sanitizedName = params.config.schoolName.trim().slice(0, 120) || 'Nou centre';
    if (params.isCoordinator) {
      const updates: Record<string, unknown> = {
        schoolName: sanitizedName,
        defaultLinesMode: params.config.defaultLinesMode,
        p5Lines: params.config.p5Lines,
        r1Lines: params.config.r1Lines,
        r2Lines: params.config.r2Lines,
        updatedAt: serverTimestamp(),
      };
      if (params.schoolEmail !== undefined) {
        updates.schoolEmail = params.schoolEmail.trim().toLowerCase().slice(0, 160);
      }
      if (params.inviteSentAt !== undefined) {
        updates.inviteSentAt = params.inviteSentAt.slice(0, 40);
      }
      await updateDoc(docRef, updates);
    } else {
      await updateDoc(docRef, {
        schoolName: sanitizedName,
        defaultLinesMode: params.config.defaultLinesMode,
        p5Lines: params.config.p5Lines,
        r1Lines: params.config.r1Lines,
        r2Lines: params.config.r2Lines,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCenterWorkspace(centreId: string): Promise<void> {
  const path = `centers/${centreId}`;
  try {
    await deleteDoc(doc(db, 'centers', centreId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadCenterAssessments(centreId: string): Promise<AssessmentSheet[]> {
  const path = `centers/${centreId}/assessments`;
  try {
    const q = query(collection(db, 'centers', centreId, 'assessments'), limit(120));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.updatedBy || centreId),
        academicYear: String(data.academicYear),
        schoolName: String(data.schoolName || ''),
        course: data.course,
        line: data.line,
        trimester: data.trimester,
        assessmentDate: String(data.assessmentDate || ''),
        students: Array.isArray(data.students) ? data.students : [],
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      } as AssessmentSheet;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveCenterAssessmentSheet(
  uid: string,
  centreId: string,
  sheet: AssessmentSheet
): Promise<void> {
  const docId = makeCenterAssessmentDocId(centreId, sheet.academicYear, sheet.course, sheet.line, sheet.trimester);
  const path = `centers/${centreId}/assessments/${docId}`;
  try {
    const docRef = doc(db, 'centers', centreId, 'assessments', docId);
    const existing = await getDoc(docRef);
    const sanitizedStudents = sheet.students.slice(0, 40).map((s, idx) => ({
      id: (s.id || `stu_${idx + 1}`).slice(0, 64),
      number: Math.min(40, Math.max(1, Math.round(s.number || idx + 1))),
      name: (s.name || '').slice(0, 80),
      scores: Object.fromEntries(
        Object.entries(s.scores || {})
          .filter(([, v]) => v !== null && v !== undefined && !Number.isNaN(Number(v)))
          .slice(0, 20)
          .map(([k, v]) => [k, Number(v)])
      ),
      ...(s.notes ? { notes: s.notes.slice(0, 200) } : {}),
    }));

    const payload = {
      centreId: centreId.slice(0, 64),
      updatedBy: uid,
      academicYear: sheet.academicYear.slice(0, 9),
      schoolName: (sheet.schoolName || 'Centre').slice(0, 120),
      course: sheet.course,
      line: sheet.line,
      trimester: sheet.trimester,
      assessmentDate: (sheet.assessmentDate || '').slice(0, 10),
      students: sanitizedStudents,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(docRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadUserAssessments(uid: string): Promise<AssessmentSheet[]> {
  const path = 'assessments';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(120));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId),
        academicYear: String(data.academicYear),
        schoolName: String(data.schoolName || ''),
        course: data.course,
        line: data.line,
        trimester: data.trimester,
        assessmentDate: String(data.assessmentDate || ''),
        students: Array.isArray(data.students) ? data.students : [],
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      } as AssessmentSheet;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveAssessmentSheet(uid: string, sheet: AssessmentSheet): Promise<void> {
  const docId = makeAssessmentDocId(uid, sheet.academicYear, sheet.course, sheet.line, sheet.trimester);
  const path = `assessments/${docId}`;
  try {
    const docRef = doc(db, 'assessments', docId);
    const existing = await getDoc(docRef);
    const sanitizedStudents = sheet.students.slice(0, 40).map((s, idx) => ({
      id: (s.id || `stu_${idx + 1}`).slice(0, 64),
      number: Math.min(40, Math.max(1, Math.round(s.number || idx + 1))),
      name: (s.name || '').slice(0, 80),
      scores: Object.fromEntries(
        Object.entries(s.scores || {})
          .filter(([, v]) => v !== null && v !== undefined && !Number.isNaN(Number(v)))
          .slice(0, 20)
          .map(([k, v]) => [k, Number(v)])
      ),
      ...(s.notes ? { notes: s.notes.slice(0, 200) } : {}),
    }));

    const payload = {
      ownerId: uid,
      academicYear: sheet.academicYear.slice(0, 9),
      schoolName: (sheet.schoolName || 'Escola').slice(0, 120),
      course: sheet.course,
      line: sheet.line,
      trimester: sheet.trimester,
      assessmentDate: (sheet.assessmentDate || '').slice(0, 10),
      students: sanitizedStudents,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(docRef, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAssessmentSheet(docId: string): Promise<void> {
  const path = `assessments/${docId}`;
  try {
    await deleteDoc(doc(db, 'assessments', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedSampleBatchToFirestore(uid: string, sheets: AssessmentSheet[]): Promise<void> {
  const capped = sheets.slice(0, 9);
  const path = 'assessments';
  try {
    const batch = writeBatch(db);
    for (const sheet of capped) {
      const docId = makeAssessmentDocId(uid, sheet.academicYear, sheet.course, sheet.line, sheet.trimester);
      const docRef = doc(db, 'assessments', docId);
      const sanitizedStudents = sheet.students.slice(0, 40).map((s, idx) => ({
        id: (s.id || `stu_${idx + 1}`).slice(0, 64),
        number: idx + 1,
        name: (s.name || '').slice(0, 80),
        scores: Object.fromEntries(
          Object.entries(s.scores || {})
            .filter(([, v]) => v !== null && v !== undefined && !Number.isNaN(Number(v)))
            .slice(0, 20)
            .map(([k, v]) => [k, Number(v)])
        ),
      }));
      batch.set(docRef, {
        ownerId: uid,
        academicYear: sheet.academicYear,
        schoolName: sheet.schoolName.slice(0, 120),
        course: sheet.course,
        line: sheet.line,
        trimester: sheet.trimester,
        assessmentDate: sheet.assessmentDate,
        students: sanitizedStudents,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCustomBarems(uid: string): Promise<BaremMap | null> {
  const docId = `${uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}_barem`;
  const path = `baremConfigs/${docId}`;
  try {
    const snap = await getDoc(doc(db, 'baremConfigs', docId));
    if (!snap.exists()) return null;
    return snap.data().thresholds as BaremMap;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveCustomBarems(uid: string, barems: BaremMap): Promise<void> {
  const docId = `${uid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}_barem`;
  const path = `baremConfigs/${docId}`;
  try {
    const docRef = doc(db, 'baremConfigs', docId);
    const existing = await getDoc(docRef);
    await setDoc(docRef, {
      ownerId: uid,
      name: 'Barems del centre',
      thresholds: barems,
      createdAt: existing.exists() ? existing.data().createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
