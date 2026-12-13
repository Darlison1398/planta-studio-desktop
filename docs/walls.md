# Paredes

Decisões aprovadas em 2026-12-13 (proposta da tarefa 4.1).

## Modelo: grafo de nós e paredes

- `ProjectDocument.wallNodes`: pontos (mm) compartilhados pelas paredes.
- Parede = elemento `wall { startNodeId, endNodeId, thicknessMm, heightMm }`, numa camada como os demais.
- A conectividade é explícita: mover um nó move todas as paredes ligadas a ele.
- Junção em T: a parede atingida é **dividida** em duas que compartilham o nó novo. Toda junção é um nó.
- Integridade (Zod, em `parseDocument`): toda parede aponta para dois nós existentes e diferentes; comprimento
  mínimo de 10 mm; não há duas paredes entre os mesmos nós; não há nós soltos.
- Esquema **versão 2**. Documentos da versão 1 são migrados ao abrir (ganham `wallNodes` vazio).

## Junções

O contorno de cada parede é calculado do grafo (`domain/walls/outline.ts`), nunca guardado. Em cada nó, as
paredes são ordenadas pelo ângulo; a borda de cada uma encontra a borda da vizinha:

| Nó com | Resultado |
|---|---|
| 1 parede | ponta reta |
| 2 ou mais | canto em esquadria entre vizinhas; ângulo muito agudo vira chanfro (limite de esquadria) |

O nó entra no contorno de cada parede, para o centro de junções em T e cruz ficar preenchido.

## Desenho (4.1a)

- Ferramentas: **Selecionar (V)** e **Parede (W)**.
- Clique inicia; cada clique seguinte cria uma parede e continua a sequência. Terminam: Enter, Esc, botão
  direito, ou clicar de novo no último ponto (é o que um duplo clique faz — independe da velocidade dos cliques);
  voltar a um nó da própria sequência fecha o contorno e termina.
- Encaixe, por prioridade: nó existente (conecta) → eixo de parede (cria T) → grade. **Shift** trava em múltiplos
  de 45° (o comprimento segue a grade). **Alt** desliga o encaixe.
- Comprimento ao vivo junto à parede em construção; **digitar um número** cria a parede com esse comprimento na
  direção do cursor.
- A linha desenhada é o **eixo** da parede. Padrões: espessura 15 cm, altura 2,70 m.
- As paredes vão para a camada **"Paredes"** (criada no primeiro uso, no topo).
- Cada parede é uma entrada do desfazer; Ctrl+Z durante o desenho volta a sequência ao nó anterior.

## Edição (4.1b)

Seleção de paredes com alças nos nós; arrastar parede (as ligadas esticam) e nó (soltar sobre outro nó une);
propriedades (comprimento, espessura, altura); apagar remove nós soltos e reúne paredes alinhadas iguais.
Até a 4.1b, paredes não são selecionáveis (Ctrl+Z desfaz o desenho).

Fora do escopo: paredes curvas, materiais/camadas internas, vários andares.
