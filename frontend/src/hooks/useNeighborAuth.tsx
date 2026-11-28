"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import {
  AuthSessionResponse,
  ContributionSummary,
  NeighborUser,
  fetchMyProfile,
  getStoredAuthToken,
  logoutAccount,
} from "../lib/api-client";

interface NeighborAuthContextValue {
  user: NeighborUser | null;
  contributions: ContributionSummary | null;
  isModalOpen: boolean;
  openModal: () => void;
  closeModal: () => void;
  applySession: (session: AuthSessionResponse) => void;
  setUserAndContributions: (user: NeighborUser, contributions: ContributionSummary) => void;
  refreshProfile: () => Promise<void>;
  logout: () => Promise<void>;
}

const NeighborAuthContext = createContext<NeighborAuthContextValue>({
  user: null,
  contributions: null,
  isModalOpen: false,
  openModal: () => {},
  closeModal: () => {},
  applySession: () => {},
  setUserAndContributions: () => {},
  refreshProfile: async () => {},
  logout: async () => {},
});

export function NeighborAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<NeighborUser | null>(null);
  const [contributions, setContributions] = useState<ContributionSummary | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const refreshProfile = useCallback(async (retryAttempt = 0) => {
    if (!getStoredAuthToken()) return;
    try {
      const res = await fetchMyProfile();
      setUser(res.user);
      setContributions(res.contributions);
    } catch {
      // Keep stored session on transient network errors & retry once
      if (getStoredAuthToken() && retryAttempt < 2) {
        window.setTimeout(() => {
          refreshProfile(retryAttempt + 1);
        }, 2000);
      } else {
        setUser(null);
        setContributions(null);
      }
    }
  }, []);

  useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  const applySession = useCallback((session: AuthSessionResponse) => {
    setUser(session.user);
    setContributions(session.contributions);
  }, []);

  const setUserAndContributions = useCallback(
    (nextUser: NeighborUser, nextContributions: ContributionSummary) => {
      setUser(nextUser);
      setContributions(nextContributions);
    },
    []
  );

  const logout = useCallback(async () => {
    await logoutAccount();
    setUser(null);
    setContributions(null);
  }, []);

  return (
    <NeighborAuthContext.Provider
      value={{
        user,
        contributions,
        isModalOpen,
        openModal: () => setIsModalOpen(true),
        closeModal: () => setIsModalOpen(false),
        applySession,
        setUserAndContributions,
        refreshProfile,
        logout,
      }}
    >
      {children}
    </NeighborAuthContext.Provider>
  );
}

export function useNeighborAuth(): NeighborAuthContextValue {
  return useContext(NeighborAuthContext);
}
