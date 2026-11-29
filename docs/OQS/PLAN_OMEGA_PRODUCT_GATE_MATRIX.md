# Plan Omega · matriz G08 de la candidata canónica

**Estado al 2026-11-25: OQ-008 OPEN.** No es paquete de certificación final. No hay commits, publicación ni cambios a LIVE. El build normal se genera en copia aislada y el montaje nuevo solamente se habilita en file/localhost. El build diagnóstico `--omega-local` conserva su función de contraste. La herramienta anterior sigue disponible.

## Evidencia ejecutada

| Control | Resultado | Alcance |
|---|---|---|
| Node global | PASS, 293/293 | Fuentes de la última candidata |
| Python | PASS, 16/16 | Fuentes de la última candidata |
| Legacy | PASS, 5/5 scripts | mining-smoke, mining-price-flow, mining-types, ice-settings, skills-integration |
| Comparación EOS archivada | PASS, 76/76; 27 NOT_APPLICABLE | 544 métricas, 103 elegibilidades; no repetir Pyfa |
| Proyección de hash | PASS | 1ffb869dcfb1b6a1a388708e4a495e93ffe9ba1b98379652f23038302e67cf2d |
| Catálogo / build normal y diagnóstico | PASS | SDE 3724492; no sobrescribir HTML raíz |
| Benchmark 100 cuentas, 12 períodos | PASS | 30 iteraciones sintéticas, mediana 0.254 ms, p95 0.433 ms, sin I/O |
| Chromium candidata y diagnóstico | PASS | Revisión de autorización restablecida; 2/2 candidata (45.863 s), 1/1 diagnóstico (8.450 s), matriz, perfiles, comparación y estados abiertos |
| Chromium global | PASS 177/177 (build anterior a T03) | 558.940 s; reemplaza el FAIL histórico 168/176. Logs browser-full-final.log. Repetir en candidata final. |
| Certificación asesor | NOT_RUN | No declarar cierre G08 ni OQ-008 |

Logs: `.qa-previews/oqs-candidate-gate/`. La evidencia real de referencia sigue siendo `.qa-previews/omega-pyfa-2701/reference-increment-rebuilt/reference.json`, no el fixture de precios. Las cotizaciones empleadas por las pruebas browser son sintéticas y no representan mercado vivo. Capturas de iteraciones previas en `.qa-previews/oqs-candidate-visual-02/`; no usarlas como evidencia de defectos visuales corregidos posteriormente.

## Matriz de aceptación del paquete

PASS indica el control local explícitamente probado; no equivale a certificación independiente. BLOCKED y NOT_RUN no se cuentan como aprobados. No omitir escenarios obligatorios.

| IDs | Estado | Evidencia / siguiente control |
|---|---|---|
| M01, M04 | PASS local alcance disponible; certificación NOT_RUN | 54 variantes y 3 apoyos, comparaciones EOS 76+23+54+40, 88 materiales/72 recetas actuales; Ore convencional y Mercoxit sin preset validado, no inventados. Capacidad conservadora para perfiles mixtos no observados. |
| M02, M03, M05 | PASS local para gas/hielo | Comparador archivado, requisitos explícitos, críticos/residuos, fases y drones derivados de SDE; fases parciales nuevas pruebas sintéticas, independiente pendiente. |
| M06, M07 | PASS local del dominio; NOT_RUN aceptación integral | Grupos, boost sin extracción, negativos y biblioteca EFT original; custom arbitrario guardado como no validado. |
| T01, T02, T04 | PASS local sintético; NOT_RUN aceptación independiente | Cola, dependencias/SP, 1M opt-in, hitos, períodos 28/30 y formato D/H/M. Contrastar referencias independientes de entrenamiento cuando disponibles. |
| T03 | PASS local + E2E independiente del ejecutor | T1 contra EOS, transición y costo cronológicos, prueba de inicio elegible sin coste de mejora, persistencia; certificación asesor NOT_RUN. |
| E01, E02, E06, E07, E08, E09, E10 | PASS local del dominio | MaterialEconomy, freightPack y OmegaPlanner; valores netos, lotes, fee ISK, colateral Sell bruto Jita, datos faltantes. Revisión integral asesor pendiente. |
| E03, E04, E05 | PASS local según pruebas; aceptación integral asesor NOT_RUN | E03 UI 0/IV/V y 4%, refinado manual, ESI simulado, vendedor/tasas manuales/automáticas, precios e histórico por región, buyback/directa; mercados privados no certificados. |
| S01–S06 | PASS local de dominio y rutas probadas de UI | Proyección simple/avanzada, perfil inicial guardado, gráfico de muestras reales calculadas, guardado independiente; 100 cuentas verificadas en Node y E2E de 5→25→100→5. No extender a casos de progresión Barge sin fixture. |
| P01, P02 | PASS local | Biblioteca versionada con colisiones, migración explícita no destructiva, evidencia de snapshot allowlist; Chromium CRUD/importación independiente anterior y último guardado/recarga/comparación. |
| A01 | BLOCKED certificación real | Snapshot de personaje actual por hook SSO, aislamiento y perfiles guardados; no sesiones paralelas ni nuevas scopes; no se solicita login manual al propietario. |
| A02 | PARCIAL; gate final NOT_RUN | SSO sintético/late/logout PASS en build anterior; defectos de caché y permisos detectados por especialista, corrección en curso. |
| A03 | PASS local (fallback manual) | Sin sesión ESI, perfil manual opera; no simular conexión, revisión asesor pendiente. |
| U01–U03 | PASS E2E en rutas probadas; revisión visual independiente pendiente | 390/630/768/980/1440, Dark/Light y ES/EN; resuelto nowrap de th. Capturas completas y estados abiertos/cerrados generados. |
| R01 | PASS build anterior / NOT_RUN final | 177/177 Chromium en build anterior a T03, incluidas regresiones reparadas y ESI sintético; repetir sobre código final. |
| R02 | PASS local | Build aislado, catálogos de idioma, hash e HTML raíz preservados; no prueba de Actions/Pages. |

## Reanudación exacta

La revisión automática de autorización impidió inicialmente ejecutar Chromium por cuota: acción no ejecutada, no diagnóstico de seguridad. No se intentó eludirla. Se ejecutó entonces el subconjunto local sin navegador. Tras restablecerse la revisión se ejecutó el gate Chromium con PASS; la reejecución global está en curso. Comandos reproducibles desde la raíz:

```powershell
$p = '<ruta a python.exe>'
$env:PYTHONPATH = (Resolve-Path .qa-deps).Path
$env:OMEGA_CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
& $p tools/mining/omega_candidate_gate.py --browser
& $p tools/mining/omega_browser_regression.py --full
```

Resolver fallos reales; revisar visualmente los estados finales y registrar PASS/FAIL/BLOCKED de forma independiente. No volver a correr las matrices Pyfa aprobadas. Mantener pendientes de T03/A01/M01/M04 claramente identificados. Solo preparar el paquete de certificación final cuando los gates sean satisfechos o el propietario decida explícitamente el tratamiento de los bloqueos de alcance.

HEAD local: `61ced5567a512b3b67aea7d01ae9cd6848b6f4a2`. SHA256 HTML raíz intacto: `C2A662408F78B96BE6EA473F9AAD439217B67A235AB782DCFB3D86828438DDC5`. Candidata aislada SHA256 `12FE5620E9D2D44D0AB3D5C81D9F3D5A18C9EC1AB231C0F60D487380C3DAF6E3`. Diagnóstico SHA256 `007FB0EA7340DEB424F7E3C1952AC2DC60032BA898A7201BF320B1ECEC72D762`.

## Evidencia T03 y reanudación — 2026-11-25

- B0: inventario del archivo local histórico release235, fuente archivada 221dcc48c5469581c32a1651ad9b598dd93d60ee, SHA256 HTML 738E4512A38AC0FB2F76C8C7DA774562B9A97334932FE559A36B013C994F174B; no afirmar que sea el archivo LIVE certificado. En .qa-previews/oqs-candidate-gate/baseline-inventory.json, 77 selectores literales archivados continúan presentes en fuente actual; control estático, no reemplaza pruebas funcionales. Herramienta y almacenamiento histórico permanecen; biblioteca nueva separada, migración explícita.
- Chromium global previo: 177/177 PASS en 558.940 s, incluido SSO sintético. Cierra fallo histórico 168/176 para ese build, no certifica cambios posteriores.
- T03: 10 configuraciones T1 de rendimiento documentadas (6 barcazas, 4 Skiff/Mackinaw, gas/hielo), slots sin datos vacíos. No son EFT de doctrina ni presets de Ore convencional. EOS Pyfa 2.70.1/SDE 3724492, 23 OBSERVED (20 utilizables, 3 negativas de capacidad), preservados en .qa-previews/omega-legacy-reference/. Comparador ejecutado por agente independiente: 23/23 PASS (160 métricas y 3 negativas). Catálogo regenerado coincide con fuente. CPU Management IV Covetor ice y II Retriever ice son límites conservadores con otros skills mínimos, no solver universal. Comparador original 76 PASS/27 NOT_APPLICABLE y hash 1ffb869dcfb1b6a1a388708e4a495e93ffe9ba1b98379652f23038302e67cf2d intacto.
- T03 dominio: selección starter explícita, cola separada de requisitos inicial/final, SP referido único, hitos de variante, inversión incremental una vez por cuenta, producción/economía y payback cronológicos; 28/28 pruebas focales PASS, sintéticas. Validación producto pendiente.
- E03: yieldOf(ore,profile) acepta perfil explícito sin escribir configuración global y mantiene fórmula de Ventas. Prueba focal 7/7 PASS (igualdad con perfil compartido, V/IV, implante, entradas inválidas). UI y fixture E2E pendientes.
- Siguiente: concluir UI T03/E03, validar configuraciones lunares históricas donde existe fuente; no inventar cristales ni fittings. Repetir gates y QA visual en la candidata final. OQ-008 OPEN, G05/G09 preservados. A01 B6 admite degradación manual documentada, no afirmar multipersonaje ESI real certificado.

## Candidata ampliada a las seis naves y 88 materiales — 2026-11-25

- Candidata anterior T03/E03: 300/300 Node, 16 Python, 5 legacy, 2/2 Chromium candidato, diagnóstico 1/1; SHA256 HTML aislado 3FDA1E73833D8DC504FC6B2BD7C43BC6F1038E528E26AC3B2C826403D8E4E13B. Regresión global 176/177: único fallo literal antiguo «Omega Plan» frente al header uppercase aprobado «OMEGA PLAN»; aserción ahora distingue el montaje candidato y la herramienta anterior. R01 aún NOT_RUN en último artefacto. No se relajó verificación de idioma o navegación (log browser-full-t03-e03.log).
- T03 E2E independiente por especialista PASS (transición Covetor→Hulk, coste único 2×1234, precio ausente no crea saldo, destino ya elegible no cobra mejora, biblioteca y copia); E03 E2E PASS (habilidades 0/IV/V, implante 4%, override manual y recuperación/cargo). 7/7 pruebas entrenamiento con fixture SDE literal, SP parcial y 1M opt-in, S04 réplica vs nuevo perfil explícito, formatos de tiempo y horizontes. Son evidencia local, no asesor.
- M01/M04: 54 variantes mineras (6 cascos × 3 tiers × 3 actividades) y tres apoyos. Se añadieron solo las 48 configuraciones parciales documentadas de rendimiento del dataset antiguo, no doctrines completas. Referencias nuevas EOS 3724492: moon 54/54 PASS (42 usables, 714 métricas, 12 negativas), gas/ice no-Hulk T2/Faction 40/40 PASS (33 usables, 264 métricas, 7 negativas). T1 previo 23/23 PASS. Comparación inicial 76 PASS/27 N/A y SHA original intacto. Moon revisor independiente regeneró catálogo y comparador exacto, no se repite Pyfa certificado. T2 Moon histórico lleva Strip Miner I con mejores upgrades/drone, no inventar Modulated/cristales. CPU mínimo conservador, no solver global de fitting arbitrario. Nuevos escenarios boost y perfiles mixtos derivados del mismo evaluador, no observaciones EOS nuevas. No Ore convencional inventado; no Mercoxit sin configuración validada.
- E01/M04 receta CCP pública: release 20261120T165826Z ya devuelve 404; descarga oficial vigente 20261125T110706Z (3744011) archivada en .qa-previews/omega-sde-recipes (metadata, typeMaterials, compressibleTypes, types, SHA256 en recipe-report.json). 88/88 materiales/identidades/volúmenes/compresión, 72 recetas raw/compressed iguales, lotes iguales; gas sin reproceso. Los 88 pares de volúmenes coinciden con 3724492. Fuente generada omega-material-catalog.js SHA256 70C321FA0C475B6A7EC15E9C85DA34E961137A39CD7DF7DD685021DBABA457EF. Fórmulas compartidas y datos de Dogma/EOS intactos en 3724492; ambas versiones explícitas en resultado/evidencia. No se atribuye nueva certificación al build posterior.
- Andon acotado OQ-012/OQ-013: discrepancias reales en ruta histórica de Ventas: razón 100:1 de volumen confundida con cantidad (CCP 2022 confirma 1:1 de unidades) y recetas de Bitumens/Coesite/Sylvite/Zeolites desactualizadas además de grados ausentes. La candidata Omega emplea recetas y volúmenes actuales, conserva cantidad y lote al comprimir; no se modificó ruta histórica ni fórmulas ajenas. Pendiente resolución autorizada de Ventas, no ocultar en gate de publicación. Referencias: https://developers.eveonline.com/docs/services/static-data/ y https://forums.eveonline.com/t/details-on-forthcoming-improvements-to-compression-mechanics/349870/1 .
- Candidata local actual integra Moon, orden R64→R4, zona (Rorqual Highsec negativo), etiqueta de compresión externa cuando el equipo no ofrece esa capacidad, costos/IDs de implante combinados, persistencia de versiones de catálogo. E2E Moon escrito y pendiente de ejecución junto con 4 pruebas candidato anteriores. Gate actualizado añade las tres comparaciones archivadas y regeneración exacta de recetas oficiales. Último gate en curso; no sobrescribir HTML raíz ni publicar. A01 ESI multipersonaje real sigue degradación manual autorizada por B6; no nueva scope ni login propietario. OQ-008 OPEN hasta Braintrust final.

- M05 Moon boost: 7/7 comparación EOS adicional, 119 métricas (Porpoise/Orca/Rorqual core on/off, una combinación mixta minero IV con booster All V explícito). No repetir solo Moon ni matriz original. SHA referencia A84D3680E0A5DC2A9382EA5CF12B5BAE5EBAEC8CC29C45B695BA61770914F575, comparador 5796AE471615BBF878DFAC6CB53E9A1F0A13F959C2663010E3EEC34497DB7277. Script omega_moon_boost_reference.py y omega_compare_moon_boost.cjs; ver logs para tolerancia 1e-8.
- Integrada candidata 01 (Moon): 312/312 Node, 16/16 Python, 5/5 legacy, EOS original y tres matrices nuevas PASS, recetas 88/88 y regeneración exacta, 5/5 Chromium candidato (74.675s), diagnóstico 1/1 (10.581s), HTML SHA256 96A08DF8FD662262B4B8FDF6EEB29841F340D1E0EE135B538339A4D1D711C3AE. Full browser en curso para este artefacto. Revisión visual detectó OQ-014, título todo naranja y disclosures Light negros con texto oscuro; corregidos en iteración 02 SHA256 35C1074D6F5D1332922002D3469E3556E69C0A45CB8CC44D04112813744B6F44, 5/5 Chromium candidato (78.324s), contraste/colores asertados y capturas .qa-previews/oqs-candidate-visual-moon-04 revisadas (Light cerrado/abierto, Dark). Más limpieza de cero negativo, unidad ISK y mensajes de error legibles se incluirá en iteración 03; no confundir evidencia final.
