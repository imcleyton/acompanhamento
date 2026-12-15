import { redirect } from "next/navigation";

// A tela Casa virou Finanças: contas, cartões e resultado da casa. A reserva e os aportes estão no Resumo.
export default function Casa() {
  redirect("/financas");
}
