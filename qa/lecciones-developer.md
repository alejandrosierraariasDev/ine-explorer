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
