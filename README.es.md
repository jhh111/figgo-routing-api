# Figgo Routing API para optimizar rutas de reparto

[English](README.md) · [Probar el simulador](https://routing.figgoapp.com/?src=github&split=60#playground) · [Documentación](https://routing.figgoapp.com/developers.html?lang=es) · [OpenAPI](https://routing.figgoapp.com/openapi.json)

Figgo Routing distribuye pedidos entre conductores y ordena las recolecciones y entregas. Envías coordenadas, horarios y límites de carga. Recibes la secuencia de paradas por conductor, la distancia estimada y una revisión de los horarios. Puedes integrar el servicio en un ERP o crear una herramienta para planear el reparto de una tienda.

## Prueba cinco pedidos sin crear una cuenta

Usa Node.js 22 o posterior. El ejemplo envía puntos ficticios al servidor MCP de Figgo. No requiere instalar paquetes, registrar un correo ni agregar una tarjeta.

```sh
git clone https://github.com/jhh111/figgo-routing-api.git
cd figgo-routing-api
node skills/figgo-routing/scripts/preview.mjs
```

Si prefieres Python 3.10 o posterior, ejecuta `python3 examples/preview.py` desde la misma carpeta.

| Conductor | Reparto | Recorrido | Distancia en línea recta |
| --- | ---: | --- | ---: |
| A | 60 % | Recoge el pedido 1 y entrega 1, 2 y 3 | 3.336 km |
| B | 40 % | Entrega 5 y 4 | 1.112 km |

Son cinco pedidos y seis visitas. La recolección y la entrega del primer pedido corresponden al mismo conductor y cuentan como un solo pedido. Consulta los [datos de entrada](skills/figgo-routing/scripts/plan.json) y la [respuesta completa](examples/result.json).

## ¿Cómo reduzco la ruta más larga de dos conductores?

Ejecuta `node examples/compare.mjs` para llamar dos veces a `preview_routes`. Se mantienen los cinco pedidos y los puntos de salida. Solo cambia el porcentaje asignado a cada conductor.

| Reparto A / B | A | B | Ruta más larga | Total |
| --- | ---: | ---: | ---: | ---: |
| 60/40 (3 y 2 pedidos) | 3.336 km | 1.112 km | 3.336 km | 4.448 km |
| 40/60 (2 y 3 pedidos) | 2.224 km | 2.224 km | 2.224 km | 4.448 km |

Ahora B entrega el pedido 3 después del 5 y el 4. La ruta más larga se acorta 1.112 km aunque la distancia total sigue igual. Los puntos ficticios están sobre el mismo meridiano y las distancias se miden en línea recta. Los tiempos por calle, la duración de cada parada y el regreso a la base pueden cambiar la decisión.

[Ejemplo en Node.js](examples/compare.mjs) · [Ambas secuencias en JSON](examples/comparison.json) · [Optimización de rutas con MCP, Codex y Claude Code](https://routing.figgoapp.com/optimizacion-de-rutas-mcp)

## Crea una herramienta con Codex o Claude Code

El repositorio ya incluye la habilidad de Figgo. Para instalarla en otro proyecto, revisa [los archivos](skills/figgo-routing) y ejecuta este comando desde la carpeta principal del proyecto.

```sh
npx skills@1.13.1 add jhh111/figgo-routing-api --skill figgo-routing -a codex -a claude-code
```

Abre una sesión nueva. Puedes pedirle al agente que cree una herramienta para optimizar rutas o darle más detalles.

> Crea una herramienta para optimizar rutas de reparto. Usa cinco pedidos ficticios y dos conductores. Quiero cambiar el porcentaje de cada conductor, ver sus paradas en orden y comprobar que cada pedido se entregue una sola vez.

Para instalar la [habilidad de Figgo](skills/figgo-routing/SKILL.md) de forma manual, copia la carpeta completa `skills/figgo-routing` dentro de `.agents/skills/` para Codex o `.claude/skills/` para Claude Code. Inicia otra sesión. También puedes [conectar el servidor MCP](README.md#build-a-tool-with-codex-or-claude-code).

## Prueba la API sin cuenta

Para probar turnos, capacidad o ventanas de entrega, revisa el [ejemplo de Node.js](skills/figgo-routing/scripts/agent-start.mjs) y ejecútalo en una máquina privada con Node.js 22 o posterior. Usa solo coordenadas ficticias y folios anónimos. No necesitas correo ni tarjeta.

```sh
node skills/figgo-routing/scripts/agent-start.mjs
```

El programa guarda una clave temporal en `~/.figgo-routing/sandbox` y la reutiliza. Primero valida el plan y luego reparte cinco pedidos entre dos conductores. La primera ejecución descuenta cinco pedidos. Si repites el mismo plan con el mismo identificador, el consumo adicional es cero. Para otro plan, importa `planFictional(plan, requestId)` y usa un identificador nuevo.

- La prueba termina a las 72 horas o al consumir 500 pedidos. El máximo por cálculo es de 100 pedidos y 100 conductores. Hay [límites de cómputo y capacidad compartida](https://routing.figgoapp.com/guide.md#agent-onboarding).
- Usa la clave temporal solo en `https://figgo-routing-sandbox.vercel.app`. Nunca la pegues en el chat ni la guardes en el código o en registros. No uses claves de cuenta en ese servidor.
- Puedes iniciar una prueba por dirección IPv4 o bloque IPv6 /64 cada 30 días. Si la red comparte una dirección y ya se usó la prueba, usa la vista previa sin clave. Respeta las esperas. Al agotar la prueba, detente y pide al titular que continúe en [Mi cuenta](https://routing.figgoapp.com/#account). No hay renovación ni compras automáticas.

## Elige cómo planear el reparto

- **Solo cantidades.** Con `balance_workload` puedes distribuir hasta 5,000 pedidos entre 50 conductores con porcentajes o límites. No envíes datos personales.
- **Prueba sin clave.** Con `preview_routes` puedes ordenar hasta diez pedidos ficticios con uno o dos conductores. Los números corresponden a la posición de cada pedido en la lista, a partir del 1.
- **API con cuenta.** Usa `POST /api/routing/v1/optimize` para incluir ventanas de entrega, turnos, tiempos de servicio, capacidad o pedidos que ya lleva un conductor. El límite gratuito es de 100 pedidos por cálculo. Una clave ordinaria con saldo prepagado permite hasta 5,000 pedidos por cálculo. La API admite hasta 100 conductores.

Las distancias son en línea recta por defecto. Si necesitas tiempos por carretera, envía tu propia matriz de distancias y tiempos para un máximo de 200 puntos distintos. Figgo no convierte direcciones a coordenadas, consulta tráfico en vivo ni envía instrucciones a los conductores. Revisa el plan antes de salir.

## Acceso gratuito y límites

El titular verifica su correo en [Mi cuenta](https://routing.figgoapp.com/?src=github#account). Para conectar un agente con acceso exclusivo a los créditos gratuitos, sigue la [guía de autorización](https://routing.figgoapp.com/guide.md#agent-onboarding). Guarda la clave en `FIGGO_KEY` en el servidor. Nunca la pegues en un chat ni la subas al repositorio.

Ejecuta `node skills/figgo-routing/scripts/quote.mjs` para revisar la viabilidad y el consumo previsto sin descontar créditos. La cotización no genera rutas. Cada cuenta incluye 500 créditos al mes según el calendario UTC. En el cálculo estándar, cada pedido usa un crédito. Si la solicitud falla por conexión, repite el mismo contenido con el mismo `Idempotency-Key`. Para un plan distinto usa otro identificador.

Si recibes HTTP 402, detente. Revisa `details.action` para saber si debes reducir el lote o consultar al titular. No hagas compras automáticas. Si recibes 429, espera los segundos indicados en `Retry-After`.

Usa datos ficticios en los ejemplos. La API beta admite datos ficticios o debidamente disociados. Revisa los [términos](https://routing.figgoapp.com/terms.html), el [aviso de privacidad](https://routing.figgoapp.com/privacy.html) y los [clientes para Node.js y Python](https://github.com/jhh111/figgo-routing-sdk).
