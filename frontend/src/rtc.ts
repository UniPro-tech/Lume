import type { Quality, RTCSignal } from './types'

export class MediaPeer {
  readonly pc: RTCPeerConnection
  private pendingICE: RTCIceCandidateInit[] = []

  constructor(
    private id: string,
    iceServers: RTCIceServer[],
    private send: (signal: RTCSignal) => void,
    onState: (state: RTCPeerConnectionState) => void,
    onTrack?: (track: MediaStreamTrack) => void,
  ) {
    this.pc = new RTCPeerConnection({ iceServers })
    this.pc.onconnectionstatechange = () => onState(this.pc.connectionState)
    this.pc.ontrack = onTrack ? ({ track }) => onTrack(track) : null
    this.pc.onicecandidate = ({ candidate }) => {
      if (candidate) this.send({ type: 'ice', peerId: this.id, candidate: candidate.toJSON() })
    }
  }

  async offer() {
    const offer = await this.pc.createOffer()
    await this.pc.setLocalDescription(offer)
    this.send({ type: 'offer', peerId: this.id, sdp: offer })
  }

  async receive(signal: RTCSignal) {
    if (signal.type === 'ice') {
      if (this.pc.remoteDescription) {
        await this.pc.addIceCandidate(signal.candidate)
      } else {
        this.pendingICE.push(signal.candidate)
      }
      return
    }
    await this.pc.setRemoteDescription(signal.sdp)
    for (const candidate of this.pendingICE.splice(0)) {
      await this.pc.addIceCandidate(candidate)
    }
    if (signal.type === 'offer') {
      const answer = await this.pc.createAnswer()
      await this.pc.setLocalDescription(answer)
      this.send({ type: 'answer', peerId: this.id, sdp: answer })
    }
  }

  close() {
    this.pc.onconnectionstatechange = null
    this.pc.onicecandidate = null
    this.pc.ontrack = null
    this.pc.close()
  }
}

type PacketCounts = { received: number; lost: number }

export class ConnectionStats {
  private previous = new Map<string, PacketCounts>()

  async sample(pc: RTCPeerConnection): Promise<Quality> {
    const report = await pc.getStats()
    let selectedPair: RTCIceCandidatePairStats | undefined
    let nominatedPair: RTCIceCandidatePairStats | undefined
    let received = 0
    let lost = 0
    const current = new Map<string, PacketCounts>()

    report.forEach((stat) => {
      if (stat.type === 'transport' && stat.selectedCandidatePairId) {
        selectedPair = report.get(stat.selectedCandidatePairId)
      }
      if (stat.type === 'candidate-pair' && stat.nominated && stat.state === 'succeeded') {
        nominatedPair = stat
      }
      if (stat.type === 'inbound-rtp' && stat.kind === 'audio') {
        const packets = { received: stat.packetsReceived ?? 0, lost: stat.packetsLost ?? 0 }
        current.set(stat.id, packets)
        const before = this.previous.get(stat.id)
        if (before) {
          received += Math.max(0, packets.received - before.received)
          lost += Math.max(0, packets.lost - before.lost)
        }
      }
    })
    this.previous = current
    const rtt = (selectedPair ?? nominatedPair)?.currentRoundTripTime
    return {
      rttMs: rtt === undefined ? null : Math.round(rtt * 1000),
      lossPercent: received + lost === 0 ? null : Math.round(1000 * lost / (received + lost)) / 10,
    }
  }
}
