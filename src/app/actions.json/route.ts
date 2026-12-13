import { actionJson, actionOptions } from "@/lib/actions";

/** Lets Blink clients unfurl any /token/<mint> link into the exit-grade Blink. */
export function GET() {
  return actionJson({
    rules: [
      { pathPattern: "/token/*", apiPath: "/api/actions/exit/*" },
      { pathPattern: "/api/actions/**", apiPath: "/api/actions/**" },
    ],
  });
}

export const OPTIONS = actionOptions;
