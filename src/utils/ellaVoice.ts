/** Dictation and reading aloud with the browser's own Hebrew speech. Nothing is offered where the device does not have it. */
interface Recognition {
  lang: string; interimResults: boolean; continuous: boolean
  start(): void; stop(): void; abort(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
}
type Maker = new () => Recognition
const maker = () => {
  const w = window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition
}
export const canDictate = () => Boolean(maker())

/** Starts listening; returns a function that stops the microphone at once. */
export function dictate(on: { text: (t: string) => void; end: (error: '' | 'denied' | 'failed') => void }) {
  const recognition = new (maker()!)()
  let failed: '' | 'denied' | 'failed' = ''
  recognition.lang = 'he-IL'
  recognition.interimResults = true
  recognition.continuous = false
  recognition.onresult = (e) => on.text(Array.from(e.results).map((r) => r[0].transcript).join(' ').trim())
  recognition.onerror = (e) => { failed = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : e.error === 'aborted' || e.error === 'no-speech' ? '' : 'failed' }
  recognition.onend = () => on.end(failed)
  recognition.start()
  return () => recognition.abort()
}

const FEMALE = /carmit|hila|female|woman/i
export function hebrewVoice() {
  if (!('speechSynthesis' in window)) return undefined
  const voices = window.speechSynthesis.getVoices().filter((v) => /^(he|iw)\b/i.test(v.lang))
  return voices.find((v) => FEMALE.test(v.name)) ?? voices[0]
}
export function speak(text: string, voice: SpeechSynthesisVoice, onEnd: () => void) {
  const said = new SpeechSynthesisUtterance(text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1'))
  said.voice = voice
  said.lang = voice.lang
  said.rate = 0.95
  said.onend = onEnd
  said.onerror = onEnd
  window.speechSynthesis.cancel()
  window.speechSynthesis.speak(said)
}
export const hush = () => { if ('speechSynthesis' in window) window.speechSynthesis.cancel() }
