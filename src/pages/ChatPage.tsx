import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  Ban,
  Flag,
  LogOut,
  SkipForward,
  SlidersHorizontal,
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
import { EntryGate } from '@/src/components/chat/EntryGate';
import { MessageBubble } from '@/src/components/chat/MessageBubble';
import { ReportSheet } from '@/src/components/chat/ReportSheet';
import { SettingsPanel } from '@/src/components/chat/SettingsPanel';
import { SupportPopup } from '@/src/components/chat/SupportPopup';
import { WaitingScreen } from '@/src/components/chat/WaitingScreen';
import { ClinkingCups } from '@/src/components/ClinkingCups';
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
  getBrowserFingerprint,
  getOrCreateDeviceId,
  saveCachedBan,
} from '@/src/lib/device';
import { Link, useRouter } from '@/src/lib/router';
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

const SIDEBAR_TIPS = [
  'Phone numbers, links, emails, and social handles are replaced with *** automatically.',
  'Live messages stay in memory only and disappear when the chat ends.',
  'You can report, block, leave, or move to the next person at any time.',
];

function createClientMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().replace(/-/g, '');
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

interface SidePanelContentProps {
  canModerate: boolean;
  settings: ChatSettings;
  notificationSupport: NotificationSupport;
  onOpenReport: () => void;
  onOpenBlock: () => void;
  onToggleSound: (enabled: boolean) => void;
  onToggleAlerts: (enabled: boolean) => void;
}

function SidePanelContent({
  canModerate,
  settings,
  notificationSupport,
  onOpenReport,
  onOpenBlock,
  onToggleSound,
  onToggleAlerts,
}: SidePanelContentProps) {
  return (
    <div className="space-y-6">
      {canModerate && (
        <div className="space-y-2 border-b border-line pb-5">
          <h2 className="m-0 font-display text-sm font-bold text-ink">This chat</h2>
          <button
            type="button"
            onClick={onOpenReport}
            className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border border-line bg-canvas px-3.5 py-2 text-left text-sm font-semibold text-terracotta-text transition-colors hover:bg-terracotta-soft cursor-pointer"
          >
            <Flag className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Report stranger</span>
          </button>
          <button
            type="button"
            onClick={onOpenBlock}
            className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl border border-line bg-canvas px-3.5 py-2 text-left text-sm font-semibold text-ink transition-colors hover:bg-canvas-subtle cursor-pointer"
          >
            <Ban className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Block stranger</span>
          </button>
        </div>
      )}

      <SettingsPanel
        settings={settings}
        notificationSupport={notificationSupport}
        onToggleSound={onToggleSound}
        onToggleAlerts={onToggleAlerts}
      />

      <div className="border-t border-line pt-5">
        <h2 className="m-0 font-display text-sm font-bold text-ink">Safety tips</h2>
        <ul className="mt-2.5 list-none space-y-2.5 p-0 text-sm leading-relaxed text-muted">
          {SIDEBAR_TIPS.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </div>

      <div className="hidden border-t border-line pt-5 lg:block">
        <h2 className="m-0 font-display text-sm font-bold text-ink">Keyboard shortcuts</h2>
        <dl className="mt-2.5 space-y-1.5 text-sm">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">Send message</dt>
            <dd className="m-0 font-semibold text-ink">Enter</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">New line</dt>
            <dd className="m-0 font-semibold text-ink">Shift + Enter</dd>
          </div>
          <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">Next stranger</dt>
            <dd className="m-0 font-semibold text-ink">Esc twice</dd>
          </div>
        </dl>
      </div>
    </div>
  );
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

  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileResetKey, setTurnstileResetKey] = useState(0);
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
  const [matchKey, setMatchKey] = useState(0);

  const [draft, setDraft] = useState('');
  const [submittingGate, setSubmittingGate] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [resuming, setResuming] = useState<boolean>(() => Boolean(initialStoredChat));
  const [gateNotice, setGateNotice] = useState<string | null>(null);
  const [waitingNotice, setWaitingNotice] = useState<string | null>(null);
  const [warningBanner, setWarningBanner] = useState<string | null>(null);
  const [maskedHint, setMaskedHint] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const [confirmNextArmed, setConfirmNextArmed] = useState(false);
  const [leaveSheetOpen, setLeaveSheetOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [reportSheetOpen, setReportSheetOpen] = useState(false);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [blockSheetOpen, setBlockSheetOpen] = useState(false);
  const [blockSubmitting, setBlockSubmitting] = useState(false);
  const [supportPopupOpen, setSupportPopupOpen] = useState(false);
  const [ageReminderOpen, setAgeReminderOpen] = useState(false);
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
  const fingerprintRef = useRef<string | null>(null);
  const turnstileTokenRef = useRef<string | null>(null);
  const phaseRef = useRef<ChatPhase>(phase);
  const regionRef = useRef<RegionPreference>(region);
  const ageRef = useRef<boolean>(ageConfirmed);
  const rulesRef = useRef<boolean>(rulesAccepted);
  const settingsRef = useRef<ChatSettings>(settings);
  const confirmNextTimerRef = useRef<number | null>(null);
  const maskedHintTimerRef = useRef<number | null>(null);
  const recentReportTimerRef = useRef<number | null>(null);
  const lastSeenSentRef = useRef<string | null>(null);
  const seenIncomingIdsRef = useRef<Set<string>>(new Set());
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef(true);
  const hasRestoredOnMountRef = useRef(Boolean(initialStoredChat));
  const pendingJoinRegionRef = useRef<RegionPreference | null>(null);

  phaseRef.current = phase;
  regionRef.current = region;
  ageRef.current = ageConfirmed;
  rulesRef.current = rulesAccepted;
  turnstileTokenRef.current = turnstileToken;
  settingsRef.current = settings;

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
    if (!fingerprintRef.current) {
      fingerprintRef.current = getBrowserFingerprint();
    }
    return { deviceId: deviceIdRef.current, fingerprint: fingerprintRef.current };
  }, []);

  const resetTurnstile = useCallback(() => {
    turnstileTokenRef.current = null;
    setTurnstileToken(null);
    setTurnstileResetKey((prev) => prev + 1);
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

  // Keep /chat marked noindex whenever mounted.
  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    meta.setAttribute('data-adda-noindex', 'true');
    document.head.appendChild(meta);
    return () => {
      meta.remove();
    };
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
      setDrawerOpen(false);
      setSupportPopupOpen(false);
      setAgeReminderOpen(false);
      phaseRef.current = 'gate';
      navigate('/banned', { replace: true });
    },
    [clearConfirmNext, clearMaskedHint, clearRecentReportWindow, navigate],
  );

  // Load runtime Turnstile config, editable severe word list, and check active ban status on mount.
  useEffect(() => {
    let active = true;

    fetch('/api/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { turnstileSiteKey?: string | null } | null) => {
        if (!active || !data) {
          return;
        }
        setTurnstileSiteKey(
          typeof data.turnstileSiteKey === 'string' && data.turnstileSiteKey.length > 0
            ? data.turnstileSiteKey
            : null,
        );
      })
      .catch(() => {
        // Leave Turnstile disabled if config request fails.
      });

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
      const { deviceId, fingerprint } = getIdentity();
      fetch('/api/safety/ban-status', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deviceId, fingerprint }),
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
        const { deviceId, fingerprint } = getIdentity();
        const usedToken = turnstileTokenRef.current ?? undefined;
        socket.emit(
          'queue:join',
          {
            sessionToken: sessionTokenRef.current ?? undefined,
            deviceId,
            fingerprint,
            turnstileToken: usedToken,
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
              if (ack?.requireTurnstile) {
                resetTurnstile();
              }
              setErrorBanner(ack?.error ?? 'Could not join the queue. Please try again.');
              phaseRef.current = 'gate';
              setPhase('gate');
              return;
            }
            if (usedToken) {
              resetTurnstile();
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
      resetTurnstile,
    ],
  );

  // Connect Socket.IO and bind server-authoritative events.
  useEffect(() => {
    const socket = getChatSocket();

    const onConnect = () => {
      setReconnecting(false);
      setErrorBanner(null);

      if (phaseRef.current === 'active' && sessionTokenRef.current) {
        const { deviceId, fingerprint } = getIdentity();
        socket.emit(
          'session:resume',
          { sessionToken: sessionTokenRef.current, deviceId, fingerprint },
          (ack) => {
            setResuming(false);
            hasRestoredOnMountRef.current = false;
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
      setMatchKey((prev) => prev + 1);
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

    const onError = ({
      message,
      requireTurnstile,
    }: {
      message: string;
      requireTurnstile?: boolean;
    }) => {
      setErrorBanner(message);
      if (requireTurnstile) {
        resetTurnstile();
        clearActiveChat();
        clearConfirmNext();
        setRoomId(null);
        setMessages([]);
        setSeenUpToId(null);
        setPartnerCountry(null);
        setWaitingNotice(null);
        phaseRef.current = 'gate';
        setPhase('gate');
      }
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
    resetTurnstile,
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
      }, 4000);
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
        drawerOpen ||
        reportSheetOpen ||
        blockSheetOpen ||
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
    drawerOpen,
    handleNextTap,
    leaveSheetOpen,
    openPickerMessageId,
    reportSheetOpen,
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
    setDrawerOpen(false);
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
    setDrawerOpen(false);
    setOpenPickerMessageId(null);
    setReportError(null);
    setReportSheetOpen(true);
  };

  const handleOpenBlock = () => {
    setDrawerOpen(false);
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
      setDrawerOpen(false);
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

      if (ack.requireTurnstile) {
        resetTurnstile();
        setGateNotice('Report submitted. Complete the check to start a new chat.');
        phaseRef.current = 'gate';
        setPhase('gate');
        return;
      }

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
      setDrawerOpen(false);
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
      setGateNotice('Person blocked. You will not be matched again for 30 days.');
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

  return (
    <div className="flex h-[100dvh] w-full flex-col bg-canvas text-ink pt-safe pb-safe md:p-5 lg:p-6">
      <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 gap-6">
        {/* Main chat column: full screen on phone, centered card on tablet, paired with sidebar on desktop */}
        <section
          aria-label="Chat workspace"
          className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col bg-surface md:overflow-hidden md:rounded-2xl md:border md:border-line md:shadow-[var(--shadow-soft)] lg:mx-0 lg:max-w-none"
        >
          <header className="flex h-16 shrink-0 items-center justify-between gap-2 border-b border-line bg-surface px-2.5 sm:gap-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2">
              {phase !== 'active' ? (
                <Link
                  to="/"
                  aria-label="Back to home"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-hover hover:text-ink"
                >
                  <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setLeaveSheetOpen(true)}
                  aria-label="Leave chat"
                  className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted transition-colors hover:bg-surface-hover hover:text-ink sm:inline-flex lg:hidden cursor-pointer"
                >
                  <ArrowLeft className="h-5 w-5" aria-hidden="true" />
                </button>
              )}

              <AddaDeiLogo variant="badge" className="h-8 w-8 shrink-0" />

              <div className="min-w-0">
                {phase === 'active' || phase === 'ended' ? (
                  <>
                    <h1 className="m-0 truncate font-display text-base font-bold leading-tight text-ink">
                      {phase === 'ended' ? 'Chat ended' : 'Stranger'}
                    </h1>
                    {partnerCountry && (
                      <p className="m-0 truncate text-xs leading-tight text-muted">
                        <span aria-hidden="true" className="mr-1">
                          {partnerCountry.flag}
                        </span>
                        {partnerCountry.name}
                      </p>
                    )}
                  </>
                ) : (
                  <h1 className="m-0 truncate font-display text-base font-bold text-ink">
                    Adda Dei
                  </h1>
                )}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              {phase === 'active' && (
                <>
                  <button
                    type="button"
                    onClick={handleOpenReport}
                    aria-label="Report stranger"
                    title="Report stranger"
                    className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas text-muted transition-colors hover:bg-terracotta-soft hover:text-terracotta-text sm:inline-flex cursor-pointer"
                  >
                    <Flag className="h-4 w-4" aria-hidden="true" />
                  </button>

                  <button
                    type="button"
                    onClick={handleNextTap}
                    aria-live="polite"
                    className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer sm:px-3.5 ${
                      confirmNextArmed
                        ? 'bg-[var(--terracotta-solid)] text-[#FFFDF8] hover:bg-terracotta-hover'
                        : 'border border-line bg-canvas text-ink hover:bg-canvas-subtle'
                    }`}
                  >
                    <SkipForward className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{confirmNextArmed ? 'Confirm?' : 'Next'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setLeaveSheetOpen(true)}
                    aria-label="Leave chat"
                    className="inline-flex h-11 min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-line bg-canvas px-2.5 text-sm font-semibold text-terracotta-text transition-colors hover:bg-terracotta-soft whitespace-nowrap shrink-0 cursor-pointer sm:px-3.5"
                  >
                    <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="hidden sm:inline">Leave</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open safety and settings menu"
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-canvas text-ink transition-colors hover:bg-canvas-subtle lg:hidden cursor-pointer"
              >
                <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              </button>

              {phase !== 'active' && (
                <Link
                  to="/"
                  className="hidden min-h-[44px] items-center rounded-xl border border-line bg-canvas px-4 py-2 text-sm font-semibold text-ink transition-colors hover:bg-canvas-subtle whitespace-nowrap lg:inline-flex"
                >
                  Back to home
                </Link>
              )}
            </div>
          </header>

          {/* Subtle status banners for reconnect / partner disconnect / errors */}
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
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-hover hover:text-ink cursor-pointer"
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
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-hover hover:text-ink cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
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
                turnstileSiteKey={turnstileSiteKey}
                turnstileToken={turnstileToken}
                turnstileResetKey={turnstileResetKey}
                notice={gateNotice}
                error={errorBanner}
                onRegionChange={setRegion}
                onAgeChange={setAgeConfirmed}
                onRulesChange={setRulesAccepted}
                onTurnstileVerify={(token) => {
                  turnstileTokenRef.current = token;
                  setTurnstileToken(token);
                  setErrorBanner(null);
                }}
                onTurnstileExpire={() => {
                  turnstileTokenRef.current = null;
                  setTurnstileToken(null);
                }}
                onTurnstileError={() => {
                  turnstileTokenRef.current = null;
                  setTurnstileToken(null);
                  setErrorBanner('Could not load the human check. Please reload and try again.');
                }}
                onSubmit={() => joinQueue(region)}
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
                  className="min-h-0 flex-1 overflow-y-auto bg-canvas px-3 py-5 sm:px-5 sm:py-6"
                >
                  <div className="mx-auto flex max-w-2xl flex-col">
                    {/* Match introduction banner */}
                    <div className="mb-6 flex flex-col items-center border-b border-line pb-5 text-center">
                      {!hasRestoredOnMountRef.current && (
                        <ClinkingCups
                          key={matchKey}
                          mode="once"
                          className="mb-2 h-14 w-24"
                          label="Two tea cups clinked to start the chat"
                        />
                      )}
                      <p className="m-0 text-sm font-semibold text-ink">
                        {partnerCountry
                          ? `You are chatting with someone from ${partnerCountry.flag} ${partnerCountry.name}.`
                          : 'You are now chatting with a random stranger.'}
                      </p>
                      <p className="mt-1 m-0 text-sm text-muted">
                        Say hello in Bangla, Banglish, or English. Messages disappear when you leave.
                      </p>
                    </div>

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

                    {/* Clear notice when the other person leaves */}
                    {phase === 'ended' && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="mt-8 flex flex-col items-center border-t border-line pt-6 text-center"
                      >
                        <p className="m-0 font-display text-lg font-bold text-ink">
                          {endReason === 'moderator-ended'
                            ? 'This chat was ended by a moderator.'
                            : endReason === 'partner-timeout'
                              ? 'The other person disconnected.'
                              : 'The other person left the chat.'}
                        </p>
                        <p className="mt-1 m-0 max-w-[38ch] text-sm text-muted">
                          This conversation has ended and is no longer held on the server.
                        </p>
                        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                          <button
                            type="button"
                            onClick={() => joinQueue(region)}
                            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-marigold px-5 py-2.5 text-sm font-semibold text-marigold-ink transition-colors hover:bg-marigold-hover whitespace-nowrap cursor-pointer"
                          >
                            Find someone new
                          </button>
                          <Link
                            to="/"
                            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-line bg-surface px-5 py-2.5 text-sm font-semibold text-ink transition-colors hover:bg-surface-hover whitespace-nowrap"
                          >
                            Back to home
                          </Link>
                        </div>
                        {canReportRecent && (
                          <div className="mt-3 flex flex-wrap items-center justify-center gap-4">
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
                              className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-sm font-semibold text-muted underline-offset-4 hover:text-ink hover:underline cursor-pointer"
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
                    className="absolute bottom-20 left-1/2 z-20 inline-flex min-h-[44px] -translate-x-1/2 items-center gap-1.5 rounded-xl border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink shadow-[var(--shadow-soft)] transition-colors hover:bg-surface-hover whitespace-nowrap cursor-pointer"
                  >
                    <ArrowDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>New messages</span>
                  </button>
                )}

                <ChatComposer
                  value={draft}
                  disabled={phase !== 'active' || reconnecting || resuming}
                  inlineHint={draftBlockedHint}
                  placeholder={
                    phase === 'ended'
                      ? 'This chat has ended.'
                      : reconnecting
                        ? 'Reconnecting…'
                        : 'Write a message…'
                  }
                  onChange={setDraft}
                  onSend={handleSendMessage}
                  onFocusInput={() => {
                    if (isNearBottomRef.current) {
                      window.requestAnimationFrame(() => scrollToBottom(false));
                    }
                  }}
                />
              </>
            )}
          </main>
        </section>

        {/* Desktop side panel */}
        <aside
          aria-label="Safety and settings panel"
          className="hidden w-80 shrink-0 flex-col overflow-y-auto rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-soft)] lg:flex"
        >
          <SidePanelContent
            canModerate={canModerate}
            settings={settings}
            notificationSupport={notificationSupport}
            onOpenReport={handleOpenReport}
            onOpenBlock={handleOpenBlock}
            onToggleSound={handleToggleSound}
            onToggleAlerts={handleToggleAlerts}
          />
        </aside>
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
          Blocking ends this chat immediately and prevents you from being matched with this person
          again for 30 days.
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

      {/* Mobile bottom sheet for report/block, settings, and safety tips */}
      <BottomSheet
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title="Safety & settings"
      >
        <SidePanelContent
          canModerate={canModerate}
          settings={settings}
          notificationSupport={notificationSupport}
          onOpenReport={handleOpenReport}
          onOpenBlock={handleOpenBlock}
          onToggleSound={handleToggleSound}
          onToggleAlerts={handleToggleAlerts}
        />
      </BottomSheet>
    </div>
  );
}
