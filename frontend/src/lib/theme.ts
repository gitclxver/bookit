"use client";

import { useSyncExternalStore } from "react";
import type { Theme } from "@/types/api";

const THEME_KEY = "bookit_theme";
const THEME_EVENT = "bookit-theme-change";
const BAR_COLORS = { light: "#f8f6fc", dark: "#120b26" };

export const THEME_SCRIPT = `try{if(localStorage.getItem("${THEME_KEY}")==="dark")document.documentElement.dataset.theme="dark"}catch{}`;

function readTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function paint(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", BAR_COLORS[theme]);
  window.dispatchEvent(new Event(THEME_EVENT));
}

export function applyTheme(theme?: Theme | null) {
  if (!theme) return;
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
  }
  paint(theme);
}

const LIQUID = { points: 180, frames: 32, toDark: 1600, toLight: 1100 };
const LIQUID_MOBILE = { points: 90, frames: 20, toDark: 1300, toLight: 950 };

function liquidFrames(
  x: number,
  y: number,
  radius: number,
  { points: pointCount, frames: frameCount }: typeof LIQUID,
) {
  const phase = Math.random() * Math.PI * 2;
  return Array.from({ length: frameCount + 1 }, (_, frame) => {
    const progress = frame / frameCount;
    const points = Array.from({ length: pointCount }, (_, point) => {
      const angle = (point / pointCount) * Math.PI * 2;
      const drag =
        0.5 +
        0.3 * Math.sin(angle * 6 + phase + progress * 2.5) +
        0.15 * Math.sin(angle * 11 - phase - progress * 4) +
        0.05 * Math.sin(angle * 17 + phase * 2);
      const flow = Math.min(1, Math.max(0, progress * 1.16 - drag * 0.16));
      const reach = radius * 1.02 * flow * flow * (3 - 2 * flow);
      return `${(x + Math.cos(angle) * reach).toFixed(1)}px ${(y + Math.sin(angle) * reach).toFixed(1)}px`;
    });
    return `polygon(${points.join(",")})`;
  });
}

let shift: ViewTransition | null = null;

export function warpTheme(theme: Theme, source: Element) {
  if (
    !document.startViewTransition ||
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  ) {
    applyTheme(theme);
    return;
  }

  const root = document.documentElement;
  const box = source.getBoundingClientRect();
  const x = box.left + box.width / 2;
  const y = box.top + box.height / 2;
  const radius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y),
  );
  const liquid = window.matchMedia("(max-width: 767px), (pointer: coarse)")
    .matches
    ? LIQUID_MOBILE
    : LIQUID;
  const toDark = theme === "dark";

  root.dataset.warp = theme;
  const current = document.startViewTransition(() => applyTheme(theme));
  shift = current;
  let warp: Animation | undefined;

  current.ready
    .then(() => {
      const frames = liquidFrames(x, y, radius, liquid);
      if (!toDark) frames.reverse();
      warp = root.animate(
        { clipPath: frames },
        {
          duration: toDark ? liquid.toDark : liquid.toLight,
          easing: "linear",
          fill: "both",
          pseudoElement: `::view-transition-${toDark ? "new" : "old"}(root)`,
        },
      );
    })
    .catch(() => null);

  current.finished
    .catch(() => null)
    .finally(() => {
      warp?.cancel();
      if (shift !== current) return;
      shift = null;
      delete root.dataset.warp;
    });
}

function subscribe(callback: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === THEME_KEY && event.newValue)
      paint(event.newValue === "dark" ? "dark" : "light");
  };
  window.addEventListener(THEME_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(THEME_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, readTheme, () => "light");
}
