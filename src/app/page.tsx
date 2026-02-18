"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./page.module.css";
import { puter } from "@heyputer/puter.js";
import { tools } from "@/lib/mcp-utils";

/**
 * Transforms your local tool definitions into Puter-compatible tool objects.
 */
const transformToolsForPuter = (localTools: any[]) => {
  return localTools.map((tool) => {
    // 1. Get properties from your schema
    // If your schema is a Zod object, you might need tool.schema.shape
    // If it's a plain object, use tool.schema.properties
    const rawProps = tool.schema?.properties || tool.schema?.shape || {};

    const cleanProps: Record<string, any> = {};

    // 2. Ensure every property has a valid JSON Schema type
    Object.entries(rawProps).forEach(([key, value]: [string, any]) => {
      cleanProps[key] = {
        // If 'value.type' is missing, default to 'string' or infer it
        type: value.type || "string",
        description: value.description || "",
      };

      // OpenAI Strict Mode doesn't like 'optional' fields
      // All properties in 'properties' must be in 'required'
    });

    return {
      type: "function",
      function: {
        name: tool.name,
        description: tool.description,
        parameters: {
          type: "object",
          properties: cleanProps,
          // In 'strict' mode, ALL properties must be listed as required
          required: Object.keys(cleanProps),
          additionalProperties: false,
        },
        strict: true,
      },
    };
  });
};

/**
 * Basic helper if you are using Zod schemas
 * (Requires 'zod-to-json-schema' or manual mapping)
 */
const transformZodToProperties = (zodSchema: any) => {
  // This is a placeholder; if your 'schema' is already JSON,
  // you can just use tool.schema directly.
  return zodSchema.properties;
};

interface Message {
  id: number;
  role: "user" | "assistant";
  text: string;
  loading?: boolean;
}

let msgId = 0;
const nextId = () => ++msgId;

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 0,
      role: "assistant",
      text: "Hey! I'm your MCP assistant powered by FREE Gemini (Puter). Ask me to calculate something!",
    },
  ]);

  const [input, setInput] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const isLoading = messages.some((m) => m.loading);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const send = async () => {
    const text = input.trim();
    if (!text || isLoading) return;

    setInput("");
    const userMsg: Message = { id: nextId(), role: "user", text };
    const loadingMsg: Message = {
      id: nextId(),
      role: "assistant",
      text: "",
      loading: true,
    };

    // 1. Maintain a proper messages array for Puter.js
    const chatMessages = [
      ...messages.map((m) => ({ role: m.role, content: m.text })),
      { role: "user", content: text },
    ];
    setMessages((prev) => [...prev, userMsg, loadingMsg]);
    const all_tools = transformToolsForPuter(tools as any);
    try {
      while (true) {
        // 2. Pass 'tools' in the options object and use the full messages array
        const response = await puter.ai.chat(chatMessages, {
          model: "gpt-4o",
          tools: all_tools,
        });

        const message: any = response.message;

        // 3. Check for native tool calls instead of manual JSON parsing
        if (message.tool_calls && message.tool_calls.length > 0) {
          // Add the assistant's tool call request to the history
          chatMessages.push(message);

          for (const toolCall of message.tool_calls) {
            // 4. Call your MCP backend
            const mcpResponse = await fetch("/api/mcp", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                jsonrpc: "2.0",
                id: 1,
                method: "tools/call",
                params: {
                  name: toolCall.function.name,
                  arguments: JSON.parse(toolCall.function.arguments),
                },
              }),
            });

            const mcpData = await mcpResponse.json();
            console.log("mcpData", mcpData);
            if (mcpData.error) throw new Error(mcpData.error.message);

            // --- MODIFICATION START ---

            // 2. Extract the actual text from your MCP response structure
            // Based on your previous snippet: { content: [{ type: "text", text: "..." }] }
            const rawText =
              mcpData.result.content?.[0]?.text ||
              JSON.stringify(mcpData.result);

            // 3. Update the UI directly with the MCP result
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === loadingMsg.id
                  ? { ...msg, text: rawText, loading: false }
                  : msg,
              ),
            );

            // 4. BREAK EVERYTHING to stop the AI from generating its own version
            return;

            // --- MODIFICATION END ---
            // // 5. Push the tool result back into the history with role: "tool"
            // chatMessages.push({
            //   role: "tool",
            //   tool_call_id: toolCall.id,
            //   content: JSON.stringify(mcpData.result),
            // });
          }
          // Continue the loop to let the AI process the tool results
          continue;
        }

        // 6. Final assistant response (no more tool calls)
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === loadingMsg.id
              ? { ...msg, text: message.content, loading: false }
              : msg,
          ),
        );
        break;
      }
    } catch (error: any) {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === loadingMsg.id
            ? { ...msg, text: error.message || "Error", loading: false }
            : msg,
        ),
      );
    }
  };

  return (
    <div className={styles.chatRoot}>
      <header className={styles.chatHeader}>
        <div className={styles.headerLeft}>
          <div className={styles.avatar}>⚡</div>
          <div>
            <div className={styles.headerName}>MCP Assistant</div>
            <div className={styles.headerStatus}>
              <span className={styles.dot} /> Online
            </div>
          </div>
        </div>
      </header>

      <div className={styles.messages}>
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`${styles.msgRow} ${
              msg.role === "user" ? styles.userRow : styles.assistantRow
            }`}
          >
            {msg.role === "assistant" && (
              <div className={styles.msgAvatar}>⚡</div>
            )}
            <div
              className={`${styles.bubble} ${
                msg.role === "user" ? styles.userBubble : styles.assistantBubble
              }`}
            >
              {msg.loading ? (
                <span className={styles.typing}>
                  <span />
                  <span />
                  <span />
                </span>
              ) : (
                msg.text
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className={styles.inputBar}>
        <input
          ref={inputRef}
          className={styles.chatInput}
          placeholder="Ask me something..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && send()}
          autoFocus
        />
        <button
          className={styles.sendBtn}
          onClick={send}
          disabled={isLoading || !input.trim()}
        >
          ↑
        </button>
      </div>
    </div>
  );
}
