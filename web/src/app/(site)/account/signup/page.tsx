"use client";

import { Suspense, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";
import { safeRedirectPath } from "@/lib/safe-redirect";

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectTo = safeRedirectPath(searchParams.get("redirect"));

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/account/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fullName, email, password }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        setError(body?.error ?? "Something went wrong. Please try again.");
        setSubmitting(false);
        return;
      }
      router.push(redirectTo);
      router.refresh();
    } catch {
      setError("Something went wrong. Please try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-sm flex-col justify-center px-6 pt-16 md:pt-20">
      <p className="eyebrow text-ink-soft">Salman Perfumes</p>
      <h1 className="mt-2 text-3xl font-black tracking-tight">Create an Account</h1>

      <form onSubmit={handleSubmit} className="mt-8 space-y-5">
        <Field label="Full name">
          <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" />
        </Field>
        <Field label="Email">
          <Input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
          />
        </Field>
        <Field label="Password">
          <Input
            required
            type="password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
          />
          <span className="mt-1.5 block text-xs text-ink-soft">At least 8 characters.</span>
        </Field>

        {error && <p className="text-sm text-red-700">{error}</p>}

        <Button type="submit" disabled={submitting} className="w-full">
          {submitting ? "Creating Account…" : "Create Account"}
        </Button>
      </form>

      <p className="mt-6 text-sm text-ink-soft">
        Already have an account?{" "}
        <Link
          href={`/account/login${redirectTo !== "/account" ? `?redirect=${encodeURIComponent(redirectTo)}` : ""}`}
          className="text-ink underline underline-offset-2 hover:text-gold-ink"
        >
          Log in
        </Link>
      </p>
    </div>
  );
}

export default function AccountSignupPage() {
  return (
    <Suspense>
      <SignupForm />
    </Suspense>
  );
}
