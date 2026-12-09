# Producción · Fuel Blocks · Paso a paso (FB-CHECKLIST-01)

Estado: candidata local (2026-12-08). Brief §6 y §13, imágenes 05/06. Riesgo alto (economía y persistencia nueva).

## Qué hace

Pestaña «Pasos» (tercera: Planeación · Materiales · Pasos · Resultado; `#produccion/pasos`, panel `#fp-steps`) con seis pasos: PI, productos del hielo
(isótopo, Heavy Water, Strontium Clathrates **y Liquid Ozone**: PASOS-HIELO-01), llevar todo a la estación, revisar
inventario (botón a Materiales, ESI ya autorizado), instalar los trabajos (reparto P1…P6 existente) y esperar y vender.
Cada paso se marca al terminarlo y desbloquea el siguiente; los hechos quedan colapsados con «Elegiste: …» y
«Deshacer» solo en el último.

Cantidades = lo que **falta** tras tu inventario (`missing` del estimado de Materiales). Si el inventario ESI es
parcial para un material que falta (existencias sin resolver), el paso queda **pendiente**: sin chips ni tarjetas,
«Ya lo conseguí» deshabilitado y gasto/ganancia «—» hasta verificar o escribir la cantidad en Materiales. Un paso
cubierto cuesta 0: tu precio propio se conserva para cuando vuelva a faltar, pero no se cobra.

**Pasos derivados «Ya lo tienes ✔» (PASOS-FALTA-01).** Estado calculado en cada repintado (`checklistDerived`,
`checklistProgress`), nunca guardado. PI o hielo son «have» si **todas** sus filas tienen falta exactamente 0 (una
cantidad pendiente nunca cuenta). «Lleva todo a…» es «have» («Nada que llevar») solo cuando los dos pasos de compra
están resueltos (hechos o «have») y ninguno viaja desde Jita (orden/instantáneo con algo que traer). Revisar
inventario, instalar y vender nunca se derivan. Sin plan válido no hay derivados. Un paso «have» no tiene botón ni
opciones; su título se abre en solo lectura («Calculado con tu inventario de Materiales: solo consulta.»). El paso
actual es el primero ni hecho ni derivado: si el inventario baja, el paso cubierto vuelve a ser el actual aunque haya
pasos posteriores hechos; lo marcado por el usuario se muestra «Hecho» aunque ahora esté cubierto. La barra cuenta
hechos + derivados de 6; «Paso k de 6» es la posición del paso actual.
Al recargar, lo derivado se recalcula con lo que Materiales tenga entonces: el «Tienes» escrito a mano vive solo en
la sesión (Materiales no añade persistencia), así que un paso cubierto solo con stock manual vuelve a ser el actual
hasta que el inventario (manual o ESI) lo cubra otra vez; lo guardado nunca lo incluye (REVISION-1-1 P1, decisión
pendiente del propietario si quiere conservar ese stock).

## Algoritmo (`src/js/domain/production-checklist.js`, puro)

- Costo de opción: `make` 0 ISK (decisión del propietario, sin costo de oportunidad); contrato = Σ cantidad × Jita Buy,
  sin impuesto ni courier; orden = Σ cantidad × Jita Buy × (1 + broker) + courier; instantáneo = Σ cantidad × Jita Sell
  + courier; local solo con tu precio, sin courier. Courier = m³ × tarifa por m³. Tu precio (ISK entero del paso)
  sustituye la suma de precios; el courier se suma solo en orden/instantáneo. Si el sistema de producción es Jita,
  nada viaja: courier 0.
- **Máxima ganancia**: la opción disponible más barata; empate por orden de lista (`make` primero).
- **Más rápido de conseguir**: comodidad `instant > local > contract > order > make`. Por pasos, en orden, acepta la
  primera opción cómoda con la que la ganancia del proyecto sigue **> 0**, suponiendo los pasos siguientes en su opción
  fijada (hecha o elegida) o en la más barata. Si ninguna cumple, la más barata y se avisa de la pérdida. Sin precio de
  venta (o sin precio del plano con la casilla activa) no se puede comprobar: recomienda como Máxima ganancia.
- Ganancia = ingreso − instalación − transporte de bloques (lugar y precio de Resultado, `resultEarnings`) − plano
  (si la casilla está activa) − Σ elecciones. El envío manual de Materiales **no** se suma: el checklist usa su courier.
- «Tu mezcla gasta X más/menos» compara solo elecciones propias de pasos abiertos: un paso hecho es un hecho, no una
  propuesta. Cambiar la prioridad borra las elecciones propias de los pasos no hechos; conserva hechos y precios propios.
- El paso 2 cotiza sus cuatro filas juntas: el volumen del Liquid Ozone entra en el courier de orden/instantáneo.
  Ya no hay «regalo» entre pasos ni opciones dependientes de otro paso.

## Constantes de hielo (§13, región Catch, sin ajuste) — verificar contra SDE

Por unidad al 100 %: Clear Icicle IV-Grade He 483 · HW 104 · LO 55 · Sr 1; Krystallos HW 173 · LO 691 · Sr 173.
La prueba Node las compara con `REFINE` de `src/refine.js` (clave «Enriched Clear Icicle»). Con y = % / 100:
N = ⌈He / (483·y)⌉; salida ⌊N·104·y⌋ HW, ⌊N·55·y⌋ LO, ⌊N·y⌋ Sr; M = max(⌈Sr que falta / (173·y)⌉,
⌈HW que falta / (173·y)⌉, ⌈LO que falta / (691·y)⌉) Krystallos (Dark Glitter ya no se usa). Regalo de Liquid Ozone =
solo lo que sobra: max(0, ⌊N·55·y⌋ + ⌊M·691·y⌋ − LO que falta); si es 0 no se menciona. Con los isótopos ya en el
hangar (N = 0) «QUÉ HACER» propone solo Krystallos. EVE redondea la salida hacia
abajo, así que N cubre la necesidad: 28,092,482 Helium Isotopes al 90.6 % → **64,198** (la maqueta mostraba 64,197,
que deja 28,092,479). Solo Helium tiene hielo en Catch: con otros isótopos «Minarlo tú» del paso 2 queda atenuada.

## Ajustes

- Estación de reproceso: el campo existente Ajustes › Refinería › Nombre (`#refName`). Vacío = «tu estación de
  reproceso (la eliges en Ajustes)». No hay selector por API sin llamadas nuevas (futuro).
- Ajustes › General, junto a «Sistema de Producción»: `#prodIcePct` (90.6 %) y `#prodCourierM3` (150 ISK/m³). Se
  guardan con `gestorVentas.ajustes.v1`. No se añadió un fieldset: Ajustes tiene un contrato fijo de 12 fieldsets
  (C.5b) y recuentos de controles en las pruebas r5. Valor inválido → defecto. `C.perM3` (SIGMA, Ventas) no se toca.

## Persistencia

`mm.production.checklist.v1` = `{v:1, plans:{<id del Fuel Block>: {v:2, done, mode, includeBp, over, custom}}}`:
un plan por receta, así cambiar de Helium a Oxygen muestra el plan de Oxygen y el de Helium sigue intacto al volver.
Lector defensivo campo a campo (plan `v:2`: cada paso hecho se valida por separado, porque los derivados dejan huecos;
ids o planes ilegibles se descartan uno a uno), escritor con lista blanca: `confirm`, `copied`, `editing`, `draft` y
los pasos derivados nunca se guardan.

**Migración del plan `v:1` (siete pasos, PASOS-MIGRA-01).** Se lee con la regla de prefijo de los siete ids antiguos:
el paso de hielo unido queda hecho solo si hielo **y** ozono lo estaban (con la elección del hielo); los pasos
siguientes se conservan. Hielo hecho y ozono no → hielo pendiente y su elección pasa a `over.ice`. Sin hielo hecho,
`over.ice` = elección propia de hielo, si no la de ozono (misma clave; «Minarlo tú» antiguo = Dark Glitter, nuevo =
Krystallos). Precios propios: hielo + ozono se suman (si la suma supera 1e15 queda el de hielo); solo hielo se
conserva; solo ozono se descarta. Nunca se escribe `ozone`; al primer guardado todos los planes pasan a `v:2`. Riesgo
conocido: una pestaña con el JS antiguo abierta durante el despliegue leería `v:2` como plan vacío y, si guarda,
reescribiría los planes; se corrige recargando. Cada cambio se
aplica sobre el plan **guardado en ese momento** (`checklistApply`), no sobre la copia en pantalla, y el evento
`storage` repinta las demás pestañas: una pestaña desactualizada no borra pasos hechos en otra ni restaura un plan
reiniciado. «↺ Reiniciar plan» confirma en el mismo sitio y borra solo el plan de la receta actual (la clave
desaparece cuando no queda ninguno). `mm.production.plan.v1` y `mm.production.result.v1` no cambian.

## Planos (BP)

Costo = tu precio (`custom.bp`, doble clic en la cifra) o Jita Sell del blueprint del Fuel Block (una cotización más
en «Actualizar», mismo endpoint de mercado, sin scopes nuevos). Sin precio y con la casilla activa: gasto y ganancia
pendientes.

## Limpieza de Resultado

- «Resultado de producción» (`#fp-cost-breakdown`): eliminado; gasto, instalación y transporte ya están en los bloques
  de FB-RESULT-01, y la comparación orden/instantáneo por compra pasa a las tarjetas del checklist. «Reintentar
  instalación» se movió junto al total de instalación; «Volver a Materiales» desaparece (las pestañas navegan).
- «Rentabilidad en Jita» (`.fp-profit-card`): eliminada; la ganancia vendiendo en Jita ya está en el veredicto. Su
  selector `acquire` desaparece: `state.acquire` queda en `sell`.
- «Análisis de venta»: se conserva (equilibrio, EIV, margen por bloque, efectivo/económico, comprar bloques) en azul;
  rojo solo para ganancias reales negativas (`.fp-real`).

## Pruebas

`tests/production-checklist.test.cjs` (costos, recomendación, minería, constantes, persistencia, migración v1→v2,
derivados, i18n) y
`tests/browser_production_checklist.py` (doble clic → input fuera del botón, comas, Enter guarda «TU PRECIO» y
`custom.ice.order`; chip copia `Helium Isotopes <n>` con «✔ Copiado»; seis pasos y chip `16273` en el paso 2;
«Lleva todo a…» «have» abrible en solo lectura y sin botón; PI cubierto se recalcula tras recargar y nunca se guarda). Adaptadas: `browser_production205.py`,
`browser_inventory207.py` (ver RESUMEN de la tarea).
