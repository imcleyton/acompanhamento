"use client";

import { useRouter } from "next/navigation";
import { startTransition } from "react";

/**
 * Se o banco não responde na hora de abrir uma tela, melhor dizer isso do que mostrar a tela vazia: vazio pareceria dado perdido.
 */
export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const router = useRouter();
  return (
    <div className="mx-auto mt-24 max-w-md text-center" data-load-error>
      <h1 className="title-grad text-[28px] leading-[34px]">Não consegui abrir esta tela</h1>
      <p className="mt-3 text-body">
        O banco de dados não respondeu. Seus dados continuam guardados; isto costuma passar em instantes. Confira a internet e
        tente de novo.
      </p>
      <button
        type="button"
        className="capsule capsule-action mt-6 !h-11 px-6"
        onClick={() =>
          startTransition(() => {
            router.refresh();
            reset();
          })
        }
      >
        Tentar de novo
      </button>
    </div>
  );
}
