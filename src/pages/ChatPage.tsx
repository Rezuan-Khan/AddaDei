import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  Ban,
  Flag,
  MoreVertical,
  X,
} from 'lucide-react';
import {
  PAGEHIDE_GRACE_MS,
  RECENT_ROOM_REPORT_WINDOW_MS,
  type BanInfo,
  type ChatEndReason,
  type ChatMessage,
  type CountryInfo,
  type DraftMetrics,
  type ReactionEmoji,
  type RegionPreference,
  type ReportReason,
} from '@/shared/chat-types';
import { DEFAULT_WORD_LIST, matchesWordList } from '@/shared/safety-filter';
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
import {
  clearActiveChat,
  loadActiveChat,
  loadGatePref,
  loadSessionToken,
  saveActiveChat,
  saveGatePref,
  saveSessionToken,
  sendUnloadBeacon,
} from '@/src/lib/chat-storage';
import {
  clearCachedBan,
  getOrCreateDeviceId,
  saveCachedBan,
} from '@/src/lib/device';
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
import { getChatSocket } from '@/src/lib/socket';

type ChatPhase = 'gate' | 'waiting' | 'active' | 'ended';

function createClientMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

export function ChatPage() {
  const { navigate } = useRouter();
  const initialGate = useMemo(() => loadGatePref(), []);
  const initialStoredChat = useMemo(() => loadActiveChat(), []);

  const [phase, setPhase] = useState<ChatPhase>(() => (initialStoredChat ? 'active' : 'gate'));
  const [region, setRegion] = useState<RegionPreference>(
    () => initialStoredChat?.region ?? initialGate.region,
  );
  const [ageConfirmed, setAgeConfirmed] = useState<boolean>(
    () => Boolean(initialStoredChat) || initialGate.ageConfirmed,
  );
  const [rulesAccepted, setRulesAccepted] = useState<boolean>(
    () => Boolean(initialStoredChat) || initialGate.rulesAccepted,
  );

  const [detectedCountry, setDetectedCountry] = useState<string | null>(null);
  const [countryChecked, setCountryChecked] = useState(false);

  const [severeWords, setSevereWords] = useState<string[]>(DEFAULT_WORD_LIST.severe);

  const [roomId, setRoomId] = useState<string | null>(() => initialStoredChat?.roomId ?? null);
  const [partnerCountry, setPartnerCountry] = useState<CountryInfo | null>(
    () => initialStoredChat?.partnerCountry ?? null,
  );
  const [partnerConnected, setPartnerConnected] = useState<boolean>(
    () => initialStoredChat?.partnerConnected ?? true,
  );
  const [partnerGraceMs, setPartnerGraceMs] = useState<number>(120_000);
  const [messages, setMessages] = useState<ChatMessage[]>(() => initialStoredChat?.messages ?? []);
  const [seenUpToId, setSeenUpToId] = useState<string | null>(
    () => initialStoredChat?.seenUpToId ?? null,
  );
  const [endReason, setEndReason] = useState<ChatEndReason | null>(null);
  const [canReportRecent, setCanReportRecent] = useState(false);

  const [draft, setDraft] = useState('');
  const [submittingGate, setSubmittingGate] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [resuming, setResuming] = useState<boolean>(() => Boolean(initialStoredChat));
  const [gateNotice, setGateNotice] = useState<string | null>(null);
  const [waitingNotice, setWaitingNotice] = useState<string | null>(null);
  const [warningBanner, setWarningBanner] = useState<string | null>(null);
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
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [openPickerMessageId, setOpenPickerMessageId] = useState<string | null>(null);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const [settings, setSettings] = useState<ChatSettings>(() => loadSettings());
  const [notificationSupport, setNotificationSupport] = useState<NotificationSupport>(() =>
    getNotificationPermission(),
  );

  const sessionTokenRef = useRef<string | null>(
    initialStoredChat?.sessionToken ?? loadSessionToken(),
  );
  const deviceIdRef = useRef<string | null>(null);
  const honeypotRef = useRef<string>('');
  const phaseRef = useRef<ChatPhase>(phase);
  const regionRef = useRef<RegionPreference>(region);
  const ageRef = useRef<boolean>(ageConfirmed);
  const rulesRef = useRef<boolean>(rulesAccepted);
  const settingsRef = useRef<ChatSettings>(settings);
  const confirmNextTimerRef = useRef<number | null>(null);
  const maskedHintTimerRef = useRef<number | null>(null);
  const saveNoticeTimerRef = useRef<number | null>(null);
  const recentReportTimerRef = useRef<number | null>(null);
  const lastSeenSentRef = useRef<string | null>(null);
  const seenIncomingIdsRef = useRef<Set<string>>(new Set());
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const isNearBottomRef = useRef(true);
  const pendingJoinRegionRef = useRef<RegionPreference | null>(null);

  phaseRef.current = phase;
  regionRef.current = region;
  ageRef.current = ageConfirmed;
  rulesRef.current = rulesAccepted;
  settingsRef.current = settings;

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

  // Typing on/off intent only (never draft text). Server relay is intentionally left untouched.
  const handleTypingChange = useCallback((_isTyping: boolean) => {
    // Ready for an optional future typing relay without sending draft content.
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
    if (perm === 'granted') {
      setSettings((prev) => {
        const next = { ...prev, alertsEnabled: true };
        saveSettings(next);
        return next;
      });
    } else {
      setSettings((prev) => {
        const next = { ...prev, alertsEnabled: false };
        saveSettings(next);
        return next;
      });
    }
  }, []);

  const getIdentity = useCallback(() => {
    if (!deviceIdRef.current) {
      deviceIdRef.current = getOrCreateDeviceId();
    }
    return { deviceId: deviceIdRef.current };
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

  // Persist tab gate preference so canceling the queue keeps choices handy.
  useEffect(() => {
    saveGatePref({ region, ageConfirmed, rulesAccepted });
  }, [region, ageConfirmed, rulesAccepted]);

  // Persist active chat snapshot in sessionStorage (2-minute TTL) for refresh recovery.
  useEffect(() => {
    if (phase === 'active' && roomId && sessionTokenRef.current) {
      saveActiveChat({
        sessionToken: sessionTokenRef.current,
        roomId,
        region,
        partnerCountry,
        partnerConnected,
        messages,
        seenUpToId,
      });
    } else if (phase === 'gate' || phase === 'ended') {
      clearActiveChat();
    }
  }, [phase, roomId, region, partnerCountry, partnerConnected, messages, seenUpToId]);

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

  const clearConfirmNext = useCallback(() => {
    if (confirmNextTimerRef.current !== null) {
      window.clearTimeout(confirmNextTimerRef.current);
      confirmNextTimerRef.current = null;
    }
    setConfirmNextArmed(false);
  }, []);

  const redirectToBan = useCallback(
    (ban: BanInfo) => {
      clearActiveChat();
      clearConfirmNext();
      clearMaskedHint();
      clearRecentReportWindow();
      saveCachedBan(ban);
      pendingJoinRegionRef.current = null;
      setSubmittingGate(false);
      setResuming(false);
      setRoomId(null);
      setMessages([]);
      setSeenUpToId(null);
      setPartnerCountry(null);
      setDraft('');
      setReportSheetOpen(false);
      setBlockSheetOpen(false);
      setLeaveSheetOpen(false);
      setMenuOpen(false);
      setSaveConfirmOpen(false);
      setSavedChatsOpen(false);
      setSupportPopupOpen(false);
      setAgeReminderOpen(false);
      setPartnerTyping(false);
      phaseRef.current = 'gate';
      navigate('/banned', { replace: true });
    },
    [clearConfirmNext, clearMaskedHint, clearRecentReportWindow, navigate],
  );

  // Load severe word list and check active ban status on mount.
  useEffect(() => {
    let active = true;

    fetch('/api/safety/word-list')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { severe?: unknown } | null) => {
        if (!active || !data || !Array.isArray(data.severe)) {
          return;
        }
        const cleaned = data.severe.filter((w): w is string => typeof w === 'string' && w.length > 0);
        setSevereWords(cleaned);
      })
      .catch(() => {
        // Keep bundled starter list if unreachable.
      });

    if (phaseRef.current === 'gate') {
      const { deviceId } = getIdentity();
      fetch('/api/safety/ban-status', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deviceId }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { banned?: boolean; ban?: BanInfo } | null) => {
          if (!active || !data) {
            return;
          }
          if (data.banned && data.ban) {
            redirectToBan(data.ban);
          } else {
            clearCachedBan();
          }
        })
        .catch(() => {
          // Server still enforces bans on queue:join.
        });
    }

    return () => {
      active = false;
    };
  }, [getIdentity, redirectToBan]);

  const emitSeenIfVisible = useCallback(
    (list: ChatMessage[], currentPhase: ChatPhase) => {
      if (currentPhase !== 'active') {
        return;
      }
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') {
        return;
      }
      const latestStranger = [...list].reverse().find((m) => m.sender === 'stranger');
      if (!latestStranger || latestStranger.id === lastSeenSentRef.current) {
        return;
      }
      const socket = getChatSocket();
      if (!socket.connected) {
        return;
      }
      lastSeenSentRef.current = latestStranger.id;
      socket.emit('chat:seen', { upToMessageId: latestStranger.id });
    },
    [],
  );

  // Trigger Seen status when new stranger messages arrive or when returning to the tab.
  useEffect(() => {
    emitSeenIfVisible(messages, phase);
  }, [messages, phase, emitSeenIfVisible]);

  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        emitSeenIfVisible(messages, phase);
      }
    };
    window.addEventListener('focus', handleVisibility);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', handleVisibility);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [messages, phase, emitSeenIfVisible]);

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
      if (target?.closest('[data-reaction-root="true"]') || target?.closest('[data-reaction-trigger="true"]')) {
        return;
      }
      setOpenPickerMessageId(null);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [openPickerMessageId]);

  const joinQueue = useCallback(
    (chosenRegion: RegionPreference, noticeToClear = true) => {
      const socket = getChatSocket();
      if (noticeToClear) {
        setGateNotice(null);
        setWaitingNotice(null);
        setErrorBanner(null);
      }
      setSubmittingGate(true);
      setEndReason(null);
      setOpenPickerMessageId(null);
      setWarningBanner(null);
      clearMaskedHint();
      clearRecentReportWindow();
      clearConfirmNext();

      const doJoin = () => {
        const { deviceId } = getIdentity();
        socket.emit(
          'queue:join',
          {
            sessionToken: sessionTokenRef.current ?? undefined,
            deviceId,
            honeypot: honeypotRef.current || undefined,
            region: chosenRegion,
            ageConfirmed: ageRef.current,
            rulesAccepted: rulesRef.current,
          },
          (ack) => {
            setSubmittingGate(false);
            if (!ack?.ok) {
              if (ack?.ban) {
                redirectToBan(ack.ban);
                return;
              }
              setErrorBanner(ack?.error ?? 'Could not join the queue. Please try again.');
              phaseRef.current = 'gate';
              setPhase('gate');
              return;
            }
            if (ack.sessionToken) {
              sessionTokenRef.current = ack.sessionToken;
              saveSessionToken(ack.sessionToken);
            }
            if (ack.countryCode !== undefined) {
              setDetectedCountry(ack.countryCode);
              setCountryChecked(true);
            }
            if (phaseRef.current !== 'active') {
              phaseRef.current = 'waiting';
              setPhase('waiting');
            }
          },
        );
      };

      if (socket.connected) {
        pendingJoinRegionRef.current = null;
        doJoin();
      } else {
        pendingJoinRegionRef.current = chosenRegion;
        socket.connect();
      }
    },
    [
      clearConfirmNext,
      clearMaskedHint,
      clearRecentReportWindow,
      getIdentity,
      redirectToBan,
    ],
  );

  // Connect Socket.IO and bind server-authoritative events.
  useEffect(() => {
    const socket = getChatSocket();

    const onConnect = () => {
      setReconnecting(false);
      setErrorBanner(null);

      if (phaseRef.current === 'active' && sessionTokenRef.current) {
        const { deviceId } = getIdentity();
        socket.emit(
          'session:resume',
          { sessionToken: sessionTokenRef.current, deviceId },
          (ack) => {
            setResuming(false);
            if (ack?.status === 'banned' && ack.ban) {
              redirectToBan(ack.ban);
              return;
            }
            if (ack?.ok && ack.status === 'active' && ack.snapshot) {
              const snap = ack.snapshot;
              sessionTokenRef.current = snap.sessionToken;
              saveSessionToken(snap.sessionToken);
              setRoomId(snap.roomId);
              setRegion(snap.region);
              setPartnerCountry(snap.partnerCountry);
              setPartnerConnected(snap.partnerConnected);
              if (snap.partnerGraceMs !== undefined) {
                setPartnerGraceMs(snap.partnerGraceMs);
              }
              setMessages(snap.messages);
              setSeenUpToId(snap.seenUpToId);
              clearRecentReportWindow();
              setPhase('active');
              window.requestAnimationFrame(() => scrollToBottom(false));
            } else {
              clearActiveChat();
              clearRecentReportWindow();
              setRoomId(null);
              setMessages([]);
              setSeenUpToId(null);
              setPartnerCountry(null);
              phaseRef.current = 'gate';
              setPhase('gate');
              setGateNotice('Your previous chat ended while you were away.');
            }
          },
        );
      } else if (pendingJoinRegionRef.current) {
        const queuedRegion = pendingJoinRegionRef.current;
        pendingJoinRegionRef.current = null;
        joinQueue(queuedRegion, false);
      } else if (phaseRef.current === 'waiting') {
        joinQueue(regionRef.current, false);
      } else {
        setResuming(false);
      }
    };

    const onDisconnect = () => {
      if (phaseRef.current === 'active' || phaseRef.current === 'waiting') {
        setReconnecting(true);
      }
      setSubmittingGate(false);
    };

    const onConnectError = () => {
      if (phaseRef.current === 'gate') {
        pendingJoinRegionRef.current = null;
        setSubmittingGate(false);
        setErrorBanner('Could not reach the server. Check your connection and try again.');
      } else {
        setReconnecting(true);
      }
    };

    const onHello = ({ countryCode }: { countryCode: string | null }) => {
      setDetectedCountry(countryCode);
      setCountryChecked(true);
    };

    const onWaiting = ({ region: queuedRegion }: { region: RegionPreference }) => {
      setRegion(queuedRegion);
      setRoomId(null);
      setMessages([]);
      setSeenUpToId(null);
      setPartnerCountry(null);
      setEndReason(null);
      setSubmittingGate(false);
      setPhase('waiting');
    };

    const onMatched = (payload: {
      sessionToken: string;
      roomId: string;
      region: RegionPreference;
      partnerCountry: CountryInfo | null;
    }) => {
      sessionTokenRef.current = payload.sessionToken;
      saveSessionToken(payload.sessionToken);
      lastSeenSentRef.current = null;
      seenIncomingIdsRef.current.clear();
      setRoomId(payload.roomId);
      setRegion(payload.region);
      setPartnerCountry(payload.partnerCountry);
      setPartnerConnected(true);
      setMessages([]);
      setSeenUpToId(null);
      setDraft('');
      setEndReason(null);
      setErrorBanner(null);
      setGateNotice(null);
      setWaitingNotice(null);
      setWarningBanner(null);
      clearMaskedHint();
      clearRecentReportWindow();
      setSubmittingGate(false);
      setResuming(false);
      setOpenPickerMessageId(null);
      setPartnerTyping(false);
      clearConfirmNext();
      phaseRef.current = 'active';
      setPhase('active');
      if (settingsRef.current.soundEnabled) {
        playMatchChime();
      }
      if (settingsRef.current.alertsEnabled) {
        showPrivateBrowserAlert('matched');
      }
    };

    const onMessage = (incoming: ChatMessage) => {
      const alreadySeen = seenIncomingIdsRef.current.has(incoming.id);
      if (!alreadySeen) {
        seenIncomingIdsRef.current.add(incoming.id);
        if (seenIncomingIdsRef.current.size > 1200) {
          seenIncomingIdsRef.current.clear();
          seenIncomingIdsRef.current.add(incoming.id);
        }
      }
      setMessages((prev) => {
        if (prev.some((m) => m.id === incoming.id)) {
          return prev;
        }
        return [...prev, incoming];
      });
      if (!alreadySeen && incoming.sender === 'stranger') {
        if (settingsRef.current.soundEnabled) {
          playMessageChime();
        }
        if (settingsRef.current.alertsEnabled) {
          showPrivateBrowserAlert('message');
        }
      }
      if (isNearBottomRef.current) {
        window.requestAnimationFrame(() => scrollToBottom(true));
      } else {
        setShowJumpToLatest(true);
      }
    };

    const onReaction = ({
      messageId,
      reactions,
    }: {
      messageId: string;
      reactions: ChatMessage['reactions'];
    }) => {
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, reactions } : m)),
      );
    };

    const onSeen = ({ upToMessageId }: { upToMessageId: string }) => {
      setSeenUpToId(upToMessageId);
    };

    const onPartnerStatus = ({ connected, graceMs }: { connected: boolean; graceMs?: number }) => {
      setPartnerConnected(connected);
      if (graceMs !== undefined) {
        setPartnerGraceMs(graceMs);
      }
    };

    const onEnded = ({
      reason,
      canReportRecent: allowRecent,
    }: {
      reason: ChatEndReason;
      canReportRecent?: boolean;
    }) => {
      clearActiveChat();
      clearConfirmNext();
      setLeaveSheetOpen(false);
      setOpenPickerMessageId(null);
      setPartnerConnected(false);
      setEndReason(reason);
      clearRecentReportWindow();
      if (allowRecent) {
        setCanReportRecent(true);
        recentReportTimerRef.current = window.setTimeout(() => {
          setCanReportRecent(false);
          recentReportTimerRef.current = null;
        }, RECENT_ROOM_REPORT_WINDOW_MS);
      }
      phaseRef.current = 'ended';
      setPhase('ended');
      window.requestAnimationFrame(() => scrollToBottom(true));
    };

    const onError = ({ message }: { message: string }) => {
      setErrorBanner(message);
    };

    const onSafetyWarning = ({ message }: { message: string }) => {
      setWarningBanner(message);
    };

    const onAgeReminder = () => {
      setAgeReminderOpen(true);
    };

    const onSelfHarm = () => {
      setSupportPopupOpen(true);
    };

    const onBanned = (ban: BanInfo) => {
      redirectToBan(ban);
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('session:hello', onHello);
    socket.on('queue:waiting', onWaiting);
    socket.on('chat:matched', onMatched);
    socket.on('chat:message', onMessage);
    socket.on('chat:reaction', onReaction);
    socket.on('chat:seen', onSeen);
    socket.on('partner:status', onPartnerStatus);
    socket.on('chat:ended', onEnded);
    socket.on('chat:error', onError);
    socket.on('safety:warning', onSafetyWarning);
    socket.on('safety:age-reminder', onAgeReminder);
    socket.on('safety:self-harm', onSelfHarm);
    socket.on('safety:banned', onBanned);

    if (socket.connected) {
      onConnect();
    } else {
      socket.connect();
    }

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('session:hello', onHello);
      socket.off('queue:waiting', onWaiting);
      socket.off('chat:matched', onMatched);
      socket.off('chat:message', onMessage);
      socket.off('chat:reaction', onReaction);
      socket.off('chat:seen', onSeen);
      socket.off('partner:status', onPartnerStatus);
      socket.off('chat:ended', onEnded);
      socket.off('chat:error', onError);
      socket.off('safety:warning', onSafetyWarning);
      socket.off('safety:age-reminder', onAgeReminder);
      socket.off('safety:self-harm', onSelfHarm);
      socket.off('safety:banned', onBanned);
    };
  }, [
    clearConfirmNext,
    clearMaskedHint,
    clearRecentReportWindow,
    getIdentity,
    joinQueue,
    redirectToBan,
    scrollToBottom,
  ]);

  // Notify server on page close / reload so the 10-second close grace window applies.
  useEffect(() => {
    const handlePageHide = () => {
      if (phaseRef.current === 'active' || phaseRef.current === 'waiting') {
        sendUnloadBeacon(sessionTokenRef.current);
      }
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => window.removeEventListener('pagehide', handlePageHide);
  }, []);

  // Cleanup on SPA unmount: leave queue or signal short close grace.
  useEffect(() => {
    return () => {
      clearConfirmNext();
      clearMaskedHint();
      clearRecentReportWindow();
      if (saveNoticeTimerRef.current !== null) {
        window.clearTimeout(saveNoticeTimerRef.current);
        saveNoticeTimerRef.current = null;
      }
      const socket = getChatSocket();
      if (phaseRef.current === 'waiting' && socket.connected) {
        socket.emit('queue:cancel');
      } else if (phaseRef.current === 'active') {
        sendUnloadBeacon(sessionTokenRef.current);
        if (socket.connected) {
          socket.emit('session:pagehide');
        }
      }
      if (socket.connected) {
        socket.disconnect();
      }
    };
  }, [clearConfirmNext, clearMaskedHint, clearRecentReportWindow]);

  const draftBlockedHint = useMemo(() => {
    if (phase !== 'active' || draft.trim().length === 0) {
      return null;
    }
    return matchesWordList(draft, severeWords)
      ? 'Remove severe or explicit wording before sending.'
      : null;
  }, [draft, phase, severeWords]);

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
    clearActiveChat();
    clearMaskedHint();
    clearRecentReportWindow();
    setMessages([]);
    setSeenUpToId(null);
    setRoomId(null);
    setPartnerCountry(null);
    setPartnerTyping(false);
    setDraft('');
    setWaitingNotice(null);
    setWarningBanner(null);
    setErrorBanner(null);
    phaseRef.current = 'waiting';
    setPhase('waiting');

    const socket = getChatSocket();
    if (socket.connected) {
      socket.emit('chat:next', { region: regionRef.current });
    } else {
      joinQueue(regionRef.current);
    }
  }, [clearConfirmNext, clearMaskedHint, clearRecentReportWindow, confirmNextArmed, joinQueue]);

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
    reportSheetOpen,
    saveConfirmOpen,
    savedChatsOpen,
    supportPopupOpen,
  ]);

  const handleCancelQueue = () => {
    pendingJoinRegionRef.current = null;
    const socket = getChatSocket();
    if (socket.connected) {
      socket.emit('queue:cancel');
    }
    setSubmittingGate(false);
    setWaitingNotice(null);
    phaseRef.current = 'gate';
    setPhase('gate');
  };

  const handleSwitchWorldwide = () => {
    setRegion('worldwide');
    const socket = getChatSocket();
    if (socket.connected) {
      socket.emit('queue:update-region', { region: 'worldwide' });
    }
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
    clearActiveChat();
    clearMaskedHint();
    clearRecentReportWindow();
    const socket = getChatSocket();
    if (socket.connected && phaseRef.current === 'active') {
      socket.emit('chat:leave');
    }
    setRoomId(null);
    setMessages([]);
    setSeenUpToId(null);
    setPartnerCountry(null);
    setPartnerTyping(false);
    setDraft('');
    setEndReason(null);
    setWarningBanner(null);
    setErrorBanner(null);
    setWaitingNotice(null);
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

  const handleSubmitReport = (reason: ReportReason, note: string) => {
    const socket = getChatSocket();
    if (!socket.connected) {
      setReportError('Could not reach the server. Check your connection and try again.');
      return;
    }
    setReportSubmitting(true);
    setReportError(null);
    socket.emit('chat:report', { reason, note }, (ack) => {
      setReportSubmitting(false);
      if (!ack?.ok) {
        setReportError(ack?.error ?? 'Could not submit your report. Please try again.');
        return;
      }
      setReportSheetOpen(false);
      setMenuOpen(false);
      clearActiveChat();
      clearConfirmNext();
      clearMaskedHint();
      clearRecentReportWindow();
      setRoomId(null);
      setMessages([]);
      setSeenUpToId(null);
      setPartnerCountry(null);
      setPartnerTyping(false);
      setDraft('');
      setEndReason(null);
      setWarningBanner(null);
      setErrorBanner(null);

      setWaitingNotice('Report submitted. Finding someone new…');
      phaseRef.current = 'waiting';
      setPhase('waiting');
    });
  };

  const handleConfirmBlock = () => {
    const socket = getChatSocket();
    if (!socket.connected) {
      setBlockSheetOpen(false);
      setErrorBanner('Could not reach the server. Check your connection and try again.');
      return;
    }
    setBlockSubmitting(true);
    socket.emit('chat:block', (ack) => {
      setBlockSubmitting(false);
      setBlockSheetOpen(false);
      setMenuOpen(false);
      if (!ack?.ok) {
        setErrorBanner(ack?.error ?? 'Could not block this person.');
        return;
      }
      clearActiveChat();
      clearConfirmNext();
      clearMaskedHint();
      clearRecentReportWindow();
      setRoomId(null);
      setMessages([]);
      setSeenUpToId(null);
      setPartnerCountry(null);
      setDraft('');
      setEndReason(null);
      setWarningBanner(null);
      setErrorBanner(null);
      setWaitingNotice(null);
      setGateNotice('Person blocked. You will not be matched again while the server runs.');
      phaseRef.current = 'gate';
      setPhase('gate');
    });
  };

  const handleSendMessage = (metrics: DraftMetrics) => {
    const trimmed = draft.trim();
    if (!trimmed || phase !== 'active' || reconnecting || draftBlockedHint) {
      return;
    }
    const socket = getChatSocket();
    if (!socket.connected) {
      setReconnecting(true);
      return;
    }

    const clientMessageId = createClientMessageId();
    const optimistic: ChatMessage = {
      id: `pending_${clientMessageId}`,
      clientMessageId,
      sender: 'me',
      text: trimmed,
      sentAt: Date.now(),
      reactions: { mine: null, stranger: null },
      pending: true,
    };

    setDraft('');
    setErrorBanner(null);
    setOpenPickerMessageId(null);
    setMessages((prev) => [...prev, optimistic]);
    window.requestAnimationFrame(() => scrollToBottom(true));

    socket.emit('chat:send', { clientMessageId, text: trimmed, metrics }, (ack) => {
      if (ack?.ok && ack.message) {
        const confirmed = ack.message;
        setMessages((prev) => {
          const withoutDup = prev.filter(
            (m) => m.id !== confirmed.id && m.id !== optimistic.id,
          );
          return [...withoutDup, confirmed];
        });
        if (ack.masked) {
          setMaskedHint(true);
          if (maskedHintTimerRef.current !== null) {
            window.clearTimeout(maskedHintTimerRef.current);
          }
          maskedHintTimerRef.current = window.setTimeout(() => {
            setMaskedHint(false);
            maskedHintTimerRef.current = null;
          }, 6000);
        }
        return;
      }

      setMessages((prev) => prev.filter((m) => m.id !== optimistic.id));
      if (ack?.selfHarmSupport) {
        setSupportPopupOpen(true);
        return;
      }
      if (ack?.ageReminder) {
        setAgeReminderOpen(true);
        return;
      }
      if (ack?.ban) {
        redirectToBan(ack.ban);
        return;
      }
      setDraft((current) => (current.length === 0 ? trimmed : current));
      setErrorBanner(ack?.error ?? 'Message could not be sent.');
    });
  };

  const handleReact = (messageId: string, emoji: ReactionEmoji) => {
    setOpenPickerMessageId(null);
    if (phase !== 'active') {
      return;
    }
    const socket = getChatSocket();
    if (!socket.connected) {
      return;
    }
    socket.emit('chat:react', { messageId, emoji });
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

  const partnerWaitingCopy =
    partnerGraceMs <= PAGEHIDE_GRACE_MS + 1000
      ? 'The other person may have reloaded or closed the page — waiting a few seconds…'
      : 'Connection lost — waiting up to 2 minutes for them to reconnect…';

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
                  <h1 className="m-0 truncate font-display text-[15px] font-bold leading-tight text-ink">
                    {phase === 'ended'
                      ? 'Chat ended'
                      : partnerTyping
                        ? 'Stranger is typing…'
                        : 'Connected'}
                  </h1>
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
              <Link to="/" className="inline-flex items-center gap-2 no-underline">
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

        {/* Subtle status banners for reconnect / partner disconnect / warnings / save feedback */}
        {reconnecting && (phase === 'active' || phase === 'waiting') && (
          <div
            role="status"
            aria-live="polite"
            className="shrink-0 border-b border-line bg-canvas-subtle px-4 py-2 text-center text-sm font-medium text-ink"
          >
            Connection dropped — reconnecting…
          </div>
        )}

        {resuming && phase === 'active' && !reconnecting && (
          <div
            role="status"
            aria-live="polite"
            className="shrink-0 border-b border-line bg-canvas-subtle px-4 py-2 text-center text-sm font-medium text-muted"
          >
            Restoring your chat…
          </div>
        )}

        {phase === 'active' && !partnerConnected && !reconnecting && (
          <div
            role="status"
            aria-live="polite"
            className="shrink-0 border-b border-line bg-terracotta-soft px-4 py-2 text-center text-sm font-medium text-terracotta-text"
          >
            {partnerWaitingCopy}
          </div>
        )}

        {warningBanner && (phase === 'active' || phase === 'ended') && (
          <div
            role="alert"
            className="flex shrink-0 items-center justify-between gap-3 border-b border-marigold/60 bg-canvas-subtle px-4 py-2 text-sm font-medium text-ink"
          >
            <span className="min-w-0 flex-1 text-center">{warningBanner}</span>
            <button
              type="button"
              onClick={() => setWarningBanner(null)}
              aria-label="Dismiss warning"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface-hover hover:text-ink cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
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
            className="shrink-0 border-b border-terracotta/30 bg-terracotta-soft px-4 py-2 text-center text-sm font-medium text-terracotta-text"
          >
            {errorBanner}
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
                honeypotRef.current = honeypot;
                joinQueue(region);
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
                className="min-h-0 flex-1 overflow-y-auto px-3 py-4 sm:px-4 sm:py-5"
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
                            onTogglePicker={() =>
                              setOpenPickerMessageId((prev) => (prev === msg.id ? null : msg.id))
                            }
                            onReact={(emoji) => handleReact(msg.id, emoji)}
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
                        {endReason === 'partner-timeout'
                          ? 'Stranger left the chat'
                          : 'Stranger left the chat'}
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

              {phase === 'active' && partnerTyping && <TypingIndicator />}

              {phase === 'active' ? (
                <ChatComposer
                  value={draft}
                  disabled={reconnecting || resuming}
                  confirmNextArmed={confirmNextArmed}
                  inlineHint={draftBlockedHint}
                  placeholder={reconnecting ? 'Reconnecting…' : 'Type a message'}
                  onChange={setDraft}
                  onSend={handleSendMessage}
                  onNextTap={handleNextTap}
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
                    onClick={() => joinQueue(region)}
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
          Blocking ends this chat immediately and keeps you from being matched with this person
          again while the block remains in server memory.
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
        onSubmit={handleSubmitReport}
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
