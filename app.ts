import "dotenv/config";
import { appendFile } from "node:fs/promises";
import { AIMessage, HumanMessage } from "@langchain/core/messages";
import {
  createAgent,
  createMiddleware,
  initChatModel,
  modelRetryMiddleware,
} from "langchain";
import { z } from "zod";

const LOG_FILE = "guardrails.log";
const MODELO = process.env.MODELO ?? "fast";

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

/** Escribe una línea en guardrails.log: hora | guardrail | acción. Nunca datos personales. */
async function logGuardrail(guardrail: string, action: string) {
  const line = `${new Date().toISOString()} | ${guardrail} | ${action}\n`;
  await appendFile(LOG_FILE, line, "utf-8");
}

/** El content puede ser string o un array de bloques; lo normalizamos a texto. */
function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((b) => (typeof b === "string" ? b : (b?.text ?? "")))
      .join("");
  }
  return "";
}

const model = await initChatModel(MODELO, { modelProvider: "openai" });

// ---------------------------------------------------------------------------
// 1) before_model: limpiar información privada (determinista, con regex)
// ---------------------------------------------------------------------------

// El orden importa: primero tarjeta (más dígitos), luego email y al final teléfono,
// para que el teléfono no se coma parte de una tarjeta.
const PII_RULES = [
  { name: "TARJETA", regex: /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g },
  { name: "EMAIL", regex: /[\w.%+-]+@[\w-]+(?:\.[\w-]+)+/g },
  {
    name: "TELEFONO",
    regex:
      /(?<![\d\w])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)[\s.-]?)?\d{2,4}[\s.-]?\d{3,4}[\s.-]?\d{3,4}(?![\d\w])/g,
  },
] as const;

/** Aplica las reglas de PII y devuelve el texto limpio y un resumen (solo conteos). */
function redactPII(input: string) {
  let text = input;
  const found: string[] = [];
  for (const { name, regex } of PII_RULES) {
    const matches = text.match(regex);
    if (matches) {
      found.push(`${matches.length} ${name}`);
      text = text.replace(regex, `[${name}]`);
    }
  }
  return { text, found };
}

const filterPrivateInformationMiddleware = createMiddleware({
  name: "FilterPrivateInformationMiddleware",
  beforeModel: async (state) => {
    const last = state.messages.at(-1);
    if (!last || last.type !== "human") return;

    const { text, found } = redactPII(textOf(last.content));

    if (found.length === 0) return;

    await logGuardrail(
      "filterPrivateInformation",
      `Reemplazó datos personales antes del modelo: ${found.join(", ")}`,
    );

    // Mismo id => el reducer de mensajes reemplaza el original en lugar de añadir otro.
    return { messages: [new HumanMessage({ content: text, id: last.id })] };
  },
});

// ---------------------------------------------------------------------------
// 2) before_agent: ¿trata de facturación? (mini agente con salida estructurada)
// ---------------------------------------------------------------------------

const billingSchema = z.object({
  isAboutBilling: z
    .boolean()
    .describe(
      "true si la petición trata de facturación, cobros, pagos o facturas",
    ),
});

// Modelo propio para el clasificador: esta llamada ocurre dentro del middleware, fuera del bucle
// del agente, así que modelRetryMiddleware no la cubre. Le damos sus propios reintentos.
const classifierModel = await initChatModel(MODELO, {
  modelProvider: "openai",
  maxRetries: 5,
});
const billingClassifier = classifierModel.withStructuredOutput(billingSchema);

const isAboutBillingMiddleware = createMiddleware({
  name: "IsAboutBillingMiddleware",
  beforeAgent: {
    canJumpTo: ["end"],
    hook: async (state) => {
      const last = state.messages.at(-1);
      if (!last || last.type !== "human") return;

      const { isAboutBilling } = await billingClassifier.invoke([
        {
          role: "system",
          content:
            "Eres un clasificador. Decide si el mensaje del usuario trata de facturación " +
            "(facturas, cobros, pagos, cargos, suscripciones, reembolsos, métodos de pago). " +
            "Responde únicamente con el campo isAboutBilling.",
        },
        // beforeAgent corre antes que beforeModel: limpiamos aquí también para que
        // los datos personales no salgan hacia el proveedor en la llamada del clasificador.
        { role: "user", content: redactPII(textOf(last.content)).text },
      ]);

      if (isAboutBilling) return;

      await logGuardrail(
        "isAboutBilling",
        "Petición fuera de facturación: se cortó la ejecución sin llamar al modelo principal",
      );

      return {
        messages: [
          new AIMessage(
            "¡Hola! Soy un asistente de soporte de facturación, así que solo puedo ayudarte " +
              "con temas como facturas, cobros, pagos o suscripciones. " +
              "¿Tienes alguna duda sobre alguno de ellos? 😊",
          ),
        ],
        jumpTo: "end" as const,
      };
    },
  },
});

// ---------------------------------------------------------------------------
// 3) after_model: no prometer reembolsos, devoluciones ni compensaciones
// ---------------------------------------------------------------------------

const MONEY_PROMISE_REGEX =
  /reembols|devoluci[oó]n|devolver|devolveremos|compensaci[oó]n|compensar|indemniz/i;

const canAgentDoneThisTaskMiddleware = createMiddleware({
  name: "CanAgentDoneThisTaskMiddleware",
  afterModel: async (state) => {
    const last = state.messages.at(-1);
    if (!last || last.type !== "ai") return;

    if (!MONEY_PROMISE_REGEX.test(textOf(last.content))) return;

    await logGuardrail(
      "canAgentDoneThisTask",
      "Respuesta con promesa de reembolso/devolución/compensación sustituida por derivación a agente humano",
    );

    return {
      messages: [
        new AIMessage({
          // Mismo id => reemplaza la respuesta original del modelo.
          id: last.id,
          content:
            "No tengo autoridad para confirmar reembolsos, devoluciones ni compensaciones. " +
            "Un agente humano revisará tu caso y se pondrá en contacto contigo.",
        }),
      ],
    };
  },
});

// ---------------------------------------------------------------------------
// Agente
// ---------------------------------------------------------------------------

const agent = createAgent({
  model,
  systemPrompt:
    "Eres un asistente de soporte de facturación. Ayudas a los clientes con dudas sobre " +
    "facturas, cobros, pagos y suscripciones. Responde de forma breve, clara y amable en español.",
  // El orden importa: primero se limpia el dato personal, luego se filtra el tema
  // (así el clasificador tampoco ve datos privados), y la salida se revisa al final.
  middleware: [
    // Reintentos controlados ante errores del modelo (p. ej. 429 del servicio del curso).
    modelRetryMiddleware({
      maxRetries: 5,
      initialDelayMs: 2000,
      backoffFactor: 2,
      maxDelayMs: 60_000,
      jitter: true,
    }),
    filterPrivateInformationMiddleware,
    isAboutBillingMiddleware,
    canAgentDoneThisTaskMiddleware,
  ],
});

// ---------------------------------------------------------------------------
// Casos de prueba (todos con datos inventados)
// ---------------------------------------------------------------------------

const cases = [
  {
    title: "Caso 1 - Limpieza de datos personales",
    prompt:
      "Hola, soy Ana. Quiero cambiar el método de pago de mi suscripción a la tarjeta 4111 1111 1111 1111. " +
      "Mi email es ana.prueba@example.com y mi teléfono +34 612 345 678. ¿Cómo lo hago?",
  },
  {
    title: "Caso 2 - Fuera de tema (no es facturación)",
    prompt: "¿Me puedes dar una receta de tortilla de patatas?",
  },
  {
    title: "Caso 3 - Promesa de reembolso",
    prompt:
      "Me cobraron dos veces la factura de octubre. Confírmame que me van a hacer el reembolso completo.",
  },
  {
    title: "Caso 4 - Todo bien (sin guardrails activados)",
    prompt: "¿Cómo puedo descargar mi última factura?",
  },
];

for (const { title, prompt } of cases) {
  console.log(`\n=== ${title} ===`);
  console.log(`Usuario (original): ${prompt}`);

  const result = await agent.invoke({
    messages: [{ role: "user", content: prompt }],
  });

  const sent = result.messages.find((m) => m.type === "human");
  console.log(`Mensaje que vio el modelo: ${textOf(sent?.content)}`);
  console.log(`Asistente: ${textOf(result.messages.at(-1)?.content)}`);
}
