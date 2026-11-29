# OQS-PILOT-001 · referencia automatizada Pyfa

## Segunda revisión independiente y avance OQ-008

El propietario comunica dictamen del asesor: reprodujo 54/54 Node, 76 PASS de extracción, 27 NOT_APPLICABLE y hash del comparador; las 20 habilidades mínimas coinciden exactamente con la lista manual. Autoriza cerrar OQ-006/007/009 en alcance verificado. OQ-008 permanece abierto. No repetir comprobaciones aprobadas.

Nuevo incremento local: `tools/mining/omega_catalog.py` genera `src/js/domain/omega-catalog.js` desde datos SDE de tag Pyfa 2.70.1, no de resultados de EOS. Incluye valores base de cosechadores, hull, chipset, rigs, upgrades, implantes, efectos de soporte y requisitos recursivos. `OmegaFitCycles` consume ese catálogo; el comparador y la UI llaman la misma ruta `OmegaFitCycles.fleet → OmegaExtraction.fleet`. Los drones y algunos parámetros de skills siguen usando mappings estrechos de referencia. No se implementa fitting arbitrario.

Build real de la aplicación mediante `python build.py 1.0.235 --omega-local`: genera `.qa-previews/omega-local.html` separado de index.html. El compilado especial incluye `omega-local-view.js`, montado al entrar a la pestaña existente Minería → Plan Omega. Únicamente file/localhost; el build canónico no embebe estos módulos. Interfaz diagnóstica local de extracción/residuo con inputs de fitting, skills, support/core, mindlink, implante, drone y cargas. No constituye cierre visual del producto ni resultados financieros finales; las vistas de economía/hitos y persistencia aún pendientes. No activar LIVE.

Prueba E2E real `tests/browser_omega_local_eos.py` PASS: 94 escenarios recorridos por selectores DOM (76 elegibles con yield/residuo comparados contra JSON EOS a tolerancia absoluta 1e-8 m³/h; 18 no elegibles con ausencia de resultado). Los otros nueve casos del lote son variantes de soporte sin minería propia; no forman parte de esta interfaz de extracción individual. Dos casos negativos adicionales: core sin soporte y Yeti incompatible. 55/55 pruebas Node. No se reejecutó Pyfa; se usó evidencia aprobada. E2E con Chrome local headless y red externa bloqueada, desktop 1440; falta matriz visual responsive/ESEN/temas y regresiones completas de producto. El build especial no sobrescribió index.html.

Reproducción: instalar playwright en Python e instalar Chromium, o fijar `OMEGA_CHROME` al ejecutable Chromium compatible. Desde raíz ejecutar `python build.py 1.0.235 --omega-local`, `python tests/browser_omega_local_eos.py`, `node --test tests/oqs-governance.test.cjs tests/omega-*.test.cjs`. Para regenerar catálogo: establecer PYFA_STATICDATA al staticdata del tag verificado y TMPDIR a carpeta de pruebas, luego `python -X utf8 tools/mining/omega_catalog.py --fits .qa-previews/omega-pyfa-2701` (stdout, comparar con catálogo versionado). OQ-008 permanece abierto para revisión independiente y conexión completa de las vistas restantes.

## Incremento de auditoría OQ-006–009

Dictamen asesor transmitido por propietario: infraestructura anterior aprobada con condiciones, reprodujo 66 PASS, 27 NOT_APPLICABLE y SHA256. Esta entrega preserva originales. Resultados del nuevo lote con base portable y reconstruida: **103 OBSERVED**, 17/17 calibraciones previas, 76 PASS de extracción, 27 NOT_APPLICABLE únicamente a extracción (24 perfiles inhabilitados y 3 soportes sin producción), 544 métricas de comparación, 103/103 comprobaciones de elegibilidad PASS. Los 24 perfiles no elegibles se prueban explícitamente mediante el dominio de requisitos; no se cuentan como PASS de extracción. Los soportes se evalúan separadamente con checks EOS. No equivalen a certificación independiente.

- OQ-006: nueve escenarios GH-801/803/805 en tres Hulk de gas. EOS y ruta de dominio concuerdan con multiplicadores de ciclo .99/.97/.95. No disminuir yield por eficiencia. Evidencia JSON con implante, ciclo, yield, drain.
- OQ-007: se reconstruyó desde EOS el conjunto de 20 requisitos recursivos incluyendo drones, y se ejecutó All 0 + niveles mínimos. Recursos observados CPU 320/325.5 tf, PG 71/126.5 MW, elegible. Lista completa en `all_requirements` y `skill_overrides` del último escenario del JSON. No se recibió la lista manual original de niveles; coincidencia de cantidad no prueba igualdad de perfiles. Queda pendiente cotejo documental por asesor, sin pedir otra prueba al propietario.
- OQ-008: los factores y ciclos salieron del comparador y están ahora en `src/js/domain/omega-fit-cycles.js`. El comparador llama ese dominio, OmegaDogma, OmegaExtraction y la ruta de flota; predicción no consume valores observados. Dos pruebas nuevas de implantes y flota. El motor nuevo sigue fuera de la UI/build LIVE; integración completa del producto pendiente. No afirmar certificación E2E.
- OQ-009: G05 PASS previo registrado en Quality Ledger y matriz OQS; distinguir evidencia visual y confirmación verbal de drones. G09 intacto. No reabrir.
- Reproducibilidad: [instrucciones](PYFA_REPRODUCE.md), dependencias Node incluidas. 54/54 pruebas locales (52 previas + 2 nuevas). Fuente y portable verificados; base EOS reconstruida sin GUI, build confirmado, hash físico diferente, JSON idéntico a base portable. Reference SHA256 0CB8FD989097B631A6CA518FFEE93DCF8203EC2FF456CADF2B5F83E6183C6D93; comparison SHA256 306FDD3E8F9AAACE80E37D2A8AF0234A11CECC36AA21825372B3B8393057829D. Tolerancia 1e-8 absoluta en unidades de comparación. La advertencia SQLAlchemy previa sigue presente.

G06/G07: resultados del alcance ensayado preparados para certificar; G08 requiere revisión directa del asesor. No activar presets ni publicar. Pendientes: verificar lista manual exacta, ampliación validada del catálogo y conexión real con interfaz, todos los perfiles/efectos no cubiertos y revisión independiente. Los archivos del paquete incremental incluyen dependencias de prueba, originales de entrada, salidas nuevas y controles documentales. Se conserva historia de la ampliación anterior debajo.

## Ampliación consolidada para revisión G08

Ejecuciones `reference-expanded-03` y `reference-expanded-04`, exit 0, **93/93 OBSERVED** y 17/17 calibraciones G09, JSON idéntico SHA256 EADFF4E00ADC0AAD9632BDF40D9CB12D5A81E499BFCAE0C2BC927D5B83EE182F. Incluyen la matriz anterior, perfiles mixtos (Mining Barge IV/Exhumers IV con otras skills V; los seis no son elegibles), drones de hielo desplegados con y sin Yeti IH-1005, ambos mindlinks en los tres soportes core off/on, y sustitución de Field Enhancement por Equipment Preservation como escenario separado. Se cargan también los bursts de escudo correspondientes. Los 54 escenarios con soporte satisfacen comprobaciones EOS de capacidad, compatibilidad, estado y validez de cargas. No se modificaron XML originales.

**Comparación G07:** `tools/mining/omega_compare_reference.cjs` invoca los módulos OmegaDogma/OmegaExtraction existentes con constantes SDE build 3724492 y reglas explícitas de casco, módulos, chipset, stacking, implant, drone y burst. Los resultados EOS son únicamente el esperado externo; no se usan para deducir factores. 66 escenarios PASS, 408 comparaciones numéricas PASS (tolerancia absoluta 1e-8 en unidades registradas); 27 NOT_APPLICABLE para este contrato de extracción (24 perfiles no elegibles, 3 soportes sin extracción minera). La comparación no acredita el motor completo de fitting, la UI ni todas las combinaciones de habilidades. JSON comparación SHA256 E0DD7FD895AE163354D6B158F5813E89DB85C11E157E2E6B41D63207F4EF3F3C, idéntico en ambas ejecuciones. Se conserva diferencia explícita entre drain normal, yield con críticos y residuo. Las 52 pruebas Node (48 Omega + 4 OQS) pasaron.

G06 y G07: evidencia técnica del alcance ensayado lista para revisión; G08 y certificación independiente pendientes. Pendientes fuera de matriz: mínimos mixtos elegibles por escenario, todas las combinaciones de implantes y cargas, duración/downtime/capacitor sostenido, catálogo arbitrario y conexión al producto. Advertencia SQLAlchemy upstream de relación Character.fits persiste, sin discrepancias observadas ni bloqueo de lote. No declarar PASS institucional de gates por esta ejecución del programador.

Comando adicional: `node tools/mining/omega_compare_reference.cjs .qa-previews/omega-pyfa-2701/reference-expanded-03/reference.json .qa-previews/omega-pyfa-2701/reference-expanded-03/comparison.json`. Los resultados originales final-01/final-02 permanecen intactos.

2026-11-25. Ejecutor: agente principal. Revisión independiente del asesor pendiente. Alcance: infraestructura local, comenzar G06; no modificar producto, fittings ni gates certificados. G09 permanece PASS por dictamen anterior.

## Método y reproducibilidad

Se ejecutó el código EOS oficial Pyfa v2.70.1 sin iniciar GUI y sin importar módulos Market Moves+. La base de juego portable declara build 3724492. Fuente GPL-3.0-or-later y EOS con avisos LGPL conservados en la distribución; no redistribuir dependencias/datos como parte del producto. Código fuente oficial extraído localmente de https://github.com/pyfa-org/Pyfa/tree/v2.70.1, ZIP SHA256 0D604E90C75869DBD70A8A0774853280EC80EA4A6A18596A4CF61B7A3E434D8C. Base eve.db SHA256 CB29F0C57704E886ECF07485740CF4D36398B20CDDF92AADC6549B53DDE0AD23. Python 3.12.14, dependencias instaladas en carpeta aislada conforme a versiones upstream (SQLAlchemy 2.0.51, logbook 1.9.2, wxPython 4.3.1, PyYAML 6.0.3, cryptography 50.0.0, python-dateutil 2.9.0.post0). wx se importa por configuración upstream; no se inicia ventana. Saveddata en SQLite memoria y no se usa carpeta de datos personales.

Entrada: XML de nueve variantes aprobadas R2 en `.qa-previews/omega-pyfa-2701`. Los drones se conservaron en bodega y no se desplegaron. EE-601 se aplicó al Hulk Ice Tech II R2. El perfil All 5 replica capacidad observada. Escenarios boost: cada casco soporte, core off/on, tres cargas distintas Optimization, Efficiency, Field Enhancement. No se incluye mindlink adicional. Cargas de cargo no se importan como módulos; no se declara validada toda combinación de cargas/implantes. Seguridad Nullsec explícita. Se recurre a los cálculos y relaciones command-fit de EOS, no a suposiciones de Market Moves+.

Comando desde raíz del repositorio (PowerShell):

```powershell
$p='<ruta a python.exe>'
$r='.qa-previews/omega-pyfa-2701'
& $p tools/mining/omega_pyfa_reference.py --pyfa "$r/source/Pyfa-2.70.1" --db "$r/app/eve.db" --deps "$r/headless-deps" --fits $r --output "$r/reference-final-03"
```

## Resultados reales

Dos ejecuciones independientes del proceso (reference-final-01, reference-final-02), exit 0, JSON idéntico SHA256 39F146F83A2646785AA4B106E2CB4FD3C61E7EFA1A11ED99F53171E06CB24504. 63/63 escenarios OBSERVED (9 base All 5, 36 con boost y core, 9 All 0, 9 All 4). OBSERVED significa ejecución, no PASS de certificación. All 0 y All 4: 18/18 no elegibles según requisitos recursivos, sus cifras son diagnósticas, no rendimientos utilizables. 17/17 comparaciones de calibración G09 PASS dentro de tolerancias registradas. Los nueve recursos All 5 están dentro de capacidad en el estado configurado, concordantes con las mediciones previas.

| Variante | CPU tf | PG MW | Calibración | Drones m³ |
|---|---:|---:|---:|---:|
| Gas Basic | 290/387.5 | 62/137.5 | 100/400 | 50/50 |
| Gas Tech II | 320/387.5 | 68/137.5 | 150/400 | 50/50 |
| Gas Facción | 224/387.5 | 65/137.5 | 150/400 | 50/50 |
| Ice Basic | 363.02/415.01 | 45.5/137.5 | 400/400 | 50/50 |
| Ice Tech II R2 | 418.72/419.16 | 45.5/137.5 | 400/400 | 50/50 |
| Ice Facción | 331.1/415.01 | 47/137.5 | 400/400 | 50/50 |
| Porpoise R2 | 449/468.56 | 476/525 | 350/400 | 125/125 |
| Orca | 607/687.5 | 885/1500 | 250/400 | 175/200 |
| Rorqual R2 | 1261.5/1500 | 515056/589890 | 400/400 | 5625/8800 |

Hulk Gas Tech II, por cosechador, sin boost: 40.46 s, yield 2.471576866040534 m³/s, drain 3.311913000494316 m³/s, residuo 34%, crítico 0. Requisitos recursivos Pyfa Mining IV, Gas Cloud Harvesting V. No aplicar eficiencia nuevamente.

| Apoyo | Core | Ciclo ms | Yield m³/s | Drain m³/s |
|---|---|---:|---:|---:|
| Porpoise R2 | off | 27942.6875 | 3.578754 | 4.419090 |
| Porpoise R2 | on | 27003.889063 | 3.703170 | 4.543506 |
| Orca | off | 27373.71875 | 3.653139 | 4.493475 |
| Orca | on | 25410.776563 | 3.935338 | 4.775674 |
| Rorqual R2 | off | 26235.78125 | 3.811588 | 4.651925 |
| Rorqual R2 | on | 20546.09375 | 4.867105 | 5.707441 |

Resultados completos en `.qa-previews/omega-pyfa-2701/reference-final-01/reference.json`, `reference.csv` y `modules.csv`. Incluyen requisitos, módulos, estados, restricciones, carga de soporte, atributos críticos/residuo y rendimientos por módulo/drone. No confundir drain con residuo para casos de crítico, ya que EOS calcula drain desde yield normal antes del crítico.

## Gates y límites

G06: se obtuvieron resultados EOS de 36 combinaciones de apoyo; pendiente revisión independiente y matriz de cargas alternativas, mindlinks, drones desplegados, mínimos mixtos y validez integral de activación/capacidad en cada estado de soporte. G05: requisitos recursivos disponibles en JSON; continúa pendiente certificación de fitting completo. G07: referencia independiente calibrada disponible; falta contraste del motor Market Moves+ integrado. G08: NOT_RUN, asesor debe revisar código, entorno, fixtures y resultados. G01–G04 no cambian.

Impedimentos iniciales resueltos: dependencia de UI wx no impedía importar EOS; owner de módulos y relaciones command-fit necesitaban asignación y commit en base memoria. Persiste un SAWarning upstream durante commit de relación Character.fits; dos ejecuciones deterministas y resultados concordantes, pero debe revisarse antes de certificar. No hay necesidad de intervención manual para ejecutar estos lotes. Pruebas de ESI/SSO y producto no forman parte de este incremento. No activación, commit Git ni publicación.

## G08 — respuesta al dictamen condicionado (2026-11-25)

El asesor reprodujo 55/55 Node, 76/76 extracción, 544 métricas y 103/103 elegibilidad. OQ-008 sigue abierto. No se ha repetido el lote EOS ni se ha alterado su evidencia.

| Condición | Resultado local | Certificación |
|---|---|---|
| Habilidades independientes | El catálogo SDE incluye requisitos recursivos del casco, equipo y mindlink de apoyo. El dominio exige booster_profile explícito, no lo toma del minero; el adaptador de la evidencia anterior declara All V porque build_fit usó level=5 y Character.getAll5(). UI separa ambos perfiles. | Pendiente revisión |
| Serialización | omega_canonical.cjs ordena claves, conserva arrays, usa hasta 10 decimales únicamente para el hash y normaliza -0. No modifica el JSON bruto ni la comparación con tolerancia absoluta 1e-8. No implica identidad garantizada cerca de límites de redondeo. | Pendiente revisión |
| Builds | Diagnóstico --omega-local escribe .qa-previews/omega-local.html; canónico en copia aislada no incluye las declaraciones OmegaLocalView/OmegaFitCycles. El HTML raíz no se sobrescribió. Herramienta previa accesible con botón en diagnóstico. | PASS local |
| Integración | Cálculo de Hulk gas/ice reutilizado por UI y comparador desde OmegaFitCycles.fleet; no es todavía el motor completo de Plan Omega ni reemplaza planCalc. | OQ-008 abierto |
| Negativos | Perfil ausente, insuficiente, Mining Director 0/6, carga incompleta, duplicada o incompatible, core sin soporte e implante incompatible bloquean resultado. Chromium comprueba ausencia de valores y recuperación. | PASS local |

### Evidencia ejecutada

57/57 Node focales, 273/273 Node globales; 76 PASS y 27 NOT_APPLICABLE, 544 métricas, 103 PASS elegibilidad. Chromium local: 94 escenarios de gas/hielo (76 elegibles, 18 no elegibles) y negativos, 1/1 suite PASS. No se reejecutó Pyfa. 9 filas de apoyo independiente fuera del contrato UI de extracción, no se las cuenta como PASS E2E. Dos scripts heredados FAIL: mining-smoke.cjs línea 129 espera mn-toolbar (ausente antes de este incremento, ya registrado en plan); mining-price-flow.cjs usa un VM sin toolsOpen. No se han relajado aserciones ni cambiado funcionalidad de mercado para forzar PASS. No hay gate global de entrega satisfecho.

- Hash de la proyección canónica del comparador: `1ffb869dcfb1b6a1a388708e4a495e93ffe9ba1b98379652f23038302e67cf2d`.
- HTML raíz SHA256 antes/después: `C2A662408F78B96BE6EA473F9AAD439217B67A235AB782DCFB3D86828438DDC5`.
- Build canónico aislado: `5E4537ECA7836A5E4081A1ADF129F356A3BD3B7D1CB8E3DF79684C00CA3AA23E` (no equivale a LIVE).

### Ruta de integración (sin activar presets)

1. B2: resolver catálogo/efectos restantes, elegibilidad de activación, drones por perfil y escenarios de uptime/core por fases en el mismo evaluador; conservar Ore convencional como no disponible. No convertir falta de datos en cero.
2. B3–B4: conectar OmegaTraining, OmegaSimulation, OmegaEconomy y OmegaScaling mediante un contrato único de escenario (minero, booster, perfiles, material, fitting, precios con procedencia, fechas y cobertura). No duplicar ciclos ni sustituir precios ESI por fixtures.
3. B5–B6: usar OmegaRecords y los adaptadores ESI existentes, persistencia versionada y validación de entradas; conservar datos/IDs y scopes. Las funciones actuales planCalc/steadyCalc siguen siendo el camino aprobado hasta la migración contractual; no inyectar los resultados de Hulk en perfiles de barcazas.
4. B7–B11: montar cuatro tabs con OmegaNavigation, resultados/acción/comparación sobre el mismo contrato y mantener acceso a la herramienta aprobada durante la transición. UX ES/EN, Light/Dark, estado cerrado/abierto y 390/630/980/1440, sin publicar.
5. B12: regresión heredada y prueba E2E de ruta completa desde selección hasta saldos, contrastando extracción con EOS; precios y economía con fuentes independientes. Resolver las dos regresiones pendientes y obtener certificación independiente del asesor antes de cerrar OQ-008/G08. No repetir matriz EOS aprobada; ampliar únicamente cuando un efecto nuevo requiera evidencia.

Estado actual: condiciones implementadas y contraste local focal reproducido, pero integración final de economía, entrenamiento, persistencia y UX todavía pendiente. No se declara certificación institucional del producto. Sin commits ni publicación.

**Incremento posterior B2, misma fecha:** se resolvieron las tres fases con el evaluador único (solo, boost sin core, boost con core); `fleet` admite cobertura, uptime, core uptime y cantidad de mineros con los límites existentes del dominio. Prueba de mezcla sintética PASS; no se atribuye a EOS una verificación de la mezcla. Los drones desplegados quedan limitados explícitamente al perfil All V validado (sin overrides inferiores); los demás perfiles devuelven unsupported-drone-profile hasta derivar sus habilidades. Resultado actualizado 58 Node focales / 274 globales PASS. Hash proyectado del comparador permanece idéntico. Próximo punto: conectar estos ciclos resueltos a entrenamiento/economía bajo el contrato B3–B6, sin activar el nuevo motor como vigente.

## Integración canónica candidata G08 — 2026-11-25 (continuidad activa)

Se mantiene OQ-008 OPEN. Agentes especializados trabajaron en propiedad de archivos separada: regresiones (Node heredados/Python y revisión de UI), persistencia (`omega-persistence.js`), integración (`omega-planner.js`). El Director integró las cuatro pestañas bajo `omega-product-view.js` en el build normal **solo montada en file/localhost**; `--omega-local` sigue siendo diagnóstico distinto. El `index.html` raíz no se sobrescribe y no hay commits ni publicación. Los perfiles independientes y el catálogo SDE se ampliaron con 60 skills/rangos/atributos, cantidades EFT de las nueve variantes ya documentadas (EE-601 incluido para inversión), volúmenes de carga y los efectos de drones derivados del SDE. Los escenarios de perfiles distintos del lote EOS conservan distinción entre evidencia SDE/sintética y certificación independiente. No se ejecutó de nuevo Pyfa.

Integración local: `OmegaPlanner.run` conecta extracción, colas, producción por ventanas, economía, reproceso, Courier, escalado y cronología; `OmegaPersistence` conserva biblioteca y borrador separados del almacenamiento legado; escenario y resultados usan los mismos datos. La candidata admite grupos heterogéneos, perfil manual individual, perfil ESI actual en memoria, comparación de guardados, guardado de proyección, dos rutas comerciales, horarios/cobertura/core, elección manual/automática de vendedor con tasas explícitas, historial regional, Buyback y mercados no Jita mediante estación exacta resuelta por ESI público; sin inventar cotización para mercado no resuelto. No guarda credenciales ni amplía scopes. Las modificaciones del motor de referencia mantienen los resultados 76 PASS / 27 N/A, 544 métricas, 103 elegibilidad y el hash canónico previo (revalidar después de cada último ajuste). Se corrigieron aserciones heredadas obsoletas conservando contratos reales: mining-smoke, mining-price-flow, mining-types, ice-settings, test_modular_sources, test_shared_visual_i18n. Pruebas nuevas: planner, persistence, market y browser_omega_product_eos. Gate reproducible `tools/mining/omega_candidate_gate.py --browser`; suite Chromium heredada en copia aislada `tools/mining/omega_browser_regression.py --full`.

Estado por bloque: B0 baseline y migración todavía deben cerrar inventario; B1 nueve capacidades y datos de referencia preservados, no certificar fit arbitrario ni Ore independiente inexistente; B2 gas/hielo y fases integrados; B3 cola SDE de perfiles hipotéticos y hitos integrada, pendientes SP parcial real de ESI y evolución de barcazas; B4 ruta comercial integrada local, cotización real no E2E, falta cerrar filtros y rutas de mercados/estructuras privados; B5 biblioteca/draft/respaldo/colisiones integrados, verificar importación y guardado de proyección E2E; B6 perfil actual ESI en memoria con degradación manual, no multipersonaje certificado; B7 cuatro tabs montadas en fuente canónica local; B8 métricas y comparación de rutas, pendiente ranking completo y desglose de cada grupo; B9 pasos y gráfico de flujo, pendiente evolución Barge→Exhumer certificada; B10 comparación A/B y sin booster, pendiente preservar snapshot histórico íntegro; B11 escala simple/avanzada y guardado de proyección, pendiente benchmark integrado y modalidad de nuevos personajes realista; B12 QA en progreso, revisión independiente de producto, sin publicar. No enviar paquete de certificación final hasta resolver gates obligatorios.

Punto exacto de reanudación: finalizar suite Chromium heredada (logs .qa-previews/oqs-candidate-gate/browser-full.log), resolver cualquier fallo con evidencia y distinguir regresiones anteriores; después ejecutar gate final sobre últimas fuentes. Capturas deben ser revisadas en ambos temas e idiomas y mismas condiciones. Pendientes restantes enumerados arriba. No repetir los gates G05/G09 ni las observaciones históricas certificadas. El asesor conserva certificación final y OQ-008 abierto.

### Checkpoint de ejecución por límite técnico — 2026-11-25

Matriz canónica: [PLAN_OMEGA_PRODUCT_GATE_MATRIX.md](PLAN_OMEGA_PRODUCT_GATE_MATRIX.md) (en documentos OQS: ruta relativa local `PLAN_OMEGA_PRODUCT_GATE_MATRIX.md`). OQ-008 OPEN. La fuente canónica candidata integra perfiles manuales individuales y SP parciales, perfiles ESI guardados sin credenciales, biblioteca EFT de referencia, grupos heterogéneos, selección de vendedor y empates, cotizaciones públicas Jita/mercados por estación y región, historial 7D/30D, Buyback, recompra, Courier con colateral Jita Sell bruto, recuperación, ranking de venta directa, comparación A/B con recálculo histórico o snapshot de A compatible, proyección simple/avanzada y nueva desde perfil explícito, guardado separado y gráfica. No certifica ni activa fit personalizado no validado ni Ore convencional ausente; se conserva herramienta anterior. Revisión independiente detectó y se corrigió el selector de copia Skills y el nowrap de tabla móvil, sin desactivar pruebas. Último gate sin browser: 293/293 Node, 16/16 Python, 5/5 legacy, EOS 76 PASS/27 N/A, hash inalterado, benchmark 100 cuentas. Chromium previo candidato+diagnóstico PASS; suite global inicial 168/176, 7 focales reparadas PASS y ajuste C5c corroborado independientemente; suite global final pendiente. La revisión automática de autorización rechazó el lanzamiento final de Chromium por límite de cuota, no por seguridad y la acción no fue ejecutada. Se preservó el trabajo y se ejecutó el gate sin navegador, sin intentar eludir la revisión. Siguiente acción exacta: reanudar con los dos comandos de la matriz tras restablecimiento de cuota; no repetir Pyfa. No preparar paquete final hasta satisfacer gates y resolver bloqueos M01/M04/T03/A01. No commit, publicación o modificación LIVE.

### Continuidad ampliada — 2026-11-25

Matriz canónica y evidencias: [OQS/PLAN_OMEGA_PRODUCT_GATE_MATRIX.md](PLAN_OMEGA_PRODUCT_GATE_MATRIX.md), último bloque. T03/E03 E2E local PASS, 54 variantes mineras y tres apoyos derivados de 3724492 con 23/23 T1 + 54/54 Moon + 40/40 restantes gas/ice, matriz original 76 PASS/27 N/A conservada. 88 materiales y 72 recetas comprobados con SDE oficial vigente 3744011, versión independiente visible. OQ-012/013 nuevos defectos de ruta histórica, aislados, sin alterar Ventas por cuenta propia. OQ-008 OPEN, gate actual en curso; no publicar ni dar por aprobada nueva evidencia hasta revisión independiente. Punto exacto en MARKET_MOVES_EXECUTION_PLAN.md. No repetir EOS previamente aprobado.
