# Market Moves+ · esquema del producto completo

**Estado · 7 de noviembre de 2026.** Propuesta de arquitectura de producto y dirección visual para revisión. La base pública es v1.0.211. El esquema de Inventario de la revisión anterior queda como estudio de una pantalla. La aprobación de la navegación, las plantillas y la identidad del conjunto está pendiente.

## Qué estamos construyendo

Market Moves+ es un espacio de trabajo para decidir qué hacer con los recursos, el ISK y el tiempo en EVE. El piloto puede revisar un lote, comparar operaciones de mercado, planear producción o minería y preparar su entrenamiento. La profundidad aparece en el desglose, la fuente y la guía de cada tarea. La portada de una herramienta muestra la entrada, el resultado que responde a la pregunta y el siguiente paso.

## Mapa de navegación propuesto

| Entrada | Pantallas y límites |
| --- | --- |
| **Inventario** | Abrir un hangar personal o pegar una lista. Revisar, filtrar y elegir un lote con su procedencia. |
| **Mercado** | **Ventas** para tasación, rutas, descuentos, pasos y contratos. **Jita** para compra e importación. Mantener la diferencia entre valor de mercado, neto de venta y beneficio después de la inversión. |
| **Industria** | **Producción** para recetas, stock, costes y resultado. **Minería** para extracción, estimaciones y reproceso según el flujo existente. |
| **Habilidades** | Planes, libros y entrenamiento. Mostrar duración y finalización donde el piloto decide qué entrenar. |
| **Guías** | Índice por tarea y acceso desde cada herramienta. Voz de narrador, ejemplo, explicación técnica y fuentes. |
| **Perfil y ajustes** | Un menú global abre el perfil, la conexión EVE y los ajustes. Una página de ajustes con secciones de apariencia, personaje, mercados y logística. Los parámetros de una operación viven junto a su cálculo. |

Mercado e Industria abren un área con navegación secundaria visible. Probar la facilidad de encontrar Ventas, Jita, Producción y Minería antes de aprobar esa agrupación. El acceso directo a cada pantalla se mantiene como requisito. La pantalla inicial debe servir también a quien llega sin cuenta y solo quiere pegar un lote.

## Esquemas de escritorio

Las etiquetas nombran regiones y acciones. La siguiente revisión debe representarlas con la misma cabecera, anchura, escala, tipografía y estados para poder comparar páginas completas.

```text
MARKET MOVES+     Inventario · Mercado · Industria · Habilidades      Guías · Perfil
──────────────────────────────────────────────────────────────────────────────────

ÁREA DE DATOS                       ÁREA DE DECISIÓN
Inventario                          Ventas
Título + contexto                   Título + operación · Ventas / Jita
──── filete ────                    ──── filete ────
Origen · ubicación · vigencia       Lote · mercado · modalidad
Tabla · búsqueda · selección        Neto estimado · ruta · deducciones
Acción sobre el lote                Alternativas · Items · pasos y contratos
Guía de esta tarea                  Guía de esta tarea

ÁREA DE PLANIFICACIÓN               ÁREA DE CONFIGURACIÓN
Producción / Minería / Habilidades  Perfil y ajustes
Título + tarea                      Título + estado de conexión
──── filete ────                    ──── filete ────
Escenario · opciones esenciales     Índice       Grupo activo de ajustes
Tabla o plan · resultado            Apariencia   Permisos de lectura y su uso
Desglose técnico bajo demanda       Personaje    Valores de mercado y logística
Guía de esta tarea                  Mercados     Confirmación junto a la acción
```

Para la primera revisión visual, preparar estados equivalentes de **Inventario, Ventas, Producción y Ajustes**. Inventario prueba tablas y origen. Ventas prueba jerarquía financiera. Producción prueba edición, dependencias y duración. Ajustes prueba navegación secundaria, permisos y formularios. Añadir al mapa el estado de Minería, Habilidades y una guía de ejemplo para comprobar que los patrones cubren el resto antes de migrar.

## Decisiones de sistema por revisar

| Familia | Regla común |
| --- | --- |
| Estructura | Una barra global, un título por página y una cuadrícula. Tres superficies con función clara. Fondo, zona de trabajo y superficie elevada para menús o diálogos. |
| Escala | Una familia tipográfica y escala compartida para título, sección, cifras, cuerpo y datos secundarios. La densidad de tabla se consigue con espaciado y columnas. Números tabulares, copiables, con signo y unidad acordes a su significado. |
| Temas | Dos temas con geometría compartida. Grafito cálido y superficies oscuras existentes como punto de partida, claro cálido y cobre para acción. Verde y rojo según el signo semántico de ISK. |
| Divisores | Filete dorado ahusado para separar regiones importantes. Líneas neutras para filas y grupos. Usar el mismo criterio en todo el producto. |
| Controles | Una familia de botones, campos, tabs, menús, acordeones e iconos. Estados vacíos, de carga y de error compartidos. Una acción principal por contexto. Menús accesibles y visibles fuera de su contenedor. |
| Tiempo y datos | Los relojes de referencia pertenecen a una utilidad si se decide conservarlos. La frescura de ESI va junto a su dato. La duración del envío, la finalización del trabajo y el tiempo de entrenamiento aparecen junto a sus propias tareas. |
| Imágenes y guías | Iconos y renders oficiales de objetos y naves, o capturas del juego para enseñar. Usar imágenes en el contexto donde ayuden a identificar o entender. Una guía cuenta qué hace el piloto primero, qué ve después y cómo comprueba el resultado. La fórmula y sus fuentes tienen un segundo nivel. |

## Diagnóstico y política de retiro

El código actual combina reglas históricas de paneles, reglas por módulo y overrides de tema que se cargan después. Habilidades monta parte de su presentación en un iframe con su propia hoja de estilos. La cabecera contiene promoción, navegación, estados y controles ligados a algunas operaciones. Se necesita una plantilla común con responsables por componente y un inventario de excepciones antes de empezar a borrar CSS.

- **Candidatos a retirar de la interfaz operativa.** Títulos repetidos, ayudas que repiten el nombre de un campo, contenedores anidados y adornos redundantes.
- **Candidatos a mover.** La promoción de referido a una página informativa. Relojes y temporizadores a la tarea o utilidad correspondiente. Explicaciones extensas a Guías y opciones avanzadas al cálculo que las usa. Registrar el destino de cada elemento durante la revisión.
- **Contratos que se verifican.** Inventario y selección, cotizaciones y cobertura, ajustes guardados, ESI y permisos, tasas, SIGMA por contrato, producción, minería, reproceso y habilidades. El dueño de cada cálculo permanece en la capa de dominio. Cada cambio económico se revisa con fuente y caso reproducible.

## Plan de ejecución y cierre

1. **Mapa y alcance.** Inventariar las pantallas, acciones, datos, fórmulas y componentes vigentes. Clasificar cada elemento como mantener, unificar, mover o retirar. Aprobar navegación, responsabilidades y exclusiones.
2. **Revisión transversal de escritorio.** Aprobar las cuatro composiciones completas en el mismo estado, Dark y Light a 1440 px. Congelar una referencia con capturas, jerarquía, medidas, tokens, textos y reglas de interacción. Resolver cómo funcionan las guías, los avisos y los menús a escala de producto.
3. **Base compartida e Inventario piloto.** Construir la plantilla en paralelo a la interfaz vigente. Inventario es la primera entrega para probar los componentes y el lote común. Contrastar un pegado y un hangar real de EVE. Verificar permisos, ubicaciones, stock bloqueado y fallos.
4. **Migración por dependencias.** Pasar de Inventario a Mercado y Producción con el mismo lote. Después incorporar Minería, Habilidades, Perfil, Ajustes y Guías a la plantilla definitiva. Implementar el shell y los ajustes esenciales cuando los requiera el piloto. Retirar reglas antiguas al cerrar su reemplazo y verificar las pantallas que las compartían.
5. **Cierre de cada entrega.** Comparar los resultados numéricos con una base de casos congelada. Revisar foco, textos y menús, ES/EN, ambos temas y los anchos de referencia. Hacer pruebas focales durante la iteración y un gate completo al publicar. Certificar Actions, Pages y HTTPS. Los errores operativos urgentes se atienden aparte del rediseño.

**Control de trabajo.** Un frente de implementación visual a la vez. Agrupar decisiones relacionadas en cada revisión. Mantener un único registro de decisiones y de componentes retirados. Separar correcciones económicas, cambios de permisos y ampliaciones funcionales de las migraciones visuales.

Referencias internas · [Arquitectura actual](ARCHITECTURE.md) · [Especificación de funciones y contratos](SPEC.md) · [Estudio de Inventario](INVENTORY_BASE_PROPOSAL.md) · [DSS](DSS.md)
