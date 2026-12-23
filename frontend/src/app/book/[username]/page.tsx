"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import BrandLoader from "@/components/ui/brand-loader";
import PublicNav from "@/components/customer/public-nav";
import BookingFlow from "@/components/customer/booking-flow";
import { useCustomerHint, useCustomerToken } from "@/lib/customer-session";

function ProviderBookContent() {
  const params = useParams<{ username: string }>();
  const username = typeof params.username === "string" ? params.username : "";

  const token = useCustomerToken();
  const hint = useCustomerHint();
  const customerLabel = hint
    ? [hint.first_name, hint.last_name].filter(Boolean).join(" ") || hint.email
    : null;

  return (
    <div className="min-h-screen bg-slate-50">
      <PublicNav customerSignedIn={Boolean(token)} customerLabel={customerLabel} />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="mb-6">
          <Link
            href="/book"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-blue-600"
          >
            <ArrowLeft size={14} />
            Find another provider or view a booking
          </Link>
        </div>

        <BookingFlow initialUsername={username} />
      </main>
    </div>
  );
}

export default function ProviderBookPage() {
  return (
    <Suspense
      fallback={<BrandLoader />}
    >
      <ProviderBookContent />
    </Suspense>
  );
}
