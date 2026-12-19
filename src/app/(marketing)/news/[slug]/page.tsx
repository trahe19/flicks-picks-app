import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PenLine, Star } from "lucide-react";
import { EDITORIAL, getEditorial } from "@/content/editorial";

export function generateStaticParams() {
  return EDITORIAL.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = getEditorial((await params).slug);
  return post ? { title: post.title, description: post.dek } : { title: "News" };
}

/** A FlicksPicks crew article or review. */
export default async function EditorialPage({ params }: { params: Promise<{ slug: string }> }) {
  const post = getEditorial((await params).slug);
  if (!post) notFound();

  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <Link href="/news" className="text-sm text-muted-foreground hover:text-foreground">← News</Link>
      <p className="mt-6 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[oklch(0.82_0.16_80)]">
        <PenLine className="size-3.5" /> FlicksPicks {post.kind}
      </p>
      <h1 className="mt-2 text-3xl font-extrabold leading-tight sm:text-4xl">{post.title}</h1>
      <p className="mt-3 text-lg text-muted-foreground">{post.dek}</p>
      <p className="mt-4 border-b border-white/10 pb-6 text-sm text-muted-foreground">{post.author} · {post.date}</p>
      {post.score !== undefined && (
        <div className="mt-6 flex items-center gap-3 rounded-xl border border-[oklch(0.82_0.16_80)]/40 bg-[oklch(0.82_0.16_80)]/10 px-4 py-3">
          <Star className="size-6 fill-[oklch(0.82_0.16_80)] text-[oklch(0.82_0.16_80)]" />
          <span className="text-3xl font-black tabular-nums">{post.score.toFixed(1)}</span>
          <span className="text-sm text-muted-foreground">Crew score{post.movieTitle ? ` · ${post.movieTitle}` : ""}</span>
        </div>
      )}
      <article className="mt-8 space-y-5 text-[17px] leading-relaxed">
        {post.body.map((p, i) => <p key={i}>{p}</p>)}
      </article>
    </main>
  );
}
