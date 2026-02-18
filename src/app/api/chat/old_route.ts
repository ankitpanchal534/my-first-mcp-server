import { tools } from "@/lib/mcp-utils";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { NextRequest, NextResponse } from "next/server";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);
const MCP_URL = process.env.BASE_URL + "/api/mcp";

export async function POST(req: NextRequest) {
  try {
    const { messages } = await req.json();

    /* ------------------------------
       2️⃣ Convert MCP Tools → Gemini Format
    --------------------------------*/
    const geminiTools = [
      {
        functionDeclarations: tools.map((tool: any) => ({
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters,
        })),
      },
    ];

    /* ------------------------------
       3️⃣ Initialize Gemini
    --------------------------------*/
    const formattedMessages = messages.map((m: any) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.text }],
    }));

    // Ensure first message is user (Gemini requirement)
    if (formattedMessages.length > 0 && formattedMessages[0].role !== "user") {
      formattedMessages.shift();
    }

    // Separate history & last message
    const history = formattedMessages.slice(0, -1);
    const latestMessage = formattedMessages.at(-1);

    const model = genAI.getGenerativeModel({
      model: "gemini-3-flash-preview",
      tools: geminiTools,
    });

    const chat = model.startChat({ history });

    let result = await chat.sendMessage(latestMessage?.parts?.[0]?.text || "");

    let response = result.response;
    // const model = genAI.getGenerativeModel({
    //   model: "gemini-1.5-pro",
    //   tools: geminiTools,
    // });

    // const chat = model.startChat({
    //   history: messages.map((m: any) => ({
    //     role: m.role === "assistant" ? "model" : "user",
    //     parts: [{ text: m.text }],
    //   })),
    // });

    // let result = await chat.sendMessage(messages.at(-1).text);
    // let response = result.response;

    /* ------------------------------
       4️⃣ Tool Execution Loop (Agent Mode)
    --------------------------------*/
    while (response.functionCalls()?.length) {
      const call = response?.functionCalls?.()?.[0];
      console.log("call", call);

      // Call MCP server
      const mcpResponse = await fetch(MCP_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: {
            name: call?.name,
            arguments: call?.args || {},
          },
        }),
      });

      const mcpData = await mcpResponse.json();

      if (mcpData.error) {
        throw new Error(mcpData.error.message);
      }

      // Send tool result back to Gemini
      const next = await chat.sendMessage([
        {
          functionResponse: {
            name: call?.name || "",
            response: mcpData.result,
          },
        },
      ]);

      response = next.response;
    }

    /* ------------------------------
       5️⃣ Final Natural Response
    --------------------------------*/
    return NextResponse.json({
      text: response.text(),
    });
  } catch (error: any) {
    console.error("Gemini + MCP Error:", error);

    return NextResponse.json({
      error: error.message || "Internal server error",
    });
  }
}
