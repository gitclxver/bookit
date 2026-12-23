"use client";

import { useCallback, useState } from "react";
import { FADE_MS, TourOverlay, type TourStep } from "@/components/dashboard/tour";
import { toIsoDate } from "@/lib/slots";
import type { Booking } from "@/types/api";

export type ProfileTab = "bookings" | "book" | "notifications" | "track" | "manage";

const DEMO_ID = -1;

const STEPS: (TourStep & { tab: ProfileTab })[] = [
  {
    tab: "bookings",
    title: "Welcome to your profile",
    text: "This short tour shows you how to book, pay and make changes. It takes about a minute.",
  },
  {
    tab: "book",
    target: "provider-search",
    title: "Find who you want to book",
    text: "Type a business name or username. Then pick a service, a day and a time.",
    action: "Find a provider now",
  },
  {
    tab: "bookings",
    target: "customer-demo",
    title: "See your bookings",
    text: "Here is a pretend booking. You can see when it is, what it costs and whether it is confirmed.",
  },
  {
    tab: "bookings",
    target: "customer-demo-actions",
    title: "Pay, move or cancel",
    text: "Use these buttons to pay a deposit, pick a new time, cancel, or add it to your calendar.",
  },
  {
    tab: "notifications",
    target: "customer-notifications",
    title: "Know what changed",
    text: "When a provider confirms, moves or cancels a booking, you will see it here.",
  },
  {
    tab: "track",
    target: "customer-track",
    title: "Find any booking",
    text: "Booked without signing in? Enter the reference, which starts with BK, to find it. That is the end of the tour.",
  },
];

const doneKey = (email: string) => `bookit_customer_tour_done:${email}`;

export function markTourDone(email: string) {
  try {
    window.localStorage.setItem(doneKey(email), "1");
  } catch {
  }
}

export function useCustomerTour(setTab: (tab: ProfileTab) => void) {
  const [index, setIndex] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [email, setEmail] = useState("");

  const go = useCallback(
    (next: number) => {
      setIndex(next);
      setPaused(false);
      setTab(STEPS[next].tab);
    },
    [setTab],
  );

  const start = useCallback(
    (forEmail: string) => {
      setEmail(forEmail);
      go(0);
    },
    [go],
  );

  const offer = useCallback(
    (forEmail: string) => {
      try {
        if (window.localStorage.getItem(doneKey(forEmail))) return;
      } catch {
        return;
      }
      start(forEmail);
    },
    [start],
  );

  const finish = useCallback(() => {
    markTourDone(email);
    setLeaving(true);
    window.setTimeout(() => {
      setIndex(null);
      setPaused(false);
      setLeaving(false);
      if (!paused) setTab("bookings");
    }, FADE_MS);
  }, [email, paused, setTab]);

  return {
    start,
    offer,
    demo: index === null ? null : demoBooking(),
    overlay: index !== null && (
      <TourOverlay
        steps={STEPS}
        index={index}
        ready
        paused={paused}
        leaving={leaving}
        onGo={go}
        onPause={() => setPaused(true)}
        onFinish={finish}
      />
    ),
  };
}

function demoBooking(): Booking {
  const day = new Date();
  day.setDate(day.getDate() + 3);
  return {
    id: DEMO_ID,
    reference: "BK-EXAMPLE",
    provider_id: 0,
    customer_id: 0,
    service_id: 0,
    service_name: "Example appointment",
    date: toIsoDate(day),
    start_time: "10:00:00",
    duration_minutes: 60,
    currency: "NAD",
    total_price: "250.00",
    deposit_required: "100.00",
    status: "CONFIRMED",
    payment_status: "DEPOSIT_PAID",
    expires_at: null,
    notes: "This is only an example. It disappears when the tour ends.",
  };
}
