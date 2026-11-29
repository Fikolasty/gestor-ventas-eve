# Market Moves+ · continuidad de Producción

## Arranque

El repositorio es `Fikolasty/gestor-ventas-eve`. En el mismo equipo, abre el workspace `<ruta local>` con la otra cuenta de Codex. En otro equipo, descomprime el ZIP en una carpeta nueva y ábrela como workspace. El archivo incluye las fuentes de trabajo y el HTML compilado local. Úsalo como respaldo y compara los cambios de Producción con `origin/main` antes de integrarlos. El checkout original tiene cambios previos sin commit sobre el HEAD histórico `61ced5567a512b3b67aea7d01ae9cd6848b6f4a2`.

### Prompt para pegar

> Continúa Market Moves+ desde este workspace y lee AGENTS.md y los documentos que indica. Usa docs/HANDOFF_PRODUCTION_PROFIT.md para distinguir LIVE, integración local y pendientes. Revisa primero Resultado de Producción con los dos precios de venta del Fuel Block y el beneficio neto estimado. Conserva la contabilidad del motor y las decisiones del DSS. Verifica la base remota y aísla los cambios locales de Producción antes de cualquier publicación. Después sigue el plan de ejecución y conserva la continuidad en este chat.

## Estado y publicación

- Última LIVE certificada en el DSS, **v1.0.211**. Fuente Fiko `5e7a1bf33d6db1310bc20318d3a7d6b4c5ccd59c`, build `a237bc6ac4f433fdfa11c1e7f11f1878138f9cac`, HTML público certificado de 2,714,085 bytes LF, blob `8abb8601f499a81c7c23e5baa4413615ee5f3a9f`. Actions `42352023128`, `42352023199`, `42352023080` y Rebuild/Pages `42352023095`. [Sitio](https://fikolasty.github.io/gestor-ventas-eve/)
- El 12 de noviembre de 2026 se verificó `refs/heads/main` en `7214b9baa33149c7f3b38c13c3a3424a9c7478fb`. Pages respondió HTTP 200 con el mismo blob público certificado.
- Integración local posterior. Materiales compara Orden e Inmediato con Costo y Precio Unitario. Resultado compara desembolso por bloque, con desglose y ayuda cerrados por defecto. El código de esta entrega añade Rentabilidad en Jita con ambos precios del Fuel Block y un beneficio grande para cada modo de venta.
- `index.html` dentro del ZIP es la compilación de trabajo generada con `python build.py 1.0.211`. Blob local `082cc9d8115294f4351cf6d2b76611f47796f7aa`, 2,741,031 bytes en el archivo Windows. El pie conserva la versión de la base.
- Publicación pendiente. Integrar únicamente los cambios de alcance sobre el `main` remoto. La publicación autorizada usa exclusivamente GitHub Fiko (`Fikolasty`) y exige verificar cuatro Actions, Pages y coincidencia del HTML público con el build. [DSS](DSS.md)

## Cómo funciona Rentabilidad

- El selector **Compra de Materiales** fija una base común para ambas ventas. Conserva compra inmediata, orden de compra y orden con descuento. Los presupuestos paralelos de Materiales y el desembolso paralelo de Resultado siguen calculándose de forma independiente.
- **Orden de venta** usa el precio Jita Sell del producto terminado y `rateJita()`. **Venta inmediata** usa Jita Buy y `rateInst()`. Ambos importes son por bloque. El dominio ya multiplica por la producción y aplica las tasas de cada venta.
- **Beneficio Neto Estimado** reutiliza `productionEstimate().profit`. Resta compra de faltantes, instalación, logística configurada y valor neto del inventario consumido. El análisis desplegable conserva el beneficio de caja, el punto de equilibrio y el precio manual del Fuel Block. La comparación visible se calcula con las cotizaciones de Jita. Las cotizaciones faltantes dejan pendiente el beneficio que depende de ellas.
- Entradas en `src/js/ui/production.js`, estilos en `src/styles/95-production.css` y textos ES/EN en `src/i18n/ui.json`. Motor y tasas en `src/js/domain/production.js` y `src/js/domain/market-pricing.js`. Las cifras usan el portapapeles existente.

## Verificación y próximos pasos

- Verificación local de esta entrega. 215 Node, 16 Python y 8 Chromium de Producción. La regresión de rentabilidad cubre beneficio positivo y negativo, cambio de modalidad de insumos, comparación con una entrada manual configurada y ausencia de una cotización del producto. El QA de publicación y la prueba con sesión EVE real siguen pendientes.
- Capturas ES de escritorio con precios simulados en `capturas/` dentro del ZIP. El proyecto original las tiene en `.qa-audit/production-profit-r1/`.
- Reproducir con `python build.py 1.0.211`, `node --test tests/*.test.cjs`, `python -m unittest discover -s tests -p "test_*.py"`, y `python -m unittest discover -s tests -p "browser_production205.py"` con Playwright y Chromium instalados. Consultar los gates completos en `.github/workflows/rebuild-market-moves.yml`.
- Mantener grafito cálido y equivalente en Dark/Light, filete dorado para cabeceras, beneficio verde, pérdida roja y faltante neutro. El rediseño acordado usa DM Sans y Barlow Condensed para cifras grandes, títulos principales centrados, navegación por áreas y Ajustes con pestañas horizontales. La integración actual usa la cabecera y fuente del sitio existente.
- Actualización posterior al ZIP del 12 de noviembre. El workspace integra la elección previa de sistema en **Importar inventario ESI**, la carga automática de Disponible y la actualización de Jita para calcular precios unitarios y presupuestos con los faltantes. Las cantidades son editables, la cobertura incompleta queda señalada y las ubicaciones están en el detalle. Publicación pendiente. [Plan de ejecución](MARKET_MOVES_EXECUTION_PLAN.md) · [Esquema global](MARKET_MOVES_PRODUCT_BLUEPRINT.md) · [Protocolo](EVE_PRODUCT_DESIGN_PROTOCOL.md)
- Cierre posterior del incremento. **v1.0.212 LIVE** con rentabilidad, inventario por sistema, panel doble y pestañas de estilo Ajustes. Fuente final Fiko `769e6e96ac1c18db3af4df4d6130fb92e76460cc`, build `8f2c7d937854fda7a05b0157a1dcfd53736f90ac`, cuatro Actions y coincidencia del HTML HTTPS con blob `5342e27c1d66bc42c1aa5f69d554b3e60288e9f9`. Usar el `main` remoto verificado como base para una nueva entrega. [DSS](DSS.md)
