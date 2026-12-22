// Pronunciation with the built-in iOS voices
import { setAudioModeAsync } from 'expo-audio';
import * as Speech from 'expo-speech';
import { ttsFor } from './langs.js';

// Lets the sound play even when the iPhone is in silent mode
export async function initAudio() {
  try {
    await setAudioModeAsync({ playsInSilentMode: true });
  } catch (_) {}
}

export function speak(text, lang = 'en') {
  Speech.stop();
  Speech.speak(text, { language: ttsFor(lang), rate: 0.92 });
}
