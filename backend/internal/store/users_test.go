package store

import "testing"

func TestRoles(t *testing.T) {
	if RoleParticipant.CanPresent() || !RolePresenter.CanPresent() || !RoleAdmin.CanPresent() {
		t.Fatal("unexpected CanPresent result")
	}
	if Role("owner").Valid() {
		t.Fatal("unknown role must be invalid")
	}
	user := User{Role: RoleParticipant}
	if user.EffectiveRole(true) != RoleAdmin || user.EffectiveRole(false) != RoleParticipant {
		t.Fatal("unexpected effective role")
	}
}
