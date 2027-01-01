import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { BOOTSTRAP_ADMIN_EMAIL, db, handleFirestoreError, OperationType } from '../firebase';
import {
  BLUEPRINT_LIMITS,
  type AbuseReason,
  type AbuseReport,
  type AbuseReportStatus,
  type AdminRoleRecord,
  type AppNotification,
  type Claim,
  type ClaimStatus,
  type FoundAvailabilityStatus,
  type FoundItem,
  type InquiryMessage,
  type InquiryThread,
  type ItemCategory,
  type ItemVerificationSecret,
  type LostItem,
  type LostItemStatus,
  type ModerationLog,
  type ModerationStatus,
  type NotificationType,
  type UserPrivateInfo,
  type UserProfile,
  type UserStatus,
} from '../types/campus';
import { deleteItemImage } from './storageService';

function clampString(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function toMillis(ts: Timestamp | null | undefined): number {
  if (!ts || typeof ts.toMillis !== 'function') return 0;
  return ts.toMillis();
}

function sortByCreatedDesc<T extends { createdAt: Timestamp | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
}

// ── User Profile & PII Isolation ──────────────────────────────────────────────
export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email: string;
}): Promise<{ profile: UserProfile; privateInfo: UserPrivateInfo; isAdmin: boolean }> {
  const userRef = doc(db, 'users', params.uid);
  const privateRef = doc(db, 'users', params.uid, 'private', 'contact');
  const safeName = clampString(params.displayName || params.email.split('@')[0] || 'Student', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);
  const safeEmail = clampString(params.email, BLUEPRINT_LIMITS.EMAIL_MAX);

  let profile: UserProfile;
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const payload = {
        uid: params.uid,
        displayName: safeName,
        department: '',
        role: 'student' as const,
        status: 'active' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, payload);
      const createdSnap = await getDoc(userRef);
      profile = createdSnap.data() as UserProfile;
    } else {
      profile = snap.data() as UserProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}`);
  }

  let privateInfo: UserPrivateInfo;
  try {
    const privSnap = await getDoc(privateRef);
    if (!privSnap.exists()) {
      const privPayload = {
        uid: params.uid,
        email: safeEmail,
        studentId: '',
        phone: '',
        preferredContact: 'in_app' as const,
        updatedAt: serverTimestamp(),
      };
      await setDoc(privateRef, privPayload);
      const createdPriv = await getDoc(privateRef);
      privateInfo = createdPriv.data() as UserPrivateInfo;
    } else {
      privateInfo = privSnap.data() as UserPrivateInfo;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}/private/contact`);
  }

  let isAdmin = safeEmail.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();
  if (!isAdmin && profile.role === 'admin') {
    try {
      const adminDoc = await getDoc(doc(db, 'admins', params.uid));
      isAdmin = adminDoc.exists();
    } catch {
      isAdmin = false;
    }
  }

  return { profile, privateInfo, isAdmin };
}

export async function updateUserProfileAndContact(
  uid: string,
  updates: {
    displayName: string;
    department: string;
    email: string;
    studentId: string;
    phone: string;
    preferredContact: 'in_app' | 'email';
  }
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clampString(updates.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
      department: clampString(updates.department, BLUEPRINT_LIMITS.DEPARTMENT_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }

  const privateRef = doc(db, 'users', uid, 'private', 'contact');
  try {
    const privSnap = await getDoc(privateRef);
    const contactPayload = {
      email: clampString(updates.email, BLUEPRINT_LIMITS.EMAIL_MAX),
      studentId: clampString(updates.studentId, BLUEPRINT_LIMITS.STUDENT_ID_MAX),
      phone: clampString(updates.phone, BLUEPRINT_LIMITS.PHONE_MAX),
      preferredContact: updates.preferredContact,
      updatedAt: serverTimestamp(),
    };
    if (privSnap.exists()) {
      await updateDoc(privateRef, contactPayload);
    } else {
      await setDoc(privateRef, { uid, ...contactPayload });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/contact`);
  }
}

// ── Lost & Found Items ────────────────────────────────────────────────────────
export async function fetchApprovedLostItems(): Promise<LostItem[]> {
  try {
    const q = query(
      collection(db, 'lostItems'),
      where('moderationStatus', '==', 'approved'),
      limit(100)
    );
    const snap = await getDocs(q);
    return sortByCreatedDesc(
      snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LostItem, 'id'>) }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lostItems');
  }
}

export async function fetchApprovedFoundItems(): Promise<FoundItem[]> {
  try {
    const q = query(
      collection(db, 'foundItems'),
      where('moderationStatus', '==', 'approved'),
      limit(100)
    );
    const snap = await getDocs(q);
    return sortByCreatedDesc(
      snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FoundItem, 'id'>) }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'foundItems');
  }
}

export async function fetchMyLostItems(uid: string): Promise<LostItem[]> {
  try {
    const q = query(
      collection(db, 'lostItems'),
      where('reporterId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return sortByCreatedDesc(
      snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LostItem, 'id'>) }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'lostItems');
  }
}

export async function fetchMyFoundItems(uid: string): Promise<FoundItem[]> {
  try {
    const q = query(
      collection(db, 'foundItems'),
      where('reporterId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return sortByCreatedDesc(
      snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FoundItem, 'id'>) }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'foundItems');
  }
}

export async function createLostItem(params: {
  title: string;
  category: ItemCategory;
  description: string;
  location: string;
  lostDate: string;
  imageUrl?: string;
  imagePath?: string;
  isValuable: boolean;
  sensitiveDetails?: string;
  reporterId: string;
  reporterName: string;
}): Promise<string> {
  try {
    const payload: Record<string, unknown> = {
      title: clampString(params.title, BLUEPRINT_LIMITS.TITLE_MAX),
      category: params.category,
      description: clampString(params.description, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
      location: clampString(params.location, BLUEPRINT_LIMITS.LOCATION_MAX),
      lostDate: clampString(params.lostDate, BLUEPRINT_LIMITS.DATE_MAX),
      isValuable: Boolean(params.isValuable),
      status: 'open' as LostItemStatus,
      moderationStatus: 'approved' as ModerationStatus,
      reporterId: params.reporterId,
      reporterName: clampString(params.reporterName || 'Student', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.imageUrl) payload.imageUrl = clampString(params.imageUrl, BLUEPRINT_LIMITS.IMAGE_URL_MAX);
    if (params.imagePath) payload.imagePath = clampString(params.imagePath, BLUEPRINT_LIMITS.IMAGE_PATH_MAX);

    const docRef = await addDoc(collection(db, 'lostItems'), payload);

    if (params.isValuable && params.sensitiveDetails?.trim()) {
      await setDoc(doc(db, 'lostItems', docRef.id, 'private', 'verification'), {
        itemId: docRef.id,
        reporterId: params.reporterId,
        sensitiveDetails: clampString(params.sensitiveDetails, BLUEPRINT_LIMITS.SENSITIVE_DETAILS_MAX),
        updatedAt: serverTimestamp(),
      });
    }

    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'lostItems');
  }
}

export async function updateLostItem(
  itemId: string,
  reporterId: string,
  updates: {
    title: string;
    category: ItemCategory;
    description: string;
    location: string;
    lostDate: string;
    imageUrl?: string;
    imagePath?: string;
    isValuable: boolean;
    status: LostItemStatus;
    sensitiveDetails?: string;
  }
): Promise<void> {
  const itemRef = doc(db, 'lostItems', itemId);
  try {
    const existingSnap = await getDoc(itemRef);
    if (!existingSnap.exists()) {
      throw new Error('This lost item report no longer exists.');
    }
    const existingData = existingSnap.data() as Partial<LostItem>;
    if (existingData.status === 'closed') {
      throw new Error('This lost item report is closed and can no longer be edited.');
    }
    if (existingData.reporterId && existingData.reporterId !== reporterId) {
      throw new Error('You can only edit your own lost item reports.');
    }

    const cleanTitle = clampString(updates.title, BLUEPRINT_LIMITS.TITLE_MAX);
    const cleanDesc = clampString(updates.description, BLUEPRINT_LIMITS.DESCRIPTION_MAX);
    const cleanLoc = clampString(updates.location, BLUEPRINT_LIMITS.LOCATION_MAX);
    const cleanDate = clampString(updates.lostDate, BLUEPRINT_LIMITS.DATE_MAX);

    const payload: Record<string, unknown> = {
      title: cleanTitle,
      category: updates.category,
      description: cleanDesc,
      location: cleanLoc,
      lostDate: cleanDate,
      isValuable: Boolean(updates.isValuable),
      status: updates.status,
      updatedAt: serverTimestamp(),
    };
    if (updates.imageUrl !== undefined) {
      const cleanUrl = clampString(updates.imageUrl, BLUEPRINT_LIMITS.IMAGE_URL_MAX);
      if (cleanUrl) {
        payload.imageUrl = cleanUrl;
      } else if ('imageUrl' in existingData) {
        payload.imageUrl = deleteField();
      }
    }
    if (updates.imagePath !== undefined) {
      const cleanPath = clampString(updates.imagePath, BLUEPRINT_LIMITS.IMAGE_PATH_MAX);
      if (cleanPath) {
        payload.imagePath = cleanPath;
      } else if ('imagePath' in existingData) {
        payload.imagePath = deleteField();
      }
    }

    await updateDoc(itemRef, payload);

    if (updates.isValuable && updates.sensitiveDetails?.trim()) {
      await setDoc(doc(db, 'lostItems', itemId, 'private', 'verification'), {
        itemId,
        reporterId,
        sensitiveDetails: clampString(updates.sensitiveDetails, BLUEPRINT_LIMITS.SENSITIVE_DETAILS_MAX),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.startsWith('This lost item report') ||
        error.message.startsWith('You can only edit'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `lostItems/${itemId}`);
  }
}

export async function deleteLostItem(itemId: string, imagePath?: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'lostItems', itemId, 'private', 'verification')).catch(() => undefined);
    await deleteDoc(doc(db, 'lostItems', itemId));
    await deleteItemImage(imagePath);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `lostItems/${itemId}`);
  }
}

export async function createFoundItem(params: {
  title: string;
  category: ItemCategory;
  description: string;
  location: string;
  foundDate: string;
  dropoffLocation?: string;
  imageUrl?: string;
  imagePath?: string;
  isValuable: boolean;
  sensitiveDetails?: string;
  reporterId: string;
  reporterName: string;
}): Promise<string> {
  try {
    const payload: Record<string, unknown> = {
      title: clampString(params.title, BLUEPRINT_LIMITS.TITLE_MAX),
      category: params.category,
      description: clampString(params.description, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
      location: clampString(params.location, BLUEPRINT_LIMITS.LOCATION_MAX),
      foundDate: clampString(params.foundDate, BLUEPRINT_LIMITS.DATE_MAX),
      dropoffLocation: clampString(params.dropoffLocation || '', BLUEPRINT_LIMITS.LOCATION_MAX),
      isValuable: Boolean(params.isValuable),
      availabilityStatus: 'available' as FoundAvailabilityStatus,
      moderationStatus: 'approved' as ModerationStatus,
      reporterId: params.reporterId,
      reporterName: clampString(params.reporterName || 'Student', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (params.imageUrl) payload.imageUrl = clampString(params.imageUrl, BLUEPRINT_LIMITS.IMAGE_URL_MAX);
    if (params.imagePath) payload.imagePath = clampString(params.imagePath, BLUEPRINT_LIMITS.IMAGE_PATH_MAX);

    const docRef = await addDoc(collection(db, 'foundItems'), payload);

    if (params.isValuable && params.sensitiveDetails?.trim()) {
      await setDoc(doc(db, 'foundItems', docRef.id, 'private', 'verification'), {
        itemId: docRef.id,
        reporterId: params.reporterId,
        sensitiveDetails: clampString(params.sensitiveDetails, BLUEPRINT_LIMITS.SENSITIVE_DETAILS_MAX),
        updatedAt: serverTimestamp(),
      });
    }

    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'foundItems');
  }
}

export async function updateFoundItem(
  itemId: string,
  reporterId: string,
  updates: {
    title: string;
    category: ItemCategory;
    description: string;
    location: string;
    foundDate: string;
    dropoffLocation?: string;
    imageUrl?: string;
    imagePath?: string;
    isValuable: boolean;
    availabilityStatus: FoundAvailabilityStatus;
    sensitiveDetails?: string;
  }
): Promise<void> {
  const itemRef = doc(db, 'foundItems', itemId);
  try {
    const existingSnap = await getDoc(itemRef);
    if (!existingSnap.exists()) {
      throw new Error('This found item report no longer exists.');
    }
    const existingData = existingSnap.data() as Partial<FoundItem>;
    if (existingData.availabilityStatus === 'returned') {
      throw new Error('This found item report is already marked as returned and can no longer be edited.');
    }
    if (existingData.reporterId && existingData.reporterId !== reporterId) {
      throw new Error('You can only edit your own found item reports.');
    }

    const payload: Record<string, unknown> = {
      title: clampString(updates.title, BLUEPRINT_LIMITS.TITLE_MAX),
      category: updates.category,
      description: clampString(updates.description, BLUEPRINT_LIMITS.DESCRIPTION_MAX),
      location: clampString(updates.location, BLUEPRINT_LIMITS.LOCATION_MAX),
      foundDate: clampString(updates.foundDate, BLUEPRINT_LIMITS.DATE_MAX),
      dropoffLocation: clampString(updates.dropoffLocation || '', BLUEPRINT_LIMITS.LOCATION_MAX),
      isValuable: Boolean(updates.isValuable),
      availabilityStatus: updates.availabilityStatus,
      updatedAt: serverTimestamp(),
    };
    if (updates.imageUrl !== undefined) {
      const cleanUrl = clampString(updates.imageUrl, BLUEPRINT_LIMITS.IMAGE_URL_MAX);
      if (cleanUrl) {
        payload.imageUrl = cleanUrl;
      } else if ('imageUrl' in existingData) {
        payload.imageUrl = deleteField();
      }
    }
    if (updates.imagePath !== undefined) {
      const cleanPath = clampString(updates.imagePath, BLUEPRINT_LIMITS.IMAGE_PATH_MAX);
      if (cleanPath) {
        payload.imagePath = cleanPath;
      } else if ('imagePath' in existingData) {
        payload.imagePath = deleteField();
      }
    }

    await updateDoc(itemRef, payload);

    if (updates.isValuable && updates.sensitiveDetails?.trim()) {
      await setDoc(doc(db, 'foundItems', itemId, 'private', 'verification'), {
        itemId,
        reporterId,
        sensitiveDetails: clampString(updates.sensitiveDetails, BLUEPRINT_LIMITS.SENSITIVE_DETAILS_MAX),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.startsWith('This found item report') ||
        error.message.startsWith('You can only edit'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `foundItems/${itemId}`);
  }
}

export async function updateFoundAvailability(
  itemId: string,
  availabilityStatus: FoundAvailabilityStatus
): Promise<void> {
  const itemRef = doc(db, 'foundItems', itemId);
  try {
    const existingSnap = await getDoc(itemRef);
    if (!existingSnap.exists()) {
      throw new Error('This found item report no longer exists.');
    }
    const existingData = existingSnap.data() as Partial<FoundItem>;
    if (existingData.availabilityStatus === 'returned') {
      throw new Error('This found item is already marked as returned.');
    }
    await updateDoc(itemRef, {
      availabilityStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('This found item')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `foundItems/${itemId}`);
  }
}

export async function updateLostStatus(
  itemId: string,
  status: LostItemStatus
): Promise<void> {
  const itemRef = doc(db, 'lostItems', itemId);
  try {
    const existingSnap = await getDoc(itemRef);
    if (!existingSnap.exists()) {
      throw new Error('This lost item report no longer exists.');
    }
    const existingData = existingSnap.data() as Partial<LostItem>;
    if (existingData.status === 'closed') {
      throw new Error('This lost item report is already closed and locked.');
    }
    await updateDoc(itemRef, {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.startsWith('This lost item report')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `lostItems/${itemId}`);
  }
}

export async function deleteFoundItem(itemId: string, imagePath?: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'foundItems', itemId, 'private', 'verification')).catch(() => undefined);
    await deleteDoc(doc(db, 'foundItems', itemId));
    await deleteItemImage(imagePath);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `foundItems/${itemId}`);
  }
}

export async function getVerificationSecret(
  itemType: 'lost' | 'found',
  itemId: string
): Promise<ItemVerificationSecret | null> {
  const col = itemType === 'lost' ? 'lostItems' : 'foundItems';
  try {
    const snap = await getDoc(doc(db, col, itemId, 'private', 'verification'));
    return snap.exists() ? (snap.data() as ItemVerificationSecret) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${col}/${itemId}/private/verification`);
  }
}

// ── Notifications ─────────────────────────────────────────────────────────────
export async function createNotification(params: {
  recipientId: string;
  senderId: string;
  senderName: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedItemId?: string;
  relatedItemType?: 'found' | 'lost' | 'claim' | 'system';
}): Promise<void> {
  if (params.recipientId === params.senderId) return;
  try {
    const payload: Record<string, unknown> = {
      recipientId: params.recipientId,
      senderId: params.senderId,
      senderName: clampString(params.senderName || 'Student', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
      type: params.type,
      title: clampString(params.title, BLUEPRINT_LIMITS.NOTIFICATION_TITLE_MAX),
      message: clampString(params.message, BLUEPRINT_LIMITS.NOTIFICATION_MSG_MAX),
      isRead: false,
      createdAt: serverTimestamp(),
    };
    if (params.relatedItemId) payload.relatedItemId = params.relatedItemId;
    if (params.relatedItemType) payload.relatedItemType = params.relatedItemType;
    await addDoc(collection(db, 'notifications'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'notifications');
  }
}

export function subscribeToNotifications(
  uid: string,
  callback: (items: AppNotification[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'notifications'),
    where('recipientId', '==', uid),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = sortByCreatedDesc(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }))
      );
      callback(list);
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        console.warn('Notifications listener error:', error);
      }
    }
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}

// ── Claims Management ─────────────────────────────────────────────────────────
export async function fetchMyClaimForItem(
  uid: string,
  itemId: string
): Promise<Claim | null> {
  const q = query(collection(db, 'claims'), where('claimantId', '==', uid), limit(100));
  const snap = await getDocs(q);
  const matches = sortByCreatedDesc(
    snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Claim, 'id'>) }))
      .filter((c) => c.itemId === itemId)
  );
  return matches[0] || null;
}

export async function submitClaim(params: {
  itemId: string;
  itemType: 'found' | 'lost';
  itemTitle: string;
  ownerReporterId: string;
  claimantId: string;
  claimantName: string;
  claimantEmail?: string;
  proofDescription: string;
  identifyingMarks?: string;
}): Promise<string> {
  if (!params.claimantId) {
    throw new Error('You must be signed in to submit a claim.');
  }
  if (params.claimantId === params.ownerReporterId) {
    throw new Error('You cannot submit a claim on your own reported item.');
  }

  try {
    const existingClaim = await fetchMyClaimForItem(params.claimantId, params.itemId);
    if (existingClaim && existingClaim.status !== 'rejected') {
      throw new Error(
        `You have already submitted a claim for this item (current status: ${existingClaim.status}).`
      );
    }
  } catch (err) {
    if (err instanceof Error && err.message.startsWith('You have already submitted')) {
      throw err;
    }
    // Non-fatal check failure; let the write proceed and report real errors if any.
    console.warn('Could not verify existing claim before submit:', err);
  }

  const cleanEmail = params.claimantEmail?.trim()
    ? clampString(params.claimantEmail.toLowerCase(), BLUEPRINT_LIMITS.EMAIL_MAX)
    : '';
  const cleanMarks = clampString(params.identifyingMarks || '', BLUEPRINT_LIMITS.CLAIM_MARKS_MAX);

  const basePayload: Record<string, unknown> = {
    itemId: params.itemId,
    itemType: params.itemType,
    itemTitle: clampString(params.itemTitle, BLUEPRINT_LIMITS.TITLE_MAX),
    ownerReporterId: params.ownerReporterId,
    claimantId: params.claimantId,
    claimantName: clampString(params.claimantName || 'Student', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
    proofDescription: clampString(params.proofDescription, BLUEPRINT_LIMITS.CLAIM_PROOF_MAX),
    identifyingMarks: cleanMarks,
    status: 'pending' as ClaimStatus,
    resolutionNotes: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  let claimId: string;
  try {
    const payload = cleanEmail ? { ...basePayload, claimantEmail: cleanEmail } : basePayload;
    const refDoc = await addDoc(collection(db, 'claims'), payload);
    claimId = refDoc.id;
  } catch (error) {
    const code = (error as { code?: string })?.code || '';
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    const isPermDenied = code === 'permission-denied' || msg.includes('missing or insufficient');

    // Compatibility fallback if the deployed Firestore rules have not been updated
    // to allow the optional top-level `claimantEmail` field yet.
    if (isPermDenied && cleanEmail) {
      try {
        const mergedMarks = cleanMarks
          ? clampString(`${cleanMarks} | College Email: ${cleanEmail}`, BLUEPRINT_LIMITS.CLAIM_MARKS_MAX)
          : clampString(`College Email: ${cleanEmail}`, BLUEPRINT_LIMITS.CLAIM_MARKS_MAX);
        const refDoc = await addDoc(collection(db, 'claims'), {
          ...basePayload,
          identifyingMarks: mergedMarks,
        });
        claimId = refDoc.id;
      } catch (retryError) {
        handleFirestoreError(retryError, OperationType.CREATE, 'claims');
      }
    } else {
      handleFirestoreError(error, OperationType.CREATE, 'claims');
    }
  }

  // Keep notifications non-blocking so a notification failure never hides a saved claim.
  try {
    await createNotification({
      recipientId: params.ownerReporterId,
      senderId: params.claimantId,
      senderName: params.claimantName,
      type: 'claim_submitted',
      title: `New claim on "${clampString(params.itemTitle, 60)}"`,
      message: `${clampString(params.claimantName || 'A student', 40)} submitted verification details for this item.`,
      relatedItemId: params.itemId,
      relatedItemType: params.itemType,
    });
  } catch (notifyErr) {
    console.warn('Claim saved, but notification could not be sent:', notifyErr);
  }

  return claimId;
}

export async function respondToClaim(params: {
  claim: Claim;
  decision: 'approved' | 'rejected';
  resolutionNotes: string;
  responderId: string;
  responderName: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'claims', params.claim.id), {
      status: params.decision,
      resolutionNotes: clampString(params.resolutionNotes, BLUEPRINT_LIMITS.RESOLUTION_NOTES_MAX),
      updatedAt: serverTimestamp(),
    });

    if (params.decision === 'approved') {
      if (params.claim.itemType === 'found') {
        await updateDoc(doc(db, 'foundItems', params.claim.itemId), {
          availabilityStatus: 'returned',
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      } else {
        await updateDoc(doc(db, 'lostItems', params.claim.itemId), {
          status: 'matched',
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
    }

    try {
      await createNotification({
        recipientId: params.claim.claimantId,
        senderId: params.responderId,
        senderName: params.responderName,
        type: params.decision === 'approved' ? 'claim_approved' : 'claim_rejected',
        title: `Claim ${params.decision} for "${clampString(params.claim.itemTitle, 50)}"`,
        message:
          params.resolutionNotes.trim() ||
          `Your claim was marked ${params.decision} by the item reporter.`,
        relatedItemId: params.claim.itemId,
        relatedItemType: params.claim.itemType,
      });
    } catch (notifyErr) {
      console.warn('Claim updated, but notification could not be sent:', notifyErr);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `claims/${params.claim.id}`);
  }
}

export async function disputeClaim(params: {
  claim: Claim;
  reason: string;
  claimantId: string;
  claimantName: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'claims', params.claim.id), {
      status: 'disputed',
      resolutionNotes: clampString(params.reason, BLUEPRINT_LIMITS.RESOLUTION_NOTES_MAX),
      updatedAt: serverTimestamp(),
    });

    await createNotification({
      recipientId: params.claim.ownerReporterId,
      senderId: params.claimantId,
      senderName: params.claimantName,
      type: 'claim_disputed',
      title: `Claim disputed on "${clampString(params.claim.itemTitle, 50)}"`,
      message: `The claimant requested an administrator review: ${clampString(params.reason, 200)}`,
      relatedItemId: params.claim.itemId,
      relatedItemType: params.claim.itemType,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `claims/${params.claim.id}`);
  }
}

export async function fetchMySubmittedClaims(uid: string): Promise<Claim[]> {
  try {
    const q = query(collection(db, 'claims'), where('claimantId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return sortByCreatedDesc(
      snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Claim, 'id'>) }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'claims');
  }
}

export async function fetchClaimsForMyItems(uid: string): Promise<Claim[]> {
  try {
    const q = query(collection(db, 'claims'), where('ownerReporterId', '==', uid), limit(100));
    const snap = await getDocs(q);
    return sortByCreatedDesc(
      snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Claim, 'id'>) }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'claims');
  }
}

// ── Item-Scoped Inquiry Communication ─────────────────────────────────────────
export async function startOrGetInquiryThread(params: {
  itemId: string;
  itemType: 'found' | 'lost';
  itemTitle: string;
  reporterId: string;
  reporterName: string;
  inquirerId: string;
  inquirerName: string;
}): Promise<InquiryThread> {
  const threadId = `${params.itemId}_${params.inquirerId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const threadRef = doc(db, 'inquiries', threadId);
  try {
    const snap = await getDoc(threadRef);
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<InquiryThread, 'id'>) };
    }
    const payload = {
      itemId: params.itemId,
      itemType: params.itemType,
      itemTitle: clampString(params.itemTitle, BLUEPRINT_LIMITS.TITLE_MAX),
      reporterId: params.reporterId,
      reporterName: clampString(params.reporterName || 'Reporter', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
      inquirerId: params.inquirerId,
      inquirerName: clampString(params.inquirerName || 'Student', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
      lastMessage: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(threadRef, payload);
    const createdSnap = await getDoc(threadRef);
    return { id: createdSnap.id, ...(createdSnap.data() as Omit<InquiryThread, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `inquiries/${threadId}`);
  }
}

export async function sendInquiryMessage(params: {
  thread: InquiryThread;
  senderId: string;
  senderName: string;
  body: string;
}): Promise<void> {
  const cleanBody = clampString(params.body, BLUEPRINT_LIMITS.MESSAGE_MAX);
  if (!cleanBody) return;

  try {
    await addDoc(collection(db, 'inquiries', params.thread.id, 'messages'), {
      threadId: params.thread.id,
      senderId: params.senderId,
      senderName: clampString(params.senderName || 'Student', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
      body: cleanBody,
      createdAt: serverTimestamp(),
    });

    await updateDoc(doc(db, 'inquiries', params.thread.id), {
      lastMessage: clampString(cleanBody, BLUEPRINT_LIMITS.LAST_MESSAGE_MAX),
      updatedAt: serverTimestamp(),
    });

    const recipientId =
      params.senderId === params.thread.reporterId
        ? params.thread.inquirerId
        : params.thread.reporterId;

    await createNotification({
      recipientId,
      senderId: params.senderId,
      senderName: params.senderName,
      type: 'new_message',
      title: `Message about "${clampString(params.thread.itemTitle, 50)}"`,
      message: clampString(cleanBody, 200),
      relatedItemId: params.thread.itemId,
      relatedItemType: params.thread.itemType,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `inquiries/${params.thread.id}/messages`);
  }
}

export async function fetchMyInquiries(uid: string): Promise<InquiryThread[]> {
  try {
    const [asInquirer, asReporter] = await Promise.all([
      getDocs(query(collection(db, 'inquiries'), where('inquirerId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'inquiries'), where('reporterId', '==', uid), limit(50))),
    ]);
    const map = new Map<string, InquiryThread>();
    for (const d of [...asInquirer.docs, ...asReporter.docs]) {
      map.set(d.id, { id: d.id, ...(d.data() as Omit<InquiryThread, 'id'>) });
    }
    return [...map.values()].sort((a, b) => toMillis(b.updatedAt) - toMillis(a.updatedAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'inquiries');
  }
}

export function subscribeToThreadMessages(
  threadId: string,
  callback: (messages: InquiryMessage[]) => void,
  onError?: (error: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'inquiries', threadId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      callback(
        snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<InquiryMessage, 'id'>) }))
      );
    },
    (error) => {
      if (onError) {
        onError(error);
      } else {
        console.warn(`Thread messages listener error (inquiries/${threadId}/messages):`, error);
      }
    }
  );
}

// ── Abuse / Fraud Reports ─────────────────────────────────────────────────────
export async function submitAbuseReport(params: {
  targetItemId: string;
  targetItemType: 'found' | 'lost';
  targetItemTitle: string;
  reporterId: string;
  reporterName: string;
  reason: AbuseReason;
  details: string;
}): Promise<string> {
  try {
    const docRef = await addDoc(collection(db, 'reports'), {
      targetItemId: params.targetItemId,
      targetItemType: params.targetItemType,
      targetItemTitle: clampString(params.targetItemTitle, BLUEPRINT_LIMITS.TITLE_MAX),
      reporterId: params.reporterId,
      reporterName: clampString(params.reporterName || 'Student', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
      reason: params.reason,
      details: clampString(params.details, BLUEPRINT_LIMITS.REPORT_DETAILS_MAX),
      status: 'open' as AbuseReportStatus,
      adminNotes: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'reports');
  }
}

// ── Admin Operations ──────────────────────────────────────────────────────────
export async function writeModerationLog(params: {
  adminId: string;
  adminName: string;
  action: string;
  targetType: 'lostItem' | 'foundItem' | 'claim' | 'user' | 'report';
  targetId: string;
  summary: string;
}): Promise<void> {
  try {
    await addDoc(collection(db, 'moderationLogs'), {
      adminId: params.adminId,
      adminName: clampString(params.adminName || 'Admin', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
      action: clampString(params.action, 80),
      targetType: params.targetType,
      targetId: params.targetId,
      summary: clampString(params.summary, 400),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'moderationLogs');
  }
}

export async function fetchAllAdminData(): Promise<{
  lostItems: LostItem[];
  foundItems: FoundItem[];
  claims: Claim[];
  users: UserProfile[];
  reports: AbuseReport[];
  logs: ModerationLog[];
  admins: AdminRoleRecord[];
}> {
  try {
    const [lostSnap, foundSnap, claimsSnap, usersSnap, reportsSnap, logsSnap, adminsSnap] =
      await Promise.all([
        getDocs(query(collection(db, 'lostItems'), limit(150))),
        getDocs(query(collection(db, 'foundItems'), limit(150))),
        getDocs(query(collection(db, 'claims'), limit(150))),
        getDocs(query(collection(db, 'users'), limit(150))),
        getDocs(query(collection(db, 'reports'), limit(100))),
        getDocs(query(collection(db, 'moderationLogs'), limit(100))),
        getDocs(query(collection(db, 'admins'), limit(50))),
      ]);

    return {
      lostItems: sortByCreatedDesc(
        lostSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LostItem, 'id'>) }))
      ),
      foundItems: sortByCreatedDesc(
        foundSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FoundItem, 'id'>) }))
      ),
      claims: sortByCreatedDesc(
        claimsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Claim, 'id'>) }))
      ),
      users: sortByCreatedDesc(
        usersSnap.docs.map((d) => d.data() as UserProfile)
      ),
      reports: sortByCreatedDesc(
        reportsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AbuseReport, 'id'>) }))
      ),
      logs: sortByCreatedDesc(
        logsSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ModerationLog, 'id'>) }))
      ),
      admins: adminsSnap.docs.map((d) => d.data() as AdminRoleRecord),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_console');
  }
}

export async function adminModerateItem(params: {
  itemType: 'lost' | 'found';
  itemId: string;
  itemTitle: string;
  reporterId: string;
  moderationStatus: ModerationStatus;
  adminId: string;
  adminName: string;
}): Promise<void> {
  const col = params.itemType === 'lost' ? 'lostItems' : 'foundItems';
  try {
    await updateDoc(doc(db, col, params.itemId), {
      moderationStatus: params.moderationStatus,
      updatedAt: serverTimestamp(),
    });
    await writeModerationLog({
      adminId: params.adminId,
      adminName: params.adminName,
      action: `item_${params.moderationStatus}`,
      targetType: params.itemType === 'lost' ? 'lostItem' : 'foundItem',
      targetId: params.itemId,
      summary: `Set ${params.itemType} item "${clampString(params.itemTitle, 60)}" to ${params.moderationStatus}.`,
    });
    await createNotification({
      recipientId: params.reporterId,
      senderId: params.adminId,
      senderName: params.adminName,
      type: 'moderation_action',
      title: `Listing moderation update`,
      message: `Your ${params.itemType} listing "${clampString(params.itemTitle, 60)}" was marked ${params.moderationStatus}.`,
      relatedItemId: params.itemId,
      relatedItemType: params.itemType,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `${col}/${params.itemId}`);
  }
}

export async function adminResolveClaim(params: {
  claim: Claim;
  status: ClaimStatus;
  resolutionNotes: string;
  adminId: string;
  adminName: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'claims', params.claim.id), {
      status: params.status,
      resolutionNotes: clampString(params.resolutionNotes, BLUEPRINT_LIMITS.RESOLUTION_NOTES_MAX),
      updatedAt: serverTimestamp(),
    });
    await writeModerationLog({
      adminId: params.adminId,
      adminName: params.adminName,
      action: `claim_${params.status}`,
      targetType: 'claim',
      targetId: params.claim.id,
      summary: `Resolved claim on "${clampString(params.claim.itemTitle, 60)}" as ${params.status}.`,
    });
    await createNotification({
      recipientId: params.claim.claimantId,
      senderId: params.adminId,
      senderName: params.adminName,
      type: 'moderation_action',
      title: `Admin resolved claim on "${clampString(params.claim.itemTitle, 50)}"`,
      message: `Status updated to ${params.status}. ${clampString(params.resolutionNotes, 200)}`,
      relatedItemId: params.claim.itemId,
      relatedItemType: params.claim.itemType,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `claims/${params.claim.id}`);
  }
}

export async function adminUpdateUserStatus(params: {
  targetUser: UserProfile;
  status: UserStatus;
  adminId: string;
  adminName: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', params.targetUser.uid), {
      status: params.status,
      updatedAt: serverTimestamp(),
    });
    await writeModerationLog({
      adminId: params.adminId,
      adminName: params.adminName,
      action: `user_${params.status}`,
      targetType: 'user',
      targetId: params.targetUser.uid,
      summary: `Changed account status for ${params.targetUser.displayName} to ${params.status}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.targetUser.uid}`);
  }
}

export async function adminToggleAdminRole(params: {
  targetUser: UserProfile;
  makeAdmin: boolean;
  adminId: string;
  adminName: string;
}): Promise<void> {
  try {
    if (params.makeAdmin) {
      let email = `${params.targetUser.uid}@campus.edu`;
      try {
        const privSnap = await getDoc(doc(db, 'users', params.targetUser.uid, 'private', 'contact'));
        if (privSnap.exists()) {
          email = (privSnap.data() as UserPrivateInfo).email || email;
        }
      } catch {
        // Fallback email label
      }
      await setDoc(doc(db, 'admins', params.targetUser.uid), {
        uid: params.targetUser.uid,
        email: clampString(email, BLUEPRINT_LIMITS.EMAIL_MAX),
        grantedBy: params.adminId,
        createdAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', params.targetUser.uid), {
        role: 'admin',
        updatedAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(doc(db, 'admins', params.targetUser.uid));
      await updateDoc(doc(db, 'users', params.targetUser.uid), {
        role: 'student',
        updatedAt: serverTimestamp(),
      });
    }

    await writeModerationLog({
      adminId: params.adminId,
      adminName: params.adminName,
      action: params.makeAdmin ? 'grant_admin' : 'revoke_admin',
      targetType: 'user',
      targetId: params.targetUser.uid,
      summary: `${params.makeAdmin ? 'Granted' : 'Revoked'} admin privileges for ${params.targetUser.displayName}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `admins/${params.targetUser.uid}`);
  }
}

export async function adminHandleAbuseReport(params: {
  report: AbuseReport;
  status: AbuseReportStatus;
  adminNotes: string;
  removeTargetItem: boolean;
  adminId: string;
  adminName: string;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', params.report.id), {
      status: params.status,
      adminNotes: clampString(params.adminNotes, 500),
      updatedAt: serverTimestamp(),
    });

    if (params.removeTargetItem) {
      const col = params.report.targetItemType === 'lost' ? 'lostItems' : 'foundItems';
      await updateDoc(doc(db, col, params.report.targetItemId), {
        moderationStatus: 'removed',
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    }

    await writeModerationLog({
      adminId: params.adminId,
      adminName: params.adminName,
      action: `report_${params.status}`,
      targetType: 'report',
      targetId: params.report.id,
      summary: `Marked abuse report on "${clampString(params.report.targetItemTitle, 50)}" as ${params.status}${params.removeTargetItem ? ' and removed item' : ''}.`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${params.report.id}`);
  }
}
