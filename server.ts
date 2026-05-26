import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";

dotenv.config();

// Fallback local C++ parser using regex and static analysis
function fallbackParseCpp(code: string): { order: number; operations: { type: "insert" | "delete"; value: number }[] } | null {
  try {
    // 1. Detect B-Tree instance variable and its order/degree (m)
    // Matches stack: A a(4); BTree t(3); A btree(5);
    const orderRegex = /\b(BTree|A)\s+(\w+)\s*\(\s*(\d+)\s*\)/i;
    const orderMatch = code.match(orderRegex);
    let order = 4; // Default order
    let treeVar = "t"; // Default variable name
    if (orderMatch) {
      treeVar = orderMatch[2];
      order = parseInt(orderMatch[3]);
    } else {
      // Matches pointer: BTree* t = new BTree(4); A* a = new A(4);
      const ptrRegex = /\b(BTree|A)\s*\*\s*(\w+)\s*=\s*new\s+\1\s*\(\s*(\d+)\s*\)/i;
      const ptrMatch = code.match(ptrRegex);
      if (ptrMatch) {
        treeVar = ptrMatch[2];
        order = parseInt(ptrMatch[3]);
      }
    }

    const operations: { type: "insert" | "delete"; value: number }[] = [];

    // 2. Identify static arrays or vectors in the code
    const arrays: { [key: string]: number[] } = {};
    
    // Match arrays: int d[] = {10, 20, 30}; or int d[6] = {10, 20};
    const intArrayRegex = /\b(?:int|double|float)\s+(\w+)\s*(?:\[\s*\d*\s*\])\s*=\s*\{([^}]+)\}/g;
    let arrayMatch;
    while ((arrayMatch = intArrayRegex.exec(code)) !== null) {
      const name = arrayMatch[1];
      const values = arrayMatch[2].split(",").map(v => parseInt(v.trim())).filter(v => !isNaN(v));
      arrays[name] = values;
    }

    // Match vectors: vector<int> d = {10, 20, 30}; or vector<int> d({10, 20});
    const vectorRegex = /\bvector\s*<\s*int\s*>\s+(\w+)\s*(?:=\s*)?\{([^}]+)\}/g;
    let vectorMatch;
    while ((vectorMatch = vectorRegex.exec(code)) !== null) {
      const name = vectorMatch[1];
      const values = vectorMatch[2].split(",").map(v => parseInt(v.trim())).filter(v => !isNaN(v));
      arrays[name] = values;
    }

    // 3. Process loops that perform array/vector insertions
    // e.g. for (int i = 0; i < 6; i++) { a.i(d[i]); }
    const loopRegex = /for\s*\(\s*int\s+(\w+)\s*=\s*0\s*;\s*\1\s*<\s*(\d+|\w+(?:\.size\(\)|\.length\(\))?)\s*;\s*(?:\1\+\+|\+\+\1)\s*\)\s*\{?([^}]+)\}?/g;
    let loopMatch;
    let processedLoop = false;
    while ((loopMatch = loopRegex.exec(code)) !== null) {
      const idxVar = loopMatch[1];
      const limitStr = loopMatch[2];
      const body = loopMatch[3];

      // Check if body calls insert on our treeVar using an array/vector index
      const insertCallRegex = new RegExp(`\\b${treeVar}\\.(i|insert|insertKey)\\s*\\(\\s*(\\w+)\\s*\\[\\s*${idxVar}\\s*\\]\\s*\\)`);
      const insertCallMatch = body.match(insertCallRegex);
      if (insertCallMatch) {
        const arrName = insertCallMatch[2];
        if (arrays[arrName]) {
          let limit = arrays[arrName].length;
          if (/^\d+$/.test(limitStr)) {
            limit = Math.min(limit, parseInt(limitStr));
          }
          for (let k = 0; k < limit; k++) {
            operations.push({ type: "insert", value: arrays[arrName][k] });
          }
          processedLoop = true;
        }
      }
    }

    // 4. Match standalone operations (skipping loop-indexed lines if already processed)
    const lines = code.split("\n");
    for (const line of lines) {
      if (processedLoop && (line.includes("[") || line.includes("for"))) {
        continue;
      }

      // Standalone insert: t.insert(10) or a.i(20)
      const insertRegex = new RegExp(`\\b${treeVar}\\.(i|insert|insertKey)\\s*\\(\\s*(\\d+)\\s*\\)`);
      const insertMatch = line.match(insertRegex);
      if (insertMatch) {
        operations.push({ type: "insert", value: parseInt(insertMatch[2]) });
      }

      // Standalone delete: t.remove(10) or a.removeKey(20) or t.del(5) or a.d(5)
      const deleteRegex = new RegExp(`\\b${treeVar}\\.(remove|deleteKey|removeKey|del|d)\\s*\\(\\s*(\\d+)\\s*\\)`);
      const deleteMatch = line.match(deleteRegex);
      if (deleteMatch) {
        operations.push({ type: "delete", value: parseInt(deleteMatch[2]) });
      }
    }

    if (operations.length > 0) {
      return { order, operations };
    }
    return null;
  } catch (e) {
    console.error("[Parser Fallback] Erro ao analisar localmente:", e);
    return null;
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "2mb" }));

  // API Route: Translates/compiles C++ code into B-Tree operations using Gemini
  app.post("/api/parse-cpp", async (req, res) => {
    const { code } = req.body;
    try {
      if (!code || typeof code !== "string" || code.trim() === "") {
        return res.status(400).json({ error: "Por favor, digite ou envie um código C++ válido." });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey || apiKey === "MY_GEMINI_API_KEY" || apiKey.trim() === "") {
        // Run fallback local parser
        const localResult = fallbackParseCpp(code);
        if (localResult) {
          console.log("[Compiler Fallback] Gemini API Key ausente. C++ analisado localmente com sucesso.");
          return res.json(localResult);
        }
        return res.status(503).json({
          error: "A chave API do Gemini (GEMINI_API_KEY) não está configurada no servidor. Por favor, adicione-a em Configurações > Segredos."
        });
      }

      // Initialize the Gemini Client following system-guidelines (User-Agent header is set for telemetry)
      const ai = new GoogleGenAI({
        apiKey: apiKey,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          }
        }
      });

      const prompt = `Analise o seguinte código C++ de uma Árvore B (B-Tree). Extraia a ordem da árvore (parâmetro 'm' ou 't' do construtor, ex: m=4 por padrão) e a sequência histórica de operações de inserção e remoção/deleção nesta estrutura de forma cronológica consecutiva.

Código C++ submetido pelo usuário:
\`\`\`cpp
${code}
\`\`\`

Retorne um JSON de acordo com o esquema definido.`;

      const response = await ai.models.generateContent({
        model: "gemini-3.5-flash",
        contents: prompt,
        config: {
          systemInstruction: "Você é um compilador e analisador experto em algoritmos do C++. Analise detalhadamente o fluxo do código (normalmente em main() ou funções auxiliares) que insere chaves (geralmente métodos como insert, i, insertKey, push) ou remove chaves (geralmente métodos como remove, del, deleteKey, removeKey) em uma Árvore B. Mapeie a ordem detectada (grau máximo m ou m-ário, que é de 2 a 7. Sendo 2 a representação de uma árvore binária / BST. Se não conseguir detectar ou utilizar o parâmetro mínimo t, use m=4) e retorne a lista exata de inserções/remoções na ordem exata em que ocorrem na execução lógica das funções.",
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              order: {
                type: Type.INTEGER,
                description: "Grau máximo ou ordem 'm' da Árvore B (deve ser entre 2 e 7. O padrão recomendado é 4)"
              },
              operations: {
                type: Type.ARRAY,
                description: "Sequência consecutiva de operações extraídas na ordem de chamada",
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: {
                      type: Type.STRING,
                      description: "Tipo da operação, estritamente: 'insert' ou 'delete'"
                    },
                    value: {
                      type: Type.INTEGER,
                      description: "A chave numérica inteira que está sendo manipulada"
                    }
                  },
                  required: ["type", "value"]
                }
              }
            },
            required: ["order", "operations"]
          }
        }
      });

      const responseText = response.text;
      if (!responseText) {
        throw new Error("Resposta de compilação vazia do Gemini.");
      }

      const parsedPayload = JSON.parse(responseText.trim());
      res.json(parsedPayload);
    } catch (err: any) {
      console.error("Erro no processamento do compilador C++:", err);
      // Run fallback local parser as a backup on exception
      if (code) {
        const localResult = fallbackParseCpp(code);
        if (localResult) {
          console.log("[Compiler Fallback] Recuperado após falha na API Gemini. C++ analisado localmente.");
          return res.json(localResult);
        }
      }
      res.status(500).json({
        error: "Falha ao compilar e analisar o código C++. Verifique se ele contém chamadas de inserção/exclusão compreensíveis.",
        detail: err.message
      });
    }
  });

  // Mount Vite development middleware OR serve built static assets
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Fullstack] Servidor ativo em http://0.0.0.0:${PORT}`);
  });
}

startServer();
