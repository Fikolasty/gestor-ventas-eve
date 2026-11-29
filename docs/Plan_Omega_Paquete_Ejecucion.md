# MARKET MOVES+ | PLAN OMEGA
## Paquete de Ejecución — especificación funcional y técnica v1.0
**Fecha:** 24 de noviembre de 2026  
**Estado:** aprobado para ejecutar por el propietario.  
**Repositorio:** https://github.com/Fikolasty/gestor-ventas-eve  
**Aplicación:** https://fikolasty.github.io/gestor-ventas-eve/  
**Versión de referencia indicada por el propietario:** v1.0.235; verificar commit y versión LIVE antes de modificar.  
**Alcance de la aprobación:** implementación por etapas conforme al protocolo del repositorio; no implica publicación automática ni autorización de cambios ajenos al alcance.

## 1. Objetivo y resultado esperado
Transformar Plan Omega en un simulador estratégico de minería, entrenamiento y rentabilidad para EVE Online. El jugador debe poder planificar una flota heterogénea, comparar configuraciones, decidir cómo monetizar la producción y proyectar su crecimiento hasta 100 cuentas sin hacer cálculos manuales. Conservar la identidad editorial de guía interactiva, pero eliminar explicaciones repetidas, asimetría, controles redundantes y listas de entrenamiento excesivamente largas. La complejidad matemática permanece en el motor, no en la navegación.

El alcance afecta Plan Omega y únicamente los servicios compartidos indispensables para su integración. No rediseñar Ventas, Inventario, Producción, las otras vistas de Minería ni el resto de la aplicación. Mantener rutas, IDs, fórmulas, preferencias y datos preexistentes salvo cambio autorizado y justificado con pruebas. No introducir backend, dependencias mayores, automatización de juego, macros, múltiples boosters, editor completo equivalente a Pyfa, pérdidas PvP, reposición recurrente de combustible/cargas/cristales ni más de 100 cuentas en Plan Omega. No extender el límite a otros módulos.

## 2. Fuentes, evidencia y condiciones previas (B0)
La revisión en modo lectura de main identificó los siguientes archivos. La existencia de archivos está comprobada; la auditoría completa de funciones y el commit LIVE exacto no están cerrados. No se ejecutaron pruebas en esta fase de diseño.

- Leer `AGENTS.md`, `docs/EVE_PRODUCT_DESIGN_PROTOCOL.md`, `docs/ARCHITECTURE.md`, `docs/SDD.md`, `docs/MINING.md`, `docs/MINING_REFINING_DESIGN.md`, `docs/ESI_SETTINGS_AUDIT_175.md`, `docs/FREIGHT_ROUNDING_199.md`, CHANGELOG y continuidad vigente. Registrar SHA de fuente, build y versión HTTPS. No asumir que v1.0.235 sigue siendo HEAD.
- Inspeccionar `src/mining.js`, `src/mining_data.js`, `src/mining.css`, `src/skills.js`, `src/refine.js`, `src/shell.html`, `src/script.js`, `src/js/auth/`, `src/js/services/`, `src/js/inventory/`, `src/js/domain/`, `src/i18n/ui.json`, `src/i18n/en.json`, `build.py`, `src/build_sources.py`, tests y workflows. El index.html publicado es generado: seguir el proceso canónico, no editarlo a mano.
- El documento MINING.md describe un dataset histórico Pyfa build 3579973 con 864 combinaciones, muestras de 28 días e interpolación de entrenamiento. No representa un motor arbitrario de fittings ni niveles individuales exactos. Verificar vigencia y regenerar o complementar con SDE actual y resultados independientes de Pyfa; no llamar exacta a una interpolación.
- Se inspeccionaron directamente `src/js/domain/courier.js`, `refining.js`, `material-economics.js` y `market-pricing.js`. Courier tiene `freightContracts`, `freightRaw`, `freightReward`, `freightPack`, `courierCost`, `courierQuote`; `freightReward` redondea cada contrato empaquetado al millón superior. `MaterialEconomy` ofrece recover, feeISK, quote, choose. `yieldOf` y varias funciones comerciales dependen de S/C y DOM: extraer/adaptar parámetros explícitos sin mutar globales; preservar wrappers y regresiones. El motor integral de rutas no debe darse por implementado solo porque exista MaterialEconomy.
- La auditoría ESI 175 documenta SSO, habilidades, standings, implantes y sincronización; el propietario reportó validación manual en noviembre. Esto no certifica multipersonaje ni nuevos scopes. Inspeccionar autenticación real, restauración y permisos antes de ampliarla.
- Fuentes de verificación del juego: https://developers.eveonline.com/api-explorer ; https://wiki.eveuniversity.org/Reprocessing ; https://wiki.eveuniversity.org/Mining_crystals ; https://support.eveonline.com/hc/en-us/articles/203218962-Broker-Fee-and-Sales-Tax ; SDE oficial vigente y Pyfa con versión registrada. No fijar atributos ni compatibilidades desde memoria. Validar cada efecto, receta, ID, unidad y regla de redondeo. Documentar fuente, fecha, versión y límites.

## 3. Arquitectura y contratos
Una sola fuente de resultados para las cuatro pestañas. Separar entradas, snapshots, extracción, entrenamiento, economía, persistencia, ESI y renderizado. El motor debe recibir un escenario explícito e inmutable y devolver resultados, advertencias, procedencia y disponibilidad por métrica. No depender del DOM ni cambiar S/C globales al evaluar escenarios o vendedores. Mantener compatibilidad de las funciones compartidas mediante adaptadores o refactor mínimo con pruebas antes/después. No duplicar Courier, recuperación de materiales, tasas, precios ni catálogos cuando exista una implementación válida.

Entidades conceptuales (nombres de código no impuestos): perfil de personaje real/hipotético, fitting, grupo de mineros (perfil + fitting + multiplicidad), booster opcional, perfil de reprocesamiento, perfil comercial, escenario, snapshot de cotizaciones, resultado de simulación, proyección de escala. IDs internos estables; nombres legibles en UI. Separar datos importados, overrides hipotéticos y configuración operativa. Cambiar un escenario no modifica perfiles reales ni escenarios guardados sin acción explícita. Guardar referencias y snapshots suficientes para reproducir resultados y comunicar cuándo una actualización cambia precios o habilidades. Definir esquema versionado y migración no destructiva antes de escribir almacenamiento.

## 4. Pestaña Escenario
### 4.1 Operación y cuentas
Seleccionar primero número total de cuentas y luego repartir entre mineros y cero/un booster. Una cuenta corresponde a un personaje activo en la simulación; al menos un minero. Todos los mineros del escenario trabajan el mismo material, pero pueden tener distinta nave, fitting, habilidades e implantes. Zona Highsec, Lowsec, Nullsec, Wormhole. Seleccionar actividad/material compatible (Ore, Moon Ore, Ice, Gas y Mercoxit cuando corresponda); comparar automáticamente todos los materiales compatibles o selección manual. Conservar el orden de rarezas lunares R64, R32, R16, R8, R4. No garantizar que un recurso exista en un sistema solo por su zona. Ampliar catálogo únicamente con datos validados; conservar filtros históricos pertinentes y documentar cambios.

Sistema de operación, estructura, sistema/estructura de reproceso y destino de venta son conceptos distintos; reutilizar buscadores existentes. Mostrar nombres específicos, nunca IDs como sustitutos visuales. ESI público para datos disponibles, autenticado para estructuras accesibles; no prometer enumeración exhaustiva de privadas. Si no puede resolverse, permitir nombre/configuración manual, mostrar origen y estado. Horas/día, días/mes, actividad efectiva, cobertura boost y porcentaje de tiempo activo del core configurables. Evitar descontar la misma inactividad/viaje dos veces. Validar límites, combinaciones y unidades.

### 4.2 Personajes, fittings y perfiles
Biblioteca reutilizable; edición individual y agrupación compacta por configuración. Distinguir personajes reales importados y perfiles hipotéticos manuales. Niveles 0, I, II, III, IV, V mediante botones compactos; mostrar habilidades relevantes por actividad. Importar EFT, conservar original, validar módulos, slots, CPU/PG, requisitos, rigs, drones, implantes, cargas y compatibilidad de nave/actividad. Presets Básico / Tech II / Facción; recuperar Ore existente del código, conservar intención de no desperdiciar moon ore y señalar residuos. Seis naves originales Procurer, Retriever, Covetor, Skiff, Mackinaw, Hulk; otras naves solo si alcance y datos lo permiten. Fittings personalizados válidos deben producir cálculo real o estado no disponible, no aproximación silenciosa. Mostrar requisitos incumplidos, permitir planificar desbloqueo, no aplicar un módulo antes de ser utilizable. Anexo A recoge configuraciones proporcionadas como inventario de referencia; confirmar contra EFT originales y SDE antes de convertirlas en presets definitivos.

### 4.3 Extracción y boosting
Validar ciclo, cantidad recibida, volumen, críticos, residuos, atributos de nave, habilidades, módulos, mejoras, cristales, implantes, drones, reglas de stacking y redondeos. Residuo es recurso destruido, no resta automática del material recibido. Drones tienen ciclos/viajes propios; no duplicar su aportación. Gas: validar habilidades que habilitan cantidad de harvesters, implantes y ausencia de mecánicas de críticos/drones cuando aplique. Ice: validar reducción de ciclos, upgrades, rigs y drones. Ore: validar Mining, Astrogeology, habilidades de nave/material, Mining Precision/Exploitation, survey chipsets, crystals A/B, Highwall MX-1001/1003/1005 y Michi (slots compatibles), drones y rigs. Mostrar desglose avanzado cerrado por defecto.

Booster Porpoise, Orca o Rorqual según restricciones de nave/zona/actividad; máximo uno, cuenta incluida y costo completo, extracción cero incluso con drones del fit. Mindlink ninguno, Mining Foreman Mindlink u ORE Mining Director Mindlink. Industrial Core con tiempo activo independiente de cobertura. Definir explícitamente denominadores y solapamiento temporal de actividad, cobertura y core; nunca aplicar bono de core cuando no está activo ni sumar dos veces. Tres módulos de burst no equivalen a cuatro tipos de carga activos: seleccionar hasta cantidad válida, validar optimization, efficiency, field enhancement y equipment preservation, sus efectos y stacking. No confundir alcance o conservación de cristales con rendimiento directo. Compresión debe reflejar capacidad/compatibilidad real y acceso externo si necesario; no imponer que Porpoise comprima cualquier recurso. Para escalas altas, advertir cobertura, disponibilidad, liquidez, capacidad operativa y recursos sin prometer viabilidad real.

### 4.4 ESI / SSO
Reutilizar integración existente. Autorizar cada personaje individualmente con SSO y scopes mínimos de lectura según viabilidad; comprobar flujo seguro compatible con GitHub Pages (PKCE si procede), sin secretos de cliente en frontend. Leer skills activas/entrenadas, atributos, implantes activos, SP y cola cuando permisos y endpoints lo permitan; standings y skills comerciales; resolver nombres y mercados accesibles. La cola real es informativa: generar plan independiente, no editar cola ni respetarla como restricción. Refresh individual y masivo manual, caché de último resultado válido, timestamps, concurrencia controlada y manejo de 420/429, expiración, logout, scopes insuficientes y respuestas tardías. No convertir error en nivel cero; ausencia en respuesta válida completa sí puede significar cero. No sobreescribir overrides hipotéticos. No exportar tokens ni secretos; no registrar datos sensibles en logs o capturas. Si la arquitectura actual no soporta multipersonaje, documentar bloqueo y ofrecer modo manual funcional, no simular conexión exitosa.

### 4.5 Reprocesamiento
Venta comprimida y valoración de reprocesamiento comparadas por defecto para materiales compatibles. No ofrecer venta sin comprimir como ruta principal; cantidades originales siguen siendo base de extracción. Gas comprimido no debe tratarse como refinamiento mineral. No confundir unidades comprimidas con volumen; verificar ratios, batches, sobrantes y recetas por material vigente. Perfil simple: porcentaje efectivo manual. Avanzado: habilidades específicas, estructura, rigs, seguridad e implante. Presets especialista V con implante, intermedio IV con implante, IV sin implante, personalizado. Implantes RX-801/802/804 (1/2/4%, verificar). Perfil puede pertenecer a un tercero y no requiere identidad ESI ni estar en flota. Guardar y reutilizar. ESI cuando tarifa/base se pueda verificar; si no, tarifa manual editable 0.5% predeterminada. No afirmar que ESI expone tarifa privada o rigs instalados. Tarifa en ISK separada del yield, base monetaria estimada claramente indicada si no coincide con valoración interna EVE. No reducir materiales recuperados por tarifa. Mostrar cantidades enteras, sobrantes, productos y valor. Comparación de perfiles de reproceso adicional es opcional mediante A/B; no ampliar interfaz por defecto.

### 4.6 Comercialización y transporte
Mercado de referencia: Jita, Amarr, Dodixie, Rens, Hek, sistema de origen, sistema de reprocesamiento. Mostrar nombre dinámico de los sistemas locales; mercado de referencia no equivale a destino físico. Métodos Buy, Sell, promedio 7D/30D, Buyback y Manual; Buyback porcentaje editable con base Buy/Sell explícita. Distinguir histórico regional de cotización específica de estación; identificar fuente, fecha, profundidad y límites de órdenes; no garantizar ejecución a precio top para flota grande. Si precio local inaccesible, permitir manual/estimación identificada, no inventar precio. Mantener reglas comerciales existentes compatibles sin imponer descuentos a precios manuales ni confundir referencia con precio ejecutable.

Modalidades: Mercado Buy (venta a órdenes existentes), Mercado Sell (publicar), venta directa a jugador. Sin contratos como modalidad de venta. Impuestos y comisiones aplicables sí se incluyen (esta decisión sustituye exclusión inicial): Sales Tax, Broker Fee, SCC/estructura y relist cuando corresponda según modelo existente; venta directa fuera del mercado sin esas tasas, no asumir envío gratis. Seleccionar automáticamente al personaje real o manual participante (incluido booster) con menor costo comercial aplicable al destino y modo; mostrar nombre, tasas y alternativa manual. No considerar clones virtuales como vendedores reales nuevos. Evaluar con datos completos, accounting, broker relations y standings correctos; distinguir tasas privadas manuales. No sustituir desconocidos por habilidades máximas, permitir completar o indicar selección parcial. Empates deterministas y visibles. Reutilizar perfil comercial guardado para ambas rutas; mismas condiciones de venta, pero costos efectivos propios de cada carga.

Transporte: sin transporte o Courier existente. No crear nueva fórmula, ni nuevos esquemas por porcentaje/m³ como alternativas independientes. Usar configuración vigente de SIGMA Freight: capacidad máxima, base, tarifa por m³ y colateral basado en Sell bruto de Tasación según implementación. Redondeo hacia arriba de volumen y colateral y de recompensa por contrato a millones de ISK; usar packing canónico para múltiples contratos. No multiplicar una cotización fija por unidad o cuenta. Calcular lotes/contratos con productos efectivamente transportados; origen de comprimido y productos refinados según ubicación. Si reproceso requiere traslado adicional, incluir tramo aplicable con misma lógica o señalar explícitamente costo no modelado; no afirmar neto completo si falta un costo necesario. Compartir configuración comercial sin forzar iguales volúmenes ni costos. Lotes y cadencia deben estar explícitos; no redondear por hora artificialmente. Si Courier apagado, cero; si datos necesarios faltan, no convertir en envío gratis. Conservar semántica global de Ventas mediante adaptador, no importar sus restricciones contextuales de ruta a Plan Omega.

## 5. Pestaña Resultados
Primero resumen de beneficio mensual estimado, primer mes, inversión inicial, Omega recurrente, recuperación, ISK/h y extracción/h. Mostrar bruto, neto comercial y neto después de Omega diferenciados; no llamar neto a ingresos brutos. Ranking de materiales compatibles y comparación comprimido/reprocesado con diferencia ISK y porcentaje cuando denominador válido. Desglose por personaje/grupo y por costos (tarifa, impuestos, comisión, Courier, Omega) colapsado. No declarar ganador si faltan precios, si no hay comparabilidad o si empate; indicar cobertura de datos y supuestos. Mantener inversión inicial separada de gasto recurrente. Incluir valor completo del equipamiento aunque ya se posea, skillbooks y consumibles iniciales del fitting según cantidades; no sumar reposición, ni pérdidas PvP. Evitar doble cómputo de módulos sustituidos o gastos ya contabilizados. Omega = cuentas × PLEX por cuenta × precio PLEX; ESI global y override manual; conservar 500 PLEX predeterminado histórico si vigente y editable. No contar el booster como productor. Mostrar recuperación solo si el flujo acumulado cruza cero dentro del horizonte, o estado explícito.

### 5.1 Escalabilidad (obligatoria)
Ubicación en Resultados, sin quinta pestaña. Slider de total de cuentas desde cantidad base hasta 100, sincronizado con campo numérico y controles accesibles. No reducir base ni borrar personajes; al regresar a base obtener resultados originales. Mostrar actuales, proyectadas y adicionales, composición de mineros y booster. Simple: seleccionar cualquier perfil minero existente compatible como referencia. Avanzada: distribuir cantidades enteras adicionales entre varios perfiles; suma exacta, sin sobrantes ni negativas. Mantener máximo un booster; si perfil de booster se usa como referencia de minero, requerir configuración minera válida, no clonar rol booster. No crear 100 perfiles reales; multiplicadores/grupos virtuales sin identidad ni llamadas ESI adicionales por clon. Estado inicial elegible: replicar habilidades actuales del perfil o comenzar nuevo personaje con base inicial realista y simular progresión hacia perfil objetivo; no asumir todos los skills a cero si el juego concede habilidades iniciales. Conservar bono referido elegible y opt-in, sin regalar SP automáticamente. Recalcular inversión, Omega, producción, tarifas, lotes Courier, flujo y recuperación, incluyendo entrenamiento por grupo; no multiplicar ciegamente el neto de flota base. Gráfica de ingresos, costos y ganancia frente al número total de cuentas (datos reales de simulación, no líneas decorativas). Indicar horizonte, unidades y supuestos constantes. Simulación temporal y acción Guardar como nuevo escenario, sin mutar original; Comparar abre A/B original/proyección. Advertir restricciones reales de boosting, recursos y mercado. Limitar trabajo repetitivo y solicitudes, cachear resultados por configuración y snapshot; probar rendimiento de 100 cuentas.

## 6. Pestaña Plan de acción
Guía estratégica: inversión inicial, requisitos, hitos de entrenamiento, inicio de operaciones, cambios Barge→Exhumer, mejoras de módulos/implantes, objetivo final, recuperación y flujo. Conservar Procurer→Skiff, Retriever→Mackinaw, Covetor→Hulk según compatibilidad y plan elegido. No imponer esa ruta a un fitting incompatible. Mostrar resumen por hito y por personaje, detalle de skills expandible, formato 24D 18H 5M (24 h/día y 60 min/h, sin redondear cada habilidad prematuramente). Simular requisitos, dependencias, SP parcial, atributos, implantes, tiempo de una cola por cuenta y aplicación opcional de 1M SP referido; no aplicar bonus dos veces. No inventar orden exacto sin validar. No ejecutar cambios ESI. Horizonte 1, 3, 6, 12 meses; preservar primer mes histórico de 28 días y períodos siguientes según convención existente verificada, indicar duración explícita y no confundir con vigencia comercial Omega. Si nueva simulación requiere otra convención, documentar y validar antes de sustituir. Modelar producción solo cuando requisitos cumplidos, con progreso por hitos reales; no extrapolar una tasa IV a V sin evidencia. Mostrar ganancia acumulada, costos e inversión con gráfico y tabla accesible, mismo motor de Resultados.

## 7. Pestaña Comparar
Dos escenarios guardados A/B a la vez; permitir también proyección temporal. Mostrar composición, perfiles, condiciones, rendimiento, bruto/neto, costo Omega, inversión, ISK/h, recuperación, ganancia por horizonte y diferencia por métrica. No adjudicar un ganador universal; distinguir menor inversión, mayor rendimiento y mayor ganancia. Señalar diferencias de supuestos, cotizaciones o fecha, permitir comparar con snapshot común sin modificar originales. Acción Comparar con/sin booster: duplicar escenario, mantener total de cuentas, elegir personaje que cambia de rol y fitting/perfil compatible, conservar material y condiciones, abrir Comparar. No inventar fitting ni skills. Mantener escenario base intacto. Acción comparar flota actual vs escalada.

## 8. Persistencia y seguridad
Autosave local de perfiles, fittings, escenarios y configuraciones; biblioteca de múltiples escenarios, duplicar, renombrar, editar, eliminar con confirmación; exportar/importar respaldo versionado sin tokens. Validar schema, tamaño, números finitos, IDs y referencias antes de aplicar. Importación corrupta o incompatible no elimina datos; advertir colisiones y resolver de forma no destructiva. Separar datos ESI de hipotéticos, conservar últimos válidos según permisos y política de almacenamiento existente. No almacenar secretos; mantener CSP y permisos mínimos. Sanitizar nombres y EFT para prevenir inyección. No modificar claves actuales sin migración y prueba de recuperación. Diferenciar cambios no guardados, guardado correcto, carga, error y datos obsoletos.

## 9. Especificación visual
Cuatro tabs internas: Escenario | Resultados | Plan de acción | Comparar. Encabezado PLAN OMEGA centrado, naranja de paleta existente, fondo EVE existente; selector de escenario activo accesible. Jerarquía editorial, no paneles dentro de paneles sin necesidad. En escritorio, dos columnas de campos equilibradas; en móvil una, sin overflow de página. Tablas anchas con scroll interno indicado. Título principal 28–32 px, secciones 20–24, subtítulos 16–18, etiquetas 13–14; controles compactos ~40 px, gaps 12–16 px, secciones 24–32 px, adaptar tokens reales. Misma altura y alineación, un chevron a la derecha solo en selectores/desplegables, no en números. Botones y campos funcionales, estados normal/hover/focus/selected/loading/empty/error/disabled. Naranja para títulos/acciones; verde beneficio positivo, rojo pérdidas, neutro para cero y valores informativos conforme política actual; no solo color. Cifras grandes, unidades ISK, ISK/h, m³/h de menor tamaño; alineación tabular. Formato duraciones 24D 18H 5M. Campos incompatibles ocultos, indisponibles con motivo breve. Resumen primero, detalles matemáticos, perfiles individuales y skills colapsados; operación/flota/reproceso aplicable/comercialización abiertos inicialmente, sin repetir formularios entre tabs. Modo avanzado de escalabilidad cerrado inicialmente. Respeto de preferencias Dark/Light, ES/EN, teclado, contraste, foco visible, reduced motion y accesibilidad. Gráficos con tabla o resumen equivalente. No usar datos falsos como resultados de producción.

Distribución: Escenario: selector de escenario → operación → flota → personajes/fittings → reproceso → comercialización → Ver resultados. Resultados: beneficio central → métricas en cuadrícula → dos rutas de valor → ranking/materiales → rendimiento individual → desglose → escalabilidad → Ver plan de acción. Plan: hitos verticales compactos → detalle por personaje → horizonte → gráfico/tabla. Comparar: selectores A/B simétricos → métricas alineadas → diferencias y condiciones → detalle opcional. En móvil mantener orden de lectura y controles de navegación accesibles. Las maquetas previas son referencia conceptual, no evidencia visual del sitio. Generar capturas reales antes de aprobación visual.

## 10. Textos de interfaz ES / EN
Integrar en catálogos existentes; nombres oficiales EVE sin traducciones inventadas. Español latinoamericano, conciso. Textos principales acordados (completar claves de errores, estados y ayudas conforme a convenciones del proyecto):

| ES | EN |
|---|---|
| Plan Omega | Omega Plan |
| Escenario | Scenario |
| Resultados | Results |
| Plan de acción | Action Plan |
| Comparar | Compare |
| Planifica, optimiza y escala tu operación minera. | Plan, optimize and scale your mining operation. |
| Escenarios guardados | Saved Scenarios |
| Escenario activo | Active Scenario |
| Mis personajes | My Characters |
| Mis fittings | My Fittings |
| Operación minera | Mining Operation |
| Composición de flota | Fleet Composition |
| Sistema solar | Solar System |
| Estación o estructura | Station or Structure |
| Actividad minera | Mining Activity |
| Material | Material |
| Cuentas Omega | Omega Accounts |
| Horas por día | Hours per Day |
| Días por mes | Days per Month |
| Actividad efectiva | Mining Uptime |
| Mineros | Miners |
| Booster | Booster |
| Cobertura de boosting | Boost Coverage |
| Tiempo activo del Industrial Core | Industrial Core Uptime |
| Importar fitting EFT | Import EFT Fit |
| Actualizar personaje | Refresh Character |
| Actualizar todos | Refresh All |
| Reprocesamiento | Reprocessing |
| Eficiencia de reprocesamiento | Reprocessing Yield |
| Tarifa de reprocesamiento | Reprocessing Fee |
| Especialista | Specialist |
| Intermedio con implante | Intermediate with Implant |
| Intermedio sin implante | Intermediate without Implant |
| Comercialización | Sales Configuration |
| Mercado de referencia | Reference Market |
| Sistema de origen | Origin System |
| Sistema de reprocesamiento | Reprocessing System |
| Destino de venta | Sale Destination |
| Método de valoración | Valuation Method |
| Promedio 7D | 7D Average |
| Promedio 30D | 30D Average |
| Vendedor automático | Automatic Seller |
| Venta directa | Direct Sale |
| Sin transporte | No Shipping |
| Courier | Courier |
| Valor bruto | Gross Value |
| Ganancia mensual | Monthly Profit |
| Ganancia acumulada | Cumulative Profit |
| Inversión inicial | Initial Investment |
| Recuperación de inversión | Investment Payback |
| Extracción crítica | Critical Mining |
| Desperdicio | Residue |
| Comprimido | Compressed |
| Reprocesado | Reprocessed |
| Escalabilidad de flota | Fleet Scaling |
| Flota actual | Current Fleet |
| Flota proyectada | Projected Fleet |
| Cuentas adicionales | Additional Accounts |
| Perfil de referencia | Reference Profile |
| Replicar habilidades | Replicate Skills |
| Comenzar desde cero | Start from Scratch |
| Guardar como nuevo escenario | Save as New Scenario |
| Comparar con/sin booster | Compare With/Without Booster |
| Ver resultados | View Results |
| Ver plan de acción | View Action Plan |
| Datos no disponibles | Data Unavailable |
| Datos estimados | Estimated Data |
| Datos desactualizados | Outdated Data |
| No se recupera en el período | No Payback Within Period |
| El escenario original permanece intacto. | The original scenario remains unchanged. |
| Permisos insuficientes. Usa un perfil manual. | Insufficient permissions. Use a manual profile. |
| No hay precio disponible para este material. | No price available for this material. |
| La simulación no garantiza disponibilidad de recursos ni precios de ejecución. | The simulation does not guarantee resource availability or execution prices. |

## 11. Secuencia de implementación y gates
No ejecutar todo como una reescritura. Cada bloque documenta cambios, evidencia y pruebas. Mantener aplicación funcional en cada etapa y evitar activar funciones incompletas como si estuvieran certificadas.

| Bloque | Entrega y gate |
|---|---|
| B0 | Auditoría exacta de baseline, inventario de comportamientos/IDs y tests, SHA y plan de migración; identificar discrepancias sin modificar negocio. |
| B1 | Catálogo SDE/Pyfa vigente, fichas EFT originales verificadas, fixtures independientes, recetas/compresión y compatibilidad. |
| B2 | Motor extracción/boost puro validado por módulo, nave, habilidad, drones, core, críticos/residuo. |
| B3 | Perfiles y entrenamiento granular, dependencias, hitos, SP y rendimiento temporal. |
| B4 | Integración económica con adaptadores compartidos, vendedor, precios, refinamiento, Courier y contabilidad. Regresión Ventas obligatoria. |
| B5 | Persistencia versionada, biblioteca y respaldo; pruebas de migración y aislamiento. |
| B6 | ESI multipersonaje o degradación manual documentada; seguridad y pruebas de permisos/concurrencia. |
| B7 | Escenario: UI y flujo completo; integración de perfiles y controles. |
| B8 | Resultados: métricas, ranking, rutas, desglose y datos faltantes. |
| B9 | Plan de acción: hitos, tiempos, horizonte y flujo. |
| B10 | Comparar A/B y duplicado con/sin booster. |
| B11 | Escalabilidad simple/avanzada y gráfica hasta 100; guardar y comparar; benchmark. |
| B12 | QA integral, capturas reales, revisión visual y gate de publicación del repositorio. |

## 12. Matriz de aceptación y regresiones
Automatizar cálculos puros y contratos de estado; hacer pruebas browser y manuales con fixtures deterministas y, cuando se autorice, ESI real por propietario. No usar tokens del usuario en fixtures. Registrar esperado, actual, versión y PASS/FAIL; no declarar pruebas no ejecutadas como aprobadas.

| ID | Prueba | Aceptación |
|---|---|---|
| M01 | Presets de cada nave/material/fit | Concordancia con fixture SDE/Pyfa equivalente y tolerancia justificada antes de prueba; discrepancias bloquean certificación. |
| M02 | Skills 0–V, implantes, upgrades y stacking | Cada modificador correcto, una sola aplicación, módulos inválidos no generan rendimiento. |
| M03 | Crítico y residuo | Cantidad esperada recibida y destruida separadas; no doble descuento. |
| M04 | Drones, ice, gas y ore | Ciclos, volumen, compatibilidad y límites por actividad validados. |
| M05 | Booster 0%, 100%, core parcial/inactivo | Sin bonus inexistentes; cero extracción del booster; cobertura no duplicada. |
| M06 | 5 mineros vs 4+1 booster | Total cinco, mismos supuestos, costos de cada rol y comparación correcta. |
| M07 | Fitting incompleto o desconocido | Error explicativo, no rendimiento inventado, original conservado. |
| T01 | Entrenamiento desde base y con SP parcial | Dependencias, nivel desbloqueado y tiempo correctos contra fixture independiente. |
| T02 | Bono 1M SP on/off | Elegibilidad explícita, aplicación única, no tiempo negativo. |
| T03 | Cambio Barge→Exhumer e implantes | Solo cuando requisitos satisfechos; costos y producción cronológicos. |
| T04 | Horizontes 1/3/6/12 | Misma configuración; períodos coherentes; duración 24D 18H 5M correctamente formateada. |
| E01 | Compresión y lotes | Valor y cantidades equivalentes según receta; volumen correcto, sobrantes conservados. |
| E02 | Reproceso 0%, 0.5%, 2% tarifa | Igual cantidad recuperada; solo cargo ISK cambia. |
| E03 | Perfiles V, IV con/sin implante | Yield correcto contra fixture independiente, estructura y material iguales. |
| E04 | Buy/Sell/directa y vendedores | Aplicar tasas correspondientes; seleccionar menor costo entre datos válidos y permitir override. |
| E05 | Precio manual, histórico regional, mercados locales | Fuente identificada; sin sustitución silenciosa; ausencia no equivale a cero. |
| E06 | Courier con un contrato y múltiples | Mismo resultado que motor existente, colateral Sell bruto, capacidad y redondeo por contrato; no doble conteo. |
| E07 | Courier apagado y datos faltantes | Apagado cero; encendido incompleto no disponible, no gratuito. |
| E08 | Bruto/neto/inversión/Omega | Conciliación aritmética por período; inversión no repetida; pérdida roja; payback válido. |
| E09 | Reprocesado y comprimido con mismo perfil comercial | Diferentes cantidades/volúmenes/costos reales, mismos parámetros, diferencia calculada correctamente. |
| E10 | Gas y falta de liquidez | No reproceso incompatible; advertencia/no disponibilidad según calidad de cotización. |
| S01 | 5→25→100→5 | 20/95/0 adicionales; composición correcta y recuperación idéntica del resultado base. |
| S02 | >100, decimal, negativo, base sin minero | Validación; no exceder límite ni guardar estado inválido. |
| S03 | Expansión avanzada | Suma exacta de grupos, perfiles independientes y sin identidad ESI clonada. |
| S04 | Replicar entrenado vs nuevo | Producción, inversión, entrenamiento y curva temporal reflejan estado inicial. |
| S05 | Guardar proyección y comparar | Nuevo escenario independiente; original intacto; sin cambios de ajustes globales. |
| S06 | Slider y gráfica 100 cuentas | Resultados reales, interfaz responsiva, ninguna llamada ESI por clon; benchmark documentado. |
| P01 | Autosave, recarga y respaldo | Datos restaurados y exportación sin tokens. |
| P02 | Importación inválida, migración y colisión | Datos previos intactos; aviso; recuperación verificable. |
| A01 | ESI múltiples personajes y refresh | Aislamiento, datos activos correctos, permisos mínimos. |
| A02 | Error, 429, expiración, logout, respuesta tardía | Caché válida, backoff, no pisar edición o identidad, sin falso cero. |
| A03 | Sin conexión/permiso | Perfil manual operativo y estado visible; sin promesas falsas. |
| U01 | 390/768/1440 px y breakpoints reales | Dark/Light × ES/EN, sin overflow de página, controles alineados, un chevron. |
| U02 | Teclado, foco, textos largos | Controles accesibles, sin clipping, feedback y semántica. |
| U03 | Estados vacío/carga/error/parcial/negativo | Mensajes correctos, no fake data, sin errores nuevos en consola. |
| R01 | Ventas, Courier, Refining, Producción, Inventario, otras vistas minería | Baselines intactos salvo cambio expresamente autorizado; pruebas existentes pasan. |
| R02 | Build e i18n | Proceso canónico reproducible, traducciones completas, CSP preservada. |

Pruebas existentes identificadas: `mining-smoke.cjs`, `mining-price-flow.cjs`, `mining-types.cjs`, `ice-settings.cjs`, `skills-integration.cjs`, `courier_math.test.cjs`, `freight-rounded199.test.cjs`, `refinery-profile.test.cjs`, `refinery-routes.test.cjs`, `material-economics.test.cjs`, `esi-appraisal200.test.cjs`, `browser_esi_settings.py`, `browser_select_chevrons.py`, `isk-color-policy.test.cjs`, `browser_theme.py`, `i18n-contract.test.cjs`, `test_modular_sources.py`, y suites CI vigentes. No desactivar tests para conseguir PASS; actualizar expectativas solo con justificación e independencia aritmética. QA final: suites Node/Python/legacy/browser y workflows definidos por AGENTS, capturas reales de ambos temas e idiomas, versión/commit/build verificados. No publicar hasta completar gates y revisión visual conforme al protocolo.

## 13. Riesgos y resolución
- Alto: motor histórico insuficiente para EFT arbitrario. Validar antes de exponer resultados; fallback explícito a referencias aproximadas etiquetadas, no sustituir cálculo solicitado silenciosamente.
- Alto: funciones globales S/C/DOM. Parametrizar y aislar; probar A/B y cambios de personaje sin mutación global.
- Alto: duplicación de bonos, tarifa en cantidades, Courier lineal, inversión repetida. Fixtures independientes y conciliación por etapa.
- Alto: ESI privado/multipersonaje o datos no disponibles. Reutilizar autenticación, no ampliar scopes sin necesidad, modo manual, sin secretos.
- Alto: migración y pérdida de datos. Respaldo y rollback previo, esquema versionado, pruebas de colisión.
- Medio: 100 cuentas, liquidez y disponibilidad. Agrupar perfiles, caché, no garantizar rendimientos ni venta inmediata; medir rendimiento local.
- Medio: regresiones visuales y de traducción. Usar tokens existentes, pruebas multidimensionales y revisión de capturas.

## 14. Anexo A — Inventario de fittings de referencia
Transcripción consolidada a partir de las configuraciones discutidas. Antes de activar presets, cotejar los EFT originales, nombres, cantidades, slots, CPU/PG, restricciones y datos SDE; no corregir silenciosamente. Nombres conservados en inglés. Los implantes van en perfil separado. Los fits de Ore se recuperan del repositorio y se validan sin inventarlos. Las cantidades de carga son inventario inicial, no consumo recurrente.

### A1. Hulk Gas
| Elemento | Básico | Tech II | Facción |
|---|---|---|---|
| Damage Control | Damage Control II | Damage Control II | Federation Navy Damage Control |
| Low slots adicionales | Inertial Stabilizers II ×2 | Igual | Igual |
| Extenders | Medium F-S9 Regolith Compact Shield Extender ×2 | Medium Shield Extender II ×2 | Caldari Navy Medium Shield Extender ×2 |
| Hardeners | Multispectrum Shield Hardener II ×2 | Igual | Caldari Navy Multispectrum Shield Hardener ×2 |
| Harvesters | Gas Cloud Harvester I ×2 | Gas Cloud Harvester II ×2 | ORE Gas Cloud Harvester ×2 |
| Rigs | Medium Core Defense Field Extender I ×2 | Medium Core Defense Field Extender II ×2 | Igual Tech II |
| Drones | Hobgoblin II ×5; Hornet EC-300 ×5 | Igual | Igual |

Implantes de gas: ninguno o GH-801/803/805 (1/3/5%; verificar denominación, efecto y compatibilidad).

### A2. Hulk Ice
| Elemento | Básico | Tech II | Facción |
|---|---|---|---|
| Upgrades | Ice Harvester Upgrade II ×3 | Igual | 'Ingenii' Ice Harvester Upgrade ×3 |
| Chipset | ML-3 Compact Mining Survey Chipset | Mining Survey Chipset II | Igual Tech II |
| Extender | Medium F-S9 Regolith Compact Shield Extender | Medium Shield Extender II | Caldari Navy Medium Shield Extender |
| Hardeners | Compact Multispectrum Shield Hardener ×2 | Multispectrum Shield Hardener II ×2 | Caldari Navy Multispectrum Shield Hardener ×2 |
| Harvesters | Ice Harvester I ×2 | Ice Harvester II ×2 | ORE Ice Harvester ×2 |
| Rigs | Medium Ice Harvester Accelerator I; Medium Processor Overclocking Unit I | Igual | Igual |
| Drone | Ice Harvesting Drone I ×1 | Ice Harvesting Drone II ×1 | 'Augmented' Ice Harvesting Drone ×1 |

Implantes Yeti IH-1001/1003/1005, ninguno o 1/3/5%; verificar.

### A3. Porpoise — NULLSEC - MAX MINING BOOST
- Damage Control II; Reinforced Bulkheads II.
- Large F-S9 Regolith Compact Shield Extender ×2; 50MN Cold-Gas Enduring Microwarpdrive; Multispectrum Shield Hardener II.
- Medium Industrial Core II; Mining Foreman Burst II ×3.
- Medium Command Processor I; Medium Transverse Bulkhead I ×2.
- Mining Drone II ×5; Acolyte II ×5; Infiltrator II ×5; Hornet EC-300 ×5.
- Mining Laser Optimization Charge ×5000; Mining Laser Efficiency Charge ×5000; Mining Laser Field Enhancement Charge ×5000; Mining Equipment Preservation Charge ×5000; Heavy Water ×3000.

### A4. Orca — NULLSEC - MAX MINING BOOST
- Damage Control II; Reinforced Bulkheads II.
- Large Shield Extender II ×2; Multispectrum Shield Hardener II ×2; EM Shield Hardener II.
- Large Industrial Core II; Mining Foreman Burst II ×3; Shield Command Burst II; Large Moon Ore Compressor I.
- Large Command Processor I; Large Transverse Bulkhead I ×2.
- Mining Drone II ×5; Ice Harvesting Drone II ×1; Hobgoblin II ×5; Hammerhead II ×5; Hornet EC-300 ×5.
- Mining Laser Optimization Charge ×5000; Mining Laser Efficiency Charge ×5000; Mining Laser Field Enhancement Charge ×5000; Mining Equipment Preservation Charge ×5000; Shield Harmonizing Charge ×5000; Shield Extension Charge ×5000; Heavy Water ×10000.

### A5. Rorqual — NULLSEC - MAX MINING BOOST
- Damage Control II; Power Diagnostic System II ×2; Capacitor Flux Coil II.
- Capital Shield Booster II; Shield Boost Amplifier II ×2; Multispectrum Shield Hardener II ×2; EM Shield Hardener II; Capital Capacitor Booster II.
- Capital Industrial Core II; Pulse Activated Nexus Invulnerability Core; Mining Foreman Burst II ×3; Shield Command Burst II ×2; Capital Moon Ore Compressor I.
- Capital Command Processor I ×2; Capital Capacitor Control Circuit I.
- 'Excavator' Mining Drone ×5; 'Excavator' Ice Harvesting Drone ×5; Mining Drone II ×5; Hobgoblin II ×5; Hammerhead II ×5; Hornet EC-300 ×5.
- Mining Laser Optimization Charge ×10000; Mining Laser Efficiency Charge ×10000; Mining Laser Field Enhancement Charge ×10000; Mining Equipment Preservation Charge ×10000; Shield Harmonizing Charge ×10000; Shield Extension Charge ×10000; Shield Command Burst Charge ×0; Heavy Water ×20000; Navy Cap Booster 3200 ×20.

Mindlink para boosters: ninguno, Mining Foreman Mindlink, ORE Mining Director Mindlink. Validar slots y efectos. Una carga ×0 no genera costo ni cantidad positiva; mantener como dato de origen si EFT lo incluye. Los drones de booster se valoran pero no extraen en Plan Omega.

## 15. Definición de terminado
El usuario puede crear/importar perfiles, configurar una flota heterogénea, simular actividad y boosting, comparar venta comprimida vs reprocesada con impuestos y Courier, planificar entrenamiento, guardar escenarios, comparar dos configuraciones y escalar hasta 100 cuentas sin alterar datos originales. Todos los cálculos certificados tienen evidencia independiente y los no disponibles se indican explícitamente. Las cuatro pestañas mantienen una fuente de verdad, los módulos previos no sufren regresiones y se cumple el protocolo visual y de publicación. Las verificaciones pendientes de este documento son gates de implementación, no resultados aprobados. La autorización del propietario cierra la definición funcional; no convierte los hallazgos parciales en certificación técnica.
