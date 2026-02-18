import { calculateSumTool } from "@/tools/calculate_sum";
import { getCurrentTimeTool } from "@/tools/get_current_time";
import { sayHelloTool } from "@/tools/say_hello";

// All registered tools in one place — add new tools here
export const tools = [
  calculateSumTool,
  sayHelloTool,
  getCurrentTimeTool,
] as const;
export const toolMap = Object.fromEntries(tools.map((t) => [t.name, t]));

// MCP server logic that can be used directly
export async function listTools() {
  return {
    tools: tools.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.schema,
    })),
  };
}

export async function callTool(name: string, args: any) {
  const tool = toolMap[name];
  if (!tool) {
    throw new Error(`Tool not found: ${name}`);
  }

  const parsed = tool.schema.safeParse(args);
  if (!parsed.success) {
    throw new Error("Invalid params");
  }

  return await tool.resolver(parsed.data as never);
}
