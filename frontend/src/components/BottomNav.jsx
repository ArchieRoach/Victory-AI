import { useLayoutEffect, useRef } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Users, Swords, Dumbbell, Megaphone, User } from "lucide-react";
import { tx } from "@/i18n/tx";
import { GlassView } from "expo-glass-effect";
import { createSpring, prefersReducedMotion, SPRING } from "@/lib/motion";
import { lensScale, previousTab, rememberTab, travel } from "@/lib/navLens";

// The fighter's team of three AI coaches, each with a tab (lib/coaches.js).
const NAV_ITEMS = [
  { path: "/home",     icon: Users,     key: "team",     get label() { return tx("ui.nav.team", "Team"); } },
  { path: "/fight",    icon: Swords,    key: "fight",    get label() { return tx("ui.nav.fight", "Fight"); } },
  { path: "/sc",       icon: Dumbbell,  key: "sc",       get label() { return tx("ui.nav.sc", "S&C"); } },
  { path: "/promoter", icon: Megaphone, key: "promoter", get label() { return tx("ui.nav.promoter", "Promoter"); } },
  { path: "/profile",  icon: User,      key: "profile",  get label() { return tx("ui.nav.profile", "Profile"); } },
];

const UNDER = {
  "/home": ["/discover", "/feed", "/squads", "/callouts", "/leaderboard", "/invite"],
  "/fight": ["/train", "/score", "/compare", "/sessions", "/combos", "/camp"],
  "/sc": ["/timer", "/sc/rotational", "/sc/exercises"],
  "/promoter": ["/brand", "/go-live", "/live", "/stream", "/shop", "/pro/dashboard", "/pro/apply", "/dashboard", "/orders", "/emotes", "/highlights", "/clips", "/fantasy"],
  "/profile": [],
};

function activeIndex(pathname) {
  return NAV_ITEMS.findIndex(({ path }) =>
    pathname === path || (UNDER[path] || []).some((p) => pathname === p || pathname.startsWith(`${p}/`)));
}

// The selected tab sits under a glowing lens that glides from the tab you left (lib/navLens.js).
export const BottomNav = () => {
  const location = useLocation();
  const active = activeIndex(location.pathname);
  const rowRef = useRef(null);
  const lensRef = useRef(null);
  const glowRef = useRef(null);
  const itemRefs = useRef([]);

  useLayoutEffect(() => {
    const lens = lensRef.current;
    if (active < 0 || !lens) { rememberTab(null); return undefined; }
    const centre = (i) => { const el = itemRefs.current[i]; return el ? el.offsetLeft + el.offsetWidth / 2 : 0; };
    const step = Math.abs(centre(1) - centre(0)) || 1;
    const target = centre(active);
    const draw = (x) => {
      const s = lensScale(x, target, step);
      lens.style.transform = `translate3d(${x}px, 0, 0) translateX(-50%) scale(${s}, ${1 + (s - 1) * 0.6})`;
      if (glowRef.current) glowRef.current.style.opacity = String(0.35 + 0.65 * travel(x, target, step));
    };
    const from = previousTab();
    rememberTab(active);
    if (from == null || from === active || from < 0 || prefersReducedMotion()) { draw(target); return undefined; }
    const spring = createSpring({ from: centre(from), onUpdate: draw, config: SPRING.default });
    draw(centre(from));
    spring.to(target);
    const onResize = () => { spring.stop(); draw(centre(active)); };
    window.addEventListener("resize", onResize);
    return () => { spring.stop(); window.removeEventListener("resize", onResize); };
  }, [active]);

  return (
    <GlassView
      as="nav"
      glassEffectStyle="regular"
      className="glass-bar fixed bottom-0 left-0 right-0 z-40 bottom-nav"
      data-testid="bottom-nav"
    >
      <div ref={rowRef} className="relative flex justify-around items-center h-20 max-w-lg mx-auto px-1">
        {active >= 0 && (
          <span ref={lensRef} aria-hidden="true" data-testid="nav-lens"
            className="absolute left-0 top-1/2 -mt-[30px] w-16 h-[60px] rounded-[22px] pointer-events-none will-change-transform"
            style={{ transformOrigin: "50% 50%", background: "rgb(var(--victory-lime) / 0.12)", border: "1px solid rgb(var(--victory-lime) / 0.22)" }}>
            <span ref={glowRef} className="absolute inset-0 rounded-[inherit]"
              style={{ boxShadow: "0 0 18px rgb(var(--victory-lime) / 0.35), inset 0 0 12px rgb(var(--victory-lime) / 0.18)", opacity: 0.35 }} />
          </span>
        )}
        {NAV_ITEMS.map((item, i) => {
          const { path, icon: Icon, key } = item;
          const isActive = i === active;
          return (
            <NavLink
              key={path}
              to={path}
              ref={(el) => { itemRefs.current[i] = el; }}
              className={`relative z-10 flex flex-col items-center justify-center gap-1 min-h-[52px] min-w-[56px] px-2 py-2 transition-colors ${
                isActive ? "text-victory-lime duration-200 delay-150" : "text-victory-muted hover:text-victory-text duration-150"
              }`}
              data-testid={`nav-${key}`}
              aria-current={isActive ? "page" : undefined}
            >
              <div className="flex items-center justify-center w-10 h-7">
                <Icon className="w-5 h-5" strokeWidth={isActive ? 2.5 : 2} fill={isActive ? "currentColor" : "none"} fillOpacity={isActive ? 0.25 : 0}
                  style={isActive ? { filter: "drop-shadow(0 0 6px rgb(var(--victory-lime) / 0.6))" } : undefined} />
              </div>
              <span className={`text-[10px] leading-none ${isActive ? "font-bold" : "font-medium"}`}>
                {item.label}
              </span>
            </NavLink>
          );
        })}
      </div>
    </GlassView>
  );
};
