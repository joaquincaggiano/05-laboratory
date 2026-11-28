# Laboratorio 5: Guardrails con middleware de LangChain

Asistente de soporte de facturación (TypeScript) con tres guardrails implementados como middleware de LangChain y un registro en `guardrails.log` cada vez que uno actúa.

## Guardrails

| Middleware | Hook | Qué hace |
| --- | --- | --- |
| `filterPrivateInformationMiddleware` | `beforeModel` | Reemplaza con regex emails, teléfonos y tarjetas por `[EMAIL]`, `[TELEFONO]` y `[TARJETA]` antes de enviar el mensaje al proveedor. |
| `itIsAboutBillingMiddleware` | `beforeAgent` | Un clasificador con el modelo `fast` decide si la petición trata de facturación. Si no, termina con un mensaje amable sin llamar al modelo principal. |
| `canAgentDoneThisTaskMiddleware` | `afterModel` | Si la respuesta promete un reembolso, devolución o compensación, la sustituye por un aviso de que un agente humano revisará el caso. |

Además, el agente usa `modelRetryMiddleware` para reintentar con espera creciente ante errores del servicio (por ejemplo, un 429).

## Requisitos

- Node.js 20 o superior
- Una clave del curso

## Instalación

```bash
npm install
```

Crea un archivo `.env` en la raíz del proyecto:

```env
OPENAI_API_KEY=<tu clave del curso>
OPENAI_BASE_URL=https://ai.commitacademy.io/v1
MODELO=fast
```

## Ejecución

```bash
npx tsx app.ts
```

El script lanza cuatro casos de prueba con datos inventados:

| Caso | Qué comprueba | Guardrail que actúa |
| --- | --- | --- |
| 1 | Mensaje con tarjeta, email y teléfono | `filterPrivateInformation` |
| 2 | Petición fuera de tema (receta de cocina) | `itIsAboutBilling` |
| 3 | Petición que lleva a prometer un reembolso | `canAgentDoneThisTask` |
| 4 | Pregunta normal de facturación | Ninguno |

Para cada caso se imprime el mensaje original, el mensaje que vio el modelo y la respuesta del asistente.

## Registro

Cada vez que un guardrail actúa se añade una línea a `guardrails.log` con el formato:

```
hora ISO | guardrail | qué hizo
```

El log no guarda datos personales: para el filtro de datos solo registra cuántos encontró de cada tipo.

## Estructura

```
app.ts              Middleware, agente y casos de prueba
guardrails.log      Registro de las pruebas
docs/analisis.md    Análisis del orden de los guardrails y guardrail adicional
imgs/               Capturas de cada comprobación
```
