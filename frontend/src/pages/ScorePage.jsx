import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { currentEntry } from "@/lib/entrySource";
import { API } from "@/App";
import { useTranslation } from "react-i18next";
import { BottomNav } from "@/components/BottomNav";
import { DimensionSlider } from "@/components/DimensionSlider";
import { toast } from "sonner";
import { ChevronDown, ChevronUp, Link, FileText, Zap } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { tx } from "@/i18n/tx";

const DIMENSION_GROUPS = {
  "Offensive Technique": [
    "Jab", "Cross", "Left Hook", "Right Hook", "Uppercut",
    "Combination Flow", "Punch Balance", "Punch Accuracy",
  ],
  "Defensive Technique": [
    "Guard Position", "Head Movement", "Slip", "Roll", "Parry", "Body Movement",
  ],
  "Movement & Ring Craft": ["Footwork", "Ring Generalship"],
};

export const DIMENSION_RUBRICS = {
  Jab: "Extension, snap, and return speed — are you recovering guard after every jab?",
  Cross: "Hip rotation driving power — does your weight transfer fully?",
  "Left Hook": "Elbow parallel to floor, pivot from hips — not just an arm swing",
  "Right Hook": "Short arc, tight rotation — watch for overextension",
  Uppercut: "Knees dipping to load power, fist scooping upward — not a looping swing",
  "Combination Flow": "Transitions between punches — smooth or choppy? Each punch sets up the next",
  "Punch Balance": "Are you off-balance after combinations, or back in stance quickly?",
  "Punch Accuracy": "Are punches landing where you aimed, or are they sailing wide?",
  "Guard Position": "Hands at cheekbone height, elbows in — consistent between punches?",
  "Head Movement": "Moving your head off centreline before and after punching",
  Slip: "Rotating outside the punch line, not just ducking",
  Roll: "Full shoulder-to-shoulder roll under hooks — smooth continuous motion",
  Parry: "Redirecting punches with open hand, not blocking or stopping them",
  "Body Movement": "Angling off after punching — not standing flat in front of opponent",
  Footwork: "Weight centred, not flat-footed — pivoting and stepping without crossing feet",
  "Ring Generalship": "Controlling distance, cutting off the ring, dictating where the fight happens",
};

const STORAGE_KEY = "victory_score_draft";

const AnalysisOverlay = ({ progress, stepIndex }) => {
  const { t } = useTranslation();
  const steps = [
    t("score.analysis.step0"),
    t("score.analysis.step1"),
    t("score.analysis.step2"),
    t("score.analysis.step3"),
    t("score.analysis.step4"),
    t("score.analysis.step5"),
  ];
  return (
    <div className="fixed inset-0 z-50 bg-victory-bg flex flex-col items-center justify-center p-8">
      <div className="w-24 h-24 rounded-full bg-victory-card-highlight flex items-center justify-center mb-8 relative">
        <div className="w-20 h-20 rounded-full border-4 border-victory-accent border-t-transparent animate-spin absolute" />
        <Zap className="w-10 h-10 text-victory-accent" />
      </div>
      <h2 className="text-2xl font-heading font-extrabold text-victory-text mb-2 text-center">
        {t("score.analysis.title")}
      </h2>
      <p className="text-victory-muted text-sm mb-8 text-center h-5 animate-pulse">
        {steps[Math.min(stepIndex, steps.length - 1)]}
      </p>
      <div className="w-full max-w-xs space-y-2">
        <Progress value={progress} className="h-3" />
        <p className="text-victory-muted text-xs text-center">{Math.round(progress)}%</p>
      </div>
      <div className="mt-8 space-y-2 w-full max-w-xs">
        {steps.slice(0, stepIndex + 1).map((step, i) => (
          <div key={i} className="flex items-center gap-2 text-xs">
            <div className="w-4 h-4 rounded-full bg-victory-accent flex items-center justify-center flex-shrink-0">
              <span className="text-victory-bg font-bold text-xs">✓</span>
            </div>
            <span className={i === stepIndex ? "text-victory-text" : "text-victory-muted"}>{step}</span>
          </div>
        ))}
      </div>
    </div>
  );
};

export default function ScorePage() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [analysisStep, setAnalysisStep] = useState(0);
  const analysisIntervalRef = useRef(null);
  const [videoUrl, setVideoUrl] = useState("");
  const [sessionNotes, setSessionNotes] = useState("");
  const [sessionDate, setSessionDate] = useState(new Date().toISOString().split("T")[0]);
  const [scores, setScores] = useState({});
  const [expandedGroups, setExpandedGroups] = useState({
    "Offensive Technique": true,
    "Defensive Technique": true,
    "Movement & Ring Craft": true,
  });

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const draft = JSON.parse(saved);
        setScores(draft.scores || {});
        setVideoUrl(draft.videoUrl || "");
        setSessionNotes(draft.sessionNotes || "");
        if (draft.sessionDate) setSessionDate(draft.sessionDate);
      } catch (e) {}
    }
  }, []);

  const saveDraft = useCallback(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ scores, videoUrl, sessionNotes, sessionDate }));
  }, [scores, videoUrl, sessionNotes, sessionDate]);

  useEffect(() => {
    const timer = setTimeout(saveDraft, 500);
    return () => clearTimeout(timer);
  }, [saveDraft]);

  const handleScoreChange = (dimension, value) => setScores((prev) => ({ ...prev, [dimension]: value }));
  const handleSkip = (dimension) => setScores((prev) => { const n = { ...prev }; delete n[dimension]; return n; });

  const getScoredCount = () => Object.keys(scores).length;
  const getTotalDimensions = () => 16;
  const getProgress = () => (getScoredCount() / getTotalDimensions()) * 100;

  const handleSubmit = async () => {
    const scoredCount = getScoredCount();
    if (scoredCount < 5) {
      toast.error(t("score.scoreAtLeast", { count: scoredCount }));
      return;
    }

    setLoading(true);
    setAnalysisProgress(0);
    setAnalysisStep(0);

    const totalDuration = 3500;
    const interval = 80;
    let elapsed = 0;
    const STEP_COUNT = 6;
    analysisIntervalRef.current = setInterval(() => {
      elapsed += interval;
      const pct = Math.min((elapsed / totalDuration) * 90, 90);
      setAnalysisProgress(pct);
      setAnalysisStep(Math.floor((pct / 90) * (STEP_COUNT - 1)));
    }, interval);

    try {
      const dimensionScores = Object.values(DIMENSION_GROUPS).flat().map((dim) => ({
        dimension_name: dim,
        score: scores[dim] !== undefined ? scores[dim] : null,
      }));

      const response = await axios.post(
        `${API}/sessions`,
        { video_url: videoUrl || null, session_notes: sessionNotes || null, date: sessionDate, dimension_scores: dimensionScores, ...currentEntry() },
        { withCredentials: true }
      );

      clearInterval(analysisIntervalRef.current);
      setAnalysisProgress(100);
      setAnalysisStep(STEP_COUNT - 1);
      await new Promise((r) => setTimeout(r, 500));

      localStorage.removeItem(STORAGE_KEY);
      navigate(`/score/results/${response.data.session_id}`, { state: { session: response.data, isFirstSession: false } });
    } catch (error) {
      clearInterval(analysisIntervalRef.current);
      setLoading(false);
      toast.error(tx("ui.scorePage.failedToSaveSession", "Failed to save session. Please try again."));
    }
  };

  const toggleGroup = (group) => setExpandedGroups((prev) => ({ ...prev, [group]: !prev[group] }));

  return (
    <div className="min-h-screen bg-victory-bg pb-nav" data-testid="score-page">
      {loading && <AnalysisOverlay progress={analysisProgress} stepIndex={analysisStep} />}

      <header className="sticky top-0 z-40 material-header p-4">
        <h1 className="text-xl font-heading font-extrabold text-victory-text mb-1">
          {t("score.title")}
        </h1>
        <p className="text-victory-muted text-sm mb-3">{t("score.subtitle")}</p>
        <div className="flex items-center gap-3">
          <Progress value={getProgress()} className="flex-1 h-2" />
          <span className="text-victory-muted text-sm font-mono">
            {getScoredCount()} {t("score.of")} {getTotalDimensions()}
          </span>
        </div>
      </header>

      <main className="p-4 space-y-6">
        <section className="space-y-4">
          <div>
            <label className="victory-label flex items-center gap-2">
              <Link className="w-4 h-4" />
              {t("score.videoLabel")}
            </label>
            <input
              type="url"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder={t("score.videoPlaceholder")}
              className="victory-input"
              data-testid="video-url-input"
            />
          </div>

          <div>
            <label className="victory-label flex items-center gap-2">
              <FileText className="w-4 h-4" />
              {t("score.notesLabel")}
            </label>
            <textarea
              value={sessionNotes}
              onChange={(e) => setSessionNotes(e.target.value)}
              placeholder={t("score.notesPlaceholder")}
              rows={3}
              className="victory-input resize-none"
              data-testid="session-notes-input"
            />
          </div>

          <div>
            <label className="victory-label">{t("score.dateLabel")}</label>
            <input
              type="date"
              value={sessionDate}
              onChange={(e) => setSessionDate(e.target.value)}
              className="victory-input"
              data-testid="session-date-input"
            />
          </div>
        </section>

        {Object.entries(DIMENSION_GROUPS).map(([groupName, dimensions]) => (
          <Collapsible
            key={groupName}
            open={expandedGroups[groupName]}
            onOpenChange={() => toggleGroup(groupName)}
          >
            <CollapsibleTrigger asChild>
              <button
                className="w-full victory-card p-4 flex items-center justify-between touch-target"
                data-testid={`group-${groupName}`}
              >
                <div className="flex items-center gap-3">
                  <h2 className="font-heading font-bold text-victory-text">
                    {t(`score.groups.${groupName}`, groupName)}
                  </h2>
                  <span className="text-victory-muted text-sm">
                    {dimensions.filter((d) => scores[d] !== undefined).length}/{dimensions.length}
                  </span>
                </div>
                {expandedGroups[groupName]
                  ? <ChevronUp className="w-5 h-5 text-victory-muted" />
                  : <ChevronDown className="w-5 h-5 text-victory-muted" />}
              </button>
            </CollapsibleTrigger>

            <CollapsibleContent className="space-y-4 mt-4">
              {dimensions.map((dimension) => (
                <DimensionSlider
                  key={dimension}
                  dimension={dimension}
                  rubric={DIMENSION_RUBRICS[dimension]}
                  value={scores[dimension]}
                  onChange={(value) => handleScoreChange(dimension, value)}
                  onSkip={() => handleSkip(dimension)}
                />
              ))}
            </CollapsibleContent>
          </Collapsible>
        ))}

        {getScoredCount() < 5 && getScoredCount() > 0 && (
          <p className="text-victory-orange text-sm text-center">
            {t("score.scoreAtLeast", { count: getScoredCount() })}
          </p>
        )}
      </main>

      <div className="fixed bottom-20 left-0 right-0 p-4 bg-victory-bg/95 backdrop-blur-sm border-t border-victory-border">
        <button
          onClick={handleSubmit}
          disabled={loading}
          className="victory-btn-primary"
          data-testid="submit-scorecard-btn"
        >
          {t("score.submitBtn")}
        </button>
      </div>

      <BottomNav />
    </div>
  );
}
