"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { reverseGeocodeLocation } from "../lib/api-client";

export interface GeoLocationState {
  latitude: number;
  longitude: number;
  cityName: string;
  country: string;
  error: string | null;
  loading: boolean;
  permissionDenied: boolean;
}

const LAST_LOC_KEY = "shwaas_last_location_v1";

export function useGeolocation() {
  const [state, setState] = useState<GeoLocationState>({
    latitude: 28.61,
    longitude: 77.23,
    cityName: "New Delhi",
    country: "India",
    error: null,
    loading: false,
    permissionDenied: false,
  });

  const autoCheckedRef = useRef(false);

  const resolveCoords = useCallback(async (lat: number, lon: number) => {
    let resolvedCity = `${lat.toFixed(2)}, ${lon.toFixed(2)}`;
    let resolvedCountry = "Detected Area";
    try {
      const rev = await reverseGeocodeLocation(lat, lon);
      if (rev?.city_name) resolvedCity = rev.city_name;
      if (rev?.country) resolvedCountry = rev.country;
    } catch {
      // Backend /api/aqi also reverse-geocodes on fetch if needed
    }

    const nextLoc = {
      latitude: lat,
      longitude: lon,
      cityName: resolvedCity,
      country: resolvedCountry,
    };

    try {
      localStorage.setItem(LAST_LOC_KEY, JSON.stringify(nextLoc));
    } catch {
      // Ignore storage errors
    }

    setState({
      ...nextLoc,
      error: null,
      loading: false,
      permissionDenied: false,
    });
  }, []);

  const fallbackApproxByIp = useCallback(async () => {
    try {
      const res = await fetch("https://get.geojs.io/v1/ip/geo.json");
      if (!res.ok) return false;
      const data = (await res.json()) as {
        latitude?: string;
        longitude?: string;
        city?: string;
        country?: string;
      };
      const lat = Number(data.latitude);
      const lon = Number(data.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;

      const nextLoc = {
        latitude: lat,
        longitude: lon,
        cityName: data.city?.trim() || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
        country: data.country?.trim() || "Detected Area",
      };
      try {
        localStorage.setItem(LAST_LOC_KEY, JSON.stringify(nextLoc));
      } catch {
        // Ignore storage errors
      }
      setState({
        ...nextLoc,
        error: null,
        loading: false,
        permissionDenied: false,
      });
      return true;
    } catch {
      return false;
    }
  }, []);

  const requestLocation = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setState((prev) => ({
        ...prev,
        loading: true,
        error: null,
        permissionDenied: false,
      }));
      fallbackApproxByIp().then((ok) => {
        if (!ok) {
          setState((prev) => ({
            ...prev,
            loading: false,
            error: "Location services unavailable. Search or pick your city below.",
            permissionDenied: false,
          }));
        }
      });
      return;
    }

    setState((prev) => ({ ...prev, loading: true, error: null, permissionDenied: false }));

    const handleFinalFailure = async (err: GeolocationPositionError) => {
      if (err.code === 1) {
        setState((prev) => ({
          ...prev,
          loading: false,
          error: "Location permission denied. Search and pick your city manually.",
          permissionDenied: true,
        }));
        return;
      }

      const ok = await fallbackApproxByIp();
      if (!ok) {
        setState((prev) => ({
          ...prev,
          loading: false,
          error:
            "Could not detect your approximate location right now. Pick or search a city below.",
          permissionDenied: false,
        }));
      }
    };

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolveCoords(position.coords.latitude, position.coords.longitude);
      },
      (err) => {
        if (err.code === 1) {
          handleFinalFailure(err);
          return;
        }
        navigator.geolocation.getCurrentPosition(
          (pos) => resolveCoords(pos.coords.latitude, pos.coords.longitude),
          (retryErr) => {
            handleFinalFailure(retryErr);
          },
          { timeout: 12000, enableHighAccuracy: false, maximumAge: Infinity }
        );
      },
      { timeout: 10000, enableHighAccuracy: false, maximumAge: 300000 }
    );
  }, [resolveCoords, fallbackApproxByIp]);

  const setManualLocation = useCallback((lat: number, lon: number, name: string, country = "") => {
    const nextLoc = {
      latitude: lat,
      longitude: lon,
      cityName: name,
      country,
    };
    try {
      localStorage.setItem(LAST_LOC_KEY, JSON.stringify(nextLoc));
    } catch {
      // Ignore storage errors
    }
    setState({
      ...nextLoc,
      error: null,
      loading: false,
      permissionDenied: false,
    });
  }, []);

  useEffect(() => {
    if (autoCheckedRef.current) return;
    autoCheckedRef.current = true;

    let hasSaved = false;
    try {
      const saved = localStorage.getItem(LAST_LOC_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (
          typeof parsed?.latitude === "number" &&
          typeof parsed?.longitude === "number" &&
          parsed?.cityName
        ) {
          hasSaved = true;
          setState((prev) => ({
            ...prev,
            latitude: parsed.latitude,
            longitude: parsed.longitude,
            cityName: parsed.cityName,
            country: parsed.country || "",
          }));
        }
      }
    } catch {
      // Ignore storage errors
    }

    if (!hasSaved && typeof navigator !== "undefined" && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: "geolocation" as PermissionName })
        .then((perm) => {
          if (perm.state === "granted") {
            requestLocation();
          }
        })
        .catch(() => {});
    }
  }, [requestLocation]);

  return {
    ...state,
    requestLocation,
    setManualLocation,
  };
}
