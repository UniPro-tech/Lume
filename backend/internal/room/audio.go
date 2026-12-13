package room

import (
	"context"
	"time"

	"github.com/inlivedev/sfu"
	"github.com/inlivedev/sfu/pkg/interceptors/voiceactivedetector"
	"github.com/pion/webrtc/v4"
)

func (r *Room) newVoicePeerLocked(m *member) (*peer, error) {
	voice, err := r.newPeerLocked(m, voicePeerID, webrtc.RTPCodecTypeAudio)
	if err != nil {
		return nil, err
	}
	voice.client.OnTracksAdded(func(tracks []sfu.ITrack) { r.publishAudio(m, tracks) })
	voice.client.OnVoiceReceivedDetected(m.recordSpeech)
	voice.client.OnConnectionStateChanged(func(state webrtc.PeerConnectionState) {
		r.updateVoiceConnection(m, state)
	})
	return voice, nil
}

func (r *Room) updateVoiceConnection(m *member, state webrtc.PeerConnectionState) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.members[m.info.ID] != m || m.voice.connectionState() != state {
		return
	}
	switch state {
	case webrtc.PeerConnectionStateConnected:
		m.info.Connection = connectionConnected
		for _, pub := range r.publications {
			r.subscribeLocked(m, pub)
		}
	case webrtc.PeerConnectionStateDisconnected:
		m.info.Connection = connectionDisconnected
		m.info.Speaking = false
		m.info.Quality = nil
	case webrtc.PeerConnectionStateFailed, webrtc.PeerConnectionStateClosed:
		m.cancel()
		return
	default:
		return
	}
	r.broadcastMemberLocked(m)
}

func (r *Room) publishAudio(m *member, tracks []sfu.ITrack) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.members[m.info.ID] != m || m.info.AudioTrackID != "" {
		return
	}
	track := r.publishableTrackLocked(tracks, webrtc.RTPCodecTypeAudio)
	if track == nil {
		return
	}
	trackID := track.ID()
	m.info.AudioTrackID = trackID
	track.OnEnded(func() { go r.audioEnded(m, trackID) })
	r.publishLocked(m, m.voice, track, sfu.TrackTypeMedia)
	r.broadcastMemberLocked(m)
}

func (r *Room) audioEnded(m *member, trackID string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.members[m.info.ID] != m || m.info.AudioTrackID != trackID {
		return
	}
	delete(r.publications, trackID)
	m.info.AudioTrackID = ""
	m.info.Speaking = false
	r.broadcastMemberLocked(m)
}

func (m *member) recordSpeech(activity voiceactivedetector.VoiceActivity) {
	// inLive holds the audio track lock here. The room reads the timestamp separately.
	if len(activity.AudioLevels) == 0 {
		m.voiceAt.Store(0)
		return
	}
	m.voiceAt.Store(time.Now().UnixNano())
}

func (r *Room) monitorSpeech(ctx context.Context) {
	ticker := time.NewTicker(150 * time.Millisecond)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case now := <-ticker.C:
			r.updateSpeech(now.Add(-600 * time.Millisecond).UnixNano())
		}
	}
}

func (r *Room) updateSpeech(activeSince int64) {
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, m := range r.members {
		speaking := m.info.Connection == connectionConnected && !m.info.Muted &&
			m.info.AudioTrackID != "" && m.voiceAt.Load() > activeSince
		if m.info.Speaking != speaking {
			m.info.Speaking = speaking
			r.broadcastMemberLocked(m)
		}
	}
}

func (r *Room) updateMute(m *member, muted bool) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.members[m.info.ID] != m || m.info.Muted == muted {
		return
	}
	m.info.Muted = muted
	if muted {
		m.info.Speaking = false
	}
	r.broadcastMemberLocked(m)
}

func (r *Room) updateQuality(m *member, q *quality) {
	if q == nil || (q.RTTMS != nil && (*q.RTTMS < 0 || *q.RTTMS > 60_000)) ||
		(q.LossPercent != nil && (*q.LossPercent < 0 || *q.LossPercent > 100)) {
		return
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.members[m.info.ID] == m && m.info.Connection == connectionConnected {
		m.info.Quality = q
		r.broadcastMemberLocked(m)
	}
}
