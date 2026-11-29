# Base de Market Moves+ · propuesta para revisión

**Estado · 7 de noviembre de 2026.** Dirección de producto y maqueta de Inventario con datos de ejemplo. La aprobación visual está pendiente. Base pública de referencia v1.0.211. Esta revisión modifica documentación y crea una maqueta aislada del sitio.

El alcance general está en el [esquema de todo Market Moves+](MARKET_MOVES_PRODUCT_BLUEPRINT.md). Este documento conserva el estudio inicial de Inventario.

## Alcance inicial

Inventario es el lugar donde se prepara un lote. El piloto elige entre pegar una lista de EVE o consultar su hangar personal con ESI, revisa las cantidades y selecciona los Items. La selección se puede tasar en Ventas o revisar como stock para Producción. Abrir otro origen o ubicación empieza una selección nueva. Producción muestra los valores que se aplicarán y pide una acción explícita antes de modificar Disponible.

| Área | Responsabilidad |
| --- | --- |
| Header | Marca, Inventario, Ventas, Producción, Herramientas, Perfil y ajustes. La agrupación de Jita, Minería y Habilidades se define al migrar sus pantallas. |
| Inventario | Origen, ubicación, compartimento, vigencia, tabla y selección. Cada ubicación y contenedor conserva su identidad. |
| Ventas | Precio, mercado, ruta, impuestos, envío e ingreso neto. |
| Producción | Requerido, Disponible, Por comprar, presupuesto y resultado de fabricación. |
| Perfil y ajustes | Permisos de EVE, idioma, tema y valores globales. Los valores específicos de una operación se editan en su propia vista. |
| Guía | Relato paso a paso cerca de la tarea. Ejemplo concreto primero. Regla, fuente y excepciones en un detalle expandible. |

## Lenguaje visual a validar

- Una cuadrícula, una familia tipográfica y dos temas con idéntica geometría. Base propuesta a 1440 px con ancho máximo de 1280 px. Márgenes laterales de 32 px como mínimo en escritorio, escala de espacios de 4, 8, 12, 16, 24 y 32 px. Título de página de 44 px, título de sección de 17 px, tabla de 14 px y metadatos de 12 px.
- Grafito cálido y pergamino como superficies, cobre para selección y acción, signos y color semánticos en ISK. Filete dorado ahusado únicamente en un límite importante, como el paso del título al área de trabajo. Divisores neutros dentro de la tabla. Cifras tabulares alineadas a la izquierda con su encabezado. Los colores exactos se concilian con los tokens aprobados al cerrar la maqueta.
- Una acción principal por contexto, una familia de iconos de interfaz, etiquetas visibles y menús que puedan abrir fuera del contenedor. Capturas e iconos oficiales de EVE para identificar objetos o ilustrar guías. Las cifras y controles descansan sobre superficies lisas. Mostrar fecha de datos en el origen correspondiente. Los temporizadores pertenecen a una tarea que tenga una hora de finalización.
- Primera lista de retiro para revisar con el propietario. Títulos repetidos, banners dentro del flujo operativo, relojes globales, tarjetas anidadas y ayudas que repiten una etiqueta. Eliminar CSS heredado por pantalla solo después de comprobar cobertura del reemplazo. Retirar acceso a una función requiere una decisión aparte.

## Contrato de datos a verificar

- El parser pegado y el importador ESI alimentan una vista común mediante adaptadores. La selección transporta identidad de Item, cantidad y procedencia. Una lista pegada contiene cantidades declaradas. Una consulta ESI tiene personaje, ubicación, compartimento y marca de tiempo. El stock bloqueado queda separado. No se agrega stock de otros compartimentos por defecto.
- La primera entrega ESI cubre el hangar personal y sus contenedores, incluyendo el caso de estructura nullsec. Si ESI no entrega el nombre, mostrar el ID y conservar las cantidades. Diferenciar permiso ausente, sin stock y consulta fallida. En un fallo, el último resultado válido puede seguir visible identificado como anterior. Verificar todas las páginas antes de actualizar el resultado.
- La capa visual consume resultados del motor canónico. Tasación, tasas, contratos SIGMA y producción se verifican con ejemplos reproducibles antes de mover cada pantalla. Incluir cobertura parcial, precio ausente frente a cero, signos y redondeo por contrato. Un cambio de fórmula requiere caso, fuente y decisión propios.

## Secuencia de trabajo y criterios de salida

| Entrega | Criterio para avanzar |
| --- | --- |
| Esquema navegable | Aprobar jerarquía, nombres, acciones y densidad de Inventario. Usar la captura aprobada como referencia del layout. |
| Base local | Especificar los componentes compartidos con estados y tokens. Revisar el mismo estado a 1440 px en Dark y Light, ES y EN. Comprobar 390, 630 y 980 px, teclado, textos largos, menús y foco. |
| Inventario piloto | Comparar un lote pegado y un hangar ESI contra el juego. Probar estructura privada con nombre, sin nombre, contenedor, bloqueados, caché, fallo de página y permisos. Confirmar que el lote seleccionado llega una sola vez a cada destino y que Producción pide confirmación. |
| Migración por vistas | Llevar el lote a Ventas, luego a Producción. Aplicar el patrón a Ajustes, Jita, Minería y Habilidades según dependencias. Comparar salidas del motor antes y después por vista. Validar publicación por Actions, Pages y HTTPS. |

Una vista activa de rediseño por vez. Revisión local con pruebas focales durante la iteración y suite completa al cerrar cada entrega publicable. Los errores operativos conservan prioridad. Los módulos nuevos esperan su turno en la misma estructura visual.

## Verificación de la maqueta

Chromium local comprobó la selección de 6,200 unidades de las 8,000 del ejemplo, el traspaso simulado a Producción, una ubicación por ID, un compartimento vacío, la lectura de cantidades declaradas y la búsqueda. La tabla cabe y el panel conserva geometría en ambos temas a 320, 390, 630, 980 y 1440 px. Capturas de escritorio Dark y Light inspeccionadas con la misma selección. La maqueta está en español y usa datos de ejemplo. La verificación ES/EN, las imágenes oficiales y el flujo con una sesión real de EVE corresponden a la base local y al piloto.

Referencias · [Janice](https://janice.e-351.com/) · [Tablas de Excel](https://support.microsoft.com/en-us/accessibility/excel/use-a-screen-reader-to-sort-or-filter-a-table-in-excel) · [Caché ESI](https://developers.eveonline.com/docs/services/esi/best-practices/#caching) · [Servicio de imágenes EVE](https://docs.esi.evetech.net/docs/image_server.html)
