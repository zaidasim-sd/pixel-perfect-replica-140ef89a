export function DemoFooter() {
  return (
    // <footer className="border-t border-slate-200 bg-white text-slate-500"></footer>
    <footer className="border-t border-slate-200 bg-white text-slate-500">
      <div className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium text-slate-700">
              Share your feedback to help us tailor this demo to your operations.
            </p>
            <p className="max-w-3xl text-[11px] leading-normal text-slate-400">
              For private demonstration and evaluation only. All data is illustrative; unauthorised
              sharing is prohibited. Do not enter confidential information.
            </p>
          </div>

          <div className="shrink-0 text-[11px] text-slate-500 sm:text-right">
            <a
              href="https://vision71tech.com/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Vision71 Technologies"
              className="inline-block transition-opacity hover:opacity-80"
            >
              <img
                src="/vision71-logo.png"
                alt="Vision71 Technologies"
                className="h-16 w-auto object-contain"
                className="h-10 w-auto object-contain"
              />
            </a>
            <p className="mt-1">© 2026 Vision71 Technologies. All rights reserved.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
