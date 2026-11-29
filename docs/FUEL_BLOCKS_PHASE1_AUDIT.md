# Fuel Blocks — auditoría inicial y propuesta visual

**Última LIVE v1.0.205 certificada:** fuente0ad6c3e6,build8c94e9b8;4Actions/155Chromium/205Node/16Python/8legacy PASS. HTTPS público/canónico/GitHub8fa354a5 idénticos,2.671.267bytesLF. Producción nativa ya publicada; no tratarla como prototipo pendiente. Las referencias originales y maquetas siguen locales. Ver cierre final DSS y PRODUCTION_205.md. Próximo alcance: cabecera de ruta, todavía sin implementar. Los estados candidatos posteriores en este archivo son historia.

**Estado vigente (2026-11-06):** el diseño compacto r16 quedó aprobado y la integración nativa está implementada en fuentes y enviada a GitHub como candidata v1.0.205. Fuente final0ad6c3e6c23340a4968afbd85753cae507a1b725; corrida42274628847 pendiente de Chromium/Pages/HTTPS. Última LIVE204. No hay aprobación visual pendiente para el alcance acordado. El dominio industrial inicial pendiente en las notas siguientes ya fue incorporado y contrastado; los límites actuales están en [PRODUCTION_205.md](PRODUCTION_205.md). Las referencias originales y maquetas siguen locales. Las secciones posteriores conservan la historia de la propuesta y no sustituyen este estado.

Fecha: 2026-11-06, America/La_Paz. Base: LIVE v1.0.204. Entrega exclusivamente local; no se modifica src, el build público ni los adjuntos originales. El Markdown del propietario conserva prioridad funcional sobre FuelDesk v6.

## Estado y decisión siguiente

Se inicia la primera fase solicitada: contraste de datos, mapa de reutilización y propuesta integrada. La dirección inicial está acordada; la composición concreta y la nueva entrada de navegación se presentan para revisión antes de implementar el módulo definitivo, conforme al protocolo §8. No confundir autorización de continuar con certificación de fórmulas todavía pendientes.

[Detalle compacto r16](../.qa-previews/fuel-phase1-r16.html): Plan, Materiales y Resultado dentro de una copia aislada del build actual, reutilizando sus temas, navegación y helper de copia. No es una aplicación publicada ni un iframe. La integración final se hará en fuentes modulares; el HTML aislado es únicamente un artefacto de revisión.

## Datos contrastados con CCP

Se consultó el [manifiesto oficial](https://developers.eveonline.com/static-data/tranquility/latest.jsonl): SDE build **3670638**, publicado **2026-11-04T12:07:32Z**. Se leyeron mediante rangos HTTP los blueprints y los tipos necesarios del [ZIP oficial JSONL](https://developers.eveonline.com/static-data/tranquility/eve-online-static-data-3670638-jsonl.zip), sin descargar todo el archivo. Transferencia de la lectura final selectiva:8.397.944bytes. Snapshot local con procedencia, fecha y hashes: `references/fuel-blocks/ccp-sde-fuel-3670638.json` (adjunto fuera de la rama de integración desde el Paso 06d; solo en `329b2db`), cuatro blueprints y21tipos.

| Combustible | Producto | Blueprint | Isótopo |
| --- | ---: | ---: | ---: |
| Helium | 4247 | 4315 | 16274 |
| Hydrogen | 4246 | 4316 | 17889 |
| Nitrogen | 4051 | 4314 | 17888 |
| Oxygen | 4312 | 4313 | 17887 |

Los cuatro producen40bloques/run, duran900segundos/run antes de bonificaciones y requieren Industry I. Cada bloque ocupa5m³. La receta del Markdown coincide con estos registros:

| Material | Unidades base/run |
| --- | ---: |
| Robotics | 1 |
| Enriched Uranium | 4 |
| Mechanical Parts | 4 |
| Coolant | 9 |
| Strontium Clathrates | 20 |
| Oxygen | 22 |
| Heavy Water | 170 |
| Liquid Ozone | 350 |
| Isótopo correspondiente | 450 |

`maxProductionLimit` vale200 en los cuatro registros. No convertir este dato en un límite de runs de una BPO: la documentación de [Blueprints de CCP](https://support.eveonline.com/hc/en-us/articles/203269951-Blueprints) diferencia originales con usos ilimitados y copias con usos limitados. Falta contrastar la duración máxima instalable de un trabajo y su interacción con bonificaciones antes de fijar validaciones definitivas.

## Reglas verificadas y límites del contraste

- CCP documenta redondeo de materiales por trabajo y mínimo de una unidad por material/run en [EVE Industry](https://www.eveonline.com/news/view/eve-industry-all-you-want-to-know). Es una publicación histórica: sustenta el principio, pero no certifica por sí sola todos los detalles numéricos actuales.
- La estructura de instalación publicada por CCP es `EIV × (SCI × bonos + tasa de instalación + SCC + recargo Alpha)`. La tasa de mercado no sustituye esas variables. Fuente: [Viridian, Tax Reforms](https://www.eveonline.com/news/view/viridian-expansion-notes). Su tabla original de SCC quedó desactualizada y no se copia como valor vigente.
- Las [notas21.06](https://www.eveonline.com/news/view/patch-notes-version-21-06) elevan SCC industrial a4%. La [revisión de2025](https://www.eveonline.com/zh/news/view/exploration-and-industry-balance-rework) describe reducción para investigación ME/TE; no trasladarla automáticamente a manufactura. No se contrastó aún una instalación real en el cliente.
- [Exordium](https://support.eveonline.com/hc/en-us/articles/27939780240924-Exordium-Starter-Space) añade cargos industriales específicos. El perfil debe contemplarlo o declarar explícitamente el ámbito admitido; el porcentaje no basta para certificar aquí su base exacta.
- [Engineering Complexes](https://www.eveonline.com/news/view/building-dreams-introducing-engineering-complexes) explica bonos por estructura, rigs y seguridad. Esta publicación histórica no sustituye una verificación actual de atributos y de qué rigs afectan a Fuel Blocks.

**Pendiente antes del motor definitivo:** mapeo actual de estructuras/rigs aplicables, bonificaciones y habilidades de duración; detalle de redondeo a dos decimales previo al ceil; base y precisión de EIV/cargos, recargos regionales y límites de trabajo. Comparar casos con datos actuales y ventana industrial del cliente. Ninguna fórmula del prototipo se incorpora al producto por haber pasado pruebas de interfaz.

## Mapa de reutilización

| Capacidad | Fuente existente | Extensión mínima prevista |
| --- | --- | --- |
| Cotizaciones Jita | services/esi.js: esiFetch, jitaBook | Adaptador por typeID, mismos límites y tratamiento de errores; sin segundo cliente. |
| Precios CCP | loadCcp | Retener adjusted_price por separado sin reemplazar average_price usado por el parser actual; distinguir fallo, antigüedad y actualización. |
| Índice y sistema industrial | Cliente ESI existente | Añadir datos públicos industriales y del sistema con fecha/origen; no pedir nuevos scopes. |
| Caché activa | script.js: pruneCaches | Conservar tipos/materiales del plan activo sin depender del inventario de Ventas. |
| Mercado y venta | domain/market-pricing.js, C.tax/C.broker | Compartir semántica Buy/Sell, comisiones y netos. No reutilizar C.scc como recargo industrial. |
| Logística | courier.js | Preservar SIGMA de Ventas. Producción utiliza su total único y reparto igual por lote; automatización SIGMA queda separada. |
| Formato/copia | fmt/NF y copyBtn | Preservar precisión/formato y delegación de eventos; no añadir marcos al hacer copiable una cifra. |
| Navegación/i18n | selectAppModule, ui.json | Nueva vista productiva, misma navegación; traducciones definitivas en catálogo. El diccionario del prototipo es solo local. |
| Preferencias | settings-persistence.js | Compartir preferencias apropiadas; stock y planes de sesión no se guardan automáticamente. |
| Refinería | refining/material-economics | Mantener actividad separada. No aplicar tasa de reprocesamiento a manufactura. |

El primer módulo debe separar datos SDE versionados, estado del plan, dominio puro, adaptadores y UI. No duplicar el inventario de Ventas ni alterar sus resultados. El perfil de fabricación es distinto del de refinería; no copiar sin justificación Tatara/Athanor, skills ni tasas.

## Alcance del prototipo actual (r6)

- Cuatro combustibles, Plan/Materiales/Resultado y vista desktop completa con adaptación móvil.
- Trabajos, runs, ME/TE, BPO/BPC y tandas según simultaneidad, con un caso de control de estación sin bonos. Industry I y Advanced Industry0 son datos del ejemplo, no defaults del producto ni sincronización ESI.
- Stock manual, faltantes, compra inmediata Sell/orden Buy, precio manual por material y cantidades efectivamente enviadas. Filas desplegables conservan su estado.
- Único envío compartido por igual entre lotes positivos seleccionados; cantidad diferente no cambia la parte asignada. Gasto global una vez.
- Beneficio de caja/económico, coste de oportunidad y comparaciones ilustrativas. Presupuesto parcial identificado si falta precio, beneficio completo desconocido. Venta por orden y venta inmediata usan funciones del producto.
- Precios e instalación de70.000.000ISK son **datos manuales ilustrativos**. No proceden de ESI ni de una cotización industrial real. La maqueta no implementa todavía EIV automático, selección definitiva de estructuras/rigs, estrategias porcentuales por material, profundidad de mercado, productividad completa ni todos los desgloses landed-cost. Estos requisitos del Markdown permanecen en el alcance de implementación, no se descartan.

## Verificación real

Runner local: `.qa-audit/fuel-phase1/verify_preview.py`. Última revisión r6:48renders (3vistas ×2idiomas ×4anchos ×2temas),390/630/980/1440; sin overflow ni erroresJS. Geometría equivalente entre temas para paneles, campos y botones.10capturas desktop: vistas básicas y pares de materiales abiertos/resultado parcial. Capturas finales inspeccionadas después del último ajuste; r1–r5 son históricos.

Interacciones y casos comprobados sobre el prototipo:

- 10trabajos ×200runs =80.000bloques;5simultáneos implican2tandas.
- Diez trabajos de un run requieren40Enriched Uranium aME10; un único redondeo agregado daría36 incorrectamente.
- Envío700 reduce beneficio exactamente700, no1.400.
- Envío1.000 entre lotes de500 y5.000unidades asigna500/500, costes unitarios1/.1.
- Envío16.000 en4lotes asigna total16.000.
- Ningún lote seleccionado con envío positivo deja logística pendiente sin convertir compras conocidas en incompletas.
- Cambio de los cuatro Fuel, BPC insuficiente, precios ausentes, conservación de override manual y estado abierto, copia exacta123.45 y navegación Ventas/Producción.

Durante QA se corrigieron supuestos del runner (seleccionar una copia oculta en móvil) y la preservación de `.copy`, necesaria para el listener delegado del producto. La revisión de píxeles detectó fondos/sombras del tema sobre cifras copiables: se eliminaron en el ámbito del prototipo y se repitieron capturas. No se modificaron esos mecanismos globales.

No se ejecutó CI integral ni se publicó una nueva versión: src e index permanecen intactos, hash canónico del HTML **76fa3bb3a9503a4bebf86c0dc85b69b5fd8fef4b**, LIVE204. Esta prueba de un fixture no certifica el motor industrial completo ni una sesión ESI/SSO real. Informe, snapshot, propuesta y adjuntos no se publicaron en GitHub.

## Siguiente incremento tras la revisión visual

Cerrar las verificaciones industriales pendientes y fijar un contrato de cálculo con casos independientes; después implementar dominio puro y adaptadores sobre las fuentes existentes, con la composición acordada. Integrar el perfil industrial y el resto de requisitos sin introducir un cliente ESI paralelo, defaults arbitrarios ni persistencia de stock. Publicar únicamente tras QA del módulo real y gates habituales; el prototipo no sustituye ese trabajo.


## Revisión solicitada: stock en línea y copia completa

«Tienes» es input directo; recalcula al escribir sin perder foco ni desplegar el material. «Necesitas» y cotizaciones permanecen. Faltante, compras, stock utilizado/oportunidad y beneficios reflejan el cambio; el excedente no se consume. Los valores calculados de las tres vistas, incluidas cabeceras, cantidades, volumen, duración, precios e importes negativos, tienen copia mediante el helper existente y teclado. Los inputs se editan y copian mediante selección nativa.48renders r6 y doce capturas desktop incluyendo los dos ejemplos stock7000; controles/copia no cambian geometría, paleta ni apariencia tipográfica. Pruebas de falta200, compra2200000, stock excedente, precio estable y copia decimal/negativa/cabecera PASS. Ver runner actualizado y .qa-audit/fuel-phase1/fuel-proposal-r6. Preview pendiente de revisión del propietario; sin integración ni publicación.

Tras Fuel Blocks queda pendiente la cabecera de «La ruta más rentable», con la estructura aportada por el propietario, conservando paleta y divisores finos. Decisión canónica al final de DSS; no se cambia esa cabecera durante este trabajo.


## Revisión compacta de Materiales — r9

Referencia adicional del propietario: imagen y brief/HTML conservados en docs/references/fuel-material-layout. Se toma la estructura unificada, densidad, cabecera y franja de controles; se conserva el estilo del producto y se aplica la preferencia expresa de alineación izquierda. Tabla nativa auto por contenido, stock editable, separaciones finas cálidas, tipografía existente y colores semánticos. Ver resultado se omite por el acceso ya existente en la pestaña. Los campos en móvil conservan edición y detalles, sin tipografía diminuta.

Preview .qa-previews/fuel-phase1-r9.html,80renders y16estados de importes largos PASS; catorce imágenes finales incluyendo las dos tarjetas completas.80renders incluyen composición cerrada y detalles uno/todos abiertos en los dos idiomas/temas y cuatro anchos. Columnas estables al desplegar, siete visibles en desktop, campos a la izquierda y sin huecos/scroll lateral. calculate() idéntico a r6. Esta revisión sustituye r6 como propuesta visual vigente; los límites de dominio industrial de esta auditoría permanecen. Pendiente aprobación visual; documentación y artefactos exclusivamente locales, sin cambios en LIVE204. Detalle canónico de decisiones/evidencia al final de DSS.


## Corrección visual r12 — referencia más fiel

El propietario rechazó la jerarquía/simetría de r9 respecto de la referencia. Propuesta vigente r12: cabeceras centradas50/50, título21/total38, subtítulos compactos en mayúsculas y cuerpo más fuerte; filas39px/panel595,30px. Tabla y campos conservan alineación izquierda. Superficies existentes más calmadas detrás del texto, divisores cálidos finos y campos editables discretos. Enteros sin .00 visual, manteniendo decimales reales y copia/valores internos.

80renders/16estados largos y regresiones previas PASS; catorce capturas r12, revisión final Dark/Light realizada, sin clipping de totales. calculate() idéntico; LIVE204 sin cambios. Preview local pendiente de aprobación. Decisiones/evidencia canónicas al final de DSS.


## Cierre visual r13 e inicio del dominio

R12 aceptada en dirección; r13 corrige el divisor siguiendo el tratamiento real de Ventas, con brillo central y extremos transparentes solo en separaciones principales. Retícula neutra.80 renders/16 estados largos PASS y capturas Dark/Light revisadas. Maqueta final local; continúa la integración autorizada.

Primer dominio fuente: production-materials.js (todavía fuera del ensamblado), stock/faltantes/excedentes y reparto manual en céntimos con conservación exacta y residuo estable por typeID. Seis regresiones nuevas más tres courier PASS. No hay aún motor industrial integrado ni precios reales en la maqueta. Contratos y pendientes canónicos al final de DSS. LIVE204 intacto, sin publicación.


## R14 — ejes, selectores y portapapeles

R13 aceptada. R14 usa Requerido/Disponible/Por comprar y opciones de compra/venta explícitas. Select nativo en top layer mediante base-select donde existe soporte, fallback nativo del sistema.80renders/16estados largos PASS;48estados de ejes,20aperturas/hit-tests de opciones,416controles copiables y2inputs contra clipboard real PASS; gate copy-quality7/7. Capturas de ambos temas revisadas. Datos demo/local; dominio no ensamblado, LIVE204 intacto. Ver cierre final DSS.


## R15 — propuesta simétrica del detalle abierto

Dos filas de cuatro columnas iguales, etiquetas13px/600 uniformes, valores14px/600 y zonas de control40px sobre los mismos ejes. Checkbox integrado bajo Envío; divisores neutrales compartidos. Responsive conserva dos columnas y campos condicionales.80renders/16estados largos y4mediciones específicas de geometría PASS, capturas nuevas de ambos temas revisadas. Propuesta visual pendiente de opinión del propietario, solo local. Sin cambio económico ni publicación; LIVE204 intacto. Ver cierre final DSS.


## R16 — etiquetas y valores en línea

Solicitud del propietario: Cantidad/Precio/Unidades y referencias en horizontal, menos separación vertical. Detalle122px (aprox.45% menos), controles34px, cuatro columnas simétricas y divisores neutros. Inputs conservan nombre accesible completo.80renders/16estados largos/4mediciones específicas PASS; se corrigió el desplazamiento de anchos al expandir y se repitieron capturas finales. Propuesta local, datos demo, sin cambio de dominio ni LIVE204. Ver cierre final DSS.
