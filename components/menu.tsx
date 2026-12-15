"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAccess } from "./access-provider";
import { screenOfPath } from "@/lib/access";
import { CalendarDays, ClipboardCheck, Landmark, LayoutDashboard, PiggyBank, Settings, Target, TrendingUp, Wallet } from "lucide-react";

const items = [
  { href: "/", label: "Painel", icon: LayoutDashboard },
  { href: "/objetivos", label: "Iniciativas", icon: Target },
  { href: "/agenda", label: "Agenda", icon: CalendarDays },
  { href: "/revisoes", label: "Revisões", icon: ClipboardCheck },
  { href: "/trading", label: "Trading", icon: TrendingUp },
  { href: "/financas", label: "Finanças", icon: Wallet },
  { href: "/investimentos", label: "Investimentos", icon: PiggyBank },
  { href: "/patrimonio", label: "Patrimônio", icon: Landmark },
  { href: "/configuracoes", label: "Configurações", icon: Settings },
];

export function Menu() {
  const pathname = usePathname();
  const { canSee } = useAccess();
  // Só aparecem as telas que a pessoa pode abrir.
  const shown = items.filter(({ href }) => {
    const s = screenOfPath(href);
    return !s || canSee(s);
  });

  return (
    <nav aria-label="Principal" className="menu">
      <ul className="flex items-center justify-between gap-1 md:flex-col md:justify-center">
        {shown.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
          return (
            <li key={href}>
              <Link href={href} className="menu-link" aria-label={label} aria-current={active ? "page" : undefined}>
                <Icon size={20} aria-hidden />
                <span className="menu-tip" aria-hidden>
                  {label}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
