"use client";

import {
  Fragment,
  useMemo,
  useState,
  useEffect,
  useRef,
  useSyncExternalStore,
  type Dispatch,
  type FormEvent,
  type PointerEvent,
  type ReactNode,
  type SetStateAction,
} from "react";
import Link from "next/link";
import { GeistSans } from "geist/font/sans";
import Image from "next/image";
import Brand from "@/components/ui/brand";
import ThemeToggle from "@/components/ui/theme-toggle";
import { useCustomerToken, useProviderToken } from "@/lib/customer-session";
import { warmUpBackend } from "@/lib/server-warmup";
import {
  ArrowRight,
  Bell,
  Building2,
  CalendarCheck,
  CalendarDays,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  GraduationCap,
  Menu,
  Phone,
  Scissors,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import { TextInput } from "@/components/ui/text-input";
import { textError } from "@/lib/text-rules";

type Service = {
  id: string;
  name: string;
  description: string;
  duration: number;
  price: number;
  unit: "session" | "hour";
};
type SavedBooking = {
  id: string;
  service: string;
  date: string;
  time: string;
  name: string;
  email: string;
  createdAt: string;
};

const PHONE = "+264 81 498 9258";
const PHONE_HREF = "tel:+264814989258";

const SERVICES: Service[] = [
  {
    id: "math",
    name: "Mathematics tutoring",
    description: "One-on-one support, from foundations to exam preparation.",
    duration: 60,
    price: 150,
    unit: "hour",
  },
  {
    id: "coding",
    name: "Programming lesson",
    description: "Practical guidance for coding, projects and problem solving.",
    duration: 90,
    price: 225,
    unit: "session",
  },
  {
    id: "exam",
    name: "Exam preparation",
    description: "A focused session built around your upcoming assessment.",
    duration: 120,
    price: 350,
    unit: "session",
  },
];

const TIMES = [
  "08:30",
  "09:30",
  "10:30",
  "11:30",
  "13:00",
  "14:00",
  "15:00",
  "16:00",
];
const NAV = [
  ["How it works", "#how-it-works"],
  ["Find a service", "#booking"],
  ["For providers", "#for-providers"],
];

const SECTIONS = [
  ["welcome", "Welcome"],
  ["how-it-works", "How it works"],
  ["booking", "Try a booking"],
  ["payments", "Deposits"],
  ["for-providers", "For providers"],
  ["testimonials", "Testimonials"],
  ["get-started", "Get started"],
];

const EYEBROW = "text-xs font-bold uppercase tracking-[.18em] text-blue-600";
const H2 =
  "mt-4 text-balance text-3xl font-semibold leading-[1.1] tracking-[-.055em] text-slate-900 sm:text-4xl lg:text-5xl";
const INPUT =
  "mt-2 h-12 w-full rounded-xl border border-slate-200 px-4 text-base font-normal outline-none transition sm:text-sm placeholder:text-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10";
const CARD_HOVER =
  "transition duration-300 hover:-translate-y-1 hover:border-blue-300 hover:shadow-[0_16px_45px_rgba(30,18,72,.06)]";

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

const money = (amount: number) =>
  `N$${amount.toLocaleString("en", {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;

// Hydration-safe "is this the browser?" flag, so Date/localStorage never run during prerender.
const subscribe = () => () => {};
const useMounted = () =>
  useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );

/* ---------- Small building blocks ---------- */
function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setShown(true);
          io.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div
      ref={ref}
      style={{ transitionDelay: `${delay}ms` }}
      className={`transition-all duration-700 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:translate-y-0 motion-reduce:opacity-100 motion-reduce:transition-none ${shown ? "translate-y-0 opacity-100" : "translate-y-6 opacity-0"} ${className}`}
    >
      {children}
    </div>
  );
}

function SectionTracker() {
  const [active, setActive] = useState(0);
  const [turning, setTurning] = useState(false);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setActive(SECTIONS.findIndex(([id]) => id === entry.target.id));
          }
        }
      },
      { rootMargin: "-45% 0px -54% 0px" },
    );
    for (const [id] of SECTIONS) {
      const section = document.getElementById(id);
      if (section) io.observe(section);
    }
    let timer: ReturnType<typeof setTimeout>;
    const onScroll = () => {
      setTurning(true);
      clearTimeout(timer);
      timer = setTimeout(() => setTurning(false), 1200);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      io.disconnect();
      clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  return (
    <nav
      aria-label="Page sections"
      className="pointer-events-none fixed right-0.5 top-1/2 z-40 h-44 w-28 -translate-y-1/2 [perspective:420px] min-[1400px]:right-4"
    >
      <span
        aria-hidden
        className={`absolute -inset-y-2 -right-0.5 left-0 bg-gradient-to-l from-surface from-60% to-transparent [mask-image:linear-gradient(transparent,#000_20%,#000_80%,transparent)] transition-opacity duration-500 min-[1400px]:hidden ${turning ? "opacity-100" : "opacity-0"}`}
      />
      {SECTIONS.map(([id, label], index) => {
        const offset = index - active;
        const angle = Math.max(-90, Math.min(90, offset * 24));
        const open = offset === 0;
        return (
          <a
            key={id}
            href={`#${id}`}
            aria-label={label}
            aria-current={open ? "true" : undefined}
            style={{
              transform: `translateY(calc(-50% + ${Math.round(Math.sin((angle * Math.PI) / 180) * 76)}px)) rotateX(${-angle}deg)`,
              opacity: [1, 0.6, 0.35, 0.15][Math.abs(offset)] ?? 0,
            }}
            className={`absolute right-0 top-1/2 flex flex-col items-end gap-0.5 transition duration-700 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:transition-none ${Math.abs(offset) < 3 ? "min-[1400px]:pointer-events-auto" : ""}`}
          >
            <span
              className={`whitespace-nowrap text-xs font-semibold leading-5 transition duration-500 motion-reduce:transition-none min-[1400px]:opacity-100 ${open ? "text-blue-600" : "text-slate-500"} ${turning ? "opacity-100" : "opacity-0"}`}
            >
              {label}
            </span>
            <span
              className={`h-0.5 rounded-full transition-all duration-700 motion-reduce:transition-none ${open ? `bg-blue-600 min-[1400px]:w-full ${turning ? "w-full" : "w-3"}` : "w-1.5 bg-blue-400 min-[1400px]:w-3"}`}
            />
          </a>
        );
      })}
    </nav>
  );
}

const SOON_STYLES = {
  blue: "bg-blue-600 text-white shadow-[0_8px_20px_rgba(109,69,217,.2)] hover:bg-blue-700",
  dark: "bg-ink text-white hover:bg-blue-600",
  light: "bg-surface text-slate-900 hover:bg-slate-100",
};

function ActionLink({
  href,
  label,
  tone = "blue",
  className = "",
}: {
  href: string;
  label: string;
  tone?: keyof typeof SOON_STYLES;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={`group inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold transition duration-300 hover:-translate-y-0.5 ${SOON_STYLES[tone]} ${className}`}
    >
      {label}
      <ArrowRight
        size={17}
        strokeWidth={1.75}
        className="transition-transform duration-300 group-hover:translate-x-0.5"
      />
    </Link>
  );
}

function ComingSoon({
  tone = "blue",
  className = "",
}: {
  tone?: keyof typeof SOON_STYLES;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-disabled="true"
      onClick={(e) => e.preventDefault()}
      className={`group inline-flex cursor-default items-center justify-center gap-2 rounded-full px-6 py-3.5 text-sm font-semibold transition duration-300 hover:-translate-y-0.5 ${SOON_STYLES[tone]} ${className}`}
    >
      <Clock3
        size={16}
        className="transition-transform duration-700 group-hover:rotate-[360deg]"
      />
      Coming soon
    </button>
  );
}

function CalendarIllustration() {
  const days = ["MON", "TUE", "WED", "THU", "FRI"];
  return (
    <svg
      viewBox="0 0 560 390"
      className="h-auto w-full"
      role="img"
      aria-label="Illustration of a calendar and confirmed booking"
    >
      <defs>
        <filter id="softShadow" x="-30%" y="-30%" width="160%" height="170%">
          <feDropShadow
            dx="0"
            dy="18"
            stdDeviation="18"
            floodColor="#1E1248"
            floodOpacity=".12"
          />
        </filter>
      </defs>
      <circle cx="285" cy="185" r="166" fill="var(--color-slate-100)" />
      <circle cx="430" cy="80" r="24" fill="var(--color-blush-200)" />
      <circle cx="92" cy="295" r="14" fill="var(--color-blush-200)" />
      <g filter="url(#softShadow)">
        <rect x="133" y="43" width="294" height="306" rx="24" fill="var(--color-surface)" />
        <path
          d="M133 67c0-13.255 10.745-24 24-24h246c13.255 0 24 10.745 24 24v55H133V67Z"
          fill="var(--color-blue-600)"
        />
        <rect x="179" y="31" width="12" height="35" rx="6" fill="var(--text-color-slate-900)" />
        <rect x="369" y="31" width="12" height="35" rx="6" fill="var(--text-color-slate-900)" />
        <text x="165" y="91" fill="#fff" fontSize="16" fontWeight="700">
          Your schedule
        </text>
        {days.map((d, i) => (
          <text
            key={d}
            x={165 + i * 55}
            y="151"
            fill="var(--text-color-slate-400)"
            fontSize="11"
            fontWeight="600"
          >
            {d}
          </text>
        ))}
        {Array.from({ length: 20 }, (_, i) => {
          const x = 163 + (i % 5) * 55;
          const y = 169 + Math.floor(i / 5) * 39;
          const active = i === 7;
          return (
            <g key={i}>
              <rect
                x={x}
                y={y}
                width="37"
                height="29"
                rx="9"
                fill={active ? "#6D45D9" : "var(--color-slate-50)"}
              />
              <text
                x={x + 18.5}
                y={y + 19}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill={active ? "#fff" : "var(--text-color-slate-500)"}
              >
                {i + 1}
              </text>
            </g>
          );
        })}
        <rect x="279" y="272" width="126" height="46" rx="12" fill="var(--color-blush-50)" />
        <circle cx="298" cy="295" r="11" fill="var(--color-surface)" />
        <path
          d="m293 295 4 4 7-8"
          fill="none"
          stroke="var(--color-blue-600)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x="316" y="292" fill="var(--text-color-slate-700)" fontSize="10" fontWeight="700">
          Booking confirmed
        </text>
        <text x="316" y="306" fill="var(--text-color-slate-400)" fontSize="9">
          10:30 · Wednesday
        </text>
      </g>
      <g filter="url(#softShadow)">
        <rect x="20" y="170" width="160" height="88" rx="18" fill="var(--color-surface)" />
        <circle cx="52" cy="213" r="17" fill="var(--color-slate-100)" />
        <path
          d="M45 213h14M52 206v14"
          stroke="var(--color-blue-600)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <text x="79" y="207" fill="var(--text-color-slate-500)" fontSize="10" fontWeight="600">
          New booking
        </text>
        <text x="79" y="225" fill="var(--text-color-slate-900)" fontSize="13" fontWeight="700">
          Just scheduled
        </text>
        <text x="79" y="240" fill="var(--text-color-slate-400)" fontSize="9">
          No back-and-forth
        </text>
      </g>
      <g filter="url(#softShadow)">
        <rect x="376" y="287" width="164" height="76" rx="17" fill="var(--color-surface)" />
        <circle cx="405" cy="325" r="15" fill="#e8f8ef" />
        <path
          d="m398 325 5 5 9-11"
          fill="none"
          stroke="#16a36a"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x="430" y="320" fill="var(--text-color-slate-500)" fontSize="10" fontWeight="600">
          Your time, protected
        </text>
        <text x="430" y="338" fill="var(--text-color-slate-900)" fontSize="12" fontWeight="700">
          One simple link
        </text>
      </g>
    </svg>
  );
}

function Tide() {
  return (
    <div aria-hidden className="relative h-28 overflow-hidden">
      {[
        ["var(--color-blue-300)", "18s", 0, 0.45],
        ["var(--color-blush-200)", "13s", 16, 0.55],
        ["var(--color-blush-50)", "9s", 34, 1],
      ].map(([fill, animationDuration, top, opacity]) => (
        <svg
          key={fill}
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          className="tide absolute left-0 h-[108px] w-[200%]"
          style={{ animationDuration: `${animationDuration}`, top, opacity }}
        >
          <path
            fill={`${fill}`}
            d="M0 60C120 20 240 20 360 60S600 100 720 60S960 20 1080 60S1320 100 1440 60V160H0Z"
          />
        </svg>
      ))}
    </div>
  );
}

function Slider({
  count,
  active,
  setActive,
  className = "",
  children,
}: {
  count: number;
  active: number;
  setActive: Dispatch<SetStateAction<number>>;
  className?: string;
  children: ReactNode;
}) {
  const area = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const step = (dir: 1 | -1) => setActive((i) => (i + dir + count) % count);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    let locked = false;
    let timer: ReturnType<typeof setTimeout>;
    const onWheel = (e: WheelEvent) => {
      const sideways = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      const delta = sideways ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!delta) return;
      e.preventDefault();
      clearTimeout(timer);
      timer = setTimeout(() => (locked = false), 160);
      if (locked || Math.abs(delta) < 4) return;
      locked = true;
      setActive((i) => (i + (delta > 0 ? 1 : -1) + count) % count);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      clearTimeout(timer);
      el.removeEventListener("wheel", onWheel);
    };
  }, [count, setActive]);

  return (
    <div
      onPointerEnter={(e) => e.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={(e) => setFocused(e.target.matches(":focus-visible"))}
      onBlur={() => setFocused(false)}
    >
      <div
        ref={area}
        className={`touch-pan-y select-none ${className}`}
        onPointerDown={(e) => {
          start.current = { x: e.clientX, y: e.clientY };
          swiped.current = false;
        }}
        onPointerUp={(e) => {
          if (!start.current) return;
          const dx = e.clientX - start.current.x;
          const dy = e.clientY - start.current.y;
          start.current = null;
          if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy)) return;
          swiped.current = true;
          step(dx < 0 ? 1 : -1);
        }}
        onPointerCancel={() => {
          start.current = null;
        }}
        onClickCapture={(e) => {
          if (swiped.current && e.detail) e.stopPropagation();
          swiped.current = false;
        }}
      >
        {children}
      </div>
      <div className="mt-5 flex items-center justify-center">
        {Array.from({ length: count }, (_, i) => (
          <button
            key={i}
            type="button"
            aria-label={`Show item ${i + 1} of ${count}`}
            aria-current={i === active}
            onClick={() => setActive(i)}
            className="group px-2 py-4 focus-visible:outline-2 focus-visible:outline-blue-600"
          >
            <span
              className={`block h-2.5 overflow-hidden rounded-full bg-blue-300 transition-all duration-1000 group-hover:scale-y-125 motion-reduce:transition-none ${i === active ? "w-12" : "w-2.5 group-hover:w-5 group-hover:bg-blush-200"}`}
            >
              {i === active && (
                <span
                  className="pill-fill block h-full origin-left rounded-full bg-blue-600"
                  style={{
                    animationPlayState:
                      hovered || focused ? "paused" : "running",
                  }}
                  onAnimationEnd={() => step(1)}
                />
              )}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

const openOnHover = (e: PointerEvent, open: () => void) => {
  if (e.pointerType === "mouse" && !e.buttons && (e.movementX || e.movementY))
    open();
};

type Point = {
  Icon: LucideIcon;
  title: string;
  desc: string;
  tag?: string;
  art?: ReactNode;
  image?: string;
};

function AutoAccordion({ items }: { items: Point[] }) {
  const [active, setActive] = useState(0);
  const count = items.length;

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setActive((i) => (i + 1) % count), 6000);
    return () => clearInterval(id);
  }, [count]);

  return (
    <ul className="mt-8 space-y-2.5">
      {items.map(({ Icon, title, desc }, i) => {
        const open = i === active;
        return (
          <li
            key={title}
            className={`flex gap-4 rounded-3xl p-4 transition-colors duration-1000 ${open ? "bg-slate-100" : "bg-surface/70"}`}
          >
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors duration-1000 ${open ? "bg-blue-600 text-white" : "bg-slate-100 text-blue-600"}`}
            >
              <Icon size={17} />
            </span>
            <div className="min-w-0 flex-1 pt-2">
              <p className="text-sm font-bold text-slate-900">{title}</p>
              <div
                className={`grid transition-all duration-1000 ease-[cubic-bezier(0.4,0,0.2,1)] motion-reduce:grid-rows-[1fr] motion-reduce:opacity-100 motion-reduce:transition-none ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}
              >
                <p className="overflow-hidden text-sm leading-6 text-slate-500">
                  {desc}
                </p>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const STEPS: Point[] = [
  {
    Icon: Search,
    title: "Discover",
    desc: "Explore services, compare options and find a provider who fits your needs.",
    art: (
      <>
        <rect x="18" y="22" width="118" height="112" rx="20" fill="var(--color-slate-100)" />
        <circle cx="42" cy="48" r="11" fill="var(--color-blush-200)" />
        <rect x="62" y="43" width="54" height="10" rx="5" fill="var(--color-blue-300)" />
        <circle cx="42" cy="80" r="11" fill="var(--color-blue-300)" />
        <rect x="62" y="75" width="40" height="10" rx="5" fill="var(--color-blue-300)" />
        <circle cx="42" cy="112" r="11" fill="var(--color-blush-200)" />
        <rect x="62" y="107" width="30" height="10" rx="5" fill="var(--color-blue-300)" />
        <path
          d="M140 118L160 138"
          stroke="var(--text-color-slate-900)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <circle
          cx="122"
          cy="98"
          r="26"
          fill="var(--color-surface)"
          stroke="var(--color-blue-600)"
          strokeWidth="9"
        />
      </>
    ),
  },
  {
    Icon: CalendarDays,
    title: "Book",
    desc: "Choose a service, pick an available time and send your booking in a few steps.",
    art: (
      <>
        <rect x="24" y="26" width="122" height="114" rx="20" fill="var(--color-slate-100)" />
        <path
          d="M24 46a20 20 0 0 1 20-20h82a20 20 0 0 1 20 20v12H24z"
          fill="var(--color-blue-600)"
        />
        <rect x="50" y="14" width="9" height="24" rx="4.5" fill="var(--text-color-slate-900)" />
        <rect x="111" y="14" width="9" height="24" rx="4.5" fill="var(--text-color-slate-900)" />
        {[40, 68, 96].map((x) => (
          <Fragment key={x}>
            <rect x={x} y="72" width="20" height="20" rx="7" fill="var(--color-blue-300)" />
            <rect x={x} y="104" width="20" height="20" rx="7" fill="var(--color-blush-200)" />
          </Fragment>
        ))}
        <circle cx="138" cy="112" r="25" fill="var(--text-color-slate-900)" />
        <path
          d="M127 112L135 120L149 105"
          stroke="var(--color-blush-50)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </>
    ),
  },
  {
    Icon: Clock3,
    title: "Stay in sync",
    desc: "Keep appointment details clear, with fewer messages and fewer missed details.",
    art: (
      <>
        <rect x="16" y="26" width="108" height="62" rx="22" fill="var(--color-slate-100)" />
        <rect x="36" y="46" width="60" height="9" rx="4.5" fill="var(--color-blue-300)" />
        <rect x="56" y="76" width="108" height="62" rx="22" fill="var(--color-blue-600)" />
        <rect x="76" y="96" width="64" height="9" rx="4.5" fill="var(--color-blush-50)" />
        <rect x="76" y="113" width="42" height="9" rx="4.5" fill="var(--color-blush-200)" />
        <circle cx="142" cy="42" r="21" fill="var(--text-color-slate-900)" />
        <path
          d="M142 31V42L150 47"
          stroke="var(--color-surface)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </>
    ),
  },
];

const TESTIMONIALS: Point[] = [
  {
    Icon: GraduationCap,
    title: "Edulag",
    tag: "A Private Tutoring Academy",
    desc: "“Students pick an open hour, pay the deposit and arrive ready to learn.”",
    art: (
      <>
        <rect x="26" y="34" width="104" height="110" rx="18" fill="var(--color-slate-100)" />
        <rect x="26" y="34" width="22" height="110" rx="11" fill="var(--color-blue-600)" />
        <rect x="62" y="84" width="50" height="9" rx="4.5" fill="var(--color-blue-300)" />
        <rect x="62" y="102" width="38" height="9" rx="4.5" fill="var(--color-blush-200)" />
        <rect x="62" y="120" width="46" height="9" rx="4.5" fill="var(--color-blue-300)" />
        <path d="M94 46v18c0 14 52 14 52 0V46z" fill="var(--color-blue-600)" />
        <path d="M120 14L170 38L120 62L70 38z" fill="var(--text-color-slate-900)" />
        <path
          d="M162 42V68"
          stroke="var(--color-blush-200)"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <circle cx="162" cy="74" r="7" fill="var(--color-blush-200)" />
      </>
    ),
  },
  {
    Icon: Sparkles,
    title: "Thee Loc Lady",
    tag: "A Hair Stylist",
    desc: "“Clients see my open days and book their next retwist without the long chats.”",
    art: (
      <>
        <circle cx="90" cy="80" r="70" fill="var(--color-slate-100)" />
        <path
          d="M56 66V122M70 54V130M110 54V130M124 66V122"
          stroke="var(--text-color-slate-900)"
          strokeWidth="12"
          strokeLinecap="round"
        />
        <path d="M50 70a40 40 0 0 1 80 0z" fill="var(--text-color-slate-900)" />
        <path d="M50 146a40 32 0 0 1 80 0z" fill="var(--color-blue-600)" />
        <rect x="81" y="92" width="18" height="28" rx="9" fill="#A8693F" />
        <ellipse cx="90" cy="78" rx="24" ry="28" fill="#BF7F50" />
        <path d="M65 70a25 25 0 0 1 50 0q-25-14-50 0z" fill="var(--text-color-slate-900)" />
        <path
          d="M82 90q8 7 16 0"
          stroke="var(--text-color-slate-900)"
          strokeWidth="3"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="56" cy="104" r="7" fill="var(--color-blush-200)" />
        <circle cx="124" cy="104" r="7" fill="var(--color-blush-200)" />
      </>
    ),
  },
  {
    Icon: Scissors,
    title: "Fresh Fade Barbers",
    tag: "A Barbershop",
    desc: "“The chair stays full and nobody has to wait around for their turn.”",
    art: (
      <>
        <rect x="40" y="34" width="44" height="92" fill="var(--color-slate-100)" />
        <path
          d="M40 62L84 40V58L40 80zM40 98L84 76V94L40 116z"
          fill="var(--color-blue-600)"
        />
        <path d="M40 80L84 58V66L40 88z" fill="var(--color-blush-200)" />
        <rect x="32" y="18" width="60" height="18" rx="9" fill="var(--text-color-slate-900)" />
        <rect x="32" y="124" width="60" height="18" rx="9" fill="var(--text-color-slate-900)" />
        <rect x="112" y="24" width="18" height="112" rx="9" fill="var(--color-blue-600)" />
        {[34, 48, 62, 76, 90, 104, 118].map((y) => (
          <rect
            key={y}
            x="126"
            y={y}
            width="28"
            height="7"
            rx="3.5"
            fill="var(--color-blue-300)"
          />
        ))}
      </>
    ),
  },
  {
    Icon: Camera,
    title: "Golden Hour Studio",
    tag: "A Photographer",
    desc: "“Deposits hold the date, and reminders get everyone there on time.”",
    art: (
      <>
        <circle cx="128" cy="50" r="34" fill="var(--color-blush-200)" />
        <path d="M58 58l9-18h34l9 18z" fill="var(--text-color-slate-900)" />
        <rect x="20" y="54" width="128" height="84" rx="20" fill="var(--color-blue-600)" />
        <rect x="20" y="78" width="128" height="14" fill="var(--color-blue-300)" />
        <circle cx="84" cy="96" r="32" fill="var(--text-color-slate-900)" />
        <circle cx="84" cy="96" r="20" fill="var(--color-blue-300)" />
        <circle cx="77" cy="89" r="6" fill="var(--color-surface)" />
        <circle cx="132" cy="67" r="5" fill="var(--color-blush-50)" />
      </>
    ),
  },
];

function Deck({ items, height }: { items: Point[]; height: string }) {
  const [active, setActive] = useState(0);
  return (
    <Slider
      count={items.length}
      active={active}
      setActive={setActive}
      className={`mx-auto flex max-w-4xl items-center ${height}`}
    >
      {items.map(({ Icon, title, desc, tag, art, image }, i) => {
        const open = i === active;
        return (
          <Fragment key={title}>
            {i > 0 && <span aria-hidden className="neck max-sm:hidden" />}
            <button
              type="button"
              aria-expanded={open}
              aria-label={open ? undefined : title}
              onClick={() => setActive(i)}
              onPointerMove={(e) => openOnHover(e, () => setActive(i))}
              className={`relative min-w-0 shrink-0 basis-11 overflow-hidden bg-blush-50 text-left transition-all duration-[1400ms] ease-[cubic-bezier(0.4,0,0.2,1)] focus-visible:outline-2 focus-visible:outline-blue-600 motion-reduce:transition-none lg:basis-20 ${open ? "h-full grow rounded-[2rem] p-1.5 sm:rounded-[2.25rem] sm:p-3" : "h-3/5 grow-0 rounded-3xl p-1.5 hover:h-2/3 hover:bg-slate-100 max-sm:hidden lg:p-3"}`}
            >
              {open ? (
                <span className="step-in relative flex h-full flex-col rounded-[1.65rem] bg-surface/80 p-3.5 min-[420px]:p-5 sm:pr-[48%] lg:p-8 lg:pr-[48%]">
                  <span className="flex items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-600 text-white">
                      <Icon size={20} />
                    </span>
                    <span className="text-xs font-bold tracking-widest text-blue-600">
                      0{i + 1}
                    </span>
                  </span>
                  <span className="relative my-3 block min-h-0 flex-1 overflow-hidden rounded-2xl bg-gradient-to-br from-blush-50 to-blue-300 sm:absolute sm:inset-y-3 sm:right-3 sm:my-0 sm:w-[44%] sm:rounded-3xl">
                    {image ? (
                      <Image
                        src={image}
                        alt=""
                        fill
                        draggable={false}
                        sizes="(min-width: 640px) 400px, 80vw"
                        className="object-cover"
                      />
                    ) : (
                      <svg
                        aria-hidden
                        viewBox="0 0 180 160"
                        className="h-full w-full p-3 sm:p-6"
                      >
                        {art}
                      </svg>
                    )}
                  </span>
                  <span className="mt-auto block text-xl font-bold leading-tight tracking-[-.5px] text-slate-900 sm:text-2xl lg:text-3xl">
                    {title}
                  </span>
                  {tag && (
                    <span className="mt-1.5 block text-[10px] font-bold uppercase tracking-[.12em] text-blue-600 sm:text-xs">
                      {tag}
                    </span>
                  )}
                  <span className="mt-2 block max-w-md text-[13px] leading-5 text-slate-500 sm:text-base sm:leading-6">
                    {desc}
                  </span>
                </span>
              ) : (
                <span className="flex h-full items-center justify-center rounded-2xl bg-gradient-to-b from-blue-300 to-blush-200 text-slate-900">
                  <Icon size={18} className="shrink-0" />
                </span>
              )}
            </button>
          </Fragment>
        );
      })}
    </Slider>
  );
}

/* ---------- Booking demo ---------- */
function BookingWidget() {
  const mounted = useMounted();
  return mounted ? (
    <BookingPanel />
  ) : (
    <div
      aria-hidden
      className="min-h-[640px] rounded-[28px] bg-blush-50 sm:rounded-[36px]"
    />
  );
}

const DEPOSIT_RATE = 0.3;
const BOOKING_STEPS = [
  ["schedule", "Time"],
  ["details", "Details"],
  ["payment", "Deposit"],
  ["confirmed", "Done"],
] as const;
type BookingStep = (typeof BOOKING_STEPS)[number][0];

const PAY_METHODS = [
  {
    id: "bank",
    Icon: Building2,
    name: "Bank transfer",
    hint: "Pay into the provider's bank account.",
  },
  {
    id: "wallet",
    Icon: Smartphone,
    name: "Mobile wallet",
    hint: "Send to the provider's phone number.",
  },
];

const isTaken = (date: Date, slot: number) => (date.getDate() + slot) % 7 === 0;

function BookingPanel() {
  const panel = useRef<HTMLDivElement>(null);
  const [today] = useState(startOfToday);
  const [serviceId, setServiceId] = useState(SERVICES[0].id);
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    if (d.getDay() === 0) d.setDate(d.getDate() + 1);
    return d;
  });
  const [selectedTime, setSelectedTime] = useState(() =>
    isTaken(selectedDate, TIMES.indexOf("10:30")) ? "" : "10:30",
  );
  const [step, setStep] = useState<BookingStep>("schedule");
  const [methodId, setMethodId] = useState(PAY_METHODS[0].id);
  const [verified, setVerified] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [bookings, setBookings] = useState<SavedBooking[]>(() => {
    try {
      return JSON.parse(localStorage.getItem("bookit-demo-bookings") ?? "[]");
    } catch {
      return [];
    }
  });
  const [monthOffset, setMonthOffset] = useState(0);
  const [error, setError] = useState("");

  const service = SERVICES.find((s) => s.id === serviceId) ?? SERVICES[0];
  const visibleMonth = useMemo(() => {
    const d = new Date();
    d.setDate(1);
    d.setMonth(d.getMonth() + monthOffset);
    return d;
  }, [monthOffset]);

  const y = visibleMonth.getFullYear();
  const m = visibleMonth.getMonth();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const firstDay = new Date(y, m, 1).getDay();
  const monthLabel = visibleMonth.toLocaleDateString("en", {
    month: "long",
    year: "numeric",
  });
  const selectedIsPast = selectedDate.getTime() < today;
  const formattedDate = selectedDate.toLocaleDateString("en", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  function chooseDay(day: number) {
    const next = new Date(y, m, day);
    if (next.getTime() < today) return;
    setSelectedDate(next);
    setSelectedTime("");
    setError("");
  }

  const deposit = service.price * DEPOSIT_RATE;
  const balance = service.price - deposit;
  const reference = `BK-${1001 + bookings.length}`;
  const method = PAY_METHODS.find((p) => p.id === methodId) ?? PAY_METHODS[0];
  const stepIndex = BOOKING_STEPS.findIndex(([id]) => id === step);

  useEffect(() => {
    if (step !== "confirmed") return;
    const id = setTimeout(() => setVerified(true), 2600);
    return () => clearTimeout(id);
  }, [step]);

  function goTo(next: BookingStep) {
    setStep(next);
    requestAnimationFrame(() => {
      const el = panel.current;
      if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView();
    });
  }

  function submitDetails(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim())
      return setError("Enter your name and email to continue.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
      return setError("Enter a valid email address.");
    if (textError("name", name) || textError("email", email)) return;
    setError("");
    goTo("payment");
  }

  function confirmPayment() {
    const booking: SavedBooking = {
      id: reference,
      service: service.name,
      date: selectedDate.toISOString(),
      time: selectedTime,
      name: name.trim(),
      email: email.trim(),
      createdAt: new Date().toISOString(),
    };
    const next = [booking, ...bookings];
    setBookings(next);
    try {
      localStorage.setItem("bookit-demo-bookings", JSON.stringify(next));
    } catch {
      // Storage can be blocked; the demo still works without it.
    }
    setVerified(false);
    goTo("confirmed");
  }

  const primaryBtn =
    "group inline-flex items-center justify-center gap-2 rounded-full bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white transition duration-300 hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-300";
  const arrow =
    "stroke-[1.75] transition-transform duration-300 group-hover:translate-x-0.5";

  const backBtn =
    "group mb-5 inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-4 py-2.5 text-xs font-bold text-blue-600 transition hover:bg-blue-300/60";
  const backArrow =
    "transition-transform duration-300 group-hover:-translate-x-1";

  return (
    <div
      ref={panel}
      className="grid scroll-mt-24 gap-3 rounded-[28px] bg-blush-50 p-2.5 shadow-[0_24px_60px_-20px_rgba(30,18,72,.14)] ring-1 ring-blush-200/40 sm:gap-4 sm:rounded-[36px] sm:p-4 lg:grid-cols-[.85fr_1.7fr] lg:p-5"
    >
      <div className="flex min-w-0 flex-col justify-between gap-5 rounded-[22px] bg-slate-50 p-4 sm:rounded-[26px] sm:p-6">
        <div>
          <div className="flex items-center gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-600 to-blush-200 text-lg font-bold text-white">
              N
            </span>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[.16em] text-blue-600">
                Live booking preview
              </p>
              <h3 className="mt-0.5 text-lg font-bold leading-tight tracking-[-.5px] text-slate-900">
                Book a session with Ndeapo
              </h3>
            </div>
          </div>
          <p className="mt-6 text-xs font-bold uppercase tracking-[.13em] text-slate-400">
            {step === "schedule" ? "1. Choose a service" : "Your service"}
          </p>
          <div
            className={`mt-3 grid gap-2 ${step === "schedule" ? "md:grid-cols-3 lg:grid-cols-1" : ""}`}
          >
            {SERVICES.filter(
              (item) => step === "schedule" || item.id === serviceId,
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                disabled={step !== "schedule"}
                aria-pressed={serviceId === item.id}
                onClick={() => setServiceId(item.id)}
                className={`flex w-full flex-col rounded-2xl border-2 bg-surface p-4 text-left transition duration-300 enabled:hover:-translate-y-0.5 enabled:hover:shadow-md ${serviceId === item.id ? "border-blue-600 shadow-sm" : "border-transparent"}`}
              >
                <span className="flex items-start justify-between gap-3">
                  <span className="text-sm font-semibold text-slate-900">
                    {item.name}
                  </span>
                  {serviceId === item.id && (
                    <Check
                      size={17}
                      className="pop-in shrink-0 text-blue-600"
                    />
                  )}
                </span>
                <span className="mb-3 mt-1 block text-xs leading-5 text-slate-500">
                  {item.description}
                </span>
                <span className="mt-auto flex items-center justify-between gap-2 text-xs font-semibold text-slate-500">
                  <span>{item.duration} min</span>
                  <span className="text-slate-900">
                    {money(item.price)}
                    {item.unit === "hour" ? " / hr" : ""}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-slate-100 p-4 ring-1 ring-blue-300/60">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-slate-700">
              Deposit due
            </span>
            <span className="rounded-full bg-surface px-2.5 py-1 text-[10px] font-bold uppercase tracking-[.12em] text-blue-600">
              30% deposit
            </span>
          </div>
          <p
            key={deposit}
            className="hero-in mt-1 text-3xl font-bold tracking-[-1px] text-blue-600"
          >
            {money(deposit)}
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            {money(service.price)} total, {money(balance)} at the session
          </p>
          <p className="mt-3 flex items-center gap-2 border-t border-blue-300/60 pt-3 text-xs font-semibold text-slate-700">
            <CalendarDays size={14} className="shrink-0" />
            {formattedDate}
            {selectedTime && `, ${selectedTime}`}
          </p>
        </div>
      </div>

      <div className="flex min-w-0 flex-col rounded-[22px] bg-surface p-4 sm:rounded-[26px] sm:p-6">
        <ol className="mb-6 grid grid-cols-4 gap-2">
          {BOOKING_STEPS.map(([id, label], i) => (
            <li
              key={id}
              aria-current={i === stepIndex ? "step" : undefined}
              className={`text-[11px] font-bold transition-colors duration-500 ${i <= stepIndex ? "text-blue-600" : "text-slate-400"}`}
            >
              <span className="mb-1.5 block h-2 overflow-hidden rounded-full bg-slate-100">
                <span
                  className={`block h-full origin-left rounded-full bg-blue-600 transition-transform duration-500 motion-reduce:transition-none ${i <= stepIndex ? "scale-x-100" : "scale-x-0"}`}
                />
              </span>
              {label}
            </li>
          ))}
        </ol>

      {step === "confirmed" ? (
        <div
          aria-live="polite"
          className="demo-in flex flex-col items-center py-4 text-center"
        >
          <div
            key={String(verified)}
            className={`pop-in flex h-16 w-16 items-center justify-center rounded-full ${verified ? "bg-[#eaf8f0] text-[#219765]" : "bg-slate-100 text-blue-600"}`}
          >
            {verified ? (
              <Check size={30} strokeWidth={2.5} />
            ) : (
              <Clock3 size={28} className="animate-pulse" />
            )}
          </div>
          <h4 className="mt-5 text-2xl font-bold tracking-[-.8px] text-slate-900">
            {verified ? "You are all booked in" : "Awaiting verification"}
          </h4>
          <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
            {verified
              ? `Your demo booking for ${service.name.toLowerCase()} is saved in this browser.`
              : "The provider checks the transfer, then confirms your slot."}
          </p>
          <ol className="mt-6 w-full max-w-md space-y-2 text-left text-sm">
            {[
              ["Payment sent", true],
              ["Verified by provider", verified],
              ["Slot confirmed", verified],
            ].map(([label, done]) => (
              <li
                key={String(label)}
                className={`flex items-center gap-3 rounded-full px-4 py-2.5 font-semibold transition-colors duration-500 ${done ? "bg-slate-100 text-slate-900" : "bg-slate-50 text-slate-400"}`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full transition-colors duration-500 ${done ? "bg-blue-600 text-white" : "bg-slate-200"}`}
                >
                  {done && <Check size={12} strokeWidth={3} />}
                </span>
                {label}
              </li>
            ))}
          </ol>
          <div className="mt-4 w-full max-w-md space-y-3 rounded-2xl bg-slate-50 p-4 text-left text-sm">
            {[
              ["Reference", bookings[0]?.id ?? "Saved locally"],
              ["When", `${formattedDate}, ${selectedTime}`],
              ["Paid with", method.name],
              ["Deposit", money(deposit)],
              ["Balance at session", money(balance)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <span className="text-slate-500">{k}</span>
                <strong className="text-right">{v}</strong>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              goTo("schedule");
              setName("");
              setEmail("");
            }}
            className={`${primaryBtn} mt-6 w-full sm:w-auto`}
          >
            Make another booking
          </button>
        </div>
      ) : step === "payment" ? (
        <div className="demo-in">
          <button
            type="button"
            onClick={() => goTo("details")}
            className={backBtn}
          >
            <ChevronLeft size={15} className={backArrow} /> Back to details
          </button>
          <h4 className="text-xl font-bold tracking-[-.6px] text-slate-900">
            Pay your deposit
          </h4>
          <p className="mt-1 text-sm leading-6 text-slate-500">
            Send {money(deposit)} to lock the slot, then confirm it was sent.
          </p>
          <div className="mt-6 grid gap-2.5 sm:grid-cols-2">
            {PAY_METHODS.map(({ id, Icon, name: label, hint }) => (
              <button
                key={id}
                type="button"
                aria-pressed={methodId === id}
                onClick={() => setMethodId(id)}
                className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition duration-300 hover:-translate-y-0.5 ${methodId === id ? "border-blue-600 bg-slate-50" : "border-slate-100 hover:border-blue-300"}`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors duration-300 ${methodId === id ? "bg-blue-600 text-white" : "bg-slate-100 text-blue-600"}`}
                >
                  <Icon size={18} />
                </span>
                <span>
                  <span className="block text-sm font-bold text-slate-900">
                    {label}
                  </span>
                  <span className="mt-0.5 block text-xs leading-5 text-slate-500">
                    {hint}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <div className="mt-4 space-y-3 rounded-2xl bg-blush-50 p-4 text-sm">
            {[
              ["Pay to", "Ndeapo (sample provider)"],
              ["Amount", money(deposit)],
              ["Payment reference", reference],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <span className="text-slate-500">{k}</span>
                <strong className="text-right">{v}</strong>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={confirmPayment}
            className={`${primaryBtn} mt-6 w-full sm:w-auto`}
          >
            Confirm payment sent <ArrowRight size={16} className={arrow} />
          </button>
          <p className="mt-3 text-xs leading-5 text-slate-400">
            Demo only: please do not send money. Nothing is charged.
          </p>
        </div>
      ) : step === "details" ? (
        <form noValidate onSubmit={submitDetails} className="demo-in">
          <button
            type="button"
            onClick={() => goTo("schedule")}
            className={backBtn}
          >
            <ChevronLeft size={15} className={backArrow} /> Back to times
          </button>
          <h4 className="text-xl font-bold tracking-[-.6px] text-slate-900">
            Your details
          </h4>
          <p className="mt-1 text-sm text-slate-500">Who should we expect?</p>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-slate-700">
              Full name
              <TextInput
                kind="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
                placeholder="e.g. Alex Smith"
                className={INPUT}
              />
            </label>
            <label className="block text-sm font-semibold text-slate-700">
              Email address
              <TextInput
                kind="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                className={INPUT}
              />
            </label>
          </div>
          {error && (
            <p role="alert" className="mt-3 text-sm text-red-600">
              {error}
            </p>
          )}
          <button
            type="submit"
            className={`${primaryBtn} mt-6 w-full sm:w-auto`}
          >
            Continue to deposit <ArrowRight size={16} className={arrow} />
          </button>
          <p className="mt-4 flex items-center gap-2 text-xs text-slate-400">
            <ShieldCheck size={15} className="shrink-0 text-blue-600" /> Your
            details are only used for this demo.
          </p>
        </form>
      ) : (
        <div className="demo-in flex flex-1 flex-col gap-5">
          <div className="flex flex-1 flex-col">
            <p className="text-xs font-bold uppercase tracking-[.13em] text-slate-400">
              2. Pick a date and time
            </p>
            <div className="mt-4 flex items-center justify-between">
              <h4 className="font-bold text-slate-900">{monthLabel}</h4>
              <div className="flex gap-1">
                <button
                  aria-label="Previous month"
                  onClick={() => setMonthOffset((v) => Math.max(0, v - 1))}
                  disabled={monthOffset === 0}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 transition duration-300 hover:bg-slate-100 disabled:opacity-30"
                >
                  <ChevronLeft size={17} />
                </button>
                <button
                  aria-label="Next month"
                  onClick={() => setMonthOffset((v) => Math.min(5, v + 1))}
                  className="flex h-10 w-10 items-center justify-center rounded-full text-slate-500 transition duration-300 hover:bg-slate-100"
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-7 gap-1 text-center">
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <span
                  key={`${d}-${i}`}
                  className="pb-2 text-[11px] font-bold text-slate-400"
                >
                  {d}
                </span>
              ))}
            </div>
            <div className="grid flex-1 auto-rows-fr grid-cols-7 gap-1 sm:gap-1.5">
              {Array.from({ length: firstDay }, (_, i) => (
                <span key={`b-${i}`} />
              ))}
              {Array.from({ length: daysInMonth }, (_, i) => {
                const day = i + 1;
                const date = new Date(y, m, day);
                const disabled = date.getTime() < today || date.getDay() === 0;
                const active =
                  selectedDate.toDateString() === date.toDateString();
                return (
                  <button
                    key={day}
                    disabled={disabled}
                    onClick={() => chooseDay(day)}
                    className={`flex min-h-11 w-full items-center justify-center rounded-xl text-sm font-medium transition-colors duration-150 ${active ? "bg-blue-600 text-white shadow-sm" : disabled ? "cursor-not-allowed text-[#C7C4D1]" : "bg-slate-100/70 text-slate-700 hover:bg-blue-300"}`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>
            <div className="border-t border-slate-100 pt-5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-900">
                  {selectedDate.toLocaleDateString("en", {
                    weekday: "long",
                    day: "numeric",
                    month: "short",
                  })}
                </p>
                <span className="text-xs text-slate-400">Available times</span>
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2">
                {TIMES.map((time, i) => {
                  const unavailable = isTaken(selectedDate, i);
                  return (
                    <button
                      key={time}
                      disabled={unavailable}
                      onClick={() => setSelectedTime(time)}
                      className={`rounded-xl border px-1 py-3 text-sm font-semibold transition-colors duration-150 ${selectedTime === time ? "border-blue-600 bg-blue-600 text-white" : unavailable ? "cursor-not-allowed border-slate-100 text-[#C7C4D1] line-through" : "border-slate-200 text-slate-700 hover:border-blue-600 hover:text-blue-600"}`}
                    >
                      {time}
                    </button>
                  );
                })}
              </div>
              <button
                disabled={!selectedTime || selectedIsPast}
                onClick={() => goTo("details")}
                className={`${primaryBtn} mt-5 w-full`}
              >
                Continue <ArrowRight size={16} className={arrow} />
              </button>
              <p className="mt-3 text-center text-[11px] text-slate-400">
                This is a sample schedule. Real availability will come from the
                Bookit API.
              </p>
            </div>
        </div>
      )}
      </div>
    </div>
  );
}

/* ---------- Deposit + calendar notification section ---------- */
function PaymentsSection() {
  const [lead, setLead] = useState<"24" | "1">("24");
  const rows = [
    ["Service", "Mathematics tutoring"],
    ["Session", "Wednesday, 10:30"],
    ["Deposit paid (30%)", money(45)],
    ["Balance due at session", money(105)],
    ["Reference", "BK-1001"],
  ];
  const points: Point[] = [
    {
      Icon: CreditCard,
      title: "Deposit confirmed",
      desc: "The slot is locked the moment the deposit lands, and a receipt follows.",
    },
    {
      Icon: CalendarCheck,
      title: "Calendar invite sent",
      desc: "The appointment is added to the provider's and the customer's calendars.",
    },
    {
      Icon: Bell,
      title: "Reminders before the session",
      desc: "A nudge goes out 24 hours and 1 hour before, so nobody forgets.",
    },
  ];
  const notes = [
    {
      Icon: CalendarCheck,
      meta: "Bookit · now",
      title: "Added to your calendar",
      body: "Mathematics tutoring · Wed 10:30",
    },
    {
      Icon: Bell,
      meta: `Bookit · ${lead} ${lead === "1" ? "hour" : "hours"} before`,
      title: "Your session is coming up",
      body: `Mathematics tutoring · ${lead === "1" ? "starts in 1 hour" : "tomorrow at 10:30"}`,
    },
  ];

  return (
    <section
      id="payments"
      className="scroll-mt-24 border-y border-slate-100 bg-slate-50 px-4 py-16 sm:px-8 md:py-20 lg:py-28"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
        <Reveal>
          <p className={EYEBROW}>Deposits and reminders</p>
          <h2 className={`${H2} leading-tight`}>
            Deposit paid. Invite sent. Nobody forgets.
          </h2>
          <p className="mt-5 max-w-lg text-base leading-7 text-slate-500">
            Once a customer confirms and pays a deposit, everything else happens
            on its own, for both sides of the booking.
          </p>
          <AutoAccordion items={points} />
        </Reveal>

        <Reveal
          delay={150}
          className="grid min-w-0 items-start gap-4 md:grid-cols-2 lg:grid-cols-1"
        >
          <div
            className={`rounded-[24px] border border-slate-200 bg-surface p-5 shadow-[0_18px_50px_rgba(30,18,72,.06)] sm:p-7 ${CARD_HOVER}`}
          >
            <div className="flex items-center gap-4 border-b border-slate-100 pb-5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#eaf8f0] text-[#219765]">
                <Check size={24} strokeWidth={2.5} />
              </span>
              <div>
                <p className="text-xs text-slate-400">Payment confirmation</p>
                <h3 className="text-lg font-bold text-slate-900">
                  Deposit received
                </h3>
              </div>
              <span className="ml-auto rounded-full bg-[#f0f7f3] px-3 py-1.5 text-[11px] font-bold text-[#21845b]">
                Paid
              </span>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              {rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <span className="text-slate-500">{k}</span>
                  <strong className="text-right text-slate-900">{v}</strong>
                </div>
              ))}
            </div>
          </div>

          <div
            className={`rounded-[24px] bg-ink p-5 text-white sm:p-6 ${CARD_HOVER}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-bold">Calendar notifications</p>
              <div className="flex rounded-full bg-white/10 p-1 text-xs font-semibold">
                {(["24", "1"] as const).map((v) => (
                  <button
                    key={v}
                    onClick={() => setLead(v)}
                    className={`rounded-full px-3 py-1.5 transition duration-200 ${lead === v ? "bg-surface text-slate-900" : "text-[#C9BBF5] hover:text-white"}`}
                  >
                    {v}h before
                  </button>
                ))}
              </div>
            </div>
            <div className="mt-4 space-y-2.5">
              {notes.map(({ Icon, meta, title, body }, i) => (
                <div
                  key={`${i}-${lead}`}
                  className="pop-in flex items-start gap-3 rounded-2xl bg-white/10 p-3.5 transition duration-300 hover:bg-white/15"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600">
                    <Icon size={17} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#F0B6E4]">{meta}</p>
                    <p className="text-sm font-semibold">{title}</p>
                    <p className="text-xs text-[#C9BBF5]">{body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

/* ---------- Page ---------- */
export default function HomePage() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const customerToken = useCustomerToken();
  const providerToken = useProviderToken();
  const account = customerToken
    ? { href: "/profile", label: "My profile" }
    : providerToken
      ? { href: "/dashboard", label: "My dashboard" }
      : { href: "/profile?mode=register", label: "Sign up" };

  useEffect(() => {
    void warmUpBackend();
  }, []);

  return (
    <main
      className={`${GeistSans.className} min-h-screen overflow-x-hidden bg-surface text-slate-900 antialiased selection:bg-blush-200 selection:text-slate-900`}
    >
      <style jsx global>{`
        html {
          scroll-behavior: smooth;
        }
        body {
          margin: 0;
          background: #fff;
        }
        * {
          box-sizing: border-box;
        }
        @keyframes bk-up {
          from {
            opacity: 0;
            transform: translateY(18px);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }
        @keyframes bk-float {
          0%,
          100% {
            transform: translateY(0);
          }
          50% {
            transform: translateY(-8px);
          }
        }
        @keyframes bk-pop {
          from {
            opacity: 0;
            transform: scale(0.85) rotate(-6deg);
          }
          to {
            opacity: 1;
            transform: none;
          }
        }
        .hero-in {
          animation: bk-up 0.7s cubic-bezier(0.4, 0, 0.2, 1) both;
        }
        .demo-in {
          animation: bk-up 0.3s ease-out both;
        }
        .float {
          animation: bk-float 5s ease-in-out infinite;
        }
        .pop-in {
          animation: bk-pop 0.4s cubic-bezier(0.4, 0, 0.2, 1) both;
        }
        @keyframes bk-roll {
          to {
            transform: translateX(-50%);
          }
        }
        @keyframes bk-fade {
          from {
            opacity: 0;
          }
        }
        .tide {
          animation: bk-roll linear infinite;
        }
        .step-in {
          animation: bk-fade 0.7s 0.9s ease-out both;
        }
        @keyframes bk-fill {
          from {
            transform: scaleX(0);
          }
        }
        .pill-fill {
          animation: bk-fill 6s linear both;
        }
        .neck {
          width: 22px;
          height: 64px;
          margin: 0 -4px;
          flex: none;
          background:
            radial-gradient(circle at 50% 0, transparent 11px, var(--color-blush-50) 11.5px)
              top / 100% 50% no-repeat,
            radial-gradient(
                circle at 50% 100%,
                transparent 11px,
                var(--color-blush-50) 11.5px
              )
              bottom / 100% 50% no-repeat;
        }
        @media (prefers-reduced-motion: reduce) {
          html {
            scroll-behavior: auto;
          }
          .tide,
          .step-in,
          .pill-fill,
          .hero-in,
          .demo-in,
          .float,
          .pop-in {
            animation: none;
          }
        }
      `}</style>

      <SectionTracker />

      {/* Floating navigation */}
      <header className="fixed left-0 right-0 top-3 z-50 px-3 sm:top-5 sm:px-4">
        <nav className="mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-full border border-surface/80 bg-surface/90 px-4 py-2.5 shadow-[0_8px_35px_rgba(30,18,72,.08)] backdrop-blur-xl sm:px-7 sm:py-3">
          <Brand href="#" />
          {/* Middle: section anchors only */}
          <div className="hidden items-center gap-6 lg:flex xl:gap-8">
            {NAV.map(([label, href]) => (
              <a
                key={href}
                href={href}
                className="text-[13px] font-medium text-slate-500 transition hover:text-slate-900"
              >
                {label}
              </a>
            ))}
          </div>
          {/* Right: action cluster — Book a service sits next to Provider portal */}
          <div className="flex items-center gap-2">
            {/* Book a service — desktop only; on mobile it's in the dropdown */}
            <Link
              href="/book"
              className="hidden items-center gap-1.5 rounded-full border border-slate-200 bg-surface px-4 py-2 text-[13px] font-semibold text-blue-600 transition duration-300 hover:-translate-y-0.5 hover:border-blue-600 hover:bg-slate-50 lg:inline-flex"
            >
              Book a service
            </Link>

            {/* TOGGLE COMING SOON <-> LIVE ROUTES: Swap comments below to switch header CTA */}

            <ActionLink
              href="/dashboard"
              label="Provider portal"
              tone="dark"
              className="!px-5 !py-2.5 text-[13px] max-lg:!hidden"
            />

            <ThemeToggle />
            <button
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation"
              aria-expanded={mobileOpen}
              className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-50 text-slate-700 transition duration-300 hover:bg-slate-100 lg:hidden"
            >
              <span
                className={`transition-transform duration-300 ${mobileOpen ? "rotate-90" : ""}`}
              >
                {mobileOpen ? <X size={18} /> : <Menu size={18} />}
              </span>
            </button>
          </div>
        </nav>
        {mobileOpen && (
          <div className="pop-in mx-auto mt-2 max-w-6xl rounded-3xl border border-slate-100 bg-surface p-4 shadow-xl lg:hidden">
            {NAV.map(([label, href]) => (
              <a
                key={href}
                href={href}
                onClick={() => setMobileOpen(false)}
                className="block rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {label}
              </a>
            ))}
            {/* Book a service in mobile menu */}
            <Link
              href="/book"
              onClick={() => setMobileOpen(false)}
              className="block rounded-xl px-4 py-3 text-sm font-semibold text-blue-600 hover:bg-slate-50"
            >
              Book a service
            </Link>
            {/* TOGGLE COMING SOON <-> LIVE ROUTES: Swap comments below for mobile nav CTA */}
            {/* <ComingSoon tone="dark" className="mt-2 w-full" /> */}

            <ActionLink
              href="/dashboard"
              label="Provider portal"
              tone="dark"
              className="mt-2 w-full"
            />
          </div>
        )}
      </header>

      {/* Hero */}
      <section
        id="welcome"
        className="relative px-5 pb-6 pt-28 sm:px-8 sm:pb-8 sm:pt-36 lg:pt-44"
      >
        <div className="pointer-events-none absolute -right-40 top-20 h-[500px] w-[500px] rounded-full bg-blush-50 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 md:grid-cols-2 md:gap-6 lg:grid-cols-[1.03fr_.97fr] lg:gap-5">
          <div className="hero-in max-w-xl">
            <div className="inline-flex items-center rounded-full border border-slate-200 bg-surface px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm">
              A simpler way to make time
            </div>
            <h1 className="mt-6 text-[clamp(2.4rem,11vw,4.5rem)] font-semibold leading-[1] md:text-[3.25rem] lg:text-[clamp(4rem,6.5vw,5.6rem)] tracking-[-.06em] text-slate-900 sm:mt-7 sm:tracking-[-.075em]">
              Good things happen when you{" "}
              <span className="text-blue-600">book it.</span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-slate-500 sm:mt-6 sm:text-lg sm:leading-8">
              Bookit makes it easier for people to find the services they need
              and for service providers to manage the time they have.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {/* TOGGLE COMING SOON <-> LIVE ROUTES: Swap comments below to switch hero CTAs */}
              <ActionLink
                href="/book"
                label="Book a service"
                className="w-full sm:w-auto"
              />
              <Link
                href={account.href}
                className="inline-flex w-full items-center justify-center rounded-full border border-slate-200 bg-surface px-6 py-3.5 text-sm font-semibold text-slate-900 transition hover:border-blue-600 hover:text-blue-600 sm:w-auto"
              >
                {account.label}
              </Link>
              {/*
              <ComingSoon className="w-full sm:w-auto" />
              */}
            </div>
            <div className="mt-10 flex items-center gap-5 border-t border-slate-100 pt-6">
              <div className="flex -space-x-2">
                {["#F0B6E4", "#C9BBF5", "#FDEAF6"].map((color, i) => (
                  <span
                    key={i}
                    className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-surface text-[10px] font-bold text-[#403563] transition duration-300 hover:-translate-y-1 hover:-rotate-12"
                    style={{ background: color }}
                  >
                    {["T", "M", "A"][i]}
                  </span>
                ))}
              </div>
              <p className="text-xs leading-5 text-slate-400">
                One link. Clear availability.
                <br />
                <span className="font-semibold text-slate-500">
                  Less admin, more doing.
                </span>
              </p>
            </div>
          </div>
          <div
            className="hero-in relative mx-auto w-full max-w-[570px]"
            style={{ animationDelay: "150ms" }}
          >
            <div className="float">
              <CalendarIllustration />
            </div>
            <div
              className="float absolute bottom-2 left-2 hidden rounded-2xl border border-surface bg-surface/90 px-4 py-3 shadow-[0_12px_35px_rgba(30,18,72,.08)] backdrop-blur sm:block"
              style={{ animationDelay: "1s" }}
            >
              <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-slate-400">
                The Bookit difference
              </p>
              <p className="mt-1 text-sm font-bold text-slate-900">
                Your time, made simpler.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Value strip */}
      <Tide />
      <section className="bg-blush-50 px-5 pb-10 pt-4 sm:px-8">
        <div className="mx-auto grid max-w-6xl gap-5 sm:grid-cols-3 sm:gap-8">
          {[
            [
              "01",
              "Find the right service",
              "Discover providers and what they offer.",
            ],
            [
              "02",
              "Choose a time that works",
              "See availability before you reach out.",
            ],
            [
              "03",
              "Get on with your day",
              "Keep the booking details in one place.",
            ],
          ].map(([n, title, desc], i) => (
            <Reveal
              key={n}
              delay={i * 100}
              className="group flex items-start gap-4"
            >
              <span className="inline-block pt-0.5 text-xs font-bold tracking-widest text-blue-600 transition duration-300 group-hover:-rotate-12 group-hover:scale-125">
                {n}
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900">{title}</h3>
                <p className="mt-1 text-xs leading-5 text-slate-500">{desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section
        id="how-it-works"
        className="scroll-mt-24 px-4 py-16 sm:px-8 md:py-20 lg:py-28"
      >
        <div className="mx-auto max-w-6xl">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className={EYEBROW}>A better way to book</p>
            <h2 className={H2}>
              From searching to scheduled. Without the back-and-forth.
            </h2>
            <p className="mt-5 text-base leading-7 text-slate-500">
              Whether you are booking an appointment or running a service
              business, the process should feel straightforward.
            </p>
          </Reveal>
          <Reveal delay={120} className="mt-12 sm:mt-14">
            <Deck items={STEPS} height="h-[26rem] sm:h-96" />
          </Reveal>
        </div>
      </section>

      {/* Booking demo */}
      <section
        id="booking"
        className="scroll-mt-24 bg-slate-50 px-4 py-16 sm:px-8 md:py-20 lg:py-28"
      >
        <div className="mx-auto max-w-6xl">
          <Reveal className="mb-10 flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div className="max-w-xl">
              <p className={EYEBROW}>Try the experience</p>
              <h2 className={H2}>
                Your next appointment is a few clicks away.
              </h2>
              <p className="mt-4 text-sm leading-7 text-slate-500 sm:text-base">
                Explore a sample provider booking page. Choose a service, date
                and time, then walk through a demo deposit.
              </p>
            </div>
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-slate-200 bg-surface px-4 py-2 text-xs font-semibold text-slate-500">
              <span className="h-2 w-2 animate-pulse rounded-full bg-[#27ae70]" />{" "}
              Interactive sample
            </span>
          </Reveal>
          <Reveal delay={100}>
            <BookingWidget />
          </Reveal>
        </div>
      </section>

      {/* Deposit + calendar notifications */}
      <PaymentsSection />

      {/* Providers */}
      <section
        id="for-providers"
        className="scroll-mt-24 px-4 py-16 sm:px-8 md:py-20 lg:py-28"
      >
        <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-2 lg:gap-12">
          <Reveal>
            <p className={EYEBROW}>For service providers</p>
            <h2 className={`${H2} leading-tight`}>
              Spend less time coordinating. More time doing what you do best.
            </h2>
            <p className="mt-5 max-w-lg text-base leading-7 text-slate-500">
              Bookit is being built to give service providers one clear place to
              present their services, manage availability and keep bookings
              organised.
            </p>
            <AutoAccordion
              items={[
                {
                  Icon: Check,
                  title: "Your services, your rules",
                  desc: "Set what you offer, how long it takes and how customers can book.",
                },
                {
                  Icon: Check,
                  title: "A clearer schedule",
                  desc: "See requests and upcoming appointments without digging through chats.",
                },
                {
                  Icon: Check,
                  title: "A booking link you can share",
                  desc: "Give customers a direct route to your services and availability.",
                },
              ]}
            />
            {/* TOGGLE COMING SOON <-> LIVE ROUTES: Swap comments below for provider section CTA */}
            <ActionLink
              href="/dashboard"
              label="Open provider portal"
              tone="dark"
              className="mt-9 w-full sm:w-auto"
            />
            {/*
            <ComingSoon tone="dark" className="mt-9 w-full sm:w-auto" />
            */}
            <p className="mt-3 text-xs text-slate-400">
              Questions? Text{" "}
              <a
                href={PHONE_HREF}
                className="font-semibold text-blue-600 hover:underline"
              >
                {PHONE}
              </a>
            </p>
          </Reveal>
          <Reveal delay={150} className="relative">
            <div className="rounded-[30px] bg-blush-50 p-4 sm:p-8">
              <div
                className={`rounded-[22px] border border-slate-200 bg-surface p-5 shadow-[0_18px_50px_rgba(30,18,72,.06)] sm:p-7 ${CARD_HOVER}`}
              >
                <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-5">
                  <div>
                    <p className="text-xs text-slate-400">Provider workspace</p>
                    <h3 className="mt-1 text-lg font-bold text-slate-900">
                      Your week at a glance
                    </h3>
                  </div>
                  <span className="rounded-full bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-blue-600">
                    Preview
                  </span>
                </div>
                <div className="mt-6 grid grid-cols-2 gap-3">
                  {[
                    ["Upcoming", "12"],
                    ["This month", "48"],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="rounded-2xl bg-slate-50 p-4 transition duration-300 hover:-translate-y-0.5 hover:bg-slate-100"
                    >
                      <p className="text-xs text-slate-400">{label}</p>
                      <p className="mt-2 text-3xl font-semibold tracking-[-1px] text-slate-900">
                        {value}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="mt-6">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-sm font-bold text-slate-900">
                      Upcoming bookings
                    </p>
                    <span className="text-xs text-blue-600">
                      View schedule
                    </span>
                  </div>
                  {[
                    ["09:30", "Mathematics tutoring", "AM"],
                    ["11:00", "Programming lesson", "JD"],
                    ["14:00", "Exam preparation", "SK"],
                  ].map(([time, title, initials], i) => (
                    <div
                      key={time}
                      className="group flex items-center gap-3 border-t border-slate-100 py-4 transition duration-200 hover:bg-slate-50"
                    >
                      <span className="w-12 text-xs font-bold text-slate-500">
                        {time}
                      </span>
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[10px] font-bold transition duration-300 group-hover:-rotate-12 group-hover:scale-110 ${i === 0 ? "bg-slate-100 text-blue-600" : i === 1 ? "bg-blush-50 text-slate-900" : "bg-blue-300 text-slate-900"}`}
                      >
                        {initials}
                      </span>
                      <span className="flex-1 text-xs font-semibold text-slate-700">
                        {title}
                      </span>
                      <span className="h-2 w-2 rounded-full bg-[#27ae70]" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="float absolute -bottom-6 left-3 rounded-2xl border border-slate-200 bg-surface px-4 py-3 shadow-lg sm:-left-5">
              <p className="text-[10px] text-slate-400">A little less admin</p>
              <p className="mt-0.5 text-sm font-bold text-slate-900">
                A lot more clarity.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      <section
        id="testimonials"
        className="scroll-mt-24 px-4 py-16 sm:px-8 md:py-20 lg:py-28"
      >
        <Reveal className="mx-auto max-w-2xl text-center">
          <p className={EYEBROW}>Testimonials</p>
          <h2 className={H2}>Made for people who work by appointment.</h2>
          <p className="mt-5 text-base leading-7 text-slate-500">
            From lessons to locs, one link keeps the day running.
          </p>
        </Reveal>
        <Reveal delay={120} className="mt-10 sm:mt-14">
          <Deck items={TESTIMONIALS} height="h-[30rem] sm:h-96" />
        </Reveal>
        <p className="mt-3 text-center text-xs text-slate-400">
          Sample stories, shown for preview.
        </p>
      </section>

      {/* CTA */}
      <section
        id="get-started"
        className="scroll-mt-24 px-5 pb-6 pt-6 sm:px-8 sm:pb-10"
      >
        <Reveal className="mx-auto max-w-6xl overflow-hidden rounded-[30px] bg-gradient-to-br from-blush-50 via-blush-100 to-blue-300 px-6 py-14 text-center text-slate-900 sm:px-12 sm:py-20">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-blue-700">
            Make time for what matters
          </p>
          <h2 className="mx-auto mt-5 max-w-2xl text-balance text-3xl font-semibold leading-[1.1] tracking-[-.055em] sm:text-4xl lg:text-5xl">
            Less arranging. More getting things done.
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-slate-700 sm:text-base">
            Bookit brings service providers and the people looking for them a
            little closer together.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-4">
            {/* TOGGLE COMING SOON <-> LIVE ROUTES: Swap comments below to switch bottom CTA */}
            {/* <ComingSoon tone="light" className="w-full sm:w-auto" /> */}

            <div className="flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
              <ActionLink
                href="/book"
                label="Book a service"
                tone="light"
                className="w-full sm:w-auto"
              />
              <ActionLink
                href="/dashboard"
                label="Open provider portal"
                tone="blue"
                className="w-full sm:w-auto"
              />
            </div>

            <a
              href={PHONE_HREF}
              className="group inline-flex items-center gap-2 text-sm font-semibold text-slate-700 transition hover:text-blue-700"
            >
              <Phone
                size={15}
                className="transition-transform duration-300 group-hover:-rotate-12"
              />{" "}
              {PHONE}
            </a>
          </div>
        </Reveal>
      </section>

      <Tide />
      <footer className="bg-blush-50 px-5 pb-8 pt-4 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
          <Brand href="#" />
          <p className="text-xs text-slate-500">
            © 2026 Bookit. Make time for what matters.
          </p>
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs font-medium text-slate-500">
            {/* TOGGLE COMING SOON <-> LIVE ROUTES: Comment/uncomment footer links below */}
            <Link href="/book" className="transition hover:text-blue-600">
              Book a service
            </Link>
            <Link
              href={account.href}
              className="transition hover:text-blue-600"
            >
              {account.label}
            </Link>
            <Link href="/dashboard" className="transition hover:text-blue-600">
              Provider portal
            </Link>
            <a href={PHONE_HREF} className="transition hover:text-blue-600">
              Contact: {PHONE}
            </a>
          </div>
        </div>
      </footer>
    </main>
  );
}
