"use client";

import { useMemo, useState } from "react";
import { Eye, EyeOff, Search, ShoppingCart } from "lucide-react";
import { Card, CardTitle } from "./ui";
import { Choice } from "./choice";
import { Sparkline } from "./sparkline";
import { Swing } from "./invest-bits";
import { type ISODate } from "@/lib/dates";
import { brlc } from "@/lib/format";
import { classLabel, periodStart, periods, variation, type Ativo, type Period, type Quote } from "@/lib/invest";

/** Radar: papéis fora da carteira para acompanhar e consultar, com a oscilação do período. */
export function RadarTab({
  catalog,
  ativos,
  watch,
  period,
  setPeriod,
  today,
  onToggleWatch,
  onBuy,
}: {
  catalog: Quote[];
  ativos: Ativo[];
  watch: string[];
  period: Period;
  setPeriod: (p: Period) => void;
  today: ISODate;
  onToggleWatch: (ticker: string) => void;
  onBuy: (q: Quote) => void;
}) {
  const [query, setQuery] = useState("");
  const periodLabel = periods.find((p) => p.value === period)?.label.toLowerCase() ?? "";
  const owned = useMemo(() => new Set(ativos.map((a) => a.ticker)), [ativos]);
  const q = query.trim().toLowerCase();
  const found = q ? catalog.filter((c) => c.ticker.toLowerCase().includes(q) || c.name.toLowerCase().includes(q)) : [];
  const watched = catalog.filter((c) => watch.includes(c.ticker));
  const others = catalog.filter((c) => !watch.includes(c.ticker));

  // Sem papéis para consultar (produção, antes da cotação automática), a tela não finge que há mercado.
  if (catalog.length === 0) {
    return (
      <Card>
        <CardTitle title="Radar" hint="fora da carteira" />
        <p className="text-body" data-radar-empty>
          A consulta de ativos fora da carteira e os preços automáticos entram com a cotação automática. Até lá, cadastre os ativos que você
          já tem em Novo lançamento e informe o preço.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="card !p-4 sm:!p-5">
        <div className="flex flex-wrap items-end gap-4">
          <div className="grid min-w-[220px] flex-1 gap-2">
            <label htmlFor="radar-q" className="label">
              Consultar um ativo
            </label>
            <div className="relative">
              <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                id="radar-q"
                type="search"
                className="input !pl-9"
                value={query}
                placeholder="Código ou nome, como VALE3"
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          </div>
          <div className="max-w-full overflow-x-auto">
            <Choice label="Oscilação do preço" value={period} onChange={setPeriod} options={periods} />
          </div>
        </div>
      </div>

      {q && (
        <Card>
          <CardTitle title="Resultado da consulta" hint={`${found.length} ${found.length === 1 ? "ativo" : "ativos"}`} />
          {found.length === 0 ? (
            <p className="text-body">
              Nenhum ativo de exemplo com esse código ou nome. Com a cotação automática, a consulta cobre todo o mercado.
            </p>
          ) : (
            <QuoteList
              items={found}
              owned={owned}
              watch={watch}
              period={period}
              periodLabel={periodLabel}
              today={today}
              onToggleWatch={onToggleWatch}
              onBuy={onBuy}
            />
          )}
        </Card>
      )}

      <Card>
        <CardTitle title="Acompanhando" hint="fora da carteira" />
        {watched.length === 0 ? (
          <p className="text-body">Nada por aqui ainda. Em um ativo da lista abaixo, use Acompanhar.</p>
        ) : (
          <QuoteList
            items={watched}
            owned={owned}
            watch={watch}
            period={period}
            periodLabel={periodLabel}
            today={today}
            onToggleWatch={onToggleWatch}
            onBuy={onBuy}
          />
        )}
      </Card>

      {!q && (
        <Card>
          <CardTitle title="Outros ativos para consultar" hint="exemplos" />
          <QuoteList
            items={others}
            owned={owned}
            watch={watch}
            period={period}
            periodLabel={periodLabel}
            today={today}
            onToggleWatch={onToggleWatch}
            onBuy={onBuy}
          />
        </Card>
      )}

      <p className="label">
        Estes são papéis de exemplo, com preços de exemplo. Quando a cotação automática entrar, na publicação, a consulta passa a cobrir o
        mercado todo e os preços se atualizam sozinhos.
      </p>
    </div>
  );
}

function QuoteList({
  items,
  owned,
  watch,
  period,
  periodLabel,
  today,
  onToggleWatch,
  onBuy,
}: {
  items: Quote[];
  owned: Set<string>;
  watch: string[];
  period: Period;
  periodLabel: string;
  today: ISODate;
  onToggleWatch: (ticker: string) => void;
  onBuy: (q: Quote) => void;
}) {
  const start = periodStart(period, today);
  return (
    <ul>
      {items.map((c) => {
        const swing = variation(c, period, today);
        const spark = c.history.filter((h) => h.date >= start).map((h) => h.cents);
        const watching = watch.includes(c.ticker);
        const inPortfolio = owned.has(c.ticker);
        return (
          <li
            key={c.ticker}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-t border-edge py-3 first:border-t-0 md:grid-cols-[minmax(0,1fr)_120px_auto_auto]"
          >
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-ink">{c.ticker}</span>
                <span className="chip">{classLabel(c.cls)}</span>
                {inPortfolio && <span className="chip chip-accent">Na carteira</span>}
              </p>
              <p className="label mt-0.5 truncate">{c.name}</p>
            </div>
            <span className="hidden md:block">
              <Sparkline values={spark} label={`Preço de ${c.ticker}, ${periodLabel}`} width={110} height={30} />
            </span>
            <div className="text-right">
              <span className="block tabular-nums text-ink">{brlc(c.price)}</span>
              <span className="label">
                {periodLabel}: <Swing value={swing} />
              </span>
            </div>
            <div className="col-span-2 flex flex-wrap justify-end gap-2 md:col-span-1">
              <button
                type="button"
                className="capsule"
                aria-pressed={watching}
                aria-label={`${watching ? "Parar de acompanhar" : "Acompanhar"} ${c.ticker}`}
                onClick={() => onToggleWatch(c.ticker)}
              >
                {watching ? <EyeOff size={16} aria-hidden /> : <Eye size={16} aria-hidden />}
                {watching ? "Parar" : "Acompanhar"}
              </button>
              {!inPortfolio && (
                <button type="button" className="capsule" aria-label={`Comprar ${c.ticker}`} onClick={() => onBuy(c)}>
                  <ShoppingCart size={16} aria-hidden />
                  Comprar
                </button>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
