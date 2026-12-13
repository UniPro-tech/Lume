package store

import "context"

type Role string

const (
	RoleParticipant Role = "participant"
	RolePresenter   Role = "presenter"
	RoleAdmin       Role = "admin"
)

func (r Role) Valid() bool {
	switch r {
	case RoleParticipant, RolePresenter, RoleAdmin:
		return true
	default:
		return false
	}
}

func (r Role) CanPresent() bool {
	return r == RolePresenter || r == RoleAdmin
}

type Settings struct {
	Muted         bool   `json:"muted"`
	AudioDeviceID string `json:"audioDeviceId"`
}

type User struct {
	Subject  string `gorm:"primaryKey"`
	Name     string
	Username string
	Role     Role
	Settings Settings `gorm:"embedded"`
}

func (u User) EffectiveRole(bootstrapAdmin bool) Role {
	if bootstrapAdmin {
		return RoleAdmin
	}
	return u.Role
}

func (s *Store) FindUser(ctx context.Context, subject string) (User, error) {
	var profile User
	err := s.db.WithContext(ctx).Where("subject = ?", subject).Take(&profile).Error
	return profile, err
}

func (s *Store) UpdateSettings(ctx context.Context, subject string, settings Settings) error {
	return s.db.WithContext(ctx).Model(&User{}).Where("subject = ?", subject).
		Select("muted", "audio_device_id").Updates(User{Settings: settings}).Error
}

func (s *Store) UpdateRole(ctx context.Context, subject string, role Role) error {
	result := s.db.WithContext(ctx).Model(&User{}).Where("subject = ?", subject).Update("role", role)
	if result.Error == nil && result.RowsAffected == 0 {
		return ErrNotFound
	}
	return result.Error
}
