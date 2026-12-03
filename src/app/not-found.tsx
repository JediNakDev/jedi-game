import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-start justify-center gap-6 px-4 py-20 sm:px-6">
      <div
        aria-hidden
        className="cart w-40 [--cart:var(--input)] motion-safe:hover:translate-none"
      >
        <div className="grid h-28 place-items-center rounded-lg border-2 border-dashed border-border bg-background text-2xl font-extrabold text-muted-foreground">
          404
        </div>
      </div>
      <div>
        <h1 className="text-4xl font-extrabold tracking-[-0.03em] sm:text-5xl">This slot is empty.</h1>
        <p className="mt-3 max-w-prose text-lg text-muted-foreground">
          That game isn&apos;t on the shelf yet. Check back once it ships, or pick another one.
        </p>
      </div>
      <Link href="/" className={buttonVariants({ size: "lg" })}>
        Back to all games
      </Link>
    </main>
  );
}
