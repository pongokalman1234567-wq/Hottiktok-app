import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  ASSET_IMAGES,
  computeRankForPoints,
  DEFAULT_CATEGORIES,
  DEFAULT_CHALLENGES,
  DEFAULT_CREATORS,
  DEFAULT_HOCOIN_PACKAGES,
  DEFAULT_HOCOIN_SETTINGS,
  DEFAULT_RANKS,
  DEFAULT_RULES,
  DEFAULT_SYSTEM_CONTROL,
  DEFAULT_VIDEOS,
} from '../data/defaults';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  CategoryItem,
  ChallengeItem,
  GroupChat,
  GroupMember,
  HoCoinPackage,
  HoCoinTransaction,
  HoCoinWallet,
  HoKozlemeny,
  HoKozlemenyStatus,
  HoKozlemenyType,
  LiveGiftCatalogItem,
  LiveStreamItem,
  LiveStreamPermission,
  OwnerDirectMessage,
  OwnerDirectThread,
  PublicProfile,
  RankItem,
  ReportItem,
  SiteRules,
  SupportCategory,
  SupportTicket,
  SystemControlState,
  VideoItem,
} from '../types';
import { sendAdminStopBroadcastSignal } from './hoeloRealtime';

function makeSafeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '_');
}

export async function uploadMediaFile(file: File): Promise<{ url: string; mediaType: 'video' | 'image'; size: number }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('A feltöltéshez először jelentkezz be!');
  }
  const token = await currentUser.getIdToken();
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch('/api/upload-media', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const payload = (await response.json()) as { url?: string; mediaType?: 'video' | 'image'; size?: number; error?: string };
  if (!response.ok || !payload.url) {
    throw new Error(payload.error || 'A fájl feltöltése sikertelen volt.');
  }

  return {
    url: payload.url,
    mediaType: payload.mediaType || 'video',
    size: payload.size || file.size,
  };
}

export async function registerUserAccount(params: {
  uid: string;
  email: string;
  username: string;
  displayName: string;
  bio: string;
  rulesVersion: string;
  avatarUrl?: string;
}): Promise<void> {
  const cleanUsername = params.username
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.]/g, '')
    .slice(0, 24);
  const validUsername = cleanUsername.length >= 3 ? cleanUsername : `ujonc_${params.uid.slice(0, 6)}`;
  const validDisplayName = params.displayName.trim().slice(0, 40) || 'Karácsonyi Alkotó';

  const batch = writeBatch(db);

  batch.set(doc(db, 'users', params.uid), {
    uid: params.uid,
    email: params.email,
    role: 'user',
    rulesAccepted: true,
    rulesAcceptedAt: serverTimestamp(),
    rulesVersion: params.rulesVersion || '1.0',
    isBanned: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'publicProfiles', params.uid), {
    uid: params.uid,
    username: validUsername,
    displayName: validDisplayName,
    avatarUrl: params.avatarUrl || ASSET_IMAGES.santaWelcome,
    coverUrl: ASSET_IMAGES.profileCover,
    bio: params.bio.trim().slice(0, 240) || 'Boldog karácsonyt mindenkinek a HóTikTokon!',
    isPrivate: false,
    points: 25,
    rankName: 'Hópehely Újonc',
    followersCount: 0,
    followingCount: 0,
    likesCount: 0,
    isBanned: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  const notifId = makeSafeId('welcome');
  batch.set(doc(db, 'notifications', notifId), {
    recipientId: params.uid,
    senderId: params.uid,
    senderName: 'HóTikTok',
    type: 'system',
    message: 'Üdvözlünk a HóTikTokon! +25 hópontot kaptál a regisztrációért. Boldog karácsonyt!',
    isRead: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}`);
  }
}

export async function seedInitialFirestoreData(): Promise<void> {
  try {
    const rulesSnap = await getDoc(doc(db, 'siteSettings', 'rules'));
    if (rulesSnap.exists()) return;

    const batch = writeBatch(db);

    batch.set(doc(db, 'siteSettings', 'rules'), {
      title: DEFAULT_RULES.title,
      content: DEFAULT_RULES.content,
      version: DEFAULT_RULES.version,
      updatedBy: DEFAULT_RULES.updatedBy || 'Krisztofer',
      updatedAt: serverTimestamp(),
    });

    for (const cat of DEFAULT_CATEGORIES) {
      batch.set(doc(db, 'categories', cat.id), {
        name: cat.name,
        slug: cat.slug,
        description: cat.description || '',
        order: cat.order,
        isActive: cat.isActive,
        createdAt: serverTimestamp(),
      });
    }

    for (const rank of DEFAULT_RANKS) {
      batch.set(doc(db, 'ranks', rank.id), {
        name: rank.name,
        minPoints: rank.minPoints,
        badgeIcon: rank.badgeIcon || 'snowflake',
        colorHex: rank.colorHex || '#60a5fa',
        order: rank.order,
      });
    }

    for (const chal of DEFAULT_CHALLENGES) {
      batch.set(doc(db, 'challenges', chal.id), {
        title: chal.title,
        description: chal.description,
        hashtag: chal.hashtag,
        rewardPoints: chal.rewardPoints,
        isActive: chal.isActive,
        participantsCount: chal.participantsCount,
        createdAt: serverTimestamp(),
      });
    }

    for (const creator of DEFAULT_CREATORS) {
      batch.set(doc(db, 'publicProfiles', creator.uid), {
        uid: creator.uid,
        username: creator.username,
        displayName: creator.displayName,
        avatarUrl: creator.avatarUrl || ASSET_IMAGES.profileCover,
        coverUrl: creator.coverUrl || ASSET_IMAGES.profileCover,
        bio: creator.bio || '',
        isPrivate: creator.isPrivate,
        points: creator.points,
        rankName: creator.rankName,
        followersCount: creator.followersCount,
        followingCount: creator.followingCount,
        likesCount: creator.likesCount,
        isBanned: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const video of DEFAULT_VIDEOS) {
      batch.set(doc(db, 'videos', video.id), {
        authorId: video.authorId,
        authorUsername: video.authorUsername,
        authorDisplayName: video.authorDisplayName,
        authorAvatar: video.authorAvatar || '',
        title: video.title,
        description: video.description || '',
        category: video.category,
        tags: video.tags || [],
        videoUrl: video.videoUrl,
        posterUrl: video.posterUrl || '',
        scenePreset: video.scenePreset || 'szaloncukor',
        captionLines: video.captionLines || [],
        durationSec: Math.round(video.durationSec || 15),
        isFeatured: video.isFeatured,
        isPrivateAuthor: false,
        status: 'active',
        likesCount: video.likesCount,
        commentsCount: video.commentsCount,
        favoritesCount: video.favoritesCount,
        sharesCount: video.sharesCount,
        viewsCount: video.viewsCount,
        ...(video.challengeId ? { challengeId: video.challengeId } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    console.warn('Kezdő adatok feltöltése átugorva:', error);
  }
}

export async function updateOwnProfile(
  profile: PublicProfile,
  updates: {
    username: string;
    displayName: string;
    bio: string;
    avatarUrl: string;
    coverUrl: string;
    isPrivate: boolean;
  }
): Promise<void> {
  const cleanUsername = updates.username.trim().toLowerCase().replace(/[^a-z0-9_.]/g, '').slice(0, 24);
  if (cleanUsername.length < 3) {
    throw new Error('A felhasználónév legalább 3 karakter hosszú legyen (betűk, számok, _ vagy .).');
  }
  const cleanDisplay = updates.displayName.trim().slice(0, 40);
  if (cleanDisplay.length < 2) {
    throw new Error('A megjelenített név legalább 2 karakter legyen.');
  }

  try {
    await updateDoc(doc(db, 'publicProfiles', profile.uid), {
      username: cleanUsername,
      displayName: cleanDisplay,
      bio: updates.bio.trim().slice(0, 240),
      avatarUrl: updates.avatarUrl.trim().slice(0, 500),
      coverUrl: updates.coverUrl.trim().slice(0, 500),
      isPrivate: updates.isPrivate,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicProfiles/${profile.uid}`);
  }
}

export async function createVideoPost(params: {
  profile: PublicProfile;
  ranks: RankItem[];
  title: string;
  description: string;
  category: string;
  tags: string[];
  videoUrl: string;
  posterUrl: string;
  scenePreset: string;
  captionLines: string[];
  durationSec: number;
  challenge?: ChallengeItem | null;
  isAdminUser?: boolean;
}): Promise<string> {
  const videoId = makeSafeId('vid');
  const batch = writeBatch(db);

  batch.set(doc(db, 'videos', videoId), {
    authorId: params.profile.uid,
    authorUsername: params.profile.username,
    authorDisplayName: params.profile.displayName,
    authorAvatar: params.profile.avatarUrl || '',
    title: params.title.trim().slice(0, 120),
    description: params.description.trim().slice(0, 500),
    category: params.category.trim().slice(0, 40),
    tags: params.tags.slice(0, 8),
    videoUrl: params.videoUrl,
    posterUrl: params.posterUrl,
    scenePreset: params.scenePreset,
    captionLines: params.captionLines.slice(0, 10),
    durationSec: Math.max(1, Math.min(600, Math.round(params.durationSec))),
    isFeatured: false,
    isPrivateAuthor: params.profile.isPrivate,
    status: 'active',
    likesCount: 0,
    commentsCount: 0,
    favoritesCount: 0,
    sharesCount: 0,
    viewsCount: 0,
    ...(params.challenge ? { challengeId: params.challenge.id } : {}),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  let bonusPoints = 30;
  if (params.challenge) {
    const completionId = `${params.challenge.id}_${params.profile.uid}`;
    const compSnap = await getDoc(doc(db, 'challengeCompletions', completionId));
    if (!compSnap.exists()) {
      bonusPoints += Math.min(200, params.challenge.rewardPoints);
      batch.set(doc(db, 'challengeCompletions', completionId), {
        challengeId: params.challenge.id,
        userId: params.profile.uid,
        videoId,
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'challenges', params.challenge.id), {
        participantsCount: params.challenge.participantsCount + 1,
      });
    }
  }

  const nextPoints = params.profile.points + Math.min(250, bonusPoints);
  const nextRank = computeRankForPoints(nextPoints, params.ranks);

  batch.update(doc(db, 'publicProfiles', params.profile.uid), {
    points: nextPoints,
    rankName: nextRank.name,
    updatedAt: serverTimestamp(),
  });

  if (nextRank.name !== params.profile.rankName) {
    batch.set(doc(db, 'notifications', makeSafeId('rank')), {
      recipientId: params.profile.uid,
      senderId: params.profile.uid,
      senderName: 'HóTikTok Rangrendszer',
      type: 'rank',
      message: `Gratulálunk! Elérted az új rangot: ${nextRank.name}!`,
      targetVideoId: videoId,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return videoId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `videos/${videoId}`);
  }
}

export async function toggleLikeVideo(
  video: VideoItem,
  profile: PublicProfile,
  currentlyLiked: boolean
): Promise<void> {
  if (video.isDemoOnly) return;
  const likeId = `${video.id}_${profile.uid}`;
  const batch = writeBatch(db);

  if (currentlyLiked) {
    batch.delete(doc(db, 'videoLikes', likeId));
    batch.update(doc(db, 'videos', video.id), {
      likesCount: Math.max(0, video.likesCount - 1),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(doc(db, 'videoLikes', likeId), {
      videoId: video.id,
      userId: profile.uid,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'videos', video.id), {
      likesCount: video.likesCount + 1,
      updatedAt: serverTimestamp(),
    });

    if (video.authorId !== profile.uid) {
      batch.set(doc(db, 'notifications', makeSafeId('like')), {
        recipientId: video.authorId,
        senderId: profile.uid,
        senderName: profile.displayName,
        type: 'like',
        message: `${profile.displayName} kedvelte a videódat: „${video.title.slice(0, 50)}”`,
        targetVideoId: video.id,
        isRead: false,
        createdAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `videoLikes/${likeId}`);
  }
}

export async function toggleFavoriteVideo(
  video: VideoItem,
  profile: PublicProfile,
  currentlyFavorited: boolean
): Promise<void> {
  if (video.isDemoOnly) return;
  const favId = `${video.id}_${profile.uid}`;
  const batch = writeBatch(db);

  if (currentlyFavorited) {
    batch.delete(doc(db, 'videoFavorites', favId));
    batch.update(doc(db, 'videos', video.id), {
      favoritesCount: Math.max(0, video.favoritesCount - 1),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(doc(db, 'videoFavorites', favId), {
      videoId: video.id,
      userId: profile.uid,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'videos', video.id), {
      favoritesCount: video.favoritesCount + 1,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `videoFavorites/${favId}`);
  }
}

export async function addVideoComment(
  video: VideoItem,
  profile: PublicProfile,
  ranks: RankItem[],
  text: string
): Promise<void> {
  const cleanText = text.trim().slice(0, 400);
  if (!cleanText) return;
  if (video.isDemoOnly) return;

  const commentId = makeSafeId('cmt');
  const batch = writeBatch(db);

  batch.set(doc(db, 'videos', video.id, 'comments', commentId), {
    authorId: profile.uid,
    authorUsername: profile.username,
    authorDisplayName: profile.displayName,
    authorAvatar: profile.avatarUrl || '',
    authorRank: profile.rankName,
    text: cleanText,
    isHidden: false,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'videos', video.id), {
    commentsCount: video.commentsCount + 1,
    updatedAt: serverTimestamp(),
  });

  const nextPoints = profile.points + 5;
  const nextRank = computeRankForPoints(nextPoints, ranks);
  batch.update(doc(db, 'publicProfiles', profile.uid), {
    points: nextPoints,
    rankName: nextRank.name,
    updatedAt: serverTimestamp(),
  });

  if (video.authorId !== profile.uid) {
    batch.set(doc(db, 'notifications', makeSafeId('cmt_n')), {
      recipientId: video.authorId,
      senderId: profile.uid,
      senderName: profile.displayName,
      type: 'comment',
      message: `${profile.displayName} hozzászólt: „${cleanText.slice(0, 60)}”`,
      targetVideoId: video.id,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `videos/${video.id}/comments/${commentId}`);
  }
}

export async function deleteVideoComment(video: VideoItem, commentId: string): Promise<void> {
  if (video.isDemoOnly) return;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'videos', video.id, 'comments', commentId));
  batch.update(doc(db, 'videos', video.id), {
    commentsCount: Math.max(0, video.commentsCount - 1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `videos/${video.id}/comments/${commentId}`);
  }
}

export async function toggleFollowCreator(
  follower: PublicProfile,
  target: PublicProfile,
  currentlyFollowing: boolean
): Promise<void> {
  if (follower.uid === target.uid) return;
  const followId = `${follower.uid}_${target.uid}`;
  const batch = writeBatch(db);

  const targetSnap = await getDoc(doc(db, 'publicProfiles', target.uid));
  const targetExists = targetSnap.exists();

  if (currentlyFollowing) {
    batch.delete(doc(db, 'follows', followId));
    batch.update(doc(db, 'publicProfiles', follower.uid), {
      followingCount: Math.max(0, follower.followingCount - 1),
      updatedAt: serverTimestamp(),
    });
    if (targetExists) {
      batch.update(doc(db, 'publicProfiles', target.uid), {
        followersCount: Math.max(0, (targetSnap.data().followersCount || 0) - 1),
        updatedAt: serverTimestamp(),
      });
    }
  } else {
    batch.set(doc(db, 'follows', followId), {
      followerId: follower.uid,
      followingId: target.uid,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'publicProfiles', follower.uid), {
      followingCount: follower.followingCount + 1,
      updatedAt: serverTimestamp(),
    });
    if (targetExists) {
      batch.update(doc(db, 'publicProfiles', target.uid), {
        followersCount: (targetSnap.data().followersCount || 0) + 1,
        updatedAt: serverTimestamp(),
      });
    }
    batch.set(doc(db, 'notifications', makeSafeId('fol')), {
      recipientId: target.uid,
      senderId: follower.uid,
      senderName: follower.displayName,
      type: 'follow',
      message: `${follower.displayName} (@${follower.username}) elkezdett követni téged!`,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `follows/${followId}`);
  }
}

export async function incrementShareCount(video: VideoItem): Promise<void> {
  if (video.isDemoOnly || !auth.currentUser) return;
  try {
    await updateDoc(doc(db, 'videos', video.id), {
      sharesCount: video.sharesCount + 1,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Megosztás számláló frissítése sikertelen:', error);
  }
}

export async function submitModerationReport(params: {
  targetType: 'video' | 'comment' | 'user' | 'live_stream' | 'live_comment';
  targetId: string;
  videoId?: string;
  streamId?: string;
  reporter: PublicProfile;
  reason: string;
}): Promise<void> {
  const reportId = makeSafeId('rep');
  const batch = writeBatch(db);
  batch.set(doc(db, 'reports', reportId), {
    targetType: params.targetType,
    targetId: params.targetId,
    ...(params.videoId ? { videoId: params.videoId } : {}),
    ...(params.streamId ? { streamId: params.streamId } : {}),
    reporterId: params.reporter.uid,
    reporterUsername: params.reporter.username,
    reason: params.reason.trim().slice(0, 300),
    status: 'open',
    createdAt: serverTimestamp(),
  });

  if (
    (params.targetType === 'live_stream' || params.targetType === 'live_comment') &&
    params.streamId
  ) {
    batch.update(doc(db, 'liveStreams', params.streamId), {
      reportsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reports/${reportId}`);
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      isRead: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

// ---------------- ADMIN OPERATIONS ----------------

export async function adminToggleUserBan(
  targetUid: string,
  ban: boolean,
  reason: string
): Promise<void> {
  const batch = writeBatch(db);
  const userRef = doc(db, 'users', targetUid);
  const userSnap = await getDoc(userRef);
  if (userSnap.exists()) {
    batch.update(userRef, {
      isBanned: ban,
      banReason: ban ? reason.trim().slice(0, 300) : '',
      updatedAt: serverTimestamp(),
    });
  }
  const profRef = doc(db, 'publicProfiles', targetUid);
  const profSnap = await getDoc(profRef);
  if (profSnap.exists()) {
    batch.update(profRef, {
      isBanned: ban,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${targetUid}`);
  }
}

export async function adminSetUserAdmin(
  targetUid: string,
  makeAdmin: boolean,
  grantedByUid: string
): Promise<void> {
  const batch = writeBatch(db);
  const userRef = doc(db, 'users', targetUid);
  const userSnap = await getDoc(userRef);
  if (userSnap.exists()) {
    batch.update(userRef, {
      role: makeAdmin ? 'admin' : 'user',
      updatedAt: serverTimestamp(),
    });
  }
  const adminRef = doc(db, 'admins', targetUid);
  if (makeAdmin) {
    batch.set(adminRef, {
      uid: targetUid,
      grantedBy: grantedByUid,
      createdAt: serverTimestamp(),
    });
  } else {
    batch.delete(adminRef);
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${targetUid}`);
  }
}

export async function adminAdjustUserPoints(
  targetUid: string,
  newPoints: number,
  ranks: RankItem[]
): Promise<void> {
  const safePoints = Math.max(0, Math.min(1000000, Math.round(newPoints)));
  const rank = computeRankForPoints(safePoints, ranks);
  try {
    await updateDoc(doc(db, 'publicProfiles', targetUid), {
      points: safePoints,
      rankName: rank.name,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `publicProfiles/${targetUid}`);
  }
}

export async function adminUpdateVideo(
  videoId: string,
  updates: Partial<Pick<VideoItem, 'title' | 'category' | 'isFeatured' | 'status'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'videos', videoId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `videos/${videoId}`);
  }
}

export async function adminDeleteVideo(videoId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'videos', videoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `videos/${videoId}`);
  }
}

export async function adminModerateComment(
  videoId: string,
  commentId: string,
  action: 'hide' | 'restore' | 'delete'
): Promise<void> {
  const commentRef = doc(db, 'videos', videoId, 'comments', commentId);
  try {
    if (action === 'delete') {
      const videoRef = doc(db, 'videos', videoId);
      const vidSnap = await getDoc(videoRef);
      const batch = writeBatch(db);
      batch.delete(commentRef);
      if (vidSnap.exists()) {
        batch.update(videoRef, {
          commentsCount: Math.max(0, (vidSnap.data().commentsCount || 0) - 1),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } else {
      await updateDoc(commentRef, { isHidden: action === 'hide' });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `videos/${videoId}/comments/${commentId}`);
  }
}

export async function adminFetchAllComments(videos: VideoItem[]) {
  const results: Array<{ videoId: string; videoTitle: string; id: string; authorUsername: string; authorDisplayName: string; text: string; isHidden: boolean }> = [];
  for (const v of videos.slice(0, 15)) {
    if (v.isDemoOnly) continue;
    try {
      const q = query(collection(db, 'videos', v.id, 'comments'), orderBy('createdAt', 'desc'), limit(20));
      const snap = await getDocs(q);
      snap.forEach((d) => {
        const data = d.data();
        results.push({
          videoId: v.id,
          videoTitle: v.title,
          id: d.id,
          authorUsername: data.authorUsername || '',
          authorDisplayName: data.authorDisplayName || '',
          text: data.text || '',
          isHidden: Boolean(data.isHidden),
        });
      });
    } catch {
      // Ignore single video comment query failure
    }
  }
  return results;
}

export async function adminUpdateReport(
  reportId: string,
  status: ReportItem['status'],
  adminNote: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', reportId), {
      status,
      adminNote: adminNote.trim().slice(0, 300),
      resolvedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function adminSaveSiteRules(rules: Omit<SiteRules, 'id' | 'updatedAt'>): Promise<void> {
  try {
    await setDoc(doc(db, 'siteSettings', 'rules'), {
      title: rules.title.trim().slice(0, 120),
      content: rules.content.trim().slice(0, 10000),
      version: rules.version.trim().slice(0, 20),
      updatedBy: (rules.updatedBy || 'Admin').slice(0, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'siteSettings/rules');
  }
}

export async function adminSaveCategory(cat: Partial<CategoryItem> & { name: string; order: number; isActive: boolean }): Promise<void> {
  const id = cat.id || makeSafeId('cat');
  const slug =
    cat.slug ||
    cat.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 40) ||
    'kategoria';

  try {
    await setDoc(doc(db, 'categories', id), {
      name: cat.name.trim().slice(0, 40),
      slug,
      description: (cat.description || '').trim().slice(0, 160),
      order: Math.max(0, Math.min(1000, Math.round(cat.order))),
      isActive: cat.isActive,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `categories/${id}`);
  }
}

export async function adminDeleteCategory(catId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'categories', catId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `categories/${catId}`);
  }
}

export async function adminSaveRank(rank: Partial<RankItem> & { name: string; minPoints: number; order: number }): Promise<void> {
  const id = rank.id || makeSafeId('rank');
  try {
    await setDoc(doc(db, 'ranks', id), {
      name: rank.name.trim().slice(0, 40),
      minPoints: Math.max(0, Math.round(rank.minPoints)),
      badgeIcon: (rank.badgeIcon || 'snowflake').slice(0, 20),
      colorHex: (rank.colorHex || '#38bdf8').slice(0, 20),
      order: Math.max(0, Math.min(1000, Math.round(rank.order))),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `ranks/${id}`);
  }
}

export async function adminDeleteRank(rankId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'ranks', rankId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `ranks/${rankId}`);
  }
}

export async function adminSaveChallenge(chal: Partial<ChallengeItem> & { title: string; description: string; hashtag: string; rewardPoints: number; isActive: boolean }): Promise<void> {
  const id = chal.id || makeSafeId('chal');
  try {
    await setDoc(doc(db, 'challenges', id), {
      title: chal.title.trim().slice(0, 100),
      description: chal.description.trim().slice(0, 300),
      hashtag: chal.hashtag.trim().slice(0, 40),
      rewardPoints: Math.max(1, Math.min(5000, Math.round(chal.rewardPoints))),
      isActive: chal.isActive,
      participantsCount: chal.participantsCount ?? 0,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `challenges/${id}`);
  }
}

export async function adminDeleteChallenge(chalId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'challenges', chalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `challenges/${chalId}`);
  }
}

export async function adminSendNotification(params: {
  recipientId: string;
  senderId: string;
  senderName: string;
  message: string;
}): Promise<void> {
  const notifId = makeSafeId('adm_notif');
  try {
    await setDoc(doc(db, 'notifications', notifId), {
      recipientId: params.recipientId,
      senderId: params.senderId,
      senderName: params.senderName.slice(0, 60),
      type: 'system',
      message: params.message.trim().slice(0, 240),
      isRead: false,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `notifications/${notifId}`);
  }
}

export async function fetchFollowsForProfile(userId: string) {
  const followersQ = query(collection(db, 'follows'), where('followingId', '==', userId), limit(50));
  const followingQ = query(collection(db, 'follows'), where('followerId', '==', userId), limit(50));
  const [f1, f2] = await Promise.all([getDocs(followersQ), getDocs(followingQ)]);
  return {
    followerIds: f1.docs.map((d) => String(d.data().followerId)),
    followingIds: f2.docs.map((d) => String(d.data().followingId)),
  };
}

// ---------------- ONLINE PRESENCE & GROUP MESSENGER ----------------

export async function setUserPresence(profile: PublicProfile, isOnline: boolean): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== profile.uid) return;
  try {
    await setDoc(doc(db, 'presence', profile.uid), {
      uid: profile.uid,
      username: profile.username.slice(0, 40),
      displayName: profile.displayName.slice(0, 50),
      avatarUrl: (profile.avatarUrl || '').slice(0, 500),
      isOnline,
      lastSeenAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking presence heartbeat
  }
}

export async function createGroupChat(params: {
  creator: PublicProfile;
  name: string;
  description: string;
  avatarUrl: string;
  invitees: PublicProfile[];
}): Promise<string> {
  const cleanName = params.name.trim().slice(0, 60);
  if (cleanName.length < 2) {
    throw new Error('A csoport neve legalább 2 karakter hosszú legyen!');
  }
  const cleanDesc = params.description.trim().slice(0, 240);
  const cleanAvatar = (params.avatarUrl || ASSET_IMAGES.santaWelcome).trim().slice(0, 500);
  const groupId = makeSafeId('grp');
  const starterMsg = 'Csoport létrehozva! Boldog karácsonyt!';

  const batch = writeBatch(db);

  batch.set(doc(db, 'groups', groupId), {
    name: cleanName,
    description: cleanDesc,
    avatarUrl: cleanAvatar,
    creatorId: params.creator.uid,
    lastMessageText: starterMsg,
    lastMessageSender: params.creator.displayName.slice(0, 60),
    lastMessageAt: serverTimestamp(),
    membersCount: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'groups', groupId, 'members', params.creator.uid), {
    uid: params.creator.uid,
    username: params.creator.username.slice(0, 40),
    displayName: params.creator.displayName.slice(0, 50),
    avatarUrl: (params.creator.avatarUrl || '').slice(0, 500),
    role: 'admin',
    status: 'active',
    lastReadAt: serverTimestamp(),
    joinedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'groupMemberships', `${groupId}_${params.creator.uid}`), {
    groupId,
    userId: params.creator.uid,
    role: 'admin',
    status: 'active',
    groupName: cleanName,
    groupAvatar: cleanAvatar,
    groupDescription: cleanDesc,
    lastMessageText: starterMsg,
    lastMessageSender: params.creator.displayName.slice(0, 60),
    lastMessageAt: serverTimestamp(),
    unreadCount: 0,
    lastReadAt: serverTimestamp(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `groups/${groupId}`);
  }

  if (params.invitees.length > 0) {
    await inviteMembersToGroup({
      group: {
        id: groupId,
        name: cleanName,
        description: cleanDesc,
        avatarUrl: cleanAvatar,
        creatorId: params.creator.uid,
        lastMessageText: starterMsg,
        lastMessageSender: params.creator.displayName.slice(0, 60),
        membersCount: 1,
      },
      inviter: params.creator,
      invitees: params.invitees,
      existingMemberUids: new Set([params.creator.uid]),
    });
  }

  return groupId;
}

export async function inviteMembersToGroup(params: {
  group: GroupChat;
  inviter: PublicProfile;
  invitees: PublicProfile[];
  existingMemberUids: Set<string>;
}): Promise<number> {
  const uniqueInvitees = params.invitees
    .filter((u, idx, arr) => {
      if (u.uid === params.inviter.uid) return false;
      if (params.existingMemberUids.has(u.uid)) return false;
      return arr.findIndex((x) => x.uid === u.uid) === idx;
    })
    .slice(0, 35);

  if (uniqueInvitees.length === 0) return 0;

  const batch = writeBatch(db);
  for (const user of uniqueInvitees) {
    batch.set(doc(db, 'groups', params.group.id, 'members', user.uid), {
      uid: user.uid,
      username: user.username.slice(0, 40),
      displayName: user.displayName.slice(0, 50),
      avatarUrl: (user.avatarUrl || '').slice(0, 500),
      role: 'member',
      status: 'invited',
      joinedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'groupMemberships', `${params.group.id}_${user.uid}`), {
      groupId: params.group.id,
      userId: user.uid,
      role: 'member',
      status: 'invited',
      groupName: params.group.name.slice(0, 60),
      groupAvatar: (params.group.avatarUrl || '').slice(0, 500),
      groupDescription: (params.group.description || '').slice(0, 240),
      lastMessageText: (params.group.lastMessageText || 'Csoportmeghívó érkezett').slice(0, 200),
      lastMessageSender: (params.group.lastMessageSender || params.inviter.displayName).slice(0, 60),
      ...(params.group.lastMessageAt ? { lastMessageAt: params.group.lastMessageAt } : {}),
      unreadCount: 1,
      invitedBy: params.inviter.uid,
      invitedByName: params.inviter.displayName.slice(0, 60),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'notifications', makeSafeId('ginv')), {
      recipientId: user.uid,
      senderId: params.inviter.uid,
      senderName: params.inviter.displayName.slice(0, 60),
      type: 'group_invite',
      message: `${params.inviter.displayName} meghívott a(z) „${params.group.name.slice(0, 45)}” csoportba!`,
      isRead: false,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return uniqueInvitees.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `groups/${params.group.id}/members`);
  }
}

export async function respondToGroupInvite(params: {
  groupId: string;
  user: PublicProfile;
  accept: boolean;
}): Promise<void> {
  const batch = writeBatch(db);
  const memberRef = doc(db, 'groups', params.groupId, 'members', params.user.uid);
  const membershipRef = doc(db, 'groupMemberships', `${params.groupId}_${params.user.uid}`);

  if (params.accept) {
    batch.update(memberRef, {
      status: 'active',
      lastReadAt: serverTimestamp(),
    });
    batch.update(membershipRef, {
      status: 'active',
      unreadCount: 0,
      lastReadAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'groups', params.groupId), {
      membersCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.delete(memberRef);
    batch.delete(membershipRef);
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `groupMemberships/${params.groupId}_${params.user.uid}`);
  }
}

export async function sendGroupMessage(params: {
  group: GroupChat;
  sender: PublicProfile;
  activeMembers: GroupMember[];
  text: string;
  mediaUrl?: string;
  mediaType?: 'none' | 'image' | 'video';
  replyTo?: { id: string; senderDisplayName: string; previewText: string } | null;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 1000);
  const mediaType = params.mediaType || 'none';
  const cleanMediaUrl = (params.mediaUrl || '').trim().slice(0, 500);
  if (!cleanText && mediaType === 'none') return;

  const messageId = makeSafeId('msg');
  const previewText = (
    cleanText ||
    (mediaType === 'image' ? '📷 Képet küldött' : '🎥 Videót küldött')
  ).slice(0, 200);

  const batch = writeBatch(db);

  batch.set(doc(db, 'groups', params.group.id, 'messages', messageId), {
    senderId: params.sender.uid,
    senderUsername: params.sender.username.slice(0, 40),
    senderDisplayName: params.sender.displayName.slice(0, 50),
    senderAvatar: (params.sender.avatarUrl || '').slice(0, 500),
    text: cleanText,
    mediaUrl: cleanMediaUrl,
    mediaType,
    ...(params.replyTo
      ? {
          replyToId: params.replyTo.id,
          replyToSender: params.replyTo.senderDisplayName.slice(0, 60),
          replyToText: params.replyTo.previewText.slice(0, 200),
        }
      : {}),
    isDeleted: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'groups', params.group.id), {
    lastMessageText: previewText,
    lastMessageSender: params.sender.displayName.slice(0, 60),
    lastMessageAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'groups', params.group.id, 'members', params.sender.uid), {
    lastReadAt: serverTimestamp(),
    lastReadMessageId: messageId,
  });

  let notifCount = 0;
  for (const member of params.activeMembers) {
    const isSelf = member.uid === params.sender.uid;
    batch.update(doc(db, 'groupMemberships', `${params.group.id}_${member.uid}`), {
      lastMessageText: previewText,
      lastMessageSender: params.sender.displayName.slice(0, 60),
      lastMessageAt: serverTimestamp(),
      unreadCount: isSelf ? 0 : increment(1),
      updatedAt: serverTimestamp(),
    });

    if (!isSelf && notifCount < 12) {
      notifCount += 1;
      batch.set(doc(db, 'notifications', makeSafeId('gmsg')), {
        recipientId: member.uid,
        senderId: params.sender.uid,
        senderName: params.sender.displayName.slice(0, 60),
        type: 'message',
        message: `${params.sender.displayName} (${params.group.name.slice(0, 28)}): ${previewText.slice(0, 110)}`,
        isRead: false,
        createdAt: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `groups/${params.group.id}/messages/${messageId}`);
  }
}

export async function toggleMessageReaction(params: {
  groupId: string;
  messageId: string;
  user: PublicProfile;
  emoji: string;
  currentEmoji?: string;
}): Promise<void> {
  const reactionId = `${params.messageId}_${params.user.uid}`;
  const ref = doc(db, 'groups', params.groupId, 'reactions', reactionId);
  try {
    if (params.currentEmoji === params.emoji) {
      await deleteDoc(ref);
    } else {
      await setDoc(ref, {
        messageId: params.messageId,
        userId: params.user.uid,
        username: params.user.username.slice(0, 40),
        emoji: params.emoji.slice(0, 16),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `groups/${params.groupId}/reactions/${reactionId}`);
  }
}

export async function deleteGroupMessage(groupId: string, messageId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'groups', groupId, 'messages', messageId), {
      isDeleted: true,
      text: 'Ez az üzenet törölve lett.',
      mediaUrl: '',
      mediaType: 'none',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/messages/${messageId}`);
  }
}

export async function markGroupAsRead(groupId: string, userId: string, latestMessageId?: string): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'groupMemberships', `${groupId}_${userId}`), {
    unreadCount: 0,
    lastReadAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'groups', groupId, 'members', userId), {
    lastReadAt: serverTimestamp(),
    ...(latestMessageId ? { lastReadMessageId: latestMessageId } : {}),
  });
  try {
    await batch.commit();
  } catch {
    // Non-fatal read receipt update
  }
}

export async function updateGroupSettings(params: {
  groupId: string;
  name: string;
  description: string;
  avatarUrl: string;
  allMembers: GroupMember[];
}): Promise<void> {
  const cleanName = params.name.trim().slice(0, 60);
  if (cleanName.length < 2) {
    throw new Error('A csoport neve legalább 2 karakter hosszú legyen.');
  }
  const cleanDesc = params.description.trim().slice(0, 240);
  const cleanAvatar = params.avatarUrl.trim().slice(0, 500);

  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', params.groupId), {
    name: cleanName,
    description: cleanDesc,
    avatarUrl: cleanAvatar,
    updatedAt: serverTimestamp(),
  });

  for (const member of params.allMembers) {
    batch.update(doc(db, 'groupMemberships', `${params.groupId}_${member.uid}`), {
      groupName: cleanName,
      groupDescription: cleanDesc,
      groupAvatar: cleanAvatar,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${params.groupId}`);
  }
}

export async function toggleGroupMemberAdmin(
  groupId: string,
  targetUid: string,
  makeAdmin: boolean
): Promise<void> {
  const nextRole = makeAdmin ? 'admin' : 'member';
  const batch = writeBatch(db);
  batch.update(doc(db, 'groups', groupId, 'members', targetUid), { role: nextRole });
  batch.update(doc(db, 'groupMemberships', `${groupId}_${targetUid}`), {
    role: nextRole,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `groups/${groupId}/members/${targetUid}`);
  }
}

export async function removeGroupMember(group: GroupChat, targetMember: GroupMember): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'groups', group.id, 'members', targetMember.uid));
  batch.delete(doc(db, 'groupMemberships', `${group.id}_${targetMember.uid}`));
  if (targetMember.status === 'active' && group.membersCount > 1) {
    batch.update(doc(db, 'groups', group.id), {
      membersCount: increment(-1),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${group.id}/members/${targetMember.uid}`);
  }
}

export async function leaveGroupChat(
  group: GroupChat,
  currentUid: string,
  allMembers: GroupMember[]
): Promise<void> {
  const activeMembers = allMembers.filter((m) => m.status === 'active');
  if (activeMembers.length <= 1 || group.membersCount <= 1) {
    await deleteGroupChat(group.id);
    return;
  }

  const others = activeMembers.filter((m) => m.uid !== currentUid);
  const hasOtherAdmin = others.some((m) => m.role === 'admin');
  const batch = writeBatch(db);

  if (!hasOtherAdmin && others.length > 0) {
    const successor = others[0];
    batch.update(doc(db, 'groups', group.id, 'members', successor.uid), { role: 'admin' });
    batch.update(doc(db, 'groupMemberships', `${group.id}_${successor.uid}`), {
      role: 'admin',
      updatedAt: serverTimestamp(),
    });
  }

  batch.delete(doc(db, 'groups', group.id, 'members', currentUid));
  batch.delete(doc(db, 'groupMemberships', `${group.id}_${currentUid}`));
  batch.update(doc(db, 'groups', group.id), {
    membersCount: increment(-1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${group.id}/members/${currentUid}`);
  }
}

export async function deleteGroupChat(groupId: string): Promise<void> {
  const currentUid = auth.currentUser?.uid;
  const [membersSnap, msgsSnap, reactsSnap] = await Promise.all([
    getDocs(collection(db, 'groups', groupId, 'members')),
    getDocs(collection(db, 'groups', groupId, 'messages')),
    getDocs(collection(db, 'groups', groupId, 'reactions')),
  ]);

  const firstBatchRefs = [
    ...reactsSnap.docs.map((d) => d.ref),
    ...msgsSnap.docs.map((d) => d.ref),
  ];

  const otherMemberRefs: Array<ReturnType<typeof doc>> = [];
  for (const mDoc of membersSnap.docs) {
    if (mDoc.id !== currentUid) {
      otherMemberRefs.push(mDoc.ref);
    }
    otherMemberRefs.push(doc(db, 'groupMemberships', `${groupId}_${mDoc.id}`));
  }

  const allPreDeleteRefs = [...firstBatchRefs, ...otherMemberRefs];
  try {
    for (let i = 0; i < allPreDeleteRefs.length; i += 400) {
      const chunk = allPreDeleteRefs.slice(i, i + 400);
      const batch = writeBatch(db);
      chunk.forEach((r) => batch.delete(r));
      await batch.commit();
    }

    const finalBatch = writeBatch(db);
    if (currentUid) {
      finalBatch.delete(doc(db, 'groups', groupId, 'members', currentUid));
    }
    finalBatch.delete(doc(db, 'groups', groupId));
    await finalBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `groups/${groupId}`);
  }
}

// ---------------- HÓCOIN STORE & OWNER-ONLY ADMIN ----------------

export async function verifyOwnerServerAccess(): Promise<{ isOwner: boolean; error?: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return { isOwner: false, error: 'Nincs bejelentkezve.' };
  }

  const attemptVerify = async (forceRefresh: boolean): Promise<{ ok: boolean; status: number; isOwner: boolean; error?: string }> => {
    const token = await currentUser.getIdToken(forceRefresh);
    const res = await fetch('/api/hocoin/owner-verify', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    const data = (await res.json()) as { isOwner?: boolean; error?: string };
    return {
      ok: res.ok,
      status: res.status,
      isOwner: Boolean(res.ok && data.isOwner),
      error: data.error,
    };
  };

  try {
    let result = await attemptVerify(false);
    if (!result.ok && result.status === 401) {
      result = await attemptVerify(true);
    }
    if (!result.isOwner) {
      return {
        isOwner: false,
        error: result.error || 'Hozzáférés megtagadva.',
      };
    }
    return { isOwner: true };
  } catch {
    try {
      const retryResult = await attemptVerify(true);
      if (retryResult.isOwner) return { isOwner: true };
      return {
        isOwner: false,
        error: retryResult.error || 'Hozzáférés megtagadva.',
      };
    } catch {
      return { isOwner: false, error: 'Szerveroldali tulajdonos-ellenőrzés sikertelen.' };
    }
  }
}

export async function ensureOwnWalletExists(profile: PublicProfile): Promise<void> {
  const walletRef = doc(db, 'hocoinWallets', profile.uid);
  const snap = await getDoc(walletRef);
  if (snap.exists()) return;
  try {
    await setDoc(walletRef, {
      userId: profile.uid,
      username: profile.username.slice(0, 40),
      displayName: profile.displayName.slice(0, 50),
      balance: 0,
      totalPurchased: 0,
      totalGifted: 0,
      totalSpent: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `hocoinWallets/${profile.uid}`);
  }
}

export async function purchaseHoCoinPackage(params: {
  profile: PublicProfile;
  pkg: HoCoinPackage;
  currentWallet: HoCoinWallet | null;
}): Promise<string> {
  if (!params.pkg.isActive) {
    throw new Error('Ez a HóCoin csomag jelenleg nem elérhető.');
  }

  let prevBalance = params.currentWallet?.balance ?? 0;
  let prevPurchased = params.currentWallet?.totalPurchased ?? 0;

  if (!params.currentWallet) {
    await ensureOwnWalletExists(params.profile);
    const snap = await getDoc(doc(db, 'hocoinWallets', params.profile.uid));
    if (snap.exists()) {
      const w = snap.data() as HoCoinWallet;
      prevBalance = w.balance || 0;
      prevPurchased = w.totalPurchased || 0;
    }
  }

  const totalDelta = params.pkg.coinsAmount + params.pkg.bonusCoins;
  const txId = makeSafeId('hctx');
  const batch = writeBatch(db);

  batch.set(doc(db, 'hocoinTransactions', txId), {
    userId: params.profile.uid,
    userDisplayName: params.profile.displayName.slice(0, 60),
    type: 'purchase',
    coinsDelta: totalDelta,
    amountHuf: params.pkg.priceHuf,
    packageId: params.pkg.id,
    packageName: params.pkg.name.slice(0, 60),
    status: 'completed',
    note: `${params.pkg.name} csomag vásárlása`,
    actorUid: params.profile.uid,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'hocoinWallets', params.profile.uid), {
    balance: prevBalance + totalDelta,
    totalPurchased: prevPurchased + totalDelta,
    lastTxId: txId,
    lastPackageId: params.pkg.id,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', makeSafeId('hc_buy')), {
    recipientId: params.profile.uid,
    senderId: params.profile.uid,
    senderName: 'HóCoin Áruház',
    type: 'hocoin',
    message: `Sikeres vásárlás: +${totalDelta.toLocaleString('hu-HU')} HóCoin jóváírva (${params.pkg.name})!`,
    isRead: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return txId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `hocoinTransactions/${txId}`);
  }
}

export async function ownerSeedInitialHoCoinData(ownerUid: string, ownerEmail: string): Promise<void> {
  const settingsRef = doc(db, 'hocoinSettings', 'global');
  const [settingsSnap, pkgsSnap] = await Promise.all([
    getDoc(settingsRef),
    getDocs(collection(db, 'hocoinPackages')),
  ]);

  if (settingsSnap.exists() && !pkgsSnap.empty) return;

  const batch = writeBatch(db);
  if (!settingsSnap.exists()) {
    batch.set(settingsRef, {
      isEnabled: DEFAULT_HOCOIN_SETTINGS.isEnabled,
      disabledMessage: DEFAULT_HOCOIN_SETTINGS.disabledMessage || '',
      updatedByEmail: ownerEmail.slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  }

  if (pkgsSnap.empty) {
    for (const pkg of DEFAULT_HOCOIN_PACKAGES) {
      batch.set(doc(db, 'hocoinPackages', pkg.id), {
        name: pkg.name,
        description: pkg.description || '',
        coinsAmount: pkg.coinsAmount,
        bonusCoins: pkg.bonusCoins,
        priceHuf: pkg.priceHuf,
        badgeText: pkg.badgeText || '',
        isActive: pkg.isActive,
        order: pkg.order,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  batch.set(doc(db, 'hocoinAuditLogs', makeSafeId('hcaud')), {
    actorUid: ownerUid,
    actorEmail: ownerEmail.slice(0, 160),
    action: 'seed',
    targetName: 'Alapértelmezett HóCoin rendszer',
    coinsDelta: 0,
    details: 'HóCoin beállítások és alapértelmezett csomagok inicializálva a tulajdonos által.',
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'hocoinSettings/global');
  }
}

export async function ownerToggleHoCoinSystem(params: {
  ownerUid: string;
  ownerEmail: string;
  isEnabled: boolean;
  disabledMessage: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const cleanMsg = params.disabledMessage.trim().slice(0, 300);

  batch.set(doc(db, 'hocoinSettings', 'global'), {
    isEnabled: params.isEnabled,
    disabledMessage: cleanMsg,
    updatedByEmail: params.ownerEmail.slice(0, 160),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'hocoinAuditLogs', makeSafeId('hcaud')), {
    actorUid: params.ownerUid,
    actorEmail: params.ownerEmail.slice(0, 160),
    action: 'system_toggle',
    targetName: 'HóCoin Állapot',
    coinsDelta: 0,
    details: params.isEnabled
      ? 'HóCoin rendszer bekapcsolva.'
      : `HóCoin rendszer ideiglenesen kikapcsolva. Üzenet: ${cleanMsg || 'Karbantartás'}`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'hocoinSettings/global');
  }
}

export async function ownerSaveHoCoinPackage(params: {
  ownerUid: string;
  ownerEmail: string;
  pkg: Partial<HoCoinPackage> & {
    name: string;
    coinsAmount: number;
    bonusCoins: number;
    priceHuf: number;
    isActive: boolean;
    order: number;
  };
}): Promise<string> {
  const isEdit = Boolean(params.pkg.id);
  const pkgId = params.pkg.id || makeSafeId('hcpkg');
  const cleanName = params.pkg.name.trim().slice(0, 60);
  if (cleanName.length < 2) {
    throw new Error('A csomag neve legalább 2 karakter legyen!');
  }

  const coinsAmount = Math.max(1, Math.min(1000000, Math.round(params.pkg.coinsAmount)));
  const bonusCoins = Math.max(0, Math.min(1000000, Math.round(params.pkg.bonusCoins)));
  const priceHuf = Math.max(0, Math.min(10000000, Math.round(params.pkg.priceHuf)));
  const order = Math.max(0, Math.min(1000, Math.round(params.pkg.order)));
  const description = (params.pkg.description || '').trim().slice(0, 240);
  const badgeText = (params.pkg.badgeText || '').trim().slice(0, 30);

  const batch = writeBatch(db);
  const pkgRef = doc(db, 'hocoinPackages', pkgId);

  if (isEdit) {
    batch.update(pkgRef, {
      name: cleanName,
      description,
      coinsAmount,
      bonusCoins,
      priceHuf,
      badgeText,
      isActive: params.pkg.isActive,
      order,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(pkgRef, {
      name: cleanName,
      description,
      coinsAmount,
      bonusCoins,
      priceHuf,
      badgeText,
      isActive: params.pkg.isActive,
      order,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'hocoinAuditLogs', makeSafeId('hcaud')), {
    actorUid: params.ownerUid,
    actorEmail: params.ownerEmail.slice(0, 160),
    action: isEdit ? 'package_update' : 'package_create',
    targetUid: pkgId,
    targetName: cleanName.slice(0, 80),
    coinsDelta: coinsAmount + bonusCoins,
    details: `${isEdit ? 'Csomag módosítva' : 'Új csomag létrehozva'}: ${cleanName} (${coinsAmount} + ${bonusCoins} bónusz, ${priceHuf} Ft, ${params.pkg.isActive ? 'Aktív' : 'Inaktív'})`,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return pkgId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `hocoinPackages/${pkgId}`);
  }
}

export async function ownerDeleteHoCoinPackage(params: {
  ownerUid: string;
  ownerEmail: string;
  pkg: HoCoinPackage;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'hocoinPackages', params.pkg.id));
  batch.set(doc(db, 'hocoinAuditLogs', makeSafeId('hcaud')), {
    actorUid: params.ownerUid,
    actorEmail: params.ownerEmail.slice(0, 160),
    action: 'package_delete',
    targetUid: params.pkg.id,
    targetName: params.pkg.name.slice(0, 80),
    coinsDelta: 0,
    details: `Coin-csomag törölve: ${params.pkg.name}`,
    createdAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `hocoinPackages/${params.pkg.id}`);
  }
}

export async function ownerAdjustUserCoins(params: {
  ownerUid: string;
  ownerEmail: string;
  targetProfile: PublicProfile;
  existingWallet?: HoCoinWallet | null;
  mode: 'add' | 'deduct' | 'gift';
  amount: number;
  note: string;
}): Promise<void> {
  const safeAmount = Math.max(1, Math.min(10000000, Math.round(params.amount)));
  const currentBalance = params.existingWallet?.balance ?? 0;
  const effectiveDeduct = Math.min(currentBalance, safeAmount);

  if (params.mode === 'deduct' && effectiveDeduct <= 0) {
    throw new Error('A felhasználó egyenlege jelenleg 0 HóCoin, nem vonható le több.');
  }

  const coinsDelta = params.mode === 'deduct' ? -effectiveDeduct : safeAmount;
  const nextBalance = currentBalance + coinsDelta;
  const txId = makeSafeId('hctx');
  const cleanNote =
    params.note.trim().slice(0, 300) ||
    (params.mode === 'gift'
      ? 'Ingyenes karácsonyi HóCoin ajándék'
      : params.mode === 'add'
      ? 'Tulajdonosi Coin jóváírás'
      : 'Tulajdonosi Coin levonás');

  const batch = writeBatch(db);
  const walletRef = doc(db, 'hocoinWallets', params.targetProfile.uid);

  if (!params.existingWallet) {
    batch.set(walletRef, {
      userId: params.targetProfile.uid,
      username: params.targetProfile.username.slice(0, 40),
      displayName: params.targetProfile.displayName.slice(0, 50),
      balance: nextBalance,
      totalPurchased: 0,
      totalGifted: params.mode === 'gift' ? safeAmount : 0,
      totalSpent: 0,
      lastTxId: txId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(walletRef, {
      balance: nextBalance,
      username: params.targetProfile.username.slice(0, 40),
      displayName: params.targetProfile.displayName.slice(0, 50),
      ...(params.mode === 'gift' ? { totalGifted: (params.existingWallet.totalGifted || 0) + safeAmount } : {}),
      ...(params.mode === 'deduct' ? { totalSpent: (params.existingWallet.totalSpent || 0) + effectiveDeduct } : {}),
      lastTxId: txId,
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'hocoinTransactions', txId), {
    userId: params.targetProfile.uid,
    userDisplayName: params.targetProfile.displayName.slice(0, 60),
    type: params.mode === 'gift' ? 'gift' : params.mode === 'add' ? 'admin_add' : 'admin_deduct',
    coinsDelta,
    amountHuf: 0,
    status: 'completed',
    note: cleanNote,
    actorUid: params.ownerUid,
    actorEmail: params.ownerEmail.slice(0, 160),
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'hocoinAuditLogs', makeSafeId('hcaud')), {
    actorUid: params.ownerUid,
    actorEmail: params.ownerEmail.slice(0, 160),
    action: params.mode === 'gift' ? 'gift_send' : params.mode === 'add' ? 'coins_add' : 'coins_deduct',
    targetUid: params.targetProfile.uid,
    targetName: params.targetProfile.displayName.slice(0, 80),
    coinsDelta,
    details: `${params.targetProfile.displayName} (@${params.targetProfile.username}): ${coinsDelta >= 0 ? `+${coinsDelta}` : coinsDelta} HóCoin (${cleanNote})`,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', makeSafeId('hc_adm')), {
    recipientId: params.targetProfile.uid,
    senderId: params.ownerUid,
    senderName: 'HóTikTok Tulajdonos',
    type: 'hocoin',
    message:
      params.mode === 'gift'
        ? `Ajándékba kaptál ${safeAmount.toLocaleString('hu-HU')} HóCoint! (${cleanNote.slice(0, 90)})`
        : params.mode === 'add'
        ? `+${safeAmount.toLocaleString('hu-HU')} HóCoin jóváírva a fiókodon. (${cleanNote.slice(0, 90)})`
        : `${effectiveDeduct.toLocaleString('hu-HU')} HóCoin levonva az egyenlegedből. (${cleanNote.slice(0, 90)})`,
    isRead: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `hocoinWallets/${params.targetProfile.uid}`);
  }
}

export async function ownerGiftCoinsToAllUsers(params: {
  ownerUid: string;
  ownerEmail: string;
  targets: PublicProfile[];
  walletsMap: Map<string, HoCoinWallet>;
  amount: number;
  note: string;
}): Promise<number> {
  const safeAmount = Math.max(1, Math.min(100000, Math.round(params.amount)));
  const cleanNote = params.note.trim().slice(0, 300) || 'Ünnepi közösségi HóCoin ajándék!';
  const eligible = params.targets.filter((p) => !p.isBanned);
  if (eligible.length === 0) return 0;

  for (let i = 0; i < eligible.length; i += 100) {
    const chunk = eligible.slice(i, i + 100);
    const batch = writeBatch(db);

    for (const target of chunk) {
      const w = params.walletsMap.get(target.uid);
      const txId = makeSafeId('hcgift');
      const walletRef = doc(db, 'hocoinWallets', target.uid);

      if (!w) {
        batch.set(walletRef, {
          userId: target.uid,
          username: target.username.slice(0, 40),
          displayName: target.displayName.slice(0, 50),
          balance: safeAmount,
          totalPurchased: 0,
          totalGifted: safeAmount,
          totalSpent: 0,
          lastTxId: txId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.update(walletRef, {
          balance: (w.balance || 0) + safeAmount,
          totalGifted: (w.totalGifted || 0) + safeAmount,
          lastTxId: txId,
          updatedAt: serverTimestamp(),
        });
      }

      batch.set(doc(db, 'hocoinTransactions', txId), {
        userId: target.uid,
        userDisplayName: target.displayName.slice(0, 60),
        type: 'gift',
        coinsDelta: safeAmount,
        amountHuf: 0,
        status: 'completed',
        note: cleanNote,
        actorUid: params.ownerUid,
        actorEmail: params.ownerEmail.slice(0, 160),
        createdAt: serverTimestamp(),
      });

      batch.set(doc(db, 'notifications', makeSafeId('hc_all')), {
        recipientId: target.uid,
        senderId: params.ownerUid,
        senderName: 'HóTikTok Tulajdonos',
        type: 'hocoin',
        message: `Karácsonyi ajándék: +${safeAmount.toLocaleString('hu-HU')} HóCoin érkezett! (${cleanNote.slice(0, 80)})`,
        isRead: false,
        createdAt: serverTimestamp(),
      });
    }

    if (i === 0) {
      batch.set(doc(db, 'hocoinAuditLogs', makeSafeId('hcaud')), {
        actorUid: params.ownerUid,
        actorEmail: params.ownerEmail.slice(0, 160),
        action: 'gift_send',
        targetName: `Összes aktív felhasználó (${eligible.length} fő)`,
        coinsDelta: safeAmount * eligible.length,
        details: `Tömeges HóCoin ajándék (${safeAmount} HóCoin/fő × ${eligible.length} fő): ${cleanNote}`,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'hocoinWallets/bulkGift');
    }
  }

  return eligible.length;
}

export async function ownerRefundTransaction(params: {
  ownerUid: string;
  ownerEmail: string;
  tx: HoCoinTransaction;
  existingWallet?: HoCoinWallet | null;
  reason: string;
}): Promise<void> {
  if (params.tx.type !== 'purchase' || params.tx.status === 'refunded') {
    throw new Error('Csak teljesített vásárlási tranzakció téríthető vissza.');
  }

  const refundTxId = makeSafeId('hcref');
  const currentBalance = params.existingWallet?.balance ?? 0;
  const deductAmount = Math.min(currentBalance, Math.max(0, params.tx.coinsDelta));
  const nextBalance = Math.max(0, currentBalance - deductAmount);
  const cleanReason = params.reason.trim().slice(0, 300) || 'Tulajdonosi visszatérítés';

  const batch = writeBatch(db);

  batch.update(doc(db, 'hocoinTransactions', params.tx.id), {
    status: 'refunded',
    refundedByTxId: refundTxId,
  });

  batch.set(doc(db, 'hocoinTransactions', refundTxId), {
    userId: params.tx.userId,
    userDisplayName: (params.tx.userDisplayName || 'Felhasználó').slice(0, 60),
    type: 'refund',
    coinsDelta: -deductAmount,
    amountHuf: params.tx.amountHuf,
    ...(params.tx.packageId ? { packageId: params.tx.packageId } : {}),
    ...(params.tx.packageName ? { packageName: params.tx.packageName } : {}),
    status: 'completed',
    note: cleanReason,
    actorUid: params.ownerUid,
    actorEmail: params.ownerEmail.slice(0, 160),
    createdAt: serverTimestamp(),
  });

  const walletRef = doc(db, 'hocoinWallets', params.tx.userId);
  if (params.existingWallet) {
    batch.update(walletRef, {
      balance: nextBalance,
      lastTxId: refundTxId,
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.set(walletRef, {
      userId: params.tx.userId,
      displayName: (params.tx.userDisplayName || 'Felhasználó').slice(0, 50),
      balance: 0,
      totalPurchased: 0,
      totalGifted: 0,
      totalSpent: 0,
      lastTxId: refundTxId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'hocoinAuditLogs', makeSafeId('hcaud')), {
    actorUid: params.ownerUid,
    actorEmail: params.ownerEmail.slice(0, 160),
    action: 'refund',
    targetUid: params.tx.userId,
    targetName: (params.tx.userDisplayName || params.tx.userId).slice(0, 80),
    coinsDelta: -deductAmount,
    details: `Visszatérítés (${params.tx.packageName || 'Csomag'}, ${params.tx.amountHuf} Ft, -${deductAmount} HóCoin): ${cleanReason}`,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', makeSafeId('hc_ref')), {
    recipientId: params.tx.userId,
    senderId: params.ownerUid,
    senderName: 'HóTikTok Tulajdonos',
    type: 'hocoin',
    message: `Vásárlás visszatérítve (${params.tx.amountHuf.toLocaleString('hu-HU')} Ft · -${deductAmount} HóCoin). Indok: ${cleanReason.slice(0, 80)}`,
    isRead: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `hocoinTransactions/${params.tx.id}`);
  }
}

// ---------------- HÓKÖZLEMÉNY (OWNER-ONLY ANNOUNCEMENT SYSTEM) ----------------

export const HO_KOZLEMENY_TYPES: Array<{
  value: HoKozlemenyType;
  label: string;
  shortDesc: string;
}> = [
  {
    value: 'unnepi_uzenet',
    label: 'Ünnepi üzenet',
    shortDesc: 'Karácsonyi jókívánságok és téli közösségi üzenetek.',
  },
  {
    value: 'uj_funkcio',
    label: 'Új funkció',
    shortDesc: 'Újdonságok, fejlesztések és friss lehetőségek bemutatása.',
  },
  {
    value: 'karbantartas',
    label: 'Karbantartás',
    shortDesc: 'Rendszerfrissítés, leállás vagy műszaki tájékoztató.',
  },
  {
    value: 'esemeny',
    label: 'Esemény',
    shortDesc: 'Kihívások, ünnepi programok és közösségi események.',
  },
  {
    value: 'fontos_tajekoztatas',
    label: 'Fontos tájékoztatás',
    shortDesc: 'Kiemelt szabályzati, biztonsági vagy működési közlemény.',
  },
];

export function getHoKozlemenyTypeLabel(type: HoKozlemenyType): string {
  return HO_KOZLEMENY_TYPES.find((t) => t.value === type)?.label || 'HóKözlemény';
}

function buildHoKozlemenyNotifSummary(type: HoKozlemenyType, title: string, body: string): string {
  const prefix = `[${getHoKozlemenyTypeLabel(type)}] ${title}`;
  const raw = body ? `${prefix} — ${body}` : prefix;
  return raw.replace(/\s+/g, ' ').trim().slice(0, 240);
}

export async function ownerSaveHoKozlemeny(params: {
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  existing?: HoKozlemeny | null;
  type: HoKozlemenyType;
  title: string;
  body: string;
  imageUrl?: string;
  mode: 'draft' | 'schedule' | 'publish';
  scheduledAtDate?: Date | null;
}): Promise<{ id: string; status: HoKozlemenyStatus }> {
  const cleanTitle = params.title.trim().slice(0, 120);
  const cleanBody = params.body.trim().slice(0, 4000);
  const cleanImageUrl = (params.imageUrl || '').trim().slice(0, 500);

  if (cleanTitle.length < 2) {
    throw new Error('A közlemény címe legalább 2 karakter hosszú legyen.');
  }
  if (cleanBody.length < 3) {
    throw new Error('A közlemény szövege legalább 3 karakter hosszú legyen.');
  }

  let nextStatus: HoKozlemenyStatus = 'draft';
  let scheduledTs: Timestamp | null = null;

  if (params.mode === 'schedule') {
    if (!params.scheduledAtDate || Number.isNaN(params.scheduledAtDate.getTime())) {
      throw new Error('Add meg az időzített közzététel pontos dátumát és időpontját!');
    }
    if (params.scheduledAtDate.getTime() <= Date.now()) {
      nextStatus = 'published';
    } else {
      nextStatus = 'scheduled';
      scheduledTs = Timestamp.fromDate(params.scheduledAtDate);
    }
  } else if (params.mode === 'publish') {
    nextStatus = 'published';
  }

  const isEdit = Boolean(params.existing?.id);
  const announcementId = params.existing?.id || makeSafeId('hokoz');
  const announcementRef = doc(db, 'hokozlemenyek', announcementId);
  const prevNotifId = params.existing?.notificationId;
  const targetNotifId =
    nextStatus === 'published' ? prevNotifId || makeSafeId('hk_notif') : undefined;

  let existingNotifExists = false;
  if (prevNotifId) {
    const prevSnap = await getDoc(doc(db, 'notifications', prevNotifId));
    existingNotifExists = prevSnap.exists();
  }

  const batch = writeBatch(db);

  if (!isEdit) {
    const createPayload: Record<string, unknown> = {
      type: params.type,
      title: cleanTitle,
      body: cleanBody,
      ...(cleanImageUrl ? { imageUrl: cleanImageUrl } : {}),
      status: nextStatus,
      ...(nextStatus === 'scheduled' && scheduledTs ? { scheduledAt: scheduledTs } : {}),
      ...(nextStatus === 'published' ? { publishedAt: serverTimestamp() } : {}),
      ...(targetNotifId ? { notificationId: targetNotifId } : {}),
      authorUid: params.ownerUid,
      authorEmail: params.ownerEmail.slice(0, 160),
      authorName: params.ownerName.slice(0, 60) || 'HóTikTok Tulajdonos',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    batch.set(announcementRef, createPayload);
  } else {
    const updatePayload: Record<string, unknown> = {
      type: params.type,
      title: cleanTitle,
      body: cleanBody,
      imageUrl: cleanImageUrl ? cleanImageUrl : deleteField(),
      status: nextStatus,
      scheduledAt:
        nextStatus === 'scheduled' && scheduledTs ? scheduledTs : deleteField(),
      publishedAt:
        nextStatus === 'published'
          ? params.existing?.publishedAt || serverTimestamp()
          : deleteField(),
      notificationId:
        nextStatus === 'published' && targetNotifId ? targetNotifId : deleteField(),
      updatedAt: serverTimestamp(),
    };
    batch.update(announcementRef, updatePayload);
  }

  if (nextStatus === 'published' && targetNotifId) {
    const notifRef = doc(db, 'notifications', targetNotifId);
    const notifSummary = buildHoKozlemenyNotifSummary(params.type, cleanTitle, cleanBody);
    if (existingNotifExists && prevNotifId === targetNotifId) {
      batch.update(notifRef, {
        senderName: 'HóKözlemény · Tulajdonos',
        type: 'hokozlemeny',
        title: cleanTitle,
        message: notifSummary,
        announcementId,
        announcementType: params.type,
        imageUrl: cleanImageUrl ? cleanImageUrl : deleteField(),
      });
    } else {
      batch.set(notifRef, {
        recipientId: 'all',
        senderId: params.ownerUid,
        senderName: 'HóKözlemény · Tulajdonos',
        type: 'hokozlemeny',
        title: cleanTitle,
        message: notifSummary,
        announcementId,
        announcementType: params.type,
        ...(cleanImageUrl ? { imageUrl: cleanImageUrl } : {}),
        isRead: false,
        createdAt: serverTimestamp(),
      });
    }
  } else if (prevNotifId && existingNotifExists) {
    batch.delete(doc(db, 'notifications', prevNotifId));
  }

  try {
    await batch.commit();
    return { id: announcementId, status: nextStatus };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `hokozlemenyek/${announcementId}`);
  }
}

export async function ownerPublishScheduledHoKozlemeny(
  item: HoKozlemeny,
  ownerUid: string
): Promise<void> {
  if (item.status !== 'scheduled') return;
  const notifId = item.notificationId || makeSafeId('hk_notif');
  const batch = writeBatch(db);

  batch.update(doc(db, 'hokozlemenyek', item.id), {
    status: 'published',
    scheduledAt: deleteField(),
    publishedAt: serverTimestamp(),
    notificationId: notifId,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', notifId), {
    recipientId: 'all',
    senderId: ownerUid,
    senderName: 'HóKözlemény · Tulajdonos',
    type: 'hokozlemeny',
    title: item.title.slice(0, 120),
    message: buildHoKozlemenyNotifSummary(item.type, item.title, item.body),
    announcementId: item.id,
    announcementType: item.type,
    ...(item.imageUrl ? { imageUrl: item.imageUrl.slice(0, 500) } : {}),
    isRead: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `hokozlemenyek/${item.id}`);
  }
}

export async function ownerDeleteHoKozlemeny(item: HoKozlemeny): Promise<void> {
  let notifExists = false;
  if (item.notificationId) {
    const snap = await getDoc(doc(db, 'notifications', item.notificationId));
    notifExists = snap.exists();
  }

  const batch = writeBatch(db);
  batch.delete(doc(db, 'hokozlemenyek', item.id));
  if (item.notificationId && notifExists) {
    batch.delete(doc(db, 'notifications', item.notificationId));
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `hokozlemenyek/${item.id}`);
  }
}

// ---------------- HÓTÁMOGATÁS (TWO-WAY SUPPORT SYSTEM) ----------------

export const SUPPORT_CATEGORIES: Array<{
  value: SupportCategory;
  label: string;
}> = [
  { value: 'altalanos', label: 'Általános kérdés' },
  { value: 'fiok', label: 'Fiók és belépés' },
  { value: 'video', label: 'Videók és feltöltés' },
  { value: 'hocoin', label: 'HóCoin és vásárlás' },
  { value: 'hiba', label: 'Technikai hiba' },
  { value: 'egyeb', label: 'Egyéb megkeresés' },
];

export function getSupportCategoryLabel(category: SupportCategory): string {
  return SUPPORT_CATEGORIES.find((c) => c.value === category)?.label || 'Általános kérdés';
}

export async function fetchSupportEmailStatus(): Promise<{
  configured: boolean;
  targetEmail: string;
}> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    return { configured: false, targetEmail: 'krisztoferhangacsi233@gmail.com' };
  }
  try {
    const token = await currentUser.getIdToken();
    const res = await fetch('/api/support/email-status', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      return { configured: false, targetEmail: 'krisztoferhangacsi233@gmail.com' };
    }
    return (await res.json()) as { configured: boolean; targetEmail: string };
  } catch {
    return { configured: false, targetEmail: 'krisztoferhangacsi233@gmail.com' };
  }
}

async function sendSupportEmailNotification(params: {
  eventType: 'new_ticket' | 'user_reply';
  ticketId: string;
  subject: string;
  category: SupportCategory;
  senderName: string;
  senderUsername: string;
  messageText: string;
}): Promise<{ sent: boolean; configured: boolean }> {
  const currentUser = auth.currentUser;
  if (!currentUser) return { sent: false, configured: false };
  try {
    const token = await currentUser.getIdToken();
    const res = await fetch('/api/support/notify-email', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        eventType: params.eventType,
        ticketId: params.ticketId,
        subject: params.subject,
        category: getSupportCategoryLabel(params.category),
        senderName: params.senderName,
        senderUsername: params.senderUsername,
        messageText: params.messageText,
      }),
    });
    if (!res.ok) return { sent: false, configured: true };
    const data = (await res.json()) as { sent?: boolean; configured?: boolean };
    return { sent: Boolean(data.sent), configured: Boolean(data.configured) };
  } catch {
    return { sent: false, configured: false };
  }
}

export async function createSupportTicket(params: {
  profile: PublicProfile;
  email: string;
  category: SupportCategory;
  subject: string;
  messageText: string;
}): Promise<{ ticketId: string; emailSent: boolean }> {
  const cleanSubject = params.subject.trim().slice(0, 120);
  const cleanText = params.messageText.trim().slice(0, 2000);
  if (cleanSubject.length < 2) {
    throw new Error('A jegy tárgya legalább 2 karakter hosszú legyen.');
  }
  if (cleanText.length < 2) {
    throw new Error('Írd le a kérdésed vagy problémád szövegét!');
  }

  const ticketId = makeSafeId('sup');
  const messageId = makeSafeId('smsg');
  const batch = writeBatch(db);

  batch.set(doc(db, 'supportTickets', ticketId), {
    userId: params.profile.uid,
    username: params.profile.username.slice(0, 40),
    userDisplayName: params.profile.displayName.slice(0, 50),
    userEmail: params.email.slice(0, 160),
    ...(params.profile.avatarUrl ? { userAvatar: params.profile.avatarUrl.slice(0, 500) } : {}),
    category: params.category,
    subject: cleanSubject,
    status: 'open',
    lastMessageText: cleanText.slice(0, 300),
    lastMessageSenderRole: 'user',
    lastMessageAt: serverTimestamp(),
    unreadForOwner: 1,
    unreadForUser: 0,
    messagesCount: 1,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'supportTickets', ticketId, 'messages', messageId), {
    ticketId,
    senderId: params.profile.uid,
    senderRole: 'user',
    senderName: params.profile.displayName.slice(0, 60),
    ...(params.profile.avatarUrl ? { senderAvatar: params.profile.avatarUrl.slice(0, 500) } : {}),
    text: cleanText,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `supportTickets/${ticketId}`);
  }

  const emailRes = await sendSupportEmailNotification({
    eventType: 'new_ticket',
    ticketId,
    subject: cleanSubject,
    category: params.category,
    senderName: params.profile.displayName,
    senderUsername: params.profile.username,
    messageText: cleanText,
  });

  return { ticketId, emailSent: emailRes.sent };
}

export async function sendSupportUserReply(params: {
  ticket: SupportTicket;
  profile: PublicProfile;
  text: string;
}): Promise<{ emailSent: boolean }> {
  if (params.ticket.status === 'closed') {
    throw new Error('Ez a jegy le van zárva. Új kérdéshez nyiss új HóTámogatás jegyet!');
  }
  const cleanText = params.text.trim().slice(0, 2000);
  if (!cleanText) {
    throw new Error('Az üzenet nem lehet üres.');
  }

  const messageId = makeSafeId('smsg');
  const batch = writeBatch(db);

  batch.set(doc(db, 'supportTickets', params.ticket.id, 'messages', messageId), {
    ticketId: params.ticket.id,
    senderId: params.profile.uid,
    senderRole: 'user',
    senderName: params.profile.displayName.slice(0, 60),
    ...(params.profile.avatarUrl ? { senderAvatar: params.profile.avatarUrl.slice(0, 500) } : {}),
    text: cleanText,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'supportTickets', params.ticket.id), {
    lastMessageText: cleanText.slice(0, 300),
    lastMessageSenderRole: 'user',
    lastMessageAt: serverTimestamp(),
    unreadForOwner: increment(1),
    unreadForUser: 0,
    messagesCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `supportTickets/${params.ticket.id}/messages/${messageId}`);
  }

  const emailRes = await sendSupportEmailNotification({
    eventType: 'user_reply',
    ticketId: params.ticket.id,
    subject: params.ticket.subject,
    category: params.ticket.category,
    senderName: params.profile.displayName,
    senderUsername: params.profile.username,
    messageText: cleanText,
  });

  return { emailSent: emailRes.sent };
}

export async function sendSupportOwnerReply(params: {
  ticket: SupportTicket;
  ownerUid: string;
  ownerName: string;
  ownerAvatar?: string;
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 2000);
  if (!cleanText) {
    throw new Error('A válasz szövege nem lehet üres.');
  }

  const messageId = makeSafeId('smsg');
  const batch = writeBatch(db);

  batch.set(doc(db, 'supportTickets', params.ticket.id, 'messages', messageId), {
    ticketId: params.ticket.id,
    senderId: params.ownerUid,
    senderRole: 'owner',
    senderName: (params.ownerName || 'HóTámogatás · Tulajdonos').slice(0, 60),
    ...(params.ownerAvatar ? { senderAvatar: params.ownerAvatar.slice(0, 500) } : {}),
    text: cleanText,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'supportTickets', params.ticket.id), {
    lastMessageText: cleanText.slice(0, 300),
    lastMessageSenderRole: 'owner',
    lastMessageAt: serverTimestamp(),
    unreadForOwner: 0,
    unreadForUser: increment(1),
    messagesCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', makeSafeId('sup_rep')), {
    recipientId: params.ticket.userId,
    senderId: params.ownerUid,
    senderName: 'HóTámogatás · Tulajdonos',
    type: 'support',
    title: `Válasz érkezett: ${params.ticket.subject.slice(0, 80)}`,
    message: `Új válasz a(z) „${params.ticket.subject.slice(0, 60)}” jegyedre: ${cleanText.slice(0, 120)}`,
    supportTicketId: params.ticket.id,
    isRead: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `supportTickets/${params.ticket.id}/messages/${messageId}`);
  }
}

export async function markSupportTicketReadByUser(ticket: SupportTicket): Promise<void> {
  if (!ticket.unreadForUser) return;
  try {
    await updateDoc(doc(db, 'supportTickets', ticket.id), {
      unreadForUser: 0,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal read marker
  }
}

export async function markSupportTicketReadByOwner(ticket: SupportTicket): Promise<void> {
  if (!ticket.unreadForOwner) return;
  try {
    await updateDoc(doc(db, 'supportTickets', ticket.id), {
      unreadForOwner: 0,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal read marker
  }
}

export async function ownerSetSupportTicketStatus(params: {
  ticket: SupportTicket;
  nextStatus: 'open' | 'closed';
  ownerUid: string;
  ownerEmail: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const ticketRef = doc(db, 'supportTickets', params.ticket.id);

  batch.update(ticketRef, {
    status: params.nextStatus,
    closedAt: params.nextStatus === 'closed' ? serverTimestamp() : deleteField(),
    closedByEmail:
      params.nextStatus === 'closed' ? params.ownerEmail.slice(0, 160) : deleteField(),
    unreadForOwner: 0,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', makeSafeId('sup_st')), {
    recipientId: params.ticket.userId,
    senderId: params.ownerUid,
    senderName: 'HóTámogatás · Tulajdonos',
    type: 'support',
    title:
      params.nextStatus === 'closed'
        ? `Jegy lezárva: ${params.ticket.subject.slice(0, 80)}`
        : `Jegy újranyitva: ${params.ticket.subject.slice(0, 80)}`,
    message:
      params.nextStatus === 'closed'
        ? `A(z) „${params.ticket.subject.slice(0, 90)}” támogatási jegyed lezárásra került.`
        : `A(z) „${params.ticket.subject.slice(0, 90)}” támogatási jegyedet a tulajdonos újranyitotta.`,
    supportTicketId: params.ticket.id,
    isRead: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `supportTickets/${params.ticket.id}`);
  }
}

// ---------------- OWNER DIRECT MESSAGING (ADMIN ÜZENETKÖZPONT) ----------------

export async function sendUserDirectMessageToOwner(params: {
  profile: PublicProfile;
  email: string;
  existingThread: OwnerDirectThread | null;
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 2000);
  if (!cleanText) {
    throw new Error('Az üzenet szövege nem lehet üres.');
  }

  const threadId = params.profile.uid;
  const threadRef = doc(db, 'ownerDirectThreads', threadId);
  const messageId = makeSafeId('odm');
  const messageRef = doc(db, 'ownerDirectThreads', threadId, 'messages', messageId);
  const notifRef = doc(db, 'notifications', makeSafeId('odm_in'));
  const batch = writeBatch(db);

  if (!params.existingThread) {
    batch.set(threadRef, {
      userId: params.profile.uid,
      username: params.profile.username.slice(0, 40) || 'felhasznalo',
      userDisplayName: params.profile.displayName.slice(0, 50) || 'Felhasználó',
      ...(params.profile.avatarUrl ? { userAvatar: params.profile.avatarUrl.slice(0, 500) } : {}),
      ...(params.email ? { userEmail: params.email.slice(0, 160) } : {}),
      lastMessageText: cleanText.slice(0, 500),
      lastMessageSenderRole: 'user',
      lastMessageAt: serverTimestamp(),
      unreadForOwner: 1,
      unreadForUser: 0,
      messagesCount: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(threadRef, {
      lastMessageText: cleanText.slice(0, 500),
      lastMessageSenderRole: 'user',
      lastMessageAt: serverTimestamp(),
      unreadForOwner: increment(1),
      unreadForUser: 0,
      messagesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(messageRef, {
    threadId,
    senderId: params.profile.uid,
    senderRole: 'user',
    senderName: params.profile.displayName.slice(0, 60) || 'Felhasználó',
    ...(params.profile.avatarUrl ? { senderAvatar: params.profile.avatarUrl.slice(0, 500) } : {}),
    text: cleanText,
    isReadByOwner: false,
    isReadByUser: true,
    createdAt: serverTimestamp(),
  });

  batch.set(notifRef, {
    recipientId: 'owner_inbox',
    senderId: params.profile.uid,
    senderName: `${params.profile.displayName.slice(0, 35)} (@${params.profile.username.slice(0, 20)})`.slice(0, 60),
    type: 'owner_dm',
    title: `Új üzenet: ${params.profile.displayName.slice(0, 80)}`,
    message: cleanText.slice(0, 240),
    directThreadId: threadId,
    isRead: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `ownerDirectThreads/${threadId}/messages/${messageId}`);
  }
}

export async function sendOwnerDirectReply(params: {
  targetUser: PublicProfile;
  targetEmail?: string;
  existingThread: OwnerDirectThread | null;
  ownerUid: string;
  ownerName: string;
  ownerAvatar?: string;
  text: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 2000);
  if (!cleanText) {
    throw new Error('A válasz szövege nem lehet üres.');
  }

  const threadId = params.targetUser.uid;
  const threadRef = doc(db, 'ownerDirectThreads', threadId);
  const messageId = makeSafeId('odm');
  const messageRef = doc(db, 'ownerDirectThreads', threadId, 'messages', messageId);
  const notifRef = doc(db, 'notifications', makeSafeId('odm_rep'));
  const batch = writeBatch(db);

  if (!params.existingThread) {
    batch.set(threadRef, {
      userId: params.targetUser.uid,
      username: params.targetUser.username.slice(0, 40) || 'felhasznalo',
      userDisplayName: params.targetUser.displayName.slice(0, 50) || 'Felhasználó',
      ...(params.targetUser.avatarUrl ? { userAvatar: params.targetUser.avatarUrl.slice(0, 500) } : {}),
      ...(params.targetEmail ? { userEmail: params.targetEmail.slice(0, 160) } : {}),
      lastMessageText: cleanText.slice(0, 500),
      lastMessageSenderRole: 'owner',
      lastMessageAt: serverTimestamp(),
      unreadForOwner: 0,
      unreadForUser: 1,
      messagesCount: 1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } else {
    batch.update(threadRef, {
      username: params.targetUser.username.slice(0, 40) || params.existingThread.username,
      userDisplayName: params.targetUser.displayName.slice(0, 50) || params.existingThread.userDisplayName,
      ...(params.targetUser.avatarUrl ? { userAvatar: params.targetUser.avatarUrl.slice(0, 500) } : {}),
      lastMessageText: cleanText.slice(0, 500),
      lastMessageSenderRole: 'owner',
      lastMessageAt: serverTimestamp(),
      unreadForOwner: 0,
      unreadForUser: increment(1),
      messagesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  }

  batch.set(messageRef, {
    threadId,
    senderId: params.ownerUid,
    senderRole: 'owner',
    senderName: (params.ownerName || 'HóTikTok Tulajdonos · Krisztofer').slice(0, 60),
    ...(params.ownerAvatar ? { senderAvatar: params.ownerAvatar.slice(0, 500) } : {}),
    text: cleanText,
    isReadByOwner: true,
    isReadByUser: false,
    createdAt: serverTimestamp(),
  });

  batch.set(notifRef, {
    recipientId: params.targetUser.uid,
    senderId: params.ownerUid,
    senderName: 'HóTikTok Tulajdonos · Krisztofer',
    type: 'owner_dm',
    title: 'Új üzenet a tulajdonostól',
    message: `Válasz érkezett a tulajdonostól: ${cleanText.slice(0, 180)}`,
    directThreadId: threadId,
    isRead: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `ownerDirectThreads/${threadId}/messages/${messageId}`);
  }
}

export async function markOwnerDirectThreadReadByOwner(
  thread: OwnerDirectThread,
  messages: OwnerDirectMessage[]
): Promise<void> {
  const unreadMsgs = messages.filter((m) => !m.isReadByOwner);
  if (thread.unreadForOwner === 0 && unreadMsgs.length === 0) return;

  const batch = writeBatch(db);
  if (thread.unreadForOwner > 0) {
    batch.update(doc(db, 'ownerDirectThreads', thread.userId), {
      unreadForOwner: 0,
      updatedAt: serverTimestamp(),
    });
  }
  for (const m of unreadMsgs.slice(0, 100)) {
    batch.update(doc(db, 'ownerDirectThreads', thread.userId, 'messages', m.id), {
      isReadByOwner: true,
    });
  }

  try {
    await batch.commit();
  } catch {
    // non-fatal read marker
  }
}

export async function ownerSetDirectThreadReadState(
  thread: OwnerDirectThread,
  markAsRead: boolean,
  messages: OwnerDirectMessage[]
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'ownerDirectThreads', thread.userId), {
    unreadForOwner: markAsRead ? 0 : 1,
    updatedAt: serverTimestamp(),
  });

  if (markAsRead) {
    const unreadMsgs = messages.filter((m) => !m.isReadByOwner);
    for (const m of unreadMsgs.slice(0, 100)) {
      batch.update(doc(db, 'ownerDirectThreads', thread.userId, 'messages', m.id), {
        isReadByOwner: true,
      });
    }
  } else {
    const userMsgs = messages.filter((m) => m.senderRole === 'user');
    const latestUserMsg = userMsgs[userMsgs.length - 1];
    if (latestUserMsg && latestUserMsg.isReadByOwner) {
      batch.update(doc(db, 'ownerDirectThreads', thread.userId, 'messages', latestUserMsg.id), {
        isReadByOwner: false,
      });
    }
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `ownerDirectThreads/${thread.userId}`);
  }
}

export async function markOwnerDirectThreadReadByUser(
  thread: OwnerDirectThread,
  messages: OwnerDirectMessage[]
): Promise<void> {
  const unreadOwnerMsgs = messages.filter((m) => m.senderRole === 'owner' && !m.isReadByUser);
  if (thread.unreadForUser === 0 && unreadOwnerMsgs.length === 0) return;

  const batch = writeBatch(db);
  if (thread.unreadForUser > 0) {
    batch.update(doc(db, 'ownerDirectThreads', thread.userId), {
      unreadForUser: 0,
      updatedAt: serverTimestamp(),
    });
  }
  for (const m of unreadOwnerMsgs.slice(0, 100)) {
    batch.update(doc(db, 'ownerDirectThreads', thread.userId, 'messages', m.id), {
      isReadByUser: true,
    });
  }

  try {
    await batch.commit();
  } catch {
    // non-fatal read marker
  }
}

// ---------------- HÓRENDSZERKÖZPONT (OWNER-ONLY SYSTEM CONTROL) ----------------

export async function ownerSaveSystemControl(params: {
  currentState: SystemControlState;
  patch: Partial<SystemControlState>;
  ownerEmail: string;
}): Promise<void> {
  const merged: SystemControlState = {
    ...DEFAULT_SYSTEM_CONTROL,
    ...params.currentState,
    ...params.patch,
  };

  const statusCode =
    merged.statusCode === 'maintenance' || merged.statusCode === 'partial_outage'
      ? merged.statusCode
      : 'operational';

  const statusLabel =
    (merged.statusLabel || '').trim().slice(0, 100) || 'Minden rendszer működik.';
  const statusDescription = (merged.statusDescription || '').trim().slice(0, 300);

  const incidentSeverity =
    merged.incidentSeverity === 'warning' || merged.incidentSeverity === 'critical'
      ? merged.incidentSeverity
      : 'info';

  const payload: Record<string, unknown> = {
    statusCode,
    statusLabel,
    ...(statusDescription ? { statusDescription } : {}),
    maintenanceEnabled: Boolean(merged.maintenanceEnabled),
    maintenanceTitle: (merged.maintenanceTitle || '').trim().slice(0, 120),
    maintenanceMessage: (merged.maintenanceMessage || '').trim().slice(0, 600),
    countdownEnabled: Boolean(merged.countdownEnabled),
    countdownTitle: (merged.countdownTitle || '').trim().slice(0, 120),
    countdownTargetIso: (merged.countdownTargetIso || '').trim().slice(0, 40),
    videoUploadPaused: Boolean(merged.videoUploadPaused),
    messagingPaused: Boolean(merged.messagingPaused),
    commentsPaused: Boolean(merged.commentsPaused),
    pauseNotice: (merged.pauseNotice || '').trim().slice(0, 300),
    incidentActive: Boolean(merged.incidentActive),
    incidentSeverity,
    incidentTitle: (merged.incidentTitle || '').trim().slice(0, 120),
    incidentMessage: (merged.incidentMessage || '').trim().slice(0, 600),
    ...(params.ownerEmail ? { updatedByEmail: params.ownerEmail.trim().slice(0, 160) } : {}),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'systemControl', 'global'), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'systemControl/global');
  }
}

// ---------------- HÓÉLŐ LIVE STREAMING & MINOR SAFETY ----------------

const LIVE_BLOCKED_PATTERNS: RegExp[] = [
  /(https?:\/\/|www\.|t\.me\/|wa\.me\/|discord\.gg\/)/i,
  /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-z]{2,}/i,
  /(?:\+?\d[\s-]?){8,}/,
  /\b(kurva|geci|fasz|picsa|szar|buzi|rohadj)\b/i,
];

export function validateLiveCommentSafety(text: string): string {
  const clean = text.trim().slice(0, 400);
  if (!clean) {
    throw new Error('A hozzászólás nem lehet üres.');
  }
  for (const rx of LIVE_BLOCKED_PATTERNS) {
    if (rx.test(clean)) {
      throw new Error(
        'A kiskorúak és a közösség védelme érdekében külső linkek, telefonszámok, e-mail-címek és trágár szavak nem küldhetők élő chatben.'
      );
    }
  }
  return clean;
}

export async function saveSelfLiveSafetyAck(params: {
  profile: PublicProfile;
  ageConfirmed18Plus: boolean;
  requireAdminApproval: boolean;
}): Promise<void> {
  if (!params.ageConfirmed18Plus) {
    throw new Error('Az élő közvetítéshez igazolnod kell, hogy elmúltál 18 éves és betartod a kiskorú-védelmi szabályokat.');
  }

  const permRef = doc(db, 'livePermissions', params.profile.uid);
  const existingSnap = await getDoc(permRef);
  const existingData = existingSnap.exists() ? (existingSnap.data() as LiveStreamPermission) : null;

  if (existingData?.isMinorRestricted) {
    throw new Error('Fiókod kiskorú-védelmi korlátozás alatt áll, ezért nem indíthatsz élő közvetítést.');
  }
  if (existingData?.revokedReason && !existingData.canGoLive) {
    throw new Error(`Élőzési jogosultságod fel van függesztve: ${existingData.revokedReason}`);
  }

  const canGoLive = params.requireAdminApproval
    ? Boolean(existingData?.canGoLive)
    : true;

  try {
    if (!existingSnap.exists()) {
      await setDoc(permRef, {
        userId: params.profile.uid,
        username: params.profile.username.slice(0, 40),
        displayName: params.profile.displayName.slice(0, 50),
        canGoLive,
        ageConfirmed18Plus: true,
        isMinorRestricted: false,
        minorSafetyAckAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(permRef, {
        username: params.profile.username.slice(0, 40),
        displayName: params.profile.displayName.slice(0, 50),
        ageConfirmed18Plus: true,
        minorSafetyAckAt: serverTimestamp(),
        canGoLive,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `livePermissions/${params.profile.uid}`);
  }
}

export async function createLiveStream(params: {
  host: PublicProfile;
  title: string;
  category: string;
  coverUrl: string;
  familySafe: boolean;
  followerIds?: string[];
}): Promise<LiveStreamItem> {
  const cleanTitle = params.title.trim().slice(0, 100);
  if (cleanTitle.length < 2) {
    throw new Error('Az élő adás címe legalább 2 karakter hosszú legyen!');
  }

  await ensureOwnWalletExists(params.host);

  const streamId = makeSafeId('live');
  const cleanCover = (params.coverUrl || params.host.avatarUrl || ASSET_IMAGES.santaWelcome)
    .trim()
    .slice(0, 500);
  const cleanCategory = (params.category || 'Karácsonyi poénok').trim().slice(0, 40);

  const streamDoc = {
    hostId: params.host.uid,
    hostUsername: params.host.username.slice(0, 40),
    hostDisplayName: params.host.displayName.slice(0, 50),
    ...(params.host.avatarUrl ? { hostAvatar: params.host.avatarUrl.slice(0, 500) } : {}),
    title: cleanTitle,
    category: cleanCategory,
    coverUrl: cleanCover,
    status: 'live' as const,
    familySafe: params.familySafe,
    isFeatured: false,
    viewersCount: 1,
    peakViewersCount: 1,
    likesCount: 0,
    commentsCount: 0,
    giftsCount: 0,
    giftsCoinTotal: 0,
    sharesCount: 0,
    reportsCount: 0,
    moderatorIds: [] as string[],
    startedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'liveStreams', streamId), streamDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `liveStreams/${streamId}`);
  }

  if (params.followerIds && params.followerIds.length > 0) {
    try {
      const batch = writeBatch(db);
      for (const fUid of params.followerIds.slice(0, 40)) {
        if (fUid === params.host.uid) continue;
        batch.set(doc(db, 'notifications', makeSafeId('hoelo_n')), {
          recipientId: fUid,
          senderId: params.host.uid,
          senderName: params.host.displayName.slice(0, 60),
          type: 'hoelo',
          title: `Élő adás indult: ${cleanTitle.slice(0, 90)}`,
          message: `${params.host.displayName} (@${params.host.username}) élőben jelentkezett a HóÉlőn!`,
          streamId,
          imageUrl: cleanCover,
          isRead: false,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    } catch {
      // non-fatal follower alert
    }
  }

  return {
    id: streamId,
    ...streamDoc,
    startedAt: Timestamp.now(),
    updatedAt: Timestamp.now(),
  };
}

export async function endLiveStream(streamId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'liveStreams', streamId), {
      status: 'ended',
      endedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `liveStreams/${streamId}`);
  }
}

export async function syncLiveStreamViewers(
  streamId: string,
  viewersCount: number,
  currentPeak: number
): Promise<void> {
  const safeCount = Math.max(0, Math.min(1000000, Math.round(viewersCount)));
  const safePeak = Math.max(currentPeak, safeCount);
  try {
    await updateDoc(doc(db, 'liveStreams', streamId), {
      viewersCount: safeCount,
      peakViewersCount: safePeak,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal viewer sync
  }
}

export async function likeLiveStream(streamId: string, delta = 1): Promise<void> {
  const safeDelta = Math.max(1, Math.min(10, Math.round(delta)));
  try {
    await updateDoc(doc(db, 'liveStreams', streamId), {
      likesCount: increment(safeDelta),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal like burst
  }
}

export async function shareLiveStream(streamId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'liveStreams', streamId), {
      sharesCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal share increment
  }
}

export async function sendLiveComment(params: {
  streamId: string;
  author: PublicProfile;
  isHost: boolean;
  isModerator: boolean;
  text: string;
}): Promise<string> {
  const cleanText = validateLiveCommentSafety(params.text);
  const commentId = makeSafeId('lc');
  const batch = writeBatch(db);

  batch.set(doc(db, 'liveStreams', params.streamId, 'comments', commentId), {
    streamId: params.streamId,
    authorId: params.author.uid,
    authorUsername: params.author.username.slice(0, 40),
    authorDisplayName: params.author.displayName.slice(0, 50),
    ...(params.author.avatarUrl ? { authorAvatar: params.author.avatarUrl.slice(0, 500) } : {}),
    isHost: params.isHost,
    isModerator: params.isModerator,
    text: cleanText,
    isHidden: false,
    isPinned: false,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'liveStreams', params.streamId), {
    commentsCount: increment(1),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return commentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `liveStreams/${params.streamId}/comments/${commentId}`);
  }
}

export async function togglePinLiveComment(
  streamId: string,
  commentId: string,
  isPinned: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'liveStreams', streamId, 'comments', commentId), {
      isPinned,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `liveStreams/${streamId}/comments/${commentId}`);
  }
}

export async function hideLiveComment(
  streamId: string,
  commentId: string,
  isHidden: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'liveStreams', streamId, 'comments', commentId), {
      isHidden,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `liveStreams/${streamId}/comments/${commentId}`);
  }
}

export async function addLiveModerator(params: {
  stream: LiveStreamItem;
  targetProfile: PublicProfile;
  addedByUid: string;
}): Promise<void> {
  if (params.targetProfile.uid === params.stream.hostId) {
    throw new Error('A közvetítő automatikusan rendelkezik moderátori jogokkal.');
  }
  const nextIds = Array.from(new Set([...(params.stream.moderatorIds || []), params.targetProfile.uid])).slice(0, 30);
  const batch = writeBatch(db);

  batch.set(doc(db, 'liveStreams', params.stream.id, 'moderators', params.targetProfile.uid), {
    uid: params.targetProfile.uid,
    streamId: params.stream.id,
    username: params.targetProfile.username.slice(0, 40),
    displayName: params.targetProfile.displayName.slice(0, 50),
    ...(params.targetProfile.avatarUrl ? { avatarUrl: params.targetProfile.avatarUrl.slice(0, 500) } : {}),
    addedBy: params.addedByUid,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'liveStreams', params.stream.id), {
    moderatorIds: nextIds,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `liveStreams/${params.stream.id}/moderators/${params.targetProfile.uid}`);
  }
}

export async function removeLiveModerator(stream: LiveStreamItem, modUid: string): Promise<void> {
  const nextIds = (stream.moderatorIds || []).filter((id) => id !== modUid);
  const batch = writeBatch(db);
  batch.delete(doc(db, 'liveStreams', stream.id, 'moderators', modUid));
  batch.update(doc(db, 'liveStreams', stream.id), {
    moderatorIds: nextIds,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `liveStreams/${stream.id}/moderators/${modUid}`);
  }
}

export async function banLiveViewer(params: {
  streamId: string;
  targetUid: string;
  targetUsername: string;
  reason: string;
  bannedByUid: string;
}): Promise<void> {
  try {
    await setDoc(doc(db, 'liveStreams', params.streamId, 'bans', params.targetUid), {
      uid: params.targetUid,
      streamId: params.streamId,
      username: params.targetUsername.slice(0, 40),
      reason: params.reason.trim().slice(0, 240) || 'Moderátori tiltás élő chatből',
      bannedBy: params.bannedByUid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `liveStreams/${params.streamId}/bans/${params.targetUid}`);
  }
}

export async function unbanLiveViewer(streamId: string, targetUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'liveStreams', streamId, 'bans', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `liveStreams/${streamId}/bans/${targetUid}`);
  }
}

export async function sendLiveVirtualGift(params: {
  stream: LiveStreamItem;
  sender: PublicProfile;
  senderWallet: HoCoinWallet | null;
  gift: LiveGiftCatalogItem;
}): Promise<string> {
  if (params.stream.status !== 'live') {
    throw new Error('Ez az élő adás már véget ért, ajándék nem küldhető.');
  }
  if (params.sender.uid === params.stream.hostId) {
    throw new Error('Saját élő adásodnak nem küldhetsz HóCoin ajándékot.');
  }

  const permSnap = await getDoc(doc(db, 'livePermissions', params.sender.uid));
  if (permSnap.exists() && (permSnap.data() as LiveStreamPermission).isMinorRestricted) {
    throw new Error('Kiskorú-védelmi korlátozás alatt álló fiókból fizetős ajándék nem küldhető.');
  }

  let currentSenderBalance = params.senderWallet?.balance ?? 0;
  let currentSenderSpent = params.senderWallet?.totalSpent ?? 0;
  if (!params.senderWallet) {
    await ensureOwnWalletExists(params.sender);
    const snap = await getDoc(doc(db, 'hocoinWallets', params.sender.uid));
    if (snap.exists()) {
      const w = snap.data() as HoCoinWallet;
      currentSenderBalance = w.balance || 0;
      currentSenderSpent = w.totalSpent || 0;
    }
  }

  if (currentSenderBalance < params.gift.coinCost) {
    throw new Error(
      `Nincs elegendő HóCoin egyenleged ehhez az ajándékhoz (${params.gift.coinCost} HóCoin szükséges).`
    );
  }

  const hostWalletRef = doc(db, 'hocoinWallets', params.stream.hostId);
  const hostWalletSnap = await getDoc(hostWalletRef);
  if (!hostWalletSnap.exists()) {
    throw new Error('A közvetítő HóCoin tárcája még nem inicializált.');
  }
  const hostWalletData = hostWalletSnap.data() as HoCoinWallet;

  const giftId = makeSafeId('lgift');
  const sentTxId = makeSafeId('hcs');
  const recvTxId = makeSafeId('hcr');
  const batch = writeBatch(db);

  batch.set(doc(db, 'liveStreams', params.stream.id, 'gifts', giftId), {
    streamId: params.stream.id,
    senderId: params.sender.uid,
    senderUsername: params.sender.username.slice(0, 40),
    senderDisplayName: params.sender.displayName.slice(0, 50),
    ...(params.sender.avatarUrl ? { senderAvatar: params.sender.avatarUrl.slice(0, 500) } : {}),
    giftKey: params.gift.key,
    giftName: params.gift.name,
    giftEmoji: params.gift.emoji,
    coinCost: params.gift.coinCost,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'hocoinTransactions', sentTxId), {
    userId: params.sender.uid,
    userDisplayName: params.sender.displayName.slice(0, 60),
    type: 'live_gift_sent',
    coinsDelta: -params.gift.coinCost,
    amountHuf: 0,
    streamId: params.stream.id,
    giftId,
    status: 'completed',
    note: `HóÉlő ajándék (${params.gift.emoji} ${params.gift.name}) → @${params.stream.hostUsername}`,
    actorUid: params.sender.uid,
    createdAt: serverTimestamp(),
  });

  batch.set(doc(db, 'hocoinTransactions', recvTxId), {
    userId: params.stream.hostId,
    userDisplayName: params.stream.hostDisplayName.slice(0, 60),
    type: 'live_gift_received',
    coinsDelta: params.gift.coinCost,
    amountHuf: 0,
    streamId: params.stream.id,
    giftId,
    status: 'completed',
    note: `HóÉlő ajándék érkezett (${params.gift.emoji} ${params.gift.name}) ← @${params.sender.username}`,
    actorUid: params.sender.uid,
    createdAt: serverTimestamp(),
  });

  batch.update(doc(db, 'hocoinWallets', params.sender.uid), {
    balance: currentSenderBalance - params.gift.coinCost,
    totalSpent: currentSenderSpent + params.gift.coinCost,
    lastTxId: sentTxId,
    updatedAt: serverTimestamp(),
  });

  batch.update(hostWalletRef, {
    balance: (hostWalletData.balance || 0) + params.gift.coinCost,
    totalGifted: (hostWalletData.totalGifted || 0) + params.gift.coinCost,
    lastTxId: recvTxId,
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'liveStreams', params.stream.id), {
    giftsCount: increment(1),
    giftsCoinTotal: increment(params.gift.coinCost),
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'notifications', makeSafeId('hoelo_g')), {
    recipientId: params.stream.hostId,
    senderId: params.sender.uid,
    senderName: params.sender.displayName.slice(0, 60),
    type: 'hoelo',
    title: 'HóÉlő ajándék érkezett!',
    message: `${params.sender.displayName} egy ${params.gift.emoji} ${params.gift.name} (${params.gift.coinCost} HóCoin) ajándékot küldött az élő adásodban!`,
    streamId: params.stream.id,
    isRead: false,
    createdAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return giftId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `liveStreams/${params.stream.id}/gifts/${giftId}`);
  }
}

export async function adminStopLiveStream(params: {
  streamId: string;
  reason: string;
}): Promise<void> {
  const cleanReason =
    params.reason.trim().slice(0, 300) || 'Az élő adást az adminisztráció leállította.';
  try {
    await updateDoc(doc(db, 'liveStreams', params.streamId), {
      status: 'stopped_by_admin',
      stopReason: cleanReason,
      endedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await sendAdminStopBroadcastSignal(params.streamId, cleanReason);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `liveStreams/${params.streamId}`);
  }
}

export async function adminToggleFeaturedLiveStream(
  streamId: string,
  isFeatured: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'liveStreams', streamId), {
      isFeatured,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `liveStreams/${streamId}`);
  }
}

export async function adminSaveLivePermission(params: {
  targetProfile: PublicProfile;
  canGoLive: boolean;
  isMinorRestricted: boolean;
  ageConfirmed18Plus: boolean;
  revokedReason: string;
  adminEmail: string;
}): Promise<void> {
  const cleanReason = params.revokedReason.trim().slice(0, 300);
  try {
    await setDoc(doc(db, 'livePermissions', params.targetProfile.uid), {
      userId: params.targetProfile.uid,
      username: params.targetProfile.username.slice(0, 40),
      displayName: params.targetProfile.displayName.slice(0, 50),
      canGoLive: params.isMinorRestricted ? false : params.canGoLive,
      ageConfirmed18Plus: params.ageConfirmed18Plus,
      isMinorRestricted: params.isMinorRestricted,
      ...(cleanReason ? { revokedReason: cleanReason } : {}),
      updatedBy: params.adminEmail.slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `livePermissions/${params.targetProfile.uid}`);
  }
}

export async function adminSaveHoEloSettings(params: {
  isLiveEnabled: boolean;
  requireAdminApprovalToStream: boolean;
  disabledMessage: string;
  ownerEmail: string;
}): Promise<void> {
  try {
    await setDoc(doc(db, 'liveSettings', 'global'), {
      isLiveEnabled: params.isLiveEnabled,
      requireAdminApprovalToStream: params.requireAdminApprovalToStream,
      disabledMessage: params.disabledMessage.trim().slice(0, 300),
      updatedByEmail: params.ownerEmail.trim().slice(0, 160),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'liveSettings/global');
  }
}







