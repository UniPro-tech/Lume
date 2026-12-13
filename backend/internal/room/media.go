package room

import (
	"context"
	"errors"
	"log/slog"
	"time"

	"github.com/inlivedev/sfu"
	"github.com/pion/webrtc/v4"
)

const (
	roomID        = "main"
	mediaTimeout  = 25 * time.Second
	screenBitrate = 12_000_000
)

type publication struct {
	track sfu.ITrack
	owner *member
}

func newSFUManager(ctx context.Context, servers []ICEServer) *sfu.Manager {
	options := sfu.DefaultOptions()
	options.IceServers = make([]webrtc.ICEServer, 0, len(servers))
	for _, server := range servers {
		options.IceServers = append(options.IceServers, webrtc.ICEServer{
			URLs: server.URLs, Username: server.Username, Credential: server.Credential,
		})
	}
	options.SettingEngine.SetNetworkTypes([]webrtc.NetworkType{webrtc.NetworkTypeUDP4, webrtc.NetworkTypeUDP6})
	options.SettingEngine.SetIncludeLoopbackCandidate(true)
	return sfu.NewManager(ctx, roomName, options)
}

func roomOptions() sfu.RoomOptions {
	options := sfu.DefaultRoomOptions()
	options.Bitrates.Video = screenBitrate
	options.Bitrates.VideoHigh = screenBitrate
	options.Bitrates.VideoHighPixels = 2560 * 1440
	return options
}

// sfuRoomLocked reopens the media room after the SFU's idle timeout.
func (r *Room) sfuRoomLocked() (*sfu.Room, error) {
	conference, err := r.manager.GetRoom(roomID)
	if errors.Is(err, sfu.ErrRoomNotFound) {
		return r.manager.NewRoom(roomID, roomName, sfu.RoomTypeLocal, r.roomOptions)
	}
	return conference, err
}

func (r *Room) publishableTrackLocked(tracks []sfu.ITrack, kind webrtc.RTPCodecType) sfu.ITrack {
	for _, track := range tracks {
		if track.Kind() != kind || track.IsSimulcast() || track.ID() == "" || track.Context().Err() != nil {
			continue
		}
		if _, exists := r.publications[track.ID()]; !exists {
			return track
		}
	}
	return nil
}

func (r *Room) publishLocked(owner *member, sender *peer, track sfu.ITrack, source sfu.TrackType) {
	sender.client.SetTracksSourceType(map[string]sfu.TrackType{track.ID(): source})
	pub := publication{track: track, owner: owner}
	r.publications[track.ID()] = pub
	for _, m := range r.members {
		r.subscribeLocked(m, pub)
	}
}

func (r *Room) subscribeLocked(m *member, pub publication) {
	if pub.owner == m || pub.track.Context().Err() != nil || m.voice.connectionState() != webrtc.PeerConnectionStateConnected {
		return
	}
	request := sfu.SubscribeTrackRequest{ClientID: pub.track.ClientID(), TrackID: pub.track.ID()}
	if err := m.voice.client.SubscribeTracks([]sfu.SubscribeTrackRequest{request}); err != nil {
		slog.Debug("could not subscribe to track", "error", err)
	}
}
