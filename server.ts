import express from "express";
import path from "path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "2mb" }));

  // API Route: Translates/compiles C++ code into B-Tree operations using Gemini
  app.post("/api/parse-cpp", async (req, res) => {
    try {
      const { code } = req.body;
      if (!code || typeof code !== "string" || code.trim() === "") {
        return res.status(400).json({ error: "Por favor, digite ou envie um código C++ válido." });
      }

      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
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
