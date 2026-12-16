"use client";

import { useState, type FormEvent } from "react";
import { Choice } from "./choice";
import { Dialog, Field, FormFrame, Group } from "./dialog";
import { planImport, parseBroker, reviewBroker, type ImportPlan, type Reviewed, type Status } from "@/lib/broker";
import { owners, type Owner } from "@/lib/finance";
import { proventoLabel, purposes, type Ativo, type Movimento, type Purpose } from "@/lib/invest";
import { formatShort, type ISODate } from "@/lib/dates";
import { newId } from "@/lib/ids";
import { IMPORT_LIMITS, checkImportText, readImportFile } from "@/lib/import-file";
import { brlc, qtyFmt } from "@/lib/format";
import { Select } from "./select";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const uid = () => newId("i");

type Props = {
  open: boolean;
  onClose: () => void;
  ativos: Ativo[];
  /** Tudo o que já está lançado, inclusive o que vem de Finanças, para não importar em duplicidade. */
  movs: Movimento[];
  today: ISODate;
  onImport: (plan: ImportPlan) => void;
};

/** Importa o arquivo da corretora ou da B3 (CSV): lê, mostra o que entra e só então lança. */
export function BrokerImportDialog(props: Props) {
  return (
    <Dialog open={props.open} onClose={props.onClose} title="Importar arquivo da corretora" wide>
      <ImportForm {...props} />
    </Dialog>
  );
}

const statusNote: Record<Exclude<Status, "ok">, string> = {
  duplicado: "Já lançado",
  "sem-posicao": "Venda maior que a posição: não entra",
  "sem-ativo": "Provento de ativo fora da carteira: não entra",
  futuro: "Data depois de hoje: não entra",
};

function ImportForm({ onClose, ativos, movs, today, onImport }: Omit<Props, "open">) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [owner, setOwner] = useState<Owner>("Casa");
  const [purpose, setPurpose] = useState<Purpose>("longo");
  const [updatePrices, setUpdatePrices] = useState(true);
  const [error, setError] = useState("");
  const [rows, setRows] = useState<Reviewed[] | null>(null);
  const [skipped, setSkipped] = useState(0);
  const [ignored, setIgnored] = useState(0);

  async function pickFile(f: File | undefined) {
    if (!f) return;
    const r = await readImportFile(f);
    if (r.ok === false) {
      setFileName("");
      setText("");
      return setError(r.error);
    }
    setFileName(f.name);
    setText(r.text);
    setError("");
  }

  function read(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return setError("Escolha o arquivo ou cole o texto dele.");
    const checked = checkImportText(text);
    if (checked.ok === false) return setError(checked.error);
    const r = parseBroker(text);
    if (r.error) return setError(r.error);
    if (r.rows.length > IMPORT_LIMITS.brokerRows) {
      return setError(
        `O arquivo tem ${r.rows.length.toLocaleString("pt-BR")} lançamentos e o limite é ${IMPORT_LIMITS.brokerRows.toLocaleString("pt-BR")} por vez. Envie por períodos.`,
      );
    }
    if (r.rows.length === 0) return setError("Não encontrei nenhuma compra, venda ou provento neste arquivo.");
    setSkipped(r.skipped);
    setIgnored(r.ignored);
    setRows(reviewBroker(r.rows, ativos, movs, today));
    setError("");
  }

  function confirm(e: FormEvent) {
    e.preventDefault();
    if (!rows) return;
    if (!rows.some((r) => r.on)) return setError("Marque ao menos uma linha para importar.");
    const plan = planImport(rows, ativos, movs, { owner, purpose, updatePrices }, today, uid);
    if (plan.error) return setError(plan.error);
    onImport(plan);
    onClose();
  }

  if (!rows) {
    return (
      <FormFrame title="Importar arquivo da corretora" submitLabel="Ler arquivo" onClose={onClose} onSubmit={read}>
        <p className="text-body">
          Baixe o arquivo de negociações ou de movimentações na B3 ou na corretora, em CSV, e envie aqui. O sistema não se conecta à
          corretora e não guarda senhas. Se o arquivo for Excel (.xlsx), abra e use Salvar como CSV.
        </p>
        <Field
          label="Arquivo (CSV)"
          hint={fileName ? `Arquivo lido: ${fileName}` : "Acha as colunas pelo cabeçalho: data, tipo, código, quantidade, preço e valor."}
        >
          <input
            type="file"
            accept=".csv,.txt,text/csv,text/plain"
            className="input !h-auto py-2"
            onChange={(e) => pickFile(e.target.files?.[0])}
          />
        </Field>
        <Field label="Ou cole o texto do arquivo">
          <textarea
            className="input !h-28 py-2 font-mono text-sm"
            value={text}
            maxLength={IMPORT_LIMITS.chars}
            placeholder={"Data;Tipo;Código;Quantidade;Preço\n05/03/2027;Compra;VALE3;10;61,20"}
            onChange={(e) => {
              setText(e.target.value);
              setError("");
            }}
          />
        </Field>
        <fieldset className="grid gap-4 rounded-2xl border border-edge p-4">
          <legend className="label px-1">Se o arquivo tiver ativos que ainda não estão na carteira</legend>
          <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
            <Field label="Para que servem" hint={purposes.find((p) => p.value === purpose)?.hint}>
              <Select value={purpose} onChange={(v) => setPurpose(v as Purpose)}>
                {purposes.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Group label="De quem são">
              <Choice
                className="justify-self-start"
                label="De quem são"
                value={owner}
                onChange={setOwner}
                options={owners.map((o) => ({ value: o, label: o }))}
              />
            </Group>
          </div>
          <p className="label">Cada ativo novo pode ser ajustado depois, em Ativos, com Editar.</p>
        </fieldset>
        <label className="flex items-start gap-3">
          <input type="checkbox" className="mt-0.5" checked={updatePrices} onChange={(e) => setUpdatePrices(e.target.checked)} />
          <span className="text-body">
            Atualizar o preço dos ativos com o último preço do arquivo, quando for mais recente que o atual.
          </span>
        </label>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
      </FormFrame>
    );
  }

  const chosen = rows.filter((r) => r.on);
  const count = (t: string) => chosen.filter((r) => r.type === t).length;
  const byId = new Map(ativos.map((a) => [a.id, a]));
  const patch = (id: string, p: Partial<Reviewed>) => setRows((list) => list?.map((r) => (r.id === id ? { ...r, ...p } : r)) ?? null);

  return (
    <FormFrame
      title="Conferir antes de importar"
      submitLabel={`Importar ${chosen.length} ${chosen.length === 1 ? "lançamento" : "lançamentos"}`}
      onClose={onClose}
      onSubmit={confirm}
    >
      <p className="text-body">
        Desmarque o que não for para entrar. Linhas já lançadas, vendas sem posição e datas futuras ficam de fora.
      </p>
      <p role="status" className="label">
        {chosen.length} de {rows.length} linhas marcadas: {plural(count("compra"), "compra", "compras")},{" "}
        {plural(count("venda"), "venda", "vendas")} e {plural(count("provento"), "provento", "proventos")}.
        {ignored > 0 &&
          ` ${ignored} ${ignored === 1 ? "linha de outro tipo foi ignorada" : "linhas de outros tipos foram ignoradas"} (bonificação, desdobramento, transferência).`}
        {skipped > 0 && ` ${skipped} ${skipped === 1 ? "linha não pôde ser lida" : "linhas não puderam ser lidas"}.`}
      </p>
      <ul className="max-h-[46vh] overflow-y-auto rounded-xl border border-edge" aria-label="Linhas do arquivo">
        {rows.map((r) => {
          const known = r.ativoId ? byId.get(r.ativoId) : undefined;
          const total = r.amount ?? (r.type === "compra" ? Math.round(r.qty * r.unit) + r.fees : Math.round(r.qty * r.unit) - r.fees);
          return (
            <li
              key={r.id}
              className="grid grid-cols-[20px_minmax(0,1fr)_auto] items-start gap-x-3 border-t border-edge px-3 py-3 first:border-t-0"
            >
              <input
                type="checkbox"
                className="mt-0.5"
                checked={r.on}
                disabled={r.status !== "ok" && r.status !== "duplicado"}
                aria-label={`Importar: ${r.code}, ${r.type}, ${formatShort(r.date)}`}
                onChange={(e) => patch(r.id, { on: e.target.checked })}
              />
              <div className="min-w-0">
                <p className={r.on ? "text-ink" : "text-body"}>
                  {r.code} · {r.type === "compra" ? "Compra" : r.type === "venda" ? "Venda" : proventoLabel(r.kind)}
                </p>
                <p className="label mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>
                    {formatShort(r.date)}
                    {r.type !== "provento" && ` · ${qtyFmt(r.qty)} a ${brlc(r.unit)}`}
                    {r.fees > 0 && ` + ${brlc(r.fees)} de taxas`}
                  </span>
                  {!known && r.status === "ok" && <span className="chip chip-accent">Ativo novo</span>}
                  {r.status !== "ok" && <span className="chip">{statusNote[r.status]}</span>}
                </p>
              </div>
              <span className="tabular-nums text-ink">{brlc(total)}</span>
            </li>
          );
        })}
      </ul>
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <button
        type="button"
        className="justify-self-start rounded-md text-accent hover:underline"
        onClick={() => {
          setRows(null);
          setError("");
        }}
      >
        Escolher outro arquivo
      </button>
    </FormFrame>
  );
}
