import type { Timestamp } from 'firebase/firestore';

export const ITEM_CATEGORIES = [
  'Electronics',
  'ID & Cards',
  'Keys',
  'Bags & Apparel',
  'Books & Notes',
  'Accessories',
  'Other',
] as const;

export type ItemCategory = (typeof ITEM_CATEGORIES)[number];

export const CAMPUS_LOCATIONS = [
  'Main Library',
  'Student Union',
  'Science & Engineering Hall',
  'Athletics & Recreation Center',
  'Dining Commons',
  'North Residence Quad',
  'South Lecture Hall',
  'Campus Transit Hub',
  'Other Campus Location',
] as const;

export const BLUEPRINT_LIMITS = {
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  DISPLAY_NAME_MIN: 1,
  DISPLAY_NAME_MAX: 80,
  DEPARTMENT_MAX: 80,
  EMAIL_MAX: 160,
  STUDENT_ID_MAX: 32,
  PHONE_MAX: 32,
  TITLE_MIN: 3,
  TITLE_MAX: 120,
  DESCRIPTION_MIN: 10,
  DESCRIPTION_MAX: 1200,
  LOCATION_MIN: 2,
  LOCATION_MAX: 120,
  DATE_MIN: 8,
  DATE_MAX: 32,
  IMAGE_URL_MAX: 1000,
  IMAGE_PATH_MAX: 300,
  SENSITIVE_DETAILS_MAX: 600,
  CLAIM_PROOF_MIN: 10,
  CLAIM_PROOF_MAX: 1000,
  CLAIM_MARKS_MAX: 500,
  RESOLUTION_NOTES_MAX: 500,
  MESSAGE_MAX: 1000,
  LAST_MESSAGE_MAX: 400,
  REPORT_DETAILS_MIN: 5,
  REPORT_DETAILS_MAX: 800,
  NOTIFICATION_TITLE_MAX: 120,
  NOTIFICATION_MSG_MAX: 400,
  MAX_IMAGE_BYTES: 5 * 1024 * 1024,
  ALLOWED_IMAGE_TYPES: ['image/jpeg', 'image/png', 'image/webp'] as const,
} as const;

export type UserRole = 'student' | 'admin';
export type UserStatus = 'active' | 'suspended';

export interface UserProfile {
  uid: string;
  displayName: string;
  department?: string;
  role: UserRole;
  status: UserStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserPrivateInfo {
  uid: string;
  email: string;
  studentId?: string;
  phone?: string;
  preferredContact: 'in_app' | 'email';
  updatedAt: Timestamp | null;
}

export type LostItemStatus = 'open' | 'matched' | 'found_by_owner' | 'closed';
export type FoundAvailabilityStatus = 'available' | 'claim_pending' | 'returned';
export type ModerationStatus = 'approved' | 'flagged' | 'removed';

export interface LostItem {
  id: string;
  title: string;
  category: ItemCategory;
  description: string;
  location: string;
  lostDate: string;
  imageUrl?: string;
  imagePath?: string;
  isValuable: boolean;
  status: LostItemStatus;
  moderationStatus: ModerationStatus;
  reporterId: string;
  reporterName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FoundItem {
  id: string;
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
  moderationStatus: ModerationStatus;
  reporterId: string;
  reporterName: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export type UnifiedItem =
  | (LostItem & { reportType: 'lost' })
  | (FoundItem & { reportType: 'found' });

export interface ItemVerificationSecret {
  itemId: string;
  reporterId: string;
  sensitiveDetails: string;
  updatedAt: Timestamp | null;
}

export type ClaimStatus = 'pending' | 'approved' | 'rejected' | 'disputed' | 'resolved';

export interface Claim {
  id: string;
  itemId: string;
  itemType: 'found' | 'lost';
  itemTitle: string;
  ownerReporterId: string;
  claimantId: string;
  claimantName: string;
  claimantEmail?: string;
  proofDescription: string;
  identifyingMarks?: string;
  status: ClaimStatus;
  resolutionNotes?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface InquiryThread {
  id: string;
  itemId: string;
  itemType: 'found' | 'lost';
  itemTitle: string;
  reporterId: string;
  reporterName: string;
  inquirerId: string;
  inquirerName: string;
  lastMessage?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface InquiryMessage {
  id: string;
  threadId: string;
  senderId: string;
  senderName: string;
  body: string;
  createdAt: Timestamp | null;
}

export type NotificationType =
  | 'claim_submitted'
  | 'claim_approved'
  | 'claim_rejected'
  | 'claim_disputed'
  | 'new_message'
  | 'moderation_action';

export interface AppNotification {
  id: string;
  recipientId: string;
  senderId: string;
  senderName: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedItemId?: string;
  relatedItemType?: 'found' | 'lost' | 'claim' | 'system';
  isRead: boolean;
  createdAt: Timestamp | null;
}

export type AbuseReason =
  | 'spam'
  | 'fraudulent_claim'
  | 'inappropriate_content'
  | 'duplicate'
  | 'other';

export type AbuseReportStatus = 'open' | 'reviewed' | 'dismissed' | 'action_taken';

export interface AbuseReport {
  id: string;
  targetItemId: string;
  targetItemType: 'found' | 'lost';
  targetItemTitle: string;
  reporterId: string;
  reporterName: string;
  reason: AbuseReason;
  details: string;
  status: AbuseReportStatus;
  adminNotes?: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ModerationLog {
  id: string;
  adminId: string;
  adminName: string;
  action: string;
  targetType: 'lostItem' | 'foundItem' | 'claim' | 'user' | 'report';
  targetId: string;
  summary: string;
  createdAt: Timestamp | null;
}

export interface AdminRoleRecord {
  uid: string;
  email: string;
  grantedBy: string;
  createdAt: Timestamp | null;
}
