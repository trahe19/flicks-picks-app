import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Copyright" };

/** How uploads work and how a rights holder can have something taken down. */
export default function CopyrightPage() {
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-16 text-sm leading-relaxed text-muted-foreground">
      <h1 className="text-2xl font-semibold text-foreground">Copyright and takedowns</h1>
      <p>
        FlicksPicks lets members post edits made from their own video clips, official movie stills and posters, and royalty-free music. Members may only upload video they made or have the right to
        share. We respect the rights of filmmakers and studios and respond to valid takedown requests quickly.
      </p>
      <h2 className="text-base font-semibold text-foreground">Report something</h2>
      <p>If you own the rights to something posted here and want it removed, send a notice to our copyright agent at [copyright contact email] with:</p>
      <ul className="list-disc space-y-1 pl-5">
        <li>The work you believe is being infringed.</li>
        <li>A link to each post on FlicksPicks you want removed.</li>
        <li>Your name, address, phone number and email.</li>
        <li>A statement that you believe in good faith the use isn&apos;t authorized by the owner, its agent or the law.</li>
        <li>A statement, under penalty of perjury, that your notice is accurate and that you are the owner or authorized to act for the owner.</li>
        <li>Your physical or electronic signature.</li>
      </ul>
      <p>We remove reported posts promptly and let the member who posted know. Members who repeatedly post others&apos; work lose their accounts.</p>
      <h2 className="text-base font-semibold text-foreground">If your post was removed</h2>
      <p>
        If you believe a post was removed by mistake, you can send a counter-notice to the same address with the post&apos;s link, your contact details, a statement under penalty of perjury that
        it was removed by mistake, and your consent to the jurisdiction of your local federal court.
      </p>
      <p>
        See also our <Link href="/terms" className="text-primary hover:underline">Terms</Link>.
      </p>
    </main>
  );
}
