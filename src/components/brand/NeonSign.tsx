/**
 * A glowing neon tube sign (the Vault's "VAULT"), red like an old theater exit sign. It hums with a
 * slow flicker; Reduce Motion keeps it lit and still.
 */
export function NeonSign({ children, as: Tag = "h1" }: { children: string; as?: "h1" | "h2" | "span" }) {
  return (
    <Tag className="neon-sign inline-block rounded-md border-2 border-[#ff4b3e]/70 px-4 py-1.5 font-[family-name:var(--font-display)] text-3xl font-semibold uppercase tracking-[0.2em] text-[#ffd9d3] sm:text-4xl">
      {children}
      <style>{`
        .neon-sign {
          text-shadow: 0 0 4px #fff3, 0 0 10px #ff4b3e, 0 0 22px #ff4b3e, 0 0 42px #ff2a1a;
          box-shadow: 0 0 10px #ff4b3e88, inset 0 0 10px #ff4b3e55;
          animation: neon-hum 6s infinite;
        }
        @keyframes neon-hum { 0%, 91%, 95%, 100% { opacity: 1 } 92% { opacity: 0.55 } 93% { opacity: 1 } 94% { opacity: 0.7 } }
        @media (prefers-reduced-motion: reduce) { .neon-sign { animation: none } }
      `}</style>
    </Tag>
  );
}
