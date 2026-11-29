# Continuidad — limpieza conservadora187

**Estado vigente: v1.0.187 LIVE certificada.** Main al verificar el despliegue: ec31e13b9551ac264901e8938bd23d0f147e1670; el cierre documental posterior avanza main sin cambiar HTML. Leer el cierre al final: los estados candidatos son históricos.



## v1.0.187 — saneamiento focal de promoción retirada (2026-11-02, candidata)

El propietario confirma «Sí funciona, revisé personalmente» respecto a ESI y pide continuar aquí la limpieza técnica. Se registra como verificación manual reportada por el propietario, no como un login ESI/SSO ejecutado por el agente. No reabrir este punto como si no se hubiera revisado; no inferir cobertura de cada caso de error o scope a partir de esa confirmación general.

Alcance acordado: limpieza gradual sin rediseño ni cambios financieros. Primera familia de esta etapa: selectores del carrusel/texto promocional antiguo cuyo contrato exigía que .hero-referral fuese hijo directo de .hero; el DOM vigente lo ubica dentro de .title>#salesUtilityRow y no existe JS que lo devuelva al padre antiguo. Se retiran reglas exclusivas de ese árbol anterior en50-navigation,60-final-layout,70-typography y Light-header-shipping. Se preservan los tres estilos globales de texto que aún afectan al subtítulo (incluido line-height de la flecha), las reglas B.17 activas, el owner94 y el tema final, las animaciones/tokens de otros componentes y los adaptadores de importación.

Reducción neta4080caracteres CSS fuente y4278bytes en el HTML canónico contra186, incluida la salida del generador Light. El test estructural de Light deja de exigir el estilo del carrusel retirado y protege su ausencia y el owner vigente. No cambios JS, HTML fuente, catálogo, fórmulas, ESI, permisos o almacenamiento. Conversor Light, PI pausado y controles legacy activos se conservan; esto no es una eliminación exhaustiva de deuda global.

Comparación antes/después contra copia exacta de186:96composiciones (6vistas×4anchos390/630/980/1440×ES/EN×2temas),33 propiedades calculadas y rectángulos de todos los nodos visibles del header/título/Tasación/Inventario/Ajustes/Guía: cero diferencias. Ocho parejas de capturas1440ES:7idénticas byte a byte; una de JitaDark mostró24píxeles transitorios en switches. Repetición asentada600ms, crop1440×900, idéntica byte a byte. Capturas comparativas en tests/artifacts/c187, datos sintéticos y reloj fijo; no cotizaciones reales. Gate136Chromium completo187 en curso;170Node/16Python/8legacy y gate Build-site PASS. Publicación pendiente: última LIVE186/mainc6ede769094962715e3b7d1babe494f709b5f37e.

Auditoría/kit vigentes docs/CSS_CLEANUP_187.md y docs/HANDOFF_CSS_187.md. Siguiente posible familia: consolidar propiedades activas entre80y94, solo con otra prueba de equivalencia; no borrar por ausencia en una búsqueda textual aislada ni extender a motor/SSO.

Próximo paso inmediato: completar Chromium, revisar capturas finales187, publicar mediante Fiko con lease sobre main, verificar4Actions/Pages/HTTPS y cerrar la certificación. No hay un rediseño pendiente de aprobación. No afirmar LIVE187 hasta ese cierre.


### Gate local187 cerrado

136/136Chromium PASS281.921s,170Node/16Python/8legacy y validación exacta Build-site PASS. Comparación96estados/33propiedades sin diferencias, capturas finales187-ventas-ES1440Dark/Light renovadas y revisadas. Reducción final del HTML4278bytes frente186 (la versión ocupa el mismo ancho en bytes). Publicación todavía pendiente; no confundir el gate local con Pages.


## v1.0.187 LIVE certificada — limpieza CSS sin rediseño (2026-11-02)

Este cierre sustituye los estados candidata/pendiente187. Se publica el primer bloque de la limpieza gradual solicitada, conservando el diseño186: selectores del carrusel y layouts promocionales cuyo árbol DOM ya no existe. Retirados4080caracteres netos de CSS fuente; HTML final2592879bytesLF frente2597157de186, reducción4278bytes. La cifra preliminar4277correspondía al build anterior a normalizar la última línea vacía. No se afirma una mejora de velocidad medida ni una eliminación exhaustiva de toda la deuda CSS.

El propietario confirmó personalmente el funcionamiento de ESI el2026-11-02. Se registra esa verificación manual como tal; no se atribuye al agente un login real ni cobertura automática de todos los scopes/casos de error. Código de autenticación, permisos, fórmulas, tasas, inventario, almacenamiento y JS no cambian en187.

Fiko/Fikolasty exclusivo: fuente e104b465645136d08394e11586f580db4ca0badb, árbol8ae4efccd82da1c7effc28b7197ebff7ed913d59.15archivos fuente/tests/docs verificados por SHA antes de avanzar main sin force desde c6ede769. Build bot ec31e13b9551ac264901e8938bd23d0f147e1670, árbol2f5fdd21888965426a12d7976db1c1cf7a3f1c9b. Cuatro Actions SUCCESS: Build41491966319, Minería41491966303, Versiones41491966340, Rebuild/Pages41491966560. Compile125436996859 y Deploy125441553970 SUCCESS.

CI170Node/16Python/8legacy y136Chromium PASS411.415s. Local170Node/16Python/8legacy/gate Build-site y136Chromium PASS281.921s. Prueba diferencial96estados completos de6vistas×390/630/980/1440×ES/EN×Dark/Light,33propiedades y rectángulos de nodos visibles sin diferencias. Siete de ocho parejas de capturas1440ES idénticas; la diferencia inicial de24píxeles de switches Jita desapareció al repetir con600ms de asentamiento. Capturas finales187-ventas-es-dark/light renovadas y revisadas tras build final. Fixtures, no precios ESI reales.

HTTPS200 independiente sin query y Cache-Control:no-cache; HTML público/local/GitHub idénticos:2592879bytes,blob42113f91658dfbb5a78b6f8889e0361196c41aae. Última LIVE187; no queda aprobación ni gate de publicación pendiente en este incremento. El cierre documental posterior puede avanzar main sin alterar el HTML certificado. Auditoría docs/CSS_CLEANUP_187.md y kit activo docs/HANDOFF_CSS_187.md; HANDOFF_HEADER_186 queda histórico.

Siguiente alcance recomendado, aún no implementado: auditar propiedades activas compartidas entre80/94/60 y su tema final, consolidar un propietario por propiedad solo después de medir equivalencia. Mantener line-height de la flecha y demás dependencias activas; no borrar por grep ni retirar adaptadores nativos, PI pausado o light.py. No iniciar un rediseño de colores o composición dentro de la limpieza.


### Prompt de arranque

Continúa Market Moves+ desde v1.0.187 LIVE. Lee AGENTS.md, EVE_PRODUCT_DESIGN_PROTOCOL.md, DSS.md y HANDOFF_CSS_187.md. El propietario ya confirmó ESI manualmente. La primera limpieza de layouts promocionales retirados está publicada y certificada; no repetirla. Si se continúa, auditar y proponer alcance de consolidación de reglas activas80/94/60 antes de editar, mantener apariencia/ES-EN/temas y fórmulas y demostrar equivalencia. Verificar HEAD/main y preservar cambios locales. Publicación autorizada exclusivamente Fiko tras gates.


## v1.0.188 — consolidación de estilos de la promoción

La hoja 94 reúne las reglas de composición, tipografía, espaciado y transición de la promoción. El tema Light final aplica su paleta. Se retiran las declaraciones duplicadas de 60, 80 y light-header-shipping. El selector de la flecha conserva su altura de línea y su tamaño en la fila flexible. Los adaptadores de importación conservan sus selectores.

Chromium comparó 33 propiedades y los rectángulos de los nodos visibles en 96 combinaciones de vista, ancho, idioma y tema. Las 96 coincidieron. Se revisaron capturas de Ventas a 1440 px en ambos temas. El build 188 pasó 170 pruebas Node, 16 Python, la prueba de enlaces y geometría en Chromium y los escenarios de mercado. La certificación de Pages está pendiente.

### Publicación verificada el 2026-11-03

v1.0.188 está publicada. El primer control de Chromium detectó una diferencia de 21 px en las tarjetas de habilidades a 390 px. El reintento mide cada tema después de cargar las fuentes y completar dos cuadros de renderizado, con la misma tolerancia de un píxel. Pasaron los cuatro flujos de GitHub, incluidos los 136 casos de Chromium. Las 16 comparaciones adicionales de foco visible y puntero coincidieron.

Fuente 227bcdfea25514ac7784c2d0614466ba86783165. Compilación 2ca43c842b0129c38976cbe56e0e1908aef25c63. Rebuild y Pages 41698991916. El HTML público coincide byte por byte con el local. Tamaño 2.590.105 bytes y blob 0d6500771abd7522d55219c4c771c0a93e0a12f3.


## v1.0.189 — acciones visibles en los desplegables de Ventas

Elige tu plan y Detalle por Item muestran una acción textual con borde cálido. La acción cambia al abrir cada sección y la cabecera responde al puntero y al teclado. Los tres títulos principales comparten la escala tipográfica. Una línea fina separa la cabecera de Detalle por Item de los totales. Tasación retira del flujo visual la cobertura y las fechas ESI, mientras conserva los avisos de cotización parcial y la consulta de metadatos en Jita.

Comparación local en Chromium a 390, 630, 980 y 1440 px en ES/EN y Light/Dark. Los dos controles abren y cierran con teclado y sus títulos comparten tamaño. El selector se acotó a Ventas tras detectar que la primera versión hacía visible el selector de planes en Jita. Publicación condicionada a CI y comparación HTTPS.

### Publicación verificada el 2026-11-04

v1.0.189 está publicada. El primer CI detectó dos pruebas que pulsaban el centro del resumen de Detalle por Item, donde hay importes copiables. El divisor se colocó en el espacio existente y las pruebas ahora pulsan la acción visible. Pasaron las dos pruebas focales, las 16 combinaciones de Ventas, la matriz de Jita y los cuatro flujos de GitHub del reintento. Las capturas finales de Ventas a 1440 px se revisaron en ambos temas.

Fuente 8d8cce8301ad59e10288b12fdd3253c8a46d6c1f. Compilación 5a72bc23c8829b5ee506729e596dc6f3428e14dc. Rebuild y Pages 41785732110. El HTML público, el compilado local y GitHub coinciden. Tamaño 2.592.609 bytes y blob f26ee9863f62e5afdf5c24ae994b42662430d7c9. Cierre de la entrega visual solicitada. Pendientes de esta entrega: ninguno.

Para retomar en otro chat: «Continúa Market Moves+ desde v1.0.189 LIVE. Lee AGENTS.md, EVE_PRODUCT_DESIGN_PROTOCOL.md, DSS.md y HANDOFF_CSS_187.md. Los desplegables de Ventas ya tienen acciones textuales y Tasación está alineada con Inventario. Verifica HEAD/main y retoma la auditoría incremental de CSS».

### Siguiente incremento de limpieza

La consolidación de la promoción ya se publicó en v1.0.188. La auditoría desde `61ced55` identifica como siguiente candidato las tres reglas visuales de `.appr-meta`. El nodo permanece oculto y aporta el texto del control de información de Jita. Antes de editar, verificar su descripción accesible y tooltip, el aviso parcial y la geometría de Tasación en Ventas y Jita en ambos idiomas y temas a 390/630/980/1440 px. El DSS registra el estado local y las siete pruebas Node focales. El candidato aún no se implementó ni publicó.

### v1.0.190 — Gavetas de Ventas

Implementación aprobada y compilada localmente. Cabeceras oscuras o blancas, línea cobriza sin flecha, cuatro paneles con la misma superficie, siete columnas divididas y refresco dentro de Detalle por Item. Precio Jita / Jita Price, Orden / Inmediata y Lote / Unidad conservan su función. La limpieza de `.appr-meta` queda como trabajo independiente.

Última LIVE certificada v1.0.189. Los gates locales y las limitaciones de v1.0.190 están en el cierre del DSS. No certificar la candidata hasta comprobar cuatro Actions, Pages y coincidencia HTTPS.

La revisión automática bloqueó la carga del flujo de publicación. Main sigue en `61ced55`. La candidata, el compilado y el cierre documental permanecen locales.

Actualización posterior. El propietario autorizó el ajuste y Fiko avanzó main a `b1e1a4f6` con las fuentes de v1.0.190. La certificación remota sigue pendiente.

El primer CI detuvo Pages por el tamaño de los encabezados del listado. La corrección `39f25c0a` restablece la legibilidad a 13 px. Compilado local corregido `4385e84a19b80905eefb7ff5b5216f638edff3e5`. Las 16 combinaciones focales y la copia real en Chromium están verificadas con datos de prueba.

### Cierre v1.0.190 LIVE

Última LIVE v1.0.190, publicada el 2026-11-04. Corrección Fiko `39f25c0a`, compilado `d37ff5e2`, cuatro Actions correctas y 136/136 Chromium. Pages `41809840998`. HTML público, local y GitHub idénticos, 2.595.013 bytes y blob `4385e84a19b80905eefb7ff5b5216f638edff3e5`. El cierre del DSS sustituye todos los estados candidatos y pendientes de esta entrega.

Para retomar en otro chat: «Continúa Market Moves+ desde v1.0.190 LIVE. Revisa AGENTS.md, DSS y HANDOFF_CSS_187.md. Las gavetas de Ventas y la copia del listado ya están publicadas. Verifica HEAD/main antes de retomar la auditoría incremental CSS».

El último preview propone Elige tu plan continuo, divisores en el resumen de ruta y mayor ancho para Item. Está documentado al final del DSS y requiere revisión del propietario antes de pasar a las fuentes. La última LIVE sigue siendo v1.0.190.

La propuesta r9 deja Distribución y destinos como único panel inferior. Conservar en Análisis la copia del neto y las advertencias condicionales de Tu resultado. Ver el DSS antes de implementar.
