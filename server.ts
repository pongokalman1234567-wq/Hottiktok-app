import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import multer from 'multer';
import nodemailer from 'nodemailer';
import { WebSocket, WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT || 3000);
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

interface FirebaseConfigFile {
  projectId: string;
}

const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
const firebaseConfig: FirebaseConfigFile = fs.existsSync(configPath)
  ? (JSON.parse(fs.readFileSync(configPath, 'utf8')) as FirebaseConfigFile)
  : { projectId: '' };

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const response = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!response.ok) {
    throw new Error('Nem sikerült lekérni a hitelesítési tanúsítványokat.');
  }
  const cacheControl = response.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await response.json()) as Record<string, string>;
  certsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

async function verifyFirebaseBearerToken(
  authHeader: string | undefined
): Promise<{ uid: string; email?: string; emailVerified: boolean }> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new Error('Hiányzó hitelesítési token.');
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Érvénytelen token formátum.');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8')) as { alg?: string; kid?: string };
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    email?: string;
    email_verified?: boolean;
  };

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Nem támogatott token aláírás.');
  }
  if (!firebaseConfig.projectId || payload.aud !== firebaseConfig.projectId) {
    throw new Error('Érvénytelen projekt azonosító a tokenben.');
  }
  if (payload.iss !== `https://securetoken.google.com/${firebaseConfig.projectId}`) {
    throw new Error('Érvénytelen kibocsátó.');
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Hiányzó felhasználói azonosító.');
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('A munkamenet lejárt, jelentkezz be újra.');
  }

  let certs = await getGooglePublicCerts();
  let pem = certs[header.kid];
  if (!pem) {
    cachedCerts = {};
    certsExpiresAt = 0;
    certs = await getGooglePublicCerts();
    pem = certs[header.kid];
  }
  if (!pem) {
    throw new Error('Ismeretlen aláíró kulcs.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = decodeBase64Url(sigB64);
  const valid = verifier.verify(pem, signature);
  if (!valid) {
    throw new Error('Érvénytelen token aláírás.');
  }

  return {
    uid: payload.sub,
    email: payload.email,
    emailVerified: payload.email_verified === true,
  };
}

const OWNER_EMAIL = 'krisztoferhangacsi233@gmail.com';
const SUPPORT_NOTIFY_EMAIL = 'krisztoferhangacsi233@gmail.com';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getSupportMailConfig() {
  const user = (process.env.SMTP_USER || process.env.GMAIL_USER || '').trim();
  const pass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').trim();
  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || '465');
  const from = (process.env.SMTP_FROM || (user ? `HóTikTok HóTámogatás <${user}>` : '')).trim();
  const configured = Boolean(user && pass && host);
  return { configured, host, port, user, pass, from };
}

const ALLOWED_MIME_EXTENSIONS: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_EXTENSIONS[file.mimetype] || '.bin';
    const safeName = `${Date.now()}_${crypto.randomUUID()}${ext}`;
    cb(null, safeName);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 40 * 1024 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_EXTENSIONS[file.mimetype]) {
      cb(new Error('Csak MP4, WebM, MOV videó vagy JPG, PNG, WebP kép tölthető fel.'));
      return;
    }
    cb(null, true);
  },
});

type AuthenticatedRequest = express.Request & {
  authUser?: { uid: string; email?: string; emailVerified: boolean };
};

async function requireAuth(req: express.Request, res: express.Response, next: express.NextFunction): Promise<void> {
  try {
    const user = await verifyFirebaseBearerToken(req.headers.authorization);
    (req as AuthenticatedRequest).authUser = user;
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Hitelesítési hiba.';
    res.status(401).json({ error: message });
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'HóTikTok' });
  });

  app.get('/api/hocoin/owner-verify', requireAuth, (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser;
    const isOwner =
      Boolean(authUser?.emailVerified) &&
      authUser?.email?.toLowerCase() === OWNER_EMAIL;

    if (!isOwner) {
      res.status(403).json({
        isOwner: false,
        error: 'Hozzáférés megtagadva: kizárólag a weboldal tulajdonosa kezelheti a HóCoin rendszert.',
      });
      return;
    }

    res.json({
      isOwner: true,
      ownerUid: authUser?.uid,
      verifiedAt: new Date().toISOString(),
    });
  });

  app.get('/api/support/email-status', requireAuth, (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser;
    const isOwner =
      Boolean(authUser?.emailVerified) &&
      authUser?.email?.toLowerCase() === OWNER_EMAIL;
    if (!isOwner) {
      res.status(403).json({ error: 'Hozzáférés megtagadva.' });
      return;
    }
    const cfg = getSupportMailConfig();
    res.json({
      configured: cfg.configured,
      targetEmail: SUPPORT_NOTIFY_EMAIL,
    });
  });

  app.post('/api/support/notify-email', requireAuth, async (req, res) => {
    const authUser = (req as AuthenticatedRequest).authUser;
    if (!authUser || !authUser.emailVerified) {
      res.status(403).json({ error: 'Hitelesített e-mail-cím szükséges.' });
      return;
    }

    const body = (req.body || {}) as {
      eventType?: string;
      ticketId?: string;
      subject?: string;
      category?: string;
      senderName?: string;
      senderUsername?: string;
      messageText?: string;
    };

    const eventType = body.eventType === 'user_reply' ? 'user_reply' : 'new_ticket';
    const ticketId = String(body.ticketId || '').slice(0, 128);
    const subject = String(body.subject || 'HóTámogatás megkeresés').slice(0, 120);
    const category = String(body.category || 'altalanos').slice(0, 40);
    const senderName = String(body.senderName || 'Felhasználó').slice(0, 60);
    const senderUsername = String(body.senderUsername || 'felhasznalo').slice(0, 40);
    const messageText = String(body.messageText || '').slice(0, 2000);
    const senderEmail = String(authUser.email || '').slice(0, 160);

    if (!ticketId || !messageText.trim()) {
      res.status(400).json({ error: 'Hiányzó jegyadatok az e-mail értesítéshez.' });
      return;
    }

    const emailSubject =
      eventType === 'new_ticket'
        ? `[HóTámogatás] Új segítségkérés: ${subject}`
        : `[HóTámogatás] Új felhasználói válasz: ${subject}`;

    const plainText = [
      eventType === 'new_ticket'
        ? 'Új HóTámogatás segítségkérés érkezett a HóTikTokon!'
        : 'Új felhasználói válasz érkezett egy meglévő HóTámogatás jegyre!',
      '',
      `Jegy azonosító: ${ticketId}`,
      `Témakör: ${category}`,
      `Tárgy: ${subject}`,
      `Felhasználó: ${senderName} (@${senderUsername})`,
      `E-mail: ${senderEmail || 'Nincs megadva'}`,
      '',
      'Üzenet:',
      messageText,
    ].join('\n');

    const htmlBody = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #071530; color: #f1f5f9; border-radius: 16px; padding: 24px; border: 1px solid #38bdf8;">
        <h2 style="margin: 0 0 12px; color: #7dd3fc;">
          ${eventType === 'new_ticket' ? 'Új HóTámogatás segítségkérés' : 'Új felhasználói válasz érkezett'}
        </h2>
        <p style="margin: 4px 0; font-size: 13px; color: #cbd5e1;"><strong>Jegy ID:</strong> ${escapeHtml(ticketId)}</p>
        <p style="margin: 4px 0; font-size: 13px; color: #cbd5e1;"><strong>Témakör:</strong> ${escapeHtml(category)}</p>
        <p style="margin: 4px 0; font-size: 13px; color: #cbd5e1;"><strong>Tárgy:</strong> ${escapeHtml(subject)}</p>
        <p style="margin: 4px 0; font-size: 13px; color: #cbd5e1;"><strong>Felhasználó:</strong> ${escapeHtml(senderName)} (@${escapeHtml(senderUsername)})</p>
        <p style="margin: 4px 0 16px; font-size: 13px; color: #cbd5e1;"><strong>Felhasználó e-mail címe:</strong> ${escapeHtml(senderEmail || 'Nincs megadva')}</p>
        <div style="background: #040e21; border-radius: 12px; padding: 14px; border: 1px solid rgba(125,211,252,0.25); white-space: pre-wrap; font-size: 14px; line-height: 1.5; color: #ffffff;">${escapeHtml(messageText)}</div>
      </div>
    `;

    const cfg = getSupportMailConfig();
    if (!cfg.configured) {
      console.log(
        `[HóTámogatás E-mail] SMTP nincs konfigurálva. Értesítés célcíme: ${SUPPORT_NOTIFY_EMAIL} | ${emailSubject}`
      );
      res.json({
        sent: false,
        configured: false,
        recipient: SUPPORT_NOTIFY_EMAIL,
      });
      return;
    }

    try {
      const transporter = nodemailer.createTransport({
        host: cfg.host,
        port: cfg.port,
        secure: cfg.port === 465,
        auth: {
          user: cfg.user,
          pass: cfg.pass,
        },
      });

      await transporter.sendMail({
        from: cfg.from,
        to: SUPPORT_NOTIFY_EMAIL,
        subject: emailSubject,
        text: plainText,
        html: htmlBody,
        ...(senderEmail ? { replyTo: senderEmail } : {}),
      });

      res.json({
        sent: true,
        configured: true,
        recipient: SUPPORT_NOTIFY_EMAIL,
      });
    } catch (err) {
      console.error('[HóTámogatás E-mail küldési hiba]:', err);
      res.status(502).json({
        sent: false,
        configured: true,
        recipient: SUPPORT_NOTIFY_EMAIL,
        error: 'Az e-mail értesítés kiküldése sikertelen volt, de a jegy mentve lett.',
      });
    }
  });

  app.use('/uploads', express.static(UPLOADS_DIR, {
    maxAge: '7d',
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  }));

  app.post('/api/upload-media', requireAuth, (req, res) => {
    upload.single('file')(req, res, (err: unknown) => {
      if (err) {
        const message = err instanceof Error ? err.message : 'Feltöltési hiba történt.';
        res.status(400).json({ error: message });
        return;
      }
      if (!req.file) {
        res.status(400).json({ error: 'Nem választottál ki fájlt.' });
        return;
      }
      const resolvedFile = path.resolve(req.file.path);
      if (!resolvedFile.startsWith(UPLOADS_DIR + path.sep)) {
        res.status(400).json({ error: 'Érvénytelen fájlútvonal.' });
        return;
      }
      const isVideo = req.file.mimetype.startsWith('video/');
      if (!isVideo && req.file.size > 5 * 1024 * 1024) {
        fs.unlink(resolvedFile, () => {});
        res.status(400).json({ error: 'A kép mérete legfeljebb 5 MB lehet.' });
        return;
      }
      res.json({
        url: `/uploads/${req.file.filename}`,
        mediaType: isVideo ? 'video' : 'image',
        size: req.file.size,
      });
    });
  });

  interface HoEloPeer {
    ws: WebSocket;
    peerId: string;
    streamId: string;
    role: 'host' | 'viewer';
    uid?: string;
    displayName?: string;
  }

  interface HoEloRoom {
    streamId: string;
    hostPeer: HoEloPeer | null;
    viewers: Map<string, HoEloPeer>;
    latestFrame?: string;
    ended: boolean;
  }

  const hoEloRooms = new Map<string, HoEloRoom>();

  function getOrCreateRoom(streamId: string): HoEloRoom {
    let room = hoEloRooms.get(streamId);
    if (!room) {
      room = {
        streamId,
        hostPeer: null,
        viewers: new Map(),
        ended: false,
      };
      hoEloRooms.set(streamId, room);
    }
    return room;
  }

  function safeWsSend(ws: WebSocket | undefined | null, payload: unknown): void {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket send errors
    }
  }

  function broadcastRoomViewers(room: HoEloRoom): void {
    const viewerCount = (room.hostPeer ? 1 : 0) + room.viewers.size;
    const msg = {
      type: 'room:viewers',
      streamId: room.streamId,
      viewerCount,
      hostOnline: Boolean(room.hostPeer && !room.ended),
    };
    if (room.hostPeer) safeWsSend(room.hostPeer.ws, msg);
    room.viewers.forEach((v) => safeWsSend(v.ws, msg));
  }

  function cleanupPeer(peer: HoEloPeer | null): void {
    if (!peer) return;
    const room = hoEloRooms.get(peer.streamId);
    if (!room) return;

    if (peer.role === 'host' && room.hostPeer?.peerId === peer.peerId) {
      room.hostPeer = null;
      broadcastRoomViewers(room);
    } else if (peer.role === 'viewer') {
      if (room.viewers.delete(peer.peerId)) {
        if (room.hostPeer) {
          safeWsSend(room.hostPeer.ws, {
            type: 'viewer:left',
            streamId: room.streamId,
            viewerPeerId: peer.peerId,
          });
        }
        broadcastRoomViewers(room);
      }
    }

    if (!room.hostPeer && room.viewers.size === 0) {
      hoEloRooms.delete(peer.streamId);
    }
  }

  app.get('/api/hoelo/active-counts', (_req, res) => {
    const counts: Record<string, number> = {};
    hoEloRooms.forEach((room, id) => {
      if (!room.ended) {
        counts[id] = (room.hostPeer ? 1 : 0) + room.viewers.size;
      }
    });
    res.json({ counts });
  });

  const isProd =
    process.env.NODE_ENV === 'production' ||
    Boolean(process.env.RENDER) ||
    fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const sendSpaIndex = (_req: express.Request, res: express.Response) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    };
    app.get(['/letoltes', '/letoltes/', '/letoltes.html'], sendSpaIndex);
    app.use(express.static(distDir, { extensions: ['html'] }));
    app.get('*', (req, res, next) => {
      if (
        req.path.startsWith('/api/') ||
        req.path.startsWith('/uploads/') ||
        req.path.startsWith('/ws/')
      ) {
        next();
        return;
      }
      sendSpaIndex(req, res);
    });
  }

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({
    server: httpServer,
    path: '/ws/hoelo',
    maxPayload: 512 * 1024,
  });

  const heartbeatInterval = setInterval(() => {
    wss.clients.forEach((client) => {
      const tagged = client as WebSocket & { isAlive?: boolean };
      if (tagged.isAlive === false) {
        tagged.terminate();
        return;
      }
      tagged.isAlive = false;
      try {
        tagged.ping();
      } catch {
        // ignore ping failure
      }
    });
  }, 25000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  wss.on('connection', (ws) => {
    const tagged = ws as WebSocket & { isAlive?: boolean };
    tagged.isAlive = true;
    tagged.on('pong', () => {
      tagged.isAlive = true;
    });

    let activePeer: HoEloPeer | null = null;

    ws.on('message', async (raw) => {
      try {
        const msg = JSON.parse(raw.toString('utf8')) as {
          type?: string;
          streamId?: string;
          peerId?: string;
          targetPeerId?: string;
          token?: string;
          displayName?: string;
          frameDataUrl?: string;
          emoji?: string;
          reason?: string;
          payload?: unknown;
        };

        if (msg.type === 'ping') {
          safeWsSend(ws, { type: 'pong', ts: Date.now() });
          return;
        }

        const streamId = typeof msg.streamId === 'string' ? msg.streamId.trim().slice(0, 128) : '';
        if (!streamId || !/^[a-zA-Z0-9_-]+$/.test(streamId)) {
          return;
        }

        if (msg.type === 'host:join') {
          try {
            const authUser = await verifyFirebaseBearerToken(
              msg.token ? `Bearer ${msg.token}` : undefined
            );
            if (!authUser.emailVerified) {
              safeWsSend(ws, { type: 'error', error: 'Hitelesített fiók szükséges az élő közvetítéshez.' });
              return;
            }
            if (activePeer) cleanupPeer(activePeer);
            const room = getOrCreateRoom(streamId);
            room.ended = false;
            const peerId = `host_${authUser.uid}`;
            const peer: HoEloPeer = {
              ws,
              peerId,
              streamId,
              role: 'host',
              uid: authUser.uid,
              displayName: String(msg.displayName || 'Közvetítő').slice(0, 50),
            };
            room.hostPeer = peer;
            activePeer = peer;

            safeWsSend(ws, {
              type: 'host:ready',
              streamId,
              peerId,
              viewerPeerIds: Array.from(room.viewers.keys()),
            });

            room.viewers.forEach((v) => {
              safeWsSend(v.ws, {
                type: 'host:online',
                streamId,
                hostPeerId: peerId,
              });
            });
            broadcastRoomViewers(room);
          } catch (err) {
            safeWsSend(ws, {
              type: 'error',
              error: err instanceof Error ? err.message : 'Host hitelesítés sikertelen.',
            });
          }
          return;
        }

        if (msg.type === 'viewer:join') {
          if (activePeer) cleanupPeer(activePeer);
          const room = getOrCreateRoom(streamId);
          if (room.ended) {
            safeWsSend(ws, {
              type: 'stream:ended',
              streamId,
              reason: 'Ez az élő adás már véget ért.',
            });
            return;
          }

          let verifiedUid: string | undefined;
          if (msg.token) {
            try {
              const authUser = await verifyFirebaseBearerToken(`Bearer ${msg.token}`);
              verifiedUid = authUser.uid;
            } catch {
              // anonymous viewer fallback still permitted for public discovery
            }
          }

          const peerId =
            typeof msg.peerId === 'string' && /^[a-zA-Z0-9_-]{4,64}$/.test(msg.peerId)
              ? msg.peerId
              : `v_${crypto.randomUUID().slice(0, 12)}`;

          const peer: HoEloPeer = {
            ws,
            peerId,
            streamId,
            role: 'viewer',
            uid: verifiedUid,
            displayName: String(msg.displayName || 'Néző').slice(0, 50),
          };
          room.viewers.set(peerId, peer);
          activePeer = peer;

          safeWsSend(ws, {
            type: 'viewer:welcome',
            streamId,
            peerId,
            hostOnline: Boolean(room.hostPeer),
            hostPeerId: room.hostPeer?.peerId || null,
            viewerCount: (room.hostPeer ? 1 : 0) + room.viewers.size,
          });

          if (room.latestFrame) {
            safeWsSend(ws, {
              type: 'media:frame',
              streamId,
              frameDataUrl: room.latestFrame,
            });
          }

          if (room.hostPeer) {
            safeWsSend(room.hostPeer.ws, {
              type: 'viewer:joined',
              streamId,
              viewerPeerId: peerId,
              displayName: peer.displayName,
            });
          }

          broadcastRoomViewers(room);
          return;
        }

        if (msg.type === 'rtc:offer' || msg.type === 'rtc:answer' || msg.type === 'rtc:ice') {
          if (!activePeer || activePeer.streamId !== streamId) return;
          const room = hoEloRooms.get(streamId);
          if (!room) return;
          const targetPeerId = typeof msg.targetPeerId === 'string' ? msg.targetPeerId : '';
          const targetWs =
            room.hostPeer?.peerId === targetPeerId
              ? room.hostPeer.ws
              : room.viewers.get(targetPeerId)?.ws;
          safeWsSend(targetWs, {
            type: msg.type,
            streamId,
            fromPeerId: activePeer.peerId,
            payload: msg.payload,
          });
          return;
        }

        if (msg.type === 'media:frame') {
          if (!activePeer || activePeer.role !== 'host' || activePeer.streamId !== streamId) {
            return;
          }
          const frame = typeof msg.frameDataUrl === 'string' ? msg.frameDataUrl : '';
          if (
            !frame ||
            frame.length > 380 * 1024 ||
            (!frame.startsWith('data:image/jpeg;base64,') &&
              !frame.startsWith('data:image/webp;base64,'))
          ) {
            return;
          }
          const room = hoEloRooms.get(streamId);
          if (!room || room.ended) return;
          room.latestFrame = frame;
          room.viewers.forEach((v) => {
            safeWsSend(v.ws, {
              type: 'media:frame',
              streamId,
              frameDataUrl: frame,
            });
          });
          return;
        }

        if (msg.type === 'live:reaction') {
          const room = hoEloRooms.get(streamId);
          if (!room || room.ended) return;
          const emoji = String(msg.emoji || '❄️').slice(0, 12);
          const packet = { type: 'live:reaction', streamId, emoji, id: crypto.randomUUID().slice(0, 8) };
          if (room.hostPeer) safeWsSend(room.hostPeer.ws, packet);
          room.viewers.forEach((v) => safeWsSend(v.ws, packet));
          return;
        }

        if (msg.type === 'host:end') {
          if (!activePeer || activePeer.role !== 'host' || activePeer.streamId !== streamId) {
            return;
          }
          const room = hoEloRooms.get(streamId);
          if (!room) return;
          room.ended = true;
          room.latestFrame = undefined;
          const endPacket = {
            type: 'stream:ended',
            streamId,
            stoppedByAdmin: false,
            reason: 'A közvetítő befejezte az élő adást.',
          };
          room.viewers.forEach((v) => safeWsSend(v.ws, endPacket));
          safeWsSend(ws, endPacket);
          return;
        }

        if (msg.type === 'admin:stop') {
          try {
            const authUser = await verifyFirebaseBearerToken(
              msg.token ? `Bearer ${msg.token}` : undefined
            );
            if (!authUser.emailVerified || authUser.email?.toLowerCase() !== OWNER_EMAIL) {
              safeWsSend(ws, { type: 'error', error: 'Nincs adminisztrátori jogosultság.' });
              return;
            }
            const room = getOrCreateRoom(streamId);
            room.ended = true;
            room.latestFrame = undefined;
            const stopPacket = {
              type: 'stream:ended',
              streamId,
              stoppedByAdmin: true,
              reason: String(msg.reason || 'Az élő közvetítést az adminisztrátor leállította.').slice(0, 200),
            };
            if (room.hostPeer) safeWsSend(room.hostPeer.ws, stopPacket);
            room.viewers.forEach((v) => safeWsSend(v.ws, stopPacket));
            safeWsSend(ws, stopPacket);
          } catch {
            safeWsSend(ws, { type: 'error', error: 'Érvénytelen tulajdonosi hitelesítés.' });
          }
        }
      } catch {
        // ignore malformed websocket payload
      }
    });

    ws.on('close', () => {
      cleanupPeer(activePeer);
      activePeer = null;
    });

    ws.on('error', () => {
      cleanupPeer(activePeer);
      activePeer = null;
    });
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`HóTikTok szerver fut: http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Szerver indítási hiba:', err);
  process.exit(1);
});
