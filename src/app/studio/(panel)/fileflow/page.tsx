import type { Metadata } from "next";
import BackToApps from "@/components/studio/apps/BackToApps";
import SupportRequests from "@/components/studio/fileflow/SupportRequests";

export const metadata: Metadata = { title: "FileFlow" };

/**
 * Studio → FileFlow: the support requests users raise from the FileFlow app
 * (You → Help & support), with the status and reply they see there.
 * Admin-only like the rest of Studio (layout session check + middleware, noindex).
 */
export default function StudioFileFlowPage() {
  return (
    <div className="space-y-6">
      <div>
        <BackToApps />
        <h1 className="font-display text-3xl font-semibold tracking-tight">FileFlow</h1>
        <p className="mt-1.5 text-sm text-[var(--muted)]">
          Support requests from the app. A status or reply saved here shows in the user&apos;s &quot;My requests&quot; at once.
        </p>
      </div>

      <SupportRequests />
    </div>
  );
}
