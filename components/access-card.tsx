"use client";

import { Eye } from "lucide-react";
import type { ReactNode } from "react";
import { Card, CardTitle } from "./ui";
import { Choice } from "./choice";
import { useAccess } from "./access-provider";
import { useNameOf } from "./profile-provider";
import { people } from "@/lib/mock";
import { configurable, houseKeeper, isDefault, levelLabel, levels, screenLabel, screenNote, type Screen } from "@/lib/access";

/** Mostra o conteúdo só para quem cuida da casa (metas, convite e acesso). Para a outra pessoa, e na prévia, some. */
export function OwnerOnly({ children }: { children: ReactNode }) {
  const { viewer } = useAccess();
  return viewer === houseKeeper ? <>{children}</> : null;
}

const fixed: Screen[] = ["painel", "revisoes", "configuracoes"];

/**
 * Acesso por tela. Quem cuida da casa escolhe, para cada tela, se a outra pessoa não acessa, só vê ou vê e edita, e pode ver o
 * sistema como ela (prévia). A outra pessoa vê só o resumo do próprio acesso.
 */
export function AccessCard() {
  const { realViewer, viewer, matrix, setLevel, reset, level, preview, startPreview, storageFailed, remote, guestReady } = useAccess();
  const nameOf = useNameOf();
  const guest = people.find((p) => p !== houseKeeper) ?? houseKeeper;
  const editing = realViewer === houseKeeper && !preview;

  if (!editing) {
    // O resumo do acesso de quem está logado (ou de quem se está vendo como).
    return (
      <Card className="col-span-12 lg:col-span-6" data-access-card="resumo">
        <CardTitle title="Seu acesso" hint="só leitura" />
        <p className="mb-4 text-body">Quem cuida da casa ({nameOf(houseKeeper)}) libera as telas. Hoje você tem:</p>
        <ul className="divide-y divide-edge">
          {(
            [
              "painel",
              "iniciativas",
              "agenda",
              "revisoes",
              "trading",
              "financas",
              "investimentos",
              "patrimonio",
              "configuracoes",
            ] as Screen[]
          ).map((s) => (
            <li key={s} className="flex items-center justify-between gap-4 py-2.5 first:pt-0 last:pb-0">
              <span className="min-w-0">
                <span className="block text-ink">{screenLabel[s]}</span>
                <span className="label">{screenNote[s]}</span>
              </span>
              <span className={`chip shrink-0 ${level(s) === "nenhum" ? "" : "chip-success"}`}>{levelLabel[level(s)]}</span>
            </li>
          ))}
        </ul>
        <p className="sr-only">Acesso calculado para {nameOf(viewer)}.</p>
      </Card>
    );
  }

  return (
    <Card className="col-span-12" data-access-card="editar">
      <CardTitle title={`Acesso de ${nameOf(guest)}`} hint="só você muda" />
      <p className="mb-5 max-w-3xl text-body">
        Escolha o que {nameOf(guest)} pode fazer em cada tela. Quem não tem acesso não vê a tela no menu; quem só pode ver não muda nada.
      </p>

      <ul className="divide-y divide-edge">
        {configurable.map((s) => (
          <li key={s} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3 first:pt-0">
            <span className="min-w-0">
              <span className="block text-ink">{screenLabel[s]}</span>
              <span className="label">{screenNote[s]}</span>
              {s === "trading" && matrix.trading !== "nenhum" && (
                <span className="label mt-1 block !text-warning">
                  É o seu diário de trabalho: liberar mostra a ela as operações, os saques e os resultados.
                </span>
              )}
            </span>
            <Choice
              className="max-w-full !flex-wrap !rounded-3xl"
              label={`Acesso a ${screenLabel[s]}`}
              value={matrix[s]}
              disabled={!guestReady}
              onChange={(v) => void setLevel(s, v)}
              options={levels.map((l) => ({ value: l, label: levelLabel[l] }))}
            />
          </li>
        ))}
      </ul>

      <div className="mt-5 grid gap-2 rounded-2xl border border-edge p-4">
        <p className="text-ink">Sempre dela, sem escolha</p>
        <ul className="grid gap-1 sm:grid-cols-3">
          {fixed.map((s) => (
            <li key={s} className="min-w-0">
              <span className="text-ink">{screenLabel[s]}</span>
              <span className="label block">{screenNote[s]}</span>
            </li>
          ))}
        </ul>
        <p className="label">Metas e referências, convite e este acesso ficam só com você.</p>
      </div>

      {!guestReady && (
        <p role="status" className="label mt-4 !text-warning" data-guest-pending>
          A conta de {nameOf(guest)} ainda não foi criada. Quando ela entrar, vale o acesso padrão, e aí você ajusta aqui.
        </p>
      )}

      {storageFailed && (
        <p role="status" className="label mt-4 !text-warning">
          Não consegui guardar o acesso neste navegador. A mudança vale só até recarregar a página.
        </p>
      )}

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button type="button" className="capsule" onClick={() => startPreview(guest)}>
          <Eye size={16} aria-hidden />
          Ver como {nameOf(guest)}
        </button>
        <button type="button" className="capsule" onClick={() => void reset()} disabled={isDefault(matrix) || !guestReady}>
          Restaurar o padrão
        </button>
      </div>
      <p className="label mt-3">
        {remote
          ? "Vale no login dela, de qualquer aparelho. O banco de dados confere a regra a cada pedido, então ela não consegue ir além do que você liberou."
          : "Fica salvo neste navegador por enquanto. Com o banco, passa a valer no login dela, e a regra também é conferida no servidor."}
      </p>
    </Card>
  );
}
