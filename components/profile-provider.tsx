"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { migrateOwnPhoto, saveAccent, saveProfile } from "@/app/actions/house";
import type { Person } from "@/lib/mock";
import {
  accentKey,
  defaultProfiles,
  displayName,
  parseAccent,
  parseStoredProfile,
  profileKey,
  serializeProfile,
  type AccentId,
  type ProfileData,
} from "@/lib/profile";
import { planMigration } from "@/lib/supabase/mappers";

/**
 * O que aconteceu ao guardar:
 * - `browser` / `browser-failed`: sem banco, guardou (ou não deixou) no navegador;
 * - `saved` / `failed`: com banco, gravou (ou não conseguiu gravar);
 * - `preview`: na prévia "Ver como", o perfil e a cor da outra pessoa não se mudam.
 */
export type SaveOutcome = "browser" | "browser-failed" | "saved" | "failed" | "preview";

/** O que o servidor leu do banco. Sem ele, o perfil e a cor ficam só neste navegador. */
export type RemoteProfiles = {
  profiles: Record<Person, ProfileData>;
  accents: Record<Person, AccentId>;
  /** Falso na prévia: quem vê como outra pessoa não grava no perfil dela. */
  canSave: boolean;
  /** O e-mail do login de quem usa, só para mostrar. */
  email: string;
};

type ProfileContext = {
  /** A pessoa que está usando o app. */
  current: Person;
  profiles: Record<Person, ProfileData>;
  /** Guarda o perfil de quem está usando. A tela já mostra o valor novo; se não gravar, volta ao anterior. */
  saveCurrent: (p: ProfileData) => Promise<SaveOutcome>;
  /** A cor do sistema de quem está usando. */
  accent: AccentId;
  /** Troca a cor na hora e guarda. Se não gravar, a cor vale até fechar a página. */
  setAccent: (a: AccentId) => Promise<SaveOutcome>;
  /** Verdadeiro quando o perfil vem do banco. */
  remote: boolean;
  /** O e-mail do login, quando há login. */
  email: string;
};

const Ctx = createContext<ProfileContext>({
  current: "Cleyton",
  profiles: defaultProfiles,
  saveCurrent: async () => "browser-failed",
  accent: "padrao",
  setAccent: async () => "browser-failed",
  remote: false,
  email: "",
});

/** Põe a cor no <html>, onde o CSS a lê. A cor "padrao" não põe nada: é o visual de sempre. */
function paintAccent(a: AccentId) {
  if (a === "padrao") document.documentElement.removeAttribute("data-accent");
  else document.documentElement.setAttribute("data-accent", a);
}

/**
 * Perfis das pessoas da casa.
 * Com o banco ligado (`remote`), os dois perfis e a cor de quem usa vêm do servidor, já na primeira pintura, e salvar grava no banco.
 * Sem o banco, só o perfil de quem está usando fica guardado, e só neste navegador, como o tema: a tela abre com o padrão e troca
 * pelo guardado logo depois de carregar, para o servidor e o navegador mostrarem o mesmo.
 */
export function ProfileProvider({ current, remote, children }: { current: Person; remote?: RemoteProfiles; children: ReactNode }) {
  const router = useRouter();
  const [profiles, setProfiles] = useState<Record<Person, ProfileData>>(remote?.profiles ?? defaultProfiles);
  const [accent, setAccentState] = useState<AccentId>(remote ? remote.accents[current] : "padrao");
  const profilesRef = useRef(profiles);
  profilesRef.current = profiles;

  // Sem banco: o que estava guardado neste navegador.
  useEffect(() => {
    if (remote) return;
    try {
      const stored = parseStoredProfile(localStorage.getItem(profileKey(current)), defaultProfiles[current]);
      setProfiles((prev) => ({ ...prev, [current]: stored }));
      const a = parseAccent(localStorage.getItem(accentKey(current)));
      setAccentState(a);
      paintAccent(a);
    } catch {
      // Sem acesso ao armazenamento do navegador: fica o padrão.
    }
  }, [current, remote]);

  // Com banco: o que o servidor mandou (vale também depois de cada atualização da página).
  useEffect(() => {
    if (!remote) return;
    setProfiles(remote.profiles);
    setAccentState(remote.accents[current]);
    paintAccent(remote.accents[current]);
  }, [remote, current]);

  // Com banco, uma vez por navegador: leva para o banco o perfil e a cor que a pessoa já tinha guardado aqui (inclusive a foto),
  // se o banco ainda estiver no padrão. Nunca sobrescreve o que já foi salvo no banco.
  const migrated = useRef(false);
  useEffect(() => {
    if (!remote || !remote.canSave || migrated.current) return;
    migrated.current = true;
    const flag = `perfil:migrado:v1:${current}`;
    let plan: ReturnType<typeof planMigration>;
    try {
      if (localStorage.getItem(flag)) return;
      plan = planMigration({
        db: remote.profiles[current],
        dbAccent: remote.accents[current],
        stored: parseStoredProfile(localStorage.getItem(profileKey(current)), defaultProfiles[current]),
        storedAccent: parseAccent(localStorage.getItem(accentKey(current))),
        fallback: defaultProfiles[current],
      });
    } catch {
      return;
    }
    void (async () => {
      let ok = true;
      if (plan.profile) ok = (await saveProfile(plan.profile)).ok && ok;
      if (plan.accent) ok = (await saveAccent(plan.accent)).ok && ok;
      if (!ok) return;
      try {
        localStorage.setItem(flag, "1");
      } catch {
        /* sem armazenamento: tenta de novo na próxima vez, sem sobrescrever nada */
      }
      if (plan.profile || plan.accent) router.refresh();
    })();
  }, [remote, current, router]);

  // Com banco, uma vez por abertura: a foto que ainda estava no banco no formato antigo vai para o Storage (só a própria pessoa
  // escreve na própria pasta). Quando termina, a página é relida e a foto passa a vir do endereço novo.
  const photoMoved = useRef(false);
  useEffect(() => {
    if (!remote || !remote.canSave || photoMoved.current) return;
    if (!remote.profiles[current].photo?.endsWith("?v=legacy")) return;
    photoMoved.current = true;
    void migrateOwnPhoto().then((r) => {
      if (r.ok) router.refresh();
    });
  }, [remote, current, router]);

  const setAccent = useCallback(
    async (a: AccentId): Promise<SaveOutcome> => {
      setAccentState(a);
      paintAccent(a);
      if (!remote) {
        try {
          localStorage.setItem(accentKey(current), a);
          return "browser";
        } catch {
          return "browser-failed";
        }
      }
      if (!remote.canSave) return "preview";
      const r = await saveAccent(a);
      if (!r.ok) return "failed";
      router.refresh();
      return "saved";
    },
    [current, remote, router],
  );

  const saveCurrent = useCallback(
    async (p: ProfileData): Promise<SaveOutcome> => {
      if (!remote) {
        setProfiles((prev) => ({ ...prev, [current]: p }));
        try {
          localStorage.setItem(profileKey(current), serializeProfile(p));
          return "browser";
        } catch {
          return "browser-failed";
        }
      }
      if (!remote.canSave) return "preview";
      const before = profilesRef.current[current];
      setProfiles((prev) => ({ ...prev, [current]: p }));
      const r = await saveProfile(p);
      if (!r.ok) {
        setProfiles((prev) => ({ ...prev, [current]: before }));
        return "failed";
      }
      router.refresh();
      return "saved";
    },
    [current, remote, router],
  );

  const isRemote = !!remote;
  const email = remote?.email ?? "";
  const value = useMemo(
    () => ({ current, profiles, saveCurrent, accent, setAccent, remote: isRemote, email }),
    [current, profiles, saveCurrent, accent, setAccent, isRemote, email],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useProfiles = () => useContext(Ctx);
export const useProfile = (person: Person) => useContext(Ctx).profiles[person];
/** O nome que aparece nas telas para cada pessoa: o apelido, e na falta dele o primeiro nome. */
export function useNameOf() {
  const { profiles } = useContext(Ctx);
  return useCallback((person: Person) => displayName(profiles[person]), [profiles]);
}
