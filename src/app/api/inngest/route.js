import { serve } from "inngest/next";
import { inngest } from "@/services/inngest";

export const { GET, POST, PUT } = serve({ client: inngest, functions: [] });
