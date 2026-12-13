-- +goose Up
CREATE TABLE users (
    subject text PRIMARY KEY,
    name text NOT NULL,
    username text NOT NULL,
    role text NOT NULL DEFAULT 'participant' CHECK (role IN ('participant', 'presenter', 'admin')),
    muted boolean NOT NULL DEFAULT true,
    audio_device_id text NOT NULL DEFAULT ''
);

CREATE TABLE sessions (
    id text PRIMARY KEY,
    subject text NOT NULL REFERENCES users(subject) ON DELETE CASCADE,
    revocation_token text NOT NULL,
    revocation_hint text NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expires_at_idx ON sessions (expires_at);

CREATE TABLE login_attempts (
    id text PRIMARY KEY,
    nonce text NOT NULL,
    verifier text NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE INDEX login_attempts_expires_at_idx ON login_attempts (expires_at);

-- +goose Down
DROP TABLE login_attempts;
DROP TABLE sessions;
DROP TABLE users;
