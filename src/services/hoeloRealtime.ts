import { auth } from '../lib/firebase';

export interface LiveMediaResult {
  stream: MediaStream;
  hasVideo: boolean;
  hasAudio: boolean;
}

export async function requestLiveCameraAndMic(options?: {
  facingMode?: 'user' | 'environment';
}): Promise<LiveMediaResult> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    throw new Error('A böngésződ nem támogatja a valós idejű kamera- és mikrofonhozzáférést.');
  }

  const facingMode = options?.facingMode || 'user';

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode,
        width: { ideal: 720, max: 1280 },
        height: { ideal: 1280, max: 1920 },
        frameRate: { ideal: 24, max: 30 },
      },
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    return {
      stream,
      hasVideo: stream.getVideoTracks().length > 0,
      hasAudio: stream.getAudioTracks().length > 0,
    };
  } catch (err) {
    const name = err instanceof DOMException ? err.name : '';
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      throw new Error(
        'A kamera és mikrofon engedélye megtagadva. Kérjük, engedélyezd a böngésződben az élő közvetítéshez!'
      );
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      // Try video-only fallback if microphone is missing
      try {
        const videoOnly = await navigator.mediaDevices.getUserMedia({
          video: { facingMode },
          audio: false,
        });
        return {
          stream: videoOnly,
          hasVideo: videoOnly.getVideoTracks().length > 0,
          hasAudio: false,
        };
      } catch {
        throw new Error('Nem található használható kamera vagy mikrofon az eszközödön.');
      }
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      throw new Error('A kamera vagy mikrofon jelenleg egy másik alkalmazásban használatban van.');
    }
    throw new Error('Nem sikerült elindítani a kamerát és mikrofont. Ellenőrizd az eszközbeállításokat!');
  }
}

export function stopMediaStream(stream: MediaStream | null | undefined): void {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // ignore track cleanup error
    }
  });
}

function getHoEloWsUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/hoelo`;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

interface WsInboundPacket {
  type?: string;
  streamId?: string;
  peerId?: string;
  fromPeerId?: string;
  viewerPeerId?: string;
  viewerPeerIds?: string[];
  viewerCount?: number;
  hostOnline?: boolean;
  hostPeerId?: string | null;
  frameDataUrl?: string;
  emoji?: string;
  id?: string;
  stoppedByAdmin?: boolean;
  reason?: string;
  error?: string;
  payload?: unknown;
}

export class HoEloBroadcasterSession {
  private readonly streamId: string;
  private readonly displayName: string;
  private stream: MediaStream;
  private ws: WebSocket | null = null;
  private peerConnections = new Map<string, RTCPeerConnection>();
  private frameIntervalId: number | null = null;
  private pingIntervalId: number | null = null;
  private captureVideo: HTMLVideoElement | null = null;
  private captureCanvas: HTMLCanvasElement | null = null;
  private disposed = false;
  private camEnabled = true;
  private activeViewerCount = 1;

  private readonly onViewerCountChange?: (count: number) => void;
  private readonly onStreamEnded?: (stoppedByAdmin: boolean, reason: string) => void;
  private readonly onError?: (msg: string) => void;
  private readonly onReaction?: (emoji: string, id: string) => void;

  constructor(params: {
    streamId: string;
    displayName: string;
    stream: MediaStream;
    onViewerCountChange?: (count: number) => void;
    onStreamEnded?: (stoppedByAdmin: boolean, reason: string) => void;
    onError?: (msg: string) => void;
    onReaction?: (emoji: string, id: string) => void;
  }) {
    this.streamId = params.streamId;
    this.displayName = params.displayName;
    this.stream = params.stream;
    this.onViewerCountChange = params.onViewerCountChange;
    this.onStreamEnded = params.onStreamEnded;
    this.onError = params.onError;
    this.onReaction = params.onReaction;
    void this.connect();
  }

  private async connect(): Promise<void> {
    if (this.disposed) return;
    const user = auth.currentUser;
    if (!user) {
      this.onError?.('Bejelentkezés szükséges a közvetítéshez.');
      return;
    }

    let token = '';
    try {
      token = await user.getIdToken();
    } catch {
      this.onError?.('Nem sikerült hitelesíteni az élő adást.');
      return;
    }

    const ws = new WebSocket(getHoEloWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      if (this.disposed) {
        ws.close();
        return;
      }
      ws.send(
        JSON.stringify({
          type: 'host:join',
          streamId: this.streamId,
          token,
          displayName: this.displayName,
        })
      );
      this.startFrameRelayLoop();
      this.pingIntervalId = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 20000);
    };

    ws.onmessage = async (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as WsInboundPacket;
        if (msg.type === 'host:ready') {
          const waitingPeers = msg.viewerPeerIds || [];
          for (const vId of waitingPeers) {
            await this.createOfferForViewer(vId);
          }
        } else if (msg.type === 'viewer:joined' && msg.viewerPeerId) {
          await this.createOfferForViewer(msg.viewerPeerId);
        } else if (msg.type === 'viewer:left' && msg.viewerPeerId) {
          const pc = this.peerConnections.get(msg.viewerPeerId);
          if (pc) {
            pc.close();
            this.peerConnections.delete(msg.viewerPeerId);
          }
        } else if (msg.type === 'rtc:answer' && msg.fromPeerId && msg.payload) {
          const pc = this.peerConnections.get(msg.fromPeerId);
          if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.payload as RTCSessionDescriptionInit));
          }
        } else if (msg.type === 'rtc:ice' && msg.fromPeerId && msg.payload) {
          const pc = this.peerConnections.get(msg.fromPeerId);
          if (pc) {
            await pc.addIceCandidate(new RTCIceCandidate(msg.payload as RTCIceCandidateInit)).catch(() => {});
          }
        } else if (msg.type === 'room:viewers' && typeof msg.viewerCount === 'number') {
          this.activeViewerCount = msg.viewerCount;
          this.onViewerCountChange?.(msg.viewerCount);
        } else if (msg.type === 'live:reaction' && msg.emoji) {
          this.onReaction?.(msg.emoji, msg.id || `${Date.now()}`);
        } else if (msg.type === 'stream:ended') {
          this.onStreamEnded?.(Boolean(msg.stoppedByAdmin), msg.reason || 'Az élő adás véget ért.');
        } else if (msg.type === 'error' && msg.error) {
          this.onError?.(msg.error);
        }
      } catch {
        // ignore malformed packets
      }
    };

    ws.onclose = () => {
      if (this.pingIntervalId !== null) {
        window.clearInterval(this.pingIntervalId);
        this.pingIntervalId = null;
      }
      if (!this.disposed) {
        window.setTimeout(() => {
          if (!this.disposed) void this.connect();
        }, 2200);
      }
    };
  }

  private async createOfferForViewer(viewerPeerId: string): Promise<void> {
    if (this.disposed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;

    const existing = this.peerConnections.get(viewerPeerId);
    if (existing) {
      existing.close();
      this.peerConnections.delete(viewerPeerId);
    }

    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.peerConnections.set(viewerPeerId, pc);

    this.stream.getTracks().forEach((track) => {
      pc.addTrack(track, this.stream);
    });

    pc.onicecandidate = (ev) => {
      if (ev.candidate && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: 'rtc:ice',
            streamId: this.streamId,
            targetPeerId: viewerPeerId,
            payload: ev.candidate,
          })
        );
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.peerConnections.delete(viewerPeerId);
      }
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: 'rtc:offer',
            streamId: this.streamId,
            targetPeerId: viewerPeerId,
            payload: offer,
          })
        );
      }
    } catch {
      // WebSocket frame relay remains active seamlessly
    }
  }

  private startFrameRelayLoop(): void {
    if (this.frameIntervalId !== null) return;

    const videoEl = document.createElement('video');
    videoEl.muted = true;
    videoEl.playsInline = true;
    videoEl.srcObject = this.stream;
    void videoEl.play().catch(() => {});
    this.captureVideo = videoEl;

    const canvas = document.createElement('canvas');
    this.captureCanvas = canvas;

    let sentCount = 0;
    this.frameIntervalId = window.setInterval(() => {
      if (this.disposed || !this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      if (!this.camEnabled) return;
      // Always capture initial preview frames, then continuously when viewers are present
      if (this.activeViewerCount <= 1 && sentCount >= 2) return;
      if (videoEl.readyState < 2 || videoEl.videoWidth === 0 || videoEl.videoHeight === 0) return;

      const targetWidth = 420;
      const scale = targetWidth / videoEl.videoWidth;
      canvas.width = targetWidth;
      canvas.height = Math.max(240, Math.round(videoEl.videoHeight * scale));

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);

      const frameDataUrl = canvas.toDataURL('image/jpeg', 0.62);
      if (frameDataUrl.length < 320 * 1024) {
        this.ws.send(
          JSON.stringify({
            type: 'media:frame',
            streamId: this.streamId,
            frameDataUrl,
          })
        );
        sentCount += 1;
      }
    }, 240);
  }

  public setMicEnabled(enabled: boolean): void {
    this.stream.getAudioTracks().forEach((t) => {
      t.enabled = enabled;
    });
  }

  public setCamEnabled(enabled: boolean): void {
    this.camEnabled = enabled;
    this.stream.getVideoTracks().forEach((t) => {
      t.enabled = enabled;
    });
  }

  public replaceMediaStream(nextStream: MediaStream): void {
    const oldStream = this.stream;
    this.stream = nextStream;
    if (this.captureVideo) {
      this.captureVideo.srcObject = nextStream;
      void this.captureVideo.play().catch(() => {});
    }
    const nextVideoTrack = nextStream.getVideoTracks()[0];
    const nextAudioTrack = nextStream.getAudioTracks()[0];
    this.peerConnections.forEach((pc) => {
      pc.getSenders().forEach((sender) => {
        if (sender.track?.kind === 'video' && nextVideoTrack) {
          void sender.replaceTrack(nextVideoTrack).catch(() => {});
        } else if (sender.track?.kind === 'audio' && nextAudioTrack) {
          void sender.replaceTrack(nextAudioTrack).catch(() => {});
        }
      });
    });
    stopMediaStream(oldStream);
  }

  public sendReaction(emoji: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'live:reaction', streamId: this.streamId, emoji }));
    }
  }

  public endBroadcast(): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'host:end', streamId: this.streamId }));
    }
    this.dispose();
  }

  public dispose(): void {
    this.disposed = true;
    if (this.frameIntervalId !== null) {
      window.clearInterval(this.frameIntervalId);
      this.frameIntervalId = null;
    }
    if (this.pingIntervalId !== null) {
      window.clearInterval(this.pingIntervalId);
      this.pingIntervalId = null;
    }
    if (this.captureVideo) {
      this.captureVideo.srcObject = null;
      this.captureVideo = null;
    }
    this.captureCanvas = null;
    this.peerConnections.forEach((pc) => pc.close());
    this.peerConnections.clear();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore close error
      }
      this.ws = null;
    }
  }
}

export class HoEloViewerSession {
  private readonly streamId: string;
  private readonly displayName: string;
  private readonly peerId: string;
  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private pingIntervalId: number | null = null;
  private disposed = false;

  private readonly onRemoteStream?: (stream: MediaStream) => void;
  private readonly onFallbackFrame?: (frameDataUrl: string) => void;
  private readonly onViewerCountChange?: (count: number) => void;
  private readonly onHostOnlineChange?: (online: boolean) => void;
  private readonly onReaction?: (emoji: string, id: string) => void;
  private readonly onStreamEnded?: (stoppedByAdmin: boolean, reason: string) => void;

  constructor(params: {
    streamId: string;
    displayName: string;
    onRemoteStream?: (stream: MediaStream) => void;
    onFallbackFrame?: (frameDataUrl: string) => void;
    onViewerCountChange?: (count: number) => void;
    onHostOnlineChange?: (online: boolean) => void;
    onReaction?: (emoji: string, id: string) => void;
    onStreamEnded?: (stoppedByAdmin: boolean, reason: string) => void;
  }) {
    this.streamId = params.streamId;
    this.displayName = params.displayName;
    this.peerId = `viewer_${Math.random().toString(36).slice(2, 10)}`;
    this.onRemoteStream = params.onRemoteStream;
    this.onFallbackFrame = params.onFallbackFrame;
    this.onViewerCountChange = params.onViewerCountChange;
    this.onHostOnlineChange = params.onHostOnlineChange;
    this.onReaction = params.onReaction;
    this.onStreamEnded = params.onStreamEnded;
    void this.connect();
  }

  private async connect(): Promise<void> {
    if (this.disposed) return;

    let token: string | undefined;
    if (auth.currentUser) {
      try {
        token = await auth.currentUser.getIdToken();
      } catch {
        token = undefined;
      }
    }

    const ws = new WebSocket(getHoEloWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      if (this.disposed) {
        ws.close();
        return;
      }
      ws.send(
        JSON.stringify({
          type: 'viewer:join',
          streamId: this.streamId,
          peerId: this.peerId,
          token,
          displayName: this.displayName,
        })
      );
      this.pingIntervalId = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping' }));
        }
      }, 20000);
    };

    ws.onmessage = async (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as WsInboundPacket;
        if (msg.type === 'viewer:welcome') {
          if (typeof msg.viewerCount === 'number') this.onViewerCountChange?.(msg.viewerCount);
          if (typeof msg.hostOnline === 'boolean') this.onHostOnlineChange?.(msg.hostOnline);
        } else if (msg.type === 'host:online') {
          this.onHostOnlineChange?.(true);
        } else if (msg.type === 'room:viewers') {
          if (typeof msg.viewerCount === 'number') this.onViewerCountChange?.(msg.viewerCount);
          if (typeof msg.hostOnline === 'boolean') this.onHostOnlineChange?.(msg.hostOnline);
        } else if (msg.type === 'rtc:offer' && msg.fromPeerId && msg.payload) {
          await this.handleOffer(msg.fromPeerId, msg.payload as RTCSessionDescriptionInit);
        } else if (msg.type === 'rtc:ice' && msg.payload && this.pc) {
          await this.pc.addIceCandidate(new RTCIceCandidate(msg.payload as RTCIceCandidateInit)).catch(() => {});
        } else if (msg.type === 'media:frame' && msg.frameDataUrl) {
          this.onFallbackFrame?.(msg.frameDataUrl);
        } else if (msg.type === 'live:reaction' && msg.emoji) {
          this.onReaction?.(msg.emoji, msg.id || `${Date.now()}`);
        } else if (msg.type === 'stream:ended') {
          this.onStreamEnded?.(Boolean(msg.stoppedByAdmin), msg.reason || 'Az élő adás véget ért.');
          this.dispose();
        }
      } catch {
        // ignore invalid message
      }
    };

    ws.onclose = () => {
      if (this.pingIntervalId !== null) {
        window.clearInterval(this.pingIntervalId);
        this.pingIntervalId = null;
      }
      if (!this.disposed) {
        window.setTimeout(() => {
          if (!this.disposed) void this.connect();
        }, 2500);
      }
    };
  }

  private async handleOffer(hostPeerId: string, offer: RTCSessionDescriptionInit): Promise<void> {
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }

    const pc = new RTCPeerConnection(RTC_CONFIG);
    this.pc = pc;

    const remoteStream = new MediaStream();
    pc.ontrack = (ev) => {
      ev.streams[0]?.getTracks().forEach((track) => {
        if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
          remoteStream.addTrack(track);
        }
      });
      if (ev.track && !remoteStream.getTracks().some((t) => t.id === ev.track.id)) {
        remoteStream.addTrack(ev.track);
      }
      this.onRemoteStream?.(remoteStream);
    };

    pc.onicecandidate = (ev) => {
      if (ev.candidate && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: 'rtc:ice',
            streamId: this.streamId,
            targetPeerId: hostPeerId,
            payload: ev.candidate,
          })
        );
      }
    };

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: 'rtc:answer',
            streamId: this.streamId,
            targetPeerId: hostPeerId,
            payload: answer,
          })
        );
      }
    } catch {
      // fallback frame relay continues automatically
    }
  }

  public sendReaction(emoji: string): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'live:reaction', streamId: this.streamId, emoji }));
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.pingIntervalId !== null) {
      window.clearInterval(this.pingIntervalId);
      this.pingIntervalId = null;
    }
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore close error
      }
      this.ws = null;
    }
  }
}

export async function sendAdminStopBroadcastSignal(streamId: string, reason: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  let token = '';
  try {
    token = await user.getIdToken();
  } catch {
    return;
  }

  await new Promise<void>((resolve) => {
    const ws = new WebSocket(getHoEloWsUrl());
    const timer = window.setTimeout(() => {
      try {
        ws.close();
      } catch {
        // ignore
      }
      resolve();
    }, 2500);

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'admin:stop',
          streamId,
          token,
          reason,
        })
      );
      window.setTimeout(() => {
        window.clearTimeout(timer);
        try {
          ws.close();
        } catch {
          // ignore
        }
        resolve();
      }, 250);
    };

    ws.onerror = () => {
      window.clearTimeout(timer);
      resolve();
    };
  });
}
