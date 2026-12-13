package store

import (
	"context"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type Session struct {
	ID        string `gorm:"primaryKey"`
	Subject   string
	ExpiresAt time.Time
}

type Revocation struct {
	Token string
	Hint  string
}

type sessionRecord struct {
	Session    `gorm:"embedded"`
	Revocation Revocation `gorm:"embedded;embeddedPrefix:revocation_"`
}

func (sessionRecord) TableName() string { return "sessions" }

type LoginAttempt struct {
	ID        string `gorm:"primaryKey"`
	Nonce     string
	Verifier  string
	ExpiresAt time.Time
}

func (s *Store) CreateLoginAttempt(ctx context.Context, attempt LoginAttempt) error {
	db := s.db.WithContext(ctx)
	if err := db.Where("expires_at <= ?", time.Now()).Delete(&LoginAttempt{}).Error; err != nil {
		return err
	}
	return db.Create(&attempt).Error
}

func (s *Store) ConsumeLoginAttempt(ctx context.Context, id string) (LoginAttempt, error) {
	var attempt LoginAttempt
	// DELETE RETURNING makes a login attempt usable by only one callback.
	result := s.db.WithContext(ctx).Clauses(clause.Returning{}).
		Where("id = ? AND expires_at > ?", id, time.Now()).Delete(&attempt)
	if result.Error == nil && result.RowsAffected == 0 {
		return attempt, ErrNotFound
	}
	return attempt, result.Error
}

func (s *Store) CreateSession(ctx context.Context, profile User, session Session, revocation Revocation) error {
	profile.Role = RoleParticipant
	profile.Settings = Settings{Muted: true}
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		// Returning users keep their role and settings.
		if err := tx.Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "subject"}},
			DoUpdates: clause.AssignmentColumns([]string{"name", "username"}),
		}).Create(&profile).Error; err != nil {
			return err
		}
		if err := tx.Where("expires_at <= ?", time.Now()).Delete(&sessionRecord{}).Error; err != nil {
			return err
		}
		return tx.Create(&sessionRecord{Session: session, Revocation: revocation}).Error
	})
}

func (s *Store) FindSession(ctx context.Context, id string) (Session, error) {
	var session Session
	err := s.db.WithContext(ctx).Model(&sessionRecord{}).
		Select("id", "subject", "expires_at").
		Where("id = ? AND expires_at > ?", id, time.Now()).Take(&session).Error
	return session, err
}

func (s *Store) DeleteSession(ctx context.Context, id string) (Revocation, error) {
	var record sessionRecord
	err := s.db.WithContext(ctx).Clauses(clause.Returning{}).Where("id = ?", id).Delete(&record).Error
	return record.Revocation, err
}
