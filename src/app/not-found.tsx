import Link from "next/link";
import { Ghost } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center">
      <Ghost className="size-10 text-muted-foreground" />
      <h1 className="text-2xl font-semibold">404 — Game not found</h1>
      <p className="text-sm text-muted-foreground">This game isn&apos;t here yet.</p>
      <Link href="/" className={buttonVariants({ variant: "outline" })}>
        Back to catalog
      </Link>
    </main>
  );
}
