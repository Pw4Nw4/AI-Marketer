import Link from "next/link";
import { Compass } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-background px-5 py-10">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(36rem_22rem_at_50%_0%,rgba(43,75,242,0.14),transparent_70%)]" />
      <div className="relative w-full max-w-md text-center">
        <div className="mb-8 flex justify-center">
          <BrandMark />
        </div>
        <div className="rounded-[28px] border border-border/80 bg-white p-7 shadow-card sm:p-9">
          <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-accent text-accent-foreground">
            <Compass className="h-7 w-7" />
          </span>
          <p className="mt-5 font-display text-[13px] font-bold tracking-[0.08em] text-primary">404</p>
          <h1 className="mt-1 font-display text-[28px] font-semibold leading-tight tracking-[-0.035em] text-ink">
            This page took a detour.
          </h1>
          <p className="mt-3 text-[15px] leading-7 text-muted-foreground">
            The page you asked for does not exist, or it moved.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-2.5">
            <Button asChild>
              <Link href="/dashboard">Back to dashboard</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/">Go to home</Link>
            </Button>
          </div>
        </div>
      </div>
    </main>
  );
}
