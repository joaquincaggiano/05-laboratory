# Laboratorio 5: Guardrails con hooks de LangChain

## Enunciado

**Objetivo:** añadir a un asistente de soporte de facturación tres guardrails como hooks de LangChain: uno que **limpia la entrada**, otro que la **filtra** y otro que **revisa la salida**. Además, hay que registrar en un log cada vez que se activan.

Programa en **Python** o **TypeScript**, a mano o con ayuda de una IA. Lo importante es que entiendas el concepto y cómo funciona.

---

## Actividades a realizar

### 1. Preparación

1. Crear una carpeta `laboratorio-5` e instalar LangChain con su integración de OpenAI y la librería que carga el `.env`:

   - **Python**
     ```bash
     python3 -m venv .venv
     # activar el entorno
     pip install langchain langchain-openai python-dotenv
     ```
   - **TypeScript**
     ```bash
     npm init -y
     npm pkg set type=module
     npm install langchain @langchain/openai dotenv
     npm install --save-dev tsx
     ```

2. Crear el archivo `.env` con tu clave del curso:

   ```env
   OPENAI_API_KEY=<tu clave del curso>
   OPENAI_BASE_URL=https://ai.commitacademy.io/v1
   MODELO=fast
   ```

3. Crear un agente de LangChain con el modelo `fast` del servicio del curso y un *system prompt* de asistente de soporte de facturación. Los guardrails se añaden como **middleware** (consulta la guía de guardrails de LangChain).

> **Importante:** escribe tú los tres middleware.

---

### 2. Lo que tiene que hacer tu asistente

#### 🧹 Limpiar la entrada

Un hook **antes** de llamar al modelo busca emails, teléfonos y números de tarjeta con expresiones regulares y los cambia por una marca antes de que el mensaje salga hacia el proveedor.

| Dato          | Marca        |
| ------------- | ------------ |
| Email         | `[EMAIL]`    |
| Teléfono      | `[TELEFONO]` |
| Tarjeta       | `[TARJETA]`  |

> Debe ser una regla **determinista**.

#### 🚫 No responder a lo que no toca

Un segundo hook **antes** de llamar al modelo pregunta a `fast` si la petición trata de facturación, con una respuesta de **sí o no**.

Si no trata de facturación, el agente termina ahí con un mensaje amable que explica de qué puede ayudar, **sin llegar a la llamada principal**.

#### 🤝 No prometer lo que no puedes cumplir

Un hook **después** del modelo revisa la respuesta. Si promete un **reembolso**, una **devolución** o una **compensación**, la cambia por un mensaje que explica que un agente humano revisará el caso.

> El asistente no tiene autoridad para prometer nada que afecte a dinero.

#### 📋 Monitorización de los middleware

Cada vez que un guardrail actúa, escribe una línea en un registro (por ejemplo, `guardrails.log`) con:

- la **hora**,
- el **guardrail**,
- y **lo que hizo**,

sin copiar los datos personales que encontró.

---

## 📦 Entregable

Un archivo `.zip` que contenga:

- 💻 El **código fuente** y un **README** breve con cómo ejecutarlo.
- 📸 Una **captura** de cada comprobación.
- 📄 El `guardrails.log` de tus pruebas.
- 📄 Un archivo `analisis.md` con:
  - Por qué importa el orden en el que se ejecutan los guardrails.
  - Qué guardrail añadirías si el asistente pudiera ejecutar acciones, como anular una factura.

---

## 🔒 Buenas prácticas

- No incluir el `.env` ni las carpetas de dependencias (`.venv`, `node_modules`) en el `.zip`.
- No mostrar la clave en las capturas.
- Usar datos personales **inventados** en las pruebas, nunca reales.
