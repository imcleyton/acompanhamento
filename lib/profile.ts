// Regras do perfil de cada pessoa: nome, apelido, cor do avatar, frase do ano e foto.
// Funções puras, sem tela: o que mostra e salva o perfil fica em components/profile-*.tsx.
// Nesta fase o perfil fica guardado só no navegador (como o tema). Com o banco, vira uma linha por pessoa e a foto
// vai para o armazenamento de arquivos do Supabase (veja o lembrete no README sobre a varredura dos arquivos).

import type { Person } from "./mock";

/** A paleta da casa: a mesma para a cor do avatar e para a cor do sistema ("padrao" só existe na cor do sistema). */
export type AccentId = "padrao" | "rosa" | "verde" | "azul" | "amarelo" | "roxo";
export type AvatarColor = Exclude<AccentId, "padrao">;

/**
 * Os valores de cada cor, nos dois temas, ficam em app/globals.css como --c-<id>. Todas passam em contraste como texto
 * sobre o fundo, o cartão e o fundo suave de destaque (4,5 ou mais no claro, 7 ou mais no escuro). A "padrao" é a cor que o
 * sistema sempre teve, mantida como estava.
 * Não há vermelho de propósito: ele se confunde com "atrasado" e "perigo" e faz um número bom parecer ruim.
 */
export const palette: { id: AccentId; label: string; token: string }[] = [
  { id: "padrao", label: "Padrão do sistema", token: "var(--c-padrao)" },
  { id: "rosa", label: "Rosa", token: "var(--c-rosa)" },
  { id: "verde", label: "Verde", token: "var(--c-verde)" },
  { id: "azul", label: "Azul", token: "var(--c-azul)" },
  { id: "amarelo", label: "Amarelo", token: "var(--c-amarelo)" },
  { id: "roxo", label: "Roxo", token: "var(--c-roxo)" },
];

export const avatarColors = palette.filter((c): c is { id: AvatarColor; label: string; token: string } => c.id !== "padrao");

/** Nomes que a cor do avatar já teve (antes da paleta única). O que estava guardado com eles passa para o par mais próximo. */
const legacyColors: Record<string, AvatarColor> = { violeta: "roxo", ambar: "amarelo" };

export type ProfileData = {
  name: string;
  /** Opcional. Quando existe, é o nome que aparece nas telas e nos filtros de responsável. */
  nickname: string;
  color: AvatarColor;
  /** Uma linha, como o lema do ano. */
  phrase: string;
  /** Imagem JPEG já reduzida, em data URL, ou nada. */
  photo: string | null;
};

export const LIMITS = { name: 40, nickname: 20, phrase: 80 } as const;

export const defaultProfiles: Record<Person, ProfileData> = {
  Cleyton: { name: "Cleyton", nickname: "", color: "azul", phrase: "", photo: null },
  Camila: { name: "Camila", nickname: "", color: "rosa", phrase: "", photo: null },
};

const squeeze = (s: string) => s.replace(/\s+/g, " ").trim();

export const firstName = (name: string) => squeeze(name).split(" ")[0] ?? "";

/** O nome que aparece nas telas: o apelido, e na falta dele o primeiro nome. */
export const displayName = (p: Pick<ProfileData, "name" | "nickname">) => squeeze(p.nickname) || firstName(p.name);

/** Duas letras: a inicial do primeiro e do último nome, ou as duas primeiras letras de um nome só. */
export function initialsOf(name: string): string {
  const words = squeeze(name).split(" ").filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return Array.from(words[0]).slice(0, 2).join("").toLocaleUpperCase("pt-BR");
  const first = Array.from(words[0])[0];
  const last = Array.from(words[words.length - 1])[0];
  return (first + last).toLocaleUpperCase("pt-BR");
}

export const colorToken = (c: AccentId) => palette.find((x) => x.id === c)?.token ?? palette[0].token;

export type ProfileErrors = Partial<Record<"name" | "nickname" | "phrase", string>>;

export function validateProfile(p: Pick<ProfileData, "name" | "nickname" | "phrase">): ProfileErrors {
  const errors: ProfileErrors = {};
  const name = squeeze(p.name);
  if (!name) errors.name = "Escreva seu nome.";
  else if (Array.from(name).length > LIMITS.name) errors.name = `O nome pode ter até ${LIMITS.name} letras.`;
  if (Array.from(squeeze(p.nickname)).length > LIMITS.nickname) errors.nickname = `O apelido pode ter até ${LIMITS.nickname} letras.`;
  if (Array.from(squeeze(p.phrase)).length > LIMITS.phrase) errors.phrase = `A frase pode ter até ${LIMITS.phrase} letras.`;
  return errors;
}

/** Tira espaços sobrando; a foto e a cor ficam como estão. */
export const cleanProfile = (p: ProfileData): ProfileData => ({
  ...p,
  name: squeeze(p.name),
  nickname: squeeze(p.nickname),
  phrase: squeeze(p.phrase),
});

export const sameProfile = (a: ProfileData, b: ProfileData) =>
  a.name === b.name && a.nickname === b.nickname && a.color === b.color && a.phrase === b.phrase && a.photo === b.photo;

// ---------- Foto ----------

export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** Tamanho máximo do arquivo escolhido (a imagem guardada é bem menor, veja PHOTO_SIZE). */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
/** A foto guardada é um quadrado de 256 px de lado, em JPEG. */
export const PHOTO_SIZE = 256;
/** Limite do que se aceita guardar e ler de volta: um JPEG de 256 px tem poucas dezenas de KB. */
export const PHOTO_STORED_MAX_CHARS = 150_000;

/** Confere o arquivo escolhido antes de abrir a imagem. Devolve o aviso para a tela, ou null se está bom. */
export function validatePhotoFile(file: { type: string; size: number }): string | null {
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) return "Use uma imagem JPG, PNG ou WebP.";
  if (file.size <= 0) return "O arquivo está vazio.";
  if (file.size > PHOTO_MAX_BYTES) return "A imagem tem mais de 5 MB. Escolha uma menor.";
  return null;
}

/** O recorte quadrado, centralizado, que se tira de uma imagem de w por h para a foto. */
export function coverSquare(w: number, h: number): { sx: number; sy: number; side: number } {
  const side = Math.min(w, h);
  return { sx: Math.floor((w - side) / 2), sy: Math.floor((h - side) / 2), side };
}

/** Só se aceita de volta uma foto no formato que a própria tela gera. */
export const isStoredPhoto = (s: unknown): s is string =>
  typeof s === "string" && s.length <= PHOTO_STORED_MAX_CHARS && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(s);

/**
 * Com o banco ligado a foto fica no Storage e a tela a pede por um endereço do próprio sistema: /foto/<pessoa>?v=<versão>.
 * A versão é o nome do arquivo (muda a cada foto nova, então o navegador pode guardar a imagem para sempre) ou "legacy",
 * para a foto que ainda estava no banco, no formato antigo.
 */
export const photoUrl = (personId: string, version: string) => `/foto/${personId}?v=${version}`;
export const PHOTO_URL =
  /^\/foto\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\?v=(legacy|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
export const isPhotoUrl = (s: unknown): s is string => typeof s === "string" && PHOTO_URL.test(s);
/** A foto de um perfil: o que a tela gera (imagem dentro do texto) ou o endereço de uma foto que já está no banco. */
export const isPhotoRef = (s: unknown): s is string => isStoredPhoto(s) || isPhotoUrl(s);

// ---------- Guardar no navegador ----------

export const profileKey = (person: Person) => `perfil:v1:${person}`;

export const serializeProfile = (p: ProfileData) => JSON.stringify(p);

/** Lê o que estava guardado. Qualquer campo estragado volta ao valor padrão, nunca quebra a tela. */
export function parseStoredProfile(raw: string | null, fallback: ProfileData): ProfileData {
  if (!raw) return fallback;
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return fallback;
  }
  if (!v || typeof v !== "object") return fallback;
  const o = v as Record<string, unknown>;
  const text = (x: unknown, max: number, fb: string) => (typeof x === "string" && Array.from(squeeze(x)).length <= max ? squeeze(x) : fb);
  const name = text(o.name, LIMITS.name, fallback.name) || fallback.name;
  const stored = typeof o.color === "string" ? (legacyColors[o.color] ?? o.color) : "";
  const color = avatarColors.some((c) => c.id === stored) ? (stored as AvatarColor) : fallback.color;
  return {
    name,
    nickname: text(o.nickname, LIMITS.nickname, fallback.nickname),
    color,
    phrase: text(o.phrase, LIMITS.phrase, fallback.phrase),
    photo: isPhotoRef(o.photo) ? o.photo : null,
  };
}

// ---------- Cor do sistema (por pessoa) ----------

export const accentKey = (person: Person) => `cor:v1:${person}`;

/** As cores que trocam o destaque do sistema. A "padrao" não troca nada: é o visual que o sistema sempre teve. */
export const accentIds = palette.filter((c) => c.id !== "padrao").map((c) => c.id);

/** Lê a cor guardada. Qualquer coisa fora da paleta volta ao padrão, nunca quebra a tela. */
export function parseAccent(raw: string | null): AccentId {
  return palette.some((c) => c.id === raw) ? (raw as AccentId) : "padrao";
}
