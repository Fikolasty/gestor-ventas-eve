# OQS · implementación en Market Moves+

Estado: APPROVED_LOCAL — OQS v1.0 aprobado institucionalmente por el propietario el 2026-11-25. Metodología obligatoria vigente localmente. Constitución: [CHARTER](CHARTER.md). Registro: [QUALITY_LEDGER](QUALITY_LEDGER.md). La aprobación no autoriza commits ni publicación, ni certifica el piloto.

## Autoridad y aplicación

La decisión estratégica del propietario/CEO y el alcance aprobado prevalecen sobre una regla metodológica general. Las instrucciones de plataforma, permisos y seguridad siguen siendo obligatorias. AGENTS.md y el protocolo de producto conservan sus gates; DSS contiene decisiones y evidencia visual, SDD arquitectura e historia, y el plan/handoff el estado vigente. Aplicar la decisión aprobada más reciente al resolver contradicciones. OQS complementa esas fuentes y no otorga permisos ni modifica cálculos, fittings, diseño o publicación.

El Director del Proyecto asigna trabajo, resuelve discrepancias técnicas, delimita Andon, integra y comprueba gates. El programador implementa, prueba y entrega evidencia. El asesor revisa arquitectura, necesidades y resultados de manera independiente; QA reproduce casos y certifica alcance. Especialistas EVE/SDE/Pyfa, matemáticas, arquitectura/ESI/persistencia, economía, UX/ES/EN y QA pueden asumir estas funciones si existen agentes disponibles. Una persona/agente puede ejercer varios roles, pero no certificar exclusivamente su propia ejecución. No presumir capacidad, conexión, autorización o revisor disponible. Consultas directas y propiedad de archivos según plan existente. La ausencia de un revisor se registra BLOCKED para certificación, no impide trabajo independiente. CEO arbitra cambios estratégicos o discrepancias irreducibles.

## Gates y aceptación por riesgo

- Bajo: documentación o ajuste acotado, aceptación definida, revisión directa del diff y pruebas pertinentes. Revisor independiente comprueba el resultado; sin duplicar suites ajenas.
- Medio: componente, interacción o flujo; además regresiones, estados límite, ES/EN y Light/Dark cuando corresponda. Capturas 1440 desktop, mismos estados, revisión de píxeles y matriz 390/630/980/1440 según AGENTS.
- Alto/crítico: economía, Dogma, permisos, persistencia, integración o publicación; fuentes versionadas, cálculos independientes, pruebas adversas, compatibilidad, aislamiento y revisión independiente. No activar presets o resultados financieros sin evidencia correspondiente. Andon según constitución sobre operación afectada.

Ficha mínima en plan existente: ID / requisito / riesgo / responsable / aceptación / fuente / prueba / esperado / observado / estado / revisor / referencia. Registrar incidentes en ledger; no repetir informes en DSS, SDD y handoffs: enlazar la fuente canónica. Revisión Braintrust registra discrepancia, respuesta, resolución y comprobación directa. Un PASS local no equivale a CI ni a LIVE. La publicación mantiene Fiko/Fikolasty, main comprobado, build canónico, gates completos del proyecto, cuatro Actions exitosas y comparación HTTPS exacta. La reforma OQS requiere entregar diff para revisión previa a publicar.

## Plan Omega: aplicación a B0–B12

El contrato y el estado se conservan en [paquete](../Plan_Omega_Paquete_Ejecucion.md) y [handoff](../PLAN_OMEGA_HANDOFF_PROGRAMADOR.md). No se reabren comprobaciones ya realizadas sin discrepancia concreta.

| Bloque | Gate específico de aceptación |
|---|---|
| B0 | Base local/remota y alcance trazables; inventario/migración sin pérdida |
| B1 | SDE/Pyfa versionados, variantes aprobadas, capacidad, habilidades, cargas y fixtures; sin activar incompletos |
| B2 | Rendimiento, críticos/residuos, límites, drones y boost/core contrastados por fase con cálculo independiente |
| B3 | SP, prerrequisitos, cola, hitos y cronología según fuentes; tiempos y casos parciales |
| B4 | Conciliación de montos, tarifas, rutas y Courier canónicos, datos faltantes explícitos; regresión Ventas |
| B5 | Persistencia validada, migración, colisiones, aislamiento y respaldo sin secretos |
| B6 | ESI/SSO mínimo autorizado, caché, error y aislamiento; distinguir mocks de conexión real |
| B7 | Escenario completo, navegación/teclado, ES/EN y temas |
| B8 | Resultados desde motor común, rutas comparables, estados faltantes y conciliación |
| B9 | Hitos, cambios de fit, costos y horizontes coherentes |
| B10 | A/B, contexto, invariancia del original y comparación reproducible |
| B11 | Escalabilidad hasta 100, impacto no lineal, benchmark, identidad virtual aislada |
| B12 | Gates de regresión, revisión visual y certificación independiente; publicación según procedimiento vigente |

## Piloto OQS-PILOT-001 · Hulk Gas Tech II

Riesgo alto (matemática/economía). Alcance de esta entrega: preparar trazabilidad; no cambiar el motor ni reejecutar comprobaciones. Ejecutará el siguiente programador; certificará un especialista/asesor distinto verificando fuentes y resultado. Evidencia previa: [auditoría](../PLAN_OMEGA_FITTING_AUDIT.md), [handoff programador](../PLAN_OMEGA_HANDOFF_PROGRAMADOR.md) y [handoff asesor](../Plan_Omega_Handoff_Asesor.md) localizado en el Escritorio y conservado íntegro en docs. El asesor identifica screenshot 190607 y tooltip pendiente; el programador registra el contraste posterior de código Pyfa para la eficiencia. Ambas evidencias se complementan. Las capturas del ZIP del asesor no se inspeccionaron en esta iniciativa.

| ID | Comprobación y aceptación | Evidencia previa / esperado | Evidencia histórica | Certificación OQS |
|---|---|---|---|---|
| G01 | 2 cosechadores T2 instalados, CPU/PG/calibración/bodega dentro de límite All 5 | Reporte manual propietario Pyfa 2.70.1: 320/387.5 tf, 68/137.5 MW, 150/400, 50/50 m³ | PASS (capacidad reportada, no reejecutada) | NOT_RUN |
| G02 | Datos del módulo 60314 y build coincidente | Handoff especialista: 80 s, 100 m³, 34% residuo, multiplicador 1, build 3724492 | PASS (cotejo estático previo reportado) | NOT_RUN |
| G03 | Cálculo sin boost: 0.85×0.85×0.70, ciclo 40.46 s; rendimiento por módulo ~2.47158 m³/s | Propietario observó 2.47; contraste fuente previo reportado. Tolerancia de visualización ±0.005 m³/s | PASS (conciliación previa reportada, no fixture integral) | NOT_RUN |
| G04 | Eficiencia 100/1.34≈74.63%; producción y residuo separados | Fuente Pyfa en handoff y observación manual 74.63%. Diferencia esperada con redondeo ±0.005 puntos porcentuales | PASS (explicación fuente previa, no prueba del motor) | NOT_RUN |
| G05 | Requisitos mínimos y compatibilidad de todos los módulos/skills, sin sustituciones | Dictamen independiente previo transmitido por propietario; evidencia visual de requisitos y confirmación verbal de drones, diferenciadas en Quality Ledger | PASS (dictamen previo) | PASS |
| G06 | Cargas compatibles, activación y boosts/core aplicables, sin bonus inexistente | Casos por fase, evidencia Pyfa/SDE registrada | NOT_RUN | NOT_RUN |
| G07 | Fixture integral que reproduzca dos módulos ~4.94315 m³/s y residuo ~1.68067 m³/s sin críticos de gas | Tolerancia numérica previa a test, valores sin redondeo intermedio, contrastar fuente y ejecución | NOT_RUN | NOT_RUN |
| G08 | Revisión independiente directa del resultado integrado, incluidos límites de skills y regresión | Revisor distinto del ejecutor, registrar comandos/observaciones y discrepancias | NOT_RUN | NOT_RUN |
| G09 | Confirmación visual del significado de 74.63% y atributos mediante tooltip y Module Stats | [Dictamen independiente y evidencia](QUALITY_LEDGER.md), Pyfa v2.70.1 y CSV 60314 | NOT_RUN (al inicio del piloto) | PASS |

Los PASS históricos de G01–G04 identifican evidencia de alcance limitado; no se contabilizan como pruebas nuevas ni como certificación OQS. Fecha histórica 2026-11-24: G01 y lectura de G03/G04 por propietario (Pyfa All 5, captura 190607 referenciada por asesor); contraste G02/G03/G04 por especialista Dogma contra SDE 3724492 y código Pyfa 2.70.1, informe conservado en handoff del programador. Certificación independiente de G01–G04 NOT_RUN. G09 obtuvo PASS independiente el 2026-11-25 según dictamen del asesor transmitido por el propietario. G05 PASS previo registrado por dictamen posterior del asesor comunicado por el propietario. Los demás gates conservan estados; próxima revisión G06/G07 y G08. No repetir capacidad ni validaciones certificadas. No extrapolar cifras a otros fits. El resultado integral sigue sin certificar.

## Auditoría inicial y transición

2026-11-25: main local y origin/main local 61ced5567a512b3b67aea7d01ae9cd6848b6f4a2; remoto consultado 47204b5697573fc9492cb50a03e25c71541dc9ec (v235). Checkout sucio previo, inventario histórico en handoff; no hacer reset, push ni trasplante completo. DSS raíz y PLAN_OMEGA_HANDOFF.md no existen; canónicos en docs. Los registros históricos de v189 y fechas anteriores no representan LIVE. La auditoría R2 y handoff posterior prevalecen frente a observaciones incompletas de importación, conteo de rig antiguo y 74.63% sin explicar. No cambiar fixtures en esta iniciativa.

Workflows existentes: build-site, candidate-plan, mining-check, rebuild-market-moves y versiones. Rebuild ejecuta Node y Python antes de Chromium/Pages; sus versiones locales históricas no acreditan la rama remota. No se modifica CI en esta candidata. Un control OQS de solo lectura en tests comprueba enlaces y reglas documentales mínimas dentro de la suite Node; no equivale a certificación humana. Revisar su incorporación en la base remota limpia antes de publicar.

## Revisión de la candidata

2026-11-25: ejecutor principal creó documentos y referencias. Revisor independiente disponible (agente math, sin edición OQS) leyó documentos, diff y referencias, ejecutó 3/3 pruebas OQS PASS. Observó trazabilidad incompleta del PASS histórico y registro Andon sin columnas explícitas. Respuesta del ejecutor: distinguir certificación NOT_RUN de evidencia previa, identificar fecha/ejecutor y añadir columnas. Revisión de estas correcciones pendiente; revisión externa del asesor e incorporación institucional pendientes. No confundir revisión interna con aprobación del CEO.

Alcance del diff OQS: tres documentos nuevos de esta carpeta, copia íntegra del handoff del asesor, test nuevo y bloques iniciales identificados como OQS en AGENTS, protocolo de producto, DSS, SDD, plan y handoff programador. El diff acumulado de Git contiene cambios ajenos previos; no atribuirlos a OQS. No se modificaron módulos de aplicación, fittings ni workflows.

Resolución posterior del asesor: APROBADO CON CONDICIONES. Se aplicaron exclusivamente las cinco condiciones documentales: estado institucional inequívoco, separación de evidencia/certificación, fórmulas de indicadores, escalamiento Andon por conflicto de interés y dos fechas de incidente. Cuatro controles documentales PASS.

### Aprobación institucional local — 2026-11-25

El propietario aprobó formalmente OQS v1.0 mediante la autorización institucional expresa en el chat. Estado APPROVED_LOCAL, metodología obligatoria desde esta incorporación. Quedan como historia las referencias anteriores a candidata y aceptación pendiente. Se preservan constitución, implementación, decisiones, permisos y gates. El asesor conserva revisión independiente de OQS-PILOT-001; G09 ya PASS según actualización posterior. No repetir capacidad previa. La certificación integral matemática y de producto sigue pendiente. No se autorizan commits ni publicación de OQS.
