import { useNavigate } from "react-router-dom";
import { Footprints, Target, Shield, Columns2, Timer, PlayCircle, Film } from "lucide-react";
import { useAuth } from "@/App";
import { BottomNav } from "@/components/BottomNav";
import { CoachHeader, CoachOption } from "@/components/CoachHeader";
import { tx } from "@/i18n/tx";
import { PartnerBuddy } from "@/components/PartnerBuddy";
import { useTutorialCount } from "@/lib/tutorials";

// The Fight Coach: your own training partner, running shadowboxing, bag work and sparring.
export default function FightHubPage() {
  const navigate = useNavigate();
  const videos = useTutorialCount({ kind: "technique" });
  const { user } = useAuth();
  const partner = user?.training_partner;
  return (
    <div className="min-h-screen bg-victory-bg pb-nav" data-testid="fight-hub">
      <CoachHeader id="fight" name={partner?.name} avatarUrl={partner?.avatar_url} />
      <main className="px-4 space-y-3 max-w-md mx-auto">
        <CoachOption icon={Footprints} testId="fight-shadow" onClick={() => navigate("/train?style=shadow")}
          title={tx("ui.fightHub.shadow", "Shadowboxing")}
          line={tx("ui.fightHub.shadowLine", "Your coach calls combos and your camera counts every punch.")} />
        <CoachOption icon={Target} testId="fight-bag" onClick={() => navigate("/train?style=bag")}
          title={tx("ui.fightHub.bag", "Bag work")}
          line={tx("ui.fightHub.bagLine", "Combos called on the bag. Film it and get your rounds scored.")} />
        <CoachOption icon={Shield} testId="fight-sparring" onClick={() => navigate("/train?style=sparring")}
          title={tx("ui.fightHub.sparring", "Sparring")}
          line={tx("ui.fightHub.sparringLine", "No calls, just the clock. Film it and your coach scores what happened.")} />
        <CoachOption icon={Film} tone="teal" testId="fight-filmroom" onClick={() => navigate("/film-room")}
          title={tx("ui.fightHub.filmRoom", "Film Room")}
          line={tx("ui.fightHub.filmRoomLine", "Everyone filmed the spar? Share all the clips with one code.")} />
        {(videos.count > 0 || videos.canEdit) && <CoachOption icon={PlayCircle} tone="teal" testId="fight-tutorials" onClick={() => navigate("/tutorials?kind=technique")}
          title={tx("ui.fightHub.tutorials", "How-to videos")}
          line={tx("ui.fightHub.tutorialsLine", "Moves that are easier to see than explain.")} />}
        <CoachOption icon={Columns2} tone="teal" testId="fight-compare" onClick={() => navigate("/compare")}
          title={tx("ui.fightHub.compare", "Side by side with a pro")}
          line={tx("ui.fightHub.compareLine", "Watch your round next to a pro's.")} />
        <CoachOption icon={Timer} tone="teal" testId="fight-timer" onClick={() => navigate("/timer")}
          title={tx("ui.fightHub.timer", "Just the round timer")}
          line={tx("ui.fightHub.timerLine", "Bells and rest for pads or the bag, with the camera on.")} />
        {/* Chat with this coach, at the bottom of their page. */}
        <PartnerBuddy coach="fight" />
      </main>
      <BottomNav />
    </div>
  );
}
