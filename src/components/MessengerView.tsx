import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Crown,
  Film,
  Image as ImageIcon,
  Inbox,
  LogOut,
  Mail,
  MessageSquarePlus,
  MessagesSquare,
  PauseCircle,
  Plus,
  Reply,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Smile,
  Snowflake,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ASSET_IMAGES } from '../data/defaults';
import { db } from '../lib/firebase';
import {
  createGroupChat,
  deleteGroupChat,
  deleteGroupMessage,
  inviteMembersToGroup,
  leaveGroupChat,
  markGroupAsRead,
  markOwnerDirectThreadReadByUser,
  removeGroupMember,
  respondToGroupInvite,
  sendGroupMessage,
  sendUserDirectMessageToOwner,
  toggleGroupMemberAdmin,
  toggleMessageReaction,
  updateGroupSettings,
  uploadMediaFile,
} from '../services/hotiktokService';
import {
  GroupChat,
  GroupMember,
  GroupMembership,
  GroupMessage,
  MessageReaction,
  OwnerDirectMessage,
  OwnerDirectThread,
  PublicProfile,
  UserPresence,
} from '../types';

interface MessengerViewProps {
  currentUserProfile: PublicProfile | null;
  isPlatformAdmin: boolean;
  isOwner?: boolean;
  messagingPaused?: boolean;
  pauseNotice?: string;
  userEmail?: string;
  directThread?: OwnerDirectThread | null;
  openDirectChatInitial?: boolean;
  onClearOpenDirectChat?: () => void;
  onOpenAdminMessages?: () => void;
  memberships: GroupMembership[];
  presenceMap: Map<string, UserPresence>;
  registeredProfiles: PublicProfile[];
  followingIds: Set<string>;
  followerIds: Set<string>;
  onOpenAuth: () => void;
  onOpenProfile: (uid: string) => void;
  onNotifyToast: (msg: string) => void;
}

type MessengerTab = 'conversations' | 'myGroups' | 'create' | 'requests';
type RoomDrawerTab = 'members' | 'invite' | 'settings' | null;

const REACTION_EMOJIS = ['❤️', '❄️', '🎅', '😂', '👍', '🔥'];

const GROUP_AVATAR_PRESETS = [
  { label: 'Mikulás', url: ASSET_IMAGES.santaWelcome },
  { label: 'Szaloncukor', url: ASSET_IMAGES.szaloncukor },
  { label: 'Bejgli', url: ASSET_IMAGES.beigli },
  { label: 'Szánkó', url: ASSET_IMAGES.szanko },
  { label: 'Forralt bor', url: ASSET_IMAGES.forraltbor },
  { label: 'Téli táj', url: ASSET_IMAGES.profileCover },
];

function getTimestampMillis(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object' && ts !== null) {
    const maybe = ts as { seconds?: number; toMillis?: () => number };
    if (typeof maybe.toMillis === 'function') return maybe.toMillis();
    if (typeof maybe.seconds === 'number') return maybe.seconds * 1000;
  }
  return 0;
}

function formatMessageTime(ts: unknown): string {
  const ms = getTimestampMillis(ts);
  if (!ms) return 'Most';
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function isUserCurrentlyOnline(presence: UserPresence | undefined, nowMs: number): boolean {
  if (!presence || !presence.isOnline) return false;
  const seenMs = getTimestampMillis(presence.lastSeenAt);
  if (!seenMs) return true;
  return nowMs - seenMs < 70000;
}

export function MessengerView({
  currentUserProfile,
  isPlatformAdmin,
  isOwner = false,
  messagingPaused = false,
  pauseNotice = '',
  userEmail = '',
  directThread = null,
  openDirectChatInitial = false,
  onClearOpenDirectChat,
  onOpenAdminMessages,
  memberships,
  presenceMap,
  registeredProfiles,
  followingIds,
  followerIds,
  onOpenAuth,
  onOpenProfile,
  onNotifyToast,
}: MessengerViewProps) {
  const [activeTab, setActiveTab] = useState<MessengerTab>('conversations');
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [isOwnerDmOpen, setIsOwnerDmOpen] = useState(false);
  const [ownerDmMessages, setOwnerDmMessages] = useState<OwnerDirectMessage[]>([]);
  const [ownerDmText, setOwnerDmText] = useState('');
  const [sendingOwnerDm, setSendingOwnerDm] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Active room live state
  const [activeGroup, setActiveGroup] = useState<GroupChat | null>(null);
  const [groupMembers, setGroupMembers] = useState<GroupMember[]>([]);
  const [messages, setMessages] = useState<GroupMessage[]>([]);
  const [reactions, setReactions] = useState<MessageReaction[]>([]);
  const [roomDrawer, setRoomDrawer] = useState<RoomDrawerTab>(null);

  // Composer state
  const [composerText, setComposerText] = useState('');
  const [replyTo, setReplyTo] = useState<{
    id: string;
    senderDisplayName: string;
    previewText: string;
  } | null>(null);
  const [pendingMedia, setPendingMedia] = useState<{
    url: string;
    mediaType: 'image' | 'video';
    name: string;
  } | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [sendingMsg, setSendingMsg] = useState(false);
  const [reactionPickerMsgId, setReactionPickerMsgId] = useState<string | null>(null);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  // Create group form state
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupAvatar, setNewGroupAvatar] = useState(ASSET_IMAGES.santaWelcome);
  const [selectedInviteeIds, setSelectedInviteeIds] = useState<Set<string>>(new Set());
  const [inviteeSearch, setInviteeSearch] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [uploadingGroupAvatar, setUploadingGroupAvatar] = useState(false);

  // Room settings & invite extra state
  const [editGroupName, setEditGroupName] = useState('');
  const [editGroupDesc, setEditGroupDesc] = useState('');
  const [editGroupAvatar, setEditGroupAvatar] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);
  const [extraInviteIds, setExtraInviteIds] = useState<Set<string>>(new Set());
  const [sendingInvites, setSendingInvites] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const ownerDmEndRef = useRef<HTMLDivElement | null>(null);

  // Refresh online timer every 15s
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(id);
  }, []);

  // Handle deep-link to Owner Direct Chat (e.g. from Notifications)
  useEffect(() => {
    if (openDirectChatInitial) {
      setActiveTab('conversations');
      setSelectedGroupId(null);
      setIsOwnerDmOpen(true);
      onClearOpenDirectChat?.();
    }
  }, [openDirectChatInitial, onClearOpenDirectChat]);

  const activeMemberships = useMemo(() => {
    return [...memberships]
      .filter((m) => m.status === 'active')
      .sort((a, b) => getTimestampMillis(b.lastMessageAt || b.updatedAt) - getTimestampMillis(a.lastMessageAt || a.updatedAt));
  }, [memberships]);

  const myAdminGroups = useMemo(() => {
    return activeMemberships.filter((m) => m.role === 'admin');
  }, [activeMemberships]);

  const inviteRequests = useMemo(() => {
    return [...memberships]
      .filter((m) => m.status === 'invited')
      .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
  }, [memberships]);

  const filteredConversations = useMemo(() => {
    const source = activeTab === 'myGroups' ? myAdminGroups : activeMemberships;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return source;
    return source.filter(
      (m) =>
        m.groupName.toLowerCase().includes(q) ||
        (m.lastMessageText || '').toLowerCase().includes(q)
    );
  }, [activeTab, myAdminGroups, activeMemberships, searchQuery]);

  const selectedMembership = useMemo(
    () => activeMemberships.find((m) => m.groupId === selectedGroupId) || null,
    [activeMemberships, selectedGroupId]
  );

  // Auto-select first active group on desktop if none selected yet
  useEffect(() => {
    if (!selectedGroupId && !isOwnerDmOpen && activeMemberships.length > 0 && window.innerWidth >= 1024) {
      setSelectedGroupId(activeMemberships[0].groupId);
    } else if (selectedGroupId && !activeMemberships.some((m) => m.groupId === selectedGroupId)) {
      setSelectedGroupId(null);
    }
  }, [activeMemberships, selectedGroupId, isOwnerDmOpen]);

  // Real-time listeners for currently opened active group
  useEffect(() => {
    if (!currentUserProfile || !selectedGroupId || !selectedMembership) {
      setActiveGroup(null);
      setGroupMembers([]);
      setMessages([]);
      setReactions([]);
      return;
    }

    const unsubGroup = onSnapshot(
      doc(db, 'groups', selectedGroupId),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Omit<GroupChat, 'id'>;
          setActiveGroup({ id: snap.id, ...data });
          setEditGroupName(data.name || '');
          setEditGroupDesc(data.description || '');
          setEditGroupAvatar(data.avatarUrl || '');
        } else {
          setActiveGroup(null);
        }
      },
      () => {}
    );

    const unsubMembers = onSnapshot(
      collection(db, 'groups', selectedGroupId, 'members'),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as GroupMember);
        list.sort((a, b) => {
          if (a.role !== b.role) return a.role === 'admin' ? -1 : 1;
          return a.displayName.localeCompare(b.displayName, 'hu');
        });
        setGroupMembers(list);
      },
      () => {}
    );

    const unsubMessages = onSnapshot(
      query(collection(db, 'groups', selectedGroupId, 'messages'), orderBy('createdAt', 'asc')),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<GroupMessage, 'id'>),
        }));
        setMessages(list);
      },
      () => {}
    );

    const unsubReactions = onSnapshot(
      collection(db, 'groups', selectedGroupId, 'reactions'),
      (snap) => {
        setReactions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MessageReaction, 'id'>) }))
        );
      },
      () => {}
    );

    return () => {
      unsubGroup();
      unsubMembers();
      unsubMessages();
      unsubReactions();
    };
  }, [currentUserProfile, selectedGroupId, selectedMembership]);

  // Mark group as read whenever opening or receiving new messages
  useEffect(() => {
    if (!currentUserProfile || !selectedGroupId || !selectedMembership) return;
    const latestMsg = messages[messages.length - 1];
    if (selectedMembership.unreadCount > 0 || latestMsg) {
      void markGroupAsRead(selectedGroupId, currentUserProfile.uid, latestMsg?.id);
    }
  }, [currentUserProfile, selectedGroupId, selectedMembership?.unreadCount, messages.length]);

  // Real-time 1-on-1 messages with HóTikTok Owner
  useEffect(() => {
    if (!currentUserProfile || !isOwnerDmOpen) {
      setOwnerDmMessages([]);
      return;
    }

    const unsub = onSnapshot(
      query(
        collection(db, 'ownerDirectThreads', currentUserProfile.uid, 'messages'),
        orderBy('createdAt', 'asc')
      ),
      (snap) => {
        setOwnerDmMessages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OwnerDirectMessage, 'id'>),
          }))
        );
      },
      () => setOwnerDmMessages([])
    );

    return () => unsub();
  }, [currentUserProfile?.uid, isOwnerDmOpen]);

  // Mark owner replies as read when user views the Owner DM thread
  useEffect(() => {
    if (!currentUserProfile || !isOwnerDmOpen || !directThread) return;
    const hasUnread =
      directThread.unreadForUser > 0 ||
      ownerDmMessages.some((m) => m.senderRole === 'owner' && !m.isReadByUser);
    if (hasUnread) {
      void markOwnerDirectThreadReadByUser(directThread, ownerDmMessages);
    }
  }, [
    currentUserProfile?.uid,
    isOwnerDmOpen,
    directThread?.unreadForUser,
    ownerDmMessages.length,
  ]);

  useEffect(() => {
    if (isOwnerDmOpen) {
      ownerDmEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [ownerDmMessages.length, isOwnerDmOpen]);

  // Auto-scroll to bottom on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedGroupId]);

  const onlineUsersList = useMemo(() => {
    return Array.from(presenceMap.values()).filter(
      (p) => p.uid !== currentUserProfile?.uid && isUserCurrentlyOnline(p, nowMs)
    );
  }, [presenceMap, currentUserProfile?.uid, nowMs]);

  // Candidate users to invite (followers, following, and other registered users)
  const friendAndCommunityCandidates = useMemo(() => {
    if (!currentUserProfile) return [];
    const others = registeredProfiles.filter((p) => p.uid !== currentUserProfile.uid && !p.isBanned);
    return [...others].sort((a, b) => {
      const aFriend = followingIds.has(a.uid) || followerIds.has(a.uid) ? 1 : 0;
      const bFriend = followingIds.has(b.uid) || followerIds.has(b.uid) ? 1 : 0;
      if (aFriend !== bFriend) return bFriend - aFriend;
      return a.displayName.localeCompare(b.displayName, 'hu');
    });
  }, [registeredProfiles, currentUserProfile, followingIds, followerIds]);

  const filteredCreateCandidates = useMemo(() => {
    const q = inviteeSearch.trim().toLowerCase();
    if (!q) return friendAndCommunityCandidates;
    return friendAndCommunityCandidates.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q)
    );
  }, [friendAndCommunityCandidates, inviteeSearch]);

  // Reactions grouped by messageId -> list of reactions (must stay above early return!)
  const reactionsByMessage = useMemo(() => {
    const map = new Map<string, MessageReaction[]>();
    for (const r of reactions) {
      const list = map.get(r.messageId) || [];
      list.push(r);
      map.set(r.messageId, list);
    }
    return map;
  }, [reactions]);

  if (!currentUserProfile) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <div className="rounded-3xl border border-sky-200/25 bg-gradient-to-br from-[#0b234d]/95 via-[#081734]/95 to-[#061128]/95 p-8 sm:p-10 text-center space-y-5 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-sky-300/15 border border-sky-200/30 flex items-center justify-center mx-auto">
            <MessagesSquare className="w-8 h-8 text-sky-200" />
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              HóTikTok Messenger
            </h2>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              Jelentkezz be a saját fiókodba, hogy egyedi jegeskék-ezüst csoportos beszélgetéseket hozz létre, meghívd a barátaidat és élőben csevegj a közösséggel!
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAuth}
            className="min-h-[48px] px-7 rounded-xl bg-gradient-to-r from-sky-300 to-slate-200 hover:from-sky-200 hover:to-white text-slate-950 font-bold text-sm shadow-lg transition-all"
          >
            Bejelentkezés / Regisztráció
          </button>
        </div>
      </div>
    );
  }

  const currentMemberRecord = groupMembers.find((m) => m.uid === currentUserProfile.uid);
  const isGroupAdmin =
    currentMemberRecord?.role === 'admin' ||
    activeGroup?.creatorId === currentUserProfile.uid ||
    isPlatformAdmin;
  const activeGroupMembers = groupMembers.filter((m) => m.status === 'active');
  const onlineMembersCount = activeGroupMembers.filter((m) =>
    m.uid === currentUserProfile.uid
      ? true
      : isUserCurrentlyOnline(presenceMap.get(m.uid), nowMs)
  ).length;

  const existingMemberUids = new Set(groupMembers.map((m) => m.uid));
  const invitableCandidates = friendAndCommunityCandidates.filter(
    (u) => !existingMemberUids.has(u.uid)
  );

  const handleUploadGroupAvatar = async (file: File, mode: 'create' | 'edit') => {
    setUploadingGroupAvatar(true);
    try {
      const res = await uploadMediaFile(file);
      if (res.mediaType !== 'image') {
        onNotifyToast('Csoport profilképként kérjük képet (JPG, PNG, WEBP) válassz!');
        return;
      }
      if (mode === 'create') setNewGroupAvatar(res.url);
      else setEditGroupAvatar(res.url);
      onNotifyToast('Csoport profilkép feltöltve!');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Képfeltöltés sikertelen.');
    } finally {
      setUploadingGroupAvatar(false);
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newGroupName.trim().length < 2) {
      onNotifyToast('Adj meg legalább 2 karakteres csoportnevet!');
      return;
    }
    setCreatingGroup(true);
    try {
      const invitees = friendAndCommunityCandidates.filter((u) =>
        selectedInviteeIds.has(u.uid)
      );
      const createdId = await createGroupChat({
        creator: currentUserProfile,
        name: newGroupName,
        description: newGroupDesc,
        avatarUrl: newGroupAvatar,
        invitees,
      });
      setNewGroupName('');
      setNewGroupDesc('');
      setNewGroupAvatar(ASSET_IMAGES.santaWelcome);
      setSelectedInviteeIds(new Set());
      setActiveTab('conversations');
      setSelectedGroupId(createdId);
      onNotifyToast(
        invitees.length > 0
          ? `Csoport létrehozva és ${invitees.length} meghívó elküldve!`
          : 'Csoport sikeresen létrehozva!'
      );
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Nem sikerült létrehozni a csoportot.');
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleUploadAttachment = async (file: File, expected: 'image' | 'video') => {
    setUploadingMedia(true);
    try {
      const res = await uploadMediaFile(file);
      if (res.mediaType !== expected) {
        onNotifyToast(
          expected === 'image'
            ? 'Kérjük képfájlt válassz (JPG, PNG, WEBP)!'
            : 'Kérjük videófájlt válassz (MP4, WEBM, MOV)!'
        );
        return;
      }
      setPendingMedia({ url: res.url, mediaType: res.mediaType, name: file.name });
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Csatolmány feltöltése sikertelen.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (messagingPaused && !isOwner) {
      onNotifyToast(pauseNotice || 'Az üzenetküldés jelenleg szünetel.');
      return;
    }
    if (!activeGroup || sendingMsg) return;
    if (!composerText.trim() && !pendingMedia) return;

    setSendingMsg(true);
    try {
      await sendGroupMessage({
        group: activeGroup,
        sender: currentUserProfile,
        activeMembers: activeGroupMembers,
        text: composerText,
        mediaUrl: pendingMedia?.url,
        mediaType: pendingMedia ? pendingMedia.mediaType : 'none',
        replyTo: replyTo,
      });
      setComposerText('');
      setReplyTo(null);
      setPendingMedia(null);
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Üzenet küldése sikertelen.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !isGroupAdmin) return;
    setSavingSettings(true);
    try {
      await updateGroupSettings({
        groupId: activeGroup.id,
        name: editGroupName,
        description: editGroupDesc,
        avatarUrl: editGroupAvatar,
        allMembers: groupMembers,
      });
      onNotifyToast('Csoportbeállítások elmentve!');
      setRoomDrawer(null);
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Beállítások mentése sikertelen.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSendExtraInvites = async () => {
    if (!activeGroup || extraInviteIds.size === 0) return;
    setSendingInvites(true);
    try {
      const invitees = invitableCandidates.filter((u) => extraInviteIds.has(u.uid));
      const count = await inviteMembersToGroup({
        group: activeGroup,
        inviter: currentUserProfile,
        invitees,
        existingMemberUids,
      });
      setExtraInviteIds(new Set());
      setRoomDrawer('members');
      onNotifyToast(`${count} felhasználó meghívva a csoportba!`);
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Meghívás sikertelen.');
    } finally {
      setSendingInvites(false);
    }
  };

  const handleSendOwnerDm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserProfile || sendingOwnerDm || !ownerDmText.trim()) return;
    setSendingOwnerDm(true);
    try {
      await sendUserDirectMessageToOwner({
        profile: currentUserProfile,
        email: userEmail,
        existingThread: directThread,
        text: ownerDmText,
      });
      setOwnerDmText('');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Üzenet küldése sikertelen.');
    } finally {
      setSendingOwnerDm(false);
    }
  };

  const totalConversationsUnread =
    activeMemberships.reduce((acc, m) => acc + (m.unreadCount || 0), 0) +
    (directThread?.unreadForUser || 0);

  const showOwnerCardInSearch =
    activeTab === 'conversations' &&
    (!searchQuery.trim() ||
      'hótiktok tulajdonos krisztofer admin üzenet'.includes(searchQuery.trim().toLowerCase()) ||
      (directThread?.lastMessageText || '').toLowerCase().includes(searchQuery.trim().toLowerCase()));

  const showMobileRoom = Boolean(
    (selectedGroupId || isOwnerDmOpen) && activeTab !== 'create' && activeTab !== 'requests'
  );

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 pt-3 pb-20 sm:pb-8">
      {/* Bespoke Ice-Blue & Silver Messenger Top Header */}
      <div className="rounded-2xl border border-sky-200/20 bg-gradient-to-r from-[#0a224a]/95 via-[#0d2b5b]/90 to-[#091c3e]/95 px-4 sm:px-6 py-4 mb-4 shadow-xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-sky-300/30 to-slate-200/20 border border-sky-200/35 flex items-center justify-center shrink-0">
              <Snowflake className="w-5 h-5 text-sky-200" />
            </div>
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-white via-sky-100 to-slate-300">
                HóTikTok Messenger
              </h1>
              <p className="text-xs text-sky-200/80">
                Jegeskék és ezüst csoportos beszélgetések · Online: {onlineUsersList.length + 1} fő
              </p>
            </div>
          </div>

          {/* 4 Required Messenger Sections */}
          <div className="grid grid-cols-2 sm:flex items-center gap-1.5 p-1 rounded-xl bg-[#040e21]/85 border border-sky-200/20">
            <button
              type="button"
              onClick={() => setActiveTab('conversations')}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'conversations'
                  ? 'bg-gradient-to-r from-sky-300 to-slate-200 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <MessagesSquare className="w-4 h-4" />
              <span>Beszélgetések</span>
              {totalConversationsUnread > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-sky-500 text-white text-[10px] font-mono tabular-nums">
                  {totalConversationsUnread}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('myGroups')}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'myGroups'
                  ? 'bg-gradient-to-r from-sky-300 to-slate-200 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Crown className="w-4 h-4" />
              <span>Csoportjaim ({myAdminGroups.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('create');
                setSelectedGroupId(null);
              }}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'create'
                  ? 'bg-gradient-to-r from-sky-300 to-slate-200 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <MessageSquarePlus className="w-4 h-4" />
              <span>Új csoport létrehozása</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveTab('requests');
                setSelectedGroupId(null);
              }}
              className={`min-h-[40px] px-3.5 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                activeTab === 'requests'
                  ? 'bg-gradient-to-r from-sky-300 to-slate-200 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Inbox className="w-4 h-4" />
              <span>Üzenetkérelmek</span>
              {inviteRequests.length > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-mono tabular-nums">
                  {inviteRequests.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Live Online Community Strip */}
        <div className="mt-3 pt-3 border-t border-sky-200/15 flex items-center gap-3 overflow-x-auto no-scrollbar">
          <span className="text-[11px] font-semibold text-sky-200/90 whitespace-nowrap shrink-0 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Elérhető most:
          </span>
          <div className="flex items-center gap-2 shrink-0 px-2.5 py-1 rounded-lg bg-[#051229]/80 border border-sky-200/20">
            <div className="relative">
              <img
                src={currentUserProfile.avatarUrl || ASSET_IMAGES.santaWelcome}
                alt={currentUserProfile.displayName}
                className="w-6 h-6 rounded-full object-cover"
              />
              <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#051229]" />
            </div>
            <span className="text-xs font-semibold text-white whitespace-nowrap">Te (Online)</span>
          </div>
          {onlineUsersList.map((u) => (
            <button
              key={u.uid}
              type="button"
              onClick={() => onOpenProfile(u.uid)}
              className="flex items-center gap-2 shrink-0 px-2.5 py-1 rounded-lg bg-[#051229]/65 border border-sky-200/15 hover:border-sky-200/45 transition-colors"
            >
              <div className="relative">
                <img
                  src={u.avatarUrl || ASSET_IMAGES.profileCover}
                  alt={u.displayName}
                  className="w-6 h-6 rounded-full object-cover"
                />
                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#051229]" />
              </div>
              <span className="text-xs text-slate-200 whitespace-nowrap">{u.displayName}</span>
            </button>
          ))}
        </div>
      </div>

      {/* SECTION: CREATE NEW GROUP */}
      {activeTab === 'create' && (
        <div className="max-w-3xl mx-auto rounded-3xl border border-sky-200/25 bg-gradient-to-b from-[#0a2147]/95 to-[#06132b]/95 p-5 sm:p-8 shadow-2xl">
          <div className="flex items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                Új karácsonyi csoport létrehozása
              </h2>
              <p className="text-xs sm:text-sm text-sky-200/80 mt-0.5">
                Adj meg csoportnevet, profilképet, bemutatkozást, és hívd meg a követőidet vagy barátaidat!
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('conversations')}
              className="min-h-[40px] px-3.5 rounded-xl border border-sky-200/25 text-xs font-semibold text-slate-200 hover:text-white"
            >
              Mégse
            </button>
          </div>

          <form onSubmit={(e) => void handleCreateGroup(e)} className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
              {/* Group Avatar Preview + Upload + Presets */}
              <div className="sm:col-span-4 space-y-3">
                <div className="aspect-square max-w-[160px] mx-auto rounded-2xl overflow-hidden border-2 border-sky-200/35 bg-[#040e21] shadow-lg">
                  <img
                    src={newGroupAvatar}
                    alt="Csoport profilkép"
                    className="w-full h-full object-cover"
                  />
                </div>
                <label className="w-full min-h-[42px] px-3 rounded-xl bg-sky-300/15 hover:bg-sky-300/25 border border-sky-200/30 text-xs font-bold text-sky-100 flex items-center justify-center gap-2 cursor-pointer transition-colors">
                  <Upload className="w-4 h-4" />
                  <span>{uploadingGroupAvatar ? 'Feltöltés...' : 'Saját kép feltöltése'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadGroupAvatar(f, 'create');
                    }}
                  />
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {GROUP_AVATAR_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() => setNewGroupAvatar(p.url)}
                      className={`rounded-lg overflow-hidden border h-11 transition-all ${
                        newGroupAvatar === p.url
                          ? 'border-sky-300 ring-2 ring-sky-300/50'
                          : 'border-sky-200/15 opacity-75 hover:opacity-100'
                      }`}
                      title={p.label}
                    >
                      <img src={p.url} alt={p.label} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Group Name & Description */}
              <div className="sm:col-span-8 space-y-4">
                <div>
                  <label className="block text-xs font-bold text-sky-200 mb-1.5">
                    Csoport neve *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={60}
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="pl. Szaloncukor Kommandó 2026"
                    className="w-full min-h-[44px] px-4 rounded-xl bg-[#040e21]/90 border border-sky-200/25 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-300"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-sky-200 mb-1.5">
                    Bemutatkozás
                  </label>
                  <textarea
                    rows={3}
                    maxLength={240}
                    value={newGroupDesc}
                    onChange={(e) => setNewGroupDesc(e.target.value)}
                    placeholder="Írd le, miről szól a csoportotok..."
                    className="w-full p-3.5 rounded-xl bg-[#040e21]/90 border border-sky-200/25 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-300 resize-none"
                  />
                </div>
              </div>
            </div>

            {/* Invite Followers & Friends */}
            <div className="rounded-2xl border border-sky-200/20 bg-[#05132b]/85 p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-white">
                    Követők és barátok meghívása ({selectedInviteeIds.size} kiválasztva)
                  </h3>
                  <p className="text-xs text-slate-400">
                    A meghívottak az Üzenetkérelmek között fogadhatják el a csatlakozást.
                  </p>
                </div>
                <div className="relative w-full sm:w-56">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={inviteeSearch}
                    onChange={(e) => setInviteeSearch(e.target.value)}
                    placeholder="Tag keresése..."
                    className="w-full min-h-[38px] pl-9 pr-3 rounded-lg bg-[#040e21] border border-sky-200/20 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-300"
                  />
                </div>
              </div>

              {filteredCreateCandidates.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">
                  Még nincs más regisztrált felhasználó a listában — a csoportot most is létrehozhatod, és később bármikor hívhatsz meg új tagokat!
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto pr-1">
                  {filteredCreateCandidates.map((u) => {
                    const selected = selectedInviteeIds.has(u.uid);
                    const isFriend = followingIds.has(u.uid) || followerIds.has(u.uid);
                    const online = isUserCurrentlyOnline(presenceMap.get(u.uid), nowMs);
                    return (
                      <button
                        key={u.uid}
                        type="button"
                        onClick={() => {
                          setSelectedInviteeIds((prev) => {
                            const next = new Set(prev);
                            if (next.has(u.uid)) next.delete(u.uid);
                            else next.add(u.uid);
                            return next;
                          });
                        }}
                        className={`min-h-[52px] p-2.5 rounded-xl border flex items-center justify-between gap-2.5 text-left transition-all ${
                          selected
                            ? 'bg-sky-300/20 border-sky-300 text-white'
                            : 'bg-[#040e21]/75 border-sky-200/15 text-slate-200 hover:border-sky-200/40'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            <img
                              src={u.avatarUrl || ASSET_IMAGES.profileCover}
                              alt={u.displayName}
                              className="w-9 h-9 rounded-full object-cover"
                            />
                            {online && (
                              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#040e21]" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-white truncate">{u.displayName}</p>
                            <p className="text-[11px] text-slate-400 truncate">
                              @{u.username} {isFriend ? '· Barát / Követő' : ''}
                            </p>
                          </div>
                        </div>
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                            selected ? 'bg-sky-300 text-slate-950' : 'border border-sky-200/30 text-transparent'
                          }`}
                        >
                          <Check className="w-4 h-4" />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={creatingGroup || uploadingGroupAvatar}
              className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-sky-300 to-slate-200 hover:from-sky-200 hover:to-white text-slate-950 font-extrabold text-sm shadow-lg disabled:opacity-50 transition-all"
            >
              {creatingGroup ? 'Csoport létrehozása...' : 'Csoport létrehozása és meghívók küldése'}
            </button>
          </form>
        </div>
      )}

      {/* SECTION: MESSAGE REQUESTS (Üzenetkérelmek) */}
      {activeTab === 'requests' && (
        <div className="max-w-4xl mx-auto space-y-4">
          <div className="rounded-2xl border border-sky-200/20 bg-[#08193a]/90 p-5">
            <h2 className="font-display text-lg font-extrabold text-white">
              Üzenetkérelmek és csoportmeghívók
            </h2>
            <p className="text-xs text-sky-200/80 mt-0.5">
              Itt láthatod azokat a csoportos beszélgetéseket, ahová meghívtak téged.
            </p>
          </div>

          {inviteRequests.length === 0 ? (
            <div className="rounded-2xl border border-sky-200/15 bg-[#081734]/85 p-10 text-center space-y-3">
              <Inbox className="w-9 h-9 text-sky-300/70 mx-auto" />
              <p className="text-sm font-semibold text-white">Nincs függőben lévő üzenetkérelem</p>
              <p className="text-xs text-slate-400">
                Ha valaki meghív egy karácsonyi csoportba, itt fog megjelenni.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {inviteRequests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-2xl border border-sky-200/25 bg-gradient-to-br from-[#0b234d]/95 to-[#06132b]/95 p-5 flex flex-col justify-between gap-4 shadow-lg"
                >
                  <div className="flex items-start gap-3.5">
                    <img
                      src={req.groupAvatar || ASSET_IMAGES.santaWelcome}
                      alt={req.groupName}
                      className="w-14 h-14 rounded-2xl object-cover border border-sky-200/30 shrink-0"
                    />
                    <div className="min-w-0 space-y-1">
                      <h3 className="font-display text-base font-bold text-white truncate">
                        {req.groupName}
                      </h3>
                      <p className="text-xs text-sky-300 font-semibold">
                        Meghívó: {req.invitedByName || 'Csoportadmin'}
                      </p>
                      {req.groupDescription && (
                        <p className="text-xs text-slate-300 line-clamp-2">{req.groupDescription}</p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={async () => {
                        await respondToGroupInvite({
                          groupId: req.groupId,
                          user: currentUserProfile,
                          accept: true,
                        });
                        setActiveTab('conversations');
                        setSelectedGroupId(req.groupId);
                        onNotifyToast(`Csatlakoztál a(z) „${req.groupName}” csoporthoz!`);
                      }}
                      className="flex-1 min-h-[44px] rounded-xl bg-gradient-to-r from-sky-300 to-slate-200 hover:from-sky-200 hover:to-white text-slate-950 font-bold text-xs transition-all"
                    >
                      Elfogadás
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await respondToGroupInvite({
                          groupId: req.groupId,
                          user: currentUserProfile,
                          accept: false,
                        });
                        onNotifyToast('Meghívó elutasítva.');
                      }}
                      className="min-h-[44px] px-4 rounded-xl border border-rose-300/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 font-semibold text-xs transition-colors"
                    >
                      Elutasítás
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION: CONVERSATIONS & MY GROUPS (Card Deck + Ice-Silver Chat Workspace) */}
      {(activeTab === 'conversations' || activeTab === 'myGroups') && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* LEFT PANE: Distinct Conversation Cards */}
          <div
            className={`lg:col-span-4 space-y-3 ${
              showMobileRoom ? 'hidden lg:block' : 'block'
            }`}
          >
            <div className="relative">
              <Search className="w-4 h-4 text-sky-200/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Beszélgetés vagy csoport keresése..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#071838]/90 border border-sky-200/20 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-300"
              />
            </div>

            {/* Pinned Direct Message Card with Website Owner */}
            {showOwnerCardInSearch && (
              isOwner && onOpenAdminMessages ? (
                <button
                  type="button"
                  onClick={onOpenAdminMessages}
                  className="w-full text-left p-3.5 rounded-2xl border border-amber-300/40 bg-gradient-to-r from-amber-300/15 via-[#102956] to-sky-400/10 hover:border-amber-300 transition-all shadow-md"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-xl bg-amber-300/20 border border-amber-300/40 flex items-center justify-center shrink-0">
                      <Mail className="w-5 h-5 text-amber-300" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-display text-sm font-extrabold text-white truncate">
                        Tulajdonosi Üzenetközpont
                      </p>
                      <p className="text-xs text-amber-200/90 truncate">
                        Összes beérkezett felhasználói üzenet megnyitása
                      </p>
                    </div>
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsOwnerDmOpen(true);
                    setSelectedGroupId(null);
                    setRoomDrawer(null);
                  }}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all shadow-md ${
                    isOwnerDmOpen
                      ? 'bg-gradient-to-r from-amber-300/20 via-[#103063]/95 to-sky-300/15 border-amber-300/70'
                      : directThread && directThread.unreadForUser > 0
                      ? 'bg-[#0b234d]/95 border-rose-400/60 hover:border-rose-300'
                      : 'bg-[#08193a]/90 border-amber-300/25 hover:border-amber-300/55'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="relative shrink-0">
                      <img
                        src={ASSET_IMAGES.santaWelcome}
                        alt="HóTikTok Tulajdonos · Krisztofer"
                        className="w-12 h-12 rounded-xl object-cover border border-amber-300/40"
                      />
                      <span className="absolute -top-1 -right-1 w-5 h-5 rounded-md bg-amber-400 text-slate-950 flex items-center justify-center shadow">
                        <Mail className="w-3 h-3" />
                      </span>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display text-sm font-extrabold text-amber-200 truncate">
                          HóTikTok Tulajdonos · Krisztofer
                        </h3>
                        {directThread && (
                          <span className="text-[11px] font-mono tabular-nums text-sky-200/75 shrink-0">
                            {formatMessageTime(directThread.lastMessageAt || directThread.updatedAt)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-1">
                        <p className="text-xs text-slate-200 truncate">
                          {directThread
                            ? `${directThread.lastMessageSenderRole === 'user' ? 'Te: ' : 'Tulajdonos: '}${directThread.lastMessageText}`
                            : 'Írj közvetlen üzenetet a weboldal tulajdonosának!'}
                        </p>
                        {directThread && directThread.unreadForUser > 0 && (
                          <span className="px-1.5 py-0.5 rounded-md bg-rose-500 text-white text-[10px] font-extrabold font-mono tabular-nums shrink-0">
                            {directThread.unreadForUser}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </button>
              )
            )}

            {filteredConversations.length === 0 ? (
              <div className="rounded-2xl border border-sky-200/20 bg-[#08193a]/85 p-7 text-center space-y-4">
                <Snowflake className="w-8 h-8 text-sky-300 mx-auto" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-white">
                    {activeTab === 'myGroups'
                      ? 'Még nincs saját adminisztrált csoportod'
                      : 'Még nincs csoportos beszélgetésed'}
                  </p>
                  <p className="text-xs text-slate-300">
                    Hozz létre egy saját csoportot és hívd meg a barátaidat!
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('create')}
                  className="min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-sky-300 to-slate-200 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Új csoport létrehozása</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
                {filteredConversations.map((conv) => {
                  const isSelected = !isOwnerDmOpen && conv.groupId === selectedGroupId;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => {
                        setIsOwnerDmOpen(false);
                        setSelectedGroupId(conv.groupId);
                        setRoomDrawer(null);
                        setConfirmLeave(false);
                        setConfirmDelete(false);
                      }}
                      className={`w-full text-left p-3.5 rounded-2xl border transition-all shadow-md ${
                        isSelected
                          ? 'bg-gradient-to-r from-sky-300/25 via-[#103063]/95 to-slate-200/15 border-sky-300/70'
                          : 'bg-[#08193a]/85 border-sky-200/15 hover:border-sky-200/40 hover:bg-[#0b2149]/90'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="relative shrink-0">
                          <img
                            src={conv.groupAvatar || ASSET_IMAGES.santaWelcome}
                            alt={conv.groupName}
                            className="w-12 h-12 rounded-xl object-cover border border-sky-200/30"
                          />
                          {conv.role === 'admin' && (
                            <span
                              title="Csoportadminisztrátor"
                              className="absolute -top-1 -right-1 w-5 h-5 rounded-md bg-amber-400 text-slate-950 flex items-center justify-center shadow"
                            >
                              <Crown className="w-3 h-3" />
                            </span>
                          )}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-display text-sm font-bold text-white truncate">
                              {conv.groupName}
                            </h3>
                            <span className="text-[11px] font-mono tabular-nums text-sky-200/75 shrink-0">
                              {formatMessageTime(conv.lastMessageAt || conv.updatedAt)}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2 mt-1">
                            <p className="text-xs text-slate-300 truncate">
                              {conv.lastMessageSender ? `${conv.lastMessageSender}: ` : ''}
                              {conv.lastMessageText || 'Üzenet írása...'}
                            </p>
                            {conv.unreadCount > 0 && (
                              <span className="px-1.5 py-0.5 rounded-md bg-sky-300 text-slate-950 text-[10px] font-extrabold font-mono tabular-nums shrink-0">
                                {conv.unreadCount}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* RIGHT PANE: Owner Direct Chat OR Open Group Chat Window */}
          <div
            className={`lg:col-span-8 ${
              showMobileRoom ? 'block' : 'hidden lg:block'
            }`}
          >
            {isOwnerDmOpen ? (
              <div className="rounded-3xl border border-amber-300/35 bg-gradient-to-b from-[#091d42]/95 to-[#051024]/95 shadow-2xl overflow-hidden flex flex-col h-[74vh] sm:h-[72vh]">
                {/* Owner DM Header */}
                <div className="px-4 sm:px-5 py-3.5 border-b border-amber-300/20 bg-[#0b234d]/95 flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setIsOwnerDmOpen(false)}
                      aria-label="Vissza a beszélgetésekhez"
                      className="lg:hidden min-w-[40px] min-h-[40px] rounded-xl border border-sky-200/25 flex items-center justify-center text-sky-100 hover:bg-sky-300/15 shrink-0"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <img
                      src={ASSET_IMAGES.santaWelcome}
                      alt="HóTikTok Tulajdonos · Krisztofer"
                      className="w-10 h-10 rounded-xl object-cover border border-amber-300/45 shrink-0"
                    />
                    <div className="min-w-0">
                      <h2 className="font-display text-sm sm:text-base font-extrabold text-amber-200 truncate flex items-center gap-1.5">
                        <span>HóTikTok Tulajdonos · Krisztofer</span>
                      </h2>
                      <p className="text-[11px] text-sky-200/85 truncate">
                        Közvetlen, privát kapcsolat a weboldal tulajdonosával
                      </p>
                    </div>
                  </div>
                </div>

                {/* Owner DM Messages Stream */}
                <div className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-3.5">
                  {ownerDmMessages.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-2.5 text-slate-300 px-4">
                      <Mail className="w-9 h-9 text-amber-300/80" />
                      <p className="text-sm font-bold text-white">
                        Írj közvetlenül a HóTikTok tulajdonosának!
                      </p>
                      <p className="text-xs text-slate-400 max-w-sm">
                        Ha kérdésed, ötleted vagy visszajelzésed van Krisztofer felé, írj ide — válaszát itt a saját üzeneteid között fogod látni!
                      </p>
                    </div>
                  ) : (
                    ownerDmMessages.map((m) => {
                      const isOwn = m.senderRole === 'user';
                      return (
                        <div
                          key={m.id}
                          className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                        >
                          <div className="flex items-center gap-1.5 mb-1 px-1">
                            <span
                              className={`text-[11px] font-bold ${
                                isOwn ? 'text-sky-200' : 'text-amber-300'
                              }`}
                            >
                              {isOwn ? 'Te' : m.senderName}
                            </span>
                            <span className="text-[10px] font-mono text-slate-500">
                              {formatMessageTime(m.createdAt)}
                            </span>
                          </div>
                          <div
                            className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap shadow ${
                              isOwn
                                ? 'bg-gradient-to-br from-sky-300 to-slate-200 text-slate-950 font-medium rounded-br-sm'
                                : 'bg-gradient-to-br from-amber-300/20 to-[#0e2752] border border-amber-300/40 text-white rounded-bl-sm'
                            }`}
                          >
                            {m.text}
                          </div>
                          {isOwn && (
                            <span className="mt-1 px-1 text-[10px] text-slate-400 flex items-center gap-1">
                              {m.isReadByOwner ? (
                                <>
                                  <CheckCheck className="w-3 h-3 text-sky-300" />
                                  <span>Elolvasta a tulajdonos</span>
                                </>
                              ) : (
                                <>
                                  <Check className="w-3 h-3 text-slate-400" />
                                  <span>Elküldve</span>
                                </>
                              )}
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                  <div ref={ownerDmEndRef} />
                </div>

                {/* Owner DM Composer */}
                <form
                  onSubmit={(e) => void handleSendOwnerDm(e)}
                  className="p-3 sm:p-4 border-t border-sky-200/20 bg-[#081a3d]/95 flex items-center gap-2.5 shrink-0"
                >
                  <input
                    type="text"
                    maxLength={2000}
                    value={ownerDmText}
                    onChange={(e) => setOwnerDmText(e.target.value)}
                    placeholder="Írj közvetlen üzenetet a tulajdonosnak..."
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#040e21]/90 border border-sky-200/25 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-300"
                  />
                  <button
                    type="submit"
                    disabled={sendingOwnerDm || !ownerDmText.trim()}
                    className="min-w-[44px] min-h-[44px] px-4 rounded-xl bg-gradient-to-r from-amber-300 to-amber-200 hover:from-amber-200 hover:to-white text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 disabled:opacity-45 shrink-0 transition-all"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">
                      {sendingOwnerDm ? 'Küldés...' : 'Küldés'}
                    </span>
                  </button>
                </form>
              </div>
            ) : !selectedGroupId || !activeGroup ? (
              <div className="h-[68vh] rounded-3xl border border-sky-200/20 bg-gradient-to-br from-[#08193a]/90 to-[#051026]/90 flex flex-col items-center justify-center p-8 text-center space-y-4">
                <div className="w-16 h-16 rounded-2xl bg-sky-300/15 border border-sky-200/25 flex items-center justify-center">
                  <MessagesSquare className="w-8 h-8 text-sky-200" />
                </div>
                <h3 className="font-display text-xl font-bold text-white">
                  Válassz egy beszélgetést a bal oldali kártyák közül
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 max-w-md">
                  Küldj szöveges üzeneteket, fotókat és videókat, válaszolj közvetlenül mások üzeneteire, és nézd meg élőben, kik vannak online!
                </p>
              </div>
            ) : (
              <div className="rounded-3xl border border-sky-200/25 bg-gradient-to-b from-[#091d42]/95 to-[#051024]/95 shadow-2xl overflow-hidden flex flex-col h-[74vh] sm:h-[72vh]">
                {/* Custom Group Chat Header */}
                <div className="px-3.5 sm:px-5 py-3 border-b border-sky-200/20 bg-[#0b234d]/90 flex items-center justify-between gap-3 shrink-0">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedGroupId(null)}
                      aria-label="Vissza a beszélgetésekhez"
                      className="lg:hidden min-w-[40px] min-h-[40px] rounded-xl border border-sky-200/25 flex items-center justify-center text-sky-100 hover:bg-sky-300/15 shrink-0"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <img
                      src={activeGroup.avatarUrl || ASSET_IMAGES.santaWelcome}
                      alt={activeGroup.name}
                      className="w-10 h-10 rounded-xl object-cover border border-sky-200/35 shrink-0"
                    />
                    <div className="min-w-0">
                      <h2 className="font-display text-sm sm:text-base font-extrabold text-white truncate">
                        {activeGroup.name}
                      </h2>
                      <p className="text-[11px] text-sky-200/85 flex items-center gap-2 truncate">
                        <span>{activeGroupMembers.length} tag</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                          {onlineMembersCount} online
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Header Tools: Invite, Member List, Settings */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isGroupAdmin && (
                      <button
                        type="button"
                        onClick={() => setRoomDrawer(roomDrawer === 'invite' ? null : 'invite')}
                        className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                          roomDrawer === 'invite'
                            ? 'bg-sky-300 text-slate-950 border-sky-300'
                            : 'border-sky-200/25 text-sky-100 hover:bg-sky-300/15'
                        }`}
                        title="Tagok meghívása"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span className="hidden sm:inline">Meghívás</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setRoomDrawer(roomDrawer === 'members' ? null : 'members')}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                        roomDrawer === 'members'
                          ? 'bg-sky-300 text-slate-950 border-sky-300'
                          : 'border-sky-200/25 text-sky-100 hover:bg-sky-300/15'
                      }`}
                      title="Csoporttaglista"
                    >
                      <Users className="w-4 h-4" />
                      <span className="hidden sm:inline">Tagok</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRoomDrawer(roomDrawer === 'settings' ? null : 'settings')}
                      className={`min-h-[40px] px-3 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                        roomDrawer === 'settings'
                          ? 'bg-sky-300 text-slate-950 border-sky-300'
                          : 'border-sky-200/25 text-sky-100 hover:bg-sky-300/15'
                      }`}
                      title="Csoportbeállítások"
                    >
                      <Settings className="w-4 h-4" />
                      <span className="hidden sm:inline">Beállítások</span>
                    </button>
                  </div>
                </div>

                {/* Body Area: Message Stream + Optional Right Drawer (Members / Invite / Settings) */}
                <div className="flex-1 min-h-0 flex relative overflow-hidden">
                  {/* Message Stream + Composer */}
                  <div className="flex-1 flex flex-col min-w-0">
                    {/* Group bio strip if present */}
                    {activeGroup.description && (
                      <div className="px-4 py-2 bg-[#061530]/80 border-b border-sky-200/10 text-[11px] text-sky-200/80 truncate">
                        {activeGroup.description}
                      </div>
                    )}

                    {/* Messages List */}
                    <div className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-3.5">
                      {messages.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center space-y-2 text-slate-400">
                          <Snowflake className="w-8 h-8 text-sky-300/60" />
                          <p className="text-sm font-semibold text-white">
                            Még nincs üzenet ebben a csoportban
                          </p>
                          <p className="text-xs">Írj egy kedves karácsonyi köszöntőt elsőként!</p>
                        </div>
                      ) : (
                        messages.map((msg, idx) => {
                          const isOwn = msg.senderId === currentUserProfile.uid;
                          const msgReactions = reactionsByMessage.get(msg.id) || [];
                          const myReaction = msgReactions.find(
                            (r) => r.userId === currentUserProfile.uid
                          );

                          // Aggregate emoji counts
                          const emojiCounts = new Map<string, number>();
                          for (const r of msgReactions) {
                            emojiCounts.set(r.emoji, (emojiCounts.get(r.emoji) || 0) + 1);
                          }

                          // Compute read receipts for the last message (or own messages)
                          const isLastMessage = idx === messages.length - 1;
                          const msgTimeMs = getTimestampMillis(msg.createdAt);
                          const seenByOthers = isLastMessage
                            ? activeGroupMembers.filter(
                                (m) =>
                                  m.uid !== currentUserProfile.uid &&
                                  m.uid !== msg.senderId &&
                                  (m.lastReadMessageId === msg.id ||
                                    (msgTimeMs > 0 && getTimestampMillis(m.lastReadAt) >= msgTimeMs))
                              )
                            : [];

                          return (
                            <div
                              key={msg.id}
                              className={`flex flex-col ${isOwn ? 'items-end' : 'items-start'}`}
                            >
                              <div
                                className={`flex items-end gap-2 max-w-[88%] sm:max-w-[76%] ${
                                  isOwn ? 'flex-row-reverse' : 'flex-row'
                                }`}
                              >
                                {!isOwn && (
                                  <button
                                    type="button"
                                    onClick={() => onOpenProfile(msg.senderId)}
                                    className="shrink-0 mb-1"
                                  >
                                    <img
                                      src={msg.senderAvatar || ASSET_IMAGES.profileCover}
                                      alt={msg.senderDisplayName}
                                      className="w-7 h-7 rounded-full object-cover border border-sky-200/30"
                                    />
                                  </button>
                                )}

                                <div className="space-y-1 min-w-0">
                                  {!isOwn && (
                                    <p className="text-[11px] font-semibold text-sky-200/85 px-1">
                                      {msg.senderDisplayName}
                                    </p>
                                  )}

                                  <div
                                    className={`rounded-2xl px-3.5 py-2.5 border shadow-sm space-y-2 ${
                                      msg.isDeleted
                                        ? 'bg-[#06142d]/70 border-slate-500/25 text-slate-400 italic'
                                        : isOwn
                                        ? 'bg-gradient-to-br from-sky-300/25 via-[#133b7a]/95 to-[#0e2d5e]/95 border-sky-300/45 text-white'
                                        : 'bg-[#0a2147]/95 border-sky-200/20 text-slate-100'
                                    }`}
                                  >
                                    {/* Reply Quote */}
                                    {!msg.isDeleted && msg.replyToId && (
                                      <div className="px-2.5 py-1.5 rounded-lg bg-[#040e21]/70 border-l-2 border-sky-300 text-xs space-y-0.5">
                                        <p className="font-bold text-sky-200 text-[11px]">
                                          Válasz: {msg.replyToSender || 'Tag'}
                                        </p>
                                        <p className="text-slate-300 truncate max-w-[240px]">
                                          {msg.replyToText || 'Csatolmány'}
                                        </p>
                                      </div>
                                    )}

                                    {/* Image Attachment */}
                                    {!msg.isDeleted && msg.mediaType === 'image' && msg.mediaUrl && (
                                      <button
                                        type="button"
                                        onClick={() => setLightboxImageUrl(msg.mediaUrl!)}
                                        className="block rounded-xl overflow-hidden border border-sky-200/25 max-w-[260px]"
                                      >
                                        <img
                                          src={msg.mediaUrl}
                                          alt="Csatolt kép"
                                          className="w-full max-h-60 object-cover"
                                        />
                                      </button>
                                    )}

                                    {/* Video Attachment */}
                                    {!msg.isDeleted && msg.mediaType === 'video' && msg.mediaUrl && (
                                      <video
                                        src={msg.mediaUrl}
                                        controls
                                        playsInline
                                        preload="metadata"
                                        className="rounded-xl border border-sky-200/25 max-w-[280px] max-h-64 bg-black"
                                      />
                                    )}

                                    {/* Message Text */}
                                    {msg.text && (
                                      <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                                        {msg.text}
                                      </p>
                                    )}

                                    {/* Timestamp & Action Row */}
                                    <div className="flex items-center justify-between gap-3 pt-0.5">
                                      <span className="text-[10px] font-mono tabular-nums text-sky-200/65">
                                        {formatMessageTime(msg.createdAt)}
                                      </span>

                                      {!msg.isDeleted && (
                                        <div className="flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setReplyTo({
                                                id: msg.id,
                                                senderDisplayName: msg.senderDisplayName,
                                                previewText:
                                                  msg.text ||
                                                  (msg.mediaType === 'image'
                                                    ? '📷 Kép'
                                                    : '🎥 Videó'),
                                              })
                                            }
                                            title="Válasz"
                                            className="p-1 rounded hover:bg-sky-300/20 text-sky-200/80 hover:text-white"
                                          >
                                            <Reply className="w-3.5 h-3.5" />
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setReactionPickerMsgId(
                                                reactionPickerMsgId === msg.id ? null : msg.id
                                              )
                                            }
                                            title="Reakció"
                                            className="p-1 rounded hover:bg-sky-300/20 text-sky-200/80 hover:text-white"
                                          >
                                            <Smile className="w-3.5 h-3.5" />
                                          </button>
                                          {(isOwn || isGroupAdmin) && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                void deleteGroupMessage(activeGroup.id, msg.id)
                                              }
                                              title="Üzenet törlése"
                                              className="p-1 rounded hover:bg-rose-500/20 text-rose-300/75 hover:text-rose-200"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  {/* Emoji Reaction Picker Popover */}
                                  {reactionPickerMsgId === msg.id && !msg.isDeleted && (
                                    <div className="inline-flex items-center gap-1 p-1.5 rounded-xl bg-[#040e21] border border-sky-200/30 shadow-xl">
                                      {REACTION_EMOJIS.map((em) => (
                                        <button
                                          key={em}
                                          type="button"
                                          onClick={() => {
                                            void toggleMessageReaction({
                                              groupId: activeGroup.id,
                                              messageId: msg.id,
                                              user: currentUserProfile,
                                              emoji: em,
                                              currentEmoji: myReaction?.emoji,
                                            });
                                            setReactionPickerMsgId(null);
                                          }}
                                          className={`w-8 h-8 rounded-lg text-base flex items-center justify-center hover:bg-sky-300/20 ${
                                            myReaction?.emoji === em ? 'bg-sky-300/30' : ''
                                          }`}
                                        >
                                          {em}
                                        </button>
                                      ))}
                                    </div>
                                  )}

                                  {/* Displayed Reactions */}
                                  {emojiCounts.size > 0 && (
                                    <div className="flex flex-wrap items-center gap-1 px-1">
                                      {Array.from(emojiCounts.entries()).map(([em, count]) => (
                                        <button
                                          key={em}
                                          type="button"
                                          onClick={() =>
                                            void toggleMessageReaction({
                                              groupId: activeGroup.id,
                                              messageId: msg.id,
                                              user: currentUserProfile,
                                              emoji: em,
                                              currentEmoji: myReaction?.emoji,
                                            })
                                          }
                                          className={`px-2 py-0.5 rounded-lg border text-xs flex items-center gap-1 ${
                                            myReaction?.emoji === em
                                              ? 'bg-sky-300/25 border-sky-300 text-white'
                                              : 'bg-[#040e21]/80 border-sky-200/20 text-slate-200'
                                          }`}
                                        >
                                          <span>{em}</span>
                                          <span className="text-[10px] font-mono tabular-nums">
                                            {count}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  )}

                                  {/* Read Receipts (Olvasottsági visszajelzés) */}
                                  {isLastMessage && (
                                    <div className="px-1 flex items-center gap-1 text-[11px] text-sky-200/75">
                                      <CheckCheck className="w-3.5 h-3.5 text-sky-300" />
                                      <span>
                                        {seenByOthers.length > 0
                                          ? `Látta: ${seenByOthers
                                              .slice(0, 3)
                                              .map((s) => s.displayName)
                                              .join(', ')}${
                                              seenByOthers.length > 3
                                                ? ` +${seenByOthers.length - 3}`
                                                : ''
                                            }`
                                          : 'Elküldve'}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                      <div ref={messagesEndRef} />
                    </div>

                    {/* Message Composer + Attachment Upload */}
                    <form
                      onSubmit={(e) => void handleSendMessage(e)}
                      className="p-3 sm:p-4 border-t border-sky-200/20 bg-[#081a3d]/95 space-y-2.5 shrink-0"
                    >
                      {messagingPaused && !isOwner && (
                        <div className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-300/35 flex items-center gap-2.5 text-xs text-amber-100">
                          <PauseCircle className="w-4 h-4 text-amber-300 shrink-0" />
                          <span>
                            {pauseNotice ||
                              'Az üzenetküldés jelenleg szünetel karbantartás miatt.'}
                          </span>
                        </div>
                      )}
                      {replyTo && (
                        <div className="px-3 py-2 rounded-xl bg-[#040e21]/85 border border-sky-300/30 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[11px] font-bold text-sky-300">
                              Válasz {replyTo.senderDisplayName} üzenetére
                            </p>
                            <p className="text-xs text-slate-300 truncate">{replyTo.previewText}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setReplyTo(null)}
                            className="p-1 text-slate-400 hover:text-white"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                      {pendingMedia && (
                        <div className="px-3 py-2 rounded-xl bg-[#040e21]/85 border border-sky-300/35 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {pendingMedia.mediaType === 'image' ? (
                              <img
                                src={pendingMedia.url}
                                alt={pendingMedia.name}
                                className="w-10 h-10 rounded-lg object-cover shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-sky-300/20 flex items-center justify-center shrink-0">
                                <Film className="w-5 h-5 text-sky-200" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white truncate">
                                {pendingMedia.name}
                              </p>
                              <p className="text-[11px] text-sky-300">
                                {pendingMedia.mediaType === 'image' ? 'Kép csatolva' : 'Videó csatolva'}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setPendingMedia(null)}
                            className="p-1.5 text-slate-400 hover:text-white"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      )}

                      <div className="flex items-center gap-2">
                        <label
                          title="Kép küldése"
                          className="min-w-[42px] min-h-[42px] rounded-xl border border-sky-200/25 bg-[#040e21]/80 hover:bg-sky-300/15 text-sky-200 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                        >
                          <ImageIcon className="w-4 h-4" />
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleUploadAttachment(f, 'image');
                              e.target.value = '';
                            }}
                          />
                        </label>

                        <label
                          title="Videó küldése"
                          className="min-w-[42px] min-h-[42px] rounded-xl border border-sky-200/25 bg-[#040e21]/80 hover:bg-sky-300/15 text-sky-200 flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                        >
                          <Film className="w-4 h-4" />
                          <input
                            type="file"
                            accept="video/mp4,video/webm,video/quicktime"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleUploadAttachment(f, 'video');
                              e.target.value = '';
                            }}
                          />
                        </label>

                        <input
                          type="text"
                          maxLength={1000}
                          disabled={messagingPaused && !isOwner}
                          value={composerText}
                          onChange={(e) => setComposerText(e.target.value)}
                          placeholder={
                            messagingPaused && !isOwner
                              ? 'Üzenetküldés szüneteltetve...'
                              : uploadingMedia
                              ? 'Csatolmány feltöltése...'
                              : 'Írj üzenetet a csoportnak...'
                          }
                          className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#040e21]/90 border border-sky-200/25 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-300 disabled:opacity-50"
                        />

                        <button
                          type="submit"
                          disabled={
                            (messagingPaused && !isOwner) ||
                            sendingMsg ||
                            uploadingMedia ||
                            (!composerText.trim() && !pendingMedia)
                          }
                          className="min-w-[44px] min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-sky-300 to-slate-200 hover:from-sky-200 hover:to-white text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-45 shrink-0 transition-all"
                        >
                          <Send className="w-4 h-4" />
                          <span className="hidden sm:inline">Küldés</span>
                        </button>
                      </div>
                    </form>
                  </div>

                  {/* RIGHT DRAWER: Member List / Invite / Group Settings */}
                  {roomDrawer && (
                    <aside className="absolute inset-y-0 right-0 w-full sm:w-80 bg-[#061530]/98 backdrop-blur-xl border-l border-sky-200/25 z-20 flex flex-col">
                      <div className="px-4 py-3 border-b border-sky-200/20 flex items-center justify-between">
                        <h3 className="font-display text-sm font-extrabold text-white">
                          {roomDrawer === 'members'
                            ? `Csoporttaglista (${groupMembers.length})`
                            : roomDrawer === 'invite'
                            ? 'Tagok meghívása'
                            : 'Csoportbeállítások'}
                        </h3>
                        <button
                          type="button"
                          onClick={() => setRoomDrawer(null)}
                          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-sky-300/15"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex-1 overflow-y-auto p-4 space-y-4">
                        {/* DRAWER TAB: MEMBERS LIST */}
                        {roomDrawer === 'members' && (
                          <div className="space-y-2.5">
                            {groupMembers.map((m) => {
                              const online =
                                m.uid === currentUserProfile.uid
                                  ? true
                                  : isUserCurrentlyOnline(presenceMap.get(m.uid), nowMs);
                              const isSelf = m.uid === currentUserProfile.uid;
                              return (
                                <div
                                  key={m.uid}
                                  className="p-2.5 rounded-xl bg-[#040e21]/85 border border-sky-200/15 flex items-center justify-between gap-2"
                                >
                                  <button
                                    type="button"
                                    onClick={() => onOpenProfile(m.uid)}
                                    className="flex items-center gap-2.5 min-w-0 text-left"
                                  >
                                    <div className="relative shrink-0">
                                      <img
                                        src={m.avatarUrl || ASSET_IMAGES.profileCover}
                                        alt={m.displayName}
                                        className="w-9 h-9 rounded-full object-cover"
                                      />
                                      <span
                                        className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-[#040e21] ${
                                          online ? 'bg-emerald-400' : 'bg-slate-500'
                                        }`}
                                      />
                                    </div>
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-white truncate flex items-center gap-1">
                                        <span>{m.displayName}</span>
                                        {m.role === 'admin' && (
                                          <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                        )}
                                      </p>
                                      <p className="text-[11px] text-slate-400 truncate">
                                        {m.status === 'invited'
                                          ? 'Meghívva (függőben)'
                                          : online
                                          ? 'Online'
                                          : 'Offline'}
                                      </p>
                                    </div>
                                  </button>

                                  {isGroupAdmin && !isSelf && (
                                    <div className="flex items-center gap-1 shrink-0">
                                      {m.status === 'active' && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void toggleGroupMemberAdmin(
                                              activeGroup.id,
                                              m.uid,
                                              m.role !== 'admin'
                                            )
                                          }
                                          title={
                                            m.role === 'admin'
                                              ? 'Admin jog elvétele'
                                              : 'Csoportadminná tétel'
                                          }
                                          className={`p-1.5 rounded-lg border text-xs ${
                                            m.role === 'admin'
                                              ? 'border-amber-300/40 bg-amber-400/15 text-amber-300'
                                              : 'border-sky-200/20 text-slate-300 hover:text-white'
                                          }`}
                                        >
                                          <ShieldCheck className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      {m.uid !== activeGroup.creatorId && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            void removeGroupMember(activeGroup, m);
                                            onNotifyToast(`${m.displayName} eltávolítva a csoportból.`);
                                          }}
                                          title="Eltávolítás"
                                          className="p-1.5 rounded-lg border border-rose-300/30 text-rose-300 hover:bg-rose-500/20"
                                        >
                                          <UserMinus className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* DRAWER TAB: INVITE FRIENDS/FOLLOWERS */}
                        {roomDrawer === 'invite' && isGroupAdmin && (
                          <div className="space-y-3">
                            {invitableCandidates.length === 0 ? (
                              <p className="text-xs text-slate-400 text-center py-6">
                                Minden regisztrált követő és felhasználó már tagja vagy meghívottja ennek a csoportnak.
                              </p>
                            ) : (
                              <>
                                <div className="space-y-2 max-h-72 overflow-y-auto">
                                  {invitableCandidates.map((u) => {
                                    const checked = extraInviteIds.has(u.uid);
                                    return (
                                      <button
                                        key={u.uid}
                                        type="button"
                                        onClick={() => {
                                          setExtraInviteIds((prev) => {
                                            const next = new Set(prev);
                                            if (next.has(u.uid)) next.delete(u.uid);
                                            else next.add(u.uid);
                                            return next;
                                          });
                                        }}
                                        className={`w-full p-2.5 rounded-xl border flex items-center justify-between gap-2 text-left ${
                                          checked
                                            ? 'bg-sky-300/20 border-sky-300'
                                            : 'bg-[#040e21]/80 border-sky-200/15'
                                        }`}
                                      >
                                        <div className="flex items-center gap-2 min-w-0">
                                          <img
                                            src={u.avatarUrl || ASSET_IMAGES.profileCover}
                                            alt={u.displayName}
                                            className="w-8 h-8 rounded-full object-cover"
                                          />
                                          <div className="min-w-0">
                                            <p className="text-xs font-bold text-white truncate">
                                              {u.displayName}
                                            </p>
                                            <p className="text-[11px] text-slate-400 truncate">
                                              @{u.username}
                                            </p>
                                          </div>
                                        </div>
                                        <Check
                                          className={`w-4 h-4 shrink-0 ${
                                            checked ? 'text-sky-300' : 'text-transparent'
                                          }`}
                                        />
                                      </button>
                                    );
                                  })}
                                </div>
                                <button
                                  type="button"
                                  disabled={extraInviteIds.size === 0 || sendingInvites}
                                  onClick={() => void handleSendExtraInvites()}
                                  className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-sky-300 to-slate-200 text-slate-950 font-bold text-xs disabled:opacity-45"
                                >
                                  {sendingInvites
                                    ? 'Meghívás...'
                                    : `Meghívás küldése (${extraInviteIds.size})`}
                                </button>
                              </>
                            )}
                          </div>
                        )}

                        {/* DRAWER TAB: GROUP SETTINGS, LEAVE & DELETE */}
                        {roomDrawer === 'settings' && (
                          <div className="space-y-5">
                            {isGroupAdmin ? (
                              <form onSubmit={(e) => void handleSaveSettings(e)} className="space-y-3.5">
                                <div className="flex items-center gap-3">
                                  <img
                                    src={editGroupAvatar || ASSET_IMAGES.santaWelcome}
                                    alt={editGroupName}
                                    className="w-14 h-14 rounded-xl object-cover border border-sky-200/30"
                                  />
                                  <label className="min-h-[38px] px-3 rounded-xl bg-sky-300/15 border border-sky-200/25 text-xs font-semibold text-sky-100 flex items-center gap-1.5 cursor-pointer">
                                    <Upload className="w-3.5 h-3.5" />
                                    <span>Kép cseréje</span>
                                    <input
                                      type="file"
                                      accept="image/jpeg,image/png,image/webp"
                                      className="hidden"
                                      onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) void handleUploadGroupAvatar(f, 'edit');
                                      }}
                                    />
                                  </label>
                                </div>

                                <div>
                                  <label className="block text-xs font-semibold text-sky-200 mb-1">
                                    Csoport neve
                                  </label>
                                  <input
                                    type="text"
                                    required
                                    minLength={2}
                                    maxLength={60}
                                    value={editGroupName}
                                    onChange={(e) => setEditGroupName(e.target.value)}
                                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#040e21] border border-sky-200/25 text-xs text-white focus:outline-none focus:border-sky-300"
                                  />
                                </div>

                                <div>
                                  <label className="block text-xs font-semibold text-sky-200 mb-1">
                                    Bemutatkozás
                                  </label>
                                  <textarea
                                    rows={3}
                                    maxLength={240}
                                    value={editGroupDesc}
                                    onChange={(e) => setEditGroupDesc(e.target.value)}
                                    className="w-full p-3 rounded-xl bg-[#040e21] border border-sky-200/25 text-xs text-white focus:outline-none focus:border-sky-300 resize-none"
                                  />
                                </div>

                                <button
                                  type="submit"
                                  disabled={savingSettings}
                                  className="w-full min-h-[42px] rounded-xl bg-gradient-to-r from-sky-300 to-slate-200 text-slate-950 font-bold text-xs"
                                >
                                  {savingSettings ? 'Mentés...' : 'Beállítások mentése'}
                                </button>
                              </form>
                            ) : (
                              <div className="p-3.5 rounded-xl bg-[#040e21]/80 border border-sky-200/15 space-y-1">
                                <p className="text-xs font-bold text-white">{activeGroup.name}</p>
                                <p className="text-xs text-slate-300">
                                  {activeGroup.description || 'Nincs megadott bemutatkozás.'}
                                </p>
                              </div>
                            )}

                            {/* Leave Group */}
                            <div className="pt-4 border-t border-sky-200/15 space-y-2.5">
                              {!confirmLeave ? (
                                <button
                                  type="button"
                                  onClick={() => setConfirmLeave(true)}
                                  className="w-full min-h-[42px] rounded-xl border border-amber-300/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 font-semibold text-xs flex items-center justify-center gap-2"
                                >
                                  <LogOut className="w-4 h-4" />
                                  <span>Kilépés a csoportból</span>
                                </button>
                              ) : (
                                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-300/35 space-y-2">
                                  <p className="text-xs text-amber-100">
                                    Biztosan ki szeretnél lépni ebből a csoportból?
                                  </p>
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await leaveGroupChat(
                                          activeGroup,
                                          currentUserProfile.uid,
                                          groupMembers
                                        );
                                        setSelectedGroupId(null);
                                        setRoomDrawer(null);
                                        onNotifyToast('Kiléptél a csoportból.');
                                      }}
                                      className="flex-1 min-h-[38px] rounded-lg bg-amber-400 text-slate-950 font-bold text-xs"
                                    >
                                      Igen, kilépek
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmLeave(false)}
                                      className="px-3 min-h-[38px] rounded-lg border border-sky-200/20 text-xs text-slate-300"
                                    >
                                      Mégse
                                    </button>
                                  </div>
                                </div>
                              )}

                              {/* Delete Group (Creator / Group Admin / Platform Admin) */}
                              {(isGroupAdmin || activeGroup.creatorId === currentUserProfile.uid) && (
                                !confirmDelete ? (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDelete(true)}
                                    className="w-full min-h-[42px] rounded-xl border border-rose-400/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 font-semibold text-xs flex items-center justify-center gap-2"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                    <span>Csoport végleges törlése</span>
                                  </button>
                                ) : (
                                  <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 space-y-2">
                                    <p className="text-xs text-rose-100">
                                      Minden üzenet és tagság törlődik. Biztosan törlöd?
                                    </p>
                                    <div className="flex gap-2">
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await deleteGroupChat(activeGroup.id);
                                          setSelectedGroupId(null);
                                          setRoomDrawer(null);
                                          onNotifyToast('Csoport törölve.');
                                        }}
                                        className="flex-1 min-h-[38px] rounded-lg bg-rose-500 text-white font-bold text-xs"
                                      >
                                        Törlés
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDelete(false)}
                                        className="px-3 min-h-[38px] rounded-lg border border-sky-200/20 text-xs text-slate-300"
                                      >
                                        Mégse
                                      </button>
                                    </div>
                                  </div>
                                )
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </aside>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Fullscreen Image Lightbox */}
      {lightboxImageUrl && (
        <div
          onClick={() => setLightboxImageUrl(null)}
          className="fixed inset-0 z-[70] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxImageUrl(null)}
            className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/10 text-white flex items-center justify-center"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImageUrl}
            alt="Nagyított kép"
            className="max-w-full max-h-[85vh] rounded-2xl object-contain border border-sky-200/30 shadow-2xl"
          />
        </div>
      )}
    </div>
  );
}
