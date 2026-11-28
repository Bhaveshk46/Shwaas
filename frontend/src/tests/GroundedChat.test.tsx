import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { GroundedChat } from "../components/chat/GroundedChat";
import { I18nProvider } from "../hooks/useI18n";
import * as apiClient from "../lib/api-client";

vi.mock("../lib/api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/api-client")>();
  return {
    ...actual,
    streamChatMessage: vi.fn(),
  };
});

describe("GroundedChat Streaming Assistant", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("opens chat popover, streams reply chunks, displays safety disclaimer, and closes on Escape", async () => {
    vi.mocked(apiClient.streamChatMessage).mockImplementation(
      async (_msg, _aqi, _city, _lang, _summary, onChunk) => {
        onChunk("Wear a snug ");
        onChunk("Wear a snug N95 mask.");
        return {
          reply: "Wear a snug N95 mask.",
          suggested_followups: [],
          safety_disclaimer_triggered: true,
          model_used: "gemini-2.5-flash",
        };
      }
    );

    render(
      <I18nProvider>
        <GroundedChat currentAqi={210} cityName="Delhi" householdSummary="Kids, Asthma" />
      </I18nProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Open Shwaas assistant/i }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Which mask should I wear\?/i }));

    await waitFor(() => {
      expect(apiClient.streamChatMessage).toHaveBeenCalledWith(
        "Which mask should I wear?",
        210,
        "Delhi",
        "en",
        "Kids, Asthma",
        expect.any(Function)
      );
    });

    expect(await screen.findByText("Wear a snug N95 mask.")).toBeInTheDocument();
    expect(screen.getByText(/General guidance only, not medical advice\./i)).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });
});
