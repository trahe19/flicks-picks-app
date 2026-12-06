"use client";

import { useState, useEffect, useRef, useTransition, useCallback, useId } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Search, X, CheckCircle, Clock, Mail, AlertCircle, Ban } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  inviteCriticAction,
  searchCriticsAction,
} from "@/app/(app)/guilds/[guildId]/critics/actions";
import type { Invitation } from "@/types";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ProfileHit {
  id: string;
  display_name: string;
  avatar_url: string | null;
}

interface InviteSectionProps {
  guildId: string;
  initialInvitations: Invitation[];
}

// ── Client-side validation ─────────────────────────────────────────────────────

const emailSchema = z.object({
  invited_email: z.string().email("Enter a valid email address"),
});
type EmailFormValues = z.infer<typeof emailSchema>;

// ── Turnstile types ────────────────────────────────────────────────────────────

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: string | HTMLElement,
        params: {
          sitekey: string;
          callback: (token: string) => void;
          "expired-callback": () => void;
          "error-callback": () => void;
          theme?: "light" | "dark" | "auto";
          size?: "normal" | "compact" | "flexible";
        }
      ) => string;
      reset: (widgetId: string) => void;
      remove: (widgetId: string) => void;
    };
    onTurnstileLoad?: () => void;
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────────

function initials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function formatDate(iso: string) {
  // Fixed locale so server (Node.js) and client (browser) produce identical
  // output regardless of the user's locale setting — prevents hydration mismatch.
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// ── Status badge ───────────────────────────────────────────────────────────────

const STATUS_CONFIG = {
  pending:   { label: "Pending",  Icon: Clock,       className: "bg-amber-500/10 text-amber-500 border-amber-500/20" },
  accepted:  { label: "Accepted", Icon: CheckCircle, className: "bg-green-500/10 text-green-500 border-green-500/20" },
  declined:  { label: "Declined", Icon: Ban,         className: "bg-destructive/10 text-destructive border-destructive/20" },
  expired:   { label: "Expired",  Icon: AlertCircle, className: "bg-muted/60 text-muted-foreground border-border" },
} as const;

function StatusBadge({ status }: { status: Invitation["status"] }) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.expired;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${cfg.className}`}>
      <cfg.Icon className="size-3 shrink-0" />
      {cfg.label}
    </span>
  );
}

// ── Constants ─────────────────────────────────────────────────────────────────

const isMock = process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";
// The bot check only runs once a Turnstile site key is configured
const CAPTCHA_ENABLED = TURNSTILE_SITE_KEY.length > 0;

// ── Component ─────────────────────────────────────────────────────────────────

export function InviteSection({ guildId, initialInvitations }: InviteSectionProps) {
  const router = useRouter();
  const turnstileContainerId = useId();

  // Keep invitations in state so we can optimistically prepend new entries
  const [invitations, setInvitations] = useState<Invitation[]>(initialInvitations);

  // Sync when server re-renders with fresh data (after router.refresh())
  useEffect(() => {
    setInvitations(initialInvitations);
  }, [initialInvitations]);

  // CAPTCHA
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaError, setCaptchaError] = useState(false);
  const turnstileWidgetId = useRef<string | null>(null);
  const turnstileMounted = useRef(false);

  // Name search
  const [nameQuery, setNameQuery] = useState("");
  const [searchResults, setSearchResults] = useState<ProfileHit[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<ProfileHit | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Submission
  const [successEmail, setSuccessEmail] = useState<string | null>(null);
  const [fallbackLink, setFallbackLink] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const { register, handleSubmit, reset: resetForm, formState: { errors } } =
    useForm<EmailFormValues>({ resolver: zodResolver(emailSchema) });

  // ── Turnstile: load once on mount ───────────────────────────────────────────

  useEffect(() => {
    if (isMock || !CAPTCHA_ENABLED || turnstileMounted.current) return;
    turnstileMounted.current = true;

    function renderWidget() {
      const container = document.getElementById(turnstileContainerId);
      if (!container || !window.turnstile) return;
      container.innerHTML = "";
      turnstileWidgetId.current = window.turnstile.render(container, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token) => { setCaptchaToken(token); setCaptchaError(false); },
        "expired-callback": () => setCaptchaToken(null),
        "error-callback": () => { setCaptchaToken(null); setCaptchaError(true); },
        theme: "dark",
        size: "flexible",
      });
    }

    if (window.turnstile) { renderWidget(); return; }

    window.onTurnstileLoad = renderWidget;

    const SCRIPT_ID = "cf-turnstile-script";
    if (!document.getElementById(SCRIPT_ID)) {
      const script = document.createElement("script");
      script.id = SCRIPT_ID;
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstileLoad&render=explicit";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  }, [turnstileContainerId]);

  // ── Name search ─────────────────────────────────────────────────────────────

  const runSearch = useCallback(
    (q: string) => {
      if (q.trim().length < 2) { setSearchResults([]); setIsDropdownOpen(false); return; }
      startTransition(async () => {
        const results = await searchCriticsAction(q, guildId);
        setSearchResults(results);
        setIsDropdownOpen(results.length > 0);
      });
    },
    [guildId]
  );

  useEffect(() => {
    if (selectedProfile) return;
    const t = setTimeout(() => runSearch(nameQuery), 300);
    return () => clearTimeout(t);
  }, [nameQuery, selectedProfile, runSearch]);

  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  // ── Handlers ────────────────────────────────────────────────────────────────

  function selectProfile(profile: ProfileHit) {
    setSelectedProfile(profile);
    setNameQuery(profile.display_name);
    setIsDropdownOpen(false);
    setSearchResults([]);
  }

  function clearProfile() {
    setSelectedProfile(null);
    setNameQuery("");
  }

  function resetAll() {
    resetForm();
    setCaptchaToken(null);
    setNameQuery("");
    setSelectedProfile(null);
    setSearchResults([]);
    setIsDropdownOpen(false);
    setServerError(null);
    setSuccessEmail(null);
    if (turnstileWidgetId.current && window.turnstile) {
      window.turnstile.reset(turnstileWidgetId.current);
    }
  }

  function onSubmit(values: EmailFormValues) {
    const token = isMock || !CAPTCHA_ENABLED ? "captcha-disabled" : captchaToken;
    if (!token) { setServerError("Please complete the security verification below."); return; }
    setServerError(null);

    const invitedName =
      selectedProfile?.display_name ?? (nameQuery.trim() || undefined);

    startTransition(async () => {
      const result = await inviteCriticAction({
        guild_id: guildId,
        invited_email: values.invited_email,
        invited_name: invitedName,
        captcha_token: token,
      });

      if (!result.success) {
        setServerError(result.error);
        if (turnstileWidgetId.current && window.turnstile) {
          window.turnstile.reset(turnstileWidgetId.current);
          setCaptchaToken(null);
        }
        return;
      }

      // Optimistic row — will be replaced when router.refresh() resolves
      const optimistic: Invitation = {
        id: `optimistic-${Date.now()}`,
        guild_id: guildId,
        invited_email: values.invited_email,
        invited_name: invitedName ?? null,
        invited_by: "",
        token: "",
        status: "pending",
        expires_at: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
        created_at: new Date().toISOString(),
      };
      setInvitations((prev) => [optimistic, ...prev]);
      setSuccessEmail(values.invited_email);
      setFallbackLink(result.emailSent ? null : result.inviteUrl ?? null);

      resetForm();
      setNameQuery("");
      setSelectedProfile(null);

      setTimeout(() => {
        setSuccessEmail(null);
        router.refresh();
      }, result.emailSent ? 2000 : 30000);
    });
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Invite a Critic</CardTitle>
      </CardHeader>

      <CardContent className="space-y-6">
        {/* ── Invite form ─────────────────────────────────────────────────── */}
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>

          {/* Email */}
          <div className="space-y-1.5">
            <Label htmlFor="invite-email">
              Email address <span className="text-destructive" aria-hidden>*</span>
            </Label>
            <Input
              id="invite-email"
              type="email"
              placeholder="critic@example.com"
              autoComplete="off"
              {...register("invited_email")}
            />
            {errors.invited_email && (
              <p role="alert" className="text-xs text-destructive">{errors.invited_email.message}</p>
            )}
          </div>

          {/* Name search */}
          <div className="space-y-1.5" ref={dropdownRef}>
            <Label htmlFor="invite-name">
              Name <span className="text-muted-foreground text-xs font-normal">(optional)</span>
            </Label>
            {selectedProfile ? (
              <div className="flex items-center gap-2.5 rounded-lg border bg-muted/30 px-3 py-2">
                <Avatar className="size-6 shrink-0">
                  <AvatarImage src={selectedProfile.avatar_url ?? undefined} />
                  <AvatarFallback className="text-xs">{initials(selectedProfile.display_name)}</AvatarFallback>
                </Avatar>
                <span className="flex-1 text-sm">{selectedProfile.display_name}</span>
                <button
                  type="button"
                  onClick={clearProfile}
                  aria-label="Clear selected critic"
                  className="rounded-sm text-muted-foreground opacity-70 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <X className="size-3.5" />
                </button>
              </div>
            ) : (
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                <Input
                  id="invite-name"
                  className="pl-8"
                  placeholder="Search existing critics…"
                  value={nameQuery}
                  autoComplete="off"
                  onChange={(e) => setNameQuery(e.target.value)}
                  onFocus={() => { if (searchResults.length > 0) setIsDropdownOpen(true); }}
                  onKeyDown={(e) => { if (e.key === "Escape") { setIsDropdownOpen(false); setNameQuery(""); } }}
                />
                {isDropdownOpen && searchResults.length > 0 && (
                  <div
                    role="listbox"
                    aria-label="Matching critics"
                    className="absolute z-10 top-full mt-1.5 w-full rounded-lg border bg-card shadow-xl overflow-hidden"
                  >
                    {searchResults.map((profile) => (
                      <button
                        key={profile.id}
                        type="button"
                        role="option"
                        aria-selected={false}
                        className="flex w-full items-center gap-2.5 px-3 py-2 text-sm text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                        onMouseDown={(e) => { e.preventDefault(); selectProfile(profile); }}
                        onKeyDown={(e) => { if (e.key === "Enter") selectProfile(profile); }}
                      >
                        <Avatar className="size-6 shrink-0">
                          <AvatarImage src={profile.avatar_url ?? undefined} />
                          <AvatarFallback className="text-xs">{initials(profile.display_name)}</AvatarFallback>
                        </Avatar>
                        <span>{profile.display_name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* CAPTCHA (only when a Turnstile key is configured) */}
          <div className={CAPTCHA_ENABLED || isMock ? "space-y-1.5" : "hidden"}>
            <Label className="text-xs text-muted-foreground">Security verification</Label>
            {isMock ? (
              <p className="text-xs text-muted-foreground rounded-md border border-dashed px-3 py-2">
                CAPTCHA bypassed in development mode
              </p>
            ) : (
              <>
                <div id={turnstileContainerId} className="min-h-16.25" />
                {captchaError && (
                  <p role="alert" className="text-xs text-destructive">
                    CAPTCHA failed to load. Please refresh and try again.
                  </p>
                )}
              </>
            )}
          </div>

          {successEmail && (
            <div className="flex items-center gap-2 rounded-lg bg-green-500/10 border border-green-500/20 px-3 py-2 text-sm text-green-500">
              <CheckCircle className="size-4 shrink-0" />
              {fallbackLink ? (
                <span>Invite created for <strong>{successEmail}</strong></span>
              ) : (
                <span>Invitation sent to <strong>{successEmail}</strong></span>
              )}
            </div>
          )}
          {successEmail && fallbackLink && (
            <div className="rounded-lg border px-3 py-2 text-xs space-y-1">
              <p className="text-muted-foreground">Email sending isn&apos;t set up yet — text or message them this link:</p>
              <input
                readOnly
                value={fallbackLink}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full rounded bg-muted px-2 py-1 font-mono"
              />
            </div>
          )}

          {serverError && (
            <p role="alert" className="text-xs text-destructive">{serverError}</p>
          )}

          <Button
            type="submit"
            className="w-full"
            disabled={isPending || (!isMock && !captchaToken)}
          >
            {isPending ? "Sending…" : "Send Invitation"}
          </Button>
        </form>

        {/* ── Sent invitations list ────────────────────────────────────────── */}
        {invitations.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground uppercase tracking-wide">
              <Mail className="size-3.5" />
              Sent Invitations
            </div>

            <div className="divide-y divide-border rounded-lg border overflow-hidden">
              {invitations.map((inv) => (
                <div
                  key={inv.id}
                  className="flex items-center gap-3 px-3 py-2.5 text-sm bg-card hover:bg-muted/20 transition-colors"
                >
                  <div className="flex-1 min-w-0 space-y-0.5">
                    <p className="truncate font-medium">{inv.invited_email}</p>
                    {inv.invited_name && (
                      <p className="text-xs text-muted-foreground truncate">{inv.invited_name}</p>
                    )}
                    <p className="text-xs text-muted-foreground">{formatDate(inv.created_at)}</p>
                  </div>
                  <StatusBadge status={inv.status} />
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
