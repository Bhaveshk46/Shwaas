import { ContributionSummary, NeighborUser, resolveBackendMediaUrl } from "../../lib/api-client";

export const CLEAN_AIR_QUOTES = [
  "Clean air starts on one street — thank you for showing what daily care looks like.",
  "Every shared ride, smoke-free corner, and small swap adds breathable mornings for our kids.",
  "Neighbors inspiring neighbors is how entire cities turn the tide on winter smog.",
  "Consistency beats perfection: one small clean-air step every day builds lasting change.",
];

const HEATMAP_FILLS: Record<number, string> = {
  0: "rgba(255, 255, 255, 0.10)",
  1: "#7DD3FC",
  2: "#45B4ED",
  3: "#0769B5",
  4: "#22C55E",
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "N";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function loadImageSafe(src: string, crossOrigin = true): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = "anonymous";
    const timer = window.setTimeout(() => resolve(null), 3000);
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = "";
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function generateImpactCardPng(
  user: NeighborUser,
  contributions: ContributionSummary,
  quote: string
): Promise<{ blob: Blob; dataUrl: string }> {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 675;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas rendering is unavailable in this browser.");
  }

  // Background navy gradient
  const bg = ctx.createLinearGradient(0, 0, 1200, 675);
  bg.addColorStop(0, "#00153C");
  bg.addColorStop(0.55, "#013877");
  bg.addColorStop(1, "#05214C");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 675);

  // Ambient glow accents
  const glowBlue = ctx.createRadialGradient(180, 130, 10, 180, 130, 400);
  glowBlue.addColorStop(0, "rgba(69, 180, 237, 0.28)");
  glowBlue.addColorStop(1, "rgba(69, 180, 237, 0)");
  ctx.fillStyle = glowBlue;
  ctx.fillRect(0, 0, 1200, 675);

  const glowWarm = ctx.createRadialGradient(1040, 120, 10, 1040, 120, 340);
  glowWarm.addColorStop(0, "rgba(253, 139, 2, 0.18)");
  glowWarm.addColorStop(1, "rgba(253, 139, 2, 0)");
  ctx.fillStyle = glowWarm;
  ctx.fillRect(0, 0, 1200, 675);

  // Outer card frame
  ctx.fillStyle = "rgba(8, 22, 50, 0.45)";
  ctx.strokeStyle = "rgba(125, 211, 252, 0.24)";
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 36, 36, 1128, 603, 28);
  ctx.fill();
  ctx.stroke();

  // Top-left: Cartoon Avatar or Uploaded Photo + Neighbor Details
  const avatarX = 76;
  const avatarY = 72;
  const avatarSize = 96;
  const rawAvatar = user.avatar_url || "/avatars/cartoon-1.svg";
  const resolvedAvatar = resolveBackendMediaUrl(rawAvatar);
  const isSameOrigin = rawAvatar.startsWith("/avatars/");
  const avatarImg = resolvedAvatar ? await loadImageSafe(resolvedAvatar, !isSameOrigin) : null;

  ctx.save();
  drawRoundedRect(ctx, avatarX, avatarY, avatarSize, avatarSize, 26);
  ctx.clip();
  if (avatarImg) {
    ctx.drawImage(avatarImg, avatarX, avatarY, avatarSize, avatarSize);
  } else {
    ctx.fillStyle = "#0769B5";
    ctx.fillRect(avatarX, avatarY, avatarSize, avatarSize);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "bold 34px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      getInitials(user.display_name),
      avatarX + avatarSize / 2,
      avatarY + avatarSize / 2
    );
  }
  ctx.restore();

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#F8FAFC";
  ctx.font = "800 34px system-ui, -apple-system, sans-serif";
  ctx.fillText(user.display_name, 194, 112);

  ctx.fillStyle = "#7DD3FC";
  ctx.font = "600 20px system-ui, -apple-system, sans-serif";
  ctx.fillText(`@${user.handle}  •  ${user.area}`, 194, 144);

  if (user.bio) {
    ctx.fillStyle = "#CBD5E1";
    ctx.font = "500 17px system-ui, -apple-system, sans-serif";
    const truncatedBio = user.bio.length > 56 ? `${user.bio.slice(0, 53)}...` : user.bio;
    ctx.fillText(truncatedBio, 194, 172);
  }

  // Top-right corner: Shwaas Branding Lockup
  const logoImg = await loadImageSafe("/Shwaas_Clean_Air_Urban_Logo_dark.png", false);
  if (logoImg) {
    const ratio = logoImg.width / Math.max(1, logoImg.height);
    const h = 44;
    const w = Math.round(h * ratio);
    ctx.drawImage(logoImg, 1124 - w, 72, w, h);
  } else {
    ctx.textAlign = "right";
    ctx.fillStyle = "#F8FAFC";
    ctx.font = "800 26px system-ui, -apple-system, sans-serif";
    ctx.fillText("Shwaas", 1124, 100);
  }
  ctx.textAlign = "right";
  ctx.fillStyle = "#94A3B8";
  ctx.font = "600 15px system-ui, -apple-system, sans-serif";
  ctx.fillText("NEIGHBORHOOD CLEAN AIR CIRCLE", 1124, 136);

  // Left stats column
  ctx.textAlign = "left";
  const stats = [
    { label: "CURRENT STREAK", value: `${contributions.current_streak} days`, color: "#7DD3FC" },
    { label: "ACTIVE DAYS", value: `${contributions.active_days} days`, color: "#F8FAFC" },
    { label: "CONTRIBUTIONS", value: `${contributions.total_actions}`, color: "#F8FAFC" },
    { label: "CO₂ PREVENTED", value: `${contributions.co2_saved_kg} kg`, color: "#4ADE80" },
  ];

  stats.forEach((st, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sx = 76 + col * 205;
    const sy = 248 + row * 104;
    ctx.fillStyle = "#94A3B8";
    ctx.font = "700 14px system-ui, -apple-system, sans-serif";
    ctx.fillText(st.label, sx, sy);

    ctx.fillStyle = st.color;
    ctx.font = "800 34px system-ui, -apple-system, sans-serif";
    ctx.fillText(st.value, sx, sy + 38);
  });

  // Right block: 12-week GitHub-style Contribution Heatmap (clean spacing, zero overlap)
  const chartX = 516;
  const chartY = 206;
  const chartW = 608;
  const chartH = 266;
  ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
  ctx.strokeStyle = "rgba(125, 211, 252, 0.16)";
  ctx.lineWidth = 1.5;
  drawRoundedRect(ctx, chartX, chartY, chartW, chartH, 20);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#E2E8F0";
  ctx.font = "700 17px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText("12-Week Clean Air Chart", chartX + 24, chartY + 34);

  // Legend neatly placed in top-right of chart header (no overlap with heatmap)
  const levels = [0, 1, 2, 3, 4];
  ctx.fillStyle = "#94A3B8";
  ctx.font = "500 13px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "right";
  ctx.fillText("Less", chartX + chartW - 140, chartY + 33);
  levels.forEach((lvl, idx) => {
    ctx.fillStyle = HEATMAP_FILLS[lvl];
    drawRoundedRect(ctx, chartX + chartW - 130 + idx * 17, chartY + 21, 13, 13, 3);
    ctx.fill();
  });
  ctx.fillStyle = "#94A3B8";
  ctx.textAlign = "left";
  ctx.fillText("More", chartX + chartW - 44, chartY + 33);

  const weeks = contributions.weeks || 12;
  const cell = 20;
  const gap = 7;
  const gridWidth = weeks * (cell + gap) - gap;
  const gridOriginX = chartX + Math.round((chartW - gridWidth) / 2) + 12;
  const gridOriginY = chartY + 60;

  // Day labels safely to the left of grid
  const dayLabels = ["", "M", "", "W", "", "F", ""];
  dayLabels.forEach((lbl, r) => {
    if (!lbl) return;
    ctx.fillStyle = "#94A3B8";
    ctx.font = "600 12px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(lbl, gridOriginX - 12, gridOriginY + r * (cell + gap) + 15);
  });

  contributions.grid.slice(0, weeks * 7).forEach((day, idx) => {
    const col = Math.floor(idx / 7);
    const row = idx % 7;
    const cx = gridOriginX + col * (cell + gap);
    const cy = gridOriginY + row * (cell + gap);
    ctx.fillStyle = HEATMAP_FILLS[day.level] || HEATMAP_FILLS[0];
    drawRoundedRect(ctx, cx, cy, cell, cell, 5);
    ctx.fill();
  });

  // Bottom motivational quote banner
  ctx.strokeStyle = "rgba(125, 211, 252, 0.16)";
  ctx.beginPath();
  ctx.moveTo(76, 498);
  ctx.lineTo(1124, 498);
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.fillStyle = "#F8FAFC";
  ctx.font = "600 22px system-ui, -apple-system, sans-serif";
  const quoteLines = wrapLines(ctx, `“${quote}”`, 1020).slice(0, 2);
  quoteLines.forEach((line, idx) => {
    ctx.fillText(line, 76, 542 + idx * 32);
  });

  ctx.fillStyle = "#7DD3FC";
  ctx.font = "600 16px system-ui, -apple-system, sans-serif";
  ctx.fillText("Join our neighborhood circle at Shwaas • Breathe Better Together", 76, 614);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) resolve(b);
      else reject(new Error("Could not encode PNG image."));
    }, "image/png");
  });

  const dataUrl = canvas.toDataURL("image/png");
  return { blob, dataUrl };
}
