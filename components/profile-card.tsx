"use client";

import Link from "next/link";
import { displayName } from "@/lib/profile";
import { Card, CardTitle } from "./ui";
import { AvatarView } from "./avatar";
import { useProfiles } from "./profile-provider";

/** O atalho do perfil dentro de Configurações. */
export function ProfileCard() {
  const { current, profiles } = useProfiles();
  const p = profiles[current];
  return (
    <Card className="col-span-12 lg:col-span-6" data-profile-card>
      <CardTitle title="Seu perfil" />
      <div className="flex items-center gap-4">
        <AvatarView profile={p} size={56} className="!border-2" />
        <div className="min-w-0">
          <p className="break-words text-ink">{displayName(p)}</p>
          <p className="break-words text-sm text-body">{p.phrase || "Foto, apelido, cor e frase do ano."}</p>
        </div>
      </div>
      <Link href="/perfil" className="capsule mt-4 inline-flex">
        Editar perfil
      </Link>
    </Card>
  );
}
