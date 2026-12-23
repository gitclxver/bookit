"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { todayInputValue } from "@/lib/format";
import { useAuth } from "@/components/dashboard/auth-provider";
import type { Booking } from "@/types/api";

export const DEMO_BOOKING_ID = -1;

export interface TourStep {
  target?: string;
  title: string;
  text: string;
  action?: string;
}

const STEPS: (TourStep & { href: string })[] = [
  {
    href: "/dashboard",
    title: "Welcome to BookIT",
    text: "This short tour shows you how to get ready for your first booking. It takes about two minutes.",
  },
  {
    href: "/dashboard/settings",
    target: "profile",
    title: "Tell customers who you are",
    text: "Add your business name, location and a short description. Customers see these on your booking page.",
    action: "Edit my profile",
  },
  {
    href: "/dashboard/services",
    target: "add-service",
    title: "Add a service",
    text: "Give it a name, a price and how long it takes. Customers can only book services you add here.",
    action: "Add a service now",
  },
  {
    href: "/dashboard/services",
    target: "discounts",
    title: "Reward bigger bookings",
    text: "Take a percentage off for groups, several sessions or a monthly plan. You can add this once you have a service.",
  },
  {
    href: "/dashboard/availability",
    target: "hours",
    title: "Set your hours",
    text: "Choose the days and times you work. Customers only see open times inside these hours.",
    action: "Set my hours",
  },
  {
    href: "/dashboard/payments",
    target: "payment-method",
    title: "Say how you get paid",
    text: "Add your bank or wallet details so customers know where to send a deposit.",
    action: "Add payment details",
  },
  {
    href: "/dashboard",
    target: "demo-slot",
    title: "See your day",
    text: "Here is a pretend booking on your calendar. Switch between day and week, and tap any booking for its details.",
  },
  {
    href: "/dashboard/bookings",
    target: "demo-booking",
    title: "Confirm bookings",
    text: "New bookings wait here until you confirm them. This pretend one disappears when the tour ends.",
  },
  {
    href: "/dashboard/settings",
    target: "booking-link",
    title: "Share your booking page",
    text: "Copy this link and send it to customers. That is all you need to start taking bookings.",
  },
];

interface TourValue {
  start: () => void;
  withDemo: (bookings: Booking[]) => Booking[];
}

const TourContext = createContext<TourValue | null>(null);

export function useTour() {
  const context = useContext(TourContext);
  if (!context) throw new Error("useTour must be used inside TourProvider");
  return context;
}

function readDone(key: string) {
  try {
    return window.localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

export function TourProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { token, provider } = useAuth();
  const [index, setIndex] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const running = index !== null;
  const pathname = usePathname();

  const doneKey = `bookit_tour_done:${provider?.id}`;

  const go = useCallback(
    (next: number) => {
      setIndex(next);
      setPaused(false);
      router.push(STEPS[next].href);
    },
    [router],
  );

  const start = useCallback(() => go(0), [go]);

  const finish = useCallback(() => {
    try {
      window.localStorage.setItem(doneKey, "1");
    } catch {
    }
    setLeaving(true);
    window.setTimeout(() => {
      setIndex(null);
      setPaused(false);
      setLeaving(false);
    }, FADE_MS);
  }, [doneKey]);

  useEffect(() => {
    if (!token || readDone(doneKey)) return;
    let active = true;
    api
      .services(token)
      .then((services) => {
        if (active && services.length === 0) start();
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [token, doneKey, start]);

  const providerId = provider?.id ?? 0;
  const currency = provider?.currency ?? "NAD";
  const value = useMemo<TourValue>(
    () => ({
      start,
      withDemo: (bookings) =>
        running
          ? [
              {
                id: DEMO_BOOKING_ID,
                reference: "DEMO",
                provider_id: providerId,
                customer_id: 0,
                service_id: 0,
                service_name: "Example appointment",
                customer_name: "Demo Customer",
                customer_phone: null,
                date: todayInputValue(),
                start_time: "10:00:00",
                duration_minutes: 60,
                currency,
                total_price: "250.00",
                deposit_required: "0.00",
                status: "PENDING_CONFIRMATION",
                payment_status: "UNPAID",
                expires_at: null,
                notes: "This is only an example.",
              },
              ...bookings,
            ]
          : bookings,
    }),
    [start, running, providerId, currency],
  );

  return (
    <TourContext.Provider value={value}>
      {children}
      {index !== null && (
        <TourOverlay
          steps={STEPS}
          index={index}
          ready={pathname === STEPS[index].href}
          paused={paused}
          leaving={leaving}
          onGo={go}
          onPause={() => setPaused(true)}
          onFinish={finish}
        />
      )}
    </TourContext.Provider>
  );
}

interface OverlayProps {
  steps: TourStep[];
  index: number;
  ready: boolean;
  paused: boolean;
  leaving: boolean;
  onGo: (index: number) => void;
  onPause: () => void;
  onFinish: () => void;
}

export function TourOverlay(props: OverlayProps) {
  const { steps, index, paused, leaving, onGo, onFinish } = props;

  useEffect(() => {
    document.documentElement.dataset.tour = "on";
    return () => {
      delete document.documentElement.dataset.tour;
    };
  }, []);

  if (!paused) return <Spotlight {...props} />;
  return (
    <div
      className={`fixed inset-x-0 bottom-24 z-[45] flex justify-center px-4 transition duration-250 motion-safe:starting:translate-y-6 starting:opacity-0 lg:bottom-6 ${leaving ? "opacity-0" : ""}`}
    >
      <div className="flex items-center gap-1 rounded-full bg-[#1E1248] p-1.5 text-sm font-semibold text-white shadow-xl">
        <button
          type="button"
          onClick={() => onGo(Math.min(index + 1, steps.length - 1))}
          className="rounded-full bg-blue-600 px-5 py-2.5 hover:bg-blue-700"
        >
          Continue tour
        </button>
        <button
          type="button"
          onClick={onFinish}
          className="rounded-full px-4 py-2.5 text-white/80 hover:text-white"
        >
          End
        </button>
      </div>
    </div>
  );
}

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

const GAP = 12;
const CARD_WIDTH = 360;
const GLIDE_MS = 130;
export const FADE_MS = 250;

function cutOut(box: Box) {
  const left = Math.round(box.left);
  const top = Math.round(box.top);
  const right = Math.round(box.left + box.width);
  const bottom = Math.round(box.top + box.height);
  return `polygon(0 0, 0 100%, ${left}px 100%, ${left}px ${top}px, ${right}px ${top}px, ${right}px ${bottom}px, ${left}px ${bottom}px, ${left}px 100%, 100% 100%, 100% 0)`;
}

const closedBox = (box: Box): Box => ({
  top: box.top + box.height / 2,
  left: box.left + box.width / 2,
  width: 0,
  height: 0,
});

function Spotlight({
  steps,
  index,
  ready,
  leaving,
  onGo,
  onPause,
  onFinish,
}: OverlayProps) {
  const step = steps[index];
  const lastStep = index === steps.length - 1;
  const card = useRef<HTMLDivElement>(null);
  const shade = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const hole = useRef<Box | null>(null);
  const spot = useRef<{ top: number; left: number } | null>(null);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let scrolled = false;
    let last = performance.now();

    const follow = (now: number) => {
      frame = requestAnimationFrame(follow);
      const node = card.current;
      if (!node || !shade.current || !ring.current) return;
      const part = still ? 1 : 1 - Math.exp(-(now - last) / GLIDE_MS);
      last = now;
      const glide = (from: number, to: number) =>
        Math.abs(to - from) < 0.3 ? to : from + (to - from) * part;

      const height = node.offsetHeight;
      const vw = shade.current.offsetWidth;
      const vh = window.innerHeight;
      const width = Math.min(CARD_WIDTH, vw - GAP * 2);
      const element =
        ready && step.target
          ? document.querySelector(`[data-tour="${step.target}"]`)
          : null;

      let place =
        step.target && spot.current
          ? spot.current
          : { top: (vh - height) / 2, left: (vw - width) / 2 };
      let target = hole.current && closedBox(hole.current);

      if (element) {
        if (!scrolled) {
          scrolled = true;
          const y = element.getBoundingClientRect().top + window.scrollY;
          window.scrollTo({
            top: Math.max(0, y - 96),
            behavior: still ? "auto" : "smooth",
          });
        }
        const rect = element.getBoundingClientRect();
        const shown = Math.min(
          rect.height,
          Math.max(48, vh - rect.top - height - GAP * 3),
        );
        target = {
          top: rect.top - 6,
          left: rect.left - 6,
          width: rect.width + 12,
          height: shown + 12,
        };
        const below = target.top + target.height + GAP;
        const above = target.top - height - GAP;
        place = {
          top:
            below + height <= vh - GAP
              ? below
              : above >= GAP
                ? above
                : vh - height - GAP,
          left: Math.min(Math.max(rect.left, GAP), vw - width - GAP),
        };
        if (!hole.current || hole.current.width < 1) {
          hole.current = closedBox(target);
        }
      }

      const from = hole.current;
      if (from && target) {
        hole.current = {
          top: glide(from.top, target.top),
          left: glide(from.left, target.left),
          width: glide(from.width, target.width),
          height: glide(from.height, target.height),
        };
      }
      const box = hole.current;
      const open = box !== null && box.width >= 1;
      shade.current.style.clipPath = open ? cutOut(box) : "";
      ring.current.style.opacity = open ? "1" : "0";
      if (open) {
        for (const side of ["top", "left", "width", "height"] as const) {
          ring.current.style[side] = `${box[side]}px`;
        }
      }

      spot.current = spot.current
        ? {
            top: glide(spot.current.top, place.top),
            left: glide(spot.current.left, place.left),
          }
        : place;
      node.style.transform = `translate(${spot.current.left}px, ${spot.current.top}px)`;
      node.style.visibility = "visible";
    };
    frame = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(frame);
  }, [ready, step.target]);

  useEffect(() => {
    card.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onFinish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onFinish, index]);

  return (
    <div
      className={`fixed inset-0 z-[60] transition-opacity duration-250 starting:opacity-0 ${leaving ? "pointer-events-none opacity-0" : ""}`}
    >
      <div
        ref={shade}
        aria-hidden
        className="absolute inset-0 bg-[#1E1248]/60"
      />
      <div
        ref={ring}
        aria-hidden
        className="pointer-events-none absolute rounded-xl opacity-0 ring-4 ring-[#F0B6E4]"
      />
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        tabIndex={-1}
        style={{ width: `min(${CARD_WIDTH}px, calc(100vw - ${GAP * 2}px))` }}
        className="invisible absolute left-0 top-0 rounded-3xl bg-white p-5 shadow-2xl outline-none"
      >
        <div className="flex items-center justify-between gap-3">
          <div aria-hidden className="flex gap-1">
            {steps.map((item, i) => (
              <span
                key={item.title}
                className={`h-1.5 rounded-full transition-all duration-500 ${i === index ? "w-5 bg-blue-600" : i < index ? "w-1.5 bg-blue-400" : "w-1.5 bg-blue-200"}`}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={onFinish}
            className="-m-2 p-2 text-xs font-semibold text-slate-500 hover:text-slate-900"
          >
            Skip tour
          </button>
        </div>
        <div
          key={index}
          className="transition duration-300 ease-out motion-safe:starting:translate-y-2 motion-safe:starting:opacity-0"
        >
        <h2 id="tour-title" className="mt-3 text-lg font-bold text-slate-900">
          <span className="sr-only">
            Step {index + 1} of {steps.length}:{" "}
          </span>
          {step.title}
        </h2>
        <p className="mt-1.5 text-sm leading-6 text-slate-600">{step.text}</p>
        {step.action && (
          <button
            type="button"
            onClick={onPause}
            className="mt-2 py-1 text-sm font-semibold text-blue-600 hover:underline"
          >
            {step.action}
          </button>
        )}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          {index > 0 && (
            <button
              type="button"
              onClick={() => onGo(index - 1)}
              className="rounded-full px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              Back
            </button>
          )}
          <button
            type="button"
            onClick={() => (lastStep ? onFinish() : onGo(index + 1))}
            className="rounded-full bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            {index === 0 ? "Start" : lastStep ? "Finish" : "Next"}
          </button>
        </div>
      </div>
    </div>
  );
}
