import { listTools, callTool } from "@/lib/mcp-utils";
import { NextRequest, NextResponse } from "next/server";

// JSON-RPC response helpers
type JsonRpcId = number | string | null;
const ok = (id: JsonRpcId, result: unknown) => ({ jsonrpc: "2.0", id, result });
const err = (id: JsonRpcId, code: number, message: string) => ({
  jsonrpc: "2.0",
  id,
  error: { code, message },
});

export async function POST(req: NextRequest) {
  try {
    const { method, params, id } = await req.json();

    if (method === "tools/list") {
      const result = await listTools();
      return NextResponse.json(ok(id, result));
    }

    if (method === "tools/call") {
      const result = await callTool(params?.name, params?.arguments ?? {});
      return NextResponse.json(ok(id, result));
    }

    return NextResponse.json(err(id, -32601, `Method not found: ${method}`));
  } catch (error: any) {
    console.error("MCP Error:", error);
    const errorMessage = error.message || "Internal server error";
    const errorCode = error.message?.includes("not found") ? -32601 : -32602;
    return NextResponse.json(err(null, errorCode, errorMessage));
  }
}
