package room

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"log/slog"
	"net/http"
	"time"

	"github.com/UniPro-tech/lt-live/backend/internal/store"
	"github.com/gorilla/websocket"
)

const (
	maxSocketMessage = 2 * 1024 * 1024
	outboxSize       = 128
	pingInterval     = 15 * time.Second
	readTimeout      = 45 * time.Second
	writeTimeout     = 5 * time.Second
)

func (r *Room) ServeSocket(w http.ResponseWriter, req *http.Request, session store.Session) {
	tabID := req.URL.Query().Get("tab")
	if tabID != "" && len(tabID) != 36 {
		w.WriteHeader(http.StatusBadRequest)
		return
	}
	socket, err := r.upgrader.Upgrade(w, req, nil)
	if err != nil {
		return
	}
	defer socket.Close()

	ctx, cancel := context.WithDeadline(req.Context(), session.ExpiresAt)
	defer cancel()
	m := &member{ctx: ctx, cancel: cancel, session: session, outbox: make(chan serverMessage, outboxSize)}
	if err := r.join(m, memberID(session.ID, tabID)); err != nil {
		slog.Debug("could not join room", "error", err)
		return
	}
	defer r.leave(m)
	go m.writeMessages(socket)
	r.readMessages(m, socket)
}

func memberID(sessionID, tabID string) string {
	if tabID == "" {
		return rand.Text()
	}
	// A reconnect replaces the previous connection from the same tab and session.
	sum := sha256.Sum256([]byte(sessionID + ":" + tabID))
	return hex.EncodeToString(sum[:])
}

func (r *Room) readMessages(m *member, socket *websocket.Conn) {
	socket.SetReadLimit(maxSocketMessage)
	_ = socket.SetReadDeadline(time.Now().Add(readTimeout))
	socket.SetPongHandler(func(string) error { return socket.SetReadDeadline(time.Now().Add(readTimeout)) })
	for m.ctx.Err() == nil {
		var message clientMessage
		if err := socket.ReadJSON(&message); err != nil || m.ctx.Err() != nil {
			return
		}
		r.handleMessage(m, message)
	}
}

func (r *Room) handleMessage(m *member, message clientMessage) {
	switch message.Type {
	case signalOffer, signalAnswer, signalICE:
		r.relaySignal(m, message)
	case "mute":
		if message.Muted != nil {
			r.updateMute(m, *message.Muted)
		}
	case "quality":
		r.updateQuality(m, message.Quality)
	case "start-screen":
		if err := r.startScreen(m, message.PeerID); err != nil {
			m.send(serverMessage{Type: "screen-ended", PeerID: message.PeerID, Error: err.Error()})
		}
	case "stop-screen":
		r.stopOwnScreen(m, message.PeerID)
	case "admin-stop-screen":
		r.stopScreenAsAdmin(m, message.PeerID)
	case "role":
		if err := r.changeRole(m, message.ParticipantID, message.Role); err != nil {
			m.send(serverMessage{Type: "error", Error: err.Error()})
		}
	}
}

func (r *Room) relaySignal(m *member, message clientMessage) {
	peer := r.peerFor(m, message.PeerID)
	if peer == nil {
		// ICE candidates may arrive while a screen share is closing.
		return
	}
	if err := peer.handleSignal(m, message); err != nil {
		slog.Debug("WebRTC signaling failed", "peer", peer.kind.String(), "error", err)
		if peer == m.voice {
			m.cancel()
		} else {
			r.stopOwnScreen(m, peer.id)
		}
	}
}

func (m *member) send(message serverMessage) {
	if m.ctx.Err() != nil {
		return
	}
	select {
	case m.outbox <- message:
	default:
		m.cancel()
	}
}

func (m *member) writeMessages(socket *websocket.Conn) {
	defer m.cancel()
	defer socket.Close()
	ticker := time.NewTicker(pingInterval)
	defer ticker.Stop()
	for m.ctx.Err() == nil {
		select {
		case <-m.ctx.Done():
			return
		case <-ticker.C:
			if err := socket.WriteControl(websocket.PingMessage, nil, time.Now().Add(writeTimeout)); err != nil {
				return
			}
		case message := <-m.outbox:
			_ = socket.SetWriteDeadline(time.Now().Add(writeTimeout))
			if err := socket.WriteJSON(message); err != nil {
				return
			}
		}
	}
}
