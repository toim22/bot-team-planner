# bot-team-planner

*[Read in English](README.md)*

Uma skill para o [Claude Code](https://claude.com/claude-code) que entrevista você sobre um projeto e depois projeta,
documenta e configura a **menor** equipe de agentes autônomos do [OpenBot](https://openbot.run) capaz de entregá-lo.

Você define o que quer. A skill pergunta, registra as decisões, configura os bots e confere o resultado.

## Por quê

Equipes de agentes de IA costumam falhar do mesmo jeito: bots demais, coordenação mais cara que o trabalho, um watchdog
queimando tokens o dia inteiro e um escopo que não para de crescer. As regras desta skill vêm de projetos reais, alguns com
custos medidos. O arquivo [evidence.md](skills/bot-team-planner/references/evidence.md) mostra a origem de cada regra, a
força dela e o que ninguém provou ainda.

## O que ela faz

| Etapa | Resultado |
|---|---|
| Pergunta inicial (opcional) | Você escreve, do seu jeito, tudo que já decidiu ou tem em mente. O texto vira itens numerados, e a entrevista só pergunta o que falta |
| Entrevista | Rodadas curtas sobre objetivo, escopo, modelos, orçamento, risco e acesso, cada uma confirmada com você |
| Menor solução | Um script, uma skill, uma rotina, um workflow, um bot ou uma equipe, nessa ordem de preferência, com os papéis recusados e o motivo |
| Cofre de conhecimento (opcional) | Um cofre do Obsidian que separa decisões aprovadas, trabalho atual e material de referência, com uma pasta por projeto |
| Configuração | Cria os bots, escreve as instruções e define modelos, reservas e rotinas pausadas |
| Prova | Lê a configuração de volta e compara com o plano aprovado |
| Operação | Um guia de uma página: pedir trabalho, aceitar, mudar o escopo, HOLD e RESUME |
| Auditoria | Para uma equipe que já existe: para onde vai o dinheiro e o que cortar |

Serve para software, sites, vídeo, conteúdo, pesquisa, dados, manutenção de repositórios e outros projetos. Conversa em
português do Brasil, inglês, espanhol, alemão, italiano ou francês. Os arquivos da skill são em inglês.

## Instalação

### Como plugin do Claude Code

```
/plugin marketplace add toim22/bot-team-planner
/plugin install bot-team-planner@bot-team-planner
```

### Como skill pessoal

Copie a pasta `skills/bot-team-planner` para `~/.claude/skills/` (no Windows, `%USERPROFILE%\.claude\skills\`).

## Requisitos

- OpenBot, de preferência 0.96.9 ou mais novo.
- Node 18 ou mais novo, para os scripts fazerem a configuração. Eles não têm dependências. Sem o Node, a skill escreve os
  mesmos arquivos à mão.
- O Obsidian é opcional. Para o backup do cofre, Git e GitHub CLI.

## Uso

Diga ao Claude Code algo como:

- *"Quero um app para minha loja feito por agentes autônomos no OpenBot. De quais bots eu preciso?"*
- *"Meus agentes do OpenBot gastam tokens demais. Audite a equipe."*

ou chame a skill pelo nome.

## O que ela muda no seu computador

- Nada antes de você aprovar o plano. O `openbot-setup.mjs send` sem `--yes` só diz o que faria.
- Para configurar o OpenBot de fora, você liga o **Local scripts** em um bot pequeno, o configurador. Essa opção também
  permite que scripts respondam às aprovações desse bot. A skill é instruída a nunca fazer isso e a nunca ampliar acessos
  sozinha.
- Os bots recebem o acesso que você escolher. O padrão sugerido é acesso total, então leia essa pergunta com atenção.
- O backup do cofre vai para um repositório **privado** seu, e só se você disser sim.

## Situação

- **Testada em simulação, ainda não em uma configuração real completa.** Os scripts rodam com o `openbot-cli` verdadeiro e um
  OpenBot simulado. Trate seu primeiro projeto como piloto.
- Três casos de avaliação, uma execução cada, com e sem a skill: 97% das verificações passaram com ela e 63% sem ela. É uma
  amostra pequena.
- O OpenBot muda com frequência. Se algo não bater com a sua versão, abra uma issue.

## Testes

Rode `sh tests/run-all.sh`. Os testes de configuração precisam do OpenBot instalado, porque usam a linha de comando
verdadeira dele. Eles nunca chegam aos seus bots reais.

## Créditos

- [Como uso o OpenBot na prática](https://vinniciusgomes.dev/articles/como-uso-o-openbot-na-pratica), de Vinnicius Gomes,
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Ideias de estrutura, retomada e aprovações foram adaptadas.
- [openbot-equipes-agentes](https://github.com/Sousxs/openbot-equipes-agentes), de Sousxs: relato de custos e falhas.
- A lista completa está em [evidence.md](skills/bot-team-planner/references/evidence.md#sources-and-licences).

Este é um projeto independente, sem vínculo com OpenBot, Obsidian ou Anthropic. O OpenBot tem licença própria: a versão
gratuita cobre uso não comercial.

## Licença

[MIT](LICENSE). Partes vindas de outros projetos abertos: [avisos](skills/bot-team-planner/THIRD-PARTY-NOTICES.md).
