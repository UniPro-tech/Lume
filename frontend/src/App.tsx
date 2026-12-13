import { useEffect, useRef, useState } from 'react'
import { initialCall, LiveCall } from './call'
import type { Identity, Participant, Role, Settings } from './types'

const roles: Record<Role, string> = { participant: '参加者', presenter: '発表者', admin: '管理者' }

const callStatus = {
  idle: '未入室', connecting: '接続中', connected: '接続済み', reconnecting: '再接続中',
}

export function App() {
  const [account, setAccount] = useState<Identity | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const [notice, setNotice] = useState(() => new URLSearchParams(location.search).get('login') === 'failed'
    ? 'UniQUE でのログインを完了できませんでした' : '')
  const [view, setView] = useState(initialCall)
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([])
  const [call] = useState(() => new LiveCall(setView, () => {
    setAccount(null)
    setNotice('セッションが終了しました。もう一度ログインしてください')
  }))

  useEffect(() => () => call.leave(), [call])

  useEffect(() => {
    const controller = new AbortController()
    async function loadAccount() {
      try {
        const response = await fetch('/api/me', { signal: controller.signal })
        if (response.ok) setAccount(await response.json())
        else if (response.status !== 401) throw new Error('session lookup failed')
      } catch {
        if (!controller.signal.aborted) setNotice('ログイン状態を取得できませんでした')
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    void loadAccount()
    return () => controller.abort()
  }, [])

  useEffect(() => {
    const media = navigator.mediaDevices
    if (!account || !media) return
    let active = true
    async function refreshDevices() {
      try {
        const inputs = (await media.enumerateDevices()).filter(({ kind, deviceId }) =>
          kind === 'audioinput' && deviceId && deviceId !== 'default')
        if (active) setDevices(inputs)
      } catch {
        if (active) setDevices([])
      }
    }
    void refreshDevices()
    media.addEventListener('devicechange', refreshDevices)
    return () => {
      active = false
      media.removeEventListener('devicechange', refreshDevices)
    }
  }, [account, view.microphoneOn])

  async function saveSettings(settings: Settings) {
    const response = await fetch('/api/settings', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(settings),
    })
    if (!response.ok) throw new Error('settings update failed')
    setAccount((current) => current && { ...current, settings })
  }

  async function chooseMicrophone(audioDeviceId: string) {
    if (!account) return
    setNotice('')
    setSaving(true)
    try {
      if (view.microphoneOn && !await call.setMicrophone(true, audioDeviceId)) return
      await saveSettings({ ...account.settings, audioDeviceId })
    } catch {
      setNotice('マイクの設定を保存できませんでした')
    } finally {
      setSaving(false)
    }
  }

  async function toggleMicrophone() {
    if (!account) return
    const enabled = !view.microphoneOn
    setNotice('')
    setSaving(true)
    try {
      if (await call.setMicrophone(enabled, account.settings.audioDeviceId)) {
        await saveSettings({ ...account.settings, muted: !enabled })
      }
    } catch {
      setNotice('マイクの設定を保存できませんでした')
    } finally {
      setSaving(false)
    }
  }

  async function logout() {
    call.leave()
    setLoggingOut(true)
    setNotice('')
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' })
      if (!response.ok) throw new Error('logout failed')
      setAccount(null)
    } catch {
      setNotice('ログアウトできませんでした。もう一度お試しください')
    } finally {
      setLoggingOut(false)
    }
  }

  const self = view.room.participants.find(({ id }) => id === view.memberId)
  const sharing = view.room.presentation
  const presenter = view.room.participants.find(({ id }) => id === sharing?.participantId)
  const screen = view.localScreen ?? (sharing?.trackId && view.remoteMedia[sharing.trackId])
  const canPresent = self?.role === 'admin' || self?.role === 'presenter'
  const inRoom = view.status !== 'idle'

  return (
    <main>
      <h1>UniProject Live</h1>
      {(notice || view.error) && <p role="alert">{notice || view.error}</p>}
      {!window.isSecureContext && <p role="alert">通話するには HTTPS か localhost で開いてください</p>}
      {loading && <p role="status">ログイン状態を確認中</p>}
      {!loading && !account && <a href="/api/auth/login">UniQUE でログイン</a>}
      {account && (
        <>
          <div className="controls">
            <span>{account.name}</span>
            <button onClick={() => void logout()} disabled={loggingOut}>ログアウト</button>
          </div>

          <section aria-label="通話">
            <div className="controls">
              <span role="status">{callStatus[view.status]}</span>
              {inRoom
                ? <button onClick={() => call.leave()}>退室</button>
                : <button onClick={() => call.join(account.settings)} disabled={loggingOut || !window.isSecureContext}>入室</button>}
              {inRoom && (
                <button onClick={() => void toggleMicrophone()} disabled={saving || view.microphoneBusy || !navigator.mediaDevices?.getUserMedia}>
                  {view.microphoneOn ? 'マイクをオフ' : 'マイクをオン'}
                </button>
              )}
              <label className="controls">
                マイク入力
                <select value={account.settings.audioDeviceId} onChange={(event) => void chooseMicrophone(event.target.value)} disabled={saving || view.microphoneBusy}>
                  <option value="">既定のマイク</option>
                  {account.settings.audioDeviceId && !devices.some(({ deviceId }) => deviceId === account.settings.audioDeviceId) &&
                    <option value={account.settings.audioDeviceId}>保存されたマイク</option>}
                  {devices.map(({ deviceId, label }, index) => (
                    <option key={deviceId} value={deviceId}>{label || `マイク ${index + 1}`}</option>
                  ))}
                </select>
              </label>
            </div>
          </section>

          {inRoom && (
            <>
              <section aria-labelledby="screen-heading">
                <h2 id="screen-heading">画面共有</h2>
                <div className="controls">
                  {view.sharing && <button onClick={() => call.stopScreen()}>共有を終了</button>}
                  {!view.sharing && canPresent && (
                    <button onClick={() => void call.startScreen()} disabled={view.status !== 'connected' || !!sharing || !navigator.mediaDevices?.getDisplayMedia}>
                      画面を共有
                    </button>
                  )}
                  {sharing && presenter && <span>{presenter.name}{sharing.trackId ? ' が共有中' : ' が共有を準備中'}</span>}
                  {!sharing && !view.sharing && !canPresent && <span>共有中の画面はありません</span>}
                  {sharing && self?.role === 'admin' && sharing.participantId !== self.id && (
                    <button onClick={() => call.stopPresentation(sharing.id)}>参加者の共有を終了</button>
                  )}
                </div>
                {screen && <ScreenVideo stream={screen} />}
              </section>

              <section aria-labelledby="participants-heading">
                <h2 id="participants-heading">参加者 ({view.room.participants.length})</h2>
                <ul className="participants">
                  {view.room.participants.map((person) => (
                    <li key={person.id}>
                      <div className="participant">
                        <strong>{person.name}{person.id === self?.id && ' (自分)'}</strong>
                        {person.username && person.username !== person.name && <span>@{person.username}</span>}
                        {self?.role === 'admin' && self.id !== person.id && !person.bootstrapAdmin ? (
                          <select aria-label={`${person.name}の権限`} value={person.role} onChange={(event) => call.changeRole(person.id, event.target.value as Role)}>
                            {Object.entries(roles).map(([role, label]) => <option value={role} key={role}>{label}</option>)}
                          </select>
                        ) : <span>{roles[person.role]}</span>}
                        <span>{participantStatus(person)}</span>
                        {person.quality?.rttMs != null && <span>RTT {person.quality.rttMs} ms</span>}
                        {person.quality?.lossPercent != null && <span>音声受信ロス {person.quality.lossPercent}%</span>}
                        {person.audioTrackId && view.remoteMedia[person.audioTrackId] && (
                          <RemoteAudio stream={view.remoteMedia[person.audioTrackId]} name={person.name} />
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </>
      )}
    </main>
  )
}

function participantStatus(person: Participant) {
  if (person.connection === 'connecting') return '接続中'
  if (person.connection === 'disconnected') return '接続が中断されました'
  if (person.muted) return 'マイク オフ'
  return person.speaking ? '発言中' : 'マイク オン'
}

function RemoteAudio({ stream, name }: { stream: MediaStream; name: string }) {
  const audio = useRef<HTMLAudioElement>(null)
  const [blocked, setBlocked] = useState(false)
  useEffect(() => {
    const element = audio.current!
    element.srcObject = stream
    let active = true
    void element.play().then(() => { if (active) setBlocked(false) }, () => { if (active) setBlocked(true) })
    return () => {
      active = false
      element.srcObject = null
    }
  }, [stream])
  return <>
    <audio ref={audio} autoPlay />
    {blocked && <button onClick={() => void audio.current?.play().then(() => setBlocked(false), () => setBlocked(true))}>
      {name}の音声を再生
    </button>}
  </>
}

function ScreenVideo({ stream }: { stream: MediaStream }) {
  const video = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const element = video.current!
    element.srcObject = stream
    return () => { element.srcObject = null }
  }, [stream])
  return <video ref={video} aria-label="共有画面" autoPlay playsInline muted />
}
