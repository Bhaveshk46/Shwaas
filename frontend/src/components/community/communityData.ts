export type CommunityTag = "Clean Win" | "Carpool" | "Dust Control" | "Home Tip";
export type CommunityMediaType = "image" | "video" | "audio";

export interface CommunityAction {
  id: string;
  title: string;
  detail: string;
  co2KgWeek: number;
  impactLabel: string;
}

export interface StarterPrompt {
  label: string;
  tag: CommunityTag;
  template: string;
}

export interface NeighborhoodPost {
  id: string;
  author: string;
  area: string;
  timeAgo?: string;
  created_at?: number;
  message: string;
  tag: CommunityTag;
  media_type?: CommunityMediaType | null;
  media_url?: string | null;
  likes?: number;
  user_id?: string | null;
  avatar_url?: string | null;
  transcript?: string | null;
}

export const WEEKLY_GOAL_KG = 100;
export const WAVE_JOIN_CO2_KG = 8.5;

export function formatRelativeTime(epochSeconds?: number, fallback?: string): string {
  if (!epochSeconds) return fallback || "Just now";
  const diffSec = Math.max(0, Math.floor(Date.now() / 1000) - Math.floor(epochSeconds));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(epochSeconds * 1000).toLocaleDateString();
}

export const STARTER_PROMPTS: StarterPrompt[] = [
  {
    label: "Share a Win",
    tag: "Clean Win",
    template: "Small clean-air win in our neighborhood today: ",
  },
  {
    label: "Offer Carpool",
    tag: "Carpool",
    template: "Morning carpool seats open — leaving at ",
  },
  {
    label: "Street Dust Tip",
    tag: "Dust Control",
    template: "Quick dust-control step that helped our lane: ",
  },
];

export const COMMUNITY_ACTIONS: CommunityAction[] = [
  {
    id: "carpool",
    title: "Morning Carpool Circle",
    detail: "Share school or office commutes 2 days/week with neighbors on your route.",
    co2KgWeek: 11.4,
    impactLabel: "+11.4 kg CO₂/wk",
  },
  {
    id: "no-burn",
    title: "Zero-Burn Street Pact",
    detail: "Keep dry leaves and lane corners smoke-free alongside neighboring homes.",
    co2KgWeek: 6.2,
    impactLabel: "+6.2 kg CO₂/wk",
  },
  {
    id: "green-cover",
    title: "Balcony & Lane Green Wave",
    detail: "Add hardy dust-trapping greenery and invite one neighbor to do the same.",
    co2KgWeek: 1.9,
    impactLabel: "+1.9 kg CO₂/wk",
  },
];

export const INITIAL_NEIGHBORHOOD_POSTS: NeighborhoodPost[] = [];
