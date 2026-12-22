import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const STORAGE_KEY = "vision71_demo_unlocked";
const DEMO_PASSWORD = import.meta.env.VITE_DEMO_PASSWORD || "demoleather";

export function DemoGate({ children }: { children: ReactNode }) {
  const [unlocked, setUnlocked] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      if (sessionStorage.getItem(STORAGE_KEY) === "true") {
        setUnlocked(true);
      }
    } catch {
      // Ignore storage access errors
    }
    setHydrated(true);
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (password === DEMO_PASSWORD) {
      try {
        sessionStorage.setItem(STORAGE_KEY, "true");
      } catch {
        // Ignore storage access errors
      }
      setUnlocked(true);
      setError("");
    } else {
      setError("Incorrect password. Please try again.");
    }
  };

  if (!hydrated) {
    return <div className="min-h-screen bg-slate-50" />;
  }

  if (unlocked) {
    return <>{children}</>;
  }

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 text-slate-900">
      <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <span className="flex size-8 items-center justify-center rounded-lg bg-slate-900 text-white">
              <Lock className="size-4" />
            </span>
            Production Flow
          </div>
          <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
            Private Demo
          </span>
        </div>

        <p className="text-xs font-medium text-slate-600">
          Private Demonstration – Not for Production Use
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Enter the access password to view this demonstration.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div>
            <Input
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError("");
              }}
              placeholder="Enter password"
              aria-label="Demo access password"
              autoFocus
            />
            {error && <p className="mt-1.5 text-xs text-red-600">{error}</p>}
          </div>
          <Button type="submit" className="w-full">
            Enter Demo
          </Button>
        </form>
      </div>
    </div>
  );
}

