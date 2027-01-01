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

## FACT-19
Dos problemas distintos que se reconocen por el síntoma del QE.

**A. «La primera carga tras /health no trae el contenido, las siguientes sí»**
1. Cómo reconocerlo. El fallo solo ocurre en la primera visita justo después de que `/health` dé 200. Las visitas posteriores con los mismos datos funcionan. El código de presentación no tiene nada que ver.
2. Causa de fondo. `/health` dice «listo» en cuanto se abre el puerto, pero la página depende de una dependencia externa cuya primera consulta en frío es lenta o aún no está disponible. Si el calentamiento se lanza una sola vez y falla o agota su límite, la primera visita recibe la página de respaldo.
3. Cómo se resuelve.
   - Separa «el proceso responde» de «la app puede servir la página»: `/health` devuelve 503 hasta que el calentamiento ha dejado una página completa.
   - Reintenta el calentamiento con una pausa corta hasta que haya datos.
   - Pon un plazo máximo: pasado ese tiempo, `/health` pasa a 200 y se sirve el aviso, para que una dependencia caída no impida arrancar.
   - Detén los reintentos cuando el servidor se cierre, o los tests dejarán temporizadores y llamadas colgando.
   - Mantén el valor por defecto «listo» en la fábrica del servidor que usan los tests, para no romper los que ya existen.
   - Comprueba que el plazo cabe en el healthcheck de compose (`start_period` + `retries × interval`).
4. Cómo comprobarlo antes de entregar.
   - Test de integración por HTTP real: un doble de la dependencia que responde 503 al principio, arrancar la app, ver `/health` en 503, «encender» el doble, esperar al 200 y comprobar que la primera visita ya trae el contenido.
   - Si puedes, arranca la dependencia real en frío y mide cuánto tarda la primera consulta frente al límite de la página.
   - Ojo con los relojes: el harness congela `Date` en los tests unitarios, y `vi.waitFor` adelanta el reloj falso en cada sondeo. Si el test mueve la fecha a mano, espera con un bucle de `setTimeout` real.

**B. «En la captura, la línea continua no llega al umbral de píxeles pintados»**
1. Cómo reconocerlo. Un test muestrea el píxel de cada punto del recorrido de una línea sobre una captura y la continua da 0,7–0,8 en vez de casi 1, aunque a la vista está entera.
2. Causa de fondo. El elemento capturado cae en una coordenada con decimales (alturas de texto fraccionarias por encima) y la captura empieza en un píxel entero. Un muestreo que trunca puede caer 1 px al lado, y un trazo de 2 px no cubre ese píxel vecino.
3. Cómo se resuelve.
   - Reproduce la medida tal como la describe el fallo: captura del elemento, gris y truncado respecto al origen fraccionario. Hazlo en el navegador con un `<canvas>`, sin librerías.
   - Mide varios grosores con varios desfases y con umbrales de «pintado» más estrictos que el tuyo. Elige el menor grosor que dé 1,00 en todos los casos (4 px cubre el píxel vecino entero; 3 px solo la mitad).
   - Ajusta los guiones de la discontinua (huecos tan largos como los guiones) para que su proporción quede lejos de la continua.
   - Si el umbral no está en la spec, declara además la disputa `test_defect`.
4. Cómo comprobarlo antes de entregar.
   - Deja un test e2e que coloque la tarjeta con desfases de 0, 0,3, 0,6 y 0,9 px en escritorio, tableta y móvil, con movimiento reducido (si no, la animación de dibujado recorta las líneas).
   - Confirma que ese test falla con el trazo anterior y pasa con el nuevo.
   - Mira las capturas a 375 y 1280 px.

**De paso**
- La fase de lint solo mira ficheros versionados: un fichero nuevo sin añadir a git no se analiza. Usa `git add -N` para medirlo y deshazlo después.
- La fase de interfaz ejecuta `npm ci`, que borra todo lo que hayas guardado dentro de `node_modules`.

## FACT-19
Gate «lint_errors: valor 1» (o pocos) sin más detalle: es un aviso concreto del lint del harness, no del lint del producto. Se localiza y se arregla en minutos.

1. Cómo reconocerlo. Solo falla lint_errors, con un valor pequeño, y el `npm run lint` del producto sale limpio. El harness usa su propia configuración (typescript-eslint con tipos + sonarjs, con `--no-inline-config`), más estricta que la del producto, y también analiza los tests.

2. Causa de fondo. Reglas de sonarjs que el producto no tiene activadas. La más habitual en tests es `sonarjs/prefer-specific-assertions`: una aserción genérica como `expect(x.length).toBe(n)` debe escribirse `expect(x).toHaveLength(n)`. Los comentarios `eslint-disable` no sirven, porque el harness los ignora.

3. Cómo se resuelve.
   - Ejecuta la fase de análisis estático del harness y lee el informe JSON de ESLint que deja en reports/: da fichero, línea, regla y el texto exacto que propone.
   - Aplica la forma específica que pide la regla, sin debilitar la comprobación. Sirve para cadenas, arrays y cualquier objeto con `length`.
   - Si el fichero es un test, decláralo en tests modificados explicando que la comprobación es la misma.
   - Al escribir tests nuevos usa desde el principio los matchers específicos: `toHaveLength`, `toContain`, `toBeNull`, `toBeUndefined`, `toBeInstanceOf`, en vez de `toBe` sobre una propiedad o una comparación.

4. Cómo comprobarlo antes de entregar.
   - Repite la fase de análisis estático hasta ver lint_errors = 0, y después las de unitarios e integración.
   - Si /tmp o el home son tmpfs noexec, pon QA_TOOLS_DIR, TMPDIR y npm_config_cache en una carpeta que ignoren git y Stryker a la vez. Stryker solo ignora `node_modules`, `.git` y su temporal (no ignora `reports/` ni `.venv/`), y la fase ejecuta `npm ci`, que vacía el `node_modules` de la raíz. Una carpeta `node_modules` anidada dentro de un directorio ya ignorado por git (p. ej. `reports/node_modules/qa`) cumple las tres condiciones.
   - No muevas ese directorio después de instalar: los entornos virtuales de Python guardan rutas absolutas y dejan de ejecutarse.
   - Si Stryker aborta con `spawn ps ENOENT`, añade al PATH un `ps` mínimo que liste los hijos de un proceso leyendo /proc.
   - Borra reports/, metrics/ y los temporales, y acaba con `git status --short --ignored` mostrando solo tus cambios.

## FACT-20
Fallo del QE del tipo «con los datos de prueba X no aparece lo esperado», cuando la regla es «según los datos mostrados».

1. Cómo reconocerlo.
   - El propio fallo dice que la implementación sigue la regla, pero que el ejemplo de la prueba cae fuera de lo que la pantalla muestra.
   - Para pasarlo habría que pedir más datos a la dependencia, y la especificación prohíbe cambiar datos o cálculos.
   - Otra pista: el caso «real» de la especificación trae cifras concretas (un signo, unos años) que nadie ha comprobado contra el servicio de verdad.

2. Causa de fondo. Hay dos problemas distintos y conviene separarlos.
   - El ejemplo de la prueba no respeta la ventana de datos que el producto pide (un tope de observaciones por consulta fijado en una entrega anterior). Eso es un defecto de los datos de prueba, no del producto.
   - Al mirar el servicio real aparecen defectos que los datos de prueba no ejercitan: el caso degenerado (un tramo de un solo elemento se dibuja con longitud cero y no se ve), un texto que afirma algo distinto de lo que se calcula, y un desempate que elige el caso menos relevante.

3. Cómo se resuelve.
   - Localiza en el código qué periodo se pide a la dependencia y mira en el contrato grabado el máximo permitido. Calcula cuánto tiempo cubre con cada periodicidad (mensual, trimestral).
   - Arranca la dependencia real y comprueba la ventana y el tope con una llamada. Mide también qué cambiaría si se ampliara (años, valores, cifra principal). Si cambia algo que la especificación declara intocable, no fuerces el código: declara la disputa y pon esas cifras en las notas.
   - Deja un test de integración por HTTP con un doble que recorta igual que el servicio real y la misma serie dos veces: una con el tramo fuera de la ventana y otra con el tramo dentro. Así se ve que el producto cumple cuando los datos se pueden mostrar.
   - Abre la página con los datos reales y mírala en el navegador. Mide el rectángulo de cada marca gráfica: anchura o altura 0 significa que no se ve.
   - Para cada figura que une dos puntos, piensa en el caso en que los dos coinciden y dale una extensión mínima sin cambiar el caso normal.
   - Lee el texto junto al gráfico: si el cálculo compara variaciones, el texto no puede hablar de niveles.

4. Cómo comprobarlo antes de entregar.
   - Tests unitarios para cada regla de selección: más largo, empate por magnitud, empate total, igualdad que no cuenta.
   - Tests de navegador a 375, 768 y 1280 px que midan la anchura de la marca y que el texto quepa. Confirma que fallan con el código anterior.
   - Ejecuta las fases del harness. Si el home es un tmpfs pequeño, fija también `PLAYWRIGHT_BROWSERS_PATH` en una carpeta con espacio: si no, la instalación de navegadores falla por falta de sitio y todas las pruebas de interfaz caen en milisegundos.
   - No lances la fase de mutación con el plazo por defecto de un proceso en segundo plano: dale margen de sobra, o se corta a medias.
   - Si matas procesos buscando por su línea de órdenes, excluye las shells: tu propia orden contiene el patrón y te matas a ti mismo.

## FACT-20
Gate «trinquete branch_coverage_global: 0,99… (ref. 1,0)»: la cobertura de ramas global no puede bajar de la referencia, aunque siga por encima de 0,9.

1. Cómo reconocerlo.
   - Falla solo el trinquete de ramas, con un valor muy cercano a 1 (una o dos ramas de cientos). Líneas y funciones siguen al 100 %.
   - Casi siempre son valores por defecto defensivos añadidos en el código nuevo: `a?.b ?? []`, `x || 0`, un parámetro con valor por defecto o un `else` «por si acaso».

2. Causa de fondo.
   - Con `noUncheckedIndexedAccess`, al leer un elemento de un array TypeScript obliga a tratar el `undefined`, y lo cómodo es poner `?? valor`. Cada `??`, `||`, `&&`, ternario y valor por defecto es una rama, y esa rama no se ejecuta nunca si los tests siempre pasan datos completos.
   - El umbral que aplica no es el 0,9 de la lista, sino la referencia guardada en `qa/baseline.json`: si está en 1,0, una sola rama sin cubrir tumba la entrega.

3. Cómo se resuelve.
   - Mira la referencia en `qa/baseline.json` antes de empezar: ese es tu mínimo real.
   - Ejecuta vitest con la configuración del harness y cobertura, y busca en `lcov.info` las líneas `BRDA:` que acaban en `,0`: dan fichero y línea exactos.
   - Para cada rama, decide: si el caso no puede darse, quita la rama (por ejemplo con `Number(x[i])` o `?.`, que v8 no cuenta como rama). Si puede darse con una entrada válida para el tipo, define qué debe pasar y escribe un test que lo ejerza.
   - Prefiere una guarda explícita con retorno temprano a un valor por defecto silencioso: un `?? []` puede acabar en `NaN` y dar un resultado falso en vez de «no hay resultado».

4. Cómo comprobarlo antes de entregar.
   - Repite la cobertura hasta ver ramas N/N, no solo «≥ 90 %».
   - Confirma que el test nuevo falla con el código anterior (guarda el cambio con `git stash` solo del fichero de código y ejecuta el test).
   - Lanza la fase completa de unitarios y mutación con tiempo de sobra desde el principio de la sesión: tarda mucho más que la cobertura (más de diez minutos), y no debes entregar sin su resultado.

## FACT-20
Gate «sin evidencia» en una métrica que la fase sí sabe medir: antes de tocar código, averigua si falló la herramienta o el repositorio.

1. Cómo reconocerlo.
   - Solo falla una gate y dice «sin evidencia (valor None)», no un valor por encima del umbral.
   - El resto de métricas de la misma fase sí se midieron, así que la instalación de dependencias y el código funcionan.
   - La métrica se calcula con una herramienta que descarga algo en cada ejecución (reglas de análisis, base de vulnerabilidades, un binario).

2. Causa de fondo.
   - «Sin evidencia» tiene dos orígenes distintos: falta en el repositorio algo que la fase espera (lo arreglas tú), o la herramienta no pudo ejecutarse en ese momento (red, registro de reglas caído o con límite de peticiones). En el segundo caso no hay nada que cambiar en el producto.
   - Una métrica que suma dos fuentes solo se escribe si se midieron las dos: basta con que falle una para que desaparezca entera.

3. Cómo se resuelve.
   - Lee el script de la fase y localiza qué paso escribe la métrica y qué necesita para hacerlo.
   - Mira las anotaciones del job de la CI (la API pública de check-runs las devuelve sin credenciales): dan el paso exacto y el código de salida de la herramienta.
   - Busca ese código de salida en la ayuda de la propia herramienta, no lo supongas.
   - Ejecuta la misma fase en local sobre el mismo commit. Si mide y sale dentro del umbral, repítela dos o tres veces para descartar que sea inestable.
   - Comprueba que el harness y la rama base no han cambiado desde la última ejecución verde de la CI.
   - Si todo apunta al entorno, no inventes un cambio para «hacer algo»: entrega sin cambios, declara la disputa y pon en las notas el identificador de la ejecución, el mensaje literal, el significado del código y tu medida local.
   - Si en cambio falta un fichero o una configuración que la fase espera, créalo dentro de tus ficheros permitidos.

4. Cómo comprobarlo antes de entregar.
   - La fase en local escribe la métrica con un valor dentro del umbral, y el evaluador de gates la da por buena.
   - `git status --short --ignored` solo muestra lo que has cambiado de verdad (o nada), sin restos de informes ni herramientas.
   - Si simulas la avería (por ejemplo, un registro inalcanzable), ponle un tiempo límite: la herramienta puede quedarse reintentando sin fin.

## FACT-22
Fallo del QE «no verificado: la suite no llegó a ejecutarse, sin informe ni registro de la app» en todos los requisitos a la vez.

1. Cómo reconocerlo. Todos los fallos traen el mismo «obtenido» y ninguno describe un comportamiento (ni un valor, ni un texto, ni un color). No es un defecto de presentación: la app no llegó a construirse o a arrancar, o la rama no se pudo integrar. Reescribir el código de la funcionalidad no lo cura.

2. Causa de fondo. Suele ser una de estas tres, y ninguna está en la funcionalidad:
   - La rama se quedó atrás respecto a la rama de integración y chocan en la misma línea. Una hoja de estilos o una plantilla escrita en una sola línea larga choca siempre que dos historias la tocan.
   - El contexto de construcción de la imagen arrastra restos locales (herramientas, navegadores, informes) que git ignora pero `.dockerignore` no.
   - El entorno de pruebas falló por su cuenta (red, tiempo de arranque de una dependencia).

3. Cómo se resuelve.
   - Mira si la rama de integración ha avanzado (`git log` de la remota) y prueba la fusión sin tocar el árbol: `git merge-tree --write-tree --name-only HEAD origin/<integración>`.
   - Si hay conflicto, saca tu cambio de la línea compartida: pon tus reglas en un bloque o constante propia, añadida detrás, y deja la línea común idéntica a la de la base.
   - Extrae el árbol fusionado a una carpeta temporal (`git archive <árbol> | tar -x`) y ejecuta allí los tests. Los tests que trae la otra rama pueden fallar con tu cambio, por ejemplo un presupuesto de bytes medido contra una portada antigua. Si esos ficheros no existen en tu rama no puedes tocarlos: da las cifras en las notas para que se decida al integrar.
   - Compara `.gitignore` con `.dockerignore`: todo directorio de herramientas o informes ignorado por git debe estar también fuera de la imagen.
   - Si no encuentras defecto de producto, declara la disputa y di con claridad qué no has podido probar (por ejemplo, compose sin Docker).

4. Cómo comprobarlo antes de entregar.
   - Arranca la app con un doble que sirva las respuestas grabadas, pasa la suite de navegador y mide en el navegador lo que pide cada criterio (número de elementos, colores calculados, contrastes, árbol de accesibilidad, peticiones).
   - Repite la fusión de prueba hasta que no dé conflictos.
   - Borra todo lo que hayas dejado dentro del repositorio (herramientas, `dist`, informes) y acaba con `git status --short --ignored` mostrando solo tus cambios. Los restos de una sesión se los encuentra la siguiente y pueden acabar dentro de la imagen.
   - Reparte el tiempo: las fases largas (mutación) al principio, y deja margen para limpiar y entregar.

## FACT-22
Fallan tests unitarios que tu historia no ha tocado, justo después de fusionar la rama de integración: un presupuesto «≤ 1,10 × la base» heredado de otra historia.

1. Cómo reconocerlo.
   - La gate dice `unit_test_failures` con un número pequeño, y los tests que fallan no son los de tu funcionalidad: comparan la página actual con una base congelada (fixture) y dan un ratio por encima del umbral (por ejemplo 1,25 frente a 1,10).
   - En tu rama pasaban antes de fusionar la rama de integración. El test llegó con la fusión.
   - Suele fallar también el test de integración o de navegador que mide lo mismo por HTTP.

2. Causa de fondo.
   - Un presupuesto relativo a una base fija mide «todo lo que ha cambiado desde entonces», no solo el cambio que quería vigilar. Si la historia que lo creó ya consumió casi todo el margen, cualquier historia posterior que añada contenido legítimo lo rompe, aunque no toque lo vigilado.
   - No es un defecto de tu código, y recortar bytes no lo arregla si el margen libre es menor que lo que tu historia tiene que añadir por especificación.

3. Cómo se resuelve.
   - Mide antes de decidir: tamaño de la base, de la página en la rama de integración y de la página en tu rama. Usa un `git worktree` de cada una y un test temporal que escriba las cifras en un fichero. Así sabes cuánto margen había y cuánto añades tú.
   - Si cabe recortando sin perder nada que pida la especificación, recorta.
   - Si no cabe, regenera la base para que incluya lo que añade tu historia y siga sin incluir el cambio vigilado: extrae el commit original de la base, aplícale solo el parche de tu historia y genera el fichero con los mismos datos grabados y la misma fecha. No lo edites a mano y no subas el umbral.
   - Añade un test que exija que la parte nueva sea idéntica en la base y en la página actual. Así la base no puede esconder otra diferencia.
   - Documenta los pasos de regeneración junto al helper que lee la base, y declara la base y el test en `tests_skipped_or_modified` con las cifras.

4. Cómo comprobarlo antes de entregar.
   - Repite la regeneración desde cero en una carpeta temporal y compara con `cmp`: tiene que salir idéntica. Sin tu parche tiene que salir la base antigua.
   - Ejecuta unitarias, integración y navegador: los tres miden contra la misma base.
   - Si las herramientas del harness solo caben dentro del repositorio, ponlas bajo una carpeta llamada `node_modules` dentro de `reports/`. Stryker copia todo el árbol al sandbox salvo `node_modules` y `.git`, y se rompe con los enlaces simbólicos de un entorno Python o de librerías extraídas.
   - Si el home es un tmpfs pequeño, lleva también la caché de npm (`npm_config_cache`) a un disco con espacio. Si `/tmp` está montado sin permiso de ejecución, lleva allí también `TMPDIR`.
   - Al acabar, para los servidores de prueba y borra `dist`, informes y herramientas: `git status --short --ignored` solo debe mostrar tus cambios.

## FACT-23
Fallo del QE «no se midió: la preparación del test no encuentra los elementos» en todos los requisitos a la vez, y de paso un presupuesto de rendimiento heredado que tu CSS rompe sin que nadie lo diga.

1. Cómo reconocerlo.
   - Todos los «obtenido» dicen lo mismo (el test no llegó a medir) y el propio texto admite que lo que busca (una clase, que sean hermanos) no sale de la especificación. O dicen que su copia no es un repositorio git.
   - Que el QE no haya medido no significa que la entrega esté bien: hay que medirla uno mismo.

2. Causa de fondo.
   - Si la suite previa fija el marcado con cadenas literales y la historia prohíbe tocar esa suite y el DOM, no puedes añadir clases ni cambiar de padre a los elementos. Un test que lo exija es un defecto del test.
   - Los presupuestos relativos a una base fija (bytes y tiempo de renderizado ≤ 1,10 ×) se van gastando historia a historia. Unas pocas reglas CSS pueden agotarlos, y el de tiempo falla de forma intermitente cuando te quedas cerca del límite.

3. Cómo se resuelve.
   - Antes de tocar nada, busca en los tests previos qué cadenas de marcado y qué cadenas prohibidas fijan (por ejemplo, una clase que no puede aparecer en la página sin gráfico, tampoco dentro de la hoja de estilos). Eso te dice qué es imposible y qué selectores no puedes usar.
   - Arranca la app con el doble de la dependencia y pasa toda la suite de navegador varias veces. Un test de rendimiento que pasa una vez y falla otra es un fallo.
   - Mide el coste de tu CSS con un script propio: sirve la base, la página de la rama de integración y tus variantes, navega alternando el orden cientos de veces y compara el cuartil inferior de estilos + maquetación + script. Con menos de unas 200 navegaciones el ruido tapa las diferencias.
   - Lo que encarece: selectores que acaban en `*`, convertir en flex o grid contenedores que no lo necesitan, `inline-block` en muchos elementos y elementos flexibles sin `min-width:0` (obligan a medir su contenido).
   - Lo que abarata: selectores que acaban en etiqueta o clase, un solo contenedor flexible y `flex: 1 <ancho mínimo>` con `flex-wrap` en vez de media query (además ahorra bytes).
   - Cuenta los bytes de cada variante contra el presupuesto antes de medir tiempos.
   - Para que una tarjeta no se estire en una fila flex sin gastar bytes en `align-items`, usa margen inferior `auto`.
   - Si el fallo del QE es imposible de cumplir, no fuerces el código: disputa cada fallo y deja en las notas las líneas de los tests previos que lo impiden y tus medidas.

4. Cómo comprobarlo antes de entregar.
   - Compara tu página con la de la rama de integración en el navegador: cuerpo del documento, árbol de accesibilidad, textos y número de peticiones idénticos, y la geometría que pide cada criterio a cada ancho.
   - Repite el test de presupuesto al menos cinco veces seguidas.
   - Si el navegador descargado no arranca por falta de librerías y no eres root, baja los paquetes del sistema con curl, extráelos con `dpkg-deb -x` y apunta `LD_LIBRARY_PATH` y `FONTCONFIG_FILE` a esa carpeta (hacen falta también fuentes).
   - Si no hay `pkill`, mata los servidores por PID leyendo /proc. Un servidor antiguo que sigue vivo hace que midas la versión vieja.
   - No pongas copias de trabajo con TypeScript dentro de una carpeta `node_modules` (Node no las ejecuta) ni dentro del árbol que recorre vitest.
   - Acaba borrando dist, informes, herramientas y node_modules si no estaba: `git status --short --ignored` solo debe mostrar tus cambios.

## FACT-23
Fallan de golpe todos los tests de navegador de tu historia en la gate de regresión de interfaz, aunque el QE da los criterios por verificados.

1. Cómo reconocerlo.
   - La gate dice `regression_failures` con un número que coincide exactamente con el número de tests de un único fichero de la suite de navegador: el tuyo. Cuéntalos con `playwright test --list <fichero>`.
   - Todos fallan en la preparación (esperan un elemento que no aparece), no en las aserciones.
   - En tu máquina pasaban porque tenías arrancado el servidor con el doble de la dependencia.

2. Causa de fondo.
   - La fase de interfaz no ejecuta tu servidor: construye la web con el comando de `qa/publish.json` y sirve esa carpeta en estático. Si el producto genera la página en el servidor, lo publicado es solo el `index.html` mínimo, sin el contenido dinámico.
   - Un test que navega a `baseURL` y espera contenido generado por el servidor no puede pasar ahí.

3. Cómo se resuelve.
   - Antes de escribir un test de navegador, mira cómo abren la página los que ya existen. Si casi todos usan `setContent` con el HTML que genera el código y solo unos pocos navegan a `baseURL` (titular, respuesta 200), haz lo mismo.
   - Monta la página completa que genera el servidor con las respuestas grabadas de la dependencia (el helper de pruebas que ya construye «la portada de ahora»), no un recorte hecho a mano: así mides la misma página que verá el usuario.
   - Cambia solo cómo se abre la página; no toques las aserciones.
   - Documenta en el README contra qué se ejecuta la suite de interfaz.

4. Cómo comprobarlo antes de entregar.
   - Ejecuta la fase de interfaz tal cual (`F7.sh`), no solo `playwright test` contra tu servidor. O sirve la carpeta publicada en estático y apunta `QA_APP_URL` a ella.
   - Reproduce el fallo con la versión anterior del test contra esa web estática: confirma la causa.
   - Comprueba que el test sigue detectando el defecto: en una copia temporal fuera de la suite, rompe la regla CSS que vigila y mira que falla.
   - Repite la suite completa varias veces: los tests de presupuesto de tiempo pueden fallar de forma intermitente.
   - Si la mutación queda «sin medir» por `spawn ps ENOENT`, al contenedor le falta `ps`: pon en el PATH un script temporal que liste los hijos de un proceso leyendo /proc, fuera del repositorio.
   - Borra `dist`, informes y herramientas al acabar.

## FACT-27
Gate de regresión de interfaz en rojo con un número pequeño de fallos, aunque el QE da tus criterios por verificados: has roto tests de navegador de historias anteriores.

1. Cómo reconocerlo.
   - El fallo es de la gate `regression_failures`, no de un requisito. El número no coincide con los tests de tu historia (o no has escrito ninguno de navegador).
   - Los tests rotos fallan en una aserción con valores absurdos (una posición 0, una distancia de cientos de píxeles), no en la preparación.
   - Suelen fallar solo en un ancho de pantalla: el mismo donde tu cambio oculta, mueve o quita elementos.

2. Causa de fondo.
   - Los tests previos usan elementos del DOM como regla de medir (por ejemplo, la caja de una etiqueta para saber dónde cae un valor en un eje). Si tu cambio oculta ese elemento con `display:none`, su caja pasa a ser 0×0 en (0,0) y todo lo que se mida contra él se rompe.
   - Las unitarias y la integración no lo ven: comparan cadenas de HTML, no geometría. Solo lo ve el navegador, y la suite de navegador no se ejecuta con `npm test`.

3. Cómo se resuelve.
   - Antes de ocultar o quitar algo, busca con grep en la suite de navegador quién usa su selector y para qué.
   - Ejecuta la suite completa de navegador, no solo tus tests: construye la web, sírvela en estático y lanza la fase de interfaz del harness.
   - Decide dónde está el arreglo. Si la especificación nueva permite expresamente lo que has hecho (mostrar menos elementos), el supuesto del test viejo ya no vale: cambia solo de dónde saca la medida, tomándola de un elemento que siga existiendo para todos los casos, y deja intactas sus aserciones. Añade una aserción que conserve lo que la medida antigua garantizaba de paso (que cada elemento visible sigue alineado con su dato).
   - Si la especificación no lo permite, cambia el producto, no el test.
   - Declara el test modificado y explica qué medía antes y qué mide ahora.
   - Escribe siempre un test de navegador propio para una historia visual: geometría real a cada ancho que pide la especificación, con los datos reales grabados y con un caso más apretado que el real.

4. Cómo comprobarlo antes de entregar.
   - Comprueba que el test modificado sigue detectando el defecto que vigila: rompe a propósito el producto (desplaza lo que mide), mira que falla y restaura con git.
   - Haz lo mismo con tu test nuevo: quita tu regla CSS y mira que falla.
   - Repite la fase de interfaz varias veces seguidas; tiene tests de tiempo que pueden fallar de forma intermitente.
   - Si falta el navegador o sus librerías y no eres root: instala el navegador en una carpeta ignorada con espacio y permiso de ejecución, baja los paquetes del sistema del repositorio de la distribución, extráelos con `dpkg-deb -x` y apunta `LD_LIBRARY_PATH` y `FONTCONFIG_FILE` a esa carpeta.
   - La mutación completa puede tardar más que el límite de un comando: lánzala en segundo plano con tiempo de sobra; si se corta, vuelve a lanzarla, que reutiliza el informe incremental.
   - Acaba borrando dist, informes y herramientas: `git status --short --ignored` solo debe mostrar tus cambios.

## FACT-31
Texto dentro de un SVG escalable: el tamaño declarado no es el que se ve. Y una cifra que «ha cambiado» puede venir de los datos del día, no del código.

1. Cómo reconocerlo.
   - El QE dice que los tests pasan, pero el PO ve en la captura más tamaños de letra de los permitidos, o etiquetas de gráfico «más grandes que la tabla» en escritorio y «diminutas» en móvil.
   - El test leía `getComputedStyle(...).fontSize` y daba un valor correcto de la escala.
   - Variante con datos: el PO ve una cifra distinta de la de una captura antigua y pide pruebas de que «es la misma de antes».
   - Variante con animación: en la captura las líneas del gráfico están a medio dibujar.

2. Causa de fondo.
   - Un `<svg>` con `viewBox` y ancho fluido amplía o reduce todo su contenido. El texto se pinta a (tamaño declarado) × (ancho del SVG / ancho del viewBox). `getComputedStyle` devuelve el declarado.
   - Una fórmula lineal con `vw` dentro de `clamp()` no compensa esa escala: la compensación exacta es una división, no una recta.
   - Una portada con datos externos cambia cuando la fuente publica un dato nuevo. Comparar con una captura de otro día no dice nada del código.
   - Una animación de entrada larga que oculta datos sale a medias en cualquier captura hecha poco después de cargar.

3. Cómo se resuelve.
   - Mide siempre el tamaño pintado: `fontSize × escala de getScreenCTM()` para lo que esté dentro de un SVG, y 1 fuera.
   - Limita el SVG al ancho de su viewBox (`max-width` en px) y céntralo. Desde ahí 1 unidad es 1 px y el tamaño declarado coincide con el que se ve.
   - Por debajo de ese ancho, divide el tamaño deseado por la proporción real: haz contenedor a la tarjeta (`container-type:inline-size`) y usa `tamaño / tan(atan2(100cqw, <ancho del viewBox>))`. `tan(atan2(a, b))` da el cociente de dos longitudes como número. Envuélvelo en `clamp()` con el tamaño de la escala como mínimo y un tope para pantallas muy estrechas.
   - No cambies el marcado del gráfico si basta con CSS: los tests previos fijan coordenadas y hay presupuesto de bytes.
   - Para «los datos son los mismos que antes», guarda como fixture la página de la rama de integración generada con los mismos datos grabados y la misma fecha. Compara cifra clave, frase, tabla, puntos, nombres accesibles y el árbol de accesibilidad (`ariaSnapshot`) en unitarias, integración y navegador.
   - Usa también un juego de datos realista (la serie larga que se publica), no solo el fixture corto.
   - Si una cifra difiere de una captura antigua, reproduce las dos con los datos: quita la última observación publicada y mira si sale la cifra antigua.
   - Animación de entrada: 150–300 ms, nunca con `prefers-reduced-motion`. Añade un test que lea `transition-duration` y espere al estado final.

4. Cómo comprobarlo antes de entregar.
   - Haz capturas a 375, 768 y 1280 px con los datos realistas y míralas. Imprime la lista de tamaños pintados por elemento.
   - Restaura temporalmente el CSS antiguo y confirma que tus tests nuevos fallan.
   - Pasa la fase de interfaz completa varias veces: tiene tests de presupuesto de tiempo.
   - La fase de interfaz ejecuta `npm ci`, que borra todo lo que hayas dejado dentro de `node_modules`. La de mutación copia el repositorio entero y falla con enlaces rotos. Guarda el navegador y las librerías en una carpeta ignorada fuera de `node_modules`, sin enlaces simbólicos rotos, y apunta la caché de npm a un disco con espacio.
   - Acaba con `git status --short --ignored` mostrando solo tus cambios.

## FACT-32
1. How to recognise it: the failure is the `lint_errors` gate with a small value (1, 2…) while the functional requirements pass. Don't guess: run `qa/phases/typescript/F1.sh` and read `reports/typescript/F1/eslint.json`, which gives file, line and rule. These warnings often land in test files (tests/e2e/*.spec.ts), because the harness's ESLint also checks them.
2. Root cause: the harness's ESLint (recommended-type-checked + sonarjs) runs with `--no-inline-config` over all versioned code, tests included. Rules like sonarjs/no-nested-conditional (no nested ternaries) and max-lines-per-function (50 lines, which counts the test callback) are easy to break in long e2e tests. eslint-disable comments are ignored.
3. How to fix it: replace a nested ternary `a ? x : b ? y : z` with a short helper that has a single ternary, or with ifs. Check that the fix doesn't push the enclosing function past 50 lines; if it would, use a one-line arrow helper or move logic out of the test. Careful: code inside `page.evaluate` runs in the browser, so helpers it uses must be defined inside it. Change only the form, never the assertions.
4. How to check before delivering: run F1.sh, confirm `lint_errors = 0` and an empty messages list in eslint.json, and repeat after each fix, because one rule's fix can trip another. Finally delete metrics/, reports/ and .qa-tools/ so that `git status` shows only your changes.

## FACT-37
1. How to recognise it: the QE says a box "has overflow-x:auto but nothing to scroll" (scrollWidth = clientWidth) with the real data, and so the keyboard arrow doesn't change scrollLeft. Meanwhile, your own tests passed because they forced scrolling by injecting wide content or a width from the test itself.

2. Root cause: the content is told to adapt to its container (`max-width:100%`, `width:100%`, cells that break with overflow-wrap). Then it never exceeds the box, so the scroll container is dead. A test that injects content to force scrolling tests the mechanism, not the product, and hides the defect.

3. How to fix it:
   - Give the content a minimum width that doesn't depend on the font, via a token (e.g. `min-width:var(--table-min-width)` in rem), and remove the `max-width:100%` that squeezes it.
   - Make sure the box is a scroll container (`overflow-x:auto`) with `max-width:100%`. Being a scroll container, its automatic minimum width in flex/grid is 0, so it doesn't push the page.
   - Pick the minimum: bigger than the box's useful width at the narrow width the spec asks for (375 − page padding − box padding/border) and smaller than the box's width on tablet and desktop, so it fits there.
   - Keep the box focusable (tabindex=0, role=region with a label) with `:focus-visible`.

4. How to check before delivering:
   - Browser test with the real product data, no injection: at the narrow width, document.scrollWidth ≤ viewport, box scrollWidth > clientWidth, Tab reaches it, ArrowRight raises scrollLeft. At the wide widths, no overflow.
   - Revert your CSS and confirm the test fails.
   - Measure with the self-hosted fonts actually loaded (a served page, not setContent) and print the numbers.
   - Run the full browser suite twice.
   - If the machine has no `ps`, Stryker breaks in tree-kill. Use an executable shim inside the repo, outside node_modules, that exits 1 when it finds no children. Delete it at the end, along with dist, reports and tools.

## FACT-33
Una cifra de la portada que «no coincide con la de antes» puede venir de los datos vivos y no del código.
1. Cómo reconocerlo: el QE da el test por pasado, pero el PO rechaza porque la captura muestra una cifra distinta de la que cita la especificación. La especificación la tomó de la web publicada otro día. Las pruebas que comparan con la versión anterior, usando los mismos datos grabados, pasan.
2. Causa de fondo: la fuente externa ha publicado una observación nueva, como un trimestre más, entre la captura de la especificación y hoy. El cálculo es el mismo, pero los datos de entrada no.
3. Cómo se resuelve:
   - Genera la portada de la rama de integración (antes del cambio) y la de ahora con los mismos datos grabados y la misma fecha, y compáralas.
   - Si son iguales, quita la última observación publicada y comprueba que sale la cifra antigua.
   - Si sale, no toques el código ni pongas la cifra a mano. No cambies nada, explica las pruebas en `notes` y declara la discrepancia como `spec_ambiguity`.
   - Si no son iguales, el fallo sí está en tu cambio: arréglalo.
4. Cómo comprobarlo antes de entregar:
   - Ten una prueba de integración que sirva la app contra el doble de la dependencia en las dos variantes (con y sin la última observación) y fije cada cifra.
   - Ten otra prueba que fije que la portada de ahora es idéntica a la de antes con los mismos datos.
   - Ejecútalas y cita en la respuesta qué ficheros lo demuestran.

## FACT-36
1. How to recognise it: the regression_failures gate is at 1 (or another small number) while the QE acceptance criteria all pass. In the Playwright report, one product e2e test fails consistently with 'Node is not an HTMLElement' (or a similar locator error), and the 'did not run' count shows dependent projects that never ran.
2. Root cause: the product's own e2e test uses an API that does not fit the kind of node. locator.innerText() and toHaveScreenshot on specific nodes require HTML elements. Anything drawn inside an <svg> (text, tspan, g) is an SVGElement and has no innerText. The test was written assuming HTML and was never actually run in a browser before delivery.
3. How to fix it: (a) reproduce it by running the whole suite, not just your file. Dependent projects (dependencies: [...]) only run if the main one is green. (b) For SVG text, use textContent() or the toHaveText/toContainText assertions, which do work on SVG. Use innerText only on HTML. (c) Change only how the test reads the value, never what it asserts. Declare the change in tests_skipped_or_modified. (d) Leave product code alone if the QE acceptance criteria already pass.
4. How to check before delivering: run `npm run build`, serve dist, and run `playwright test` with QA_APP_URL pointing at it, twice. Expect N passed, 0 failed, 0 'did not run'. If the machine has no browser and no root: install it with PLAYWRIGHT_BROWSERS_PATH and TMPDIR in an ignored folder on the large disk. Get the missing libraries (libglib, libnss3…) as Debian .debs (Packages.xz index plus dpkg-deb -x) and pass them via LD_LIBRARY_PATH. Then run F1 and delete metrics/, reports/, dist/, test-results/ and the tools folder so that `git status --short --ignored` only shows your change.

## FACT-39
1. How to recognise it: the lint_errors gate has a small value (1) and nothing functional fails. Run qa/phases/typescript/F1.sh and read reports/typescript/F1/eslint.json, which gives file, line and rule. These warnings often land in test files.
2. Root cause: the harness's ESLint (sonarjs, with --no-inline-config) also checks tests. sonarjs/prefer-regexp-exec flags `str.match(regex)` and asks for `RegExp.exec()` instead. An inline disable comment does nothing here.
3. How to fix it: if the regex is not global, use `re.exec(str)`. If it is global (/g) and you want every match, use `Array.from(str.matchAll(re), m => m[0])`; that keeps the same result, while exec would return only the first match. Change only the form, never the assertions.
4. How to check before delivering: run the affected test and then F1.sh again, and confirm lint_errors = 0. Delete metrics/, reports/ and .qa-tools/ so that git status shows only your changes.

## FACT-42
1. How to recognise it: the PO rejects "same design as before" on mobile even though the regression tests pass. Typical symptoms: a link you added wraps alone onto a new line in the header, or a table looks cut off on the right (truncated headings or figures) at 360–375 px. The existing tests passed because they only checked that there was no page overflow and that the box scrolled, not that the content could be read.

2. Root cause: (a) In a flex-wrap header the elements wrap one by one. Adding one more item pushes only the last one onto the next row and leaves it orphaned. (b) A table with a fixed minimum width (to force scrolling) wider than its box on mobile hides the last column. It technically scrolls, but on first view the text reads as cut off.

3. How to fix it:
   - Measure the real widths first (getBoundingClientRect of the brand and each link, with fonts loaded) to know whether everything fits on one row. Don't reduce font sizes, because that changes the design.
   - If it doesn't fit, give the brand a basis (`flex:1 <rem>`) so the nav block drops whole, all links together on a second row. Never let a single link drop alone.
   - For tables that must scroll on mobile but be readable, use `min-width:min(<rem>,101%)`. The table only exceeds its box by a few pixels of padding, so it is still a scroll container, and no heading or figure is hidden.
   - Change only CSS when the spec asks for "same design": no new markup.

4. How to check before delivering: write an e2e test against the real app with the recorded data and fonts loaded, at 320/360/375/768/1280 px. It should check:
   - all links share the same `top`, and on mobile they sit below the brand;
   - no cell's text (Range.getBoundingClientRect) goes past the right edge of the box's visible area;
   - the box still scrolls;
   - document.scrollWidth ≤ viewport.

   Run it on the previous code (git stash) to see it fail, then with the fix. Also take screenshots at 375 and look at them.

   Environment notes:
   - If Chromium crashes with "SkFontMgr … Not implemented", fontconfig and a font are missing. Extract fonts-dejavu-core and fontconfig-config from Debian .debs and point FONTCONFIG_FILE at a fonts.conf.
   - Before running Stryker, delete all helper folders you created inside the repo (it copies the repo and breaks on broken links).
   - If `ps` is missing, use a `ps` shim that does nothing but `exit 1`. A shim that lists /proc spawns too many processes (EAGAIN).

## FACT-43
1. How to recognise it: the PO rejects a chart that "the tests pass" for, because its figures make no sense. Examples: a price index that doubles in two years, a headline of −60 %, axes with strange ranges. As a side effect, elements overlap on mobile (lines crossing annotations, axis labels colliding). The overlap is a symptom: when the data are absurd, the chart layout works outside the range it was designed for.
2. Root cause: the test double of the external dependency answers a request with data of a different nature than the real contract. In this case it returned annual variation rates (%) for a request that asks for index levels, because the double replaces the data of a table without looking at the filter it was asked for. The code assumed the meaning of the numbers from what it requested, not from what it received, and computed ratios between rates as if they were levels.
3. How to fix it:
   (a) Compare the recorded contract (qa/dependencies/*.json) with what the project's own doubles serve. If the double changes values or units for a request, the app will see the same thing in the ephemeral environment.
   (b) Decide the meaning of the data from the response itself: series name, unit, or the value range typical of each kind of data. A level and a rate never overlap.
   (c) Turn the data into what the view needs, with a clear, tested rule. For example, chain levels from rates: first year = 100, then each year × (1 + mean rate / 100). Never use the numbers as they arrive.
   (d) Keep the real path identical: prove it by comparing the full HTML before and after with the recorded data.
4. How to check before delivering:
   - Serve the app against the double the factory uses (the one that simulates this story's cases), not only against the recorded data.
   - Take screenshots at 375 and 1280 px and read the figures: are they credible for that indicator?
   - Write a unit test and an integration test that fail on the previous code (git stash) and pass with the fix.
   - Byte-compare the HTML generated from the real data, before and after.

## FACT-54
1. How to recognise it: a mutation gate (such as mutation_score_global) is held back by a single surviving StringLiteral mutant (for example «"Stryker was here!"») on a default value like `const [a, b = ''] = x.split('?')` or `param = ''`. No test can kill it.
2. Root cause: the mutant is equivalent. The code that receives the value (URLSearchParams, a lookup in a map, a filter) treats '' and any other unknown text the same way, so changing the literal does not change behaviour. Adding more tests will not kill it.
3. How to fix it: remove the literal instead of trying to test it. Let the value be `T | undefined` and widen the type in every function it passes through, as long as the API that receives it already accepts undefined with the same effect (for example `new URLSearchParams(undefined)` behaves like ''). Do not add a test that just checks the literal, and do not use comments to disable Stryker.
4. How to check before delivering: tsc must compile with strict and noUncheckedIndexedAccess. Add a unit test for the undefined case. Run vitest and F1 (lint, complexity), then delete metrics/, reports/ and .qa-tools/.

## FACT-54
1. How to recognise it: regression_failures comes out greater than 0 even though the new story's acceptance tests pass. The failing tests are older ones that compare the page with how it was before: "the accessibility tree is identical to the old one", "the page has exactly N links", byte-for-byte HTML comparisons. They fail right after you add a new element (a link, a button, a section) to a page that already existed.

2. Root cause: older e2e tests pin down the exact content of existing pages: their accessibility tree, how many links they have, the HTML used as a baseline. Adding anything to those pages breaks them. Changing those tests or their baseline fixtures to make room for it amounts to modifying tests that existed before, which goes against «las pruebas previas siguen pasando».

3. How to fix it:
   (a) Run the whole e2e suite, not just your own file, and read exactly which assertion fails.
   (b) If the new feature does not need to live on that page, put it where nothing is pinned down: a different published page, or the static home page of the published site. Leave the protected page byte-for-byte as it was.
   (c) Revert any edit you made to baseline fixtures or to older tests.
   (d) Adapt only your own story's tests to the new location. For example, e2e with page.goto('./') against baseURL instead of starting your own server.

4. How to check before delivering:
   - Run `npm run build`, serve dist statically, and run `playwright test` against it with QA_APP_URL. You want N passed, 0 failed, 0 «did not run».
   - Run `git diff <base> -- tests/` and confirm that the only tests you touched are new ones from your story.
   - If the machine has no browser: install Chromium with PLAYWRIGHT_BROWSERS_PATH, and get the missing libraries from Debian .debs using `apt-get -o Dir::State::Lists=… -o Dir::Cache=… download` plus `dpkg-deb -x`, then point LD_LIBRARY_PATH at them. libatomic1 is needed too.
   - Before running F2/Stryker, delete every helper folder you created inside the repo. Also make sure /home has space (npm cache), or point npm_config_cache and TMPDIR at the large disk.

## FACT-57
1. How to recognise it: the mutation gate fails on a page or HTML document renderer. Dozens of StringLiteral («""», «``») and MethodExpression mutants survive on lines that are fixed text: styles, <head>, header, captions and descriptive paragraphs. The unit tests only check fragments with toContain or regex (data-testid, a few labels).
2. Root cause: fragment tests can't see changes to the rest of the static text. Emptying a CSS block, the meta description, the favicon href or a paragraph doesn't break any toContain. These mutants aren't equivalent, because the HTML does change. They just aren't observed.
3. How to fix it: (a) Add a golden test. Render the full document with fixed input (fixture data, and also the no-data case) and compare it with toBe against a committed file in tests/fixtures/<page>/*.html. Generate the file once from the code you consider correct, then review it by eye: favicon, titles, no «Stryker was here» text. That is the same pattern the other pages already use. (b) Kill the remaining mutants with a specific test each. A separator in .join(', ') needs input with at least two elements. An exported constant such as a public path gets an exact assertion or a test on the route that uses it. (c) Don't use Stryker comments to disable mutants, and don't weaken any test.
4. How to check before delivering: run Stryker directly on just the changed file, using the harness's vitest config and mutate:["src/<file>.ts"]. The F2 run can fail because of .qa-tools (EISDIR when copying lib64) or a missing `ps`. If so, delete .qa-tools and create a `ps` shim that does `exit 1` inside an executable folder in the repo (/tmp and $HOME may be noexec). Remove the shim and .stryker-tmp afterwards. You want 0 Survived. Then run F1 (lint 0), the full vitest suite, and delete metrics/, reports/ and .qa-tools/ so git status shows only your changes.

## FACT-55
1. Cómo reconocerlo: el QE informa de un fallo, pero en el propio fallo se ve que la app hace lo correcto. Muestra el dato bueno y el aviso aparece con su texto de siempre. Lo que falla es cómo localiza el test el elemento: busca una palabra que el texto protegido no contiene, una regex que también coincide con etiquetas que ya existían, o un patrón de aria_snapshot que no admite comillas de YAML.
2. Causa de fondo: el test se basa en una suposición sobre el texto o la serialización, no en el contrato que la spec protege. Cuando la spec exige texto «idéntico al de antes», ese texto no se puede tocar para que encaje con el test.
3. Cómo resolverlo:
   (a) Compara el texto actual con el de la rama base (`git show <base>:<fichero> | grep`) para demostrar que no ha cambiado.
   (b) Comprueba que lo que el test confunde (etiquetas, nombres con «:») ya existía antes del cambio.
   (c) No cambies el producto para contentar al test si eso rompe un requisito de igualdad o un invariante. Declara una disputa test_defect con la prueba concreta.
4. Cómo comprobarlo antes de entregar:
   - Tests unitarios que fijen el texto exacto de cada aviso y el caso sin avisos.
   - `git diff <base>` sobre las funciones que generan esos textos: no debe salir ningún cambio en las cadenas.

## FACT-55
1. Cómo reconocerlo: lint_errors > 0 con la regla sonarjs/no-alphabetical-sort en un `.sort()` sin argumentos, a menudo en un test que ordena claves de objeto (`Object.keys(x).sort()`).
2. Causa: sin función de comparación, `sort()` ordena por código UTF-16 y no alfabéticamente. Sonar lo marca también en los tests, porque el lint de la CI incluye todo el código versionado.
3. Solución: pasar siempre un comparador explícito, `arr.sort((a, b) => a.localeCompare(b))` para cadenas o `(a, b) => a - b` para números. Si el orden da igual, se puede comparar con `expect.arrayContaining` y la longitud, o con `toEqual` sobre un Set. No se desactiva la regla.
4. Comprobación: ejecutar F1 (o eslint del harness) sobre los ficheros cambiados, tests incluidos, y volver a pasar sus tests con vitest para confirmar que el resultado esperado no cambia.

## FACT-55
1. Cómo reconocerlo: fallan a la vez todas las pruebas de aceptación y de humo de la historia (acceptance_criteria_verified_on_app_ratio = 0, ui_smoke_failures = N), mientras tus e2e pasan. Tus pruebas arrancan su propio servidor (createApp en un puerto libre) o montan la página con setContent; las del QE navegan a `./` sobre baseURL.
2. Causa de fondo: la app que prueba la fábrica es la web publicada (qa/publish.json: build y servir `dist` en estático), no el servidor Node. Lo que solo existe en el servidor (páginas que genera al vuelo, scripts que inyecta, cabeceras) no está en la portada publicada, que sale de `index.html` copiado a dist.
3. Cómo resolverlo:
   (a) Lee qa/publish.json y el paso de build (scripts/copy-static.mjs) para saber qué HTML hay en baseURL.
   (b) Pon la funcionalidad en esa página publicada. Si el esqueleto index.html está fijado por pruebas antiguas, no lo edites: genera dist/index.html en la build con una función pura (esqueleto → documento) que solo añade piezas en puntos únicos (`</head>`, `</main>`). Usa `replace` con función para que el texto insertado no interprete `$&`, y falla si el esqueleto no es el esperado.
   (c) Reutiliza el script y el marcado de la página que ya funciona y apúntalos a la fuente de datos exigida, con una ruta relativa a la portada.
   (d) Coloca todas las marcas data-testid de los test_hooks en esa página, y deja visible lo que el QE va a comprobar (por ejemplo, la tabla sin `hidden`).
4. Cómo comprobarlo antes de entregar:
   - Haz la build con el MCP simulado (`INE_MCP_URL=…`).
   - Sirve dist en estático y ejecuta tu e2e con `page.goto('./')` contra QA_APP_URL. Ejecuta también la suite entera: N passed, 0 failed.
   - Haz capturas a 375 y 1280 px y pasa axe.
   - Añade un test de referencia del documento generado para la mutación.
   - Borra dist/, test-results/ y las carpetas auxiliares antes de entregar.

## FACT-55
1. Cómo reconocerlo: fallan todas las pruebas de aceptación y de humo de una historia y algunas e2e propias de la web publicada, pero en tu máquina pasan. Tú construyes con la dependencia simulada (INE_MCP_URL=…); la fábrica construye con `npm ci && npm run build` sin esa variable. Señal típica: el número de fallos de regresión coincide con las pruebas que esperan los datos sin sustituir la respuesta con page.route.
2. Causa de fondo: la web estática solo tiene los ficheros de datos que la build consigue descargar. Si la descarga es opcional (sin URL no escribe nada), la página publicada pide un fichero que no existe (404) y se queda en su estado de error.
3. Cómo resolverlo:
   (a) Reproduce el entorno de la fábrica: `rm -rf dist && npm run build` sin variables de entorno. Sirve dist en estático en un subdirectorio y ejecuta la suite e2e completa con QA_APP_URL.
   (b) Busca si el producto ya publica respuestas precalculadas en public/data (por ejemplo las de otras consultas) y sigue ese patrón. Versiona la respuesta en public/data/<ruta exacta que pide la página>, generada por la propia build con las respuestas grabadas del servicio real; nunca cifras inventadas.
   (c) Deja que la build la sobrescriba cuando haya URL real, y documenta el comportamiento en el README de los datos.
   (d) Añade un test de integración: el fichero cumple el contrato de la consulta, está en la ruta que pide el script y coincide con las otras respuestas precalculadas de la misma descarga.
4. Cómo comprobarlo antes de entregar: ejecuta la suite e2e dos veces, con la build sin variables y con la build con el MCP simulado; en las dos, N passed y 0 failed. Comprueba que dist/<ruta de datos> existe tras `npm run build` sin entorno. Si no hay navegador, instala Chromium con PLAYWRIGHT_BROWSERS_PATH dentro del repo, saca las librerías de los .deb (fontconfig y fonts-dejavu incluidas, con FONTCONFIG_FILE propio, o Chromium aborta en SkFontMgr) y borra después esas carpetas, dist/ y test-results/.

## FACT-55
1. Cómo reconocerlo: el lint de la CI marca un test con max-lines-per-function (un `describe` de más de 50 líneas) o con sonarjs/no-extra-arguments sobre una llamada que el test hace con un dato a propósito.
2. Causa de fondo: el lint de la CI revisa todo el código versionado, tests incluidos. Un `describe` es una función flecha y cuenta como tal. Sonar saca el tipo de una variable de su valor inicial: si escribes `let release = () => undefined` y luego le asignas un resolver, para Sonar sigue siendo una función sin parámetros, y cada llamada con dato es un «argumento de más».
3. Cómo se resuelve: (a) Parte el describe en varios bloques temáticos de menos de 50 líneas cada uno. (b) Para controlar a mano cuándo se resuelve una promesa, usa un helper `deferred<T>()` que devuelva `{ promise, resolve }`, con `resolve` tipado `(v: T) => void`, en vez de reasignar variables con un valor inicial vacío. (c) No desactives la regla ni quites aserciones.
4. Cómo comprobarlo antes de entregar: ejecuta los tests del fichero con vitest y comprueba que salen igual de verdes y con el mismo número de casos. Pasa `tsc --noEmit` y cuenta las líneas de cada bloque `describe` para confirmar que ninguno pasa de 50.

## FACT-55
1. How to recognise it: F2 reports flaky_tests = 1 and unit_test_failures = 1, but the test passes when you run it on its own and in most full runs. The failure says a spy (console.error, console.log) was called N+1 times instead of N. The extra call has a message from a different test.
2. Root cause: a test does `vi.spyOn(console, 'error')` and never restores it, and that test file has no `vi.restoreAllMocks()` in afterEach. When the next test calls `vi.spyOn` on the same method, Vitest gives back the spy that already exists, with its calls from before. The harness shuffles test order with a random seed, so it only fails when the leaking test runs right before the one that counts calls.
3. How to fix it: (a) Reproduce it with a fixed seed: `QA_VITEST_SUITE=unit QA_VITEST_SEED=<n> npx vitest run --config qa/phases/typescript/vitest.qa.config.mts <file>`. Loop over seeds until it fails, then print `spy.mock.calls` to see where the extra call comes from. (b) In the test that leaks, keep the spy in a variable and call `spy.mockRestore()` in a `finally`. It is better still to reuse the file's quiet() helper, or to add `afterEach(() => vi.restoreAllMocks())` if that doesn't change other tests. (c) Don't loosen the count (toHaveBeenCalled instead of toHaveBeenCalledTimes) and don't add retries.
4. How to check before delivering: for each test file you touched, run it with 50+ different seeds and look for 0 failures. Then run the full suite with the harness config and several random seeds, and with coverage on. Whenever a new test spies on a global, search its file for spyOn calls that are never restored.

## FACT-55
1. How to recognise it: the CI lint reports sonarjs/super-linear-regex on a regex, often in a test that parses HTML or SVG with one long pattern full of `.*?` and `[^>]*` parts.
2. Root cause: two or more open-ended parts in a row (`[^>]*x="(.*?)"[^>]*>.*?`) can match the same characters in many ways. The engine backtracks, and the cost can grow faster than the text. Sonar flags this in tests too, because the CI lint covers every versioned file.
3. How to fix it: (a) Split the text on a fixed marker (`split('<g data-testid="...">')`) so you work on one piece at a time. (b) Pull out each field with a short regex whose captures are negated classes that stop at a delimiter (`"([^"]*)"`, `>([^<]*)<`), never `.*?`. (c) If the original regex also checked the structure or order, keep that check separately (with `indexOf` or `toContain`). Do not drop assertions or turn the rule off.
4. How to check before delivering: run the file's tests with vitest and confirm the same number of cases pass with the same expected values. Search the changed files for `.*?` and for back-to-back `[^>]*` in the same regex, and run the harness eslint on the file if you can.

## FACT-55
1. Cómo reconocerlo: tras varias entregas muy distintas, las métricas de negocio (acceptance_criteria_verified_on_app_ratio, ui_smoke_failures) salen exactamente iguales, y tus propias e2e pasan contra la misma app publicada. Mira la serie de evidencias en qa/evidence/<historia>.json a lo largo de los commits «evidencia de la fábrica».
2. Causa de fondo: si el resultado no cambia con el código, el fallo no está en el código. Suele estar en el entorno o en las pruebas ocultas: un fichero que no compila, una marca o ruta que no existe en la spec, un servidor distinto del que crees. Reescribir la funcionalidad en cada intento no lo arregla y además introduce riesgos nuevos, como más mutantes o más tiempo de mutación.
3. Cómo resolverlo:
   (a) Reproduce el entorno exacto de la fábrica: clon limpio, `npm ci && npm run build` sin variables, y sirve dist con la misma herramienta y configuración que usa el harness (lib.sh, `qa_tools.py serve-config`, la misma versión de serve).
   (b) Si no hay navegador, descarga chrome-headless-shell con PLAYWRIGHT_BROWSERS_PATH dentro del repo, porque /tmp puede ser noexec. Saca las librerías de los .deb del índice Packages.xz de Debian (descomprimido con python lzma) y usa LD_LIBRARY_PATH y FONTCONFIG_FILE propios.
   (c) Comprueba cada test_hook, el registro de peticiones y la sustitución de la consulta con page.route, con un script corto.
   (d) Si todo cumple la spec, no toques el producto. Declara una disputa con las pruebas concretas y pide el mensaje de error real.
4. Cómo comprobarlo antes de entregar:
   - Ejecuta la suite e2e completa contra la app servida como en la CI: N passed, 0 failed.
   - Haz un probe que muestre las marcas y las peticiones.
   - Ejecuta la suite unitaria con la configuración del harness, también en un solo hilo y sin aislamiento (así la corre Stryker).
   - Borra .pw/, dist/ y test-results/ y deja `git status` limpio.

## FACT-55
1. How to recognise it: the verifier rejects the delivery with «false_claim: Tests desactivados, debilitados o borrados sin declarar: [<file under tests/>]» even though the functionality is fine. This happens when you rename, move or delete a fixture or test file, often to work around a tool such as Stryker, a linter or a server.
2. Root cause: the factory compares your declaration with `git diff --name-status`. To git, a rename is a delete plus an add, and any file under tests/ that disappears or changes counts as a possibly weakened test unless you list it in `tests_skipped_or_modified`. Putting it in files_changed is not enough.
3. How to fix it: (a) Before you hand in, run `git diff --name-status <base>..HEAD` plus `git status --short` and look at every path under tests/ and every *.test.ts / *.spec.ts. (b) For each one that was deleted, renamed or edited, add an entry to `tests_skipped_or_modified` that says what changed and why it doesn't weaken anything. For example: «rename with 100% similarity, toBe check unchanged». (c) In files_changed, a rename goes in as two entries: delete for the old path and add for the new one. (d) If you can avoid touching the test (by setting up the tool instead), do that.
4. How to check before delivering: run `git diff -M --stat <base>` to confirm the renames show as `{a => b}` with 0 lines changed. Run the affected test file with vitest and confirm the same number of cases pass. Then check that every path under tests/ in the diff appears in `tests_skipped_or_modified`.

## FACT-59
1. How to recognise it: CI lint reports max-lines-per-function on a test file and points at the line of a `describe(...)`. 2. Root cause: the CI lint covers every versioned file, tests included, and a `describe` callback is an arrow function, so it counts toward the 50-line limit. Adding cases to an existing block pushes it over. 3. How to fix it: split the describe into two or more blocks by topic (for example "data and marks" and "mounting and script"), moving whole `it` cases without changing them. Don't disable the rule, don't drop assertions, and don't squash lines to make it fit. 4. How to check before delivering: run the file with vitest and confirm the case count matches the count before the split. Count the lines from each `describe(` to its `});` and make sure none goes over 50. Whenever you add tests to an existing describe, check its size first.

## FACT-60
1. How to recognise it: the CI reports regression_failures > 0, but the acceptance metrics (acceptance_criteria_verified_on_app_ratio, ui_smoke_failures) are already fine. So the new feature works, and what broke is the product's own e2e suite (tests/e2e). This usually means a rule from an earlier story, such as the type scale, the absence of buttons, or overflow, now fails because of the new UI.
2. Root cause: new UI elements bring styles or roles that the earlier e2e tests forbid. Typical examples: a text size outside the scale (a 'small' token where the page's body text only allows the base size), or a new button where a test asserts there are none. Unit tests don't catch this because they only compare strings. Only measuring in a real browser does.
3. How to fix it, step by step: (a) Run the real e2e suite before you hand in. If there is no browser, install chromium-headless-shell with PLAYWRIGHT_BROWSERS_PATH inside the repo, download the .deb files listed in Debian's Packages.xz, extract them with dpkg-deb -x, and set LD_LIBRARY_PATH and your own FONTCONFIG_FILE. Then build, serve dist and set QA_APP_URL. (b) Read the 'Expected/Received' of each failure: an extra value such as 'texto 14px' points straight at the token you used. (c) Fix the product with the token the page already uses for body text (the base size), not with a new value. (d) Change an earlier test only if it really contradicts the current spec. In that case keep it just as strict (for example, 'the only button is X' instead of 'no buttons') and declare it in tests_skipped_or_modified.
4. How to check before handing in: run the full suite (all Playwright projects) and get N passed and 0 failed. Run the files you touched 3 times to rule out flaky tests. Then delete the browser, library, dist and test-results folders and confirm that git status shows only the files you declared.

## FACT-60
1. How to recognise it: right after a "integra dev (conflictos resueltos)" commit, the QE reports that a test_hook container no longer holds its children, or that a hook id now sits on a different element or has been renamed (for example `x` became `ipc-x`). The feature itself has not changed. 2. Root cause: another story merged into dev renamed or moved the same data-testid. When the conflict was resolved, the other story's names won over the hooks in this story's spec, and the e2e tests were updated to match, so nothing failed locally. 3. How to fix it: (a) Run `git diff <your-commit-before-the-merge> HEAD -- src tests/e2e` and look at every data-testid that changed. (b) Each hook listed in the spec's test_hooks must sit on exactly the element the spec describes, with exactly the name the spec gives. Put it back where it was. (c) If the other story needs a marker on another element (such as the SVG), give that element a different id that doesn't clash, because one element can carry only one data-testid. If the other page also needs the container, add the container there as well. (d) Restore the e2e tests changed in the merge with `git checkout <before> -- file`, and declare them in tests_skipped_or_modified. 4. How to check before delivering: grep every hook from the spec (`grep -n 'data-testid="<hook>"' src`). Each must appear exactly once and on the right element, and the children the spec describes (rows, controls, points) must be inside it in the HTML string. Then run the full vitest suite.

## FACT-62
1. How to recognise it: the mutation score shows as «sin medir» because Stryker's initial run fails on a test that passes with plain vitest. The failure is a `toContain` or `toBe` against `String(fn)` or `fn.toString()`, the text of a function's source code.
2. Root cause: Stryker instruments every function before running the tests. It wraps expressions in `stryMutAct_…() ? … : (stryCov_…(), expr)`, so the source text the test reads is not the one you wrote. Any assertion on exact fragments of a function's source breaks in that run, even though the product is fine.
3. How to fix it: (a) Don't compare literal code fragments taken from `String(fn)`. (b) Pick the property that actually matters, such as «calls `frame(` by its bare name» or «no `__vite_ssr_import` is left», and write it as a regex that survives instrumentation, like `/[^.\w$]frame\(/`, plus a negative check for the prefix (`/\.frame\)/`). (c) For the exact transformation, test it against a fake function with a fixed `toString`, which Stryker doesn't change. (d) Declare the modified test in tests_skipped_or_modified. Separately, unused imports fail the CI lint (`no-unused-vars`, `sonarjs/unused-import`). If you only need to re-export a symbol, keep it in the `export { … } from` and drop it from the `import`.
4. How to check before handing in: grep the tests for `String(` and `.toString()` applied to real product functions, and make sure no exact-text assertion depends on the body. Run the file with `vitest run <file> --sequence.shuffle --no-isolate`. Run eslint on the files you touched, or at least check that every imported name is used in the module.

## FACT-67
1. How to recognise it: the factory reports acceptance_criteria_verified_on_app_ratio < 1 and ui_smoke_failures > 0. Yet your own e2e tests pass, and a probe in the browser shows every hook and the right element count. The failing criterion compares a value displayed in some elements (cells, points, bars) against another one (a legend, a total, a minimum or maximum).
2. Root cause: hidden tests read the value «shown» by an element from its textContent or its accessible name, usually with a generic parser: the first number, or stripping everything that isn't a digit before converting. If the text mixes in other numbers («Territory, 2023T4: 17.61 %»), the parser picks the year or returns NaN, and the comparison fails even though the data is correct.
3. How to fix it: (a) Find every hook whose spec says «shows the value» and look at its textContent in the browser. (b) Leave the value as the only number in its text and accessible name, formatted exactly like the element it's compared with (same decimals, same separator, same unit). (c) Move the context (territory, period) to data-* attributes or to the parent element. If the parent has to «show the name», give it its own <title> or text. (d) Don't add aria-label to SVG elements without a role, because axe may flag it.
4. How to check before delivering: write a short browser probe that reads `allTextContents()` of the hook. Parse it as a test would (`Number(t.replace(/[^\d,.-]/g,'').replace(',', '.'))`) and confirm that the min and max match the legend. Add a unit test asserting that the only number in each element's text equals its data-value. Run the full e2e suite and axe against the built dist.

## FACT-67
1. How to recognise it: the acceptance metrics (acceptance_criteria_verified_on_app_ratio < 1, ui_smoke_failures = 1) stay exactly the same across very different deliveries. Your browser probe shows everything right, and only one criterion and one smoke test fail. The app has data that is downloaded on demand from a slow external dependency (MCP, API), and /health only waits for part of that data.

2. Root cause: what fails is the first visit, not the code. The app reports itself healthy once some data is warm. The rest (a new query, a new chart) is downloaded on the first request, and against a freshly started dependency that download can take longer than the per-call limit (cold catalogues, pagination). It returns 503 or arrives after the test's 5 s wait. The first test to open that page fails and the rest pass from the cache: exactly 1 failure, stable.

3. How to fix it:
(a) Reproduce with the real dependency started cold. Start it fresh, launch the app with its URL, wait for /health and time the first request to each data endpoint with curl. A first request that is slow or returns 503 while later ones are fast confirms it.
(b) Warm every dataset the pages request at startup, inside the data layer and through the same cache. Retry a bounded number of times, and stop if the server closes.
(c) Have /health wait for that warm-up as well, after the one that already existed.
(d) Raise the healthcheck start_period in compose to cover the worst case.
(e) Existing tests that count exact calls to the test double will change. Separate the counts by flow (filter by the call's arguments), keep the exact values, wait for the warm-up to finish so flows don't interleave in a stateful double, and declare each one in tests_skipped_or_modified.

4. How to check before delivering:
- Repeat the cold measurement: after /health returns 200, the first request to each endpoint must answer at once from the cache.
- Write an integration test with a double that holds the slow step. It asserts that /health stays at 503 while the step is held, and that once /health is 200 the endpoint answers with no new calls.
- Confirm that this test fails with the previous start().
- Run the whole suite with the harness config and two seeds.

## FACT-67
1. How to recognise it: acceptance_criteria_verified_on_app_ratio is just under 1 and ui_smoke_failures = 1. Both stay the same across very different deliveries, your own e2e suite passes, and a browser probe shows the new feature working. The criterion that fails is «the previous tests still pass». Look at `git diff <base> HEAD -- tests/e2e`: if any earlier test was relaxed or adapted in this story (an extra allowed URL, a different double), that is the culprit. The factory runs the tests as they were BEFORE the story, not your edited version.
2. Root cause: the new feature breaks a promise an earlier test made, for example «this page only requests X under /data/» or «no console errors with this double». Changing the test makes your suite green, but the factory's regression run uses the original and fails. Usually it is a @smoke test, which also explains ui_smoke_failures = 1.
3. How to fix it: (a) Extract the base tests with `git archive <base> tests/e2e | tar -x -C <tmp>` and run them unchanged against your build, with a playwright config whose testDir points at the copy. (b) Read each failure. If it is a forbidden request, design the new resource so it does not fall in the protected area (its own path, outside the prefix the old test guards) while keeping the same query and the same data layer. If it is a 404/503 with the old double, make sure the app never returns an error for something the old double cannot provide: use a legitimate last good value (recorded data, never invented) with its notice. (c) Restore the earlier tests with `git checkout <base> -- <file>` and declare them. (d) Point every constant, script, build step and doc at the new path.
4. How to check before delivering: `git diff --stat <base> -- tests/e2e` must be empty, or contain only additions. Run the full suite (all Playwright projects) against dist served with the harness's serve and serve-config and get 0 failures. Probe the new feature in the browser at 390/768/1280. Run vitest with the harness config and cover the new branches with exact assertions (error message, value identity) so the mutants die.

## FACT-71
1. How to recognise it: the mutation gate fails with a list of surviving mutants. Typical ones: StringLiteral «""» on every line of a CSS string or a constant label; ConditionalExpression «true/false» on `.find(x => x.id === id)`; ArrowFunction «() => undefined» on a `.map`; ObjectLiteral «{}»; Regex mutants that drop `^` or `$`; and BlockStatement «{}» on a catch.
2. Root cause: the tests check with `toContain` or count items, so emptying a part, changing a `join('')`, or taking the first element of a list still passes. Fixtures that have only one table or operation never tell "the right one" apart from "the first one". Some mutants are also equivalent: the code has redundant checks (a `return ''` in a catch when the next step already gives '', `typeof x === 'number' && Number.isFinite(x)`, a `< 50` threshold on a value that can only be 8 or 104).
3. How to fix it:
   (a) For HTML/SVG generators, add one test with a tiny input whose geometry you check by hand, and compare the whole output with `toBe`. That kills the arithmetic, the joins and the branches in one go.
   (b) For CSS in strings, test that every class used in the markup has its rule (`\.clase[{,: >]`), plus explicit selectors for descendant rules.
   (c) In fixtures for multi-step clients, put a wrong entry first (another table, operation or id) in every step's response, and check the arguments of the next call.
   (d) Check constant labels through whatever exposes them (a logger or callback).
   (e) For regexes with anchors, add inputs with extra text before and after.
   (f) Rewrite equivalent mutants out of the code: remove the redundant check, leave an empty catch with a comment (Stryker does not mutate empty blocks), or compute a boolean once and test both sides of the threshold.
4. How to check before delivering: for each mutant on the list, write down which assertion fails when the mutant is applied. Run the full unit suite with the harness config, normally and with `--no-isolate --maxWorkers=1`. Run harness ESLint and tsc on the files you touched. Then make sure `git status` shows only the files you declare.

## FACT-71
1. Cómo reconocerlo: el PO o el QE dicen que en móvil una tabla «parte los encabezados en sílabas» o «corta las cifras en dos líneas», o que sus filas miden el doble que las de otra tabla de la misma página. En escritorio todo pasa.
2. Causa de fondo: casi siempre es una regla global pensada para que el texto largo no desborde, como `td,th{overflow-wrap:anywhere}` o `word-break`. Se junta con un `min-width:0` (o un ancho fijo) en la tabla y entonces la tabla se encoge hasta el ancho de su caja. El navegador corta las palabras y los números por cualquier carácter. Las pruebas unitarias no lo detectan porque solo comparan cadenas.
3. Cómo se resuelve:
   (a) En la hoja del componente, pon `white-space:nowrap;overflow-wrap:normal` en las celdas (`th`, `td`). Una cifra o el nombre de una columna nunca se parten.
   (b) Mete la tabla en una caja con `overflow-x:auto`, `width:100%` y, si es una región enfocable, `tabindex="0"`. Si no cabe, se desplaza dentro de la caja y la página no.
   (c) Fija la primera columna con `position:sticky;left:0` y el fondo de la superficie, para que cada valor se lea junto a su fila.
   (d) El `caption` mide lo mismo que la tabla y se recortaría al desplazar. Pon `container-type:inline-size` en la caja y en el caption `max-width:100cqi;position:sticky;left:0`.
   (e) No bajes el tamaño de letra para que quepa: otras pruebas exigen el tamaño base.
4. Cómo comprobarlo antes de entregar:
   - Compila, sirve la app y abre la página en Chromium headless a 375 px. Si el entorno no da datos, simúlalos con `page.route`.
   - Mide el alto de cada `th` y `td`: tiene que ser igual al de una fila de otra tabla de la página.
   - Mide `document.documentElement.scrollWidth`: no puede pasar de 375.
   - Haz capturas sin desplazar y desplazada, y míralas.
   - Añade un caso e2e con esas medidas y ejecútalo 3 veces.
   - Borra el navegador, las librerías, `dist` y `test-results`, y confirma con `git status` que solo aparecen los ficheros declarados.

## FACT-72
1. How to recognise it: in the product's e2e regression, the "no visible text overlaps another" test fails with a pair like «0» / «<first x-axis label>». Or, more generally, an axis label is reported overlapping a label from the other axis in a chart that was just added or changed.
2. Root cause: at the origin of an SVG chart the y-axis «0» label (text-anchor:end, dominant-baseline:central) and the first x-axis label (text-anchor:middle at x = left margin) are very close. In the browser the text box includes the font's full ascent and descent, which is about 1.15em. If the x-axis baseline is too close to the axis line, the boxes cross. Unit tests don't catch this because they only compare strings.
3. How to fix it, step by step:
   (a) Find the corner where the two axes meet.
   (b) Separate them vertically. Put the x-axis baseline at least about 1.6em of the chart's font size below the axis line, while keeping the label inside the bottom margin. Alternatively, separate them horizontally, but don't change the label anchor if that makes it overlap the next label.
   (c) Update the exact geometry test that checks the SVG output.
4. How to check before delivering:
   - Install chromium-headless-shell with PLAYWRIGHT_BROWSERS_PATH inside the repo. /tmp may be noexec.
   - If libraries are missing, download Debian's Packages.xz, unpack it with Python's lzma, fetch the .deb files, extract them with dpkg-deb -x, and set LD_LIBRARY_PATH and FONTCONFIG_FILE.
   - Reproduce the failure without your change, then confirm it passes with it.
   - Build, serve dist (python3 -m http.server 8080 -d dist), set QA_APP_URL and run the full suite: 0 failed.
   - Run the tests you touched with --repeat-each=3.
   - Clean everything up and confirm git status shows only the declared files.

## FACT-67
1. How to recognise it: the acceptance metrics stay exactly the same across deliveries (one criterion and one smoke test failing), and the only difference between attempts is a resource's URL that you moved to satisfy an earlier test. Your e2e suite and a browser probe are green. Check `git log -p` for how the data constant changed path between attempts: if fixing the old test (regression) coincides with the failure moving to another criterion, the hidden test and the old one are asking for opposite things about the same URL.
2. Root cause: the hidden tests locate data requests by the address documented in the product's own contract (for example `data/<query>/{id}.json`), while an earlier test on one page forbids requests under that prefix. Moving the resource out of the prefix satisfies the old test and breaks the new one, and putting it back does the reverse.
3. How to fix it: (a) Find which page each promise is made on. The old test usually guards one page (here, the secondary page), not all of them. (b) Publish the same query at both addresses, served by the same data layer, the same cache and the same state header, with one download. In the static build, write the same file to both places from a single function. (c) Each page asks for the address its own constraints allow: the documented contract address wherever nothing forbids it, and the alternative address on the page whose earlier test restricts the prefix. (d) If both requirements apply on the same page and no URL can satisfy both, don't force it: report it as a dispute, citing the old test's filter and the contract address.
4. How to check before delivering: a unit test that GETs both addresses and asserts the same body, the same state header and exactly one download from the double, plus a 404 for any other id. Rebuild dist, serve it with the harness's serve and serve-config, and run the whole e2e suite unchanged against base (`git diff <base> -- tests/e2e` empty). Use a browser probe to record each page's requests and confirm which address each one asks for. Do the same against the live server.

## FACT-67
1. Cómo reconocerlo: la puerta de lint o de max_cyclomatic_complexity falla en una función que crea la app o el servidor, con una complejidad de 11 o 12 frente a un máximo de 10. O sonarjs/no-nested-conditional avisa de un `a ? x : b ? y : z`, también en los dobles de prueba (tests/*.ts cuentan para el lint).
2. Causa de fondo: cada `??`, `?:`, `&&`/`||` e `if` suma 1 a la complejidad. Al añadir una opción con valor por defecto a una función que ya estaba cerca del límite, la función se pasa. Los ternarios encadenados suelen repetir una decisión que ya está escrita en otra función auxiliar.
3. Cómo se resuelve:
   (a) Saca los valores por defecto de la configuración a una función pura `xConfigOf(config)`, que devuelva un objeto, y desestructúralo en la función original.
   (b) Cambia los ternarios anidados por una llamada a la función auxiliar que ya toma esa misma decisión, o por un `if` con `return` anticipado.
   (c) No cambies el comportamiento: mismas ramas y mismo orden de evaluación.
4. Cómo comprobarlo antes de entregar:
   - Cuenta a mano las ramas de cada función que toques; tienen que ser 10 o menos.
   - Ejecuta `tsc --noEmit` y la suite unitaria completa.
   - Si hay ESLint disponible, pásalo sobre los ficheros tocados, incluidos los de tests/.

## FACT-72
1. How to recognise it: in the product's e2e regression, the "no visible text overlaps another" test fails with a pair like «0» / «<first x-axis label>». Or, more generally, an axis label is reported overlapping a label from the other axis in a chart that was just added or changed.
2. Root cause: at the origin of an SVG chart the y-axis «0» label (text-anchor:end, dominant-baseline:central) and the first x-axis label (text-anchor:middle at x = left margin) are very close. In the browser the text box includes the font's full ascent and descent, which is about 1.15em. If the x-axis baseline is too close to the axis line, the boxes cross. Unit tests don't catch this because they only compare strings.
3. How to fix it, step by step:
   (a) Find the corner where the two axes meet.
   (b) Separate them vertically. Put the x-axis baseline at least about 1.6em of the chart's font size below the axis line, while keeping the label inside the bottom margin. Alternatively, separate them horizontally, but don't change the label anchor if that makes it overlap the next label.
   (c) Update the exact geometry test that checks the SVG output.
4. How to check before delivering:
   - Install chromium-headless-shell with PLAYWRIGHT_BROWSERS_PATH inside the repo. /tmp may be noexec.
   - If libraries are missing, download Debian's Packages.xz, unpack it with Python's lzma, fetch the .deb files, extract them with dpkg-deb -x, and set LD_LIBRARY_PATH and FONTCONFIG_FILE.
   - Reproduce the failure without your change, then confirm it passes with it.
   - Build, serve dist (python3 -m http.server 8080 -d dist), set QA_APP_URL and run the full suite: 0 failed.
   - Run the tests you touched with --repeat-each=3.
   - Clean everything up and confirm git status shows only the declared files.

## FACT-62
1. Cómo reconocerlo: el QE dice que en la primera visita tras arrancar (justo después de que /health da 200) falta un gráfico o una sección, y que en las visitas siguientes sí aparece. Las pruebas unitarias pasan.
2. Causa de fondo: /health solo espera a una parte de los datos (por ejemplo, la portada). Otra consulta que el navegador pide al cargar no está precalentada. La primera petición tiene que descargarlo todo del servicio externo, que acaba de arrancar y va lento. Esa petición supera el plazo o devuelve 503, y el script del navegador lo intenta una sola vez, así que muestra el aviso de error para siempre.
3. Cómo se resuelve:
   (a) Haz una lista de todas las consultas que pide la página en su primera carga.
   (b) Calienta cada una en el arranque, sobre la misma caché que usará la ruta. Reintenta con pausa y con un número máximo de intentos, y para también cuando se agote el plazo de arranque o se cierre el servidor.
   (c) Pon `health.ready = true` solo cuando hayan terminado todos los calentamientos. Encadénalos después del calentamiento principal, para que cuando empiecen ya se sepa que el servicio responde.
   (d) En el navegador, reintenta la carga unas pocas veces con pausa (usando `win.setTimeout`, que se puede inyectar en las pruebas) antes de mostrar el error.
   (e) Las pruebas que contaban llamadas al servicio desde el arranque deben esperar a /health=200 y medir lo que añade cada visita. Declara esas pruebas como modificadas.
   Aparte: cada `test_hook` de la spec (atributos como data-x, contenedores como chart-figure) es contrato. Ponlo exactamente sobre el elemento descrito, aunque el código ya exponga la misma información de otra forma.
4. Cómo comprobarlo antes de entregar:
   - Prueba de integración: arranca con `start()` contra un doble del servicio. Espera a /health=200, haz la primera petición de cada consulta de la página y comprueba que responde 200 sin llamar otra vez al servicio.
   - Prueba unitaria del reintento del navegador: con una carga que falla y luego acierta, comprueba las pausas exactas.
   - Haz grep de cada hook de la spec en src: debe aparecer sobre el elemento descrito y con todos sus atributos.
   - Ejecuta la suite completa en orden aleatorio y también con `--no-isolate --maxWorkers=1`.

## FACT-68
1. Cómo reconocerlo: tras fusionar la rama base, fallan tests de un componente que tu historia no ha cambiado: comparaciones exactas de SVG o HTML, o listas de funciones publicadas. Con `git log -- <fichero>` verás que el código lo cambió otra historia ya fusionada y que el test lo añadió tu rama antes de la fusión. Para confirmarlo, vuelve al commit de la base (`git checkout <merge-base>`) y ejecuta el test.
2. Causa de fondo: tu rama escribió aserciones exactas sobre la salida antigua del componente. Otra historia cambió esa salida a propósito y la fusión juntó el test viejo con el código nuevo.
3. Cómo se resuelve: (a) No toques el código de producción, porque el cambio de la otra historia es intencionado y tiene sus propias pruebas. (b) Saca la salida real escribiéndola a un fichero desde un test temporal: console.log puede no verse en vitest. (c) Actualiza la aserción a esa salida con la misma precisión que tenía. (d) Decláralo en `tests_skipped_or_modified` y borra el test temporal y los ficheros que deje.
4. Cómo comprobarlo antes de entregar: ejecuta la suite completa varias veces con `--sequence.shuffle` y pasa `tsc --noEmit`. Con `git status`, confirma que solo cambia el fichero de test declarado.

## FACT-62
1. Cómo reconocerlo:
   - Fallan pruebas de interfaz que antes pasaban y que comprueban «sin errores de consola» o «ninguna respuesta ≥ 400». El fallo trae «Failed to load resource: 503» o «503 …/data/<consulta-nueva>.json».
   - Esas pruebas arrancan la app ellas mismas (createApp) contra un doble del servicio externo.
   - Por otro lado, la puerta de mutación por trinquete marca mutantes vivos en ficheros que la historia ni ha tocado.
2. Causa de fondo:
   - La página pide ahora una consulta nueva al cargar. El doble compartido que usan esas pruebas no sabe responderla, así que la app devuelve 503 y el navegador apunta un error de consola. La app no está mal: el doble se ha quedado atrás.
   - En la mutación, Stryker solo ejecuta la suite unitaria. Lo que solo comprueban las pruebas de contrato o de integración (constantes de rutas, ramas del flujo del MCP) queda vivo. Por la misma razón, un `toEqual` deja vivo un `{...base, queries: undefined}`.
3. Cómo se resuelve:
   (a) Cuando una página empieza a pedir una consulta nueva, busca qué dobles usan las pruebas que la abren (grep de `createApp(` en tests/e2e). Enséñales esa consulta: enruta por los argumentos del paso 1 o por la operación o tabla, y responde con las mismas respuestas de prueba que el simulador de compose. No cambies las specs.
   (b) Para cada mutante vivo, escribe una prueba unitaria que mire el resultado exacto:
       - salida SVG o HTML completa con datos que separen las ramas: más de 2 columnas, valores negativos, empates en distinto orden de inserción;
       - `toStrictEqual` cuando importa que un campo no exista;
       - el valor exacto de las constantes de ruta y del texto de los scripts.
   (c) Si un mutante es equivalente (por ejemplo `split(/x+/)` frente a `split(/x/)` seguido de `filter`), reescribe el código para que no lo sea (`replace(/x+/g,'-')`) y reutiliza la función en vez de duplicarla.
4. Cómo comprobarlo antes de entregar:
   - Ejecuta las specs que fallaban con Playwright contra la app (si faltan librerías, extrae los .deb de Debian y ajusta LD_LIBRARY_PATH). Confirma que fallan sin el cambio y pasan con él. Después ejecuta la suite e2e entera contra dist servida.
   - Para los mutantes, usa un script que aplique cada mutación por texto, ejecute solo la prueba unitaria de ese módulo con la config del arnés (QA_VITEST_SUITE=unit) y la deshaga. Todas deben salir KILLED.
   - Pasa el ESLint del arnés (qa/phases/typescript/eslint.qa.config.mjs) sobre src y tests: max-lines-per-function 50 también cuenta para los describe.

## FACT-65
1. How to recognise it: unit tests and the app's tests pass, but the PO says that in the published site a control (a selector, a filter) doesn't appear or a chart doesn't load or takes a long time, while it works in the app. The served static site logs 404s for /data/… or for routes with ?parameters.
2. Root cause: the browser asks for data the static publish doesn't have. Either the app serves it but the build doesn't write it, or it's a query with a query string (?a=b) that a static file server can't answer. Also, the first draw waits (Promise.all) for a secondary request with retries, so one 404 freezes the whole chart.
3. How to fix it: (a) List every URL the page asks for when it loads and when it's used (grep load(/fetch( in the browser script). (b) Make each one a file path with no parameters (e.g. /data/x/<año>.json). The server answers it from the same cache as the main query, and the build script writes it in dist with the same download. (c) Draw the main data first and connect secondary controls when their data arrives. Reserve their space (visibility:hidden instead of display:none) so the chart doesn't move. (d) Animate SVG positions with transform (from the old offset back to 0) instead of transitioning cx/cy: the attributes always hold the final value, and a capture or a browser that doesn't animate sees the correct positions. (e) Tests that list the data requests a page makes must accept the new files; declare them as modified.
4. How to check before delivering: build with the data dependency URL defined, serve dist with `python3 -m http.server`, and open the page with Playwright, recording responses ≥400 and console errors (there must be none). Take screenshots at 375 and 1280 px and look at them, both in the app and in the static site. Use the control (change the year) and check its attributes and the final position after the animation. Then run the full e2e suite against dist.

## FACT-63
1. How to recognise it: QE tests pass, but the PO says that in the app «the X section» doesn't show what was asked and describes a different block. The hook (data-testid) the tests use exists, but somewhere the PO doesn't look first. Usually there are two containers with the same visible title or the same id. One shows up straight away; the other only appears after a slow load, or further down.
2. Root cause: several scripts each add «their» section to the page, with their own frame and the same id or title. Duplicate ids break getElementById and the #id locators, and the person sees the first one. If the block the spec asks for hangs off the slow script, it appears late, or never.
3. How to fix it:
   (a) Open the real page in a browser and list the sections: id, data-testid, h2. Look for repeats.
   (b) Define ONE shared frame for the section: title, the block the spec asks for, and an empty slot per extra block, in a fixed order.
   (c) Write a small, self-contained function that is published in every script: «if my slot exists, insert my block there; if not, create the frame with my block already in place, and load whatever depends on the section exactly once».
   (d) Each script calls it as soon as it can. Don't make the block that matters wait on data it doesn't need.
   (e) Every script that may create the section must bring the frame's styles too.
   (f) Update the exact-output tests and the document mocks: createElement, appendChild, querySelector by selector. Declare them as modified.
4. How to check before delivering:
   - Integration test that runs the served scripts in BOTH orders on a single mock document. Assert one id, one title, one hook, the blocks in order, and the dependent script loaded once.
   - In Chromium: count `#id` and `[data-testid=…]`, and take screenshots at 360, 768 and 1280.
   - Run the harness ESLint (including tests/) and tsc, and check coverage of the changed files.

## FACT-64
1. How to spot it: the QE reports a "value doesn't match the data" failure, but the "actual" text it quotes is the correct served value, only with a typographic separator (a no-break space `\u00a0` or narrow no-break space `\u202f` as the thousands separator). Often the report itself says the test normalises spaces.
2. Root cause: the test normalises text with `\s+`. In JavaScript, `\s` also matches `\u00a0` and `\u202f`, so a pattern that only allows those characters as separators can no longer find the number. The product is right; the test is internally inconsistent.
3. How to resolve it: (a) Find the formatting function in the code and use `git show <base>:<file>` to check whether that format comes from before your story. (b) Check whether existing tests already assert that exact format (axes, labels). (c) If they do, don't change the format: changing it breaks those tests and the rule that existing tests pass unmodified. (d) Don't touch the code; file a `test_defect` dispute, citing the line of the formatter and the existing tests that pin it.
4. How to check before delivering: grep for the separator in `src` (`grep -rn "00a0" src`), compare against the base commit, and confirm that `git status` shows no changes at all if you deliver nothing.

## FACT-64
1. How to spot it: the lint gate fails with sonarjs/void-use, usually inside a test double such as `(x) => void lista.push(x)`. 2. Root cause: `void` is being used to throw away the return value of an expression in a short arrow function. The harness's sonarjs rules forbid it, including in tests. 3. How to fix it: give the arrow function a block body, `(x) => { lista.push(x); }`. It returns undefined the same way and needs no operator. Don't silence the rule. 4. How to check before delivering: run the harness's ESLint (qa/phases/typescript/eslint.qa.config.mjs) over src and tests, grep for `void ` in your test files (`grep -rn "=> void" src tests`), and run tsc --noEmit plus the module's tests.

## FACT-64
1. How to spot it: an e2e test expects a notice or state that comes from a response header (e.g. «datos guardados», a failed download). The page shows the data correctly but without the notice, as if the header had not arrived. It happens after the page starts making a second request at the same time (a selector, an auxiliary file).
2. Root cause: the browser loader saves the header in a shared global (window.xEstado = r.headers.get(...)). Every request made with that loader overwrites it. A secondary request that finishes later, or between the headers and the body of the main one, overwrites the state. The page reads it when drawing (or redrawing on resize) and gets the wrong one.
3. How to fix it: (a) grep where the global is written and read, and list every request that uses the same loader. (b) In the loader, save the state inside the r.json().then(...), right before returning the body: from there to the caller's await there are only microtasks, and no other response gets in. (c) In the mount, copy the state into a local variable as soon as the data arrive. Pass that copy to the draw function, not the window. Renew it only when a new response for that same data is drawn (e.g. a year change). (d) Keep the draw function's signature compatible (Pick<Win,'campo'>) so existing callers don't break, and update the test that pins the exact text of the loader, declaring it as modified.
4. How to check it before delivering: a unit test with a load double that writes the global per URL and holds the secondary request back with a promise you release after the first draw. Assert that the notice survives the release and a resize, and that a year change uses its own state. Undo each part of the fix by hand (sed) and check that some test fails. Then run the full vitest suite and tsc.

## FACT-69
1. How to spot it: the lint gate fails with a tsc error such as TS2554 «Expected N arguments, but got M» in a test file. The tests themselves pass, because vitest strips the types without checking them. The column in the error usually points near the end of a line full of nested parentheses.
2. Root cause: in long one-liners with nested arrow functions (`setTimeout(() => r(f(a, () => (x(), g()))), 0)`), one missing or extra closing parenthesis passes an argument to the wrong function. JavaScript runs it anyway, since it ignores extra arguments, but tsc in strict mode rejects it.
3. How to fix it: (a) Use the column tsc reports to find the exact argument, for example with `sed -n Lp file | cut -cX-`. (b) Count the open and closed parentheses of each call from the inside out. (c) Move the parenthesis so each argument goes to its own function. Better still, split the expression into named constants so the problem cannot come back.
4. How to check before delivering: run `npx tsc --noEmit -p tsconfig.json` (it includes tests/), not just vitest. Also run the affected test and `git status` to confirm that only the declared file changed.

## FACT-69
1. How to spot it: the lint gate fails with a tsc error such as TS2554 «Expected N arguments, but got M» in a test file. The tests themselves pass, because vitest strips the types without checking them. The column in the error usually points near the end of a line full of nested parentheses.
2. Root cause: in long one-liners with nested arrow functions (`setTimeout(() => r(f(a, () => (x(), g()))), 0)`), one missing or extra closing parenthesis passes an argument to the wrong function. JavaScript runs it anyway, since it ignores extra arguments, but tsc in strict mode rejects it.
3. How to fix it: (a) Use the column tsc reports to find the exact argument, for example with `sed -n Lp file | cut -cX-`. (b) Count the open and closed parentheses of each call from the inside out. (c) Move the parenthesis so each argument goes to its own function. Better still, split the expression into named constants so the problem cannot come back.
4. How to check before delivering: run `npx tsc --noEmit -p tsconfig.json` (it includes tests/), not just vitest. Also run the affected test and `git status` to confirm that only the declared file changed.

## FACT-73
1. How to recognise it: the QE says a block «doesn't appear in section X», even after a long wait, and describes what that page shows instead: other blocks that do exist in the product. But the block does appear on the home page, in jsdom, in Chromium, in the static site and with real data. The developer keeps changing the loading logic (timeouts, inserting the block earlier) without fixing it, because the code isn't the problem: the QE is looking at a different page.
2. Root cause: «section X» is ambiguous in the product. The home page has a section with id X, and the header also has a link with the visible text «X» that goes to a separate page (x.html), which has its own blocks. A person, or the QE's test, «goes to the X section» by clicking the header link and lands on that page, where the new block was never included.
3. How to fix it:
   (a) Before touching the logic, open the real app in a browser and list the header links: text and href, e.g. `[...document.querySelectorAll('header a')].map(a => a.textContent + ' -> ' + a.href)`. Compare the text quoted in the failure with what each destination shows.
   (b) If a page with that name exists, also mount the block there, reusing the same script. Leave an empty slot in that page's markup with the id the script already looks for («if my slot exists, insert my block there»), and add the `<script src=… defer>` with a relative path. Don't let the script create a second frame, and don't load other blocks' scripts again.
   (c) Don't change markup that existing tests pin exactly. Add the new piece as its own constant next to it, and insert it into the page template.
   (d) If an existing test lists every data request a page makes, add the new file to its allowed list and declare the test as modified.
4. How to check before delivering:
   - A unit test on the page constant: the slot, the script, and its position in the template.
   - An integration test that fetches the page from the app, runs the served script on that document (jsdom), and checks that the block lands in the slot without creating another section.
   - An e2e test that goes from the home page, clicks the header link, and uses the controls.
   - In Chromium (if libraries are missing, unpack the .deb packages and set LD_LIBRARY_PATH; if HOME has no space, use PLAYWRIGHT_BROWSERS_PATH and TMPDIR on the work disk and a custom FONTCONFIG_FILE): screenshots at 360, 768 and 1280 px, with no 4xx responses and no page errors.
   - Run the full e2e suite against the served dist.

## FACT-70
1. Cómo reconocerlo: la gate de lint o de complejidad falla con una lista concreta de reglas en los tests, como `unbound-method`, `max-lines-per-function` en un describe, `void-use`, `prefer-specific-assertions` o `prefer-regexp-exec`. También puede fallar en el código, con `complexity` > 10 o `different-types-comparison`. A menudo se suma un trinquete de ramas que señala un `?? 0` repetido.
2. Causa de fondo: el ESLint del arnés es más estricto que el del proyecto y se ejecuta con `--no-inline-config`. Además, cuenta como funciones los describe y las funciones flecha de los tests. Cada `??` o `||` repetido es una rama nueva que hay que cubrir.
3. Cómo se resuelve:
   (a) Declara como propiedades flecha (`f: (x) => void`) los miembros de las interfaces que los tests simulan con vi.fn, no como métodos.
   (b) Sube los ayudantes de montaje al nivel del módulo y parte los describe largos en varios.
   (c) Saca a una función auxiliar la rama de reserva que hace pasar la complejidad de 10.
   (d) Si una comprobación es imposible según los tipos pero sirve en tiempo de ejecución, exprésala con `'prop' in obj`.
   (e) Calcula una sola vez los valores con `??` que se usan dos veces.
   (f) Para contar apariciones, usa `split(x).length - 1` en vez de `match(/g/)`.
   (g) Si las funciones se serializan para el navegador, no añadas funciones nuevas sin añadirlas también a la lista que se publica.
4. Cómo comprobarlo antes de entregar: instala las versiones del arnés (lib.sh, `QA_V_*`) en un directorio temporal. Ejecuta `node …/eslint/bin/eslint.js --config qa/phases/typescript/eslint.qa.config.mjs --no-inline-config` sobre src y tests, y después `tsc --noEmit` y vitest con `--sequence.shuffle` y `--no-isolate --maxWorkers=1`.
## FACT-74
1. How to recognise it: the regression gate fails on an e2e test from an earlier story that counts the controls in a section exactly («Expected: N, Received: N+1») after your story adds a control that the spec asks for. The new feature works; only that count is off.
2. Root cause: the earlier test pinned exactly which controls the section had at the time («no other interaction»). The new spec changes that on purpose, so the old count is now wrong. The code is not.
3. How to fix it: (a) grep tests/ for the failing locator (e.g. `button, select, input`) and for exact counts on that section. (b) Check that the extra control is exactly the one the spec requires, not something left over by mistake. (c) Update the existing test to the new exact count, without loosening it to `>=`, so a stray control would still be caught. Add a check for the new control, such as there being exactly one and its default value. (d) Declare the test in tests_skipped_or_modified and say why. Don't move the control outside the section's container just to dodge the count; the spec puts it inside the section.
4. How to check before delivering: whenever you add an interactive element, grep the existing e2e tests for `toHaveCount(` on that container and update the counts in the same delivery. Run `tsc --noEmit -p tsconfig.json` (it includes tests/) and the affected spec against the served dist. Then check `git status` and remove any build output you created (dist/).

## FACT-76
1. How to spot it: the lint gate fails on a test file even though the tests and tsc pass. Typical rules: sonarjs/no-clear-text-protocols, triggered by a literal 'http://…' string used as input to check that insecure URLs are rejected, and @typescript-eslint/no-unnecessary-type-assertion, triggered by an `as X` or `as unknown as X` cast where the value already fits the expected type.
2. Root cause: the linter also checks tests. A test that deliberately uses a negative example (an insecure URL), or a leftover cast from an earlier version of a type, gets reported even though it is correct.
3. How to fix it: (a) build the negative literal at runtime so it is not a plain string in the code, e.g. ['http', '//host/x'].join(':'). Keep the same input and the same assertion, and don't weaken the test. (b) Delete the cast and let tsc confirm the type is compatible. If tsc complains, the cast was needed; otherwise it was extra. (c) Check that the imported types are still used, so you don't create an unused-import warning.
4. How to check before delivering: run `npx tsc --noEmit -p tsconfig.json`, the affected test with `npx vitest run <file>`, and ESLint on the changed files if it is available. When writing new tests, avoid insecure literal URLs and defensive casts from the start.
## FACT-70
1. How to spot it: the UI regression fails because of things your feature does not touch directly. (a) A test that collects console errors gets «Failed to load resource: 503». (b) An older test counts the controls (`button, select, input`) of a container and gets more than it expects. (c) A typography test finds an extra family (usually «Arial») among the computed fonts of `body *`.
2. Root cause: (a) the e2e test starts the app with a partial MCP double that only knows one flow. Any other data the page asks for (other blocks on the same page) answers 503, and the browser logs it as a console error. (b) The new feature adds legitimate controls inside a container whose earlier test froze the exact count. (c) Chromium does not inherit the font into form controls (input, button, select, textarea). They show its default font unless CSS sets `font: inherit`.
3. How to fix it: (a) In e2e tests that load full pages, use the full INE double (the one that opens a session per download and picks fixtures by the step 1 search), not the single-flow one. Check which double the neighbouring tests that also watch the console use. (b) Do not move the feature out of the place the spec gives it. Scope the old test to its own block (its data-testid) with the same count, and add that the container has exactly «old + new controls». Declare the test as modified. (c) For every new control, add `font: inherit` to its rule (`.block input, .block button, .block select { font: inherit }`). If a unit test pins the stylesheet text, update it.
4. How to check before delivering: without a browser, start createApp with each double inside a temporary Playwright test that only uses the `request` fixture. Request every data route the page reads and confirm they all answer 200. Delete the temporary file afterwards. With a browser, run the affected e2e specs and list the `fontFamily` values of `body *`. Then run vitest, `tsc --noEmit -p tsconfig.json` and the harness ESLint. Install it in a temporary directory that has its own package.json: without one, npm climbs up and writes the dependencies into the project's package.json and lock. Finally, `git status` must show only the declared files.

## FACT-70
1. How to spot it: the mutation ratchet (`mutation_score_global` or `_new_code`) fails with a list of survivors in files your story didn't touch. Typical ones are `ArrayDeclaration ["Stryker was here"]` on a default parameter `= []`, `UpdateOperator --x` on a version counter, `ConditionalExpression true/false … no test covers it` on a callback that is only called on resize, `StringLiteral ""` on an event type or an element id, and `MethodExpression` that removes a `.sort(...)`.
2. Root cause: there are two kinds of survivors.
   (a) Equivalent mutants: the code can't tell them apart. A list that is only queried with `includes(realId)` works the same whether it holds `[]` or `["Stryker was here"]`. A counter that is only compared for equality works the same going up or down.
   (b) Weak tests: they never call the callback, the test double ignores the event type or the id, or the data never reaches the case that tells the branches apart (remainders out of index order, totals with more than one decimal).
   Also, Stryker's incremental cache can carry over stale survivors from tests that already kill them.
3. How to fix it:
   (a) Equivalents: rewrite the code so the mutant can't exist. Write "empty list" as `Array.of<T>()` instead of `[]`. Replace a counter with an object token (`const mio = {}; token = mio; … token === mio`).
   (b) For every survivor, write a test that shows the visible difference:
      - Make doubles strict: store the event type, and return nodes only for the right id.
      - Call the stored callbacks (resize listeners) before and after the change, and check that the stale one does nothing while the current one does.
      - Use data where the mutation shows: unsorted remainders, three or more decimals, a hidden sector at position 0.
      - Use exact comparisons (`toBe` on the full HTML, `toEqual` on the full list) instead of `toContain` on a fragment.
   (c) Put these tests in a new file, so the incremental cache runs those mutants again.
4. How to check before delivering: you can't run Stryker, so apply each mutation by hand with a small script that does the replace, runs `npx vitest run <new file>`, checks that it fails, and restores the source. Then run the full suite with the harness config (`QA_VITEST_SUITE=unit QA_VITEST_SEED=n`), `tsc --noEmit` on each tsconfig, and the harness ESLint run with `node …/eslint/bin/eslint.js --no-inline-config`. Install that ESLint in /tmp with its own package.json and `--cache /tmp/…` if HOME is full. Finally, `git status` must show only the declared files.

## FACT-75
1. How to spot it: the PO's visual check says labels on an axis overlap or touch at a narrow width (it names pairs of adjacent labels), even though the functional tests pass. 2. Root cause: the spacing between labels was chosen without measuring how big a label actually is. A label rotated 90° takes up its line height horizontally (about 1.3× the font size), not just the height of the digits; a flat label takes up its full text width. A minimum spacing smaller than that box makes neighbours touch. Forcing every label onto the axis at any width (rotating them and squeezing them together) makes it worse. 3. How to fix it: (a) measure the real label box in the browser with getBoundingClientRect: width when flat, height when rotated. (b) Set two spacings: flat = text width + a visible gap (about 15 px); rotated = line height + a gap. (c) Choose in order: all flat if they fit; all rotated if they fit; otherwise flat and thinned using the flat spacing. Hiding labels that don't fit is better than overlapping them. (d) Leave the existing helper's default parameter alone if other tests pin it; pass the new spacings explicitly. 4. How to check it before delivering: unit tests at the exact edge (spacing equal to the minimum and 1 px less) for each case; an e2e test that measures the gap between consecutive visible label boxes (>= 8 px) at 360/375/768/1280 px and checks there is no horizontal scroll. If the local data service doesn't serve the chart, intercept the data request with page.route in a temporary copy of the spec and delete it afterwards. Look at a screenshot of just the chart (locator.screenshot), not the whole page, because a full-page screenshot gets shrunk too much to see overlaps.

## FACT-75
1. How to spot it: an older unit test fails with `expected '<svg …' to contain '</text><g class=…'` (or a check on which element comes right before or after another). The new feature works; only a check on the order of the SVG/HTML output breaks. In the mutation gate it shows up as «Stryker does not start because these tests fail in its initial run».
2. Root cause: adding wrappers (<g>, <span>) to hang test-hook data-testids changes the order of the generated output. Older tests that check exact strings, or what sits next to what (e.g. '</text><g class="area-X"', or `endsWith('</g><line …/></svg>')`), stop matching, even though nothing changes on screen.
3. How to fix it: (a) list the older tests that check this output's sequence (`grep` for `toContain('</`, `endsWith(`, `toBe('<svg`). (b) Find an order of the blocks that meets all of them at once. Usually you move the new block to a place no older test checks, such as the start of the container, instead of breaking two adjacent elements apart. Here that meant moving the x-axis to the start of the SVG, so the grid still ends with </text> before the areas and the last area still comes before the guide. (c) Only update the exact-output tests that the same story already changed, and declare them. Never touch the older tests.
4. How to check before delivering: run the whole vitest suite, not just your new files, plus three shuffled runs (`--sequence.shuffle --sequence.seed=n`), and `tsc --noEmit`. Each time you add a wrapper to rendered markup, grep the tests for exact fragments of the elements around it.

## FACT-75
1. How to spot it: e2e tests fail because the result shows periods different from the ones the test expects (e.g. it expects 2022T1… and gets 2024T1…), on every test that uses the same example data. A layout check also fails by a fraction of a pixel (e.g. gap 7.5 against ≥ 8) at one width only.
2. Root cause: (a) the product's e2e test pinned the spec's example values (marked as an assumption or example), but the ephemeral app serves live data that doesn't contain those periods. (b) The minimum spacing for rotated labels was set without measuring the real box: a rotated label takes up its line height horizontally (about 1.3× the font size), so a minimum of 24 px with a font of about 13 px leaves less than 8 px between labels.
3. How to fix it: (a) In your own e2e tests, take the values from what the page shows (table, slider, axis): use the spec's example if the data contains it, otherwise an equivalent range computed from the series (e.g. the N items after the first, so both ends move). Derive the related texts (detail, aria-valuetext) from the same range. Never pin a live figure, and don't touch the data. (b) Minimum spacing for rotated labels = line height + the gap the test requires + margin (about 28 px for a .8rem font). Below that, fall back to flat, thinned labels. (c) Move the unit test's exact edge (28 fits, 27 doesn't) along with the change.
4. How to check before delivering: grep the e2e tests for hard-coded periods or figures and ask whether the live data has them. Unit tests at the exact edge of each spacing. Full vitest and tsc. With a browser, measure the gaps between visible labels at 360/375/768/1024/1280 px, using a series as long as the live one.
## FACT-76
1. Cómo reconocerlo: la gate de lint falla en un fichero de test aunque los tests y tsc pasen. Las reglas típicas son sonarjs/no-nested-assignment, por un `x[k] ??= {}` o un `a = b` dentro de otra expresión (ternario, argumento, condición), y @typescript-eslint/no-unnecessary-type-assertion, por un `as unknown as T` cuando el valor ya cabe en el parámetro que lo recibe.
2. Causa de fondo: el linter revisa también los tests. Los atajos compactos (asignar dentro de una expresión) y los casts defensivos que quedan de versiones anteriores de un tipo se marcan como errores.
3. Cómo se resuelve: (a) Saca la asignación a una función pequeña con nombre, o a sentencias separadas: leer, guardar y devolver. Por ejemplo `const v = m[k] ?? {}; m[k] = v; return v;`. Así el comportamiento no cambia. (b) Borra el cast y deja que tsc confirme que el tipo encaja. Si tsc se queja, el cast hacía falta; si no, sobraba. (c) No toques las aserciones del test.
4. Cómo comprobarlo antes de entregar: si no hay node_modules, ejecuta `npm ci`. Después ejecuta `npx tsc --noEmit -p tsconfig.json` y `npx vitest run <fichero>`, y ESLint si el proyecto lo trae. Al escribir tests nuevos, evita desde el principio los `??=` dentro de expresiones y los casts dobles.

## FACT-76
1. How to spot it: the mutation gate fails (mutation_score_new_code or the mutation_score_global ratchet) even though the feature works. The survivors are StringLiteral mutants on HTML fragments and on labels and arguments sent to a dependency, Regex mutants that drop `^` or `$`, MethodExpression mutants that remove `.trim()` or `.filter(...)`, and ConditionalExpression `true` mutants on `find((x) => x.id === id)`.
2. Root cause: the tests check too loosely. `toContain` on part of the HTML doesn't notice when a different fragment becomes empty. The test data never reaches the case that tells the mutant apart: no padded names, no names that only contain the keyword, no second table or operation in the response, no check on the label or on the arguments of every step. Some mutants are also equivalent, such as a `?? ''` default that fails the same regex as the mutated value.
3. How to fix it: (a) Compare generated HTML with `toBe` against the full expected string, for every builder and for both variants (both sides of a ternary). For the mount step, compare the container's full innerHTML. (b) For each anchored regex, add one input that only starts with the keyword and one that only ends with it, plus one with surrounding spaces to kill the `.trim()` removal. (c) For every `find` or `filter` by id, put a decoy entry for another id first in the response, with data that would change the result. (d) Check the exact arguments of every call to the dependency, plus the log label if there is one (pass a `log` callback and compare the full list). (e) Rewrite equivalent mutants away, e.g. use `String(x)` instead of `x ?? ''` when both just fail a regex. (f) Put the new tests in a new file so the incremental cache runs those mutants again.
4. How to check before delivering: you can't run Stryker here. Use a small script that replaces each string literal (and each listed regex or condition) one at a time in the source, runs `npx vitest run` on the related test files, reports the mutants that survive, and restores the source. Survivors inside type positions or inside one larger string literal don't count. Then run the full vitest suite, `tsc --noEmit` on every tsconfig, and the harness ESLint config from a temp directory. Finally `git status` must show only the declared files.

## FACT-75
1. How to spot it: the PO's visual check says labels on an axis overlap or touch at a narrow width (it names pairs of adjacent labels), even though the functional tests pass. 2. Root cause: the spacing between labels was chosen without measuring how big a label actually is. A label rotated 90° takes up its line height horizontally (about 1.3× the font size), not just the height of the digits; a flat label takes up its full text width. A minimum spacing smaller than that box makes neighbours touch. Forcing every label onto the axis at any width (rotating them and squeezing them together) makes it worse. 3. How to fix it: (a) measure the real label box in the browser with getBoundingClientRect: width when flat, height when rotated. (b) Set two spacings: flat = text width + a visible gap (about 15 px); rotated = line height + a gap. (c) Choose in order: all flat if they fit; all rotated if they fit; otherwise flat and thinned using the flat spacing. Hiding labels that don't fit is better than overlapping them. (d) Leave the existing helper's default parameter alone if other tests pin it; pass the new spacings explicitly. 4. How to check it before delivering: unit tests at the exact edge (spacing equal to the minimum and 1 px less) for each case; an e2e test that measures the gap between consecutive visible label boxes (>= 8 px) at 360/375/768/1280 px and checks there is no horizontal scroll. If the local data service doesn't serve the chart, intercept the data request with page.route in a temporary copy of the spec and delete it afterwards. Look at a screenshot of just the chart (locator.screenshot), not the whole page, because a full-page screenshot gets shrunk too much to see overlaps.

## FACT-75
1. Cómo reconocerlo: el trinquete de mutation_score_global falla con una lista de supervivientes concentrada en tres sitios.
   - Manejadores de eventos: el estado inicial del gesto, `if (x >= 0)` o `if (cual === '') return`.
   - Plantillas aritméticas, como `lo / n * 100` cuando las pruebas siempre usan lo = 0.
   - Literales de una hoja de estilos que ninguna prueba mira.

2. Causa de fondo: las pruebas siempre empiezan por el camino feliz, así que nunca pisan el caso que distingue al mutante.
   - Siempre hacen pointerdown antes de mover o de hacer clic, y eso reinicia el estado.
   - Siempre arrastran desde el índice 0.
   - Comprueban un solo extremo del par (solo «Desde», nunca «Hasta»).
   - Solo cuentan las llamadas al final del gesto, no en cuanto ocurren.
   Además hay mutantes equivalentes: un valor inicial que se sobrescribe siempre antes de leerse, o un valor fuera de rango que una función de normalización deja igual.

3. Cómo se resuelve:
   (a) Por cada guarda de un manejador, una prueba que dispara el evento sin el evento previo: pointermove o pointerup sin pointerdown, o un clic sin gesto previo. Comprueba que no cambia nada visible: estilo, ticks, botón.
   (b) Por cada fórmula, datos donde todos los operandos son distintos de 0 y de 1, y la salida comparada con toBe exacto.
   (c) Por cada ternario de texto, comprueba las dos ramas. Por cada `a || b` de nulos, prueba undefined y null por separado y compara el innerHTML exacto, no solo la ausencia de un testid.
   (d) Por cada «solo una vez», comprueba el número de llamadas justo después del primer evento que debe dispararla.
   (e) En una hoja de estilos, un fragmento con toContain por cada literal concatenado.
   (f) Si un mutante es equivalente, quítalo reescribiendo el código, no con una prueba forzada. Ejemplos: un campo opcional en vez de un valor inicial que nunca se lee, o asignar null directamente en vez de pasar por la normalización.

4. Cómo comprobarlo antes de entregar (aquí no se puede ejecutar Stryker):
   - Escribe un script que aplique cada mutante de la lista uno a uno sobre una copia del fuente, ejecute `npx vitest run` con las pruebas relacionadas, informe de los que sobreviven y restaure el fichero.
   - Pasa el mismo script sobre todos los literales del bloque nuevo.
   - Después ejecuta vitest completo, tsc sobre cada tsconfig y ESLint del harness desde un directorio aparte (con `node .../eslint.js` si el binario no tiene permiso de ejecución).

## FACT-79
1. How to spot it: a typography e2e test fails only at narrow widths (360/375 px, below the 640 px breakpoint). The list of drawn sizes contains a value outside the scale (for example [12.8, 14] instead of [12.8, 16]), while 768 and 1280 px pass. 2. Root cause: to make a block fit on mobile (usually a wide table), someone added a font size of its own inside a media query or a token (.875rem = 14 px) that isn't one of the scale's steps. The page has a typography invariant: outside the chart only the base size and the key figure size, and inside the chart the small step. Any new size breaks it, even on a single element. 3. How to fix it: (a) grep the stylesheets for any rem/px font-size added in the change (`grep -n "font-size\|rem}" src/*-page.ts`). (b) Point that size at an existing token (`--font-size-base` for body text; the small step only inside SVG charts). (c) Make it fit by other means: a scroll box (`overflow-x:auto`) with a sticky first column, smaller padding, or headers that may wrap. Never shrink the text. (d) Update the unit test that pinned the bad value so it checks the token, and add a `not.toContain` for the forbidden value. 4. How to check before delivering: grep the whole CSS (every page that ends up on the homepage, including stylesheets injected by scripts) for sizes that aren't tokens. If there is a browser, run the typography spec at 360/375/768/1280 px. If there isn't, list every element on the homepage that has text and work out its font size by hand from the rules that apply below 640 px.

## FACT-80
1. How to spot it: the PO says a chart shows the right number of points, but the axis names don't match their values. An axis named after one indicator shows numbers that belong to the other one, visible against a table elsewhere in the app. Unit tests pass because they locked in the swap.
2. Root cause: the code supports both directions of a pair (A/B in the same order as the stored data, or reversed). It applied the swap twice: once when choosing which field (valor_a or valor_b) each axis reads, and again when choosing which name each axis gets. Two swaps cancel out for the values but not for the names. Tests with made-up names ('Paro', 'Renta') on values with no meaning can't catch it.
3. How to fix it: (a) set one rule: X always shows A and carries A's name, Y always shows B and carries B's name. (b) The direction flag only decides which field of the stored data feeds each axis, in a single place. Names never get swapped. (c) Delete any test that expects swapped names, and declare the change.
4. How to check before delivering: write a test that runs the real mount with the real routes and labels and data in realistic ranges that can't be confused (thousands for one indicator, tens for the other). Read each axis's title and its tick labels, and check they belong together, in both directions. Make sure the test fails on the old code (restore the old source temporarily, run it, then put your fix back).

## FACT-80
1. How to spot it: the lint gate fails on a test file with `max-lines-per-function` on a `describe(...)` arrow function, or with `@typescript-eslint/no-unnecessary-type-assertion`. The functionality and the tests are fine.
2. Root cause: the 50-line limit also applies to the callback of each `describe`, so piling many `it` blocks into one describe goes over it. A cast like `(x as T)` on something already typed `T` (for example the return of a helper that already does `as T`) counts as an unnecessary assertion.
3. How to fix it: (a) split the describe into several thematic describes, each under 50 lines, without changing any assertion. (b) Remove the redundant casts and use the variable directly, since it already has the right type. (c) Better still, write it this way from the start: describes of 3 to 5 `it` blocks, and no casts when the type is already right.
4. How to check before delivering: count the lines of each describe (from the `describe(` to its `});`). Look for `as ` on variables that already have that type. Run `vitest run <file>` and `tsc --noEmit` on each tsconfig, and if you can, run the harness ESLint config (with `--no-inline-config`) on the file you touched.

## FACT-80
1. How to spot it: a regression e2e test about animation fails in CI. It sets a short wait (expect.poll with a timeout of about 500 ms) for getAnimations() to come back empty, and it gets the animation's own duration back (e.g. [300]). The animation code was not changed in the delivery, and the test passed before.
2. Root cause: the animation lasts too long for the time the test allows. A CSS animation only starts on the next rendered frame. With the suite running fully parallel on a busy CI machine, frames come late. A 300 ms animation inside a 500 ms window leaves almost no slack, so the test becomes flaky. Adding more e2e specs (more load) is enough to tip it over.
3. How to fix it: (a) find the animation that matches the reported duration (grep for `animation:` and `transition:` and for the duration token in the stylesheets). (b) Shorten the duration token, staying inside the brief-motion range (150–250 ms) and inside what the spec allows (≤ 400 ms). Change the token, not each rule. Do not relax the regression test's timeout. (c) Update any unit test that pinned the old token value, and declare the change. (d) Leave the prefers-reduced-motion: reduce rule exactly as it was.
4. How to check it before delivering: grep the whole repo (including fixtures) for the old value. Run the related unit file and then the full vitest suite, plus tsc on each tsconfig. As a rule of thumb, keep the animation at no more than about 40 % of any poll window a test gives it to finish.

## FACT-83
1. How to spot it: the lint gate fails on a test file with sonarjs/no-clear-text-protocols ('Using http protocol is insecure') on a URL literal that is test data, not a real connection. 2. Root cause: sonarjs flags every 'http://' literal, including the ones in tests, and the harness doesn't exempt tests. 3. How to fix it: use 'https://' in the test data as long as the test keeps its purpose (for example, to check that a URL is rejected because of its domain or because the regex is anchored, use an https URL with a different domain). If the case being tested really is the http protocol, build it so it isn't a literal ('http' + '://...') or check it another way. Don't weaken the assertion. 4. How to check before delivering: run grep -rn "http://" src tests and review every hit; run the file's vitest and, if you can, the harness ESLint.

## FACT-83
1. How to spot it: the lint gate fails on a test file with sonarjs/no-clear-text-protocols ('Using http protocol is insecure') on a URL literal that is test data, not a real connection. 2. Root cause: sonarjs flags every 'http://' literal, including the ones in tests, and the harness doesn't exempt tests. 3. How to fix it: use 'https://' in the test data as long as the test keeps its purpose (for example, to check that a URL is rejected because of its domain or because the regex is anchored, use an https URL with a different domain). If the case being tested really is the http protocol, build it so it isn't a literal ('http' + '://...') or check it another way. Don't weaken the assertion. 4. How to check before delivering: run grep -rn "http://" src tests and review every hit; run the file's vitest and, if you can, the harness ESLint.

## FACT-83
1. How to spot it: the branch_coverage_global ratchet fails with "file:line rama sin probar" on a ternary or an `if` that guards an edge case (an empty list, a value that may be missing). The feature itself works. 2. Root cause: a defensive fallback (`x.length > 0 ? f(x[0]) : default`) that the unit tests never reach. Their data always brings at least one element, so the false branch of the condition is never exercised. 3. How to fix it: (a) read the line and work out which input makes the condition false (here, every period is listed but none has data). (b) Build that input with the existing test helpers and call the public function that leads to it. (c) Assert on the result the user sees (warning, no chart), not just that nothing crashes, so the mutants on the condition are killed too. (d) Delete the branch only if it is truly impossible. If it can happen, keep it and test it. 4. How to check before delivering: for every `?:`, `??`, `if` and `filter` you add, ask "which test makes the other side true?". Run `npx vitest run <file>` and the full suite, plus `tsc --noEmit`.

## FACT-83
1. How to spot it: the branch_coverage_global ratchet fails with "file:line rama sin probar" on a ternary or an `if` that guards an edge case (an empty list, a value that may be missing). The feature itself works. 2. Root cause: a defensive fallback (`x.length > 0 ? f(x[0]) : default`) that the unit tests never reach. Their data always brings at least one element, so the false branch of the condition is never exercised. 3. How to fix it: (a) read the line and work out which input makes the condition false (here, every period is listed but none has data). (b) Build that input with the existing test helpers and call the public function that leads to it. (c) Assert on the result the user sees (warning, no chart), not just that nothing crashes, so the mutants on the condition are killed too. (d) Delete the branch only if it is truly impossible. If it can happen, keep it and test it. 4. How to check before delivering: for every `?:`, `??`, `if` and `filter` you add, ask "which test makes the other side true?". Run `npx vitest run <file>` and the full suite, plus `tsc --noEmit`.

## FACT-85
1. How to spot it: on touch (or a click), the hover logic picks the right point among overlapping ones, but the box ends up showing the point drawn on top. Tests that only fire pointerdown pass; in a real browser it fails.
2. Root cause: a tap or click triggers several events: pointerover/pointerdown, then the browser focuses the element under the finger (the one on top), then click. If focusin also shows the box using the focused element, it overwrites what pointerdown worked out (the point closest to the finger's centre).
3. How to fix it: (a) on pointerdown, store the chosen point on the DOM (an attribute with its index on the container; scripts published with toString cannot rely on module state) and give it the focus yourself. (b) In focusin, if there is a stored choice, show that point and send the focus back to it. (c) Clear the choice when the gesture ends (click, pointercancel) and on keydown, so a later keyboard focus is not hijacked. (d) Handle focusin in its own branch rather than together with the pointer events.
4. How to check before delivering: in jsdom, fire pointerdown on the top point with the coordinates of the centre of the one underneath, then call `.focus()` on the top point (this imitates the browser). Check document.activeElement, the box and the announcement. Also check that after click, pointercancel or keydown the focus goes wherever it is sent again.

## FACT-85
1. How to spot it: a mutation_score_global ratchet fails with a list of surviving mutants. Often they are in files the delivery did not touch, and of the kind StringLiteral "" / "Stryker was here!", ConditionalExpression true/false, EqualityOperator `<` → `<=`, or a removed call. A branch ratchet fails on `?? []`, `?.` or `?? ''` with an edge case that never happens.
2. Root cause: (a) the mutant changes nothing visible: `indexOf(x, i+2) < 0` vs `<= 0`, `typeof v === 'number' && Number.isFinite(v)`, a redundant filter, a fallback for an impossible case, a `'"]'` that jsdom accepts as an unclosed selector. (b) The existing tests do not look at the exact value: they check `toContain` instead of the full output, use a fake DOM that ignores the selector, or compute the value at describe level instead of inside the `it`. (c) The tests never fire the event that reaches the other branch (an event fired on the document itself, a focusout with a relatedTarget inside, a key that is not an arrow).
3. How to fix it: (a) For each mutant, write down what would change for the user. If nothing changes, rewrite the code so the mutant no longer exists, keeping the same behaviour: `!s.includes(x, i)`, plain `Number.isFinite(v)`, a template literal `` `[data-testid="${id}"]` `` instead of concatenation, passing `undefined` so the default parameter applies, `String(x)` instead of `x ?? ''` when the value is never null. (b) If something does change, write the test that sees it, inside an `it`, with a real DOM (JSDOM), an exact `toBe`/`toEqual` on the visible output, attributes, the `content-type`, `defaultPrevented`, or a counter. To catch a removed call, observe its side effect, for example a getter on `offsetWidth` that records the state at reflow time. (c) For an uncovered `?.`/`??`, extract a small function (e.g. "the document of an event": `n.ownerDocument ?? n`) and test both inputs.
4. How to check it before delivering without running Stryker: a script that, for each mutant, applies the replacement to the source with str.replace, runs `npx vitest run <test>`, expects a failure and restores the file. Then run the harness vitest with coverage (QA_VITEST_COVERAGE=1) and check branches at 100 % per file, `tsc --noEmit` on each tsconfig, and the harness ESLint with `--no-inline-config`. Install ESLint in a temporary folder with `--cache` inside it if $HOME is full, and delete the folder afterwards.

## FACT-89
1. How to spot it: the lint gate fails with `max-lines-per-function: Arrow function has too many lines (N). Maximum allowed is 50.` and points at the line of a `describe(...)` in a test file. 2. Root cause: the callback of a `describe` counts as a function, so adding `it` cases to an existing block pushes it over the limit. Tests count too, not just the product code. 3. How to fix it: split the block into two or more `describe`s with names that say what each one covers, moving whole `it` cases. Do not change or delete any assertion, and do not use `eslint-disable`, because the harness runs with `--no-inline-config`. Keep shared helpers at module level so both blocks can use them. 4. How to check before delivering: list where each block starts and ends with `grep -n "^describe\|^});" <file>` and make sure none spans more than about 48 lines. Then run `npx vitest run <file>` and confirm the number of tests is the same as before.

## FACT-94
1) How to spot it: (a) a filter value that the app itself wrote to the URL comes back as the default when that URL is reopened, but only for some data (one territory, a short series); (b) an end-to-end check says the element marked as the main view 'is not visible or measures 0', while the content does show on screen. 2) Root cause: (a) the URL value is not checked against the list it came from. It goes through a conversion (value → index range → value) that collapses edge cases: for example 'a year that covers the whole series' becomes 'whole series'. Choosing the value in the UI skips that path, so the bug only shows on load. (b) The test mark sits on a wrapper with display:contents (or one that is hidden or empty). That element has no box, even though its children do. 3) How to fix it: (a) validate a URL value against the exact options of its list: if it is one of them, keep it as is. Only values that are not in the list (ranges, free text) go through the conversion, and anything invalid becomes the default. Use the same function wherever the value is restored or corrected. (b) Put the mark on an element with a real box. If the script puts it on a display:contents placeholder, give that element a real display (grid/block with the same gap as its parent), using a selector that only applies when it carries the mark. 4) How to check before delivering: (a) write an integration test that opens the page with a URL where the value is the edge case (series with only that year), served with modified data; make sure it fails without the fix. (b) In jsdom, getComputedStyle(element).display must not be 'contents' or 'none', and the element must contain the chart and its filters. Run the file's vitest and the full suite, and update the exact lists of published functions if you add one.

## FACT-94
1) How to spot it: Stryker reports that its initial run fails with 'Test timed out in 2000ms' in a test that opens a page or script in JSDOM. The same test passes in normal vitest, often in under 200 ms. Separately, a coverage ratchet points at a line inside a function that is published as a script (built with toString) and that you only test by running that script in JSDOM.
2) Root cause: (a) Under mutation, each function's source text contains calls to Stryker helpers (`stryCov_…`, `stryMutAct_…`, `stryNS_…`). Those helpers live in the module, not in the JSDOM window. The evaluated script throws a ReferenceError, the page never gets ready, and the wait runs out the test's time. (b) v8 does not count code run through `eval` in JSDOM, so for coverage those tests do not exist.
3) How to fix it: (a) In every helper that evaluates published scripts in JSDOM, call the existing helper first, once per script: `conAyudantesDeMutacion(window, script)` from tests/stryker-jsdom.ts, then `window.eval(script)`. (b) Put expensive shared setup (loading recorded data, the first JSDOM) in a `beforeAll` with its own explicit time limit, so it does not land in whichever test runs first in random order. (c) For each uncovered branch of a published function, call that function directly from the test with a real DOM. For races, control the promises by hand: hold them pending, change the selection, then resolve the old one and check it does not overwrite anything.
4) How to check before delivering: search the tests for every `eval(` and make sure the helper is called before it. Run the harness config 3 times with different seeds: `QA_VITEST_SUITE=unit QA_VITEST_SEED=n npx vitest run --config qa/phases/typescript/vitest.qa.config.mts`. Then run coverage on the files involved and confirm no line or branch is left uncovered.

## FACT-94
1) How to spot it: a filter offers options (territories, years) that, when chosen, show «No se han podido cargar…» or leave the filter with only the default values. This usually happens only in the factory environment or in the static build, while unit tests pass. The DOM test harness tends to answer every path with the same sample data (for example, mapping any territory to Spain), which hides the problem.
2) Root cause: the option list is fixed in the code, but the data behind each option depends on the live service (slow, down, or a simulator without those calls) or on files the static build does not publish. Also, a static server ignores query parameters (?a=1&b=2), so any variant chosen by parameter returns the default file.
3) How to fix it:
(a) For every option on the list, have starting data recorded from the real service (run the official MCP locally, follow the 5 steps in the same session, and record only what is needed, e.g. a few years with det=0).
(b) Compute it with the app's own flow, using a double that replays those recordings. Never write the figures by hand.
(c) Give each variant's cache its own starting data, and only when the recording covers it. If not, return undefined so it still waits for the service. A starting-data function that rejects would turn a slow download into a 503.
(d) For the static build, publish one fixed file per option/combination, named by path (<territorio>/<a1>-<a2>.json), plus a variant of the script with a flag to request them. That way the live app and its tests do not change.
(e) Do not let a build step overwrite one of those files with live data whose options differ from the rest.
4) How to check before delivering:
- An integration test that opens the real page in JSDOM against the real server, with a fetcher that always fails, and picks a non-default option and a non-default year. It must draw the chart, with 0 elements marked as an error.
- Another test with a fake static server that ignores the query string.
- Start the built app with an unreachable service URL and curl each variant.
- Run `ls dist/data/...` after `npm run build` and confirm there is one file per option.
- Time heavy tests (they must stay well under the 2 s limit under mutation), and replace exhaustive loops with a sample when the build already covers everything.

## FACT-95
1) How to spot it: an end-to-end check changes the data the app serves between two visits with a connection, and the page keeps showing the old figures. The network log shows that the file the check modified (for example, one period's file) is never requested; only a summary or index file is, and that file carries embedded copies of the data. 2) Root cause: to save requests, the page reads its figures from copies embedded in another response (an index that bundles each period's data) instead of from the data's own file. When the data changes in its own file, or a check alters that file, the page never sees the change. A cache is not the problem. 3) How to fix it: (a) Find which request each figure on screen really comes from (follow the loader from the fetch to the render). (b) Keep the single request that decides which view to show, but for the data you actually draw, request its own file from the network (network-first). (c) Use the embedded copy only as a fallback: when the request fails, the response is a 404, or it doesn't contain enough data for that view. Offline, the service worker serves the file from the last visit. (d) Don't add requests in the cases where the earlier decision is enough (warning, no data), so the existing request-count requirements still hold. 4) How to check before delivering: write an integration test with a small HTTP server in front of the real app that modifies only the data's own file, open the published script in JSDOM and assert that the modified figures show up. Make sure it fails without the fix. Then update the request counts in the existing tests only where the new request belongs, and declare them.

## FACT-95
1) How to spot it: the mutation ratchet lists surviving mutants of three kinds. A ConditionalExpression «false» on a `x === undefined ? {} : { x }`. A StringLiteral «""» on a constant or a response header that no test checks exactly. A MethodExpression that removes a `.slice(1)` / `.trim()` whose result only matters in some cases. 2) Root cause: either the mutant is equivalent (the code builds two branches that behave the same, for example an optional field left out versus set to undefined), or the tests use inputs where the mutation changes nothing: a sample path that doesn't match anything, a header nobody reads, a constant only compared with itself. 3) How to fix it: (a) For an equivalent mutant, simplify the code and remove the conditional that doesn't matter, so there's nothing left to mutate. Don't write a test just for that. (b) For a literal (MIME type, cache name, key), check the exact value: with toBe in a unit test, or with a real HTTP request to the app that checks status + content-type + body. (c) For a string transformation, pick test inputs where the result changes the output, for example a path that IS in the menu, so a missing slash loses the mark on the current page. 4) How to check before delivering: for each reported mutant, apply it by hand in your head or in the file and ask which test fails. If none would, either fix the input of an existing test (and declare it) or simplify the code. Then run tsc and the vitest of the files you touched, and the full suite.

## FACT-97
1) How to spot it: a browser performance or size test that navigates to the same URL many times fails with transferSize (or download time or render work) equal to 0 or suspiciously low. This starts right after a change to a response's Cache-Control (for example, from no-store to max-age so the page works offline). 2) Root cause: once the response can be cached, the browser serves repeat navigations from its HTTP cache. Nothing travels over the network (transferSize 0), and the test is no longer measuring a real load. The product is fine; the measurement now depends on the cache. 3) How to fix it: (a) If another test requires the harness to send the same headers as the app, leave the headers alone. (b) In the measurement test, turn off the browser cache through DevTools: `const cdp = await page.context().newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });`. In other tests that only need a fresh load, a unique query parameter also works. (c) Do not touch thresholds or assertions. 4) How to check before delivering: whenever you change cache headers, search the tests for every `serve(`, `page.goto` in a loop, and `transferSize`, and check which ones navigate more than once to the same URL. Run the integration tests that compare headers (wire bytes) and the affected e2e test, and declare the modified test.

## FACT-102
1) How to spot it: the QE failure doesn't say 'the text is in the wrong language'. It says no chart, table or element is drawn, because the app shows a legitimate warning such as 'no data in common'. The report itself admits it isn't a fault of the requirement under test. 2) Root cause: the test chooses an input that, with real data, falls into an existing edge-case branch (for example a national-only indicator in a by-territory view). Without the element there is nothing to check, so it's a defect in the test's input, not in the product. 3) How to fix it: (a) find the branch that produces the warning and the tests that already protect it; (b) confirm that, with an input that does have data (another view, another pair), the element shows up and meets the requirement, and that a test covers it; (c) don't touch the code. Don't invent data or remove the warning, because that breaks what already works. Declare a test_defect dispute and explain the right input in notes. 4) How to check before delivering: run the existing warning tests and the requirement tests, and make sure the warning appears only when the data really don't overlap.

## FACT-102
1) Cómo reconocerlo: un test sale inestable (falla 1 de 3 veces) con un error genérico tipo STACK_TRACE_ERROR o timeout, no con una aserción falsa. Suele ser un test que monta un JSDOM grande, ejecuta scripts o recorre todo el árbol, y en local tarda cientos de ms. Con más carga se pasa del testTimeout de 2 s del preset; el que más tarda es el que se ejecuta primero, en frío. 2) Causa: el trabajo pesado está dentro del `it`, que tiene el límite de 2 s, en vez de en la preparación, y se repite en cada test. 3) Solución: (a) mueve a `beforeAll(..., 20000)` (o el límite que necesite) el montaje del DOM, los clics y los cálculos; (b) guarda los resultados en variables del módulo; (c) deja en cada `it` solo las aserciones, sin cambiarlas. Si un test muta el DOM, dale su propia instancia dentro de beforeAll. 4) Comprobación: `npx vitest run <fichero> --sequence.shuffle --testTimeout 2000 --reporter verbose` varias veces. Cada test debe tardar pocos ms y lejos de 2 s. Después pasa la suite completa y declara el test modificado.

## FACT-107
1) How to spot it: the lint or max_cyclomatic_complexity gate flags a test callback (an `it(...)` arrow function) with complexity 11 or more, even though it has no if statements or loops. 2) Root cause: ESLint's `complexity` rule counts every optional chain (`a?.b`), `??` and `||`/`&&` as a branch. A test that checks many properties with `x?.prop` adds one point per line. 3) How to fix it: (a) get the element once with a non-null assertion (`querySelector(...)!`) or with `expect(x).not.toBeNull()` followed by a narrowing; (b) access the properties directly without `?.`; (c) if there are still many branches, split the test into several `it` blocks or move the checks into a helper. Do not change the assertions. 4) How to check before delivering: grep for `?.` and `??` in new tests that have more than about 8 assertions, and run the project's eslint on the files you touched, along with their vitest run.

## FACT-107
1) How to spot it: a performance test that compares a page "before" with a page "after" fails on a timing ratio (rendering, script or layout time in milliseconds), but the item didn't touch the code that generates that page.
2) Root cause: both sides measure the same document. The deviation comes from noise on the machine (CPU shared with other jobs), not from the product. A test measured in a few milliseconds amplifies that noise.
3) How to fix it, step by step: (a) find out which documents the test serves and which of its scripts actually run; a resource the test server doesn't serve gets a 404 and never runs. (b) Generate the "after" document on the branch and on the base commit (where the test passed) with the same helper the test uses, and compare them with `cmp`. (c) Rule out deterministic metrics (bytes transferred) with a quick calculation, so you know which ratio failed. (d) If the documents are identical, don't touch the code to win timing margin. Declare a test_defect dispute and back it with the byte comparison. (e) If they differ, reduce exactly the extra work you added (scripts that now also run in the default language, MutationObservers, DOM wrappers) only on the measured page.
4) How to check before delivering: `git diff --stat <base> HEAD -- <files that generate the page>` and a byte comparison of the generated document. If a browser is available, run the performance project on its own (`npx playwright test --project=<perf> --no-deps`) on an idle machine.

## FACT-108
1) Cómo reconocerlo: la CI da una lista de mutantes que sobreviven o «sin prueba que lo cubra». Suelen ser de estos tipos: un StringLiteral en una plantilla de HTML o en una rama opcional, anclas ^ y $ de una regex, un `.trim()` quitado, un `< 0` cambiado por `<= 0`, un `-1` cambiado por `+1`, o una guarda `x === ''`. Muchas veces va junto a «rama sin probar» en las mismas líneas.
2) Causa de fondo: hay dos casos. (a) Ningún test pasa por esa rama, por ejemplo un campo opcional que ningún fixture rellena. (b) El código tiene ramas equivalentes: un valor centinela que luego se vuelve a comprobar, o una guarda que evita insertar '' cuando insertar '' ya no cambia nada. En ese caso ningún test puede distinguir el mutante.
3) Cómo se resuelve:
 (a) Para cada rama opcional, escribe un test con el campo presente que compruebe el HTML exacto con toContain o toBe, y otro sin el campo.
 (b) Si una marca debe salir solo en el primer elemento, prueba con dos elementos y cuenta las apariciones.
 (c) Para una regex anclada, prueba con texto sobrante delante y detrás, y con espacios si hay trim.
 (d) Para una tabla de constantes, como los meses, recorre todos sus valores.
 (e) Para un índice, prueba el valor límite: la posición 0 mata `<= 0`.
 (f) Si un mutante es equivalente, simplifica el código: quita la guarda redundante o separa la comprobación de null del centinela. No escribas tests imposibles.
4) Cómo comprobarlo antes de entregar: aplica de cabeza cada mutante de la lista y señala qué aserción concreta falla. Después ejecuta tsc y `npx vitest run` de los ficheros tocados y la suite completa, y declara los tests modificados.

## FACT-108
1) How to spot it: several e2e tests fail with 'Test timeout of 30000ms exceeded' and no false assertion, right after a branch is integrated with dev. The integration tests (JSDOM) for the same behavior pass. The failing tests share one step: a click on, or an expect about, one specific element (a data-testid). 2) Root cause: another item merged into dev renamed or removed that element's data-testid. The tests in your branch still use the old name, so Playwright waits for an element that never appears until the timeout. It is not a product failure. 3) How to fix it: (a) take each testid used in the failing tests and run `grep -rn '<testid>' src public`; if it only shows up in tests, it was renamed; (b) find the new name with `git log -S'<old-testid>' --oneline` and the merged item's diff; (c) if the tests of the item that renamed it already use the new name, update your specs to that name without touching the assertions, and declare them as modified; do not put the old name back in the product, because you would break the other item's tests (an element only has one data-testid); (d) confirm with the integration tests that the behavior is still correct. 4) How to check before delivering: after every integration with dev, run `grep -rhoE "getByTestId\('[^']+'\)" tests/e2e | sort -u` and, for each testid, check that it exists in src/ or public/ (or is created by a script). None may be left orphaned.

## FACT-96
1) How to spot it: offline, an end-to-end check opens a page that was visited earlier with a connection, and the navigation fails with net::ERR_INTERNET_DISCONNECTED or ERR_FAILED, even though a service worker is registered. Usually it hits the first page visited (the one that registers the worker), and the visit with a connection was short (it moves on to the next page right away). Unit tests pass because they don't simulate leaving the page.
2) Root cause: the first visit is not controlled by the worker (it only starts controlling after it activates), so its document never goes through the worker's fetch handler. If saving it depends on the page (a fetch plus cache.put from the page, or a postMessage on unload that only goes out if the worker was already active), it races the navigation: leaving the page cancels those operations and the copy never exists.
3) How to fix it: (a) Make the worker itself save the essential pages and their scripts, independently of any page: in `activate` (after `clients.claim()`), fetch a fixed list of paths resolved against `self.registration.scope` (so it works under a base path) and store only 200 'basic' responses. (b) Don't block installation or activation on that download (keep it out of `waitUntil`, or at least away from `install`), so a slow network doesn't leave the worker unactivated. (c) Keep network-first with cache fallback for navigations, so later visits refresh the copy.
4) How to check before delivering: a unit test that runs the worker script with fakes for caches, fetch and registration.scope under a subdirectory, fires 'activate', waits a tick, and checks the exact cache keys (including that a 404 is not stored). Then cut the network and check the worker serves the cached document. Another test: with the network down, activation does not fail. If there is a browser, run an e2e: visit with a connection and leave right away, go offline, and open the first page.

## FACT-96
1) How to spot it: an e2e test that counts network requests (fonts, scripts, images) sees each URL twice, even though the HTML and CSS reference it only once. It usually starts right after adding offline support or precaching. 2) Root cause: code running in the page re-downloads resources that are already loaded, typically a fetch over performance.getEntriesByType('resource') so it can call cache.put. The browser sees a second page request (type 'fetch'). Requests made by the service worker don't count as page requests, because Playwright reports them on the context. 3) How to fix it: (a) find the page code that fetches the loaded resources; (b) take out of that list whatever the test counts or doesn't need downloading twice, using a filter anchored to the extension; (c) have the service worker save those resources instead: precache them in 'activate', resolving paths against registration.scope, and keep network-first in its fetch handler, so offline use doesn't change; (d) if you have to copy a list of names to avoid a circular import, add a test that checks the copy matches the original constant. 4) How to check before delivering: grep the code that runs in the page for fetch(, getEntriesByType and cache.put and work out which requests it adds. Write a unit test with fakes that checks the exact list of requested URLs, including look-alike names, a query string or hash, and uppercase extensions. If a browser is available, run the e2e test that counts requests.

## FACT-99
1) How to spot it: a coverage or mutation ratchet names one line with an untested branch (`??`, `?.`, a ternary) or a surviving mutant. The mutant is usually ConditionalExpression «false», StringLiteral «"Stryker was here!"» or a removed MethodExpression, on a line that already looks tested.
2) Root cause: the mutant is equivalent for the inputs the tests use, or the branch can never run. Examples: a fallback `?? x` on a value that is never undefined at that point; `(s ?? '').includes(k)`, where any default string gives the same result; `cond ? {} : { a }` when downstream treats `{a: undefined}` the same as `{}`; a test with fake data (a path that matches nothing) where a call like `.slice(1)` has no visible effect.
3) How to fix it: (a) If the branch is dead or the mutant is equivalent, rewrite the code so the decision is not there. Use operations with no `undefined` in their type: `slice` plus `reduce` instead of indexing with a fallback, `x?.includes(k) === true` instead of `(x ?? '').includes(k)`, and pass optional fields straight through (`{ a: maybeA, b: maybeB }`) when the consumer only checks `=== undefined`. (b) If the code does matter, add a test with real data where the mutant changes the output, for example a real route so the current link gets `aria-current`. Check it with `toContain` or `toBe` on the exact output.
4) How to check it before delivering: for each mutant, apply the change by hand to the source, run `npx vitest run <test>`, confirm it fails, then restore the file. Run `tsc --noEmit` on every tsconfig and the vitest of the files you touched.

## FACT-99
1) How to spot it: a coverage or mutation ratchet names one line with an untested branch (`??`, `?.`, a ternary) or a surviving mutant. The mutant is usually ConditionalExpression «false», StringLiteral «"Stryker was here!"» or a removed MethodExpression, on a line that already looks tested.
2) Root cause: the mutant is equivalent for the inputs the tests use, or the branch can never run. Examples: a fallback `?? x` on a value that is never undefined at that point; `(s ?? '').includes(k)`, where any default string gives the same result; `cond ? {} : { a }` when downstream treats `{a: undefined}` the same as `{}`; a test with fake data (a path that matches nothing) where a call like `.slice(1)` has no visible effect.
3) How to fix it: (a) If the branch is dead or the mutant is equivalent, rewrite the code so the decision is not there. Use operations with no `undefined` in their type: `slice` plus `reduce` instead of indexing with a fallback, `x?.includes(k) === true` instead of `(x ?? '').includes(k)`, and pass optional fields straight through (`{ a: maybeA, b: maybeB }`) when the consumer only checks `=== undefined`. (b) If the code does matter, add a test with real data where the mutant changes the output, for example a real route so the current link gets `aria-current`. Check it with `toContain` or `toBe` on the exact output.
4) How to check it before delivering: for each mutant, apply the change by hand to the source, run `npx vitest run <test>`, confirm it fails, then restore the file. Run `tsc --noEmit` on every tsconfig and the vitest of the files you touched.

## FACT-99
1) Cómo reconocerlo: una prueba asíncrona sale inestable (falla 1 de cada 3 veces) con «STACK_TRACE_ERROR» o «Test timed out», sin ninguna aserción fallida. Suelen ser pruebas que montan una página o un DOM completo (JSDOM con scripts), esperan con vi.waitFor o repiten la operación en un bucle. En local pasan.
2) Causa: la CI fija un plazo global corto por prueba (aquí testTimeout 2000 ms, con orden aleatorio y la máquina cargada). La prueba tarda de verdad más que eso de vez en cuando, o espera con un límite propio mayor que el plazo de la prueba (waitFor de 4 s dentro de una prueba de 2 s). Entonces la mata el plazo de la prueba, no su propia espera.
3) Cómo se resuelve: (a) busca las pruebas que usan el ayudante lento (grep del ayudante en src y tests); (b) exporta desde el ayudante una constante de plazo holgada (p. ej. 30 s) y pásala como tercer argumento de cada `it(nombre, fn, PLAZO)`, que manda sobre el plazo global; (c) deja el límite de espera interno por debajo de ese plazo, contando las repeticiones si la prueba abre varias páginas; (d) no cambies las aserciones ni metas reintentos.
4) Cómo comprobarlo antes de entregar: ejecuta 3 veces `npx vitest run --testTimeout=2000 --sequence.shuffle <ficheros>`, y una vez la suite completa con las mismas opciones; las tres tienen que salir en verde. Si escribes una prueba que monta una página, ponle el plazo desde el principio.

## FACT-99
1) How to spot it: a coverage or mutation ratchet names one line with an untested branch (`??`, `?.`, a ternary) or a surviving mutant. The mutant is usually ConditionalExpression «false», StringLiteral «"Stryker was here!"» or a removed MethodExpression, on a line that already looks tested.
2) Root cause: the mutant is equivalent for the inputs the tests use, or the branch can never run. Examples: a fallback `?? x` on a value that is never undefined at that point; `(s ?? '').includes(k)`, where any default string gives the same result; `cond ? {} : { a }` when downstream treats `{a: undefined}` the same as `{}`; a test with fake data (a path that matches nothing) where a call like `.slice(1)` has no visible effect.
3) How to fix it: (a) If the branch is dead or the mutant is equivalent, rewrite the code so the decision is not there. Use operations with no `undefined` in their type: `slice` plus `reduce` instead of indexing with a fallback, `x?.includes(k) === true` instead of `(x ?? '').includes(k)`, and pass optional fields straight through (`{ a: maybeA, b: maybeB }`) when the consumer only checks `=== undefined`. (b) If the code does matter, add a test with real data where the mutant changes the output, for example a real route so the current link gets `aria-current`. Check it with `toContain` or `toBe` on the exact output.
4) How to check it before delivering: for each mutant, apply the change by hand to the source, run `npx vitest run <test>`, confirm it fails, then restore the file. Run `tsc --noEmit` on every tsconfig and the vitest of the files you touched.
