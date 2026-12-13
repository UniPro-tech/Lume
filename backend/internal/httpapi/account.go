package httpapi

import (
	"context"
	"net/http"

	"github.com/UniPro-tech/lt-live/backend/internal/store"
	"github.com/gin-gonic/gin"
)

func (h *handlers) me(c *gin.Context, session store.Session) {
	ctx, cancel := context.WithTimeout(c.Request.Context(), queryTimeout)
	defer cancel()
	profile, err := h.store.FindUser(ctx, session.Subject)
	if err != nil {
		c.Status(http.StatusInternalServerError)
		return
	}
	c.JSON(http.StatusOK, gin.H{
		"subject":  profile.Subject,
		"name":     profile.Name,
		"username": profile.Username,
		"role":     profile.EffectiveRole(h.config.AdminSubjects[profile.Subject]),
		"settings": profile.Settings,
	})
}

func (h *handlers) updateSettings(c *gin.Context, session store.Session) {
	var input struct {
		Muted         *bool   `json:"muted"`
		AudioDeviceID *string `json:"audioDeviceId"`
	}
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 4096)
	if err := c.ShouldBindJSON(&input); err != nil || input.Muted == nil ||
		input.AudioDeviceID == nil || len(*input.AudioDeviceID) > 512 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "設定の形式が正しくありません"})
		return
	}

	ctx, cancel := context.WithTimeout(c.Request.Context(), queryTimeout)
	defer cancel()
	settings := store.Settings{Muted: *input.Muted, AudioDeviceID: *input.AudioDeviceID}
	if err := h.store.UpdateSettings(ctx, session.Subject, settings); err != nil {
		c.Status(http.StatusInternalServerError)
		return
	}
	c.Status(http.StatusNoContent)
}
