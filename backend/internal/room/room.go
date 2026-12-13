package room

import (
	"context"
	"net/http"
	"sort"
	"sync"
	"sync/atomic"
	"time"

	"github.com/UniPro-tech/lt-live/backend/internal/store"
	"github.com/gorilla/websocket"
	"github.com/inlivedev/sfu"
)

const roomName = "UniProject Live"

type Config struct {
	Origin        string
	AdminSubjects map[string]bool
	BrowserICE    []ICEServer
	SFUICE        []ICEServer
}

type Room struct {
	store       *store.Store
	config      Config
	upgrader    websocket.Upgrader
	manager     *sfu.Manager
	roomOptions sfu.RoomOptions

	// mu guards membership, published tracks, the screen slot and mutable participant information.
	mu           sync.Mutex
	members      map[string]*member
	publications map[string]publication
	screen       *screenShare
}

type member struct {
	ctx     context.Context
	cancel  context.CancelFunc
	session store.Session
	outbox  chan serverMessage
	voice   *peer
	info    participant
	voiceAt atomic.Int64
}

func New(ctx context.Context, cfg Config, db *store.Store) *Room {
	manager := newSFUManager(ctx, cfg.SFUICE)
	r := &Room{
		store: db, config: cfg, manager: manager, roomOptions: roomOptions(),
		upgrader: websocket.Upgrader{
			HandshakeTimeout: 5 * time.Second,
			CheckOrigin:      func(req *http.Request) bool { return req.Header.Get("Origin") == cfg.Origin },
		},
		members:      make(map[string]*member),
		publications: make(map[string]publication),
	}
	go r.monitorSpeech(manager.Context())
	return r
}

func (r *Room) join(m *member, memberID string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	ctx, cancel := context.WithTimeout(m.ctx, 5*time.Second)
	defer cancel()

	// Recheck the session under the same lock used by logout and registration.
	if _, err := r.store.FindSession(ctx, m.session.ID); err != nil {
		return err
	}
	profile, err := r.store.FindUser(ctx, m.session.Subject)
	if err != nil {
		return err
	}
	bootstrapAdmin := r.config.AdminSubjects[profile.Subject]
	m.info = participant{
		ID:             memberID,
		Name:           profile.Name,
		Username:       profile.Username,
		Role:           profile.EffectiveRole(bootstrapAdmin),
		BootstrapAdmin: bootstrapAdmin,
		Connection:     connectionConnecting,
		Muted:          true,
	}
	voice, err := r.newVoicePeerLocked(m)
	if err != nil {
		return err
	}
	m.voice = voice

	if previous := r.members[memberID]; previous != nil {
		r.removeMemberLocked(previous)
		previous.cancel()
	}
	r.members[memberID] = m
	snapshot := r.snapshotLocked()
	m.send(serverMessage{Type: "ready", MemberID: memberID, Room: snapshot, ICEServers: &r.config.BrowserICE})
	r.broadcastLocked(serverMessage{Type: "room", Room: snapshot}, m)
	return nil
}

func (r *Room) leave(m *member) {
	r.mu.Lock()
	if r.members[m.info.ID] == m {
		r.removeMemberLocked(m)
		r.broadcastRoomLocked()
	}
	r.mu.Unlock()
	m.voice.close()
}

func (r *Room) removeMemberLocked(m *member) {
	delete(r.members, m.info.ID)
	delete(r.publications, m.info.AudioTrackID)
	if r.screen != nil && r.screen.owner == m {
		r.stopScreenLocked(r.screen, "")
	}
}

func (r *Room) DisconnectSession(id string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	for _, m := range r.members {
		if m.session.ID == id {
			m.cancel()
		}
	}
}

func (r *Room) snapshotLocked() *roomSnapshot {
	participants := make([]participant, 0, len(r.members))
	for _, m := range r.members {
		participants = append(participants, m.info)
	}
	sort.Slice(participants, func(i, j int) bool { return participants[i].ID < participants[j].ID })

	snapshot := &roomSnapshot{Participants: participants}
	if r.screen != nil && !r.screen.closing {
		info := r.screen.info
		snapshot.Presentation = &info
	}
	return snapshot
}

func (r *Room) broadcastLocked(message serverMessage, skip *member) {
	for _, m := range r.members {
		if m != skip {
			m.send(message)
		}
	}
}

func (r *Room) broadcastRoomLocked() {
	r.broadcastLocked(serverMessage{Type: "room", Room: r.snapshotLocked()}, nil)
}

func (r *Room) broadcastMemberLocked(m *member) {
	info := m.info
	r.broadcastLocked(serverMessage{Type: "participant", Participant: &info}, nil)
}
