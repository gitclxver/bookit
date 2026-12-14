"use client";

import {
  useMemo,
  useState,
  useEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import Link from "next/link";
import { GeistSans } from "geist/font/sans";
import { warmUpBackend } from "@/lib/server-warmup";
import {
  ArrowRight,
  Bell,
  CalendarCheck,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  Menu,
  Phone,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";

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
  ["For providers", "#for-providers"],
  ["Find a service", "#booking"],
];

const EYEBROW = "text-xs font-bold uppercase tracking-[.18em] text-[#3978f6]";
const H2 =
  "mt-4 text-3xl font-semibold tracking-[-.055em] text-[#101828] sm:text-5xl";
const INPUT =
  "mt-2 h-12 w-full rounded-xl border border-[#dfe5ee] px-4 text-sm outline-none transition placeholder:text-[#a0a8b5] focus:border-[#3978f6] focus:ring-4 focus:ring-[#3978f6]/10";
const CARD_HOVER =
  "transition duration-300 hover:-translate-y-1 hover:border-[#d6e3fb] hover:shadow-[0_16px_45px_rgba(16,24,40,.06)]";

const startOfToday = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

const money = (amount: number) =>
  new Intl.NumberFormat("en-NA", {
    style: "currency",
    currency: "NAD",
    maximumFractionDigits: 0,
  }).format(amount);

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

const SOON_STYLES = {
  blue: "bg-[#3978f6] text-white shadow-[0_8px_20px_rgba(57,120,246,.2)] hover:bg-[#2465e8]",
  dark: "bg-[#101828] text-white hover:bg-[#26354d]",
  light: "bg-white text-[#101828] hover:bg-[#edf3ff]",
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
        size={16}
        className="transition-transform duration-300 group-hover:translate-x-1"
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

function Brand({ light = false }: { light?: boolean }) {
  return (
    <a
      href="#"
      aria-label="Bookit home"
      className="group inline-flex items-center text-[25px] font-extrabold tracking-[-1.8px]"
    >
      <span className={light ? "text-white" : "text-[#101828]"}>Book</span>
      <span className="text-[#3978f6]">IT</span>
      <span
        className={`ml-1 mt-3 h-1.5 w-1.5 rounded-full transition duration-500 group-hover:scale-150 ${light ? "bg-white" : "bg-[#3978f6]"}`}
      />
    </a>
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
            floodColor="#1e3a8a"
            floodOpacity=".12"
          />
        </filter>
      </defs>
      <circle cx="285" cy="185" r="166" fill="#edf4ff" />
      <circle cx="430" cy="80" r="24" fill="#dce9ff" />
      <circle cx="92" cy="295" r="14" fill="#dce9ff" />
      <g filter="url(#softShadow)">
        <rect x="133" y="43" width="294" height="306" rx="24" fill="#fff" />
        <path
          d="M133 67c0-13.255 10.745-24 24-24h246c13.255 0 24 10.745 24 24v55H133V67Z"
          fill="#3978f6"
        />
        <rect x="179" y="31" width="12" height="35" rx="6" fill="#1f56c5" />
        <rect x="369" y="31" width="12" height="35" rx="6" fill="#1f56c5" />
        <text x="165" y="91" fill="#fff" fontSize="16" fontWeight="700">
          Your schedule
        </text>
        {days.map((d, i) => (
          <text
            key={d}
            x={165 + i * 55}
            y="151"
            fill="#98a2b3"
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
                fill={active ? "#3978f6" : "#f3f6fb"}
              />
              <text
                x={x + 18.5}
                y={y + 19}
                textAnchor="middle"
                fontSize="11"
                fontWeight="600"
                fill={active ? "#fff" : "#667085"}
              >
                {i + 1}
              </text>
            </g>
          );
        })}
        <rect x="279" y="272" width="126" height="46" rx="12" fill="#eef5ff" />
        <circle cx="298" cy="295" r="11" fill="#d7e7ff" />
        <path
          d="m293 295 4 4 7-8"
          fill="none"
          stroke="#3978f6"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x="316" y="292" fill="#344054" fontSize="10" fontWeight="700">
          Booking confirmed
        </text>
        <text x="316" y="306" fill="#98a2b3" fontSize="9">
          10:30 · Wednesday
        </text>
      </g>
      <g filter="url(#softShadow)">
        <rect x="20" y="170" width="160" height="88" rx="18" fill="#fff" />
        <circle cx="52" cy="213" r="17" fill="#e8f0ff" />
        <path
          d="M45 213h14M52 206v14"
          stroke="#3978f6"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <text x="79" y="207" fill="#667085" fontSize="10" fontWeight="600">
          New booking
        </text>
        <text x="79" y="225" fill="#101828" fontSize="13" fontWeight="700">
          Just scheduled
        </text>
        <text x="79" y="240" fill="#98a2b3" fontSize="9">
          No back-and-forth
        </text>
      </g>
      <g filter="url(#softShadow)">
        <rect x="376" y="287" width="164" height="76" rx="17" fill="#fff" />
        <circle cx="405" cy="325" r="15" fill="#e8f8ef" />
        <path
          d="m398 325 5 5 9-11"
          fill="none"
          stroke="#16a36a"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <text x="430" y="320" fill="#667085" fontSize="10" fontWeight="600">
          Your time, protected
        </text>
        <text x="430" y="338" fill="#101828" fontSize="12" fontWeight="700">
          One simple link
        </text>
      </g>
    </svg>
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
      className="min-h-[560px] rounded-[28px] border border-[#e8edf5] bg-white shadow-[0_24px_70px_rgba(16,24,40,.08)]"
    />
  );
}

function BookingPanel() {
  const [today] = useState(startOfToday);
  const [serviceId, setServiceId] = useState(SERVICES[0].id);
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d;
  });
  const [selectedTime, setSelectedTime] = useState("10:30");
  const [step, setStep] = useState<"schedule" | "details" | "confirmed">(
    "schedule",
  );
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

  function submitBooking() {
    if (!name.trim() || !email.trim())
      return setError("Enter your name and email to continue.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      return setError("Enter a valid email address.");
    const booking: SavedBooking = {
      id: `BK-${1001 + bookings.length}`,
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
    setError("");
    setStep("confirmed");
  }

  const primaryBtn =
    "group inline-flex items-center justify-center gap-2 rounded-full bg-[#3978f6] px-6 py-3.5 text-sm font-semibold text-white transition duration-300 hover:bg-[#2465e8] disabled:cursor-not-allowed disabled:bg-[#b7c9ed]";
  const arrow = "transition-transform duration-300 group-hover:translate-x-1";

  return (
    <div className="overflow-hidden rounded-[28px] border border-[#e8edf5] bg-white shadow-[0_24px_70px_rgba(16,24,40,.08)]">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#edf0f5] px-5 py-5 sm:px-8">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[.16em] text-[#3978f6]">
            Live booking preview
          </p>
          <h3 className="mt-1 text-lg font-bold tracking-[-.5px] text-[#101828]">
            Book a session with Ndeapo
          </h3>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#f0f7f3] px-3 py-1.5 text-xs font-semibold text-[#21845b]">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#27ae70]" />{" "}
          Demo availability
        </span>
      </div>

      {step === "confirmed" ? (
        <div className="flex min-h-[430px] flex-col items-center justify-center px-5 py-12 text-center">
          <div className="pop-in flex h-16 w-16 items-center justify-center rounded-full bg-[#eaf8f0] text-[#219765]">
            <Check size={30} strokeWidth={2.5} />
          </div>
          <h4 className="mt-6 text-2xl font-bold tracking-[-.8px] text-[#101828]">
            Booking request saved
          </h4>
          <p className="mt-2 max-w-sm text-sm leading-6 text-[#667085]">
            Your demo booking for {service.name.toLowerCase()} on{" "}
            {formattedDate} at {selectedTime} has been saved in this browser.
          </p>
          <div className="mt-6 w-full max-w-sm space-y-3 rounded-2xl bg-[#f8faff] p-4 text-left text-sm">
            {[
              ["Reference", bookings[0]?.id ?? "Saved locally"],
              ["Service", service.name],
              ["Estimated price", money(service.price)],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3">
                <span className="text-[#667085]">{k}</span>
                <strong className="text-right">{v}</strong>
              </div>
            ))}
          </div>
          <button
            onClick={() => {
              setStep("schedule");
              setName("");
              setEmail("");
            }}
            className="mt-7 rounded-full bg-[#3978f6] px-6 py-3 text-sm font-semibold text-white transition duration-300 hover:-translate-y-0.5 hover:bg-[#2465e8]"
          >
            Make another booking
          </button>
        </div>
      ) : step === "details" ? (
        <div className="grid gap-8 p-5 sm:p-8 md:grid-cols-[1fr_270px]">
          <div>
            <button
              onClick={() => setStep("schedule")}
              className="group mb-6 inline-flex items-center gap-2 text-sm font-semibold text-[#667085] hover:text-[#3978f6]"
            >
              <ChevronLeft
                size={16}
                className="transition-transform duration-300 group-hover:-translate-x-1"
              />{" "}
              Back to times
            </button>
            <h4 className="text-xl font-bold tracking-[-.6px] text-[#101828]">
              Your details
            </h4>
            <p className="mt-1 text-sm text-[#667085]">Who should we expect?</p>
            <label className="mt-7 block text-sm font-semibold text-[#344054]">
              Full name
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Alex Smith"
              className={INPUT}
            />
            <label className="mt-5 block text-sm font-semibold text-[#344054]">
              Email address
            </label>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              type="email"
              placeholder="you@example.com"
              className={INPUT}
            />
            {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
            <button
              onClick={submitBooking}
              className={`${primaryBtn} mt-7 w-full sm:w-auto`}
            >
              Request booking <ArrowRight size={16} className={arrow} />
            </button>
            <p className="mt-3 text-xs leading-5 text-[#98a2b3]">
              Demo only: no payment is collected and no notification is sent.
            </p>
          </div>
          <aside className="h-fit rounded-2xl bg-[#f7f9fc] p-5">
            <p className="text-xs font-bold uppercase tracking-[.12em] text-[#98a2b3]">
              Your appointment
            </p>
            <p className="mt-4 font-bold text-[#101828]">{service.name}</p>
            <p className="mt-2 flex items-center gap-2 text-sm text-[#667085]">
              <CalendarDays size={15} />
              {formattedDate}
            </p>
            <p className="mt-2 flex items-center gap-2 text-sm text-[#667085]">
              <Clock3 size={15} />
              {selectedTime} · {service.duration} min
            </p>
            <div className="my-4 border-t border-[#e5eaf1]" />
            <div className="flex justify-between text-sm">
              <span className="text-[#667085]">Estimated total</span>
              <strong className="text-[#101828]">{money(service.price)}</strong>
            </div>
          </aside>
        </div>
      ) : (
        <div className="grid md:grid-cols-[.88fr_1.12fr]">
          <div className="border-b border-[#edf0f5] p-5 sm:p-8 md:border-b-0 md:border-r">
            <p className="text-xs font-bold uppercase tracking-[.13em] text-[#98a2b3]">
              1. Choose a service
            </p>
            <div className="mt-4 space-y-2">
              {SERVICES.map((item) => (
                <button
                  key={item.id}
                  onClick={() => setServiceId(item.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition duration-200 hover:-translate-y-0.5 ${serviceId === item.id ? "border-[#3978f6] bg-[#f4f8ff] ring-1 ring-[#3978f6]/10" : "border-[#e8edf5] hover:border-[#b8cdf7]"}`}
                >
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-semibold text-[#101828]">
                      {item.name}
                    </span>
                    {serviceId === item.id && (
                      <Check
                        size={17}
                        className="pop-in shrink-0 text-[#3978f6]"
                      />
                    )}
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-[#667085]">
                    {item.description}
                  </span>
                  <span className="mt-3 flex items-center justify-between text-xs font-semibold text-[#667085]">
                    <span>{item.duration} min</span>
                    <span className="text-[#101828]">
                      {money(item.price)}
                      {item.unit === "hour" ? " / hr" : ""}
                    </span>
                  </span>
                </button>
              ))}
            </div>
            <div className="mt-6 flex items-center gap-2 text-xs text-[#98a2b3]">
              <ShieldCheck size={15} className="shrink-0 text-[#3978f6]" /> Your
              details are only used for this demo.
            </div>
          </div>

          <div className="p-5 sm:p-8">
            <p className="text-xs font-bold uppercase tracking-[.13em] text-[#98a2b3]">
              2. Pick a date and time
            </p>
            <div className="mt-4 flex items-center justify-between">
              <h4 className="font-bold text-[#101828]">{monthLabel}</h4>
              <div className="flex gap-1">
                <button
                  aria-label="Previous month"
                  onClick={() => setMonthOffset((v) => Math.max(0, v - 1))}
                  disabled={monthOffset === 0}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#667085] transition duration-300 hover:-rotate-12 hover:bg-[#f2f5fa] disabled:opacity-30"
                >
                  <ChevronLeft size={17} />
                </button>
                <button
                  aria-label="Next month"
                  onClick={() => setMonthOffset((v) => Math.min(5, v + 1))}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-[#667085] transition duration-300 hover:rotate-12 hover:bg-[#f2f5fa]"
                >
                  <ChevronRight size={17} />
                </button>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-7 gap-y-1.5 text-center sm:gap-y-2">
              {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
                <span
                  key={`${d}-${i}`}
                  className="pb-2 text-[11px] font-bold text-[#98a2b3]"
                >
                  {d}
                </span>
              ))}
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
                    className={`mx-auto flex h-8 w-8 items-center justify-center rounded-full text-sm font-medium transition duration-200 sm:h-9 sm:w-9 ${active ? "scale-105 bg-[#3978f6] text-white shadow-sm" : disabled ? "cursor-not-allowed text-[#d0d5dd]" : "text-[#344054] hover:scale-110 hover:bg-[#edf4ff] hover:text-[#3978f6]"}`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
            <div className="mt-6 border-t border-[#edf0f5] pt-5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-[#101828]">
                  {selectedDate.toLocaleDateString("en", {
                    weekday: "long",
                    day: "numeric",
                    month: "short",
                  })}
                </p>
                <span className="text-xs text-[#98a2b3]">Available times</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 min-[420px]:grid-cols-4">
                {TIMES.map((time, i) => {
                  const unavailable = (selectedDate.getDate() + i) % 7 === 0;
                  return (
                    <button
                      key={time}
                      disabled={unavailable}
                      onClick={() => setSelectedTime(time)}
                      className={`rounded-xl border px-2 py-2.5 text-sm font-semibold transition duration-200 ${selectedTime === time ? "border-[#3978f6] bg-[#3978f6] text-white" : unavailable ? "cursor-not-allowed border-[#f0f2f5] text-[#c5cbd4] line-through" : "border-[#dfe6f0] text-[#475467] hover:-translate-y-0.5 hover:border-[#3978f6] hover:text-[#3978f6]"}`}
                    >
                      {time}
                    </button>
                  );
                })}
              </div>
              <button
                disabled={!selectedTime || selectedIsPast}
                onClick={() => setStep("details")}
                className={`${primaryBtn} mt-5 w-full`}
              >
                Continue <ArrowRight size={16} className={arrow} />
              </button>
              <p className="mt-3 text-center text-[11px] text-[#98a2b3]">
                This is a sample schedule. Real availability will come from the
                Bookit API.
              </p>
            </div>
          </div>
        </div>
      )}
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
  const points = [
    [
      CreditCard,
      "Deposit confirmed",
      "The slot is locked the moment the deposit lands, and a receipt follows.",
    ],
    [
      CalendarCheck,
      "Calendar invite sent",
      "The appointment is added to the provider's and the customer's calendars.",
    ],
    [
      Bell,
      "Reminders before the session",
      "A nudge goes out 24 hours and 1 hour before, so nobody forgets.",
    ],
  ] as const;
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
      className="scroll-mt-24 border-y border-[#edf0f5] bg-[#fbfcfe] px-5 py-20 sm:px-8 sm:py-28"
    >
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
        <Reveal>
          <p className={EYEBROW}>Deposits and reminders</p>
          <h2 className={`${H2} leading-tight`}>
            Deposit paid. Invite sent. Nobody forgets.
          </h2>
          <p className="mt-5 max-w-lg text-base leading-7 text-[#667085]">
            Once a customer confirms and pays a deposit, everything else happens
            on its own, for both sides of the booking.
          </p>
          <div className="mt-8 space-y-5">
            {points.map(([Icon, title, desc]) => (
              <div key={title} className="group flex gap-4">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#edf4ff] text-[#3978f6] transition duration-500 group-hover:rotate-[360deg] group-hover:bg-[#3978f6] group-hover:text-white">
                  <Icon size={17} />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-[#101828]">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-[#667085]">
                    {desc}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Reveal>

        <Reveal delay={150} className="space-y-4">
          <div
            className={`rounded-[24px] border border-[#e8edf5] bg-white p-5 shadow-[0_18px_50px_rgba(16,24,40,.06)] sm:p-7 ${CARD_HOVER}`}
          >
            <div className="flex items-center gap-4 border-b border-[#edf0f5] pb-5">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#eaf8f0] text-[#219765]">
                <Check size={24} strokeWidth={2.5} />
              </span>
              <div>
                <p className="text-xs text-[#98a2b3]">Payment confirmation</p>
                <h3 className="text-lg font-bold text-[#101828]">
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
                  <span className="text-[#667085]">{k}</span>
                  <strong className="text-right text-[#101828]">{v}</strong>
                </div>
              ))}
            </div>
          </div>

          <div
            className={`rounded-[24px] bg-[#101828] p-5 text-white sm:p-6 ${CARD_HOVER}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-bold">Calendar notifications</p>
              <div className="flex rounded-full bg-white/10 p-1 text-xs font-semibold">
                {(["24", "1"] as const).map((v) => (
                  <button
                    key={v}
                    onClick={() => setLead(v)}
                    className={`rounded-full px-3 py-1.5 transition duration-200 ${lead === v ? "bg-white text-[#101828]" : "text-[#c1c9d5] hover:text-white"}`}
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
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#3978f6]">
                    <Icon size={17} />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[11px] text-[#9dbdff]">{meta}</p>
                    <p className="text-sm font-semibold">{title}</p>
                    <p className="text-xs text-[#c1c9d5]">{body}</p>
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

  useEffect(() => {
    void warmUpBackend();
  }, []);

  return (
    <main
      className={`${GeistSans.className} min-h-screen overflow-x-hidden bg-white text-[#101828] antialiased selection:bg-[#dce9ff] selection:text-[#1749a8]`}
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
        .float {
          animation: bk-float 5s ease-in-out infinite;
        }
        .pop-in {
          animation: bk-pop 0.4s cubic-bezier(0.4, 0, 0.2, 1) both;
        }
        @media (prefers-reduced-motion: reduce) {
          html {
            scroll-behavior: auto;
          }
          .hero-in,
          .float,
          .pop-in {
            animation: none;
          }
        }
      `}</style>

      {/* Floating navigation */}
      <header className="fixed left-0 right-0 top-3 z-50 px-3 sm:top-5 sm:px-4">
        <nav className="mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-full border border-white/80 bg-white/90 px-4 py-2.5 shadow-[0_8px_35px_rgba(16,24,40,.08)] backdrop-blur-xl sm:px-7 sm:py-3">
          <Brand />
          {/* Middle: section anchors only */}
          <div className="hidden items-center gap-8 md:flex">
            {NAV.map(([label, href]) => (
              <a
                key={href}
                href={href}
                className="text-[13px] font-medium text-[#667085] transition hover:text-[#101828]"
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
              className="hidden items-center gap-1.5 rounded-full border border-[#e5eaf2] bg-white px-4 py-2 text-[13px] font-semibold text-[#3978f6] transition duration-300 hover:-translate-y-0.5 hover:border-[#3978f6] hover:bg-[#f4f8ff] md:inline-flex"
            >
              Book a service
            </Link>

            {/* TOGGLE COMING SOON <-> LIVE ROUTES: Swap comments below to switch header CTA */}
            {/* <ComingSoon
              tone="dark"
              className="hidden !px-5 !py-2.5 text-[13px] md:inline-flex"
            /> */}

            <ActionLink
              href="/dashboard"
              label="Provider portal"
              tone="dark"
              className="hidden !px-5 !py-2.5 text-[13px] md:inline-flex"
            />

            <button
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle navigation"
              aria-expanded={mobileOpen}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f4f6f9] text-[#344054] transition duration-300 hover:bg-[#e8f0ff] md:hidden"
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
          <div className="pop-in mx-auto mt-2 max-w-6xl rounded-3xl border border-[#edf0f5] bg-white p-4 shadow-xl md:hidden">
            {NAV.map(([label, href]) => (
              <a
                key={href}
                href={href}
                onClick={() => setMobileOpen(false)}
                className="block rounded-xl px-4 py-3 text-sm font-semibold text-[#475467] hover:bg-[#f7f9fc]"
              >
                {label}
              </a>
            ))}
            {/* Book a service in mobile menu */}
            <Link
              href="/book"
              onClick={() => setMobileOpen(false)}
              className="block rounded-xl px-4 py-3 text-sm font-semibold text-[#3978f6] hover:bg-[#f7f9fc]"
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
      <section className="relative px-5 pb-14 pt-28 sm:px-8 sm:pb-24 sm:pt-44">
        <div className="pointer-events-none absolute -right-40 top-20 h-[500px] w-[500px] rounded-full bg-[#f1f6ff] blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-[1.03fr_.97fr] lg:gap-5">
          <div className="hero-in max-w-xl">
            <div className="inline-flex items-center rounded-full border border-[#e7edf7] bg-white px-3.5 py-2 text-xs font-semibold text-[#475467] shadow-sm">
              A simpler way to make time
            </div>
            <h1 className="mt-6 text-[clamp(2.6rem,10vw,5.6rem)] font-semibold leading-[1] tracking-[-.06em] text-[#101828] sm:mt-7 sm:tracking-[-.075em]">
              Good things happen when you{" "}
              <span className="text-[#3978f6]">book it.</span>
            </h1>
            <p className="mt-5 max-w-lg text-base leading-7 text-[#667085] sm:mt-6 sm:text-lg sm:leading-8">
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
                href="/profile"
                className="inline-flex w-full items-center justify-center rounded-full border border-[#dfe5ee] bg-white px-6 py-3.5 text-sm font-semibold text-[#101828] transition hover:border-[#3978f6] hover:text-[#3978f6] sm:w-auto"
              >
                My profile
              </Link>
              {/*
              <ComingSoon className="w-full sm:w-auto" />
              */}
            </div>
            <div className="mt-10 flex items-center gap-5 border-t border-[#edf0f5] pt-6">
              <div className="flex -space-x-2">
                {["#f0c6a4", "#a9c5e8", "#d6b6a1"].map((color, i) => (
                  <span
                    key={i}
                    className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-[10px] font-bold text-[#344054] transition duration-300 hover:-translate-y-1 hover:-rotate-12"
                    style={{ background: color }}
                  >
                    {["T", "M", "A"][i]}
                  </span>
                ))}
              </div>
              <p className="text-xs leading-5 text-[#98a2b3]">
                One link. Clear availability.
                <br />
                <span className="font-semibold text-[#667085]">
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
              className="float absolute bottom-2 left-2 hidden rounded-2xl border border-white bg-white/90 px-4 py-3 shadow-[0_12px_35px_rgba(16,24,40,.08)] backdrop-blur sm:block"
              style={{ animationDelay: "1s" }}
            >
              <p className="text-[10px] font-semibold uppercase tracking-[.12em] text-[#98a2b3]">
                The Bookit difference
              </p>
              <p className="mt-1 text-sm font-bold text-[#101828]">
                Your time, made simpler.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Value strip */}
      <section className="border-y border-[#edf0f5] bg-[#fbfcfe] px-5 py-7 sm:px-8">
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
              <span className="inline-block pt-0.5 text-xs font-bold tracking-widest text-[#3978f6] transition duration-300 group-hover:-rotate-12 group-hover:scale-125">
                {n}
              </span>
              <div>
                <h3 className="text-sm font-bold text-[#101828]">{title}</h3>
                <p className="mt-1 text-xs leading-5 text-[#98a2b3]">{desc}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section
        id="how-it-works"
        className="scroll-mt-28 px-5 py-20 sm:px-8 sm:py-28"
      >
        <div className="mx-auto max-w-6xl">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className={EYEBROW}>A better way to book</p>
            <h2 className={H2}>
              From searching to scheduled. Without the back-and-forth.
            </h2>
            <p className="mt-5 text-base leading-7 text-[#667085]">
              Whether you are booking an appointment or running a service
              business, the process should feel straightforward.
            </p>
          </Reveal>
          <div className="mt-12 grid gap-5 sm:mt-14 md:grid-cols-3">
            {[
              {
                n: "01",
                title: "Discover",
                text: "Explore services, compare options and find a provider who fits your needs.",
                icon: <Search size={20} />,
              },
              {
                n: "02",
                title: "Book",
                text: "Choose a service, pick an available time and send your booking in a few steps.",
                icon: <CalendarDays size={20} />,
              },
              {
                n: "03",
                title: "Stay in sync",
                text: "Keep appointment details clear, with fewer messages and fewer missed details.",
                icon: <Clock3 size={20} />,
              },
            ].map((item, i) => (
              <Reveal key={item.n} delay={i * 120}>
                <div
                  className={`group h-full rounded-[24px] border border-[#edf0f5] bg-white p-6 sm:p-7 ${CARD_HOVER}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#eff5ff] text-[#3978f6] transition duration-500 group-hover:rotate-[360deg] group-hover:bg-[#3978f6] group-hover:text-white">
                      {item.icon}
                    </span>
                    <span className="text-xs font-bold tracking-widest text-[#c2cbd8]">
                      {item.n}
                    </span>
                  </div>
                  <h3 className="mt-8 text-xl font-bold tracking-[-.5px] text-[#101828]">
                    {item.title}
                  </h3>
                  <p className="mt-3 text-sm leading-6 text-[#667085]">
                    {item.text}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Booking demo */}
      <section
        id="booking"
        className="scroll-mt-24 bg-[#f8faff] px-5 py-20 sm:px-8 sm:py-28"
      >
        <div className="mx-auto max-w-6xl">
          <Reveal className="mb-10 flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div className="max-w-xl">
              <p className={EYEBROW}>Try the experience</p>
              <h2 className={H2}>
                Your next appointment is a few clicks away.
              </h2>
              <p className="mt-4 text-sm leading-7 text-[#667085] sm:text-base">
                Explore a sample provider booking page. Choose a service, date
                and time, then submit a demo booking.
              </p>
            </div>
            <span className="inline-flex w-fit items-center gap-2 rounded-full border border-[#e5ebf4] bg-white px-4 py-2 text-xs font-semibold text-[#667085]">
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
        className="scroll-mt-24 px-5 py-20 sm:px-8 sm:py-28"
      >
        <div className="mx-auto grid max-w-6xl items-center gap-14 lg:grid-cols-2 lg:gap-12">
          <Reveal>
            <p className={EYEBROW}>For service providers</p>
            <h2 className={`${H2} leading-tight`}>
              Spend less time coordinating. More time doing what you do best.
            </h2>
            <p className="mt-5 max-w-lg text-base leading-7 text-[#667085]">
              Bookit is being built to give service providers one clear place to
              present their services, manage availability and keep bookings
              organised.
            </p>
            <div className="mt-8 space-y-5">
              {[
                [
                  "Your services, your rules",
                  "Set what you offer, how long it takes and how customers can book.",
                ],
                [
                  "A clearer schedule",
                  "See requests and upcoming appointments without digging through chats.",
                ],
                [
                  "A booking link you can share",
                  "Give customers a direct route to your services and availability.",
                ],
              ].map(([title, desc]) => (
                <div key={title} className="group flex gap-4">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#edf4ff] text-[#3978f6] transition duration-500 group-hover:rotate-[360deg] group-hover:bg-[#3978f6] group-hover:text-white">
                    <Check size={14} />
                  </span>
                  <div>
                    <h3 className="text-sm font-bold text-[#101828]">
                      {title}
                    </h3>
                    <p className="mt-1 text-sm leading-6 text-[#667085]">
                      {desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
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
            <p className="mt-3 text-xs text-[#98a2b3]">
              Questions? Text{" "}
              <a
                href={PHONE_HREF}
                className="font-semibold text-[#3978f6] hover:underline"
              >
                {PHONE}
              </a>
            </p>
          </Reveal>
          <Reveal delay={150} className="relative">
            <div className="rounded-[30px] bg-[#f4f7fc] p-4 sm:p-8">
              <div
                className={`rounded-[22px] border border-[#e8edf5] bg-white p-5 shadow-[0_18px_50px_rgba(16,24,40,.06)] sm:p-7 ${CARD_HOVER}`}
              >
                <div className="flex items-center justify-between gap-3 border-b border-[#edf0f5] pb-5">
                  <div>
                    <p className="text-xs text-[#98a2b3]">Provider workspace</p>
                    <h3 className="mt-1 text-lg font-bold text-[#101828]">
                      Your week at a glance
                    </h3>
                  </div>
                  <span className="rounded-full bg-[#eff5ff] px-3 py-1.5 text-[11px] font-bold text-[#3978f6]">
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
                      className="rounded-2xl bg-[#f8faff] p-4 transition duration-300 hover:-translate-y-0.5 hover:bg-[#edf4ff]"
                    >
                      <p className="text-xs text-[#98a2b3]">{label}</p>
                      <p className="mt-2 text-3xl font-semibold tracking-[-1px] text-[#101828]">
                        {value}
                      </p>
                    </div>
                  ))}
                </div>
                <div className="mt-6">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-sm font-bold text-[#101828]">
                      Upcoming bookings
                    </p>
                    <span className="text-xs text-[#3978f6]">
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
                      className="group flex items-center gap-3 border-t border-[#f0f2f6] py-4 transition duration-200 hover:bg-[#fafcff]"
                    >
                      <span className="w-12 text-xs font-bold text-[#667085]">
                        {time}
                      </span>
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[10px] font-bold transition duration-300 group-hover:-rotate-12 group-hover:scale-110 ${i === 0 ? "bg-[#edf4ff] text-[#3978f6]" : i === 1 ? "bg-[#f3edff] text-[#7955c7]" : "bg-[#fff3e8] text-[#bd763b]"}`}
                      >
                        {initials}
                      </span>
                      <span className="flex-1 text-xs font-semibold text-[#344054]">
                        {title}
                      </span>
                      <span className="h-2 w-2 rounded-full bg-[#27ae70]" />
                    </div>
                  ))}
                </div>
              </div>
            </div>
            <div className="float absolute -bottom-6 left-3 rounded-2xl border border-[#e8edf5] bg-white px-4 py-3 shadow-lg sm:-left-5">
              <p className="text-[10px] text-[#98a2b3]">A little less admin</p>
              <p className="mt-0.5 text-sm font-bold text-[#101828]">
                A lot more clarity.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* CTA */}
      <section className="px-5 pb-16 pt-6 sm:px-8 sm:pb-24">
        <Reveal className="mx-auto max-w-6xl overflow-hidden rounded-[30px] bg-[#101828] px-6 py-14 text-center text-white sm:px-12 sm:py-20">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-[#9dbdff]">
            Make time for what matters
          </p>
          <h2 className="mx-auto mt-5 max-w-2xl text-3xl font-semibold tracking-[-.055em] sm:text-5xl">
            Less arranging. More getting things done.
          </h2>
          <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-[#c1c9d5] sm:text-base">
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
              className="group inline-flex items-center gap-2 text-sm font-semibold text-[#c1c9d5] transition hover:text-white"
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

      <footer className="border-t border-[#edf0f5] px-5 py-8 sm:px-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
          <Brand />
          <p className="text-xs text-[#98a2b3]">
            © 2026 Bookit. Make time for what matters.
          </p>
          <div className="flex flex-wrap justify-center gap-x-5 gap-y-2 text-xs font-medium text-[#667085]">
            {/* TOGGLE COMING SOON <-> LIVE ROUTES: Comment/uncomment footer links below */}
            <Link href="/book" className="transition hover:text-[#3978f6]">
              Book a service
            </Link>
            <Link href="/profile" className="transition hover:text-[#3978f6]">
              Customer profile
            </Link>
            <Link href="/dashboard" className="transition hover:text-[#3978f6]">
              Provider portal
            </Link>
            <a href={PHONE_HREF} className="transition hover:text-[#3978f6]">
              Contact: {PHONE}
            </a>
          </div>
        </div>
      </footer>
    </main>
  );
}
