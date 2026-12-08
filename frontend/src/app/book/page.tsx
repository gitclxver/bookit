"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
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
    <div className="min-h-screen bg-slate-50">
      <PublicNav customerSignedIn={Boolean(token)} customerLabel={customerLabel} />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-8">
          <p className="text-xs font-bold uppercase tracking-wider text-blue-600">
            Book an appointment
          </p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Schedule your session in minutes
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-500">
            Browse a provider&apos;s live services and availability, create a
            booking without signing in, submit deposit proof, or track an
            existing booking.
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
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading booking page...
        </div>
      }
    >
      <BookPageContent />
    </Suspense>
  );
}
