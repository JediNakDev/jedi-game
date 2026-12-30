import { Suspense } from "react";
import { RequireAuth } from "@/components/require-auth";
import { SiteHeader } from "@/components/site-header";
import { PartyApp } from "@/components/hotel-murder/app";

export const metadata = { title: "Hotel Murder | Jedi Games" };

const fallback = <div className="min-h-96" aria-busy="true" />;

export default function HotelMurderPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-20 sm:px-6 sm:pt-12">
        <RequireAuth fallback={fallback}>
          <Suspense fallback={fallback}>
            <PartyApp game="hotel-murder" />
          </Suspense>
        </RequireAuth>
      </main>
    </>
  );
}
