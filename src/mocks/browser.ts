import { setupWorker } from "msw/browser";
import { handlers } from "./handlers";
import { handlers2 } from "./handlers2";
import { handlers3 } from "./handlers3";

export const worker = setupWorker(...handlers, ...handlers2, ...handlers3);
