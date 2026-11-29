import {
  AirQualitySnapshot,
  LifestyleProfile,
  PersonalizedActionPlan,
  GroundedChatResponse,
} from "../types";
import { NeighborhoodPost } from "../components/community/communityData";

const STATIC_BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "";

export function getBackendUrl(): string {
  if (STATIC_BACKEND_URL) return STATIC_BACKEND_URL;
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    if (host && host !== "localhost" && host !== "127.0.0.1") {
      return `http://${host}:8000`;
    }
  }
  return "http://127.0.0.1:8000";
}

export interface GeocodedCityResult {
  name: string;
  country: string;
  admin1?: string;
  latitude: number;
  longitude: number;
}

export async function fetchLiveAqi(
  lat: number,
  lon: number,
  city?: string,
  country?: string
): Promise<AirQualitySnapshot> {
  const params = new URLSearchParams({
    lat: lat.toString(),
    lon: lon.toString(),
  });
  if (city) params.append("city", city);
  if (country) params.append("country", country);

  const res = await fetch(`${getBackendUrl()}/api/aqi?${params.toString()}`);
  if (!res.ok) {
    throw new Error(`Failed to fetch air quality (${res.status})`);
  }
  return res.json();
}

export async function searchCities(query: string, limit = 8): Promise<GeocodedCityResult[]> {
  if (!query || query.trim().length < 2) return [];
  const res = await fetch(
    `${getBackendUrl()}/api/geocode?q=${encodeURIComponent(query.trim())}&limit=${limit}`
  );
  if (!res.ok) return [];
  return res.json();
}

export async function reverseGeocodeLocation(
  lat: number,
  lon: number
): Promise<{ city_name: string; country: string }> {
  const res = await fetch(`${getBackendUrl()}/api/reverse-geocode?lat=${lat}&lon=${lon}`);
  if (!res.ok) {
    throw new Error("Reverse geocoding unavailable");
  }
  return res.json();
}

export async function generateActionPlan(
  lat: number,
  lon: number,
  cityName: string,
  profile: LifestyleProfile,
  language: string = "en"
): Promise<PersonalizedActionPlan> {
  const res = await fetch(`${getBackendUrl()}/api/plan`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      latitude: lat,
      longitude: lon,
      city_name: cityName,
      profile,
      language,
    }),
  });

  if (!res.ok) {
    throw new Error(`Failed to generate clean air plan (${res.status})`);
  }
  return res.json();
}

export async function sendChatMessage(
  message: string,
  currentAqi: number,
  cityName: string,
  language: string = "en",
  householdSummary?: string
): Promise<GroundedChatResponse> {
  const res = await fetch(`${getBackendUrl()}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message,
      current_aqi: currentAqi,
      city_name: cityName,
      household_summary: householdSummary,
      language,
    }),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.detail || "Chat request failed");
  }
  return res.json();
}

export async function streamChatMessage(
  message: string,
  currentAqi: number,
  cityName: string,
  language: string = "en",
  householdSummary: string | undefined,
  onChunk: (partialReply: string) => void
): Promise<GroundedChatResponse> {
  const controller = new AbortController();
  const timeoutId =
    typeof window !== "undefined" ? window.setTimeout(() => controller.abort(), 18000) : null;

  let res: Response;
  try {
    res = await fetch(`${getBackendUrl()}/api/chat/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        message,
        current_aqi: currentAqi,
        city_name: cityName,
        household_summary: householdSummary,
        language,
      }),
    });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Assistant took too long to respond. Please try again.");
    }
    throw err;
  } finally {
    if (timeoutId !== null) window.clearTimeout(timeoutId);
  }

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.detail || "Chat request failed");
  }

  const contentType = res.headers.get("content-type") || "";
  if (!res.body || !contentType.includes("text/event-stream")) {
    return res.json();
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let accumulated = "";
  let modelUsed = "gemini";
  let safetyDisclaimer = false;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const events = buffer.split("\n\n");
    buffer = events.pop() || "";
    for (const evt of events) {
      const dataLine = evt.split("\n").find((line) => line.startsWith("data: "));
      if (!dataLine) continue;
      try {
        const parsed = JSON.parse(dataLine.slice(6)) as {
          chunk?: string;
          model_used?: string;
          safety_disclaimer_triggered?: boolean;
        };
        if (parsed.chunk) {
          accumulated += parsed.chunk;
          onChunk(accumulated);
        }
        if (parsed.model_used) modelUsed = parsed.model_used;
        if (parsed.safety_disclaimer_triggered) safetyDisclaimer = true;
      } catch {
        // Ignore partial SSE frame noise
      }
    }
  }

  return {
    reply: accumulated,
    suggested_followups: [],
    safety_disclaimer_triggered: safetyDisclaimer,
    model_used: modelUsed,
  };
}

export interface CommunityFeedResponse {
  posts: NeighborhoodPost[];
  total_families: number;
  total_co2_saved: number;
}

export interface CommunityPledgeResponse {
  total_families: number;
  total_co2_saved: number;
}

export function resolveBackendMediaUrl(path?: string | null): string | null {
  if (!path) return null;
  if (
    path.startsWith("http://") ||
    path.startsWith("https://") ||
    path.startsWith("blob:") ||
    path.startsWith("data:") ||
    path.startsWith("/avatars/")
  ) {
    return path;
  }
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${getBackendUrl()}${normalized}`;
}

export async function fetchCommunityFeed(): Promise<CommunityFeedResponse> {
  const response = await fetch(`${getBackendUrl()}/api/community/posts`, {
    method: "GET",
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(`Failed to fetch community feed (${response.status})`);
  }
  return response.json();
}

export async function createCommunityPost(formData: FormData): Promise<NeighborhoodPost> {
  const response = await fetch(`${getBackendUrl()}/api/community/posts`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: formData,
  });
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw new Error(err?.detail || `Failed to share post (${response.status})`);
  }
  return response.json();
}

export async function likeCommunityPost(postId: string): Promise<NeighborhoodPost> {
  const response = await fetch(
    `${getBackendUrl()}/api/community/posts/${encodeURIComponent(postId)}/like`,
    {
      method: "POST",
      headers: getAuthHeaders(),
    }
  );
  if (!response.ok) {
    throw new Error(`Failed to update helpful count (${response.status})`);
  }
  return response.json();
}

export async function adjustCommunityPledge(
  familyDelta: number,
  co2Delta: number
): Promise<CommunityPledgeResponse> {
  const response = await fetch(`${getBackendUrl()}/api/community/pledge`, {
    method: "POST",
    headers: getAuthHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      family_delta: familyDelta,
      co2_delta: co2Delta,
    }),
  });
  if (!response.ok) {
    throw new Error(`Failed to update community pledge (${response.status})`);
  }
  return response.json();
}

export interface NeighborUser {
  id: string;
  handle: string;
  display_name: string;
  area: string;
  bio: string;
  auth_provider: "manual" | "google";
  email?: string | null;
  avatar_url?: string | null;
  co2_saved_kg: number;
  created_at: number;
}

export interface ContributionDay {
  date: string;
  count: number;
  points: number;
  level: 0 | 1 | 2 | 3 | 4;
  co2_kg: number;
}

export interface ContributionSummary {
  grid: ContributionDay[];
  weeks: number;
  total_actions: number;
  active_days: number;
  current_streak: number;
  best_streak: number;
  co2_saved_kg: number;
  posts_count: number;
  cheers_received: number;
}

export interface AuthSessionResponse {
  user: NeighborUser;
  token?: string;
  contributions: ContributionSummary;
  is_new?: boolean;
  credited?: boolean;
}

const AUTH_TOKEN_STORAGE_KEY = "shwaas_community_auth_token_v1";

export function getStoredAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return localStorage.getItem(AUTH_TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredAuthToken(token: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

function getAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const token = getStoredAuthToken();
  return {
    ...(extra || {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

export async function registerManualAccount(payload: {
  handle: string;
  display_name: string;
  area: string;
  password: string;
  email?: string;
  bio?: string;
}): Promise<AuthSessionResponse> {
  const response = await fetch(`${getBackendUrl()}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw new Error(err?.detail || "Could not create account.");
  }
  const data: AuthSessionResponse = await response.json();
  if (data.token) setStoredAuthToken(data.token);
  return data;
}

export async function loginManualAccount(payload: {
  identifier: string;
  password: string;
}): Promise<AuthSessionResponse> {
  const response = await fetch(`${getBackendUrl()}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw new Error(err?.detail || "Invalid login credentials.");
  }
  const data: AuthSessionResponse = await response.json();
  if (data.token) setStoredAuthToken(data.token);
  return data;
}

export async function authenticateWithGoogleToken(
  idToken: string,
  area = "Local Area"
): Promise<AuthSessionResponse> {
  const response = await fetch(`${getBackendUrl()}/api/auth/google`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id_token: idToken, area }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw new Error(err?.detail || "Google authentication failed.");
  }
  const data: AuthSessionResponse = await response.json();
  if (data.token) setStoredAuthToken(data.token);
  return data;
}

export async function fetchMyProfile(): Promise<AuthSessionResponse> {
  const response = await fetch(`${getBackendUrl()}/api/auth/me`, {
    method: "GET",
    headers: getAuthHeaders(),
    cache: "no-store",
  });
  if (!response.ok) {
    if (response.status === 401) setStoredAuthToken(null);
    throw new Error("Session expired.");
  }
  return response.json();
}

export async function updateMyProfile(payload: {
  display_name?: string;
  area?: string;
  bio?: string;
  avatar_url?: string;
}): Promise<AuthSessionResponse> {
  const response = await fetch(`${getBackendUrl()}/api/auth/profile`, {
    method: "POST",
    headers: getAuthHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw new Error(err?.detail || "Failed to update profile.");
  }
  return response.json();
}

export async function uploadProfileAvatar(file: File): Promise<AuthSessionResponse> {
  const formData = new FormData();
  formData.append("file", file);
  const response = await fetch(`${getBackendUrl()}/api/auth/avatar`, {
    method: "POST",
    headers: getAuthHeaders(),
    body: formData,
  });
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw new Error(err?.detail || "Failed to upload profile photo.");
  }
  return response.json();
}

export async function recordDailyCheckin(): Promise<AuthSessionResponse> {
  const response = await fetch(`${getBackendUrl()}/api/auth/checkin`, {
    method: "POST",
    headers: getAuthHeaders(),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => null);
    throw new Error(err?.detail || "Could not record check-in.");
  }
  return response.json();
}

export async function logoutAccount(): Promise<void> {
  try {
    await fetch(`${getBackendUrl()}/api/auth/logout`, {
      method: "POST",
      headers: getAuthHeaders(),
    });
  } finally {
    setStoredAuthToken(null);
  }
}

export interface PersonalizedQuoteResponse {
  quote: string;
  model_used: string;
}

export async function generatePersonalizedImpactQuote(): Promise<PersonalizedQuoteResponse> {
  const response = await fetch(`${getBackendUrl()}/api/auth/quote`, {
    method: "POST",
    headers: getAuthHeaders(),
  });
  if (!response.ok) {
    throw new Error("Could not generate personalized quote.");
  }
  return response.json();
}
