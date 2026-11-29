# Plan Omega · cotejo del Anexo A

**G09 PASS independiente (2026-11-25):** asesor verificó seis capturas de Pyfa v2.70.1 y CSV 60314; evidencia y valores en [Quality Ledger](OQS/QUALITY_LEDGER.md). Esta resolución sustituye la incertidumbre anterior sobre el indicador 74.63%, sin certificar los otros gates. No repetir el tooltip ni las mediciones de capacidad previas.

## Revisión 2 · comprobaciones de capacidad manuales del propietario

Pyfa v2.70.1, All 5. Esta evidencia complementa las mediciones anteriores. Los XML R2 están separados de los originales en `.qa-previews/omega-pyfa-2701/`.

| Fit | CPU tf | PG MW | Calibración | Bodega drones m³ | Observación |
|---|---:|---:|---:|---:|---|
| Hulk Gas Basic | 290/387.5 | 62/137.5 | 100/400 | 50/50 | Dos Gas Cloud Harvester I, 0.989 m³/s cada uno |
| Hulk Gas Tech II | 320/387.5 | 68/137.5 | 150/400 | 50/50 | Dos Gas Cloud Harvester II, 2.47 m³/s cada uno; indicador 74.63% por identificar |
| Hulk Ice Tech II R2 | 418.7/419.2 | 45.5/137.5 | 400/400 | 50/50 | 22.3 m³/s por cosechador; Ice Harvesting Drone II sin desplegar, 4.94 m³/s mostrado |
| Porpoise Max Boost R2 | 449/468.6 | 476/525 | 350/400 | 125/125 | Tres Mining Foreman Burst II y Medium Industrial Core II conservados |
| Rorqual Max Boost R2 | ≈1262/1500 | ≈515100/589900 | 400/400 | 5600/8800 | Todos los módulos de boosting conservados |

- Hulk Ice Tech II R2: escudo Medium F-S9 Regolith Compact Shield Extender y requisito obligatorio del personaje Zainou 'Gypsy' CPU Management EE-601 (+1% CPU). Debe sumarse a inversión inicial. XML EVE conserva el implante como nota; el perfil de Pyfa y la futura configuración de Plan Omega deben aplicarlo explícitamente.
- Porpoise R2: Medium Command Processor I, Medium Transverse Bulkhead I y Medium Processor Overclocking Unit I. El recuento correcto coincide con SDE (atributo 1137, tres slots).
- Rorqual R2: retirar solo los cinco 'Excavator' Ice Harvesting Drone. El resto se conserva.

No repetir comprobaciones de capacidad sin discrepancia concreta. Pendientes habilidades mínimas, cargas y activación concurrente, cálculo de críticos/residuos y bonificaciones por fases. Aún no hay certificación matemática integral ni activación de presets.

## Evidencia de ejecución en Pyfa v2.70.1

Ventana All 5, recursos mostrados al abrir los ocho fits restantes. No se probaron perfiles alternativos, carga activa ni fases del core. Los totales en k se transcriben redondeados tal como aparecen.

| Fit | CPU tf | Powergrid MW | Observación |
|---|---:|---:|---|
| Hulk Gas Básico | 170/387.5 | 42/137.5 | Pyfa dejó las dos ranuras high vacías |
| Hulk Gas Tech II | 188/387.5 | 48/137.5 | Pyfa dejó las dos ranuras high vacías |
| Hulk Gas Facción | 224/387.5 | 65/137.5 | Ambos ORE Gas Cloud Harvester visibles |
| Hulk Ice Básico | 363/415 | 45.5/137.5 | Dos Ice Harvester I visibles |
| Hulk Ice Tech II | 427.7/415 | 48.5/137.5 | Exceso 12.7 tf |
| Hulk Ice Facción | 331.1/415 | 47/137.5 | Dos ORE Ice Harvester visibles |
| Orca | 607/687.5 | 885/1,500 | Calibración 250/400, drones 175/200 m³, tres bursts mineros visibles |
| Rorqual | ≈1,262/1,500 | ≈515,100/589,900 | Bodega ≈11,100/8,800 m³, confirma exceso; tres bursts mineros visibles |

Gas Básico y T2 requieren comprobar la causa de la omisión antes de interpretar CPU/PG como totales del fit completo. Los valores bajo límite son comprobaciones iniciales y no certificación integral.

Porpoise, variante aprobada, importado en la instancia aislada Omega-Validation con perfil All 5. Se observaron los tres Mining Foreman Burst II y el core. Recursos mostrados por Pyfa: CPU 449/437.5 tf (exceso 11.5 tf), powergrid 476/525 MW, calibración 200/400 y bodega de drones 125/125 m³. La configuración importada no es utilizable en este estado por CPU. La presencia de los tres módulos no certifica su activación simultánea. Además, el snapshot de potencia no acredita viabilidad en todas las fases del core. No modificar el fit sin decisión del propietario.

## Rectificación de ranuras y validación estática

El atributo Dogma 1137 indica cantidad de rigs. El 1547 indica tamaño. Este hallazgo corrige el conteo anterior: Porpoise admite tres y la variante aprobada usa dos, con calibración 200/400. Rorqual admite tres y usa tres, 400/400. Hulk Gas Básico/T2/Facción usa 100/150/150 de 400. Hulk Ice usa 400/400 en los tres. Orca usa 250/400.

Rorqual declara 11,125 m³ en drones frente a 8,800 m³ de bodega. Las dos escuadrillas de Excavator suman por sí solas 11,000 m³. El cotejo de efectos del casco no encontró modificador directo al atributo de bodega. Mantener el fitting intacto e indisponible hasta resolver la discrepancia. Los demás fits pueden avanzar. El ZIP portable oficial v2.70.1 se descargó y verificó con SHA-256. Falta ejecutar la aplicación y validar los fits completos.

Fuente de los fittings: transcripción del Anexo A aprobada por el propietario. Fuente de atributos base: SDE Tranquility 20261120T165826Z, build 3724492, tablas types y typeDogma. Sin cambios a configuraciones ni publicación.

| Configuración | High / mid / low / rigs declarados | Ranuras del casco | CPU base / PG base | Resultado parcial |
|---|---|---|---|---|
| Hulk Gas Básico | 2 / 4 / 3 / 2 | 2 / 4 / 3 / 2 | 310 / 110 | Conteo compatible |
| Hulk Gas Tech II | 2 / 4 / 3 / 2 | 2 / 4 / 3 / 2 | 310 / 110 | Conteo compatible |
| Hulk Gas Facción | 2 / 4 / 3 / 2 | 2 / 4 / 3 / 2 | 310 / 110 | Federación: nombre del Damage Control sin coincidencia |
| Hulk Ice Básico | 2 / 4 / 3 / 2 | 2 / 4 / 3 / 2 | 310 / 110 | Conteo compatible |
| Hulk Ice Tech II | 2 / 4 / 3 / 2 | 2 / 4 / 3 / 2 | 310 / 110 | Conteo compatible |
| Hulk Ice Facción | 2 / 4 / 3 / 2 | 2 / 4 / 3 / 2 | 310 / 110 | Conteo compatible |
| Porpoise original | 4 / 4 / 2 / 3 | 4 / 4 / 2 / 3 | 350 / 420 | La variante aprobada usa dos rigs |
| Orca | 6 / 5 / 2 / 3 | 6 / 5 / 2 / 3 | 550 / 1200 | Conteo compatible |
| Rorqual original | 8 / 7 / 4 / 3 | 8 / 7 / 4 / 3 | 1200 / 420000 | Exceso de volumen de drones. Carga genérica sin coincidencia |

El SDE contiene los Command Processor I de tamaños Medium, Large y Capital. También se confirmaron Gas Cloud Harvester II, los drones Ice Harvesting Drone II y 'Augmented', los tres implantes 'Alchemist' GH y Mining Equipment Preservation Charge. Shield Command Burst Charge ×0 se conserva como línea de origen. No se eligió sustituto para Federation Navy Damage Control.

## Ore recuperado

## Correcciones autorizadas · variantes de validación

- Porpoise: un Medium Command Processor I y un Medium Transverse Bulkhead I. Retirar únicamente la segunda unidad del Bulkhead. El rig de mando (43896) añade +1 a los límites de módulos de mando aplicables mediante el efecto Dogma 6766. Esto permite el tercer burst por límite de activación, sujeto a comprobar recursos de fitting y requisitos.
- Hulk Gas Facción: Shadow Serpentis Damage Control. El SDE confirma typeID 41200 y consumo base de 18 tf y 1 MW.
- Rorqual: excluir Shield Command Burst Charge ×0. Conservar cantidades de las demás cargas.

El anexo original queda intacto. Las ranuras del Porpoise corregido se ocupan 4/4 high, 4/4 mid, 2/2 low y 2/3 rigs. Los tres cambios siguen pendientes de certificación integral.

## Pyfa oficial

Pyfa v2.70.1 fija client_build 3724492 en staticdata/phobos/metadata.0.json. Coincide con el build del SDE usado para este cotejo. Queda pendiente ejecutar los nueve fits con Pyfa y comparar resultados.

## Ore convencional

Decisión del propietario: no se encontró un preset independiente. Continuar sin crear uno ni reutilizar automáticamente Moon Ore. La certificación en Pyfa sigue pendiente y no bloquea el desarrollo del cálculo puro con ciclos sintéticos.

La búsqueda en src/mining.js y tools/mining no identificó un preset separado de Ore convencional. Los hits de Modulated Strip Miner corresponden a la explicación de Moon Ore. Conservar la distinción hasta completar la búsqueda.

Los dos EFT publicados de Hulk están en src/mining.js como HULK_BEGINNER y HULK_STANDARD. Los presets generados de extracción de mineral se encuentran en tools/mining/calc.py, entradas de moon con T1, T2 y Faction. Tratar los EFT editoriales y los presets de cálculo como fuentes distintas. La existencia del perfil moon no acredita un preset separado para Ore convencional.

## Validación pendiente

Chequeo de nombres parcial. Quedan por verificar los nombres restantes, efectos, calibración, drones, cargas compatibles, restricciones de montaje, requisitos de habilidades y CPU/PG calculados con un perfil reproducible. Pyfa no se encontró en PATH ni en las ubicaciones de instalación consultadas. No se ejecutó la validación independiente en Pyfa. B1 sin certificar.
