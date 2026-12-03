export type AppView =
  | 'feed'
  | 'explore'
  | 'hoelo'
  | 'messages'
  | 'hocoin'
  | 'support'
  | 'challenges'
  | 'notifications'
  | 'profile'
  | 'download'
  | 'admin';

export interface UserPrivate {
  uid: string;
  email: string;
  role: 'user' | 'admin';
  rulesAccepted: boolean;
  rulesAcceptedAt: unknown;
  rulesVersion: string;
  isBanned: boolean;
  banReason?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface PublicProfile {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  coverUrl?: string;
  bio?: string;
  isPrivate: boolean;
  points: number;
  rankName: string;
  followersCount: number;
  followingCount: number;
  likesCount: number;
  isBanned: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VideoItem {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar?: string;
  title: string;
  description?: string;
  category: string;
  tags?: string[];
  videoUrl: string;
  posterUrl?: string;
  scenePreset?: string;
  captionLines?: string[];
  durationSec?: number;
  isFeatured: boolean;
  isPrivateAuthor: boolean;
  status: 'active' | 'hidden' | 'removed';
  likesCount: number;
  commentsCount: number;
  favoritesCount: number;
  sharesCount: number;
  viewsCount: number;
  challengeId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  isDemoOnly?: boolean;
}

export interface VideoComment {
  id: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar?: string;
  authorRank?: string;
  text: string;
  isHidden: boolean;
  createdAt?: unknown;
}

export interface CategoryItem {
  id: string;
  name: string;
  slug: string;
  description?: string;
  order: number;
  isActive: boolean;
  createdAt?: unknown;
}

export interface RankItem {
  id: string;
  name: string;
  minPoints: number;
  badgeIcon?: string;
  colorHex?: string;
  order: number;
}

export interface ChallengeItem {
  id: string;
  title: string;
  description: string;
  hashtag: string;
  rewardPoints: number;
  isActive: boolean;
  participantsCount: number;
  createdAt?: unknown;
}

export interface ReportItem {
  id: string;
  targetType: 'video' | 'comment' | 'user' | 'live_stream' | 'live_comment';
  targetId: string;
  videoId?: string;
  streamId?: string;
  reporterId: string;
  reporterUsername: string;
  reason: string;
  status: 'open' | 'resolved' | 'dismissed';
  adminNote?: string;
  createdAt?: unknown;
  resolvedAt?: unknown;
}

export type HoKozlemenyType =
  | 'unnepi_uzenet'
  | 'uj_funkcio'
  | 'karbantartas'
  | 'esemeny'
  | 'fontos_tajekoztatas';

export type HoKozlemenyStatus = 'draft' | 'scheduled' | 'published';

export interface HoKozlemeny {
  id: string;
  type: HoKozlemenyType;
  title: string;
  body: string;
  imageUrl?: string;
  status: HoKozlemenyStatus;
  scheduledAt?: unknown;
  publishedAt?: unknown;
  notificationId?: string;
  authorUid: string;
  authorEmail: string;
  authorName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type SupportCategory =
  | 'altalanos'
  | 'fiok'
  | 'video'
  | 'hocoin'
  | 'hiba'
  | 'egyeb';

export interface SupportTicket {
  id: string;
  userId: string;
  username: string;
  userDisplayName: string;
  userEmail?: string;
  userAvatar?: string;
  category: SupportCategory;
  subject: string;
  status: 'open' | 'closed';
  lastMessageText: string;
  lastMessageSenderRole: 'user' | 'owner';
  lastMessageAt?: unknown;
  unreadForOwner: number;
  unreadForUser: number;
  messagesCount: number;
  closedAt?: unknown;
  closedByEmail?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SupportMessage {
  id: string;
  ticketId: string;
  senderId: string;
  senderRole: 'user' | 'owner';
  senderName: string;
  senderAvatar?: string;
  text: string;
  createdAt?: unknown;
}

export interface OwnerDirectThread {
  id: string;
  userId: string;
  username: string;
  userDisplayName: string;
  userAvatar?: string;
  userEmail?: string;
  lastMessageText: string;
  lastMessageSenderRole: 'user' | 'owner';
  lastMessageAt?: unknown;
  unreadForOwner: number;
  unreadForUser: number;
  messagesCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface OwnerDirectMessage {
  id: string;
  threadId: string;
  senderId: string;
  senderRole: 'user' | 'owner';
  senderName: string;
  senderAvatar?: string;
  text: string;
  isReadByOwner: boolean;
  isReadByUser: boolean;
  createdAt?: unknown;
}

export interface NotificationItem {
  id: string;
  recipientId: string;
  senderId: string;
  senderName: string;
  type:
    | 'like'
    | 'comment'
    | 'follow'
    | 'system'
    | 'rank'
    | 'challenge'
    | 'message'
    | 'group_invite'
    | 'hocoin'
    | 'hokozlemeny'
    | 'support'
    | 'owner_dm'
    | 'hoelo';
  title?: string;
  message: string;
  announcementId?: string;
  announcementType?: HoKozlemenyType;
  imageUrl?: string;
  supportTicketId?: string;
  directThreadId?: string;
  targetVideoId?: string;
  streamId?: string;
  isRead: boolean;
  createdAt?: unknown;
}

export interface SiteRules {
  id: string;
  title: string;
  content: string;
  version: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface UserPresence {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  isOnline: boolean;
  lastSeenAt?: unknown;
}

export interface GroupChat {
  id: string;
  name: string;
  description?: string;
  avatarUrl?: string;
  creatorId: string;
  lastMessageText?: string;
  lastMessageSender?: string;
  lastMessageAt?: unknown;
  membersCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GroupMember {
  uid: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  role: 'admin' | 'member';
  status: 'active' | 'invited';
  lastReadAt?: unknown;
  lastReadMessageId?: string;
  joinedAt?: unknown;
}

export interface GroupMembership {
  id: string;
  groupId: string;
  userId: string;
  role: 'admin' | 'member';
  status: 'active' | 'invited';
  groupName: string;
  groupAvatar?: string;
  groupDescription?: string;
  lastMessageText?: string;
  lastMessageSender?: string;
  lastMessageAt?: unknown;
  unreadCount: number;
  lastReadAt?: unknown;
  invitedBy?: string;
  invitedByName?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GroupMessage {
  id: string;
  senderId: string;
  senderUsername: string;
  senderDisplayName: string;
  senderAvatar?: string;
  text: string;
  mediaUrl?: string;
  mediaType: 'none' | 'image' | 'video';
  replyToId?: string;
  replyToSender?: string;
  replyToText?: string;
  isDeleted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface MessageReaction {
  id: string;
  messageId: string;
  userId: string;
  username: string;
  emoji: string;
  createdAt?: unknown;
}

export interface HoCoinSetting {
  isEnabled: boolean;
  disabledMessage?: string;
  updatedByEmail?: string;
  updatedAt?: unknown;
}

export interface HoCoinPackage {
  id: string;
  name: string;
  description?: string;
  coinsAmount: number;
  bonusCoins: number;
  priceHuf: number;
  badgeText?: string;
  isActive: boolean;
  order: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HoCoinWallet {
  userId: string;
  username?: string;
  displayName?: string;
  balance: number;
  totalPurchased: number;
  totalGifted: number;
  totalSpent: number;
  lastTxId?: string;
  lastPackageId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HoCoinTransaction {
  id: string;
  userId: string;
  userDisplayName?: string;
  type: 'purchase' | 'admin_add' | 'admin_deduct' | 'gift' | 'refund' | 'live_gift_sent' | 'live_gift_received';
  coinsDelta: number;
  amountHuf: number;
  packageId?: string;
  packageName?: string;
  streamId?: string;
  giftId?: string;
  status: 'completed' | 'refunded';
  note?: string;
  actorUid: string;
  actorEmail?: string;
  refundedByTxId?: string;
  createdAt?: unknown;
}

export interface HoCoinAuditLog {
  id: string;
  actorUid: string;
  actorEmail: string;
  action:
    | 'package_create'
    | 'package_update'
    | 'package_delete'
    | 'coins_add'
    | 'coins_deduct'
    | 'gift_send'
    | 'refund'
    | 'system_toggle'
    | 'seed';
  targetUid?: string;
  targetName?: string;
  coinsDelta: number;
  details: string;
  createdAt?: unknown;
}

export type WebsiteSystemStatusCode = 'operational' | 'maintenance' | 'partial_outage';
export type IncidentSeverity = 'info' | 'warning' | 'critical';

export interface SystemControlState {
  statusCode: WebsiteSystemStatusCode;
  statusLabel: string;
  statusDescription?: string;
  maintenanceEnabled: boolean;
  maintenanceTitle: string;
  maintenanceMessage: string;
  countdownEnabled: boolean;
  countdownTitle: string;
  countdownTargetIso: string;
  videoUploadPaused: boolean;
  messagingPaused: boolean;
  commentsPaused: boolean;
  pauseNotice: string;
  incidentActive: boolean;
  incidentSeverity: IncidentSeverity;
  incidentTitle: string;
  incidentMessage: string;
  updatedByEmail?: string;
  updatedAt?: unknown;
}

export interface HoEloSetting {
  isLiveEnabled: boolean;
  requireAdminApprovalToStream: boolean;
  disabledMessage?: string;
  updatedByEmail?: string;
  updatedAt?: unknown;
}

export interface LiveStreamPermission {
  userId: string;
  username: string;
  displayName: string;
  canGoLive: boolean;
  ageConfirmed18Plus: boolean;
  isMinorRestricted: boolean;
  minorSafetyAckAt?: unknown;
  revokedReason?: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface LiveStreamItem {
  id: string;
  hostId: string;
  hostUsername: string;
  hostDisplayName: string;
  hostAvatar?: string;
  title: string;
  category: string;
  coverUrl: string;
  status: 'live' | 'ended' | 'stopped_by_admin';
  familySafe: boolean;
  isFeatured: boolean;
  viewersCount: number;
  peakViewersCount: number;
  likesCount: number;
  commentsCount: number;
  giftsCount: number;
  giftsCoinTotal: number;
  sharesCount: number;
  reportsCount: number;
  moderatorIds: string[];
  stopReason?: string;
  startedAt?: unknown;
  endedAt?: unknown;
  updatedAt?: unknown;
}

export interface LiveComment {
  id: string;
  streamId: string;
  authorId: string;
  authorUsername: string;
  authorDisplayName: string;
  authorAvatar?: string;
  isHost: boolean;
  isModerator: boolean;
  text: string;
  isHidden: boolean;
  isPinned: boolean;
  createdAt?: unknown;
}

export interface LiveGiftCatalogItem {
  key: string;
  name: string;
  emoji: string;
  coinCost: number;
  description: string;
}

export interface LiveGiftRecord {
  id: string;
  streamId: string;
  senderId: string;
  senderUsername: string;
  senderDisplayName: string;
  senderAvatar?: string;
  giftKey: string;
  giftName: string;
  giftEmoji: string;
  coinCost: number;
  createdAt?: unknown;
}

export interface LiveModerator {
  uid: string;
  streamId: string;
  username: string;
  displayName: string;
  avatarUrl?: string;
  addedBy: string;
  createdAt?: unknown;
}

export interface LiveBan {
  uid: string;
  streamId: string;
  username: string;
  reason?: string;
  bannedBy: string;
  createdAt?: unknown;
}


