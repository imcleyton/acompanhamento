"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { displayName } from "@/lib/profile";
import { AvatarView } from "./avatar";
import { useProfiles } from "./profile-provider";

/** O acesso ao perfil, no canto superior direito de todas as telas. */
export function ProfileLink() {
  const { current, profiles } = useProfiles();
  const pathname = usePathname();
  const p = profiles[current];
  const label = `Perfil de ${displayName(p)}`;
  return (
    <Link
      href="/perfil"
      className="avatar-link"
      aria-label={label}
      title={label}
      aria-current={pathname === "/perfil" ? "page" : undefined}
    >
      <AvatarView profile={p} size={36} />
    </Link>
  );
}
