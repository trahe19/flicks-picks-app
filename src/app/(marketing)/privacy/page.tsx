import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy Policy" };

// Plain-language policy describing what the app actually stores.
// Replace CONTACT_EMAIL before publishing the Google sign-in app.
const CONTACT_EMAIL = "[contact email]";

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-16 space-y-6 text-sm leading-relaxed text-muted-foreground">
      <h1 className="text-2xl font-semibold text-foreground">Privacy Policy</h1>
      <p>Flicks Picks is a fantasy movie league game. This page explains what we collect and why.</p>
      <h2 className="text-base font-semibold text-foreground">What we collect</h2>
      <ul className="list-disc pl-5 space-y-1">
        <li>When you sign in with Google: your name, email address, and profile picture.</li>
        <li>What you do in the game: guilds you create or join, draft picks, rosters, and scores.</li>
        <li>Email addresses you enter to invite friends to your guild.</li>
      </ul>
      <h2 className="text-base font-semibold text-foreground">How we use it</h2>
      <p>Only to run the game: showing your profile to guild-mates, running drafts and matchups, and sending the guild invitations you ask us to send. We don&apos;t sell your data or use it for advertising.</p>
      <h2 className="text-base font-semibold text-foreground">Where it&apos;s stored</h2>
      <p>Account and game data are stored with our database provider (Supabase). The site is hosted on Vercel. Movie information comes from TMDB and OMDb.</p>
      <h2 className="text-base font-semibold text-foreground">Deleting your data</h2>
      <p>You can delete your account from your Profile page, which removes your profile and game data. You can also contact us to request deletion.</p>
      <h2 className="text-base font-semibold text-foreground">Contact</h2>
      <p>Questions? Email {CONTACT_EMAIL}.</p>
    </main>
  );
}
