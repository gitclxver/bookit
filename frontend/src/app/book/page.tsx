"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import BrandLoader from "@/components/ui/brand-loader";
import PublicNav from "@/components/customer/public-nav";
import BookingFlow from "@/components/customer/booking-flow";
import { useCustomerHint, useCustomerToken } from "@/lib/customer-session";

function BookPageContent() {
  const searchParams = useSearchParams();
  const initialProvider = searchParams.get("provider") ?? "";
  const initialRef = searchParams.get("ref") ?? "";

  const token = useCustomerToken();
  const hint = useCustomerHint();
  const customerLabel = hint
    ? [hint.first_name, hint.last_name].filter(Boolean).join(" ") || hint.email
    : null;

  return (
    <div className="relative min-h-screen overflow-x-clip bg-surface">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -right-40 -top-20 h-[500px] w-[500px] rounded-full bg-blush-50 blur-3xl" />
      </div>
      <PublicNav customerSignedIn={Boolean(token)} customerLabel={customerLabel} />

      <main className="relative mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-16">
        <div className="mx-auto mb-10 max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-[.18em] text-blue-600">
            Book an appointment
          </p>
          <h1 className="mt-4 text-balance text-4xl font-semibold leading-[1.05] tracking-[-.055em] text-slate-900 sm:text-5xl">
            Find someone good. Pick a time.
          </h1>
          <p className="mx-auto mt-5 max-w-xl text-base leading-7 text-slate-500">
            Search for a provider, see their live availability and book in a few
            steps. No account needed.
          </p>
        </div>

        <BookingFlow
          initialUsername={initialProvider}
          initialReference={initialRef}
        />
      </main>
    </div>
  );
}

export default function BookPage() {
  return (
    <Suspense
      fallback={<BrandLoader />}
    >
      <BookPageContent />
    </Suspense>
  );
}
