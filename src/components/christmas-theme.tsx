"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Snowflake, Sparkles, TreePine, X } from "lucide-react";
import { ChristmasThemeHint } from "@/components/christmas-theme-hint";
import { isChristmasPeriod } from "@/lib/christmas-period";

type Option = "theme" | "flakes" | "drift";
const eventName = "christmas-preferences";
const defaults = "0000";

function enabled(option: Option) {
  try {
    const stored = localStorage.getItem(`evc-christmas-${option}`);
    return option === "flakes" ? stored === "on" : stored !== "off";
  } catch {
    return option !== "flakes";
  }
}

function snapshot() {
  return [isChristmasPeriod(), enabled("theme"), enabled("flakes"), enabled("drift")]
    .map(Number)
    .join("");
}

function subscribe(listener: () => void) {
  window.addEventListener(eventName, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(eventName, listener);
    window.removeEventListener("storage", listener);
  };
}

function useChristmasPreferences() {
  return useSyncExternalStore(subscribe, snapshot, () => defaults)
    .split("")
    .map((value) => value === "1");
}

export function useChristmasAppearance() {
  const [available, theme] = useChristmasPreferences();
  return available && theme;
}

function applyAppearance(active: boolean) {
  const root = document.documentElement;
  if (active) root.dataset.season = "christmas";
  else delete root.dataset.season;
}

/** Hat timing: drop finishes during the reveal, lift takes 1.3s. */
const HAT_ARRIVAL_MS = 6000;
const HAT_LIFT_MS = 1300;
let revealVersion = 0;

function reveal(active: boolean) {
  const root = document.documentElement;
  const logo = Array.from(
    document.querySelectorAll<HTMLElement>("header[data-christmas-header] img")
  ).find((image) => image.getBoundingClientRect().width > 0);
  const bounds = logo?.getBoundingClientRect();
  root.style.setProperty(
    "--christmas-origin",
    bounds ? `${bounds.left + bounds.width / 2}px ${bounds.top + bounds.height / 2}px` : "50% 0%"
  );
  const version = ++revealVersion;
  root.classList.remove("christmas-arriving", "christmas-departing");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    applyAppearance(active);
    return;
  }
  // On the way out the header hat gets its own view-transition layer, so it
  // stays on above the shrinking look and lifts off near the end (CSS:
  // ::view-transition-old(christmas-hat)) instead of leaving first.
  let liftingHat: HTMLElement | undefined;
  const spread = () => {
    if (!document.startViewTransition) {
      applyAppearance(active);
      root.classList.remove("christmas-departing");
      return;
    }
    root.dataset.christmasTransition = active ? "enter" : "exit";
    const transition = document.startViewTransition(() => applyAppearance(active));
    const cleanup = () => {
      liftingHat?.style.removeProperty("view-transition-name");
      if (version !== revealVersion) return;
      delete root.dataset.christmasTransition;
      root.classList.remove("christmas-departing");
    };
    void transition.finished.then(cleanup, cleanup);
  };
  if (active) {
    // The look spreads from the logo and the hat drops on.
    root.classList.add("christmas-arriving");
    window.setTimeout(() => {
      if (version === revealVersion) root.classList.remove("christmas-arriving");
    }, HAT_ARRIVAL_MS);
    spread();
    return;
  }
  if ("startViewTransition" in document) {
    // Reverse: the look shrinks back into the logo with the hat still on; the
    // hat lifts off as it closes.
    liftingHat = Array.from(
      document.querySelectorAll<HTMLElement>("header[data-christmas-header] .christmas-hat")
    ).find((hat) => hat.getBoundingClientRect().width > 0);
    liftingHat?.style.setProperty("view-transition-name", "christmas-hat");
    spread();
    return;
  }
  // No view transitions: lift the hat, then switch.
  root.classList.add("christmas-departing");
  window.setTimeout(() => {
    if (version === revealVersion) spread();
  }, HAT_LIFT_MS);
}

/**
 * Santa hat perched over the EVC 3D mark on the header logo, as its own layer
 * so it can drop on and lift off with the seasonal reveal. CSS shows it only
 * while html[data-season="christmas"] is set.
 */
export function ChristmasLogoHat() {
  return (
    <span aria-hidden className="christmas-hat">
      <svg viewBox="0 0 64 46" fill="none" className="h-full w-full drop-shadow-[0_2px_4px_rgba(0,0,0,0.28)]">
        <path
          d="M12 34C15 17 28 7 44 10C51 11.5 55.5 16.5 57.5 23.5C50 20 43.5 22 39 27C31 24 21 26.5 12 34Z"
          fill="#C8161F"
        />
        <path
          d="M17 31.5C21 18.5 31 11.5 43.5 13C35 15.5 27.5 21 23 29.5L17 31.5Z"
          fill="#E53935"
          opacity="0.55"
        />
        <circle cx="57" cy="24.5" r="5.5" fill="#F8FAFC" />
        <rect x="8" y="30" width="36" height="9.5" rx="4.75" transform="rotate(-6 8 30)" fill="#F8FAFC" />
      </svg>
    </span>
  );
}

/** Matches the christmas-greet-out animation in globals.css. */
const GREETING_EXIT_MS = 700;

export function ChristmasTheme() {
  const [available, theme, flakes, drift] = useChristmasPreferences();
  const wasAvailable = useRef(false);
  const [greeting, setGreeting] = useState(false);
  const [greetingLeaving, setGreetingLeaving] = useState(false);
  const [hint, setHint] = useState(false);
  const closeHint = useCallback(() => setHint(false), []);
  // Slides back up and out like a notification, then unmounts.
  const closeGreeting = useCallback(() => {
    setGreetingLeaving(true);
    window.setTimeout(() => {
      setGreeting(false);
      setGreetingLeaving(false);
      // Then point at the theme button so people know where to switch it off.
      setHint(true);
    }, GREETING_EXIT_MS);
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => window.dispatchEvent(new Event(eventName)), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.christmasSnow = flakes ? (drift ? "drift" : "still") : "off";
  }, [flakes, drift]);

  useEffect(() => {
    const active = available && theme;
    const wasActive = document.documentElement.dataset.season === "christmas";
    const firstInSeason = available && !wasAvailable.current;
    wasAvailable.current = available;
    if (active === wasActive) return;
    const replay = new URLSearchParams(location.search).get("season-intro") === "1";
    if (active && firstInSeason && !replay) {
      try {
        const now = new Date();
        const seasonYear = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
        const key = `evc-christmas-reveal-${seasonYear}`;
        if (localStorage.getItem(key) && !wasActive) {
          applyAppearance(active);
          return;
        }
        localStorage.setItem(key, "1");
      } catch {
        // The reveal still works when storage is unavailable.
      }
    }
    const revealTimer = window.setTimeout(
      () => reveal(active),
      active && firstInSeason ? 1200 : 0
    );
    if (!active || !firstInSeason) {
      return () => window.clearTimeout(revealTimer);
    }
    const greetingTimer = window.setTimeout(() => setGreeting(true), 4200); // 3 s into the reveal, once it has passed the top
    const dismissTimer = window.setTimeout(closeGreeting, 11200);
    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(greetingTimer);
      window.clearTimeout(dismissTimer);
    };
  }, [available, theme, closeGreeting]);

  if (!available || !theme) return null;
  if (hint) return <ChristmasThemeHint onDone={closeHint} />;
  if (!greeting) return null;
  return (
    <div
      className="christmas-greeting"
      role="status"
      data-leaving={greetingLeaving || undefined}
    >
      <Snowflake className="christmas-greeting-icon" aria-hidden />
      <span>Season&apos;s greetings from EVC</span>
      <button
        type="button"
        aria-label="Dismiss greeting"
        title="Dismiss greeting"
        onClick={closeGreeting}
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  );
}

/** True in the season: the theme menu widens for the Christmas switches. */
export function useChristmasMenuAvailable() {
  const [available] = useChristmasPreferences();
  return available;
}

/**
 * Christmas switches in the theme menu.
 */
export function ChristmasThemeOptions({ closeMenu }: { closeMenu: () => void }) {
  const [available, theme, flakes, drift] = useChristmasPreferences();
  if (!available) return null;
  const options = [
    { key: "theme", label: "Christmas theme", Icon: TreePine, checked: theme, disabled: false },
    {
      key: "flakes",
      label: "Snowflakes",
      Icon: Snowflake,
      checked: theme && flakes,
      disabled: !theme,
    },
    {
      key: "drift",
      label: "Drifting",
      Icon: Sparkles,
      checked: theme && flakes && drift,
      disabled: !theme || !flakes,
    },
  ] as const;

  return (
    <div className="mt-1.5 border-t border-line pt-1.5" role="group" aria-label="Christmas">
      <p className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold text-muted">Christmas</p>
      {options.map(({ key, label, Icon, checked, disabled }) => (
        <button
          key={key}
          type="button"
          role="switch"
          aria-checked={checked}
          disabled={disabled}
          className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left text-[13px] text-foreground transition-colors hover:bg-chip focus-visible:outline-2 focus-visible:outline-glow disabled:cursor-not-allowed disabled:text-subtle disabled:hover:bg-transparent"
          onClick={() => {
            try {
              window.localStorage.setItem(`evc-christmas-${key}`, checked ? "off" : "on");
            } catch {
              return;
            }
            if (key === "theme") closeMenu();
            window.dispatchEvent(new Event(eventName));
          }}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-glow/10 text-accent">
            <Icon className="h-3.5 w-3.5" aria-hidden />
          </span>
          <span className="flex-1">{label}</span>
          <span
            aria-hidden
            className={`inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors duration-300 ${checked ? "bg-brand" : "bg-line-strong"} ${disabled ? "opacity-50" : ""}`}
          >
            <span
              className={`block h-5 w-5 rounded-full bg-white shadow-lg transition-transform duration-300 ${checked ? "translate-x-5" : "translate-x-0"}`}
            />
          </span>
        </button>
      ))}
    </div>
  );
}
