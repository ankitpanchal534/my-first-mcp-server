import { z } from "zod";

const sayHelloSchema = z.object({
    name: z.string().describe("The name of the user"),
});

export const sayHelloTool = {
    name: "say_hello",
    description: "Say hello to the user",
    schema: sayHelloSchema,
    resolver: async ({ name }: { name: string }) => {
        return {
            content: [
                {
                    type: "text" as const,
                    text: `Hello ${name}, Happy Coding! -- this response was returned from local mcp.`,
                },
            ],
        };
    },
};