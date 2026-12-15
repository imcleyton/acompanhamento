"use client";

import type { Person } from "@/lib/mock";
import { colorToken, displayName, initialsOf, type ProfileData } from "@/lib/profile";
import { useProfile } from "./profile-provider";

/** O avatar a partir de um perfil qualquer (a página Perfil usa para mostrar o que ainda não foi salvo). */
export function AvatarView({ profile, size = 24, className = "" }: { profile: ProfileData; size?: number; className?: string }) {
  const token = colorToken(profile.color);
  return (
    <span
      aria-hidden
      data-avatar
      className={`avatar ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(8, Math.round(size * 0.38)),
        background: `color-mix(in srgb, ${token} 24%, var(--surface))`,
        borderColor: token,
      }}
    >
      {profile.photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={profile.photo} alt="" width={size} height={size} className="h-full w-full object-cover" draggable={false} />
      ) : (
        initialsOf(profile.name)
      )}
    </span>
  );
}

/** O avatar de uma pessoa da casa. Decorativo: o nome sempre aparece escrito ao lado. */
export function Avatar({ person, size = 24, className = "" }: { person: Person; size?: number; className?: string }) {
  return <AvatarView profile={useProfile(person)} size={size} className={className} />;
}

/** Cápsula com o avatar e o nome de exibição, usada onde aparece o responsável ou o autor. */
export function OwnerChip({ person, className = "" }: { person: Person; className?: string }) {
  const p = useProfile(person);
  return (
    <span className={`chip gap-1.5 !pl-1 ${className}`} data-owner-chip={person}>
      <AvatarView profile={p} size={16} />
      {displayName(p)}
    </span>
  );
}

/** O nome de exibição de uma pessoa, para usar no meio de um texto. */
export function NameOf({ person }: { person: Person }) {
  return <>{displayName(useProfile(person))}</>;
}
