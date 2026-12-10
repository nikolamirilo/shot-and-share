"use client";

import { useActionState } from "react";
import { MdOutlineLogin } from "react-icons/md";

import { SubmitButton } from "@/components/form/SubmitButton";
import { Alert, Field, inputClass } from "@/components/ui";
import { adminSignIn } from "@/lib/actions/admin";
import type { ActionState } from "@/lib/actions/types";

export function AdminLoginForm() {
  const [state, action] = useActionState<ActionState, FormData>(
    adminSignIn,
    {},
  );

  return (
    <form action={action} className="space-y-4">
      <Field label="Username" htmlFor="username">
        <input
          id="username"
          name="username"
          required
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className={inputClass}
        />
      </Field>

      <Field label="Password" htmlFor="password">
        <input
          id="password"
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className={inputClass}
        />
      </Field>

      {state.error && <Alert>{state.error}</Alert>}

      <SubmitButton
        idle="Sign in"
        pending="Signing in…"
        icon={<MdOutlineLogin aria-hidden className="shrink-0 text-[1.25em]" />}
        size="lg"
        className="w-full"
      />
    </form>
  );
}
