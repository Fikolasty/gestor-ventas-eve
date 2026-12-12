# Reglas permanentes de Market Moves+

## 1. TEXTOS
- Títulos y botones en Title Case, 2–3 palabras ("Registrar Compra", "Producir Todo").
- Sin textos explicativos en pantalla (nada de párrafos de ayuda).
- ISK: número primero y "ISK" pequeño y gris DESPUÉS ("11.08 B ISK"). Si no cabe en la línea, el "ISK" baja a la siguiente línea; nunca se sale de la tarjeta.
- es/en siempre; ui.json solo valores o claves nuevas, nunca reformatear el archivo.

## 2. TEMA
- Oscuro: fondo #0F0F0F, tarjetas #181818, paneles #212121, bordes rgba(255,255,255,.10), texto #f1f1f1 y #aaaaaa, foto de fondo al 5 % (--bg-photo-opacity:.05).
- Producción en azul (#4a90d9 acento, #6aa7e8 texto). Rojo solo para pérdidas reales, errores o acciones destructivas. El subrayado naranja (#e8933c) del menú global no se toca.

## 3. LAYOUT Y ALINEACIÓN (error repetido, no debe volver)
- PROHIBIDO barras, líneas de tiempo o diagramas con tamaños fijos en px. Usa porcentajes y flex/grid con minmax(0,…).
- Probar SIEMPRE a 390, 630, 980, 1024, 1440 px, tema oscuro y claro, es y en: sin textos cortados, sin ISK fuera de su tarjeta, sin scroll horizontal inesperado.
- Números alineados a la derecha, con la unidad pequeña y gris al lado (m³, u, ISK). Etiquetas de campos a la izquierda.
- Campos en la misma fila comparten alto (36 px) y columnas; los elementos repetidos (filas de personajes, de materiales) alinean sus columnas entre sí, usando un espacio invisible donde otra fila tenga un botón.
- Controles secundarios (Cambiar, Ajustes) van en un panel o menú de Detalle, no flotando sobre diagramas. Las vistas tipo grafo se mantienen limpias.
- Un botón o chip nunca se estira al ancho de su contenedor.
- Los anchos de columnas con texto usan max-content o minmax, nunca px fijos justos.

## 4. MATERIALES
- Cada vez que aparece un material en una lista, tarjeta o tabla lleva su icono (32 px) a la izquierda, de https://images.evetech.net/types/{typeId}/icon?size=32 con un cuadro redondeado neutro de respaldo si falla. En frases corridas no.

## 5. TRABAJO
- Publicar a main solo con "APRUEBA <slug>", salvo prompts que ordenen publicar (tareas visuales pequeñas). No borrar ramas ni worktrees remotos sin orden explícita. No limpiar C:\Users\hfiko\gestor-ventas-eve (contiene .qa-previews y .qa-deps).
- Publicar siguiendo el flujo de la cadena: etiqueta de rollback primero, sin push manual, sin editar a mano el registro de estados, sin repetir la suite local completa (el Rebuild de GitHub corre la suite de navegador).
- Pruebas de navegador con tiempos generosos y sin depender de fuentes de Windows (el runner es Linux sin Verdana).
- Test conocido inestable test_consent_keeps_system_and_resumes_automatic_import (tests/browser_inventory207.py:232): reintenta el Rebuild una vez antes de tocar nada.
- Revisores: solo lectura, máximo 2 rondas, tras la ronda 2 solo bloquean los P1.
- El informe final: máximo 15 líneas, qué cambió, qué no, qué probaste, riesgos.
