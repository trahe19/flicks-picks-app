import type { Metadata } from "next";
import Link from "next/link";
import { GoogleButton } from "@/components/auth/GoogleButton";
import { PasswordForms } from "@/components/auth/PasswordForms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

export const metadata: Metadata = { title: "Sign in" };

interface Props {
  searchParams: Promise<{ next?: string; error?: string; test?: string; mode?: string }>;
}

export default async function LoginPage({ searchParams }: Props) {
  const { next, error, test, mode } = await searchParams;
  const signup = mode === "signup";
  void test;

  return (
    <Card className="card-glow">
      <CardHeader className="text-center">
        <CardTitle>{next?.startsWith("/guilds/new") ? "Start your guild" : signup ? "Create your account" : "Welcome back"}</CardTitle>
        <CardDescription>
          {next?.startsWith("/guilds/new")
            ? "Sign in and you'll be setting up your guild in seconds. It's free."
            : signup
              ? "It's free. Use Google, or pick a username and password."
              : "Sign in to your FlicksPicks account"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && (
          <p className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-center text-sm text-destructive">
            Sign-in didn&apos;t complete. Please try again.
          </p>
        )}
        <GoogleButton redirectTo={next} />
        <div className="relative">
          <Separator />
          <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-card px-2 text-xs text-muted-foreground">
            or
          </span>
        </div>
        <PasswordForms signup={signup} next={next} />
        <p className="text-center text-sm text-muted-foreground">
          {signup ? (
            <>Already have an account? <Link href={next ? `/login?next=${encodeURIComponent(next)}` : "/login"} className="font-medium text-primary hover:underline">Sign in</Link></>
          ) : (
            <>New to FlicksPicks? <Link href={next ? `/login?mode=signup&next=${encodeURIComponent(next)}` : "/login?mode=signup"} className="font-medium text-primary hover:underline">Create an account</Link></>
          )}
        </p>
        <p className="text-center text-xs text-muted-foreground">
          By continuing you agree to our{" "}
          <Link href="/terms" className="underline underline-offset-2">Terms</Link> and{" "}
          <Link href="/privacy" className="underline underline-offset-2">Privacy Policy</Link>.
        </p>
      </CardContent>
    </Card>
  );
}
