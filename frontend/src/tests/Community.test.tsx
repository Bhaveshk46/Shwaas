import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { Header } from "../components/common/Header";
import { PledgeTracker } from "../components/community/PledgeTracker";
import { NeighborAccountModal } from "../components/community/NeighborAccountModal";
import { NeighborAuthProvider } from "../hooks/useNeighborAuth";
import * as apiClient from "../lib/api-client";

const mockGrid = Array.from({ length: 84 }, (_, idx) => ({
  date: new Date(Date.UTC(2026, 8, 1 + idx)).toISOString().slice(0, 10),
  count: idx === 83 ? 2 : 0,
  points: idx === 83 ? 4 : 0,
  level: (idx === 83 ? 3 : 0) as 0 | 1 | 2 | 3 | 4,
  co2_kg: idx === 83 ? 3.5 : 0,
}));

const mockAuthSession: apiClient.AuthSessionResponse = {
  token: "mock-token-123",
  user: {
    id: "usr_123",
    handle: "priya_v",
    display_name: "Priya",
    area: "Vasant Kunj",
    bio: "Morning cycler",
    auth_provider: "manual",
    avatar_url: "/avatars/cartoon-2.svg",
    co2_saved_kg: 3.5,
    created_at: Math.floor(Date.now() / 1000),
  },
  contributions: {
    grid: mockGrid,
    weeks: 12,
    total_actions: 2,
    active_days: 1,
    current_streak: 1,
    best_streak: 1,
    co2_saved_kg: 3.5,
    posts_count: 1,
    cheers_received: 0,
  },
};

vi.mock("../lib/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api-client")>();
  return {
    ...actual,
    fetchCommunityFeed: vi.fn(),
    createCommunityPost: vi.fn(),
    likeCommunityPost: vi.fn(),
    adjustCommunityPledge: vi.fn(),
    registerManualAccount: vi.fn(),
    loginManualAccount: vi.fn(),
    fetchMyProfile: vi.fn(),
    updateMyProfile: vi.fn(),
    recordDailyCheckin: vi.fn(),
  };
});

function renderCommunityWithHeader() {
  return render(
    <NeighborAuthProvider>
      <Header
        darkMode={false}
        onToggleDarkMode={vi.fn()}
        activeTab="community"
        onTabChange={vi.fn()}
      />
      <PledgeTracker />
      <NeighborAccountModal />
    </NeighborAuthProvider>
  );
}

describe("Community Hub (Top-Right Profile Avatar, Portal Modal, Heatmap & Wall)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();

    vi.mocked(apiClient.fetchCommunityFeed).mockResolvedValue({
      posts: [
        {
          id: "post-1",
          author: "Aarav Mehta",
          area: "Sector 14",
          created_at: Math.floor(Date.now() / 1000) - 120,
          message: "Morning carpool has 2 free seats.",
          tag: "Carpool",
          media_type: null,
          media_url: null,
          likes: 5,
        },
        {
          id: "post-2",
          author: "Sunita Rao",
          area: "Green Park",
          created_at: Math.floor(Date.now() / 1000) - 3600,
          message: "Wet sweeping cut lane dust noticeably.",
          tag: "Dust Control",
          media_type: "image",
          media_url: "/api/community/media/0123456789abcdef0123456789abcdef.png",
          likes: 11,
        },
        {
          id: "post-voice",
          author: "Kabir",
          area: "Dwarka",
          created_at: Math.floor(Date.now() / 1000) - 1800,
          message: "Shared a morning commute update",
          tag: "Carpool",
          media_type: "audio",
          media_url: "/api/community/media/fedcba9876543210fedcba9876543210.webm",
          transcript: "Two seats open from Gate 2 at 8 AM sharp.",
          likes: 3,
        },
      ],
      total_families: 390,
      total_co2_saved: 4250,
    });
  });

  it("keeps Community uninterrupted while top-right profile button opens Google/Manual auth modal", async () => {
    renderCommunityWithHeader();

    expect(await screen.findByText(/Morning carpool has 2 free seats\./i)).toBeInTheDocument();
    expect(screen.getByText(/Breathe Together, Lift Your Street/i)).toBeInTheDocument();
    // Auth form is not cluttering the Community page before clicking top-right/Join
    expect(screen.queryByRole("button", { name: /Continue with Google/i })).not.toBeInTheDocument();

    const scrollFeed = screen.getByTestId("community-scroll-feed");
    expect(scrollFeed.className).toContain("overflow-y-auto");
    expect(scrollFeed.className).toContain("glass-scroll");

    const sharedPhoto = screen.getByAltText(/Photo shared by Sunita Rao/i) as HTMLImageElement;
    expect(sharedPhoto.src).toContain("/api/community/media/0123456789abcdef0123456789abcdef.png");
    expect(screen.getByText(/Two seats open from Gate 2 at 8 AM sharp\./i)).toBeInTheDocument();

    // Top-right avatar button opens portal Auth dialog cleanly
    fireEvent.click(screen.getByRole("button", { name: /Sign in or create neighbor profile/i }));
    expect(
      await screen.findByRole("button", { name: /Continue with Google/i })
    ).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Create Account/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /Sign In/i })).toBeInTheDocument();
  });

  it("creates manual account via top-right modal, allows switching cartoon avatars & heatmap, and unlocks posting", async () => {
    URL.createObjectURL = vi.fn(() => "blob:mock-preview");
    URL.revokeObjectURL = vi.fn();

    vi.mocked(apiClient.registerManualAccount).mockResolvedValue(mockAuthSession);
    vi.mocked(apiClient.fetchMyProfile).mockResolvedValue(mockAuthSession);
    vi.mocked(apiClient.updateMyProfile).mockResolvedValue({
      ...mockAuthSession,
      user: { ...mockAuthSession.user, avatar_url: "/avatars/cartoon-4.svg" },
    });
    vi.mocked(apiClient.adjustCommunityPledge).mockResolvedValue({
      total_families: 391,
      total_co2_saved: 4259,
    });
    vi.mocked(apiClient.createCommunityPost).mockResolvedValue({
      id: "post-3",
      author: "Priya",
      area: "Vasant Kunj",
      created_at: Math.floor(Date.now() / 1000),
      message: "Our lane went leaf-burn free all week!",
      tag: "Clean Win",
      media_type: "image",
      media_url: "/api/community/media/abcdefabcdefabcdefabcdefabcdefab.jpg",
      likes: 0,
    });
    vi.mocked(apiClient.likeCommunityPost).mockResolvedValue({
      id: "post-1",
      author: "Aarav Mehta",
      area: "Sector 14",
      created_at: Math.floor(Date.now() / 1000) - 120,
      message: "Morning carpool has 2 free seats.",
      tag: "Carpool",
      media_type: null,
      media_url: null,
      likes: 6,
    });

    renderCommunityWithHeader();
    expect(await screen.findByText(/Morning carpool has 2 free seats\./i)).toBeInTheDocument();

    // Open modal from top-right header button & create account
    fireEvent.click(screen.getByRole("button", { name: /Sign in or create neighbor profile/i }));
    fireEvent.change(screen.getByLabelText(/Full name/i), { target: { value: "Priya" } });
    fireEvent.change(screen.getByLabelText(/Username handle/i), { target: { value: "priya_v" } });
    fireEvent.change(screen.getByLabelText(/Neighborhood area/i), {
      target: { value: "Vasant Kunj" },
    });
    fireEvent.change(screen.getByLabelText(/^Password$/i), { target: { value: "cleanair123" } });
    fireEvent.click(screen.getByRole("button", { name: /Create Neighbor Account/i }));

    // Profile & 12-week heatmap show inside modal
    expect(await screen.findByText(/12-Week Clean Air Contributions/i)).toBeInTheDocument();
    const heatmap = screen.getByTestId("contribution-heatmap");
    expect(heatmap.children).toHaveLength(84);

    // Switch cartoon avatar preset inside profile modal
    fireEvent.click(screen.getByRole("button", { name: /Change Photo/i }));
    fireEvent.click(screen.getByRole("button", { name: /Select Eco Fox avatar/i }));
    await waitFor(() => {
      expect(apiClient.updateMyProfile).toHaveBeenCalledWith({
        avatar_url: "/avatars/cartoon-4.svg",
      });
    });

    // Close modal so Community UI remains clean & test Wall interactions
    fireEvent.click(screen.getByRole("button", { name: /Close profile modal/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Join wave CTA & cheer work after login
    fireEvent.click(screen.getByRole("button", { name: /Count My Family In/i }));
    await waitFor(() => {
      expect(apiClient.adjustCommunityPledge).toHaveBeenCalledWith(1, 8.5);
    });

    fireEvent.click(screen.getByRole("button", { name: /Cheer \(5\)/i }));
    await waitFor(() => {
      expect(apiClient.likeCommunityPost).toHaveBeenCalledWith("post-1");
    });

    // Test Invite a Neighbor clipboard copy
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });
    fireEvent.click(screen.getByRole("button", { name: /Invite a Neighbor/i }));
    await waitFor(() => {
      expect(screen.getByText(/Link Copied!/i)).toBeInTheDocument();
    });

    // Click "+" button to open Neighborhood Wall composer & post image update
    fireEvent.click(screen.getByRole("button", { name: /Add community post/i }));
    fireEvent.click(screen.getByRole("button", { name: "Share a Win" }));
    fireEvent.change(screen.getByLabelText(/Share a neighborhood update/i), {
      target: { value: "Our lane went leaf-burn free all week!" },
    });
    fireEvent.change(screen.getByLabelText(/Attach photo, video, or audio file/i), {
      target: { files: [new File(["imgbytes"], "win.jpg", { type: "image/jpeg" })] },
    });
    fireEvent.click(screen.getByRole("button", { name: /Share Update/i }));

    await waitFor(() => {
      expect(apiClient.createCommunityPost).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByText(/Our lane went leaf-burn free all week!/i)).toBeInTheDocument();
  });
});
