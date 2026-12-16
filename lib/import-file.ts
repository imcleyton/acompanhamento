// Varredura dos arquivos que entram pelo sistema (extrato do cartão e arquivo da corretora). O arquivo é conferido ANTES de ser
// lido por inteiro e o que sai daqui é só texto: tamanho, tipo (CSV de verdade, não planilha, PDF, imagem ou compactado),
// codificação e quantidade de linhas. Nada do arquivo é guardado; só o que a pessoa confirmar depois vira lançamento.

export const IMPORT_LIMITS = {
  /** Um extrato ou arquivo de corretora de anos de histórico cabe com folga em 2 MB. */
  bytes: 2 * 1024 * 1024,
  /** O texto colado no campo segue o mesmo teto do arquivo. */
  chars: 2 * 1024 * 1024,
  lines: 20_000,
  /** Quantos lançamentos o banco aceita de uma vez (precisa bater com lib/finance-input.ts e lib/invest-input.ts). */
  statementRows: 200,
  brokerRows: 5000,
} as const;

const MB = (n: number) => `${(n / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;
const SAVE_AS_CSV = "Abra o arquivo e use Salvar como CSV (texto separado por ponto e vírgula).";

/** O começo do arquivo diz o que ele é, qualquer que seja o nome ou a extensão que a pessoa deu. */
const SIGNATURES: { test: (b: Uint8Array) => boolean; message: string }[] = [
  {
    test: (b) => starts(b, [0x50, 0x4b, 0x03, 0x04]) || starts(b, [0x50, 0x4b, 0x05, 0x06]),
    message: `Este arquivo parece ser uma planilha do Excel (.xlsx) ou um arquivo compactado, e não um CSV. ${SAVE_AS_CSV}`,
  },
  {
    test: (b) => starts(b, [0xd0, 0xcf, 0x11, 0xe0]),
    message: `Este arquivo parece ser uma planilha antiga do Excel (.xls), e não um CSV. ${SAVE_AS_CSV}`,
  },
  { test: (b) => starts(b, [0x25, 0x50, 0x44, 0x46]), message: "Este arquivo é um PDF e o sistema não lê PDF. Baixe o extrato em CSV." },
  {
    test: (b) => starts(b, [0xff, 0xd8, 0xff]) || starts(b, [0x89, 0x50, 0x4e, 0x47]) || starts(b, [0x47, 0x49, 0x46, 0x38]),
    message: "Este arquivo é uma imagem, não um CSV. Baixe o extrato em CSV.",
  },
  {
    test: (b) => starts(b, [0x52, 0x61, 0x72, 0x21]) || starts(b, [0x37, 0x7a, 0xbc, 0xaf]) || starts(b, [0x1f, 0x8b]),
    message: "Este arquivo é compactado. Abra-o e envie o CSV de dentro.",
  },
];

function starts(b: Uint8Array, sig: number[]) {
  return b.length >= sig.length && sig.every((v, i) => b[i] === v);
}

const tooBig = (size: number): ImportText => ({
  ok: false,
  error: `O arquivo tem ${MB(size)} e o limite é ${MB(IMPORT_LIMITS.bytes)}. Envie só o período que você precisa.`,
});

export type ImportText = { ok: true; text: string } | { ok: false; error: string };

/** O texto de um arquivo já em memória (bytes): confere o tipo, decodifica (UTF-8, UTF-16 do Excel ou a codificação antiga) e conta linhas. */
export function decodeImport(buf: ArrayBuffer | Uint8Array): ImportText {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (bytes.length === 0) return { ok: false, error: "O arquivo está vazio." };
  if (bytes.length > IMPORT_LIMITS.bytes) {
    return {
      ok: false,
      error: `O arquivo tem ${MB(bytes.length)} e o limite é ${MB(IMPORT_LIMITS.bytes)}. Envie só o período que você precisa.`,
    };
  }
  for (const s of SIGNATURES) if (s.test(bytes)) return { ok: false, error: s.message };

  let text: string;
  if (starts(bytes, [0xff, 0xfe]) || starts(bytes, [0xfe, 0xff])) {
    // "Texto Unicode" do Excel: UTF-16 com marca no começo.
    text = new TextDecoder(bytes[0] === 0xff ? "utf-16le" : "utf-16be").decode(bytes);
  } else {
    // Um zero no meio do arquivo só existe em arquivo que não é texto.
    if (bytes.includes(0)) return { ok: false, error: `Este arquivo não é um texto CSV. ${SAVE_AS_CSV}` };
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      text = new TextDecoder("windows-1252").decode(bytes);
    }
  }
  return checkImportText(text);
}

/** Confere o texto (de arquivo ou colado): tamanho, quantidade de linhas e se parece mesmo com uma tabela de texto. */
export function checkImportText(text: string): ImportText {
  if (text.length > IMPORT_LIMITS.chars) {
    return { ok: false, error: `O texto é grande demais (limite de ${MB(IMPORT_LIMITS.chars)}). Envie só o período que você precisa.` };
  }
  // Letras de controle (fora tab, quebra de linha) não aparecem em CSV; um arquivo cheio delas é binário que passou na conferência de cima.
  let control = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if ((c < 32 && c !== 9 && c !== 10 && c !== 13) || c === 127) control++;
  }
  if (control > 0 && control / text.length > 0.002) return { ok: false, error: `Este arquivo não é um texto CSV. ${SAVE_AS_CSV}` };
  let lines = 1;
  for (let i = text.indexOf("\n"); i !== -1; i = text.indexOf("\n", i + 1)) {
    if (++lines > IMPORT_LIMITS.lines) {
      return {
        ok: false,
        error: `O arquivo tem linhas demais (mais de ${IMPORT_LIMITS.lines.toLocaleString("pt-BR")}). Envie só o período que você precisa.`,
      };
    }
  }
  if (!text.trim()) return { ok: false, error: "O arquivo está vazio." };
  return { ok: true, text };
}

/** Lê o arquivo escolhido. O tamanho é conferido antes de abrir o conteúdo, para um arquivo enorme nem entrar na memória da página. */
export async function readImportFile(file: File): Promise<ImportText> {
  if (file.size > IMPORT_LIMITS.bytes) return tooBig(file.size);
  try {
    return decodeImport(await file.arrayBuffer());
  } catch {
    return { ok: false, error: "Não consegui abrir esse arquivo. Tente de novo." };
  }
}
