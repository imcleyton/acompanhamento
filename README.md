# Acompanhamento 2027

Aplicativo web para acompanhar o roadmap do ano: iniciativas, agenda, revisões, trading e finanças da casa. Esta é a **fundação**: telas, menu, tema claro e escuro e dados de exemplo. Ainda não tem login nem banco de dados.

## Como abrir no seu computador

Precisa do [Node.js](https://nodejs.org) (versão 20 ou mais recente).

```bash
npm install
npm run dev
```

Abra http://localhost:3000. As alterações que você faz nas telas (marcar uma atividade, por exemplo) valem só naquela sessão, porque os dados são de exemplo. O tema e o perfil ficam guardados no navegador.

Para conferir como fica publicado: `npm run build` e depois `npm start`.

## O que tem aqui

| Pasta | Conteúdo |
| --- | --- |
| `app/(app)/` | As nove telas: Painel, Iniciativas (com épicos e tarefas com meta), Agenda, Revisões, Trading (diário de operações, mesa e análises), Finanças (contas, cartões, financiamentos e DRE da casa), Investimentos (carteira, reserva, proventos e consulta de ativos), Patrimônio (o que a casa tem e deve, bens e evolução) e Configurações. `/casa` redireciona para Finanças |
| `components/` | Menu flutuante, avatar e acesso ao perfil, cartões, anel de progresso e gráfico em SVG |
| `lib/mock.ts` | Dados de exemplo, montados a partir do Roadmap 2027 |
| `lib/data.ts` | Único ponto de acesso aos dados, mais as regras de cálculo |
| `lib/finance.ts`, `lib/entries.ts`, `lib/statement.ts` | Regras de finanças (parcelas, cartão, financiamento, DRE), as regras de editar e excluir lançamentos e a leitura do extrato do cartão em CSV |
| `lib/calendar.ts` | Texto e calendário dos campos de data e de mês: máscara `dd/mm/aaaa`, leitura de data digitada ou colada, dias do mês (seis semanas, domingo primeiro) e limites mínimo e máximo |
| `lib/filters.ts`, `lib/viewer.ts` | Filtros guardados no navegador por pessoa e tela, e quem está vendo o sistema (a pessoa de verdade ou a prévia "Ver como Camila") |
| `lib/wealth.ts` | Regras do patrimônio: valor dos bens, reserva, dívida, evolução mês a mês e custo de manter cada bem |
| `lib/trading.ts`, `lib/mock-trading.ts` | Regras do diário de trading (resultado, mesa, líquido, indicadores, análises, calendário, saques) e os lançamentos de exemplo |
| `lib/painel.ts` | Regras do Painel: faturamento mês a mês (salário + Trading), meses fechados, média móvel, metas da casa e avisos de atenção |
| `lib/profile.ts` | Regras do perfil: nome de exibição, iniciais, a paleta de cores (avatar e sistema), conferência de nome e foto, recorte e leitura do que está guardado no navegador |
| `lib/settings.ts` | Metas e valores de referência (fonte única): ler números em português, conferir limites e as contas que saem dos valores |
| `lib/reviews.ts` | Regras das Revisões: resumo da semana, situação de cada mês, fechar e reabrir o mês, pendências e textos-resumo |
| `app/globals.css` | Os tokens do design system: um conjunto de cores para o tema claro e outro para o escuro |

## Design system

- Escuro é o tema padrão. A troca de tema fica **só em Configurações** (Escuro, Claro ou Do aparelho) e vale para todas as telas; nenhuma outra tela tem botão de tema. No canto superior direito de toda tela fica o avatar, que leva ao Perfil.
- As cores são variáveis CSS (`--canvas`, `--surface`, `--accent` e assim por diante). Trocar de tema troca o conjunto de variáveis, sem mexer em componente algum.
- **Paleta da casa** (`--c-padrao`, `--c-rosa`, `--c-verde`, `--c-azul`, `--c-amarelo`, `--c-roxo`, com valor próprio em cada tema): é a cor do avatar e a cor do sistema. Cada cor passa em contraste como texto (4,5 ou mais no claro, 7 ou mais no escuro, sobre o fundo, o cartão e o fundo suave de destaque). No tema claro o amarelo vira mostarda escura, porque amarelo vivo não se lê sobre branco. A cor "Padrão do sistema" é o visual de sempre e não mexe em nada. Não há vermelho de propósito: ele se confunde com o vermelho de "atrasado" e "perigo" e faz um número bom parecer ruim. Se surgir outra cor, é só pedir. Para mudar um valor, mexa só nessas variáveis e confira o contraste de novo.
- Fontes: Manrope nos títulos e números, Inter no texto, instaladas pelo pacote `@fontsource`.
- O menu é uma cápsula flutuante à esquerda e vira uma barra inferior no celular.
- Barras de rolagem são finas, sem setas e sem trilho, nas duas cores (tokens `--scroll-thumb`). Nas janelas (`components/dialog.tsx`) a janela corta nos cantos arredondados e só o corpo (`.dialog-body`) rola, então a barra nunca quebra a forma.
- **Controles do sistema, nenhum desenhado pelo navegador.** Lista de escolha (`components/select.tsx`, `Select`, mesmos filhos `<option>` e `<optgroup>` do `<select>`, mas `onChange` recebe o valor), campo de data e de mês (`components/date-field.tsx`, `DateField` e `MonthField`: digita-se `dd/mm/aaaa` com as barras entrando sozinhas, colar `2027-03-10` também vale, e o calendário em português abre pelo ícone), sugestões ao digitar (`components/combo-field.tsx`, `ComboField`), caixa de marcar, chave e botão de escolher arquivo (CSS global em `app/globals.css`). O campo de número perdeu as setinhas do navegador. Tudo isso usa os tokens de cor, então segue o tema claro, o escuro e a cor do sistema.
  - **No computador** a lista e o calendário abrem colados ao campo (em cima, quando não há lugar embaixo). **No celular** abrem como folha por baixo da tela (`components/popover.tsx`), com opções de pelo menos 48 px; as sugestões ao digitar ficam coladas ao campo, porque o teclado está aberto.
  - **Dentro de uma janela de formulário** a lista abre dentro da própria janela, porque o resto da página fica inerte enquanto ela está aberta. **Esc** fecha só a lista ou o calendário; o segundo Esc fecha a janela.
  - **Teclado:** na lista, setas, Home, End, Enter, espaço, Esc e digitar a primeira letra. No calendário, setas (dia e semana), PageUp e PageDown (mês), Shift com PageUp ou PageDown (ano), Home e End (semana), Enter e Esc.
  - **Datas:** o valor que o resto do sistema recebe é o de sempre (`2027-03-10`, `2027-03`), vazio enquanto o texto está incompleto, e o texto incompleto não fica ao sair do campo. O calendário não deixa escolher dia fora do mínimo e do máximo (por exemplo, depois de hoje no Trading); se a pessoa digitar um dia assim, o formulário avisa como antes. As regras de texto e de calendário estão em `lib/calendar.ts`, com testes.

## Regras de cálculo (em `lib/data.ts` e `lib/initiatives.ts`)

- **Faturamento do mês, meses fechados e avisos do Painel:** veja a seção Painel, mais abaixo.
- **Metas e valores de referência:** moram num lugar só, `lib/settings.ts` (e a tela Configurações). Painel, Revisões, Trading, Finanças, Patrimônio e Investimentos leem dali; veja a seção Perfil e Configurações.
- **Imposto:** o percentual de referência (20%) fica em Configurações e é usado no Trading, a validar com o contador.
- **Progresso do trimestre:** avanço dos épicos que vencem no trimestre, por iniciativa da pessoa, ponderado pela prioridade (alta 3, média 2, baixa 1).
- **Hierarquia:** iniciativa → épicos → tarefas com meta. Concluir um épico é um marco da iniciativa, e a recompensa vem com ele.
- **Progresso do épico:** média do progresso das tarefas (atual dividido pela meta). O épico está concluído quando todas as tarefas batem a meta.
- **Progresso da iniciativa:** média do progresso dos épicos, ponderada pelo esforço em horas de cada um. O prazo da iniciativa é o do último épico.
- **Situação:** concluído, atrasado (passou do prazo), em risco (progresso mais de 15 pontos abaixo do esperado pelo tempo), no ritmo ou planejado (ainda não começou).
- **Visibilidade:** o responsável sempre vê; a outra pessoa só vê o que for compartilhado com a casa.
- **Horas da semana:** soma das atividades marcadas como feitas, por pilar.

### Agenda e Iniciativas são uma coisa só (em `lib/tasks.ts`, `lib/initiatives.ts` e `components/agenda-store.tsx`)

- **Ligar a tarefa a uma meta:** na janela da tarefa, "Ligar a uma meta" escolhe uma meta (iniciativa › épico › meta) das iniciativas do responsável da tarefa e também das iniciativas da casa (compartilhadas), de quem for: numa iniciativa da casa os dois registram suas tarefas. Com meta, o pilar segue a iniciativa e, se a iniciativa é da casa, a tarefa também é. Nas Iniciativas, o que fica dentro do épico se chama **meta** (iniciativa → épicos → metas); "tarefa" é só o que está na Agenda.
- **Concluir soma na meta:** meta em horas soma as horas da tarefa; meta de outra unidade (podcasts, filmes, testes...) pergunta "Quanto contou?" ao concluir, começando em 1 ou no valor que a tarefa já trazia. Desmarcar tira o que somou. Excluir uma tarefa feita também tira.
- **Total da meta = ajuste à mão + Agenda:** o `+` e o `−` da meta mexem só no ajuste à mão (o que foi feito fora da Agenda) e nunca descem abaixo do que a Agenda somou. Cada meta mostra "Feito na Agenda", "Planejado" e "Ajuste à mão". Tarefa ainda por fazer, de hoje em diante, conta como planejada; tarefa atrasada não.
- **Gerar a Agenda a partir da meta:** o botão "Planejar na agenda" (em cada meta não concluída) escolhe os dias da semana (padrão segunda a sexta), o período (padrão: o mês da meta ou o prazo do épico), o quanto cada sessão soma e, se a meta não é em horas, a duração da sessão. Cria só as sessões que faltam (meta − feito − planejado), uma por dia livre, pula dias que já têm tarefa da meta (planejar de novo não duplica) e avisa se o período não basta ou se algum dia passaria de 8 horas.
- **Tarefas que se repetem:** em Nova tarefa, "Repetir" cria uma tarefa por dia (dias úteis ou dias escolhidos) até uma data, no máximo um ano e 366 tarefas. As tarefas de uma repetição ou de um planejamento formam uma **série**: ao editar ou excluir uma delas, dá para aplicar só a ela ou a ela e às próximas (a data das próximas anda junto).
- **Um estado só:** a Agenda e as Iniciativas leem e mudam o mesmo estado (`AgendaStoreProvider`, no layout das telas); por isso concluir na Agenda aparece na hora nas Iniciativas. Esse estado vive na sessão do navegador e some ao recarregar. Painel e Revisões são calculadas no servidor (`getInitiatives()` já soma a Agenda) e só refletem as mudanças feitas na sessão quando o banco entrar.

### Finanças da casa (em `lib/finance.ts`)

- **Dinheiro em centavos** (números inteiros): somar parcelas nunca deixa 1 centavo de diferença.
- **Título e parcelas:** o título guarda o valor cheio e os dados das parcelas (à vista, parcelado ou todo mês). As parcelas nascem dele; só o pagamento é guardado. O valor cheio se divide sem perder centavo: as primeiras parcelas levam o que sobra.
- **Cartão:** a compra feita depois do dia de fechamento entra na fatura do mês seguinte. A fatura vence no mês do fechamento se o vencimento vem depois do fechamento, senão no mês seguinte. Quem se paga é a fatura, não cada compra.
- **Caixa e DRE são duas leituras do mesmo lançamento.** Caixa: o que entra e sai da conta no vencimento (a fatura sai inteira). DRE: o resultado do mês por competência, em que cada parcela cai no mês dela.
- **Fora do resultado:** aporte na reserva ou em investimentos, principal pago de financiamento e compra de bem mudam o patrimônio, não o resultado. Do financiamento, só os juros são despesa.
- **Financiamento:** tabela Price a partir do valor financiado, taxa ao mês e número de parcelas (ou o valor da parcela, de onde o sistema descobre a taxa). Cada parcela se divide em juros e principal; a última acerta os centavos. Saldo devedor = valor financiado menos o principal das parcelas pagas.
- **Importação do extrato:** arquivo CSV do cartão (separador `;`, `,` ou tab; data, descrição e valor achados pelo cabeçalho; UTF-8 ou Windows-1252). O sinal que mais aparece é compra, o contrário é crédito e fica de fora. "Parcela 2/10" no texto vira compra parcelada a partir da parcela 2. Linhas já lançadas são marcadas e desmarcadas. A categoria é sugerida por palavras-chave e pode ser trocada. O sistema não se conecta ao banco.
- **Visibilidade:** o financeiro é aberto aos dois (decisão do casal). Tarefas e iniciativas continuam com a regra própria.
- **Editar e excluir lançamentos** (em `lib/entries.ts`, `components/finance-entry-edit.tsx`): o lápis aparece nas contas de Contas e do Resumo, nas compras da fatura em Cartões e em cada financiamento (a fatura em si não tem lápis: ela se muda pelas compras). Tipo (a pagar ou a receber) e "Como" (à vista, parcelado, todo mês) não se editam: para mudar, exclua e lance de novo.
  - **À vista:** edita ou exclui o lançamento inteiro.
  - **Todo mês:** "Aplicar a" escolhe **Só este mês** (um ajuste só daquele mês, guardado como exceção: valor, data, descrição, categoria ou responsável), **Este e os próximos** (padrão da edição; guarda uma mudança "a partir do mês", que vale até a próxima mudança; o que já passou e os pagamentos não mudam) ou **Todos os meses** (muda a regra, os meses que já passaram também; as mudanças "a partir de" saem). Os meses ajustados à mão continuam como estavam, e a janela avisa quantos são. No primeiro mês, "este e os próximos" é o mesmo que todos.
  - **Parcelado:** **Só esta parcela** (valor e vencimento próprios) ou **Todas as parcelas** (padrão da edição; valor total, número de parcelas, cartão e data da compra). O número de parcelas não pode ficar abaixo da última parcela já paga. No cartão, uma parcela vence com a fatura: só "todas" muda a data.
  - **Excluir** pergunta o mesmo alcance (padrão: só este mês ou só esta parcela), avisa quantas parcelas já pagas saem junto e, se for aporte, que a compra no ativo também sai. Excluir só um mês ou uma parcela esconde só ela; excluir "este e os próximos" fecha a conta no mês anterior.
  - **Financiamento:** edita nome, responsável, bem, valor, taxa (ou valor da parcela), número de parcelas e primeiro vencimento; as parcelas já pagas continuam pagas e o número de parcelas não desce abaixo delas. Excluir tira todas as parcelas do resultado e do saldo devedor.
  - **Desfazer** aparece no aviso depois de cada edição e exclusão (por 8 segundos) e devolve o lançamento como estava. Quem só pode ver a tela não vê os lápis e nenhuma janela abre.
- **Nesta fase** o que se cria ou marca fica só na memória do navegador, como nas outras telas.

### Patrimônio (em `lib/wealth.ts`)

- **Patrimônio líquido** = o que a casa tem (reserva, investimentos e bens) menos o que deve (financiamentos). Reserva e investimentos entram pelo valor de mercado dos ativos.
- **Bem:** tem valor de compra, data da compra e uma taxa fixa ao ano, escolhida ao cadastrar: "deprecia" ou "valoriza" por um percentual. O valor muda no começo de cada mês: valor de compra vezes (1 + taxa) elevado a meses desde a compra dividido por 12. É uma base para acompanhar, não uma avaliação.
- **Reserva:** valor de mercado dos ativos com propósito Reserva de emergência (o Tesouro Selic, por exemplo), mais os aportes na reserva ainda sem ativo ligado e os que estão previstos. O Painel, Finanças e Patrimônio mostram o mesmo número.
- **Dívida:** valor financiado menos o principal das parcelas pagas. Pagar parcela não reduz o patrimônio: o caixa cai e a dívida cai junto. Só os juros saem de vez.
- **Evolução:** patrimônio no fim de cada mês. Até hoje conta só o que foi pago; depois de hoje é projeção, supondo que as parcelas e os aportes já lançados serão pagos.
- **Variação dos bens no DRE:** a depreciação ou valorização do mês aparece abaixo do "Livre no caixa", como "Variação dos bens (não afeta o caixa)", e há uma linha "Resultado depois da variação dos bens". O resultado do mês em si não muda.
- **Custo de manter o bem:** nos últimos 12 meses, manutenção, seguro e outros lançamentos ligados ao bem e juros do financiamento. O principal não conta como custo.
- **Investimentos:** valor de mercado dos ativos de curto e longo prazo, na data. Depois de hoje, o valor de hoje mais os aportes previstos. A Mesa (trading) não entra aqui: só vira patrimônio quando o saque é realizado, como receita da mesa em Finanças.

### Investimentos (em `lib/invest.ts`, `lib/broker.ts` e `lib/mock-invest.ts`)

- **Ativo:** tem código, tipo (ações, FIIs, ETFs, ações internacionais, cripto, Tesouro, renda fixa), **para que serve** (Reserva de emergência, Curto prazo ou Longo prazo), de quem é (Cleyton, Camila ou Casa), preço atual e histórico de preços. Curto prazo pode ter a data prevista para vender, que aparece em "Para vender em breve". Quem vê e edita a tela vem do acesso por tela, em Configurações.
- **Lançamento:** compra, venda ou provento. O preço médio, o lucro e a posição saem dos lançamentos, nunca são digitados. Preço médio = custo do que está em carteira dividido pela quantidade; a venda baixa o custo pelo preço médio e o que passa disso é lucro (ou prejuízo) realizado. Lucro não realizado = valor de mercado menos custo. Venda não passa da quantidade em carteira na data.
- **Reserva:** o valor de mercado dos ativos com propósito Reserva é o número da reserva no Painel, em Finanças e em Patrimônio. A meta (R$ 30.000) fica em Finanças.
- **Aporte de Finanças:** ao lançar um aporte na reserva ou em investimentos, dá para escolher o ativo comprado. Quando o aporte é pago, vira uma compra desse ativo, ao preço do dia do pagamento, e aparece em Movimentos como "De Finanças". Sem ativo, o aporte entra só como valor aportado.
- **Indicadores:** valor da carteira, lucro ou prejuízo (e das vendas), proventos do mês e dos últimos 12 meses, aporte do mês contra a meta mensal (editável), divisão por propósito e **carteira por categoria em percentual** (Reserva, Renda fixa, Ações, FIIs, ETFs, Ações internacionais, Cripto; o que está marcado como Reserva de emergência entra em Reserva, qualquer que seja o tipo), evolução do valor contra o aplicado, proventos por mês e por ativo (sobre o custo), oscilação do preço por período (1 semana a no ano).
- **Aporte, proventos e valorização (em cada ativo):** ao abrir um ativo, uma barra mostra de onde vem o valor: quanto foi aportado, quanto ele pagou de proventos e quanto valorizou (a valorização inclui o lucro das vendas). Total acumulado = valor de mercado + o que as vendas devolveram + proventos. Quando o ativo perdeu valor, a perda aparece listrada, tirada do aporte. Embaixo, o retorno com proventos sobre o aportado.
- **Importar arquivo (CSV):** negociação ou movimentação da B3, ou extrato de corretora. As colunas são achadas pelo cabeçalho (data, tipo, código, quantidade, preço, valor, taxas), em UTF-8 ou Windows-1252. `PETR4F` (fracionário) vira `PETR4`; o nome do título do Tesouro vale como código. Bonificação, desdobramento e transferência são ignorados. Antes de lançar, a conferência marca como já lançado (mesmo ativo, dia, tipo e valor), venda sem posição, provento de ativo fora da carteira e data futura. Ativos novos nascem com o propósito e o titular escolhidos e o último preço do arquivo; o preço de ativos existentes só muda se o arquivo for mais recente (dá para desligar). Arquivo Excel (.xlsx): salvar como CSV antes. O sistema não se conecta à corretora. Para testar, use os arquivos fictícios de `exemplos-importacao/` (as datas combinam com o dia de exemplo, 10/03/2027).
- **Radar:** consulta de ativos fora da carteira, com preço, oscilação e botões Acompanhar e Comprar. Hoje são papéis de exemplo.
- **Cotação automática:** na publicação, entra um provedor de cotações (chave só no servidor, na Vercel). Até lá o preço é digitado, vem do arquivo importado ou dos dados de exemplo.
- **Nesta fase** o que se cria ou importa fica só na memória do navegador, como nas outras telas.

### Trading (em `lib/trading.ts` e `lib/mock-trading.ts`)

Diário de trading **só do Cleyton** (a regra de acesso entra com os perfis, depois). Quatro abas: **Resumo, Diário, Operações e Análises**. Não há aba só da mesa: a mesa aparece dentro do Resumo e dos próprios lançamentos.

- **Lançamento, por operação ou por dia:** *Operação* tem data, hora, ativo, setup, lado (compra ou venda), quantidade, risco e se seguiu o plano. *Resumo do dia* serve para o scalping: o resultado do dia ou de um bloco e quantas operações foram. Ativo e setup são texto livre, com sugestões do que já foi usado (mercado e plataforma ainda não definidos). A importação do arquivo da plataforma entra quando você mandar um arquivo de exemplo.
- **Mercado: Internacional (US$) ou Brasil (R$):** você opera na maior parte do tempo em dólar, mas às vezes índices no Brasil (WIN, WDO). Cada lançamento, custo e saque tem o campo **Mercado**, e o valor fica na moeda em que foi lançado. Um seletor ao lado das abas filtra a tela inteira: **Todos**, **Internacional** (tudo em dólar) ou **Brasil** (tudo em reais). Em **Todos** o que está em reais é **somado em dólar**, convertido campo a campo pelo dólar do mês (o mesmo dólar de Dados da mesa), e a meta de US$ 3.000 por mês conta os dois mercados juntos. A meta e a linha da meta só aparecem em Todos. O novo lançamento nasce no mercado que está na tela (em Todos, no Internacional). Em reais não há dólar do dia no saque, e a linha *Em reais* do Resumo some no Brasil, porque tudo já está em reais.
- **Parte da mesa é opcional em qualquer mercado:** no Brasil pode haver conta de mesa ou capital próprio. Sem parte da mesa, o líquido é o resultado menos custos. Os exemplos de março têm quatro lançamentos do Brasil, três de WIN e um resumo de WDO, sem parte da mesa nos de WIN. Janeiro e fevereiro têm US$ 400 e US$ 1.450 líquidos, os mesmos valores dos meses fechados do Painel.
- **Imposto no Brasil:** as regras são outras (day trade, recolhimento mensal, compensação de prejuízo). Por enquanto vale os 20% de referência sobre o líquido em reais; o cálculo correto fica para a segunda rodada com o contador.
- **Descontos no próprio lançamento:** você preenche o **resultado bruto**, a **parte da mesa** e as **taxas e outros descontos**. O botão Usar sugere a parte da mesa pelo percentual de Dados da mesa (10% do lucro depois das taxas), mas o que vale é o valor preenchido em cada lançamento. Sem lançamentos futuros.
- **Resultado** = bruto − taxas. **Líquido para você** = resultado − parte da mesa − custos da mesa (taxa de avaliação, recomeço da conta). Os custos abatem o líquido do mês em que foram pagos.
- **Qual número cada tela usa:** os indicadores de desempenho (curva, dias no positivo, acerto, queda máxima, por ativo, por setup, por dia da semana e por horário) usam o **resultado**, para medir o método sem a parte da mesa. As metas, as barras de semana e de mês, o valor em reais, o imposto e o que falta sacar usam o **líquido**.
- **Em reais e imposto:** o líquido de cada mês vezes o dólar daquele mês (editável em Dados da mesa, só o mês de hoje), e 20% de referência sobre o líquido em reais, só uma estimativa, a validar com o contador.
- **Saque:** o que a mesa pagou e chegou até você, em dólar e com o dólar do dia (no Brasil, em reais, sem dólar). **Falta sacar** = líquido acumulado − saques. Só o saque vira patrimônio e receita da mesa em Finanças; essa ligação entre telas entra quando os dados forem para o banco (hoje cada tela guarda o que cria só na memória do navegador). O Painel já lê o líquido do Trading para o faturamento do mês; o saque do mês aparece lá como "Já sacado da mesa". Em Todos, o saque em reais entra no "já sacado" convertido em dólar.
- **Metas:** US$ 3.000 por mês (líquido) e US$ 189 por dia operado, editáveis em Dados da mesa. A tela mostra quanto falta por dia útil para fechar o mês.
- **Indicadores por operação** só consideram as operações lançadas uma a uma (taxa de acerto, ganho e perda médios, payoff, fator de lucro, expectativa, resultado em R, maior sequência de perdas); os resumos do dia entram nas contas por dia. A tela avisa quantas operações detalhadas há.
- **Diário:** um dia por vez, com navegação entre dias operados, os lançamentos do dia e quatro anotações (plano do dia, revisão, o que fiz bem e o que errei), que se guardam com o botão Salvar anotações.
- **Gráficos:** curva do resultado acumulado, calendário do mês (a cor acompanha o tamanho do resultado e o sinal vem escrito), barras de semana e de mês com meta, e por dia da semana. Todos têm tabela equivalente e funcionam com o teclado.

### Painel (em `lib/painel.ts`)

- **Para que serve:** responder em dez segundos "estou no rumo?", "o que faço agora?" e "tem algo pedindo atenção?". Cada número vem de uma só tela e leva até ela; o que aparece aqui nunca contradiz a tela de origem.
- **Metas da casa** (a mesma para os dois): patrimônio líquido, reserva, resultado do mês e aporte do mês. São legenda e atalho para Patrimônio, Investimentos, Finanças e Investimentos, calculados pelas mesmas funções dessas telas. O resto do Painel é de cada pessoa.
- **Faturamento do mês** = salário bruto + líquido do Trading em reais (o Internacional ao dólar do mês, o Brasil como foi lançado). PLR, 13º e extras ficam de fora e entram em linha separada quando houver. A meta é R$ 30.000 por mês em dezembro de 2027; o destaque mostra quanto do mês já chegou, o líquido em dólar na visão Todos do Trading e o quanto já foi sacado da mesa (só o saque vira patrimônio).
- **Fechar o mês:** o mês fica "em andamento" até ser fechado na revisão mensal. Depois de fechado, o valor fica guardado e corrigir um lançamento antigo do Trading não o altera. Mês passado sem fechamento aparece como "a fechar" e vira um aviso. Hoje o exemplo tem janeiro (R$ 11.435) e fevereiro (R$ 17.210) fechados; fechar e reabrir um mês é feito na tela Revisões (veja a seção abaixo).
- **Gráfico mês a mês:** barras a partir do zero (cheia no mês fechado, listrada no que ainda não fechou), linha tracejada fixa da meta de R$ 30.000 e média móvel de 3 meses só dos meses fechados. Passar o mouse ou usar as setas abre o detalhe do mês; há tabela equivalente.
- **Hoje e Esta semana:** as tarefas de hoje da Agenda, com caixa de marcar, e as horas da semana (feitas de planejadas, por pilar), as prioridades e o próximo check-in (o domingo).
- **Atenção:** contas atrasadas ou que vencem hoje (Finanças), iniciativas em risco ou atrasadas (Objetivos), mês de faturamento por fechar (Revisões), ativo de curto prazo com data de venda em até 60 dias (Investimentos) e aporte abaixo da meta depois do dia 20. Ordem: urgente, atenção, para lembrar. Sem nada, mostra "Nada pedindo atenção agora".
- **Por pessoa:** o bloco de faturamento só aparece para quem tem a meta; no Painel da Camila ele fica como convite até ela definir a sua (a visão por pessoa chega com o login).
- **Nesta fase** o Painel lê os mesmos dados de exemplo das outras telas e não enxerga o que foi lançado nelas durante a sessão, até os dados irem para o banco.

### Revisões (em `lib/reviews.ts`)

- **Para que serve:** parar uma vez por semana e uma vez por mês, olhar os números já prontos e responder três perguntas: o que funcionou, o que travou e o que muda. As revisões trimestral e anual usam o mesmo formato e entram depois.
- **Semanal:** mostra, só para leitura, o **Resumo da semana** (horas feitas de planejadas por pilar, iniciativas no ritmo ou em risco e o líquido do Trading da semana, em dólar e em reais). Depois vêm as três perguntas e até **3 prioridades da próxima semana**. Salvar guarda a revisão no histórico, com aviso e botão Desfazer; dá para editar depois. Salvar exige ao menos uma resposta. A revisão é do domingo (o check-in da Agenda): a semana vai de segunda a domingo, e no domingo ainda é a semana que termina.
- **As prioridades vão para o Painel** quando os dados forem para o banco. Nesta fase o Painel não enxerga o que foi salvo aqui, e a tela avisa isso.
- **Mensal:** lista os meses do ano até hoje, cada um com o faturamento e a situação: **Fechado**, **Falta fechar** (o mês já terminou) ou **Em andamento**. O detalhe mostra faturamento (salário + trading), % da meta de R$ 30.000, comparação com o mês anterior e a foto da casa (patrimônio, reserva, resultado e aporte), mais as três perguntas.
- **Fechar o mês** só é possível depois que ele termina (a partir do dia 1 do mês seguinte). Guarda o faturamento e a foto da casa daquele momento; depois disso, corrigir um lançamento antigo não muda o mês fechado. Antes de fechar, uma lista de pendências avisa o que falta (contas do mês em aberto em Finanças, mês sem nenhum dia operado em Trading); com aviso, o botão vira "Fechar mesmo assim".
- **Reabrir** um mês fechado pede confirmação. O mês volta a mostrar valores ao vivo e pode ser fechado de novo; a revisão escrita fica marcada como "Mês reaberto" enquanto isso. Fechar e reabrir têm Desfazer.
- **Por pessoa:** cada um faz as suas revisões; a mensal mostra também os números da casa. A versão da Camila não tem o bloco de faturamento (a meta é só do Cleyton).
- **Pedir relatório** (assistente) continua desligado até as chaves serem configuradas, no fim do projeto.
- **Nesta fase** o que se salva fica só na memória do navegador. A tela abre direto num mês com o endereço `/revisoes?aba=mensal&mes=2027-02`, que é o que o aviso "Falta fechar" do Painel usa.

### Filtros padrão seguem o perfil e ficam guardados (em `lib/filters.ts` e `components/use-saved-filters.ts`)

- **Padrão por tela:** **Iniciativas** abre em **Minhas e da casa** (as de quem está vendo mais as da casa; o limite de 3 por trimestre conta só as próprias). **Agenda** abre em **Minhas e da casa** (as tarefas de quem está vendo mais as que a outra pessoa compartilha com a casa, com o responsável de cada uma à mostra). Os outros filtros são o próprio nome (só as dele) e o da outra pessoa (as que ela compartilha). As horas da semana, do mês ou do período seguem o filtro; para ver só as suas horas, como no Painel, escolha o seu nome. **Finanças, Investimentos e Patrimônio** abrem em **Todos**, porque o financeiro é da casa.
- **Guardados no navegador:** quando a pessoa muda um filtro, ele fica salvo por pessoa e por tela (`filtros:v1:<Pessoa>:<tela>`) e volta na próxima visita. Salvam: o responsável da Agenda (o valor guardado de "Minhas e da casa" continua sendo `Todos`, para quem já tinha esse filtro salvo), o responsável, pilar, prioridade e situação das Iniciativas, os quatro filtros de Contas em Finanças e os três de Ativos em Investimentos. Não salvam: datas, mês, trimestre, visões, abas e os filtros de Movimentos e Radar. "Limpar filtros" volta ao padrão do perfil e apaga o que estava salvo. Valor guardado que não existe mais é ignorado, campo por campo.
- **Com o banco**, esses filtros passam a ser uma preferência da pessoa na conta, em vez do navegador.

### Perfil e Configurações (em `lib/profile.ts` e `lib/settings.ts`)

- **Acesso ao perfil:** a foto (ou as iniciais) no canto superior direito de todas as telas, onde antes ficava o botão de tema. O menu continua com 9 ícones. Clicar abre a página Perfil (`/perfil`).
- **O que o perfil guarda:** foto, nome, apelido, cor do avatar e frase do ano. O **apelido** (ou, sem ele, o primeiro nome) é o nome que aparece nas telas: saudação do Painel, filtros e janelas de responsável, chips de responsável e autor das revisões. As iniciais usam a inicial do primeiro e do último nome (ou as duas primeiras letras de um nome só). A cor vem das cores de gráfico do design system e serve para o contorno e as iniciais.
- **Onde a foto aparece:** no canto superior, como responsável das tarefas e das iniciativas (chip com avatar e nome) e como autor das revisões. Em Investimentos e Patrimônio o titular segue só em texto.
- **Foto:** JPG, PNG ou WebP de até 5 MB. A tela abre a imagem, recorta um quadrado no centro, reduz para 256 px e guarda um JPEG (fundo transparente vira branco). Isso descarta data, local e outros dados da imagem. SVG, GIF, PDF, arquivo vazio, arquivo grande e arquivo que não abre como imagem são recusados com um aviso, e a foto atual não muda. O que está guardado só é aceito de volta se tiver o formato que a própria tela gera.
- **Nesta fase** o perfil fica só neste navegador (como o tema) e só o de quem está usando. O da outra pessoa aparece com iniciais e cor padrão. Salvar tem aviso e Desfazer; descartar volta ao salvo. Com o banco, vira uma linha por pessoa e a foto passa a valer para os dois.
- **Cor do sistema, por pessoa:** em Configurações, Aparência, junto do tema. Seis opções: Padrão do sistema, Rosa, Verde, Azul, Amarelo e Roxo. Troca só o destaque: links, chips, barras, foco, o menu ativo, gráficos de uma série só e o brilho do título e dos painéis. **Não mudam** as cores de situação (sucesso, atenção, perigo), de categoria dos gráficos e dos pilares, que carregam significado. A cor vale na hora, fica guardada por pessoa (`cor:v1:<Pessoa>`) e é posta no `<html>` (`data-accent`) por um script curto no layout antes da primeira pintura, como o tema faz. A cor do avatar (no Perfil) é separada e só é vista pelas duas pessoas.
- **Configurações:** Aparência (tema e cor do sistema, o único lugar para trocar), Seu perfil (atalho), **Metas e referências** (só Cleyton), **Acesso de Camila** (só Cleyton), Convidar para a casa (só Cleyton), Notificações, Assistente semanal e Seus dados. Para Camila a tela mostra Aparência, Seu perfil, Seu acesso (resumo só de leitura), Notificações, Assistente semanal e Seus dados.
- **Metas e referências:** meta de faturamento mensal, salário bruto, cotação do dólar, imposto de referência, meta de trading por mês e por dia operado, despesa mensal da casa, meta da reserva e meta de aporte mensal, em três grupos (Renda, Trading, Casa). Cada campo diz onde é usado, com link. O que se digita é conferido (aceita `30.000`, `5,50` e `20%`; recusa texto, negativo, casas demais e fora dos limites), e o bloco mostra três contas: quanto o trading precisa render para a meta de faturamento, quantos dias operados a meta do mês pede e quantos meses de despesa a reserva cobre. Salvar fica desligado até o banco (hoje as telas leem os valores de exemplo, que já vêm todos de `lib/settings.ts`).
- **Notificações** (check-in, tarefas do dia, contas, mês por fechar) e o **assistente semanal** aparecem desligados, com o motivo. A chave de API nunca é digitada nem aparece na tela.

### Acesso por tela (em `lib/access.ts`, `components/access-provider.tsx`, `components/access-gate.tsx` e `components/access-card.tsx`)

- **Quem decide:** só Cleyton (`houseKeeper`). Ele tem sempre acesso total. O acesso de Camila se escolhe em **Configurações, Acesso de Camila**.
- **Três níveis por tela:** **Sem acesso**, **Só ver** e **Ver e editar**, para Iniciativas, Agenda, Finanças, Investimentos, Patrimônio e Trading. **Painel, Revisões e Configurações** são sempre dela e não têm escolha: o Painel é o dela com as metas da casa, as Revisões só as dela, e Configurações só o perfil e a aparência dela (metas e referências, convite e este acesso ficam só com Cleyton).
- **Padrão ("Casa aberta, Trading fechado"):** tudo em Ver e editar, menos o Trading, Sem acesso. Liberar o Trading mostra um aviso (é o diário de trabalho: operações, saques e resultados). **Restaurar o padrão** volta a esse estado.
- **Sem acesso:** o ícone some do menu e o endereço abre o painel "Sem acesso a <tela>", com o link para voltar ao Painel. O conteúdo da tela nem é montado.
- **Só ver:** a tela mostra o aviso "Você só pode ver esta tela", esconde os botões de ação principais (`.capsule-action`), não abre nenhuma janela de criar ou editar e bloqueia as ações diretas (marcar pago, marcar tarefa feita, soma da meta, remover, planejar), mostrando o aviso "Quem cuida da casa libera a edição em Configurações". A trava vale também no Painel: o Hoje depende do acesso à Agenda. Ela fica em `Dialog`, no `useScreenAccess().guard` das telas e no `agenda-store`, para que uma ação nova não escape.
- **Ver como Camila:** prévia para Cleyton conferir o que ela vê, com o acesso, o Painel, as Revisões, os filtros padrão e as tarefas e iniciativas **dela**. Quem está vendo vem de um cookie de sessão (`acesso-ver-como`, lido no servidor em `lib/viewer.ts`), então vale entre as abas até fechar o navegador. A prévia nunca mostra o que o próprio Cleyton não pode ver (só o que os dois podem ver aparece), e o que é pessoal dela segue escondido. Uma faixa no topo avisa e tem **Voltar ao meu acesso**.
- **Nesta fase** a escolha fica só neste navegador (`acesso:v1`). Isso serve para desenhar e testar as telas, **não é segurança**: quem entrar com o login dela, no banco, é limitada pelas regras de linha (RLS) do Supabase, que são a proteção de verdade. Com o banco: tabela de acesso por casa e pessoa, e as mesmas regras conferidas no servidor.

## Banco de dados e login (Supabase)

O projeto **acompanhamento** do Supabase (região São Paulo) já tem as tabelas e as regras de acesso (RLS). O app liga ao banco só quando as duas variáveis de ambiente existem; sem elas, abre como antes, com dados de exemplo e sem login.

- **Variáveis** (`.env.local` no computador; na Vercel, as mesmas duas): `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` (a chave pública `sb_publishable_…`). A chave de administrador (service role) nunca entra no app, no repositório nem numa conversa.
- **Login** (`lib/supabase/*`, `middleware.ts`, `app/login`, `app/sem-acesso`): e-mail e senha. O `middleware.ts` renova a sessão em cada pedido e manda quem não entrou para `/login`; quem entrou com e-mail sem convite cai em `/sem-acesso`. Quem cuida da casa (papel `keeper`) é tratado como Cleyton e a outra pessoa (`member`) como Camila, porque o app foi desenhado para este casal (`lib/viewer.ts`). **Sair** fica em Configurações, no fim da página.
- **Quem entra:** só e-mail convidado. A tabela `invites` reserva a vaga de cada e-mail (papel e casa); a conta é criada no painel do Supabase (Authentication → Users) e o gatilho `handle_new_user` monta o perfil e o acesso padrão da Camila (casa aberta, Trading fechado). Quem criar conta sem convite fica sem casa e não lê nada. O cadastro aberto fica desligado.
- **Tabelas:** `houses`, `profiles`, `invites`, `access_levels`, `house_settings`, `month_closings`, `initiatives`, `epics`, `epic_tasks`, `tasks`, `reviews`, `cards`, `titulos`, `financiamentos`, `faturas_pagas`, `bens`, `ativos`, `movimentos`, `watchlist`, `trading_lancs`, `trading_custos`, `trading_saques`, `trading_day_notes`, `trading_settings`, `trading_rates`. Dinheiro em centavos (`bigint`); parcelas pagas, exceções e mudanças de "todo mês" ficam em colunas `jsonb`, como no app.
- **Regras (RLS):** tudo exige login e casa. Iniciativas e Agenda: o dono vê as suas e a outra pessoa só as compartilhadas, e só com acesso à tela. Finanças, Investimentos e Patrimônio: a casa toda, pelo nível da tela (ler Finanças e Investimentos também vale para quem vê o Patrimônio, que soma os dois). Trading: só o dono, e a outra pessoa apenas se quem cuida da casa abrir a tela. Revisões e fechamentos do mês: só do autor. Ninguém muda o próprio papel, as metas da casa ou a matriz de acesso, a não ser quem cuida da casa. As funções de apoio ficam no schema `private`, que a API não expõe.
- **Foto do perfil:** por enquanto é uma imagem JPEG reduzida guardada em `profiles.photo`, com limite de tamanho e de formato conferido pelo banco. A mudança para o Storage continua no lembrete abaixo.
- **Configurações no banco (pronto):** o perfil (nome, apelido, cor, frase e foto) e a cor do sistema de cada pessoa ficam em `profiles`; as metas e referências da casa em `house_settings` (só quem cuida da casa salva; Painel, Revisões e Trading já leem de lá); o acesso da Camila, tela por tela, em `access_levels` (a escolha vale no login dela, e o banco confere a regra a cada pedido). Leitura em `lib/supabase/house.ts`, gravação em `app/actions/house.ts` (cada ação confere os dados de novo no servidor e grava com a sessão de quem está logado), conversões em `lib/supabase/mappers.ts` (com teste de unidade). Na prévia "Ver como Camila" nada dela é gravado.
- **Migração do navegador:** na primeira entrada, se o banco ainda estiver no padrão, o perfil e a cor que a pessoa já tinha guardado naquele navegador (inclusive a foto) vão para o banco, uma vez só (`perfil:migrado:v1:<pessoa>`), e nunca sobrescrevem o que já foi salvo no banco.
- **Pessoas da casa:** em Configurações, quem cuida da casa vê quem já tem conta e quem aguarda. A conta é criada no painel do Supabase (Authentication → Users → Add user, com Auto Confirm) usando o e-mail reservado em `invites`; o convite agora leva também o nome e a cor do avatar (`invites.name`, `invites.color`), e o perfil já nasce certo.
- **O que ainda é de exemplo:** Iniciativas, Agenda, Finanças, Investimentos, Patrimônio, Trading e Revisões continuam lendo `lib/mock*.ts` pelas funções de `lib/data.ts` (o selo "Dados de exemplo" avisa). Ligar cada tela ao banco, uma por vez (primeiro ler, depois gravar), é o próximo passo.
- **Primeira vez no computador:** `iniciar.bat` instala os pacotes novos sozinho. Entre em http://localhost:3000 com o e-mail e a senha criados no Supabase.

## Lembrete: quando o banco subir, varrer o salvamento de arquivos

Hoje só a foto do perfil é um arquivo (e fica no navegador). Quando o Supabase entrar, antes de dar a fase por pronta, fazer uma varredura de tudo o que salva arquivo, **começando pela foto**:

- [ ] **Foto do perfil:** guardar no armazenamento do Supabase (Storage), não no banco; um arquivo por pessoa, com nome gerado pelo sistema (nunca o nome do arquivo enviado), trocando o antigo ao enviar um novo e apagando ao remover; só a própria pessoa escreve e a casa lê (política de acesso no armazenamento); limite de tamanho e de tipo (JPEG, PNG e WebP) conferidos também no servidor, pelo conteúdo e não só pela extensão; sem SVG; sem dados da imagem (EXIF); mostrar as iniciais se o arquivo faltar.
- [ ] **Importadores (CSV):** extrato do cartão, B3 (negociação e movimentação), corretora e Tesouro, e o arquivo da plataforma de trading quando existir: tamanho máximo, tipo, codificação, linhas malformadas, duplicados e o que acontece com um arquivo grande.
- [ ] **Exportação em CSV:** células que começam com `=`, `+`, `-` ou `@` precisam ser neutralizadas para não virarem fórmula na planilha.
- [ ] **Qualquer anexo novo** (comprovantes, por exemplo): as mesmas regras da foto, com política de acesso por pessoa ou pela casa.
- [ ] **Testes:** um teste de ponta a ponta por arquivo aceito e por arquivo recusado, como o da foto em `perfil_test`.

## Próximos passos

1. **Ligar as telas ao banco:** o projeto, as tabelas, as regras de acesso, o login e as Configurações (perfil, metas e acesso) já estão prontos (seção acima). Falta trocar as funções de `lib/data.ts` por consultas ao banco e gravar as alterações de cada tela, uma de cada vez: Iniciativas e Agenda, Finanças, Investimentos, Patrimônio, Trading e Revisões. Guardar também as prioridades da semana. **Ao terminar, fazer a varredura de arquivos do lembrete acima, começando pela foto.**
2. **Publicação (Vercel):** ligar este repositório à Vercel e repetir as duas variáveis de ambiente lá.
3. **Podem esperar o banco (decisão sua):** venda de bem e troca (quitar o financiamento com o dinheiro da venda, ganho ou perda no DRE, entrada do dinheiro em Finanças e a troca como parte do pagamento de outro bem); salário líquido do holerite no exemplo de Finanças; bloco da carteira inteira no Resumo de Investimentos (aportado, proventos e valorização); refinar Radar e Ativos; revisões trimestral e anual; e o importador do Trading, quando houver um arquivo de exemplo.
4. **Trading:** ligar o saque a Finanças e ao Patrimônio.
   **Fechar o mês e revisões:** a tela Revisões já fecha e reabre meses e salva a revisão semanal; falta gravar tudo no banco e ligar as prioridades da semana ao Painel.
   **Acesso por tela:** pronto, da escolha em Configurações até a regra no banco.
5. **Cotação automática e assistente semanal:** provedor de cotações e botão "Pedir relatório" em Revisões, que ligam quando as chaves forem configuradas, no fim do projeto. As chaves (cotação e API da Anthropic) ficam só no servidor.
6. **Notificações no celular:** depois que o app estiver publicado.

Nunca coloque no app a chave de administrador (service role) do Supabase.

## Atalho no Windows

De dois cliques em `iniciar.bat`. Ele usa o Node que estiver instalado (ou a versao portatil em Downloads), instala as dependencias na primeira vez e abre o app em http://localhost:3000.
