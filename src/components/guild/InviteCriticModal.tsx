"use client";

import { useState, useEffect, useRef, useTransition, useCallback, useId } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { UserPlus, Search, CheckCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  inviteCriticAction,
  searchCriticsAction,
} from "@/app/(app)/guilds/[guildId]/critics/actions";

// ── Types ─────────────────────────────────────────────────────────────────────

interface ProfileHit {
  id: string;
  display_name: string;
  avatar_url: string | null;
}

interface InviteCriticModalProps {
  guildId: string;
}

// ── Client-side validation (email only — captcha handled separately) ───────────

const emailSchema = z.object({
  invited_email: z.string().email("Enter a valid email address"),
});

type EmailFormValues = z.infer<typeof emailSchema>;

// ── Turnstile types (no npm package — loaded via script tag) ──────────────────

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

// ── Helpers ───────────────────────────────────────────────────────────────────

function initials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

// ── Component ─────────────────────────────────────────────────────────────────

const isMock = process.env.NEXT_PUBLIC_USE_MOCK_DATA === "true";
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

export function InviteCriticModal({ guildId }: InviteCriticModalProps) {
  const turnstileContainerId = useId();

  // Dialog state
  const [open, setOpen] = useState(false);

  // CAPTCHA state
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaError, setCaptchaError] = useState(false);
  const turnstileWidgetId = useRef<string | null>(null);

  // Name search state
  const [nameQuery, setNameQuery] = useState("");
  const [searchResults, setSearchResults] = useState<ProfileHit[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<ProfileHit | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Submission state
  const [success, setSuccess] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    reset: resetForm,
    formState: { errors },
  } = useForm<EmailFormValues>({
    resolver: zodResolver(emailSchema),
  });

  // ── Turnstile: load script once, render when dialog opens ──────────────────

  useEffect(() => {
    if (isMock || !open) return;

    const SCRIPT_ID = "cf-turnstile-script";

    function renderWidget() {
      const container = document.getElementById(turnstileContainerId);
      if (!container || !window.turnstile) return;
      // Clear any previous widget
      container.innerHTML = "";
      turnstileWidgetId.current = window.turnstile.render(container, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token) => {
          setCaptchaToken(token);
          setCaptchaError(false);
        },
        "expired-callback": () => setCaptchaToken(null),
        "error-callback": () => {
          setCaptchaToken(null);
          setCaptchaError(true);
        },
        theme: "dark",
        size: "flexible",
      });
    }

    if (window.turnstile) {
      renderWidget();
      return;
    }

    // Set up a callback that fires when the script loads
    window.onTurnstileLoad = renderWidget;

    if (!document.getElementById(SCRIPT_ID)) {
      const script = document.createElement("script");
      script.id = SCRIPT_ID;
      script.src =
        "https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstileLoad&render=explicit";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  }, [open, turnstileContainerId]);

  // Clean up widget when dialog closes
  useEffect(() => {
    if (!open && turnstileWidgetId.current && window.turnstile) {
      window.turnstile.remove(turnstileWidgetId.current);
      turnstileWidgetId.current = null;
    }
  }, [open]);

  // ── Name search: debounced, excludes existing members ─────────────────────

  const runSearch = useCallback(
    (q: string) => {
      if (q.trim().length < 2) {
        setSearchResults([]);
        setIsDropdownOpen(false);
        return;
      }
      startTransition(async () => {
        const results = await searchCriticsAction(q, guildId);
        setSearchResults(results);
        setIsDropdownOpen(results.length > 0);
      });
    },
    [guildId]
  );

  useEffect(() => {
    if (selectedProfile) return; // already selected — don't re-search
    const timer = setTimeout(() => runSearch(nameQuery), 300);
    return () => clearTimeout(timer);
  }, [nameQuery, selectedProfile, runSearch]);

  // Close dropdown on outside click
  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, []);

  // ── Handlers ───────────────────────────────────────────────────────────────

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

  function clearAll() {
    resetForm();
    setCaptchaToken(null);
    setCaptchaError(false);
    setNameQuery("");
    setSelectedProfile(null);
    setSearchResults([]);
    setIsDropdownOpen(false);
    setServerError(null);
    setSuccess(false);
  }

  function onOpenChange(next: boolean) {
    setOpen(next);
    if (!next) clearAll();
  }

  function onSubmit(values: EmailFormValues) {
    const token = isMock ? "mock-captcha-token" : captchaToken;

    if (!token) {
      setServerError("Please complete the security verification below.");
      return;
    }

    setServerError(null);

    startTransition(async () => {
      const result = await inviteCriticAction({
        guild_id: guildId,
        invited_email: values.invited_email,
        invited_name:
          selectedProfile?.display_name ?? (nameQuery.trim() || undefined),
        captcha_token: token,
      });

      if (!result.success) {
        setServerError(result.error);
        // Reset CAPTCHA so user can try again
        if (turnstileWidgetId.current && window.turnstile) {
          window.turnstile.reset(turnstileWidgetId.current);
          setCaptchaToken(null);
        }
        return;
      }

      setSuccess(true);
      setTimeout(() => onOpenChange(false), 2200);
    });
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button size="sm">
          <UserPlus className="size-4 mr-1.5" />
          Invite a Critic
        </Button>
      </DialogTrigger>

      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite a Critic</DialogTitle>
          <DialogDescription>
            Send an invite link to anyone — they'll join your guild when they accept.
          </DialogDescription>
        </DialogHeader>

        {success ? (
          /* ── Success state ── */
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <div className="size-12 rounded-full bg-green-500/10 flex items-center justify-center">
              <CheckCircle className="size-6 text-green-500" />
            </div>
            <p className="font-semibold">Invitation sent!</p>
            <p className="text-sm text-muted-foreground">
              We emailed the invite link. This dialog will close shortly.
            </p>
          </div>
        ) : (
          /* ── Form ── */
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 pt-1" noValidate>

            {/* Email */}
            <div className="space-y-1.5">
              <Label htmlFor="invite-email">
                Email address{" "}
                <span className="text-destructive" aria-hidden>*</span>
              </Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="critic@example.com"
                autoComplete="off"
                autoFocus
                {...register("invited_email")}
              />
              {errors.invited_email && (
                <p role="alert" className="text-xs text-destructive">
                  {errors.invited_email.message}
                </p>
              )}
            </div>

            {/* Name search */}
            <div className="space-y-1.5" ref={dropdownRef}>
              <Label htmlFor="invite-name">
                Name{" "}
                <span className="text-muted-foreground text-xs font-normal">(optional)</span>
              </Label>

              {selectedProfile ? (
                /* Selected chip */
                <div className="flex items-center gap-2.5 rounded-lg border bg-muted/30 px-3 py-2">
                  <Avatar className="size-6 shrink-0">
                    <AvatarImage src={selectedProfile.avatar_url ?? undefined} />
                    <AvatarFallback className="text-xs">
                      {initials(selectedProfile.display_name)}
                    </AvatarFallback>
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
                /* Search input + dropdown */
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground" />
                  <Input
                    id="invite-name"
                    className="pl-8"
                    placeholder="Search existing Flicks Picks critics…"
                    value={nameQuery}
                    autoComplete="off"
                    onChange={(e) => setNameQuery(e.target.value)}
                    onFocus={() => {
                      if (searchResults.length > 0) setIsDropdownOpen(true);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        setIsDropdownOpen(false);
                        setNameQuery("");
                      }
                    }}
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
                          onMouseDown={(e) => {
                            e.preventDefault(); // prevent blur before click registers
                            selectProfile(profile);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") selectProfile(profile);
                          }}
                        >
                          <Avatar className="size-6 shrink-0">
                            <AvatarImage src={profile.avatar_url ?? undefined} />
                            <AvatarFallback className="text-xs">
                              {initials(profile.display_name)}
                            </AvatarFallback>
                          </Avatar>
                          <span>{profile.display_name}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* CAPTCHA */}
            <div className="space-y-1.5">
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

            {/* Server error */}
            {serverError && (
              <p role="alert" className="text-xs text-destructive">
                {serverError}
              </p>
            )}

            {/* Actions */}
            <div className="flex justify-end gap-2 pt-1">
              <Button
                type="button"
                variant="ghost"
                disabled={isPending}
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isPending || (!isMock && !captchaToken)}
              >
                {isPending ? "Sending…" : "Send Invitation"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
