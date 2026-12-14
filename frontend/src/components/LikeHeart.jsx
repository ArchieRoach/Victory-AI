import { Heart } from "lucide-react";

// Like button: when a like lands, the heart fills and pops (squash, overshoot, settle) with a
// small ring bursting out behind it. Unliking just empties it: only the good moment gets motion.
export function LikeHeart({ liked, className = "w-5 h-5" }) {
  return (
    <span className="relative inline-flex" aria-hidden="true">
      {liked && <span key="ring" className="like-ring absolute inset-0 rounded-full" />}
      <Heart key={liked ? "on" : "off"} className={`${className} ${liked ? "fill-current like-pop" : ""}`} />
    </span>
  );
}
