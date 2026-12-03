import { Suspense } from "react";
import { RequireAuth } from "@/components/require-auth";
import { SiteHeader } from "@/components/site-header";
import { EqGuessRoom } from "@/components/eq-guess/room";

export const metadata = { title: "Equation Guess | Jedi Games" };

const roomFallback = <div className="min-h-96" aria-busy="true" />;

export default function EqGuessRoomPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 pt-8 pb-20 sm:px-6 sm:pt-12">
        <RequireAuth fallback={roomFallback}>
          <Suspense fallback={roomFallback}>
            <EqGuessRoom />
          </Suspense>
        </RequireAuth>
      </main>
    </>
  );
}
