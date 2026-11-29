# Market Moves+ · continuidad al 15 de noviembre de 2026

## Inicio rápido

Si la otra cuenta tiene acceso a este equipo, abre el workspace `<ruta local>` en Codex. Esta es la fuente de trabajo más completa. Si vas a otro equipo, extrae el ZIP en una carpeta nueva. Contiene las fuentes locales, el HTML compilado, pruebas, documentación y la última maqueta. Conserva el trabajo local y compara con el remoto antes de publicar.

## Publicación y referencias

- Repositorio: https://github.com/Fikolasty/gestor-ventas-eve
- Pages: https://fikolasty.github.io/gestor-ventas-eve/
- Main remoto verificado por Fiko: `221dcc48c5469581c32a1651ad9b598dd93d60ee`, compilación publicada.
- Última LIVE confirmada **v1.0.234**. Fuente Fiko `49518f66cdac515668f75dd88a15025090eb4578`, build `221dcc48c5469581c32a1651ad9b598dd93d60ee`, Pages `43676801739`. Cuatro workflows correctos. HTML HTTPS idéntico al build certificado, blob `45a8c8db869aa43545dd2988e6a85796f77a4021`. El ZIP incluye este HTML en `.qa-previews/live-234.html`.
- El HTML raíz del ZIP corresponde al árbol de trabajo local anterior (`8d6c7fafba4b9143435f4c047425133e09eaa834`). Conserva experimentos y cambios pendientes. Para continuar desde producción, usa main remoto.
- El checkout local está en `61ced55` con numerosos cambios de trabajo. No usar el diff contra ese HEAD como si fuera un release limpio. Crear una rama o worktree desde main remoto actualizado y trasplantar cambios intencionales revisando el diff con el remoto. Conservar el árbol de trabajo original.
- El conector GitHub «Fiko» confirmó la identidad `Fikolasty`. La sesión local de gh reporta credencial inválida. Usar únicamente Fiko para publicar y verificar los cuatro workflows, Pages y el HTML HTTPS.

## Qué ya está en fuentes

Primera Operación tiene título e introducción ES/EN y la foto Covetor completa, alineada arriba, con fitting y guía existente preservados. En la comparativa actual el nombre ganador usa naranja y las unidades del resultado quedan pequeñas y neutrales. Market Moves+ aparece en la cabecera global. Chrome pasó la regresión de marca en 224 estados ES/EN y Dark/Light a 390/630/980/1440 px, más Perfil con ESI simulado. Build, chequeo sintáctico y 15 pruebas de texto/localización aprobados. `node tests/mining-smoke.cjs` falla en la aserción `mn-toolbar`; revisar contra los controles reales y corregir la regresión sin recrear visuales obsoletos solo para satisfacerla.

## Qué sigue, en orden

1. Partir del main publicado v234 y revisar qué cambios locales pendientes vale la pena trasladar. Primera Operación y la regresión de cabecera ya están publicadas. La prueba de Minería aprobó sobre la base remota y se ajustó la referencia de versión de CI.
2. Integrar Rendimiento con la sesión existente y MaterialEconomy. Selector visible Sin Apoyo/Porpoise/Orca/Rorqual. Con apoyo propio, descontar una cuenta minera cuando corresponda; en corp/alianza con apoyo externo, todas las cuentas propias minan. Compresión en sitio elimina el tiempo muerto por descarga cuando aplica.
3. Cotizador: Sotiyo en nullsec con rig T1 como punto inicial. Habilidades e implante activo vía ESI cuando estén disponibles y el usuario tenga acceso, con controles manuales. Resolver estructura y seguridad cuando se elija una ubicación accesible. Rig y tarifa editables. La tarifa del 1% sale en ISK, no del mineral recuperado. Mantener envío separado y mostrar «Precios:» junto a Buy/Sell. Conservar precios ausentes como pendientes.
4. Comprar Naves: las seis naves, las habilidades y el modo de operación determinan rendimiento. Mayor bodega dentro de la clase seleccionada. Ganadora con estrella y nombre naranja. Conectar inversión y selección al escenario.
5. Cubrir Omega: compartir rendimiento y cuentas, con inversión de naves opcional una sola vez en el saldo del primer mes. ISK pequeño y neutral. Mantener la economía y las herramientas ya operativas y distinguir precios ESI de datos ilustrativos.
6. Retomar auditoría de desplegables de Minería y Biblioteca de Fittings, revisando teclado, dirección hacia abajo, recorte, elipsis, fondo opaco y flecha única. Mantener la marca global, títulos centrados, naranja original, alineación y español latinoamericano. Compilar, correr regresiones y certificar antes de declarar LIVE.

Referencia de maqueta: `.qa-previews/mining-flow-r18.html` con capturas de Primera Operación en ambos temas. Los precios de maqueta son ilustrativos. Consultar `docs/DSS.md` y `docs/MARKET_MOVES_EXECUTION_PLAN.md` para acuerdos e historial.

## Prompt para la otra cuenta

> Continúa Market Moves+ en el workspace indicado o con el ZIP adjunto. Lee este archivo y las referencias de AGENTS.md. Empieza por el main publicado v1.0.234 y conserva el árbol local para recuperar cambios pendientes. Primera Operación y la prueba de cabecera ya están publicadas. Continúa los incrementos aprobados en el orden de este paquete. Publica por Fiko cuando pasen las pruebas y verifica Actions y Pages antes de decir live. Usa respuestas breves en español latinoamericano y capturas reales para revisión visual.
