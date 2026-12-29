import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex flex-col min-h-screen bg-background pb-[calc(4rem+env(safe-area-inset-bottom))] md:pb-0">
      <SiteHeader />
      {/* A plain block wrapper: a page's "mx-auto" main fills the width instead of shrinking to its content
          (in the flex column it could grow past a phone screen). */}
      <div className="w-full flex-1">{children}</div>
      <SiteFooter />
    </div>
  );
}
