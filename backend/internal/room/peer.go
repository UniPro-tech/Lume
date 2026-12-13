package room

import (
	"context"
	"crypto/rand"
	"errors"
	"sync"
	"sync/atomic"
	"time"

	"github.com/inlivedev/sfu"
	"github.com/pion/webrtc/v4"
)

type peer struct {
	id              string
	kind            webrtc.RTPCodecType
	client          *sfu.Client
	answer          chan webrtc.SessionDescription
	awaitingAnswer  atomic.Bool
	done            chan struct{}
	closeOnce       sync.Once
	initialOfferSet bool // Accessed by the WebSocket reader.
}

func (r *Room) newPeerLocked(m *member, id string, kind webrtc.RTPCodecType) (*peer, error) {
	conference, err := r.sfuRoomLocked()
	if err != nil {
		return nil, err
	}
	options := sfu.DefaultClientOptions()
	options.IdleTimeout = mediaTimeout
	options.EnableVoiceDetection = kind == webrtc.RTPCodecTypeAudio
	options.EnableOpusDTX = kind == webrtc.RTPCodecTypeAudio
	client, err := conference.AddClient(rand.Text(), m.info.Name, options)
	if err != nil {
		return nil, err
	}
	p := &peer{
		id: id, kind: kind, client: client,
		answer: make(chan webrtc.SessionDescription, 1),
		done:   make(chan struct{}),
	}
	client.OnIceCandidate(func(_ context.Context, candidate *webrtc.ICECandidate) {
		init := candidate.ToJSON()
		m.send(serverMessage{Type: signalICE, PeerID: id, Candidate: &init})
	})
	client.OnRenegotiation(func(ctx context.Context, offer webrtc.SessionDescription) (webrtc.SessionDescription, error) {
		return p.requestAnswer(ctx, m, offer)
	})
	return p, nil
}

func (p *peer) requestAnswer(ctx context.Context, m *member, offer webrtc.SessionDescription) (webrtc.SessionDescription, error) {
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	p.awaitingAnswer.Store(true)
	defer p.awaitingAnswer.Store(false)
	m.send(serverMessage{Type: signalOffer, PeerID: p.id, SDP: &offer})
	select {
	case answer := <-p.answer:
		return answer, nil
	case <-ctx.Done():
		return webrtc.SessionDescription{}, ctx.Err()
	case <-m.ctx.Done():
		return webrtc.SessionDescription{}, m.ctx.Err()
	case <-p.done:
		return webrtc.SessionDescription{}, errors.New("peer closed")
	}
}

func (p *peer) handleSignal(m *member, message clientMessage) error {
	switch message.Type {
	case signalOffer:
		if p.initialOfferSet || !validOffer(message.SDP, p.kind) {
			return errors.New("invalid initial offer")
		}
		answer, err := p.client.Negotiate(*message.SDP)
		if err != nil {
			return err
		}
		p.initialOfferSet = true
		m.send(serverMessage{Type: signalAnswer, PeerID: p.id, SDP: answer})
	case signalAnswer:
		if message.SDP == nil || message.SDP.Type != webrtc.SDPTypeAnswer || !p.awaitingAnswer.CompareAndSwap(true, false) {
			return errors.New("unexpected answer")
		}
		p.answer <- *message.SDP
	case signalICE:
		if message.Candidate != nil {
			return p.client.AddICECandidate(*message.Candidate)
		}
	}
	return nil
}

func (p *peer) connectionState() webrtc.PeerConnectionState {
	return p.client.PeerConnection().PC().ConnectionState()
}

func (p *peer) close() {
	p.closeOnce.Do(func() {
		close(p.done)
		// Close the Pion transport even when ICE has already failed.
		_ = p.client.PeerConnection().PC().Close()
	})
}

func validOffer(offer *webrtc.SessionDescription, kind webrtc.RTPCodecType) bool {
	if offer == nil || offer.Type != webrtc.SDPTypeOffer {
		return false
	}
	sdp, err := offer.Unmarshal()
	if err != nil || len(sdp.MediaDescriptions) != 1 {
		return false
	}
	media := sdp.MediaDescriptions[0]
	_, sendOnly := media.Attribute("sendonly")
	return sendOnly && media.MediaName.Port.Value != 0 && media.MediaName.Media == kind.String()
}

func (r *Room) peerFor(m *member, id string) *peer {
	if id == voicePeerID {
		return m.voice
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.screen != nil && !r.screen.closing && r.screen.owner == m && r.screen.info.ID == id {
		return r.screen.peer
	}
	return nil
}
