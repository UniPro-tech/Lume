import { ConnectionStats, MediaPeer } from './rtc'
import type { ClientMessage, Role, Room, ServerMessage, Settings } from './types'

const voicePeerId = 'room'
const emptyRoom: Room = { participants: [], presentation: null }

type LocalShare = {
  id: string
  stream?: MediaStream
  peer?: MediaPeer
  disconnectTimer?: number
}

export type CallView = {
  status: 'idle' | 'connecting' | 'connected' | 'reconnecting'
  memberId: string
  room: Room
  microphoneOn: boolean
  microphoneBusy: boolean
  sharing: boolean
  localScreen: MediaStream | null
  remoteMedia: Record<string, MediaStream>
  error: string
}

export const initialCall: CallView = {
  status: 'idle', memberId: '', room: emptyRoom, microphoneOn: false, microphoneBusy: false,
  sharing: false, localScreen: null, remoteMedia: {}, error: '',
}

export class LiveCall {
  private view = initialCall
  private joined = false
  private tabId?: string
  private socket?: WebSocket
  private voice?: MediaPeer
  private iceServers: RTCIceServer[] = []
  private microphone?: MediaStreamTrack
  private sender?: RTCRtpSender
  private microphoneRequest = 0
  private share?: LocalShare
  private reconnectAttempts = 0
  private retryTimer?: number
  private connectTimer?: number
  private disconnectTimer?: number
  private qualityTimer?: number

  constructor(private render: (view: CallView) => void, private onExpired: () => void) {}

  join(preferences: Settings) {
    if (this.joined) return
    this.joined = true
    this.update({ status: 'connecting', error: '' })
    this.connect()
    if (!preferences.muted) void this.setMicrophone(true, preferences.audioDeviceId, true)
  }

  leave() {
    this.joined = false
    this.microphoneRequest++
    this.microphone?.stop()
    this.microphone = undefined
    window.clearTimeout(this.retryTimer)
    this.reconnectAttempts = 0
    this.resetTransport()
    this.view = initialCall
    this.render(this.view)
  }

  async setMicrophone(enabled: boolean, deviceId: string, allowFallback = false): Promise<boolean> {
    if (!this.joined) return false
    const request = ++this.microphoneRequest
    if (!enabled) {
      this.microphone?.stop()
      this.microphone = undefined
      void this.sender?.replaceTrack(null).catch(() => undefined)
      this.send({ type: 'mute', muted: true })
      this.update({ microphoneOn: false, microphoneBusy: false })
      return true
    }

    this.update({ microphoneBusy: true, error: '' })
    let track: MediaStreamTrack | undefined
    let fallback = false
    const previous = this.microphone
    try {
      const capture = (id: string) => navigator.mediaDevices.getUserMedia({
        audio: { deviceId: id ? { exact: id } : undefined, channelCount: { ideal: 1 } },
      })
      let stream: MediaStream
      try {
        stream = await capture(deviceId)
      } catch (error) {
        if (!allowFallback || !deviceId || !(error instanceof DOMException) ||
            !['NotFoundError', 'OverconstrainedError'].includes(error.name)) throw error
        stream = await capture('')
        fallback = true
      }
      track = stream.getAudioTracks()[0]
      if (request !== this.microphoneRequest) {
        stream.getTracks().forEach((unused) => unused.stop())
        return false
      }
      if (!track) throw new Error('missing audio track')
      this.microphone = track
      const sender = this.sender
      if (sender) {
        try {
          await sender.replaceTrack(track)
        } catch (error) {
          if (sender === this.sender) throw error
        }
      }
      previous?.stop()
      if (request !== this.microphoneRequest) return false
      track.addEventListener('ended', () => {
        if (this.microphone !== track) return
        void this.setMicrophone(false, '')
        this.update({ error: 'マイクの接続が切れました' })
      }, { once: true })
      this.send({ type: 'mute', muted: false })
      this.update({
        microphoneOn: true,
        error: fallback ? '保存されたマイクが見つからなかったため、既定のマイクを使っています' : '',
      })
      return true
    } catch {
      track?.stop()
      if (request === this.microphoneRequest) {
        this.microphone = previous
        this.update({ error: 'マイクを開始できませんでした。ブラウザーの許可と入力機器を確認してください' })
      } else {
        previous?.stop()
      }
      return false
    } finally {
      if (request === this.microphoneRequest) this.update({ microphoneBusy: false })
    }
  }

  async startScreen() {
    if (this.view.status !== 'connected' || this.share || this.view.room.presentation) return
    const share: LocalShare = { id: crypto.randomUUID() }
    this.share = share
    this.update({ sharing: true, error: '' })
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          width: { ideal: 2560, max: 2560 },
          height: { ideal: 1440, max: 1440 },
          frameRate: { ideal: 60, max: 60 },
        },
        audio: false,
      })
      if (this.share !== share) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      share.stream = stream
      const track = stream.getVideoTracks()[0]
      track.contentHint = 'detail'
      track.addEventListener('ended', () => {
        if (this.share === share) this.stopScreen()
      }, { once: true })
      if (!this.send({ type: 'start-screen', peerId: share.id })) throw new Error('socket closed')
      this.update({ localScreen: stream })
    } catch (error) {
      if (this.share !== share) return
      const denied = error instanceof DOMException && error.name === 'NotAllowedError'
      this.dropScreen(denied ? '' : '画面共有を開始できませんでした')
    }
  }

  stopScreen() {
    if (!this.share) return
    this.send({ type: 'stop-screen', peerId: this.share.id })
    this.dropScreen()
  }

  stopPresentation(id: string) {
    this.send({ type: 'admin-stop-screen', peerId: id })
  }

  changeRole(participantId: string, role: Role) {
    this.send({ type: 'role', participantId, role })
  }

  private update(patch: Partial<CallView>) {
    this.view = { ...this.view, ...patch }
    this.render(this.view)
  }

  private send(message: ClientMessage) {
    const socket = this.socket
    if (socket?.readyState !== WebSocket.OPEN) return false
    socket.send(JSON.stringify(message))
    return true
  }

  private connect() {
    const url = new URL('/api/room/ws', window.location.href)
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
    this.tabId ??= crypto.randomUUID()
    url.searchParams.set('tab', this.tabId)
    const socket = new WebSocket(url)
    this.socket = socket
    this.connectTimer = window.setTimeout(() => socket.close(), 30_000)
    let messages = Promise.resolve()
    socket.onmessage = (event) => {
      messages = messages.then(async () => {
        if (this.socket === socket) await this.receive(JSON.parse(event.data), socket)
      }).catch(() => {
        if (this.socket === socket) socket.close()
      })
    }
    socket.onclose = () => {
      if (this.socket !== socket) return
      this.resetTransport()
      this.update({ status: 'reconnecting', memberId: '', room: emptyRoom, remoteMedia: {} })
      this.scheduleReconnect()
    }
  }

  private scheduleReconnect() {
    const delay = Math.min(10_000, 500 * 2 ** Math.min(this.reconnectAttempts++, 5))
    this.retryTimer = window.setTimeout(async () => {
      try {
        const res = await fetch('/api/me', { signal: AbortSignal.timeout(4_000) })
        if (res.status === 401 && this.joined && !this.socket) {
          this.leave()
          this.onExpired()
          return
        }
      } catch { /* The WebSocket attempt handles an unavailable server. */ }
      if (this.joined && !this.socket) this.connect()
    }, delay)
  }

  private resetTransport() {
    window.clearTimeout(this.connectTimer)
    window.clearTimeout(this.disconnectTimer)
    window.clearInterval(this.qualityTimer)
    const socket = this.socket
    this.socket = undefined
    this.sender = undefined
    this.voice?.close()
    this.voice = undefined
    socket?.close()
    this.dropScreen()
  }

  private async receive(message: ServerMessage, socket: WebSocket) {
    switch (message.type) {
      case 'ready':
        await this.openVoice(socket, message.iceServers)
        if (this.socket === socket) this.update({ memberId: message.memberId, room: message.room })
        break
      case 'room':
        this.setRoom(message.room)
        break
      case 'participant':
        this.setRoom({ ...this.view.room, participants: this.view.room.participants.map((person) =>
          person.id === message.participant.id ? message.participant : person) })
        break
      case 'ice':
      case 'offer':
      case 'answer': {
        if (message.peerId === voicePeerId) {
          await this.voice?.receive(message)
        } else if (this.share?.id === message.peerId) {
          try {
            await this.share.peer?.receive(message)
          } catch {
            this.failScreen(message.peerId)
          }
        }
        break
      }
      case 'screen-ready':
        if (this.share?.id === message.peerId) {
          try {
            await this.openScreen(this.share, socket)
          } catch {
            this.failScreen(message.peerId)
          }
        }
        break
      case 'screen-ended':
        if (this.share?.id === message.peerId) this.dropScreen(message.error)
        break
      case 'error':
        this.update({ error: message.error })
        break
    }
  }

  private async openVoice(socket: WebSocket, iceServers: RTCIceServer[]) {
    this.iceServers = iceServers
    const peer = new MediaPeer(voicePeerId, iceServers, (signal) => {
      if (this.socket === socket) this.send(signal)
    }, (state) => {
      if (this.socket !== socket) return
      window.clearTimeout(this.disconnectTimer)
      if (state === 'connected') {
        window.clearTimeout(this.connectTimer)
        this.reconnectAttempts = 0
        this.update({ status: 'connected' })
      } else if (state === 'disconnected') {
        this.update({ status: 'connecting' })
        this.disconnectTimer = window.setTimeout(() => socket.close(), 7_000)
      } else if (state === 'failed' || state === 'closed') {
        socket.close()
      }
    }, (track) => this.receiveTrack(track, socket))
    this.voice = peer
    const { sender } = peer.pc.addTransceiver('audio', { direction: 'sendonly' })
    this.sender = sender
    await sender.replaceTrack(this.microphone ?? null)
    await peer.offer()
    if (this.socket !== socket) return
    this.send({ type: 'mute', muted: !this.microphone })
    const stats = new ConnectionStats()
    this.qualityTimer = window.setInterval(async () => {
      if (peer.pc.connectionState !== 'connected') return
      try {
        const quality = await stats.sample(peer.pc)
        if (this.socket === socket) this.send({ type: 'quality', quality })
      } catch { /* Statistics can be unavailable while the peer closes. */ }
    }, 3_000)
  }

  private async openScreen(share: LocalShare, socket: WebSocket) {
    const stream = share.stream
    const track = stream?.getVideoTracks()[0]
    if (!stream || !track || track.readyState !== 'live') {
      this.stopScreen()
      return
    }
    const peer = new MediaPeer(share.id, this.iceServers, (signal) => {
      if (this.socket === socket && this.share === share) this.send(signal)
    }, (state) => {
      window.clearTimeout(share.disconnectTimer)
      if (state === 'disconnected') {
        share.disconnectTimer = window.setTimeout(() => this.failScreen(share.id), 7_000)
      } else if (state === 'failed' || state === 'closed') {
        this.failScreen(share.id)
      }
    })
    share.peer = peer
    peer.pc.addTransceiver(track, {
      direction: 'sendonly', streams: [stream],
      sendEncodings: [{ maxBitrate: 12_000_000, maxFramerate: 60 }],
    })
    await peer.offer()
  }

  private failScreen(peerId: string) {
    if (this.share?.id !== peerId) return
    this.send({ type: 'stop-screen', peerId })
    this.dropScreen('画面共有の接続が切れました')
  }

  private dropScreen(error?: string) {
    const share = this.share
    if (!share) return
    this.share = undefined
    window.clearTimeout(share.disconnectTimer)
    share.peer?.close()
    share.stream?.getTracks().forEach((track) => track.stop())
    this.update({ sharing: false, localScreen: null, error: error ?? this.view.error })
  }

  private receiveTrack(track: MediaStreamTrack, socket: WebSocket) {
    if (this.socket !== socket) return
    const stream = new MediaStream([track])
    this.update({ remoteMedia: { ...this.view.remoteMedia, [track.id]: stream } })
    track.addEventListener('ended', () => {
      if (this.view.remoteMedia[track.id] !== stream) return
      const remoteMedia = { ...this.view.remoteMedia }
      delete remoteMedia[track.id]
      this.update({ remoteMedia })
    }, { once: true })
  }

  private setRoom(room: Room) {
    const trackIds = (state: Room) => [state.presentation?.trackId, ...state.participants.map((p) => p.audioTrackId)]
    const current = new Set(trackIds(room))
    const remoteMedia = { ...this.view.remoteMedia }
    for (const id of trackIds(this.view.room)) {
      if (id && !current.has(id)) delete remoteMedia[id]
    }
    this.update({ room, remoteMedia })
  }
}
