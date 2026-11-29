# Reconstrucción del entorno de referencia OQS

Windows, Python 3.12.14 y Node 26.3.0 (versiones ejecutadas). El motor de referencia se obtiene del tag oficial Pyfa 2.70.1 y usa SDE 3724492. No usa Market Moves+, mocks ni sesión ESI. Guardar archivos upstream y dependencias en ubicación local aislada; conservar los avisos de licencia. No distribuir la base ni paquetes upstream dentro del ZIP incremental.

1. Descargar `https://codeload.github.com/pyfa-org/Pyfa/zip/refs/tags/v2.70.1` y `https://github.com/pyfa-org/Pyfa/releases/download/v2.70.1/pyfa-v2.70.1-win.zip`. Verificar SHA256 antes de extraer con `Get-FileHash -Algorithm SHA256 <archivo>`.

| Archivo | SHA256 |
|---|---|
| ZIP fuente | 0D604E90C75869DBD70A8A0774853280EC80EA4A6A18596A4CF61B7A3E434D8C |
| ZIP portable | DA7566E9D0E286665DCD0471EEF150D22A2AA986AF8E76C68688C880D0DA074C |
| eve.db usada | CB29F0C57704E886ECF07485740CF4D36398B20CDDF92AADC6549B53DDE0AD23 |

2. Extraer fuente y portable a carpetas independientes. Instalar dependencias en carpeta dedicada con Python 3.12:

```powershell
python -m pip install --target headless-deps SQLAlchemy==2.0.51 logbook==1.9.2 PyYAML==6.0.3 wxPython==4.3.1 cryptography==50.0.0 python-dateutil==2.9.0.post0 cffi==2.1.1 greenlet==3.5.6 pycparser==3.12 six==1.17.0 typing_extensions==4.16.0
```

3. La base portable puede generarse en el primer uso de Pyfa. Alternativa sin GUI: ejecutar el `db_update.py` oficial en una extracción nueva de fuente, con SQLite saveddata en memoria. No hacerlo en instancia de usuario ni sobre una base que se quiera conservar:

```powershell
$source=(Resolve-Path 'source/Pyfa-2.70.1').Path
$deps=(Resolve-Path 'headless-deps').Path
$env:PYTHONPATH="$deps;$source"
python -X utf8 -c 'from eos import config; config.saveddata_connectionstring="sqlite:///:memory:"; import db_update; db_update.update_db()'
Get-FileHash "$source/eve.db"
```

Reconstrucción ejecutada sin GUI, exit 0. SHA256 de eve.db reconstruida: 2519A9B3F56D1A5D2DEE44CA53EBD585BDA0B03B45F6F55A4A622AAEEAE8085F. Difiere de la base portable; se verificó equivalencia exacta del JSON de referencia y comparación, no igualdad física de SQLite. El script exige build 3724492.

4. Ejecutar desde raíz de la copia del repositorio, pasando las rutas reales de fuente, db, dependencias, XML y salida nueva.

```powershell
python tools/mining/omega_pyfa_reference.py --pyfa "$source" --db "$source/eve.db" --deps "$deps" --fits .qa-previews/omega-pyfa-2701 --output reference-reproduced
node tools/mining/omega_compare_reference.cjs reference-reproduced/reference.json reference-reproduced/comparison.json
Get-FileHash reference-reproduced/reference.json,reference-reproduced/comparison.json
```

5. Contraste Node: sin npm ni paquetes externos. Desde raíz con estructura original, `node --test tests/oqs-governance.test.cjs tests/omega-*.test.cjs`. El ZIP anterior omitió `src/js/domain/courier.js` y `src/js/domain/material-economics.js`, consumidos por `omega-economy.test.cjs`; la causa del fallo externo es una hipótesis compatible con 37 PASS y un archivo fallido, no se recibió su stack trace. Incluir ambos y AGENTS, documentos OQS, protocolo, DSS, SDD, plan, handoffs, todos los módulos omega y tests. Python Chromium es una suite diferente, no incluida en el conteo Node.

### Proyección canónica G08 condicionada

El lote histórico no se vuelve a ejecutar. En raíz del paquete:

```powershell
node tools/mining/omega_compare_reference.cjs .qa-previews/omega-pyfa-2701/reference-increment-rebuilt/reference.json comparison-reproduced.json
node tools/mining/omega_canonical.cjs comparison-reproduced.json comparison-reproduced.canonical.json
node --test tests/oqs-governance.test.cjs tests/omega-*.test.cjs
python build.py 1.0.235 --omega-local
python tests/browser_omega_local_eos.py
```

Comparar hash canónico 1ffb869dcfb1b6a1a388708e4a495e93ffe9ba1b98379652f23038302e67cf2d. Solo la proyección usa cuantización de hasta diez decimales; se conserva el JSON completo. El perfil de apoyo histórico se declara All V por el código del generador, independiente del minero. El build canónico debe ejecutarse en una copia aislada sin --omega-local y no escribirse sobre el checkout en desarrollo ni publicarse. Playwright y Chromium local son dependencias adicionales para la prueba de navegador; usar OMEGA_CHROME para indicar ejecutable.
