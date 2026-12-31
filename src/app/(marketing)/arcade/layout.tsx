/** The Arcade's neon title glow (the backdrop itself is site-wide, in the root layout). */
export default function ArcadeLayout({ children }: { children: React.ReactNode }) {
  return <div className="arcade-scope">{children}</div>;
}
