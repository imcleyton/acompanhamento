"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAccess } from "./access-provider";
import type { SaveResult } from "@/lib/supabase/action-context";

/** Quanto tempo depois de uma gravação uma página nova do servidor ainda pode estar mais velha que ela. */
export const SETTLE_MS = 2000;
/** Depois de quanto tempo com a aba escondida os dados são relidos ao voltar a ela. */
const STALE_AFTER_MS = 60_000;

export const PREVIEW_MESSAGE = 'Na prévia "Ver como" nada é gravado. Saia da prévia para editar.';

/**
 * A fila de gravações de uma tela com banco: as mudanças aparecem na hora e são gravadas uma de cada vez, na ordem em que a
 * pessoa as fez, para o banco ver as coisas como ela as viu. Se uma gravação falha, `undo` desfaz a mudança na tela e a tela
 * avisa o motivo. `idle()` diz se não há gravação em andamento nem acabada agora há pouco: só então vale trocar o que está na
 * tela pelo que o servidor mandou de novo.
 */
export function useSaveQueue() {
  const { notify, preview } = useAccess();
  const queue = useRef<Promise<void>>(Promise.resolve());
  const pending = useRef(0);
  const settledAt = useRef(0);

  const persist = useCallback(
    (run: () => Promise<SaveResult>, undo: () => void) => {
      pending.current += 1;
      queue.current = queue.current
        .then(async () => {
          let result: SaveResult;
          try {
            result = await run();
          } catch {
            result = { ok: false, message: "Sem conexão com o servidor. Confira a internet e tente de novo." };
          }
          if (!result.ok) {
            undo();
            notify(`Não consegui gravar: ${result.message}`);
          }
        })
        .finally(() => {
          pending.current -= 1;
          settledAt.current = Date.now();
        });
    },
    [notify],
  );

  const idle = useCallback(() => pending.current === 0 && Date.now() - settledAt.current >= SETTLE_MS, []);
  const busy = useCallback(() => pending.current > 0, []);

  /** Na prévia, avisa e diz que não pode. */
  const previewBlocks = useCallback(() => {
    if (!preview) return false;
    notify(PREVIEW_MESSAGE);
    return true;
  }, [preview, notify]);

  return { persist, idle, busy, previewBlocks };
}

/** Quem volta ao app depois de um tempo (o celular no bolso, outro aparelho mexendo) vê o que mudou. */
export function useRefreshOnReturn(enabled: boolean, busy: () => boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!enabled) return;
    let hiddenAt = 0;
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
      } else if (hiddenAt && Date.now() - hiddenAt > STALE_AFTER_MS && !busy()) {
        hiddenAt = 0;
        router.refresh();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [enabled, busy, router]);
}
