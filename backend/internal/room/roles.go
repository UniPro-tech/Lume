package room

import (
	"context"
	"errors"
	"time"

	"github.com/UniPro-tech/lt-live/backend/internal/store"
)

func (r *Room) changeRole(actor *member, targetID string, role store.Role) error {
	r.mu.Lock()
	defer r.mu.Unlock()
	target := r.members[targetID]
	if r.members[actor.info.ID] != actor || actor.info.Role != store.RoleAdmin || target == nil ||
		target.info.BootstrapAdmin || actor.session.Subject == target.session.Subject {
		return errors.New("この参加者の権限は変更できません")
	}
	if !role.Valid() {
		return errors.New("指定された権限は無効です")
	}
	ctx, cancel := context.WithTimeout(actor.ctx, 5*time.Second)
	defer cancel()
	subject := target.session.Subject
	if err := r.store.UpdateRole(ctx, subject, role); err != nil {
		return errors.New("権限を保存できませんでした")
	}
	for _, m := range r.members {
		if m.session.Subject == subject {
			m.info.Role = role
		}
	}
	if !role.CanPresent() && r.screen != nil && r.screen.owner.session.Subject == subject {
		r.stopScreenLocked(r.screen, "発表者の権限が解除されました")
	}
	r.broadcastRoomLocked()
	return nil
}
