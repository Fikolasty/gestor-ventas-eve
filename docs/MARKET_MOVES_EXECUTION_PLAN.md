# Market Moves+ · Plan de ejecución

## Estado y orden de trabajo vigentes

1. **Minería.** Cerrar la revisión conjunta de sus cuatro cabeceras en la entrega v1.0.233. El [DSS](DSS.md#referencia-vigente--14-de-noviembre-de-2026) concentra las reglas de composición y controles que se reutilizan.
2. **Siguiente pasada.** Auditar los selectores de Minería y de la Biblioteca de Fittings por el riesgo recurrente de menú nativo, recorte y flechas desalineadas. Reutilizar el patrón ya aprobado y retirar reglas solo al comprobar sus consumidores y su efecto en ambos temas.
3. **Después.** Continuar con las vistas restantes por incrementos. Revisar cada familia de vistas a pantalla completa antes de extender un patrón. Conservar el motor y sus resultados al migrar la presentación.

Los acuerdos y maquetas anteriores se conservan como historial. La navegación vigente usa Ventas, Jita, Guías y Producción en la cabecera, y Minería y Habilidades dentro de Guías.

## Historial de entregas

### v1.0.214 — Estaciones y cabecera compacta de Materiales

El selector de estación aparece tras elegir el sistema y empieza en Todas las Estaciones. El filtro actualiza las cantidades y ambos presupuestos. El origen se consulta dentro del detalle plegable del material. La cabecera omite la lista repetida y alinea Orden e Inmediato con la tabla en escritorio. QA local: 216 Node, 16 Python y 6 Chromium con ESI simulado. Publicación pendiente de Actions y comprobación HTTPS.

### v1.0.215 — Materiales y cabecera principal

Los selectores rotulados aplican el inventario automáticamente. Los nombres largos se abrevian en el campo cerrado. Actualizar Precios pasa a la cabecera. Los dos presupuestos copiables usan cifras adaptables, con el verde semántico en el importe positivo de Orden. Divisores del presupuesto y del detalle alineados con la tabla. La cabecera principal usa divisores finos, iconos reducidos e interruptor centrado. Los relojes pasan al pie. Publicación pendiente de Actions y comprobación HTTPS.

### v1.0.216 — Edición de Disponible y costo de instalación

Disponible formatea cantidades y recalcula al escribir. Al abrir Resultado, se consultan los datos para estimar instalación cuando falta ese costo. Se conserva el costo manual y se ofrece reintentar si falta información. Publicación pendiente de Actions y comprobación HTTPS.

### v1.0.217 — Enlaces directos a pestañas

Las vistas principales y las tres pestañas de Producción tienen enlaces estables con fragmentos. Atrás, Adelante y Recargar restauran la vista. EVE SSO conserva el callback y restaura la pestaña de origen tras validar el retorno. Publicación pendiente de Actions y comprobación HTTPS.

v1.0.218 candidata. Guías integra la operación lunar, el fitting VRD y las herramientas originales. Pendiente de Actions y HTTPS.

v1.0.219 candidata. Escenario con encabezado editorial, pestañas centradas y nave ganadora con render oficial. Minería Lunar renombrada. Seis escenarios en Chromium coincidieron en cifras y ganadora con v1.0.218. Pendiente de Pages.

v1.0.220 candidata. Escenario completo con diseño editorial, controles reales, resultado destacado y herramientas originales. Pendiente Actions y verificación pública.

v1.0.221 candidata. Guías restaura el fondo de estación. Minería Lunar y Escenario comparten tipografía principal y panel. Se iguala la numeración, se retiran los iconos de información de los campos básicos y el detalle se abre en Comparar Naves. Pendiente Actions y verificación pública.

v1.0.233 candidata. Cuatro cabeceras de Minería centradas sin subtítulo, con filete y acento cobre comunes. Fittings & Inversión usa caja de título en el tab. Los párrafos de los pasos conservan la explicación. 64 comprobaciones Chromium, ocho capturas y 16 pruebas Python en la copia de publicación.

**v1.0.233 LIVE.** Fuente Fiko 4d38bd9, build d449a78, Pages 43642337134. Cuatro controles aprobados; HTML HTTPS idéntico a la compilación verificada (25b8c029729841746ea5e6a3ef1afc66399e9dfe).

Auditoría siguiente en curso. Chromium detectó fondo translúcido en el campo cerrado de los selectores de Herramientas aunque el menú era opaco. Candidata local de CSS con 112 comprobaciones de igualdad entre campo y menú a cuatro anchos en Dark/Light. Pendientes apertura, texto largo y teclado antes de publicar ese corte.

## Registro local importado de docs-handoff (329b2db)

> Nota de integración (Paso 06, D1 trasplante por bloques): este bloque reproduce el texto de la rama local `329b2db` (`Fikolasty/docs-handoff`) que no estaba en `origin/main` `47204b5`. El texto de main de arriba se conserva íntegro y es el estado publicado. Lo de este bloque es historia local: sus estados «vigente», «en curso» o «pendiente» son los de su fecha y no se han recertificado en la integración. La sección «OQS · punto de reanudación» se aplaza al Paso 08 (D6). Los enlaces a `OQS/` no resuelven hasta ese paso.

### OQS · punto de reanudación (2026-11-25)

*Paso 08 (D6): sección incorporada desde `329b2db`; historia local de su fecha, no recertificada en la integración.*

Segunda revisión independiente: OQ-006/007/009 cerrados por autorización, OQ-008 abierto. Build local especial y E2E EOS realizados; [informe](OQS/PYFA_AUTOMATED_REFERENCE_REPORT.md). Pendiente G08, interfaz completa y gates de producto. No publicar.

Dictamen previo G05 PASS registrado, OQ-006–009 en corrección automatizada. Ver [informe G08](OQS/PYFA_AUTOMATED_REFERENCE_REPORT.md) y [reconstrucción](OQS/PYFA_REPRODUCE.md).

Ampliación de referencia automatizada G06/G07 lista para revisión G08: [informe](OQS/PYFA_AUTOMATED_REFERENCE_REPORT.md). Scripts EOS y comparación de dominio, dos lotes reproducibles de 93 escenarios. Pendientes catálogo integral, mínimos mixtos elegibles y revisión independiente. Sin commits/publicación.

Decisión posterior del propietario: suspender Pyfa manual repetitivo. Ejecutar referencia EOS por lotes, comenzando G06 y reutilizando G09. [Informe automatizado](OQS/PYFA_AUTOMATED_REFERENCE_REPORT.md), script `tools/mining/omega_pyfa_reference.py`. Continuar matriz de cargas/implantes/drones y comparación G07 con motor integrado; revisión asesor G08. No publicar ni hacer commits.

Actualización posterior: G09 PASS independiente, registrado en [Quality Ledger](OQS/QUALITY_LEDGER.md). Reanudar por G05 (requisitos y compatibilidad del fitting completo), G06–G08 según dependencias. No repetir G09 ni la capacidad previa. Gas Cloud Harvesting V y Mining IV ya confirmados para el módulo 60314; el resto de requisitos del fitting permanece pendiente.

OQS v1.0 aprobado institucionalmente por el propietario y vigente localmente (2026-11-25). [Aplicación y piloto](OQS/MARKET_MOVES_IMPLEMENTATION.md) contiene aceptación por riesgo y G01–G09. Retomar Hulk Gas Tech II por tooltip/Module Stats G09 según handoff asesor, requisitos mínimos/compatibilidad G05, cargas/activación G06, fixture matemático integral G07 y revisión independiente G08. El asesor conserva la responsabilidad de revisión independiente. No repetir capacidad All 5 reportada ni alterar variantes. Trabajos independientes continúan según protocolo permanente; no realizar commits ni publicar OQS.

### Punto de reanudación de Plan Omega

- Pyfa R2: capacidad de los nueve fits observada, incluidas las cinco comprobaciones manuales del propietario. Usar las variantes corregidas y exigir EE-601 en requisitos e inversión del Hulk Ice Tech II. Continuar validación de activación, habilidades, cargas y fórmulas sin repetir capacidad.

- Pyfa aislado: primera ejecución sobre Porpoise variante aprobada, All 5. Detectado exceso de CPU 11.5 tf. Evidencia en la auditoría de fittings. Quedan ocho configuraciones y revisar condiciones del core/activación. El selector de importación de Windows requirió que el propietario abriera el XML; lectura de la ventana principal operativa.

- B5: esquema inicial de registros con campos explícitos y referencias entre perfiles, fits y flotas. Importación no destructiva devuelve colisiones para resolución. Faltan campos de escenarios completos, migración de ajustes y autosave desde UI. El esquema inicial permanece fuera del build público para evitar consolidar un formato incompleto.
- B7: montaje DOM accesible disponible en `omega-navigation.js`; revisar pruebas del especialista, integrar solo en la vista local y verificar teclado y diseño de los cuatro paneles. Pyfa portable sigue en validación aislada.

- Verificación actual local: 46 pruebas Omega. B4 ya valora lotes con snapshot explícito en modos Buy/Sell/Manual/Buyback, sin intercambiar lados ni ocultar precios faltantes. Pendientes cotizaciones reales, históricos y enlace a rutas. El siguiente incremento de interfaz debe reutilizar el módulo de navegación y mantener el acceso público actual hasta pasar los gates.

- Retomar automáticamente con «Continúa» bajo el protocolo permanente de AGENTS.md. Antes de terminar por un límite técnico, actualizar estas notas con cambios, pruebas, bloqueos y siguiente acción concreta.
- B1: Pyfa portable oficial v2.70.1 descargado y verificado en `.qa-previews/omega-pyfa-2701`. Siguiente acción: ejecutar los fittings con perfil de usuario aislado y registrar efectos, habilidades y CPU/PG. Auditoría estática de nueve variantes completada. El Rorqual queda excluido de activación hasta resolver el exceso de volumen de drones.
- B5: el lector versionado y la escritura validada en `omega-library.js` conservan los datos guardados ante borradores inválidos. Siguiente acción: concretar esquemas de perfiles, fittings, escenarios y referencias, luego conectar autosave y exportación. B7: `omega-navigation.js` ya define estado, foco y ARIA de cuatro pestañas. Siguiente acción: montar la navegación en la vista local con i18n y pruebas de navegador. 43 pruebas focales verificadas en conjunto.

### Colaboración de Plan Omega

- Integración local: 39 pruebas focales. B2 añade referencias aisladas de Ice Harvester I y Gas Cloud Harvester I contra datos SDE/Pyfa. B3 cruza hitos y ventanas operativas; B4 incorpora reproceso y vendedor; B10 distingue diferencias de datos y horizonte. La simulación integra extracción calificada y valoración por período, conserva producción si faltan precios y carga Omega por todas las cuentas. B5 inicia lectura versionada con validadores explícitos; faltan modelos concretos y escritura. Pendientes fittings completos en Pyfa, unión con catálogo y servicios, UI y gates de publicación.

- Integración local verificada: 24 pruebas Omega. Economía incluye inversión única y recuperación al cierre de período. Escalabilidad admite varios perfiles y dos modos de entrenamiento por perfil, con copias aisladas y referencias virtuales sin identidad ESI. Continúan en paralelo validación de hielo/gas, producción por hitos y adaptador de reprocesamiento. Sin activar ni publicar.

Primer trabajo en paralelo: entrenamiento con SP referido explícito, conciliación económica con Courier canónico, proyección de flota y revisión UX/QA de las cuatro pestañas internas. El build de datos de Pyfa quedó cotejado con el SDE; las ejecuciones completas de fittings siguen pendientes.

- El agente principal asigna áreas, dependencias y propiedad de archivos. Solo el propietario edita sus archivos hasta entregar o transferir explícitamente el trabajo.
- Los especialistas se consultan directamente. Para resolver una duda, comparten fuente o fixture, valor esperado, resultado real y supuesto pendiente. Las revisiones cruzadas son de lectura salvo transferencia de propiedad.
- Si la evidencia discrepa, reproducir el caso, fijar versiones y contrastar fuentes. El agente principal decide dentro del alcance aprobado y registra la resolución. Una validación pendiente no detiene frentes independientes.
- Entregas breves: archivos, pruebas ejecutadas y resultado, límites conocidos y dependencia siguiente. El agente principal revisa diferencias, ejecuta pruebas conjuntas y conserva los gates de activación y publicación.
- El Director del Proyecto decide desacuerdos técnicos y operativos dentro del alcance aprobado. Los especialistas debaten alternativas y se revisan directamente, sin usar al propietario como intermediario.
- El propietario conserva la última palabra. Escalar solo información inaccesible, una decisión personal, un cambio de alcance o un empate estratégico o discrepancia crítica que el equipo no pueda resolver. Presentar impacto, evidencia, opciones con sus consecuencias y recomendación del equipo. Las tareas independientes siguen en marcha.

### Plan Omega · primer incremento B2

- Incremento local: composición de efectos resueltos y generación de ciclos por fase, con tránsito de drones independiente. La selección de efectos y el stacking de Dogma siguen pendientes de validación con datos reales.
- B3 ya simula prerrequisitos recursivos, niveles en orden, SP parcial e hitos por objetivo. Quedan integración con perfiles, bono referido y cronología de naves/equipo. Doce pruebas sintéticas pasan.

- B2: adaptador local para un Strip Miner sin boost con atributos Dogma normalizados y requisitos explícitos, conectado mediante el contrato de ciclos. Los casos son sintéticos. Faltan validación Pyfa, catálogo actual, cascos, implantes, rigs, drones, hielo, gas y reglas de stacking/boost antes de cerrar B2.
- B3 iniciado en paralelo: umbrales enteros por rango/nivel y minutos Omega con SP parcial. Pendientes dependencias, cola, perfiles e hitos. Módulos aislados fuera del build publicado.

El motor ya pondera resultados normales y críticos, admite factores resueltos por ciclo y conecta grupos de mineros con un evaluador de fittings inyectado. Cuenta al booster sin atribuirle producción. Seis pruebas sintéticas. Pendiente el evaluador Dogma que resuelva requisitos, orden de efectos y stacking con datos verificados. Sin activación.

Motor puro local en `src/js/domain/omega-extraction.js`. Pondera fases excluyentes por actividad, cobertura y core. El core se expresa como fracción del tiempo cubierto. Mantiene producción y residuo separados y usa ciclos sin burst para drones. Recibe ciclos efectivos del futuro modelo de fittings. Todavía no determina atributos Dogma, críticos, stacking ni compatibilidades. Tres pruebas sintéticas pasan con `node --test tests/omega-extraction.test.cjs`. Integración y publicación pendientes.

### Plan Omega · B0 en curso (2026-11-24)

- Correcciones autorizadas registradas como variantes de validación en la auditoría de fittings. Confirmado typeID 41200, ranuras corregidas y modificador Dogma del Command Processor. Validación integral en Pyfa y activación pendientes.

- Cotejo SDE inicial de los nueve fittings y fuentes de Ore en [PLAN_OMEGA_FITTING_AUDIT.md](PLAN_OMEGA_FITTING_AUDIT.md). B1 pendiente de validación completa en Pyfa.

- LIVE v1.0.235 comprobada por HTTPS: blob `0690cbdcb38608b1152a50e2fbc33c148bee7f1d`. Fuente `8cd3eb00cad7c69d87260ff5ba6fe1d2a5e76be5`, compilación y main remoto `47204b5697573fc9492cb50a03e25c71541dc9ec`. El checkout principal parte de `61ced55` con cambios locales acumulados. Preparar implementación desde una copia limpia de main remoto.
- `mining-smoke.cjs` y `mining-price-flow.cjs` pasaron en la copia aislada de la release. Auditoría completa y nueva matriz B0–B12 pendientes.
- La versión pública usa tablas Pyfa históricas e interpolación. El propietario confirmó que el anexo A es la fuente de los fittings y autorizó cotejarlo directamente con SDE/Pyfa, sin esperar EFT originales.
- Primer cotejo contra Tranquility `20261120T165826Z`, build `3724492`, tabla `types`: cascos Hulk `22544`, Porpoise `42244`, Orca `28606`, Rorqual `28352`; Gas Cloud Harvester I `60313`, ORE Gas Cloud Harvester `60315`, Large Moon Ore Compressor I `62631` y Capital Moon Ore Compressor I `62636`, todos publicados. `Shield Command Burst Charge` no coincide con un nombre inglés exacto en esa tabla. La línea del anexo lleva cantidad cero y se conserva como incidencia de origen sin valor económico. Identidad en catálogo no certifica montaje. Quedan por cotejar las demás filas y validar slots, restricciones, habilidades, CPU/PG y resultados en Pyfa. Sin cambios de producto ni publicación.

**Estado histórico · 7 de noviembre de 2026.** Fase 2 en revisión visual. Referencia operativa v1.0.211. El alcance comprende todas las herramientas, la navegación, Ajustes, Perfil, las guías y las reglas visuales compartidas.

### Estado y orden de trabajo vigentes

1. **Minería.** Cerrar la revisión conjunta de sus cuatro cabeceras en la entrega v1.0.233. El [DSS](DSS.md#referencia-vigente--14-de-noviembre-de-2026) concentra las reglas de composición y controles que se reutilizan.
2. **Siguiente pasada.** Auditar los selectores de Minería y de la Biblioteca de Fittings por el riesgo recurrente de menú nativo, recorte y flechas desalineadas. Reutilizar el patrón ya aprobado y retirar reglas solo al comprobar sus consumidores y su efecto en ambos temas.
3. **Después.** Continuar con las vistas restantes por incrementos. Revisar cada familia de vistas a pantalla completa antes de extender un patrón. Conservar el motor y sus resultados al migrar la presentación.

Los acuerdos y maquetas anteriores se conservan como historial. La navegación vigente usa Ventas, Jita, Guías y Producción en la cabecera, y Minería y Habilidades dentro de Guías.

### Forma de trabajo

Una decisión por revisión. Cada revisión tiene una recomendación, una comparación visual cuando ayuda y una pregunta concreta. El registro recoge el acuerdo y la captura de referencia. Si una prueba revela un problema, se corrige el patrón antes de replicarlo. Trabajaremos con datos simulados en las maquetas y con casos reales controlados en las entregas de ESI y cálculo.

| Paso | Entrega y trabajo | Decisión o condición para avanzar |
| --- | --- | --- |
| 1. Navegación | Comparar acceso agrupado y directo en la misma pantalla. Después resolver dónde aterriza un visitante sin sesión y cómo vuelve a una operación en curso. Mapear Ventas, Jita, Inventario, Producción, Minería, Habilidades, Guías y Perfil/Ajustes. | Aprobar el mapa y el acceso a cada herramienta. |
| 2. Referencia visual | Mostrar Inventario, Ventas, Producción y Ajustes completos a 1440 px en Dark y Light. Incluir flujo inicial, resultado, detalle y menú desplegado donde corresponda. Revisar título, tabla, color, filete, iconos, mensajes, espacios y ayudas. | Aprobar las composiciones y registrar medidas, tokens, estados y ejemplos de texto. |
| 3. Preparación técnica | Mapear los dueños de CSS, estado, datos y fórmulas. Guardar casos de referencia para pegado, cotizaciones parciales, venta, SIGMA, producción, minería, reproceso y habilidades. Clasificar títulos, banners, relojes y controles como conservar, unificar, mover o retirar. | Tener resultados de referencia reproducibles y dependencias claras antes de tocar cada módulo. |
| 4. Base e Inventario piloto | Montar cabecera, estructura de página, tablas y controles compartidos en una versión de trabajo. Conectar pegado y ESI al lote común. Probar un hangar real, contenedores, stock bloqueado, datos en caché, errores y estructuras sin nombre. | El lote coincide con el origen y llega a su destino con cantidades y procedencia correctas. |
| 5. Migración | Mercado primero y Producción después, por su relación con el lote. Incorporar Minería, Habilidades, Perfil, Ajustes y Guías con los patrones aprobados. Retirar CSS anterior cuando desaparezcan sus dependencias. | Por módulo, comprobar accesos y equivalencia numérica. Registrar cambios económicos o de permisos por separado. |
| 6. Publicación | Revisar las vistas migradas en ES/EN y Dark/Light a 390/630/980/1440 px, con teclado, texto largo y estados de error. Ejecutar pruebas completas y verificar Actions, Pages y HTTPS. | Declarar publicada únicamente una entrega certificada. |

Un frente de implementación por vez. Las maquetas y las pruebas focales sirven para iterar rápido. La suite completa se reserva para cerrar una entrega publicable. En la primera revisión visual, se usarán cifras de ejemplo conciliadas, sin depender de la red ni de una sesión EVE.

### Decisión histórica · navegación propuesta

**Por áreas.** Inventario, Mercado, Industria y Habilidades en la cabecera. Mercado muestra Ventas y Jita en su segunda línea. Industria muestra Producción y Minería. Guías y Perfil quedan como accesos globales. La aprobación se limita a la arquitectura de navegación. La forma, tipografía, color y los elementos de la cabecera se revisarán en las composiciones completas.

### Decisión aprobada · primera visita

**Abrir en Inventario.** Mostrar el pegado listo para usar y la entrada a EVE como opción. Se puede empezar sin cuenta, con una guía breve accesible desde la propia pantalla.

Retomar un trabajo durante la sesión y abrir enlaces directos se especifican aparte de la pantalla inicial.

### Decisión abierta · lenguaje visual compartido

La revisión de escritorio compara Inventario con un lote seleccionado, Ventas con un cálculo de ejemplo, Producción con sus materiales y Ajustes con permisos de EVE. Incluye aparte el primer acceso a Inventario sin sesión. Misma cabecera y eje para el título principal, navegación local junto al título, filete ahusado después del encabezado y tratamientos repetibles para tabla, importe, controles y guía.

Revisión `mm-product-review-r4`, ES a 1440 px en Dark y Light. Títulos, etiquetas y botones en caja de frase. Se retiran los subtítulos de página que repetían la tarea. Las ayudas breves son desplegables neutros. Ajustes usa pestañas horizontales. El nombre del piloto abre un menú con Perfil y Desconectar.

Los datos y cálculos son de ejemplo. Chromium comprobó geometría de los paneles entre temas y el anclaje y cierre con Escape del menú a 390, 630, 980 y 1440 px. Las ayudas se probaron abiertas en ambos temas. Los cambios quedan en la maqueta. Falta revisar el texto EN, la integración con los flujos y el uso de imágenes oficiales antes de aprobar la referencia de implementación.

#### Dirección aprobada · tipografía

La revisión `mm-product-review-r5` prueba [DM Sans](https://fonts.google.com/specimen/DM+Sans) como familia única. Título de página de 54 px y peso 500 en escritorio, título de sección de 21 px, importes principales de 40 px con cifras tabulares y ayudas de 16 px con interlineado de 1,6. La comparación A/B muestra la misma vista de Ventas en Dark y Light. Las tablas conservan una densidad compacta. El movimiento de entrada de Perfil y la ayuda dura 160 ms y respeta la preferencia de movimiento reducido.

Referencias de esta pasada · [Crypgo](https://crypgo-lp.framer.website/) por la jerarquía tipográfica y [Atomic](https://atomic-template.framer.website/) por la separación de bloques. Chromium verificó la carga de DM Sans, la geometría entre temas y la apertura de Perfil a 390, 630, 980 y 1440 px. El propietario eligió la dirección B. Implementación pendiente del cierre visual.

#### Nombres y primera pantalla

La navegación muestra **Lotes** y la primera pantalla se titula **Preparar un Lote**. Inventario describe el origen de EVE. Tasación describe la valoración de mercado. El lote seleccionado puede pasar a tasación o a Producción. Dentro de Mercado, la revisión muestra **Vender** y **Comprar**, con **Comparar Rutas de Venta** como encabezado de Vender.

La maqueta `mm-product-review-r6` aplica mayúscula inicial a palabras principales de títulos, pestañas, botones, etiquetas y ayudas desplegables, con artículos, preposiciones y conjunciones en minúscula cuando van en medio. Las opciones de menú y los textos corridos conservan caja de frase. La primera visita deja el origen, el campo y la acción a la vista. Las entradas de las otras pantallas siguen la misma estructura con resultados y tablas delimitados. Referencia aprobada de estructura y densidad · [EVE Reactions Calculator](https://reactions.coalition.space/). Referencia de tasación · [Janice](https://janice.e-351.com/). Capturas ES a 1440 px en ambos temas. Chromium comprobó la coincidencia entre pestaña y título, una opción de menú en caja de frase y la geometría de los paneles a 390, 630, 980 y 1440 px.

### Registro

| Decisión | Estado |
| --- | --- |
| Alcance de producto completo. Inventario es el piloto de implementación. | Acordado |
| Navegación por áreas. | Acordado |
| Primera visita directamente en Inventario. | Acordado |
| DM Sans y peso medio como dirección tipográfica. | Acordado |
| Lotes en la pestaña y Preparar un Lote en el título. Mayúsculas selectivas en etiquetas de interfaz. | En la maqueta |
| Acceso de cabecera desconectado: Conectar (ES), Login (EN). | Acordado |
| Vender y Comprar dentro de Mercado. | En la maqueta |
| Cabecera, plantillas y sistema visual. | En revisión de escritorio |

[Esquema de producto](MARKET_MOVES_PRODUCT_BLUEPRINT.md) · [DSS](DSS.md)

#### Uso del espacio y acciones de cabecera

La maqueta `mm-sales-grid-r1` usa el título **Comparar Rutas de Venta** y una retícula de tres columnas para Venta Bruta, Deducciones e Ingreso Neto Estimado. Los tres bloques tienen la misma escala de texto. El desglose del lote queda en una tabla a todo el ancho. Propuesta pendiente de revisión.

La primera visita `mm-product-review-r7` muestra **Conectar** en español. La futura versión inglesa usará **Login** según la decisión del propietario. Capturas locales Dark y Light. La revisión de idioma completo corresponde a la fase de validación.

La variante `mm-sales-heading-r1` prueba el título de Ventas centrado, en mayúsculas y peso 700. La posición se verificó a 390, 630, 980 y 1440 px sin solapamiento con las pestañas. Variante visual pendiente de elección.

#### Revisión de Lotes y Mercado

La maqueta `mm-sales-polish-r1` acorta la navegación y aplica versales a Escenario de Venta, Publicar Órdenes en Jita y Detalles del Lote. El escenario ocupa una fila en escritorio. Ver Alternativas y Ver Pasos se agrupan en el encabezado del plan. Se retiran el contador y el origen de envío de la vista principal. Las deducciones se abren bajo su importe y la hora de cotización del ejemplo queda en la ayuda del cálculo. Cifras de ejemplo conciliadas. Capturas Dark y Light a 1440 px, desglose abierto y cerrado verificados. Revisión local pendiente.

La revisión `mm-sales-scenarios-r2` usa **ESCENARIOS** a 30 px en escritorio, centrado verticalmente con los campos. Al apilar la fila, el encabezado pasa encima de los controles y baja a 25 px. La ayuda se llama **Cálculo del Ingreso Neto**. Aplicar la misma lógica de alineación en secciones comparables, según el espacio y la jerarquía. Chromium verificó Dark y Light a 390, 630, 980 y 1440 px.

La revisión `mm-sales-scenarios-r3` cambia el rótulo del tercer importe a **Después de Deducciones**, en lenguaje directo. Capturas locales Dark y Light a 1440 px, cálculo de ejemplo conciliado.

La comparación `mm-sales-numbers-font-comparison-r1` prueba Segoe UI como aproximación visual a la captura de Codex y DM Sans con Barlow Condensed 600 para los tres importes del resumen. Chromium verificó las fuentes renderizadas y el ajuste a cuatro anchos. Los dígitos de Barlow tienen el mismo ancho en ambos temas. El propietario prefirió B y se adopta como base visual para importes grandes.

#### Primera revisión de Comprar

La maqueta `mm-market-buy-r1` aplica el patrón de Mercado a **Comprar en Jita**. Escenarios reúne Finalidad, Modalidad y Envío. El presupuesto usa Compra, Gastos de Compra y Costo Total. La fórmula de envío se consulta en el desglose y el costo usa el importe redondeado. Capturas Dark y Light a 1440 px, con desglose abierto y cerrado. Chromium comprobó cuatro anchos, carga tipográfica y equivalencia de geometría entre temas. El ejemplo de uso personal cuadra. Reventa y cotizaciones parciales siguen pendientes de maqueta. Los datos y controles de presupuesto son de muestra.

La variante `mm-market-buy-four-columns-r1` separa **Compra**, **Comisión**, **Envío** y **Costo Total**. Comisión corresponde al broker de la orden de compra. Los débitos llevan signo y color, el cero es neutro. La fórmula de envío es secundaria y se abre desde la columna Envío. Se capturaron uso personal, reventa y cotización parcial en Dark y Light a 1440 px. La reventa aparece bajo el presupuesto, con impuestos y comisiones de venta separados del costo de compra. Si falta un precio, la maqueta muestra la compra cotizada y el costo total pendiente. Chromium comprobó geometría en ambos temas a 390, 630, 980 y 1440 px. El propietario aprobó la base visual de cuatro columnas.

#### Revisión del resto del producto

La maqueta `mm-product-remaining-r2` reúne Lotes, Producción, Minería, Habilidades, Ajustes y Guías. Extiende el título centrado, el filete y el patrón de escenarios. Aplica foco, proximidad, espacio y repetición como criterios de revisión, a partir de las referencias aportadas por el propietario. La descarga en Minería se define una vez en el escenario. Habilidades agrupa la elección de plan en pestañas y destaca la copia como acción principal. Guías prueba una explicación en tres pasos con regreso a Lotes.

Capturas ES a 1440 px Dark y Light, seis vistas inspeccionadas. Chromium verificó geometría equivalente a 390, 630, 980 y 1440 px. Minería carga los tres iconos del servicio de imágenes EVE y usa los datos de referencia del proyecto. Las demás vistas usan estados de muestra. Los controles de la maqueta representan los flujos. Queda por validar el traspaso real de un mismo lote al cambiar de herramienta. Revisión local pendiente.

#### Escenarios y disponibilidad automática en Producción

La maqueta `mm-production-stock-r1` muestra Receta, Trabajos, Ejecuciones por Trabajo y Eficiencia de Materiales. El motor redondea los materiales por trabajo, por lo que dos planes con las mismas ejecuciones totales pueden requerir cantidades distintas. Plano, TE, instalación, slots y logística se revisan en el perfil industrial. El modo de adquisición queda junto al presupuesto.

Propuesta para la implementación. Al entrar a Producción con permiso de inventario, consultar las ubicaciones elegibles del personaje y sumar por ID del sistema elegido en los ajustes de Industria. El sistema industrial existente está en Perfil Industrial y Logística. Reusar ese valor como fuente de configuración compartida. Conservar los IDs solares de las ubicaciones y la vigencia del inventario de ESI. Incluir hangares personales y contenedores compatibles, separar bloqueados y excluir ubicaciones cuyo sistema no se pudo confirmar. Señalar cobertura parcial cuando afecte a materiales de la receta. Si la consulta falla, el stock desconocido se distingue de cero. Reusar caché según vigencia y descartar respuestas de otro personaje o sistema.

Disponible sigue editable. Una corrección reemplaza el valor de EVE para el mismo personaje, sistema y material hasta que se elija volver a EVE. La cantidad en el sistema no implica que las pilas estén en el mismo hangar. Mostrar ubicaciones en el detalle. La consulta automática sustituye la acción de importación de la vista. Al implementar, actualizar el texto de permiso de inventario para explicar la consulta al entrar y revisar ES/EN. Los nombres de materiales de EVE se conservan como datos de catálogo.

Capturas de maqueta ES Dark/Light a 1440 px, ajuste y paridad verificados a 390/630/980/1440. Ejemplo de Coolant con 3,700 y 2,500 unidades en dos ubicaciones y una corrección manual de Oxygen. Consulta automática y edición real pendientes de implementación y prueba.

#### Comparación de compra en Producción

La maqueta local `mm-production-compare-r1` sustituye el selector de adquisición y las columnas de precio y compra por **Orden** e **Inmediato**. Cada columna muestra el presupuesto del lote en la cabecera y el costo de la cantidad por comprar junto a la cotización por unidad en cada fila. El ejemplo usa Jita Buy más una comisión simulada del 3 % para Orden y Jita Sell para Inmediato. Las filas concilian con −288,799,640 y −301,060,000 ISK, respectivamente.

Las ubicaciones pasan al detalle de cada material. La maqueta lo ilustra con Coolant. Queda propuesto llevar los parámetros de instalación, habilidades y logística a Ajustes de Industria y mostrar la cantidad fabricada en Resultado.

Capturas ES a 1440 px inspeccionadas en Dark y Light con el detalle cerrado y abierto. Paridad y contención verificadas a 390, 630, 980 y 1440 px. Cifras simuladas. Aprobación visual, implementación y revisión EN pendientes. La última LIVE sigue siendo v1.0.211.

En `mm-production-compare-r2`, **Precio Unitario** tiene su propia subcolumna a la derecha de **Costo** en cada modalidad. El presupuesto permanece en la cabecera de cada grupo. Verificados los ejes en Chromium en ambos temas y cuatro anchos, sin desplazamiento horizontal en la tabla a 980 y 1440 px. Capturas ES revisadas con el detalle de Coolant abierto y cerrado. Base visual aprobada por el propietario. Implementación y revisión EN pendientes. La siguiente vista por diseñar en Producción es Resultado, incluida la cantidad a fabricar.

#### Resultado de Producción

`mm-production-result-r1` conecta **Ver Resultado** con una vista de tres columnas y permite volver a Materiales conservando el estado del detalle y devolviendo el foco al botón. El caso simulado fabrica 40,000 bloques. Con 12,000,000 ISK de envío de materiales y 9,600,000 ISK de instalación, el desembolso es de 310,399,640 ISK por Orden y 322,660,000 ISK en Inmediato. El costo por bloque se calcula a partir del total antes de redondear para mostrar dos decimales. El desglose también muestra el costo económico, que suma el valor neto estimado del inventario utilizado. Esta vista de maqueta se centra en fabricación. La presentación de tiempo, salida a mercado y beneficio requiere revisión separada, manteniendo esos cálculos disponibles en el motor existente.

Capturas locales ES de resumen, desglose abierto y cotización parcial a 1440 px en ambos temas. Chromium verificó navegación, foco, importes y geometría del desglose a 390, 630, 980 y 1440 px. Pendientes la revisión visual, la integración con el motor, la copia de cifras y la revisión EN. Última LIVE registrada v1.0.211.

La composición de Resultado recibió el visto bueno con un ajuste de ayuda. En `mm-production-result-r2`, la explicación de desembolso e inventario aparece al abrir **Qué Incluye el Costo** debajo de la tabla. Capturas ES revisadas con la ayuda abierta y cerrada a 1440 px en ambos temas. Chromium comprobó teclado, visibilidad y paridad geométrica a 390, 630, 980 y 1440 px. El propietario aprobó la maqueta final. El siguiente paso es integrar Materiales y Resultado con el motor de Producción y validar que ambos presupuestos concilien con el costo por bloque, incluida la cobertura parcial de precios.

#### Materiales y Resultado integrados localmente

Ambas modalidades reutilizan `productionEstimate` con el mismo plan y cotizaciones. Orden aplica la comisión de compra sobre Jita Buy e Inmediato usa Jita Sell. Un precio manual se aplica a ambas modalidades y conserva su tratamiento de comisión. Cada presupuesto requiere cobertura de sus faltantes. Un faltante sin cotizar en una modalidad deja pendiente solo su importe. El desembolso de fabricación agrega instalación y envío de materiales, exige que el envío esté asignado y divide por los bloques fabricados. El envío de salida y la modalidad con descuento siguen disponibles para el análisis de venta. El costo con inventario requiere además el valor neto del stock consumido.

Build local sobre fuentes v1.0.211. Pasaron 215 pruebas Node, 16 Python, ocho comprobaciones heredadas y 14 pruebas Chromium de Producción e Inventario. Se verificaron copia, datos parciales, precio manual, navegación, teclado y composición ES/EN Dark/Light en cuatro anchos. Capturas en `.qa-audit/production-compare-integration-r2` con cotizaciones simuladas. El paso de inventario automático por sistema y el cambio de cabecera global y tipografía siguen en el plan. Sin validación con un personaje real. El checkout local contiene trabajo previo y su HEAD corresponde a un cierre histórico. Para publicar se requiere integrar este incremento sobre el `main` remoto con Fiko y verificar Actions, Pages y HTTPS. Última LIVE registrada v1.0.211.

#### Precio del Fuel Block y beneficio por modo de venta

**Rentabilidad en Jita** muestra los precios Sell y Buy del Fuel Block y el beneficio del lote para las dos modalidades. Reutiliza la contabilidad económica del motor con un modo común de compra de materiales. El análisis desplegable conserva los escenarios con precio manual. Regresión local con beneficio y pérdida, cambios de costo de insumos y una cotización faltante. Capturas Dark/Light y resultado local listos para revisión. Publicación pendiente. El inventario por sistema sigue en el plan. [Paquete de continuidad](HANDOFF_PRODUCTION_PROFIT.md)

#### Inventario por sistema y precios de los faltantes

**Importar inventario ESI** abre el selector de sistema antes de la primera consulta de activos. La resolución acepta nombre exacto o ID y confirma el sistema antes de pedir el inventario. ESI pagina activos por personaje. La aplicación filtra por ID solar al resolver los hangares o estructuras y conserva en Disponible únicamente las cantidades de ubicaciones confirmadas del sistema seleccionado. Una consulta correcta actualiza la tabla en un paso y solicita Jita Buy, Jita Sell y la referencia de instalación. El costo por fila toma las unidades que faltan y aplica las tasas vigentes del modo. Los presupuestos suman los costos de compra de cada modo.

El último inventario correcto se mantiene si falla una consulta. Las ediciones manuales siguen disponibles. Un cambio de personaje o de permisos descarta el inventario de EVE y recupera las cantidades manuales de la sesión. Una ubicación sin sistema confirmado se señala como cobertura incompleta y bloquea el presupuesto y la rentabilidad si podría cambiar los faltantes. El permiso existente de estructuras permite resolver más ubicaciones cuando EVE lo autoriza. La cobertura y las cotizaciones se probaron con ESI y SSO simulados. Compilación local y publicación pendiente. [Continuidad de Producción](HANDOFF_PRODUCTION_PROFIT.md)

Verificación local final. Pasaron 216 pruebas Node, 16 Python y 13 Chromium de Producción e Inventario. Capturas ES Dark/Light a 1440 px revisadas con el selector y el detalle abiertos. Chromium comprobó ES/EN y 390, 630, 980 y 1440 px. El caso simulado suma 5,000 unidades de dos estaciones, descarta 99,000 de otro sistema y cotiza las 2,200 faltantes a 20 ISK por unidad en compra inmediata, por un costo de 44,000 ISK para esa fila. El presupuesto de compra inmediata del lote fue 36,944,000 ISK.

#### Revisión visual de Producción

Tras revisar la captura del sitio público, el propietario pidió un panel doble, menos texto y pestañas consistentes. La versión local muestra **Sistema del Inventario** y **Precios de Jita** lado a lado. El sistema queda visible antes de importar y el botón de actualizar se ubica junto a las cotizaciones. Se retiraron el subtítulo, la nota permanente y la repetición del piloto. El estado del inventario aparece después de consultar. Las pestañas conservan sus IDs y admiten flechas, Inicio y Fin. Capturas de escritorio en `.qa-audit/production-stock-panels-r1`. Dirección visual pendiente de revisión. La copia pública comprobada todavía corresponde a v1.0.211.

**Publicación v1.0.212 en curso.** Fuente Fiko `5d2618c3425bd8468a73be03b0a720f235f90ac7` sobre `main` remoto `7214b9baa33149c7f3b38c13c3a3424a9c7478fb`. Se aislaron trece archivos de la entrega. Build local del candidato LF de 2,719,688 bytes con blob `24149619c013a39cd10b9fd6ff6ee1a3b174eaa7`. Pasaron 216 Node, 16 Python y 13 Chromium focales. Actions Versiones, Build y Minería completadas. [Rebuild y Pages](https://github.com/Fikolasty/gestor-ventas-eve/actions/runs/43291576064)

El primer gate quedó en 167/168 Chromium por desborde de la tabla a 980 px en Linux. La corrección Fiko `769e6e96ac1c18db3af4df4d6130fb92e76460cc` limita la retícula a anchos intermedios y conserva el test de ajuste. La prueba focal comprueba Arial y Verdana además de la fuente normal. Pasaron 216 Node, 16 Python y las dos pruebas Chromium focales sobre el build aislado. Capturas finales revisadas en Dark y Light. HTML candidato LF de 2,720,408 bytes y blob `5342e27c1d66bc42c1aa5f69d554b3e60288e9f9`. [Segunda ejecución de Rebuild y Pages](https://github.com/Fikolasty/gestor-ventas-eve/actions/runs/43293978484)

**v1.0.212 LIVE.** La segunda ejecución pasó Chromium completo y desplegó Pages. Cuatro Actions verificadas. El HTML público coincide con el build local y el blob de GitHub. Una prueba en Chromium sobre el sitio público confirmó que el sistema aparece directamente en Materiales. [Cierre en DSS](DSS.md)

#### Sistema predeterminado y selección del inventario

Ajustes guarda Sistema de Producción con la persistencia existente. Materiales usa ese sistema al entrar con acceso ESI y permite elegir otro de los sistemas confirmados del inventario personal. La selección manual dura la sesión. El cambio de sistema reutiliza la consulta del personaje y aplica las cantidades automáticamente. Las estaciones que aportan al plan se muestran en la cabecera de inventario y el desglose por contenedor queda en el material. El precio y el presupuesto de los faltantes se recalculan.

En el panel derecho, Orden e Inmediato muestran el presupuesto como magnitudes neutras. El rojo se conserva en los costos por fila y el signo mantiene su sentido en Resultado. Se retira el botón Ver resultado de Materiales. Revisión local sobre v1.0.212. La publicación del nuevo incremento queda pendiente.

QA local. 216 Node, 16 Python y 14 Chromium de Inventario y Producción. Se comprobó que Ajustes guarda el sistema, el desplegable abre fuera de su contenedor, la elección manual conserva la preferencia y el presupuesto queda en color neutro. Capturas ES revisadas a 1440 px en ambos temas y composición comprobada a 390, 630, 980 y 1440 px. ESI y SSO simulados.

Publicación v1.0.213 iniciada con Fiko sobre el build público de v1.0.212. Fuente `6efabbb31046bdaa7f6ddbd5786af5d105f43d97`. El checkout aislado pasó el build, 216 Node y 16 Python. [Rebuild y Pages](https://github.com/Fikolasty/gestor-ventas-eve/actions/runs/43303768606)

**v1.0.213 LIVE.** Cuatro Actions aprobadas y HTML verificado por HTTPS. El siguiente paso es verificar con un personaje real el sistema predeterminado, las estaciones de origen y el recálculo del presupuesto al cambiar de sistema. [Cierre en DSS](DSS.md)

#### Filtro de estación en Materiales

Después de elegir el sistema de inventario se ofrece un selector de estaciones y estructuras confirmadas de ese sistema. Todas las Estaciones es el estado inicial. Elegir una actualiza Disponible, Por Comprar, el origen del stock y los presupuestos de Orden e Inmediato. Cambiar de sistema restablece el filtro. La estación seleccionada dura la sesión y utiliza el catálogo ESI de la consulta existente.

Candidata local sobre v1.0.213 LIVE. Pasaron 18 pruebas Node y 6 Chromium, con ESI simulado. Se verificó el recálculo por estación, el retorno a todas las estaciones y la composición en ambos temas a 390, 630, 980 y 1440 px. Capturas ES de escritorio revisadas. Publicación y verificación con un personaje real pendientes.

#### Cabecera compacta de Materiales

La cabecera conserva los selectores y las acciones. El estado de éxito se anuncia a tecnologías de asistencia y los avisos de inventario incompleto o fallido siguen visibles. El origen del stock queda plegado en el detalle de cada material. En escritorio, Orden e Inmediato comparten ejes con sus columnas. Revisión local sobre v1.0.213. Pasaron 18 Node y 6 Chromium con ESI simulado. Capturas ES revisadas en Dark y Light a 1440 px. Publicación pendiente.

**v1.0.214 LIVE.** Fuente Fiko `7e9aa9d`, build `25b0b145`. Chromium y Pages aprobados en el run 43307340682. HTML público, GitHub y build local idénticos, blob `198f06418ffe0ccf5af781aeddaa757c32e21813`. QA local en la copia de publicación: 216 Node, 16 Python y 14 Chromium de Inventario y Producción con ESI simulado. Pendiente verificación con personaje real.

#### Candidata local — Selectores de Materiales y cabecera principal

Materiales aplica el inventario al seleccionar sistema o estación. La acción manual queda disponible para autorizar o reintentar una consulta fallida. Ambos selectores tienen rótulo ES/EN. El nombre de estación se abrevia con puntos suspensivos en el control cerrado y se conserva completo en la lista. Compra inmediata tiene la cifra principal y Orden de compra queda debajo, con ambos totales copiables y su unidad en la misma línea.

La cabecera usa divisores finos entre pestañas, iconos de 18 px con área de 44 px y un interruptor de tema con márgenes simétricos. Los relojes pasan al pie. QA local: 18 Node y 12 Chromium, con datos simulados y revisión ES/EN en Dark/Light a 390, 630, 980 y 1440 px. Capturas de escritorio revisadas. Aprobación de publicación pendiente. Sigue LIVE v1.0.214.

#### Ajuste de revisión — Totales y acción de precios

Actualizar Precios pasa al extremo derecho de la cabecera. Orden e Inmediato vuelven a dos columnas en escritorio y se apilan en pantallas estrechas. Solo el importe de Orden usa verde tenue. Los totales conservan la copia y ajustan la tipografía para mantener el importe y la unidad juntos. Verificado en 6 pruebas Chromium, con totales superiores a 9 billones de ISK en ES/EN y Dark/Light a 390, 630, 980 y 1440 px. También pasaron 18 pruebas Node. Candidata local pendiente de autorización para publicar.

#### Alineación de Materiales y Presupuesto

Los cuatro rótulos comparten 15 px, peso y eje superior. Las cifras se centran verticalmente con los selectores. Los divisores de Orden e Inmediato coinciden con las columnas de la tabla desde 901 px, con tolerancia de 2 px comprobada a 980 y 1440 px. Pasaron 18 Node y 6 Chromium con ESI simulado. Capturas Dark/Light revisadas con totales superiores a 9 billones de ISK. Ajuste local pendiente de publicación.

#### Continuidad de divisores en Materiales

Los divisores del presupuesto recorren toda la banda. El detalle expandido usa los ejes de Disponible, Orden e Inmediato en escritorio. Solo la cifra positiva de Orden usa el verde semántico del tema. Pasaron 18 Node y 6 Chromium con ESI simulado. Capturas de escritorio Dark y Light revisadas. Ajuste local pendiente de autorización para publicar.

Los totales de Orden e Inmediato crecen hasta 40 px y se ajustan al ancho disponible. Seis pruebas Chromium verificaron que importes de más de 9 billones y su unidad caben en ambos temas. Capturas revisadas. Ajuste local pendiente de publicación.

**v1.0.215 LIVE.** Fuente Fiko fab8cdff49a184742584c9c6a863b3c81b7b58bb, build 0ebb52420e5760a923261ca200e58d02c8cccde2. Cuatro Actions aprobadas, incluido Chromium y Pages (43315749751). HTML público, GitHub y build local idénticos, blob 03c77381996b51c87f528a923b850271bd3b9b63. Primera ejecución detectó desborde a 980 px y dos aserciones de tamaño anterior. Se corrigió la escala de totales a ese ancho y se verificaron los iconos de 18 px con blancos de clic de 44 px. ESI simulado.

#### Corrección local — Cantidades y costo de instalación

Disponible agrega separadores de miles durante la edición y recalcula con cada cantidad válida. Al salir de un valor inválido se recupera el último valor aceptado. Resultado consulta el índice industrial del sistema y los precios ajustados de CCP cuando falta el costo de instalación. Si siguen faltando datos, conserva Pendiente y permite reintentar. Se preserva el costo manual y la fórmula existente. Pasaron 18 Node, 15 Chromium de Producción e Inventario y una repetición focal de 8 Chromium tras verificar que el stock ESI persiste al salir del campo. Datos simulados. Pendiente de publicación sobre v1.0.215 LIVE.

**v1.0.216 LIVE.** Fuente Fiko 8e0aa12d1e185ae94342afe3d8f59a5de2452c8d, build c0070f58cbc6400429af61e1c61da23171da76fb. Cuatro Actions aprobadas, incluido Chromium y Pages (43322544504). HTML público, GitHub y build local idénticos, blob 98e5dff83473f37c4412b028d60008c774eeeb16. ESI simulado.

#### Enlaces directos a pestañas

Rutas estables en el fragmento para Ventas, Jita, Minería, Habilidades y Plan, Materiales y Resultado de Producción. Se conserva la página estática y el cambio de pestaña funciona con Atrás y Adelante. EVE SSO conserva el callback registrado y restaura la vista después de verificar el retorno. QA local: 18 Node y 17 Chromium, incluido callback firmado simulado. Pendiente de publicación sobre v1.0.216 LIVE.

**v1.0.217 LIVE.** Fuente Fiko d318f4d4ae1fc022b5e44b0ffc67a3b46a0bf195, build a6ac4cc96e8457e0b5888566241331d1f0961f66. Cuatro Actions aprobadas, incluido Chromium y Pages (43329687733). HTML público, GitHub y build local idénticos, blob 4be3c8ace8e7414c7b7accdcbf25c82fa3297e1a. El primer gate detectó dos aserciones estáticas heredadas de la firma previa, corregidas. Retorno EVE SSO probado con callback firmado simulado.

### Propuesta — Guías y Minería desde Cero

Guías sería un destino de navegación con índice horizontal de capítulos. La primera maqueta abre Minería desde Cero y ofrece un acceso directo a la calculadora. Habilidades queda pendiente. En una futura migración se conservarían los enlaces #mineria y #habilidades.

Secuencia editorial. Prepara tu primera nave, mina y vende tu primera carga, entrena según el objetivo, compara escenarios y escala tu operación. Escribir pasos originales y colocar capturas de EVE, renders oficiales o controles interactivos donde ayuden a completar cada paso. Verificar derechos y atribución de imágenes externas por archivo.

Antes de fijar cifras, auditar requisitos Alpha/Omega, fittings, datos históricos Pyfa, estimación de skills III, rendimiento, compresión, tiempos y precios. Comparar escenarios de referencia antes de cambiar el motor. La calculadora presentará extracción por hora y valor estimado tras los costos configurados, con mercado, lado y hora de la cotización. Permitir modo manual y usar habilidades autorizadas por ESI cuando estén disponibles. Evaluar el registro personal de minería como referencia de cantidades históricas, con horas de sesión ingresadas por el usuario si quiere compararlas en ISK/h.

Escalado inicial por personajes activos en simultáneo, con roles de minería, boosts y transporte, y costos por cuenta cuando correspondan. Primero simular de forma manual. Evaluar conexión simultánea de personajes en una fase posterior.

Próxima entrega propuesta. Maqueta de escritorio Dark/Light con el primer capítulo y el escenario básico integrado. Alcance propuesto, pendiente de revisión visual. Sin implementación ni publicación en esta etapa.

#### Referencia visual de Guías — iFixit

Usar iFixit como referencia principal para la composición del artículo: título e introducción breves, acceso al primer paso, encabezados numerados y una imagen o herramienta junto al texto cuando ayude a completar la acción. Mantener el índice horizontal para la primera maqueta y usar los temas, la tipografía y los divisores de Market Moves+. EVE University orienta el contenido y la progresión desde cero. Propuesta pendiente de revisión visual.

#### Guía de Minería — Primera operación lunar de SIGMA

Flujo local aportado por el propietario. Preparar la nave en estación, confirmar luna, sistema y horario en SIGMA Auth, prever aproximadamente una hora de margen para coordinar el traslado con portalers o un bridge directo si está disponible, y esperar la confirmación de la fractura en Discord antes de minar. Coordinar el retorno o transporte con la corporación, reunir el mineral en HY-RWO, pedir una cotización de reproceso y comparar destinos y formas de venta en Market Moves+.

Para R64 de alianza, presentar la regla local de cero residuo en la extracción. Mostrar Strip Miner I y ORE Strip Miner sin cristales para barcazas/exhumers. Excluir del escenario R64 los módulos y drones que generen residuo. La comparativa existente permite drones con residuo en algunas configuraciones. Auditar fitting completo antes de usar resultados en la guía. Mostrar mineral recuperado y residuo como magnitudes separadas. Referencia mecánica de CCP: https://support.eveonline.com/hc/en-us/articles/23655785488668-Introduction-to-Mining

Primera maqueta: desde la preparación hasta la venta de la primera carga, con ficha de fitting y un cálculo de valor neto tras reproceso, comisiones y transporte aplicables. Mantener Habilidades como módulo pendiente. Propuesta local sin cambios de código ni publicación.

Maqueta local de Minería Lunar en Nullsec en .qa-audit/mining-guide-r1. Cuatro pasos, render oficial de Retriever y ejemplo editable de neto de venta con datos de muestra. Capturas ES revisadas a 1440 px en Dark y Light. Chromium verificó el recálculo y ausencia de desbordamiento a 390, 630, 980 y 1440 px. Dirección visual pendiente de revisión. Sin integración ni publicación.

Segunda maqueta local de Minería Lunar en Nullsec en .qa-audit/mining-guide-r2. Columna editorial con pasos numerados, divisores horizontales y apoyos visuales debajo del texto. Capturas ES Dark/Light a 1440 px revisadas. Chromium verificó índice, cálculo de muestra y anchos 390, 630, 980 y 1440 px en ambos temas. Propuesta pendiente de revisión e integración.

Maqueta local mining-guide-r3. Títulos editoriales breves compartidos por los pasos y el índice. Capturas Dark y Light a 1440 px y comprobación de ancho en Chromium a 390, 630, 980 y 1440 px. Pendiente de revisión e integración.

#### Guías de Minería — Conservar la comparativa de escenarios

La maqueta editorial solo cubre la primera operación lunar. La integración debe conservar el módulo de escenarios y reutilizar su cálculo. Incluir un acceso directo a Comparar Naves junto al índice y presentar el comparador después del recorrido inicial. Conservar clase, material, fitting, habilidades, implantes, boosts, descarga, cotización y unidad. Mostrar la mejor nave por escalón y el rendimiento efectivo de todas las naves comparadas. Mantener bodega, viajes, tiempo minando, ciclos, críticos, bonos y advertencias en el detalle. Plan Omega y la comparación de naves avanzadas también forman parte del alcance de continuidad.

Antes de mover el comparador, fijar resultados de referencia y comprobar equivalencia para mineral lunar, hielo y gas, con y sin compresión. Validar aparte el futuro escenario R64 de cero residuo para módulos y drones. Propuesta pendiente de maqueta con el comparador real, sin cambios a la versión pública.

Maqueta local mining-guide-r4. Paso 4 enlaza a Ventas mediante #ventas y sustituye el cálculo de muestra de la carga. La futura comparativa de escenarios sigue en Minería. Pendiente de integración.

Maqueta local mining-guide-r5 construida sobre el HTML de v1.0.217. La introducción editorial precede al módulo real MineUI y enlaza a su comparador y a Ventas. Conserva el módulo, sus datos y su presentación original debajo de la guía. Chromium verificó carga del escenario, ambos accesos y ancho de la guía. Pendiente de integrar y rediseñar la presentación interna del comparador.

Maqueta mining-guide-r6. Guía de hasta 1120 px con párrafos de ancho de lectura, NULLSEC en el ámbar del tema y divisor dorado bajo el encabezado. Capturas Dark/Light revisadas a 1440 px. Chromium comprobó el ancho de la guía a 390, 630, 980 y 1440 px. Pendiente de integración y publicación.

Maqueta funcional mining-guide-r7 sobre v1.0.217. Guías agrupa Minería con accesos a Guía Lunar, Escenario, Comparar Naves y Fittings. Los tres accesos técnicos usan MineUI real, conservando Plan Omega y Naves Avanzadas. Chromium comprobó las cuatro vistas y el enlace a Ventas en Dark/Light. Pendiente integración modular, traducción de la guía y publicación.

Maqueta mining-guide-r8 incorpora el fitting estándar Covetor aportado por el propietario y el Paso 1 con Omega, Expert System de siete días, entrenamiento permanente y enlace de referido. Verificar el fitting completo en el simulador antes de prometer operación inmediata. Sin integración ni publicación.

Maqueta local mining-guide-r9. Paso 1 en dos columnas con render oficial de Covetor y fitting desplegable debajo. En móvil se apilan. Chromium comprobó ambos temas, anchos 390–1440 y el texto enviado al portapapeles simulado. Pendiente de integración.

Maqueta mining-guide-r10. Paso 1 enlaza a SIGMA Auth y paso 2 a Servicios de SIGMA, donde se obtiene la invitación a Discord. Pendiente de integración.

Guías → Minería integrada localmente en fuentes y compilada sobre v1.0.217. Incluye la Covetor y el fitting VRD, los enlaces a SIGMA y Ventas y accesos al motor original. Pasaron 8 pruebas de copy y Chromium verificó ES/EN, temas, anchos 390–1440, copia simulada y navegación. Pendiente publicación.

Guías → Minería. Rótulo a 22 px en mayúsculas y pestañas planas con indicador recto. Chromium verificó ambos temas y anchos de 390 a 1440 px. Ajuste local pendiente de publicación.

**v1.0.218 LIVE.** Fuente Fiko fecc1219c17c08d2703e373577935cf4427b1672, build 8424bbe6a58fa54ce66f9d5c23dbab3cd9b050a2. Cuatro Actions aprobadas, incluido Chromium y Pages (43367313531). HTML público, GitHub y build local idénticos, blob fd9100945e692b4e8830113ff770399428ac7824. Guías → Minería conserva las herramientas originales. No se verificó ESI con un personaje real.

Propuesta local mining-scenario-editorial-r1. Minería Lunar como nuevo rótulo en la maqueta. Escenario en lectura vertical, con comparación compacta y cálculo ilustrativo de descarga. Chromium verificó el cambio de ganadora y anchos 390–1440 en ambos temas. Pendiente de revisión e integración con MineUI.

Revisión local mining-scenario-editorial-r2. Títulos centrados y descripción de Escenario a ancho disponible. Capturas Dark/Light. Chromium verificó el ancho de la maqueta de Escenario y del título lunar a 390–1440. La comprobación global de la vista Minería detectó desborde a un ancho estrecho, pendiente de revisión antes de publicar.

Maqueta mining-scenario-editorial-r3. Subtítulo de Escenario centrado y a todo el ancho. Verificado en Chromium en ambos temas a 390, 630, 980 y 1440 px. Pendiente de integración.

Maqueta mining-scenario-editorial-r4. Navegación horizontal centrada, cuatro pestañas del mismo ancho con divisores sutiles y distribución 2×2 a 440 px o menos. Capturas Dark/Light y anchos 390–1440 comprobados. Pendiente de revisión e integración.

Maqueta mining-scenario-editorial-r5. Resultado destaca la ganadora con render oficial, primer lugar, borde ámbar y m³/h en grande. Tabla con iconos oficiales. Chromium verificó cambio de ganadora y render, ambos temas y anchos 390–1440. Cifras ilustrativas, pendiente integración con MineUI.

**v1.0.219 LIVE.** Fuente Fiko ea3ef4adce29ee95076edee100850f35f046c52f, build 2971a427c23c105af8f3821740d32c5fc8494399. Cuatro Actions aprobadas, incluido Chromium y Pages (43374376037). HTML público, GitHub y build local idénticos, blob 91cd7fd92b10c0db0ec9833a27553e23c1e48c68. Seis escenarios en Chromium conservaron cifras y nave ganadora. El motor y los controles originales siguen presentes.

Corrección local tras v1.0.219. La publicación trasladó el destacado, pero conservó la composición anterior. La revisión local mueve el encabezado antes de los controles, quita la introducción duplicada de Escenario y presenta la ganadora junto a la tabla calculada por MineUI. Chromium confirmó la coincidencia con la ganadora del detalle y el acceso a Plan Omega y Naves Avanzadas. Pendiente de revisión visual completa y publicación.

Corrección local mining-scenario-complete-r2. Reproduce la composición completa aprobada: encabezado, cuatro controles básicos en una fila, opciones avanzadas plegadas y tarjeta junto a tabla real. El detalle conserva las herramientas existentes. Chromium comprobó los renders, cambio de material, coincidencia de ganadora, Plan Omega, Naves Avanzadas y Fittings. Capturas Dark/Light y ancho de controles y resultados a 390–1440. Pendiente suite de publicación.

Revisión mining-scenario-complete-r3. Escenario y Minería Lunar comparten la regla tipográfica del título. Vista de Escenario sin marco exterior, campos alineados y desplegables de texto. Capturas Dark/Light y prueba del eje de los campos a 980 y 1440 px. Pendiente de publicación.

**v1.0.220 LIVE.** Fuente Fiko 317408b4573a56ec39bfaf8693f9ed70e5482847, build 6e20890b7642d439663f0d1fa496d588216bd1d7. Cuatro Actions aprobadas, incluido Chromium y Pages (43377138885). HTML público, GitHub y build local idénticos, blob 664ca19e6fa12be551fafcf6803110ebf7efeddd. Chromium abrió el enlace normal y verificó los controles y la tabla en la composición publicada. Capturas en .qa-audit/mining-scenario-live-220.

Revisión local mining-background-r2. Minería Lunar y Escenario vuelven a compartir fondo de estación, panel y tipografía principal. Escenario usa numeración editorial y retira el icono de ayuda de los campos básicos; la explicación de descarga queda en el método y el detalle se abre en Comparar Naves. Verificado en Chromium en ambos temas a 390–1440 px. Pendiente de publicación.

**v1.0.221 LIVE.** Fuente Fiko 624656ee58401655f35392b2cd380d3dfb6e658e, build 0861118db8ee61d1f8af13ef33511fdb1fd9915f. Cuatro Actions aprobadas, incluido Chromium y Pages (43385828812). HTML público, GitHub y build local idénticos, blob 19ffd23866794a7eabafcb699c47fab0ee047001. Chromium comprobó el fondo y tipografía de ambas pestañas desde la URL pública, en Dark y Light.

Revisión local sobre v1.0.221. Escenario y Minería Lunar comparten separación vertical y filo. Desplegables con picker temático de Chromium y selector nativo en navegadores sin soporte. Apartados editoriales con superficie de la ficha lunar y detalle en Comparar Naves. Chromium verificó selección real, alineación y apartados abiertos a 390/630/980/1440 en ES/EN y Dark/Light. Capturas finales mining-editorial-disclosures-r3. Pendiente de publicación.

Revisión local mining-advanced-r1. El apartado abierto usa cuatro selectores alineados y reutiliza los eventos originales. Retira los paneles anidados y Vista actual. Conserva avisos de estimación y datos del boost. Chromium verificó ES/EN, Dark/Light, anchos 390–1440 y restricciones de implantes en nivel III. Pendiente de publicación.

Comparar Naves integrado localmente sobre v1.0.221. Cabecera editorial, fichas compactas con rendimiento efectivo y detalle desplegable de bodega, viajes, ciclos, bonos y avisos. Mantiene escenario y herramientas originales. Chromium comprobó las fichas abiertas/cerradas y Fittings, en ES/EN, Dark/Light y 390–1440 px. Capturas mining-compare-editorial-r1. Pendiente de publicación.

Revisión local de navegación. Comparar Naves y Fittings pasan a vistas propias; conservan la configuración de Escenario. Comparar abre con las naves y sus cifras, y deja los precios, Plan Omega y las demás opciones en Herramientas de Minería. Verificación local de 48 combinaciones de tema, idioma, ancho y apertura, más navegación entre vistas y acceso a Plan Omega. Capturas finales en `.qa-audit/mining-compare-independent-r3`. Pendiente de revisión visual del propietario y publicación.

Comparar Naves como guía, revisión local sobre v1.0.221. Dos pasos editoriales, renders oficiales y tabla por fitting con escala común. Build, 8 pruebas de copy y 48 comprobaciones de composición en Chromium. Capturas mining-compare-guide-r2. Pendiente de publicación.

#### Guía Comparar Naves v1.0.222

Selector de fichas cuadradas y un panel de detalle fijo. La estrella identifica la nave de mayor rendimiento y el borde cobre identifica la selección. Tres apartados plegados presentan bodega y viajes, rendimiento por fitting y comparación de apoyo con Porpoise, Orca y Rorqual, usando el motor actual. Herramientas de Minería permanece plegada con sus controles existentes. Chromium verificó 48 combinaciones a 390, 630, 980 y 1440 px, ES/EN y Dark/Light. Fuente Fiko 6ea66f4, corrección del gate de versión d37c333. Capturas locales mining-222-dark y mining-222-light. Certificación de Pages pendiente.

**v1.0.222 LIVE.** Fuente Fiko 6ea66f4 y gates d37c333/d9cf1a4. Pages 43459397739, suite Chromium aprobada y HTML HTTPS idéntico al build local (blob 11ac69f20db71dc964ec256fda67d6f6b599187f).

Ajuste local posterior a v1.0.222. Las pestañas de Minería cambian de vista sin desplazar la página. Chromium verificó 20 cambios a 390, 630, 980 y 1440 px. Se retiraron el enlace duplicado Comparar Naves de Escenario y el encabezado heredado de comparación. Build local actualizado. Publicación pendiente.

Escenario de Minería, ajuste local sobre v1.0.222. Escoge Material, Precio en Jita 4-4 y Formato del Material comparten el selector temático. Chromium verificó 24 aperturas a cuatro anchos en ambos temas y el cambio de material. Build y ocho pruebas de copy aprobados. Pendiente de publicación.

Escenario en tres pasos integrado localmente sobre v1.0.222 con la retícula compacta aprobada. Guía inicial, configuración unificada con valoración condicional, resumen de selecciones y ayuda de apoyo, seguida por la nave ganadora y la tabla visible. Acento cobre. Build y ocho pruebas de copy aprobados. Chromium verificó 32 estados (390/630/980/1440, ES/EN, ambos temas y ayuda abierta/cerrada), cálculo de la vista y navegación entre pestañas. Pendiente de publicación.

Usar «Abrir Ventas» de Minería Lunar como referencia para nuevas acciones de navegación. Ver patrón aprobado en DSS. Decisión documentada localmente.

Escenario v1.0.223 aprobado por el propietario. Cotización Buy/Sell al lado de la guía, once campos al valorar en ISK/h, selectores opacos, reinicio de sesión, ayuda inline y render con degradado. Build y pruebas focales de Chromium, copy y Minería aprobados. Certificación remota pendiente.

**v1.0.223 LIVE.** Fuente Fiko a216ee2 y corrección del catálogo cef0db6. Cuatro Actions aprobadas, incluido Chromium y Pages 43478355756. El HTML público HTTPS coincide con el build local, blob 7c9ffe699502589ba981794a8c56365dce52a804.

Limpieza incremental local sobre v1.0.223. Retirados selectores sin referencias de la gráfica anterior, metadatos de cotización y ayuda de apoyo heredada. Se eliminó el contenedor temporal de los campos avanzados durante el montaje. Build, 8 pruebas de copy, 3 de catálogo y comparación píxel a píxel del formulario en m³/h contra el HTML público a 390/630/980/1440 en ambos temas aprobados. Pendiente la comprobación visual de ISK/h y publicación.

**v1.0.224 LIVE.** Limpieza incremental de Minería, fuente Fiko bb8eef5. Cuatro Actions aprobadas, incluido Chromium y Pages 43492369475. HTML público HTTPS idéntico al build local (blob 3619191c44ac2bab86890e2334e8e90c3309d00e). Paridad píxel a píxel del formulario en m³/h e ISK/h a 390/630/980/1440, ambos temas. Este cierre sustituye la nota local pendiente anterior.

Fittings integrado localmente sobre v1.0.224. Guía en dos pasos, buscador por nombre entre las naves del escenario, foto por Type ID, desplegables alineados y texto seleccionable. El coste y su desglose proceden del cálculo existente. Chromium comprobó ES/EN, ambos temas, 390/630/980/1440 y desplegables abiertos/cerrados. Capturas mining-fittings-integrated. Pendiente de revisión y publicación. El texto del fitting puede copiarse manualmente; la importación en el cliente EVE no se verificó.

Fittings v1.0.225 autorizado para publicar. Guía de dos pasos, buscador, foto por Type ID, selector y fitting alineados, texto seleccionable y desglose de Jita Sell. Build y pruebas focales aprobados. Chromium local verificado a cuatro anchos, ES/EN y Dark/Light. Importación en EVE sin verificar. Certificación de Pages pendiente.

**v1.0.225 LIVE.** Guía editorial Fittings, fuente Fiko f81815d. Cuatro Actions aprobadas, incluido Chromium y Pages 43506165589. HTML público HTTPS idéntico al build local (blob 9c22888d3663dbd2e1b4866e31a5dd687b796946). Selección, foto por Type ID, desplegables y texto seleccionable verificados localmente. Importación en el cliente EVE sin verificar.

Corrección local de Escenario sobre v1.0.225. El marcador 1 heredaba display:grid y quedaba en una fila propia. Cabecera en flex con línea base y separación de 10 px. Chromium verificó 16 configuraciones a 390/630/980/1440, ES/EN y ambos temas. Pendiente de publicación.

**v1.0.226 LIVE.** Alineación del paso 1 de Escenario, fuente Fiko 480628a. Cuatro Actions aprobadas, incluido Chromium y Pages 43516578716. HTML público HTTPS idéntico al build local, blob 348bff7a0c5b2dd8669716f3362a087f98e69ec7. La comprobación local cubrió 16 configuraciones a cuatro anchos en ES/EN y ambos temas.

Biblioteca de Fittings v1.0.227 autorizada. Incluye Covetor, cuatro QRF y cuatro bombarderos BLOPS. Los mínimos QRF/BLOPS se derivaron del SDE CCP 3698585 con dependencias transitivas. Max es una recomendación, no una simulación de CPU/PG. Chromium local verificó nueve entradas, ES/EN, 390/630/980/1440 y ambos temas. Pages pendiente.

Fittings & Inversión, revisión local. Introducción antes del paso 1, fitting expandible en el flujo y Hulk estándar ORE Strip conservado como texto seleccionable. El coste sigue asociado al fitting del escenario. Chromium verificó el Hulk y composición en ambos temas a 390/630/980/1440 px. Pendiente de publicación.

**v1.0.227 LIVE.** Biblioteca con Covetor, cuatro QRF y cuatro BLOPS. La introducción cambia según el fitting. Fuente Fiko 0e090ad, Pages 43540227230 con Chromium, HTML HTTPS idéntico al build local (blob b36a0ac4edb5a0188cbc2d5d7f9fbda00c6af89d). No se verificó importación ni CPU/PG en el cliente de EVE.

Fittings & Inversión local incluye Hulk T1 Strip (Iniciante) y Hulk ORE Strip (Intermedio). El fitting de iniciante conserva módulos, drones y carga del texto aportado. Chromium verificó la selección de Hulk y la apertura de su texto. Publicación pendiente.

Biblioteca: su selector comparte el picker temático de Escenario. Chromium verificó ocho aperturas, fondo opaco igual al campo, y elección del último fitting. Pendiente de publicación. En navegadores sin base-select se usa el menú nativo.

Biblioteca: el selector temático abre debajo del campo, sin invertir la dirección. Regresión Chromium ampliada para comprobar posición real y ocho combinaciones de ancho y tema. El fallback nativo depende del navegador. Pendiente de publicación.

**v1.0.228 LIVE.** Fittings & Inversión con ambos Hulk y selector de biblioteca hacia abajo en Chromium. Fuente Fiko d80550b/dc0fd3d, Pages 43562772363, HTML HTTPS idéntico al local, blob 4dfbe7a832e895b4acf8f97d11e0f43fcba86c02. Importación en EVE sin comprobar.

Fittings & Inversión, ajuste local sobre v1.0.228. Selector encima de la foto; retirado Ver Fitting y conservadas las dos variantes Hulk debajo. Chromium verificó orden a cuatro anchos en ambos temas y apertura del fitting. Publicación pendiente.

Fittings & Inversión, revisión local sobre v1.0.228. Los dos fittings de Hulk se muestran en columnas iguales a partir de 761 px, con apertura independiente. Chromium comprobó ambos estados y ambos temas en 390/630/980/1440. Pendiente de publicación.

Fittings & Inversión, revisión local sobre v1.0.228. Se conserva la flecha compartida; anclaje al extremo derecho y centro vertical, con giro alrededor de su centro. Regresión Chromium de los cuatro desplegables a cuatro anchos, dos temas y tres estados de apertura. Pendiente de publicación.

Fittings & Inversión, ajuste local sobre v1.0.228. Introducción e instrucciones reunidas en el paso 1. Chromium verificó los ejes del selector y la foto a cuatro anchos y en ambos temas. Pendiente de publicación.

**v1.0.229 LIVE.** Fittings & Inversión: introducción dentro del paso 1, selector sobre la foto, variantes Hulk en columnas independientes y prueba de anclaje de flechas. Fuente Fiko 714a239, Pages 43566472425. HTML público idéntico al build local (blob 69de1f15a3f06b0cfbdff93318b65ca96ed95f46).

Escenario, ajuste local sobre v1.0.229. Restablecer conserva el borde cobre con ancho según su texto y alineación inferior derecha. Chromium verificó tamaño a cuatro anchos y reinicio funcional. Pendiente de publicación.

Guías local sobre v1.0.229. Minería y Habilidades comparten navegación interna; Guías permanece activo en ambos destinos y conserva #mineria/#habilidades. Títulos destacados de Minería usan cobre. Chromium verificó navegación directa, Atrás y color a cuatro anchos en ambos temas. Pendiente de publicación.

**v1.0.230 LIVE.** Guías reúne Minería y Habilidades. Los títulos de Minería usan el cobre de la paleta y Restablecer queda compacto. El primer despliegue se bloqueó por una prueba de navegación desactualizada. La corrección comprueba la geometría de las cuatro pestañas principales en ambos temas. Fuente Fiko `d44979f`, corrección `22b9cc3`, build `6494fe49`, Pages `43570165346`, cuatro controles de GitHub aprobados. HTML público idéntico al local (`967307771a79541f4f25bc0416959a49c835f986`). No se probó SSO real.

Minería sobre v1.0.230, propuesta pendiente de aprobación. Herramientas de Minería reutiliza la barra anterior y al activar Omega o Max cambia S.view, pierde el modo editorial y devuelve controles a su composición anterior. Propuesta: mantener fija la guía, integrar Omega y máximo rendimiento como contenidos locales y reconstruir Entrenamiento con selector de atributos temático, etapas en 2×2 cuando apliquen y Coste de los Libros al pie. Conservar cálculos, cotizaciones, overrides y estado guardado. Auditoría de código local; reproducción en navegador, pruebas de equivalencia y publicación pendientes.

v1.0.231 candidata autorizada. Comparar Naves conserva el motor original, integra Omega y máximo en la guía y reemplaza la barra anterior. Entrenamiento 2×2 con tiempos D/h/m, planes Básico/Max copiables y libros Jita Sell. Pruebas focales Chromium, cuatro anchos, ambos temas, ES/EN y ESI simulado para libros, Jita y PLEX. Consulta pública PLEX exitosa. La importación en EVE queda sin verificar. Publicación pendiente de la suite GitHub y Pages.

Siguiente corte de auditoría CSS iniciado sobre la candidata 231. Chromium comprobó que seis reglas de botones retirados (restablecimiento individual, encabezado de Omega y botones segmentados de precios) no tienen nodos consumidores. En una copia local del HTML se retiraron y la geometría de Escenario, Comparar Naves y Fittings coincidió en 24 estados, cuatro anchos y ambos temas. Las reglas de este corte se revisaron en un artefacto aislado.

**v1.0.231 LIVE.** Fuente Fiko b83e964, build ea0ffdd, Pages 43638760033. Cuatro Actions aprobadas y HTML HTTPS idéntico al build local (e33470fefb464a743be3deadd521721eddf28bc3). Cálculo de rendimiento, Omega y proyección sin diferencias de código respecto a v1.0.230. ESI público respondió para Jita, PLEX e identidad de libros. Chromium verificó flujo con fixtures, copias y geometría. Importación en el cliente de EVE sin probar.

Siguiente incremento CSS local. Se retiraron seis reglas sin consumidor de los botones que salieron de Minería. Candidata sin publicar. La compilación index.html verificada de 231 queda como referencia.

Guía Lunar, ajuste local sobre v1.0.231. El título editorial se acorta a MINERÍA LUNAR con LUNAR en cobre. En inglés, MOON MINING con MOON en cobre. Chromium verificó texto, contraste entre palabras y ancho en 16 estados ES/EN, Dark/Light y 390/630/980/1440. Tres pruebas de catálogo aprobadas. El título queda pendiente de publicación.

Minería, ajuste local sobre v1.0.231. Escenario muestra 0 s y desactiva Tiempo Muerto al aplicar compresión; recupera el valor al minar sin ella. La guía explica traslado y reproceso, y documenta el 25% dominical exclusivo de mineral lunar de alianza según el propietario. Este impuesto queda fuera del cálculo horario. Chromium comprobó el cambio a Rorqual, recuperación de 97 s, cuatro anchos, Dark/Light y textos ES/EN. Build y catálogo aprobados. Pendiente de publicación.

**v1.0.232 LIVE.** Fuente Fiko 03d7e05, Pages 43640605225. HTML público idéntico al local, blob d011f0963bc2927312c2a87e548de23b67a2e140. MINERÍA LUNAR con LUNAR en naranja, 0 s con compresión, texto del cargo lunar y seis reglas CSS obsoletas retiradas. Pruebas locales ES/EN, ambos temas y cuatro anchos aprobadas.

v1.0.233 candidata. Cuatro cabeceras de Minería centradas sin subtítulo, con filete y acento cobre comunes. Fittings & Inversión usa caja de título en el tab. Los párrafos de los pasos conservan la explicación. 64 comprobaciones Chromium, ocho capturas y 16 pruebas Python en la copia de publicación.

**v1.0.233 LIVE.** Fuente Fiko 4d38bd9, build d449a78, Pages 43642337134. Cuatro controles aprobados; HTML HTTPS idéntico a la compilación verificada (25b8c029729841746ea5e6a3ef1afc66399e9dfe).

Auditoría siguiente en curso. Chromium detectó fondo translúcido en el campo cerrado de los selectores de Herramientas aunque el menú era opaco. Candidata local de CSS con 112 comprobaciones de igualdad entre campo y menú a cuatro anchos en Dark/Light. Pendientes apertura, texto largo y teclado antes de publicar ese corte.

Escenario de Minería, ajuste local sobre v1.0.233. La unidad del resultado es independiente de la ficha de cotización: m³/h e ISK/h comparten material, precio, formato y panel Buy/Sell. Chromium con ESI simulado verificó 16 estados en cuatro anchos y ambos temas, el cambio de unidad, material y formato. Publicación pendiente.

Corrección de alcance del preview 234. El panel lateral conserva la composición y alterna su contenido: en m³/h muestra rendimiento efectivo y la nave con mayor volumen, en ISK/h muestra la cotización de Jita. Los controles siguen visibles en ambas unidades. Chromium verificó la coincidencia del volumen con el resultado y capturó ambos temas. Pendiente de publicación.

Resumen de volumen, ajuste local 234. Se retira el nombre de la nave, se conserva el espacio para alinear el formulario con ISK/h y se usa m³/h en tamaño secundario. Chromium verificó ambos temas y 390/630/980/1440, con diferencia de alineación de hasta 3 px. Pendiente de publicación.

Escenario 234 local. Se elimina el segundo montaje de Tiempo Muerto que lo empujaba al final del formulario. Chromium verificó su posición después de Fitting, 0 s con Rorqual, las dos unidades, cuatro anchos y ambos temas. Publicación pendiente.

Resumen Escenario 234 local. ISK y m³/h comparten tamaño secundario y línea base tras la cifra principal. Chromium confirmó igualdad del tamaño en ambos temas y cuatro anchos. Preview ISK con cotizaciones simuladas verificadas antes de capturar. Publicación pendiente.

Comparar Naves, ajuste local 234. Detalle del Apoyo distingue rendimiento con la nave de apoyo seleccionada, referencia de la nave minera sin boost y variación con signo. Chromium verificó coincidencia con la tarjeta para Porpoise, Orca y Rorqual en ES/EN. Publicación pendiente.

Minería 234 local. Rendimiento sustituye a Escenario en la pestaña. El detalle del apoyo queda siempre visible con nombres en cobre. Plan Omega centra los campos, acorta Días de Minado al Mes y deja una sola flecha en Nave. Chromium verificó cuatro anchos y ambos temas. Propuesta pendiente de revisión: Nueva Cuenta para Plan Omega, PLEX y escalado, con Rendimiento Máximo en Comparar Naves y cotizaciones reutilizadas por cada vista. Publicación pendiente.

Apoyo de flota 234 local. Reutiliza las tarjetas de la nave minera con tamaño coincidente a 1440 px. Cada opción muestra volumen, cambio frente a minar sin boost y reducción del ciclo. La selección actualiza el resultado visible y usa unidad secundaria. Chromium comprobó tres selecciones a cuatro anchos y ambos temas. Publicación pendiente.

Duraciones, propuesta local 234. Formato compartido D H M S aplicado a los tiempos calculados de Comparar Naves, Fittings y entrenamiento de la comparativa. Para entrenamiento se usa precisión de minutos. Chromium verificó conversiones y capturó Comparar Naves completo con detalles cerrados y abiertos en ambos temas. Migración al resto de módulos y publicación pendientes de revisión. Relojes del footer fuera del alcance.

Guías 234 local. Tabs de hasta dos palabras: Minería Lunar, Rendimiento, Comparar Naves y Fittings. Fittings conserva Inversión en el título interior. Market Moves+ se muestra en la cabecera global de Guías; el título grande queda reservado para la vista. Chromium verificó las cuatro pestañas, Habilidades y regreso a Ventas en ES/EN. Pendiente de publicación.

Propuesta de Guías pendiente de aprobación. Maqueta interactiva mining-flow-r2 con Primera Operación, Rendimiento, Comparar Naves y Cubrir Omega. Cotizador usa MaterialEconomy.recover, tarifa de estación 1% con valor Jita Sell de ejemplo como base, Buy/Sell por unidad y lote, y envío manual de ejemplo. Integración con ESI, courier, fitting real y Plan Omega vigente pendiente. Chromium verificó 16 capturas, 64 estados de ancho y tema, conciliación y escalado hasta 500 cuentas o naves. El cotizador manual no cambia el volumen de sesión usado para Omega. Sin cambios en fuentes del producto ni publicación.

Criterio editorial vigente: español latinoamericano en la app y las maquetas. Auditoría de las fuentes visibles: se corrigieron «vais», «coste», «pulsa» y los nombres traducidos de Missile Guidance Computer y Tracking Computers. Se preservó el reconocimiento de «coste» en estilos de importes para texto anterior. Build, 15 pruebas de copy/localización y 64 estados de la maqueta r6 aprobados. Cambios locales; publicación pendiente.

Primera Operación r7. Se distinguen Mining Foreman Bursts y compresión con Industrial Core y compresor activo en alcance. Capacidades verificadas en CCP 20.03 y retornos R64 por stargates o bridge de Rorqual (CCP 20.04 y flujo local del propietario). Se actualiza el regreso en la guía modular ES/EN. La composición de Rendimiento queda aprobada visualmente por el propietario; integración y publicación pendientes. 7 pruebas i18n y 64 estados del preview aprobados.

Comprar Naves r9, maqueta local. Operación personal separa cuenta de apoyo propia cuando aplica; corporación o alianza usa todas las cuentas propias como mineras con apoyo externo. Comparación con filas del dataset para IV/V y T1/Facción; acceso a Exhumers simulado manualmente. Chromium verificó escenarios, cambio de habilidades, bloqueo de Hulk y composición a cuatro anchos en ambos temas. Sin ESI de personaje ni publicación.

Comprar Naves r10, maqueta local. Elige la nave arriba, configura operación, habilidades, fitting, descarga, apoyo y escala en el segundo paso; inversión y acceso a Cubrir Omega en el tercero. Se muestran mayor rendimiento efectivo y mayor bodega entre las naves disponibles. Chromium verificó ambos modos, acceso a Exhumers, 500 cuentas/naves, cuatro anchos y dos temas. Precios y habilidades del piloto de ejemplo; integración con ESI y publicación pendientes.

Cubrir Omega r11 local. Comprar Naves ya aportaba la inversión como referencia; ahora puede descontarse una vez en el saldo del primer mes con un control opcional visible. Chromium verificó conmutación, actualización del presupuesto al cambiar cantidad de naves y saldo mensual recurrente independiente, en ambos temas y cuatro anchos. Datos ilustrativos; integración y publicación pendientes.

Primera Operación r12 local. Foto oficial de Covetor con encuadre horizontal que llena el marco; título y párrafo alineados como bloque. Chromium verificó la imagen cargada y cuatro anchos en ambos temas. Vista previa pendiente de aprobación; sin publicación.

Rendimiento r14 local. Cotizador con perfil manual, Sotiyo / Nullsec / T1 al iniciar, selector de apoyo visible y «Precios:» junto a Buy/Sell. En la integración, reutilizar los lectores existentes de habilidades e implante activo y resolver tipo de estructura y sistema a partir de una ubicación accesible. El endpoint de estructura no informa el rig instalado ni la tarifa de reproceso. Mantener esos valores editables. Sin publicación.
Comprar Naves r15 local. Las seis naves usan las filas del dataset existente para comparar bodega dentro de la clase y distinguir en naranja a la ganadora por rendimiento. Precios ilustrativos. Pendientes aprobación, integración y publicación.

Preview r16 local. Formato de ISK unificado en Minería, incluida la tabla de cotización dinámica y Cubrir Omega. Revisión visual y publicación pendientes.

Primera Operación r17 local. La foto se ajusta al texto con alineación superior y encuadre completo. Pendientes revisión visual y publicación.

Primera Operación r18 local. Introducción ampliada y capturas Dark/Light a 1440 px verificadas. Pendientes aprobación, integración y publicación.

Integración autorizada de Minería. Primera Operación ya iniciada en fuentes modulares. Siguiente incremento: conectar Rendimiento y el cotizador a la sesión existente y a MaterialEconomy, con perfil manual Sotiyo / Nullsec / rig T1 y ESI donde haya datos. Después migrar Comprar Naves y Cubrir Omega al estado compartido, conservando los fittings, entrenamiento y precios vigentes. Retomar la auditoría de selectores de Minería y Biblioteca de Fittings antes del cierre visual. Revisar la aserción de mn-toolbar contra el flujo actual. Build local 1.0.234, publicación pendiente.

Verificación de Guías en 1.0.234 local: mantener Market Moves+ en la cabecera global en cada pestaña durante la migración. Chrome confirmó las cuatro vistas de Minería y Habilidades a 1440 px.

La verificación de Market Moves+ ahora abarca la navegación global y Perfil. Las pruebas de navegador comprueban que el nombre completo permanezca visible en las vistas habilitadas al cambiar de módulo, ancho, idioma y tema. Validado en el build local 1.0.234.

Paquete de continuidad preparado. Referencia pública v1.0.233 comprobada por HTTPS; 234 candidata local. Ver HANDOFF_MINING_234.md para integración, verificación y publicación.

Cierre v1.0.234 LIVE. Primera Operación y regresión de marca publicadas. Continuar desde main 221dcc48 con Rendimiento y el cotizador. Paquete de continuidad actualizado.

Preview r3 de Configura tu Sesión disponible en .qa-previews, basado en 234 LIVE. Alcance de revisión: reorganización y tamaños de controles vigentes más cotización por lote. Cifras ilustrativas. Pendiente de aprobación.

Preview r4 de Configura tu Sesión sustituye a r3 para revisión visual. El panel abarca los controles y las cifras quedan al costado fuera del recuadro. Sin publicación.

Configura tu Sesión r5 sustituye r4 para revisión visual. Cotizaciones fuera del panel sin divisor vertical. Preview local.

Candidata 235 local: chevron abierto de selector unificado, nota de compresión retirada y Plan Omega fuera de Comparar Naves. Revisión siguiente: reunir cuentas/nave/horas/días como escenario, concentrar supuestos de costo en su detalle y mostrar saldo del primer mes y balance recurrente con sus propios contextos. Validar datos faltantes y escalado antes de publicación.

Autorizada publicación incremental de Rendimiento compacto con lote de una hora, chevrons y Plan Omega separado. El rediseño de Omega queda para la próxima ronda. Mantener continuidad sin introducir nuevos controles.

Cierre v1.0.235 LIVE certificado. Siguiente: rediseñar Plan Omega en su propia pestaña según indicaciones del propietario.

### Continuidad G08 condicionada — 2026-11-25

OQ-008 abierto. Se separó perfil de minero y apoyo con requisitos derivados de SDE, se normalizó el hash de comparación sin redondear cálculos, se añadió acceso a herramienta previa en diagnóstico y negativos. 57 Node focales, 273 Node globales, 76 PASS/27 N/A, 544 métricas, 103 elegibilidad; Chromium 94 escenarios + negativos PASS. Dos regresiones heredadas FAIL (mn-toolbar y VM toolsOpen), sin modificar el producto para ocultarlas. Build canónico aislado no contiene el motor diagnóstico ni se sobrescribió index.html raíz. No repetir EOS. Punto de reanudación: ejecutar ruta de integración descrita en docs/OQS/PYFA_AUTOMATED_REFERENCE_REPORT.md, empezando por B2 fases y drones, contrato B3–B6 y montaje B7–B11, reparar regresiones heredadas con pruebas funcionales y solicitar revisión independiente final B12/G08. No hay commit/publicación ni certificación nueva. OQ-006/007/009 conservan cierre aprobado. Recordatorio: G05/G09 conservan PASS previo.

**Incremento posterior B2, misma fecha:** se resolvieron las tres fases con el evaluador único (solo, boost sin core, boost con core); `fleet` admite cobertura, uptime, core uptime y cantidad de mineros con los límites existentes del dominio. Prueba de mezcla sintética PASS; no se atribuye a EOS una verificación de la mezcla. Los drones desplegados quedan limitados explícitamente al perfil All V validado (sin overrides inferiores); los demás perfiles devuelven unsupported-drone-profile hasta derivar sus habilidades. Resultado actualizado 58 Node focales / 274 globales PASS. Hash proyectado del comparador permanece idéntico. Próximo punto: conectar estos ciclos resueltos a entrenamiento/economía bajo el contrato B3–B6, sin activar el nuevo motor como vigente.

### Integración canónica candidata G08 — 2026-11-25 (continuidad activa)

Se mantiene OQ-008 OPEN. Agentes especializados trabajaron en propiedad de archivos separada: regresiones (Node heredados/Python y revisión de UI), persistencia (`omega-persistence.js`), integración (`omega-planner.js`). El Director integró las cuatro pestañas bajo `omega-product-view.js` en el build normal **solo montada en file/localhost**; `--omega-local` sigue siendo diagnóstico distinto. El `index.html` raíz no se sobrescribe y no hay commits ni publicación. Los perfiles independientes y el catálogo SDE se ampliaron con 60 skills/rangos/atributos, cantidades EFT de las nueve variantes ya documentadas (EE-601 incluido para inversión), volúmenes de carga y los efectos de drones derivados del SDE. Los escenarios de perfiles distintos del lote EOS conservan distinción entre evidencia SDE/sintética y certificación independiente. No se ejecutó de nuevo Pyfa.

Integración local: `OmegaPlanner.run` conecta extracción, colas, producción por ventanas, economía, reproceso, Courier, escalado y cronología; `OmegaPersistence` conserva biblioteca y borrador separados del almacenamiento legado; escenario y resultados usan los mismos datos. La candidata admite grupos heterogéneos, perfil manual individual, perfil ESI actual en memoria, comparación de guardados, guardado de proyección, dos rutas comerciales, horarios/cobertura/core, elección manual/automática de vendedor con tasas explícitas, historial regional, Buyback y mercados no Jita mediante estación exacta resuelta por ESI público; sin inventar cotización para mercado no resuelto. No guarda credenciales ni amplía scopes. Las modificaciones del motor de referencia mantienen los resultados 76 PASS / 27 N/A, 544 métricas, 103 elegibilidad y el hash canónico previo (revalidar después de cada último ajuste). Se corrigieron aserciones heredadas obsoletas conservando contratos reales: mining-smoke, mining-price-flow, mining-types, ice-settings, test_modular_sources, test_shared_visual_i18n. Pruebas nuevas: planner, persistence, market y browser_omega_product_eos. Gate reproducible `tools/mining/omega_candidate_gate.py --browser`; suite Chromium heredada en copia aislada `tools/mining/omega_browser_regression.py --full`.

Estado por bloque: B0 baseline y migración todavía deben cerrar inventario; B1 nueve capacidades y datos de referencia preservados, no certificar fit arbitrario ni Ore independiente inexistente; B2 gas/hielo y fases integrados; B3 cola SDE de perfiles hipotéticos y hitos integrada, pendientes SP parcial real de ESI y evolución de barcazas; B4 ruta comercial integrada local, cotización real no E2E, falta cerrar filtros y rutas de mercados/estructuras privados; B5 biblioteca/draft/respaldo/colisiones integrados, verificar importación y guardado de proyección E2E; B6 perfil actual ESI en memoria con degradación manual, no multipersonaje certificado; B7 cuatro tabs montadas en fuente canónica local; B8 métricas y comparación de rutas, pendiente ranking completo y desglose de cada grupo; B9 pasos y gráfico de flujo, pendiente evolución Barge→Exhumer certificada; B10 comparación A/B y sin booster, pendiente preservar snapshot histórico íntegro; B11 escala simple/avanzada y guardado de proyección, pendiente benchmark integrado y modalidad de nuevos personajes realista; B12 QA en progreso, revisión independiente de producto, sin publicar. No enviar paquete de certificación final hasta resolver gates obligatorios.

Punto exacto de reanudación: finalizar suite Chromium heredada (logs .qa-previews/oqs-candidate-gate/browser-full.log), resolver cualquier fallo con evidencia y distinguir regresiones anteriores; después ejecutar gate final sobre últimas fuentes. Capturas deben ser revisadas en ambos temas e idiomas y mismas condiciones. Pendientes restantes enumerados arriba. No repetir los gates G05/G09 ni las observaciones históricas certificadas. El asesor conserva certificación final y OQ-008 abierto.

#### Checkpoint de ejecución por límite técnico — 2026-11-25

Matriz canónica: [PLAN_OMEGA_PRODUCT_GATE_MATRIX.md](OQS/PLAN_OMEGA_PRODUCT_GATE_MATRIX.md) (en documentos OQS: ruta relativa local `PLAN_OMEGA_PRODUCT_GATE_MATRIX.md`). OQ-008 OPEN. La fuente canónica candidata integra perfiles manuales individuales y SP parciales, perfiles ESI guardados sin credenciales, biblioteca EFT de referencia, grupos heterogéneos, selección de vendedor y empates, cotizaciones públicas Jita/mercados por estación y región, historial 7D/30D, Buyback, recompra, Courier con colateral Jita Sell bruto, recuperación, ranking de venta directa, comparación A/B con recálculo histórico o snapshot de A compatible, proyección simple/avanzada y nueva desde perfil explícito, guardado separado y gráfica. No certifica ni activa fit personalizado no validado ni Ore convencional ausente; se conserva herramienta anterior. Revisión independiente detectó y se corrigió el selector de copia Skills y el nowrap de tabla móvil, sin desactivar pruebas. Último gate sin browser: 293/293 Node, 16/16 Python, 5/5 legacy, EOS 76 PASS/27 N/A, hash inalterado, benchmark 100 cuentas. Chromium previo candidato+diagnóstico PASS; suite global inicial 168/176, 7 focales reparadas PASS y ajuste C5c corroborado independientemente; suite global final pendiente. La revisión automática de autorización rechazó el lanzamiento final de Chromium por límite de cuota, no por seguridad y la acción no fue ejecutada. Se preservó el trabajo y se ejecutó el gate sin navegador, sin intentar eludir la revisión. Siguiente acción exacta: reanudar con los dos comandos de la matriz tras restablecimiento de cuota; no repetir Pyfa. No preparar paquete final hasta satisfacer gates y resolver bloqueos M01/M04/T03/A01. No commit, publicación o modificación LIVE.

#### Continuidad ampliada — 2026-11-25

Ver el nuevo bloque de evidencia detallada en docs/OQS/PLAN_OMEGA_PRODUCT_GATE_MATRIX.md. Se integraron T03/E03 y 54 variantes mineras sin inventar Ore convencional; 23/23 T1 + 54/54 Moon + 40/40 restantes gas/ice contra EOS independiente, original 76 PASS/27 N/A conservado. Materiales 88 pares y 72 recetas verificadas con SDE oficial vigente 3744011 (Dogma/EOS permanece 3724492); catálogo separado. Regresión global anterior 176/177 por literal de header obsoleto, ajuste de aserción condicionado al montaje. OQ-012/013 Andon acotado de Ventas históricas: compresión moderna 1:1 unidades y cuatro recetas desactualizadas; no cambiar fuera del alcance sin decisión del propietario. Gate local actual en curso, no certificación ni paquete final, OQ-008 OPEN. Siguiente exacto: leer .qa-previews/oqs-candidate-gate/report.json y logs, reparar cualquier defecto del último build, ejecutar Chromium global final, revisar capturas finales únicas y resolver gates/Andon con evidencia. HEAD 61ced5567a512b3b67aea7d01ae9cd6848b6f4a2 e index.html raíz preservado (SHA256 C2A662408F78B96BE6EA473F9AAD439217B67A235AB782DCFB3D86828438DDC5). Sin commit/publicación/LIVE.
