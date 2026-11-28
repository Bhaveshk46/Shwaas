import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { AqiCard } from "../components/aqi/AqiCard";
import { ForecastBar } from "../components/aqi/ForecastBar";
import { AirQualitySnapshot } from "../types";
import { I18nProvider } from "../hooks/useI18n";
import * as apiClient from "../lib/api-client";

vi.mock("../lib/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api-client")>();
  return {
    ...actual,
    searchCities: vi.fn(),
  };
});

const mockAqiData: AirQualitySnapshot = {
  latitude: 28.61,
  longitude: 77.23,
  city_name: "New Delhi",
  country: "India",
  timestamp: "2026-11-21T12:00:00",
  aqi_standard: "US EPA Standard (0-500 scale)",
  current_aqi: 185,
  category: "Unhealthy",
  pm25: 120.5,
  pm10: 195.0,
  dominant_pollutant: "PM2.5",
  meta: {
    category: "Unhealthy",
    min_aqi: 151,
    max_aqi: 200,
    color_token: "aqi-unhealthy",
    icon_name: "Mask",
    health_headline: "Everyone may begin to experience health effects",
    general_guidance: "Wear a well-fitted N95 mask outside.",
    vulnerable_guidance: "Sensitive groups should avoid outdoor exertion.",
  },
  best_window_today: {
    start_time: "13:00",
    end_time: "15:30",
    expected_aqi: 95,
    recommendation: "Solar mixing layer expansion relieves ground smog.",
  },
  hourly_forecast: [],
  daily_forecast: [],
  is_cached: false,
  is_fallback: false,
};

describe("AqiCard Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(apiClient.searchCities).mockResolvedValue([]);
  });

  it("renders city name, current AQI, and US EPA scale standard label", () => {
    render(
      <I18nProvider>
        <AqiCard
          aqiData={mockAqiData}
          onSearchCity={vi.fn()}
          onLocateMe={vi.fn()}
          loading={false}
          permissionDenied={false}
        />
      </I18nProvider>
    );

    expect(screen.getByRole("heading", { name: /New Delhi/i })).toBeInTheDocument();
    expect(screen.getByText("185")).toBeInTheDocument();
    expect(screen.getByText("Unhealthy")).toBeInTheDocument();
    expect(screen.getByText(/US Air Quality Scale/i)).toBeInTheDocument();
    expect(screen.getByText("120.5")).toBeInTheDocument();
    expect(screen.getByText("195")).toBeInTheDocument();
  });

  it("displays the best safe activity window", () => {
    render(
      <I18nProvider>
        <AqiCard
          aqiData={mockAqiData}
          onSearchCity={vi.fn()}
          onLocateMe={vi.fn()}
          loading={false}
          permissionDenied={false}
        />
      </I18nProvider>
    );

    expect(screen.getByText("13:00 – 15:30")).toBeInTheDocument();
    expect(screen.getByText(/Cleanest afternoon window/i)).toBeInTheDocument();
  });

  it("triggers search on form submission", () => {
    const handleSearch = vi.fn();
    render(
      <I18nProvider>
        <AqiCard
          aqiData={mockAqiData}
          onSearchCity={handleSearch}
          onLocateMe={vi.fn()}
          loading={false}
          permissionDenied={false}
        />
      </I18nProvider>
    );

    const input = screen.getByPlaceholderText(/Type a city/i);
    fireEvent.change(input, { target: { value: "Mumbai" } });
    fireEvent.click(screen.getByText("Go"));

    expect(handleSearch).toHaveBeenCalledWith("Mumbai");
  });

  it("displays predictive autocomplete suggestions as user types and renders frequent searches", async () => {
    const handleSelectLocation = vi.fn();
    vi.mocked(apiClient.searchCities).mockResolvedValue([
      {
        name: "Panvel",
        admin1: "Maharashtra",
        country: "India",
        latitude: 18.99,
        longitude: 73.11,
      },
      {
        name: "Panipat",
        admin1: "Haryana",
        country: "India",
        latitude: 29.39,
        longitude: 76.96,
      },
    ]);

    render(
      <I18nProvider>
        <AqiCard
          aqiData={mockAqiData}
          onSearchCity={vi.fn()}
          onSelectLocation={handleSelectLocation}
          frequentCities={[
            {
              name: "Panvel",
              country: "India",
              latitude: 18.99,
              longitude: 73.11,
              count: 4,
              lastUsed: 1000,
            },
          ]}
          onLocateMe={vi.fn()}
          loading={false}
          permissionDenied={false}
        />
      </I18nProvider>
    );

    // Frequent places render dynamically instead of static presets
    expect(screen.getByText(/Your frequent places:/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Panvel" })).toBeInTheDocument();

    // Typing triggers predictive suggestions listbox
    const input = screen.getByPlaceholderText(/Type a city/i);
    fireEvent.change(input, { target: { value: "Pan" } });

    await waitFor(() => {
      expect(apiClient.searchCities).toHaveBeenCalledWith("Pan", 7);
    });
    expect(await screen.findByText(/Maharashtra, India/i)).toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole("option", { name: /Panvel/i }).querySelector("button")!);
    expect(handleSelectLocation).toHaveBeenCalledWith({
      latitude: 18.99,
      longitude: 73.11,
      name: "Panvel",
      country: "India",
    });

    // Clicking frequent search chip triggers onSelectLocation directly
    fireEvent.click(screen.getByRole("button", { name: "Panvel" }));
    expect(handleSelectLocation).toHaveBeenCalledTimes(2);
  });

  it("handles keyboard navigation, GPS button click, and renders ForecastBar", () => {
    const handleLocate = vi.fn();
    render(
      <I18nProvider>
        <AqiCard
          aqiData={{ ...mockAqiData, data_source: "WAQI Government Ground Station" }}
          onSearchCity={vi.fn()}
          onLocateMe={handleLocate}
          loading={false}
          permissionDenied={true}
        />
        <ForecastBar
          hourly={[
            { time: "2026-11-28T10:00", aqi: 180, pm25: 110, pm10: 150, is_safe_window: false },
            { time: "2026-11-28T13:00", aqi: 90, pm25: 30, pm10: 55, is_safe_window: true },
          ]}
          daily={[
            {
              date: "2026-11-28",
              avg_aqi: 150,
              max_aqi: 190,
              dominant_category: "Unhealthy for Sensitive Groups",
            },
            {
              date: "2026-11-29",
              avg_aqi: 130,
              max_aqi: 160,
              dominant_category: "Unhealthy for Sensitive Groups",
            },
            { date: "2026-11-30", avg_aqi: 95, max_aqi: 110, dominant_category: "Moderate" },
          ]}
        />
      </I18nProvider>
    );

    expect(screen.getByText(/Gov\. Station/i)).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Detect Location" }));
    expect(handleLocate).toHaveBeenCalledTimes(1);

    expect(screen.getByText("10:00")).toBeInTheDocument();
    expect(screen.getByText("Safe")).toBeInTheDocument();
    expect(screen.getByText("Today")).toBeInTheDocument();
    expect(screen.getByText("Tomorrow")).toBeInTheDocument();
  });

  it("renders all AQI severity bands and handles autocomplete keyboard navigation", async () => {
    const onSelect = vi.fn();
    vi.mocked(apiClient.searchCities).mockResolvedValue([
      { name: "Pune", admin1: "Maharashtra", country: "India", latitude: 18.52, longitude: 73.86 },
      { name: "Puri", admin1: "Odisha", country: "India", latitude: 19.81, longitude: 85.83 },
    ]);

    const bands: Array<[AirQualitySnapshot["category"], number]> = [
      ["Good", 35],
      ["Moderate", 75],
      ["Unhealthy for Sensitive Groups", 125],
      ["Very Unhealthy", 240],
      ["Hazardous", 360],
    ];

    for (const [category, current_aqi] of bands) {
      const { unmount } = render(
        <I18nProvider>
          <AqiCard
            aqiData={{ ...mockAqiData, category, current_aqi }}
            onSearchCity={vi.fn()}
            onLocateMe={vi.fn()}
            loading={false}
            permissionDenied={false}
          />
        </I18nProvider>
      );
      expect(screen.getByText(String(current_aqi))).toBeInTheDocument();
      unmount();
    }

    render(
      <I18nProvider>
        <AqiCard
          aqiData={mockAqiData}
          onSearchCity={vi.fn()}
          onSelectLocation={onSelect}
          onLocateMe={vi.fn()}
          loading={false}
          permissionDenied={false}
        />
      </I18nProvider>
    );

    const input = screen.getByPlaceholderText(/Type a city/i);
    fireEvent.change(input, { target: { value: "Pu" } });
    expect(await screen.findByText("Pune")).toBeInTheDocument();

    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowUp" });
    fireEvent.keyDown(input, { key: "Escape" });
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.submit(input.closest("form")!);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ name: "Puri", country: "India" })
    );
  });

  it("toggles between US AQI and India CPCB NAQI in AqiCard and ForecastBar", () => {
    render(
      <I18nProvider>
        <AqiCard
          aqiData={{
            ...mockAqiData,
            india_naqi: 298,
            india_naqi_category: "Poor",
          }}
          onSearchCity={vi.fn()}
          onLocateMe={vi.fn()}
          loading={false}
          permissionDenied={false}
        />
        <ForecastBar
          hourly={[
            {
              time: "2026-11-28T10:00",
              aqi: 180,
              india_naqi: 270,
              pm25: 110,
              pm10: 150,
              is_safe_window: false,
            },
          ]}
          daily={[
            {
              date: "2026-11-28",
              avg_aqi: 150,
              max_aqi: 190,
              avg_india_naqi: 245,
              max_india_naqi: 310,
              dominant_category: "Unhealthy for Sensitive Groups",
            },
          ]}
        />
      </I18nProvider>
    );

    expect(screen.getByText("185")).toBeInTheDocument();
    expect(screen.getByText(/AQI 150/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "India NAQI" }));
    expect(screen.getByText("298")).toBeInTheDocument();
    expect(screen.getByText(/CPCB: Poor \(US 185\)/i)).toBeInTheDocument();
    expect(screen.getByText("270")).toBeInTheDocument();
    expect(screen.getByText(/NAQI 245/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "US AQI" }));
    expect(screen.getByText("185")).toBeInTheDocument();
  });

  it("renders visible locating/loading indicator and distinguishes coarse signal errors from denial", () => {
    render(
      <I18nProvider>
        <AqiCard
          aqiData={mockAqiData}
          onSearchCity={vi.fn()}
          onLocateMe={vi.fn()}
          loading={true}
          locating={true}
          geoError="Could not detect your approximate location right now."
          permissionDenied={false}
        />
      </I18nProvider>
    );

    expect(screen.getByText(/Detecting your approximate location/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Could not detect your approximate location right now/i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Location access is off/i)).not.toBeInTheDocument();
  });
});
