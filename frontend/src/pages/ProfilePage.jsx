import { GOALS, goalLabel, normaliseGoal, recordInput, recordNumber } from "@/lib/goals";
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { API, useAuth } from "@/App";
import { BottomNav } from "@/components/BottomNav";
import { ProgressiveImage } from "@/components/ProgressiveImage";
import { Progress } from "@/components/ui/progress";
import { LanguageSelector } from "@/components/LanguageSelector";
import { StreakFlame } from "@/components/StreakFlame";
import { toast } from "sonner";
import { ArrowLeft, LogOut, User, Target, Bell, Trophy, Swords, ExternalLink, Camera, X, Clapperboard, CalendarDays, TrendingUp, Zap, BellOff, Lock, Shield, Download, Trash2, Ban, Users, GraduationCap, CreditCard, QrCode } from "lucide-react";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { FightFilm } from "@/components/FightFilm";
import { PinnedBrand } from "@/components/PinnedBrand";
import { daysUntil, ticketPage } from "@/lib/fightTickets";
import { TrophyShelf } from "@/components/progress/TrophyShelf";
import { HoursLadder } from "@/components/progress/HoursLadder";
import { ThenVsNow } from "@/components/progress/ThenVsNow";
import { ClipsTab, ScheduleTab } from "@/pages/PublicProfilePage";
import { useTranslation } from "react-i18next";
import { withMinDuration } from "@/utils/async";
import { isNativeShell } from "@/lib/nativeShell";
import { InstallSteps } from "@/components/PushOptIn";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { WEIGHT_CLASS_DATA } from "@/utils/weightClasses";
import { tx } from "@/i18n/tx";
import { WalletCard } from "@/components/WalletCard";

const RECORD_FIELDS = ["amateur_wins", "amateur_losses", "amateur_draws", "pro_wins", "pro_losses", "pro_draws"];

export default function ProfilePage() {
  const navigate = useNavigate();
  const { user, setUser, logout, refreshUser } = useAuth();
  const { t } = useTranslation();
  const [loading, setLoading] = useState(false);
  const [pictureErrored, setPictureErrored] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [stats, setStats] = useState({
    total_sessions: 0,
    best_score: 0,
    most_improved_dimension: null,
    current_streak: 0,
    longest_streak: 0,
    week_activity: [],
  });
  const [weeklyReminder, setWeeklyReminder] = useState(null);
  const [teasers, setTeasers] = useState(null);
  useEffect(() => {
    axios.get(`${API}/users/me/notification-prefs`)
      .then((r) => { setTeasers(r.data.teasers); setWeeklyReminder(r.data.weekly_reminder); })
      .catch(() => { setTeasers(true); setWeeklyReminder(true); });
  }, []);

  const savePref = async (key, on, setter) => {
    setter(on);
    try {
      await axios.put(`${API}/users/me/notification-prefs`, {
        [key]: on,
        tz_offset_minutes: new Date().getTimezoneOffset(),
      });
    } catch {
      setter(!on);
      toast.error(tx("ui.profilePage.couldnTSaveTry", "Couldn't save — try again"));
    }
  };
  const { mode: pushMode, supported: pushSupported, permission: pushPermission, subscribed: pushSubscribed, loading: pushLoading, subscribe: pushSubscribe, unsubscribe: pushUnsubscribe } = usePushNotifications();

  const EXPERIENCE_LEVELS = [
    "Total beginner",
    "Training under 6 months",
    "6–18 months",
    "1–3 years",
    "3–5 years",
    "5–10 years",
    "10+ years",
    "Professional boxer",
  ];

  const LEGACY_LEVEL_MAP = { "3+ years": "3–5 years" };

  const [formData, setFormData] = useState({
    name: user?.name || "",
    experience_level: LEGACY_LEVEL_MAP[user?.experience_level] ?? user?.experience_level ?? "Training under 6 months",
    primary_goal: normaliseGoal(user?.primary_goal),
  });

  const [extendedForm, setExtendedForm] = useState({
    display_name: user?.display_name || "",
    bio: user?.bio || "",
    school_name: user?.school_name || "",
    city: user?.city || "",
    weight_class: user?.weight_class || "",
    weight_unit: user?.weight_unit || "kg",
    stance: user?.stance || "",
    amateur_wins: user?.amateur_wins ?? 0,
    amateur_losses: user?.amateur_losses ?? 0,
    amateur_draws: user?.amateur_draws ?? 0,
    pro_wins: user?.pro_wins ?? 0,
    pro_losses: user?.pro_losses ?? 0,
    pro_draws: user?.pro_draws ?? 0,
    titles: user?.titles ?? [],
    avatar_url: user?.avatar_url || "",
  });
  const [savingExtended, setSavingExtended] = useState(false);
  const [tab, setTab] = useState("settings"); // "settings" | "clips" | "schedule"
  const [beltCatalogue, setBeltCatalogue] = useState([]);
  const [titleInput, setTitleInput] = useState("");
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const avatarInputRef = useRef(null);

  const goalOptions = GOALS;

  useEffect(() => {
    fetchStats();
    axios.get(`${API}/belts/catalogue`).then(r => setBeltCatalogue(r.data)).catch(() => {});
  }, []);


  const fetchStats = async () => {
    try {
      const response = await axios.get(`${API}/users/stats`, { withCredentials: true });
      setStats(response.data);
    } catch {
      toast.error(tx("ui.profilePage.couldnTLoadYour", "Couldn't load your stats"));
    }
  };

  const handleSave = async () => {
    setLoading(true);
    try {
      const response = await axios.put(`${API}/users/me`, formData, { withCredentials: true });
      setUser(response.data);
      toast.success(t("profile.saved"));
    } catch (error) {
      toast.error(t("profile.saveFailed"));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveExtended = async () => {
    setSavingExtended(true);
    try {
      const record = Object.fromEntries(RECORD_FIELDS.map((f) => [f, recordNumber(extendedForm[f])]));
      await axios.put(`${API}/users/profile`, { ...extendedForm, ...record });
      await refreshUser();   // keep header/feeds in sync with the saved changes
      toast.success(t("profile.saved"));
    } catch {
      toast.error(t("profile.saveFailed"));
    } finally {
      setSavingExtended(false);
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    if (file.size > 10 * 1024 * 1024) return toast.error(tx("ui.profilePage.imageMustBeUnder", "Image must be under 10 MB"));
    setUploadingAvatar(true);
    try {
      const sigRes = await axios.get(`${API}/cloudinary/signature?resource_type=image`);
      const { signature, timestamp, cloud_name, api_key, folder } = sigRes.data;
      if (!cloud_name || !api_key) throw new Error("Upload service not configured");
      const fd = new FormData();
      fd.append("file", file);
      fd.append("api_key", api_key);
      fd.append("timestamp", timestamp);
      fd.append("signature", signature);
      fd.append("folder", folder);
      const up = await axios.post(
        `https://api.cloudinary.com/v1_1/${cloud_name}/image/upload`,
        fd,
        { headers: { "Content-Type": "multipart/form-data" } }
      );
      setExtendedForm((prev) => ({ ...prev, avatar_url: up.data.secure_url }));
      toast.success(tx("ui.profilePage.photoUpdatedTapSave", "Photo updated — tap Save to keep it"));
    } catch (err) {
      toast.error(`Photo upload failed: ${err?.response?.data?.error?.message || err.message}`);
    } finally {
      setUploadingAvatar(false);
      if (avatarInputRef.current) avatarInputRef.current.value = "";
    }
  };

  const addTitle = () => {
    const val = titleInput.trim();
    if (!val || extendedForm.titles.includes(val)) return;
    setExtendedForm((prev) => ({ ...prev, titles: [...prev.titles, val] }));
    setTitleInput("");
  };

  const removeTitle = (i) =>
    setExtendedForm((prev) => ({ ...prev, titles: prev.titles.filter((_, idx) => idx !== i) }));

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await withMinDuration(logout());
      navigate("/login", { replace: true });
    } catch {
      toast.error(tx("ui.profilePage.couldnTLogOut", "Couldn't log out — try again"));
      setLoggingOut(false);
    }
  };

  const handleExportData = async () => {
    setExportingData(true);
    try {
      const res = await withMinDuration(axios.get(`${API}/users/me/export`, { withCredentials: true }), 700);
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "victory-ai-my-data.json";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error(t("profile.exportDataFailed"));
    } finally {
      setExportingData(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!window.confirm(t("profile.deleteAccountConfirm"))) return;
    setDeletingAccount(true);
    try {
      await withMinDuration(axios.delete(`${API}/users/me`, { withCredentials: true }), 900);
      await logout();
      navigate("/login", { replace: true });
    } catch {
      toast.error(t("profile.deleteAccountFailed"));
      setDeletingAccount(false);
    }
  };

  const levelIndex = EXPERIENCE_LEVELS.indexOf(formData.experience_level);
  const showProRecord = levelIndex >= 4 || extendedForm.pro_wins > 0 || extendedForm.pro_losses > 0;
  const showTitles = levelIndex >= 3 || extendedForm.titles.length > 0 || extendedForm.amateur_wins > 0;
  const avatarSrc = extendedForm.avatar_url || user?.picture || null;

  // Profile completeness — real, user-controllable fields only. No field counts
  // toward this unless the fighter has actually filled it in themselves.
  const completenessChecklist = [
    !!avatarSrc,
    !!extendedForm.display_name?.trim(),
    !!extendedForm.bio?.trim(),
    !!extendedForm.weight_class,
    !!extendedForm.stance,
  ];
  const completenessDone = completenessChecklist.filter(Boolean).length;
  const completenessTotal = completenessChecklist.length;
  const completenessPct = Math.round((completenessDone / completenessTotal) * 100);

  return (
    <div className="min-h-screen bg-victory-bg pb-nav" data-testid="profile-page">
      <header className="p-4 flex items-center gap-4">
        <button
          onClick={() => navigate("/home")}
          className="w-10 h-10 rounded-full bg-victory-card border border-victory-border flex items-center justify-center text-victory-text touch-target"
          data-testid="back-btn"
          aria-label={tx("ui.profilePage.goBack", "Go back")}
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-xl font-heading font-extrabold text-victory-text">
          {t("profile.title")}
        </h1>
      </header>

      {/* ── Tab bar ─────────────────────────────────────────────────────── */}
      <div className="sticky top-0 material-header z-10">
        <div className="flex px-4 overflow-x-auto scrollbar-hide">
          {[
            { key: "settings", get label() { return tx("ui.profilePage.profileSettings", "Profile Settings"); }, icon: User },
            { key: "clips",    get label() { return tx("ui.profilePage.clips", "Clips"); },            icon: Clapperboard },
            { key: "schedule", get label() { return tx("ui.profilePage.schedule", "Schedule"); },         icon: CalendarDays },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex-shrink-0 flex items-center gap-1.5 pb-3 pt-3 pr-6 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                tab === key
                  ? "border-victory-lime text-victory-lime"
                  : "border-transparent text-victory-muted hover:text-victory-text"
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Settings tab (existing form content) ─────────────────────────── */}
      {tab === "settings" && (
      <main className="px-4 space-y-6">
        {/* My Profile Section */}
        <section className="victory-card p-4">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-12 h-12 rounded-full bg-victory-lime flex items-center justify-center">
              {user?.picture && !pictureErrored ? (
                <img
                  src={user.picture}
                  alt={user.name}
                  className="w-12 h-12 rounded-full object-cover"
                  onError={() => setPictureErrored(true)}
                />
              ) : (
                <User className="w-6 h-6 text-victory-bg" />
              )}
            </div>
            <div>
              <h2 className="font-heading font-bold text-victory-text">{t("profile.myProfile")}</h2>
              <p className="text-victory-muted text-sm">{user?.email}</p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="victory-label">{t("profile.nameLabel")}</label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="victory-input"
                data-testid="name-input"
              />
            </div>

            <div>
              <label className="victory-label">{t("profile.experienceLabel")}</label>
              <Select
                value={formData.experience_level}
                onValueChange={(value) => setFormData({ ...formData, experience_level: value })}
              >
                <SelectTrigger className="victory-input" data-testid="experience-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-victory-card border-victory-border">
                  {EXPERIENCE_LEVELS.map((level) => (
                    <SelectItem key={level} value={level} className="text-victory-text hover:bg-victory-card-highlight">
                      {t(`profile.experienceLevels.${level}`, level)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <label className="victory-label">{t("profile.goalLabel")}</label>
              <Select
                value={formData.primary_goal}
                onValueChange={(value) => setFormData({ ...formData, primary_goal: value })}
              >
                <SelectTrigger className="victory-input" data-testid="goal-select">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-victory-card border-victory-border">
                  {goalOptions.map((goal) => (
                    <SelectItem key={goal} value={goal} className="text-victory-text hover:bg-victory-card-highlight">
                      {goalLabel(goal)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <button
              onClick={handleSave}
              disabled={loading}
              className="victory-btn-primary"
              data-testid="save-profile-btn"
            >
              {loading ? t("profile.saving") : t("profile.save")}
            </button>
          </div>
        </section>

        {/* Stats Summary */}
        <section className="victory-card p-4">
          <h2 className="font-heading font-bold text-victory-text mb-4 flex items-center gap-2">
            <Target className="w-5 h-5 text-victory-lime" />
            {t("profile.statsTitle")}
          </h2>
          {stats.current_streak > 0 && (
            <div className="mb-3 space-y-3">
              <StreakFlame stats={stats} showButton />
              {/* Distance to the next real streak-belt threshold — goal gradient effect */}
              {(() => {
                const nextMilestone = [7, 30].find((m) => m > stats.current_streak);
                if (!nextMilestone) return null;
                const prevMilestone = nextMilestone === 7 ? 0 : 7;
                const pct = Math.round(((stats.current_streak - prevMilestone) / (nextMilestone - prevMilestone)) * 100);
                const daysLeft = nextMilestone - stats.current_streak;
                return (
                  <div>
                    <div className="flex items-center justify-between mb-1.5 text-xs">
                      <span className="text-victory-muted">{t("profile.nextMilestone", { days: nextMilestone })}</span>
                      <span className={daysLeft === 1 ? "text-victory-orange font-bold" : "text-victory-muted"}>
                        {daysLeft === 1 ? t("profile.oneDayLeft") : t("profile.daysLeft", { count: daysLeft })}
                      </span>
                    </div>
                    <Progress value={pct} className="h-1.5" />
                  </div>
                );
              })()}
            </div>
          )}
          <div className="grid grid-cols-3 gap-3">
            <div className="stat-pill">
              <p className="font-mono text-2xl font-semibold text-victory-lime">{stats.total_sessions}</p>
              <p className="text-victory-muted text-xs mt-1">{t("profile.totalSessions")}</p>
            </div>
            <div className="stat-pill">
              <p className="font-mono text-2xl font-semibold text-victory-lime">
                {stats.best_score ? stats.best_score.toFixed(1) : "—"}
              </p>
              <p className="text-victory-muted text-xs mt-1">{t("profile.bestScore")}</p>
            </div>
            <div className="stat-pill">
              <p className="font-mono text-sm font-semibold text-victory-lime truncate text-center">
                {stats.most_improved_dimension || "—"}
              </p>
              <p className="text-victory-muted text-xs mt-1">{t("profile.mostImproved")}</p>
            </div>
          </div>
        </section>

        {/* Fighter Profile — real world + virtual record */}
        <section className="victory-card p-4 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-heading font-bold text-victory-text flex items-center gap-2">
              <Trophy className="w-5 h-5 text-victory-lime" />
              {t("profile.fighterProfile")}
            </h2>
            <button
              onClick={() => navigate(`/profile/${user?.user_id}`)}
              className="text-xs text-victory-muted flex items-center gap-1 touch-target hover:text-victory-lime"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              {t("profile.viewPublic")}
            </button>
          </div>

          {/* Profile completeness — goal gradient: only real filled-in fields count */}
          {completenessDone < completenessTotal && (
            <div>
              <div className="flex items-center justify-between mb-1.5 text-xs">
                <span className="text-victory-muted">
                  {t("profile.completeness", { done: completenessDone, total: completenessTotal })}
                </span>
                <span className={completenessDone === completenessTotal - 1 ? "text-victory-lime font-bold" : "text-victory-muted"}>
                  {completenessDone === completenessTotal - 1 ? t("profile.almostDone") : `${completenessPct}%`}
                </span>
              </div>
              <Progress value={completenessPct} className="h-1.5" />
            </div>
          )}

          {/* Photo + display name row */}
          <div className="flex items-center gap-4">
            <div className="relative flex-shrink-0">
              <div className="w-20 h-20 rounded-full overflow-hidden bg-victory-lime/10 border-2 border-victory-border flex items-center justify-center">
                {avatarSrc ? (
                  <ProgressiveImage src={avatarSrc} alt={tx("ui.profilePage.profile", "Profile")} className="w-full h-full" />
                ) : (
                  <User className="w-8 h-8 text-victory-lime" />
                )}
              </div>
              <button
                onClick={() => avatarInputRef.current?.click()}
                disabled={uploadingAvatar}
                aria-label={tx("ui.profilePage.changePhoto", "Change photo")}
                className="absolute bottom-0 right-0 touch-target rounded-full bg-victory-lime flex items-center justify-center shadow-lg border-2 border-victory-bg"
              >
                {uploadingAvatar
                  ? <div className="w-3 h-3 border-2 border-victory-bg border-t-transparent rounded-full animate-spin" />
                  : <Camera className="w-3.5 h-3.5 text-victory-bg" />}
              </button>
              <input ref={avatarInputRef} type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
            </div>
            <div className="flex-1 min-w-0">
              <label className="victory-label">{t("profile.displayName")}</label>
              <input
                value={extendedForm.display_name}
                onChange={(e) => setExtendedForm({ ...extendedForm, display_name: e.target.value })}
                className="victory-input"
                placeholder={user?.name || ""}
                maxLength={30}
              />
            </div>
          </div>

          <div>
            <label className="victory-label">{t("profile.bio")}</label>
            <textarea
              value={extendedForm.bio}
              onChange={(e) => setExtendedForm({ ...extendedForm, bio: e.target.value })}
              className="victory-input resize-none"
              rows={2}
              placeholder={t("profile.bioPlaceholder")}
              maxLength={160}
            />
          </div>

          <div>
            <label className="victory-label">{t("schools.yourSchool")}</label>
            <input
              value={extendedForm.school_name}
              onChange={(e) => setExtendedForm({ ...extendedForm, school_name: e.target.value })}
              className="victory-input"
              placeholder={t("schools.namePlaceholder")}
              maxLength={100}
            />
            {/* Never shown on your public profile or to other users individually — only
                counted into the aggregate school leaderboard. Real privacy boundary, not
                just copy: see /schools/leaderboard in server.py. */}
            <p className="text-victory-muted text-xs mt-1">{t("schools.privacyHint")}</p>
          </div>

          <div>
            <label className="victory-label">{t("gyms.cityLabel")}</label>
            <input
              value={extendedForm.city}
              onChange={(e) => setExtendedForm({ ...extendedForm, city: e.target.value })}
              className="victory-input"
              placeholder={t("gyms.cityPlaceholder")}
              maxLength={100}
            />
            {/* Kept deliberately coarse (city, not address/GPS) and never shown to other
                users — only used to surface gyms in the same city. See the AskUserQuestion
                decision on this. */}
            <p className="text-victory-muted text-xs mt-1">{t("gyms.cityHint")}</p>
          </div>

          {/* Weight unit preference toggle */}
          <div>
            <label className="victory-label">{tx("ui.profilePage.weightUnitPreference", "Weight unit preference")}</label>
            <div className="flex gap-2 mt-1">
              {["kg", "lbs"].map((unit) => (
                <button
                  key={unit}
                  type="button"
                  onClick={() => setExtendedForm({ ...extendedForm, weight_unit: unit })}
                  className={`touch-target px-5 flex items-center justify-center rounded-xl text-sm font-bold border transition-colors ${
                    extendedForm.weight_unit === unit
                      ? "bg-victory-lime text-victory-bg border-victory-lime"
                      : "border-victory-border text-victory-muted hover:border-victory-lime/40 hover:text-victory-text"
                  }`}
                >
                  {unit.toUpperCase()}
                </button>
              ))}
              <span className="self-center text-victory-muted text-xs ml-1">
                {tx("ui.profilePage.usedEverywhereWeightsAre", "Used everywhere weights are shown")}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="victory-label">{t("profile.weightClass")}</label>
              <select
                value={extendedForm.weight_class}
                onChange={(e) => setExtendedForm({ ...extendedForm, weight_class: e.target.value })}
                className="victory-input"
              >
                <option value="">—</option>
                {WEIGHT_CLASS_DATA.map(({ name, kg_str, lbs_str }) => {
                  const primary   = extendedForm.weight_unit === "lbs" ? lbs_str : kg_str;
                  const secondary = extendedForm.weight_unit === "lbs" ? kg_str  : lbs_str;
                  const label = primary && secondary
                    ? `${name} — ${primary} (${secondary})`
                    : primary
                    ? `${name} — ${primary}`
                    : name;
                  return <option key={name} value={name}>{label}</option>;
                })}
              </select>
            </div>
            <div>
              <label className="victory-label">{t("profile.stance")}</label>
              <select
                value={extendedForm.stance}
                onChange={(e) => setExtendedForm({ ...extendedForm, stance: e.target.value })}
                className="victory-input"
              >
                <option value="">—</option>
                <option value="orthodox">{t("profile.orthodox")}</option>
                <option value="southpaw">{t("profile.southpaw")}</option>
                <option value="switch">{t("onboarding.boxing_stance.switch")}</option>
              </select>
            </div>
          </div>

          {/* Amateur record */}
          <div>
            <p className="victory-label mb-2">{t("profile.amateurRecord")}</p>
            <div className="grid grid-cols-3 gap-2">
              {["amateur_wins", "amateur_losses", "amateur_draws"].map((field) => (
                <div key={field} className="text-center">
                  <input
                    type="text" inputMode="numeric" pattern="[0-9]*" aria-label={t(`profile.${field}`)}
                    value={extendedForm[field]}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => setExtendedForm({ ...extendedForm, [field]: recordInput(e.target.value) })}
                    className="victory-input text-center font-mono text-lg"
                  />
                  <p className="text-victory-muted text-xs mt-1">{t(`profile.${field}`)}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Pro record — unlocks at 3–5 years+ */}
          {showProRecord && (
            <div>
              <p className="victory-label mb-2">{tx("ui.profilePage.proRecord", "Pro Record")}</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { field: "pro_wins",   get label() { return tx("ui.profilePage.wins", "Wins"); } },
                  { field: "pro_losses", get label() { return tx("ui.profilePage.losses", "Losses"); } },
                  { field: "pro_draws",  get label() { return tx("ui.profilePage.draws", "Draws"); } },
                ].map(({ field, label }) => (
                  <div key={field} className="text-center">
                    <input
                      type="text" inputMode="numeric" pattern="[0-9]*" aria-label={`Pro ${label}`}
                      value={extendedForm[field]}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setExtendedForm({ ...extendedForm, [field]: recordInput(e.target.value) })}
                      className="victory-input text-center font-mono text-lg"
                    />
                    <p className="text-victory-muted text-xs mt-1">{label}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Titles & Achievements — unlocks at 1–3 years+ or if they already have titles */}
          {showTitles && (
            <div>
              <p className="victory-label mb-1">{tx("ui.profilePage.titlesAchievements", "Titles & Achievements")}</p>
              <p className="text-xs text-victory-muted mb-2">{tx("ui.profilePage.eGWbcYouth", "e.g. WBC Youth, WBO #3, 3× National Amateur Champion")}</p>
              {extendedForm.titles.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-3">
                  {extendedForm.titles.map((title, i) => (
                    <span key={i} className="flex items-center gap-1.5 bg-victory-lime/15 border border-victory-lime/30 text-victory-lime text-xs font-medium px-3 py-1 rounded-full">
                      {title}
                      <button onClick={() => removeTitle(i)} className="p-2 -m-1 hover:text-red-400 transition-colors rounded-full" aria-label={tx("ui.profilePage.removeTitle", "Remove title")}>
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <input
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addTitle()}
                  className="victory-input flex-1 text-sm"
                  placeholder={tx("ui.profilePage.addATitleOr", "Add a title or achievement...")}
                  maxLength={60}
                />
                <button
                  onClick={addTitle}
                  disabled={!titleInput.trim()}
                  className="touch-target px-4 flex items-center justify-center rounded-xl border border-victory-lime text-victory-lime text-sm font-semibold disabled:opacity-40 whitespace-nowrap"
                >
                  {tx("ui.profilePage.add", "Add")}
                </button>
              </div>
            </div>
          )}

          {/* Virtual competition record */}
          <div>
            <p className="victory-label mb-2">{t("profile.virtualRecord")}</p>
            <div className="grid grid-cols-2 gap-3">
              <div className="victory-card p-3 text-center">
                <p className="font-mono font-bold text-xl text-victory-lime">{user?.competition_wins || 0}</p>
                <p className="text-victory-muted text-xs">{t("profile.competition_wins")}</p>
              </div>
              <div className="victory-card p-3 text-center">
                <p className="font-mono font-bold text-xl text-victory-muted">{user?.competition_losses || 0}</p>
                <p className="text-victory-muted text-xs">{t("profile.competition_losses")}</p>
              </div>
            </div>
          </div>

          <button onClick={handleSaveExtended} disabled={savingExtended} className="victory-btn-primary w-full">
            {savingExtended ? t("common.saving") : t("common.save")}
          </button>
        </section>

        {user?.user_id && <PinnedBrand brand={user.brand} isOwn ticketPage={(daysUntil(user.next_fight?.date) ?? -1) >= 0 ? ticketPage(user.user_id) : null} />}
        {user?.user_id && <FightFilm userId={user.user_id} isOwn />}
        {user?.user_id && <ThenVsNow />}
        {user?.user_id && (
          <button className="victory-btn-ghost flex items-center justify-center gap-2" onClick={() => navigate("/fight-story")} data-testid="fight-story-link">
            {tx("ui.profilePage.yourFightStoryEverything", "Your Fight Story: everything you've built, yours to keep")}
          </button>
        )}
        {user?.user_id && (
          <div className="grid grid-cols-2 gap-2">
            <button className="victory-btn-ghost text-sm min-h-[48px]" onClick={() => navigate("/pro/dashboard")} data-testid="pro-dashboard-link">{tx("ui.profilePage.proBoxerFighterCard", "Pro boxer? Fighter Card")}</button>
            <button className="victory-btn-ghost text-sm min-h-[48px]" onClick={() => navigate("/orders")}>{tx("ui.profilePage.yourOrders", "Your orders")}</button>
          </div>
        )}
        {user?.user_id && <TrophyShelf userId={user.user_id} isMe />}
        <WalletCard />
        {user?.user_id && <HoursLadder />}

        {/* Belts & Titles */}
        {beltCatalogue.length > 0 && (
          <section className="victory-card p-4">
            <div className="flex items-center gap-2 mb-4">
              <Trophy className="w-5 h-5 text-victory-lime" />
              <h2 className="font-heading font-bold text-victory-text">{tx("ui.profilePage.beltsTitles", "Belts & Titles")}</h2>
              <span className="ml-auto text-victory-muted text-xs">
                {beltCatalogue.filter(b => b.earned).length}/{beltCatalogue.length} {tx("ui.profilePage.earned", "earned")}
              </span>
            </div>
            {/* Earned belts */}
            {beltCatalogue.some(b => b.earned) && (
              <div className="mb-4">
                <p className="text-victory-muted text-xs font-semibold uppercase tracking-wider mb-2">{tx("ui.profilePage.earned2", "Earned")}</p>
                <div className="flex flex-wrap gap-2">
                  {beltCatalogue.filter(b => b.earned).map(belt => (
                    <div key={belt.belt_id} title={belt.desc} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                      belt.tier === "legend"  ? "bg-yellow-500/15 border-yellow-400/40 text-yellow-300" :
                      belt.tier === "diamond" ? "bg-blue-400/15  border-blue-400/40  text-blue-300"   :
                      belt.tier === "gold"    ? "bg-amber-500/15 border-amber-400/40 text-amber-300"  :
                      belt.tier === "silver"  ? "bg-slate-400/15 border-slate-400/40 text-slate-200"  :
                                               "bg-orange-700/15 border-orange-600/30 text-orange-300"
                    }`}>
                      <span>{belt.emoji}</span>
                      {belt.name}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {/* In-progress belts */}
            <div>
              <p className="text-victory-muted text-xs font-semibold uppercase tracking-wider mb-2">{tx("ui.profilePage.inProgress", "In Progress")}</p>
              <div className="space-y-2">
                {beltCatalogue.filter(b => !b.earned && b.progress).slice(0, 4).map(belt => (
                  <div key={belt.belt_id} className="flex items-center gap-3 p-2 rounded-xl bg-victory-bg/60 border border-victory-border/40">
                    <span className="text-xl opacity-40">{belt.emoji}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-victory-muted text-xs font-medium flex items-center gap-1">
                        <Lock className="w-3 h-3" /> {belt.name}
                      </p>
                      <p className="text-victory-muted/60 text-[10px] truncate">{belt.progress}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Language */}
        <section className="victory-card p-4">
          <h2 className="font-heading font-bold text-victory-text mb-4">
            {t("profile.language")}
          </h2>
          <LanguageSelector />
        </section>

        {/* Notifications */}
        <section className="victory-card p-4">
          <h2 className="font-heading font-bold text-victory-text mb-4 flex items-center gap-2">
            <Bell className="w-5 h-5 text-victory-lime" />
            {t("profile.notifications")}
          </h2>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-victory-text">{t("profile.weeklyReminder")}</p>
              <p className="text-victory-muted text-sm">{t("profile.weeklyReminderDesc")}</p>
            </div>
            <Switch
              checked={!!weeklyReminder}
              disabled={weeklyReminder === null}
              onCheckedChange={(on) => savePref("weekly_reminder", on, setWeeklyReminder)}
              data-testid="reminder-toggle"
            />
          </div>

          {/* Push notifications */}
          {pushMode === 'install-ios' && (
            <div className="mt-4 pt-4 border-t border-victory-border">
              <InstallSteps />
            </div>
          )}
          {pushSupported && pushPermission !== 'denied' && (
            <div className="flex items-center justify-between mt-4 pt-4 border-t border-victory-border">
              <div className="flex items-center gap-3">
                {pushSubscribed
                  ? <Bell className="w-4 h-4 text-victory-lime flex-shrink-0" />
                  : <BellOff className="w-4 h-4 text-victory-muted flex-shrink-0" />}
                <div>
                  <p className="text-victory-text text-sm">{tx("ui.profilePage.pushNotifications", "Push notifications")}</p>
                  <p className="text-victory-muted text-xs">
                    {pushSubscribed ? tx("ui.profilePage.tipsLikesStreamsMore", "Tips, likes, streams & more") : tx("ui.profilePage.getNotifiedOnThis", "Get notified on this device")}
                  </p>
                </div>
              </div>
              <Switch
                checked={pushSubscribed}
                disabled={pushLoading}
                onCheckedChange={async (on) => {
                  if (on) {
                    if (await pushSubscribe() === 'denied') {
                      toast.error(tx("ui.profilePage.notificationsAreBlockedTurn", "Notifications are blocked — turn them on in Settings."));
                    }
                  } else {
                    await pushUnsubscribe();
                  }
                }}
              />
            </div>
          )}
          <div className="flex items-center justify-between mt-4 pt-4 border-t border-victory-border">
            <div>
              <p className="text-victory-text text-sm">{tx("ui.profilePage.squadReactions", "Squad reactions")}</p>
              <p className="text-victory-muted text-xs">{tx("ui.profilePage.s3PeopleReactedTo", "\"3 people reacted to your round\" and verdict requests")}</p>
            </div>
            <Switch
              checked={teasers}
              disabled={teasers === null}
              onCheckedChange={(on) => savePref("teasers", on, setTeasers)}
              data-testid="teasers-toggle"
            />
          </div>
          {pushPermission === 'denied' && (
            <p className="text-victory-muted text-xs mt-3 pt-3 border-t border-victory-border">
              {tx("ui.profilePage.pushNotificationsAreBlocked", "Push notifications are blocked in your browser settings.")}
            </p>
          )}
        </section>

        {/* About */}
        <section className="victory-card p-4">
          <h2 className="font-heading font-bold text-victory-text mb-3">{t("profile.about")}</h2>
          <p className="text-victory-muted text-sm leading-relaxed">{t("profile.aboutText")}</p>
        </section>

        {/* Tokens */}
        {user?.has_subscription && (
          <button
            onClick={() => navigate("/billing")}
            className="victory-btn-ghost w-full flex items-center justify-center gap-2"
            data-testid="billing-link"
          >
            <CreditCard className="w-5 h-5" />
            {tx("ui.profilePage.subscription", "Subscription")}
          </button>
        )}

        {!isNativeShell() && (
          <button
            onClick={() => navigate("/tokens", { state: { returnPath: "/profile" } })}
            className="victory-btn-ghost w-full flex items-center justify-center gap-2 border-victory-lime/30 text-victory-lime hover:bg-victory-lime/10"
          >
            <Zap className="w-5 h-5" />
            {tx("ui.profilePage.buyTokens", "Buy Tokens")}
          </button>
        )}

        {/* Squads — free, no subscription gate (unlike Gyms) since this is the core
            free social/motivation loop for an audience unlikely to hold a paid plan. */}
        <button
          onClick={() => navigate("/squads")}
          className="victory-btn-ghost w-full flex items-center justify-center gap-2"
        >
          <Users className="w-5 h-5" />
          {t("squads.title")}
        </button>

        <button
          onClick={() => navigate("/invite")}
          className="victory-btn-ghost w-full flex items-center justify-center gap-2"
          data-testid="profile-invite"
        >
          <QrCode className="w-5 h-5" />
          {tx("ui.profilePage.inviteFriends", "Invite friends")}
        </button>

        {/* School leaderboard — aggregate-only, see the privacy note on the school-name
            field above and the endpoint's own docstring for why. */}
        <button
          onClick={() => navigate("/schools")}
          className="victory-btn-ghost w-full flex items-center justify-center gap-2"
        >
          <GraduationCap className="w-5 h-5" />
          {t("schools.title")}
        </button>

        <button
          onClick={() => navigate("/camp")}
          className="victory-btn-ghost w-full flex items-center justify-center gap-2"
        >
          <CalendarDays className="w-5 h-5" />
          {tx("ui.profilePage.myBoxingRecordFights", "My boxing: record, fights & camp")}
        </button>

        {/* Streamer tools */}
        <button
          onClick={() => navigate("/dashboard")}
          className="victory-btn-ghost w-full flex items-center justify-center gap-2"
        >
          <TrendingUp className="w-5 h-5" />
          {tx("ui.profilePage.streamerDashboard", "Streamer Dashboard")}
        </button>
        <button
          onClick={() => navigate("/emotes")}
          className="victory-btn-ghost w-full flex items-center justify-center gap-2"
        >
          <Swords className="w-5 h-5" />
          {tx("ui.profilePage.emoteStudio", "Emote Studio")}
        </button>

        {/* Blocked Accounts — the only way to undo a block from the UI, since a blocked
            profile 403s if you try to revisit it directly. */}
        <button
          onClick={() => navigate("/blocked-accounts")}
          className="victory-btn-ghost w-full flex items-center justify-center gap-2"
        >
          <Ban className="w-5 h-5" />
          {tx("ui.profilePage.blockedAccounts", "Blocked Accounts")}
        </button>

        {/* Sign Out — kept visually neutral, reversible in one tap. Danger styling
            is reserved for Delete Account below, which is not (Von Restorff: the
            two shouldn't carry the same visual weight). */}
        <button
          onClick={handleLogout}
          disabled={loggingOut}
          className="victory-btn-ghost w-full flex items-center justify-center gap-2 disabled:opacity-60"
          data-testid="logout-btn"
        >
          {loggingOut ? (
            <span className="w-5 h-5 border-2 border-victory-muted border-t-transparent rounded-full animate-spin" />
          ) : (
            <>
              <LogOut className="w-5 h-5" />
              {t("profile.signOut")}
            </>
          )}
        </button>

        {/* Privacy & data controls (GDPR Art. 13-15, 17, 20) */}
        <div className="pt-4 mt-2 border-t border-victory-border space-y-3">
          <button
            onClick={() => navigate("/privacy")}
            className="victory-btn-ghost w-full flex items-center justify-center gap-2"
            data-testid="privacy-policy-btn"
          >
            <Shield className="w-5 h-5" />
            {t("profile.privacyPolicy")}
          </button>
          <button
            onClick={() => navigate("/terms")}
            className="victory-btn-ghost w-full flex items-center justify-center gap-2"
            data-testid="terms-of-service-btn"
          >
            <Shield className="w-5 h-5" />
            {t("profile.termsOfService")}
          </button>
          <button
            onClick={handleExportData}
            disabled={exportingData}
            className="victory-btn-ghost w-full flex items-center justify-center gap-2 disabled:opacity-60"
            data-testid="export-data-btn"
          >
            {exportingData ? (
              <span className="w-5 h-5 border-2 border-victory-lime border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <Download className="w-5 h-5" />
                {t("profile.downloadMyData")}
              </>
            )}
          </button>
          <button
            onClick={handleDeleteAccount}
            disabled={deletingAccount}
            className="victory-btn-ghost w-full flex items-center justify-center gap-2 text-victory-danger border-victory-danger bg-victory-danger/10 disabled:opacity-60"
            data-testid="delete-account-btn"
          >
            {deletingAccount ? (
              <span className="w-5 h-5 border-2 border-victory-danger border-t-transparent rounded-full animate-spin" />
            ) : (
              <>
                <Trash2 className="w-5 h-5" />
                {t("profile.deleteAccount")}
              </>
            )}
          </button>
        </div>
      </main>
      )} {/* end settings tab */}

      {/* ── Clips tab ────────────────────────────────────────────────────── */}
      {tab === "clips" && user?.user_id && (
        <ClipsTab userId={user.user_id} />
      )}

      {/* ── Schedule tab ─────────────────────────────────────────────────── */}
      {tab === "schedule" && user?.user_id && (
        <ScheduleTab userId={user.user_id} isOwn={true} weightUnit={extendedForm.weight_unit} />
      )}

      <BottomNav />
    </div>
  );
}
