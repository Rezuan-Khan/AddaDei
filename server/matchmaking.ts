import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import {
  buildCountryInfo,
  isAllowedReaction,
  isRegionPreference,
  isReportReason,
  MAX_MESSAGE_LENGTH,
  MAX_REPORT_NOTE_LENGTH,
  MAX_ROOM_MESSAGES,
  PAGEHIDE_GRACE_MS,
  RECENT_ROOM_REPORT_WINDOW_MS,
  RECONNECT_GRACE_MS,
  REPORT_CONTEXT_MESSAGES,
  SESSION_IDLE_TTL_MS,
  type BanInfo,
  type ChatEndReason,
  type ChatMessage,
  type ChatReactions,
  type ClientToServerEvents,
  type ReactionEmoji,
  type RegionPreference,
  type ServerToClientEvents,
  type SessionSnapshot,
} from '../shared/chat-types.ts';
import {
  detectSelfHarm,
  detectUnderage,
  maskContactInfo,
  matchesWordList,
  normalizeForSpamKey,
} from '../shared/safety-filter.ts';
import { hashTextKey, hmacHash } from './crypto-hash.ts';
import { extractClientIp, resolveCountryFromRequest } from './geo.ts';
import {
  toPublicBanInfo,
  type BanRecord,
  type ReportMessageSnapshot,
  type SafetyStore,
} from './safety-store.ts';
import { isTurnstileEnabled, verifyTurnstileToken } from './turnstile.ts';

type TypedIO = Server<ClientToServerEvents, ServerToClientEvents>;
type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents>;
type Side = 'A' | 'B';

interface StoredMessage {
  id: string;
  clientMessageId: string;
  sender: Side;
  text: string;
  sentAt: number;
  reactionA: ReactionEmoji | null;
  reactionB: ReactionEmoji | null;
  masked?: boolean;
  mildFlagged?: boolean;
}

export interface LiveSnapshot {
  activeChats: number;
  usersConnected: number;
  usersWaiting: number;
  avgLiveChatMinutes: number;
  longestLiveChatMinutes: number;
  longestQueueWaitSec: number;
  peakConcurrentToday: number;
  peakConcurrentTodayAt: number | null;
  sparkline60m: Array<{ ts: number; chats: number }>;
  updatedAt: number;
}

interface Room {
  id: string;
  tokenA: string;
  tokenB: string;
  createdAt: number;
  messageCount: number;
  messages: StoredMessage[];
  seenByAUpToId: string | null;
  seenByBUpToId: string | null;
}

interface RecentEndedRoom {
  roomId: string;
  partnerToken: string;
  partnerDeviceHash: string;
  partnerFingerprintHash: string | null;
  partnerIpHash: string | null;
  messages: ReportMessageSnapshot[];
  reported: boolean;
  expiresAt: number;
}

interface Session {
  token: string;
  socketId: string | null;
  deviceHash: string;
  fingerprintHash: string | null;
  ipHash: string | null;
  country: string | null;
  region: RegionPreference;
  humanVerified: boolean;
  roomId: string | null;
  inQueue: boolean;
  queuedAt: number | null;
  countedStart: boolean;
  countedMatched: boolean;
  lastPartnerToken: string | null;
  avoidPartnerTokens: Set<string>;
  recentEndedRoom: RecentEndedRoom | null;
  pendingPagehide: boolean;
  graceEndsAt: number | null;
  disconnectTimer: ReturnType<typeof setTimeout> | null;
  lastResumedAt: number;
  lastActiveAt: number;
  eventTimestamps: number[];
  messageTimestampsShort: number[];
  messageTimestampsMinute: number[];
}

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,80}$/;
const ID_PATTERN = /^[A-Za-z0-9_-]{4,120}$/;
const EVENT_WINDOW_MS = 10_000;
const MAX_EVENTS_PER_WINDOW = 60;
const MSG_SHORT_WINDOW_MS = 5_000;
const MAX_MSG_SHORT_WINDOW = 6;
const MSG_MINUTE_WINDOW_MS = 60_000;
const MAX_MSG_MINUTE_WINDOW = 30;

function generateToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

function generateId(): string {
  return crypto.randomBytes(12).toString('base64url');
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeIdentity(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed.length < 4 || trimmed.length > maxLen) {
    return null;
  }
  return trimmed;
}

function clampInt(value: unknown, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, Math.round(value)));
}

export class ChatEngine {
  private readonly io: TypedIO;
  private readonly safety: SafetyStore;
  private readonly sessions = new Map<string, Session>();
  private readonly socketToToken = new Map<string, string>();
  private readonly rooms = new Map<string, Room>();
  private readonly queue: string[] = [];
  private readonly liveSparkline = new Map<number, number>();
  private readonly sweepTimer: ReturnType<typeof setInterval>;
  private readonly sampleTimer: ReturnType<typeof setInterval>;

  constructor(io: TypedIO, safety: SafetyStore) {
    this.io = io;
    this.safety = safety;
    this.recordLiveSample();
    this.sweepTimer = setInterval(() => this.sweepIdleSessions(), 60_000);
    this.sweepTimer.unref();
    this.sampleTimer = setInterval(() => this.recordLiveSample(), 60_000);
    this.sampleTimer.unref();
  }

  public dispose(): void {
    clearInterval(this.sweepTimer);
    clearInterval(this.sampleTimer);
    for (const session of this.sessions.values()) {
      if (session.disconnectTimer) {
        clearTimeout(session.disconnectTimer);
      }
    }
    this.sessions.clear();
    this.socketToToken.clear();
    this.rooms.clear();
    this.queue.length = 0;
    this.liveSparkline.clear();
  }

  // Strictly aggregate counts only — never returns room IDs, socket IDs, message text, or countries.
  public getLiveSnapshot(now = Date.now()): LiveSnapshot {
    const activeChats = this.rooms.size;
    const usersConnected = this.io.sockets.sockets.size;
    const usersWaiting = this.queue.length;

    let totalAgeMs = 0;
    let longestAgeMs = 0;
    for (const room of this.rooms.values()) {
      const age = Math.max(0, now - room.createdAt);
      totalAgeMs += age;
      if (age > longestAgeMs) {
        longestAgeMs = age;
      }
    }
    const avgLiveChatMinutes =
      activeChats > 0 ? Math.round((totalAgeMs / activeChats / 60_000) * 10) / 10 : 0;
    const longestLiveChatMinutes =
      activeChats > 0 ? Math.round((longestAgeMs / 60_000) * 10) / 10 : 0;

    let longestQueueWaitMs = 0;
    for (const token of this.queue) {
      const s = this.sessions.get(token);
      if (s?.queuedAt !== null && s?.queuedAt !== undefined) {
        const wait = Math.max(0, now - s.queuedAt);
        if (wait > longestQueueWaitMs) {
          longestQueueWaitMs = wait;
        }
      }
    }
    const longestQueueWaitSec = Math.round(longestQueueWaitMs / 1000);

    const storedPeak = this.safety.getTodayPeakConcurrent(now);
    const peakConcurrentToday = Math.max(storedPeak.count, activeChats);
    const peakConcurrentTodayAt =
      activeChats > storedPeak.count ? now : storedPeak.at;

    this.recordLiveSample(now);
    const currentMinute = Math.floor(now / 60_000) * 60_000;
    const sparkline60m: Array<{ ts: number; chats: number }> = [];
    for (let i = 59; i >= 0; i -= 1) {
      const ts = currentMinute - i * 60_000;
      const recorded = this.liveSparkline.get(ts) ?? 0;
      sparkline60m.push({
        ts,
        chats: i === 0 ? Math.max(recorded, activeChats) : recorded,
      });
    }

    return {
      activeChats,
      usersConnected,
      usersWaiting,
      avgLiveChatMinutes,
      longestLiveChatMinutes,
      longestQueueWaitSec,
      peakConcurrentToday,
      peakConcurrentTodayAt,
      sparkline60m,
      updatedAt: now,
    };
  }

  private recordLiveSample(now = Date.now()): void {
    const minuteTs = Math.floor(now / 60_000) * 60_000;
    const current = this.rooms.size;
    const prev = this.liveSparkline.get(minuteTs);
    this.liveSparkline.set(minuteTs, prev === undefined ? current : Math.max(prev, current));
    const cutoff = minuteTs - 65 * 60_000;
    for (const ts of this.liveSparkline.keys()) {
      if (ts < cutoff) {
        this.liveSparkline.delete(ts);
      }
    }
  }

  public registerSocket(socket: TypedSocket): void {
    const rawIp = extractClientIp(socket.handshake.headers, socket.handshake.address);
    const ipHash = rawIp ? hmacHash('ip', rawIp) : null;
    const country = resolveCountryFromRequest(
      socket.handshake.headers,
      socket.handshake.address,
    );

    socket.emit('session:hello', { countryCode: country });

    socket.on('session:resume', (payload, ack) => {
      if (!isPlainObject(payload) || typeof payload.sessionToken !== 'string') {
        ack?.({ ok: false, status: 'expired' });
        return;
      }
      const token = payload.sessionToken.trim();
      if (!TOKEN_PATTERN.test(token)) {
        ack?.({ ok: false, status: 'expired' });
        return;
      }
      const session = this.sessions.get(token);
      if (!session || !session.roomId) {
        ack?.({ ok: false, status: 'expired' });
        return;
      }

      const rawFp = sanitizeIdentity(payload.fingerprint, 300);
      const fpHash = rawFp ? hmacHash('fp', rawFp) : session.fingerprintHash;
      const activeBan = this.safety.findActiveBan({
        deviceHash: session.deviceHash,
        fingerprintHash: fpHash,
        ipHash: ipHash ?? session.ipHash,
      });
      if (activeBan) {
        this.endRoomFor(session, 'partner-left', false);
        const pub = toPublicBanInfo(activeBan);
        socket.emit('safety:banned', pub);
        ack?.({ ok: false, status: 'banned', ban: pub });
        return;
      }

      const room = this.rooms.get(session.roomId);
      if (!room) {
        session.roomId = null;
        ack?.({ ok: false, status: 'expired' });
        return;
      }

      this.rebindSocket(session, socket, country, ipHash);
      if (fpHash) {
        session.fingerprintHash = fpHash;
        this.safety.recordFingerprint(fpHash, session.deviceHash);
      }

      const snapshot = this.buildSnapshot(session, room);
      ack?.({ ok: true, status: 'active', snapshot });

      const partner = this.getPartnerSession(session, room);
      if (partner?.socketId) {
        this.io.to(partner.socketId).emit('partner:status', { connected: true });
      }
    });

    socket.on('queue:join', async (payload, ack) => {
      if (!isPlainObject(payload)) {
        ack?.({ ok: false, error: 'Invalid request.' });
        return;
      }
      if (payload.ageConfirmed !== true || payload.rulesAccepted !== true) {
        ack?.({ ok: false, error: 'Confirm you are 18+ and accept the community rules first.' });
        return;
      }
      if (!isRegionPreference(payload.region)) {
        ack?.({ ok: false, error: 'Choose a valid region.' });
        return;
      }

      const providedToken =
        typeof payload.sessionToken === 'string' && TOKEN_PATTERN.test(payload.sessionToken.trim())
          ? payload.sessionToken.trim()
          : null;

      let session = this.getSessionForSocket(socket);
      if (!session && providedToken) {
        const existing = this.sessions.get(providedToken);
        if (existing && (!existing.socketId || existing.socketId === socket.id)) {
          session = existing;
        }
      }

      const rawDevice = sanitizeIdentity(payload.deviceId, 128);
      const rawFp = sanitizeIdentity(payload.fingerprint, 300);
      const deviceHash = rawDevice
        ? hmacHash('dev', rawDevice)
        : session?.deviceHash ?? hmacHash('dev', generateToken());
      const fpHash = rawFp ? hmacHash('fp', rawFp) : session?.fingerprintHash ?? null;

      if (fpHash) {
        this.safety.recordFingerprint(fpHash, deviceHash);
      }

      const activeBan = this.safety.findActiveBan({
        deviceHash,
        fingerprintHash: fpHash,
        ipHash,
      });
      if (activeBan) {
        const pub = toPublicBanInfo(activeBan);
        socket.emit('safety:banned', pub);
        ack?.({ ok: false, ban: pub, error: 'Your chat access is currently paused.' });
        return;
      }

      if (!session) {
        session = this.createSession(socket.id, deviceHash, fpHash, ipHash, country, payload.region);
      } else {
        this.rebindSocket(session, socket, country, ipHash);
        session.deviceHash = deviceHash;
        session.fingerprintHash = fpHash;
        session.region = payload.region;
      }

      if (!this.allowEvent(session)) {
        ack?.({ ok: false, error: 'Please wait a moment before trying again.' });
        return;
      }

      // Require Turnstile before entering the queue when configured (and not yet verified in this session).
      if (isTurnstileEnabled() && !session.humanVerified) {
        const tokenStr =
          typeof payload.turnstileToken === 'string' ? payload.turnstileToken : undefined;
        const verified = await verifyTurnstileToken(tokenStr, rawIp);
        if (!socket.connected) {
          return;
        }
        if (!verified.ok) {
          this.safety.recordTurnstileFail();
          ack?.({
            ok: false,
            requireTurnstile: true,
            error: verified.error ?? 'Please complete the human check first.',
          });
          return;
        }
        session.humanVerified = true;
      }

      session.recentEndedRoom = null;
      if (session.roomId) {
        this.endRoomFor(session, 'partner-left', true);
      }

      if (!session.countedStart) {
        session.countedStart = true;
        this.safety.recordStartChat(session.region);
      }

      this.enqueueSession(session);
      ack?.({ ok: true, sessionToken: session.token, countryCode: session.country });
      this.tryMatch(session);
    });

    socket.on('queue:update-region', (payload) => {
      const session = this.getSessionForSocket(socket);
      if (!session || !this.allowEvent(session) || !isPlainObject(payload)) {
        return;
      }
      if (!isRegionPreference(payload.region) || !session.inQueue) {
        return;
      }
      session.region = payload.region;
      socket.emit('queue:waiting', { region: session.region, queuedAt: Date.now() });
      this.tryMatch(session);
    });

    socket.on('queue:cancel', () => {
      const session = this.getSessionForSocket(socket);
      if (!session || !this.allowEvent(session)) {
        return;
      }
      this.removeFromQueue(session);
    });

    socket.on('chat:send', (payload, ack) => {
      const session = this.getSessionForSocket(socket);
      if (!session || !this.allowEvent(session) || !isPlainObject(payload)) {
        ack?.({ ok: false, error: 'Not in an active chat.' });
        return;
      }
      const activeBan = this.safety.findActiveBan({
        deviceHash: session.deviceHash,
        fingerprintHash: session.fingerprintHash,
        ipHash: session.ipHash,
      });
      if (activeBan) {
        const pub = this.enforceBanOnSession(session, toPublicBanInfo(activeBan));
        ack?.({ ok: false, ban: pub, error: 'Your chat access is currently paused.' });
        return;
      }

      const room = session.roomId ? this.rooms.get(session.roomId) : undefined;
      if (!room) {
        ack?.({ ok: false, error: 'This chat has ended.' });
        return;
      }
      if (typeof payload.text !== 'string') {
        ack?.({ ok: false, error: 'Message must be text.' });
        return;
      }

      const rateCheck = this.allowMessage(session);
      if (!rateCheck.ok) {
        ack?.({ ok: false, error: rateCheck.error });
        return;
      }

      const clientMessageId =
        typeof payload.clientMessageId === 'string' && ID_PATTERN.test(payload.clientMessageId)
          ? payload.clientMessageId
          : generateId();

      const rawText = payload.text.replace(/\r\n/g, '\n').trim();
      if (rawText.length === 0) {
        ack?.({ ok: false, error: 'Message cannot be empty.' });
        return;
      }
      if (rawText.length > MAX_MESSAGE_LENGTH) {
        ack?.({
          ok: false,
          error: `Messages must be ${MAX_MESSAGE_LENGTH} characters or fewer.`,
        });
        return;
      }

      const side = this.getSide(session, room);
      const duplicate = room.messages.find(
        (m) => m.sender === side && m.clientMessageId === clientMessageId,
      );
      if (duplicate) {
        ack?.({ ok: true, message: this.toClientMessage(duplicate, side) });
        return;
      }

      // 1. Self-harm / suicide check: privately support the sender; never deliver or penalize as abuse.
      // Save only this single message for 7-day safety review (no live chat transcript).
      if (detectSelfHarm(rawText)) {
        this.safety.addFlaggedMessage({
          roomId: room.id,
          deviceHash: session.deviceHash,
          reason: 'self_harm',
          text: rawText,
        });
        this.safety.recordSelfHarmPopup();
        socket.emit('safety:self-harm');
        ack?.({ ok: false, selfHarmSupport: true });
        return;
      }

      // 2. Underage signal: flag only this single message for 7-day review and remind the sender.
      if (detectUnderage(rawText)) {
        this.safety.addFlaggedMessage({
          roomId: room.id,
          deviceHash: session.deviceHash,
          reason: 'underage',
          text: rawText,
        });
        this.safety.recordAgeReminder();
        socket.emit('safety:age-reminder');
        ack?.({
          ok: false,
          ageReminder: true,
          error: 'Adda Dei is strictly for adults 18 and older.',
        });
        return;
      }

      // 3. Light bot scoring from numeric typing event count and paste size (never which keys).
      if (isPlainObject(payload.metrics)) {
        const typingEvents = clampInt(payload.metrics.typingEvents, 0, 10_000);
        const pastedChars = clampInt(payload.metrics.pastedChars, 0, 10_000);
        const draftDurationMs = clampInt(payload.metrics.draftDurationMs, 0, 300_000);

        let delta = -0.25;
        if (rawText.length >= 40 && (typingEvents === 0 || pastedChars >= rawText.length * 0.9) && draftDurationMs < 600) {
          delta = 2;
        } else if (rawText.length >= 120 && draftDurationMs < 800) {
          delta = 2;
        }
        const scoreResult = this.safety.updateBotScore(session.deviceHash, delta);
        if (scoreResult.requireTurnstile) {
          session.humanVerified = false;
        }
      }

      const wordList = this.safety.getWordList();
      const normSpam = normalizeForSpamKey(rawText);

      // 4. Severe / explicit word filter (Bangla, Banglish, English).
      if (matchesWordList(rawText, wordList.severe)) {
        this.safety.recordAutoFiltered();
        this.safety.addFlaggedMessage({
          roomId: room.id,
          deviceHash: session.deviceHash,
          reason: 'severe_word',
          text: rawText,
        });

        const spamBan =
          normSpam.length >= 4
            ? this.safety.recordFlaggedSpamCandidate({
                deviceHash: session.deviceHash,
                fingerprintHash: session.fingerprintHash,
                ipHash: session.ipHash,
                messageHash: hashTextKey(normSpam),
                roomId: room.id,
              })
            : null;
        if (spamBan) {
          this.safety.addFlaggedMessage({
            roomId: room.id,
            deviceHash: session.deviceHash,
            reason: 'spam',
            text: rawText,
          });
          const pub = this.enforceBanOnSession(session, toPublicBanInfo(spamBan));
          ack?.({ ok: false, blocked: true, ban: pub });
          return;
        }

        const outcome = this.safety.recordBlockedMessage(
          session.deviceHash,
          session.fingerprintHash,
          session.ipHash,
        );
        if (outcome.ban) {
          const pub = this.enforceBanOnSession(session, toPublicBanInfo(outcome.ban));
          ack?.({ ok: false, blocked: true, ban: pub });
          return;
        }
        if (outcome.warn) {
          socket.emit('safety:warning', {
            message:
              'Warning: repeated severe or explicit language will temporarily restrict your access to Adda Dei.',
          });
        }
        ack?.({
          ok: false,
          blocked: true,
          error: 'That message contains blocked language and was not sent.',
        });
        return;
      }

      // 5. Mask phone numbers, links, emails, and social handles with ***.
      const maskResult = maskContactInfo(rawText);

      // 6. Mild word filter: allow delivery, mark message, and track safety score.
      const mildFlagged = matchesWordList(rawText, wordList.mild) !== null;
      if (mildFlagged) {
        const mildOutcome = this.safety.recordMildMessage(session.deviceHash);
        if (mildOutcome.warn) {
          socket.emit('safety:warning', {
            message: 'Please keep the conversation respectful to avoid temporary restrictions.',
          });
        }
      }

      // 7. Spam check: same flagged message sent to 5 distinct chats -> 1h, 1h, 6h, 12h cooldown.
      const isFlaggedForSpam = maskResult.masked || mildFlagged;
      if (isFlaggedForSpam) {
        this.safety.recordAutoFiltered();
      }
      if (isFlaggedForSpam && normSpam.length >= 4) {
        const spamBan = this.safety.recordFlaggedSpamCandidate({
          deviceHash: session.deviceHash,
          fingerprintHash: session.fingerprintHash,
          ipHash: session.ipHash,
          messageHash: hashTextKey(normSpam),
          roomId: room.id,
        });
        if (spamBan) {
          this.safety.addFlaggedMessage({
            roomId: room.id,
            deviceHash: session.deviceHash,
            reason: 'spam',
            text: rawText,
          });
          const pub = this.enforceBanOnSession(session, toPublicBanInfo(spamBan));
          ack?.({ ok: false, blocked: true, ban: pub });
          return;
        }
      }

      const stored: StoredMessage = {
        id: generateId(),
        clientMessageId,
        sender: side,
        text: maskResult.text,
        sentAt: Date.now(),
        reactionA: null,
        reactionB: null,
        masked: maskResult.masked || undefined,
        mildFlagged: mildFlagged || undefined,
      };

      room.messages.push(stored);
      room.messageCount += 1;
      if (room.messages.length > MAX_ROOM_MESSAGES) {
        room.messages.splice(0, room.messages.length - MAX_ROOM_MESSAGES);
      }

      session.lastActiveAt = Date.now();
      ack?.({
        ok: true,
        masked: maskResult.masked || undefined,
        mildFlagged: mildFlagged || undefined,
        message: this.toClientMessage(stored, side),
      });

      const partnerSide: Side = side === 'A' ? 'B' : 'A';
      const partner = this.getPartnerSession(session, room);
      if (partner?.socketId) {
        this.io.to(partner.socketId).emit('chat:message', this.toClientMessage(stored, partnerSide));
      }
    });

    socket.on('chat:react', (payload) => {
      const session = this.getSessionForSocket(socket);
      if (!session || !this.allowEvent(session) || !isPlainObject(payload)) {
        return;
      }
      const room = session.roomId ? this.rooms.get(session.roomId) : undefined;
      if (!room || typeof payload.messageId !== 'string' || !ID_PATTERN.test(payload.messageId)) {
        return;
      }
      const nextEmoji: ReactionEmoji | null =
        payload.emoji === null ? null : isAllowedReaction(payload.emoji) ? payload.emoji : null;
      if (payload.emoji !== null && nextEmoji === null) {
        return;
      }

      const target = room.messages.find((m) => m.id === payload.messageId);
      if (!target) {
        return;
      }

      const side = this.getSide(session, room);
      if (side === 'A') {
        target.reactionA = target.reactionA === nextEmoji ? null : nextEmoji;
      } else {
        target.reactionB = target.reactionB === nextEmoji ? null : nextEmoji;
      }

      session.lastActiveAt = Date.now();
      this.emitReactions(room, target);
    });

    socket.on('chat:seen', (payload) => {
      const session = this.getSessionForSocket(socket);
      if (!session || !this.allowEvent(session) || !isPlainObject(payload)) {
        return;
      }
      const room = session.roomId ? this.rooms.get(session.roomId) : undefined;
      if (
        !room ||
        typeof payload.upToMessageId !== 'string' ||
        !ID_PATTERN.test(payload.upToMessageId)
      ) {
        return;
      }

      const side = this.getSide(session, room);
      const partnerSide: Side = side === 'A' ? 'B' : 'A';
      const targetIndex = room.messages.findIndex(
        (m) => m.id === payload.upToMessageId && m.sender === partnerSide,
      );
      if (targetIndex < 0) {
        return;
      }

      const currentSeenId = side === 'A' ? room.seenByAUpToId : room.seenByBUpToId;
      const currentIndex = currentSeenId
        ? room.messages.findIndex((m) => m.id === currentSeenId)
        : -1;
      if (currentIndex >= targetIndex) {
        return;
      }

      if (side === 'A') {
        room.seenByAUpToId = payload.upToMessageId;
      } else {
        room.seenByBUpToId = payload.upToMessageId;
      }

      const partner = this.getPartnerSession(session, room);
      if (partner?.socketId) {
        this.io.to(partner.socketId).emit('chat:seen', { upToMessageId: payload.upToMessageId });
      }
    });

    socket.on('chat:report', (payload, ack) => {
      const session = this.getSessionForSocket(socket);
      if (!session || !this.allowEvent(session) || !isPlainObject(payload)) {
        ack?.({ ok: false, error: 'Unable to submit report right now.' });
        return;
      }
      if (!isReportReason(payload.reason)) {
        ack?.({ ok: false, error: 'Choose a valid report reason.' });
        return;
      }
      const note =
        typeof payload.note === 'string'
          ? payload.note.replace(/\r\n/g, '\n').trim().slice(0, MAX_REPORT_NOTE_LENGTH)
          : '';

      const activeRoom = session.roomId ? this.rooms.get(session.roomId) : undefined;
      let targetRoomId: string | null = null;
      let partnerToken: string | null = null;
      let partnerDeviceHash: string | null = null;
      let partnerFingerprintHash: string | null = null;
      let partnerIpHash: string | null = null;
      let snapshotMessages: ReportMessageSnapshot[] = [];

      if (activeRoom) {
        const side = this.getSide(session, activeRoom);
        const partner = this.getPartnerSession(session, activeRoom);
        if (!partner) {
          ack?.({ ok: false, error: 'This chat has already ended.' });
          return;
        }
        targetRoomId = activeRoom.id;
        partnerToken = partner.token;
        partnerDeviceHash = partner.deviceHash;
        partnerFingerprintHash = partner.fingerprintHash;
        partnerIpHash = partner.ipHash;
        snapshotMessages = activeRoom.messages.slice(-REPORT_CONTEXT_MESSAGES).map((m) => ({
          sender: m.sender === side ? 'reporter' : 'reported',
          text: m.text,
          sentAt: m.sentAt,
        }));
      } else if (
        session.recentEndedRoom &&
        !session.recentEndedRoom.reported &&
        session.recentEndedRoom.expiresAt > Date.now()
      ) {
        const recent = session.recentEndedRoom;
        targetRoomId = recent.roomId;
        partnerToken = recent.partnerToken;
        partnerDeviceHash = recent.partnerDeviceHash;
        partnerFingerprintHash = recent.partnerFingerprintHash;
        partnerIpHash = recent.partnerIpHash;
        snapshotMessages = recent.messages;
        recent.reported = true;
      } else {
        ack?.({ ok: false, error: 'No active or recent chat to report.' });
        return;
      }

      if (partnerToken) {
        session.avoidPartnerTokens.add(partnerToken);
        if (session.avoidPartnerTokens.size > 50) {
          const oldest = session.avoidPartnerTokens.values().next().value;
          if (oldest) {
            session.avoidPartnerTokens.delete(oldest);
          }
        }
      }

      const result = this.safety.createReport({
        roomId: targetRoomId,
        reporterDeviceHash: session.deviceHash,
        reportedDeviceHash: partnerDeviceHash,
        reportedFingerprintHash: partnerFingerprintHash,
        reportedIpHash: partnerIpHash,
        reason: payload.reason,
        note,
        messages: snapshotMessages,
      });

      const partnerSession = partnerToken ? this.sessions.get(partnerToken) ?? null : null;
      session.recentEndedRoom = null;

      if (activeRoom) {
        this.endRoomFor(session, 'partner-left', false);
      }

      if (partnerSession && partnerSession.socketId) {
        if (result.ban) {
          this.enforceBanOnSession(partnerSession, toPublicBanInfo(result.ban));
        } else if (result.shouldWarn) {
          this.io.to(partnerSession.socketId).emit('safety:warning', {
            message:
              'Multiple people have reported your recent chats. Please follow the community rules or your access may be restricted.',
          });
        }
      }

      const requireTurnstile = isTurnstileEnabled() && !session.humanVerified;
      ack?.({ ok: true, requireTurnstile: requireTurnstile || undefined });

      // Automatically find a new person after reporting, unless Turnstile re-check is needed.
      if (!requireTurnstile) {
        this.enqueueSession(session);
        this.tryMatch(session);
      }
    });

    socket.on('chat:block', (ack) => {
      const session = this.getSessionForSocket(socket);
      if (!session || !this.allowEvent(session)) {
        ack?.({ ok: false, error: 'Unable to block right now.' });
        return;
      }

      const activeRoom = session.roomId ? this.rooms.get(session.roomId) : undefined;
      if (activeRoom) {
        const partner = this.getPartnerSession(session, activeRoom);
        if (partner) {
          session.avoidPartnerTokens.add(partner.token);
          this.safety.addBlock(session.deviceHash, partner.deviceHash);
        }
        session.recentEndedRoom = null;
        this.endRoomFor(session, 'partner-left', false);
        ack?.({ ok: true });
        return;
      }

      if (session.recentEndedRoom && session.recentEndedRoom.expiresAt > Date.now()) {
        session.avoidPartnerTokens.add(session.recentEndedRoom.partnerToken);
        this.safety.addBlock(session.deviceHash, session.recentEndedRoom.partnerDeviceHash);
        session.recentEndedRoom = null;
        ack?.({ ok: true });
        return;
      }

      ack?.({ ok: false, error: 'No active or recent chat to block.' });
    });

    socket.on('chat:next', async (payload) => {
      const session = this.getSessionForSocket(socket);
      if (!session || !this.allowEvent(session)) {
        return;
      }
      const activeBan = this.safety.findActiveBan({
        deviceHash: session.deviceHash,
        fingerprintHash: session.fingerprintHash,
        ipHash: session.ipHash,
      });
      if (activeBan) {
        this.enforceBanOnSession(session, toPublicBanInfo(activeBan));
        return;
      }
      if (isPlainObject(payload) && isRegionPreference(payload.region)) {
        session.region = payload.region;
      }
      if (isTurnstileEnabled() && !session.humanVerified) {
        const tokenStr =
          isPlainObject(payload) && typeof payload.turnstileToken === 'string'
            ? payload.turnstileToken
            : undefined;
        const verified = await verifyTurnstileToken(tokenStr, rawIp);
        if (!socket.connected) {
          return;
        }
        if (!verified.ok) {
          this.safety.recordTurnstileFail();
          if (session.roomId) {
            this.endRoomFor(session, 'partner-left', true);
          }
          socket.emit('chat:error', {
            message: 'Please complete the quick human check before starting a new chat.',
            requireTurnstile: true,
          });
          return;
        }
        session.humanVerified = true;
      }

      session.recentEndedRoom = null;
      if (session.roomId) {
        this.endRoomFor(session, 'partner-left', true);
      }
      this.enqueueSession(session);
      this.tryMatch(session);
    });

    socket.on('chat:leave', () => {
      const session = this.getSessionForSocket(socket);
      if (!session || !this.allowEvent(session)) {
        return;
      }
      session.recentEndedRoom = null;
      this.removeFromQueue(session);
      if (session.roomId) {
        this.endRoomFor(session, 'partner-left', true);
      }
    });

    socket.on('session:pagehide', () => {
      const session = this.getSessionForSocket(socket);
      if (session) {
        this.markPagehide(session.token);
      }
    });

    socket.on('disconnect', () => {
      this.handleDisconnect(socket.id);
    });
  }

  public markPagehide(rawToken: unknown): void {
    if (typeof rawToken !== 'string') {
      return;
    }
    const token = rawToken.trim();
    if (!TOKEN_PATTERN.test(token)) {
      return;
    }
    const session = this.sessions.get(token);
    if (!session) {
      return;
    }
    if (session.socketId !== null && session.lastResumedAt > 0 && Date.now() - session.lastResumedAt < 1500) {
      return;
    }

    session.pendingPagehide = true;

    if (session.inQueue) {
      this.removeFromQueue(session);
    }

    if (session.socketId === null && session.roomId) {
      this.scheduleDisconnectExpiry(session, PAGEHIDE_GRACE_MS);
    }
  }

  // ---- Moderator actions (never expose live room lists or live chat messages) ----

  public isRoomActive(roomId: string): boolean {
    return this.rooms.has(roomId);
  }

  // Callers MUST verify safetyStore.isRoomFlagged(roomId) before invoking this method.
  public endFlaggedRoom(roomId: string): boolean {
    const room = this.rooms.get(roomId);
    if (!room) {
      return false;
    }
    const sessionA = this.sessions.get(room.tokenA) ?? null;
    const sessionB = this.sessions.get(room.tokenB) ?? null;
    const durationMs = Date.now() - room.createdAt;

    room.messages.length = 0;
    this.rooms.delete(room.id);
    this.safety.recordChatEnded(durationMs, room.messageCount);
    this.recordLiveSample();

    for (const s of [sessionA, sessionB]) {
      if (!s) continue;
      s.roomId = null;
      s.recentEndedRoom = null;
      if (s.disconnectTimer) {
        clearTimeout(s.disconnectTimer);
        s.disconnectTimer = null;
      }
      s.graceEndsAt = null;
      if (s.socketId) {
        this.io.to(s.socketId).emit('chat:ended', {
          reason: 'moderator-ended',
          canReportRecent: false,
        });
      }
    }
    return true;
  }

  public warnDevice(deviceHash: string, message: string): number {
    let notified = 0;
    for (const session of this.sessions.values()) {
      if (session.deviceHash === deviceHash && session.socketId) {
        this.io.to(session.socketId).emit('safety:warning', { message });
        notified += 1;
      }
    }
    return notified;
  }

  public enforceBanByDevice(ban: BanRecord): number {
    const pub = toPublicBanInfo(ban);
    let affected = 0;
    for (const session of this.sessions.values()) {
      const matchesDevice = session.deviceHash === ban.deviceHash;
      const matchesFp = Boolean(ban.fingerprintHash && session.fingerprintHash === ban.fingerprintHash);
      if (matchesDevice || matchesFp) {
        this.enforceBanOnSession(session, pub);
        affected += 1;
      }
    }
    return affected;
  }

  private enforceBanOnSession(session: Session, pub: BanInfo): BanInfo {
    this.removeFromQueue(session);
    if (session.roomId) {
      this.endRoomFor(session, 'partner-left', false);
    }
    if (session.socketId) {
      this.io.to(session.socketId).emit('safety:banned', pub);
    }
    return pub;
  }

  private createSession(
    socketId: string,
    deviceHash: string,
    fingerprintHash: string | null,
    ipHash: string | null,
    country: string | null,
    region: RegionPreference,
  ): Session {
    const token = generateToken();
    const now = Date.now();
    const session: Session = {
      token,
      socketId,
      deviceHash,
      fingerprintHash,
      ipHash,
      country,
      region,
      humanVerified: !isTurnstileEnabled(),
      roomId: null,
      inQueue: false,
      queuedAt: null,
      countedStart: false,
      countedMatched: false,
      lastPartnerToken: null,
      avoidPartnerTokens: new Set<string>(),
      recentEndedRoom: null,
      pendingPagehide: false,
      graceEndsAt: null,
      disconnectTimer: null,
      lastResumedAt: 0,
      lastActiveAt: now,
      eventTimestamps: [],
      messageTimestampsShort: [],
      messageTimestampsMinute: [],
    };
    this.sessions.set(token, session);
    this.socketToToken.set(socketId, token);
    return session;
  }

  private rebindSocket(
    session: Session,
    socket: TypedSocket,
    country: string | null,
    ipHash: string | null,
  ): void {
    const wasDisconnected = session.socketId === null || session.socketId !== socket.id;
    if (session.disconnectTimer) {
      clearTimeout(session.disconnectTimer);
      session.disconnectTimer = null;
    }
    if (session.socketId && session.socketId !== socket.id) {
      this.socketToToken.delete(session.socketId);
    }
    const previousTokenOnSocket = this.socketToToken.get(socket.id);
    if (previousTokenOnSocket && previousTokenOnSocket !== session.token) {
      const other = this.sessions.get(previousTokenOnSocket);
      if (other && other.socketId === socket.id) {
        other.socketId = null;
      }
    }
    session.socketId = socket.id;
    if (country) {
      session.country = country;
    }
    if (ipHash) {
      session.ipHash = ipHash;
    }
    session.pendingPagehide = false;
    session.graceEndsAt = null;
    if (wasDisconnected) {
      session.lastResumedAt = Date.now();
    }
    session.lastActiveAt = Date.now();
    this.socketToToken.set(socket.id, session.token);
  }

  private getSessionForSocket(socket: TypedSocket): Session | null {
    const token = this.socketToToken.get(socket.id);
    if (!token) {
      return null;
    }
    return this.sessions.get(token) ?? null;
  }

  private allowEvent(session: Session): boolean {
    const now = Date.now();
    session.lastActiveAt = now;
    const cutoff = now - EVENT_WINDOW_MS;
    while (session.eventTimestamps.length > 0 && session.eventTimestamps[0] < cutoff) {
      session.eventTimestamps.shift();
    }
    if (session.eventTimestamps.length >= MAX_EVENTS_PER_WINDOW) {
      return false;
    }
    session.eventTimestamps.push(now);
    return true;
  }

  private allowMessage(session: Session): { ok: boolean; error?: string } {
    const now = Date.now();
    const shortCutoff = now - MSG_SHORT_WINDOW_MS;
    while (session.messageTimestampsShort.length > 0 && session.messageTimestampsShort[0] < shortCutoff) {
      session.messageTimestampsShort.shift();
    }
    if (session.messageTimestampsShort.length >= MAX_MSG_SHORT_WINDOW) {
      return { ok: false, error: 'You are sending messages too fast. Wait a few seconds.' };
    }

    const minCutoff = now - MSG_MINUTE_WINDOW_MS;
    while (session.messageTimestampsMinute.length > 0 && session.messageTimestampsMinute[0] < minCutoff) {
      session.messageTimestampsMinute.shift();
    }
    if (session.messageTimestampsMinute.length >= MAX_MSG_MINUTE_WINDOW) {
      return { ok: false, error: 'Slow down a little before sending more messages.' };
    }

    session.messageTimestampsShort.push(now);
    session.messageTimestampsMinute.push(now);
    return { ok: true };
  }

  private enqueueSession(session: Session): void {
    const now = Date.now();
    if (!session.inQueue) {
      session.inQueue = true;
      session.queuedAt = now;
      this.queue.push(session.token);
      this.safety.recordQueueJoin();
    }
    if (session.socketId) {
      this.io.to(session.socketId).emit('queue:waiting', {
        region: session.region,
        queuedAt: session.queuedAt ?? now,
      });
    }
  }

  private removeFromQueue(session: Session): void {
    if (!session.inQueue) {
      return;
    }
    session.inQueue = false;
    session.queuedAt = null;
    const idx = this.queue.indexOf(session.token);
    if (idx >= 0) {
      this.queue.splice(idx, 1);
    }
  }

  private canMatch(a: Session, b: Session): boolean {
    if (a.token === b.token) {
      return false;
    }
    if (!a.socketId || !b.socketId || a.roomId || b.roomId) {
      return false;
    }
    if (a.avoidPartnerTokens.has(b.token) || b.avoidPartnerTokens.has(a.token)) {
      return false;
    }
    if (this.safety.isBlocked(a.deviceHash, b.deviceHash)) {
      return false;
    }
    // Users with many reports or blocked messages are matched only with each other for a while.
    if (this.safety.isRestricted(a.deviceHash) !== this.safety.isRestricted(b.deviceHash)) {
      return false;
    }
    const aAcceptsB = a.region === 'worldwide' || b.country === 'BD';
    const bAcceptsA = b.region === 'worldwide' || a.country === 'BD';
    return aAcceptsB && bAcceptsA;
  }

  private tryMatch(session: Session): void {
    if (!session.inQueue || !session.socketId || session.roomId) {
      return;
    }

    let preferredCandidate: Session | null = null;
    let fallbackCandidate: Session | null = null;

    for (const candidateToken of this.queue) {
      const candidate = this.sessions.get(candidateToken);
      if (!candidate || !this.canMatch(session, candidate)) {
        continue;
      }
      const isRecentPartner =
        session.lastPartnerToken === candidate.token ||
        candidate.lastPartnerToken === session.token;
      if (!isRecentPartner) {
        preferredCandidate = candidate;
        break;
      }
      if (!fallbackCandidate) {
        fallbackCandidate = candidate;
      }
    }

    const partner = preferredCandidate ?? fallbackCandidate;
    if (!partner) {
      return;
    }

    const now = Date.now();
    const waitA = session.queuedAt !== null ? Math.max(0, now - session.queuedAt) : 0;
    const waitB = partner.queuedAt !== null ? Math.max(0, now - partner.queuedAt) : 0;
    const countFunnelA = !session.countedMatched;
    const countFunnelB = !partner.countedMatched;

    this.removeFromQueue(session);
    this.removeFromQueue(partner);

    const room: Room = {
      id: generateId(),
      tokenA: session.token,
      tokenB: partner.token,
      createdAt: now,
      messageCount: 0,
      messages: [],
      seenByAUpToId: null,
      seenByBUpToId: null,
    };

    this.rooms.set(room.id, room);
    session.countedMatched = true;
    partner.countedMatched = true;
    this.safety.recordMatchedUser(waitA, countFunnelA);
    this.safety.recordMatchedUser(waitB, countFunnelB);
    this.safety.recordMatch(this.rooms.size);
    this.recordLiveSample(now);
    session.roomId = room.id;
    partner.roomId = room.id;
    session.lastPartnerToken = partner.token;
    partner.lastPartnerToken = session.token;
    session.recentEndedRoom = null;
    partner.recentEndedRoom = null;
    session.pendingPagehide = false;
    partner.pendingPagehide = false;

    const matchedAt = room.createdAt;
    if (session.socketId) {
      this.io.to(session.socketId).emit('chat:matched', {
        sessionToken: session.token,
        roomId: room.id,
        region: session.region,
        partnerCountry: this.visiblePartnerCountry(session, partner),
        matchedAt,
      });
    }
    if (partner.socketId) {
      this.io.to(partner.socketId).emit('chat:matched', {
        sessionToken: partner.token,
        roomId: room.id,
        region: partner.region,
        partnerCountry: this.visiblePartnerCountry(partner, session),
        matchedAt,
      });
    }
  }

  private visiblePartnerCountry(viewer: Session, partner: Session) {
    if (!viewer.country || !partner.country) {
      return null;
    }
    if (viewer.country === partner.country) {
      return null;
    }
    return buildCountryInfo(partner.country);
  }

  private getSide(session: Session, room: Room): Side {
    return room.tokenA === session.token ? 'A' : 'B';
  }

  private getPartnerSession(session: Session, room: Room): Session | null {
    const partnerToken = room.tokenA === session.token ? room.tokenB : room.tokenA;
    return this.sessions.get(partnerToken) ?? null;
  }

  private toReactions(msg: StoredMessage, viewer: Side): ChatReactions {
    return viewer === 'A'
      ? { mine: msg.reactionA, stranger: msg.reactionB }
      : { mine: msg.reactionB, stranger: msg.reactionA };
  }

  private toClientMessage(msg: StoredMessage, viewer: Side): ChatMessage {
    return {
      id: msg.id,
      clientMessageId: msg.sender === viewer ? msg.clientMessageId : undefined,
      sender: msg.sender === viewer ? 'me' : 'stranger',
      text: msg.text,
      sentAt: msg.sentAt,
      reactions: this.toReactions(msg, viewer),
      masked: msg.masked,
      mildFlagged: msg.sender === viewer ? msg.mildFlagged : undefined,
    };
  }

  private emitReactions(room: Room, msg: StoredMessage): void {
    const sessionA = this.sessions.get(room.tokenA);
    const sessionB = this.sessions.get(room.tokenB);
    if (sessionA?.socketId) {
      this.io.to(sessionA.socketId).emit('chat:reaction', {
        messageId: msg.id,
        reactions: this.toReactions(msg, 'A'),
      });
    }
    if (sessionB?.socketId) {
      this.io.to(sessionB.socketId).emit('chat:reaction', {
        messageId: msg.id,
        reactions: this.toReactions(msg, 'B'),
      });
    }
  }

  private buildSnapshot(session: Session, room: Room): SessionSnapshot {
    const side = this.getSide(session, room);
    const partner = this.getPartnerSession(session, room);
    const partnerConnected = Boolean(partner?.socketId);
    const remainingGrace =
      !partnerConnected && partner?.graceEndsAt
        ? Math.max(0, partner.graceEndsAt - Date.now())
        : undefined;

    return {
      sessionToken: session.token,
      roomId: room.id,
      region: session.region,
      partnerCountry: partner ? this.visiblePartnerCountry(session, partner) : null,
      partnerConnected,
      partnerGraceMs: remainingGrace,
      messages: room.messages.map((m) => this.toClientMessage(m, side)),
      seenUpToId: side === 'A' ? room.seenByBUpToId : room.seenByAUpToId,
    };
  }

  private endRoomFor(
    initiator: Session,
    reasonForPartner: ChatEndReason,
    allowPartnerReport: boolean,
  ): void {
    if (!initiator.roomId) {
      return;
    }
    const room = this.rooms.get(initiator.roomId);
    initiator.roomId = null;
    if (!room) {
      return;
    }

    const partner = this.getPartnerSession(initiator, room);
    const partnerSide: Side = this.getSide(initiator, room) === 'A' ? 'B' : 'A';
    const canReportRecent =
      allowPartnerReport &&
      Boolean(partner?.socketId) &&
      room.messages.length > 0 &&
      partner !== null;

    if (canReportRecent && partner) {
      partner.recentEndedRoom = {
        roomId: room.id,
        partnerToken: initiator.token,
        partnerDeviceHash: initiator.deviceHash,
        partnerFingerprintHash: initiator.fingerprintHash,
        partnerIpHash: initiator.ipHash,
        messages: room.messages.slice(-REPORT_CONTEXT_MESSAGES).map((m) => ({
          sender: m.sender === partnerSide ? 'reporter' : 'reported',
          text: m.text,
          sentAt: m.sentAt,
        })),
        reported: false,
        expiresAt: Date.now() + RECENT_ROOM_REPORT_WINDOW_MS,
      };
    } else if (partner) {
      partner.recentEndedRoom = null;
    }

    // Drop room and all live in-memory messages immediately.
    const durationMs = Date.now() - room.createdAt;
    room.messages.length = 0;
    this.rooms.delete(room.id);
    this.safety.recordChatEnded(durationMs, room.messageCount);
    this.recordLiveSample();

    if (partner) {
      partner.roomId = null;
      if (partner.disconnectTimer) {
        clearTimeout(partner.disconnectTimer);
        partner.disconnectTimer = null;
      }
      partner.graceEndsAt = null;
      if (partner.socketId) {
        this.io.to(partner.socketId).emit('chat:ended', {
          reason: reasonForPartner,
          canReportRecent,
        });
      }
    }
  }

  private handleDisconnect(socketId: string): void {
    const token = this.socketToToken.get(socketId);
    if (!token) {
      return;
    }
    this.socketToToken.delete(socketId);
    const session = this.sessions.get(token);
    if (!session || session.socketId !== socketId) {
      return;
    }

    session.socketId = null;
    session.lastActiveAt = Date.now();

    if (session.inQueue) {
      this.removeFromQueue(session);
    }

    if (session.roomId) {
      const graceMs = session.pendingPagehide ? PAGEHIDE_GRACE_MS : RECONNECT_GRACE_MS;
      this.scheduleDisconnectExpiry(session, graceMs);
    }
  }

  private scheduleDisconnectExpiry(session: Session, graceMs: number): void {
    if (session.disconnectTimer) {
      clearTimeout(session.disconnectTimer);
    }
    session.graceEndsAt = Date.now() + graceMs;

    const room = session.roomId ? this.rooms.get(session.roomId) : undefined;
    if (room) {
      const partner = this.getPartnerSession(session, room);
      if (partner?.socketId) {
        this.io.to(partner.socketId).emit('partner:status', {
          connected: false,
          graceMs,
        });
      }
    }

    const reason: ChatEndReason = session.pendingPagehide ? 'partner-left' : 'partner-timeout';
    session.disconnectTimer = setTimeout(() => {
      session.disconnectTimer = null;
      session.graceEndsAt = null;
      if (session.socketId === null && session.roomId) {
        this.endRoomFor(session, reason, true);
      }
    }, graceMs);
    session.disconnectTimer.unref();
  }

  private sweepIdleSessions(): void {
    const now = Date.now();
    const cutoff = now - SESSION_IDLE_TTL_MS;
    for (const [token, session] of this.sessions.entries()) {
      if (session.recentEndedRoom && session.recentEndedRoom.expiresAt <= now) {
        session.recentEndedRoom = null;
      }
      if (!session.socketId && !session.roomId && !session.inQueue && session.lastActiveAt < cutoff) {
        this.sessions.delete(token);
      }
    }
  }
}
