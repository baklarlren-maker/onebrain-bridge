// 纯 Web Audio API 合成轻量科幻声效（零外置音频文件，一键静音）
export type SfxKind = 'boot' | 'warp' | 'beam' | 'handoff' | 'teleport' | 'click'

let ctx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (AudioCtor) ctx = new AudioCtor()
  }
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {})
  }
  return ctx
}

export function playSfx(kind: SfxKind, enabled: boolean): void {
  if (!enabled) return
  const ac = getCtx()
  if (!ac) return

  const now = ac.currentTime
  const master = ac.createGain()
  master.gain.setValueAtTime(0.08, now)
  master.connect(ac.destination)

  const tone = (
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'sine',
    delay = 0,
    vol = 1
  ): void => {
    const osc = ac.createOscillator()
    const g = ac.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freqStart, now + delay)
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + delay + duration)
    g.gain.setValueAtTime(0.0001, now + delay)
    g.gain.linearRampToValueAtTime(vol, now + delay + 0.015)
    g.gain.exponentialRampToValueAtTime(0.0001, now + delay + duration)
    osc.connect(g)
    g.connect(master)
    osc.start(now + delay)
    osc.stop(now + delay + duration + 0.02)
  }

  switch (kind) {
    case 'click':
      tone(880, 620, 0.045, 'triangle', 0, 0.45)
      break
    case 'warp':
      tone(190, 920, 0.24, 'sine', 0, 0.7)
      tone(380, 1280, 0.2, 'triangle', 0.03, 0.35)
      break
    case 'beam':
      tone(520, 1480, 0.18, 'sine', 0, 0.8)
      tone(1480, 740, 0.14, 'triangle', 0.14, 0.5)
      break
    case 'teleport':
      tone(980, 420, 0.12, 'sine', 0, 0.6)
      tone(420, 1180, 0.16, 'sine', 0.1, 0.6)
      break
    case 'handoff':
      tone(523.25, 523.25, 0.12, 'sine', 0, 0.6)
      tone(659.25, 659.25, 0.14, 'sine', 0.08, 0.65)
      tone(783.99, 1046.5, 0.22, 'triangle', 0.16, 0.7)
      break
    case 'boot':
      tone(330, 440, 0.14, 'sine', 0, 0.55)
      tone(440, 660, 0.16, 'sine', 0.11, 0.6)
      tone(660, 880, 0.28, 'triangle', 0.22, 0.75)
      break
  }
}
