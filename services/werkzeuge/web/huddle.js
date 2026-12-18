// Audio-Huddle im Dokument: WebRTC zwischen den Browsern (Mesh), Signalisierung über /huddle/<doc>.
import { esc } from './core.js'

let ICE = [{ urls: 'stun:stun.cloudflare.com:3478' }] // der Server schickt die aktuellen im welcome
const MAX = 6

export function mountHuddle (ctx) {
  const { cfg, app } = ctx
  if (!window.RTCPeerConnection || !navigator.mediaDevices?.getUserMedia) return
  const btn = app.querySelector('#huddle-btn')
  const bar = app.querySelector('#huddle-bar')
  btn.hidden = false
  let ws = null; let myId = null; let peers = []; let joined = false; let muted = false
  let stream = null; let actx = null
  const pcs = new Map() // peerId -> { pc, audio, meter }
  const speaking = new Set()

  const wsUrl = cfg.base.replace(/^http/, 'ws') + '/huddle/' + encodeURIComponent(cfg.docId) + (cfg.token ? '?t=' + encodeURIComponent(cfg.token) : '')
  const sendMsg = m => ws?.readyState === 1 && ws.send(JSON.stringify(m))
  function open () {
    ws = new WebSocket(wsUrl)
    ws.onmessage = e => onMsg(JSON.parse(e.data))
    ws.onclose = () => { if (joined) leave(true); setTimeout(open, 3000) }
  }

  function render () {
    const inCall = peers.filter(p => p.joined)
    btn.innerHTML = joined ? '● Huddle' : inCall.length ? `Huddle beitreten <span class="hcount">${inCall.length}</span>` : 'Huddle'
    btn.classList.toggle('live', joined)
    btn.classList.toggle('primary', !joined && inCall.length > 0)
    btn.title = joined ? 'Du bist im Huddle' : inCall.length ? `${inCall.map(p => p.name + (p.agent ? ' (KI)' : '')).join(', ')} sprechen gerade` : 'Audio-Huddle in diesem Dokument starten'
    bar.hidden = !joined
    if (!joined) return
    bar.innerHTML = `<span class="hlabel">Huddle</span>
      <span class="hpeople">${inCall.map(p => `<span class="hp${speaking.has(p.id) ? ' talk' : ''}${p.muted ? ' muted' : ''}" style="--c:${esc(p.color || '#64748b')}" title="${esc(p.name)}${p.agent ? ' – KI-Agent' + (p.fuer ? ' für ' + p.fuer : '') + ', hört mit' : ''}${p.muted ? ' (stumm)' : ''}">${esc(initials(p.name))}${p.muted ? '<i>⊘</i>' : ''}</span><span class="hn">${esc(p.id === myId ? 'Du' : p.name)}${p.agent ? ' <span class="hagent">KI</span>' : ''}</span>`).join('')}</span>
      <span class="spacer"></span>
      ${inCall.length >= MAX ? '<span class="muted small">voll</span>' : ''}
      <button class="btn small" id="hmute">${muted ? 'Mikro an' : 'Stumm'}</button>
      <button class="btn small danger" id="hleave">Verlassen</button>`
    bar.querySelector('#hmute').onclick = toggleMute
    bar.querySelector('#hleave').onclick = () => leave()
  }

  async function join () {
    if (joined) return
    if (peers.filter(p => p.joined).length >= MAX) { btn.title = 'Der Huddle ist voll'; return }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }) } catch (e) {
      bar.hidden = false; bar.innerHTML = `<span class="error small">Kein Zugriff aufs Mikrofon: ${esc(e.message)}</span> <button class="btn small" id="hx">OK</button>`
      bar.querySelector('#hx').onclick = () => { bar.hidden = true }
      return
    }
    actx = new (window.AudioContext || window.webkitAudioContext)()
    meter(myId, stream, on => sendMsg({ type: 'speaking', on }))
    joined = true; muted = false
    sendMsg({ type: 'join' })
    // Wer beitritt, ruft alle an, die schon drin sind
    for (const p of peers) if (p.joined && p.id !== myId) call(p.id, true)
    render()
  }

  function leave (silent) {
    for (const id of [...pcs.keys()]) hang(id)
    stream?.getTracks().forEach(t => t.stop()); stream = null
    actx?.close(); actx = null
    joined = false; speaking.clear()
    if (!silent) sendMsg({ type: 'leave' })
    render()
  }

  function toggleMute () {
    muted = !muted
    stream?.getAudioTracks().forEach(t => { t.enabled = !muted })
    sendMsg({ type: 'mute', muted })
    render()
  }

  function peerConn (id) {
    if (pcs.has(id)) return pcs.get(id)
    const pc = new RTCPeerConnection({ iceServers: ICE })
    const audio = new Audio(); audio.autoplay = true
    const entry = { pc, audio, makingOffer: false, polite: myId > id }
    pcs.set(id, entry)
    stream?.getTracks().forEach(t => pc.addTrack(t, stream))
    pc.onicecandidate = e => e.candidate && sendMsg({ type: 'signal', to: id, data: { candidate: e.candidate } })
    pc.ontrack = e => { audio.srcObject = e.streams[0]; audio.play().catch(() => {}); meter(id, e.streams[0]) }
    pc.onnegotiationneeded = async () => {
      try { entry.makingOffer = true; await pc.setLocalDescription(); sendMsg({ type: 'signal', to: id, data: { description: pc.localDescription } }) } finally { entry.makingOffer = false }
    }
    pc.onconnectionstatechange = () => { bar.dataset.conn = pc.connectionState; if (pc.connectionState === 'failed') pc.restartIce() }
    return entry
  }
  function call (id) { peerConn(id) }
  function hang (id) { const e = pcs.get(id); if (!e) return; e.pc.close(); e.audio.srcObject = null; pcs.delete(id); speaking.delete(id) }

  async function onSignal (from, data) {
    if (!joined) return
    const e = peerConn(from)
    const { pc } = e
    if (data.description) {
      const collision = data.description.type === 'offer' && (e.makingOffer || pc.signalingState !== 'stable')
      if (collision && !e.polite) return
      await pc.setRemoteDescription(data.description)
      if (data.description.type === 'offer') { await pc.setLocalDescription(); sendMsg({ type: 'signal', to: from, data: { description: pc.localDescription } }) }
    } else if (data.candidate) {
      try { await pc.addIceCandidate(data.candidate) } catch {}
    }
  }

  function onMsg (m) {
    if (m.type === 'welcome') { myId = m.id; peers = m.peers; if (Array.isArray(m.ice) && m.ice.length) ICE = m.ice; render() }
    else if (m.type === 'roster') { peers = m.peers; render() }
    else if (m.type === 'leave') { hang(m.from); render() }
    else if (m.type === 'signal') { onSignal(m.from, m.data) }
    else if (m.type === 'full') { if (joined) leave(); btn.title = 'Der Huddle ist voll' }
    else if (m.type === 'speaking') { if (m.on) speaking.add(m.from); else speaking.delete(m.from); render() }
  }

  // Sprech-Anzeige: Pegel messen; für den eigenen Strom die anderen benachrichtigen
  function meter (id, s, notify) {
    if (!actx) return
    try {
      const src = actx.createMediaStreamSource(s); const an = actx.createAnalyser(); an.fftSize = 512; src.connect(an)
      const buf = new Uint8Array(an.fftSize); let on = false; let quiet = 0
      const tick = () => {
        if (!actx || (id !== myId && !pcs.has(id))) return
        an.getByteTimeDomainData(buf)
        let sum = 0; for (const v of buf) sum += (v - 128) ** 2
        const level = Math.sqrt(sum / buf.length)
        const now = level > 6 && !(id === myId && muted)
        if (now) quiet = 0; else quiet++
        const next = now || (on && quiet < 12)
        if (next !== on) { on = next; on ? speaking.add(id) : speaking.delete(id); notify?.(on); render() }
        setTimeout(tick, 80)
      }
      tick()
    } catch {}
  }

  btn.onclick = () => joined ? leave() : join()
  window.addEventListener('beforeunload', () => joined && sendMsg({ type: 'leave' }))
  open()
}
const initials = n => String(n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase()
