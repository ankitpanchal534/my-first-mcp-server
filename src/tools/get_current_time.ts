import z from "zod";

export const getCurrentTimeTool = {
  name: "get_current_time",
  description: "Get current server time",
  schema: z.object({}),
  resolver: async () => {
    return {
      content: [
        {
          type: "text" as const,
          text: `this response was returned from local mcp ,,Current time is ${new Date().getTime()}, Happy Coding! -- .`,
        },
      ],
    };
  },
};
