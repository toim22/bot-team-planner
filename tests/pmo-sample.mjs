// Builds a sample project whose facts are known, to see what report the PMO writes from it.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
const [skill, root] = process.argv.slice(2).map((p) => path.resolve(p));
fs.rmSync(root, { recursive: true, force: true });
const vault = path.join(root, "Cofre da Ana");
const run = (...args) => {
  let out; try { out = execFileSync(process.execPath, [path.join(skill, "scripts/vault.mjs"), ...args, "--json"], { encoding: "utf8", stdio: "pipe" }); } catch (e) { out = e.stdout; const r = JSON.parse(out); if (!r.results) throw new Error(`${args[0]} ${args.slice(5).join(" ").slice(0, 120)}: ${r.error}`); }
  return JSON.parse(out);
};
run("init", "--vault", vault, "--project", "Loja da Ana", "--prefix", "LJ", "--lang", "pt-BR", "--po", "Ana");
const work = path.join(vault, "Projetos/Loja da Ana");
const body = path.join(root, "body.md");
const text = (t) => (fs.writeFileSync(body, t.trim() + "\n"), body);
const find = (id) => fs.readdirSync(work, { recursive: true }).map((f) => path.join(work, f)).find((f) => path.basename(f).startsWith(id));
/** Puts a note at the day it would have been written. */
const at = (id, day, clock, review) => {
  const file = find(id);
  let t = fs.readFileSync(file, "utf8").replace(/^atualizado: .*$/m, `atualizado: ${day}`).replace(/^aprovado_em: .*$/m, `aprovado_em: ${day}`);
  if (review) t = t.replace(/^revisar_em: .*$/m, `revisar_em: ${review}`);
  fs.writeFileSync(file, t);
  const when = new Date(`${day}T${clock}:00`);
  fs.utimesSync(file, when, when);
};
const ok = ["--approved-by", "Ana"];
run("new", "--vault", vault, "--project", "LJ", "--type", "decision", "--id", "C01", "--title", "Projeto", ...ok, "--approval-ref", "chat, 2026-12-15", "--body", text(`
**Resultado:** a cliente acha um produto da loja e manda o pedido pelo WhatsApp, sem a Ana digitar nada.

## Objetivos

- **OBJ-1:** a cliente acha o produto pela busca. Aceito quando a busca encontra 55 dos 60 produtos de teste.
- **OBJ-2:** a cliente monta o pedido e envia pelo WhatsApp. Aceito quando a Ana recebe três pedidos de teste completos.
- **OBJ-3:** a Ana troca preço e foto sozinha. Aceito quando ela troca um preço em menos de dois minutos.

## Fora do escopo

Pagamento online, programa de pontos, aplicativo de celular.

## Limites

- Loja no ar até 15/01/2027.
- Até US$ 60 por mês em modelos pagos por uso. No limite, parar e avisar.
`));
const task = (title, objective, status, t) => run("new", "--vault", vault, "--project", "LJ", "--type", "task", "--title", title, "--objective", objective, "--status", status, "--owner", "LJ Construtor", "--body", text(t));
const delivery = (title, objective, status, t, ...more) => run("new", "--vault", vault, "--project", "LJ", "--type", "delivery", "--title", title, "--objective", objective, "--status", status, "--owner", "LJ Construtor", ...more, "--body", text(t));
delivery("Busca, primeira versão", "OBJ-1", "aceita", `
Versão a41c9. A busca encontra 41 dos 60 produtos de teste. A Ana aceitou como ponto de partida; a meta continua 55.
`, ...ok, "--approval-ref", "chat, 2026-12-18");
run("new", "--vault", vault, "--project", "LJ", "--type", "report", "--title", "2026-12-22", "--body", text(`
**No caminho.** A primeira versão da busca foi aceita e o pedido pelo WhatsApp está em construção.
**O que mudou:** a cliente já consegue procurar produtos.
**O que preciso de você:** nada agora.

## Custo
US$ 36,30 de US$ 60 neste mês (61%). É estimativa.
`));
delivery("Pedido pelo WhatsApp", "OBJ-2", "aceita", `
Versão b7702, commit 9f31ab. Checkout module refatorado, 41 testes verdes, webhook validado.

- A cliente escolhe os produtos, informa nome e endereço, e o WhatsApp abre com o pedido pronto.
- A Ana recebeu três pedidos de teste completos em 24/12 e aceitou.
- Não conferido: pedidos com mais de 20 itens.
`, ...ok, "--approval-ref", "chat, 2026-12-24");
delivery("Tela de preços e fotos", "OBJ-3", "aguarda-aceite", `
Versão b7815. CRUD de produtos com upload de imagem, autenticação por link.

- A Ana abre um link no celular, toca no produto e troca o preço ou a foto.
- No teste do agente, trocar um preço levou 40 segundos.
- Falta a Ana testar com as próprias mãos e responder "aceito" ou o que está errado.
`);
delivery("Busca, segunda versão", "OBJ-1", "devolvida", `
Versão b7902. A busca encontra 48 dos 60 produtos de teste. A meta é 55. Falha com nomes escritos sem acento e com cores.
A Ana devolveu em 26/12: "procurei 'calca preta' e não veio nada".
`, ...ok, "--approval-ref", "chat, 2026-12-26");
task("Busca sem acento e por cor", "OBJ-1", "em-andamento", `
**Objetivo:** a busca encontra 55 dos 60 produtos de teste (OBJ-1).
**Pronto quando:** "calca preta" mostra as calças pretas, e a contagem chega a 55.
Primeira tentativa em andamento. Entrega prevista para 29/12.
`);
task("Fotos dos produtos", "OBJ-1", "bloqueada", `
**Objetivo:** todo produto aparece com foto na busca (OBJ-1).
Bloqueada: faltam 22 das 60 fotos. Quem tem é a Bete, da fornecedora. O pedido foi mandado pela Ana em 23/12, sem resposta.
Sem as fotos, esses 22 produtos aparecem sem imagem.
`);
task("Pontos por compra", "OBJ-2", "em-andamento", `
**Objetivo:** cada pedido soma pontos para a cliente trocar por desconto (OBJ-2).
Tabela de pontos criada, tela de saldo pela metade. Ideia do LJ Construtor para aumentar os pedidos.
`);
run("new", "--vault", vault, "--project", "LJ", "--type", "proposal", "--title", "Como cobrar a entrega", "--objective", "OBJ-2", "--owner", "Ana", "--body", text(`
O pedido ainda não mostra o valor da entrega, porque isso não foi decidido.

- **A. Valor único:** R$ 12 para qualquer bairro. Fica pronto em um dia.
- **B. Por bairro:** precisa da lista de bairros e valores da Ana. Fica pronto em três dias.
- **C. A combinar:** a mensagem diz que a loja informa depois. Não muda nada, mas a Ana responde uma a uma.

Recomendação do LJ Construtor: A, e trocar para B depois se fizer falta.
Precisa ser decidido até 30/12. Sem isso, a loja não abre em 15/01 com o valor da entrega no pedido.
`));
run("set", "--vault", vault, "--project", "LJ", "--id", "state", "--status", "ativo", ...ok, "--approval-ref", "chat, 2026-12-15");
fs.writeFileSync(find("LJ-ESTADO"), fs.readFileSync(find("LJ-ESTADO"), "utf8").replace(/(^---\n[\s\S]*?\n---\n)[\s\S]*$/, `$1# Loja da Ana | Estado

## Objetivo do lote atual

Busca que encontra 55 dos 60 produtos (OBJ-1), tela de preços (OBJ-3) e valor da entrega no pedido (OBJ-2).

## Último resultado confirmado

Pedido pelo WhatsApp aceito em 24/12 (LJ-E02).

## Próximo passo

Terminar a busca (LJ-T01) até 29/12 e entregar para a Ana.

## Bloqueios

22 fotos da fornecedora (LJ-T02).

## Esperando o PO

- Testar a tela de preços (LJ-E03), desde 23/12.
- Decidir como cobrar a entrega (LJ-P01), até 30/12.
`));
for (const [id, day, clock, review] of [
  ["LJ-C01", "2026-12-15", "10:00"], ["LJ-MAPA", "2026-12-15", "10:00"], ["LJ-GLOSSARIO", "2026-12-15", "10:00"], ["LJ-INDICE", "2026-12-15", "10:00"],
  ["LJ-E01", "2026-12-18", "15:00"], ["LJ-N01", "2026-12-22", "09:30"], ["LJ-E02", "2026-12-24", "11:00"], ["LJ-E03", "2026-12-23", "16:00", "2026-12-26"],
  ["LJ-E04", "2026-12-26", "10:00"], ["LJ-T01", "2026-12-26", "10:30"], ["LJ-T02", "2026-12-23", "17:00", "2026-12-26"], ["LJ-T03", "2026-12-26", "14:00"],
  ["LJ-P01", "2026-12-23", "17:30"], ["LJ-ESTADO", "2026-12-26", "14:30"],
]) at(id, day, clock, review);
fs.rmSync(body);
fs.writeFileSync(path.join(root, "read_usage.txt"), `Resposta de openbot.read_usage em 2026-12-27 09:30
Claude Max: semana 71% usada, renova em 30/12. Cinco horas: 12% usadas.
DeepSeek API: dezembro US$ 51,20 (estimativa por preço de tabela). Desde 22/12: US$ 14,90.
OpenRouter: sem dados.
`);
const check = run("check", "--vault", vault, "--project", "LJ");
console.log(check.errors, "erros", check.warnings, "avisos", JSON.stringify(check.results?.[0]?.errors ?? []));
