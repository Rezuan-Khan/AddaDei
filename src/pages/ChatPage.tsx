import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { ArrowDown, ArrowLeft, Ban, Flag, MoreVertical, X } from 'lucide-react';
import {
  MATCH_POLL_INTERVAL_MS,
  MAX_MESSAGES_PER_MINUTE,
  MAX_MESSAGE_LENGTH,
  MAX_ROOM_MESSAGES,
  MIN_MESSAGE_INTERVAL_MS,
  REPORT_CONTEXT_MESSAGES,
  SEEN_BATCH_MS,
  TYPING_THROTTLE_MS,
  buildCountryInfo,
  isAllowedReaction,
  isValidCountryCode,
  truncateReplySnippet,
  type ChatMessage,
  type CountryInfo,
  type DraftMetrics,
  type ReactionEmoji,
  type RegionPreference,
  type ReplyReference,
  type ReportReason,
} from '@/shared/chat-types';
import {
  DEFAULT_WORD_LIST,
  detectSelfHarm,
  detectUnderage,
  maskContactInfo,
  matchesWordList,
} from '@/shared/safety-filter';
import { AddaDeiLogo } from '@/src/components/AddaDeiLogo';
import { BottomSheet } from '@/src/components/BottomSheet';
import { AgeReminderModal } from '@/src/components/chat/AgeReminderModal';
import { ChatComposer } from '@/src/components/chat/ChatComposer';
import { ChatMenu } from '@/src/components/chat/ChatMenu';
import { EntryGate } from '@/src/components/chat/EntryGate';
import { MessageBubble } from '@/src/components/chat/MessageBubble';
import { OverlappingCupsMark } from '@/src/components/chat/OverlappingCupsMark';
import { ReportSheet } from '@/src/components/chat/ReportSheet';
import {
  SaveChatConfirmSheet,
  SavedChatsSheet,
} from '@/src/components/chat/SavedChatsSheet';
import { SupportPopup } from '@/src/components/chat/SupportPopup';
import { TypingIndicator } from '@/src/components/chat/TypingIndicator';
import { WaitingScreen } from '@/src/components/chat/WaitingScreen';
import { blockUserId, isUserBlocked } from '@/src/lib/blocked-users';
import { loadGatePref, saveGatePref } from '@/src/lib/chat-storage';
import { Link, useRouter } from '@/src/lib/router';
import {
  deleteAllSavedChats,
  deleteSavedChat,
  getRemainingSavesToday,
  loadSavedChats,
  saveChatLocally,
  type SavedChatRecord,
} from '@/src/lib/saved-chats';
import {
  getNotificationPermission,
  loadSettings,
  playMatchChime,
  playMessageChime,
  requestNotificationPermission,
  saveSettings,
  showPrivateBrowserAlert,
  type ChatSettings,
  type NotificationSupport,
} from '@/src/lib/settings';
import { ensureAnonymousSession, fetchCountryCodeOnce, supabase } from '@/src/lib/supabase';

type ChatPhase = 'gate' | 'waiting' | 'active' | 'ended';

const RECENT_REPORT_WINDOW_MS = 60_000;
const PARTNER_TYPING_SAFETY_MS = 5_000;

interface TypingStore {
  getSnapshot: () => boolean;
  subscribe: (listener: () => void) => () => void;
  set: (next: boolean) => void;
}

function PartnerStatusHeading({
  ended,
  store,
}: {
  ended: boolean;
  store: TypingStore;
}) {
  const partnerTyping = useSyncExternalStore(store.subscribe, store.getSnapshot, () => false);
  return (
    <h1 className="m-0 truncate font-display text-[15px] font-bold leading-tight text-ink">
      {ended ? 'Chat ended' : partnerTyping ? 'Stranger is typing…' : 'Connected'}
    </h1>
  );
}

function PartnerTypingIndicator({ store }: { store: TypingStore }) {
  const partnerTyping = useSyncExternalStore(store.subscribe, store.getSnapshot, () => false);
  if (!partnerTyping) {
    return null;
  }
  return <TypingIndicator />;
}

function createClientMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function sanitizeReplyReference(raw: unknown, flipFrom: boolean): ReplyReference | undefined {
  if (!raw || typeof raw !== 'object') {
    return undefined;
  }
  const obj = raw as { id?: unknown; from?: unknown; snippet?: unknown };
  if (typeof obj.id !== 'string') {
    return undefined;
  }
  const id = obj.id.trim();
  if (!id || id.length > 64) {
    return undefined;
  }
  if (obj.from !== 'me' && obj.from !== 'stranger') {
    return undefined;
  }
  if (typeof obj.snippet !== 'string') {
    return undefined;
  }
  const masked = maskContactInfo(obj.snippet).text;
  if (matchesWordList(masked, DEFAULT_WORD_LIST.severe)) {
    return undefined;
  }
  const snippet = truncateReplySnippet(masked);
  if (!snippet) {
    return undefined;
  }
  const from: 'me' | 'stranger' = flipFrom ? (obj.from === 'me' ? 'stranger' : 'me') : obj.from;
  return { id, from, snippet };
}

export function ChatPage() {
  const { navigate } = useRouter();
  const initialGate = useMemo(() => loadGatePref(), []);

  const [phase, setPhase] = useState<ChatPhase>('gate');
  const [region, setRegion] = useState<RegionPreference>(initialGate.region);
  const [ageConfirmed, setAgeConfirmed] = useState<boolean>(initialGate.ageConfirmed);
  const [rulesAccepted, setRulesAccepted] = useState<boolean>(initialGate.rulesAccepted);

  const [detectedCountry, setDetectedCountry] = useState<string | null>(null);
  const [countryChecked, setCountryChecked] = useState(false);

  const [roomId, setRoomId] = useState<string | null>(null);
  const [partnerCountry, setPartnerCountry] = useState<CountryInfo | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [seenUpToId, setSeenUpToId] = useState<string | null>(null);
  const [canReportRecent, setCanReportRecent] = useState(false);

  const [draft, setDraft] = useState('');
  const [submittingGate, setSubmittingGate] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [gateNotice, setGateNotice] = useState<string | null>(null);
  const [waitingNotice, setWaitingNotice] = useState<string | null>(null);
  const [maskedHint, setMaskedHint] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const [confirmNextArmed, setConfirmNextArmed] = useState(false);
  const [leaveSheetOpen, setLeaveSheetOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isDesktop, setIsDesktop] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(min-width: 768px)').matches
      : false,
  );
  const [reportSheetOpen, setReportSheetOpen] = useState(false);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [blockSheetOpen, setBlockSheetOpen] = useState(false);
  const [blockSubmitting, setBlockSubmitting] = useState(false);
  const [supportPopupOpen, setSupportPopupOpen] = useState(false);
  const [ageReminderOpen, setAgeReminderOpen] = useState(false);
  const [saveConfirmOpen, setSaveConfirmOpen] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedChatsOpen, setSavedChatsOpen] = useState(false);
  const [savedChats, setSavedChats] = useState<SavedChatRecord[]>(() => loadSavedChats().data);
  const [savedChatsError, setSavedChatsError] = useState<string | null>(null);
  const [remainingSavesToday, setRemainingSavesToday] = useState<number>(() =>
    getRemainingSavesToday(),
  );
  const [openPickerMessageId, setOpenPickerMessageId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<ReplyReference | null>(null);
  const [replyFocusSignal, setReplyFocusSignal] = useState(0);
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [settings, setSettings] = useState<ChatSettings>(() => loadSettings());
  const [notificationSupport, setNotificationSupport] = useState<NotificationSupport>(() =>
    getNotificationPermission(),
  );

  const myUserIdRef = useRef<string | null>(null);
  const tabIdRef = useRef<string>(createClientMessageId().slice(0, 8));
  const partnerUserIdRef = useRef<string | null>(null);
  const partnerPresentOnceRef = useRef(false);
  const roomIdRef = useRef<string | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const matchLoopIdRef = useRef(0);
  const phaseRef = useRef<ChatPhase>(phase);
  const regionRef = useRef<RegionPreference>(region);
  const detectedCountryRef = useRef<string>('');
  const settingsRef = useRef<ChatSettings>(settings);

  const confirmNextTimerRef = useRef<number | null>(null);
  const maskedHintTimerRef = useRef<number | null>(null);
  const saveNoticeTimerRef = useRef<number | null>(null);
  const recentReportTimerRef = useRef<number | null>(null);
  const partnerTypingTimerRef = useRef<number | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const lastTypingEmitAtRef = useRef(0);
  const typingStore = useMemo<TypingStore>(() => {
    let typing = false;
    const listeners = new Set<() => void>();
    return {
      getSnapshot: () => typing,
      subscribe: (listener: () => void) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      set: (next: boolean) => {
        if (typing === next) {
          return;
        }
        typing = next;
        listeners.forEach((listener) => listener());
      },
    };
  }, []);
  const pendingSeenIdRef = useRef<string | null>(null);
  const lastSeenSentRef = useRef<string | null>(null);
  const seenBatchTimerRef = useRef<number | null>(null);
  const seenIncomingIdsRef = useRef<Set<string>>(new Set());
  const sentTimestampsRef = useRef<number[]>([]);
  const lastSentAtRef = useRef(0);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const isNearBottomRef = useRef(true);
  const lastRoomIdForReportRef = useRef<string | null>(null);

  phaseRef.current = phase;
  regionRef.current = region;
  roomIdRef.current = roomId;
  settingsRef.current = settings;
  detectedCountryRef.current = detectedCountry ?? '';

  // Track viewport width so the three-dot menu opens as a popover on desktop and bottom sheet on phones.
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) {
      return;
    }
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    setIsDesktop(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Fetch country code once from /api/country.
  useEffect(() => {
    let active = true;
    fetchCountryCodeOnce().then((code) => {
      if (!active) {
        return;
      }
      setDetectedCountry(code || null);
      detectedCountryRef.current = code;
      setCountryChecked(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist tab gate preference so canceling keeps choices handy.
  useEffect(() => {
    saveGatePref({ region, ageConfirmed, rulesAccepted });
  }, [region, ageConfirmed, rulesAccepted]);

  const refreshSavedChats = useCallback(() => {
    const result = loadSavedChats();
    setSavedChats(result.data);
    setSavedChatsError(result.ok ? null : (result.error ?? null));
    setRemainingSavesToday(getRemainingSavesToday());
  }, []);

  const showTemporarySaveNotice = useCallback((message: string) => {
    setSaveNotice(message);
    if (saveNoticeTimerRef.current !== null) {
      window.clearTimeout(saveNoticeTimerRef.current);
    }
    saveNoticeTimerRef.current = window.setTimeout(() => {
      setSaveNotice(null);
      saveNoticeTimerRef.current = null;
    }, 4000);
  }, []);

  const handleOpenSaveConfirm = useCallback(() => {
    refreshSavedChats();
    setSaveError(null);
    setSaveConfirmOpen(true);
  }, [refreshSavedChats]);

  const handleConfirmSaveChat = useCallback(() => {
    const result = saveChatLocally(messages, partnerCountry);
    if (!result.ok) {
      setSaveError(result.error ?? 'Could not save this chat on your device.');
      setRemainingSavesToday(getRemainingSavesToday());
      return;
    }
    setSaveConfirmOpen(false);
    setSaveError(null);
    refreshSavedChats();
    showTemporarySaveNotice('Chat saved on this phone for 24 hours.');
  }, [messages, partnerCountry, refreshSavedChats, showTemporarySaveNotice]);

  const handleOpenSavedChats = useCallback(() => {
    refreshSavedChats();
    setSavedChatsOpen(true);
  }, [refreshSavedChats]);

  const handleDeleteSavedChat = useCallback((id: string) => {
    const result = deleteSavedChat(id);
    setSavedChats(result.data);
    setSavedChatsError(result.ok ? null : (result.error ?? null));
  }, []);

  const handleDeleteAllSavedChats = useCallback(() => {
    const result = deleteAllSavedChats();
    setSavedChats(result.data);
    setSavedChatsError(result.ok ? null : (result.error ?? null));
  }, []);

  const handleToggleSound = useCallback((enabled: boolean) => {
    setSettings((prev) => {
      const next = { ...prev, soundEnabled: enabled };
      saveSettings(next);
      return next;
    });
    if (enabled) {
      playMessageChime();
    }
  }, []);

  const handleToggleAlerts = useCallback(async (enabled: boolean) => {
    if (!enabled) {
      setSettings((prev) => {
        const next = { ...prev, alertsEnabled: false };
        saveSettings(next);
        return next;
      });
      return;
    }
    let perm = getNotificationPermission();
    if (perm === 'default') {
      perm = await requestNotificationPermission();
    }
    setNotificationSupport(perm);
    setSettings((prev) => {
      const next = { ...prev, alertsEnabled: perm === 'granted' };
      saveSettings(next);
      return next;
    });
  }, []);

  const clearMaskedHint = useCallback(() => {
    if (maskedHintTimerRef.current !== null) {
      window.clearTimeout(maskedHintTimerRef.current);
      maskedHintTimerRef.current = null;
    }
    setMaskedHint(false);
  }, []);

  const clearRecentReportWindow = useCallback(() => {
    if (recentReportTimerRef.current !== null) {
      window.clearTimeout(recentReportTimerRef.current);
      recentReportTimerRef.current = null;
    }
    setCanReportRecent(false);
  }, []);

  const clearConfirmNext = useCallback(() => {
    if (confirmNextTimerRef.current !== null) {
      window.clearTimeout(confirmNextTimerRef.current);
      confirmNextTimerRef.current = null;
    }
    setConfirmNextArmed(false);
  }, []);

  const clearPartnerTypingTimer = useCallback(() => {
    if (partnerTypingTimerRef.current !== null) {
      window.clearTimeout(partnerTypingTimerRef.current);
      partnerTypingTimerRef.current = null;
    }
    typingStore.set(false);
  }, [typingStore]);

  const clearHighlightTimer = useCallback(() => {
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
      highlightTimerRef.current = null;
    }
    setHighlightedMessageId(null);
  }, []);

  const stopPolling = useCallback(() => {
    matchLoopIdRef.current += 1;
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const cancelServerWait = useCallback(() => {
    if (!myUserIdRef.current) {
      return;
    }
    void supabase.rpc('cancel_wait').then(
      () => undefined,
      () => undefined,
    );
  }, []);

  const teardownChannel = useCallback((notifyLeave: boolean) => {
    if (seenBatchTimerRef.current !== null) {
      window.clearTimeout(seenBatchTimerRef.current);
      seenBatchTimerRef.current = null;
    }
    pendingSeenIdRef.current = null;
    const activeChannel = channelRef.current;
    const activeRoomId = roomIdRef.current;
    const shouldSendTypingFalse = notifyLeave && lastTypingEmitAtRef.current > 0;
    lastTypingEmitAtRef.current = 0;
    channelRef.current = null;
    if (activeChannel) {
      if (notifyLeave) {
        let removed = false;
        const removeOnce = () => {
          if (removed) {
            return;
          }
          removed = true;
          void supabase.removeChannel(activeChannel);
        };
        const fallback = window.setTimeout(removeOnce, 220);
        if (shouldSendTypingFalse) {
          void activeChannel.send({
            type: 'broadcast',
            event: 'typing',
            payload: { typing: false, roomId: activeRoomId },
          });
        }
        void activeChannel
          .send({
            type: 'broadcast',
            event: 'leave',
            payload: {},
          })
          .then(
            () => {
              window.clearTimeout(fallback);
              removeOnce();
            },
            () => {
              window.clearTimeout(fallback);
              removeOnce();
            },
          );
        return;
      }
      void supabase.removeChannel(activeChannel);
    }
  }, []);

  const scrollToBottom = useCallback((smooth = false) => {
    const container = scrollContainerRef.current;
    if (!container) {
      return;
    }
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    container.scrollTo({
      top: container.scrollHeight,
      behavior: smooth && !prefersReduced ? 'smooth' : 'auto',
    });
    isNearBottomRef.current = true;
    setShowJumpToLatest(false);
  }, []);

  const endRoomByPartner = useCallback(() => {
    if (phaseRef.current !== 'active') {
      return;
    }
    clearConfirmNext();
    clearPartnerTypingTimer();
    clearHighlightTimer();
    setReplyTo(null);
    setLeaveSheetOpen(false);
    setOpenPickerMessageId(null);
    lastRoomIdForReportRef.current = roomIdRef.current;
    teardownChannel(false);
    clearRecentReportWindow();
    setCanReportRecent(true);
    recentReportTimerRef.current = window.setTimeout(() => {
      setCanReportRecent(false);
      recentReportTimerRef.current = null;
    }, RECENT_REPORT_WINDOW_MS);
    phaseRef.current = 'ended';
    setPhase('ended');
    window.requestAnimationFrame(() => scrollToBottom(true));
  }, [clearConfirmNext, clearHighlightTimer, clearPartnerTypingTimer, clearRecentReportWindow, scrollToBottom, teardownChannel]);

  const queueSeenBroadcast = useCallback((messageId: string) => {
    if (phaseRef.current !== 'active' || !channelRef.current) {
      return;
    }
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
      return;
    }
    if (messageId === lastSeenSentRef.current || messageId === pendingSeenIdRef.current) {
      return;
    }
    pendingSeenIdRef.current = messageId;
    if (seenBatchTimerRef.current !== null) {
      return;
    }
    seenBatchTimerRef.current = window.setTimeout(() => {
      seenBatchTimerRef.current = null;
      const latestId = pendingSeenIdRef.current;
      pendingSeenIdRef.current = null;
      if (!latestId || !channelRef.current || phaseRef.current !== 'active') {
        return;
      }
      lastSeenSentRef.current = latestId;
      void channelRef.current.send({
        type: 'broadcast',
        event: 'seen',
        payload: { upToMessageId: latestId },
      });
    }, SEEN_BATCH_MS);
  }, []);

  // Trigger batched Seen broadcasts when new stranger messages arrive or when returning to the tab.
  useEffect(() => {
    if (phase !== 'active') {
      return;
    }
    const latestStranger = [...messages].reverse().find((m) => m.sender === 'stranger');
    if (latestStranger) {
      queueSeenBroadcast(latestStranger.id);
    }
  }, [messages, phase, queueSeenBroadcast]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && phaseRef.current === 'active') {
        const latestStranger = [...messages].reverse().find((m) => m.sender === 'stranger');
        if (latestStranger) {
          queueSeenBroadcast(latestStranger.id);
        }
      }
    };
    window.addEventListener('focus', handleVisibility);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleVisibility);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [messages, queueSeenBroadcast]);

  // Keep latest message visible when the mobile virtual keyboard opens.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) {
      return;
    }
    const handleResize = () => {
      if (phaseRef.current === 'active' && isNearBottomRef.current) {
        window.requestAnimationFrame(() => scrollToBottom(false));
      }
    };
    vv.addEventListener('resize', handleResize);
    return () => vv.removeEventListener('resize', handleResize);
  }, [scrollToBottom]);

  // Close reaction picker on outside click.
  useEffect(() => {
    if (!openPickerMessageId) {
      return;
    }
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest('[data-reaction-root="true"]') ||
        target?.closest('[data-reaction-trigger="true"]')
      ) {
        return;
      }
      setOpenPickerMessageId(null);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [openPickerMessageId]);

  const startWaitingRef = useRef<
    (chosenRegion: RegionPreference, notice?: string | null, initialDelayMs?: number) => void
  >(() => undefined);

  const joinRoom = useCallback(
    (matchedRoomId: string, myUserId: string) => {
      stopPolling();
      teardownChannel(false);
      clearConfirmNext();
      clearMaskedHint();
      clearRecentReportWindow();
      clearPartnerTypingTimer();
      clearHighlightTimer();

      partnerUserIdRef.current = null;
      partnerPresentOnceRef.current = false;
      lastSeenSentRef.current = null;
      seenIncomingIdsRef.current.clear();
      sentTimestampsRef.current = [];
      lastSentAtRef.current = 0;
      lastTypingEmitAtRef.current = 0;
      lastRoomIdForReportRef.current = matchedRoomId;
      roomIdRef.current = matchedRoomId;

      setRoomId(matchedRoomId);
      setPartnerCountry(null);
      setMessages([]);
      setSeenUpToId(null);
      setDraft('');
      setReplyTo(null);
      setErrorBanner(null);
      setGateNotice(null);
      setWaitingNotice(null);
      setReconnecting(false);
      setOpenPickerMessageId(null);
      phaseRef.current = 'active';
      setPhase('active');

      if (settingsRef.current.soundEnabled) {
        playMatchChime();
      }
      if (settingsRef.current.alertsEnabled) {
        showPrivateBrowserAlert('matched');
      }

      const sendHello = (targetChannel: RealtimeChannel) => {
        void targetChannel.send({
          type: 'broadcast',
          event: 'hello',
          payload: {
            userId: myUserId,
            country: detectedCountryRef.current,
          },
        });
      };

      const myPresenceKey = `${myUserId}:${tabIdRef.current}`;
      const channel = supabase.channel(`room:${matchedRoomId}`, {
        config: {
          broadcast: { self: false, ack: false },
          presence: { key: myPresenceKey },
        },
      });
      channelRef.current = channel;

      channel.on('broadcast', { event: 'hello' }, ({ payload }) => {
        if (channelRef.current !== channel || phaseRef.current !== 'active') {
          return;
        }
        const remoteId = typeof payload?.userId === 'string' ? payload.userId : '';
        const remoteCountry = typeof payload?.country === 'string' ? payload.country : '';
        if (remoteId && remoteId !== myUserId) {
          if (isUserBlocked(remoteId)) {
            teardownChannel(true);
            startWaitingRef.current(
              regionRef.current,
              'Skipped a blocked user. Still looking…',
              5000,
            );
            return;
          }
          partnerUserIdRef.current = remoteId;
        }
        if (isValidCountryCode(remoteCountry)) {
          setPartnerCountry(buildCountryInfo(remoteCountry));
        }
      });

      channel.on('broadcast', { event: 'msg' }, ({ payload }) => {
        if (channelRef.current !== channel || phaseRef.current !== 'active') {
          return;
        }
        const msgId = typeof payload?.id === 'string' ? payload.id.slice(0, 64) : '';
        const rawText = typeof payload?.text === 'string' ? payload.text.slice(0, MAX_MESSAGE_LENGTH) : '';
        if (!msgId || !rawText.trim()) {
          return;
        }
        if (seenIncomingIdsRef.current.has(msgId)) {
          return;
        }
        seenIncomingIdsRef.current.add(msgId);
        if (seenIncomingIdsRef.current.size > 1200) {
          seenIncomingIdsRef.current.clear();
          seenIncomingIdsRef.current.add(msgId);
        }

        clearPartnerTypingTimer();

        // Apply browser safety filters on receive as well.
        if (matchesWordList(rawText, DEFAULT_WORD_LIST.severe)) {
          return;
        }
        const maskedResult = maskContactInfo(rawText);
        const mildFlagged = Boolean(matchesWordList(maskedResult.text, DEFAULT_WORD_LIST.mild));
        const incomingReply = sanitizeReplyReference(payload?.replyTo, true);

        const incoming: ChatMessage = {
          id: msgId,
          sender: 'stranger',
          text: maskedResult.text,
          sentAt: Date.now(),
          reactions: { mine: null, stranger: null },
          masked: maskedResult.masked,
          mildFlagged,
          ...(incomingReply ? { replyTo: incomingReply } : {}),
        };

        setMessages((prev) => {
          if (prev.some((m) => m.id === msgId)) {
            return prev;
          }
          return [...prev, incoming].slice(-MAX_ROOM_MESSAGES);
        });

        if (settingsRef.current.soundEnabled) {
          playMessageChime();
        }
        if (settingsRef.current.alertsEnabled) {
          showPrivateBrowserAlert('message');
        }
        if (isNearBottomRef.current) {
          window.requestAnimationFrame(() => scrollToBottom(true));
        } else {
          setShowJumpToLatest(true);
        }
      });

      channel.on('broadcast', { event: 'typing' }, ({ payload }) => {
        if (
          channelRef.current !== channel ||
          roomIdRef.current !== matchedRoomId ||
          phaseRef.current !== 'active'
        ) {
          return;
        }
        if (
          typeof payload?.roomId === 'string' &&
          payload.roomId.length > 0 &&
          payload.roomId !== matchedRoomId
        ) {
          return;
        }
        const isTyping = Boolean(payload?.typing);
        if (partnerTypingTimerRef.current !== null) {
          window.clearTimeout(partnerTypingTimerRef.current);
          partnerTypingTimerRef.current = null;
        }
        if (!isTyping) {
          typingStore.set(false);
          return;
        }
        typingStore.set(true);
        partnerTypingTimerRef.current = window.setTimeout(() => {
          partnerTypingTimerRef.current = null;
          typingStore.set(false);
        }, PARTNER_TYPING_SAFETY_MS);
      });

      channel.on('broadcast', { event: 'seen' }, ({ payload }) => {
        if (channelRef.current !== channel || phaseRef.current !== 'active') {
          return;
        }
        if (typeof payload?.upToMessageId === 'string' && payload.upToMessageId) {
          setSeenUpToId(payload.upToMessageId);
        }
      });

      channel.on('broadcast', { event: 'react' }, ({ payload }) => {
        if (channelRef.current !== channel || phaseRef.current !== 'active') {
          return;
        }
        const messageId = typeof payload?.messageId === 'string' ? payload.messageId : '';
        const emojiRaw = payload?.emoji;
        if (!messageId) {
          return;
        }
        const nextEmoji: ReactionEmoji | null = isAllowedReaction(emojiRaw) ? emojiRaw : null;
        setMessages((prev) =>
          prev.map((m) =>
            m.id === messageId
              ? {
                  ...m,
                  reactions: {
                    ...m.reactions,
                    stranger: m.reactions.stranger === nextEmoji ? null : nextEmoji,
                  },
                }
              : m,
          ),
        );
      });

      channel.on('broadcast', { event: 'leave' }, () => {
        if (channelRef.current !== channel) {
          return;
        }
        endRoomByPartner();
      });

      const isOtherPresenceKey = (key: string) =>
        Boolean(key) && key !== myUserId && !key.startsWith(`${myUserId}:`);

      channel.on('presence', { event: 'sync' }, () => {
        if (channelRef.current !== channel || phaseRef.current !== 'active') {
          return;
        }
        const state = channel.presenceState();
        const hasOther = Object.keys(state).some(isOtherPresenceKey);
        if (hasOther) {
          partnerPresentOnceRef.current = true;
        } else if (partnerPresentOnceRef.current) {
          clearPartnerTypingTimer();
        }
      });

      channel.on('presence', { event: 'join' }, ({ key }) => {
        if (channelRef.current !== channel || phaseRef.current !== 'active') {
          return;
        }
        if (isOtherPresenceKey(key)) {
          partnerPresentOnceRef.current = true;
          sendHello(channel);
        }
      });

      channel.on('presence', { event: 'leave' }, ({ key, currentPresences }) => {
        if (channelRef.current !== channel || phaseRef.current !== 'active') {
          return;
        }
        if (isOtherPresenceKey(key)) {
          const state = channel.presenceState();
          const hasLeftKeyStill = Array.isArray(currentPresences) && currentPresences.length > 0;
          const stillPresent =
            hasLeftKeyStill ||
            Object.keys(state).some((k) => k !== key && isOtherPresenceKey(k));
          if (!stillPresent) {
            clearPartnerTypingTimer();
            if (partnerPresentOnceRef.current) {
              endRoomByPartner();
            }
          }
        }
      });

      channel.subscribe((status) => {
        if (channelRef.current !== channel) {
          return;
        }
        if (status === 'SUBSCRIBED') {
          setReconnecting(false);
          void channel.track({
            userId: myUserId,
            country: detectedCountryRef.current,
          });
          sendHello(channel);
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          setReconnecting(true);
        } else if (status === 'CLOSED') {
          setReconnecting(true);
          setErrorBanner('Connection closed. Tap Next to start a new chat.');
        }
      });
    },
    [
      clearConfirmNext,
      clearHighlightTimer,
      clearMaskedHint,
      clearPartnerTypingTimer,
      clearRecentReportWindow,
      endRoomByPartner,
      scrollToBottom,
      stopPolling,
      teardownChannel,
      typingStore,
    ],
  );

  const startWaiting = useCallback(
    (chosenRegion: RegionPreference, notice: string | null = null, initialDelayMs = 0) => {
      stopPolling();
      teardownChannel(false);
      clearConfirmNext();
      clearMaskedHint();
      clearPartnerTypingTimer();
      clearHighlightTimer();
      clearRecentReportWindow();
      lastTypingEmitAtRef.current = 0;

      setSubmittingGate(true);
      setErrorBanner(null);
      setGateNotice(null);
      setWaitingNotice(notice);
      setRoomId(null);
      setPartnerCountry(null);
      setMessages([]);
      setSeenUpToId(null);
      setDraft('');
      setReplyTo(null);
      setReconnecting(false);
      setOpenPickerMessageId(null);

      const loopId = matchLoopIdRef.current;

      const runAuthAndPoll = async () => {
        const authResult = await ensureAnonymousSession();
        if (matchLoopIdRef.current !== loopId) {
          return;
        }
        if ('error' in authResult) {
          setSubmittingGate(false);
          setErrorBanner(authResult.error);
          phaseRef.current = 'gate';
          setPhase('gate');
          return;
        }

        myUserIdRef.current = authResult.userId;
        setSubmittingGate(false);
        phaseRef.current = 'waiting';
        setPhase('waiting');

        const pollOnce = async () => {
          if (matchLoopIdRef.current !== loopId || phaseRef.current !== 'waiting') {
            return;
          }
          const scope = regionRef.current === 'bd' ? 'bd' : 'world';
          try {
            const { data, error } = await supabase.rpc('find_match', {
              p_scope: scope,
              p_country: detectedCountryRef.current,
            });

            if (matchLoopIdRef.current !== loopId || phaseRef.current !== 'waiting') {
              return;
            }

            if (error) {
              setReconnecting(true);
            } else {
              setReconnecting(false);
              if (typeof data === 'string' && data.length > 0) {
                joinRoom(data, authResult.userId);
                return;
              }
            }
          } catch {
            if (matchLoopIdRef.current !== loopId || phaseRef.current !== 'waiting') {
              return;
            }
            setReconnecting(true);
          }

          pollTimerRef.current = window.setTimeout(() => {
            void pollOnce();
          }, MATCH_POLL_INTERVAL_MS);
        };

        if (initialDelayMs > 0) {
          pollTimerRef.current = window.setTimeout(() => {
            void pollOnce();
          }, initialDelayMs);
        } else {
          void pollOnce();
        }
      };

      void runAuthAndPoll();
    },
    [
      clearConfirmNext,
      clearHighlightTimer,
      clearMaskedHint,
      clearPartnerTypingTimer,
      clearRecentReportWindow,
      joinRoom,
      stopPolling,
      teardownChannel,
    ],
  );

  startWaitingRef.current = startWaiting;

  // Cleanup waiting row or live room on page close / reload.
  useEffect(() => {
    const handlePageHide = () => {
      if (phaseRef.current === 'waiting') {
        cancelServerWait();
      } else if (phaseRef.current === 'active') {
        teardownChannel(true);
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, [cancelServerWait, teardownChannel]);

  // Cleanup on SPA unmount.
  useEffect(() => {
    return () => {
      stopPolling();
      clearConfirmNext();
      clearMaskedHint();
      clearPartnerTypingTimer();
      clearHighlightTimer();
      clearRecentReportWindow();
      if (saveNoticeTimerRef.current !== null) {
        window.clearTimeout(saveNoticeTimerRef.current);
        saveNoticeTimerRef.current = null;
      }
      if (phaseRef.current === 'waiting') {
        cancelServerWait();
      }
      teardownChannel(phaseRef.current === 'active');
    };
  }, [
    cancelServerWait,
    clearConfirmNext,
    clearHighlightTimer,
    clearMaskedHint,
    clearPartnerTypingTimer,
    clearRecentReportWindow,
    stopPolling,
    teardownChannel,
  ]);

  const draftBlockedHint = useMemo(() => {
    if (phase !== 'active' || draft.trim().length === 0) {
      return null;
    }
    return matchesWordList(draft, DEFAULT_WORD_LIST.severe)
      ? 'Remove severe or explicit wording before sending.'
      : null;
  }, [draft, phase]);

  const handleTypingChange = useCallback((isTyping: boolean) => {
    const activeChannel = channelRef.current;
    const activeRoomId = roomIdRef.current;
    if (phaseRef.current !== 'active' || !activeChannel || !activeRoomId) {
      return;
    }
    if (!isTyping) {
      // Never throttle typing:false so rapid send/clear/blur/idle always hides the indicator.
      lastTypingEmitAtRef.current = 0;
      void activeChannel.send({
        type: 'broadcast',
        event: 'typing',
        payload: { typing: false, roomId: activeRoomId },
      });
      return;
    }
    const now = Date.now();
    if (now - lastTypingEmitAtRef.current < TYPING_THROTTLE_MS) {
      return;
    }
    lastTypingEmitAtRef.current = now;
    void activeChannel.send({
      type: 'broadcast',
      event: 'typing',
      payload: { typing: true, roomId: activeRoomId },
    });
  }, []);

  const handleNextTap = useCallback(() => {
    if (phaseRef.current !== 'active') {
      return;
    }
    if (!confirmNextArmed) {
      setConfirmNextArmed(true);
      setOpenPickerMessageId(null);
      if (confirmNextTimerRef.current !== null) {
        window.clearTimeout(confirmNextTimerRef.current);
      }
      confirmNextTimerRef.current = window.setTimeout(() => {
        setConfirmNextArmed(false);
        confirmNextTimerRef.current = null;
      }, 3000);
      return;
    }

    clearConfirmNext();
    teardownChannel(true);
    startWaiting(regionRef.current);
  }, [clearConfirmNext, confirmNextArmed, startWaiting, teardownChannel]);

  // Desktop shortcut: press Esc twice to move to the next stranger.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }
      if (
        leaveSheetOpen ||
        menuOpen ||
        reportSheetOpen ||
        blockSheetOpen ||
        saveConfirmOpen ||
        savedChatsOpen ||
        supportPopupOpen ||
        ageReminderOpen
      ) {
        return;
      }
      if (openPickerMessageId) {
        event.preventDefault();
        setOpenPickerMessageId(null);
        return;
      }
      if (replyTo) {
        event.preventDefault();
        setReplyTo(null);
        return;
      }
      if (phaseRef.current === 'active') {
        event.preventDefault();
        handleNextTap();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    ageReminderOpen,
    blockSheetOpen,
    handleNextTap,
    leaveSheetOpen,
    menuOpen,
    openPickerMessageId,
    replyTo,
    reportSheetOpen,
    saveConfirmOpen,
    savedChatsOpen,
    supportPopupOpen,
  ]);

  const handleCancelQueue = () => {
    stopPolling();
    cancelServerWait();
    setSubmittingGate(false);
    setWaitingNotice(null);
    setReconnecting(false);
    phaseRef.current = 'gate';
    setPhase('gate');
  };

  const handleSwitchWorldwide = () => {
    regionRef.current = 'worldwide';
    setRegion('worldwide');
  };

  const exitChatTo = (destination: 'gate' | 'home', notice?: string) => {
    setLeaveSheetOpen(false);
    setSupportPopupOpen(false);
    setAgeReminderOpen(false);
    setReportSheetOpen(false);
    setBlockSheetOpen(false);
    setMenuOpen(false);
    setSaveConfirmOpen(false);
    setSavedChatsOpen(false);
    clearConfirmNext();
    clearMaskedHint();
    clearPartnerTypingTimer();
    clearHighlightTimer();
    clearRecentReportWindow();
    stopPolling();
    if (phaseRef.current === 'waiting') {
      cancelServerWait();
    }
    teardownChannel(phaseRef.current === 'active');

    setRoomId(null);
    setMessages([]);
    setSeenUpToId(null);
    setPartnerCountry(null);
    setDraft('');
    setReplyTo(null);
    setErrorBanner(null);
    setWaitingNotice(null);
    setReconnecting(false);
    partnerUserIdRef.current = null;
    phaseRef.current = 'gate';

    if (destination === 'home') {
      navigate('/');
      return;
    }
    if (notice) {
      setGateNotice(notice);
    }
    setPhase('gate');
  };

  const handleConfirmLeave = () => {
    exitChatTo('gate', 'You left the chat. Messages were cleared.');
  };

  const handleOpenReport = () => {
    setMenuOpen(false);
    setOpenPickerMessageId(null);
    setReportError(null);
    setReportSheetOpen(true);
  };

  const handleOpenBlock = () => {
    setMenuOpen(false);
    setOpenPickerMessageId(null);
    setBlockSheetOpen(true);
  };

  const handleSubmitReport = async (reason: ReportReason, note: string) => {
    const targetRoomId = roomIdRef.current ?? lastRoomIdForReportRef.current;
    if (!targetRoomId) {
      setReportError('Could not find the active chat to report.');
      return;
    }
    setReportSubmitting(true);
    setReportError(null);

    const last50 = messages.slice(-REPORT_CONTEXT_MESSAGES).map((m) => ({
      id: m.id,
      sender: m.sender,
      text: m.text,
      sentAt: m.sentAt,
      ...(m.replyTo
        ? {
            replyTo: {
              id: m.replyTo.id,
              from: m.replyTo.from,
              snippet: truncateReplySnippet(m.replyTo.snippet),
            },
          }
        : {}),
    }));

    const payloadMessages = note
      ? [...last50, { id: 'reporter_note', sender: 'system', text: note, sentAt: Date.now() }]
      : last50;

    try {
      const { error } = await supabase.from('reports').insert({
        room_id: targetRoomId,
        reason: reason.slice(0, 40),
        messages: payloadMessages,
      });

      setReportSubmitting(false);
      if (error) {
        const msg = (error.message || '').toLowerCase();
        if (error.code === '42501' || msg.includes('jwt') || msg.includes('auth')) {
          setReportError('Your session expired. Please return to chat and try again.');
        } else if (msg.includes('rate') || msg.includes('429')) {
          setReportError('Too many reports right now. Please wait a moment and try again.');
        } else {
          setReportError('Could not submit your report. Please try again.');
        }
        return;
      }
    } catch {
      setReportSubmitting(false);
      setReportError('Network error while submitting report. Check your connection and try again.');
      return;
    }

    exitChatTo('gate', 'Report submitted. This chat has ended.');
  };

  const handleConfirmBlock = () => {
    setBlockSubmitting(true);
    if (partnerUserIdRef.current) {
      blockUserId(partnerUserIdRef.current);
    }
    setBlockSubmitting(false);
    exitChatTo('gate', 'Person blocked. You will not be matched again for 30 days.');
  };

  const handleSendMessage = (_metrics: DraftMetrics) => {
    const trimmed = draft.trim().slice(0, MAX_MESSAGE_LENGTH);
    if (!trimmed || phase !== 'active' || reconnecting || draftBlockedHint) {
      return;
    }
    if (!channelRef.current) {
      setReconnecting(true);
      return;
    }

    const now = Date.now();
    if (now - lastSentAtRef.current < MIN_MESSAGE_INTERVAL_MS) {
      setErrorBanner('Please wait a moment before sending another message.');
      return;
    }
    const recentWindow = sentTimestampsRef.current.filter((ts) => now - ts < 60_000);
    if (recentWindow.length >= MAX_MESSAGES_PER_MINUTE) {
      setErrorBanner('You are sending messages too fast. Please pause for a moment.');
      return;
    }

    if (detectSelfHarm(trimmed)) {
      setDraft('');
      setSupportPopupOpen(true);
      return;
    }
    if (detectUnderage(trimmed)) {
      setDraft('');
      setAgeReminderOpen(true);
      return;
    }
    if (matchesWordList(trimmed, DEFAULT_WORD_LIST.severe)) {
      setErrorBanner('Remove severe or explicit wording before sending.');
      return;
    }

    const maskedResult = maskContactInfo(trimmed);
    const mildFlagged = Boolean(matchesWordList(maskedResult.text, DEFAULT_WORD_LIST.mild));
    const messageId = createClientMessageId();

    lastSentAtRef.current = now;
    sentTimestampsRef.current = [...recentWindow, now];

    const outgoingReply = replyTo ? sanitizeReplyReference(replyTo, false) : undefined;
    const outgoing: ChatMessage = {
      id: messageId,
      clientMessageId: messageId,
      sender: 'me',
      text: maskedResult.text,
      sentAt: now,
      reactions: { mine: null, stranger: null },
      masked: maskedResult.masked,
      mildFlagged,
      ...(outgoingReply ? { replyTo: outgoingReply } : {}),
    };

    setDraft('');
    setReplyTo(null);
    setErrorBanner(null);
    setOpenPickerMessageId(null);
    setMessages((prev) => [...prev, outgoing].slice(-MAX_ROOM_MESSAGES));
    window.requestAnimationFrame(() => scrollToBottom(true));

    if (maskedResult.masked) {
      setMaskedHint(true);
      if (maskedHintTimerRef.current !== null) {
        window.clearTimeout(maskedHintTimerRef.current);
      }
      maskedHintTimerRef.current = window.setTimeout(() => {
        setMaskedHint(false);
        maskedHintTimerRef.current = null;
      }, 6000);
    }

    void channelRef.current.send({
      type: 'broadcast',
      event: 'msg',
      payload: {
        id: messageId,
        text: maskedResult.text,
        ...(outgoingReply ? { replyTo: outgoingReply } : {}),
      },
    });
  };

  const handleStartReply = useCallback((targetMessage: ChatMessage) => {
    if (phaseRef.current !== 'active' || targetMessage.pending) {
      return;
    }
    const cleanReply = sanitizeReplyReference(
      {
        id: targetMessage.id,
        from: targetMessage.sender,
        snippet: targetMessage.text,
      },
      false,
    );
    if (!cleanReply) {
      return;
    }
    setOpenPickerMessageId(null);
    setReplyTo(cleanReply);
    setReplyFocusSignal((prev) => prev + 1);
  }, []);

  const handleJumpToMessage = useCallback((targetMessageId: string) => {
    const container = scrollContainerRef.current;
    if (!container) {
      return;
    }
    const nodes = container.querySelectorAll<HTMLElement>('[data-message-id]');
    let found: HTMLElement | null = null;
    for (const node of nodes) {
      if (node.getAttribute('data-message-id') === targetMessageId) {
        found = node;
        break;
      }
    }
    if (!found) {
      return;
    }
    const prefersReduced =
      window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    found.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'center',
    });
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    setHighlightedMessageId(targetMessageId);
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedMessageId(null);
      highlightTimerRef.current = null;
    }, 1500);
  }, []);

  const handleReact = (messageId: string, emoji: ReactionEmoji) => {
    setOpenPickerMessageId(null);
    if (phase !== 'active' || !channelRef.current) {
      return;
    }
    let nextEmoji: ReactionEmoji | null = emoji;
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId) {
          return m;
        }
        nextEmoji = m.reactions.mine === emoji ? null : emoji;
        return {
          ...m,
          reactions: {
            ...m.reactions,
            mine: nextEmoji,
          },
        };
      }),
    );
    void channelRef.current.send({
      type: 'broadcast',
      event: 'react',
      payload: { messageId, emoji: nextEmoji },
    });
  };

  const handleScroll = () => {
    const container = scrollContainerRef.current;
    if (!container) {
      return;
    }
    const distanceFromBottom =
      container.scrollHeight - container.scrollTop - container.clientHeight;
    const near = distanceFromBottom < 80;
    isNearBottomRef.current = near;
    if (near) {
      setShowJumpToLatest(false);
    }
  };

  // Identify the latest outgoing message covered by seenUpToId.
  const latestSeenMessageId = useMemo(() => {
    if (!seenUpToId) {
      return null;
    }
    const seenIndex = messages.findIndex((m) => m.id === seenUpToId);
    if (seenIndex < 0) {
      return null;
    }
    for (let i = seenIndex; i >= 0; i -= 1) {
      if (messages[i].sender === 'me' && !messages[i].pending) {
        return messages[i].id;
      }
    }
    return null;
  }, [messages, seenUpToId]);

  const canModerate = phase === 'active' || (phase === 'ended' && canReportRecent);
  const showDifferentCountry =
    partnerCountry !== null &&
    Boolean(detectedCountry) &&
    partnerCountry.code.toUpperCase() !== detectedCountry!.toUpperCase();

  return (
    <div className="flex h-[100dvh] w-full flex-col bg-canvas text-ink pt-safe pb-safe">
      <div className="mx-auto flex min-h-0 w-full max-w-[680px] flex-1 flex-col">
        {/* Slim single-row top bar */}
        <header className="relative flex h-14 shrink-0 items-center justify-between gap-3 border-b border-line bg-canvas px-3 sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            {phase === 'gate' && (
              <Link
                to="/"
                aria-label="Back to home"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-hover hover:text-ink"
              >
                <ArrowLeft className="h-5 w-5" aria-hidden="true" />
              </Link>
            )}

            {phase === 'active' || phase === 'ended' ? (
              <>
                <OverlappingCupsMark className="h-7 w-9 shrink-0" />
                <div className="min-w-0">
                  <PartnerStatusHeading ended={phase === 'ended'} store={typingStore} />
                  {showDifferentCountry && partnerCountry && (
                    <p className="m-0 truncate text-xs leading-tight text-muted">
                      <span aria-hidden="true" className="mr-1">
                        {partnerCountry.flag}
                      </span>
                      {partnerCountry.name}
                    </p>
                  )}
                </div>
              </>
            ) : (
              <Link to="/" className="inline-flex min-h-[44px] items-center gap-2 pr-2 no-underline">
                <AddaDeiLogo variant="badge" className="h-7 w-7 shrink-0" />
                <span className="truncate font-display text-base font-bold text-ink">
                  Adda Dei
                </span>
              </Link>
            )}
          </div>

          <div className="relative shrink-0">
            <button
              ref={menuButtonRef}
              type="button"
              onClick={() => {
                refreshSavedChats();
                setMenuOpen((prev) => !prev);
              }}
              aria-label="Chat menu"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink transition-colors hover:bg-surface-hover cursor-pointer"
            >
              <MoreVertical className="h-5 w-5" aria-hidden="true" />
            </button>

            <ChatMenu
              open={menuOpen}
              isDesktop={isDesktop}
              anchorRef={menuButtonRef}
              showChatActions={phase === 'active'}
              showModerationActions={canModerate}
              savedCount={savedChats.length}
              settings={settings}
              notificationSupport={notificationSupport}
              onClose={() => setMenuOpen(false)}
              onEndChat={() => setLeaveSheetOpen(true)}
              onReport={handleOpenReport}
              onBlock={handleOpenBlock}
              onSaveChat={handleOpenSaveConfirm}
              onOpenSavedChats={handleOpenSavedChats}
              onToggleSound={handleToggleSound}
              onToggleAlerts={handleToggleAlerts}
            />
          </div>
        </header>

        {/* Subtle status banners */}
        {reconnecting && (phase === 'active' || phase === 'waiting') && (
          <div
            role="status"
            aria-live="polite"
            className="shrink-0 border-b border-line bg-canvas-subtle px-4 py-2 text-center text-sm font-medium text-ink"
          >
            Connection dropped — reconnecting…
          </div>
        )}

        {maskedHint && phase === 'active' && !errorBanner && (
          <div
            role="status"
            aria-live="polite"
            className="flex shrink-0 items-center justify-between gap-3 border-b border-line bg-canvas-subtle px-4 py-1.5 text-xs font-medium text-muted sm:text-sm"
          >
            <span className="min-w-0 flex-1 text-center">
              Contact details or links were replaced with ***.
            </span>
            <button
              type="button"
              onClick={clearMaskedHint}
              aria-label="Dismiss notice"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-hover hover:text-ink cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {saveNotice && (
          <div
            role="status"
            aria-live="polite"
            className="shrink-0 border-b border-line bg-canvas-subtle px-4 py-2 text-center text-sm font-medium text-ink"
          >
            {saveNotice}
          </div>
        )}

        {errorBanner && (phase === 'active' || phase === 'ended') && (
          <div
            role="alert"
            className="flex shrink-0 items-center justify-between gap-3 border-b border-terracotta/30 bg-terracotta-soft px-4 py-2 text-sm font-medium text-terracotta-text"
          >
            <span className="min-w-0 flex-1 text-center">{errorBanner}</span>
            <button
              type="button"
              onClick={() => setErrorBanner(null)}
              aria-label="Dismiss error"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-terracotta-text transition-colors hover:bg-surface-hover cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        <main id="main-content" className="relative flex min-h-0 flex-1 flex-col">
          {phase === 'gate' && (
            <EntryGate
              region={region}
              ageConfirmed={ageConfirmed}
              rulesAccepted={rulesAccepted}
              detectedCountry={detectedCountry}
              countryChecked={countryChecked}
              submitting={submittingGate}
              notice={gateNotice}
              error={errorBanner}
              onRegionChange={setRegion}
              onAgeChange={setAgeConfirmed}
              onRulesChange={setRulesAccepted}
              onSubmit={(honeypot) => {
                if (honeypot.trim().length > 0) {
                  return;
                }
                startWaiting(region);
              }}
            />
          )}

          {phase === 'waiting' && (
            <WaitingScreen
              region={region}
              reconnecting={reconnecting}
              notice={waitingNotice}
              onCancel={handleCancelQueue}
              onSwitchWorldwide={handleSwitchWorldwide}
            />
          )}

          {(phase === 'active' || phase === 'ended') && (
            <>
              <div
                ref={scrollContainerRef}
                onScroll={handleScroll}
                className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3 py-4 sm:px-4 sm:py-5"
              >
                <div className="flex flex-col">
                  <p className="mb-5 m-0 text-center text-sm text-muted">
                    You are now chatting with a stranger. Say hi!
                  </p>

                  {/* Message list */}
                  <div
                    role="log"
                    aria-live="polite"
                    aria-relevant="additions"
                    aria-label="Chat messages"
                    className="flex flex-col space-y-1.5"
                  >
                    {messages.map((msg, index) => {
                      const nextMsg = messages[index + 1];
                      const isLastInGroup =
                        !nextMsg ||
                        nextMsg.sender !== msg.sender ||
                        nextMsg.sentAt - msg.sentAt > 120_000;
                      const isLastMessage = index === messages.length - 1;
                      const showSeen = msg.sender === 'me' && msg.id === latestSeenMessageId;
                      const showTime = isLastInGroup || isLastMessage || showSeen;
                      const topGap =
                        index > 0 && messages[index - 1].sender !== msg.sender ? 'mt-3' : '';

                      return (
                        <div key={msg.id} className={topGap}>
                          <MessageBubble
                            message={msg}
                            showSeen={showSeen}
                            showTime={showTime}
                            pickerOpen={openPickerMessageId === msg.id}
                            openPickerBelow={index === 0}
                            canReact={phase === 'active'}
                            canReply={phase === 'active'}
                            highlighted={highlightedMessageId === msg.id}
                            onTogglePicker={() =>
                              setOpenPickerMessageId((prev) => (prev === msg.id ? null : msg.id))
                            }
                            onReact={(emoji) => handleReact(msg.id, emoji)}
                            onReply={handleStartReply}
                            onJumpToMessage={handleJumpToMessage}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {/* Muted ended line when stranger leaves */}
                  {phase === 'ended' && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="mt-7 flex flex-col items-center gap-2 text-center"
                    >
                      <p className="m-0 text-sm font-medium text-muted">
                        Stranger left the chat
                      </p>
                      {canReportRecent && (
                        <div className="flex flex-wrap items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={handleOpenReport}
                            className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-sm font-semibold text-terracotta-text underline-offset-4 hover:underline cursor-pointer"
                          >
                            <Flag className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>Report</span>
                          </button>
                          <button
                            type="button"
                            onClick={handleOpenBlock}
                            className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-sm font-semibold text-terracotta-text underline-offset-4 hover:underline cursor-pointer"
                          >
                            <Ban className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>Block</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {showJumpToLatest && (
                <button
                  type="button"
                  onClick={() => scrollToBottom(true)}
                  className="absolute bottom-24 left-1/2 z-20 inline-flex min-h-[44px] -translate-x-1/2 items-center gap-1.5 rounded-full border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink shadow-[var(--shadow-soft)] transition-colors hover:bg-surface-hover whitespace-nowrap cursor-pointer"
                >
                  <ArrowDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>New messages</span>
                </button>
              )}

              {phase === 'active' && <PartnerTypingIndicator store={typingStore} />}

              {phase === 'active' ? (
                <ChatComposer
                  value={draft}
                  disabled={reconnecting}
                  confirmNextArmed={confirmNextArmed}
                  inlineHint={draftBlockedHint}
                  replyTo={replyTo}
                  focusSignal={replyFocusSignal}
                  roomKey={roomId}
                  placeholder={reconnecting ? 'Reconnecting…' : 'Type a message'}
                  onChange={setDraft}
                  onSend={handleSendMessage}
                  onNextTap={handleNextTap}
                  onCancelReply={() => setReplyTo(null)}
                  onTypingChange={handleTypingChange}
                  onFocusInput={() => {
                    if (isNearBottomRef.current) {
                      window.requestAnimationFrame(() => scrollToBottom(false));
                    }
                  }}
                />
              ) : (
                <div className="shrink-0 bg-canvas px-4 pt-2 pb-4">
                  <button
                    type="button"
                    onClick={() => startWaiting(region)}
                    className="inline-flex min-h-[52px] w-full items-center justify-center rounded-full bg-marigold px-6 py-3 text-base font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover cursor-pointer"
                  >
                    Find someone new
                  </button>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Leave chat confirmation */}
      <BottomSheet
        open={leaveSheetOpen}
        onClose={() => setLeaveSheetOpen(false)}
        title="Leave this chat?"
      >
        <p className="m-0 text-[15px] leading-relaxed text-muted">
          Your messages will be cleared from this tab and the other person will be notified that you
          left.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => setLeaveSheetOpen(false)}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line bg-canvas px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-canvas-subtle whitespace-nowrap cursor-pointer"
          >
            Stay
          </button>
          <button
            type="button"
            onClick={handleConfirmLeave}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--terracotta-solid)] px-5 py-2.5 text-sm font-semibold text-[#FFFDF8] transition-colors hover:bg-terracotta-hover whitespace-nowrap cursor-pointer"
          >
            Leave chat
          </button>
        </div>
      </BottomSheet>

      {/* Block stranger confirmation */}
      <BottomSheet
        open={blockSheetOpen}
        onClose={() => setBlockSheetOpen(false)}
        title="Block this person?"
      >
        <p className="m-0 text-[15px] leading-relaxed text-muted">
          Blocking ends this chat immediately and skips matching with this person again on this
          browser for 30 days.
        </p>
        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={() => setBlockSheetOpen(false)}
            disabled={blockSubmitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line bg-canvas px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-canvas-subtle whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirmBlock}
            disabled={blockSubmitting}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[var(--terracotta-solid)] px-5 py-2.5 text-sm font-semibold text-[#FFFDF8] transition-colors hover:bg-terracotta-hover whitespace-nowrap cursor-pointer disabled:opacity-50"
          >
            {blockSubmitting ? 'Blocking…' : 'Block'}
          </button>
        </div>
      </BottomSheet>

      {/* Save chat confirmation (browser-only localStorage) */}
      <SaveChatConfirmSheet
        open={saveConfirmOpen}
        remainingToday={remainingSavesToday}
        error={saveError}
        onClose={() => {
          setSaveConfirmOpen(false);
          setSaveError(null);
        }}
        onConfirm={handleConfirmSaveChat}
      />

      {/* Saved chats list and read-only viewer */}
      <SavedChatsSheet
        open={savedChatsOpen}
        chats={savedChats}
        storageError={savedChatsError}
        onClose={() => setSavedChatsOpen(false)}
        onDelete={handleDeleteSavedChat}
        onDeleteAll={handleDeleteAllSavedChats}
      />

      {/* Report sheet */}
      <ReportSheet
        open={reportSheetOpen}
        submitting={reportSubmitting}
        error={reportError}
        onClose={() => setReportSheetOpen(false)}
        onSubmit={(reason, note) => {
          void handleSubmitReport(reason, note);
        }}
      />

      {/* Private self-harm support popup */}
      <SupportPopup
        open={supportPopupOpen}
        onEndChat={() => exitChatTo('gate', 'You left the chat. Take care of yourself.')}
        onStay={() => setSupportPopupOpen(false)}
      />

      {/* Underage 18+ reminder */}
      <AgeReminderModal
        open={ageReminderOpen}
        onLeave={() => exitChatTo('home')}
        onContinue={() => setAgeReminderOpen(false)}
      />
    </div>
  );
}
