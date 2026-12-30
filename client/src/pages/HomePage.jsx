import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AvatarSvg from "../components/AvatarSvg.jsx";
import ContextCardPreview from "../components/ContextCardPreview.jsx";
import GrowthPathBanner from "../components/GrowthPathBanner.jsx";
import HelplineModal from "../components/HelplineModal.jsx";
import { INTENTS, SAFE_TOPICS } from "../constants/domain.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useInbox } from "../context/InboxContext.jsx";
import { usePreferences } from "../context/PreferencesContext.jsx";
import { apiRequest } from "../services/api.js";
import {
  GROWTH_EVENT,
  readGrowthState,
  updateGrowthStep,
} from "../utils/growthTracker.js";
import "../styles/home.css";
import "../styles/peerPicker.css";

const MOODS = [
  { val: 1, emoji: "😌", label: "Calm", note: "Glad things feel lighter — reflect or share a gentle win." },
  { val: 2, emoji: "🙂", label: "Okay", note: "A steady moment is a great time for a light conversation." },
  { val: 3, emoji: "😕", label: "Stressed", note: "Let's untangle it slowly — one thought at a time." },
  { val: 4, emoji: "😣", label: "Heavy", note: "Take your time — you don't have to explain everything." },
  { val: 5, emoji: "😫", label: "Overwhelmed", note: "No pressure to write neatly. Even a few words are enough." },
];

const TOPIC_META = {
  exam_placement: { icon: "📚", line: "Backlogs, interviews, grades", sample: "Exam aur placement ki tension chal rahi hai, bas thoda vent karna hai." },
  hostel_loneliness: { icon: "🌙", line: "Missing home or quiet room", sample: "Aaj hostel mein bahut akela lag raha hai, kisi se lightly baat karni hai." },
  family_expectations: { icon: "🏠", line: "Pressure from home", sample: "Ghar ki expectations ka pressure lag raha hai, bas koi bina judge kiye sune." },
  friendship_conflict: { icon: "💬", line: "Misunderstandings & drama", sample: "Dost ke saath awkward scene ho gaya, dimag kharab hai." },
  work_burnout: { icon: "🪫", line: "Tired of constant hustle", sample: "Padhai aur kaam se bilkul drained feel ho raha hai." },
  procrastination: { icon: "🌀", line: "Stuck overthinking", sample: "Raat se overthinking ruk nahi rahi, mind calm nahi ho raha." },
  self_confidence: { icon: "🌱", line: "Doubting yourself", sample: "Aaj thoda low confidence lag raha hai, sab aage nikal rahe lagta hai." },
  general_vent: { icon: "☕", line: "Anything on your mind", sample: "Kuch khaas topic nahi, bas 10 minute kisi se lightly baat karni hai." },
};

const STARTER_PROMPTS = [
  { label: "Overthinking loop", topic: "procrastination", text: "Raat se overthinking ruk nahi rahi, mind calm nahi ho raha." },
  { label: "Exam pressure", topic: "exam_placement", text: "Exam aur placement ki tension chal rahi hai, bas thoda vent karna hai." },
  { label: "Feeling lonely", topic: "hostel_loneliness", text: "Aaj hostel mein bahut akela lag raha hai, kisi se lightly baat karni hai." },
  { label: "Just want to vent", topic: "general_vent", text: "Kuch khaas topic nahi, bas 10 minute bina judge hue baat karni hai." },
];

const INTENT_HINTS = {
  vent: "Share freely — listeners hold space without lecturing.",
  relate: "Connect with someone who gets where you're coming from.",
  advice: "Write what feels stuck — gentle perspectives welcome.",
};

const DAILY_REMINDERS = [
  "Unclench your jaw, drop your shoulders, and take one slow breath.",
  "You don't have to solve the whole week tonight — just this hour.",
  "A rough day doesn't mean a rough path. Go gently today.",
  "Drink some water and rest your eyes away from the screen for 30 seconds.",
  "Putting even two honest lines into words lightens half the weight.",
];

const HERO_MESSAGES = [
  "Small honest check-ins matter more than pretending everything is fine.",
  "You don't have to fix the whole week right now — being heard is a calm first step.",
  "Nothing you write here stays forever. Talk freely, breathe a little easier.",
  "Progress isn't loud. Showing up for yourself today is already enough.",
  "Even two honest lines off your chest can make today feel noticeably lighter.",
  "You're allowed to pause, slow down, and ask for quiet company — no perfect words needed.",
  "A rough hour is just passing weather, not your whole sky.",
];

function formatDisplayAlias(raw) {
  const clean = String(raw || "friend").trim();
  if (!clean) return "Friend";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function formatLanguage(raw) {
  const clean = String(raw || "hinglish").trim();
  if (!clean) return "Hinglish";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function getTopicLabel(topicId) {
  return SAFE_TOPICS.find((t) => t.id === topicId)?.label || "General Support";
}

function getTodayLabel() {
  return new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
  });
}

function getHeroContent(rawAlias) {
  const name = formatDisplayAlias(rawAlias);
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) {
    return {
      greeting: "Good morning",
      name,
      subtitle: "You don't need the whole day figured out — start gently, one quiet moment at a time.",
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      greeting: "Good afternoon",
      name,
      subtitle: "Take a brief pause from the noise. Whatever feels heavy today, you don't have to carry it alone.",
    };
  }
  if (hour >= 17 && hour < 22) {
    return {
      greeting: "Good evening",
      name,
      subtitle: "Slow down and let the day settle. Share what's still lingering, or just breathe here for a while.",
    };
  }
  return {
    greeting: "Still awake",
    name,
    subtitle: "Everything feels louder at night. Put those thoughts into words here — quietly and without judgement.",
  };
}

function detectPii(rawText) {
  const text = String(rawText || "").replace(/[\u200B-\u200D\uFEFF]/g, "");
  if (!text.trim()) return null;
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/i.test(text)) return "email address";
  if (/@[a-z0-9._]{2,}/i.test(text)) return "@handle";
  if (/(https?:\/\/|www\.|t\.me\/|wa\.me\/|\b[a-z0-9-]+\.(com|in|org|net|io|me|co|edu)\b)/i.test(text)) {
    return "link";
  }
  const compactDigits = text.replace(/[\s\-().+]/g, "");
  if (/\d{8,}/.test(compactDigits)) return "phone number";
  return null;
}

export default function HomePage() {
  const { user } = useAuth();
  const { prefs } = usePreferences();
  const { refreshChats } = useInbox();
  const navigate = useNavigate();

  const composerRef = useRef(null);
  const moodSectionRef = useRef(null);
  const textareaRef = useRef(null);
  const ctaRef = useRef(null);
  const pickerRef = useRef(null);
  const knownPeerIdsRef = useRef(new Set());
  const restoredForRef = useRef("");

  const alias = user?.anonymousAlias || "guest";
  const userKey = user?.id || user?._id || alias;
  const pickerStorageKey = `sahaj_matched_peers_${userKey}`;

  const [growthState, setGrowthState] = useState(() => readGrowthState(alias));

  const [noteIdx, setNoteIdx] = useState(() => new Date().getDate() % HERO_MESSAGES.length);
  const [selectedTopic, setSelectedTopic] = useState("");
  const [selectedIntent, setSelectedIntent] = useState(prefs.defaultIntent || "vent");
  const [text, setText] = useState("");
  const [stressBefore, setStressBefore] = useState(3);
  const [busy, setBusy] = useState(false);
  const [selectingId, setSelectingId] = useState(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  // Stage: "form" -> "pick_peer" -> "consent"
  const [stage, setStage] = useState("form");
  const [activeIntakeId, setActiveIntakeId] = useState(null);
  const [pickerTopic, setPickerTopic] = useState(null);
  const [availablePeers, setAvailablePeers] = useState([]);
  const [onlineHumanCount, setOnlineHumanCount] = useState(0);
  const [newPeerIds, setNewPeerIds] = useState([]);
  const [peakOpen, setPeakOpen] = useState(true);
  const [openSessionBanner, setOpenSessionBanner] = useState(null);

  const [pendingSession, setPendingSession] = useState(null);
  const [amberData, setAmberData] = useState(null);
  const [redData, setRedData] = useState(null);

  useEffect(() => {
    setGrowthState(readGrowthState(alias));
  }, [alias]);

  useEffect(() => {
    const sync = () => setGrowthState(readGrowthState(alias));
    window.addEventListener(GROWTH_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(GROWTH_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [alias]);

  useEffect(() => {
    if (prefs.defaultIntent) setSelectedIntent(prefs.defaultIntent);
  }, [prefs.defaultIntent]);

  const setGrowthStep = useCallback(
    (id, val = true) => {
      if (!user?.anonymousAlias) return;
      const updated = updateGrowthStep(alias, id, val);
      setGrowthState(updated);
    },
    [alias, user?.anonymousAlias]
  );

  const clearSavedPicker = useCallback(() => {
    try {
      sessionStorage.removeItem(pickerStorageKey);
    } catch {
      // ignore storage errors
    }
  }, [pickerStorageKey]);

  const savePickerState = useCallback(
    (intakeId, topic) => {
      try {
        sessionStorage.setItem(
          pickerStorageKey,
          JSON.stringify({
            stage: "pick_peer",
            intakeId,
            topic: topic || null,
            savedAt: Date.now(),
          })
        );
      } catch {
        // ignore storage errors
      }
    },
    [pickerStorageKey]
  );

  useEffect(() => {
    let alive = true;
    apiRequest("/sessions/current")
      .then(({ session }) => {
        if (!alive) return;
        setOpenSessionBanner(session || null);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const fetchAvailablePeers = useCallback(
    async (intakeId, topic, isInitial = false, resetIfExpired = false) => {
      try {
        const params = new URLSearchParams();
        if (intakeId) params.set("intakeId", intakeId);
        if (topic) params.set("topic", topic);
        const qs = params.toString() ? `?${params.toString()}` : "";
        const data = await apiRequest(`/sessions/available-peers${qs}`);

        if (resetIfExpired && !data.intake) {
          clearSavedPicker();
          setActiveIntakeId(null);
          setPickerTopic(null);
          setAvailablePeers([]);
          setStage("form");
          return;
        }

        const resolvedTopic = topic || data.topic || data.intake?.topic || null;
        if (resolvedTopic) {
          setPickerTopic(resolvedTopic);
          savePickerState(intakeId, resolvedTopic);
        }

        const incoming = Array.isArray(data.peers) ? data.peers : [];

        if (isInitial) {
          knownPeerIdsRef.current = new Set(incoming.map((p) => p.id));
          setNewPeerIds([]);
        } else {
          const added = incoming
            .filter((p) => !p.isAi && !knownPeerIdsRef.current.has(p.id))
            .map((p) => p.id);
          for (const p of incoming) knownPeerIdsRef.current.add(p.id);
          if (added.length > 0) {
            setNewPeerIds((prev) => [...new Set([...prev, ...added])]);
          }
        }

        setAvailablePeers(incoming);
        setOnlineHumanCount(Number(data.onlineHumanCount) || 0);
        setPeakOpen(data.peakHours?.isOpen !== false);
      } catch {
        // Keep last known list on transient network blip
      }
    },
    [clearSavedPicker, savePickerState]
  );

  // Restore saved matched peers + AI list + topic when returning to /home from chat
  useEffect(() => {
    if (!user || restoredForRef.current === pickerStorageKey) return;
    restoredForRef.current = pickerStorageKey;
    try {
      const raw = sessionStorage.getItem(pickerStorageKey);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      const isFresh =
        parsed?.savedAt && Date.now() - Number(parsed.savedAt) < 24 * 60 * 60 * 1000;
      if (parsed?.stage === "pick_peer" && parsed?.intakeId && isFresh) {
        const savedTopic = parsed.topic || null;
        setActiveIntakeId(parsed.intakeId);
        setPickerTopic(savedTopic);
        setStage("pick_peer");
        void fetchAvailablePeers(parsed.intakeId, savedTopic, true, true);
      } else {
        clearSavedPicker();
      }
    } catch {
      clearSavedPicker();
    }
  }, [user, pickerStorageKey, fetchAvailablePeers, clearSavedPicker]);

  // Auto-refresh selectable topic-filtered list every 5s while on "pick_peer"
  useEffect(() => {
    if (stage !== "pick_peer" || !activeIntakeId) return;
    const interval = setInterval(() => {
      void fetchAvailablePeers(activeIntakeId, pickerTopic, false, false);
    }, 5000);
    const onFocus = () =>
      void fetchAvailablePeers(activeIntakeId, pickerTopic, false, false);
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", onFocus);
    };
  }, [stage, activeIntakeId, pickerTopic, fetchAvailablePeers]);

  function handleTopicClick(topicId) {
    const meta = TOPIC_META[topicId];
    setSelectedTopic(topicId);
    if (meta?.sample) {
      setText(meta.sample);
      setGrowthStep("share", true);
    }
    composerRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function handleStarterClick(starter) {
    setSelectedTopic(starter.topic);
    setText(starter.text);
    setGrowthStep("share", true);
  }

  function jumpToMood() {
    moodSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function jumpToWrite() {
    textareaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => textareaRef.current?.focus({ preventScroll: true }), 260);
  }

  function jumpToChat() {
    ctaRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  async function openPeerSelection(intakeId, explicitTopic = null) {
    const nextTopic = explicitTopic || selectedTopic || null;
    setActiveIntakeId(intakeId);
    setPickerTopic(nextTopic);
    setStage("pick_peer");
    savePickerState(intakeId, nextTopic);
    setInfo("");
    setError("");
    await fetchAvailablePeers(intakeId, nextTopic, true, false);
    setTimeout(() => {
      pickerRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const res = await apiRequest("/intake/analyze", {
        method: "POST",
        body: { text: text.trim(), stressBefore },
      });
      if (res.safetyTier === "red") {
        setRedData(res);
        return;
      }
      if (res.safetyTier === "amber") {
        setAmberData(res);
        return;
      }
      const detectedTopic = selectedTopic || res.topic || res.draftContextCard?.topic || null;
      await openPeerSelection(res.intakeId, detectedTopic);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleAmberChoice(isInDistress) {
    if (!amberData) return;
    setBusy(true);
    try {
      const res = await apiRequest("/intake/confirm-amber", {
        method: "POST",
        body: { intakeId: amberData.intakeId, isInDistress },
      });
      setAmberData(null);
      if (res.safetyTier === "red") {
        setRedData(res);
        return;
      }
      const detectedTopic = selectedTopic || res.topic || res.draftContextCard?.topic || null;
      await openPeerSelection(res.intakeId, detectedTopic);
    } catch (err) {
      setAmberData(null);
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSelectPeer(peer) {
    if (!activeIntakeId || selectingId) return;
    setError("");
    setSelectingId(peer.id);

    try {
      savePickerState(activeIntakeId, pickerTopic);

      if (
        peer.existingSessionId &&
        (peer.isAi || peer.existingSessionStatus === "active")
      ) {
        navigate(`/chats?open=${peer.existingSessionId}`);
        return;
      }

      const res = await apiRequest("/sessions/select-peer", {
        method: "POST",
        body: {
          intakeId: activeIntakeId,
          targetType: peer.isAi ? "ai" : "peer",
          targetUserId: peer.isAi ? "ai_companion" : peer.id,
        },
      });

      void refreshChats();
      setGrowthStep("chat", true);

      if ((peer.isAi || res.session?.status === "active") && res.session?.id) {
        navigate(`/chats?open=${res.session.id}`);
        return;
      }

      if (res.session) {
        setPendingSession(res.session);
        setStage("consent");
      }
    } catch (err) {
      setError(err.message);
      void fetchAvailablePeers(activeIntakeId, pickerTopic, false, false);
    } finally {
      setSelectingId(null);
    }
  }

  async function handleBackFromConsent() {
    if (!pendingSession) {
      setStage("pick_peer");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/sessions/${pendingSession.id}/cancel`, { method: "POST" });
    } catch {
      // Ignore if already cancelled
    } finally {
      setPendingSession(null);
      setBusy(false);
      setStage("pick_peer");
      void fetchAvailablePeers(activeIntakeId, pickerTopic, false, false);
      void refreshChats();
    }
  }

  function handleBackToForm() {
    clearSavedPicker();
    setError("");
    setInfo("");
    setPendingSession(null);
    setActiveIntakeId(null);
    setPickerTopic(null);
    setAvailablePeers([]);
    setNewPeerIds([]);
    setStage("form");
  }

  async function handleContextDecision(payload) {
    if (!pendingSession) return;
    setBusy(true);
    setError("");
    try {
      const res = await apiRequest(`/sessions/${pendingSession.id}/context-card`, {
        method: "POST",
        body: payload,
      });
      if (res.escalated) {
        setPendingSession(null);
        clearSavedPicker();
        setStage("form");
        setRedData(res);
        return;
      }
      if (res.session?.id) {
        setGrowthStep("chat", true);
        void refreshChats();
        navigate(`/chats?open=${res.session.id}`);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const piiIssue = useMemo(() => detectPii(text), [text]);
  const activeMood = MOODS.find((m) => m.val === stressBefore) || MOODS[2];
  const activeTopicMeta = selectedTopic ? TOPIC_META[selectedTopic] : null;
  const pickerTopicMeta = pickerTopic ? TOPIC_META[pickerTopic] : null;
  const pickerTopicLabel = pickerTopic ? getTopicLabel(pickerTopic) : "Your Check-in";
  const dailyReminder = DAILY_REMINDERS[new Date().getDate() % DAILY_REMINDERS.length];
  const hero = getHeroContent(user?.anonymousAlias);
  const heroMessage = HERO_MESSAGES[noteIdx % HERO_MESSAGES.length];
  const isLateNight = hero.greeting === "Still awake";

  return (
    <div className="home-page">
      <section className="hp-hero" aria-label="Welcome banner">
        <div className="hp-hero-top">
          <div className="hp-hero-id">
            <Link to="/profile" className="hp-avatar-ring" title="Open your profile">
              <AvatarSvg avatarId={prefs.avatarId} size={58} />
              <span className="hp-avatar-dot" aria-hidden="true" />
            </Link>
            <div className="hp-hero-copy">
              <span className="hp-hero-eyebrow">{getTodayLabel()}</span>
              <h1>
                {hero.greeting},{" "}
                <span className="hp-hero-name">{hero.name}</span>
                {isLateNight ? "?" : ""}
              </h1>
              <p>{hero.subtitle}</p>
            </div>
          </div>
        </div>

        <div className="hp-hero-note">
          <span className="hp-note-icon" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z" />
            </svg>
          </span>
          <span className="hp-note-text">{heroMessage}</span>
          <button
            type="button"
            className="hp-note-refresh"
            onClick={() => setNoteIdx((prev) => (prev + 1) % HERO_MESSAGES.length)}
            title="Show another note"
            aria-label="Show another encouraging message"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21 12a9 9 0 1 1-2.64-6.36" />
              <path d="M21 3v6h-6" />
            </svg>
          </button>
        </div>
      </section>

      {error && <div className="alert alert-error">{error}</div>}
      {info && <div className="alert alert-success">{info}</div>}

      {stage === "consent" && pendingSession ? (
        <div className="pk-wrap">
          <div className="pk-top-bar">
            <button
              type="button"
              className="pk-back-btn"
              onClick={handleBackFromConsent}
              disabled={busy}
            >
              ← Back
            </button>
          </div>
          <ContextCardPreview
            session={pendingSession}
            busy={busy}
            onDecide={handleContextDecision}
          />
        </div>
      ) : stage === "pick_peer" ? (
        <section className="hp-card pk-wrap" ref={pickerRef}>
          <div className="pk-top-bar">
            <button type="button" className="pk-back-btn" onClick={handleBackToForm}>
              ← Back
            </button>
            <span className="pk-live-pill">
              <span className="pk-live-dot" aria-hidden="true" />
              <span>
                {onlineHumanCount > 0
                  ? `${onlineHumanCount} matching listener${onlineHumanCount === 1 ? "" : "s"} + AI`
                  : "AI ready · Live"}
              </span>
            </span>
          </div>

          <div className="pk-topic-banner">
            <span className="pk-topic-icon" aria-hidden="true">
              {pickerTopicMeta?.icon || "💬"}
            </span>
            <div className="pk-topic-copy">
              <span className="pk-topic-eyebrow">Support for</span>
              <h2>{pickerTopicLabel}</h2>
              <p>
                {onlineHumanCount > 0
                  ? "Sirf is topic ke liye ready listeners aur Sahaj Companion (AI)"
                  : "Abhi is topic ke liye AI Companion turant ready hai"}
              </p>
            </div>
          </div>

          {!peakOpen && (
            <div className="pk-empty-note">
              Abhi peer matching hours closed hain, lekin Sahaj Companion (AI) turant available hai.
            </div>
          )}

          <div className="pk-list" role="list">
            {availablePeers.map((peer) => {
              const isNew = newPeerIds.includes(peer.id);
              const isStarted = Boolean(peer.existingSessionId);
              const isPicking = selectingId === peer.id;
              const extraTopics = !peer.isAi
                ? (peer.canSupportTopics || []).filter((tid) => tid !== pickerTopic).slice(0, 1)
                : [];

              return (
                <button
                  key={peer.id}
                  type="button"
                  role="listitem"
                  className={`pk-row ${peer.isAi ? "is-ai" : ""} ${
                    isStarted ? "is-started" : isNew ? "is-new" : ""
                  }`}
                  disabled={Boolean(selectingId) || (!peer.isAi && !peakOpen && !isStarted)}
                  onClick={() => handleSelectPeer(peer)}
                >
                  <div className="pk-row-left">
                    <div className="pk-avatar-wrap">
                      <AvatarSvg avatarId={peer.avatarId} size={46} />
                      <span className="pk-status-dot" aria-hidden="true" />
                    </div>

                    <div className="pk-row-info">
                      <div className="pk-name-row">
                        <strong>{formatDisplayAlias(peer.alias)}</strong>
                        <span className={`pk-role-pill ${peer.isAi ? "ai" : ""}`}>
                          {peer.isAi ? "AI" : "Peer"}
                        </span>
                        {!peer.isAi && peer.ratingAvg != null && (
                          <span className="pk-rating">★ {peer.ratingAvg}</span>
                        )}
                        {isStarted ? (
                          <span className="pk-state-pill chat">In Chats</span>
                        ) : isNew ? (
                          <span className="pk-state-pill new">New</span>
                        ) : !peer.isAi && peer.matchTier <= 1 ? (
                          <span className="pk-state-pill match">{peer.matchLabel}</span>
                        ) : null}
                      </div>

                      <div className="pk-meta-line">
                        {peer.isAi ? (
                          <span className="pk-meta-text">
                            Instant reply · 24×7 · Saved in Chats
                          </span>
                        ) : (
                          <>
                            {pickerTopic && (
                              <span className="pk-topic-chip">{pickerTopicLabel}</span>
                            )}
                            <span className="pk-meta-chip">
                              {formatLanguage(peer.preferredLanguage)}
                            </span>
                            {extraTopics.map((tid) => (
                              <span key={tid} className="pk-meta-chip">
                                {getTopicLabel(tid)}
                              </span>
                            ))}
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <span className={`pk-action-btn ${isStarted ? "continue" : ""}`}>
                    {isPicking
                      ? "Opening..."
                      : isStarted
                        ? "Continue →"
                        : "Start Chat →"}
                  </span>
                </button>
              );
            })}
          </div>

          {onlineHumanCount === 0 && (
            <div className="pk-empty-note">
              Abhi <strong>{pickerTopicLabel}</strong> ke liye koi peer listener online nahi hai. Jaise hi is topic wala koi listener online aayega, woh yahan apne aap aa jaayega.
            </div>
          )}
        </section>
      ) : (
        <>
          <GrowthPathBanner
            done={growthState.done}
            streak={growthState.streak}
            onToggleBreath={(checked) => setGrowthStep("breath", checked)}
            onJumpMood={jumpToMood}
            onJumpWrite={jumpToWrite}
            onJumpChat={jumpToChat}
          />

          <section className="hp-card hp-topics-card">
            <div className="hp-section-head">
              <h2>What&apos;s on your mind right now?</h2>
              {selectedTopic && (
                <button
                  type="button"
                  className="hp-mini-btn"
                  onClick={() => setSelectedTopic("")}
                >
                  Clear
                </button>
              )}
            </div>
            <div className="hp-topics-wrap">
              {SAFE_TOPICS.map((topic) => {
                const meta = TOPIC_META[topic.id] || { icon: "💬", line: "Talk openly" };
                return (
                  <button
                    key={topic.id}
                    type="button"
                    className={`hp-topic-pill ${selectedTopic === topic.id ? "selected" : ""}`}
                    onClick={() => handleTopicClick(topic.id)}
                  >
                    <span className="hp-topic-emoji" aria-hidden="true">{meta.icon}</span>
                    <span>{topic.label}</span>
                  </button>
                );
              })}
            </div>
            {activeTopicMeta?.line && (
              <p className="hp-topic-caption">{activeTopicMeta.line} — starter line added below.</p>
            )}
          </section>

          <div className="hp-main-grid">
            <form className="hp-card hp-composer" onSubmit={handleSubmit} ref={composerRef}>
              <div className="hp-composer-head">
                <span className="hp-tag">Talk 1-on-1 Anonymously</span>
                <h2>Start a gentle conversation</h2>
                <p>Check-in ke baad sirf is topic ke matching listeners aur AI Companion dikhenge.</p>
              </div>

              <div className="hp-field" ref={moodSectionRef}>
                <span className="hp-label">How are you feeling?</span>
                <div className="hp-mood-grid">
                  {MOODS.map((m) => (
                    <button
                      key={m.val}
                      type="button"
                      className={`hp-mood-card m${m.val} ${stressBefore === m.val ? "selected" : ""}`}
                      onClick={() => {
                        setStressBefore(m.val);
                        setGrowthStep("mood", true);
                      }}
                    >
                      <span className="hp-mood-emoji" aria-hidden="true">{m.emoji}</span>
                      <span className="hp-mood-label">{m.label}</span>
                    </button>
                  ))}
                </div>
                <p className="hp-mood-note">{activeMood.note}</p>
              </div>

              <div className="hp-field">
                <span className="hp-label">What feels right today?</span>
                <div className="hp-intent-group" role="group" aria-label="Conversation intent">
                  {INTENTS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`hp-intent-btn ${selectedIntent === item.id ? "selected" : ""}`}
                      onClick={() => setSelectedIntent(item.id)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <span className="hp-intent-hint">{INTENT_HINTS[selectedIntent] || INTENT_HINTS.vent}</span>
              </div>

              <div className="hp-field">
                <span className="hp-label">
                  Apni feelings shabdon mein likho{" "}
                  <span className="hp-label-hint">(raw text save nahi hota)</span>
                </span>
                <div className="hp-starter-row">
                  {STARTER_PROMPTS.map((starter) => (
                    <button
                      key={starter.label}
                      type="button"
                      className="hp-starter-chip"
                      onClick={() => handleStarterClick(starter)}
                    >
                      + {starter.label}
                    </button>
                  ))}
                </div>
                <textarea
                  ref={textareaRef}
                  className="hp-textarea"
                  maxLength={300}
                  required
                  placeholder="Write casually in Hinglish, Hindi, or English..."
                  value={text}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setText(nextVal);
                    if (nextVal.trim().length >= 8) {
                      setGrowthStep("share", true);
                    }
                  }}
                />
                <div className="hp-privacy-row">
                  <span className={`hp-safety-pill ${piiIssue ? "warn" : "safe"}`}>
                    {piiIssue
                      ? `Detected ${piiIssue} — please remove personal details`
                      : "Private · numbers & @handles auto-blocked"}
                  </span>
                  <span className="hp-char-count">{text.length}/300</span>
                </div>
              </div>

              <div className="hp-cta-wrap" ref={ctaRef}>
                <button type="submit" className="hp-cta-btn" disabled={busy || !text.trim()}>
                  <span>{busy ? "Finding matching listeners..." : "See Matching Listeners & AI"}</span>
                  {!busy && <span aria-hidden="true">→</span>}
                </button>
                <div className="hp-cta-meta">
                  <span>Topic-matched peers</span>
                  <span>·</span>
                  <span>Instant AI option</span>
                  <span>·</span>
                  <span>Saved in Chats</span>
                </div>
              </div>
            </form>

            <aside className="hp-sidebar">
              <section className="hp-card hp-reminder">
                <span className="hp-tag hp-reminder-tag">Gentle Reminder</span>
                <p className="hp-reminder-text">{dailyReminder}</p>
                <div className="hp-reminder-footer">
                  <span className="hp-helpline-label">Need urgent support? · 24×7 Free</span>
                  <a href="tel:14416" className="hp-helpline-btn">
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" />
                    </svg>
                    <span>Tele-MANAS · 14416</span>
                  </a>
                </div>
              </section>

              <section className="hp-card hp-trust-card">
                <span className="hp-tag">Privacy Promise</span>
                <h3>Safe, quiet, and temporary</h3>
                <ul className="hp-trust-list">
                  <li>Real name, email, or phone kabhi peers ko nahi dikhta</li>
                  <li>Numbers, links, aur @handles auto-block hote hain</li>
                  <li>Sirf aap aur aapka peer apni saved chat history dekh sakte hain</li>
                </ul>
              </section>
            </aside>
          </div>
        </>
      )}

      <HelplineModal
        tier={amberData ? "amber" : redData ? "red" : null}
        message={amberData?.prompt || redData?.message}
        resources={redData?.resources}
        amberOptions={amberData?.options}
        busy={busy}
        onAmberChoice={handleAmberChoice}
        onClose={() => setRedData(null)}
      />
    </div>
  );
}
