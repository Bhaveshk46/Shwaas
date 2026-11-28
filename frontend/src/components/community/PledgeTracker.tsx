"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CommunityHeroStats } from "./CommunityHeroStats";
import { CreatePostPayload, NeighborhoodPulse } from "./NeighborhoodPulse";
import { NeighborhoodSpotlight } from "./NeighborhoodSpotlight";
import {
  COMMUNITY_ACTIONS,
  INITIAL_NEIGHBORHOOD_POSTS,
  NeighborhoodPost,
  WAVE_JOIN_CO2_KG,
} from "./communityData";
import {
  adjustCommunityPledge,
  createCommunityPost,
  fetchCommunityFeed,
  likeCommunityPost,
} from "../../lib/api-client";
import { useNeighborAuth } from "../../hooks/useNeighborAuth";

const PLEDGES_STORAGE_KEY = "shwaas_community_pledges_v1";
const JOINED_WAVE_STORAGE_KEY = "shwaas_community_joined_wave_v1";
const LIKES_STORAGE_KEY = "shwaas_community_liked_v1";
const BASE_FAMILIES = 0;
const BASE_CO2_KG = 0;

export const PledgeTracker: React.FC = () => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [hasJoinedWave, setHasJoinedWave] = useState<boolean>(false);
  const [likedPostIds, setLikedPostIds] = useState<string[]>([]);
  const [posts, setPosts] = useState<NeighborhoodPost[]>(INITIAL_NEIGHBORHOOD_POSTS);
  const [totalFamilies, setTotalFamilies] = useState<number>(BASE_FAMILIES);
  const [totalCo2Saved, setTotalCo2Saved] = useState<number>(BASE_CO2_KG);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  const { user: currentUser, openModal, refreshProfile } = useNeighborAuth();

  const loadSharedFeed = useCallback(async (background = false) => {
    if (background) setIsSyncing(true);
    try {
      const data = await fetchCommunityFeed();
      setPosts(data.posts);
      setTotalFamilies(data.total_families);
      setTotalCo2Saved(data.total_co2_saved);
    } catch {
      // Keep fallback/cached state when backend is unavailable
    } finally {
      setIsLoading(false);
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    try {
      const savedPledges = localStorage.getItem(PLEDGES_STORAGE_KEY);
      if (savedPledges) setSelectedIds(JSON.parse(savedPledges));
      const savedWave = localStorage.getItem(JOINED_WAVE_STORAGE_KEY);
      if (savedWave === "true") setHasJoinedWave(true);
      const savedLikes = localStorage.getItem(LIKES_STORAGE_KEY);
      if (savedLikes) setLikedPostIds(JSON.parse(savedLikes));
    } catch {
      // Ignore storage errors
    }

    loadSharedFeed(false);

    const intervalId = window.setInterval(() => {
      loadSharedFeed(true);
    }, 12000);
    return () => window.clearInterval(intervalId);
  }, [loadSharedFeed]);

  const toggleJoinWave = async () => {
    if (!currentUser) {
      openModal();
      return;
    }

    const nextJoined = !hasJoinedWave;
    const wasCounted = hasJoinedWave || selectedIds.length > 0;
    const willBeCounted = nextJoined || selectedIds.length > 0;

    const familyDelta = (willBeCounted ? 1 : 0) - (wasCounted ? 1 : 0);
    const co2Delta = nextJoined ? WAVE_JOIN_CO2_KG : -WAVE_JOIN_CO2_KG;

    setHasJoinedWave(nextJoined);
    setTotalFamilies((prev) => Math.max(0, prev + familyDelta));
    setTotalCo2Saved((prev) => Math.max(0, Math.round(prev + co2Delta)));

    try {
      localStorage.setItem(JOINED_WAVE_STORAGE_KEY, String(nextJoined));
    } catch {
      // Ignore storage errors
    }

    try {
      const updated = await adjustCommunityPledge(familyDelta, co2Delta);
      setTotalFamilies(updated.total_families);
      setTotalCo2Saved(updated.total_co2_saved);
      await refreshProfile();
    } catch {
      // Retain optimistic value if offline
    }
  };

  const toggleAction = async (id: string) => {
    if (!currentUser) {
      openModal();
      return;
    }

    const action = COMMUNITY_ACTIONS.find((a) => a.id === id);
    if (!action) return;

    const alreadySelected = selectedIds.includes(id);
    const next = alreadySelected ? selectedIds.filter((item) => item !== id) : [...selectedIds, id];

    const wasCounted = hasJoinedWave || selectedIds.length > 0;
    const willBeCounted = hasJoinedWave || next.length > 0;

    const co2Delta = alreadySelected ? -action.co2KgWeek : action.co2KgWeek;
    const familyDelta = (willBeCounted ? 1 : 0) - (wasCounted ? 1 : 0);

    setSelectedIds(next);
    setTotalFamilies((prev) => Math.max(0, prev + familyDelta));
    setTotalCo2Saved((prev) => Math.max(0, Math.round(prev + co2Delta)));

    try {
      localStorage.setItem(PLEDGES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }

    try {
      const updated = await adjustCommunityPledge(familyDelta, co2Delta);
      setTotalFamilies(updated.total_families);
      setTotalCo2Saved(updated.total_co2_saved);
      await refreshProfile();
    } catch {
      // Retain optimistic value if offline
    }
  };

  const handleAddPost = async (payload: CreatePostPayload) => {
    const formData = new FormData();
    formData.append("author", payload.author);
    formData.append("area", payload.area);
    formData.append("tag", payload.tag);
    formData.append("message", payload.message);
    if (payload.mediaKind) {
      formData.append("media_kind", payload.mediaKind);
    }
    if (payload.file) {
      formData.append("file", payload.file);
    }

    const created = await createCommunityPost(formData);
    setPosts((prev) => [created, ...prev.filter((p) => p.id !== created.id)]);
    await refreshProfile();
  };

  const handleLikePost = async (postId: string) => {
    if (!currentUser) {
      openModal();
      return;
    }
    if (likedPostIds.includes(postId)) return;

    const nextLiked = [...likedPostIds, postId];
    setLikedPostIds(nextLiked);
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, likes: (p.likes ?? 0) + 1 } : p))
    );

    try {
      localStorage.setItem(LIKES_STORAGE_KEY, JSON.stringify(nextLiked));
    } catch {
      // Ignore storage errors
    }

    try {
      const updated = await likeCommunityPost(postId);
      setPosts((prev) => prev.map((p) => (p.id === postId ? updated : p)));
      await refreshProfile();
    } catch {
      // Retain optimistic count
    }
  };

  const totalCheers = posts.reduce((sum, p) => sum + (p.likes ?? 0), 0);

  return (
    <div className="space-y-3.5 lg:space-y-6">
      <CommunityHeroStats
        totalFamilies={totalFamilies}
        totalCo2Saved={totalCo2Saved}
        totalPosts={posts.length}
        totalCheers={totalCheers}
        hasJoinedWave={hasJoinedWave}
        onToggleJoinWave={toggleJoinWave}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8">
          <NeighborhoodPulse
            posts={posts}
            onAddPost={handleAddPost}
            onLikePost={handleLikePost}
            likedPostIds={likedPostIds}
            currentUser={currentUser}
            onRequestAuth={openModal}
            isLoading={isLoading}
            isSyncing={isSyncing}
          />
        </div>

        <div className="lg:col-span-4">
          <NeighborhoodSpotlight
            posts={posts}
            selectedIds={selectedIds}
            likedPostIds={likedPostIds}
            onToggleAction={toggleAction}
            onLikePost={handleLikePost}
          />
        </div>
      </div>
    </div>
  );
};
