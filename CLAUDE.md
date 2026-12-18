# Pryme — contexto del proyecto

La app se llama **Pryme** desde el 12/12/2026 (antes "Hipertrofia"). El
cambio es solo de cara al usuario: título, manifest e iconos. **Las claves de
localStorage siguen siendo `hipertrofia:*` y el repo sigue llamándose
`Hipertrofia-` a propósito** — renombrar las claves borraría todo el historial
del usuario, y renombrar el repo cambiaría la URL de GitHub Pages y rompería
el icono que ya tiene instalado en la pantalla de inicio. No los "unifiques".
El logo (`public/icon-512.png`, `icon-192.png`, `apple-touch-icon.png`) lo dio
el usuario; se recortó su margen negro para que vaya a sangre, porque iOS
aplica su propio redondeo encima.

App personal de entrenamiento de hipertrofia. Uso real: en el gimnasio, en un
iPhone, instalada en la pantalla de inicio. Todo lo demás es secundario.

## Estado actual

Proyecto Vite real (no un HTML autocontenido):

- `src/App.jsx` — fuente única. Un solo archivo, ~6.750 líneas, React sin router.
- `index.html` — solo el entry point de Vite (`<div id="root">` + `<script
  type="module" src="/src/main.jsx">`). El bundle real lo genera
  `npm run build` en `dist/`, que se despliega solo (ver "Cómo desplegar").
  No editar `index.html` esperando que sea la app; la app está en `src/`.

Publicado en `https://dapuga1999.github.io/Hipertrofia-`.

## Stack y restricciones

- React 18 + Vite. **Sin Tailwind**: los estilos son inline con un objeto de
  paleta `C`. Hay un puñado de utilidades CSS (`flex`, `gap-2`…) definidas a
  mano en `index.html`. No introducir Tailwind sin instalarlo de verdad.
- **Sin backend propio**. Todo en `localStorage` a través de `loadKey` /
  `saveKey`. Toda la persistencia pasa por esas dos funciones: es el único
  punto a tocar si algún día se migra a Supabase. Única excepción: el
  registro de comidas llama directamente a la API pública de Open Food
  Facts desde el cliente (ver más abajo) — es la única función de la app que
  hace peticiones de red.
- Claves: `hipertrofia:log:v1` (historial), `hipertrofia:config:v1` (vídeos y
  calendario), `hipertrofia:session:v1` (sesión en curso), `hipertrofia:media:v1`
  (imágenes/GIFs en base64), `hipertrofia:swaps:v1` (sustituciones de ejercicio
  por slot, ver más abajo), `hipertrofia:exercises:v1` (ejercicios creados por
  el usuario), `hipertrofia:nutrition:v1` (calculadora nutricional + peso),
  `hipertrofia:food:v1` (registro de comidas por fecha), `hipertrofia:foods:v1`
  (alimentos recientes/propios), `hipertrofia:plan:v1` (elecciones del plan de
  alimentación por fecha + plantilla forzada), `hipertrofia:plan-foods:v1`
  (correcciones de etiqueta sobre `PLAN_FOODS`).
- Límite de ~5 MB en localStorage. Los GIFs se guardan en base64, así que
  cuidado al añadir funciones que escriban mucho.

## Perfiles (13/12/2026)

Varias personas en la misma instalación, cada una con su historial, su dieta y
sus ajustes. Dos decisiones sostienen todo lo demás, y ninguna es casual:

1. **El perfil base (`p1`) sigue usando las claves SIN prefijo**, las de
   siempre. Así **no hay migración**: los datos que ya existían no se mueven,
   ni se copian, ni se renombran. Después de lo del 12/12 no tenía sentido
   arriesgar el historial del usuario para que todos los perfiles tuvieran
   claves simétricas. Solo los perfiles nuevos llevan su id:
   `hipertrofia:<id>:log:v1`.
2. **El perfil activo se resuelve UNA vez al cargar el módulo** y las
   constantes `K_*` se construyen con él, vía el helper `k(nombre)`. Cambiar de
   perfil **recarga la página**. Por eso ninguna de las ~100 llamadas a
   `loadKey`/`saveKey` sabe que existen los perfiles: siguen recibiendo una
   constante. Si algún día se quiere cambiar de perfil sin recargar, hay que
   convertir esas constantes en algo reactivo y revisar los ~100 sitios; no es
   un cambio pequeño.

- `K_PROFILES` (`hipertrofia:profiles:v1`) y `K_THEME` son **globales**: el
  registro de quién existe no puede vivir dentro de un perfil, y la apariencia
  es del aparato, no de la persona.
- **El perfil base no se puede borrar** y la interfaz no ofrece el botón: sus
  datos son los de las claves históricas, así que borrarlo sería borrar el
  historial original de la app. Borrar cualquier otro elimina solo las claves
  con su prefijo.
- Los ids nuevos llevan marca de tiempo (`"p" + Date.now().toString(36)`) para
  no chocar con uno borrado cuyas claves hubieran quedado sueltas.
- **Cuidado con las claves literales.** `resumenCopia` leía
  `"hipertrofia:log:v1"` a pelo y, con perfiles, le enseñaba a cualquier perfil
  las sesiones del base: ahora usa `K_LOG`. El único sitio donde un literal es
  correcto es `cuentaDe` en `ProfilePanel`, que consulta a propósito perfiles
  que no son el activo. Si añades algo que lea `localStorage` directo, usa
  `K_*` salvo que quieras justo eso.
- La copia de seguridad barre por prefijo `hipertrofia:`, así que **coge todos
  los perfiles de golpe** sin saber nada de ellos. Verificado: exporta los dos
  y vuelven ambos al importar.
- Verificado en navegador: los datos del base quedan intactos byte a byte
  después de que otro perfil entrene, el perfil nuevo arranca a cero, borrar
  uno no toca al otro.
- **Pendiente:** el plan de comidas (`DIET_TEMPLATES`/`PLAN_FOODS`) sigue
  siendo constante, así que un perfil nuevo ve la dieta del usuario. La rutina
  ya es editable (ver abajo). También falta el **generador por objetivo**, que
  el usuario pidió el 13/12/2026: un cuestionario (objetivo, días, énfasis,
  material, nivel) y un motor de REGLAS —no IA— que compone la rutina con el
  énfasis real (glúteo vs cuádriceps). Decidido con reglas para que funcione
  sin conexión, dé siempre lo mismo y no pueda inventar ejercicios fuera del
  catálogo. Falta etiquetar los 98 ejercicios con músculo objetivo y patrón,
  derivándolo del campo `primary` que ya traen.

## Pérdida de datos: lo que pasó el 12/12/2026 y cómo se evita

El usuario **perdió todas sus cargas**. Causa: tuvo que borrar el icono de la
pantalla de inicio y volver a añadirlo para ver una versión nueva. En iOS, una
web instalada en la pantalla de inicio guarda su `localStorage` en un
contenedor propio, separado del Safari normal, y **al borrar el icono iOS borra
ese contenedor**. No fue un fallo del código, pero sí lo provocó que la app no
se actualizara sola.

Tres cosas salieron de ahí, y ninguna se puede quitar sin reintroducir el
problema:

1. **Copia de seguridad** (`dumpAll`/`restoreAll`/`exportarCopia`,
   `BackupPanel`, lo primero de Perfil tras Apariencia). Es la única red que
   puede haber sin backend. Barre `localStorage` **por prefijo `hipertrofia:`**,
   no por una lista de claves: así una clave nueva entra en la copia sola, sin
   que nadie se acuerde de añadirla. Guarda el valor **en crudo**, sin
   reparsear, para que el viaje de ida y vuelta no altere nada. Al importar
   recarga la página en vez de repoblar la docena de estados a mano.
   Verificado con las 12 claves: exporta todas y vuelven idénticas byte a byte.
   El export intenta primero `navigator.share` con un `File` porque **iOS en
   standalone ignora el atributo `download`** y abre el JSON en una pestaña, sin
   forma de guardarlo; con la hoja de compartir sí sale "Guardar en Archivos".
2. **Actualización automática** (script del `<head>` en `index.html`).
   **`registration.update()` NO basta**, y es la trampa evidente: el navegador
   solo instala un service worker nuevo si el contenido de `sw.js` cambió, y
   `sw.js` es estático — la app puede llevar veinte versiones de diferencia y
   el SW ser byte a byte el mismo. Comprobado sirviendo dos builds de verdad:
   con `update()` solo, la versión nueva no llegaba nunca. Lo que sí cambia en
   cada build es el **hash del bundle**, así que se compara el bundle al que
   apunta el `index.html` del servidor con el que la página tiene cargado, y si
   difieren se recarga. Se comprueba al arrancar, al volver a primer plano y
   una vez por hora.
   - Si el regex no encuentra el patrón, **no se recarga**: mejor quedarse en la
     versión vieja que arriesgar un bucle.
   - `sessionStorage["pryme:recargado-por"]` guarda el bundle por el que ya se
     recargó una vez, para no insistir si tras la recarga sigue sin estar.
   - El `controllerchange` solo recarga si **había** controlador: en la primera
     instalación el `clients.claim()` lo dispararía y se vería una recarga
     espuria nada más abrir la app por primera vez.
   - Recargar es seguro: cada serie se guarda al pulsar "Guardar serie" y la
     sesión en curso se persiste en cada cambio.
3. Lo de abajo, sobre el historial y el rango de repeticiones.

## El historial NO se indexa por rango de repeticiones

- `findDayEntry(list, dateISO)` es el único sitio por donde se busca lo
  registrado de un ejercicio en una fecha, y busca **por fecha y ejercicio**.
- Antes la clave era `fecha:ejercicio:min-max` y los tres sitios que leen el
  historial (`slotProgress`, los inputs de `WorkoutScreen` y el guardado)
  filtraban por el rango del slot. **Cambiar el rango de reps de un ejercicio
  en `DAYS` —algo que pasa cada vez que el usuario reescribe la rutina— dejaba
  sus cargas sin encontrar y la rutina las mostraba como "(-)"**. Los datos
  seguían en `localStorage`; solo se habían vuelto invisibles. No vuelvas a
  meter el rango en la clave: sigue guardándose dentro de la entrada porque
  `getProgression` lo usa, pero no identifica nada.
- Si por el fallo quedaron dos entradas del mismo día y ejercicio con rangos
  distintos, `findDayEntry` devuelve la más completa. Al guardar se reutiliza
  el id de la entrada que ya hubiera, incluidos los del formato antiguo, así
  que no hace falta migrar nada ni se crean duplicados nuevos.
- **`updateSet` parte de las series que se VEN (`sets`), no de
  `s.entries[key]` en crudo.** La sesión en curso puede estar vacía aunque haya
  datos (se rellenan desde el historial al volver a un ejercicio ya entrenado,
  o después de que la app se recargue). Partiendo de la sesión cruda, tocar
  cualquier campo construía un array de series VACÍAS y escribía solo la
  tocada: pulsar "Editar" en una serie guardada **vaciaba las tres** y dejaba
  "Guardar serie" bloqueado por falta de repeticiones. Se detectó pulsando los
  botones en el navegador; leyendo el código no saltaba a la vista.

## Catálogo de ejercicios y sustituciones

- `EXERCISES` tiene ~90 ejercicios fijos (pecho, espalda, hombro, bíceps,
  tríceps, cuádriceps, isquiotibiales, glúteo, gemelo, antebrazo, core). Los
  22 que usa `DAYS` llevan `inRoutine: true`; el resto es catálogo ampliado
  para sustituciones.
- **Nunca leas `EXERCISES[id]` directamente.** Usa `getExercise(id,
  customExercises)`: fusiona el catálogo fijo con los ejercicios propios del
  usuario y, si el id no existe en ninguno (p. ej. uno propio ya borrado pero
  con historial), devuelve un marcador "Ejercicio eliminado" en vez de
  `undefined`. Todo componente que muestre un ejercicio recibe `customExercises`
  como prop para poder llamar a `getExercise`.
- Las sustituciones de la rutina (`hipertrofia:swaps:v1`, clave
  `${dayId}:${index}` → id de ejercicio) se aplican con `getEffectiveDay(dayId,
  swaps, customExercises)`, que sobrescribe solo el campo `ex` de cada slot.
  `DAYS` en crudo no se toca nunca; `getDay(id)` sigue devolviendo el original.
- **Las sustituciones van por POSICIÓN, no por ejercicio.** Si `DAYS` cambia,
  una sustitución vieja pasa a tapar un ejercicio distinto del que se
  sustituyó, y la app no avisa: simplemente muestra otra cosa. Pasó de verdad
  el 12/12/2026 — tras reescribir la rutina, el Día 4 le salía con "Aperturas
  en polea" y "Curl con barra" por dos swaps antiguos en `d4:0` y `d4:2`.
  Por eso Perfil tiene un bloque "Sustituciones de ejercicio" que dice cuántas
  hay y permite borrarlas todas (`clearSwaps`): una a una no había forma de
  saber cuáles existían. **Si el usuario dice que un día no le sale como
  debería, esto es lo primero que hay que mirar**, antes de tocar `DAYS`.
- Cualquier vista que calcule progreso o listas de ejercicios a partir de un
  día debe usar `getEffectiveDay`, no `getDay`, o mostrará series/estado del
  ejercicio equivocado tras una sustitución.
- El historial (`log`) va por id de ejercicio y puede contener ids que ya no
  están en ningún catálogo ni sustitución activa (ejercicio propio borrado).
  `HistoryView` recorre `Object.keys(log)`, no el catálogo, precisamente para
  no perder esas entradas huérfanas.
- `HistoryView` agrupa por `muscleGroup` con un **orden propio** (Pecho,
  Espalda, Hombro, Bíceps, Tríceps, Pierna), no con `MUSCLE_GROUPS`: ese sale
  de las claves de `WARMUP`, que quedaron en el orden de la rutina antigua
  (bíceps primero) y ahí sí importa, porque es el orden del selector de
  sustituciones. Detrás van los grupos finos del catálogo ampliado y los de
  ejercicios propios en alfabético, y al final "Sin grupo", que recoge los
  huérfanos: ejercicios borrados cuyo historial sigue vivo y que
  `getExercise` devuelve con `muscleGroup: "—"`.

## Nutrición (pestaña Dieta)

- `computeNutritionTargets(profile, adjustment)` es pura, sin efectos, igual
  que `getProgression`: recibe el perfil (sexo/edad/altura/peso/actividad/
  objetivo) y el ajuste acumulado, y devuelve BMR, TDEE y el objetivo de
  calorías/macros para la media diaria, día de entreno y día de descanso.
- **El suelo de seguridad (nunca por debajo del BMR ni más de 25% de déficit
  sobre el TDEE) se aplica tres veces por separado** — a la media, al día de
  entreno y al día de descanso ya calculados — no solo a la media. El reparto
  entreno/descanso (`TRAINING_DAY_MULT`/`REST_DAY_MULT`, ×1.05/×0.875) hace
  que el día de descanso reciba menos que la media, así que puede caer por
  debajo del suelo aunque la media esté bien; si solo se protegiera la media,
  el número que ve el usuario en "Descanso" podría estar mal. Verificado con
  un caso real (mujer 45kg/150cm/25a/sedentaria/definición): sin este fix, el
  día de descanso caía a 964 kcal con un BMR de 1102.
- `movingAverage7` da un punto por entrada de peso real (no por día natural),
  porque `Chart` posiciona los puntos por índice del array, no por fecha —
  igual que `HistoryBody` con las sesiones de entreno.
- `getCalorieAdjustmentSuggestion` exige ≥21 días de datos y una densidad
  mínima en ambos extremos del periodo antes de sugerir nada; nunca cambia
  las calorías sola, solo ofrece un botón "Aplicar" que el usuario pulsa. El
  ajuste aplicado (`adjustment.amount`) se resetea a `null` si el usuario
  cambia de objetivo (`saveNutritionProfile`), porque un ajuste calibrado
  para "definición" no tiene sentido arrastrado a "volumen".

## Plan de alimentación semanal (PLAN_FOODS / DIET_TEMPLATES)

- El usuario **tiene un plan escrito por su entrenador**, no improvisa comidas.
  La pestaña Dieta parte de ese plan: las líneas vienen precargadas y solo se
  marcan conforme se comen. El buscador de Open Food Facts sigue existiendo,
  pero es para lo que se sale del plan, no la vía principal.
- Dos plantillas: `entreno` (2.000 kcal) y `descanso` (1.800). Cada comida
  tiene `items` (se comen todos) y a veces `choose` (grupos donde se elige UNA
  opción). **Las opciones de un mismo grupo están igualadas en calorías entre
  sí** (65 g arroz ≈ 65 g pasta ≈ 265 g boniato): si tocas una cantidad,
  recalcula sus hermanas o el total baila según lo que elija el usuario.
- **Las cantidades NO son las del PDF.** El PDF del entrenador fija 2.000 y
  1.800 kcal pero sus cantidades suman 2.391 y 2.221, y él mismo se declara
  "versión práctica" pendiente de las etiquetas reales. Con el visto bueno del
  usuario (12/12/2026) se recortaron ~390 kcal de hidratos y grasas dejando la
  proteína intacta: 2.003 y 1.807 kcal con las opciones por defecto. No las
  reajustes sin que lo pida.
- Arroz, pasta y boniato **en crudo**. Si alguien los pasa a cocido sin tocar
  los `kcal` de `PLAN_FOODS`, el día entero se va ~400 kcal.
- Qué plantilla toca cada día lo decide `planTemplateIdFor(dateISO, schedule,
  overrides)`: se deriva del calendario de entrenamiento, así que coincide
  solo con el PDF (entreno lunes, martes, miércoles, viernes y sábado;
  descanso jueves y domingo). El usuario puede forzar la otra con "Cambiar".
- La cena de los días de entreno ofrece las cuatro proteínas. El PDF reserva
  el pavo para martes y viernes y la ternera para el resto, pero son
  equivalentes en calorías y la distinción no cambia las cuentas, así que se
  dejó a elección del usuario en vez de montar lógica por día de la semana.
- `planEntry()` convierte una línea del plan en una entrada con **la misma
  forma que las del diario de comidas**, más un campo `planKey`. Por eso
  marcar una línea es literalmente un `logFood` y desmarcarla un
  `deleteFoodItem`: `sumDayMacros`, `DailyFoodSummary` y los totales por
  comida funcionan sin cambios y no hay dos fuentes de verdad.
- `MealCard` separa `items` en los que tienen `planKey` (filas del plan, con
  casilla) y los que no (bloque "Fuera del plan"). Un item con `planKey` no se
  pinta dos veces.
- **`resyncLoggedPlan` no es opcional.** Las opciones de un grupo `choose`
  comparten `planKey` (`"Comida:Hidrato"`), así que si el usuario cambia de
  opción o de plantilla *después* de haber marcado algo, lo registrado se
  queda con los valores viejos bajo una fila marcada con los nuevos. Por eso
  `pickChoice` y `switchTemplate` resincronizan el diario del día.
- Sin perfil en la calculadora, el objetivo del día es el del propio plan
  (`effectiveTarget`): el usuario ya tiene un objetivo escrito y no debería
  rellenar la calculadora para ver su progreso.
- `source` por alimento: `"etiqueta"` (verificado con el envase), `"estandar"`
  (tabla genérica) o `"estimado"`. Las filas que no son de etiqueta lo dicen.
  `PlanFoodEditor` permite corregirlas y guarda en `K_PLAN_FOODS` sin tocar
  `PLAN_FOODS`; `mergePlanFoods` las fusiona.
- En `PlanFoodEditor` los campos se construyen con una función normal
  (`field(k, label)`), **no con un componente declarado dentro del cuerpo**.
  Un componente definido ahí es un tipo nuevo en cada render: React desmonta y
  remonta el input en cada pulsación y se pierde el foco tras un carácter. Se
  detectó tecleando de verdad en un navegador; con `fill()` no se habría visto.

## Sustituir un alimento del plan (13/12/2026)

El botón ⇄ de cada línea del plan abre alternativas **con la cantidad ya
ajustada**: si el plan pide 180 g de pollo, la ternera sale a 195 g, los que
dan la misma proteína. Lo pidió el usuario y es lo que hace el plan usable
cuando no tienes un alimento en casa.

- **Qué macro se iguala lo decide el `role` del alimento**, no el alimento:
  `proteina` iguala proteína, `hidrato` iguala hidratos, `grasa` iguala grasa,
  y `fruta`/`verdura` igualan calorías (ahí lo que importa es el hueco
  calórico). Está en `MACRO_DE_ROL`. Todo alimento nuevo necesita su `role` o
  no aparecerá como alternativa de nada.
- `ALT_FOODS` son ~28 alternativas que no están en el plan (pescados, lácteos,
  legumbres, frutos secos…). `CATALOGO_PLAN` = `PLAN_FOODS` + `ALT_FOODS`, y
  **`mergePlanFoods` devuelve ese catálogo combinado**: una línea sustituida
  apunta a un alimento de `ALT_FOODS` y `planEntry` tiene que poder resolverlo.
  Si eso volviera a devolver solo `PLAN_FOODS`, las líneas sustituidas
  desaparecerían del plan sin avisar.
- `equivalenciasPara` devuelve la cantidad **redondeada** (múltiplos de 5 g, o
  unidades enteras) y los macros recalculados con esa cantidad redondeada, no
  con la teórica: si no, los números de la pantalla no cuadrarían con lo que se
  pesa de verdad.
- Cada alternativa lleva `logrado` y `desvio`. **Los sustitutos que van por
  UNIDADES no pueden ajustarse fino**: 5 huevos dan 31,5 g de proteína frente a
  los 34,5 g de 150 g de pollo, un −9%. Se ordena primero por precisión del
  macro (en tramos del 5%) y luego por cercanía en calorías, así que esos caen
  al final, y la fila muestra el desvío en ámbar. No los presentes como
  equivalentes exactos.
- `planEntry` devuelve `qty`, la cantidad en las unidades del alimento.
  **Hace falta**: `grams` vale 0 para los que van por unidad, así que sin `qty`
  las líneas de huevo o yogur se quedaban sin alternativas porque el objetivo
  salía a cero.
- Las sustituciones se guardan en `K_PLAN.subs[fecha][planKey]` y son **del día
  concreto**, no se arrastran como las `choices`: cambiar el pollo por ternera
  un martes no significa quererlo toda la semana. Mantienen el `planKey`, y por
  eso `resyncLoggedPlan` arregla sola una línea que ya estuviera marcada
  (verificado: con el día entero marcado, sustituir recalculó el consumido).
- **Las calorías se cumplen a rajatabla, no solo el macro** (lo pidió el
  usuario el 13/12/2026 al ver que el salmón igualaba la proteína con +228
  kcal). Una alternativa solo se ofrece si iguala el macro dentro de
  `MARGEN_MACRO` (6%) **y** las calorías dentro de `MARGEN_KCAL` (±50, elegido
  por el usuario: el redondeo a 5 g ya mete algo de error por sí solo).
- La hoja tiene DOS bloques: "Cuadran solas" y "Cuadran ajustando la comida".
  Las segundas traen calorías de más y `compensarKcal` las devuelve recortando
  otro alimento de la MISMA comida. El ajuste se calcula y se muestra **antes**
  de aceptar, nunca a ciegas, y aceptar aplica varias sustituciones de golpe.
- `compensarKcal` recorta **primero grasas y después hidratos**. Las grasas
  primero porque el exceso del sustituto suele venir de ahí (pollo → salmón son
  13 g de grasa) y quitar aceite es lo que haría cualquiera. **La proteína no se
  toca nunca**: es el macro que se está igualando. La verdura tampoco: aporta
  demasiado poco y habría que quitar cantidades absurdas.
- **Tope de recorte: las grasas pueden irse a cero, los hidratos solo a la
  mitad.** Sin ese tope, meter salmón dejaba el arroz en 0 g y los hidratos del
  día caían de 176 a 141 g: cuadraba las calorías destrozando el reparto. Con
  el tope, el salmón simplemente no se ofrece, que es la respuesta correcta —
  mejor no ofrecerlo que ofrecer un cambio que cuadra en el papel y rompe la
  comida. Si el residuo tras compensar sigue fuera de `MARGEN_KCAL`, fuera.
- `setPlanSub` recibe una **lista** de cambios, no uno: una sustitución toca el
  alimento nuevo más los que compensan sus calorías, y aplicándolos de uno en
  uno cada llamada partiría del estado anterior y solo sobreviviría el último.
- "Volver al alimento del plan" quita la sustitución **y los ajustes que la
  compensaban**: si se dejaran, el aceite y el arroz se quedarían recortados por
  un cambio que ya no existe.
- Verificado en navegador con el día entero marcado: cambiar pollo por ternera
  deja el día en −14 kcal sobre el objetivo y la proteína en 134 de 135 g.
- **DOS totales, y la diferencia es el punto**: `planTotals` lleva las
  sustituciones aplicadas y es lo que se muestra en "Plan del día";
  `planTotalsBase` va sin ellas y es el que hace de **objetivo**. Si el objetivo
  subiera con la sustitución, cambiar el pollo por salmón se autoaprobaría solo
  y el usuario no vería que le mete 228 kcal de más. Las sustituciones igualan
  el MACRO, no las calorías: la desviación se muestra ("+228 kcal por tus
  cambios") en vez de absorberse. No unifiques los dos totales.
- El selector de los grupos `choose` (PlanChoice) **sigue existiendo** y es
  distinto: son las opciones que dio el entrenador, igualadas en calorías entre
  sí. El ⇄ es para lo que no está en el plan.

## El plan de comidas es un dato del perfil (13/12/2026)

`DIET_TEMPLATES` y `PLAN_FOODS` son el plan del entrenador del USUARIO, no una
dieta universal. Cada perfil puede tener el suyo en `K_DIET` (`{foods,
templates}`) y, mientras no lo tenga, se usan las constantes.

- `dietTemplates()` / `dietFoods()` / `tieneDietaPropia()` son los accesores.
  **No vuelvas a leer `DIET_TEMPLATES` ni `PLAN_FOODS` directamente**, o el
  plan importado de un perfil no se verá.
- Como con la rutina, vive a la vez en la variable de módulo `DIETA_PROPIA` y
  en el estado de React, y se escriben juntas en `aplicarDieta`.
- `plan.activo` decide si Dieta parte del plan escrito o va libre, y **solo
  arranca encendido en el perfil base**: a otra persona no tiene sentido
  enseñarle los 2.000 kcal de otro, y hasta esta fecha los veía sin poder
  quitárselos.
- **Importar escribe en `K_DIET`, que lleva el prefijo del perfil activo**, así
  que no toca el de nadie más; y las constantes no se modifican nunca. El
  usuario lo pidió expresamente ("sin tocar la dieta de mi app"), por eso el
  panel dice en qué perfil se va a instalar antes de hacerlo.
- Al importar se **limpian `choices`, `lastChoices` y `subs`**: apuntan a
  grupos y alimentos del plan anterior y no significan nada en el nuevo.
- `validarDieta` rechaza el archivo entero si una línea apunta a un alimento
  que el plan no define. Un plan a medias deja la pestaña en blanco sin decir
  por qué; es mejor negarse y explicar qué falta.
- `planTemplateIdFor` **tolera planes con otra estructura**: la convención es
  "entreno"/"descanso", pero un plan importado puede traer otros ids, o uno
  solo si la persona come igual todos los días. Sin el respaldo, la pestaña se
  quedaba en blanco con un plan así.
- Verificado: con un plan importado en otro perfil, el del usuario sigue con
  sus alimentos y sus 1.808 kcal, y el botón ⇄ de alternativas funciona sobre
  los alimentos del plan nuevo.
- **El plan trae su propio `week`** (array de 7 ids, índice 0 = lunes), y
  `planTemplateIdFor` lo usa antes que la convención entreno/descanso. Hace
  falta porque no todos los planes son de dos plantillas: el de Tania son
  SIETE días distintos, uno por día de la semana.
- **Un alimento del plan puede ser un PLATO**, con `ingredientes` (lista de
  `{name, qty}`) y `receta`. `PlanRow` los despliega al tocar el nombre, que es
  como la persona los tiene en su PDF, y a un plato no se le ofrece el botón ⇄:
  no tiene sentido cambiar unas berenjenas rellenas por 200 g de pollo.
- **`MEALS` es fijo pero `mealsDelPlan(templateId)` manda.** Un plan importado
  puede traer otras comidas —el de Tania añade "Almuerzo" a media mañana— y con
  la lista fija esas comidas no se pintaban: la persona veía un día incompleto
  y los totales no cuadraban con lo que tenía delante. Devuelve las del plan y
  detrás las estándar que falten, para que lo registrado fuera del plan tenga
  dónde caer.
- **`dietaPropia` TIENE que estar en las dependencias del memo de
  `planFoods`.** Sin ella, justo después de importar un plan el memo se quedaba
  con el catálogo anterior: solo resolvía los alimentos cuyo id coincidía por
  casualidad entre los dos planes y el día entero sumaba 160 kcal, las de un
  aguacate. Lo mismo vale para `comidas`.
- **Cómo se crea un archivo de plan hoy:** lo genera Claude a partir del PDF o
  la foto que pase el usuario, con la forma `{app:"pryme-plan", formato:1,
  foods, templates}`. La app no puede leer un PDF por su cuenta: eso necesita
  IA y, por tanto, un servidor donde guardar la clave.

## La pestaña Dieta por días (15/12/2026)

El usuario pasó una captura de la app de su nutricionista y pidió "organizar
la dieta así y seleccionar por día". De ahí tres piezas:

- **`PlanDayStrip`**: píldoras con los días del plan. Sirve para DOS cosas y
  esa es la razón de que exista: consultar otro día y fijar cuál toca hoy.
  **El día de hoy lleva un punto**; sin él, después de mirar otro día no hay
  forma de saber cuál era el tuyo.
- **`diaVisto` y `soloLectura` son lo que hace esto seguro.** `templateIdHoy`
  es el día que toca por fecha; `templateId` es el que se MIRA. Cuando no
  coinciden, la pantalla pierde casillas, botones "+" y el panel CONSUMIDO:
  marcar una comida del jueves estando a lunes la registraría en el lunes, y
  el contador cruzaría el objetivo de un día con lo comido en otro. `diaVisto`
  se borra al cambiar de fecha, o al pasar de día seguirías viendo el que
  estabas consultando.
- **El botón "Cambiar" desapareció** (y con él `switchTemplate`): solo sabía
  alternar entreno/descanso, que no significa nada en un plan de siete días.
  Lo sustituye "Es el de hoy", que llama al mismo `onSetTemplate`.
- `diasDelPlan()` ordena por el `week` del plan, no por las claves del objeto:
  es el único sitio que sabe el orden, y en el plan de dos plantillas `week`
  las repite. `diaCorto()` acorta la etiqueta para que quepa en la píldora
  ("Lunes · entrenamiento" → "Lunes", "Día de entrenamiento" → "Entreno").
- **Horas por comida** (`horaDeComida`): manda la del usuario, luego la del
  bloque del plan (`hora`) y por último `HORAS_POR_DEFECTO` por nombre de
  comida. Un plan de papel casi nunca trae horas y verlas ayuda a situarse.
- **La fila (`PlanRow`) se rehizo**: miniatura de 52 px, nombre, la ración o
  las kcal debajo, la cantidad a la derecha y una flecha. **⇄ y ✎ se fueron
  dentro del detalle que se abre al tocar la fila**: con la miniatura delante
  no cabían sin apretujar todo. El detalle también trae la receta de los
  platos, que antes era lo único que tenía.
- **`FoodThumb` reserva el hueco aunque no haya foto.** Si la fila encogiera
  cuando falta, los nombres bailarían de un renglón a otro por la lista.
- Campos **opcionales** del alimento: `foto` (URL o ruta) y `racion` (texto,
  "6 lonchas"). Sin `foto` se pinta el emoji, que es lo que hay hoy.
- **Pendiente: las fotos de verdad.** El usuario las quiere (eligió esta vía
  el 15/12/2026) pero aún no ha desbloqueado el acceso. Este entorno solo
  llega a GitHub y a los registros de paquetes, así que Wikimedia y Open Food
  Facts están cerradas. Hacen falta **los dos** dominios en claude.ai →
  Ajustes → Capacidades: `commons.wikimedia.org` (buscar qué foto existe) y
  `upload.wikimedia.org` (descargarla). Con uno solo no se puede.
  Cuando estén: buscar por el nombre de cada alimento, recortar cuadrado,
  dejarlas en `public/images/alimentos/<id>.webp` y rellenar el campo `foto`.
  Las de Commons suelen ser CC-BY-SA, así que **tocará atribución visible**,
  como la de RepDB en Perfil. El código ya está listo y el hueco reservado.

## Alimentos genéricos y búsqueda local (16/12/2026)

"Cuando pongo brócoli no sale." El buscador iba **solo** a Open Food Facts, y
allí lo que hay son productos de MARCA con código de barras: un genérico como
brócoli, clara de huevo o garbanzos cocidos no devuelve nada aprovechable. Dos
piezas, y las dos hacen falta — con la tabla pero sin la búsqueda, los
alimentos estarían ahí sin que nadie pudiera verlos.

- **`ALIMENTOS_BASE`**: ~150 alimentos genéricos españoles con macros de
  tabla. Por 100 g de porción comestible y **en crudo salvo que el nombre
  diga lo contrario**, que va en el NOMBRE a propósito ("Arroz blanco cocido"
  frente a los 350 kcal del crudo): confundirlos desvía un día entero
  cientos de kcal. Todos con `source: "estandar"`, ninguno `"etiqueta"`.
- **`buscarEnCatalogo`** busca sin tildes y sin distinguir mayúsculas
  ("brocoli" encuentra "Brócoli"), prioriza los que EMPIEZAN por lo buscado
  ("pan" antes que "panga") y deduplica por nombre.
- **Responde en el mismo render, sin debounce ni red.** Los 450 ms de espera
  son para Open Food Facts; el catálogo local sale al instante, y **sigue
  saliendo sin conexión**. Por eso los avisos de error cambian según haya
  salido algo local o no: decir "sin resultados" con diez alimentos en
  pantalla sería absurdo.
- `catalogoAEntrada` convierte del formato del plan (`{kcal, p, c, g}`) al del
  selector (`{kcal100, protein100, …}`). Son dos formatos distintos en la
  misma app; ver también `normalizarAlimento` en la calculadora.
- **Se quitaron 15 de la tabla que ya existían con el mismo nombre** en
  `ALT_FOODS` o `PLAN_FOODS`. **No se borró nada de `ALT_FOODS`**, aunque
  alguno tenga peor nombre: las sustituciones guardadas (`K_PLAN.subs`)
  apuntan a esos ids y borrarlos las rompería en silencio.
- Efecto secundario bueno: el ⇄ del plan pasó de ofrecer un puñado de
  alternativas a decenas (panga, almejas, seitán, berberechos…), todas
  filtradas ya por `MARGEN_KCAL` y `MARGEN_MACRO`.
- **Comprobación de coherencia**: se contrastó kcal contra 4P+4C+9G en los
  151. Seis se salían del 22% y solo uno era error (el puerro, 9 → 12 g de
  hidratos); los otros cinco son alimentos con mucha fibra (chía, alcachofa,
  cacao desgrasado), donde la fórmula no cuadra porque la fibra aporta menos
  de 4 kcal/g y en la etiqueta europea no va dentro de los hidratos. Si se
  añaden alimentos, pasa la comprobación y **mira cada aviso antes de
  "corregir"**.

## Calculadora de equivalencias (16/12/2026)

"Tengo que ponerme 30 g de queso de untar pero tengo mozzarella." El botón ⇄
del plan ya hacía esto, pero **solo entre alimentos del catálogo y solo sobre
una línea del plan**; ninguno de esos dos estaba en ningún catálogo. De ahí
`EquivalenciaSheet`, en Dieta, tras el botón "⇄ Me toca un alimento y tengo
otro". Disponible con plan y sin él: la pregunta no depende de que haya plan.

- **Reutiliza `FoodPickerSheet` con el prop nuevo `onPickFood`.** Con ese prop
  el selector devuelve el alimento y se cierra, en vez de pasar por la
  pantalla de cantidad. Sale gratis el buscador de Open Food Facts, el escáner
  y el formulario de alimento propio, que es lo que hace falta para algo que
  no está en ningún plan.
- **`normalizarAlimento` existe porque hay DOS formas de alimento** según de
  dónde salga: el plan trae `{kcal, p, c, g}` y Open Food Facts
  `{kcal100, protein100, carbs100, fat100}`. Sin unificarlos no se puede
  calcular con los dos mezclados.
- **`macroDominante` elige qué igualar** mirando de dónde vienen las calorías
  del alimento que se quita: grasa para un queso, proteína para el pollo,
  hidratos para el arroz. Si ninguno llega al 45% (un plato mezclado) iguala
  calorías, que es lo honesto. El usuario puede cambiarlo, y al cambiar el
  alimento el macro vuelve a automático: el elegido era para el anterior.
- **`redondearCantidad` usa paso de 1 g por debajo de 50 g**, no los 5 g del
  resto de la app: en un queso o un aceite la respuesta cae en 15 g y ahí
  redondear de cinco en cinco es un error del 30%.
- Si el alimento nuevo no tiene el macro que se iguala (proteína de un
  aceite), **se dice que no hay equivalencia posible** en vez de devolver un
  número enorme o cero.
- Se enseñan SIEMPRE los cuatro valores, objetivo → resultado con su
  diferencia, y la que se pasa de margen va en ámbar: igualar un macro
  descuadra los otros y esconderlo sería mentir.
- Verificado en navegador: 180 g pollo → 195 g ternera (lo mismo que ya daba
  el ⇄ del plan), 30 g queso de untar → 16 g mozzarella igualando grasa,
  10 g aceite → 385 g pollo, y el aviso cuando se pide proteína de un aceite.
  También el camino sin plan: alimento propio tecleado a mano.

## Suplementos (16/12/2026)

Dani empezó con creatina y pidió un recordatorio. `SupplementsCard`, en Dieta,
**justo debajo del contador y no al final**: existe para que no se olviden, y
abajo del todo no lo vería nadie. Cuando está todo tomado se recoge a una sola
línea para no estorbar al plan de comidas, que es lo principal de la pestaña.

- Clave `hipertrofia:supps:v1` (`K_SUPPS`, con el prefijo del perfil):
  `{lista: [{id, nombre, dosis, emoji}], tomado: {fecha: [ids]}}`.
- **Fuera del diario de comidas a propósito.** Un suplemento no aporta kcal y
  meterlo en `food` ensuciaría `sumDayMacros` y los totales por comida.
- **`rachaSupps` no rompe la racha porque hoy esté sin terminar**: cuenta
  desde ayer si hoy está incompleto. A las 9 de la mañana casi nadie se ha
  tomado ya los suplementos, y ver "0 días" ahí sería desmoralizante y falso.
- **`podarTomado` corta a 400 días, y se poda al ESCRIBIR, no al leer**: así
  el recorte llega de verdad a `localStorage` en vez de recalcularse en cada
  render. Un registro por día crece para siempre y los ~5 MB se comparten con
  los GIFs de los ejercicios.
- **Quitar un suplemento lo borra también de `tomado`.** Si no, su id se
  quedaría dentro para siempre y la racha contaría días por algo que ya no
  existe.
- `SUPPS_SUGERIDOS` son botones de un toque para no obligar a teclear el
  primero; la creatina va con 5 g, que es la dosis de mantenimiento estándar.
- En modo consulta (`soloLectura`, mirando otro día del plan) no se puede
  marcar, igual que las comidas.
- Verificado en navegador: añadir, marcar, persistir tras recargar, racha de
  6 días, la racha aguanta al desmarcar hoy, la poda deja 5 días de 6 al
  meter uno de hace 500, y 0 casillas mirando otro día.

## La calculadora va plegada (18/12/2026)

El perfil, el basal/gasto, las dos tarjetas de objetivo y el aviso del mínimo
seguro ocupaban media pantalla por encima del registro de comidas, que es lo
que se usa a diario. Van dentro de `CalcToggle`, **cerrado por defecto**.

- **Cerrado enseña el objetivo de HOY** (kcal y macros del día que toca, por
  `isTrainingToday`). Es el único número de ese bloque que se consulta a
  diario: plegarlo no puede costar el dato que se mira.
- **Se abre solo si no hay perfil o se está editando**
  (`calcAbierta || !profile || editing`). Sin eso, un perfil nuevo no
  encontraría dónde meter sus datos: el formulario vive dentro del plegado.
- No se persiste el estado a propósito: se pidió para que estuviera escondido,
  así que cada entrada arranca plegada.
- **Ojo con los escapes en JSX**: la flecha se escribió `\u203a` como texto de
  un elemento y salió cruda en pantalla. Dentro de una cadena JS (`"…\u00ed…"`)
  sí se interpreta; como hijo de un elemento, no. Usa el carácter.

## Recetario (18/12/2026) — RECETAS / ajustarReceta

"Que hubiera un apartado de recetas y le recomendaras recetas muy similares a
todas sus comidas del día entero y que cumplan su valor nutricional". La clave
está en lo segundo: **el recetario NO es una lista de platos con cantidades
fijas**. Cada receta se recalcula para los macros de TU comida, así que la misma
"Pasta con pollo" sale con 115 g de pollo en tu cena y con otra cosa en la de
quien tenga otro plan. Por eso vale para cualquier dieta importada sin tocar
nada.

- `RECETAS` son 18 platos. Cada ingrediente apunta a una **clave del catálogo**
  (`catalogoPlan()` = `ALIMENTOS_BASE` + `ALT_FOODS` + `dietFoods()`), nunca a
  macros escritos a mano: si algún día se corrige un alimento, se corrigen
  todas las recetas que lo usan. Si una clave no existe, `ajustarReceta`
  devuelve `null` y esa receta no se ofrece, en vez de calcular con ceros.
- **`ajusta` marca qué ingrediente persigue qué macro** (`"p"`, `"c"`, `"g"`).
  Los que no lo llevan son fijos: la verdura, el tomate, la cebolla. Cambiarlos
  no arregla ningún macro y sí estropea el plato.
- **Se resuelve por iteración, no con una regla de tres.** Escalar la receta
  entera mantendría el reparto de la receta original, y lo que hace falta es lo
  contrario: respetar el reparto de TU comida. Ajustar la proteína mueve los
  hidratos que aporta ese alimento y al revés, así que se dan 6 vueltas; con
  ingredientes que dominan claramente un macro converge en tres o cuatro.
- **Tope de escalado: entre un tercio y el triple de la receta original.** Sin
  él, una merienda pequeña dejaba el plato en 15 g de avena y un día de volumen
  lo ponía en 300 g; fuera de ese rango ya no es ese plato. Cuando el tope
  muerde, la receta simplemente no cuadra y se dice (ver insignia).
- **Se redondea al final y los macros se recalculan CON lo redondeado**, como
  en `equivalenciasPara`: si no, los números de la ficha no cuadrarían con lo
  que pesas de verdad. Paso de 5 g, 1 g por debajo de 50, y unidades enteras
  para lo que va por unidad (`unidades: true`).
- **La insignia "cuadra" exige calorías Y macros**, no solo calorías. Con el
  filtro solo en kcal, un batido con +10 g de hidratos se presentaba como
  perfecto: el exceso de hidratos se compensaba con menos grasa, las calorías
  salían y el reparto quedaba descuadrado sin que se viera. Umbrales:
  `MARGEN_KCAL` (±50, el mismo del botón ⇄) y `MARGEN_MACRO_G` (±5 g, lo que
  cabe en el redondeo sin significar nada). Cuando no cuadra se enseña el
  desvío que más se pasa: "+80" si son las calorías, "+10C" si es un macro.
- `recetasPara(meal, objetivo, cat)` **filtra por el nombre de la comida**
  (`comidas: ["Comida","Cena"]`), porque un salmón al horno no es un desayuno
  por mucho que los macros cuadren. Ordena por `err`, que pondera la proteína
  más que el resto: es el macro que no se puede fallar.
- El objetivo de cada comida sale de `planEntries`, o sea del plan SIN las
  sustituciones del día, igual que `planTotalsBase`: si saliera del plan con
  sustituciones aplicadas, el objetivo se movería con ellas.
- Entrada: botón "🍳 Recetas" en cada `MealCard`, **solo si esa comida tiene
  líneas de plan** (sin plan no hay macros que cuadrar) y **no en modo consulta**
  (`soloLectura`), igual que las casillas y los suplementos.
- Verificado en navegador, claro y oscuro: las cuatro comidas del día del
  usuario dan platos que cuadran (comida 557→556 kcal con 50P 61C 12G exactos),
  y los que no cuadran lo dicen — en la merienda, "+10C" al batido y "+5G" a
  las tostadas. En modo consulta: 0 botones.
- **Pendiente si se quiere más adelante**: registrar la receta elegida en el
  diario de un toque (hoy se lee y se cocina, pero marcar sigue siendo por las
  líneas del plan).

## Registro de comidas y Open Food Facts

- Búsqueda de alimentos vía `searchOffFoods`/`lookupOffBarcode`, que llaman a
  `world.openfoodfacts.org` — **no** a `search.openfoodfacts.org` (el
  servicio "search-a-licious", más nuevo, no manda cabecera
  `Access-Control-Allow-Origin` y el navegador bloquea la respuesta por CORS;
  se comprobó en un navegador real, no solo con `curl` — `curl` no aplica
  CORS y hace parecer que funciona cuando en realidad no lo haría desde la
  app). El buscador de texto usa el endpoint legacy
  `world.openfoodfacts.org/cgi/search.pl` (con `search_terms=`), que sí tiene
  CORS y además da resultados más relevantes que search-a-licious para
  marcas españolas. El código de barras usa
  `world.openfoodfacts.org/api/v2/product/<code>.json`.
- Esa API pública, sin clave, devuelve de vez en cuando un fallo de red suelto
  bajo carga (probablemente un desafío anti-bot que no lleva CORS). `fetchOffWithRetry`
  reintenta hasta 2 veces con backoff (800ms/1600ms) antes de rendirse — es
  intencional, no lo quites pensando que es ruido.
- `normalizeOffProduct` descarta (devuelve `null`) cualquier producto sin
  kcal/proteína/hidratos/grasa numéricos — muchos productos de Open Food
  Facts tienen datos incompletos.
- `prioritizeSpain` reordena los resultados (España primero) sin filtrar: un
  filtro estricto por país puede dejar búsquedas legítimas sin resultados.
- Sin conexión (`navigator.onLine === false` o el propio `fetch` falla), la
  búsqueda lanza y el selector muestra un aviso claro; los alimentos
  "recientes" (`hipertrofia:foods:v1`) siguen disponibles porque son locales.
- Emoji por alimento vía `emojiForFood`: coincidencia de palabras clave sobre
  `categories_tags` + nombre, con `🍽️` como último recurso.

## Escáner de código de barras (cámara)

- El botón "📷 Escanear" del selector de alimentos (`FoodPickerSheet`) abre
  `BarcodeScanner`, que usa `@zxing/browser` (paquete en `package.json`) en
  vez del `BarcodeDetector` nativo del navegador porque Safari/iOS —el
  navegador real de esta app— no lo implementa.
- `@zxing/browser` se carga con `import("@zxing/browser")` dinámico dentro
  del `useEffect` de `BarcodeScanner`, no en el import estático de arriba del
  archivo: así Vite lo separa en su propio chunk y ese ~450 KB solo se
  descarga si el usuario llega a abrir el escáner, no en la carga inicial.
- Pide la cámara con `facingMode: "environment"` (no `exact`): en el móvil
  pide la trasera, pero si algún día se prueba en un portátil con solo
  webcam frontal no revienta, cae a la que haya. También pide
  `width/height: { ideal: 1280x720 }` — sin esto algunos móviles eligen una
  resolución por defecto insuficiente para leer bien un código de barras
  real (con cámara falsa de escritorio no se nota, ahí siempre sale nítido).
- `BrowserMultiFormatReader` se construye con `hints` (`DecodeHintType` de
  `@zxing/library`, importado también con `import()` dinámico junto a
  `@zxing/browser`): `POSSIBLE_FORMATS` restringido a formatos de código de
  barras de producto (EAN-13/8, UPC-A/E, Code128/39, ITF) para no perder
  frames probando QR/DataMatrix/Aztec/PDF417, que nunca van a matchear un
  producto — y `TRY_HARDER: true`, que hace la detección bastante más
  robusta en condiciones reales (foco imperfecto, algo de temblor de mano) a
  cambio de más CPU por frame; aceptable porque es un escaneo puntual, no
  algo corriendo en segundo plano todo el rato.
- **Bug real encontrado y corregido probando con cámara falsa de Chromium**
  (`--use-fake-device-for-media-stream` + un vídeo con un EAN-13 real
  generado con `bwip-js`): el callback de `decodeFromConstraints` puede
  dispararse — y detectar el código — *antes* de que la promesa que lo
  arranca resuelva y asigne la variable donde se guarda `controls`. Si el
  callback hace `c.stop()` sobre esa variable externa, salta un
  `ReferenceError` de TDZ que aborta la llamada a `onDetect` en silencio (el
  error lo traga el bucle interno de zxing, no llega a consola): la cámara
  se queda encendida y la app parece congelada en "Abriendo la cámara…" para
  siempre, aunque la lectura fue correcta. Con una lectura instantánea (como
  la de la cámara falsa, siempre enfocada y sin motion blur) esto pasa
  siempre; en un móvil real es más raro pero no imposible. Arreglo: usar el
  tercer argumento que el propio callback recibe (`controls`, distinto de la
  variable externa) para pararlo — es justo para eso que la API de zxing lo
  pasa. No repetir el patrón `const c = await decodeFromConstraints(...,
  callback-que-referencia-c)` en ningún sitio nuevo que toque esta librería.
- Al detectar un código, `BarcodeScanner` no dibuja su propio resultado: hace
  `onDetect(code)` → `FoodPickerSheet` mete el código en el mismo `q` que ya
  usa la búsqueda por texto, y el `useEffect` existente que ya distingue
  código de barras vs. texto (`looksLikeBarcode`) hace el resto. No hay
  ruta de resultados duplicada para el escáner.

## La rutina es un dato del perfil, no una constante (13/12/2026)

`DAYS` dejó de ser LA rutina: es la rutina **por defecto**. Cada perfil puede
tener la suya en `K_ROUTINE` (`{days, week}`), y mientras no la tenga se usa
`DAYS`. Esto entró para que otra persona pueda usar la app con su propia
rutina.

- `routineDays()` / `routineWeek()` / `tieneRutinaPropia()` son los accesores.
  **No vuelvas a leer `DAYS` directamente** salvo para construir la rutina por
  defecto: solo quedan tres usos legítimos y están ahí a propósito.
- **El reparto semanal va DENTRO de la rutina.** Si no, una rutina de 3 días
  seguiría repartiéndose con `DEFAULT_WEEK`, que asigna d1..d5 de lunes a
  sábado: el calendario pediría días que no existen y la pestaña Dieta
  calcularía mal qué días son de entreno. `routineWeek()` además convierte en
  descanso cualquier hueco que apunte a un día inexistente.
- La rutina vive a la vez en una **variable de módulo** (`RUTINA_PROPIA`) y en
  el estado de React. La variable existe porque `getDay` es una función suelta
  a la que llaman una docena de sitios sin pasar por React; el estado, para que
  la interfaz se repinte al editar. Se escriben **juntas** en `aplicarRutina`:
  si alguna vez solo se actualiza una, la app pinta una rutina y calcula con
  la otra.
- **`editarRutina(mutador)` es el único punto de escritura.** La primera
  edición MATERIALIZA la rutina: la copia desde `DAYS` con las sustituciones y
  el orden ya aplicados (`materializarRutina`) y después los borra. Desde ese
  momento sustituir o mover un ejercicio **edita la rutina**, no la tapa con un
  parche por posición — que es la causa raíz del fallo del Día 4. Por eso
  `getEffectiveDay` cortocircuita cuando hay rutina propia: volver a aplicar
  swaps y orden encima los duplicaría.
- `materializarRutina` **no pasa por `getEffectiveDay`** justamente por ese
  cortocircuito; aplica swaps y orden sobre `DAYS` por su cuenta.
- Verificado en navegador que **materializar no cambia nada de lo que se ve**:
  con un swap y un orden activos, una edición neutra (subir un ejercicio y
  volver a bajarlo) deja la lista idéntica, byte a byte en los nombres.
- **Borrar y restaurar son cosas distintas.** `restaurarRutina` borra
  `K_ROUTINE` y vuelve a `DAYS`; `borrarRutina` guarda `{days: [], week: [7
  nulls]}`, que deja el perfil **sin rutina**. Por eso `RUTINA_PROPIA` acepta
  `days: []`: comprueba que `days` sea un array, **no que tenga elementos**. Si
  volviera a exigir elementos, borrar la rutina haría reaparecer la del
  entrenador, que es justo lo contrario de lo que pidió el usuario.
- `sinRutina()` distingue el caso, y Inicio y Rutina lo usan para no mandar al
  calendario: sin rutina no hay ningún día que asignar y "Ir al calendario" era
  un callejón sin salida. Las dos pantallas mandan a Perfil.
- Borrar limpia también swaps, orden y `schedule`, y **no toca el historial**:
  va por id de ejercicio.
- "Rutina original" (`restaurarRutina`) borra `K_ROUTINE` y vuelve a `DAYS`.
  No recupera los swaps ni el orden que se absorbieron: volver a la original
  significa eso. El historial no se toca nunca, va por id de ejercicio.
- La interfaz de edición está en `RoutineView`, detrás del botón "↕ Editar
  rutina" (antes "Reordenar"): subir, bajar, ⚙ (parámetros, `SlotEditor`), −
  (quitar) y "+ Añadir ejercicio", que reutiliza `ExerciseSwapSheet`.
- En `SlotEditor`, **al cambiar el número de series hay que recortar o rellenar
  la lista de RIR**: se guarda un valor por serie y la pantalla de
  entrenamiento se quedaría sin RIR para la serie nueva.
- Al añadir un ejercicio los parámetros de partida se derivan de
  `muscleGroup` (grupos grandes 3×6-10 / 2,5 min; el resto 3×8-12 / 1,5-2 min)
  porque el catálogo **no marca compuesto vs aislamiento**. Eso llegará con el
  generador, que necesita músculo objetivo y patrón por ejercicio.

## Reglas de la rutina POR DEFECTO (la de Dani)

Están en la constante `DAYS`. Son de un entrenador: no las cambies por tu
cuenta ni "optimices" nada. Solo las cambia el usuario, pidiéndolo
explícitamente. **El generador de rutinas no debe escribir nunca aquí**: genera
rutinas de perfil, en `K_ROUTINE`.

**El 12/12/2026 el usuario reescribió entera la rutina desde una libreta
suya.** Los cinco días de abajo son los vigentes. Ya no queda nada del
reparto anterior.

- Día 1 — Pecho + Bíceps + Hombro (8 ejercicios, 23 series): fondos en
  paralelas → press inclinado con barra → press plano en máquina → press
  militar → elevaciones laterales → reverse pec deck → curl con mancuernas →
  curl bayesian.
- Día 2 — Espalda + Tríceps (7 ejercicios, 19 series): jalón al pecho →
  **jalón invertido unilateral** → seal row → remo en máquina T → **remo unilateral en máquina** →
  extensión de tríceps sobre la cabeza → press francés. Ojo: el remo
  unilateral del Día 2 es **en máquina** y el del Día 5 **en polea**; son dos
  ejercicios distintos con historiales separados, no los unifiques.
  **El 16/12/2026 el usuario avisó de que el segundo ejercicio no era el que
  pone: él hace el jalón unilateral con agarre supino.** Se RENOMBRÓ
  `unilateral-lat-pulldown` a "Jalón invertido unilateral" en vez de crear un
  ejercicio nuevo, porque el historial va por id y con un id nuevo habría
  empezado de cero: lo que lleva registrado en ese hueco siempre fue el
  invertido, solo que con el nombre equivocado. El agarre normal sigue en el
  catálogo ampliado como `unilateral-lat-pulldown-pronated`, para no perder la
  variante. Las dos comparten ilustración (RepDB no tiene un unilateral
  supino; el movimiento es el mismo y solo cambia el agarre).
- Día 3 — Pierna (6 ejercicios), orden exacto: abducción → curl femoral
  tumbado → extensión de cuádriceps → hack squat → **hip thrust** → gemelos.
  **Sin prensa.** El hip thrust sustituyó al peso muerto rumano. Primero
  heredó los parámetros de ese slot (3×6-10, RIR 2/1/1) y el usuario pidió
  recomendación: ahora es **3×8-12, RIR 1/0/0, 2,5 min**. El razonamiento,
  por si alguien lo revisa: en hip thrust pesado el límite suele ser la barra
  en la cadera y no el glúteo, y es de los ejercicios más seguros para llegar
  al fallo (espalda apoyada, y si no sale la repetición la barra baja sola),
  así que el RIR conservador del rumano no tenía sentido aquí.
- **`hip-thrust` tiene `muscleGroup: "Pierna"`, no "Glúteo", a propósito.**
  El calentamiento sale en la primera aparición de cada grupo dentro del día,
  así que con grupos finos el Día 3 sacaba tres tarjetas (Pierna → Glúteo →
  Pierna) en vez de una. **Corrección del 13/12/2026: `WARMUP` SÍ tiene hoy
  claves "Glúteo", "Cuádriceps" e "Isquiotibiales", con contenido**, así que
  ya no salen vacías — se añadieron después de escribir esta nota. Lo que
  sigue siendo cierto es que varios grupos finos en un día sacan varias
  tarjetas; de ahí que el día de pierna use "Pierna" en todo. Todo el día de pierna usa "Pierna", incluida `hip-abduction`,
  que también es un ejercicio de glúteo. Si añades otro ejercicio de glúteo
  o de isquio a ese día, ponle "Pierna" o añade la clave a `WARMUP`.
- `seated-leg-curl` tenía el mismo problema que `hip-thrust`: venía del
  catálogo ampliado con `muscleGroup: "Isquiotibiales"`, que tampoco es clave
  de `WARMUP`. Pasó a "Pierna" al entrar en el Día 5. **Revisa siempre el
  `muscleGroup` de un ejercicio del catálogo ampliado antes de meterlo en
  `DAYS`**: los del catálogo usan grupos finos (Glúteo, Isquiotibiales,
  Cuádriceps…) y los de la rutina usan los gruesos de `WARMUP`.
- Día 4 — Pecho + Bíceps + Hombro (7 ejercicios): press plano convergente →
  press inclinado con barra → pec deck → elevación lateral en polea → reverse
  pec deck → curl inclinado con mancuernas → curl predicador. **Ya no replica
  al Día 1**: comparte el press inclinado con barra y el reverse pec deck, y
  el resto son variantes distintas del mismo patrón (máquina convergente en
  vez de fondos, pec deck en vez de press plano, laterales en polea en vez de
  mancuerna, y los otros dos curls).
- Día 5 — Espalda + Tríceps + Pierna (8 ejercicios, 20 series): jalón neutro →
  remo unilateral en polea → press francés → extensión de tríceps sobre la
  cabeza → extensión de cuádriceps → curl femoral sentado → peso muerto
  rumano → gemelos. El rumano salió del Día 3 (lo sustituyó el hip thrust) y
  reapareció aquí, así que la rutina no se queda sin bisagra de cadera.
  El press francés y la extensión de tríceps se repiten del Día 2 a propósito:
  así los pidió. El remo unilateral no: el del Día 2 es en máquina y este en
  polea. En los días con dos sesiones del
  mismo músculo, la segunda lleva menos series (el bloque de tríceps es 3+3
  en el Día 2 y 3+2 en el Día 5).
- Total semanal: 98 series (23 + 19 + 17 + 19 + 20).
- **Reparto semanal** (`DEFAULT_WEEK`, índice 0 = lunes): lunes Día 1, martes
  Día 2, miércoles Día 3, **jueves descanso**, viernes Día 4, sábado Día 5,
  **domingo descanso**. Lo fijó el usuario el 12/12/2026. `DEFAULT_WEEK` es
  solo el valor por defecto: lo que el usuario asigne a una fecha concreta
  desde "Cambiar" en el calendario se guarda en `schedule` (dentro de
  `K_CFG`) y manda sobre esto.
- El objetivo calórico de la pestaña Dieta se deriva de `dayIdFor`, así que
  cambiar `DEFAULT_WEEK` cambia también qué días son de entreno y cuáles de
  descanso a efectos de nutrición. No hay que tocar nada aparte.
- **El press militar ya está permitido.** El prompt original decía "no añadir
  press militar salvo que posteriormente se solicite"; lo solicitó el
  12/12/2026 y está en el Día 1 como `overhead-press`. La regla anterior de
  mantener el catálogo de hombro sin empujes verticales ya no aplica.
- `optionalLast` era un flag muerto en el slot del peso muerto rumano (nadie
  lo leía nunca, venía del "2-3 series" del plan original). Desapareció con
  el rumano el 12/12. No lo reintroduzcas: si algún día hace falta una serie
  opcional, habrá que implementarla de verdad.
- Los parámetros de los ejercicios que entraron el 12/12 los puso Claude
  siguiendo el patrón del propio usuario, con su visto bueno, porque la
  libreta no los traía: básicos 3×6-10 RIR 1/0/0 con 2,5-3 min, aislamiento
  2-3×8-12 RIR 1/0 con 1,5-2 min. Si algún día da los suyos, mandan los suyos.
- Fuera de eso, series, rangos de repeticiones, RIR y descansos son los que
  están. No "optimizar" ninguno. Una sustitución de ejercicio (ver más abajo)
  mantiene intactos estos parámetros del slot; solo cambia qué ejercicio se
  hace.
- `inRoutine: true` marca los ejercicios que usa `DAYS`, y es lo que agrupa el
  selector de sustituciones bajo "En tu rutina". **Al cambiar `DAYS` hay que
  reconciliarlo en los dos sentidos**: marcar los que entran y desmarcar los
  que salen. El 12/12 salieron `chest-supported-row` y `cable-pullover`, y
  entraron `dips-chest`, `incline-barbell-press`, `t-bar-row` y
  `skull-crusher`. Un desajuste aquí no rompe nada visible, solo deja el
  selector mintiendo.

## Generador de rutinas (13/12/2026)

Motor de **reglas, no IA**, y a propósito: funciona sin conexión, da siempre lo
mismo para las mismas respuestas y no puede inventarse un ejercicio que no esté
en el catálogo ni en el gimnasio de la persona. `generarRutina` devuelve
`{days, week}`, la forma de `K_ROUTINE`. **Nunca escribe sobre `DAYS`.**

- `EX_TAGS` (ver arriba) es la base: sin músculo objetivo fino no hay énfasis.
- `volumenSemanal` **redistribuye, no acumula**: el énfasis suma un 50% al
  músculo elegido y resta un 25% a los grandes que no lo son. Si solo sumara,
  pedir énfasis en glúteo haría la rutina más larga en vez de mejor enfocada.
- `PLANTILLAS_DIAS` son repartos estándar escritos a mano (empuje/tirón/pierna,
  torso/pierna), no una fórmula: lo que importa es que cada músculo caiga 1-2
  veces por semana y no se junten dos días del mismo sitio.
- **Los secundarios descuentan volumen.** Tres remos ya dan trabajo de espalda
  alta; sin descontarlo, el generador añadía encima tres ejercicios más de
  espalda alta y salían días de 36 series y semanas de 117, cuando la rutina
  del propio usuario tiene 98 en cinco días. Un ejercicio descuenta sus series
  del objetivo principal y la mitad del secundario.
- **Dos pasadas**: primero un ejercicio a cada músculo del día, después se
  reparte lo que falte. Sin esto, `MAX_EJERCICIOS_DIA` se comía siempre al
  último músculo de la lista y los días de espalda salían sin un solo curl.
- **Los compuestos van primero solo en los músculos grandes.** En hombro
  lateral, bíceps, tríceps, gemelo o core el ejercicio principal ES el
  aislamiento: con la regla general, el remo al mentón abría todos los días de
  hombro por delante de las elevaciones laterales.
- **Máximo dos compuestos por músculo y día.** Si no, el día de isquios salía
  con peso muerto convencional, rumano con barra y rumano con mancuernas: el
  mismo movimiento tres veces.
- Un ejercicio no se repite dos veces en el mismo día (`enEsteDia`) ni más de
  dos veces en la semana (`usados`). El primer caso pasaba de verdad: un
  músculo lo elegía como principal y otro del mismo día lo repescaba por su
  objetivo secundario.
- El título del día sale de los músculos que **de verdad** acabaron en él, no
  de la plantilla: si el material disponible dejó alguno sin ejercicios, el
  nombre mentiría.
- `RoutineWizard` es el cuestionario, en Perfil → "Montar rutina". Cuatro
  preguntas (días, experiencia, dónde entrena, qué priorizar) y **vista previa
  en vivo**: el motor es determinista y tarda milisegundos, así que se
  regenera con cada cambio en vez de esconderse detrás de un botón de
  "generar".
- `usarRutinaGenerada` instala la rutina. **No pasa por `editarRutina`**,
  que materializa desde `DAYS`; aquí la rutina viene entera del generador.
  Guarda la configuración usada dentro de la rutina (`generada`).
- **Limpia el calendario (`schedule`) al instalar.** Sus asignaciones apuntan
  a ids de la rutina anterior (d1..d5) que en la nueva no existen: `getDay`
  devolvería null y el usuario vería días de descanso donde le toca entrenar,
  sin entender por qué.
- Si el perfil ya tiene rutina, el botón pide confirmación antes de
  sustituirla, diciendo que el historial no se toca.
- Verificado en navegador: la vista previa reacciona a cada opción (4 días/90
  series → 5 días/93 → +glúteo/99 → en casa/78), se guarda en el perfil
  activo, la tira semanal marca lunes/miércoles/viernes en una rutina de 3
  días, los tres días muestran los ejercicios generados, y **el perfil del
  usuario sigue con la rutina de su entrenador**.

### Regiones y patrones (13/12/2026)

El usuario vio que un día de pecho le salía con press de banca y press plano
convergente —lo mismo— y el de hombro con tres elevaciones laterales. De ahí
dos piezas que no se pueden quitar:

- **`pattern`, el quinto campo de `EX_TAGS`.** Un patrón de movimiento solo
  puede salir una vez por día. Press de banca y press convergente son los dos
  `press-horizontal`: juntos repiten, no dan variedad.
- **`REGIONES`: las plantillas de día usan GRUPOS, no músculos finos.** Pedir
  "pecho" no es pedir tres presses planos: es pecho superior y pecho medio. Y
  "hombro" son las tres cabezas del deltoides. El generador rota por las
  regiones de cada grupo, y en la primera pasada **da DOS ejercicios a los
  grupos con varias regiones**, para que el día toque al menos dos. Sin eso, el
  hombro se quedaba en elevaciones laterales y nada más.
- `MIN_EJERCICIOS_DIA` (6): con 5 días cada grupo aparece dos o tres veces y su
  volumen semanal se repartía tan fino que salían días de 4 ejercicios y 12
  series. Si el día se queda corto, se rellena por el grupo con más volumen
  pendiente.
- **La pasada que relaja el filtro de patrones se limita al MÍNIMO, no al
  máximo.** Cuando llegaba hasta `MAX_EJERCICIOS_DIA` colaba peso muerto
  rumano con barra y con mancuernas en el mismo día. Existe para que un grupo
  con pocos ejercicios disponibles (en casa) no se quede corto solo por no
  repetir patrón.
- `GRUPOS_GRANDES` y `MUSCULOS_GRANDES` son listas distintas a propósito:
  "hombro" es un grupo pequeño en volumen, pero dentro de él ninguna cabeza se
  entrena con compuestos.
- Barrido de las **180 combinaciones** (días × nivel × material × énfasis): sin
  ejercicios repetidos en un día, material siempre correcto, volumen entre 40 y
  140 series y ningún día por debajo de 4 ejercicios.

### Lo que la revisión de las rutinas generadas destapó

Generar rutinas y leerlas encontró errores que ni compilar ni los tests
pillaban. Si se toca el generador, hay que volver a leer rutinas de verdad:

- **Press francés, pressdown y extensión sobre la cabeza estaban etiquetados
  como BÍCEPS.** El patrón `braquial \(` casaba con "Tríceps braquial (porción
  larga)" antes que el patrón de tríceps. Se vio porque aparecían tríceps en un
  día de espalda y bíceps.
- De ahí salió la **verificación cruzada contra `muscleGroup`**, que es la que
  había que hacer desde el principio: si un ejercicio tiene `muscleGroup:
  "Tríceps"` y objetivo `biceps`, algo está mal. Reveló 8 desajustes, 3 de
  ellos errores reales (los tríceps y la elevación de piernas colgado, que
  salía como antebrazo por los flexores del agarre).
- Los otros 5 eran intencionados: step-up y sentadilla sumo clasificados por
  evidencia en contra del grupo del catálogo, el pullover (que trabaja los
  dos), y "Gemelos", que usa "Pierna" por el calentamiento.

## Ilustraciones de los ejercicios (15/12/2026)

Los **98 ejercicios del catálogo tienen sus dos poses** en
`public/images/poses/<id>-start.webp` y `-peak.webp`. El mecanismo ya existía
(`mediaCandidates` + `ExerciseMedia`, que alterna cada 900 ms por opacidad);
lo que faltaban eran los archivos.

- Vienen de **RepDB** (`github.com/sergei-argutin/exercise-dataset`), tier
  gratuito. **La licencia obliga a una atribución visible y está al final de
  Perfil**: "Exercise data by RepDB (repdb.co)". No la quites mientras estén
  las imágenes. Permite redimensionar y recortar para uso en la app; no
  republicar el conjunto como dataset. Se descartó free-exercise-db porque su
  propio mantenedor admite que la licencia de las imágenes no está
  documentada.
- El procesado está documentado en `public/images/README.md`. Las dos cosas
  que no son obvias: el fondo se quita **por color** y no con un relleno desde
  los bordes (el relleno no alcanza el fondo encerrado —entre las barras de
  unos fondos en paralelas— y dejaba un parche azul dentro del dibujo), y las
  dos poses se recortan con el **encuadre común**, porque por separado quedan
  a escalas distintas y la animación da un salto en cada cambio.
- **`ExerciseMedia` fuerza `objectFit: "contain"` para las poses**, pase lo
  que pase en el prop: vienen ya recortadas al dibujo, y con "cover" en la
  ficha del ejercicio (caja 4/3) el muñeco perdía cabeza y pies. Las
  animaciones y las miniaturas de YouTube siguen con "cover".
- **El emparejamiento se revisó mirando las 98 ilustraciones**, no solo
  comprobando que cargaban. El emparejador por parecido de nombres desviaba
  8 ejercicios aunque el id exacto existía en RepDB: `t-bar-row` acabó en una
  máquina de remo de cardio y `drag-curl` en un curl con barra normal. Regla:
  **si el id existe igual en RepDB, ese es el acierto**; el parecido de
  nombres solo para los que no. Si algún día se añaden ejercicios, mira las
  imágenes antes de darlo por bueno.
- **`MEDIA_BASE` se construye con `import.meta.env.BASE_URL`, no es
  `"/images"`.** Era absoluta y en producción las imágenes daban 404: la app
  vive en `dapuga1999.github.io/Hipertrofia-/` y `/images/...` apunta a la
  raíz del dominio. **Servida desde la raíz funciona igual de bien**, así que
  `vite preview` a secas NO reproduce el fallo: para probar rutas hay que
  copiar `dist/` a un subdirectorio y servirlo desde ahí. Fue justo así como
  se coló: todo verificado en local, y en el móvil no se veía ni una imagen.
- De `animations/` solo se prueba `<id>.webp`. Antes se probaban cuatro
  extensiones y, con esa carpeta vacía, eran cuatro descargas fallidas por
  ejercicio antes de caer a las poses. Un gif/png/jpg se declara en
  `MEDIA_OVERRIDES`.
- Son 3,9 MB en total (~18 KB cada una, 384×384). **El service worker no
  precachea**: es cache-first bajo demanda, así que cada ilustración se baja
  la primera vez que se ve y queda guardada. No metas un `addAll` con estas
  imágenes o la primera carga en el gimnasio se va a 4 MB de golpe.

## Lógica de progresión

En `getProgression`. Compara con la última sesión del mismo rango:

- Todas las series llegan al tope del rango → SUBE EL PESO (+1 / +2,5 / +5 kg
  según la carga).
- Todas dentro del rango pero sin llegar al tope → MANTÉN EL PESO.
- Alguna por debajo del mínimo → MANTÉN E INTENTA MEJORAR LAS REPETICIONES.

No subir peso solo porque la primera serie llegue al tope.

## Prioridades de diseño

Móvil primero, y concretamente: móvil con las manos sudadas, entre series, con
prisa. Áreas de toque grandes, jerarquía clara, cero adornos.

### Sistema de temas (12/12/2026)

- **`C` ya no guarda colores: guarda `"var(--x)"`.** Los valores reales están
  en el `<style>` de `index.html`, en dos bloques: `:root[data-theme="dark"]`
  y `:root[data-theme="light"]`. Cambiar el tema es poner `data-theme` en
  `<html>`; el navegador repinta solo, sin re-render de React ni pasar el tema
  por props a los ~60 componentes. **Todo token tiene que existir en los dos
  bloques** o el tema claro hereda un color oscuro sin avisar.
- Consecuencia a tener presente: `C.chalk` es la cadena `"var(--chalk)"`, no
  un hex. Sirve para CSS y para atributos `fill`/`stroke` de SVG, pero **no**
  para aritmética de color ni para un `<canvas>`. Si algún día hace falta el
  valor real: `getComputedStyle(document.documentElement).getPropertyValue("--chalk")`.
- **Nunca pongas un color literal en un estilo nuevo.** Si falta un token,
  añádelo a los dos bloques. Las dos únicas excepciones vivas son el `#000`
  del iframe de vídeo (letterbox, negro en ambos temas) y los acentos, que
  son iguales en ambos.
- Acento por área, según el brief de identidad: violeta `--brand` `#8B5CF6`
  (marca, IA, acciones principales, Inicio y Perfil), azul `--train` `#3B82F6`
  (entrenamiento), verde `--diet` `#22C55E` (nutrición), ámbar `--prog`
  `#F59E0B` (progreso). `C.signal` **es el azul de entrenamiento**: se llama
  así por herencia, porque era el acento único de la app. La píldora activa de
  la barra inferior usa `color-mix` del acento de su área al 14%.
- El CTA del Dashboard ("Empezar entrenamiento" en Inicio) usa `variant="brand"`
  (violeta, acción principal de la app); el mismo botón dentro de la pestaña
  Rutina sigue en `"signal"` porque ya está en contexto de entrenamiento. No
  los unifiques.
- **El tema se aplica antes del primer pintado**, con un script inline sin
  `defer` en el `<head>`. Si eso se moviera a React, el primer frame saldría
  con el tema por defecto y se vería el destello. `applyTheme()` en `App.jsx`
  repite ese mismo cálculo: si tocas uno, toca el otro o divergen.
- **`hipertrofia:theme:v1` se guarda en crudo con `localStorage.setItem`, NO
  con `saveKey`.** `saveKey` serializa a JSON (`'"dark"'`, con comillas) y el
  script inline la lee tal cual: con comillas no casaría la comparación y el
  tema claro no se aplicaría. Es la única clave de la app que se salta
  `loadKey`/`saveKey`, a propósito.
- En "Automático" hay un `useEffect` escuchando `prefers-color-scheme` para
  reaccionar a que el sistema cambie con la app ya abierta.
- Verificado en navegador real: cambio instantáneo sin recargar, persistencia
  tras recarga, automático siguiendo al sistema en ambos sentidos, y cero
  destello (14 muestras desde el `commit` de la navegación, todas con el tema
  correcto).

### Resto

- Paleta: grafito/blanco según el tema + un acento por área (arriba). `Btn`
  tiene variantes `"brand"`, `"signal"` y `"diet"`, y `Chart` acepta un prop
  `color` (por defecto el azul de entrenamiento) precisamente para esto — no
  generalices el azul de vuelta ahí pensando que es un descuido.
- Respetar siempre `env(safe-area-inset-top/bottom)`: en modo standalone iOS
  no hay barra de navegador y el contenido se mete bajo la hora.
- En standalone tampoco existe el gesto de volver atrás del navegador. Hay un
  `useSwipeBack` propio. Si añades pantallas nuevas, engánchalas ahí.

## Cómo desplegar

Automático: cada `git push` a `main` dispara
`.github/workflows/deploy.yml`, que hace `npm ci && npm run build` y publica
`dist/` en GitHub Pages. No hay que subir `dist/` a mano ni commitearlo (está
en `.gitignore`). Requiere, una única vez, tener activado en el repo
*Settings → Pages → Build and deployment → Source: GitHub Actions*.

Para probar el build en local antes de pushear:

```bash
npm install
npm run build       # genera dist/
npm run preview      # sirve dist/ para revisarlo
```

## Pendientes

- Exportar/importar el historial desde la propia app (ahora solo por consola).
- Notificación de fin de descanso con la app cerrada (requiere Capacitor).

## Cómo trabajar aquí

- Verificar los cambios en un navegador real antes de darlos por buenos. Ya se
  colaron así dos fallos: el diseño roto por asumir Tailwind, y el cronómetro
  congelándose al bloquear la pantalla.
- El cronómetro debe calcularse con marcas de tiempo (`Date.now()`), nunca
  decrementando un contador: se para al bloquear el móvil.
- Nunca pongas `overflowX: "hidden"` sin fijar también `overflowY` en un
  contenedor que sea ancestro de un `position: "sticky"` (p. ej. el `<div>`
  raíz de `App()`). El navegador fuerza el eje sin fijar a `auto` aunque lo
  pongas explícito en `"visible"`, y eso convierte ese contenedor en el
  "scroll container" del sticky en vez del viewport — el header sticky dejaba
  de pegarse y se iba con el scroll. Si hace falta cortar desbordamiento
  horizontal, hazlo en un contenedor que no envuelva a los headers sticky
  (`WorkoutScreen`, `WeekStrip` en `RoutineView`), no en el root de `App()`.
- Los inputs necesitan `font-size: 16px` o iOS hace zoom al tocarlos.
- Nada de `localStorage` dentro de artifacts de Claude.ai — ahí usa
  `window.storage`. El proyecto real sí usa `localStorage`.
