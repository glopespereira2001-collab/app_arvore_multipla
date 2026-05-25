import { useState, useRef, useEffect, FormEvent, MouseEvent } from "react";
import { motion, AnimatePresence } from "motion/react";
import { 
  Plus, 
  Trash2, 
  Search, 
  RefreshCw, 
  Code, 
  Info, 
  Activity, 
  ZoomIn, 
  ZoomOut, 
  RotateCcw,
  BookOpen,
  Shuffle,
  ChevronRight,
  HelpCircle,
  Play,
  Layers,
  Upload,
  Copy,
  Download,
  Check
} from "lucide-react";
import { BTree, BTreeNode } from "./btree";
import { generateCppCode } from "./utils/cppGenerator";

interface VisualNode {
  id: string;
  keys: number[];
  isLeaf: boolean;
  highlightType: string;
  width: number;
  subtreeWidth: number;
  x: number;
  y: number;
  children: VisualNode[];
  originalRef: BTreeNode;
}

export default function App() {
  // B-Tree state
  const [order, setOrder] = useState<number>(4); // Default order m = 4
  const [btree, setBtree] = useState<BTree>(() => new BTree(4));
  const [rootId, setRootId] = useState<string>("");

  // Input States
  const [insertInput, setInsertInput] = useState<string>("");
  const [removeInput, setRemoveInput] = useState<string>("");
  const [searchInput, setSearchInput] = useState<string>("");

  // Operations History corresponding to visual state
  const [operationsHistory, setOperationsHistory] = useState<{ type: "insert" | "delete"; value: number }[]>(() => [
    { type: "insert", value: 10 },
    { type: "insert", value: 20 },
    { type: "insert", value: 5 },
    { type: "insert", value: 15 },
    { type: "insert", value: 30 },
    { type: "insert", value: 25 },
  ]);

  // C++ compilation & code upload state
  const [cppCodeInput, setCppCodeInput] = useState<string>(`#include <iostream>
using namespace std;

int main() {
    // Digite ou carregue o seu código C++ aqui
    BTree t(4);
    
    t.insert(10);
    t.insert(20);
    t.insert(5);
    t.insert(15);
    t.insert(30);
    t.insert(25);
    
    return 0;
}`);
  const [isCompiling, setIsCompiling] = useState<boolean>(false);
  const [compileError, setCompileError] = useState<string | null>(null);
  const [compileSuccessMsg, setCompileSuccessMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [cppSubTab, setCppSubTab] = useState<"upload" | "export">("upload");

  // UI state
  const [logs, setLogs] = useState<string[]>([
    "Bem-vindo ao Simulador de Árvore B!",
    "Configure a ordem (m) da árvore ou comece a inserir chaves na folha.",
    "Por padrão, a Árvore possui Grau/Ordem m = 4."
  ]);
  const [activeTab, setActiveTab] = useState<"visualizer" | "instructions" | "cpp-comparison">("visualizer");
  const [searchPath, setSearchPath] = useState<Set<string>>(new Set());
  const [searchedKey, setSearchedKey] = useState<number | null>(null);
  const [selectedNode, setSelectedNode] = useState<BTreeNode | null>(null);
  const [viewportHeight, setViewportHeight] = useState<number>(450);

  // SVG Zoom and Pan state
  const [zoom, setZoom] = useState<number>(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const dragStart = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const svgContainerRef = useRef<HTMLDivElement>(null);

  // Synced tree update helper
  const updateTree = (newTree: BTree, actionLogs: string[]) => {
    setBtree(newTree);
    setRootId(newTree.r ? newTree.r.id : "");
    setLogs(prev => [...prev, ...actionLogs]);
    setSearchPath(new Set());
    setSearchedKey(null);
    setSelectedNode(null);
  };

  // Pre-fill with a few initial values for demonstration on initial mount only
  useEffect(() => {
    const initialTree = new BTree(4);
    const initialLogs: string[] = [];
    const demoKeys = [10, 20, 5, 15, 30, 25];
    demoKeys.forEach(k => initialTree.i(k, initialLogs));
    updateTree(initialTree, [
      `Árvore inicializada com Grau m = 4.`,
      `Inserindo chaves iniciais de demonstração: [${demoKeys.join(", ")}].`,
      ...initialLogs
    ]);
    setOperationsHistory(demoKeys.map(k => ({ type: "insert", value: k })));
  }, []);

  // Handle manual order (degree) change from dropdown while preserving the actual items
  const handleOrderChange = (newOrder: number) => {
    setOrder(newOrder);

    const newTree = new BTree(newOrder);
    const newLogs: string[] = [
      `🔄 Grau/Ordem alterado de m = ${order} para m = ${newOrder}. Reconstruindo a estrutura com todas as chaves atuais...`
    ];

    // Replay the existing operations consecutively on the new tree structure to keep exact state!
    operationsHistory.forEach((op) => {
      const stepLogs: string[] = [];
      if (op.type === "insert") {
        newTree.i(op.value, stepLogs);
      } else if (op.type === "delete") {
        newTree.remove(op.value, stepLogs);
      }
    });

    updateTree(newTree, [
      ...newLogs,
      `✅ Reconstrução concluída! Árvore adaptada para Ordem m = ${newOrder} preservando todas as chaves e o histórico.`
    ]);
  };

  // Insert standard element
  const handleInsert = (e?: FormEvent) => {
    if (e) e.preventDefault();
    const val = parseInt(insertInput);
    if (isNaN(val)) return;

    // Check duplicate
    const currentKeys = btree.t();
    if (currentKeys.includes(val)) {
      setLogs(prev => [...prev, `⚠️ [Aviso] A chave ${val} já está inserida na árvore. Árvores B convencionais não permitem chaves duplicadas.`]);
      setInsertInput("");
      return;
    }

    const nextTree = btree.clone();
    const actionLogs: string[] = [];
    nextTree.i(val, actionLogs);
    updateTree(nextTree, actionLogs);
    setOperationsHistory(prev => [...prev, { type: "insert", value: val }]);
    setInsertInput("");
  };

  // Delete standard element
  const handleRemove = (e?: FormEvent) => {
    if (e) e.preventDefault();
    const val = parseInt(removeInput);
    if (isNaN(val)) return;

    const currentKeys = btree.t();
    if (!currentKeys.includes(val)) {
      setLogs(prev => [...prev, `⚠️ [Aviso] A chave ${val} não existe na árvore.`]);
      setRemoveInput("");
      return;
    }

    const nextTree = btree.clone();
    const actionLogs: string[] = [];
    const success = nextTree.remove(val, actionLogs);
    
    if (success) {
      updateTree(nextTree, actionLogs);
      setOperationsHistory(prev => [...prev, { type: "delete", value: val }]);
    } else {
      setLogs(prev => [...prev, `❌ Falha ao remover a chave ${val}.`, ...actionLogs]);
    }
    setRemoveInput("");
  };

  // Search a key with visual highlighting
  const handleSearch = (e?: FormEvent) => {
    if (e) e.preventDefault();
    const val = parseInt(searchInput);
    if (isNaN(val)) return;

    btree.clearHighlights();
    const path = new Set<string>();
    const actionLogs: string[] = [];
    
    actionLogs.push(`Iniciando busca visual pela chave: ${val}...`);
    
    const found = searchBTreePath(btree.r, val, path, actionLogs);
    setSearchPath(path);
    setSearchedKey(val);
    setLogs(prev => [...prev, ...actionLogs]);
    setSearchInput("");
  };

  // Recursive search path builder
  const searchBTreePath = (node: BTreeNode | null, val: number, pathNodes: Set<string>, actionLogs: string[]): boolean => {
    if (!node) {
      actionLogs.push(`[Busca] Chave ${val} não localizada (nó vazio).`);
      return false;
    }

    pathNodes.add(node.id);
    let i = 0;
    while (i < node.k.length && val > node.k[i]) {
      i++;
    }

    if (i < node.k.length && val === node.k[i]) {
      actionLogs.push(`🎉 [Sucesso] Chave ${val} encontrada no nó [${node.k.join(" | ")}] no índice ${i}!`);
      return true;
    }

    if (node.l) {
      actionLogs.push(`[Busca] Chave ${val} não existe nesta Árvore B (alcançou fôlha [${node.k.join(" | ")}]).`);
      return false;
    }

    actionLogs.push(`[Busca] ${val} não está em [${node.k.join(" | ")}]. Descendo para o filho c[${i}].`);
    return searchBTreePath(node.c[i], val, pathNodes, actionLogs);
  };

  // Insert multiple random items
  const handleInsertRandom = () => {
    const existing = btree.t();
    let val = Math.floor(Math.random() * 95) + 3; // 3 to 98
    let attempts = 0;
    while (existing.includes(val) && attempts < 100) {
      val = Math.floor(Math.random() * 95) + 3;
      attempts++;
    }
    
    const nextTree = btree.clone();
    const actionLogs: string[] = [];
    nextTree.i(val, actionLogs);
    updateTree(nextTree, actionLogs);
    setOperationsHistory(prev => [...prev, { type: "insert", value: val }]);
  };

  // Reset Tree
  const handleReset = () => {
    const emptyTree = new BTree(order);
    updateTree(emptyTree, [
      `🔄 Árvore resetada. Criada nova Árvore B vazia de Ordem/Grau m = ${order}.`
    ]);
    setOperationsHistory([]);
  };

  // Submit and compile C++ B-Tree code via our Gemini parser Endpoint
  const handleCompileCpp = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setIsCompiling(true);
    setCompileError(null);
    setCompileSuccessMsg(null);

    try {
      const response = await fetch("/api/parse-cpp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ code: cppCodeInput }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Ocorreu uma falha ao compilar o código C++.");
      }

      const { order: parsedOrder, operations } = data;

      if (typeof parsedOrder !== "number" || parsedOrder < 2 || parsedOrder > 7) {
        throw new Error("Grau limite inválido ou não suportado (Ordem m deve estar entre 2 e 7).");
      }

      // Re-initialize with new order
      setOrder(parsedOrder);
      const newTree = new BTree(parsedOrder);
      const newLogs: string[] = [
        `⚙️ Compilador C++: Árvore gerada com sucesso!`,
        `⚙️ Grau m detectado: m = ${parsedOrder}`,
      ];

      const formattedHistory: { type: "insert" | "delete"; value: number }[] = [];
      operations.forEach((op: any) => {
        if (op.type === "insert") {
          newTree.i(op.value, newLogs);
          formattedHistory.push({ type: "insert", value: op.value });
        } else if (op.type === "delete") {
          newTree.remove(op.value, newLogs);
          formattedHistory.push({ type: "delete", value: op.value });
        }
      });

      setBtree(newTree);
      setRootId(newTree.r ? newTree.r.id : "");
      setLogs(newLogs);
      setOperationsHistory(formattedHistory);
      setSearchPath(new Set());
      setSearchedKey(null);
      setSelectedNode(null);

      setCompileSuccessMsg(`🎉 Código compilado com sucesso! Regenerada Árvore B de Grau m = ${parsedOrder} com ${operations.length} operações consecutivas.`);
    } catch (err: any) {
      setCompileError(err.message || "Falha na conexão do compilador C++.");
    } finally {
      setIsCompiling(false);
    }
  };

  const handleCopyCode = () => {
    const cppContent = generateCppCode(order, operationsHistory);
    navigator.clipboard.writeText(cppContent);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
    setLogs(prev => [...prev, "📋 Código C++ completo e atualizado copiado para a área de transferência!"]);
  };

  const handleExportCppFile = () => {
    const cppContent = generateCppCode(order, operationsHistory);
    const blob = new Blob([cppContent], { type: "text/x-c++src;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", `arvore_b_simulador_m${order}.cpp`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setLogs(prev => [...prev, `💾 Arquivo .cpp exportado com sucesso: BTree de Ordem ${order}`]);
  };

  // Zoom manipulation helpers
  const handleZoomIn = () => setZoom(prev => Math.min(prev + 0.15, 2.5));
  const handleZoomOut = () => setZoom(prev => Math.max(prev - 0.15, 0.4));
  const handleResetZoomAndPan = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  // SVG Mouse Dragging for Panning
  const handleMouseDown = (e: MouseEvent) => {
    if (e.button !== 0) return; // Only left click
    setIsDragging(true);
    dragStart.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
  };

  const handleMouseMove = (e: MouseEvent) => {
    if (!isDragging) return;
    setOffset({
      x: e.clientX - dragStart.current.x,
      y: e.clientY - dragStart.current.y
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Build reactive visual coordinates representation of current BTree layout
  const buildVisualTree = (node: BTreeNode | null, level: number = 0): VisualNode | null => {
    if (!node) return null;

    const cellWidth = 36;
    const padding = 16;
    const width = node.k.length * cellWidth + padding;
    
    const children: VisualNode[] = [];
    for (const child of node.c) {
      const visualChild = buildVisualTree(child, level + 1);
      if (visualChild) {
        children.push(visualChild);
      }
    }

    // Calculate bounding box for subtrees
    let subtreeWidth = width;
    if (children.length > 0) {
      const spacingValue = 32;
      const totalChildrenWidth = children.reduce((sum, child) => sum + child.subtreeWidth, 0) + (children.length - 1) * spacingValue;
      subtreeWidth = Math.max(width, totalChildrenWidth);
    }

    return {
      id: node.id,
      keys: [...node.k],
      isLeaf: node.l,
      highlightType: node.highlightType,
      width,
      subtreeWidth,
      x: 0,
      y: level * 90 + 50,
      children,
      originalRef: node
    };
  };

  const assignCoordinates = (vNode: VisualNode, leftBoundary: number, level: number) => {
    const spacingValue = 32;
    vNode.y = level * 100 + 60;

    if (vNode.children.length === 0) {
      vNode.x = leftBoundary + vNode.subtreeWidth / 2;
    } else {
      let currentLeft = leftBoundary + (vNode.subtreeWidth - vNode.children.reduce((sum, c) => sum + c.subtreeWidth, 0) - (vNode.children.length - 1) * spacingValue) / 2;
      for (const child of vNode.children) {
        assignCoordinates(child, currentLeft, level + 1);
        currentLeft += child.subtreeWidth + spacingValue;
      }
      
      const firstChild = vNode.children[0];
      const lastChild = vNode.children[vNode.children.length - 1];
      vNode.x = (firstChild.x + lastChild.x) / 2;
    }
  };

  // Generate layouts
  const visualRoot = buildVisualTree(btree.r);
  if (visualRoot) {
    assignCoordinates(visualRoot, 50, 0);
  }

  // Generate list of SVG elements (nodes & connections) to render
  const gatherNodesAndEdges = (
    vNode: VisualNode | null, 
    nodesList: VisualNode[] = [], 
    edgesList: { x1: number; y1: number; x2: number; y2: number; id: string; active: boolean }[] = []
  ): { nodes: VisualNode[]; edges: any[] } => {
    if (!vNode) return { nodes: [], edges: [] };

    nodesList.push(vNode);

    if (vNode.children.length > 0) {
      const cellWidth = 36;
      // Start of keys inside the rectangle
      const totalKeysWidth = vNode.keys.length * cellWidth;
      const leftEdge = vNode.x - totalKeysWidth / 2;

      vNode.children.forEach((child, index) => {
        // Source connection points start correctly from under index intervals
        const parentAnchorX = leftEdge + index * cellWidth;
        const parentAnchorY = vNode.y + 20; // Bottom of node rectangle (height total is 40, so y + 20 is anchor)
        
        const childAnchorX = child.x;
        const childAnchorY = child.y - 20; // Top of child rectangle

        // Check if edge is part of currently searched query
        const edgeActive = searchPath.has(vNode.id) && searchPath.has(child.id);

        edgesList.push({
          x1: parentAnchorX,
          y1: parentAnchorY,
          x2: childAnchorX,
          y2: childAnchorY,
          id: `${vNode.id}-${child.id}`,
          active: edgeActive
        });

        gatherNodesAndEdges(child, nodesList, edgesList);
      });
    }

    return { nodes: nodesList, edges: edgesList };
  };

  const { nodes: svgNodes, edges: svgEdges } = gatherNodesAndEdges(visualRoot);

  // Compute bounding box for SVGs
  const getSvgDimensions = () => {
    if (svgNodes.length === 0) return { width: 800, height: 400 };
    const padding = 100;
    
    let minX = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    svgNodes.forEach(n => {
      const halfWidth = n.subtreeWidth / 2;
      if (n.x - halfWidth < minX) minX = n.x - halfWidth;
      if (n.x + halfWidth > maxX) maxX = n.x + halfWidth;
      if (n.y > maxY) maxY = n.y;
    });

    const calculatedWidth = Math.max(800, maxX - minX + padding * 2);
    const calculatedHeight = Math.max(450, maxY + padding * 2);
    return { width: calculatedWidth, height: calculatedHeight, midX: (minX + maxX) / 2 };
  };

  const svgDimensions = getSvgDimensions();

  // Highlight helper for styled classes
  const getNodeColorClass = (highlightType: string, isSearchedInPath: boolean) => {
    if (isSearchedInPath) {
      return {
        bg: "bg-cyan-900/90 border-cyan-400 text-cyan-50 shadow-lg shadow-cyan-500/20",
        cellBorder: "border-cyan-500",
        subtext: "text-cyan-350"
      };
    }

    switch (highlightType) {
      case "insert":
        return {
          bg: "bg-emerald-950 border-emerald-500 text-emerald-100 shadow-lg shadow-emerald-500/10",
          cellBorder: "border-emerald-600",
          subtext: "text-emerald-400"
        };
      case "split":
        return {
          bg: "bg-rose-950 border-rose-500 text-rose-100 shadow-lg shadow-rose-500/20 animate-pulse",
          cellBorder: "border-rose-600",
          subtext: "text-rose-400"
        };
      case "delete":
        return {
          bg: "bg-amber-950 border-amber-500 text-amber-100 shadow-md",
          cellBorder: "border-amber-600",
          subtext: "text-amber-400"
        };
      case "borrow":
        return {
          bg: "bg-violet-950 border-violet-400 text-violet-100 shadow-md",
          cellBorder: "border-violet-500",
          subtext: "text-violet-400"
        };
      case "merge":
        return {
          bg: "bg-fuchsia-950 border-fuchsia-500 text-fuchsia-100 shadow-md",
          cellBorder: "border-fuchsia-600",
          subtext: "text-fuchsia-400"
        };
      case "search":
        return {
          bg: "bg-blue-950 border-cyan-400 text-cyan-100 shadow-lg shadow-cyan-500/20",
          cellBorder: "border-cyan-500",
          subtext: "text-cyan-450"
        };
      default:
        return {
          bg: "bg-slate-900 border-slate-700 text-slate-100",
          cellBorder: "border-slate-800/80",
          subtext: "text-slate-400"
        };
    }
  };

  const getTreeDepth = (node: BTreeNode | null): number => {
    if (!node) return 0;
    if (node.l) return 1;
    if (node.c && node.c.length > 0) {
      const activeChildren = node.c.filter((child): child is BTreeNode => !!child);
      if (activeChildren.length > 0) {
        const depths = activeChildren.map(child => getTreeDepth(child));
        return 1 + Math.max(...depths);
      }
    }
    return 1;
  };
  const treeDepth = btree ? getTreeDepth(btree.r) : 0;

  return (
    <div className="w-full min-h-screen md:h-screen bg-slate-950 text-slate-200 font-sans flex flex-col p-4 md:p-6 overflow-x-hidden md:overflow-y-hidden select-none" id="app-container">
      
      {/* Header Section */}
      <header className="flex flex-col sm:flex-row items-center justify-between min-h-[56px] mb-4 p-4 md:px-6 bg-slate-900/50 border border-slate-800 rounded-2xl gap-3">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center font-black text-white shadow-lg shadow-indigo-500/20">
            <Layers className="size-5" />
          </div>
          <h1 className="text-base md:text-lg font-semibold tracking-tight text-white uppercase flex items-center gap-1.5">
            Árvore B-ária <span className="text-indigo-400 font-bold">Simulador</span>
          </h1>
        </div>
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2">
            <span className="text-[10px] uppercase text-slate-500 font-bold tracking-widest">Ordem (m)</span>
            <select
              value={order}
              onChange={(e) => {
                const val = parseInt(e.target.value);
                handleOrderChange(val);
              }}
              className="bg-slate-950 border border-slate-700 text-indigo-400 font-mono text-xs px-3 py-1.5 rounded-xl focus:outline-none focus:border-indigo-500 cursor-pointer"
              id="order-selector-header"
            >
              <option value="2">2 (Árvore Binária / BST)</option>
              <option value="3">3 (2-3 Tree)</option>
              <option value="4">4 (2-3-4 Tree)</option>
              <option value="5">5 (Grau 5)</option>
              <option value="6">6 (Grau 6)</option>
              <option value="7">7 (Grau 7)</option>
            </select>
          </div>
          <div className="h-6 w-[1px] bg-slate-800 hidden md:block"></div>
          <div className="text-xs text-slate-400 hidden sm:block">
            Status: <span className="text-emerald-400 font-medium flex items-center gap-1 inline-flex"><span className="size-1.5 rounded-full bg-emerald-500 inline-block animate-pulse"></span> Ativo</span>
          </div>
        </div>
      </header>
      
      {/* Bento Layout containing operations panels, visualization and live log flow */}
      <div className="flex-1 grid grid-cols-12 gap-4 min-h-0 md:h-full overflow-hidden">
        
        {/* Card 1: Control Panel (Bento Card Layout) */}
        <section className="col-span-12 md:col-span-4 lg:col-span-3 bg-slate-900 border border-slate-800 rounded-3xl p-5 md:p-6 flex flex-col shadow-xl min-h-0 md:h-full overflow-y-auto md:overflow-hidden" id="sidebar">
          <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
            <Activity className="size-4 text-indigo-400" /> Centro de Operações
          </h2>

          {/* Navigation Tabs */}
          <div className="grid grid-cols-3 border border-slate-800 rounded-xl overflow-hidden text-[11px] bg-slate-950/40 mb-4" id="nav-tabs">
            <button 
              type="button"
              onClick={() => setActiveTab("visualizer")} 
              className={`py-2 px-1 font-semibold text-center border-b-2 transition-all ${activeTab === 'visualizer' ? 'border-indigo-500 text-indigo-400 bg-slate-950/20' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
              id="tab-visualizer"
            >
              Simulador
            </button>
            <button 
              type="button"
              onClick={() => setActiveTab("instructions")} 
              className={`py-2 px-1 font-semibold text-center border-b-2 transition-all ${activeTab === 'instructions' ? 'border-indigo-500 text-indigo-400 bg-slate-950/20' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
              id="tab-instructions"
            >
              Regras
            </button>
            <button 
              type="button"
              onClick={() => setActiveTab("cpp-comparison")} 
              className={`py-2 px-1 font-semibold text-center border-b-2 transition-all ${activeTab === 'cpp-comparison' ? 'border-indigo-500 text-indigo-400 bg-slate-950/20' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
              id="tab-cpp"
            >
              Código C++
            </button>
          </div>

          {/* Tab contents */}
          <div className="flex-1 overflow-y-auto min-h-0 mb-4 pr-1 scrollbar-thin scrollbar-thumb-slate-800" id="tab-content-container">
            {activeTab === "visualizer" && (
              <div className="space-y-4" id="visualizer-content">
                
                {/* Insertion row */}
                <form onSubmit={handleInsert} className="space-y-1.5" id="insert-form">
                  <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider animate-fade-in" htmlFor="insert-input">Inserir Chave</label>
                  <div className="flex gap-2">
                    <input 
                      type="number"
                      value={insertInput}
                      onChange={(e) => setInsertInput(e.target.value)}
                      placeholder="Valor..."
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                      id="insert-input"
                    />
                    <button 
                      type="submit"
                      className="bg-indigo-600 hover:bg-indigo-505 bg-indigo-600 hover:bg-indigo-500 text-white font-bold px-3 py-2 rounded-xl text-xs transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      id="insert-submit"
                    >
                      <Plus className="size-3.5" /> Incluir
                    </button>
                  </div>
                </form>

                {/* Removal Row */}
                <form onSubmit={handleRemove} className="space-y-1.5" id="remove-form">
                  <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider" htmlFor="remove-input">Remover Chave</label>
                  <div className="flex gap-2">
                    <input 
                      type="number"
                      value={removeInput}
                      onChange={(e) => setRemoveInput(e.target.value)}
                      placeholder="Valor..."
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                      id="remove-input"
                    />
                    <button 
                      type="submit"
                      className="bg-slate-800 hover:bg-rose-955 hover:bg-rose-950 hover:text-rose-200 text-slate-300 font-bold px-3 py-2 border border-slate-700 rounded-xl text-xs transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      id="remove-submit"
                    >
                      <Trash2 className="size-3.5" /> Excluir
                    </button>
                  </div>
                </form>

                {/* Search Row */}
                <form onSubmit={handleSearch} className="space-y-1.5" id="search-form">
                  <label className="text-[10px] text-slate-400 uppercase font-bold tracking-wider" htmlFor="search-input">Pesquisar</label>
                  <div className="flex gap-2">
                    <input 
                      type="number"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Procurar..."
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 transition-colors font-mono"
                      id="search-input"
                    />
                    <button 
                      type="submit"
                      className="bg-slate-800 hover:bg-indigo-950 text-slate-300 font-bold px-3 py-2 border border-slate-700 rounded-xl text-xs transition-colors flex items-center justify-center gap-1 cursor-pointer"
                      id="search-submit"
                    >
                      <Search className="size-3.5" /> Buscar
                    </button>
                  </div>
                </form>

                {/* Aux actions */}
                <div className="pt-2 border-t border-slate-800/60 space-y-2">
                  <button 
                    type="button"
                    onClick={handleInsertRandom}
                    className="w-full bg-slate-950 hover:bg-slate-900 border border-slate-800 text-slate-300 py-2 px-3 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    id="insert-random-btn"
                  >
                    <Shuffle className="size-3.5 text-indigo-400" /> Inserir Chave Aleatória
                  </button>
                  <button 
                    type="button"
                    onClick={handleReset}
                    className="w-full bg-slate-950 hover:bg-rose-955/20 hover:text-rose-400 border border-slate-800/80 text-slate-400 py-2 px-3 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    id="reset-tree-btn"
                  >
                    <RotateCcw className="size-3.5 text-rose-500" /> Resetar Árvore B
                  </button>
                </div>

                {/* Formula Highlight info block like Bento Design */}
                <div className="bg-indigo-500/5 p-4 rounded-xl border border-indigo-500/10">
                  <p className="text-[10px] text-indigo-300 uppercase font-bold mb-1">Fórmula Aplicada</p>
                  <code className="text-xs text-indigo-200/80 font-mono">d = (m - 1) / 2</code>
                  <p className="text-[9.5px] text-slate-550 mt-2 leading-relaxed text-slate-450 text-slate-400">
                    Nós dividem na capacidade máxima m-1. A redistribuição segue a lógica algorítmica de Árvores M-árias com correção automática de subfluxos.
                  </p>
                </div>

              </div>
            )}

            {activeTab === "instructions" && (
              <div className="space-y-4 text-xs text-slate-300" id="instructions-content">
                <div className="p-3 bg-indigo-950/30 border border-indigo-800/50 rounded-xl text-indigo-200">
                  <h4 className="font-bold flex items-center gap-1.5 mb-1 text-[11px]">
                    <BookOpen className="size-3.5" /> O que é uma Árvore B?
                  </h4>
                  <p className="text-[10px] leading-relaxed">
                    É uma estrutura de pesquisa balanceada m-ária auto-ajustável. Todas as folhas sempre mantêm a mesma profundidade em relação ao topo.
                  </p>
                </div>
                
                <div className="space-y-1.5">
                  <h4 className="font-bold text-slate-200 text-[10.5px]">Regras Básicas:</h4>
                  <ul className="list-disc pl-4 space-y-1 text-[10px] text-slate-400">
                    <li>Grau m determina capacidade máxima de chaves por nó (limite de {order - 1} chaves).</li>
                    <li>O Grau m = 2 representa uma <b>Árvore Binária de Busca</b> (BST) balanceada, onde cada nó armazena no máximo 1 chave e possui até 2 filhos.</li>
                    <li>Nós filhos possuem chaves ordenadas de forma contígua.</li>
                    <li>A divisão (Split) reequilibra o nó promovendo a mediana.</li>
                  </ul>
                </div>

                <div className="p-3 bg-slate-950/60 border border-slate-850 rounded-xl space-y-2">
                  <h5 className="font-semibold text-slate-300 text-[10px] uppercase">Legenda de Cores:</h5>
                  <div className="grid grid-cols-2 gap-2 text-[9px] text-slate-400">
                    <div className="flex items-center gap-1"><div className="size-2 bg-emerald-600 rounded"></div><span>Inserido</span></div>
                    <div className="flex items-center gap-1"><div className="size-2 bg-rose-600 rounded"></div><span>Split</span></div>
                    <div className="flex items-center gap-1"><div className="size-2 bg-violet-600 rounded"></div><span>Empréstimo</span></div>
                    <div className="flex items-center gap-1"><div className="size-2 bg-fuchsia-600 rounded"></div><span>Fusão</span></div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "cpp-comparison" && (
              <div className="space-y-4 font-mono text-[9px] text-slate-400" id="cpp-content">
                {/* Switch sub tabs */}
                <div className="grid grid-cols-2 rounded-xl bg-slate-950 p-1 border border-slate-850/60 text-[10px] uppercase font-bold text-slate-400">
                  <button
                    type="button"
                    onClick={() => setCppSubTab("upload")}
                    className={`py-1.5 rounded-lg text-center transition-all cursor-pointer ${cppSubTab === "upload" ? "bg-slate-900 text-indigo-400 border border-slate-800/80 shadow-sm" : "hover:text-slate-200"}`}
                  >
                    Subir C++ & Compilar
                  </button>
                  <button
                    type="button"
                    onClick={() => setCppSubTab("export")}
                    className={`py-1.5 rounded-lg text-center transition-all cursor-pointer ${cppSubTab === "export" ? "bg-slate-900 text-indigo-400 border border-slate-800/80 shadow-sm" : "hover:text-slate-200"}`}
                  >
                    Exportar Código Atual
                  </button>
                </div>

                {cppSubTab === "upload" && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-1.5">
                      <p className="text-[10px] text-slate-500 font-sans leading-relaxed">
                        Insira ou carregue código C++ para analisar chaves e Ordem (<span className="font-mono">m</span>):
                      </p>
                      <label className="cursor-pointer font-sans bg-slate-950 hover:bg-slate-900 text-slate-400 hover:text-indigo-400 border border-slate-800 rounded-lg px-2 py-1 transition-colors inline-flex items-center gap-1 text-[9px] font-bold shrink-0">
                        <Upload className="size-3 text-indigo-400" /> Escolher
                        <input
                          type="file"
                          accept=".cpp,.txt,.h,.hpp,.cc"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            const reader = new FileReader();
                            reader.onload = (evt) => {
                              if (evt.target?.result) {
                                setCppCodeInput(evt.target.result as string);
                                setLogs(prev => [...prev, `📂 Upload C++: Código do arquivo "${file.name}" carregado com sucesso!`]);
                              }
                            };
                            reader.readAsText(file);
                          }}
                        />
                      </label>
                    </div>

                    <div className="relative border border-slate-850 rounded-xl overflow-hidden shadow-2xl bg-slate-950">
                      <div className="flex items-center justify-between bg-slate-900/60 px-3 py-1.5 border-b border-slate-850 text-[9px] text-slate-500 font-mono tracking-wider">
                        <span>EDITOR DE CÓDIGO C++</span>
                        <span>main.cpp</span>
                      </div>
                      <textarea
                        value={cppCodeInput}
                        onChange={(e) => setCppCodeInput(e.target.value)}
                        className="w-full h-56 bg-slate-950 p-3 text-[10px] font-mono text-indigo-300/90 placeholder:text-slate-850 focus:outline-none resize-none scrollbar-thin scrollbar-thumb-slate-900 leading-normal"
                        spellCheck={false}
                      />
                    </div>

                    {compileError && (
                      <div className="bg-rose-950/20 border border-rose-950/30 p-2.5 rounded-xl text-[10px] text-rose-400/95 leading-relaxed font-sans">
                        <span className="font-bold flex items-center gap-1.5 mb-0.5"><span className="size-1.5 rounded-full bg-rose-500 inline-block"></span> Compilação Rejeitada:</span>
                        {compileError}
                      </div>
                    )}

                    {compileSuccessMsg && (
                      <div className="bg-emerald-950/25 border border-emerald-900/35 p-2.5 rounded-xl text-[10px] text-emerald-400 leading-relaxed font-sans">
                        {compileSuccessMsg}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={isCompiling}
                      onClick={() => handleCompileCpp()}
                      className="w-full bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 text-white font-bold py-2.5 rounded-xl text-xs font-sans transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-md shadow-indigo-600/10"
                    >
                      {isCompiling ? (
                        <>
                          <RefreshCw className="size-3.5 animate-spin text-white" />
                          <span>Analisando e Compilando...</span>
                        </>
                      ) : (
                        <>
                          <Play className="size-3.5 text-indigo-200 fill-indigo-250" />
                          <span>Compilar e Gerar Árvore Visual</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {cppSubTab === "export" && (
                  <div className="space-y-3">
                    <p className="text-[10px] text-slate-500 font-sans leading-relaxed">
                      Lógica e operações sincronizadas em código C++ pronto para compilar (com classes, split-preventivo, rotações e eliminação):
                    </p>

                    <div className="relative border border-slate-850 rounded-xl overflow-hidden bg-slate-950 shadow-inner">
                      <div className="flex items-center justify-between bg-slate-900/60 px-3 py-1.5 border-b border-slate-850 text-[9px] text-slate-500 font-mono tracking-wider">
                        <span>CÓDIGO AUTO-GERADO</span>
                        <span>BTree_Simulator.cpp</span>
                      </div>
                      <pre className="p-3 text-[9px] font-mono text-slate-400 overflow-x-auto whitespace-pre h-56 scrollbar-thin scrollbar-thumb-slate-900 max-w-full leading-normal">
                        {generateCppCode(order, operationsHistory)}
                      </pre>
                    </div>

                    <div className="grid grid-cols-2 gap-2 font-sans text-xs">
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="bg-slate-950 hover:bg-slate-900 text-slate-300 hover:text-white border border-slate-850 py-2.5 px-3 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                      >
                        {copiedCode ? (
                          <>
                            <Check className="size-3.5 text-emerald-400" />
                            <span className="text-emerald-400 font-bold">Copiado!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="size-3.5 text-slate-400" />
                            <span>Copiar Código</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleExportCppFile}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2.5 px-3 rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm shadow-indigo-600/10"
                      >
                        <Download className="size-3.5 text-indigo-200" />
                        <span>Baixar .cpp</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Bottom stats center */}
          <div className="mt-auto pt-4 border-t border-slate-850 space-y-2" id="stats-panel">
            <div className="bg-slate-950/50 border border-slate-800/80 p-2.5 px-3 rounded-xl flex items-center justify-between">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider font-bold font-sans">Total Chaves</span>
              <span className="text-sm font-black text-indigo-400 font-mono tracking-tight bg-indigo-950/40 border border-indigo-900/30 px-2 py-0.5 rounded-lg">{btree.t().length}</span>
            </div>
            <div className="bg-slate-950/50 border border-slate-800/80 p-2.5 px-3 rounded-xl flex items-center justify-between">
              <span className="text-[10px] text-slate-400 uppercase tracking-wider font-bold font-sans">Níveis do Grafo</span>
              <span className="text-sm font-black text-white font-mono tracking-tight bg-slate-950 border border-slate-800 px-2 py-0.5 rounded-lg">{treeDepth}</span>
            </div>
          </div>
        </section>

        {/* Right Pane (Viewport + Log Card) */}
        <div className="col-span-12 md:col-span-8 lg:col-span-9 flex flex-col gap-4 min-h-0 md:h-full overflow-hidden">
          {/* Card 2: Visualization Canvas (Bento Card Layout) */}
          <section 
            className="bg-slate-900 border border-slate-800 rounded-3xl relative overflow-hidden flex flex-col shadow-xl shrink-0" 
            id="viewport"
            style={{ height: `${viewportHeight}px` }}
          >
            {/* Subtle Grid dots overlay exactly styled like themed Bento */}
            <div className="absolute inset-0 opacity-10 pointer-events-none" style={{ backgroundImage: "radial-gradient(#4f46e5 0.5px, transparent 0.5px)", backgroundSize: "24px 24px" }} />
            
            {/* Top Bar inside Visualization card */}
            <div className="p-4 md:p-5 flex justify-between items-center border-b border-slate-800/50 bg-slate-900/50 z-10" id="viewport-header">
              <div>
                <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Painel de Visualização</h2>
                <p className="text-[10px] text-slate-550 text-slate-500">Renderização em Tempo Real da Árvore M-ária</p>
              </div>

              {/* Editable viewport size (height) controls */}
              <div className="flex items-center gap-2 bg-slate-950/85 border border-slate-800/80 rounded-xl px-2.5 py-1.5 shadow-md pointer-events-auto" id="viewport-height-controls">
                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">Altura:</span>
                <input
                  type="range"
                  min="250"
                  max="750"
                  value={viewportHeight}
                  onChange={(e) => setViewportHeight(parseInt(e.target.value))}
                  className="w-20 sm:w-28 cursor-pointer h-1 rounded bg-slate-800 accent-indigo-550 accent-indigo-500 border-none outline-none"
                  id="viewport-height-slider"
                />
                <span className="font-mono text-[10px] text-indigo-400 font-bold min-w-[40px] text-right">
                  {viewportHeight}px
                </span>
              </div>
              
              {/* Bento styled triple dots */}
              <div className="flex gap-2 items-center">
                <div className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse"></div>
                <div className="w-1.5 h-1.5 rounded-full bg-indigo-500/35"></div>
                <div className="w-1.5 h-1.5 rounded-full bg-indigo-500/35"></div>
              </div>
            </div>

          {/* Floating Canvas Controls (Zoom, Pan, Active Search key) inside the canvas */}
          <div className="absolute top-16 left-4 right-4 z-20 flex flex-wrap gap-2 items-center justify-between pointer-events-none" id="viewport-control-bar">
            
            {/* Stats display & Active query indicators */}
            <div className="bg-slate-950/90 border border-slate-800/80 rounded-xl p-2 px-3 shadow-xl flex items-center gap-3.5 pointer-events-auto backdrop-blur-md" id="status-badge-layer">
              <div className="flex items-center gap-1.5" id="node-qty">
                <span className="size-2 bg-indigo-500 rounded-full animate-pulse"></span>
                <span className="text-[10.5px] text-slate-300">
                  Chaves na Árvore: <strong className="text-indigo-400 font-mono font-bold">{btree.t().length}</strong>
                </span>
              </div>
              {searchedKey !== null && (
                <div className="flex items-center gap-1.5 border-l border-slate-800 pl-3" id="search-highlight-indicator">
                  <span className="text-[10px] text-slate-400">Busca:</span>
                  <span className="text-[10.5px] font-mono font-bold bg-indigo-950 border border-indigo-850 px-1.5 py-0.5 rounded text-indigo-300">
                    {searchedKey}
                  </span>
                  <button 
                    type="button"
                    onClick={() => {
                      setSearchedKey(null);
                      setSearchPath(new Set());
                      btree.clearHighlights();
                      setBtree(btree.clone());
                    }}
                    className="text-[9px] text-slate-500 hover:text-slate-300 underline ml-1 cursor-pointer"
                    id="clear-search-btn"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            {/* SVG controls */}
            <div className="bg-slate-950/90 border border-slate-800/80 rounded-xl p-1 shadow-xl flex items-center gap-1 pointer-events-auto backdrop-blur-md" id="zoom-controls">
              <button 
                type="button"
                onClick={handleZoomIn} 
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-900 rounded-lg transition-colors cursor-pointer"
                title="Aumentar Zoom"
              >
                <ZoomIn className="size-3.5" />
              </button>
              <button 
                type="button"
                onClick={handleZoomOut} 
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-900 rounded-lg transition-colors cursor-pointer"
                title="Diminuir Zoom"
              >
                <ZoomOut className="size-3.5" />
              </button>
              <button 
                type="button"
                onClick={handleResetZoomAndPan} 
                className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-900 rounded-lg transition-colors cursor-pointer"
                title="Reset Zoom"
              >
                <RotateCcw className="size-3.5" />
              </button>
            </div>
          </div>

          {/* Zoom Canvas Panel */}
          <div 
            ref={svgContainerRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={handleMouseUp}
            className={`flex-1 overflow-hidden relative min-h-0 ${isDragging ? "cursor-grabbing" : "cursor-grab"}`}
            id="tree-svg-container"
          >
            {btree.r ? (
               <svg className="w-full h-full select-none" id="tree-svg-canvas">
                  <defs>
                     <marker id="arrow" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                        <path d="M 0 0 L 10 5 L 0 10 z" fill="#334155" />
                     </marker>
                     <marker id="arrow-active" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                        <path d="M 0 0 L 10 5 L 0 10 z" fill="#6366f1" />
                     </marker>
                  </defs>
                  
                  {/* Scalable group */}
                  <g transform={`translate(${offset.x + (svgDimensions.midX ? (svgContainerRef.current?.clientWidth || 800) / 2 - svgDimensions.midX * zoom : 200)}, ${offset.y + 60}) scale(${zoom})`}>
                     {/* Edges */}
                     <g id="edges-group">
                       {svgEdges.map((edge) => (
                         <g key={edge.id}>
                           {edge.active && (
                             <motion.line
                               x1={edge.x1}
                               y1={edge.y1}
                               x2={edge.x2}
                               y2={edge.y2}
                               stroke="#6366f1"
                               strokeWidth={6}
                               strokeLinecap="round"
                               opacity={0.35}
                               initial={{ pathLength: 0 }}
                               animate={{ pathLength: 1 }}
                               transition={{ duration: 0.4 }}
                             />
                           )}
                           <motion.line
                             x1={edge.x1}
                             y1={edge.y1}
                             x2={edge.x2}
                             y2={edge.y2}
                             stroke={edge.active ? "#6366f1" : "#334155"}
                             strokeWidth={edge.active ? 2.5 : 1.5}
                             markerEnd={`url(#${edge.active ? "arrow-active" : "arrow"})`}
                             strokeLinecap="round"
                           />
                         </g>
                       ))}
                     </g>

                     {/* Nodes */}
                     <g id="nodes-group">
                       {svgNodes.map((node) => {
                         const isSearchedInPath = searchPath.has(node.id);
                         const colorSet = getNodeColorClass(node.highlightType, isSearchedInPath);
                         const cellWidth = 36;
                         const cellHeight = 32;
                         const totalKeysWidth = node.keys.length * cellWidth;

                         let bgClass = colorSet.bg;
                         let borderClass = colorSet.cellBorder;
                         if (isSearchedInPath) {
                           bgClass = "bg-indigo-950/90 border-indigo-400 text-indigo-50 shadow-lg shadow-indigo-500/20";
                           borderClass = "border-indigo-500";
                         }

                         return (
                           <motion.g
                             key={node.id}
                             transform={`translate(${node.x}, ${node.y})`}
                             layoutId={node.id}
                             className="cursor-pointer"
                             onClick={(e) => {
                               e.stopPropagation();
                               setSelectedNode(node.originalRef);
                             }}
                             id={`node-group-${node.id}`}
                           >
                             <motion.rect
                               x={-totalKeysWidth / 2 - 8}
                               y={-cellHeight / 2 - 4}
                               width={totalKeysWidth + 16}
                               height={cellHeight + 8}
                               rx={8}
                               className={`stroke-2 transition-all cursor-pointer ${bgClass}`}
                               id={`node-rect-${node.id}`}
                             />

                             <g id={`node-keys-${node.id}`}>
                               {node.keys.map((key, kIdx) => {
                                 const isExactSearchTarget = searchedKey === key;
                                 const elementX = -totalKeysWidth / 2 + kIdx * cellWidth;

                                 return (
                                   <g key={kIdx} transform={`translate(${elementX}, ${-cellHeight / 2})`}>
                                     <rect
                                       width={cellWidth}
                                       height={cellHeight}
                                       rx={4}
                                       className={`fill-slate-950/40 border stroke-[1.25px] ${isExactSearchTarget ? 'stroke-indigo-400 fill-indigo-950/40 shadow-sm' : borderClass} transition-colors`}
                                     />
                                     <text
                                       x={cellWidth / 2}
                                       y={cellHeight / 2 + 5}
                                       textAnchor="middle"
                                       className={`text-[12px] font-mono font-bold select-none ${isExactSearchTarget ? 'fill-indigo-300 text-indigo-300 font-black' : 'fill-slate-100 text-slate-100'}`}
                                     >
                                       {key}
                                     </text>
                                   </g>
                                 );
                               })}
                             </g>

                             {!node.isLeaf && (
                               <g id={`node-pointers-${node.id}`}>
                                 {Array.from({ length: node.keys.length + 1 }).map((_, pIdx) => {
                                   const pX = -totalKeysWidth / 2 + pIdx * cellWidth;
                                   const pY = cellHeight / 2 + 4;
                                   return (
                                     <circle
                                       key={pIdx}
                                       cx={pX}
                                       cy={pY}
                                       r={3}
                                       className={`fill-slate-600 hover:fill-indigo-400 transition-colors ${isSearchedInPath ? "fill-indigo-400" : ""}`}
                                       title={`Filho c[${pIdx}]`}
                                     />
                                   );
                                 })}
                               </g>
                             )}

                             {node.isLeaf && (
                               <text
                                 y={cellHeight / 2 + 13}
                                 textAnchor="middle"
                                 className="text-[9px] font-semibold text-slate-600 select-none uppercase tracking-wider"
                               >
                                 
                               </text>
                             )}
                           </motion.g>
                         );
                       })}
                     </g>
                  </g>
               </svg>
            ) : (
               <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center" id="empty-state">
                  <div className="p-4 rounded-full bg-slate-900 border border-slate-800 text-slate-400 mb-4 shadow-xl">
                     <Layers className="size-10 text-indigo-500 animate-pulse" />
                  </div>
                  <h2 className="text-base font-bold text-white mb-2 uppercase tracking-wide">Árvore B Vazia</h2>
                  <p className="text-xs text-slate-400 max-w-xs mb-6 leading-relaxed">
                     Esta estrutura não possui chaves no momento. Insira chaves manuais ou use as rotinas automáticas de lote.
                  </p>
                  <div className="flex gap-2.5">
                    <button 
                      type="button"
                      onClick={handleInsertRandom} 
                      className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition-all shadow-md shadow-indigo-500/10 cursor-pointer"
                    >
                      Inserir Valor Aleatório
                    </button>
                    <button 
                      type="button"
                      onClick={() => {
                        const nextTree = btree.clone();
                        const actionLogs: string[] = [];
                        [10, 20, 30, 40, 50].forEach(k => nextTree.i(k, actionLogs));
                        updateTree(nextTree, [
                          "Inserido lote inicial ordenado [10, 20, 30, 40, 50] com splits automáticos.",
                          ...actionLogs
                        ]);
                      }} 
                      className="bg-slate-950 hover:bg-slate-850 hover:text-white text-slate-400 border border-slate-800 text-xs font-semibold px-4 py-2.5 rounded-xl transition-all cursor-pointer"
                    >
                      Lote [10-50]
                    </button>
                  </div>
               </div>
            )}

            {/* Bottom tooltip instruction in canvas */}
            <div className="hidden">
               <h5 className="text-[10.5px] font-bold text-slate-300 flex items-center gap-1.5 mb-1 uppercase tracking-wide">
                  
               </h5>
               <p className="text-[10px] text-slate-500 leading-relaxed">
                  Arraste e solte para panear o visor, use o scroll ou botões no topo para zoom. Clique sobre qualquer nó para inspecionar métricas do limite m e d de subfluxo.
               </p>
            </div>

            {/* In-canvas Detailed Node inspector card */}
            <AnimatePresence>
               {selectedNode && (
                 <motion.div
                   initial={{ opacity: 0, scale: 0.95, y: 15 }}
                   animate={{ opacity: 1, scale: 1, y: 0 }}
                   exit={{ opacity: 0, scale: 0.95, y: 15 }}
                   className="absolute right-4 bottom-4 w-80 bg-slate-900 border border-slate-850 rounded-2xl p-4 shadow-2xl backdrop-blur-md z-30 pointer-events-auto text-xs"
                   id="node-inspector"
                 >
                   <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-3">
                     <h4 className="font-bold text-slate-200 flex items-center gap-1.5">
                       <Activity className="size-3.5 text-indigo-400" /> Inspetor Do Nó
                     </h4>
                     <button 
                       type="button"
                       onClick={() => setSelectedNode(null)} 
                       className="text-slate-500 hover:text-white font-bold cursor-pointer"
                     >
                       ✕
                     </button>
                   </div>
                   
                   <div className="space-y-2 text-slate-300">
                     <div className="flex justify-between">
                       <span className="text-slate-500 font-bold uppercase text-[9px] tracking-wider">Tipo de Nó:</span>
                       <span className="font-semibold text-slate-200 uppercase tracking-widest text-[9px] bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                         {selectedNode.l ? "Folha" : "Interno"}
                       </span>
                     </div>
                     <div className="flex justify-between">
                       <span className="text-slate-500 font-bold uppercase text-[9px] tracking-wider">Chaves Contidas:</span>
                       <span className="font-mono font-bold text-indigo-400 bg-slate-950 px-2 py-0.5 rounded border border-slate-800">
                         [ {selectedNode.k.join(", ")} ]
                       </span>
                     </div>
                     <div className="flex justify-between">
                       <span className="text-slate-500 font-bold uppercase text-[9px] tracking-wider">Capacidade:</span>
                       <span>{selectedNode.k.length} de {order - 1} chaves</span>
                     </div>
                     <div className="flex justify-between">
                       <span className="text-slate-500 font-bold uppercase text-[9px] tracking-wider">Limite Mínimo d:</span>
                       <span className="font-mono text-slate-400">{Math.floor((order - 1) / 2)} chaves</span>
                     </div>

                     <div className="pt-2.5 border-t border-slate-850 mt-2.5">
                       <span className="text-[9px] text-slate-500 font-bold block mb-1.5 uppercase tracking-widest">Análise de Subfluxo</span>
                       {selectedNode.k.length === order - 1 ? (
                         <div className="text-[10px] text-rose-300 bg-rose-950/20 border border-rose-900/30 p-2 rounded-xl leading-relaxed">
                           Nó cheio! Qualquer nova chave inserido nesta subárvore desencadeará uma divisão (Split) estrutural de cima para baixo.
                         </div>
                       ) : selectedNode.k.length === Math.floor((order - 1) / 2) && btree.r?.id !== selectedNode.id ? (
                         <div className="text-[10px] text-amber-300 bg-amber-950/20 border border-amber-900/30 p-2 rounded-xl leading-relaxed">
                           Nó no limite mínimo d. O algoritmo de deleção executará empréstimo ou fusão direta no próximo decremento.
                         </div>
                       ) : (
                         <div className="text-[10px] text-emerald-300 bg-emerald-950/20 border border-emerald-900/30 p-2 rounded-xl leading-relaxed">
                           Estável e com integridade normal de B-Tree. Sem riscos iminentes de splits ou merges preventivos.
                         </div>
                       )}
                     </div>
                   </div>
                 </motion.div>
               )}
            </AnimatePresence>
          </div>
        </section>

        {/* Card 3: Execution Log (Bento Card Layout) */}
        <section className="bg-slate-950 border border-slate-800 rounded-3xl p-5 md:p-6 flex flex-col font-mono overflow-hidden shadow-inner min-h-[120px] flex-1" id="log-card">
          <div className="flex items-center justify-between mb-3 border-b border-slate-900/40 pb-2">
            <h2 className="text-xs font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
               <Activity className="size-3.5 text-indigo-500" /> Fluxo de Eventos da Simulação
            </h2>
            <div className="flex items-center gap-4">
              <span className="text-[10px] text-indigo-500 animate-pulse flex items-center gap-1"><span className="size-1.5 rounded-full bg-indigo-500 inline-block"></span> GRAVANDO</span>
              <button 
                type="button"
                onClick={() => setLogs(["Log limpo! Pronto para as próximas operações."])}
                className="text-[10px] text-slate-500 hover:text-slate-200 underline cursor-pointer font-sans"
              >
                Limpar Eventos
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-1.5 text-xs text-slate-300 pr-1 scrollbar-thin scrollbar-thumb-slate-900" id="log-output">
             {logs.map((log, idx) => {
               const timestamp = `22:${String(Math.floor(idx * 7) % 60).padStart(2, '0')}:${String((idx * 13) % 60).padStart(2, '0')}`;
               
               let tagText = "SIMULAÇÃO";
               let tagClass = "text-indigo-400 border border-indigo-950 bg-indigo-950/20";
               let textClass = "text-slate-300";

               if (log.startsWith("🎉") || log.includes("[Sucesso]")) {
                 tagText = "BUSCA";
                 tagClass = "text-emerald-400 border border-emerald-950 bg-emerald-950/20";
                 textClass = "text-emerald-400 font-semibold";
               } else if (log.includes("[Divisão/Split]")) {
                 tagText = "SPLIT";
                 tagClass = "text-rose-400 border border-rose-950 bg-rose-950/20";
                 textClass = "text-rose-300 font-semibold";
               } else if (log.includes("[Fusão/Merge]")) {
                 tagText = "MERGE";
                 tagClass = "text-fuchsia-400 border border-fuchsia-950 bg-fuchsia-950/20";
                 textClass = "text-fuchsia-300 font-semibold";
               } else if (log.includes("[Empréstimo]")) {
                 tagText = "EMPRÉSTIMO";
                 tagClass = "text-violet-400 border border-violet-950 bg-violet-950/20";
                 textClass = "text-violet-300 font-semibold";
               } else if (log.includes("[Remoção]")) {
                 tagText = "DELEÇÃO";
                 tagClass = "text-amber-400 border border-amber-950 bg-amber-950/20";
                 textClass = "text-amber-300";
               } else if (log.includes("⚠️")) {
                 tagText = "AVISO";
                 tagClass = "text-amber-400/80 border border-amber-900/10 bg-amber-900/5";
                 textClass = "text-amber-400/80 italic";
               } else if (log.includes("🔍")) {
                 tagText = "BUSCA";
                 tagClass = "text-cyan-400 border border-cyan-950 bg-cyan-950/20";
                 textClass = "text-cyan-300";
               } else if (log.includes("🔄")) {
                 tagText = "RESET";
                 tagClass = "text-indigo-400 border border-indigo-900/30 bg-indigo-500/5";
                 textClass = "text-indigo-400 font-bold";
               }

               return (
                 <div key={idx} className="flex gap-4 items-start py-0.5" id={`log-item-${idx}`}>
                   <span className="text-slate-600 shrink-0">[{timestamp}]</span>
                   <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${tagClass} uppercase shrink-0`}>
                     {tagText}
                   </span>
                   <span className={`text-[11px] leading-relaxed ${textClass}`}>
                     {log}
                   </span>
                 </div>
               );
             })}
          </div>
        </section>
      </div>

    </div>

      {/* Footer Decorative Section */}
      <footer className="mt-4 flex flex-col sm:flex-row justify-between px-2 text-[10px] text-slate-600 font-bold uppercase tracking-wider gap-2 pb-2">
        <p>Engine Algorítmica: B-Tree v2.4.0-STABLE</p>
        <p>Uso de Memória Estimado: 42KB / 1024KB</p>
        <p>© 2026 AI Studio Educational Tools – Tema Bento Grid</p>
      </footer>
    </div>
  );
}
