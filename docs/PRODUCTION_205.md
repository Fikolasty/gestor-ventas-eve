# Producción de Fuel Blocks — v1.0.205

**LIVE v1.0.205 certificada2026-11-06.** Fuente final0ad6c3e6,build8c94e9b8;4Actions y155Chromium PASS;HTML público/canónico/GitHub idéntico8fa354a5. El cierre al final sustituye las notas históricas de candidatura y gates pendientes.

## Alcance

Módulo nativo Producción, con Plan/Materiales/Resultado. Cuatro combustibles, blueprint original/copia, ME/TE, trabajos/runs/slots, stock manual, faltantes y precio manual. Usa Jita4-4 y tasas de Ajustes compartidas; no incorpora precios de demostración ni permisos nuevos. Plan y stock duran la sesión y no se persisten. La composición compacta acordada mantiene cifras copiables, divisores cálidos degradados solo entre bloques y retícula neutra.

## Contratos y fuentes

- Datos estáticos mínimos: SDE oficial3670638 (2026-11-04), blueprints4313–4316, productos4312/4051/4246/4247;40bloques/run,900s base/run,5m³/bloque. [SDE oficial](https://developers.eveonline.com/docs/services/static-data/).
- Material por trabajo: máximo entre runs y ceil(round(base×runs×ME×estructura×rig,2)); sumar trabajos después. BPC limita sus runs disponibles por copia, BPO no hereda el límite de copia200. [CCP Industry](https://www.eveonline.com/news/view/eve-industry-all-you-want-to-know). Detalle numérico de dos decimales contrastado con el [hilo técnico](https://forums-archive.eveonline.com/topic/362653), distinto de la fuente oficial del principio por trabajo.
- Duración: base×runs×TE×estructura×rig×(1−.04×Industry)×(1−.03×AdvancedIndustry); tandas ceil(jobs/slots). Se requiere IndustryI. Aviso si un trabajo supera30d; no se certifica su instalación con un personaje real.
- EIV suma materiales BASE×runs×adjusted_price (sin ME/rig); cargo estimado por trabajo ceil(EIV×(SCI×bonoCoste+tasaInstalación+SCC+Alpha+regional)); sumar trabajos. Importe manual de instalación sustituye el total estimado, no se añade. [Fórmula CCP Viridian](https://www.eveonline.com/news/view/viridian-expansion-notes); [SCC industrial4%](https://www.eveonline.com/news/view/patch-notes-version-21-06). Sin mezclar SCC de mercado, tasa de reproceso o coste pagado en Jita.
- ESI oficial/types verificado2026-11-06: Industry3380 atributo440=−4%; AdvancedIndustry3388 atributo1961=−3%. Raitaru35825/Azbel35826/Sotiyo35827 atributos2600=.99;2601=.97/.96/.95;2602=.85/.8/.7. RigsM43875/43874/43876/43877, L43720/43721, XL43704/43705: material2/2.4%,tiempo20/24%, multiplicadores seguridad1/1.9/2.1. L/XL usa un rig combinado, no combinaciones independientes imposibles; estación no aplica rigs.
- Compra inmediata usa Sell sin broker de creación; Buy y descuento sobre Sell son órdenes estimadas con broker compartido. Manual prevalece sobre refrescos. Venta usa las tasas canónicas rateJita/rateInst. Cotizaciones ausentes no son cero; el resultado afectado queda desconocido. Los precios al mejor nivel son estimaciones, sin prometer profundidad ni ejecución.
- Stock consumido=min(requerido,disponible), faltante y sobrante separados. Oportunidad usa solo stock consumido, valorado a Buy neto de impuesto de venta inmediata; desconocido si falta ese precio. Caja y beneficio económico no se confunden.
- Envío manual en céntimos compartido igualmente por lote seleccionado con unidades reales positivas. Residuo máximo1c por lote, estable por typeID. Envío positivo sin participantes queda pendiente; total cargado una vez. Este reparto no cambia SIGMA de Ventas. Envío del producto terminado es otro cargo explícito.
- Mercado, venta y comparación del producto terminado en Jita; fabricación usa el perfil industrial. La comparación comprar Fuel usa la misma cantidad en Jita. Precios de oportunidad de insumos propios también son Jita. El usuario introduce los traslados reales.

## Arquitectura

Dominio puro: production-data.js / production-materials.js / production.js. Adaptadores públicos sobre esiFetch/jitaBook/pool y caché S.api existentes: services/production.js. loadCcp conserva average_price y retiene adjusted_price aparte; solicitudes deduplicadas y límite existente12. Índice público por sistema, nombre y seguridad; no SSO nuevo. UI en ui/production.js, CSS95 y catálogo ui.json. Navegación/idioma integrados en sus handlers originales. Los tipos de Producción activos sobreviven a pruneCaches.

## QA y límites

205Node/16Python/8legacy PASS locales. Regresión general local152Chromium PASS en378,305s, más focales finales del módulo; la nueva suite definitiva tiene154tests para CI. Matriz ES/EN×Dark/Light×390/630/980/1440, cerrados/uno/todos, perfil abierto, datos ausentes/importes largos; se verifican navegación, actualización de precios/sistema con fixtures, campos, copia, popup y estabilidad. Capturas finales se revisan tras congelar el build. Sin prueba ESI/SSO con personaje real ni comparación de una factura industrial real; los impuestos especiales son entradas explícitas. Los resultados son estimaciones revisables con el importe del cliente.

Publicación Fiko, cuatro Actions, Pages y comparación independiente HTTPS pendientes. Última LIVE204 hasta cierre certificado en DSS.


### Recuperación del gate205 — cinco pestañas móviles

El primer CI42270299437 bloqueó correctamente Pages:102/154Chromium PASS y52fallos de composición por el mismo desborde global8px a390px en Linux al añadir Producción;205Node/16Python/8legacy sí pasaron. La última LIVE siguió siendo204. Se fija una retícula de cinco columnas iguales en el menú móvil (sin ocultar overflow, recortar nombres ni reducir fuente); el contenedor se limita al ancho disponible. Nuevo test fuerza Arial/Verdana y comprueba límites reales del texto en ES/EN y ambos temas a390/630/980/1440. Cinco focales finales PASS. La suite definitiva pasa a155Chromium; publicación todavía pendiente de nueva corrida completa, cuatro Actions y HTTPS. CSS/test son el único cambio funcional de esta recuperación; fórmulas intactas.


### Recuperación tipográfica205 — nombres completos

El segundo CI42271943431 pasó154/155Chromium (464,787s): el desborde global quedó resuelto; solo falló la nueva prueba de límites de texto con Arial/Linux, porque las columnas iguales no daban suficiente ancho al nombre largo. Se cambia el menú móvil a columnas de ancho natural, distribuidas dentro del ancho disponible, sin cortar nombres ni reducir fuente. Test ampliado a monospace y diagnóstico de cada celda. Cinco focales locales PASS. CI ejecutará primero esta prueba específica antes de la suite completa, para fallar pronto sin relajar ningún gate. Sigue LIVE204; nueva publicación205 pendiente.


### Precisión de copia de duración205

Se protege explícitamente que Duración por trabajo, presentada en horas, copie el mismo valor en horas con precisión completa (38.40h →38.4), sin convertirlo implícitamente a minutos. Corrección exclusivamente de presentación/copia, sin cambio en tiempos o costes. Cinco focales finales PASS, incluido portapapeles y fuentes. Nueva corrida integral todavía pendiente; LIVE204 intacto.


## Cierre LIVE v1.0.205 — Producción de Fuel Blocks,2026-11-06

Integración publicada y certificada mediante Fiko/Fikolasty. Fuente inicial93f8651f7430b633c2b0dcae60240f71bb08981e; recuperación de ancho b7090afebb3a8c888e6dada4f61853bd4e6ce888; tipografía/early gate b0b958e7a69f7b7fe654a760638ea82063d14a1c; fuente final0ad6c3e6c23340a4968afbd85753cae507a1b725. Build bot8c94e9b879b198be16747d914a881b9314048301. Cuatro Actions SUCCESS:Versiones42274628808,Build42274628833,Minería42274628855,Rebuild/Pages42274628847. Compile128087821292 y deploy128093931685 SUCCESS. CI205Node/16Python/8legacy,prueba tipográfica temprana y155/155Chromium (553,463s) PASS. Local205Node/16Python/8legacy,152Chromium iniciales y cinco focales finales PASS. La corrida final sustituye los bloqueos históricos de8px/una etiqueta; no se relajaron las pruebas ni se ocultó el desborde.

HTTPS independiente2026-11-06T19:06:53.283104Z confirmó v1.0.205 y la navegación Producción. HTML público/local canónico/GitHub idénticos:2.671.267bytesLF,blob8fa354a52cdee5a8adf78a65873a4e632c46bf3d. https://fikolasty.github.io/gestor-ventas-eve/. El cierre documental posterior puede avanzar main sin alterar este HTML.

LIVE incluye Plan/Materiales/Resultado de los cuatro Fuel Blocks, cálculo industrial puro, estructura/rigs/habilidades, EIV/índice, stock/faltantes, precios/manuales, reparto de envío y resultados de caja/económicos. La composición compacta, divisores cálidos, cifras copiables, ES/EN y Dark/Light están integrados; las pestañas móviles usan anchos naturales y conservan nombres completos. Cotizaciones por cliente/cache ESI existentes; permisos y persistencia no ampliados. No hay precios demo. Referencias/adjuntos/maquetas originales permanecen locales; únicamente código integrado, pruebas y documentación técnica pública se publicaron.

Límites: resultados estimados al mejor nivel de Jita; no se certifica profundidad ni ejecución de órdenes. Sin sesión SSO/ESI con personaje real ni cotejo de factura industrial en cliente; impuestos especiales/recargos y total manual de instalación son explícitos. Contrato y fuentes en docs/PRODUCTION_205.md. No hay aprobación ni publicación pendiente para205. Las notas anteriores de candidata/no integrado/quórum pendientes son históricas y quedan sustituidas por este cierre. Próximo alcance acordado: cabecera de La ruta más rentable según la referencia del propietario, con coste de venta separado de inversión y sin alterar el motor; aún no implementada con205.


## Perfil industrial — FB-PERFIL-01 (candidata local)

- **Sistema:** el sistema de producción efectivo sale de Ajustes › Sistema de Producción (vacío = Jita) y se sincroniza al entrar en Producción por cualquier ruta, sin depender de SSO ni de assets. Ya no existe el campo «Sistema · ID».
- **Seguridad derivada:** se obtiene de ESI para ese mismo sistema y ya no se elige a mano. Si falta, los materiales y tiempos con rig quedan **pendientes** («—»), nunca se calculan con ×1; una estación NPC no usa bono de rig y calcula igualmente. Un índice industrial ausente no invalida la seguridad: solo deja la instalación en «falta instalación».
- **Rigs:** se eligen por su nombre oficial de ESI (43875/43874 materiales y 43876/43877 tiempo en Raitaru; 43720/43721 Azbel; 43704/43705 Sotiyo); el rótulo muestra el bono ajustado (`rig × multiplicador 1/1.9/2.1`). Los valores 0/1/2 y la fórmula no cambian.
- **Importes:** instalación y envío del Fuel se escriben con miles (`70,000,000`) y se rechazan formatos ambiguos; Alpha, recargo regional, instalación y envío siguen siendo manuales.


## Trabajos y temporizador local — FB-JOBS-01 (2026-12-07, candidata local)

Tamaño M por decisión del propietario; riesgo OQS **alto** (persistencia local nueva). Sin cambios de fórmulas, tasas, ESI/SSO, permisos ni ajustes. No es LIVE.

- **Duraciones como en el juego.** `formatDuration` (`src/js/ui/format.js`) escribe `1d 21h 43m`, trunca al minuto y solo añade segundos en las cuentas atrás. Se usa en «Duración por trabajo» y «Duración del lote». «Duración por trabajo» sigue copiando las horas como número (`38.4`); «Duración del lote» copia el texto visible. Las tasas por hora no cambian.
- **Panel «Trabajos»** bajo «Revisar materiales»: una tarjeta por trabajo (icono del blueprint, runs, tiempo, estado), páginas de 11 y «Iniciar lote» / «Cerrar lote». Sin lote es la vista previa del plan; con el plan inválido o el sistema pendiente no hay tarjetas.
- **Calendario.** La instantánea `{v:1,id,fuel,bp,runs,jobs,slots,perJob,startedAt,marks}` fija el calendario: el trabajo *i* empieza en `startedAt + floor(i/slots)×perJob`. «Terminar» y «Cancelar» son marcas locales y **no** adelantan la cola.
- **Persistencia.** Solo `localStorage['mm.production.jobs.v1']`; plan y stock siguen siendo de sesión. Clave nueva sin migración. Lo que esta versión no puede leer se conserva y solo se sustituye tras confirmar. Si guardar o borrar falla, el panel explica qué puede pasar al recargar y la vista sigue en memoria. Solo una lectura real autoriza escribir o borrar: si leer falla, todo queda en memoria. La confirmación de sustitución vale solo para el contenido leído antes del diálogo.
- **Varias pestañas.** Cada cambio relee, modifica y escribe comprobando el `id` (`mutateJobsBatch`); una pestaña desactualizada no pisa ni borra el lote nuevo. El evento `storage` sincroniza las demás. Si un lote cuyo borrado falló sigue guardado, «Iniciar lote» lo adopta. Lo confirmado en un diálogo se aplica una tarea después, porque Chromium no muestra antes lo que otra pestaña guardó mientras estaba abierto.
- **Tic.** Un intervalo de 1 s solo mientras la lista está visible y queda algún trabajo en cola o en curso; actualiza cuentas atrás y barras, y repinta la lista cuando cambia un estado. El foco de teclado se conserva o pasa a un destino previsible.
- **Altura (1440 px, perfil cerrado).** Fila `.fp-grid` de Plan antes del cambio: **543 px** (ES y EN, base `4f1d78b6`). Con 11 tarjetas y paginador: ≈1151 px (+608, límite acordado +640); tarjetas de 40 px (63 px en columna estrecha desde el pulido FB-JOBS-01-P), ambos paneles iguales y sin scroll interno.
- **Ajustes sobre el diseño.** La tarjeta quedó en 40 px (no 44) para cumplir el límite de altura. El estado va en caja normal (AGENTS.md reserva las mayúsculas a cabeceras).
- **Evidencia (local, reloj controlado, sin ESI real):** `tests/production-jobs.test.cjs`, `tests/production-ui-helpers.test.cjs`, `tests/ui-copy-quality.test.cjs` y `ProductionJobsTests` en `tests/browser_production205.py` (comportamiento, dos pestañas, persistencia adversa, foco, geometría y matriz 6 estados × perfil × 390/630/980/1440 × Light/Dark × ES/EN, contraste ≥4,5:1). Capturas en `.qa-audit/production-jobs-r1/` (no versionadas).
- **Pulido de la tarjeta estrecha (FB-JOBS-01-P, 2026-12-07).** Por debajo de 520 px **de columna** (no de pantalla; incluye la columna doble a 980 px) el estado va debajo del tiempo, alineado a la derecha como en escritorio, y las acciones bajan a una fila propia. Sustituye «tiempo y estado comparten línea». Las tarjetas iniciadas pasan de 46 a 63 px; la matriz visual exige ≤48 px desde 1440 (antes desde 980) y ≤84 px por debajo. A 980 px, con 11 tarjetas, la fila de Plan crece ≈815 px sobre la altura sin panel (el límite acordado de +640 px se mide a 1440, donde no cambia). El pie y la Guía, en ES y EN, nombran los trabajos de Producción (OQ-021).
- **Pendiente:** revisión independiente y orden expresa del propietario para publicar.

### ESI de trabajos industriales: investigado, no implementado

- **Hoy la app pide cinco scopes** (`src/js/auth/eve-sso.js`): `esi-skills.read_skills.v1`, `esi-characters.read_standings.v1`, `esi-clones.read_implants.v1`, `esi-assets.read_assets.v1` y `esi-universe.read_structures.v1`. **No pide** `esi-industry.read_character_jobs.v1`.
- **Ruta necesaria:** `GET /characters/{character_id}/industry/jobs/` (solo lectura; `include_completed` opcional). Por trabajo: `blueprint_type_id`, `runs`, `activity_id`, `start_date`, `end_date`, `duration`, `status` (`active|paused|ready|delivered|cancelled|reverted`), `facility_id`, `product_type_id`. Los trabajos de corporación usan otro scope (`esi-industry.read_corporation_jobs.v1`) y el rol Factory Manager: fuera de alcance.
- **Portal de CCP (acción del propietario).** El repositorio no permite saber si el registro privado de la app (client_id `114bbd2659384151ac3b0096f183dd3b`) ya incluye el scope. Comprobar en [My Applications](https://developers.eveonline.com/applications) → la app → *Scopes*; si falta, añadirlo. Aunque figure, **cada personaje** debe concederlo de nuevo por SSO.
- **Código (tarea aparte, tamaño C):** añadir el scope a `requestedScopes` (`#eveAuthorizeSettings` reaparecerá a todos los conectados); fila `[data-access-state="industry"]` en Ajustes con ES/EN; lector `industryJobs()` en el puente de `eve-sso.js` con `productionRead(...)`, `?compatibility_date=2026-10-01` y respeto de caché/`Expires`; filtrar `activity_id === 1` y `blueprint_type_id` en `FUEL_RECIPES[].bp`; mostrar `status`/`end_date` en las mismas tarjetas como **vista alternativa elegida por el usuario** (tener el permiso no cambia de vista); «Terminar» y «Cancelar» seguirían siendo marcas locales, porque el endpoint no actúa sobre el juego; pruebas Chromium con respuestas simuladas y prueba real del propietario.
- Fuentes: [SSO de CCP](https://developers.eveonline.com/docs/services/sso/) y [API Explorer](https://developers.eveonline.com/api-explorer).

## Menú «Producción ⌄» y Materiales en esquema vertical — FB-NAV-MAT-01 (2026-12-07, candidata local)

Presentación y navegación. Sin cambios de fórmulas, ESI/SSO, permisos, persistencia, Plan, Resultado ni temporizador. No es LIVE.

- **Menú.** «Producción ⌄» sigue siendo `role="tab"` y abre una lista de botones nativos (*disclosure*, sin roles de menú): «Fuel Blocks» navega conservando la pestaña interna y la ruta `#produccion/<pestaña>`; «Componentes» está deshabilitado («Próximamente»). Clic/Enter/Espacio alternan sin navegar, ↓ enfoca el producto, Escape devuelve el foco; clic fuera, salida del foco y cambio de tamaño cierran. Las flechas del tablist siguen activando el módulo.
- **Materiales.** Cabecera con un único total «Falta por comprar · Orden» (guarda `priceComplete`: si falta precio o stock, «Pendiente») y «Actualizar precios», con «Autorizar y Consultar» / «Reintentar Inventario» a su izquierda solo cuando toca (mismo alto y estilo secundario; los dos bajan juntos de fila si no caben; sigue enviando el formulario de origen por su atributo `form`); origen (sistema y estación, dos selectores iguales sin botón debajo); tarjeta raíz del Fuel Block; nueve tarjetas con Se necesitan / Tienes / Faltan, estado, barra, «Falta ≈» y precio unitario de compra por orden; detalle por tarjeta y «Envío de materiales». La comparación Orden/Inmediato queda en Resultado.
- **Estados** (`productionMaterialStatus`): incierto o sin datos → gris; Faltan 0 → completo; sin existencias; menos del 10 % → falta casi todo; resto → parcial. «Incierto» usa la misma guarda que las cifras (stock sin verificar **y** algo por faltar): si lo conocido ya cubre lo necesario, la tarjeta está completa.
- **Nombres.** El filtro de Materiales nunca muestra IDs de sistema o estación: nombre resuelto, el de Ajustes › Sistema de Producción o «Nombre pendiente» (numerado si hay varios). Sin consultas nuevas; los valores internos siguen siendo los IDs.
- **Cifras largas.** `fitMaterialStats` mide los anchos reales: si algo no cabe, las nueve tarjetas pasan juntas a filas «rótulo … cifra» (la tarjeta raíz igual). En esas filas «Tienes» usa lo que deja su rótulo y baja a una fila propia cuando el stock máximo admitido (21 caracteres) no cabría al lado; la fuente sigue en 15 px (OQ-024).
- **Expectativas que cambian:** el total pasa de verde a rojo (cargo por pagar; 0 neutro); un solo presupuesto en Materiales; ya no hay columnas Orden/Inmediato que alinear; «Falta ≈» copia el coste en positivo (la tabla copiaba negativo).
- **Evidencia (local, fixtures sintéticos, sin ESI real):** `tests/production-nav-materials.test.cjs`, `ProductionNavMaterialsTests` en `tests/browser_production205.py` y los casos de `tests/browser_inventory207.py`. Capturas en `.qa-audit/production-nav-materials-r1/` (no versionadas).
- **Revisión de píxeles tras la ronda 1 (2026-12-07, build 1.0.236 de las fuentes de `34d9d3c`, `index.html` blob `67778cb8`):** 216 capturas ES/EN y Dark/Light (diez estados de Materiales a 390/630/980/1024/1440 y el menú a 390/630/1024/1440); `browser_production205` y `browser_inventory207`, 66 pruebas OK. Inspeccionados a ojo por el implementador: los pares Dark/Light a 1440 de los diez estados y del menú en ES y EN; el menú a 390; y el stock máximo en 1024/980 Dark y 630/390 Light. Sin texto cortado ni diferencias de forma entre temas. En varias capturas ES la pestaña «Resultado» sale en azul porque el puntero quedó encima (hover). El resto de anchos solo tiene la comprobación automática de geometría. No es una revisión independiente.
- **Pendiente:** revisión independiente y orden expresa del propietario para publicar.
