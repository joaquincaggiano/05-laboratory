# Análisis

## 1. Por qué importa el orden en el que se ejecutan los guardrails

Importa el orden porque cada llamada al modelo envía el texto que escribió el usuario, entonces ese proveedor podría almacenar estos datos sensibles. Esto tiene que ir antes de la llamada al modelo de verificación de facturas y de la llamada principal, porque sino esos modelos hubieran enviado los datos sensibles.

También para resguardarnos de gastar dinero, si el guardrail encuentra la irregularidad por la que esta creado corta todo el proceso y no se siguen gastando tokens.

## 2. Qué guardrail añadirías si el asistente pudiera ejecutar acciones, como anular una factura

Añadiría un **human-in-the-loop** que leí que tiene Langchain, así para estas acciones de sumo cuidado tienen la intervención de una persona.

Podríamos añadir permisos de comprobación, de si la factura que están tratando es de verdad de esa persona.
