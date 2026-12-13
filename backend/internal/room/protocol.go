package room

import (
	"github.com/UniPro-tech/lt-live/backend/internal/store"
	"github.com/pion/webrtc/v4"
)

const (
	voicePeerID  = "room"
	signalOffer  = "offer"
	signalAnswer = "answer"
	signalICE    = "ice"

	connectionConnecting   = "connecting"
	connectionConnected    = "connected"
	connectionDisconnected = "disconnected"
)

type ICEServer struct {
	URLs       []string `json:"urls"`
	Username   string   `json:"username,omitempty"`
	Credential string   `json:"credential,omitempty"`
}

type clientMessage struct {
	Type          string                     `json:"type"`
	PeerID        string                     `json:"peerId"`
	SDP           *webrtc.SessionDescription `json:"sdp"`
	Candidate     *webrtc.ICECandidateInit   `json:"candidate"`
	Muted         *bool                      `json:"muted"`
	Quality       *quality                   `json:"quality"`
	ParticipantID string                     `json:"participantId"`
	Role          store.Role                 `json:"role"`
}

type serverMessage struct {
	Type        string                     `json:"type"`
	PeerID      string                     `json:"peerId,omitempty"`
	MemberID    string                     `json:"memberId,omitempty"`
	SDP         *webrtc.SessionDescription `json:"sdp,omitempty"`
	Candidate   *webrtc.ICECandidateInit   `json:"candidate,omitempty"`
	ICEServers  *[]ICEServer               `json:"iceServers,omitempty"`
	Room        *roomSnapshot              `json:"room,omitempty"`
	Participant *participant               `json:"participant,omitempty"`
	Error       string                     `json:"error,omitempty"`
}

type roomSnapshot struct {
	Participants []participant `json:"participants"`
	Presentation *presentation `json:"presentation"`
}

type participant struct {
	ID             string     `json:"id"`
	Name           string     `json:"name"`
	Username       string     `json:"username"`
	Role           store.Role `json:"role"`
	BootstrapAdmin bool       `json:"bootstrapAdmin"`
	Connection     string     `json:"connection"`
	Muted          bool       `json:"muted"`
	Speaking       bool       `json:"speaking"`
	Quality        *quality   `json:"quality"`
	AudioTrackID   string     `json:"audioTrackId,omitempty"`
}

type presentation struct {
	ID            string `json:"id"`
	ParticipantID string `json:"participantId"`
	TrackID       string `json:"trackId,omitempty"`
}

type quality struct {
	RTTMS       *int     `json:"rttMs"`
	LossPercent *float64 `json:"lossPercent"`
}
