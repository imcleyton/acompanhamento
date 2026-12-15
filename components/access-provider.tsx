"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  canEdit as canEditRule,
  canSee as canSeeRule,
  defaultMatrix,
  houseKeeper,
  levelOf,
  matrixKey,
  parseMatrix,
  previewCookie,
  resolvePreview,
  screenOfPath,
  type Configurable,
  type Level,
  type Matrix,
  type Screen,
} from "@/lib/access";
import { resetAccess, setAccessLevel } from "@/app/actions/house";
import type { Person } from "@/lib/mock";

type Access = {
  /** Quem está logado de verdade. */
  realViewer: Person;
  /** Com quem o acesso é calculado: quem está logado, ou a pessoa que o Cleyton escolheu ver como. */
  viewer: Person;
  matrix: Matrix;
  /** Muda o nível de uma tela. Só quem cuida da casa muda; devolve falso se não gravou. */
  setLevel: (screen: Configurable, level: Level) => Promise<boolean>;
  reset: () => Promise<boolean>;
  /** Verdadeiro quando o acesso vem do banco. */
  remote: boolean;
  /** Com banco: a conta da outra pessoa já existe, então há o que mudar. Sem banco, sempre verdadeiro. */
  guestReady: boolean;
  /** Pessoa que o Cleyton está vendo como, ou nulo. */
  preview: Person | null;
  startPreview: (p: Person) => void;
  stopPreview: () => void;
  level: (s: Screen) => Level;
  canSee: (s: Screen) => boolean;
  canEdit: (s: Screen) => boolean;
  /** Aviso curto que a tela mostra quando uma ação é barrada. */
  flash: string;
  notify: (msg: string) => void;
  /** Texto de "só ver" para os avisos. */
  storageFailed: boolean;
};

const Ctx = createContext<Access | null>(null);

/**
 * `viewer` é quem logou de verdade e `preview` a pessoa que ele escolheu ver como (o servidor lê o cookie e manda os dois).
 * Assim, Painel, Revisões, o avatar e os filtros padrão já chegam com o perfil de quem está sendo visto.
 */
export function AccessProvider({
  viewer: realViewer,
  preview: serverPreview,
  remote,
  children,
}: {
  viewer: Person;
  preview: Person | null;
  /** O acesso da outra pessoa como está no banco. Sem ele, o acesso fica neste navegador. */
  remote?: { matrix: Matrix; guestReady: boolean };
  children: ReactNode;
}) {
  const router = useRouter();
  const [matrix, setMatrix] = useState<Matrix>(remote?.matrix ?? defaultMatrix);
  const preview = serverPreview;
  const [flash, setFlash] = useState("");
  const [storageFailed, setStorageFailed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Sem banco, o acesso vive no navegador. Com banco, vem do servidor e se renova a cada atualização da página.
  useEffect(() => {
    if (remote) {
      setMatrix(remote.matrix);
      return;
    }
    try {
      const raw = localStorage.getItem(matrixKey);
      if (raw) setMatrix(parseMatrix(JSON.parse(raw)));
    } catch {
      /* sem armazenamento: vale o padrão */
    }
  }, [remote]);

  const notify = useCallback((msg: string) => {
    setFlash(msg);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setFlash(""), 6000);
  }, []);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  const save = useCallback((next: Matrix) => {
    setMatrix(next);
    try {
      localStorage.setItem(matrixKey, JSON.stringify(next));
      setStorageFailed(false);
      return true;
    } catch {
      setStorageFailed(true);
      return false;
    }
  }, []);

  const isKeeper = realViewer === houseKeeper;

  const setLevel = useCallback(
    async (screen: Configurable, level: Level): Promise<boolean> => {
      if (!isKeeper) return false;
      if (!remote) return save({ ...matrix, [screen]: level });
      const before = matrix[screen];
      setMatrix((m) => ({ ...m, [screen]: level }));
      const r = await setAccessLevel(screen, level);
      if (!r.ok) {
        setMatrix((m) => ({ ...m, [screen]: before }));
        notify(r.error);
        return false;
      }
      router.refresh();
      return true;
    },
    [isKeeper, remote, matrix, save, notify, router],
  );
  const reset = useCallback(async (): Promise<boolean> => {
    if (!isKeeper) return false;
    if (!remote) return save({ ...defaultMatrix });
    const before = matrix;
    setMatrix({ ...defaultMatrix });
    const r = await resetAccess();
    if (!r.ok) {
      setMatrix(before);
      notify(r.error);
      return false;
    }
    router.refresh();
    return true;
  }, [isKeeper, remote, matrix, save, notify, router]);

  // O cookie é de sessão (some ao fechar o navegador). O servidor só o aceita de quem cuida da casa.
  const startPreview = useCallback(
    (p: Person) => {
      if (resolvePreview(realViewer, p) === null) return;
      document.cookie = `${previewCookie}=${p}; path=/; SameSite=Lax`;
      router.refresh();
    },
    [realViewer, router],
  );
  const stopPreview = useCallback(() => {
    document.cookie = `${previewCookie}=; path=/; max-age=0; SameSite=Lax`;
    router.refresh();
  }, [router]);

  const viewer = preview ?? realViewer;
  const value = useMemo<Access>(
    () => ({
      realViewer,
      viewer,
      matrix,
      setLevel,
      reset,
      remote: !!remote,
      guestReady: remote ? remote.guestReady : true,
      preview,
      startPreview,
      stopPreview,
      level: (s) => levelOf(viewer, matrix, s),
      canSee: (s) => canSeeRule(viewer, matrix, s),
      canEdit: (s) => canEditRule(viewer, matrix, s),
      flash,
      notify,
      storageFailed,
    }),
    [realViewer, viewer, matrix, setLevel, reset, remote, preview, startPreview, stopPreview, flash, notify, storageFailed],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAccess(): Access {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAccess precisa estar dentro de AccessProvider");
  return v;
}

export const READONLY_MESSAGE = "Você só pode ver esta tela. Quem cuida da casa libera a edição em Configurações.";

/**
 * O acesso à tela em que a pessoa está agora. `readonly` vale quando ela só pode ver; `guard` embrulha uma ação que muda dados:
 * em uma tela só de ver, a ação não roda e a tela mostra o aviso.
 */
export function useScreenAccess() {
  const access = useAccess();
  const pathname = usePathname();
  const screen = screenOfPath(pathname);
  const level: Level = screen ? access.level(screen) : "editar";
  const readonly = level === "ver";
  const { notify } = access;
  const blocked = useCallback(() => notify(READONLY_MESSAGE), [notify]);
  const guard = useCallback(
    <A extends unknown[]>(fn: (...a: A) => void) =>
      (...a: A) => {
        if (readonly) return blocked();
        fn(...a);
      },
    [readonly, blocked],
  );
  return { screen, level, readonly, blocked, guard };
}
