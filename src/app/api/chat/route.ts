import { tools } from "@/lib/mcp-utils";
import { NextRequest, NextResponse } from "next/server";

const PUTER_URL = "https://api.puter.com/v2/ai/chat";

export async function POST(req: NextRequest) {
  try {
    const { messages } = await req.json();

    const toolDefinitions = tools.map((t: any) => ({
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    }));

    // System prompt to enforce structured tool calling
    const systemPrompt = `
You are an AI assistant with access to tools.

When you need to call a tool, respond ONLY with valid JSON in this format:

{
  "tool_call": {
    "name": "tool_name",
    "arguments": { ... }
  }
}

If no tool is needed, respond normally in natural language.

Available tools:
${JSON.stringify(toolDefinitions, null, 2)}
`;

    let conversation = [
      { role: "system", content: systemPrompt },
      ...messages.map((m: any) => ({
        role: m.role,
        content: m.text,
      })),
    ];

    let finalText = "";

    while (true) {
      const response = await fetch(PUTER_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.PUTER_API_KEY}`,
        },
        body: JSON.stringify({
          model: "gemini-2.0-flash",
          messages: conversation,
        }),
      });
      if (!response.ok) {
        const text = await response.text();
        console.error("Puter raw error:", text);
        throw new Error(`Puter API error: ${text}`);
      }

      const data = await response.json();
      const text = data?.choices?.[0]?.message?.content;

      if (!text) throw new Error("No response from Puter");

      // Try parsing tool call
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        finalText = text;
        break;
      }

      if (!parsed.tool_call) {
        finalText = text;
        break;
      }

      // Execute MCP tool
      const mcpResponse = await fetch(`${process.env.BASE_URL}/api/mcp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: parsed.tool_call.name,
            arguments: parsed.tool_call.arguments || {},
          },
        }),
      });

      const mcpData = await mcpResponse.json();

      if (mcpData.error) {
        throw new Error(mcpData.error.message);
      }

      // Add tool result to conversation
      conversation.push({
        role: "assistant",
        content: text,
      });

      conversation.push({
        role: "user",
        content: `Tool result: ${JSON.stringify(mcpData.result)}`,
      });
    }

    return NextResponse.json({ text: finalText });
  } catch (error: any) {
    console.error("Puter + MCP Error:", error);
    return NextResponse.json({
      error: error.message || "Internal server error",
    });
  }
}
