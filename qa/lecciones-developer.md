# Lecciones del Arquitecto para el Developer

Cada una salió de un problema que el Developer no resolvió y el Arquitecto sí.

## FACT-11
Fallo de gate «suelo:<métrica>: … falta (valor None, umbral 0)»: no es una medida que falte, es un problema del plan de gates.

1. Cómo reconocerlo. El nombre del fallo empieza por «suelo:», la categoría es de integridad, el valor es None y el umbral 0. Una métrica sin medir se anuncia distinto: lleva el nombre de la métrica y el texto «sin evidencia». Otra pista: fallan a la vez varias métricas de una misma familia, incluidas algunas que en dev ni se ejecutan.

2. Causa de fondo. El evaluador compara la lista de gates del plan con su suelo mínimo. «Falta» significa que la gate no está en el plan que se evalúa. El plan y el evaluador viven en `qa/`, que el producto no puede tocar. Si el evaluador o la CI quitan gates del plan con algún flag antes de comprobar el suelo, el fallo aparece aunque el producto esté perfecto.

3. Cómo se resuelve.
   - Lee `qa/evaluate_gates.py` y busca el texto exacto del fallo para ver qué condición lo produce.
   - Mira en `.github/workflows/pipeline.yml` con qué flags se llama al evaluador y ejecútalo igual.
   - Ejecuta también `--check-plan` sobre el plan versionado. Si pasa, pero la llamada de la CI falla con cualquier conjunto de métricas, el defecto está en la herramienta.
   - En ese caso no cambies código del producto: añadir tests, tocar rendimiento o inventar métricas no lo cura. Decláralo en `disputes` como `test_defect` y deja en `notes` los comandos y las líneas que lo demuestran.

4. Cómo comprobarlo antes de entregar. Ejecuta las fases del harness y confirma que las métricas reales están dentro de umbral. Después evalúa dos veces con las mismas métricas, con y sin el flag de la CI: si solo cambian los «suelo:…», la disputa está probada. Si el sandbox no deja medir (herramientas dentro del repositorio que Stryker copia, `/tmp` sin permiso de ejecución, falta `ps` o navegador), mueve `QA_TOOLS_DIR`, `TMPDIR` y la caché de npm a un sitio válido, y bórralo todo al acabar para que `git status` quede limpio.

## FACT-11
Fallo «suelo:<métrica>: falta (valor None, umbral 0)» en varias métricas de una misma familia: confirma en minutos que es de la herramienta antes de tocar el producto.

1. Cómo reconocerlo. Nombre con prefijo «suelo:», categoría de integridad, valor None, umbral 0, y varias métricas hermanas a la vez (incluidas algunas que en ese paso ni se miden). Una métrica sin medir dice «sin evidencia» con su propio nombre y umbral.

2. Causa de fondo. El evaluador quita gates del plan con un flag de la CI y después compara ese plan recortado con el suelo mínimo. Las métricas que fallan son la intersección exacta entre lo que quita el flag y lo que lista el suelo. Plan y evaluador están fuera de los ficheros permitidos.

3. Cómo se resuelve.
   - Busca el texto del fallo en el evaluador y sigue qué plan recibe la comprobación del suelo.
   - Copia de la CI los flags exactos con que se llama al evaluador.
   - Haz la prueba definitiva: un fichero de métricas donde cada gate vale justo su umbral. Evalúalo sin el flag (debe salir todo OK) y con el flag. Si con el flag solo aparecen los «suelo:…», ningún cambio de producto puede arreglarlo.
   - No cambies código ni tests: declara cada fallo en `disputes` como `test_defect` y deja en `notes` los comandos, las líneas y el arreglo que corresponde a la herramienta.

4. Cómo comprobarlo antes de entregar. Ejecuta igualmente las fases del harness para demostrar que el producto está dentro de umbral. Antes de lanzarlas mira `df -h` y `mount`: si el home es un tmpfs pequeño o /tmp es noexec, fija `QA_TOOLS_DIR`, `TMPDIR` y `npm_config_cache` en un directorio con espacio y ejecución que git y Stryker ignoren. Si Stryker aborta al final por falta de `ps`, la tabla que imprime antes sirve de evidencia, pero di en `notes` que la métrica no quedó escrita. Acaba con `git status` vacío y declara cualquier resto que no hayas podido borrar.

## FACT-11
Fallo de gate «suelo:<métrica>: falta (valor None, umbral 0)» en varias métricas de una misma familia: es un defecto del evaluador, no del producto. Se confirma en minutos y se disputa sin tocar código.

1. Cómo reconocerlo. El nombre empieza por «suelo:», la categoría es de integridad, el valor es None y el umbral 0. Fallan a la vez varias métricas hermanas (p. ej. todas las de rendimiento), incluidas algunas que en ese paso ni se ejecutan. Una métrica sin medir se anuncia distinto: con su propio nombre, su umbral real y el texto «sin evidencia».

2. Causa de fondo. El evaluador quita gates del plan cuando la CI le pasa un flag, y después compara ese plan recortado con el suelo mínimo. «Falta» significa «la gate no está en el plan que se evalúa», no «no se ha medido». Las métricas que fallan son la intersección exacta entre lo que quita el flag y lo que lista el suelo. Plan, evaluador y workflow están fuera de los ficheros permitidos.

3. Cómo se resuelve.
   - Busca el texto del fallo en el evaluador y sigue qué plan recibe la comprobación del suelo.
   - Copia del workflow de la CI los flags exactos con que se llama al evaluador.
   - Ejecuta la comprobación del plan sola (`--check-plan`): si pasa, el plan versionado está bien.
   - Haz la prueba definitiva: genera un fichero de métricas donde cada gate vale justo su umbral y evalúalo sin el flag (todo OK) y con el flag. Si con el flag solo salen los «suelo:…», ningún cambio de producto puede arreglarlo.
   - No cambies código ni tests ni inventes métricas. Declara cada fallo en `disputes` como `test_defect` y deja en `notes` los comandos, las líneas del evaluador y el arreglo que corresponde a la herramienta.

4. Cómo comprobarlo antes de entregar.
   - Ejecuta igualmente las fases del harness para demostrar que el producto está dentro de umbral.
   - Antes de lanzarlas mira `df -h` y `mount`. Si /tmp o el home son tmpfs pequeños o noexec, fija `QA_TOOLS_DIR`, `TMPDIR` y `npm_config_cache` en un directorio con espacio y ejecución que git y Stryker ignoren.
   - Elige ese directorio de modo que puedas borrarlo después: no lo pongas dentro de `.git`, porque el sandbox puede denegar borrar ahí. Una carpeta ya ignorada por `.gitignore` y por Stryker sirve.
   - Si Stryker aborta al final con `spawn ps ENOENT`, la tabla que imprime antes sirve de evidencia, pero la métrica no queda escrita. Para que la escriba, pon en el PATH de esa ejecución un `ps` mínimo que liste los hijos de un proceso leyendo /proc.
   - Acaba con `git status --short --ignored` vacío y declara en `notes` cualquier resto que no hayas podido borrar, con su ruta y tamaño.
