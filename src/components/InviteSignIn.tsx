"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { signInHref } from "@/lib/invitations";

// El «inicia sesión» de la página «no encontrado»: si se venía a un evento (p. ej. desde el correo de invitación), después de entrar regresa a él.
export function InviteSignIn({ lang, className, children }: { lang: "es" | "en"; className: string; children: React.ReactNode }) {
  return <Link href={signInHref(lang, usePathname())} className={className}>{children}</Link>;
}
