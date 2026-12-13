package room

import (
	"errors"
	"log/slog"
	"time"

	"github.com/UniPro-tech/lt-live/backend/internal/store"
	"github.com/inlivedev/sfu"
	"github.com/pion/webrtc/v4"
)

type screenShare struct {
	info    presentation
	owner   *member
	peer    *peer
	timer   *time.Timer
	closing bool
}

func (r *Room) startScreen(m *member, id string) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	if !m.info.Role.CanPresent() {
		return errors.New("画面共有には発表者の権限が必要です")
	}
	if r.members[m.info.ID] != m || m.ctx.Err() != nil || m.info.Connection != connectionConnected || r.screen != nil {
		return errors.New("現在は画面共有を開始できません")
	}
	if len(id) != 36 {
		return errors.New("画面共有のリクエストが正しくありません")
	}
	publisher, err := r.newPeerLocked(m, id, webrtc.RTPCodecTypeVideo)
	if err != nil {
		slog.Debug("could not create screen peer", "error", err)
		return errors.New("画面共有の接続を作成できませんでした")
	}
	share := &screenShare{
		info:  presentation{ID: id, ParticipantID: m.info.ID},
		owner: m,
		peer:  publisher,
	}
	publisher.client.OnTracksAdded(func(tracks []sfu.ITrack) { r.publishScreen(share, tracks) })
	publisher.client.OnConnectionStateChanged(func(state webrtc.PeerConnectionState) {
		if state == webrtc.PeerConnectionStateFailed || state == webrtc.PeerConnectionStateClosed {
			r.endScreen(share, "画面共有の接続が切れました")
		}
	})
	share.timer = time.AfterFunc(mediaTimeout, func() { r.expireScreen(share) })
	r.screen = share
	m.send(serverMessage{Type: "screen-ready", PeerID: id})
	r.broadcastRoomLocked()
	return nil
}

func (r *Room) publishScreen(share *screenShare, tracks []sfu.ITrack) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.screen != share || share.closing || share.info.TrackID != "" || share.owner.ctx.Err() != nil {
		return
	}
	track := r.publishableTrackLocked(tracks, webrtc.RTPCodecTypeVideo)
	if track == nil {
		return
	}
	share.info.TrackID = track.ID()
	share.timer.Stop()
	track.OnEnded(func() { go r.endScreen(share, "") })
	r.publishLocked(share.owner, share.peer, track, sfu.TrackTypeScreen)
	r.broadcastRoomLocked()
}

func (r *Room) stopOwnScreen(m *member, id string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	share := r.screen
	if share != nil && share.owner == m && share.info.ID == id {
		r.stopScreenLocked(share, "")
	}
}

func (r *Room) stopScreenAsAdmin(m *member, id string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	share := r.screen
	if r.members[m.info.ID] == m && m.info.Role == store.RoleAdmin && share != nil && share.info.ID == id {
		r.stopScreenLocked(share, "管理者が画面共有を終了しました")
	}
}

func (r *Room) expireScreen(share *screenShare) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if share.info.TrackID == "" {
		r.stopScreenLocked(share, "画面共有の接続がタイムアウトしました")
	}
}

func (r *Room) endScreen(share *screenShare, reason string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.stopScreenLocked(share, reason)
}

func (r *Room) stopScreenLocked(share *screenShare, reason string) {
	if r.screen != share || share.closing {
		return
	}
	share.closing = true
	share.timer.Stop()
	delete(r.publications, share.info.TrackID)
	go r.finishScreenStop(share, reason)
}

func (r *Room) finishScreenStop(share *screenShare, reason string) {
	// The closing share still occupies the slot while the old transport shuts down.
	share.peer.close()
	r.mu.Lock()
	defer r.mu.Unlock()
	r.screen = nil
	share.owner.send(serverMessage{Type: "screen-ended", PeerID: share.info.ID, Error: reason})
	r.broadcastRoomLocked()
}
