# Datos SDE en JSON

Genera `src/data/sde/*.json` desde el SDE oficial de EVE (JSONL):
https://developers.eveonline.com/static-data

    python tools/sde/generar_sde.py                 # descarga el último build a una carpeta temporal
    python tools/sde/generar_sde.py --zip RUTA.zip  # usa un zip ya descargado (build leído de _sde.jsonl)

- Solo biblioteca estándar. El zip nunca se guarda en el repo; la carpeta temporal se borra al terminar.
- Salida determinista (claves ordenadas, indent 1, LF, sin fecha de generación): mismo build, mismos bytes.
- Cada JSON lleva `sde.buildNumber` y `sde.releaseDate`. La app no los usa aún ni hacen llamadas a internet.
- Archivos: `blueprints`, `fuel_blocks`, `ice_yields`, `skills`, `ice_by_region`, `types`, `systems`.
- `systems`: sistemas de k-space (regionID < 11000000) como `[id, nombre en, índice de región, h|l|n]`;
  seguridad con los umbrales de Producción (h ≥ 0.45, l > 0). `build.py` los inserta minificados en Minería.
- No está en el SDE (no se inventa): tiempo de refinado, hielo por región (anomalías dinámicas),
  ME por skill, bonos de estructura/rigs/implantes (van como `fuente: "documentación"`).
- Prueba: `node --test tests/sde-data.test.cjs` (sin red).
