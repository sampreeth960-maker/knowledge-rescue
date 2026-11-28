# Knowledge Rescue — Physical-Device Voice & Docker Verification Checklist

**Workspace:** `C:\Users\sampr\OneDrive\Desktop\Knowledge-Rescue-Antigravity`
**Status rule:** Automated browser/unit suites mock `SpeechRecognition` and `speechSynthesis`. Physical hardware microphone/speaker verification in live Google Chrome is explicitly marked **NOT TESTED** below and must be executed manually on a target laptop/mobile device with microphone hardware before claiming live-voice certification.

---

## 1. Physical-Device Voice Checklist (Google Chrome)

| # | Scenario | Expected Behavior | Result |
|---|----------|-------------------|--------|
| 1 | Telugu (`te-IN`) speech recognition | Live interim + confirmed Telugu script captures accurately in Capture Studio & Apprentice Assistant; no duplicate final lines | **NOT TESTED** |
| 2 | English (`en-IN`) speech recognition | Clear Indian English capture across both motorcycle & electrical trade vocabulary | **NOT TESTED** |
| 3 | Mixed Telugu–English phrasing (code-switching) | Phrases such as *"Hero Splendor clutch జారుతోంది after 20 minutes"* preserve full utterance in editable transcript | **NOT TESTED** |
| 4 | Hindi (`hi-IN`) speech recognition | Devanagari transcript populates and feeds deterministic extraction cleanly | **NOT TESTED** |
| 5 | Tamil (`ta-IN`) speech recognition | Tamil script transcript populates without duplicate emission | **NOT TESTED** |
| 6 | Kannada (`kn-IN`) speech recognition | Kannada script transcript populates cleanly | **NOT TESTED** |
| 7 | Malayalam (`ml-IN`) speech recognition | Malayalam script transcript populates cleanly | **NOT TESTED** |
| 8 | Microphone permission denied | Clear inline UI alert instructs user how to re-enable mic permission and offers instant typed-text fallback without crash | **NOT TESTED** |
| 9 | Missing device OS TTS voice fallback | Selecting a language with no installed OS `speechSynthesis` voice shows transparent fallback message without throwing unhandled errors | **NOT TESTED** |
| 10 | Mic + TTS interruption handling | Starting microphone while TTS speaks automatically cancels `speechSynthesis` cleanly without audio feedback loop or stuck mic state | **NOT TESTED** |
| 11 | Duplicate transcript suppression | Repeated final Chrome `onresult` bursts do not duplicate lines in interview Q&A or Apprentice query box | **NOT TESTED** |

---

## 2. Docker Container Runtime Verification Status

- **Compose validation (`docker compose config -q`):** Executed against `docker-compose.yml` (see latest Phase 8.1 report for result).
- **Live Docker Engine / Desktop check (`docker info`):** Docker Desktop Linux engine pipe was offline on this Windows workstation during Phase 8.1 verification (`//./pipe/dockerDesktopLinuxEngine` unavailable). Consequently, live multi-container build/boot could not run automatically here and remains **NOT TESTED**.

### Manual Commands When Docker Desktop Is Running

```powershell
# 1. Start Docker Desktop on Windows and verify daemon
docker info --format "{{.ServerVersion}}"

# 2. Build and launch backend + frontend containers
docker compose up --build -d

# 3. Verify health and frontend proxy serving (using KR_FRONTEND_PORT=8081 from .env.example)
curl.exe -s http://localhost:8081/api/health

# 4. Stop safely while preserving persistent SQLite/PDF volumes (do NOT pass -v)
docker compose down
```
