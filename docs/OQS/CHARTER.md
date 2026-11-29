# Omega Quality System · Constitución universal

Versión 1.0, aprobada institucionalmente para aplicación local el 2026-11-25. La calidad se construye durante el trabajo. Buscamos una organización capaz de producir excelencia de manera consistente, incluso cuando sus integrantes son imperfectos. El sistema evalúa productos y evidencias, no personas.

## Principios y autoridad

Calidad total: requisitos, diseño, implementación, seguridad, datos, operación y entrega forman un mismo proceso. Kaizen: convertir causas de defectos en prevención comprobable. La autoridad estratégica corresponde al propietario; la dirección arbitra decisiones operativas dentro del alcance. Cada ejecutor responde por el resultado, sus supuestos y las pruebas; cualquier participante puede cuestionar una decisión con evidencia. La revisión independiente debe observar el artefacto o repetir una comprobación pertinente, y no limitarse a leer un informe. Quien ejecuta no puede ser el único certificador. Si no existe revisor independiente disponible, registrar BLOCKED para la certificación, avanzar en trabajos independientes y programar la revisión cuando sea posible.

## Flujo operativo por tarea

Antes de implementar, establecer identificador, alcance autorizado, requisitos obligatorios, riesgo, responsable, aceptación observable, fuentes y método de verificación. Definition of Ready: entradas imprescindibles disponibles, contradicciones materiales resueltas, aceptación y límites explícitos; los pendientes no bloqueantes quedan delimitados. La dirección puede aprobar una investigación o incremento aislado sin declarar listo el producto completo.

Ejecutar con trazabilidad, conservar evidencia y usar controles preventivos al nivel de riesgo apropiado. Para cambios pequeños basta una ficha breve dentro de la documentación existente. Para cambios críticos, añadir revisión independiente, casos adversos y estrategia de recuperación. Definition of Done: todos los requisitos obligatorios verificados, pruebas obligatorias PASS o NOT_APPLICABLE justificado por el alcance y aceptado en revisión, cero P0/P1 abiertos, revisión independiente con evidencia directa, trazabilidad y entrega autorizada. Un incremento puede cerrarse de forma aislada con su alcance y limitaciones; no certifica automáticamente el sistema completo.

### Estados de prueba

| Estado | Significado |
|---|---|
| NOT_RUN | Aún no ejecutada |
| PASS | Resultado observado satisface aceptación y evidencia disponible |
| FAIL | Resultado observado incumple aceptación |
| BLOCKED | No fue posible obtener/verificar el resultado; razón y siguiente acción |
| NOT_APPLICABLE | Fuera del alcance por razón comprobable, registrada y revisada |

No contar NOT_RUN, BLOCKED ni FAIL como PASS. Registrar requisito, prueba, entorno/versión, esperado, observado, fuente de evidencia, estado, fecha y ejecutor/revisor. Diferenciar simulación, fuente estática, medición real y declaración del propietario. Si cambia el artefacto, identificar qué evidencia queda invalidada.

## Andon

Cualquier participante puede activar Andon sobre una operación afectada. Registrar ID, evidencia disponible, versión, impacto, alcance de detención, responsable de investigación y condición objetiva de reanudación. Una sospecha crítica justifica contención inmediata mientras se obtiene evidencia; distinguir sospecha de defecto confirmado.

| Severidad | Criterio | Contención y salida |
|---|---|---|
| P0 | Corrupción, pérdida de datos, seguridad crítica o resultado esencial peligrosamente incorrecto | Detener operación/publicación afectada; investigar causa, corregir, reproducir y verificar independientemente antes de reanudar |
| P1 | Función esencial incorrecta, regresión importante o gate obligatorio incumplido | Bloquear entrega afectada; corrección y nueva prueba independiente |
| P2 | Defecto acotado con impacto reproducible | Aislar, priorizar y corregir o aceptar explícitamente según riesgo; no bloquear trabajos independientes |
| P3 | Mejora menor o defecto cosmético sin impacto sustancial | Registrar y resolver proporcionalmente |

La dirección asigna responsable y resuelve reanudación operativa con evidencia. El propietario decide cambios estratégicos o de alcance; no se transforma una excepción en PASS. No detenciones globales sin dependencia demostrada. Registrar cierre y prueba de regresión en el ledger.

Si la dirección o el asesor están involucrados en el defecto o conflicto de certificación, cualquier participante puede escalar directamente al propietario por conflicto de interés. La persona involucrada se abstiene de arbitrar y certificar ese caso, aunque puede aportar evidencia y ejecutar correcciones. El propietario designa a un responsable y revisor imparciales disponibles y decide el arbitraje o delega su resolución explícitamente. Mantener la contención limitada a la operación afectada; sin revisor idóneo la certificación queda BLOCKED. Registrar conflicto, designación, evidencia, decisión y condición de reanudación; nadie levanta su propio Andon unilateralmente.

## Braintrust

El revisor independiente comprueba directamente el artefacto, casos y resultados, identifica discrepancias concretas con requisito/evidencia y propone corrección. El ejecutor responde con explicación, corrección o contraevidencia. La dirección decide con pruebas y fuentes; el revisor comprueba el resultado corregido y certifica únicamente el alcance verificado. Un desacuerdo estratégico irreducible se eleva al propietario con impacto, alternativas y recomendación. No exigir unanimidad ni repetir revisiones sin nueva evidencia: una ronda inicial y una comprobación de correcciones normalmente bastan; una discrepancia material persistente se arbitra o se marca BLOCKED. Revisión proporcional al riesgo, nunca autocertificación exclusiva.

## Riesgo, memoria y métricas

Clasificar impacto, probabilidad y detectabilidad; usar 5 Whys para causas acotadas, Ishikawa para causas múltiples y FMEA para modos de fallo sistémicos. No inventar incidentes. Vincular causa, corrección, prevención, regresión y decisión en el registro institucional. Evitar duplicar documentación: el registro enlaza evidencia y requisitos canónicos.

Objetivos: 100% requisitos obligatorios verificados; 100% pruebas obligatorias aplicables PASS; cero P0/P1 abiertos, cambios no autorizados o certificaciones sin evidencia.

- Cobertura de requisitos (%) = 100 × requisitos obligatorios aplicables verificados / requisitos obligatorios aplicables. Un requisito está verificado solo si se cumplen sus criterios de aceptación con evidencia vigente y todas sus pruebas obligatorias aplicables están PASS. Cada requisito se cuenta una vez.
- Éxito de pruebas (%) = 100 × pruebas obligatorias aplicables PASS / (PASS + FAIL + BLOCKED + NOT_RUN de pruebas obligatorias aplicables). BLOCKED, NOT_RUN y FAIL permanecen en el denominador y no en el numerador.
- NOT_APPLICABLE se excluye de ambos denominadores únicamente cuando la exclusión por alcance está justificada, registrada y revisada. Reportar su cantidad por separado. Una exclusión sin justificar se contabiliza como NOT_RUN hasta resolverla. Si no hay elementos aplicables, el indicador es N/A, nunca 100%. La evidencia histórica se conserva, pero no se contabiliza como certificación OQS PASS hasta verificarla conforme a los criterios vigentes.

Registrar defectos descubiertos tras entrega, reincidencias (misma causa), regresiones, causas raíz documentadas/defectos que requieren análisis, tiempo desde detección hasta resolución por severidad y casos pendientes. Comparar períodos con mismo alcance, sin metas que penalicen reportar defectos. Revisar lecciones y medidas preventivas al cerrar un incidente. No convertir el sistema en métricas de productividad individual ni ciclos administrativos interminables.
