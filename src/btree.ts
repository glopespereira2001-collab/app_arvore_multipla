/**
 * B-Tree / M-ary Tree Class and helper structures.
 * Special-cases order m = 2 to behave as/represent a beautiful Binary Search Tree (BST) without empty nodes.
 */

export class BTreeNode {
  k: number[]; // Keys (Vector of elements)
  c: BTreeNode[]; // Children (Vector of child nodes, can contain null/empty positions for m=2)
  m: number; // Order/Degree (Max children)
  l: boolean; // Is leaf?
  id: string; // Unique identifier for React rendering and transitions
  highlightType: "none" | "insert" | "split" | "delete" | "borrow" | "merge" | "search";

  constructor(order: number, isLeaf: boolean) {
    this.m = order;
    this.l = isLeaf;
    this.k = [];
    this.c = [];
    this.id = Math.random().toString(36).substring(2, 9);
    this.highlightType = "none";
  }

  // Traverse (Percorrer)
  t(result: number[] = []): number[] {
    let i;
    for (i = 0; i < this.k.length; i++) {
      if (!this.l && this.c[i]) this.c[i].t(result);
      result.push(this.k[i]);
    }
    if (!this.l && this.c[i]) this.c[i].t(result);
    return result;
  }

  // Helper to deep clone node structure for history or snapshots
  clone(): BTreeNode {
    const copy = new BTreeNode(this.m, this.l);
    copy.id = this.id; // Keep same ID so React transitions match
    copy.k = [...this.k];
    copy.highlightType = this.highlightType;
    if (!this.l) {
      copy.c = this.c.map(child => child ? child.clone() : null) as any;
    }
    return copy;
  }

  // Helper to clear highlights recursively
  clearHighlights() {
    this.highlightType = "none";
    for (const child of this.c) {
      if (child) {
        child.clearHighlights();
      }
    }
  }

  // Divisão de nó (Split) - s(int i, N* y) (Apenas para m >= 3)
  s(i: number, y: BTreeNode, logs: string[]): void {
    const z = new BTreeNode(y.m, y.l);
    const d = Math.floor((y.m - 1) / 2);

    y.highlightType = "split";
    z.highlightType = "split";
    this.highlightType = "split";

    logs.push(`[Divisão/Split] Dividindo nó cheio [${y.k.join(', ')}] no índice de filhos ${i}. (Ponto de corte d = ${d})`);

    // Divisão das chaves conforme fórmula do C++
    for (let j = d + 1; j < y.k.length; j++) {
      z.k.push(y.k[j]);
    }

    // Se não for folha, divide os filhos correspondentes
    if (!y.l) {
      for (let j = d + 1; j < y.c.length; j++) {
        z.c.push(y.c[j]);
      }
      y.c = y.c.slice(0, d + 1);
    }

    const medianKey = y.k[d];
    logs.push(`[Divisão/Split] Chave mediana ${medianKey} promovida para o nó pai. Nó esquerdo reduzido para [${y.k.slice(0, d).join(', ')}] e novo nó direito criado com [${z.k.join(', ')}].`);

    // y->k.resize(d)
    y.k = y.k.slice(0, d);

    // c.insert(c.begin() + i + 1, z)
    this.c.splice(i + 1, 0, z);

    // k.insert(k.begin() + i, y->k[d])
    this.k.splice(i, 0, medianKey);
  }

  // Inserção (Insert) - i(int x)
  i(x: number, logs: string[]): void {
    // --- Caso Customizado Grau 2 (BST) ---
    if (this.m === 2) {
      this.highlightType = "insert";
      if (this.k.length === 0) {
        this.k = [x];
        logs.push(`[Inserção] Chave ${x} inserida na raiz vazia.`);
        return;
      }

      if (x === this.k[0]) {
        logs.push(`[Inserção] A chave ${x} já existe na árvore.`);
        return;
      }

      if (x < this.k[0]) {
        // Lado Esquerdo
        if (this.c[0]) {
          this.c[0].i(x, logs);
        } else {
          const leftChild = new BTreeNode(2, true);
          leftChild.k = [x];
          this.c[0] = leftChild;
          this.l = false;
          logs.push(`[Inserção] Chave ${x} inserida como filho esquerdo de ${this.k[0]}.`);
        }
      } else {
        // Lado Direito
        if (this.c[1]) {
          this.c[1].i(x, logs);
        } else {
          const rightChild = new BTreeNode(2, true);
          rightChild.k = [x];
          this.c[1] = rightChild;
          this.l = false;
          logs.push(`[Inserção] Chave ${x} inserida como filho direito de ${this.k[0]}.`);
        }
      }
      return;
    }

    // --- Caso Normal B-Tree (Grau >= 3) ---
    let p = this.k.length - 1;
    this.highlightType = "insert";

    if (this.l) {
      // Abre espaço para a nova chave no array
      this.k.push(0);
      while (p >= 0 && this.k[p] > x) {
        this.k[p + 1] = this.k[p];
        p--;
      }
      this.k[p + 1] = x;
      logs.push(`[Inserção] Chave ${x} inserida na folha ordenada. Chaves do nó folha agora: [${this.k.join(', ')}].`);
    } else {
      // Procura o filho correspondente para o qual a chave deve ir
      while (p >= 0 && this.k[p] > x) {
        p--;
      }
      p++;

      // Se o filho estiver cheio, aplica split antes de descer
      if (this.c[p].k.length === this.m - 1) {
        logs.push(`[Inserção] Filho no índice ${p} está cheio (limite ${this.m - 1} chaves). Iniciando divisão preventiva.`);
        this.s(p, this.c[p], logs);
        if (this.k[p] < x) {
          p++;
        }
      }
      this.c[p].i(x, logs);
    }
  }

  // FIND KEY index - returns first index where k[idx] >= x
  findKey(x: number): number {
    let idx = 0;
    while (idx < this.k.length && this.k[idx] < x) {
      idx++;
    }
    return idx;
  }

  // REMOÇÃO (Remove/Delete) - Apenas para m >= 3
  remove(x: number, logs: string[]): boolean {
    const idx = this.findKey(x);
    const d = Math.floor((this.m - 1) / 2); // Limite de subfluxo (mínimo de chaves)

    this.highlightType = "delete";

    // CASO 1: A chave está presente neste nó
    if (idx < this.k.length && this.k[idx] === x) {
      // Caso 1.1: O nó é uma folha
      if (this.l) {
        logs.push(`[Remoção] Chave ${x} encontrada na folha [${this.k.join(', ')}]. Removendo diretamente.`);
        this.k.splice(idx, 1);
        return true;
      }

      // Caso 1.2: O nó não é uma folha (é um nó interno)
      logs.push(`[Remoção] Chave ${x} encontrada no nó interno. Substituindo por predecessor ou sucessor.`);
      
      const predChild = this.c[idx];
      const succChild = this.c[idx + 1];

      // Caso 1.2.a: O filho predecessor tem chaves suficientes para emprestar
      if (predChild && predChild.k.length > d) {
        const predKey = this.getPredecessor(idx, logs);
        logs.push(`[Remoção] Filho esquerdo tem ${predChild.k.length} chaves (> min ${d}). Buscando predecessor correspondente: ${predKey}.`);
        this.k[idx] = predKey;
        predChild.remove(predKey, logs);
        return true;
      }

      // Caso 1.2.b: O filho sucessor tem chaves suficientes para emprestar
      if (succChild && succChild.k.length > d) {
        const succKey = this.getSuccessor(idx, logs);
        logs.push(`[Remoção] Filho direito tem ${succChild.k.length} chaves (> min ${d}). Buscando sucessor correspondente: ${succKey}.`);
        this.k[idx] = succKey;
        succChild.remove(succKey, logs);
        return true;
      }

      // Caso 1.2.c: Ambos os filhos têm o número mínimo d de chaves. Fundimos os dois filhos.
      logs.push(`[Remoção] Ambos os filhos têm o número mínimo de chaves (${d}). Realizando fusão (Merge) de c[${idx}] e c[${idx+1}].`);
      this.merge(idx, logs);
      // Depois da fusão, recurse o remove para apagar a chave x do agora filho fundido
      return this.c[idx].remove(x, logs);
    }

    // CASO 2: A chave não está presente neste nó
    if (this.l) {
      logs.push(`[Remoção] Chave ${x} não encontrada na árvore.`);
      return false;
    }

    // Indica se c[idx] é o último filho
    const isLastChild = (idx === this.k.length);

    // Se o filho onde a chave deve estar tem menos do que d + 1 chaves (ou seja, exatamente d ou menos),
    // precisamos ajustá-lo (fill) para prevenir subfluxos durante a descida
    if (this.c[idx] && this.c[idx].k.length <= d) {
      logs.push(`[Remoção] Filho c[${idx}] (chaves: [${this.c[idx].k.join(', ')}]) tem apenas ${this.c[idx].k.length} chaves (limite min: ${d}). Ajustando nó preventivamente.`);
      this.fill(idx, logs);
    }

    // Se fundimos com o último filho, a árvore encolheu para a esquerda.
    // Recurse no índice correto adaptado.
    if (isLastChild && idx > this.k.length) {
      return this.c[idx - 1].remove(x, logs);
    } else {
      return this.c[idx].remove(x, logs);
    }
  }

  // Predecessor: maior elemento na subárvore à esquerda
  getPredecessor(idx: number, logs: string[]): number {
    let curr = this.c[idx];
    while (curr && !curr.l) {
      curr = curr.c[curr.k.length];
    }
    return curr ? curr.k[curr.k.length - 1] : 0;
  }

  // Sucessor: menor elemento na subárvore à direita
  getSuccessor(idx: number, logs: string[]): number {
    let curr = this.c[idx + 1];
    while (curr && !curr.l) {
      curr = curr.c[0];
    }
    return curr ? curr.k[0] : 0;
  }

  // Preenche/Corrige o filho no índice idx caso ele entre em subfluxo (menos que d chaves)
  fill(idx: number, logs: string[]): void {
    const d = Math.floor((this.m - 1) / 2);

    // Caso 2.1: O irmão da esquerda (idx-1) tem mais do que o mínimo de chaves. Pegar emprestado do irmão esquerdo.
    if (idx !== 0 && this.c[idx - 1] && this.c[idx - 1].k.length > d) {
      logs.push(`[Ajustar] Sócio esquerdo c[${idx-1}] tem chaves suficientes (${this.c[idx-1].k.length} > ${d}). Executando rotação para a direita.`);
      this.borrowFromPrev(idx, logs);
    }
    // Caso 2.2: O irmão da direita (idx+1) tem mais do que o mínimo de chaves. Pegar emprestado do irmão direito.
    else if (idx !== this.k.length && this.c[idx + 1] && this.c[idx + 1].k.length > d) {
      logs.push(`[Ajustar] Sócio direito c[${idx+1}] tem chaves suficientes (${this.c[idx+1].k.length} > ${d}). Executando rotação para a esquerda.`);
      this.borrowFromNext(idx, logs);
    }
    // Caso 2.3: Ambos os irmãos têm apenas as chaves mínimas. Fundir com um deles.
    else {
      if (idx !== this.k.length) {
        logs.push(`[Ajustar] Irmãos têm apenas chaves mínimas. Fundindo c[${idx}] com o irmão direito c[${idx+1}].`);
        this.merge(idx, logs);
      } else {
        logs.push(`[Ajustar] Irmão direito não existe. Fundindo c[${idx}] com o irmão esquerdo c[${idx-1}].`);
        this.merge(idx - 1, logs);
      }
    }
  }

  // Emprestar do irmão anterior: borrowFromPrev (Rotação R)
  borrowFromPrev(idx: number, logs: string[]): void {
    const child = this.c[idx];
    const sibling = this.c[idx - 1];

    child.highlightType = "borrow";
    sibling.highlightType = "borrow";
    this.highlightType = "borrow";

    // Adiciona chave do pai no início do filho
    child.k.splice(0, 0, this.k[idx - 1]);

    // Se o filho não for folha, move o último filho do irmão anterior para o início do filho
    if (!child.l && sibling) {
      child.c.splice(0, 0, sibling.c.pop()!);
    }

    // Move a última chave do irmão anterior para o pai
    if (sibling) {
      this.k[idx - 1] = sibling.k.pop()!;
    }

    logs.push(`[Empréstimo] Chave ${this.k[idx-1]} promovida ao pai, e antiga chave do pai descida para o nó filho.`);
  }

  // Emprestar do irmão posterior: borrowFromNext (Rotação L)
  borrowFromNext(idx: number, logs: string[]): void {
    const child = this.c[idx];
    const sibling = this.c[idx + 1];

    child.highlightType = "borrow";
    sibling.highlightType = "borrow";
    this.highlightType = "borrow";

    // Adiciona chave do pai no fim do filho
    child.k.push(this.k[idx]);

    // Se o filho não for folha, move o primeiro filho do irmão posterior para o fim do filho
    if (!child.l && sibling) {
      child.c.push(sibling.c.shift()!);
    }

    // Move a primeira chave do irmão posterior para o pai
    if (sibling) {
      this.k[idx] = sibling.k.shift()!;
    }

    logs.push(`[Empréstimo] Chave ${this.k[idx]} promovida do vizinho direito para o pai, chave antiga do pai descida.`);
  }

  // Fusão (Merge) de c[idx] com c[idx + 1]
  merge(idx: number, logs: string[]): void {
    const child = this.c[idx];
    const sibling = this.c[idx + 1];

    child.highlightType = "merge";
    sibling.highlightType = "merge";
    this.highlightType = "merge";

    logs.push(`[Fusão/Merge] Unindo nós c[${idx}] [${child.k.join(', ')}] e c[${idx+1}] [${sibling.k.join(', ')}].`);

    // Baixa a chave correspondente do pai e insere no fim do filho esquerdo
    child.k.push(this.k[idx]);

    // Copia as chaves do nó irmão da direita para o nó da esquerda
    if (sibling) {
      for (let j = 0; j < sibling.k.length; j++) {
        child.k.push(sibling.k[j]);
      }
    }

    // Se não for folha, copia os filhos correspondentes
    if (!child.l && sibling) {
      for (let j = 0; j < sibling.c.length; j++) {
        child.c.push(sibling.c[j]);
      }
    }

    // Remove a chave do pai e remove o irmão direito da lista de filhos
    this.k.splice(idx, 1);
    this.c.splice(idx + 1, 1);
  }
}

export class BTree {
  r: BTreeNode | null; // Root
  m: number; // Order

  constructor(order: number) {
    this.m = order;
    this.r = null;
  }

  // Clona a árvore completa para preservação de estados
  clone(): BTree {
    const copy = new BTree(this.m);
    if (this.r) {
      copy.r = this.r.clone();
    }
    return copy;
  }

  clearHighlights() {
    if (this.r) {
      this.r.clearHighlights();
    }
  }

  t(): number[] {
    if (this.r) {
      return this.r.t();
    }
    return [];
  }

  i(x: number, logs: string[]): void {
    logs.push(`🔍 Buscando local para inserção da chave ${x}...`);
    this.clearHighlights();

    if (!this.r) {
      this.r = new BTreeNode(this.m, true);
      this.r.k.push(x);
      this.r.highlightType = "insert";
      logs.push(`[Inserção] Árvore estava vazia. Criada raiz com chave ${x}.`);
    } else {
      // Se for Grau 2 (BST), inserimos diretamente de forma recursiva sem divisão preventiva da raiz
      if (this.m === 2) {
        this.r.i(x, logs);
        return;
      }

      // Se a raiz está cheia, divide (Apenas para B-Tree m >= 3)
      if (this.r.k.length === this.m - 1) {
        logs.push(`[Inserção] A raiz está cheia (${this.r.k.length} chaves). Criando nova raiz e dividindo a antiga topo-down.`);
        const s = new BTreeNode(this.m, false);
        s.c.push(this.r);
        s.s(0, this.r, logs);

        // Decide em qual dos dois filhos inserir
        let i = 0;
        if (s.k[0] < x) {
          i = 1;
        }
        s.c[i].i(x, logs);
        this.r = s;
      } else {
        this.r.i(x, logs);
      }
    }
  }

  // Remoção Geral
  remove(x: number, logs: string[]): boolean {
    logs.push(`🔍 Buscando chave ${x} para remoção...`);
    this.clearHighlights();

    if (!this.r) {
      logs.push(`[Remoção] Árvore está vazia. Não há nada para remover.`);
      return false;
    }

    // --- Caso Customizado Grau 2 (BST) ---
    if (this.m === 2) {
      return this.removeBST(null, this.r, x, logs);
    }

    // --- Caso Normal B-Tree (Grau >= 3) ---
    const success = this.r.remove(x, logs);

    if (success) {
      // Se a raiz ficou sem chaves, seu único filho torna-se a nova raiz
      if (this.r.k.length === 0) {
        logs.push(`[Remoção] Raiz encolheu e perdeu todas as chaves.`);
        if (this.r.l) {
          this.r = null;
          logs.push(`[Remoção] Árvore agora está vazia.`);
        } else {
          this.r = this.r.c[0];
          logs.push(`[Remoção] Nova raiz definida para o primeiro filho.`);
        }
      }
    }

    return success;
  }

  // Remoção específica para BST (Grau 2) para reequilibrar sem deixar nós vazios
  private removeBST(parent: BTreeNode | null, curr: BTreeNode | null, x: number, logs: string[]): boolean {
    if (!curr) {
      logs.push(`[Remoção] Chave ${x} não encontrada na árvore.`);
      return false;
    }

    curr.highlightType = "delete";

    if (x < curr.k[0]) {
      return this.removeBST(curr, curr.c[0] || null, x, logs);
    } else if (x > curr.k[0]) {
      return this.removeBST(curr, curr.c[1] || null, x, logs);
    } else {
      logs.push(`[Remoção] Chave ${x} encontrada na BST.`);

      const hasLeft = !!curr.c[0];
      const hasRight = !!curr.c[1];

      // Caso 1: Nó é folha
      if (!hasLeft && !hasRight) {
        logs.push(`[Remoção] Nó ${x} é folha. Removendo diretamente.`);
        if (!parent) {
          this.r = null;
        } else {
          if (parent.c[0] === curr) {
            parent.c[0] = null as any;
          } else {
            parent.c[1] = null as any;
          }
          // Se limpou ambos os lados do pai, converte para folha
          if (!parent.c[0] && !parent.c[1]) {
            parent.c = [];
            parent.l = true;
          }
        }
        return true;
      }

      // Caso 2: Possui apenas 1 filho (esquerdo)
      if (hasLeft && !hasRight) {
        logs.push(`[Remoção] Nó ${x} possui apenas filho esquerdo. Substituindo nó pelo seu filho.`);
        const leftChild = curr.c[0];
        if (!parent) {
          this.r = leftChild;
        } else {
          if (parent.c[0] === curr) {
            parent.c[0] = leftChild;
          } else {
            parent.c[1] = leftChild;
          }
        }
        return true;
      }

      // Caso 2: Possui apenas 1 filho (direito)
      if (!hasLeft && hasRight) {
        logs.push(`[Remoção] Nó ${x} possui apenas filho direito. Substituindo nó pelo seu filho.`);
        const rightChild = curr.c[1];
        if (!parent) {
          this.r = rightChild;
        } else {
          if (parent.c[0] === curr) {
            parent.c[0] = rightChild;
          } else {
            parent.c[1] = rightChild;
          }
        }
        return true;
      }

      // Caso 3: Dois filhos - substituímos pelo sucessor in-order (menor na subárvore direita)
      logs.push(`[Remoção] Nó ${x} possui dois filhos. Substituindo por sucessor em ordem.`);
      let succParent = curr;
      let succ = curr.c[1];
      while (succ.c[0]) {
        succParent = succ;
        succ = succ.c[0];
      }

      const succKey = succ.k[0];
      logs.push(`[Remoção] Sucessor em ordem encontrado: ${succKey}. Copiando valor e removendo original.`);
      curr.k[0] = succKey;

      return this.removeBST(succParent, succ, succKey, logs);
    }
  }
}
