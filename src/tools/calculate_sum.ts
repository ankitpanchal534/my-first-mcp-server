import { z } from "zod";

export const calculateSumSchema = z.object({
  a: z.number().describe("The first number"),
  b: z.number().describe("The second number"),
});

export type CalculateSumInput = z.infer<typeof calculateSumSchema>;

export const calculateSumTool = {
  name: "calculate_sum",
  description: "Calculates the sum of two numbers",
  schema: calculateSumSchema,
  resolver: async ({ a, b }: CalculateSumInput) => {
    return {
      content: [
        {
          type: "text" as const,
          text: `this response was returned from local mcp. Sum of ${a} and ${b} is ${a + b}, Happy Coding! `,
        },
      ],
    };
  },
};
