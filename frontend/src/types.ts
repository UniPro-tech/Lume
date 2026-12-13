export type Role = 'participant' | 'presenter' | 'admin'

export type Settings = {
  muted: boolean
  audioDeviceId: string
}

export type Identity = {
  subject: string
  name: string
  username: string
  role: Role
  settings: Settings
}

export type Quality = {
  rttMs: number | null
  lossPercent: number | null
}

export type Participant = {
  id: string
  name: string
  username: string
  role: Role
  bootstrapAdmin: boolean
  connection: 'connecting' | 'connected' | 'disconnected'
  muted: boolean
  speaking: boolean
  quality: Quality | null
  audioTrackId?: string
}

export type Room = {
  participants: Participant[]
  presentation: { id: string; participantId: string; trackId?: string } | null
}

export type RTCSignal =
  | { type: 'offer' | 'answer'; peerId: string; sdp: RTCSessionDescriptionInit }
  | { type: 'ice'; peerId: string; candidate: RTCIceCandidateInit }

export type ServerMessage = RTCSignal
  | { type: 'ready'; memberId: string; iceServers: RTCIceServer[]; room: Room }
  | { type: 'room'; room: Room }
  | { type: 'participant'; participant: Participant }
  | { type: 'screen-ready'; peerId: string }
  | { type: 'screen-ended'; peerId: string; error?: string }
  | { type: 'error'; error: string }

export type ClientMessage = RTCSignal
  | { type: 'mute'; muted: boolean }
  | { type: 'quality'; quality: Quality }
  | { type: 'start-screen' | 'stop-screen' | 'admin-stop-screen'; peerId: string }
  | { type: 'role'; participantId: string; role: Role }
