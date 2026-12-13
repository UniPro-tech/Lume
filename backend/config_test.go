package main

import "testing"

func TestReadICE(t *testing.T) {
	tests := []struct {
		name    string
		value   string
		wantErr bool
	}{
		{"empty", "", false},
		{"stun", `[{"urls":["stun:stun.example.org:3478"]}]`, false},
		{"turn", `[{"urls":["turn:turn.example.org:3478"],"username":"u","credential":"p"}]`, false},
		{"turn without credential", `[{"urls":["turn:turn.example.org:3478"]}]`, true},
		{"null", `null`, true},
		{"missing urls", `[{}]`, true},
		{"invalid url", `[{"urls":["http://example.org"]}]`, true},
		{"invalid json", `[`, true},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			t.Setenv("TEST_ICE", tt.value)
			_, err := readICE("TEST_ICE")
			if (err != nil) != tt.wantErr {
				t.Fatalf("error = %v, wantErr = %v", err, tt.wantErr)
			}
		})
	}
}
