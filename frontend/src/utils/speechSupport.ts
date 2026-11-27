export interface BrowserSpeechCapabilities {
  hasSpeechRecognition: boolean;
  hasSpeechSynthesis: boolean;
  hasMediaRecorder: boolean;
}

export function detectBrowserSpeechCapabilities(): BrowserSpeechCapabilities {
  if (typeof window === "undefined") {
    return {
      hasSpeechRecognition: false,
      hasSpeechSynthesis: false,
      hasMediaRecorder: false,
    };
  }
  const win = window as unknown as Record<string, unknown>;
  return {
    hasSpeechRecognition: Boolean(win.SpeechRecognition || win.webkitSpeechRecognition),
    hasSpeechSynthesis: "speechSynthesis" in window && typeof SpeechSynthesisUtterance !== "undefined",
    hasMediaRecorder: typeof MediaRecorder !== "undefined" && Boolean(navigator?.mediaDevices?.getUserMedia),
  };
}

export function getBrowserVoices(): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return [];
  }
  try {
    return window.speechSynthesis.getVoices();
  } catch {
    return [];
  }
}

export function speakPromptText(
  text: string,
  options: { langCode?: string; rate?: number; pitch?: number; voiceURI?: string }
): { spoken: boolean; reason?: string } {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return {
      spoken: false,
      reason: "Browser speech synthesis is unavailable on this device.",
    };
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = options.rate ?? 1.0;
    utterance.pitch = options.pitch ?? 1.0;
    if (options.langCode) {
      utterance.lang = options.langCode === "te" ? "te-IN" : options.langCode === "hi" ? "hi-IN" : "en-IN";
    }
    if (options.voiceURI) {
      const matched = window.speechSynthesis.getVoices().find((v) => v.voiceURI === options.voiceURI);
      if (matched) {
        utterance.voice = matched;
      }
    }
    window.speechSynthesis.speak(utterance);
    return { spoken: true };
  } catch {
    return {
      spoken: false,
      reason: "Unable to play audio through browser speech synthesis.",
    };
  }
}
