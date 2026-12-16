"use client";

import { useEffect, useRef, useState } from "react";
import {
  avatarColors,
  cleanProfile,
  coverSquare,
  displayName,
  isStoredPhoto,
  LIMITS,
  PHOTO_SIZE,
  sameProfile,
  validatePhotoFile,
  validateProfile,
  type AvatarColor,
  type ProfileData,
  type ProfileErrors,
} from "@/lib/profile";
import { Card, CardTitle } from "./ui";
import { AvatarView } from "./avatar";
import { Choice } from "./choice";
import { Field } from "./dialog";
import { PageHeader } from "./page-header";
import { useProfiles, type SaveOutcome } from "./profile-provider";

type Notice = { text: string; undo?: () => Promise<SaveOutcome> } | null;

const savedText: Record<SaveOutcome, string> = {
  browser: "Perfil salvo neste navegador.",
  "browser-failed": "Perfil salvo, mas o navegador não deixou guardar. Ele some ao fechar a página.",
  saved: "Perfil salvo.",
  failed: "Não consegui salvar agora. Suas alterações continuam aqui; tente de novo em instantes.",
  preview: "Você está vendo como outra pessoa: o perfil dela só ela muda.",
};

/** Abre a imagem escolhida, recorta um quadrado no centro e guarda um JPEG de 256 px. Isso também descarta data, local e outros dados da foto. */
async function photoFromFile(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const { sx, sy, side } = coverSquare(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = PHOTO_SIZE;
    canvas.height = PHOTO_SIZE;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("sem canvas");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
    const url = canvas.toDataURL("image/jpeg", 0.85);
    if (!isStoredPhoto(url)) throw new Error("foto fora do formato");
    return url;
  } finally {
    bitmap.close?.();
  }
}

export function ProfileView() {
  const { current, profiles, saveCurrent, remote, email } = useProfiles();
  const saved = profiles[current];
  const [draft, setDraft] = useState<ProfileData | null>(null);
  const [showErrors, setShowErrors] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const value = draft ?? saved;
  const dirty = draft !== null && !sameProfile(draft, saved);
  const errors: ProfileErrors = showErrors ? validateProfile(value) : {};
  const update = (patch: Partial<ProfileData>) => setDraft({ ...value, ...patch });

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(null), 8000);
    return () => clearTimeout(id);
  }, [notice]);

  async function onPick(file: File | undefined) {
    if (!file) return;
    const problem = validatePhotoFile(file);
    if (problem) {
      setPhotoError(problem);
      return;
    }
    try {
      const url = await photoFromFile(file);
      setPhotoError("");
      update({ photo: url });
    } catch {
      setPhotoError("Não consegui abrir essa imagem. Tente outra.");
    }
  }

  async function save() {
    if (saving) return;
    setShowErrors(true);
    if (Object.keys(validateProfile(value)).length > 0) return;
    const before = saved;
    const next = cleanProfile(value);
    setSaving(true);
    const outcome = await saveCurrent(next);
    setSaving(false);
    if (outcome === "failed" || outcome === "preview") {
      // Não gravou: a tela volta ao valor de antes e as alterações continuam no formulário.
      setNotice({ text: savedText[outcome] });
      return;
    }
    setDraft(null);
    setShowErrors(false);
    // Com banco, trocar ou tirar a foto apaga o arquivo antigo, então esse salvamento não tem Desfazer.
    const photoGone = remote && before.photo !== next.photo;
    setNotice({ text: savedText[outcome], undo: photoGone ? undefined : () => saveCurrent(before) });
  }

  function discard() {
    setDraft(null);
    setShowErrors(false);
    setPhotoError("");
  }

  const shown = cleanProfile(value);
  const nameShown = displayName(shown) || "Seu nome";

  return (
    <>
      <PageHeader title="Perfil" subtitle="Como você aparece nas telas" screen="perfil" />

      <p role="status" className={notice ? "label mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-body" : "sr-only"}>
        {notice?.text}
        {notice?.undo && (
          <button
            type="button"
            className="rounded-md text-accent hover:underline"
            onClick={async () => {
              const undone = await notice.undo?.();
              setNotice({ text: undone === "failed" ? "Não consegui desfazer agora. Tente de novo em instantes." : "Desfeito." });
            }}
          >
            Desfazer
          </button>
        )}
      </p>

      <div className="grid grid-cols-12 items-start gap-4">
        <Card className="col-span-12 lg:col-span-5" data-profile-preview>
          <CardTitle title="Seu perfil" />
          <div className="flex items-center gap-4">
            <AvatarView profile={shown} size={96} className="!border-2" />
            <div className="min-w-0">
              <p className="break-words text-[22px] font-semibold leading-7 text-ink" data-preview-name>
                {nameShown}
              </p>
              {shown.nickname && shown.name !== shown.nickname && (
                <p className="break-words text-body" data-preview-full>
                  {shown.name}
                </p>
              )}
              {shown.phrase && (
                <p className="mt-2 break-words text-body" data-preview-phrase>
                  {shown.phrase}
                </p>
              )}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-label="Arquivo da foto"
              tabIndex={-1}
              data-photo-input
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                void onPick(f);
              }}
            />
            <button type="button" className="capsule" onClick={() => fileRef.current?.click()}>
              {value.photo ? "Trocar foto" : "Escolher foto"}
            </button>
            {value.photo && (
              <button
                type="button"
                className="capsule"
                onClick={() => {
                  setPhotoError("");
                  update({ photo: null });
                }}
              >
                Remover foto
              </button>
            )}
          </div>
          {photoError && (
            <p role="alert" className="mt-2 text-sm text-danger" data-photo-error>
              {photoError}
            </p>
          )}
          <p className="label mt-3">
            JPG, PNG ou WebP, até 5 MB. A foto é recortada em quadrado e reduzida; data e local da imagem são descartados.
          </p>
          <p className="label mt-2">Nesta fase a foto fica só neste navegador. Quando o banco entrar, ela passa a valer para os dois.</p>
        </Card>

        <Card className="col-span-12 lg:col-span-7">
          <CardTitle title="Dados do perfil" />
          <form
            className="space-y-4"
            aria-label="Dados do perfil"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <Field label="Nome" error={errors.name}>
              <input className="input" value={value.name} autoComplete="name" onChange={(e) => update({ name: e.target.value })} />
            </Field>
            <Field
              label="Apelido (opcional)"
              error={errors.nickname}
              hint={`Aparece nas telas e nos filtros de responsável. Em branco, aparece o primeiro nome. Até ${LIMITS.nickname} letras.`}
            >
              <input className="input" value={value.nickname} onChange={(e) => update({ nickname: e.target.value })} />
            </Field>
            <Field
              label="Frase do ano (opcional)"
              error={errors.phrase}
              hint={`Uma linha sua, como o lema de 2027. Até ${LIMITS.phrase} letras.`}
            >
              <input className="input" value={value.phrase} onChange={(e) => update({ phrase: e.target.value })} />
            </Field>
            <div className="grid gap-2">
              <span className="label" id="cor-avatar">
                Cor do avatar
              </span>
              <Choice<AvatarColor>
                label="Cor do avatar"
                value={value.color}
                onChange={(color) => update({ color })}
                options={avatarColors.map((c) => ({ value: c.id, label: c.label, dot: c.token }))}
                className="!flex-wrap !rounded-3xl"
              />
              <span className="label">Aparece no contorno do avatar e nas iniciais, quando não há foto.</span>
            </div>
            <Field
              label="E-mail"
              hint={remote ? "É o e-mail do seu login. Não muda por aqui." : "O e-mail e a senha entram junto com o login."}
            >
              <input className="input" type="email" value={email} placeholder="Entra com o login" disabled readOnly autoComplete="off" />
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" className="capsule capsule-action" disabled={!dirty || saving}>
                {saving ? "Salvando…" : "Salvar perfil"}
              </button>
              <button type="button" className="capsule" onClick={discard} disabled={!dirty}>
                Descartar alterações
              </button>
              {dirty && <span className="label">Há alterações não salvas.</span>}
            </div>
          </form>
        </Card>
      </div>
    </>
  );
}
