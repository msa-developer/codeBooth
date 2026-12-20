import { serve } from "inngest/next";
import { inngest } from "../../../services/inngest.js";

export const { GET, POST, PUT } = serve({ client: inngest, functions: [] });
