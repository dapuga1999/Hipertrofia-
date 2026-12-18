import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";

/* ============================================================================
   PALETA / TOKENS
   Monocromo grafito + un único acento (naranja señal) reservado para el
   esfuerzo: RIR 0, series al fallo y el veredicto de progresión.
   ========================================================================== */
/* La paleta NO guarda colores: guarda referencias a las variables CSS que
   define index.html. Así el tema se cambia poniendo `data-theme` en <html> y
   repinta todo de golpe, sin re-render de React ni pasar el tema por props.
   Consecuencia a tener presente: `C.x` es la cadena "var(--x)", no un hex. No
   sirve para hacer cálculos de color ni para un <canvas>; para CSS y SVG sí. */
const C = {
  ink: "var(--ink)",
  panel: "var(--panel)",
  panel2: "var(--panel2)",
  line: "var(--line)",
  line2: "var(--line2)",
  chalk: "var(--chalk)",
  muted: "var(--muted)",
  dim: "var(--dim)",

  /* `signal` es el acento de ENTRENAMIENTO (azul). Se llama así por herencia:
     era el acento único de la app antes de que hubiera uno por área. */
  signal: "var(--train)",
  signalDim: "var(--trainDim)",
  signalSoft: "var(--trainDim)",
  signalTint: "var(--trainTint)",

  brand: "var(--brand)", // identidad PRYME: acciones principales e IA
  brandDim: "var(--brandDim)",
  brandTint: "var(--brandTint)",

  dietAccent: "var(--diet)",
  dietAccentDim: "var(--dietDim)",
  dietTint: "var(--dietTint)",

  progAccent: "var(--prog)", // progreso
  progTint: "var(--progTint)",

  ok: "var(--diet)",
  muscle: "var(--muscle)", // resaltado de grupo muscular en las siluetas del selector
  onAccent: "var(--onAccent)", // texto/iconos sobre un acento relleno
  scrim: "var(--scrim)",
  navBg: "var(--navBg)",
  spot: "var(--spot)",
};

/* Clave y valores del selector de apariencia. "auto" sigue al sistema. */
const K_THEME = "hipertrofia:theme:v1";
const THEMES = [
  { id: "dark", label: "Oscuro" },
  { id: "light", label: "Claro" },
  { id: "auto", label: "Automático" },
];

/* Única fuente de verdad para aplicar el tema. El mismo cálculo que hace el
   script inline de index.html, para que no diverjan. */
function applyTheme(pref) {
  const auto = window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  const tema = pref === "auto" ? auto : pref;
  document.documentElement.setAttribute("data-theme", tema);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", tema === "light" ? "#F5F5F7" : "#101114");
  return tema;
}

const FONT =
  '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Segoe UI", Roboto, sans-serif';

/* ============================================================================
   1. VÍDEOS  —  ARCHIVO ÚNICO DE CONFIGURACIÓN
   ----------------------------------------------------------------------------
   No se inventan IDs de YouTube. Rellena aquí el videoId de cada ejercicio
   (el trozo que va después de v= en la URL) y el reproductor funcionará solo.
   También puedes pegarlos desde Ajustes → Vídeos sin tocar el código.
   ========================================================================== */
const EXERCISE_VIDEOS = {
  "incline-dumbbell-curl": { provider: "youtube", videoId: "" },
  "preacher-curl": { provider: "youtube", videoId: "" },
  "incline-dumbbell-press": { provider: "youtube", videoId: "" },
  "machine-chest-press": { provider: "youtube", videoId: "" },
  "cable-fly": { provider: "youtube", videoId: "" },
  "lateral-raise": { provider: "youtube", videoId: "" },
  "reverse-pec-deck": { provider: "youtube", videoId: "" },
  "overhead-triceps-extension": { provider: "youtube", videoId: "" },
  "triceps-pressdown": { provider: "youtube", videoId: "" },
  "unilateral-triceps-extension": { provider: "youtube", videoId: "" },
  "lat-pulldown": { provider: "youtube", videoId: "" },
  "chest-supported-row": { provider: "youtube", videoId: "" },
  "unilateral-cable-row": { provider: "youtube", videoId: "" },
  "cable-pullover": { provider: "youtube", videoId: "" },
  "pullup-neutral-pulldown": { provider: "youtube", videoId: "" },
  "machine-row": { provider: "youtube", videoId: "" },
  "hip-abduction": { provider: "youtube", videoId: "" },
  "lying-leg-curl": { provider: "youtube", videoId: "" },
  "leg-extension": { provider: "youtube", videoId: "" },
  "hack-squat": { provider: "youtube", videoId: "" },
  "romanian-deadlift": { provider: "youtube", videoId: "" },
  "calf-raise": { provider: "youtube", videoId: "" },
};

/* ============================================================================
   1b. ILUSTRACIONES / ANIMACIONES
   ----------------------------------------------------------------------------
   La app busca los archivos por convención, en este orden, y usa el primero
   que exista. Si no hay ninguno, cae en la miniatura del vídeo de YouTube.

     images/animations/<id>.webp          → animación en bucle (WebP animado)
     images/poses/<id>-start.webp
     images/poses/<id>-peak.webp          → dos poses que la app alterna sola

   <id> es el identificador del ejercicio (p. ej. "incline-dumbbell-curl").
   Puedes forzar una ruta concreta en MEDIA_OVERRIDES.
   ========================================================================== */
/* Ruta RELATIVA a la base de la app, no "/images". La app vive en
   dapuga1999.github.io/Hipertrofia-/, así que una ruta que empiece por "/"
   apunta a la raíz del dominio y da 404 en producción. Servida desde la raíz
   —como en `vite preview` sin más— funciona igual de bien, así que esto no se
   ve si solo se prueba ahí: hay que probar bajo un subdirectorio. */
const MEDIA_BASE = `${import.meta.env.BASE_URL}images`.replace(/\/\/+/g, "/");
const MEDIA_OVERRIDES = {
  // "hack-squat": { animation: "./images/animations/hack-squat.webp" },
  // "preacher-curl": { poses: ["./mis/curl-a.webp", "./mis/curl-b.webp"] },
};
const POSE_INTERVAL = 900; // ms entre poses

function mediaCandidates(exId, videos, custom) {
  const o = MEDIA_OVERRIDES[exId] || {};
  const list = [];
  if (custom && custom[exId]) list.push({ type: "animation", src: custom[exId] });
  if (o.animation) list.push({ type: "animation", src: o.animation });
  /* Solo .webp a ciegas. Antes se probaban cuatro extensiones y, con la
     carpeta de animaciones vacía, eran 4 descargas fallidas por ejercicio en
     cada pantalla antes de caer a las poses. Un gif/png/jpg suelto se declara
     en MEDIA_OVERRIDES. */
  list.push({ type: "animation", src: `${MEDIA_BASE}/animations/${exId}.webp` });
  if (o.poses?.length === 2) list.push({ type: "poses", src: o.poses });
  list.push({
    type: "poses",
    src: [`${MEDIA_BASE}/poses/${exId}-start.webp`, `${MEDIA_BASE}/poses/${exId}-peak.webp`],
  });
  const t = thumbUrl(videos, exId);
  if (t) list.push({ type: "thumb", src: t });
  return list;
}

/* ============================================================================
   2. CATÁLOGO DE EJERCICIOS
   ========================================================================== */
const EXERCISES = {
  "incline-dumbbell-curl": {
    id: "incline-dumbbell-curl",
    inRoutine: true,
    name: "Curl inclinado con mancuernas",
    short: "Curl inclinado",
    muscleGroup: "Bíceps",
    primary: ["Bíceps braquial (porción larga)"],
    secondary: ["Braquial", "Braquiorradial"],
    howTo:
      "Curl con el brazo por detrás del tronco. La posición estirada del bíceps es el punto fuerte de este ejercicio: se entrena mejor la porción larga.",
    setup: [
      "Banco a 45-60°, espalda apoyada en todo momento.",
      "Brazos colgando en vertical, ligeramente por detrás del cuerpo.",
      "Agarre supino, muñeca neutra y firme.",
      "Hombros atrás y abajo, pecho alto.",
      "Pies en el suelo dando estabilidad.",
    ],
    execution: [
      "Flexiona el codo sin mover el brazo del sitio.",
      "Sube hasta contraer, sin llevar el codo hacia delante.",
      "Aprieta arriba medio segundo.",
      "Baja controlado 2-3 segundos hasta el estiramiento completo.",
    ],
    mistakes: [
      "Balancear el cuerpo o despegar la espalda del banco.",
      "Usar impulso en la subida.",
      "Adelantar el hombro para ayudarse.",
      "Cortar el recorrido abajo y perder el estiramiento.",
      "Muñeca doblada hacia atrás.",
    ],
    cues: ["Controla la bajada.", "No adelantes el hombro.", "Aprieta arriba.", "Solo se mueve el antebrazo."],
    alternatives: ["Curl con mancuernas de pie", "Curl en banco a 45° unilateral", "Curl en polea baja tras el cuerpo"],
  },
  "preacher-curl": {
    id: "preacher-curl",
    inRoutine: true,
    name: "Curl predicador",
    short: "Curl predicador",
    muscleGroup: "Bíceps",
    primary: ["Bíceps braquial (porción corta)"],
    secondary: ["Braquial"],
    howTo:
      "Brazo por delante del tronco y apoyado. Máxima tensión en la parte media-final del recorrido y cero posibilidad de trampa.",
    setup: [
      "Ajusta el banco: la axila debe apoyar arriba del respaldo.",
      "Tríceps apoyado en todo el recorrido.",
      "Agarre supino a la anchura de los hombros.",
      "Hombros bajos, sin encogerlos.",
      "Pies firmes en el suelo.",
    ],
    execution: [
      "Parte con el codo casi extendido, sin bloquear de golpe.",
      "Flexiona subiendo hasta antes de perder tensión.",
      "Pausa breve en la contracción.",
      "Baja lento hasta la extensión controlada.",
    ],
    mistakes: [
      "Despegar el codo o el tríceps del apoyo.",
      "Extender de golpe abajo (riesgo en el codo).",
      "Levantar el culo del asiento para ayudarse.",
      "Subir demasiado y descargar la tensión.",
    ],
    cues: ["Tríceps pegado al banco.", "Extiende sin rebotar.", "Sube apretando, no lanzando."],
    alternatives: ["Curl predicador en máquina", "Curl concentrado", "Curl en polea con banco predicador"],
  },
  "dumbbell-curl": {
    id: "dumbbell-curl",
    inRoutine: true,
    name: "Curl con mancuernas",
    short: "Curl mancuernas",
    muscleGroup: "Bíceps",
    primary: ["Bíceps braquial"],
    secondary: ["Braquial", "Braquiorradial"],
    howTo:
      "El curl básico de pie. Brazo en línea con el tronco: trabaja el bíceps en todo el recorrido y permite supinar al subir, cosa que con barra no puedes.",
    setup: [
      "De pie, pies a la anchura de las caderas.",
      "Mancuernas a los lados, agarre supino o neutro al inicio.",
      "Codos pegados al costado y ligeramente por delante del tronco.",
      "Hombros atrás y abajo, pecho alto.",
      "Core activo para no arquear la lumbar.",
    ],
    execution: [
      "Flexiona el codo sin que se mueva del costado.",
      "Si partes de agarre neutro, supina la muñeca según subes.",
      "Aprieta arriba medio segundo, sin llevar el codo hacia delante.",
      "Baja controlado 2-3 segundos hasta la extensión completa.",
    ],
    mistakes: [
      "Balancear el tronco para impulsar el peso.",
      "Adelantar el codo y convertirlo en una elevación frontal.",
      "Encoger los hombros al subir.",
      "Cortar el recorrido abajo sin extender del todo.",
      "Muñeca doblada hacia atrás.",
    ],
    cues: ["Codos clavados al costado.", "Sin impulso de cadera.", "Baja lento.", "Extiende del todo abajo."],
    alternatives: ["Curl con barra", "Curl alterno con mancuernas", "Curl en polea baja"],
  },
  "bayesian-curl": {
    id: "bayesian-curl",
    inRoutine: true,
    name: "Curl bayesian",
    short: "Curl bayesian",
    muscleGroup: "Bíceps",
    primary: ["Bíceps braquial (porción larga)"],
    secondary: ["Braquial", "Braquiorradial"],
    howTo:
      "Curl en polea con el brazo por detrás del tronco. La polea mantiene tensión justo en el estiramiento, que es donde el curl con mancuernas la pierde.",
    setup: [
      "Polea baja con agarre individual, de espaldas a la máquina.",
      "Da un paso adelante hasta notar tensión con el brazo estirado atrás.",
      "Un pie adelantado, tronco ligeramente inclinado hacia delante.",
      "Brazo colgando por detrás de la línea del cuerpo, agarre supino.",
      "Hombro bajo y estable, mano libre en la cadera o apoyada.",
    ],
    execution: [
      "Parte del estiramiento completo, con el codo detrás del tronco.",
      "Flexiona el codo sin dejar que se adelante.",
      "Aprieta arriba un instante.",
      "Vuelve lento hasta el estiramiento máximo, sin soltar la tensión.",
    ],
    mistakes: [
      "Dejar que el codo se vaya hacia delante y perder la posición estirada.",
      "Rotar el tronco o echarse atrás para ayudarse.",
      "Demasiado peso: la polea te arrastra y pierdes el control abajo.",
      "Elevar el hombro al subir.",
      "Colocarse demasiado cerca de la polea y quedarte sin tensión abajo.",
    ],
    cues: ["El codo se queda detrás.", "Estira del todo abajo.", "Mismo recorrido en los dos brazos."],
    alternatives: ["Curl inclinado con mancuernas", "Curl en polea baja tras el cuerpo", "Curl araña"],
  },
  "incline-dumbbell-press": {
    id: "incline-dumbbell-press",
    name: "Press inclinado con mancuernas",
    short: "Press inclinado",
    muscleGroup: "Pecho",
    primary: ["Pectoral mayor (porción clavicular)"],
    secondary: ["Deltoides anterior", "Tríceps"],
    howTo:
      "Empuje sobre banco inclinado. Es el básico del día: prioriza la carga progresiva y el recorrido completo.",
    setup: [
      "Banco entre 30 y 45°. Más de 45° pasa el trabajo al hombro.",
      "Escápulas retraídas y deprimidas contra el banco.",
      "Pies firmes en el suelo, tres puntos de apoyo.",
      "Mancuernas en línea con la parte alta del pecho.",
      "Muñecas rectas, no hacia atrás.",
    ],
    execution: [
      "Baja controlado hasta sentir estiramiento en el pecho.",
      "Codos a unos 45-60° respecto al tronco.",
      "Empuja juntando ligeramente las mancuernas arriba.",
      "No bloquees ni choques las mancuernas.",
    ],
    mistakes: [
      "Abrir los codos a 90° y cargar el hombro.",
      "Despegar la espalda alta o hacer puente excesivo.",
      "Bajar poco recorrido por exceso de peso.",
      "Rebotar en la parte baja.",
      "Perder la retracción escapular al fatigarse.",
    ],
    cues: ["Pecho alto, escápulas fijas.", "Codos ligeramente cerrados.", "Baja lento, empuja fuerte."],
    alternatives: ["Press inclinado en máquina", "Press inclinado en multipower", "Press inclinado con barra"],
  },
  "machine-chest-press": {
    id: "machine-chest-press",
    inRoutine: true,
    name: "Press plano en máquina",
    short: "Press plano máquina",
    muscleGroup: "Pecho",
    primary: ["Pectoral mayor (porción esternal)"],
    secondary: ["Deltoides anterior", "Tríceps"],
    howTo:
      "Empuje horizontal guiado. Al no tener que estabilizar puedes llevar las series muy cerca del fallo con seguridad.",
    setup: [
      "Ajusta el asiento: agarres a la altura media del pecho.",
      "Espalda pegada al respaldo, escápulas atrás.",
      "Pies planos en el suelo.",
      "Agarre a la anchura natural, muñeca neutra.",
      "Hombros abajo, no encogidos.",
    ],
    execution: [
      "Empuja hasta casi extender, sin bloquear el codo.",
      "Vuelve controlado hasta sentir estiramiento en el pecho.",
      "Mantén el codo por debajo de la línea del hombro.",
      "Ritmo constante, sin rebote en el tope de las placas.",
    ],
    mistakes: [
      "Asiento mal ajustado (agarres a la altura del cuello).",
      "Despegar la espalda del respaldo al empujar.",
      "Encoger los hombros hacia las orejas.",
      "Recorrido corto para mover más placas.",
    ],
    cues: ["Aleja las manos del pecho.", "Hombros abajo.", "Estira al volver."],
    alternatives: ["Press banca con mancuernas", "Press en multipower", "Fondos en paralelas con lastre"],
  },
  "cable-fly": {
    id: "cable-fly",
    name: "Aperturas en polea",
    short: "Aperturas polea",
    muscleGroup: "Pecho",
    primary: ["Pectoral mayor"],
    secondary: ["Deltoides anterior"],
    howTo:
      "Aislamiento del pecho con tensión constante. Aquí no busques peso: busca estiramiento y contracción limpia.",
    setup: [
      "Poleas a la altura de los hombros o un poco por encima.",
      "Un pie adelantado, tronco ligeramente inclinado.",
      "Codos con una flexión fija de 10-20°.",
      "Escápulas atrás, pecho abierto.",
      "Core activo para no arquearte.",
    ],
    execution: [
      "Junta las manos describiendo un arco, no empujando.",
      "Cruza ligeramente las manos al final para más contracción.",
      "Aprieta un segundo.",
      "Abre lento hasta sentir el estiramiento completo.",
    ],
    mistakes: [
      "Convertirlo en un press flexionando y extendiendo el codo.",
      "Usar demasiado peso y balancear el cuerpo.",
      "Adelantar los hombros al juntar.",
      "Cortar el estiramiento final.",
    ],
    cues: ["Abraza, no empujes.", "Codo fijo.", "Estira sin soltar la tensión."],
    alternatives: ["Pec deck", "Aperturas con mancuernas en banco", "Cruce de poleas altas"],
  },
  "converging-chest-press": {
    id: "converging-chest-press",
    inRoutine: true,
    name: "Press plano convergente",
    short: "Press convergente",
    muscleGroup: "Pecho",
    primary: ["Pectoral mayor (porción esternal)"],
    secondary: ["Deltoides anterior", "Tríceps"],
    howTo:
      "Press en máquina cuyos brazos convergen hacia el centro al empujar. Junta la aducción del pectoral con la estabilidad de una máquina, así que puedes apurar las series sin riesgo.",
    setup: [
      "Ajusta el asiento: los agarres a la altura media del pecho.",
      "Espalda pegada al respaldo, escápulas atrás y abajo.",
      "Pies planos en el suelo, core firme.",
      "Agarre a la anchura natural, muñecas neutras.",
      "Hombros lejos de las orejas antes de empezar.",
    ],
    execution: [
      "Empuja dejando que los brazos se junten en el camino.",
      "Aprieta el pecho al final, sin bloquear el codo de golpe.",
      "Vuelve controlado hasta sentir estiramiento en el pectoral.",
      "Mantén el codo por debajo de la línea del hombro.",
    ],
    mistakes: [
      "Asiento alto y agarres a la altura del cuello.",
      "Despegar la espalda del respaldo para empujar más.",
      "Encoger los hombros al final del empuje.",
      "Recorrido corto por exceso de carga.",
    ],
    cues: ["Junta las manos al empujar.", "Hombros abajo.", "Estira al volver."],
    alternatives: ["Press plano en máquina", "Press banca con mancuernas", "Press en multipower"],
  },
  "pec-deck": {
    id: "pec-deck",
    inRoutine: true,
    name: "Pec deck",
    short: "Pec deck",
    muscleGroup: "Pecho",
    primary: ["Pectoral mayor"],
    secondary: ["Deltoides anterior"],
    howTo:
      "Apertura guiada en máquina. El codo va fijo todo el recorrido, así que el pectoral trabaja aislado y sin que el tríceps ayude.",
    setup: [
      "Asiento ajustado: agarres a la altura del pecho, no del hombro.",
      "Espalda y cabeza apoyadas en el respaldo.",
      "Antebrazos o manos contra las almohadillas, codos ligeramente flexionados.",
      "Pecho alto, escápulas atrás.",
      "Pies firmes en el suelo.",
    ],
    execution: [
      "Junta los brazos en arco hasta que las almohadillas casi se toquen.",
      "Aprieta un segundo en la contracción.",
      "Abre lento hasta sentir el estiramiento del pectoral.",
      "No dejes chocar las placas al volver.",
    ],
    mistakes: [
      "Flexionar y extender el codo, convirtiéndolo en un press.",
      "Abrir más allá del rango cómodo del hombro.",
      "Adelantar los hombros al juntar.",
      "Despegar la espalda del respaldo.",
    ],
    cues: ["Codo fijo.", "Abraza, no empujes.", "Aprieta en el centro."],
    alternatives: ["Aperturas en polea", "Aperturas con mancuernas en banco", "Cruce de poleas"],
  },
  "overhead-press": {
    id: "overhead-press",
    inRoutine: true,
    name: "Press militar",
    short: "Press militar",
    muscleGroup: "Hombro",
    primary: ["Deltoides anterior"],
    secondary: ["Deltoides lateral", "Tríceps", "Trapecio superior"],
    howTo:
      "Empuje vertical con barra. Es el básico de hombro: prioriza la carga progresiva y un recorrido completo sin comprometer la lumbar.",
    setup: [
      "Barra a la altura de las clavículas, agarre algo más ancho que los hombros.",
      "Codos ligeramente por delante de la barra, no abiertos del todo.",
      "Pies a la anchura de las caderas, glúteo y core apretados.",
      "Muñecas rectas, barra apoyada en la base de la palma.",
      "Mirada al frente, costillas abajo.",
    ],
    execution: [
      "Empuja la barra en vertical, apartando la cabeza hacia atrás lo justo.",
      "En cuanto pasa la frente, mete la cabeza y termina con la barra sobre la coronilla.",
      "Bloquea arriba con los codos extendidos y el tronco firme.",
      "Baja controlado hasta las clavículas sin rebotar.",
    ],
    mistakes: [
      "Arquear la lumbar para sacar el peso.",
      "Dejar la barra por delante y empujar en diagonal.",
      "Abrir los codos a 90° al bajar.",
      "Rebotar en la parte baja usando las piernas.",
      "Encoger los hombros antes de empezar el empuje.",
    ],
    cues: ["Glúteo y abdomen apretados.", "Barra en línea con el mediopié.", "Mete la cabeza al pasar la frente."],
    alternatives: ["Press militar sentado con mancuernas", "Press en multipower", "Press de hombro en máquina"],
  },
  "lateral-raise": {
    id: "lateral-raise",
    inRoutine: true,
    name: "Elevaciones laterales",
    short: "Elevaciones laterales",
    muscleGroup: "Hombro",
    primary: ["Deltoides lateral"],
    secondary: ["Deltoides anterior", "Trapecio superior"],
    howTo:
      "El ejercicio clave para la anchura del hombro. Peso moderado, recorrido limpio y muchas repeticiones de calidad.",
    setup: [
      "De pie, pies a la anchura de las caderas.",
      "Mancuernas a los lados o ligeramente por delante.",
      "Ligera inclinación del tronco hacia delante (5-10°).",
      "Codos casi extendidos con flexión mínima.",
      "Hombros abajo antes de empezar.",
    ],
    execution: [
      "Sube llevando los codos hacia fuera, no las manos.",
      "Detente a la altura del hombro.",
      "Meñique ligeramente más alto que el pulgar.",
      "Baja controlado en 2 segundos.",
    ],
    mistakes: [
      "Impulsar con las piernas o el tronco.",
      "Encoger el trapecio y subir los hombros.",
      "Subir por encima de la horizontal.",
      "Bajar en caída libre sin control.",
      "Rotar internamente en exceso ('vaciar la jarra' de forma agresiva).",
    ],
    cues: ["Sube el codo.", "Hombros lejos de las orejas.", "Frena arriba, baja lento."],
    alternatives: ["Elevaciones laterales en polea", "Elevaciones en máquina", "Elevaciones sentado con mancuernas"],
  },
  "reverse-pec-deck": {
    id: "reverse-pec-deck",
    inRoutine: true,
    name: "Reverse pec deck",
    short: "Reverse pec deck",
    muscleGroup: "Hombro",
    primary: ["Deltoides posterior"],
    secondary: ["Romboides", "Trapecio medio"],
    howTo:
      "Aislamiento del deltoides posterior. Poco peso, mucho control: si tiras con la espalda pierdes el objetivo.",
    setup: [
      "Pecho apoyado en el respaldo, asiento a la altura de los hombros.",
      "Agarres a la altura del hombro, agarre neutro o prono.",
      "Codos casi extendidos y fijos.",
      "Pecho firme contra el respaldo.",
      "Cuello relajado.",
    ],
    execution: [
      "Abre los brazos en arco hacia atrás.",
      "Piensa en separar los codos, no en juntar las escápulas.",
      "Pausa breve al final del recorrido.",
      "Vuelve lento sin dejar chocar las placas.",
    ],
    mistakes: [
      "Juntar escápulas y convertirlo en un remo.",
      "Flexionar y extender el codo.",
      "Despegar el pecho del respaldo.",
      "Demasiado peso y recorrido corto.",
    ],
    cues: ["Codos hacia atrás y afuera.", "Pecho pegado al respaldo.", "Sin tirón de espalda."],
    alternatives: ["Pájaros con mancuernas en banco inclinado", "Face pull en polea", "Aperturas invertidas en polea cruzada"],
  },
  "overhead-triceps-extension": {
    id: "overhead-triceps-extension",
    inRoutine: true,
    name: "Extensión de tríceps por encima de la cabeza",
    short: "Extensión sobre cabeza",
    muscleGroup: "Tríceps",
    primary: ["Tríceps braquial (porción larga)"],
    secondary: ["Tríceps lateral y medial"],
    howTo:
      "Con el brazo por encima de la cabeza la porción larga trabaja estirada: es la posición más productiva para el tríceps.",
    setup: [
      "Polea baja con cuerda, de espaldas a la máquina, o mancuerna a dos manos.",
      "Un pie adelantado, tronco ligeramente inclinado.",
      "Codos apuntando al frente y pegados a la cabeza.",
      "Core activo, sin arquear la zona lumbar.",
      "Hombros estables.",
    ],
    execution: [
      "Parte con el codo muy flexionado, sintiendo el estiramiento.",
      "Extiende sin mover el codo del sitio.",
      "Separa ligeramente la cuerda al final.",
      "Vuelve controlado al estiramiento máximo.",
    ],
    mistakes: [
      "Abrir los codos hacia los lados.",
      "Mover el hombro y convertirlo en un pullover.",
      "Arquear la lumbar por exceso de peso.",
      "No llegar al estiramiento completo abajo.",
    ],
    cues: ["Codos quietos y estrechos.", "Estira arriba del todo.", "Extiende, no empujes."],
    alternatives: ["Extensión con barra EZ tumbado", "Extensión en máquina", "Extensión unilateral sobre la cabeza"],
  },
  "triceps-pressdown": {
    id: "triceps-pressdown",
    name: "Pressdown en polea",
    short: "Pressdown",
    muscleGroup: "Tríceps",
    primary: ["Tríceps braquial (porción lateral)"],
    secondary: ["Porción medial", "Ancóneo"],
    howTo: "Extensión con el brazo pegado al cuerpo. Tensión constante y muy fácil de progresar.",
    setup: [
      "Polea alta con barra recta, EZ o cuerda.",
      "De pie, un paso atrás de la polea.",
      "Codos pegados al costado, ligera inclinación del tronco.",
      "Muñecas rectas, agarre firme.",
      "Pies a la anchura de las caderas.",
    ],
    execution: [
      "Extiende el codo hasta el bloqueo suave.",
      "Aprieta un instante abajo.",
      "Vuelve dejando que el codo suba hasta unos 90-100°.",
      "Mantén el codo en el mismo sitio todo el recorrido.",
    ],
    mistakes: [
      "Adelantar los codos y empujar con el hombro.",
      "Inclinar el cuerpo para bajar el peso.",
      "Recorrido corto arriba.",
      "Muñeca doblada.",
    ],
    cues: ["Codos clavados al costado.", "Solo se mueve el antebrazo.", "Aprieta abajo."],
    alternatives: ["Pressdown con cuerda", "Fondos en máquina asistida", "Extensión en máquina"],
  },
  "unilateral-triceps-extension": {
    id: "unilateral-triceps-extension",
    name: "Extensión unilateral de tríceps",
    short: "Extensión unilateral",
    muscleGroup: "Tríceps",
    primary: ["Tríceps braquial"],
    secondary: ["Ancóneo"],
    howTo:
      "Trabajo a un brazo para corregir descompensaciones y llegar a una contracción más limpia que con barra.",
    setup: [
      "Polea alta con agarre individual, supino o neutro.",
      "Codo pegado al costado.",
      "Tronco ligeramente inclinado hacia la polea.",
      "Hombro bajo y estable.",
      "Mano libre en la cadera o sujetando la máquina.",
    ],
    execution: [
      "Extiende completamente el codo.",
      "Gira ligeramente la muñeca a supinación al final si usas agarre supino.",
      "Pausa y aprieta.",
      "Vuelve controlado sin dejar que el codo se despegue.",
    ],
    mistakes: [
      "Rotar el tronco para ayudarse.",
      "Elevar el hombro.",
      "Usar demasiado peso y perder el recorrido.",
      "Cambiar la posición del codo entre repeticiones.",
    ],
    cues: ["Codo fijo.", "Extiende del todo.", "Mismo peso en ambos brazos."],
    alternatives: ["Patada de tríceps en polea", "Extensión unilateral sobre cabeza", "Pressdown a una mano con cuerda"],
  },
  "unilateral-lat-pulldown": {
    id: "unilateral-lat-pulldown",
    inRoutine: true,
    name: "Jalón invertido unilateral",
    short: "Jalón invertido unil.",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho"],
    secondary: ["Bíceps", "Redondo mayor"],
    howTo:
      "Jalón a un brazo con la palma hacia ti. Al no estar atado al otro lado la escápula recorre más, y el agarre supino mete el codo más pegado al cuerpo: más dorsal bajo y más bíceps que con el agarre normal.",
    setup: [
      "Polea alta con agarre individual, sentado o de rodillas.",
      "Agarra con la palma mirando hacia ti (supino).",
      "Rodilleras ajustadas o cadera firme para no despegarte.",
      "Brazo extendido arriba, dejando que el hombro suba con el peso.",
      "Tronco estable, ligera inclinación atrás constante.",
      "Mano libre en la cadera o apoyada para dar estabilidad.",
    ],
    execution: [
      "Empieza bajando la escápula, luego flexiona el codo.",
      "Tira llevando el codo hacia la cadera del mismo lado.",
      "Aprieta abajo un instante.",
      "Sube controlado hasta el estiramiento completo del dorsal.",
    ],
    mistakes: [
      "Rotar el tronco para ganar recorrido.",
      "Tirar solo con el bíceps sin bajar la escápula: con el agarre supino es aún más fácil caer en esto.",
      "No dejar que el hombro suba arriba y perder el estiramiento.",
      "Distinto número de repeticiones entre lados.",
    ],
    cues: ["Codo a la cadera.", "Deja subir el hombro arriba.", "Mismo trabajo en ambos lados."],
    alternatives: ["Jalón unilateral", "Jalón al pecho agarre cerrado supino", "Dominadas asistidas"],
  },
  "seal-row": {
    id: "seal-row",
    inRoutine: true,
    name: "Seal row",
    short: "Seal row",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho", "Romboides"],
    secondary: ["Trapecio medio", "Deltoides posterior", "Bíceps"],
    howTo:
      "Remo tumbado boca abajo en un banco elevado. Al quedar el tronco fijo no hay forma de usar impulso de cadera: todo el trabajo va a la espalda.",
    setup: [
      "Banco plano elevado, tumbado boca abajo con el pecho apoyado.",
      "Barra o mancuernas colgando en vertical bajo los hombros.",
      "Agarre prono o neutro, algo más ancho que los hombros.",
      "Cadera y piernas apoyadas, sin arquear la lumbar.",
      "Cabeza neutra, sin levantarla para mirar al frente.",
    ],
    execution: [
      "Tira llevando los codos hacia atrás y ligeramente hacia la cadera.",
      "Junta las escápulas al final del recorrido.",
      "Pausa breve arriba, sin despegar el pecho del banco.",
      "Baja lento hasta la extensión completa de los brazos.",
    ],
    mistakes: [
      "Despegar el pecho del banco para tirar más peso.",
      "Dar un tirón inicial y soltar la bajada.",
      "Encoger los hombros hacia las orejas.",
      "No estirar del todo abajo entre repeticiones.",
      "Levantar la cabeza y tensar el cuello.",
    ],
    cues: ["Pecho pegado al banco.", "Codos atrás.", "Estira del todo abajo."],
    alternatives: ["Remo con pecho apoyado", "Remo en máquina", "Remo con mancuerna a una mano"],
  },
  "unilateral-lat-pulldown-pronated": {
    id: "unilateral-lat-pulldown-pronated",
    name: "Jalón unilateral",
    short: "Jalón unilateral",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho"],
    secondary: ["Redondo mayor", "Bíceps"],
    howTo:
      "Jalón a un brazo con la palma hacia delante. Al no estar atado al otro lado, la escápula recorre más y se corrigen descompensaciones entre lados.",
    setup: [
      "Polea alta con agarre individual, sentado o de rodillas.",
      "Rodilleras ajustadas o cadera firme para no despegarte.",
      "Brazo extendido arriba, dejando que el hombro suba con el peso.",
      "Tronco estable, ligera inclinación atrás constante.",
      "Mano libre en la cadera o apoyada para dar estabilidad.",
    ],
    execution: [
      "Empieza bajando la escápula, luego flexiona el codo.",
      "Tira llevando el codo hacia la cadera del mismo lado.",
      "Aprieta abajo un instante.",
      "Sube controlado hasta el estiramiento completo del dorsal.",
    ],
    mistakes: [
      "Rotar el tronco para ganar recorrido.",
      "Tirar solo con el bíceps sin bajar la escápula.",
      "No dejar que el hombro suba arriba y perder el estiramiento.",
      "Distinto número de repeticiones entre lados.",
    ],
    cues: ["Codo a la cadera.", "Deja subir el hombro arriba.", "Mismo trabajo en ambos lados."],
    alternatives: ["Jalón invertido unilateral", "Jalón al pecho a dos manos", "Dominadas asistidas"],
  },
  "lat-pulldown": {
    id: "lat-pulldown",
    inRoutine: true,
    name: "Jalón al pecho",
    short: "Jalón al pecho",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho"],
    secondary: ["Redondo mayor", "Bíceps", "Trapecio inferior"],
    howTo: "Tracción vertical. Busca anchura: recorrido completo desde el estiramiento hasta el pecho.",
    setup: [
      "Rodilleras ajustadas para que no te despeguen del asiento.",
      "Agarre prono algo más ancho que los hombros.",
      "Pecho alto, ligera inclinación atrás (10-20°) constante.",
      "Escápulas ligeramente deprimidas antes de tirar.",
      "Pies planos en el suelo.",
    ],
    execution: [
      "Empieza bajando los hombros, luego flexiona los codos.",
      "Tira la barra hacia la parte alta del pecho.",
      "Aprieta abajo un instante.",
      "Sube controlado hasta el estiramiento completo del dorsal.",
    ],
    mistakes: [
      "Balancear el tronco adelante y atrás para tirar.",
      "Tirar solo con los brazos sin bajar la escápula.",
      "Jalón por detrás de la nuca.",
      "Soltar de golpe la subida y perder el control.",
      "Encoger los hombros arriba.",
    ],
    cues: ["Codos al bolsillo.", "Pecho hacia la barra.", "Estira arriba, no te encojas."],
    alternatives: ["Dominadas asistidas", "Jalón unilateral", "Jalón con agarre neutro"],
  },
  "chest-supported-row": {
    id: "chest-supported-row",
    name: "Remo con pecho apoyado",
    short: "Remo pecho apoyado",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho", "Romboides"],
    secondary: ["Trapecio medio", "Deltoides posterior", "Bíceps"],
    howTo:
      "Tracción horizontal sin que la lumbar sea el factor limitante. Ideal para llevarlo cerca del fallo.",
    setup: [
      "Pecho apoyado, respaldo ajustado para tener recorrido libre.",
      "Agarre neutro o prono según la máquina.",
      "Brazos estirados con el dorsal estirado al inicio.",
      "Pies firmes, cadera estable.",
      "Cuello neutro.",
    ],
    execution: [
      "Tira llevando los codos hacia atrás y abajo.",
      "Junta ligeramente las escápulas al final.",
      "Pausa breve en la contracción.",
      "Vuelve lento hasta el estiramiento completo.",
    ],
    mistakes: [
      "Despegar el pecho del apoyo para ganar recorrido.",
      "Tirar con impulso de cadera.",
      "Encoger los hombros.",
      "No estirar del todo entre repeticiones.",
    ],
    cues: ["Pecho pegado.", "Codos atrás.", "Estira al volver."],
    alternatives: ["Remo en máquina", "Remo con mancuerna a una mano", "Remo Gironda en polea"],
  },
  "unilateral-cable-row": {
    id: "unilateral-cable-row",
    inRoutine: true,
    name: "Remo unilateral en polea",
    short: "Remo unilateral",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho"],
    secondary: ["Redondo mayor", "Deltoides posterior", "Bíceps"],
    howTo:
      "Un brazo cada vez para aprovechar el recorrido extra de la escápula y corregir asimetrías.",
    setup: [
      "Polea a la altura del abdomen, agarre individual.",
      "Sentado o de pie con un pie adelantado.",
      "Brazo extendido dejando que la escápula se estire hacia delante.",
      "Tronco estable, sin rotar en exceso.",
      "Mano libre apoyada para dar estabilidad.",
    ],
    execution: [
      "Tira llevando el codo hacia la cadera.",
      "Deja que la escápula se retraiga al final.",
      "Aprieta un segundo.",
      "Vuelve extendiendo y estirando el dorsal por completo.",
    ],
    mistakes: [
      "Rotar el tronco para mover más peso.",
      "Tirar solo con el bíceps.",
      "No permitir el estiramiento de la escápula.",
      "Diferente número de repeticiones entre lados.",
    ],
    cues: ["Codo a la cadera.", "Estira el hombro hacia delante.", "Mismo trabajo en ambos lados."],
    alternatives: ["Remo con mancuerna en banco", "Remo en máquina unilateral", "Remo en polea baja a dos manos"],
  },
  "unilateral-machine-row": {
    id: "unilateral-machine-row",
    inRoutine: true,
    name: "Remo unilateral en máquina",
    short: "Remo unilateral máquina",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho"],
    secondary: ["Redondo mayor", "Romboides", "Deltoides posterior", "Bíceps"],
    howTo:
      "Remo a un brazo en máquina. El recorrido guiado y el pecho apoyado dejan trabajar un lado cada vez sin que el tronco compense, así que se corrigen asimetrías mejor que a dos manos.",
    setup: [
      "Asiento y apoyo de pecho ajustados: el agarre a la altura del abdomen bajo.",
      "Pecho firme contra el respaldo, cadera estable.",
      "Un solo agarre, brazo extendido dejando que la escápula se estire adelante.",
      "Mano libre sujetando la máquina o apoyada en el muslo.",
      "Hombro bajo, sin encogerlo al partir.",
    ],
    execution: [
      "Tira llevando el codo hacia atrás, pegado al costado.",
      "Deja que la escápula se retraiga al final del recorrido.",
      "Aprieta un instante en la contracción.",
      "Vuelve lento hasta el estiramiento completo del dorsal.",
    ],
    mistakes: [
      "Rotar el tronco o despegar el pecho del apoyo para tirar más.",
      "Tirar solo con el bíceps sin mover la escápula.",
      "Encoger el hombro hacia la oreja.",
      "Distinto número de repeticiones entre lados.",
      "Soltar el peso de golpe al volver.",
    ],
    cues: ["Pecho pegado.", "Codo atrás y pegado al costado.", "Mismo trabajo en ambos lados."],
    alternatives: ["Remo unilateral en polea", "Remo a una mano con mancuerna", "Remo en máquina a dos manos"],
  },
  "cable-pullover": {
    id: "cable-pullover",
    name: "Pullover en polea",
    short: "Pullover polea",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho"],
    secondary: ["Redondo mayor", "Tríceps (porción larga)"],
    howTo:
      "Aislamiento del dorsal sin implicación del bíceps. Perfecto para acabar el día de espalda.",
    setup: [
      "Polea alta con cuerda o barra recta.",
      "De pie, un paso atrás, cadera algo atrasada.",
      "Tronco inclinado unos 30-45°.",
      "Codos ligeramente flexionados y fijos.",
      "Core activo.",
    ],
    execution: [
      "Lleva los brazos desde arriba hasta los muslos en arco.",
      "Mantén el codo con la misma flexión todo el rato.",
      "Aprieta el dorsal abajo.",
      "Sube controlado hasta el estiramiento máximo.",
    ],
    mistakes: [
      "Flexionar el codo y convertirlo en un pressdown.",
      "Mover el tronco arriba y abajo.",
      "Exceso de peso y recorrido corto.",
      "Perder la posición de la cadera.",
    ],
    cues: ["Brazos largos.", "Arco amplio.", "Siente el dorsal, no el tríceps."],
    alternatives: ["Pullover en máquina", "Pullover con mancuerna", "Jalón con brazos rectos en barra"],
  },
  "pullup-neutral-pulldown": {
    id: "pullup-neutral-pulldown",
    inRoutine: true,
    name: "Dominadas o jalón neutro",
    short: "Dominadas / jalón neutro",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho"],
    secondary: ["Redondo mayor", "Bíceps", "Braquial"],
    howTo:
      "Tracción vertical con agarre neutro o prono. Si haces las 3 series en el rango con buena técnica, añade lastre.",
    setup: [
      "Agarre neutro a la anchura de los hombros (o prono en barra).",
      "Cuelga con los hombros activos, no del todo relajados.",
      "Piernas juntas, ligeramente adelantadas, core firme.",
      "Pecho alto y mirada al frente.",
      "Si usas jalón: rodilleras bien ajustadas.",
    ],
    execution: [
      "Empieza bajando la escápula.",
      "Sube hasta que la barbilla pase la barra o la barra toque el pecho.",
      "Aprieta arriba.",
      "Baja controlado hasta la extensión completa.",
    ],
    mistakes: [
      "Kipping o balanceo de piernas.",
      "Recorrido parcial sin bajar del todo.",
      "Encoger los hombros al colgar.",
      "Cuello adelantado buscando la barra con la barbilla.",
    ],
    cues: ["Codos abajo y atrás.", "Pecho a la barra.", "Cuelga estirado, sube fuerte."],
    alternatives: ["Dominadas asistidas en máquina", "Jalón con agarre neutro", "Dominadas con goma elástica"],
  },
  "machine-row": {
    id: "machine-row",
    name: "Remo en máquina",
    short: "Remo máquina",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho", "Romboides"],
    secondary: ["Trapecio medio", "Deltoides posterior", "Bíceps"],
    howTo: "Tracción horizontal guiada. Estable, segura y fácil de progresar semana a semana.",
    setup: [
      "Ajusta asiento y apoyo de pecho a la altura correcta.",
      "Agarres a la altura del abdomen bajo.",
      "Brazos extendidos con estiramiento inicial del dorsal.",
      "Pecho firme, escápulas libres al inicio.",
      "Pies apoyados y cadera estable.",
    ],
    execution: [
      "Tira los codos hacia atrás pegados al cuerpo.",
      "Retrae escápulas al final del recorrido.",
      "Mantén un instante la contracción.",
      "Vuelve lento hasta estirar por completo.",
    ],
    mistakes: [
      "Usar el tronco como palanca.",
      "Encoger los hombros.",
      "Recorrido corto por exceso de carga.",
      "Soltar el peso de golpe al volver.",
    ],
    cues: ["Codos atrás.", "Pecho quieto.", "Estira y vuelve a tirar."],
    alternatives: ["Remo con pecho apoyado", "Remo en polea baja", "Remo con barra T"],
  },
  "hip-abduction": {
    id: "hip-abduction",
    inRoutine: true,
    name: "Abducción en máquina",
    short: "Abducción",
    muscleGroup: "Pierna",
    primary: ["Glúteo medio", "Glúteo menor"],
    secondary: ["Tensor de la fascia lata", "Glúteo mayor (fibras superiores)"],
    howTo:
      "Va primero de forma intencionada: activa el glúteo medio y estabiliza la cadera para el resto del día.",
    setup: [
      "Ajusta los topes al ancho de tus caderas.",
      "Espalda apoyada; inclínate ligeramente adelante para más glúteo medio.",
      "Pies apoyados en las plataformas.",
      "Rodillas en línea con las caderas.",
      "Agarra los laterales sin tirar con los brazos.",
    ],
    execution: [
      "Abre las piernas de forma controlada hasta el final del recorrido.",
      "Aprieta 1 segundo en la apertura máxima.",
      "Cierra lento resistiendo el peso.",
      "No dejes chocar las placas.",
    ],
    mistakes: [
      "Usar impulso y rebotes rápidos.",
      "Empujar con los brazos en los laterales.",
      "Recorrido mínimo con peso excesivo.",
      "Levantar la espalda del respaldo.",
    ],
    cues: ["Abre despacio, cierra más despacio.", "Aprieta el glúteo arriba.", "Sin rebote."],
    alternatives: ["Abducción en polea de pie", "Abducción con banda elástica sentado", "Abducción tumbado de lado"],
  },
  "lying-leg-curl": {
    id: "lying-leg-curl",
    inRoutine: true,
    name: "Curl femoral tumbado",
    short: "Curl femoral",
    muscleGroup: "Pierna",
    primary: ["Isquiosurales (bíceps femoral, semitendinoso, semimembranoso)"],
    secondary: ["Gemelo", "Poplíteo"],
    howTo:
      "Flexión de rodilla aislada. Al ir antes del hack squat, prepara la rodilla y no compromete el trabajo de cuádriceps.",
    setup: [
      "Rodilla alineada con el eje de giro de la máquina.",
      "Rodillo justo encima del tendón de Aquiles.",
      "Cadera pegada al banco.",
      "Agarra las asas, hombros relajados.",
      "Pies en flexión dorsal (punta hacia la espinilla).",
    ],
    execution: [
      "Flexiona la rodilla llevando el talón al glúteo.",
      "Aprieta arriba un instante.",
      "Baja controlado en 2-3 segundos.",
      "No extiendas del todo entre repeticiones para no perder tensión.",
    ],
    mistakes: [
      "Despegar la cadera del banco para ayudarse.",
      "Rebotar en la parte baja.",
      "Recorrido incompleto arriba.",
      "Rodillo mal colocado sobre el gemelo.",
    ],
    cues: ["Cadera pegada.", "Talón al glúteo.", "Baja lento."],
    alternatives: ["Curl femoral sentado", "Curl femoral de pie unilateral", "Curl nórdico asistido"],
  },
  "leg-extension": {
    id: "leg-extension",
    inRoutine: true,
    name: "Extensión de cuádriceps",
    short: "Extensión cuádriceps",
    muscleGroup: "Pierna",
    primary: ["Cuádriceps (recto femoral, vastos)"],
    secondary: [],
    howTo:
      "Aislamiento de cuádriceps antes del hack squat: pre-fatiga el músculo objetivo y calienta la rodilla.",
    setup: [
      "Rodilla alineada con el eje de la máquina.",
      "Rodillo sobre la parte baja de la espinilla, encima del tobillo.",
      "Espalda apoyada en el respaldo.",
      "Agarra las asas laterales.",
      "Cadera bien atrás en el asiento.",
    ],
    execution: [
      "Extiende hasta bloquear suavemente la rodilla.",
      "Aprieta 1 segundo arriba.",
      "Baja controlado hasta unos 90° o algo más.",
      "Mantén la tensión, sin apoyar las placas.",
    ],
    mistakes: [
      "Levantar el glúteo del asiento.",
      "Lanzar el peso con impulso.",
      "Bajar en caída libre.",
      "Rodilla desalineada con el eje.",
    ],
    cues: ["Extiende y aprieta.", "Culo pegado al asiento.", "Controla la bajada."],
    alternatives: ["Extensión unilateral", "Sissy squat", "Extensión con banda elástica"],
  },
  "hack-squat": {
    id: "hack-squat",
    inRoutine: true,
    name: "Hack squat",
    short: "Hack squat",
    muscleGroup: "Pierna",
    primary: ["Cuádriceps"],
    secondary: ["Glúteo mayor", "Aductores"],
    howTo:
      "El ejercicio pesado del día. Recorrido profundo con la espalda apoyada: máximo estímulo de cuádriceps con poca fatiga lumbar.",
    setup: [
      "Espalda y cadera completamente pegadas al respaldo.",
      "Pies a la anchura de los hombros, en el centro-bajo de la plataforma.",
      "Puntas ligeramente hacia fuera (10-20°).",
      "Hombros bien encajados bajo las almohadillas.",
      "Core activo, mirada al frente.",
    ],
    execution: [
      "Baja controlado hasta que el muslo pase la paralela.",
      "Rodillas siguiendo la línea de los pies.",
      "Empuja con todo el pie, sin levantar el talón.",
      "Sube sin bloquear la rodilla del todo arriba.",
    ],
    mistakes: [
      "Despegar la lumbar del respaldo en la parte baja.",
      "Levantar los talones.",
      "Meter las rodillas hacia dentro.",
      "Media sentadilla con exceso de peso.",
      "Rebotar en el fondo.",
    ],
    cues: ["Espalda pegada.", "Empuja con el mediopié.", "Baja profundo y controlado."],
    alternatives: ["Prensa 45° (fuera de este día)", "Sentadilla en multipower", "Pendulum squat"],
  },
  "romanian-deadlift": {
    id: "romanian-deadlift",
    inRoutine: true,
    name: "Peso muerto rumano",
    short: "Peso muerto rumano",
    muscleGroup: "Pierna",
    primary: ["Isquiosurales", "Glúteo mayor"],
    secondary: ["Erectores espinales", "Dorsal ancho (estabilización)"],
    howTo:
      "Bisagra de cadera con las rodillas casi fijas. Cierra el día con trabajo de cadena posterior en estiramiento.",
    setup: [
      "Barra o mancuernas pegadas al cuerpo.",
      "Pies a la anchura de las caderas.",
      "Rodillas con una flexión ligera y constante.",
      "Escápulas retraídas, pecho alto, lumbar neutra.",
      "Peso en el mediopié.",
    ],
    execution: [
      "Lleva la cadera hacia atrás bajando la barra pegada a las piernas.",
      "Baja hasta sentir el estiramiento del isquio, sin redondear la espalda.",
      "Sube empujando la cadera hacia delante.",
      "Termina de pie sin hiperextender la lumbar.",
    ],
    mistakes: [
      "Redondear la espalda baja.",
      "Convertirlo en una sentadilla flexionando mucho la rodilla.",
      "Separar la barra del cuerpo.",
      "Buscar profundidad extra a costa de la técnica.",
      "Hiperextender al final del movimiento.",
    ],
    cues: ["Cadera atrás, no bajes el pecho.", "Barra pegada a la pierna.", "Para cuando tire el isquio."],
    alternatives: ["Peso muerto rumano con mancuernas", "Buenos días en multipower", "Hip thrust (si hay molestia lumbar)"],
  },
  "calf-raise": {
    id: "calf-raise",
    inRoutine: true,
    name: "Gemelos",
    short: "Gemelos",
    muscleGroup: "Pierna",
    primary: ["Gemelo (gastrocnemio)"],
    secondary: ["Sóleo"],
    howTo:
      "Elevación de talones con recorrido completo. La clave es la pausa abajo en estiramiento, no el rebote.",
    setup: [
      "Metatarso apoyado en el borde de la plataforma.",
      "Talones libres para bajar por debajo del escalón.",
      "Rodilla casi extendida (de pie) para más gemelo.",
      "Tronco erguido, core activo.",
      "Agarre firme para estabilizarte.",
    ],
    execution: [
      "Baja hasta el estiramiento máximo y pausa 1-2 segundos.",
      "Sube hasta la punta del pie contrayendo fuerte.",
      "Aprieta 1 segundo arriba.",
      "Repite sin usar rebote elástico.",
    ],
    mistakes: [
      "Rebotar abajo aprovechando el tendón.",
      "Recorrido corto arriba.",
      "Flexionar la rodilla para ayudarse.",
      "Ir demasiado rápido.",
    ],
    cues: ["Pausa abajo.", "Sube a la punta.", "Sin rebote."],
    alternatives: ["Gemelos sentado (más sóleo)", "Gemelos en prensa", "Gemelos a una pierna con mancuerna"],
  },

  /* --- PECHO (ampliación) --- */
  "barbell-bench-press": {
    id: "barbell-bench-press",
    name: "Press de banca con barra",
    short: "Press banca barra",
    muscleGroup: "Pecho",
    primary: ["Pectoral mayor"],
    secondary: ["Deltoides anterior", "Tríceps"],
    howTo: "El básico de empuje horizontal. Permite mover más carga que con mancuernas gracias a la estabilidad de la barra.",
    setup: ["Escápulas retraídas contra el banco.", "Pies firmes en el suelo, ligero arco lumbar natural.", "Agarre algo más ancho que los hombros."],
    execution: ["Baja la barra controlada hasta rozar el pecho.", "Codos a 45-60° del tronco.", "Empuja hasta extender sin bloquear de golpe."],
    mistakes: ["Rebotar la barra en el pecho.", "Despegar los glúteos del banco."],
    cues: ["Pecho alto.", "Barra en línea recta."],
    alternatives: ["Press con mancuernas", "Press en máquina"],
  },
  "dumbbell-bench-press": {
    id: "dumbbell-bench-press",
    name: "Press de banca con mancuernas",
    short: "Press banca mancuernas",
    muscleGroup: "Pecho",
    primary: ["Pectoral mayor"],
    secondary: ["Deltoides anterior", "Tríceps"],
    howTo: "Mismo patrón que con barra pero con mayor recorrido y trabajo de estabilización a cada lado.",
    setup: ["Mancuernas a la altura del pecho, codos abajo.", "Escápulas retraídas.", "Pies firmes en el suelo."],
    execution: ["Empuja las mancuernas hacia arriba y ligeramente hacia dentro.", "Extiende sin chocar las mancuernas.", "Baja controlado hasta el estiramiento."],
    mistakes: ["Bajar demasiado y forzar el hombro.", "Perder el control en la fase excéntrica."],
    cues: ["Codos bajo las muñecas.", "Trayectoria en arco."],
    alternatives: ["Press con barra", "Press inclinado con mancuernas"],
  },
  "incline-barbell-press": {
    id: "incline-barbell-press",
    inRoutine: true,
    name: "Press inclinado con barra",
    short: "Press inclinado barra",
    muscleGroup: "Pecho",
    primary: ["Pectoral mayor (porción clavicular)"],
    secondary: ["Deltoides anterior", "Tríceps"],
    howTo: "Versión con barra del press inclinado, prioriza carga sobre la parte alta del pecho.",
    setup: ["Banco a 30-45°.", "Agarre a la anchura de los hombros.", "Escápulas fijas contra el banco."],
    execution: ["Baja la barra a la parte alta del pecho.", "Empuja en línea recta hacia arriba.", "No bloquees de golpe arriba."],
    mistakes: ["Inclinar el banco más de 45° (pasa el trabajo al hombro).", "Rebotar abajo."],
    cues: ["Barra hacia la clavícula.", "Codos ligeramente cerrados."],
    alternatives: ["Press inclinado con mancuernas", "Press inclinado en máquina"],
  },
  "decline-bench-press": {
    id: "decline-bench-press",
    name: "Press declinado con barra",
    short: "Press declinado",
    muscleGroup: "Pecho",
    primary: ["Pectoral mayor (porción esternal/inferior)"],
    secondary: ["Tríceps", "Deltoides anterior"],
    howTo: "Empuje en banco declinado, enfatiza la parte baja del pectoral.",
    setup: ["Pies asegurados en los topes del banco.", "Escápulas retraídas.", "Agarre a la anchura de los hombros."],
    execution: ["Baja la barra a la parte baja del pecho.", "Empuja en línea recta.", "Control total en la bajada."],
    mistakes: ["Recorrido corto por miedo a la posición.", "Mover mucho la cabeza."],
    cues: ["Barra hacia el esternón bajo.", "Ritmo constante."],
    alternatives: ["Press plano con barra", "Fondos en paralelas"],
  },
  "dips-chest": {
    id: "dips-chest",
    inRoutine: true,
    name: "Fondos en paralelas (pecho)",
    short: "Fondos pecho",
    muscleGroup: "Pecho",
    primary: ["Pectoral mayor (porción inferior)"],
    secondary: ["Tríceps", "Deltoides anterior"],
    howTo: "Inclinando el tronco hacia delante, los fondos cargan más el pectoral que el tríceps.",
    setup: ["Tronco inclinado hacia delante.", "Codos ligeramente abiertos.", "Piernas cruzadas o flexionadas atrás."],
    execution: ["Baja hasta sentir estiramiento en el pecho.", "Empuja volviendo a extender los brazos.", "No bloquees bruscamente arriba."],
    mistakes: ["Bajar demasiado y cargar el hombro.", "Mantener el tronco vertical (pasa el trabajo al tríceps)."],
    cues: ["Inclínate hacia delante.", "Codos afuera."],
    alternatives: ["Press declinado", "Aperturas en polea"],
  },
  "dumbbell-pullover": {
    id: "dumbbell-pullover",
    name: "Pullover con mancuerna",
    short: "Pullover",
    muscleGroup: "Pecho",
    primary: ["Pectoral mayor", "Dorsal ancho"],
    secondary: ["Tríceps (cabeza larga)", "Serrato anterior"],
    howTo: "Movimiento de arco por encima de la cabeza, útil como aislamiento de pecho y dorsal a la vez.",
    setup: ["Tumbado transversal en el banco, solo hombros apoyados.", "Mancuerna sujeta con ambas manos.", "Codos con flexión fija y suave."],
    execution: ["Baja el peso en arco por detrás de la cabeza.", "Siente el estiramiento en el pecho y dorsal.", "Vuelve trazando el mismo arco."],
    mistakes: ["Flexionar y extender el codo (lo convierte en tríceps).", "Arquear demasiado la zona lumbar."],
    cues: ["Codos fijos.", "Trayectoria en arco, no en línea recta."],
    alternatives: ["Cable pullover", "Aperturas en polea"],
  },
  "smith-machine-press": {
    id: "smith-machine-press",
    name: "Press de banca en multipower",
    short: "Press multipower",
    muscleGroup: "Pecho",
    primary: ["Pectoral mayor"],
    secondary: ["Deltoides anterior", "Tríceps"],
    howTo: "Press guiado en máquina Smith, útil para entrenar cerca del fallo con seguridad y sin estabilizar la barra.",
    setup: ["Banco centrado bajo la barra guiada.", "Escápulas retraídas.", "Pies firmes en el suelo."],
    execution: ["Desengancha y baja controlado al pecho.", "Empuja en línea recta hacia arriba.", "Vuelve a enganchar al terminar la serie."],
    mistakes: ["Colocar el banco descentrado respecto a la barra.", "Usar demasiado peso por la sensación de seguridad."],
    cues: ["Trayectoria fija, tú controlas el ritmo.", "Pecho alto."],
    alternatives: ["Press con barra libre", "Press en máquina"],
  },
  "flat-dumbbell-fly": {
    id: "flat-dumbbell-fly",
    name: "Aperturas con mancuernas en banco plano",
    short: "Aperturas mancuernas",
    muscleGroup: "Pecho",
    primary: ["Pectoral mayor"],
    secondary: ["Deltoides anterior"],
    howTo: "Aislamiento del pecho en banco plano, con más estiramiento que la variante en polea.",
    setup: ["Mancuernas arriba con codos casi extendidos.", "Flexión de codo fija y ligera.", "Escápulas retraídas contra el banco."],
    execution: ["Abre los brazos en arco hasta el estiramiento.", "Junta las mancuernas arriba sin chocarlas.", "No las conviertas en un press."],
    mistakes: ["Flexionar y extender el codo como en un press.", "Bajar demasiado y forzar el hombro."],
    cues: ["Codo fijo todo el recorrido.", "Abraza un tronco grande."],
    alternatives: ["Aperturas en polea", "Pec deck"],
  },
  "cable-crossover": {
    id: "cable-crossover",
    name: "Cruce de poleas",
    short: "Cruce de poleas",
    muscleGroup: "Pecho",
    primary: ["Pectoral mayor"],
    secondary: ["Deltoides anterior"],
    howTo: "Variante de aperturas con poleas altas cruzando las manos abajo, tensión constante en todo el recorrido.",
    setup: ["Poleas altas, un pie adelantado.", "Tronco ligeramente inclinado hacia delante.", "Codos con flexión fija."],
    execution: ["Junta las manos por delante y abajo del cuerpo.", "Cruza ligeramente al final.", "Vuelve controlado hasta el estiramiento."],
    mistakes: ["Usar demasiado peso y perder el recorrido.", "Balancear el cuerpo."],
    cues: ["Arco amplio.", "Aprieta y cruza abajo."],
    alternatives: ["Aperturas con mancuernas", "Pec deck"],
  },

  /* --- ESPALDA (ampliación) --- */
  "conventional-deadlift": {
    id: "conventional-deadlift",
    name: "Peso muerto convencional",
    short: "Peso muerto",
    muscleGroup: "Espalda",
    primary: ["Erectores espinales", "Dorsal ancho"],
    secondary: ["Glúteo", "Isquiotibiales", "Trapecio"],
    howTo: "El ejercicio de fuerza global por excelencia. Exige técnica cuidada por la carga que mueve.",
    setup: ["Barra pegada a las espinillas.", "Espalda neutra, pecho alto.", "Agarre justo fuera de las piernas."],
    execution: ["Empuja el suelo con las piernas mientras la barra sube pegada al cuerpo.", "Extiende cadera y rodillas a la vez.", "Baja controlado invirtiendo el patrón."],
    mistakes: ["Redondear la zona lumbar.", "Alejar la barra del cuerpo."],
    cues: ["Barra pegada a la pierna.", "Pecho alto, espalda neutra."],
    alternatives: ["Peso muerto rumano", "Peso muerto piernas rígidas"],
  },
  "barbell-row": {
    id: "barbell-row",
    name: "Remo con barra",
    short: "Remo barra",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho", "Trapecio medio"],
    secondary: ["Romboides", "Bíceps"],
    howTo: "Tirón horizontal con barra, tronco inclinado. Muy efectivo para espesor de espalda.",
    setup: ["Tronco inclinado unos 45°, espalda neutra.", "Barra colgando con brazos extendidos.", "Rodillas con flexión suave."],
    execution: ["Tira de la barra hacia el abdomen.", "Aprieta las escápulas arriba.", "Baja controlado sin perder la postura."],
    mistakes: ["Usar impulso con la zona lumbar.", "Enderezar el tronco en cada repetición."],
    cues: ["Codos hacia atrás.", "Espalda fija todo el recorrido."],
    alternatives: ["Remo en máquina T", "Remo en polea sentado"],
  },
  "seated-cable-row": {
    id: "seated-cable-row",
    name: "Remo en polea sentado",
    short: "Remo polea",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho", "Trapecio medio"],
    secondary: ["Romboides", "Bíceps"],
    howTo: "Tirón horizontal guiado, fácil de dosificar y con tensión constante.",
    setup: ["Sentado con rodillas ligeramente flexionadas.", "Espalda recta, pecho alto.", "Agarre firme al frente."],
    execution: ["Tira hacia el abdomen llevando los codos atrás.", "Aprieta las escápulas al final.", "Vuelve controlado sin redondear la espalda."],
    mistakes: ["Balancear el tronco adelante y atrás.", "Encoger los hombros al tirar."],
    cues: ["Pecho al frente.", "Tira con la espalda, no con el brazo."],
    alternatives: ["Remo con barra", "Remo en máquina"],
  },
  "close-grip-pulldown-supinated": {
    id: "close-grip-pulldown-supinated",
    name: "Jalón al pecho agarre cerrado supino",
    short: "Jalón cerrado supino",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho"],
    secondary: ["Bíceps", "Romboides"],
    howTo: "Variante de jalón con agarre estrecho y supino, mayor implicación del bíceps y buena sensación de contracción dorsal.",
    setup: ["Agarre cerrado, palmas hacia ti.", "Tronco ligeramente reclinado.", "Piernas fijas bajo los soportes."],
    execution: ["Tira de la barra hacia la parte alta del pecho.", "Lleva los codos hacia abajo y atrás.", "Vuelve controlado hasta el estiramiento."],
    mistakes: ["Usar impulso con el tronco.", "Tirar detrás de la nuca."],
    cues: ["Codos hacia las caderas.", "Pecho al encuentro de la barra."],
    alternatives: ["Jalón al pecho agarre supino", "Dominadas"],
  },
  "pull-up": {
    id: "pull-up",
    name: "Dominadas",
    short: "Dominadas",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho"],
    secondary: ["Bíceps", "Romboides", "Trapecio"],
    howTo: "Tirón vertical con el propio peso corporal, uno de los mejores ejercicios de espalda que existen.",
    setup: ["Agarre a la anchura de los hombros o algo más ancho.", "Cuerpo estable, sin balanceo.", "Core activo."],
    execution: ["Tira hasta que la barbilla pase la barra.", "Lleva los codos hacia abajo y atrás.", "Baja controlado hasta la extensión completa."],
    mistakes: ["Usar impulso o balanceo (kipping) fuera de contexto.", "Recorrido corto arriba."],
    cues: ["Codos hacia los bolsillos.", "Pecho hacia la barra."],
    alternatives: ["Jalón al pecho", "Dominadas asistidas en máquina"],
  },
  "t-bar-row": {
    id: "t-bar-row",
    inRoutine: true,
    name: "Remo en máquina T",
    short: "Remo T",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho", "Trapecio medio"],
    secondary: ["Romboides", "Bíceps"],
    howTo: "Remo con apoyo en el pecho o tronco inclinado fijo, permite cargar mucho peso con la zona lumbar protegida.",
    setup: ["Pecho apoyado o tronco fijo según la máquina.", "Agarre firme en las asas.", "Espalda neutra."],
    execution: ["Tira del peso hacia el abdomen.", "Aprieta las escápulas arriba.", "Baja controlado hasta el estiramiento."],
    mistakes: ["Tirar con tirones bruscos.", "Encoger los hombros en vez de llevar los codos atrás."],
    cues: ["Codos pegados al cuerpo.", "Aprieta arriba un instante."],
    alternatives: ["Remo con barra", "Remo en polea sentado"],
  },
  "single-arm-dumbbell-row": {
    id: "single-arm-dumbbell-row",
    name: "Remo a una mano con mancuerna",
    short: "Remo a una mano",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho"],
    secondary: ["Romboides", "Bíceps"],
    howTo: "Remo unilateral apoyado en banco, permite un recorrido más largo y corregir descompensaciones.",
    setup: ["Rodilla y mano de apoyo sobre el banco.", "Espalda paralela al suelo y neutra.", "Mancuerna colgando con el brazo extendido."],
    execution: ["Tira de la mancuerna hacia la cadera.", "Lleva el codo hacia atrás pegado al cuerpo.", "Baja controlado hasta el estiramiento."],
    mistakes: ["Rotar el tronco para ayudarse.", "Tirar hacia el hombro en vez de hacia la cadera."],
    cues: ["Codo pegado al cuerpo.", "Tira con la espalda."],
    alternatives: ["Remo en polea sentado", "Remo con barra"],
  },
  "straight-arm-pulldown": {
    id: "straight-arm-pulldown",
    name: "Jalón con brazos rectos",
    short: "Jalón brazos rectos",
    muscleGroup: "Espalda",
    primary: ["Dorsal ancho"],
    secondary: ["Serrato anterior", "Tríceps (cabeza larga)"],
    howTo: "Aislamiento puro del dorsal en polea alta, sin implicar apenas el bíceps.",
    setup: ["De pie frente a la polea alta con barra o cuerda.", "Codos con flexión mínima y fija.", "Ligera inclinación del tronco."],
    execution: ["Baja el peso en arco hasta los muslos.", "Mantén los codos casi extendidos todo el recorrido.", "Vuelve controlado hasta el estiramiento."],
    mistakes: ["Flexionar el codo y convertirlo en un jalón normal.", "Usar demasiado peso y perder el recorrido."],
    cues: ["Codos fijos.", "Empuja con el dorsal, no con el brazo."],
    alternatives: ["Pullover con mancuerna", "Jalón al pecho"],
  },
  "back-extension": {
    id: "back-extension",
    name: "Hiperextensión lumbar",
    short: "Hiperextensión",
    muscleGroup: "Espalda",
    primary: ["Erectores espinales"],
    secondary: ["Glúteo", "Isquiotibiales"],
    howTo: "Extensión de tronco en banco romano, fortalece la zona lumbar y protege la espalda en otros ejercicios.",
    setup: ["Caderas apoyadas en el borde del banco.", "Piernas fijas bajo los rodillos.", "Cuerpo en línea recta al empezar."],
    execution: ["Baja el tronco controlado hasta sentir el estiramiento.", "Sube hasta la línea recta, sin hiperextender.", "Aprieta glúteo e isquios al subir."],
    mistakes: ["Hiperextender la zona lumbar arriba.", "Subir de golpe con impulso."],
    cues: ["Sube hasta la línea recta y para.", "Aprieta glúteo arriba."],
    alternatives: ["Peso muerto rumano", "Buenos días"],
  },

  /* --- HOMBRO (ampliación, sin presses por encima de la cabeza) --- */
  "front-raise": {
    id: "front-raise",
    name: "Elevación frontal con mancuernas",
    short: "Elevación frontal",
    muscleGroup: "Hombro",
    primary: ["Deltoides anterior"],
    secondary: ["Pectoral (porción clavicular)"],
    howTo: "Aislamiento de la parte frontal del hombro, con poco peso y recorrido controlado.",
    setup: ["De pie, mancuernas por delante de los muslos.", "Codos con flexión mínima y fija.", "Core activo, sin balanceo."],
    execution: ["Sube hasta la altura del hombro.", "Pausa breve arriba.", "Baja controlado sin dejar caer el peso."],
    mistakes: ["Usar impulso con el cuerpo.", "Subir por encima de la altura del hombro."],
    cues: ["Sube con control.", "Sin balanceo del tronco."],
    alternatives: ["Elevación frontal en polea", "Elevación frontal con disco"],
  },
  "cable-lateral-raise": {
    id: "cable-lateral-raise",
    inRoutine: true,
    name: "Elevación lateral en polea",
    short: "Elevación lateral polea",
    muscleGroup: "Hombro",
    primary: ["Deltoides lateral"],
    secondary: ["Deltoides anterior"],
    howTo: "Variante en polea de la elevación lateral, con tensión constante desde el primer grado del recorrido.",
    setup: ["De costado a la polea baja.", "Brazo cruzado por delante del cuerpo al empezar.", "Codo con flexión mínima y fija."],
    execution: ["Sube el brazo hacia el lateral hasta la altura del hombro.", "Pausa breve arriba.", "Baja controlado manteniendo la tensión."],
    mistakes: ["Encoger el trapecio al subir.", "Usar el tronco para impulsar."],
    cues: ["Sube el codo.", "Tensión constante, sin soltar abajo."],
    alternatives: ["Elevaciones laterales con mancuernas", "Elevaciones en máquina"],
  },
  "machine-lateral-raise": {
    id: "machine-lateral-raise",
    name: "Elevación lateral en máquina",
    short: "Elevación lateral máquina",
    muscleGroup: "Hombro",
    primary: ["Deltoides lateral"],
    secondary: [],
    howTo: "Elevación lateral guiada, permite series muy cerca del fallo sin problema de estabilización.",
    setup: ["Ajusta el asiento a la altura correcta.", "Espalda pegada al respaldo.", "Codos apoyados en las almohadillas."],
    execution: ["Sube los brazos hasta la altura del hombro.", "Pausa breve arriba.", "Baja controlado sin soltar el peso."],
    mistakes: ["Asiento mal ajustado.", "Subir por encima del hombro encogiendo el trapecio."],
    cues: ["Sube con los codos.", "Ritmo constante."],
    alternatives: ["Elevaciones laterales con mancuernas", "Elevaciones en polea"],
  },
  "face-pull": {
    id: "face-pull",
    name: "Face pull en polea",
    short: "Face pull",
    muscleGroup: "Hombro",
    primary: ["Deltoides posterior"],
    secondary: ["Trapecio medio", "Romboides", "Rotadores externos"],
    howTo: "Tirón hacia la cara en polea alta, clave para la salud del hombro y el equilibrio con el trabajo de empuje.",
    setup: ["Polea a la altura de la cara con cuerda.", "Un pie adelantado, tronco firme.", "Agarre con las palmas hacia dentro."],
    execution: ["Tira hacia la cara separando las manos.", "Rota los hombros hacia fuera al final.", "Vuelve controlado sin perder tensión."],
    mistakes: ["Tirar solo con el brazo sin abrir los codos.", "Usar demasiado peso y perder la forma."],
    cues: ["Codos altos.", "Rota hacia fuera al final."],
    alternatives: ["Reverse pec deck", "Pájaros con mancuernas"],
  },
  "rear-delt-fly-dumbbell": {
    id: "rear-delt-fly-dumbbell",
    name: "Pájaros con mancuernas",
    short: "Pájaros",
    muscleGroup: "Hombro",
    primary: ["Deltoides posterior"],
    secondary: ["Romboides", "Trapecio medio"],
    howTo: "Aislamiento del deltoides posterior con mancuernas, inclinado hacia delante.",
    setup: ["Tronco inclinado casi paralelo al suelo.", "Mancuernas colgando, codos con flexión mínima.", "Espalda neutra, core activo."],
    execution: ["Abre los brazos en arco hacia atrás.", "Aprieta las escápulas al final.", "Baja controlado hasta el estiramiento."],
    mistakes: ["Enderezar el tronco para ayudarse.", "Convertirlo en un remo flexionando el codo."],
    cues: ["Codo casi fijo.", "Separa los codos, no juntes las manos."],
    alternatives: ["Reverse pec deck", "Face pull"],
  },
  "upright-row": {
    id: "upright-row",
    name: "Remo al mentón en polea",
    short: "Remo al mentón",
    muscleGroup: "Hombro",
    primary: ["Deltoides lateral", "Trapecio"],
    secondary: ["Bíceps"],
    howTo: "Tirón vertical hasta la altura del pecho-mentón, trabaja hombro lateral y trapecio.",
    setup: ["De pie, barra o polea baja con agarre estrecho.", "Espalda neutra.", "Core activo."],
    execution: ["Tira hacia arriba llevando los codos por delante y afuera.", "Sube hasta la altura del pecho, no más.", "Baja controlado."],
    mistakes: ["Subir demasiado alto forzando el hombro.", "Usar impulso de piernas y cadera."],
    cues: ["Codos guían el movimiento.", "Para a la altura del pecho."],
    alternatives: ["Elevaciones laterales", "Encogimientos"],
  },
  "barbell-shrug": {
    id: "barbell-shrug",
    name: "Encogimientos con barra",
    short: "Encogimientos",
    muscleGroup: "Hombro",
    primary: ["Trapecio superior"],
    secondary: [],
    howTo: "Movimiento simple de elevación de hombros, clave para el desarrollo del trapecio.",
    setup: ["De pie, barra con agarre a la anchura de los hombros.", "Brazos extendidos y relajados.", "Core activo."],
    execution: ["Encoge los hombros hacia las orejas.", "Pausa breve arriba.", "Baja controlado sin rotar los hombros."],
    mistakes: ["Rotar los hombros en círculo (innecesario y puede irritar la articulación).", "Usar impulso de piernas."],
    cues: ["Sube en línea recta.", "Pausa arriba."],
    alternatives: ["Encogimientos con mancuernas", "Encogimientos en máquina"],
  },

  /* --- BÍCEPS (ampliación) --- */
  "barbell-curl": {
    id: "barbell-curl",
    name: "Curl con barra",
    short: "Curl barra",
    muscleGroup: "Bíceps",
    primary: ["Bíceps braquial"],
    secondary: ["Braquial", "Braquiorradial"],
    howTo: "El curl clásico, permite mover más carga que con mancuernas.",
    setup: ["De pie, barra con agarre supino a la anchura de los hombros.", "Codos pegados al costado.", "Core activo, sin balanceo."],
    execution: ["Flexiona el codo subiendo la barra.", "Aprieta arriba un instante.", "Baja controlado hasta la extensión completa."],
    mistakes: ["Balancear el cuerpo para impulsar.", "Adelantar los codos al subir."],
    cues: ["Codos fijos al costado.", "Sin impulso de cadera."],
    alternatives: ["Curl con barra EZ", "Curl con mancuernas"],
  },
  "hammer-curl": {
    id: "hammer-curl",
    name: "Curl martillo",
    short: "Curl martillo",
    muscleGroup: "Bíceps",
    primary: ["Braquial", "Braquiorradial"],
    secondary: ["Bíceps braquial"],
    howTo: "Agarre neutro que prioriza el braquial y el antebrazo sobre el bíceps.",
    setup: ["De pie, mancuernas con agarre neutro.", "Codos pegados al costado.", "Core activo."],
    execution: ["Flexiona el codo manteniendo el agarre neutro.", "Sube hasta contraer.", "Baja controlado."],
    mistakes: ["Balancear el cuerpo.", "Abrir los codos al subir."],
    cues: ["Pulgares hacia arriba todo el recorrido.", "Codos quietos."],
    alternatives: ["Curl martillo en polea", "Curl con barra"],
  },
  "cable-curl": {
    id: "cable-curl",
    name: "Curl en polea baja",
    short: "Curl polea",
    muscleGroup: "Bíceps",
    primary: ["Bíceps braquial"],
    secondary: ["Braquial"],
    howTo: "Curl con tensión constante gracias a la polea, buena sensación de contracción.",
    setup: ["De pie frente a la polea baja con barra recta o EZ.", "Codos pegados al costado.", "Core activo."],
    execution: ["Flexiona el codo subiendo la barra.", "Aprieta arriba.", "Baja controlado sin soltar la tensión."],
    mistakes: ["Adelantar los codos.", "Usar impulso del tronco."],
    cues: ["Tensión constante.", "Codos fijos."],
    alternatives: ["Curl con barra", "Curl con mancuernas"],
  },
  "concentration-curl": {
    id: "concentration-curl",
    name: "Curl concentrado",
    short: "Curl concentrado",
    muscleGroup: "Bíceps",
    primary: ["Bíceps braquial"],
    secondary: ["Braquial"],
    howTo: "Curl unilateral sentado con el codo apoyado en el muslo, máximo aislamiento y control.",
    setup: ["Sentado, codo apoyado en la cara interna del muslo.", "Brazo colgando con el codo casi extendido.", "Tronco ligeramente inclinado."],
    execution: ["Flexiona el codo subiendo la mancuerna.", "Aprieta arriba un instante.", "Baja controlado hasta la extensión completa."],
    mistakes: ["Mover el codo del apoyo.", "Usar el hombro para ayudarse."],
    cues: ["Codo fijo en el muslo.", "Solo se mueve el antebrazo."],
    alternatives: ["Curl predicador", "Curl con mancuernas"],
  },
  "spider-curl": {
    id: "spider-curl",
    name: "Curl araña",
    short: "Curl araña",
    muscleGroup: "Bíceps",
    primary: ["Bíceps braquial (porción corta)"],
    secondary: ["Braquial"],
    howTo: "Curl tumbado boca abajo en banco inclinado, con el brazo por delante y sin ayuda del hombro.",
    setup: ["Tumbado boca abajo en banco inclinado a 45-60°.", "Brazos colgando por delante, agarre supino.", "Pecho apoyado en todo momento."],
    execution: ["Flexiona el codo subiendo el peso.", "Aprieta arriba sin despegar el pecho.", "Baja controlado hasta la extensión."],
    mistakes: ["Despegar el pecho del banco.", "Recorrido corto arriba."],
    cues: ["Pecho pegado al banco.", "Sube apretando."],
    alternatives: ["Curl predicador", "Curl concentrado"],
  },
  "drag-curl": {
    id: "drag-curl",
    name: "Curl arrastrado con barra",
    short: "Curl arrastrado",
    muscleGroup: "Bíceps",
    primary: ["Bíceps braquial"],
    secondary: ["Braquial"],
    howTo: "El codo va hacia atrás mientras la barra 'arrastra' pegada al cuerpo, quita tensión del hombro y la pone toda en el bíceps.",
    setup: ["De pie, barra con agarre supino.", "Codos pegados al cuerpo.", "Core activo."],
    execution: ["Sube la barra arrastrándola pegada al cuerpo.", "Lleva el codo hacia atrás según sube.", "Baja por el mismo camino controlado."],
    mistakes: ["Separar la barra del cuerpo (lo convierte en un curl normal).", "Usar impulso."],
    cues: ["Barra pegada al cuerpo.", "El codo va hacia atrás, no hacia delante."],
    alternatives: ["Curl con barra", "Curl en polea baja"],
  },

  /* --- TRÍCEPS (ampliación) --- */
  "bench-dips": {
    id: "bench-dips",
    name: "Fondos en banco",
    short: "Fondos banco",
    muscleGroup: "Tríceps",
    primary: ["Tríceps braquial"],
    secondary: ["Deltoides anterior"],
    howTo: "Ejercicio con el propio peso corporal, manos apoyadas en un banco detrás del cuerpo.",
    setup: ["Manos en el borde del banco, dedos hacia delante.", "Piernas extendidas o flexionadas según la dificultad.", "Cuerpo cerca del banco."],
    execution: ["Baja flexionando los codos hacia atrás.", "Baja hasta 90° de flexión aproximadamente.", "Empuja para extender los brazos."],
    mistakes: ["Bajar demasiado y forzar el hombro.", "Alejar demasiado los pies (sube la dificultad de golpe)."],
    cues: ["Codos hacia atrás, no hacia fuera.", "Cuerpo pegado al banco."],
    alternatives: ["Fondos en paralelas", "Pressdown en polea"],
  },
  "skull-crusher": {
    id: "skull-crusher",
    inRoutine: true,
    name: "Press francés con barra EZ",
    short: "Press francés",
    muscleGroup: "Tríceps",
    primary: ["Tríceps braquial (cabeza larga)"],
    secondary: [],
    howTo: "Extensión de tríceps tumbado con barra EZ, buen estiramiento de la cabeza larga.",
    setup: ["Tumbado en banco, barra sobre el pecho con brazos extendidos.", "Codos apuntando al techo, fijos.", "Agarre a la anchura de los hombros."],
    execution: ["Baja la barra hacia la frente flexionando el codo.", "Mantén los codos fijos y apuntando arriba.", "Extiende de vuelta sin bloquear de golpe."],
    mistakes: ["Mover los codos hacia fuera o atrás.", "Bajar demasiado rápido cerca de la cabeza."],
    cues: ["Codos fijos y verticales.", "Solo se mueve el antebrazo."],
    alternatives: ["Extensión sobre la cabeza", "Pressdown en polea"],
  },
  "close-grip-bench-press": {
    id: "close-grip-bench-press",
    name: "Press banca agarre cerrado",
    short: "Press cerrado",
    muscleGroup: "Tríceps",
    primary: ["Tríceps braquial"],
    secondary: ["Pectoral", "Deltoides anterior"],
    howTo: "Press de banca con agarre estrecho, mueve el énfasis del pecho al tríceps.",
    setup: ["Agarre a la anchura de los hombros o algo menos.", "Escápulas retraídas.", "Codos cerca del cuerpo."],
    execution: ["Baja la barra al pecho con los codos pegados.", "Empuja en línea recta hacia arriba.", "No bloquees bruscamente."],
    mistakes: ["Agarre demasiado estrecho (fuerza la muñeca).", "Abrir los codos como en un press normal."],
    cues: ["Codos rozando el cuerpo.", "Empuja con el tríceps."],
    alternatives: ["Press francés", "Pressdown en polea"],
  },
  "triceps-kickback": {
    id: "triceps-kickback",
    name: "Patada de tríceps con mancuerna",
    short: "Patada de tríceps",
    muscleGroup: "Tríceps",
    primary: ["Tríceps braquial"],
    secondary: [],
    howTo: "Extensión unilateral con el brazo pegado al cuerpo y el tronco inclinado, buena contracción final.",
    setup: ["Tronco inclinado, apoyo en banco con una mano.", "Brazo con el codo a 90° pegado al costado.", "Espalda neutra."],
    execution: ["Extiende el codo hacia atrás.", "Aprieta un instante con el brazo recto.", "Vuelve controlado a los 90°."],
    mistakes: ["Mover el hombro en vez del codo.", "Usar demasiado peso perdiendo el recorrido."],
    cues: ["Codo fijo y alto.", "Aprieta atrás."],
    alternatives: ["Pressdown en polea", "Extensión unilateral"],
  },
  "diamond-pushup": {
    id: "diamond-pushup",
    name: "Flexiones diamante",
    short: "Flexiones diamante",
    muscleGroup: "Tríceps",
    primary: ["Tríceps braquial"],
    secondary: ["Pectoral (porción esternal)"],
    howTo: "Flexión con las manos juntas formando un diamante, gran énfasis en el tríceps.",
    setup: ["Manos juntas bajo el pecho formando un rombo.", "Cuerpo en línea recta.", "Core activo."],
    execution: ["Baja controlado con los codos pegados al cuerpo.", "Roza el pecho con las manos.", "Empuja hasta extender los brazos."],
    mistakes: ["Abrir los codos hacia fuera.", "Arquear la cadera."],
    cues: ["Codos pegados al cuerpo.", "Cuerpo en línea recta."],
    alternatives: ["Fondos en banco", "Press cerrado"],
  },
  "machine-triceps-dip": {
    id: "machine-triceps-dip",
    name: "Fondos en máquina asistida",
    short: "Fondos asistidos",
    muscleGroup: "Tríceps",
    primary: ["Tríceps braquial"],
    secondary: ["Pectoral", "Deltoides anterior"],
    howTo: "Versión guiada de los fondos, permite dosificar el peso asistido con precisión.",
    setup: ["Ajusta el contrapeso según tu nivel.", "Agarre firme en las asas.", "Tronco vertical o algo inclinado."],
    execution: ["Baja controlado flexionando los codos.", "Baja hasta sentir el estiramiento.", "Empuja hasta extender los brazos."],
    mistakes: ["Usar demasiada asistencia y no progresar.", "Bajar demasiado rápido."],
    cues: ["Codos cerca del cuerpo.", "Control en la bajada."],
    alternatives: ["Fondos en paralelas", "Pressdown en polea"],
  },

  /* --- CUÁDRICEPS --- */
  "barbell-back-squat": {
    id: "barbell-back-squat",
    name: "Sentadilla libre con barra",
    short: "Sentadilla libre",
    muscleGroup: "Cuádriceps",
    primary: ["Cuádriceps"],
    secondary: ["Glúteo", "Isquiotibiales", "Core"],
    howTo: "El básico de pierna por excelencia, movimiento global de cadera y rodilla con barra en la espalda.",
    setup: ["Barra apoyada en la parte alta de la espalda.", "Pies a la anchura de los hombros.", "Core activo, pecho alto."],
    execution: ["Baja flexionando cadera y rodilla a la vez.", "Baja hasta que el muslo pase de paralelo si la movilidad lo permite.", "Sube empujando el suelo con todo el pie."],
    mistakes: ["Que las rodillas colapsen hacia dentro.", "Redondear la zona lumbar abajo."],
    cues: ["Pecho alto.", "Rodillas en la dirección de los pies."],
    alternatives: ["Sentadilla goblet", "Prensa de piernas"],
  },
  "leg-press": {
    id: "leg-press",
    name: "Prensa de piernas",
    short: "Prensa",
    muscleGroup: "Cuádriceps",
    primary: ["Cuádriceps"],
    secondary: ["Glúteo", "Isquiotibiales"],
    howTo: "Empuje de piernas guiado, permite cargar mucho peso con la zona lumbar protegida.",
    setup: ["Pies a la anchura de los hombros en la plataforma.", "Espalda y zona lumbar pegadas al respaldo.", "Ajusta el recorrido según tu movilidad."],
    execution: ["Baja controlado flexionando las rodillas.", "Baja hasta 90° o donde la zona lumbar se mantenga pegada.", "Empuja sin bloquear las rodillas de golpe."],
    mistakes: ["Despegar la zona lumbar del respaldo abajo.", "Bloquear las rodillas con fuerza arriba."],
    cues: ["Lumbar pegada siempre.", "Empuja con todo el pie."],
    alternatives: ["Sentadilla libre", "Sentadilla goblet"],
  },
  "dumbbell-lunge": {
    id: "dumbbell-lunge",
    name: "Zancadas con mancuernas",
    short: "Zancadas",
    muscleGroup: "Cuádriceps",
    primary: ["Cuádriceps"],
    secondary: ["Glúteo", "Isquiotibiales"],
    howTo: "Patrón unilateral de zancada, muy útil para corregir descompensaciones entre piernas.",
    setup: ["Mancuernas a los lados, tronco erguido.", "Pies a la anchura de las caderas.", "Core activo."],
    execution: ["Da un paso adelante y baja flexionando ambas rodillas.", "La rodilla trasera casi roza el suelo.", "Empuja con la pierna delantera para volver."],
    mistakes: ["Que la rodilla delantera sobrepase mucho la punta del pie.", "Dar un paso demasiado corto."],
    cues: ["Tronco erguido.", "Baja recto, no hacia delante."],
    alternatives: ["Sentadilla búlgara", "Step-up"],
  },
  "bulgarian-split-squat": {
    id: "bulgarian-split-squat",
    name: "Sentadilla búlgara",
    short: "Búlgara",
    muscleGroup: "Cuádriceps",
    primary: ["Cuádriceps"],
    secondary: ["Glúteo"],
    howTo: "Sentadilla unilateral con el pie trasero elevado, exige equilibrio y aísla muy bien cada pierna.",
    setup: ["Pie trasero apoyado en un banco.", "Pie delantero adelantado lo suficiente.", "Tronco erguido, core activo."],
    execution: ["Baja flexionando la rodilla delantera.", "Baja hasta sentir tensión en el cuádriceps.", "Empuja con la pierna delantera para subir."],
    mistakes: ["Colocar el pie delantero demasiado cerca del banco.", "Perder el equilibrio por ir demasiado rápido."],
    cues: ["Peso en el talón delantero.", "Baja en línea recta."],
    alternatives: ["Zancadas con mancuernas", "Step-up"],
  },
  "goblet-squat": {
    id: "goblet-squat",
    name: "Sentadilla goblet",
    short: "Goblet squat",
    muscleGroup: "Cuádriceps",
    primary: ["Cuádriceps"],
    secondary: ["Glúteo", "Core"],
    howTo: "Sentadilla con una mancuerna o kettlebell sujeta al pecho, buena para aprender el patrón antes de cargar más peso.",
    setup: ["Mancuerna sujeta verticalmente contra el pecho.", "Pies algo más anchos que los hombros.", "Core activo, pecho alto."],
    execution: ["Baja flexionando cadera y rodilla.", "Los codos pueden rozar la cara interna de las rodillas abajo.", "Sube empujando el suelo."],
    mistakes: ["Redondear la espalda alta.", "Levantar los talones del suelo."],
    cues: ["Pecho alto.", "Rodillas hacia los pies."],
    alternatives: ["Sentadilla libre", "Prensa de piernas"],
  },
  "step-up": {
    id: "step-up",
    name: "Step-up con mancuernas",
    short: "Step-up",
    muscleGroup: "Cuádriceps",
    primary: ["Cuádriceps"],
    secondary: ["Glúteo"],
    howTo: "Subida a un cajón o banco, patrón unilateral muy funcional para el cuádriceps y el glúteo.",
    setup: ["Cajón o banco a una altura donde la rodilla quede a 90° al subir.", "Mancuernas a los lados.", "Pie completo apoyado en el cajón."],
    execution: ["Empuja con la pierna de arriba para subir el cuerpo.", "Sube hasta extender la pierna del cajón.", "Baja controlado sin dejarte caer."],
    mistakes: ["Impulsarte con la pierna de abajo.", "Cajón demasiado alto para tu movilidad."],
    cues: ["Empuja con el talón de arriba.", "Sube controlado, sin saltar."],
    alternatives: ["Sentadilla búlgara", "Zancadas"],
  },

  /* --- ISQUIOTIBIALES --- */
  "dumbbell-romanian-deadlift": {
    id: "dumbbell-romanian-deadlift",
    name: "Peso muerto rumano con mancuernas",
    short: "RDL mancuernas",
    muscleGroup: "Isquiotibiales",
    primary: ["Isquiotibiales", "Glúteo"],
    secondary: ["Erectores espinales"],
    howTo: "Bisagra de cadera con mancuernas, buen estiramiento de isquios manteniendo la espalda neutra.",
    setup: ["Mancuernas por delante de los muslos.", "Rodillas con flexión mínima y fija.", "Espalda neutra, pecho alto."],
    execution: ["Empuja la cadera hacia atrás bajando el peso.", "Baja hasta sentir el estiramiento en los isquios.", "Sube empujando la cadera hacia delante."],
    mistakes: ["Redondear la espalda.", "Flexionar demasiado la rodilla (lo convierte en sentadilla)."],
    cues: ["Cadera atrás.", "Peso pegado a las piernas."],
    alternatives: ["Peso muerto piernas rígidas", "Buenos días"],
  },
  "seated-leg-curl": {
    id: "seated-leg-curl",
    inRoutine: true,
    name: "Curl femoral sentado en máquina",
    short: "Curl femoral sentado",
    muscleGroup: "Pierna",
    primary: ["Isquiotibiales"],
    secondary: [],
    howTo: "Aislamiento de isquios sentado, buena alternativa al curl tumbado con distinto ángulo de trabajo.",
    setup: ["Espalda pegada al respaldo.", "Rodillos justo encima del tobillo.", "Piernas casi extendidas al empezar."],
    execution: ["Flexiona las rodillas llevando el rodillo hacia abajo.", "Aprieta un instante al final.", "Vuelve controlado sin soltar de golpe."],
    mistakes: ["Recorrido corto.", "Levantar la cadera del asiento."],
    cues: ["Aprieta al final.", "Control en la vuelta."],
    alternatives: ["Curl femoral tumbado", "Peso muerto rumano"],
  },
  "good-morning": {
    id: "good-morning",
    name: "Buenos días con barra",
    short: "Buenos días",
    muscleGroup: "Isquiotibiales",
    primary: ["Isquiotibiales", "Erectores espinales"],
    secondary: ["Glúteo"],
    howTo: "Bisagra de cadera con la barra en la espalda, exige buena técnica y control del peso.",
    setup: ["Barra apoyada en la parte alta de la espalda.", "Rodillas con flexión mínima y fija.", "Espalda neutra."],
    execution: ["Empuja la cadera hacia atrás inclinando el tronco.", "Baja hasta sentir el estiramiento en los isquios.", "Sube empujando la cadera hacia delante."],
    mistakes: ["Redondear la espalda.", "Usar demasiado peso para el nivel de técnica."],
    cues: ["Cadera atrás primero.", "Espalda neutra siempre."],
    alternatives: ["Peso muerto rumano", "Peso muerto piernas rígidas"],
  },
  "stiff-leg-deadlift": {
    id: "stiff-leg-deadlift",
    name: "Peso muerto piernas rígidas",
    short: "Peso muerto rígido",
    muscleGroup: "Isquiotibiales",
    primary: ["Isquiotibiales"],
    secondary: ["Glúteo", "Erectores espinales"],
    howTo: "Variante de peso muerto con las rodillas casi bloqueadas, más énfasis en el estiramiento del isquio.",
    setup: ["Barra por delante de los muslos.", "Rodillas casi extendidas, sin bloquear.", "Espalda neutra."],
    execution: ["Baja la barra pegada a las piernas empujando la cadera atrás.", "Baja hasta el estiramiento máximo cómodo.", "Sube empujando la cadera hacia delante."],
    mistakes: ["Redondear la espalda para llegar más abajo.", "Bloquear las rodillas por completo."],
    cues: ["Barra pegada a la pierna.", "Cadera atrás, no rodillas adelante."],
    alternatives: ["Peso muerto rumano", "Buenos días"],
  },
  "nordic-curl": {
    id: "nordic-curl",
    name: "Curl nórdico",
    short: "Curl nórdico",
    muscleGroup: "Isquiotibiales",
    primary: ["Isquiotibiales"],
    secondary: [],
    howTo: "Trabajo excéntrico de isquios con el propio peso corporal, muy exigente y útil para prevención de lesiones.",
    setup: ["Rodillas apoyadas, tobillos fijados por un compañero o un soporte.", "Cuerpo recto desde las rodillas.", "Core activo."],
    execution: ["Baja el tronco lo más lento posible controlando con los isquios.", "Frena la caída todo lo que puedas.", "Ayúdate con las manos al final si hace falta."],
    mistakes: ["Doblar la cadera en vez de bajar recto.", "Caer sin control."],
    cues: ["Baja lo más lento posible.", "Cuerpo en línea recta."],
    alternatives: ["Curl femoral tumbado", "Peso muerto rumano"],
  },

  /* --- GLÚTEO --- */
  "hip-thrust": {
    id: "hip-thrust",
    inRoutine: true,
    name: "Hip thrust con barra",
    short: "Hip thrust",
    muscleGroup: "Pierna",
    primary: ["Glúteo mayor"],
    secondary: ["Isquiotibiales", "Cuádriceps"],
    howTo:
      "Extensión de cadera con la espalda apoyada en un banco. Es lo más directo que hay para el glúteo, y al ser tan estable puedes apurar las series sin riesgo.",
    setup: [
      "Borde del banco justo debajo de los omóplatos.",
      "Barra sobre el pliegue de la cadera, siempre con almohadilla.",
      "Pies a la anchura de las caderas, espinilla vertical arriba del recorrido.",
      "Barbilla metida y mirada a las rodillas, costillas abajo.",
      "Peso en el talón y el mediopié, no en la punta.",
    ],
    execution: [
      "Empuja el suelo con los talones y sube la cadera apretando el glúteo.",
      "Para cuando tronco y muslos estén en línea, sin pasarte.",
      "Pausa 1 segundo arriba manteniendo el apriete.",
      "Baja controlado hasta casi tocar el suelo, sin descansar abajo.",
    ],
    mistakes: [
      "Hiperextender la lumbar arriba en vez de extender la cadera.",
      "Levantar la barbilla y arquear el cuello al subir.",
      "Pies demasiado lejos (pasa el trabajo al isquio) o demasiado cerca (al cuádriceps).",
      "Rebotar abajo en lugar de parar y volver a empujar.",
      "Prescindir de la almohadilla y acabar limitado por el dolor en la cadera.",
    ],
    cues: ["Empuja con los talones.", "Pausa arriba 1 segundo.", "Costillas abajo, sin arquear."],
    alternatives: ["Hip thrust en máquina", "Puente de glúteo a una pierna", "Patada de glúteo en polea"],
  },
  "cable-glute-kickback": {
    id: "cable-glute-kickback",
    name: "Patada de glúteo en polea",
    short: "Patada de glúteo",
    muscleGroup: "Glúteo",
    primary: ["Glúteo mayor"],
    secondary: ["Isquiotibiales"],
    howTo: "Extensión de cadera unilateral en polea baja, buena contracción aislada del glúteo.",
    setup: ["Tobillera enganchada a la polea baja.", "Tronco ligeramente inclinado, apoyo en el marco.", "Core activo."],
    execution: ["Extiende la cadera llevando la pierna hacia atrás.", "Aprieta el glúteo al final.", "Vuelve controlado sin perder la tensión."],
    mistakes: ["Balancear el tronco para impulsar la pierna.", "Arquear la zona lumbar."],
    cues: ["Aprieta el glúteo, no balancees.", "Rodilla con flexión suave y fija."],
    alternatives: ["Hip thrust", "Puente de glúteo"],
  },
  "glute-bridge": {
    id: "glute-bridge",
    name: "Puente de glúteo",
    short: "Puente de glúteo",
    muscleGroup: "Glúteo",
    primary: ["Glúteo mayor"],
    secondary: ["Isquiotibiales"],
    howTo: "Versión en el suelo del hip thrust, buena para activación o como ejercicio con peso moderado.",
    setup: ["Tumbado boca arriba, rodillas flexionadas.", "Pies firmes cerca de los glúteos.", "Disco o mancuerna sobre la cadera si añades peso."],
    execution: ["Empuja la cadera hacia arriba apretando el glúteo.", "Extiende la cadera por completo arriba.", "Baja controlado sin soltar de golpe."],
    mistakes: ["Arquear la zona lumbar en vez de usar el glúteo.", "Recorrido corto."],
    cues: ["Aprieta arriba con fuerza.", "Empuja con los talones."],
    alternatives: ["Hip thrust", "Sentadilla sumo"],
  },
  "band-hip-abduction-standing": {
    id: "band-hip-abduction-standing",
    name: "Abducción de cadera de pie con banda",
    short: "Abducción con banda",
    muscleGroup: "Glúteo",
    primary: ["Glúteo medio"],
    secondary: [],
    howTo: "Trabajo del glúteo medio de pie con banda elástica, útil para estabilidad de cadera.",
    setup: ["Banda elástica por encima de los tobillos.", "De pie, apoyo firme en una pierna.", "Tronco erguido, core activo."],
    execution: ["Lleva la pierna hacia el lateral contra la banda.", "Aprieta el glúteo al final.", "Vuelve controlado sin perder la tensión de la banda."],
    mistakes: ["Inclinar el tronco para ganar recorrido.", "Usar impulso en vez de control."],
    cues: ["Tronco quieto.", "Aprieta el lateral del glúteo."],
    alternatives: ["Abducción de cadera en máquina", "Patada de glúteo en polea"],
  },
  "sumo-squat": {
    id: "sumo-squat",
    name: "Sentadilla sumo",
    short: "Sentadilla sumo",
    muscleGroup: "Glúteo",
    primary: ["Glúteo mayor", "Aductores"],
    secondary: ["Cuádriceps"],
    howTo: "Sentadilla con stance ancho y puntas hacia fuera, mayor implicación de glúteo y aductores.",
    setup: ["Pies bien abiertos, puntas rotadas hacia fuera.", "Mancuerna o kettlebell colgando con ambas manos.", "Pecho alto, core activo."],
    execution: ["Baja flexionando cadera y rodillas siguiendo la línea de los pies.", "Baja hasta donde la movilidad lo permita.", "Sube empujando el suelo y apretando el glúteo."],
    mistakes: ["Rodillas hacia dentro.", "Tronco inclinado hacia delante en exceso."],
    cues: ["Rodillas en la línea de los pies.", "Aprieta el glúteo arriba."],
    alternatives: ["Sentadilla goblet", "Hip thrust"],
  },

  /* --- GEMELO --- */
  "standing-calf-raise-machine": {
    id: "standing-calf-raise-machine",
    name: "Gemelo de pie en máquina",
    short: "Gemelo de pie",
    muscleGroup: "Gemelo",
    primary: ["Gastrocnemio"],
    secondary: ["Sóleo"],
    howTo: "Elevación de talones de pie con carga sobre los hombros, prioriza el gastrocnemio.",
    setup: ["Hombros bajo las almohadillas.", "Punta de los pies en el borde de la plataforma.", "Rodillas casi extendidas."],
    execution: ["Sube a la punta de los pies lo más alto posible.", "Pausa un instante arriba.", "Baja controlado hasta el estiramiento completo."],
    mistakes: ["Recorrido corto por usar demasiado peso.", "Rebotar abajo."],
    cues: ["Sube todo lo que puedas.", "Pausa abajo en el estiramiento."],
    alternatives: ["Gemelo sentado", "Gemelo en prensa"],
  },
  "seated-calf-raise": {
    id: "seated-calf-raise",
    name: "Gemelo sentado",
    short: "Gemelo sentado",
    muscleGroup: "Gemelo",
    primary: ["Sóleo"],
    secondary: ["Gastrocnemio"],
    howTo: "Con la rodilla flexionada, el énfasis pasa del gastrocnemio al sóleo.",
    setup: ["Sentado, rodillas bajo las almohadillas.", "Punta de los pies en el borde de la plataforma.", "Espalda apoyada."],
    execution: ["Sube los talones lo más alto posible.", "Pausa un instante arriba.", "Baja controlado hasta el estiramiento completo."],
    mistakes: ["Recorrido corto.", "Rebotar en vez de controlar."],
    cues: ["Sube despacio, pausa arriba.", "Estira bien abajo."],
    alternatives: ["Gemelo de pie", "Gemelo en prensa"],
  },
  "leg-press-calf-raise": {
    id: "leg-press-calf-raise",
    name: "Gemelo en prensa",
    short: "Gemelo en prensa",
    muscleGroup: "Gemelo",
    primary: ["Gastrocnemio"],
    secondary: ["Sóleo"],
    howTo: "Elevación de talones usando la plataforma de la prensa de piernas, cómodo para series largas.",
    setup: ["Solo la punta de los pies en la plataforma.", "Piernas casi extendidas.", "Zona lumbar pegada al respaldo."],
    execution: ["Empuja con la punta de los pies extendiendo el tobillo.", "Pausa arriba un instante.", "Baja controlado hasta el estiramiento."],
    mistakes: ["Flexionar y extender la rodilla en vez del tobillo.", "Recorrido corto."],
    cues: ["Solo se mueve el tobillo.", "Estira bien abajo."],
    alternatives: ["Gemelo de pie", "Gemelo sentado"],
  },
  "single-leg-dumbbell-calf-raise": {
    id: "single-leg-dumbbell-calf-raise",
    name: "Gemelo a una pierna con mancuerna",
    short: "Gemelo unilateral",
    muscleGroup: "Gemelo",
    primary: ["Gastrocnemio"],
    secondary: ["Sóleo"],
    howTo: "Versión unilateral con mancuerna, útil para igualar fuerza entre piernas.",
    setup: ["Mancuerna en la mano del mismo lado.", "Punta del pie en un step o disco.", "Apoyo libre en algo estable."],
    execution: ["Sube el talón lo más alto posible.", "Pausa arriba un instante.", "Baja controlado hasta el estiramiento completo."],
    mistakes: ["Usar el apoyo para impulsarte.", "Recorrido corto."],
    cues: ["Sube recto, sin balanceo.", "Estira bien abajo."],
    alternatives: ["Gemelo de pie en máquina", "Gemelo en prensa"],
  },

  /* --- ANTEBRAZO --- */
  "wrist-curl": {
    id: "wrist-curl",
    name: "Curl de muñeca con barra",
    short: "Curl de muñeca",
    muscleGroup: "Antebrazo",
    primary: ["Flexores del antebrazo"],
    secondary: [],
    howTo: "Aislamiento de los flexores de la muñeca, mejora el agarre y el grosor del antebrazo.",
    setup: ["Sentado, antebrazos apoyados en los muslos o un banco.", "Barra con agarre supino.", "Muñecas justo fuera del apoyo."],
    execution: ["Flexiona las muñecas subiendo la barra.", "Aprieta arriba un instante.", "Baja controlado hasta el estiramiento."],
    mistakes: ["Mover el antebrazo entero en vez de solo la muñeca.", "Usar demasiado peso."],
    cues: ["Solo se mueve la muñeca.", "Recorrido completo."],
    alternatives: ["Curl de muñeca invertido", "Farmer's walk"],
  },
  "reverse-wrist-curl": {
    id: "reverse-wrist-curl",
    name: "Curl de muñeca invertido",
    short: "Curl invertido",
    muscleGroup: "Antebrazo",
    primary: ["Extensores del antebrazo"],
    secondary: [],
    howTo: "Trabaja los extensores de la muñeca, importantes para el equilibrio y la salud del antebrazo.",
    setup: ["Sentado, antebrazos apoyados.", "Barra con agarre prono.", "Muñecas justo fuera del apoyo."],
    execution: ["Extiende las muñecas subiendo la barra.", "Aprieta arriba un instante.", "Baja controlado hasta el estiramiento."],
    mistakes: ["Usar demasiado peso (los extensores son más débiles).", "Mover el codo."],
    cues: ["Peso ligero, recorrido completo.", "Solo se mueve la muñeca."],
    alternatives: ["Curl de muñeca", "Farmer's walk"],
  },
  "farmers-walk": {
    id: "farmers-walk",
    name: "Farmer's walk",
    short: "Farmer's walk",
    muscleGroup: "Antebrazo",
    primary: ["Flexores del antebrazo (agarre)"],
    secondary: ["Trapecio", "Core"],
    howTo: "Caminar cargando peso a los lados, trabajo de agarre y core muy funcional.",
    setup: ["Mancuernas o kettlebells pesadas a los lados.", "Pecho alto, hombros abajo.", "Core activo."],
    execution: ["Camina a paso firme manteniendo la postura.", "Evita balancear el peso.", "Suelta con control al terminar la distancia."],
    mistakes: ["Encorvar la espalda por el peso.", "Pasos demasiado largos e inestables."],
    cues: ["Pecho alto todo el recorrido.", "Agarre firme."],
    alternatives: ["Curl de muñeca", "Dead hang en barra"],
  },
  "reverse-curl-barbell": {
    id: "reverse-curl-barbell",
    name: "Curl inverso con barra",
    short: "Curl inverso",
    muscleGroup: "Antebrazo",
    primary: ["Braquiorradial", "Extensores del antebrazo"],
    secondary: ["Bíceps braquial"],
    howTo: "Curl con agarre prono, prioriza el braquiorradial y los extensores sobre el bíceps.",
    setup: ["De pie, barra con agarre prono a la anchura de los hombros.", "Codos pegados al costado.", "Core activo."],
    execution: ["Flexiona el codo manteniendo el agarre prono.", "Sube sin rotar la muñeca.", "Baja controlado."],
    mistakes: ["Usar demasiado peso y perder la muñeca recta.", "Balancear el cuerpo."],
    cues: ["Muñeca recta y firme.", "Codos fijos."],
    alternatives: ["Curl martillo", "Curl de muñeca"],
  },

  /* --- CORE --- */
  "plank": {
    id: "plank",
    name: "Plancha abdominal",
    short: "Plancha",
    muscleGroup: "Core",
    primary: ["Recto abdominal", "Transverso"],
    secondary: ["Glúteo", "Hombro"],
    howTo: "Isométrico básico de core, entrena la capacidad de mantener el tronco estable.",
    setup: ["Antebrazos y puntas de los pies en el suelo.", "Cuerpo en línea recta de cabeza a talones.", "Core y glúteo activos."],
    execution: ["Mantén la posición sin dejar caer la cadera.", "Respira de forma controlada.", "Aguanta el tiempo objetivo."],
    mistakes: ["Dejar caer o elevar demasiado la cadera.", "Aguantar la respiración."],
    cues: ["Cuerpo en línea recta.", "Aprieta el core, no aguantes el aire."],
    alternatives: ["Plancha lateral", "Dead bug"],
  },
  "cable-crunch": {
    id: "cable-crunch",
    name: "Crunch en polea alta",
    short: "Crunch polea",
    muscleGroup: "Core",
    primary: ["Recto abdominal"],
    secondary: [],
    howTo: "Crunch de rodillas con carga añadida por la polea, permite progresar el abdomen con peso.",
    setup: ["De rodillas frente a la polea alta con cuerda.", "Cuerda sujeta a ambos lados de la cabeza.", "Cadera fija durante el movimiento."],
    execution: ["Flexiona el tronco llevando los codos hacia las rodillas.", "Aprieta el abdomen al final.", "Vuelve controlado sin perder tensión."],
    mistakes: ["Mover la cadera hacia atrás (tirar con los brazos y no con el abdomen).", "Usar impulso."],
    cues: ["Curva la columna, no tires con los brazos.", "Aprieta al final."],
    alternatives: ["Rueda abdominal", "Elevación de piernas colgado"],
  },
  "hanging-leg-raise": {
    id: "hanging-leg-raise",
    name: "Elevación de piernas colgado",
    short: "Elevación colgado",
    muscleGroup: "Core",
    primary: ["Recto abdominal", "Flexores de cadera"],
    secondary: ["Antebrazo (agarre)"],
    howTo: "Colgado de una barra, eleva las piernas o rodillas para trabajar el abdomen inferior.",
    setup: ["Colgado de la barra con agarre firme.", "Cuerpo estable, sin balanceo inicial.", "Core activo antes de empezar."],
    execution: ["Eleva las piernas o rodillas flexionando la cadera.", "Sube todo lo que la técnica permita sin balanceo.", "Baja controlado hasta la extensión."],
    mistakes: ["Usar balanceo para subir las piernas.", "Bajar de golpe sin control."],
    cues: ["Sube con el abdomen, no con impulso.", "Baja despacio."],
    alternatives: ["Crunch en polea", "Rueda abdominal"],
  },
  "ab-wheel-rollout": {
    id: "ab-wheel-rollout",
    name: "Rueda abdominal",
    short: "Rueda abdominal",
    muscleGroup: "Core",
    primary: ["Recto abdominal", "Transverso"],
    secondary: ["Dorsal ancho", "Hombro"],
    howTo: "Uno de los ejercicios más exigentes para el core, requiere buen control de la zona lumbar.",
    setup: ["De rodillas, rueda sujeta con ambas manos.", "Core activo antes de empezar a rodar.", "Espalda neutra."],
    execution: ["Rueda hacia delante manteniendo el core apretado.", "Llega hasta donde controles sin arquear la lumbar.", "Vuelve tirando con el abdomen, no con los brazos."],
    mistakes: ["Arquear la zona lumbar al extender.", "Ir más lejos de lo que el core puede controlar."],
    cues: ["No dejes caer la cadera.", "Vuelve con el abdomen."],
    alternatives: ["Plancha abdominal", "Crunch en polea"],
  },
  "russian-twist": {
    id: "russian-twist",
    name: "Giro ruso con peso",
    short: "Giro ruso",
    muscleGroup: "Core",
    primary: ["Oblicuos"],
    secondary: ["Recto abdominal"],
    howTo: "Rotación de tronco sentado con un peso, trabaja los oblicuos con control.",
    setup: ["Sentado, tronco inclinado atrás unos 45°.", "Pies elevados o apoyados según el nivel.", "Peso sujeto con ambas manos delante del pecho."],
    execution: ["Gira el tronco llevando el peso a un lateral.", "Vuelve al centro con control.", "Repite hacia el otro lado."],
    mistakes: ["Mover solo los brazos sin rotar el tronco.", "Ir demasiado rápido perdiendo el control."],
    cues: ["Gira desde el tronco.", "Ritmo controlado, no lances el peso."],
    alternatives: ["Plancha lateral", "Crunch en polea"],
  },
  "side-plank": {
    id: "side-plank",
    name: "Plancha lateral",
    short: "Plancha lateral",
    muscleGroup: "Core",
    primary: ["Oblicuos"],
    secondary: ["Transverso", "Glúteo medio"],
    howTo: "Isométrico lateral, clave para la estabilidad del tronco en el plano frontal.",
    setup: ["Apoyo en antebrazo y borde del pie, de costado.", "Cuerpo en línea recta.", "Cadera elevada del suelo."],
    execution: ["Mantén la cadera elevada y alineada.", "Respira de forma controlada.", "Aguanta el tiempo objetivo sin que la cadera caiga."],
    mistakes: ["Dejar caer la cadera.", "Rotar el tronco hacia delante o atrás."],
    cues: ["Cadera arriba y alineada.", "Cuerpo en línea recta."],
    alternatives: ["Plancha abdominal", "Giro ruso"],
  },
  "dead-bug": {
    id: "dead-bug",
    name: "Dead bug",
    short: "Dead bug",
    muscleGroup: "Core",
    primary: ["Transverso", "Recto abdominal"],
    secondary: [],
    howTo: "Ejercicio de control de core tumbado, enseña a estabilizar la zona lumbar mientras se mueven brazos y piernas.",
    setup: ["Tumbado boca arriba, brazos hacia el techo.", "Caderas y rodillas a 90°.", "Zona lumbar pegada al suelo."],
    execution: ["Baja un brazo y la pierna contraria a la vez.", "Mantén la zona lumbar pegada al suelo todo el rato.", "Vuelve al centro y repite con el lado contrario."],
    mistakes: ["Despegar la zona lumbar del suelo.", "Ir demasiado rápido perdiendo el control."],
    cues: ["Lumbar pegada al suelo siempre.", "Movimiento lento y controlado."],
    alternatives: ["Plancha abdominal", "Rueda abdominal"],
  },

};

/* ============================================================================
   3. RUTINA — 5 DÍAS (no modificar el orden ni el contenido)
   rest en segundos = punto medio del rango recomendado. Editable en el timer.
   ========================================================================== */
const DAYS = [
  {
    id: "d1",
    label: "Día 1",
    title: "Pecho + Bíceps + Hombro",
    slots: [
      { ex: "dips-chest", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 180, restLabel: "3 min" },
      { ex: "incline-barbell-press", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 180, restLabel: "3 min" },
      { ex: "machine-chest-press", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 150, restLabel: "2-3 min" },
      { ex: "overhead-press", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 165, restLabel: "2,5-3 min" },
      { ex: "lateral-raise", sets: 3, repRange: [8, 12], rir: [1, 0, 0], rest: 105, restLabel: "1,5-2 min" },
      { ex: "reverse-pec-deck", sets: 2, repRange: [8, 12], rir: [1, 0], rest: 105, restLabel: "1,5-2 min" },
      { ex: "dumbbell-curl", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 150, restLabel: "2-3 min" },
      { ex: "bayesian-curl", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 150, restLabel: "2-3 min" },
    ],
  },
  {
    id: "d2",
    label: "Día 2",
    title: "Espalda + Tríceps",
    slots: [
      { ex: "lat-pulldown", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 165, restLabel: "2,5-3 min" },
      { ex: "unilateral-lat-pulldown", sets: 2, repRange: [8, 12], rir: [1, 0], rest: 120, restLabel: "2 min" },
      { ex: "seal-row", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 165, restLabel: "2,5-3 min" },
      { ex: "t-bar-row", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 165, restLabel: "2,5-3 min" },
      { ex: "unilateral-machine-row", sets: 2, repRange: [8, 12], rir: [1, 0], rest: 120, restLabel: "2 min" },
      { ex: "overhead-triceps-extension", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 120, restLabel: "2 min" },
      { ex: "skull-crusher", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 120, restLabel: "2 min" },
    ],
  },
  {
    id: "d3",
    label: "Día 3",
    title: "Pierna",
    note: "Orden fijo. Sin prensa.",
    slots: [
      { ex: "hip-abduction", sets: 2, repRange: [10, 15], rir: [1, 0], rest: 105, restLabel: "1,5-2 min" },
      { ex: "lying-leg-curl", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 150, restLabel: "2-3 min" },
      { ex: "leg-extension", sets: 3, repRange: [8, 12], rir: [1, 0, 0], rest: 120, restLabel: "2 min" },
      { ex: "hack-squat", sets: 3, repRange: [6, 10], rir: [2, 1, 0], rest: 210, restLabel: "3-4 min" },
      { ex: "hip-thrust", sets: 3, repRange: [8, 12], rir: [1, 0, 0], rest: 150, restLabel: "2,5 min" },
      { ex: "calf-raise", sets: 3, repRange: [8, 12], rir: [1, 0, 0], rest: 105, restLabel: "1,5-2 min" },
    ],
  },
  {
    id: "d4",
    label: "Día 4",
    title: "Pecho + Bíceps + Hombro",
    slots: [
      { ex: "converging-chest-press", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 150, restLabel: "2-3 min" },
      { ex: "incline-barbell-press", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 180, restLabel: "3 min" },
      { ex: "pec-deck", sets: 2, repRange: [8, 12], rir: [1, 0], rest: 120, restLabel: "2 min" },
      { ex: "cable-lateral-raise", sets: 3, repRange: [8, 12], rir: [1, 0, 0], rest: 105, restLabel: "1,5-2 min" },
      { ex: "reverse-pec-deck", sets: 2, repRange: [8, 12], rir: [1, 0], rest: 105, restLabel: "1,5-2 min" },
      { ex: "incline-dumbbell-curl", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 150, restLabel: "2-3 min" },
      { ex: "preacher-curl", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 150, restLabel: "2-3 min" },
    ],
  },
  {
    id: "d5",
    label: "Día 5",
    title: "Espalda + Tríceps + Pierna",
    slots: [
      { ex: "pullup-neutral-pulldown", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 165, restLabel: "2,5-3 min" },
      { ex: "unilateral-cable-row", sets: 2, repRange: [8, 12], rir: [1, 0], rest: 120, restLabel: "2 min" },
      { ex: "skull-crusher", sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 120, restLabel: "2 min" },
      { ex: "overhead-triceps-extension", sets: 2, repRange: [8, 12], rir: [1, 0], rest: 105, restLabel: "1,5-2 min" },
      { ex: "leg-extension", sets: 2, repRange: [8, 12], rir: [1, 0], rest: 105, restLabel: "1,5-2 min" },
      { ex: "seated-leg-curl", sets: 2, repRange: [8, 12], rir: [1, 0], rest: 105, restLabel: "1,5-2 min" },
      { ex: "romanian-deadlift", sets: 3, repRange: [6, 10], rir: [2, 1, 1], rest: 180, restLabel: "3 min" },
      { ex: "calf-raise", sets: 3, repRange: [8, 12], rir: [1, 0, 0], rest: 105, restLabel: "1,5-2 min" },
    ],
  },
];

const WARMUP = {
  Bíceps: ["1 serie de 12-15 reps con el 50% del peso de trabajo", "Movilidad de codo y muñeca, 30 s"],
  Pecho: [
    "1 serie de 10-12 reps con el 50%",
    "1 serie de 5 reps con el 70-75%",
    "Rotaciones de hombro y aperturas sin peso",
  ],
  Hombro: ["1 serie ligera de 15 reps", "Movilidad escapular y rotación externa con banda"],
  Tríceps: ["1 serie de 12-15 reps con el 50%", "Movilidad de codo"],
  Espalda: ["1 serie de 10-12 reps con el 50%", "1 serie de 5 reps con el 70%", "Activación escapular colgado o en polea"],
  Pierna: [
    "5 min de bici o caminata en pendiente",
    "1 serie de 12-15 reps con el 40-50%",
    "1 serie de 6-8 reps con el 70%",
    "Movilidad de cadera y tobillo",
  ],
  Cuádriceps: [
    "5 min de bici o caminata en pendiente",
    "1 serie de 12-15 reps con el 40-50%",
    "Movilidad de cadera y tobillo",
  ],
  Isquiotibiales: ["1 serie de 12-15 reps con el 50%", "Movilidad de cadera, balanceos de pierna"],
  Glúteo: ["1 serie de 12-15 reps con el 50%", "Activación con puente de glúteo sin peso"],
  Gemelo: ["1 serie de 15-20 reps con poco peso", "Movilidad de tobillo"],
  Antebrazo: ["1 serie de 15-20 reps con poco peso", "Movilidad de muñeca"],
  Core: ["Movilidad de columna y cadera", "1 serie corta sin peso para sentir la técnica"],
};

/* Grupos musculares válidos, en el orden en que se muestran en el selector. */
const MUSCLE_GROUPS = Object.keys(WARMUP);

/* --- CATÁLOGO + EJERCICIOS PROPIOS -------------------------------------------
   EXERCISES es fijo (90 ejercicios). Los que crea el usuario viven aparte
   (hipertrofia:exercises:v1) y se fusionan en tiempo de lectura. getExercise()
   es la ÚNICA forma correcta de leer un ejercicio por id en toda la app: nunca
   devuelve undefined, así que ningún componente necesita comprobar null. Un id
   que no existe en ningún catálogo (p. ej. un ejercicio propio ya borrado pero
   con historial) cae en un marcador "Ejercicio eliminado" en vez de petar. */
const EXERCISE_DEFAULTS = {
  short: "",
  primary: [],
  secondary: [],
  howTo: "",
  setup: [],
  execution: [],
  mistakes: [],
  cues: [],
  alternatives: [],
};
function normalizeExercise(ex) {
  return { ...EXERCISE_DEFAULTS, ...ex };
}
function unknownExercise(id) {
  return { ...EXERCISE_DEFAULTS, id, name: "Ejercicio eliminado", short: "Eliminado", muscleGroup: "—" };
}
function mergeExercises(customExercises) {
  return { ...EXERCISES, ...(customExercises || {}) };
}
function getExercise(id, customExercises) {
  const custom = customExercises || {};
  return custom[id] || EXERCISES[id] || unknownExercise(id);
}
/* Catálogo agrupado por grupo muscular, con los de la rutina (inRoutine)
   siempre primero bajo su propio grupo. Lo usa el selector de sustitución. */
function buildExerciseGroups(customExercises) {
  const all = Object.values(mergeExercises(customExercises));
  const inRoutine = all.filter((e) => e.inRoutine);
  const rest = MUSCLE_GROUPS.map((group) => ({
    group,
    items: all.filter((e) => !e.inRoutine && e.muscleGroup === group),
  }));
  return [{ group: "En tu rutina", items: inRoutine }, ...rest];
}

/* ============================================================================
   4. ALMACENAMIENTO
   ========================================================================== */
/* ----------------------------------------------------------------------------
   PERFILES

   Varias personas en la misma instalación, cada una con su historial, su dieta
   y sus ajustes. Dos decisiones que sostienen todo lo demás:

   1. **El perfil original (`p1`) sigue usando las claves SIN prefijo**, las de
      siempre. Así no hay migración: los datos que ya existen no se mueven ni se
      copian ni se renombran, que es exactamente lo que no quiero volver a
      arriesgar. Solo los perfiles nuevos llevan su id en la clave.
   2. **El perfil activo se resuelve UNA vez, al cargar el módulo**, y las
      constantes `K_*` se construyen con él. Cambiar de perfil recarga la
      página. Por eso ninguna de las ~100 llamadas a `loadKey`/`saveKey`
      necesita saber que existen los perfiles: siguen recibiendo una constante.
      Si algún día se quisiera cambiar de perfil sin recargar, habría que
      convertir esas constantes en algo reactivo y revisar los ~100 sitios.

   `K_PROFILES` y `K_THEME` son GLOBALES, no por perfil: el registro de quién
   existe no puede vivir dentro de un perfil, y la apariencia es del aparato.
   -------------------------------------------------------------------------- */
const K_PROFILES = "hipertrofia:profiles:v1";
const PERFIL_BASE = "p1";

function leerPerfiles() {
  try {
    const raw = JSON.parse(localStorage.getItem(K_PROFILES) || "null");
    if (raw && Array.isArray(raw.lista) && raw.lista.length) {
      const activo = raw.lista.some((x) => x.id === raw.activo) ? raw.activo : raw.lista[0].id;
      return { activo, lista: raw.lista };
    }
  } catch {}
  return { activo: PERFIL_BASE, lista: [{ id: PERFIL_BASE, nombre: "Yo" }] };
}

function guardarPerfiles(p) {
  try {
    localStorage.setItem(K_PROFILES, JSON.stringify(p));
  } catch {}
}

const PERFIL_ACTIVO = (() => {
  try {
    return leerPerfiles().activo;
  } catch {
    return PERFIL_BASE;
  }
})();

/* Construye la clave del perfil activo. El perfil base se queda con la clave
   histórica, sin su id dentro. */
const k = (nombre) =>
  PERFIL_ACTIVO === PERFIL_BASE ? `hipertrofia:${nombre}` : `hipertrofia:${PERFIL_ACTIVO}:${nombre}`;

const K_LOG = k("log:v1");
const K_CFG = k("config:v1");
const K_SESSION = k("session:v1");
const K_MEDIA = k("media:v1");
const K_SWAPS = k("swaps:v1");
const K_ORDER = k("order:v1"); // orden personalizado por día: dayId → permutación
const K_EXERCISES = k("exercises:v1");
const K_NUTRITION = k("nutrition:v1");
const NUTRITION_DEFAULT = { profile: null, weights: [], adjustment: null, mealCount: 4 };
/* choices: elecciones del plan por fecha; lastChoices: las últimas usadas,
   que sirven de predeterminadas para un día nuevo; overrides: plantilla
   (entreno/descanso) forzada para una fecha concreta. */
/* `activo` decide si la pestaña Dieta parte del plan escrito o va libre.

   **Solo arranca activo en el perfil base.** `DIET_TEMPLATES` es el plan del
   entrenador del usuario, no una dieta universal: a otra persona que entra con
   su propio perfil no tiene ningún sentido enseñarle los 2.000 kcal de otro, y
   hasta el 13/12/2026 los veía y no podía quitárselos de encima. Con el plan
   apagado, Dieta funciona como registro libre de comidas con el objetivo que
   salga de la calculadora. */
const VACIO_MACROS = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

const PLAN_DEFAULT = {
  choices: {},
  lastChoices: {},
  overrides: {},
  subs: {},
  activo: PERFIL_ACTIVO === PERFIL_BASE,
};
const K_FOOD = k("food:v1"); // registro diario de comidas, indexado por fecha
const K_FOODS = k("foods:v1"); // alimentos recientes/propios, indexados por id
const K_PLAN = k("plan:v1"); // elecciones del plan por fecha + plantilla forzada
const K_PLAN_FOODS = k("plan-foods:v1"); // correcciones de etiqueta sobre PLAN_FOODS
const K_ROUTINE = k("routine:v1"); // rutina propia del perfil; sin ella se usa DAYS
const K_DIET = k("diet:v1"); // plan de comidas propio; sin él se usan DIET_TEMPLATES
const K_SUPPS = k("supps:v1"); // suplementos del perfil y qué días se tomaron

async function loadKey(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}
/* ----------------------------------------------------------------------------
   COPIA DE SEGURIDAD

   localStorage es TODO lo que tiene esta app. En iOS, una web añadida a la
   pantalla de inicio guarda sus datos en un contenedor propio, separado del
   Safari normal, y **al borrar el icono iOS borra ese contenedor**: el
   12/12/2026 el usuario quitó y volvió a poner el acceso directo para forzar
   una actualización y perdió todas las cargas. No hay backend que lo evite, así
   que la única red es poder sacar los datos a un archivo y volver a meterlos.

   Se barre por prefijo en vez de recorrer una lista de claves a mano: una clave
   nueva entra en la copia sola, sin que nadie se acuerde de añadirla aquí.
   Se guarda el valor EN CRUDO (el string tal cual), no reparseado, para que el
   viaje de ida y vuelta no pueda alterar nada.
   -------------------------------------------------------------------------- */
const K_PREFIX = "hipertrofia:";

function dumpAll() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(K_PREFIX)) data[k] = localStorage.getItem(k);
  }
  return { app: "pryme", formato: 1, fecha: new Date().toISOString(), data };
}

function restoreAll(obj) {
  if (!obj || obj.app !== "pryme" || !obj.data) throw new Error("Ese archivo no es una copia de Pryme.");
  const claves = Object.keys(obj.data).filter((k) => k.startsWith(K_PREFIX));
  if (!claves.length) throw new Error("La copia está vacía.");
  claves.forEach((k) => localStorage.setItem(k, obj.data[k]));
  return claves.length;
}

/* Cuántas sesiones hay dentro, para que el botón no sea un salto de fe. */
function resumenCopia() {
  try {
    /* K_LOG, no la clave literal: con perfiles, la literal es la del perfil
       base y el panel le enseñaba a cualquier otro perfil las sesiones de
       aquel. (El `cuentaDe` de ProfilePanel sí usa literales a propósito:
       consulta perfiles que no son el activo.) */
    const log = JSON.parse(localStorage.getItem(K_LOG) || "{}");
    const ejercicios = Object.keys(log).length;
    const sesiones = Object.values(log).reduce((a, l) => a + (l ? l.length : 0), 0);
    return { ejercicios, sesiones };
  } catch {
    return { ejercicios: 0, sesiones: 0 };
  }
}

async function exportarCopia() {
  /* La fecha se calcula aquí y no con todayISO(): esa constante se declara más
     abajo en el archivo y referenciarla desde aquí depende de que nadie llame a
     esta función durante la evaluación del módulo. */
  const nombre = `pryme-copia-${new Date().toISOString().slice(0, 10)}.json`;
  const blob = new Blob([JSON.stringify(dumpAll())], { type: "application/json" });
  /* iOS en modo standalone ignora el atributo `download` y abre el JSON en una
     pestaña, desde donde no hay manera de guardarlo. Con la hoja de compartir
     sí sale "Guardar en Archivos", así que se intenta esa primero. */
  const file = new File([blob], nombre, { type: "application/json" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: nombre });
      return "guardada";
    } catch (e) {
      if (e && e.name === "AbortError") return "cancelada";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "guardada";
}

async function saveKey(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/* ============================================================================
   5. LÓGICA DE PROGRESIÓN
   ========================================================================== */
function stepFor(weight) {
  if (!weight) return 2.5;
  if (weight < 15) return 1;
  if (weight < 40) return 2.5;
  return 5;
}

function getProgression(history, repRange) {
  const [min, max] = repRange;
  const relevant = history.filter((h) => h.repMin === min && h.repMax === max);
  const source = relevant.length ? relevant : history;
  const last = source[0];
  if (!last) {
    return {
      code: "first",
      title: "PRIMERA SESIÓN",
      detail: "Elige un peso con el que llegues al rango objetivo respetando el RIR de cada serie.",
    };
  }
  const reps = last.sets.map((s) => Number(s.reps) || 0).filter((r) => r > 0);
  if (!reps.length) {
    return { code: "first", title: "SIN DATOS", detail: "Registra las repeticiones de la última sesión." };
  }
  const w = last.sets.find((s) => Number(s.weight) > 0);
  const lastWeight = w ? Number(w.weight) : 0;
  const allTop = reps.every((r) => r >= max) && reps.length >= (last.sets.length || 1);
  const allInRange = reps.every((r) => r >= min);

  if (allTop) {
    const next = lastWeight ? +(lastWeight + stepFor(lastWeight)).toFixed(1) : null;
    return {
      code: "up",
      title: "SUBE EL PESO",
      detail: next
        ? `Todas las series llegaron a ${max}. Prueba con ${next} kg y vuelve a la parte baja del rango.`
        : `Todas las series llegaron a ${max}. Sube al siguiente escalón de peso.`,
      lastWeight,
      suggested: next,
    };
  }
  if (allInRange) {
    return {
      code: "hold",
      title: "MANTÉN EL PESO",
      detail: `Estás dentro del rango (${min}-${max}) pero no en el tope en todas las series. Repite el peso y suma repeticiones.`,
      lastWeight,
    };
  }
  return {
    code: "improve",
    title: "MANTÉN EL PESO E INTENTA MEJORAR LAS REPETICIONES",
    detail: `Alguna serie cayó por debajo de ${min}. Consolida este peso hasta completar todas las series dentro del rango.`,
    lastWeight,
  };
}

/* ============================================================================
   5b. LÓGICA DE NUTRICIÓN
   ========================================================================== */
const ACTIVITY_FACTORS = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9 };
const ACTIVITY_LABELS = {
  sedentary: "Sedentario",
  light: "Ligero",
  moderate: "Moderado",
  active: "Activo",
  very_active: "Muy activo",
};
const ACTIVITY_DESCRIPTIONS = {
  sedentary: "Poco o ningún ejercicio",
  light: "Ejercicio ligero 1-3 días/semana",
  moderate: "Ejercicio moderado 3-5 días/semana",
  active: "Ejercicio intenso 6-7 días/semana",
  very_active: "Ejercicio muy intenso o trabajo físico",
};
const GOAL_KCAL_PCT = { bulk: 0.125, recomp: 0, cut: -0.175 }; // ajuste sobre TDEE
const GOAL_WEEKLY_RATE = { bulk: 0.00375, recomp: 0, cut: -0.0075 }; // % peso corporal / semana esperado
const GOAL_LABELS = { bulk: "Volumen", recomp: "Recomposición", cut: "Definición" };
const PROTEIN_PER_KG = { bulk: 2.0, recomp: 2.0, cut: 2.3 };
const FAT_PER_KG_MIN = 0.8;
const TRAINING_DAY_MULT = 1.05;
const REST_DAY_MULT = 0.875; // 5×1.05 + 2×0.875 = 7 exacto: misma media semanal

function mifflinBMR(sex, weightKg, heightCm, age) {
  const base = 10 * weightKg + 6.25 * heightCm - 5 * age;
  return sex === "m" ? base + 5 : base - 161;
}

/* Nunca por debajo del metabolismo basal ni más de un 25% de déficit sobre
   el gasto total. Se aplica por separado a la media, al día de entreno y al
   de descanso: si solo se aplicara a la media, el día de descanso (que
   recibe menos que la media) podría caer por debajo del BMR sin que se
   notase en el número que más se enseña. La seguridad manda sobre la
   precisión de la media semanal. */
function applySafetyFloor(kcal, bmr, tdee) {
  const floor = Math.max(bmr, tdee * 0.75);
  return kcal < floor ? { value: floor, limited: true } : { value: kcal, limited: false };
}

function macrosForCalories(calories, weightKg, proteinPerKg) {
  const protein = Math.round(proteinPerKg * weightKg);
  const fat = Math.round(FAT_PER_KG_MIN * weightKg);
  const carbCals = calories - protein * 4 - fat * 9;
  const carbsClamped = carbCals < 0;
  const carbs = Math.round(Math.max(0, carbCals) / 4);
  return { protein, fat, carbs, carbsClamped };
}

/* Sin efectos secundarios, como getProgression: recibe perfil + ajuste ya
   guardados y devuelve todo lo necesario para pintar las tarjetas. */
function computeNutritionTargets(profile, adjustment) {
  const { sex, weightKg, heightCm, age, activity, goal } = profile;
  const bmr = mifflinBMR(sex, weightKg, heightCm, age);
  const tdee = bmr * (ACTIVITY_FACTORS[activity] || ACTIVITY_FACTORS.moderate);
  const base = tdee * (1 + (GOAL_KCAL_PCT[goal] || 0)) + (adjustment?.amount || 0);

  const avgFloor = applySafetyFloor(base, bmr, tdee);
  const trainingFloor = applySafetyFloor(avgFloor.value * TRAINING_DAY_MULT, bmr, tdee);
  const restFloor = applySafetyFloor(avgFloor.value * REST_DAY_MULT, bmr, tdee);

  const proteinPerKg = PROTEIN_PER_KG[goal] || PROTEIN_PER_KG.recomp;
  return {
    bmr: Math.round(bmr),
    tdee: Math.round(tdee),
    avg: { calories: Math.round(avgFloor.value), limited: avgFloor.limited },
    training: {
      calories: Math.round(trainingFloor.value),
      limited: trainingFloor.limited,
      ...macrosForCalories(trainingFloor.value, weightKg, proteinPerKg),
    },
    rest: {
      calories: Math.round(restFloor.value),
      limited: restFloor.limited,
      ...macrosForCalories(restFloor.value, weightKg, proteinPerKg),
    },
    anyLimited: avgFloor.limited || trainingFloor.limited || restFloor.limited,
  };
}

/* Sobrescribe si ya hay una entrada para esa fecha (mismo patrón que
   saveSet con el historial de series), ordena desc. */
function upsertWeightEntry(weights, date, weight) {
  const list = [...weights];
  const i = list.findIndex((w) => w.date === date);
  if (i >= 0) list[i] = { date, weight };
  else list.unshift({ date, weight });
  list.sort((a, b) => (a.date < b.date ? 1 : -1));
  return list;
}

/* Un punto por entrada real (no por día natural): Chart posiciona los
   puntos por índice del array, así que un hueco sin dato distorsionaría el
   eje X igual que le pasaría a HistoryBody con las sesiones. Cada punto es
   la media de los últimos <=7 días naturales terminando en esa fecha. */
function movingAverage7(weights) {
  const sorted = [...weights].sort((a, b) => (a.date < b.date ? -1 : 1));
  return sorted.map((entry, i) => {
    const cutoff = addDays(entry.date, -6);
    const window = sorted.slice(0, i + 1).filter((e) => e.date >= cutoff);
    const avg = window.reduce((a, e) => a + e.weight, 0) / window.length;
    return { date: entry.date, weight: Math.round(avg * 10) / 10 };
  });
}

/* Solo cuenta lo registrado después del último ajuste aplicado, para que una
   sugerencia nueva no mezcle la tendencia de antes y después de aplicar la
   anterior. */
function trendWindow(weights, adjustment) {
  if (!adjustment?.appliedAt) return weights;
  return weights.filter((w) => w.date > adjustment.appliedAt);
}

function getCalorieAdjustmentSuggestion(profile, weights, adjustment) {
  const window = trendWindow(weights, adjustment);
  if (window.length < 2) return { code: "insufficient_data" };
  const sorted = [...window].sort((a, b) => (a.date < b.date ? -1 : 1));
  const first = sorted[0],
    last = sorted[sorted.length - 1];
  const daysSpan = (fromISO(last.date) - fromISO(first.date)) / 86400000;
  if (daysSpan < 21) return { code: "insufficient_data" };

  const inWindow = (from, to) => sorted.filter((e) => e.date >= from && e.date <= to).length;
  if (inWindow(first.date, addDays(first.date, 6)) < 2 || inWindow(addDays(last.date, -6), last.date) < 2) {
    return { code: "low_density" };
  }

  const avg = movingAverage7(sorted);
  const weeks = daysSpan / 7;
  const actualWeeklyKg = (avg[avg.length - 1].weight - avg[0].weight) / weeks;
  const expectedWeeklyKg = (GOAL_WEEKLY_RATE[profile.goal] || 0) * avg[avg.length - 1].weight;
  const diffKg = expectedWeeklyKg - actualWeeklyKg;
  if (Math.abs(diffKg) < 0.1) return { code: "on_track", actualWeeklyKg, expectedWeeklyKg };

  const deltaKcal = Math.round((diffKg * 7700) / 7 / 25) * 25;
  if (deltaKcal === 0) return { code: "on_track", actualWeeklyKg, expectedWeeklyKg };
  return {
    code: deltaKcal > 0 ? "increase" : "decrease",
    actualWeeklyKg: Math.round(actualWeeklyKg * 100) / 100,
    expectedWeeklyKg: Math.round(expectedWeeklyKg * 100) / 100,
    weeks: Math.round(weeks * 10) / 10,
    deltaKcal,
  };
}

/* Reparte gramos enteros entre n comidas sin perder nada por el redondeo:
   el resto (0..n-1 g) se distribuye de uno en uno entre las primeras
   comidas, así que sumar todas las partes siempre da el total exacto. */
function splitGrams(totalG, n) {
  const base = Math.floor(totalG / n);
  const remainder = totalG - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < remainder ? 1 : 0));
}

/* Reparto de un día (entreno o descanso, tal como los devuelve
   computeNutritionTargets) en n comidas. Las calorías de cada comida se
   calculan a partir de sus propios macros (no dividiendo las kcal del día
   aparte), para que macros y calorías mostradas en cada comida cuadren
   entre sí. */
function splitIntoMeals(day, mealCount) {
  const proteinParts = splitGrams(day.protein, mealCount);
  const fatParts = splitGrams(day.fat, mealCount);
  const carbParts = splitGrams(day.carbs, mealCount);
  return proteinParts.map((protein, i) => {
    const fat = fatParts[i];
    const carbs = carbParts[i];
    return { protein, fat, carbs, calories: Math.round(protein * 4 + fat * 9 + carbs * 4) };
  });
}

/* ============================================================================
   5c. ALIMENTOS (OPEN FOOD FACTS)
   ----------------------------------------------------------------------------
   Sin backend propio: se llama directamente a la API pública de Open Food
   Facts desde el cliente (es abierta, sin clave y sin límites estrictos para
   uso personal). Dos endpoints:
     - Búsqueda de texto: search-a-licious (search.openfoodfacts.org/search).
     - Producto por código de barras: world.openfoodfacts.org/api/v2/product.
   Muchos productos tienen datos incompletos: normalizeOffProduct() descarta
   (devuelve null) cualquiera sin kcal/proteína/hidratos/grasa numéricos.
   ========================================================================== */
const MEALS = ["Desayuno", "Comida", "Merienda", "Cena"];

/* Las comidas que de verdad tiene el plan vigente, en su orden. Un plan
   importado puede traer otras —el de Tania añade "Almuerzo" a media mañana—
   y con la lista fija esas comidas no se pintaban: la persona veía un día
   incompleto y los totales no cuadraban con lo que tenía delante. */
/* Los días del plan en el orden de la semana, sin repetir. Va por `week`
   porque es el único sitio que sabe el orden real: las claves del objeto de
   plantillas no lo garantizan, y en el plan de dos plantillas (entreno /
   descanso) `week` las repite varias veces. */
/* Horas de referencia por comida. El plan puede traer la suya en el bloque
   (`hora`), el usuario puede cambiarla, y si no hay ninguna se usa esta tabla:
   un plan de papel casi nunca trae horas, pero verlas ayuda a situarse. */
const HORAS_POR_DEFECTO = {
  "Desayuno": "08:00",
  "Almuerzo": "11:30",
  "Media mañana": "11:30",
  "Comida": "14:30",
  "Merienda": "17:30",
  "Cena": "21:00",
  "Recena": "23:00",
};

function horaDeComida(meal, templateId, horasUsuario) {
  if (horasUsuario && horasUsuario[meal]) return horasUsuario[meal];
  const tpl = dietTemplates()[templateId];
  const bloque = tpl && tpl.meals && tpl.meals.find((m) => m.meal === meal);
  if (bloque && bloque.hora) return bloque.hora;
  return HORAS_POR_DEFECTO[meal] || null;
}

function diasDelPlan() {
  const tpls = dietTemplates();
  const vistos = [];
  for (const id of routinePlanWeek()) if (id && tpls[id] && !vistos.includes(id)) vistos.push(id);
  for (const id of Object.keys(tpls)) if (!vistos.includes(id)) vistos.push(id);
  return vistos.map((id, i) => ({ id, label: tpls[id].label || `Día ${i + 1}`, corto: diaCorto(tpls[id], i) }));
}

/* Etiqueta corta para la píldora. "Lunes · entrenamiento" es demasiado largo
   para un botón, y "Día de entrenamiento" tampoco cabe. */
function diaCorto(tpl, i) {
  if (tpl.corto) return tpl.corto;
  const base = String(tpl.label || "").split("·")[0].trim();
  if (base && base.length <= 12) return base;
  if (/entrena/i.test(tpl.label || "")) return "Entreno";
  if (/descanso/i.test(tpl.label || "")) return "Descanso";
  return base.slice(0, 12) || `Día ${i + 1}`;
}

/* El `week` del plan si lo trae; si no, la convención entreno/descanso no
   aplica aquí y basta con el orden de las claves. */
function routinePlanWeek() {
  const w = DIETA_PROPIA && Array.isArray(DIETA_PROPIA.week) ? DIETA_PROPIA.week : null;
  return w || [];
}

function mealsDelPlan(templateId) {
  const tpl = dietTemplates()[templateId];
  if (!tpl || !Array.isArray(tpl.meals)) return MEALS;
  const propias = tpl.meals.map((m) => m.meal);
  // Las del plan primero, y detrás las estándar que no estuvieran, para que
  // lo que se registre fuera del plan siga teniendo dónde caer.
  return [...propias, ...MEALS.filter((m) => !propias.includes(m))];
}

/* ============================================================================
   PLAN DE ALIMENTACIÓN SEMANAL
   ----------------------------------------------------------------------------
   El plan del usuario, escrito por su entrenador. No es un generador: son
   cantidades concretas que se marcan conforme se comen, sin buscar nada. El
   buscador de Open Food Facts sigue siendo para lo que se sale del plan.

   **Las cantidades NO son las del PDF.** El PDF fija 2.000 kcal en días de
   entreno y 1.800 en descanso, pero sus cantidades suman 2.391 y 2.221; el
   propio documento se declara "versión práctica" pendiente de ajustar con las
   etiquetas reales. Con el visto bueno del usuario se recortaron ~390 kcal de
   hidratos y grasas, dejando la proteína intacta, hasta cuadrar el objetivo:
   2.003 y 1.807 kcal con las opciones por defecto. NO las reajustes sin que
   lo pida.

   PLAN_FOODS: valores por 100 g, salvo unit "ud" (por unidad). `source`:
   "etiqueta" = verificado con el envase; "estandar" = tabla genérica;
   "estimado" = aproximación. Editables desde la app, que guarda las
   correcciones en K_PLAN_FOODS sin tocar este objeto.

   OJO: arroz, pasta y boniato en CRUDO.
   ========================================================================== */
const PLAN_FOODS = {
  pan:         { name: "Pan",                        emoji: "🍞", unit: "g",  kcal: 265, p: 9,   c: 49,  g: 3.2, source: "estandar", role: "hidrato" },
  arroz:       { name: "Arroz (crudo)",              emoji: "🍚", unit: "g",  kcal: 350, p: 7,   c: 78,  g: 0.6, source: "estandar", role: "hidrato" },
  pasta:       { name: "Pasta (cruda)",              emoji: "🍝", unit: "g",  kcal: 350, p: 12,  c: 71,  g: 1.5, source: "estandar", role: "hidrato" },
  boniato:     { name: "Boniato",                    emoji: "🍠", unit: "g",  kcal: 86,  p: 1.6, c: 20,  g: 0.1, source: "estandar", role: "hidrato" },
  pollo:       { name: "Pollo (pechuga)",            emoji: "🍗", unit: "g",  kcal: 110, p: 23,  c: 0,   g: 1.9, source: "estandar", role: "proteina" },
  pavo:        { name: "Pavo (pechuga)",             emoji: "🦃", unit: "g",  kcal: 104, p: 22,  c: 0,   g: 1.6, source: "estandar", role: "proteina" },
  ternera:     { name: "Ternera magra",              emoji: "🥩", unit: "g",  kcal: 131, p: 21,  c: 0,   g: 5,   source: "estandar", role: "proteina" },
  hamburguesa: { name: "Hamburguesa de ternera",     emoji: "🍔", unit: "g",  kcal: 180, p: 19,  c: 1,   g: 11,  source: "estandar", role: "proteina" },
  lomo:        { name: "Lomo embuchado",             emoji: "🥓", unit: "g",  kcal: 230, p: 38,  c: 1,   g: 8,   source: "estandar", role: "proteina" },
  fiambrePavo: { name: "Pavo (fiambre)",             emoji: "🍖", unit: "g",  kcal: 105, p: 18,  c: 1.5, g: 2.5, source: "estandar", role: "proteina" },
  huevo:       { name: "Huevo",                      emoji: "🥚", unit: "ud", kcal: 78,  p: 6.3, c: 0.6, g: 5.3, source: "estandar", role: "proteina" },
  yogurProte:  { name: "Yogur +Proteínas Hacendado", emoji: "🥛", unit: "ud", kcal: 68,  p: 10,  c: 5.4, g: 0.8, source: "estandar", role: "proteina" },
  quesoBatido: { name: "Queso fresco batido 0%",     emoji: "🥣", unit: "g",  kcal: 47,  p: 8,   c: 4,   g: 0.2, source: "estandar", role: "proteina" },
  aguacate:    { name: "Aguacate",                   emoji: "🥑", unit: "g",  kcal: 160, p: 2,   c: 2,   g: 15,  source: "estandar", role: "grasa" },
  aceite:      { name: "Aceite de oliva",            emoji: "🫒", unit: "g",  kcal: 884, p: 0,   c: 0,   g: 100, source: "estandar", role: "grasa" },
  cacahuete:   { name: "Crema de cacahuete",         emoji: "🥜", unit: "g",  kcal: 588, p: 25,  c: 20,  g: 50,  source: "estandar", role: "grasa" },
  fruta:       { name: "Fruta",                      emoji: "🍎", unit: "ud", kcal: 80,  p: 1,   c: 20,  g: 0.3, source: "estimado", role: "fruta" },
  verduras:    { name: "Verduras",                   emoji: "🥦", unit: "g",  kcal: 30,  p: 2,   c: 5,   g: 0.3, source: "estimado", role: "verdura" },
};

/* ----------------------------------------------------------------------------
   ALTERNATIVAS EQUIVALENTES

   Para cambiar un alimento del plan por otro **ajustando la cantidad** para que
   cuadre el macro que ese alimento aporta: si el plan pide 150 g de pollo, la
   ternera sale con los gramos que dan la misma proteína, no con 150 g.

   Qué macro se iguala lo decide el `role`, no el alimento: proteína iguala
   proteína, hidrato iguala hidratos, grasa iguala grasa, y fruta y verdura
   igualan calorías (ahí lo que importa es el hueco calórico, no un macro).

   Los valores son de tabla genérica (`source: "estandar"`), NO de etiqueta.
   Entre marcas hay diferencias reales, sobre todo en lácteos y fiambres, así
   que están marcados como tales y `PlanFoodEditor` permite corregirlos.
   -------------------------------------------------------------------------- */
/* Alimentos genéricos, los de toda la vida: el brócoli, la clara de huevo,
   los garbanzos cocidos. **No están en Open Food Facts de forma usable**,
   porque allí lo que hay son productos de marca con su código de barras, y
   buscar "brócoli" no devuelve nada aprovechable. Sin esta tabla no se
   podía ni registrarlos ni usarlos como equivalencia.

   Valores por 100 g de porción comestible y en CRUDO salvo que el nombre
   diga lo contrario; por eso todos llevan source: "estandar" y ninguno
   "etiqueta": son de tabla, no verificados contra un envase. Lo de crudo
   vs cocido va en el NOMBRE a propósito (arroz crudo son 350 kcal y cocido
   130): sin decirlo, confundirlos desvía un día entero cientos de kcal. */
const ALIMENTOS_BASE = {
  polloMuslo: { name: "Muslo de pollo sin piel", emoji: "🍗", unit: "g", kcal: 130, p: 19, c: 0, g: 6, source: "estandar", role: "proteina" },
  pavoPechuga: { name: "Pechuga de pavo", emoji: "🦃", unit: "g", kcal: 110, p: 24, c: 0, g: 1.5, source: "estandar", role: "proteina" },
  cerdoSolomillo: { name: "Solomillo de cerdo", emoji: "🥩", unit: "g", kcal: 120, p: 22, c: 0, g: 3.5, source: "estandar", role: "proteina" },
  secretoIberico: { name: "Secreto ibérico", emoji: "🥩", unit: "g", kcal: 290, p: 18, c: 0, g: 24, source: "estandar", role: "proteina" },
  ternSolomillo: { name: "Solomillo de ternera", emoji: "🥩", unit: "g", kcal: 150, p: 21, c: 0, g: 7, source: "estandar", role: "proteina" },
  carnePicada5: { name: "Carne picada de ternera 5%", emoji: "🥩", unit: "g", kcal: 137, p: 21, c: 0, g: 5, source: "estandar", role: "proteina" },
  cordero: { name: "Cordero, pierna", emoji: "🍖", unit: "g", kcal: 200, p: 18, c: 0, g: 14, source: "estandar", role: "proteina" },
  higadoTernera: { name: "Hígado de ternera", emoji: "🥩", unit: "g", kcal: 135, p: 20, c: 3.9, g: 3.6, source: "estandar", role: "proteina" },
  chuletaCerdo: { name: "Chuleta de cerdo", emoji: "🍖", unit: "g", kcal: 190, p: 20, c: 0, g: 12, source: "estandar", role: "proteina" },
  pavoLonchas: { name: "Pavo en lonchas", emoji: "🍖", unit: "g", kcal: 95, p: 17, c: 1.5, g: 2.5, source: "estandar", role: "proteina" },
  chorizo: { name: "Chorizo", emoji: "🌭", unit: "g", kcal: 455, p: 24, c: 2, g: 38, source: "estandar", role: "grasa" },
  salchichon: { name: "Salchichón", emoji: "🌭", unit: "g", kcal: 420, p: 23, c: 1.5, g: 36, source: "estandar", role: "grasa" },
  bacon: { name: "Bacon", emoji: "🥓", unit: "g", kcal: 540, p: 13, c: 0, g: 53, source: "estandar", role: "grasa" },
  mortadela: { name: "Mortadela", emoji: "🍖", unit: "g", kcal: 310, p: 12, c: 3, g: 27, source: "estandar", role: "grasa" },
  sobrasada: { name: "Sobrasada", emoji: "🌭", unit: "g", kcal: 480, p: 12, c: 1, g: 47, source: "estandar", role: "grasa" },
  bacalaoDesalado: { name: "Bacalao desalado", emoji: "🐟", unit: "g", kcal: 108, p: 24, c: 0, g: 1, source: "estandar", role: "proteina" },
  lenguado: { name: "Lenguado", emoji: "🐟", unit: "g", kcal: 82, p: 17, c: 0, g: 1.5, source: "estandar", role: "proteina" },
  dorada: { name: "Dorada", emoji: "🐟", unit: "g", kcal: 95, p: 20, c: 0, g: 1.8, source: "estandar", role: "proteina" },
  lubina: { name: "Lubina", emoji: "🐟", unit: "g", kcal: 97, p: 19, c: 0, g: 2.5, source: "estandar", role: "proteina" },
  atunFresco: { name: "Atún fresco", emoji: "🐟", unit: "g", kcal: 144, p: 23, c: 0, g: 5, source: "estandar", role: "proteina" },
  atunLata: { name: "Atún en lata al natural", emoji: "🐟", unit: "g", kcal: 110, p: 25, c: 0, g: 1, source: "estandar", role: "proteina" },
  atunAceite: { name: "Atún en lata en aceite, escurrido", emoji: "🐟", unit: "g", kcal: 190, p: 25, c: 0, g: 10, source: "estandar", role: "proteina" },
  sardinas: { name: "Sardinas", emoji: "🐟", unit: "g", kcal: 208, p: 25, c: 0, g: 11.5, source: "estandar", role: "proteina" },
  caballa: { name: "Caballa", emoji: "🐟", unit: "g", kcal: 205, p: 19, c: 0, g: 14, source: "estandar", role: "proteina" },
  boquerones: { name: "Boquerones", emoji: "🐟", unit: "g", kcal: 131, p: 20, c: 0, g: 5, source: "estandar", role: "proteina" },
  rape: { name: "Rape", emoji: "🐟", unit: "g", kcal: 76, p: 15, c: 0, g: 1.5, source: "estandar", role: "proteina" },
  trucha: { name: "Trucha", emoji: "🐟", unit: "g", kcal: 148, p: 20, c: 0, g: 7, source: "estandar", role: "proteina" },
  panga: { name: "Panga", emoji: "🐟", unit: "g", kcal: 90, p: 15, c: 0, g: 3, source: "estandar", role: "proteina" },
  gallo: { name: "Gallo", emoji: "🐟", unit: "g", kcal: 73, p: 16, c: 0, g: 1, source: "estandar", role: "proteina" },
  pezEspada: { name: "Pez espada", emoji: "🐟", unit: "g", kcal: 110, p: 20, c: 0, g: 3.5, source: "estandar", role: "proteina" },
  gambas: { name: "Gambas", emoji: "🦐", unit: "g", kcal: 85, p: 18, c: 0, g: 1, source: "estandar", role: "proteina" },
  langostinos: { name: "Langostinos", emoji: "🦐", unit: "g", kcal: 90, p: 19, c: 0, g: 1, source: "estandar", role: "proteina" },
  mejillones: { name: "Mejillones", emoji: "🦪", unit: "g", kcal: 86, p: 12, c: 3.7, g: 2.2, source: "estandar", role: "proteina" },
  almejas: { name: "Almejas", emoji: "🦪", unit: "g", kcal: 73, p: 12, c: 2.5, g: 1, source: "estandar", role: "proteina" },
  berberechos: { name: "Berberechos", emoji: "🦪", unit: "g", kcal: 75, p: 12, c: 3, g: 1, source: "estandar", role: "proteina" },
  calamar: { name: "Calamar", emoji: "🦑", unit: "g", kcal: 82, p: 16, c: 1, g: 1.4, source: "estandar", role: "proteina" },
  pulpo: { name: "Pulpo", emoji: "🐙", unit: "g", kcal: 82, p: 15, c: 2, g: 1, source: "estandar", role: "proteina" },
  sepia: { name: "Sepia", emoji: "🦑", unit: "g", kcal: 79, p: 16, c: 0.7, g: 1, source: "estandar", role: "proteina" },
  claraHuevo: { name: "Clara de huevo", emoji: "🥚", unit: "g", kcal: 48, p: 11, c: 0.7, g: 0.2, source: "estandar", role: "proteina" },
  yemaHuevo: { name: "Yema de huevo", emoji: "🥚", unit: "g", kcal: 322, p: 16, c: 3.6, g: 27, source: "estandar", role: "grasa" },
  lecheEntera: { name: "Leche entera", emoji: "🥛", unit: "g", kcal: 61, p: 3.2, c: 4.7, g: 3.3, source: "estandar", role: "proteina" },
  lecheSemi: { name: "Leche semidesnatada", emoji: "🥛", unit: "g", kcal: 46, p: 3.2, c: 4.7, g: 1.6, source: "estandar", role: "proteina" },
  lecheDesnatada: { name: "Leche desnatada", emoji: "🥛", unit: "g", kcal: 34, p: 3.4, c: 4.8, g: 0.2, source: "estandar", role: "proteina" },
  yogurNatural: { name: "Yogur natural", emoji: "🥣", unit: "g", kcal: 60, p: 3.5, c: 4.7, g: 3, source: "estandar", role: "proteina" },
  yogurDesnatado: { name: "Yogur natural desnatado", emoji: "🥣", unit: "g", kcal: 45, p: 4.5, c: 6, g: 0.2, source: "estandar", role: "proteina" },
  yogurGriego: { name: "Yogur griego", emoji: "🥣", unit: "g", kcal: 115, p: 5, c: 4, g: 9, source: "estandar", role: "proteina" },
  skyr: { name: "Skyr", emoji: "🥣", unit: "g", kcal: 60, p: 11, c: 4, g: 0.2, source: "estandar", role: "proteina" },
  kefir: { name: "Kéfir", emoji: "🥛", unit: "g", kcal: 55, p: 3.3, c: 4.5, g: 3, source: "estandar", role: "proteina" },
  quesoFresco: { name: "Queso fresco tipo Burgos", emoji: "🧀", unit: "g", kcal: 175, p: 13, c: 3, g: 12, source: "estandar", role: "proteina" },
  mozzarella: { name: "Mozzarella fresca", emoji: "🧀", unit: "g", kcal: 250, p: 18, c: 1, g: 19, source: "estandar", role: "proteina" },
  mozzarellaRallada: { name: "Mozzarella rallada", emoji: "🧀", unit: "g", kcal: 300, p: 24, c: 2, g: 22, source: "estandar", role: "proteina" },
  quesoCurado: { name: "Queso curado", emoji: "🧀", unit: "g", kcal: 400, p: 28, c: 1.5, g: 32, source: "estandar", role: "grasa" },
  quesoSemicurado: { name: "Queso semicurado", emoji: "🧀", unit: "g", kcal: 370, p: 25, c: 2, g: 29, source: "estandar", role: "grasa" },
  parmesano: { name: "Parmesano", emoji: "🧀", unit: "g", kcal: 400, p: 36, c: 0, g: 28, source: "estandar", role: "proteina" },
  quesoAzul: { name: "Queso azul", emoji: "🧀", unit: "g", kcal: 350, p: 21, c: 2, g: 29, source: "estandar", role: "grasa" },
  quesoUntarLigero: { name: "Queso de untar ligero", emoji: "🧀", unit: "g", kcal: 130, p: 6, c: 5, g: 10, source: "estandar", role: "grasa" },
  quesoUntar: { name: "Queso de untar", emoji: "🧀", unit: "g", kcal: 250, p: 6, c: 4, g: 24, source: "estandar", role: "grasa" },
  nata35: { name: "Nata líquida 35%", emoji: "🥛", unit: "g", kcal: 340, p: 2, c: 3, g: 35, source: "estandar", role: "grasa" },
  arrozIntegralCrudo: { name: "Arroz integral crudo", emoji: "🍚", unit: "g", kcal: 350, p: 8, c: 73, g: 2.5, source: "estandar", role: "hidrato" },
  arrozCocido: { name: "Arroz blanco cocido", emoji: "🍚", unit: "g", kcal: 130, p: 2.4, c: 28, g: 0.3, source: "estandar", role: "hidrato" },
  pastaCocida: { name: "Pasta cocida", emoji: "🍝", unit: "g", kcal: 130, p: 4.5, c: 25, g: 0.6, source: "estandar", role: "hidrato" },
  panBlanco: { name: "Pan blanco", emoji: "🍞", unit: "g", kcal: 265, p: 9, c: 49, g: 3, source: "estandar", role: "hidrato" },
  panMolde: { name: "Pan de molde", emoji: "🍞", unit: "g", kcal: 265, p: 8, c: 48, g: 4, source: "estandar", role: "hidrato" },
  panCenteno: { name: "Pan de centeno", emoji: "🍞", unit: "g", kcal: 250, p: 8, c: 48, g: 1.5, source: "estandar", role: "hidrato" },
  panPita: { name: "Pan de pita", emoji: "🫓", unit: "g", kcal: 275, p: 9, c: 55, g: 1.2, source: "estandar", role: "hidrato" },
  wrapTrigo: { name: "Tortilla de trigo", emoji: "🫓", unit: "g", kcal: 300, p: 8, c: 50, g: 7, source: "estandar", role: "hidrato" },
  patataCruda: { name: "Patata cruda", emoji: "🥔", unit: "g", kcal: 77, p: 2, c: 17, g: 0.1, source: "estandar", role: "hidrato" },
  patataCocida: { name: "Patata cocida", emoji: "🥔", unit: "g", kcal: 85, p: 2, c: 19, g: 0.1, source: "estandar", role: "hidrato" },
  quinoaCruda: { name: "Quinoa cruda", emoji: "🌾", unit: "g", kcal: 368, p: 14, c: 64, g: 6, source: "estandar", role: "hidrato" },
  cuscusCrudo: { name: "Cuscús crudo", emoji: "🌾", unit: "g", kcal: 376, p: 13, c: 72, g: 0.6, source: "estandar", role: "hidrato" },
  harinaTrigo: { name: "Harina de trigo", emoji: "🌾", unit: "g", kcal: 364, p: 10, c: 76, g: 1, source: "estandar", role: "hidrato" },
  harinaAvena: { name: "Harina de avena", emoji: "🌾", unit: "g", kcal: 380, p: 13, c: 60, g: 7, source: "estandar", role: "hidrato" },
  cornflakes: { name: "Cereales de maíz", emoji: "🥣", unit: "g", kcal: 380, p: 7, c: 84, g: 1, source: "estandar", role: "hidrato" },
  maizDulce: { name: "Maíz dulce de lata", emoji: "🌽", unit: "g", kcal: 86, p: 3, c: 19, g: 1, source: "estandar", role: "hidrato" },
  lentejasCrudas: { name: "Lentejas crudas", emoji: "🫘", unit: "g", kcal: 336, p: 24, c: 52, g: 1.5, source: "estandar", role: "hidrato" },
  garbanzosCrudos: { name: "Garbanzos crudos", emoji: "🫘", unit: "g", kcal: 364, p: 19, c: 61, g: 6, source: "estandar", role: "hidrato" },
  alubiasCocidas: { name: "Alubias cocidas", emoji: "🫘", unit: "g", kcal: 110, p: 7, c: 19, g: 0.5, source: "estandar", role: "hidrato" },
  guisantes: { name: "Guisantes", emoji: "🟢", unit: "g", kcal: 81, p: 5, c: 14, g: 0.4, source: "estandar", role: "verdura" },
  sojaTexturizada: { name: "Soja texturizada", emoji: "🫘", unit: "g", kcal: 345, p: 50, c: 30, g: 1.5, source: "estandar", role: "proteina" },
  tofu: { name: "Tofu", emoji: "🧊", unit: "g", kcal: 76, p: 8, c: 1.9, g: 4.8, source: "estandar", role: "proteina" },
  tempeh: { name: "Tempeh", emoji: "🧊", unit: "g", kcal: 193, p: 19, c: 9, g: 11, source: "estandar", role: "proteina" },
  hummus: { name: "Hummus", emoji: "🥣", unit: "g", kcal: 170, p: 8, c: 14, g: 10, source: "estandar", role: "grasa" },
  aceiteGirasol: { name: "Aceite de girasol", emoji: "🌻", unit: "g", kcal: 900, p: 0, c: 0, g: 100, source: "estandar", role: "grasa" },
  mantequilla: { name: "Mantequilla", emoji: "🧈", unit: "g", kcal: 740, p: 0.8, c: 0.6, g: 82, source: "estandar", role: "grasa" },
  margarina: { name: "Margarina", emoji: "🧈", unit: "g", kcal: 600, p: 0, c: 0.5, g: 67, source: "estandar", role: "grasa" },
  avellanas: { name: "Avellanas", emoji: "🌰", unit: "g", kcal: 630, p: 15, c: 7, g: 61, source: "estandar", role: "grasa" },
  anacardos: { name: "Anacardos", emoji: "🌰", unit: "g", kcal: 575, p: 18, c: 27, g: 44, source: "estandar", role: "grasa" },
  pistachos: { name: "Pistachos", emoji: "🌰", unit: "g", kcal: 560, p: 20, c: 18, g: 45, source: "estandar", role: "grasa" },
  cacahuetes: { name: "Cacahuetes", emoji: "🥜", unit: "g", kcal: 570, p: 26, c: 9, g: 48, source: "estandar", role: "grasa" },
  chia: { name: "Semillas de chía", emoji: "🌱", unit: "g", kcal: 490, p: 17, c: 8, g: 31, source: "estandar", role: "grasa" },
  lino: { name: "Semillas de lino", emoji: "🌱", unit: "g", kcal: 530, p: 18, c: 2, g: 42, source: "estandar", role: "grasa" },
  chocolate85: { name: "Chocolate negro 85%", emoji: "🍫", unit: "g", kcal: 600, p: 10, c: 20, g: 50, source: "estandar", role: "grasa" },
  cocoRallado: { name: "Coco rallado", emoji: "🥥", unit: "g", kcal: 660, p: 7, c: 7, g: 65, source: "estandar", role: "grasa" },
  manzana: { name: "Manzana", emoji: "🍎", unit: "g", kcal: 52, p: 0.3, c: 12, g: 0.2, source: "estandar", role: "fruta" },
  pera: { name: "Pera", emoji: "🍐", unit: "g", kcal: 57, p: 0.4, c: 13, g: 0.1, source: "estandar", role: "fruta" },
  naranja: { name: "Naranja", emoji: "🍊", unit: "g", kcal: 47, p: 0.9, c: 9, g: 0.1, source: "estandar", role: "fruta" },
  mandarina: { name: "Mandarina", emoji: "🍊", unit: "g", kcal: 53, p: 0.8, c: 12, g: 0.3, source: "estandar", role: "fruta" },
  fresas: { name: "Fresas", emoji: "🍓", unit: "g", kcal: 32, p: 0.7, c: 6, g: 0.3, source: "estandar", role: "fruta" },
  sandia: { name: "Sandía", emoji: "🍉", unit: "g", kcal: 30, p: 0.6, c: 7, g: 0.2, source: "estandar", role: "fruta" },
  melon: { name: "Melón", emoji: "🍈", unit: "g", kcal: 34, p: 0.8, c: 8, g: 0.2, source: "estandar", role: "fruta" },
  uvas: { name: "Uvas", emoji: "🍇", unit: "g", kcal: 69, p: 0.7, c: 16, g: 0.2, source: "estandar", role: "fruta" },
  kiwi: { name: "Kiwi", emoji: "🥝", unit: "g", kcal: 61, p: 1.1, c: 12, g: 0.5, source: "estandar", role: "fruta" },
  pina: { name: "Piña", emoji: "🍍", unit: "g", kcal: 50, p: 0.5, c: 12, g: 0.1, source: "estandar", role: "fruta" },
  melocoton: { name: "Melocotón", emoji: "🍑", unit: "g", kcal: 39, p: 0.9, c: 8, g: 0.3, source: "estandar", role: "fruta" },
  ciruela: { name: "Ciruela", emoji: "🍑", unit: "g", kcal: 46, p: 0.7, c: 10, g: 0.3, source: "estandar", role: "fruta" },
  cerezas: { name: "Cerezas", emoji: "🍒", unit: "g", kcal: 63, p: 1, c: 14, g: 0.2, source: "estandar", role: "fruta" },
  arandanos: { name: "Arándanos", emoji: "🫐", unit: "g", kcal: 57, p: 0.7, c: 12, g: 0.3, source: "estandar", role: "fruta" },
  frambuesas: { name: "Frambuesas", emoji: "🍓", unit: "g", kcal: 52, p: 1.2, c: 8, g: 0.7, source: "estandar", role: "fruta" },
  mango: { name: "Mango", emoji: "🥭", unit: "g", kcal: 60, p: 0.8, c: 14, g: 0.4, source: "estandar", role: "fruta" },
  granada: { name: "Granada", emoji: "🍎", unit: "g", kcal: 83, p: 1.7, c: 17, g: 1.2, source: "estandar", role: "fruta" },
  higos: { name: "Higos", emoji: "🍈", unit: "g", kcal: 74, p: 0.8, c: 16, g: 0.3, source: "estandar", role: "fruta" },
  datiles: { name: "Dátiles", emoji: "🌴", unit: "g", kcal: 280, p: 2, c: 70, g: 0.4, source: "estandar", role: "fruta" },
  pasas: { name: "Pasas", emoji: "🍇", unit: "g", kcal: 300, p: 3, c: 72, g: 0.5, source: "estandar", role: "fruta" },
  orejones: { name: "Orejones", emoji: "🍑", unit: "g", kcal: 240, p: 3.4, c: 53, g: 0.5, source: "estandar", role: "fruta" },
  brocoli: { name: "Brócoli", emoji: "🥦", unit: "g", kcal: 34, p: 2.8, c: 4, g: 0.4, source: "estandar", role: "verdura" },
  calabacin: { name: "Calabacín", emoji: "🥒", unit: "g", kcal: 17, p: 1.2, c: 2, g: 0.3, source: "estandar", role: "verdura" },
  berenjena: { name: "Berenjena", emoji: "🍆", unit: "g", kcal: 25, p: 1, c: 5, g: 0.2, source: "estandar", role: "verdura" },
  pimiento: { name: "Pimiento", emoji: "🫑", unit: "g", kcal: 26, p: 1, c: 5, g: 0.3, source: "estandar", role: "verdura" },
  tomate: { name: "Tomate", emoji: "🍅", unit: "g", kcal: 18, p: 0.9, c: 3.5, g: 0.2, source: "estandar", role: "verdura" },
  lechuga: { name: "Lechuga", emoji: "🥬", unit: "g", kcal: 15, p: 1.4, c: 1.5, g: 0.2, source: "estandar", role: "verdura" },
  espinacas: { name: "Espinacas", emoji: "🥬", unit: "g", kcal: 23, p: 2.9, c: 1.4, g: 0.4, source: "estandar", role: "verdura" },
  rucula: { name: "Rúcula", emoji: "🥬", unit: "g", kcal: 25, p: 2.6, c: 2, g: 0.7, source: "estandar", role: "verdura" },
  canonigos: { name: "Canónigos", emoji: "🥬", unit: "g", kcal: 21, p: 2, c: 2, g: 0.4, source: "estandar", role: "verdura" },
  judiasVerdes: { name: "Judías verdes", emoji: "🫛", unit: "g", kcal: 31, p: 1.8, c: 5, g: 0.1, source: "estandar", role: "verdura" },
  zanahoria: { name: "Zanahoria", emoji: "🥕", unit: "g", kcal: 41, p: 0.9, c: 9, g: 0.2, source: "estandar", role: "verdura" },
  cebolla: { name: "Cebolla", emoji: "🧅", unit: "g", kcal: 40, p: 1.1, c: 8, g: 0.1, source: "estandar", role: "verdura" },
  champinon: { name: "Champiñones", emoji: "🍄", unit: "g", kcal: 22, p: 3.1, c: 1, g: 0.3, source: "estandar", role: "verdura" },
  setas: { name: "Setas", emoji: "🍄", unit: "g", kcal: 22, p: 2.5, c: 2, g: 0.3, source: "estandar", role: "verdura" },
  coliflor: { name: "Coliflor", emoji: "🥦", unit: "g", kcal: 25, p: 1.9, c: 3, g: 0.3, source: "estandar", role: "verdura" },
  esparragos: { name: "Espárragos", emoji: "🫛", unit: "g", kcal: 20, p: 2.2, c: 2, g: 0.1, source: "estandar", role: "verdura" },
  pepino: { name: "Pepino", emoji: "🥒", unit: "g", kcal: 15, p: 0.7, c: 2, g: 0.1, source: "estandar", role: "verdura" },
  alcachofa: { name: "Alcachofa", emoji: "🌿", unit: "g", kcal: 47, p: 3.3, c: 5, g: 0.2, source: "estandar", role: "verdura" },
  puerro: { name: "Puerro", emoji: "🧅", unit: "g", kcal: 61, p: 1.5, c: 12, g: 0.3, source: "estandar", role: "verdura" },
  calabaza: { name: "Calabaza", emoji: "🎃", unit: "g", kcal: 26, p: 1, c: 5, g: 0.1, source: "estandar", role: "verdura" },
  repollo: { name: "Repollo", emoji: "🥬", unit: "g", kcal: 25, p: 1.3, c: 4, g: 0.1, source: "estandar", role: "verdura" },
  menestra: { name: "Menestra congelada", emoji: "🥦", unit: "g", kcal: 35, p: 2, c: 5, g: 0.3, source: "estandar", role: "verdura" },
  gazpacho: { name: "Gazpacho", emoji: "🍅", unit: "g", kcal: 40, p: 0.8, c: 4, g: 2.5, source: "estandar", role: "verdura" },
  proteinaWhey: { name: "Proteína whey en polvo", emoji: "🥤", unit: "g", kcal: 380, p: 78, c: 8, g: 5, source: "estandar", role: "proteina" },
  gelatinaSinAzucar: { name: "Gelatina sin azúcar", emoji: "🍮", unit: "g", kcal: 10, p: 2, c: 0, g: 0, source: "estandar", role: "verdura" },
  konjac: { name: "Fideos de konjac", emoji: "🍜", unit: "g", kcal: 10, p: 0.1, c: 3, g: 0, source: "estandar", role: "verdura" },
  palomitasMaiz: { name: "Maíz para palomitas", emoji: "🍿", unit: "g", kcal: 387, p: 12, c: 78, g: 4, source: "estandar", role: "hidrato" },
  caldoVerduras: { name: "Caldo de verduras", emoji: "🍲", unit: "g", kcal: 10, p: 0.5, c: 1, g: 0.2, source: "estandar", role: "verdura" },
  miel: { name: "Miel", emoji: "🍯", unit: "g", kcal: 304, p: 0.3, c: 82, g: 0, source: "estandar", role: "hidrato" },
  azucar: { name: "Azúcar", emoji: "🍬", unit: "g", kcal: 400, p: 0, c: 100, g: 0, source: "estandar", role: "hidrato" },
  cacaoDesgrasado: { name: "Cacao en polvo desgrasado", emoji: "🍫", unit: "g", kcal: 350, p: 20, c: 15, g: 10, source: "estandar", role: "proteina" },
  tomateFrito: { name: "Tomate frito", emoji: "🥫", unit: "g", kcal: 85, p: 1.5, c: 9, g: 4.5, source: "estandar", role: "verdura" },
  salsaSoja: { name: "Salsa de soja", emoji: "🥢", unit: "g", kcal: 60, p: 8, c: 5, g: 0, source: "estandar", role: "verdura" },
  mostaza: { name: "Mostaza", emoji: "🌭", unit: "g", kcal: 65, p: 4, c: 5, g: 3, source: "estandar", role: "grasa" },
  ketchup: { name: "Kétchup", emoji: "🍅", unit: "g", kcal: 100, p: 1, c: 24, g: 0.2, source: "estandar", role: "hidrato" },
  mayonesa: { name: "Mayonesa", emoji: "🥚", unit: "g", kcal: 680, p: 1, c: 2, g: 75, source: "estandar", role: "grasa" },
  mayonesaLight: { name: "Mayonesa light", emoji: "🥚", unit: "g", kcal: 300, p: 1, c: 8, g: 29, source: "estandar", role: "grasa" },
};

const ALT_FOODS = {
  // --- Proteína ---
  polloMuslo:   { name: "Pollo (muslo sin piel)",     emoji: "🍗", unit: "g",  kcal: 163, p: 20,   c: 0,   g: 9,    source: "estandar", role: "proteina" },
  cerdoLomo:    { name: "Lomo de cerdo",              emoji: "🥩", unit: "g",  kcal: 143, p: 21,   c: 0,   g: 6,    source: "estandar", role: "proteina" },
  conejo:       { name: "Conejo",                     emoji: "🍖", unit: "g",  kcal: 136, p: 21,   c: 0,   g: 5.5,  source: "estandar", role: "proteina" },
  merluza:      { name: "Merluza",                    emoji: "🐟", unit: "g",  kcal: 71,  p: 17,   c: 0,   g: 0.3,  source: "estandar", role: "proteina" },
  bacalao:      { name: "Bacalao fresco",             emoji: "🐟", unit: "g",  kcal: 82,  p: 18,   c: 0,   g: 0.7,  source: "estandar", role: "proteina" },
  salmon:       { name: "Salmón",                     emoji: "🐠", unit: "g",  kcal: 208, p: 20,   c: 0,   g: 13,   source: "estandar", role: "proteina" },
  atunNatural:  { name: "Atún al natural (lata)",     emoji: "🥫", unit: "g",  kcal: 108, p: 24,   c: 0,   g: 1,    source: "estandar", role: "proteina" },
  gambas:       { name: "Gambas / langostinos",       emoji: "🍤", unit: "g",  kcal: 85,  p: 18,   c: 0.2, g: 1,    source: "estandar", role: "proteina" },
  claras:       { name: "Claras de huevo",            emoji: "🥚", unit: "g",  kcal: 48,  p: 11,   c: 0.7, g: 0.2,  source: "estandar", role: "proteina" },
  skyr:         { name: "Skyr / yogur 0% alto en pro",emoji: "🥛", unit: "g",  kcal: 60,  p: 11,   c: 4,   g: 0.2,  source: "estandar", role: "proteina" },
  requeson:     { name: "Requesón",                   emoji: "🧀", unit: "g",  kcal: 97,  p: 11,   c: 3.4, g: 4.3,  source: "estandar", role: "proteina" },
  jamonCocido:  { name: "Jamón cocido",               emoji: "🍖", unit: "g",  kcal: 108, p: 18,   c: 1.5, g: 3.5,  source: "estandar", role: "proteina" },
  jamonSerrano: { name: "Jamón serrano",              emoji: "🥓", unit: "g",  kcal: 240, p: 31,   c: 0.3, g: 13,   source: "estandar", role: "proteina" },
  tofu:         { name: "Tofu firme",                 emoji: "🧈", unit: "g",  kcal: 144, p: 15,   c: 2.8, g: 8.7,  source: "estandar", role: "proteina" },
  seitan:       { name: "Seitán",                     emoji: "🌾", unit: "g",  kcal: 141, p: 24,   c: 4,   g: 1.9,  source: "estandar", role: "proteina" },
  lentejasCoc:  { name: "Lentejas cocidas",           emoji: "🫘", unit: "g",  kcal: 116, p: 9,    c: 20,  g: 0.4,  source: "estandar", role: "proteina" },
  garbanzosCoc: { name: "Garbanzos cocidos",          emoji: "🫘", unit: "g",  kcal: 164, p: 8.9,  c: 27,  g: 2.6,  source: "estandar", role: "proteina" },
  proteinaPolvo:{ name: "Proteína en polvo",          emoji: "🥤", unit: "g",  kcal: 380, p: 80,   c: 6,   g: 5,    source: "estandar", role: "proteina" },
  /* Marisco. Van EN CARNE, sin concha, y el nombre lo dice: una malla de
     mejillones es dos tercios concha, así que confundirlo es quedarse en un
     tercio de la proteína que se creía estar comiendo. */
  mejillon:     { name: "Mejillón (carne, sin concha)", emoji: "🦪", unit: "g", kcal: 86, p: 12,  c: 3.7, g: 2.2,  source: "estandar", role: "proteina" },
  almeja:       { name: "Almeja (carne, sin concha)",  emoji: "🦪", unit: "g",  kcal: 86,  p: 12,   c: 3.6, g: 1,    source: "estandar", role: "proteina" },
  pulpo:        { name: "Pulpo cocido",                emoji: "🐙", unit: "g",  kcal: 82,  p: 15,   c: 2.2, g: 1,    source: "estandar", role: "proteina" },
  sepia:        { name: "Sepia o calamar",             emoji: "🦑", unit: "g",  kcal: 82,  p: 16,   c: 0.7, g: 1.4,  source: "estandar", role: "proteina" },
  // --- Hidratos ---
  patata:       { name: "Patata",                     emoji: "🥔", unit: "g",  kcal: 77,  p: 2,    c: 17,  g: 0.1,  source: "estandar", role: "hidrato" },
  avena:        { name: "Avena",                      emoji: "🥣", unit: "g",  kcal: 389, p: 13,   c: 66,  g: 7,    source: "estandar", role: "hidrato" },
  quinoa:       { name: "Quinoa (cruda)",             emoji: "🌾", unit: "g",  kcal: 368, p: 14,   c: 64,  g: 6,    source: "estandar", role: "hidrato" },
  cuscus:       { name: "Cuscús (crudo)",             emoji: "🌾", unit: "g",  kcal: 376, p: 13,   c: 77,  g: 0.6,  source: "estandar", role: "hidrato" },
  panIntegral:  { name: "Pan integral",               emoji: "🍞", unit: "g",  kcal: 247, p: 10,   c: 41,  g: 3.4,  source: "estandar", role: "hidrato" },
  tortitasArroz:{ name: "Tortitas de arroz",          emoji: "🍘", unit: "g",  kcal: 387, p: 8,    c: 81,  g: 3,    source: "estandar", role: "hidrato" },
  // --- Grasas ---
  almendras:    { name: "Almendras",                  emoji: "🌰", unit: "g",  kcal: 579, p: 21,   c: 22,  g: 50,   source: "estandar", role: "grasa" },
  nueces:       { name: "Nueces",                     emoji: "🌰", unit: "g",  kcal: 654, p: 15,   c: 14,  g: 65,   source: "estandar", role: "grasa" },
  aceitunas:    { name: "Aceitunas",                  emoji: "🫒", unit: "g",  kcal: 145, p: 1,    c: 3.8, g: 15,   source: "estandar", role: "grasa" },
};

/* ----------------------------------------------------------------------------
   EL PLAN DE COMIDAS ES UN DATO DEL PERFIL

   `DIET_TEMPLATES` y `PLAN_FOODS` son el plan del entrenador del USUARIO, no
   una dieta universal. Cada perfil puede tener el suyo en `K_DIET`, con sus
   propios alimentos y plantillas, y mientras no lo tenga se usan las
   constantes.

   Igual que con la rutina, se guarda en una variable de módulo además del
   estado de React: `planMealPlan` y compañía son funciones sueltas a las que
   llaman sitios que no reciben props. Las dos se escriben juntas en
   `aplicarDieta`. Cambiar de perfil recarga, así que no hay más sincronía que
   mantener.
   -------------------------------------------------------------------------- */
let DIETA_PROPIA = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(K_DIET) || "null");
    return raw && raw.templates && Object.keys(raw.templates).length ? raw : null;
  } catch {
    return null;
  }
})();

const dietTemplates = () => (DIETA_PROPIA ? DIETA_PROPIA.templates : DIET_TEMPLATES);
const dietFoods = () => (DIETA_PROPIA ? DIETA_PROPIA.foods || {} : PLAN_FOODS);
const tieneDietaPropia = () => !!DIETA_PROPIA;

function aplicarDieta(d) {
  DIETA_PROPIA = d && d.templates && Object.keys(d.templates).length ? d : null;
}

/* Lee el texto de un plan. `JSON.parse` falla con mensajes como "Unexpected
   token 'h' ... is not valid JSON", en inglés y sin pistas útiles para quien
   solo ha pegado lo que no debía. */
function parsearPlan(texto) {
  try {
    return JSON.parse(texto);
  } catch {
    /* Decir cuánto se ha recibido ayuda a ver lo que de verdad pasa casi
       siempre: que el móvil pegó solo un trozo. */
    const n = (texto || "").length;
    throw new Error(
      n > 500
        ? `Se han pegado ${n.toLocaleString("es-ES")} caracteres pero el texto está incompleto o cortado. Usa mejor un plan de la lista de arriba.`
        : "Eso no es un plan de Pryme. Pega el contenido completo del archivo, desde la primera llave hasta la última."
    );
  }
}

/* Valida un archivo de plan antes de instalarlo. Un plan a medias deja la
   pestaña Dieta en blanco sin decir por qué, así que es mejor rechazarlo
   entero y explicar qué falta. */
function validarDieta(obj) {
  if (!obj || obj.app !== "pryme-plan") throw new Error("Ese archivo no es un plan de Pryme.");
  const { foods, templates } = obj;
  if (!foods || !Object.keys(foods).length) throw new Error("El plan no trae alimentos.");
  if (!templates || !Object.keys(templates).length) throw new Error("El plan no trae comidas.");
  for (const [tid, t] of Object.entries(templates)) {
    if (!Array.isArray(t.meals) || !t.meals.length) throw new Error(`La plantilla "${tid}" no tiene comidas.`);
    for (const m of t.meals) {
      const refs = [...(m.items || []), ...(m.choose || []).flatMap((g) => g.options || [])];
      for (const it of refs) {
        if (!foods[it.food]) throw new Error(`El plan usa un alimento que no define: ${it.food}`);
      }
    }
  }
  const out = { foods, templates };
  if (Array.isArray(obj.week) && obj.week.length === 7) out.week = obj.week;
  return out;
}

/* Qué macro se iguala en cada rol. */
const MACRO_DE_ROL = { proteina: "p", hidrato: "c", grasa: "g", fruta: "kcal", verdura: "kcal" };

/* Margen de calorías que se da por bueno en una sustitución. Lo fijó el
   usuario el 13/12/2026: igualar el macro no basta, las calorías también
   tienen que cuadrar. Por debajo de esto no se considera descuadre — el
   redondeo a 5 g ya mete algo de error por sí solo. */
const MARGEN_KCAL = 50;
/* Y el margen del propio macro que se iguala, para los sustitutos que van por
   unidades enteras y no pueden ajustarse fino. */
const MARGEN_MACRO = 0.06;

/* Alternativas a un alimento del plan, con la cantidad ya ajustada.

   Devuelve la cantidad REDONDEADA y los macros recalculados con esa cantidad
   redondeada, no con la teórica: si no, los números de la pantalla no
   cuadrarían con lo que la persona pesa de verdad en la báscula. */
function equivalenciasPara(foodId, qty, planFoods) {
  const base = planFoods[foodId];
  if (!base) return [];
  const macro = MACRO_DE_ROL[base.role] || "kcal";
  const factorBase = base.unit === "ud" ? qty : qty / 100;
  const objetivo = (macro === "kcal" ? base.kcal : base[macro]) * factorBase;
  if (!objetivo) return [];

  const catalogo = { ...planFoods, ...ALT_FOODS };
  return Object.entries(catalogo)
    .filter(([id, f]) => id !== foodId && f.role === base.role)
    .map(([id, f]) => {
      const por = macro === "kcal" ? f.kcal : f[macro];
      if (!por) return null;
      let cantidad;
      if (f.unit === "ud") {
        cantidad = Math.max(1, Math.round(objetivo / por));
      } else {
        // A múltiplos de 5 g: es lo que se puede pesar sin volverse loco.
        cantidad = Math.max(5, Math.round((objetivo / por) * 100 / 5) * 5);
      }
      const factor = f.unit === "ud" ? cantidad : cantidad / 100;
      const kcal = Math.round(f.kcal * factor);
      const logrado = macro === "kcal" ? kcal : Math.round(f[macro] * factor * 10) / 10;
      return {
        id,
        name: f.name,
        emoji: f.emoji,
        source: f.source,
        unit: f.unit,
        qty: cantidad,
        qtyLabel: f.unit === "ud" ? `${cantidad} ud` : `${cantidad} g`,
        kcal,
        protein: Math.round(f.p * factor * 10) / 10,
        carbs: Math.round(f.c * factor * 10) / 10,
        fat: Math.round(f.g * factor * 10) / 10,
        deltaKcal: kcal - Math.round(base.kcal * factorBase),
        /* El macro que de verdad aporta la cantidad redondeada, y cuánto se
           desvía del objetivo. Un sustituto que va por UNIDADES (huevos,
           yogures) no puede ajustarse fino: 5 huevos dan 31,5 g de proteína
           frente a los 34,5 g de 150 g de pollo. Hay que decirlo, no
           presentarlo como equivalente exacto. */
        macro,
        logrado,
        desvio: (logrado - objetivo) / objetivo,
        /* Cuadra = iguala el macro Y no se va de calorías. Las que no cuadran
           no se descartan: se ofrecen aparte, compensando el exceso con otro
           alimento de la misma comida (ver `compensarKcal`). */
        cuadra:
          Math.abs((logrado - objetivo) / objetivo) <= MARGEN_MACRO &&
          Math.abs(kcal - Math.round(base.kcal * factorBase)) <= MARGEN_KCAL,
      };
    })
    .filter(Boolean)
    /* Primero las que clavan el macro (es lo que se está igualando) y, a
       igualdad de precisión, las más cercanas en calorías. El desvío se
       agrupa en tramos del 5% para que no ordene por ruido de redondeo. */
    .sort((a, b) => {
      const ta = Math.floor(Math.abs(a.desvio) / 0.05);
      const tb = Math.floor(Math.abs(b.desvio) / 0.05);
      return ta !== tb ? ta - tb : Math.abs(a.deltaKcal) - Math.abs(b.deltaKcal);
    });
}

/* Reparte un exceso (o defecto) de calorías sobre los OTROS alimentos de la
   misma comida, para que una sustitución que iguala el macro cuadre también en
   calorías.

   Orden de víctimas: primero las grasas, después los hidratos. Las grasas van
   primero porque el exceso de un sustituto suele venir justo de ahí (cambiar
   pollo por salmón son 13 g de grasa extra), así que quitar aceite es además
   lo que haría cualquiera. **La proteína no se toca nunca**: es el macro que la
   sustitución está igualando, y bajarla haría inútil todo el ejercicio. La
   verdura tampoco: aporta demasiado poco como para mover la aguja y haría
   falta quitar cantidades absurdas.

   Devuelve los ajustes y el `residuo` que no se ha podido compensar (porque no
   quedaba de qué quitar). El residuo se muestra: una compensación a medias hay
   que decirla, no esconderla. */
function compensarKcal(delta, mealEntries, planFoods, excluirKey) {
  const ajustes = [];
  let resto = delta;
  const candidatos = ["grasa", "hidrato"]
    .flatMap((rol) =>
      mealEntries.filter((e) => e.planKey !== excluirKey && (planFoods[e.foodId] || {}).role === rol)
    );

  for (const e of candidatos) {
    if (Math.abs(resto) <= MARGEN_KCAL) break;
    const f = planFoods[e.foodId];
    if (!f || !f.kcal) continue;
    const porUnidad = f.unit === "ud" ? f.kcal : f.kcal / 100;
    const paso = f.unit === "ud" ? 1 : 5;
    /* Cuánto se puede recortar como máximo. Las grasas admiten irse a cero:
       si el sustituto ya trae grasa (salmón por pollo), quitar el aceite es
       justo lo que haría cualquiera. **Los hidratos solo hasta la mitad**: son
       la base energética de la comida y vaciarlos cuadra las calorías
       destrozando el reparto de macros. Sin este tope, meter salmón dejaba el
       arroz en 0 g y los hidratos del día caían de 176 a 141 g. Si con esto no
       se llega, la alternativa no se ofrece: mejor eso que un cambio que
       cuadra en el papel y rompe la comida. */
    const minimo = f.role === "hidrato" ? Math.round(e.qty / 2 / paso) * paso : 0;
    const bruto = resto / porUnidad;
    let nueva = e.qty - bruto;
    nueva = Math.round(nueva / paso) * paso;
    if (nueva < minimo) nueva = minimo;
    if (nueva === e.qty) continue;
    const recuperadas = Math.round((e.qty - nueva) * porUnidad);
    resto -= recuperadas;
    ajustes.push({ planKey: e.planKey, food: e.foodId, name: f.name, unit: f.unit, de: e.qty, a: nueva, recuperadas });
  }
  return { ajustes, residuo: Math.round(resto) };
}

/* `items` se comen todos; `choose` = se elige UNA opción del grupo. Las
   opciones de un mismo grupo están igualadas en calorías entre sí: si tocas
   una cantidad, recalcula sus hermanas o el total baila según lo que elija. */
const DIET_TEMPLATES = {
  entreno: {
    id: "entreno",
    label: "Día de entrenamiento",
    targetKcal: 2000,
    meals: [
      {
        meal: "Desayuno",
        items: [
          { food: "pan", qty: 70 },
          { food: "lomo", qty: 50 },
          { food: "aguacate", qty: 50 },
          { food: "huevo", qty: 1 },
          { food: "fruta", qty: 1 },
        ],
      },
      {
        meal: "Comida",
        choose: [
          { group: "Proteína", options: [
            { food: "pollo", qty: 180 }, { food: "pavo", qty: 180 }, { food: "ternera", qty: 150 },
          ] },
          { group: "Hidrato", options: [
            { food: "arroz", qty: 65 }, { food: "pasta", qty: 65 }, { food: "boniato", qty: 265 },
          ] },
        ],
        items: [
          { food: "aceite", qty: 8 },
          { food: "verduras", qty: 200 },
        ],
      },
      {
        meal: "Merienda",
        items: [
          { food: "pan", qty: 45 },
          { food: "fiambrePavo", qty: 100 },
          { food: "aguacate", qty: 20 },
          { food: "yogurProte", qty: 1 },
        ],
      },
      {
        meal: "Cena",
        /* El PDF reserva el pavo para martes y viernes y la ternera para el
           resto. Aquí están las cuatro opciones y el usuario elige: son
           equivalentes en calorías y la distinción no cambia las cuentas. */
        choose: [
          { group: "Proteína", options: [
            { food: "hamburguesa", qty: 150 }, { food: "pollo", qty: 180 },
            { food: "ternera", qty: 150 }, { food: "pavo", qty: 180 },
          ] },
          { group: "Hidrato", options: [
            { food: "arroz", qty: 55 }, { food: "pasta", qty: 55 }, { food: "boniato", qty: 225 },
          ] },
        ],
        items: [
          { food: "aceite", qty: 7 },
          { food: "verduras", qty: 200 },
        ],
      },
    ],
  },
  descanso: {
    id: "descanso",
    label: "Día de descanso",
    targetKcal: 1800,
    meals: [
      {
        meal: "Desayuno",
        items: [
          { food: "pan", qty: 60 },
          { food: "huevo", qty: 2 },
          { food: "aguacate", qty: 40 },
          { food: "fruta", qty: 1 },
        ],
      },
      {
        meal: "Comida",
        choose: [
          { group: "Proteína", options: [
            { food: "pollo", qty: 180 }, { food: "pavo", qty: 180 }, { food: "ternera", qty: 150 },
          ] },
          { group: "Hidrato", options: [
            { food: "arroz", qty: 45 }, { food: "pasta", qty: 45 }, { food: "boniato", qty: 185 },
          ] },
        ],
        items: [
          { food: "aceite", qty: 8 },
          { food: "verduras", qty: 200 },
        ],
      },
      {
        meal: "Merienda",
        items: [
          { food: "quesoBatido", qty: 200 },
          { food: "cacahuete", qty: 15 },
          { food: "yogurProte", qty: 1 },
          { food: "fruta", qty: 1 },
        ],
      },
      {
        meal: "Cena",
        choose: [
          { group: "Proteína", options: [
            { food: "hamburguesa", qty: 150 }, { food: "pollo", qty: 180 }, { food: "ternera", qty: 150 },
          ] },
          { group: "Hidrato", options: [
            { food: "arroz", qty: 40 }, { food: "pasta", qty: 40 }, { food: "boniato", qty: 165 },
          ] },
        ],
        items: [
          { food: "aceite", qty: 7 },
          { food: "verduras", qty: 200 },
        ],
      },
    ],
  },
};

/* Qué plantilla toca cada día: se deriva del calendario de entrenamiento
   (`DEFAULT_WEEK` + lo que el usuario asigne a mano), así que lunes, martes,
   miércoles, viernes y sábado son de entreno y jueves y domingo de descanso,
   igual que en el PDF. `planOverrides` permite forzar la otra para una fecha. */
function planTemplateIdFor(dateISO, schedule, planOverrides) {
  const tpls = dietTemplates();
  const ids = Object.keys(tpls);
  const forced = planOverrides && planOverrides[dateISO];
  if (forced && tpls[forced]) return forced;

  /* Un plan puede traer su propio reparto semanal (`week`, índice 0 = lunes).
     Hace falta porque no todos los planes son "entreno / descanso": el de
     Tania son SIETE días distintos, uno por día de la semana, y sin esto la
     app le habría enseñado siempre el mismo. */
  const week = DIETA_PROPIA && DIETA_PROPIA.week;
  if (Array.isArray(week) && week.length === 7) {
    const dow = (fromISO(dateISO).getDay() + 6) % 7;
    if (week[dow] && tpls[week[dow]]) return week[dow];
  }

  /* La convención por defecto es "entreno"/"descanso", derivada del calendario
     de entrenamiento. */
  const entrena = !!dayIdFor(dateISO, schedule);
  if (tpls.entreno && tpls.descanso) return entrena ? "entreno" : "descanso";
  return ids[entrena ? 0 : Math.min(1, ids.length - 1)] || ids[0];
}

/* Exporta el plan vigente como archivo, para pasárselo a otra persona o
   guardarlo. Incluye los alimentos, porque un plan sin ellos no se puede
   resolver en otro móvil. */
async function exportarPlan() {
  const datos = { app: "pryme-plan", formato: 1, foods: dietFoods(), templates: dietTemplates() };
  if (DIETA_PROPIA && DIETA_PROPIA.week) datos.week = DIETA_PROPIA.week;
  const nombre = `pryme-plan-${new Date().toISOString().slice(0, 10)}.json`;
  const blob = new Blob([JSON.stringify(datos, null, 1)], { type: "application/json" });
  const file = new File([blob], nombre, { type: "application/json" });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: nombre });
      return "guardado";
    } catch (e) {
      if (e && e.name === "AbortError") return "cancelado";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "guardado";
}

/* Fusiona el plan base con las correcciones de etiqueta del usuario. */
/* El catálogo del plan son los alimentos del plan MÁS las alternativas: una
   línea sustituida apunta a un alimento de `ALT_FOODS`, y `planEntry` tiene que
   poder resolverlo. Si esto volviera a devolver solo `PLAN_FOODS`, las líneas
   sustituidas desaparecerían del plan sin avisar. */
/* ALIMENTOS_BASE va PRIMERO para que el plan y las alternativas escritas a
   mano puedan pisar un genérico con el mismo id si alguna vez hiciera falta. */
const catalogoPlan = () => ({ ...ALIMENTOS_BASE, ...ALT_FOODS, ...dietFoods() });

function mergePlanFoods(overrides) {
  if (!overrides || !Object.keys(overrides).length) return catalogoPlan();
  const out = catalogoPlan();
  for (const [id, ov] of Object.entries(overrides)) {
    if (out[id]) out[id] = { ...out[id], ...ov };
  }
  return out;
}

/* Convierte una línea del plan en una entrada con LA MISMA FORMA que las del
   diario de comidas, más un `planKey` que la identifica dentro de su comida.
   Gracias a eso marcar una línea es un logFood normal y `sumDayMacros`,
   `DailyFoodSummary` y los totales por comida funcionan sin tocar nada. */
function planEntry(planKey, item, planFoods) {
  const f = planFoods[item.food];
  if (!f) return null;
  const isUnit = f.unit === "ud";
  const factor = isUnit ? item.qty : item.qty / 100;
  return {
    planKey,
    foodId: item.food,
    name: f.name,
    emoji: f.emoji,
    source: f.source,
    /* La cantidad en las unidades del propio alimento (gramos o unidades).
       `grams` vale 0 para los que van por unidad, así que no sirve para
       recalcular equivalencias: sin esto, las líneas de huevo o yogur se
       quedaban sin alternativas porque el objetivo salía a cero. */
    qty: item.qty,
    /* Un "alimento" del plan puede ser un PLATO: lleva sus ingredientes con
       cantidades y, a veces, la receta. La fila los despliega al tocarla, que
       es como la persona los tiene en su PDF. */
    ingredientes: f.ingredientes || null,
    receta: f.receta || null,
    /* Opcionales del alimento: la foto del recuadro y la ración en palabras
       ("6 lonchas", "1/2 pieza"), que es como viene en los planes de papel.
       Sin ración, la fila enseña las kcal, que es el otro dato útil. */
    foto: f.foto || null,
    racion: f.racion || null,
    role: f.role,
    grams: isUnit ? 0 : Math.round(item.qty),
    qtyLabel: isUnit ? `${item.qty} ud` : `${Math.round(item.qty)} g`,
    kcal: Math.round(f.kcal * factor),
    protein: Math.round(f.p * factor * 10) / 10,
    carbs: Math.round(f.c * factor * 10) / 10,
    fat: Math.round(f.g * factor * 10) / 10,
  };
}

/* Las líneas que el plan propone para una comida, ya resueltas las elecciones.
   Devuelve también los grupos `choose` para pintar el selector.
   `choices` es { "<Comida>:<Grupo>": índiceDeOpción }. */
function planMealPlan(templateId, mealName, choices, planFoods, subs) {
  const tpl = dietTemplates()[templateId];
  const block = tpl && tpl.meals.find((m) => m.meal === mealName);
  if (!block) return { entries: [], groups: [] };
  const entries = [];
  const groups = [];
  /* Una sustitución reemplaza el alimento Y la cantidad de una línea, pero
     mantiene su `planKey`. Eso es lo que hace que `resyncLoggedPlan` la
     arregle sola si la línea ya estaba marcada. */
  const conSub = (key, item) => {
    const sub = subs && subs[key];
    return sub && sub.food ? { food: sub.food, qty: sub.qty } : item;
  };
  (block.choose || []).forEach((grp) => {
    const key = `${mealName}:${grp.group}`;
    const idx = Math.min(Math.max(choices?.[key] ?? 0, 0), grp.options.length - 1);
    groups.push({ ...grp, key, index: idx, sustituido: !!(subs && subs[key]) });
    const e = planEntry(key, conSub(key, grp.options[idx]), planFoods);
    if (e) entries.push({ ...e, sustituido: !!(subs && subs[key]), original: grp.options[idx].food });
  });
  (block.items || []).forEach((item, i) => {
    const key = `${mealName}:item:${i}:${item.food}`;
    const e = planEntry(key, conSub(key, item), planFoods);
    if (e) entries.push({ ...e, sustituido: !!(subs && subs[key]), original: item.food });
  });
  return { entries, groups };
}

/* Total del día completo según el plan, con las elecciones actuales. */
function planDayTotals(templateId, choices, planFoods, subs) {
  const tpl = dietTemplates()[templateId];
  if (!tpl) return { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  const all = tpl.meals.flatMap((m) => planMealPlan(templateId, m.meal, choices, planFoods, subs).entries);
  return all.reduce(
    (a, e) => ({
      kcal: a.kcal + e.kcal,
      protein: Math.round((a.protein + e.protein) * 10) / 10,
      carbs: Math.round((a.carbs + e.carbs) * 10) / 10,
      fat: Math.round((a.fat + e.fat) * 10) / 10,
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 }
  );
}

const uid = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const FOOD_EMOJI_RULES = [
  [/chicken|poultry|turkey|pollo|pavo/, "🍗"],
  [/beef|pork|meat|carn|jam[oó]n|salchich|sausage|bacon|chorizo/, "🥩"],
  [/fish|seafood|salmon|tuna|at[uú]n|pescado|marisco|gamba|shrimp/, "🐟"],
  [/egg|huevo/, "🥚"],
  [/cheese|queso/, "🧀"],
  [/yogurt|yogur|dair|milk|leche/, "🥛"],
  [/legume|bean|lenteja|garbanzo|jud[ií]a/, "🫘"],
  [/nut|seed|almendra|nuez|fruto-seco|peanut/, "🥜"],
  [/bread|pan|toast|cereal|pasta|rice|arroz|noodle/, "🍞"],
  [/fruit|fruta|manzana|pl[aá]tano|apple|banana/, "🍎"],
  [/vegetable|verdura|tomate|lettuce|ensalada/, "🥦"],
  [/pizza/, "🍕"],
  [/chocolate|candy|sweet|dulce|galleta|biscuit|cookie|pastry|cake|tarta|bollo/, "🍫"],
  [/beverage|drink|juice|zumo|soda|refresco|water|agua|bebida/, "🥤"],
  [/oil|aceite|butter|mantequilla/, "🧈"],
  [/protein|supplement|bodybuilding|suplemento|prote[ií]na/, "💪"],
];
function emojiForFood(categoriesTags, name) {
  const haystack = `${(categoriesTags || []).join(" ")} ${name || ""}`.toLowerCase();
  for (const [re, emoji] of FOOD_EMOJI_RULES) {
    if (re.test(haystack)) return emoji;
  }
  return "🍽️";
}

function nutrimentsAreValid(n) {
  if (!n) return false;
  const vals = [n["energy-kcal_100g"], n["proteins_100g"], n["carbohydrates_100g"], n["fat_100g"]];
  return vals.every((v) => typeof v === "number" && Number.isFinite(v)) && n["energy-kcal_100g"] >= 0;
}
function normalizeOffProduct(p) {
  if (!p || !nutrimentsAreValid(p.nutriments)) return null;
  const n = p.nutriments;
  const name = String(p.product_name || "").split("\n")[0].trim();
  if (!name) return null;
  const brandsRaw = Array.isArray(p.brands) ? p.brands[0] : p.brands;
  return {
    id: `off-${p.code}`,
    source: "off",
    code: p.code,
    name,
    brand: (brandsRaw || "").split(",")[0].trim(),
    emoji: emojiForFood(p.categories_tags, name),
    kcal100: Math.round(n["energy-kcal_100g"]),
    protein100: Math.round(n["proteins_100g"] * 10) / 10,
    carbs100: Math.round(n["carbohydrates_100g"] * 10) / 10,
    fat100: Math.round(n["fat_100g"] * 10) / 10,
    countries: p.countries_tags || [],
  };
}
/* Prioriza (no filtra) los resultados con presencia en España, manteniendo
   el orden de relevancia original dentro de cada grupo. */
function prioritizeSpain(hits) {
  const spain = [];
  const rest = [];
  for (const h of hits || []) {
    (h.countries_tags || []).includes("en:spain") ? spain.push(h) : rest.push(h);
  }
  return [...spain, ...rest];
}
const looksLikeBarcode = (q) => /^\d{6,14}$/.test(q.trim());

const OFF_FIELDS = "code,product_name,brands,nutriments,categories_tags,countries_tags";

/* Un solo fetch con timeout, sin reintento — lo usa fetchOffWithRetry(). */
async function fetchOffOnce(url) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error("http-" + res.status);
    return await res.json();
  } finally {
    clearTimeout(timeout);
  }
}
/* world.openfoodfacts.org (a diferencia de search.openfoodfacts.org, que no
   manda cabecera CORS y el navegador bloquea la respuesta) sí permite
   llamadas desde el cliente, pero a veces devuelve un fallo de red suelto
   bajo carga alta — un reintento corto lo resuelve casi siempre. */
async function fetchOffWithRetry(url) {
  const delays = [800, 1600];
  let lastErr;
  for (let i = 0; i <= delays.length; i++) {
    try {
      return await fetchOffOnce(url);
    } catch (e) {
      lastErr = e;
      if (e.name === "AbortError" || i === delays.length) break;
      await new Promise((r) => setTimeout(r, delays[i]));
    }
  }
  throw lastErr;
}

async function searchOffFoods(query) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("offline");
  }
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
    query
  )}&search_simple=1&action=process&json=1&page_size=24&fields=${OFF_FIELDS}`;
  const data = await fetchOffWithRetry(url);
  return prioritizeSpain(data.products).map(normalizeOffProduct).filter(Boolean);
}
async function lookupOffBarcode(code) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    throw new Error("offline");
  }
  const url = `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(
    code.trim()
  )}.json?fields=${OFF_FIELDS}`;
  const data = await fetchOffWithRetry(url);
  if (data.status !== 1) return null;
  return normalizeOffProduct(data.product);
}

function computeFoodQuantity(food, grams) {
  const factor = grams / 100;
  return {
    grams: Math.round(grams),
    kcal: Math.round(food.kcal100 * factor),
    protein: Math.round(food.protein100 * factor * 10) / 10,
    carbs: Math.round(food.carbs100 * factor * 10) / 10,
    fat: Math.round(food.fat100 * factor * 10) / 10,
  };
}
function sumDayMacros(dayLog) {
  const totals = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
  if (!dayLog) return totals;
  for (const meal of MEALS) {
    for (const item of dayLog[meal] || []) {
      totals.kcal += item.kcal || 0;
      totals.protein += item.protein || 0;
      totals.carbs += item.carbs || 0;
      totals.fat += item.fat || 0;
    }
  }
  return {
    kcal: Math.round(totals.kcal),
    protein: Math.round(totals.protein * 10) / 10,
    carbs: Math.round(totals.carbs * 10) / 10,
    fat: Math.round(totals.fat * 10) / 10,
  };
}

/* ============================================================================
   6. UTILIDADES
   ========================================================================== */
const todayISO = () => new Date().toISOString().slice(0, 10);
const fmtDate = (iso) => {
  const d = new Date(iso + "T00:00:00");
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const mmss = (s) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.max(0, s) % 60).padStart(2, "0")}`;

function parseVideoId(input) {
  if (!input) return "";
  const v = input.trim();
  if (!v.includes("/") && !v.includes("?")) return v;
  const m =
    v.match(/[?&]v=([A-Za-z0-9_-]{6,})/) ||
    v.match(/youtu\.be\/([A-Za-z0-9_-]{6,})/) ||
    v.match(/embed\/([A-Za-z0-9_-]{6,})/) ||
    v.match(/shorts\/([A-Za-z0-9_-]{6,})/);
  return m ? m[1] : v;
}

function dayStats(day) {
  const sets = day.slots.reduce((a, s) => a + s.sets, 0);
  const seconds = day.slots.reduce((a, s) => a + s.sets * (s.rest + 45), 0) + 300;
  return { exercises: day.slots.length, sets, minutes: Math.round(seconds / 60) };
}

/* --- CALENDARIO ------------------------------------------------------------ */
const WD = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const MONTHS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];
const iso = (d) => {
  const x = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return x.toISOString().slice(0, 10);
};
const fromISO = (s) => new Date(s + "T12:00:00");
const addDays = (s, n) => {
  const d = fromISO(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
function weekOf(dateISO) {
  const d = fromISO(dateISO);
  const dow = (d.getDay() + 6) % 7; // lunes = 0
  const monday = addDays(dateISO, -dow);
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}
/* Plan por defecto: Día 1-5 de lunes a viernes, fin de semana libre. */
/* Lun-Mié: días 1-3. Jueves descanso. Vie-Sáb: días 4-5. Domingo descanso.
   El índice 0 es lunes (ver el cálculo de `dow` abajo). */
const DEFAULT_WEEK = ["d1", "d2", "d3", null, "d4", "d5", null];
function dayIdFor(dateISO, schedule) {
  if (schedule && Object.prototype.hasOwnProperty.call(schedule, dateISO)) return schedule[dateISO];
  const dow = (fromISO(dateISO).getDay() + 6) % 7;
  return routineWeek()[dow];
}
/* ----------------------------------------------------------------------------
   ETIQUETAS PARA EL GENERADOR

   `[objetivo principal, objetivo secundario|null, compuesto|aislamiento,
   material, patrón de movimiento]` por ejercicio.

   **El patrón existe para que no salgan dos veces el mismo ejercicio con otro
   nombre.** El press de banca con barra y el press plano convergente son los
   dos `press-horizontal`: ponerlos juntos en un día de pecho es repetir, no
   dar variedad. Lo mismo con tres elevaciones laterales seguidas.

   **El segundo objetivo no es decoración.** Un remo es dorsal pero también
   trabaja trapecio medio y romboides; una búlgara es cuádriceps pero da tanto
   glúteo como un ejercicio de glúteo puro. Sin el segundo campo, una rutina
   con énfasis en glúteo saldría sin unilaterales y otra con énfasis en espalda
   alta se quedaría sin remos, que es justo donde está el trabajo. El generador
   cuenta el objetivo principal entero y el secundario a mitad de serie.

   Van en una tabla aparte y NO dentro de `EXERCISES` para que se puedan leer y
   corregir de un vistazo, sin bucear entre los textos de técnica de 98 fichas.

   El músculo objetivo es FINO (gluteo, cuadriceps, isquios…) a diferencia del
   `muscleGroup` de la rutina, que es grueso ("Pierna") porque lo que agrupa es
   el calentamiento. Son dos cosas distintas y deben seguir siéndolo: el fino es
   lo que permite enfocar un día de pierna a glúteo en vez de a cuádriceps.

   El material se dedujo del nombre donde era explícito ("en máquina", "con
   mancuernas") y se asignó a mano en los 27 casos en los que el nombre no lo
   dice (curl predicador, press militar, extensión de cuádriceps…). Pendiente de
   que el usuario revise la clasificación.
   -------------------------------------------------------------------------- */
const EX_TAGS = {
  "ab-wheel-rollout": ["core", null, "aislamiento", "corporal", "core"],
  "back-extension": ["lumbar", null, "aislamiento", "corporal", "core"],
  "band-hip-abduction-standing": ["gluteo", null, "aislamiento", "banda", "abduccion"],
  "barbell-back-squat": ["cuadriceps", "gluteo", "compuesto", "barra", "sentadilla"],
  "barbell-bench-press": ["pecho", null, "compuesto", "barra", "press-horizontal"],
  "barbell-curl": ["biceps", null, "aislamiento", "barra", "curl"],
  "barbell-row": ["dorsal", "espalda-alta", "compuesto", "barra", "traccion-horizontal"],
  "barbell-shrug": ["espalda-alta", null, "aislamiento", "barra", "encogimiento"],
  "bayesian-curl": ["biceps", null, "aislamiento", "polea", "curl"],
  "bench-dips": ["triceps", null, "compuesto", "corporal", "fondo"],
  "bulgarian-split-squat": ["cuadriceps", "gluteo", "compuesto", "mancuerna", "zancada"],
  "cable-crossover": ["pecho", null, "aislamiento", "polea", "apertura"],
  "cable-crunch": ["core", null, "aislamiento", "polea", "core"],
  "cable-curl": ["biceps", null, "aislamiento", "polea", "curl"],
  "cable-fly": ["pecho", null, "aislamiento", "polea", "apertura"],
  "cable-glute-kickback": ["gluteo", null, "aislamiento", "polea", "abduccion"],
  "cable-lateral-raise": ["hombro-lateral", null, "aislamiento", "polea", "elev-lateral"],
  "cable-pullover": ["dorsal", null, "compuesto", "polea", "pullover"],
  "calf-raise": ["gemelo", null, "aislamiento", "maquina", "gemelo"],
  "chest-supported-row": ["espalda-alta", "dorsal", "compuesto", "maquina", "traccion-horizontal"],
  "close-grip-bench-press": ["triceps", null, "compuesto", "barra", "press-horizontal"],
  "close-grip-pulldown-supinated": ["dorsal", null, "compuesto", "polea", "traccion-vertical"],
  "concentration-curl": ["biceps", null, "aislamiento", "mancuerna", "curl"],
  "conventional-deadlift": ["isquios", "gluteo", "compuesto", "barra", "bisagra"],
  "converging-chest-press": ["pecho", null, "compuesto", "maquina", "press-horizontal"],
  "dead-bug": ["core", null, "aislamiento", "corporal", "core"],
  "decline-bench-press": ["pecho", null, "compuesto", "barra", "press-horizontal"],
  "diamond-pushup": ["triceps", null, "compuesto", "corporal", "fondo"],
  "dips-chest": ["pecho", null, "compuesto", "corporal", "fondo"],
  "drag-curl": ["biceps", null, "aislamiento", "barra", "curl"],
  "dumbbell-bench-press": ["pecho", null, "compuesto", "mancuerna", "press-horizontal"],
  "dumbbell-curl": ["biceps", null, "aislamiento", "mancuerna", "curl"],
  "dumbbell-lunge": ["cuadriceps", "gluteo", "compuesto", "mancuerna", "zancada"],
  "dumbbell-pullover": ["pecho", "dorsal", "compuesto", "mancuerna", "pullover"],
  "dumbbell-romanian-deadlift": ["isquios", "gluteo", "compuesto", "mancuerna", "bisagra"],
  "face-pull": ["hombro-posterior", null, "aislamiento", "polea", "elev-posterior"],
  "farmers-walk": ["antebrazo", null, "compuesto", "mancuerna", "antebrazo"],
  "flat-dumbbell-fly": ["pecho", null, "aislamiento", "mancuerna", "apertura"],
  "front-raise": ["hombro-frontal", null, "aislamiento", "mancuerna", "elev-frontal"],
  "glute-bridge": ["gluteo", null, "compuesto", "corporal", "empuje-cadera"],
  "goblet-squat": ["cuadriceps", "gluteo", "compuesto", "mancuerna", "sentadilla"],
  "good-morning": ["isquios", "lumbar", "aislamiento", "barra", "bisagra"],
  "hack-squat": ["cuadriceps", "gluteo", "compuesto", "maquina", "sentadilla"],
  "hammer-curl": ["antebrazo", null, "aislamiento", "mancuerna", "curl"],
  "hanging-leg-raise": ["core", null, "aislamiento", "corporal", "core"],
  "hip-abduction": ["gluteo", null, "aislamiento", "maquina", "abduccion"],
  "hip-thrust": ["gluteo", null, "compuesto", "barra", "empuje-cadera"],
  "incline-barbell-press": ["pecho-superior", "pecho", "compuesto", "barra", "press-inclinado"],
  "incline-dumbbell-curl": ["biceps", null, "aislamiento", "mancuerna", "curl"],
  "incline-dumbbell-press": ["pecho-superior", "pecho", "compuesto", "mancuerna", "press-inclinado"],
  "lat-pulldown": ["dorsal", null, "compuesto", "polea", "traccion-vertical"],
  "lateral-raise": ["hombro-lateral", null, "aislamiento", "mancuerna", "elev-lateral"],
  "leg-extension": ["cuadriceps", null, "aislamiento", "maquina", "ext-rodilla"],
  "leg-press": ["cuadriceps", "gluteo", "compuesto", "maquina", "sentadilla"],
  "leg-press-calf-raise": ["gemelo", null, "compuesto", "maquina", "gemelo"],
  "lying-leg-curl": ["isquios", null, "aislamiento", "maquina", "curl-femoral"],
  "machine-chest-press": ["pecho", null, "compuesto", "maquina", "press-horizontal"],
  "machine-lateral-raise": ["hombro-lateral", null, "aislamiento", "maquina", "elev-lateral"],
  "machine-row": ["dorsal", "espalda-alta", "compuesto", "maquina", "traccion-horizontal"],
  "machine-triceps-dip": ["triceps", null, "compuesto", "maquina", "fondo"],
  "nordic-curl": ["isquios", null, "aislamiento", "corporal", "curl-femoral"],
  "overhead-press": ["hombro-frontal", null, "compuesto", "barra", "press-vertical"],
  "overhead-triceps-extension": ["triceps", null, "aislamiento", "polea", "ext-triceps"],
  "pec-deck": ["pecho", null, "aislamiento", "maquina", "apertura"],
  "plank": ["core", null, "aislamiento", "corporal", "core"],
  "preacher-curl": ["biceps", null, "aislamiento", "barra", "curl"],
  "pull-up": ["dorsal", null, "compuesto", "corporal", "traccion-vertical"],
  "pullup-neutral-pulldown": ["dorsal", null, "compuesto", "polea", "traccion-vertical"],
  "rear-delt-fly-dumbbell": ["hombro-posterior", null, "aislamiento", "mancuerna", "elev-posterior"],
  "reverse-curl-barbell": ["antebrazo", null, "aislamiento", "barra", "curl"],
  "reverse-pec-deck": ["hombro-posterior", null, "aislamiento", "maquina", "apertura"],
  "reverse-wrist-curl": ["antebrazo", null, "aislamiento", "mancuerna", "antebrazo"],
  "romanian-deadlift": ["isquios", "gluteo", "compuesto", "barra", "bisagra"],
  "russian-twist": ["core", null, "aislamiento", "mancuerna", "core"],
  "seal-row": ["dorsal", "espalda-alta", "aislamiento", "barra", "traccion-horizontal"],
  "seated-cable-row": ["espalda-alta", "dorsal", "compuesto", "polea", "traccion-horizontal"],
  "seated-calf-raise": ["gemelo", null, "aislamiento", "maquina", "gemelo"],
  "seated-leg-curl": ["isquios", null, "aislamiento", "maquina", "curl-femoral"],
  "side-plank": ["core", null, "aislamiento", "corporal", "core"],
  "single-arm-dumbbell-row": ["dorsal", "espalda-alta", "compuesto", "mancuerna", "traccion-horizontal"],
  "single-leg-dumbbell-calf-raise": ["gemelo", null, "aislamiento", "mancuerna", "gemelo"],
  "skull-crusher": ["triceps", null, "aislamiento", "barra", "ext-triceps"],
  "smith-machine-press": ["pecho", null, "compuesto", "maquina", "press-horizontal"],
  "spider-curl": ["biceps", null, "aislamiento", "mancuerna", "curl"],
  "standing-calf-raise-machine": ["gemelo", null, "aislamiento", "maquina", "gemelo"],
  "step-up": ["gluteo", "cuadriceps", "aislamiento", "mancuerna", "zancada"],
  "stiff-leg-deadlift": ["isquios", "gluteo", "compuesto", "barra", "bisagra"],
  "straight-arm-pulldown": ["dorsal", null, "compuesto", "polea", "pullover"],
  "sumo-squat": ["gluteo", "aductor", "compuesto", "mancuerna", "sentadilla"],
  "t-bar-row": ["dorsal", "espalda-alta", "compuesto", "maquina", "traccion-horizontal"],
  "triceps-kickback": ["triceps", null, "aislamiento", "mancuerna", "ext-triceps"],
  "triceps-pressdown": ["triceps", null, "aislamiento", "polea", "ext-triceps"],
  "unilateral-cable-row": ["dorsal", "espalda-alta", "compuesto", "polea", "traccion-horizontal"],
  "unilateral-lat-pulldown": ["dorsal", "biceps", "compuesto", "polea", "traccion-vertical"],
  "unilateral-lat-pulldown-pronated": ["dorsal", null, "compuesto", "polea", "traccion-vertical"],
  "unilateral-machine-row": ["dorsal", "espalda-alta", "compuesto", "maquina", "traccion-horizontal"],
  "unilateral-triceps-extension": ["triceps", null, "aislamiento", "polea", "ext-triceps"],
  "upright-row": ["hombro-lateral", "espalda-alta", "compuesto", "polea", "elev-lateral"],
  "wrist-curl": ["antebrazo", null, "aislamiento", "barra", "antebrazo"],
};

const TARGETS = [
  "pecho", "pecho-superior", "dorsal", "espalda-alta", "lumbar",
  "hombro-lateral", "hombro-posterior", "hombro-frontal",
  "biceps", "triceps", "antebrazo",
  "cuadriceps", "isquios", "gluteo", "aductor", "gemelo", "core",
];

/* Qué material se da por disponible en cada sitio. Es acumulativo: un gimnasio
   completo tiene todo lo del básico, y el básico todo lo de casa. */
const MATERIAL = {
  completo: ["barra", "mancuerna", "maquina", "polea", "corporal", "banda"],
  basico: ["barra", "mancuerna", "corporal", "banda"],
  casa: ["mancuerna", "corporal", "banda"],
};

const tagsDe = (id) => {
  const t = EX_TAGS[id];
  return t ? { target: t[0], target2: t[1], kind: t[2], equip: t[3], pattern: t[4] } : null;
};

/* ----------------------------------------------------------------------------
   GENERADOR DE RUTINAS

   Motor de REGLAS, no IA, y a propósito: funciona sin conexión, da siempre el
   mismo resultado para las mismas respuestas y no puede inventarse un
   ejercicio que no esté en el catálogo ni en el gimnasio de la persona.

   Nunca escribe sobre `DAYS`: produce una rutina de perfil (`K_ROUTINE`).
   -------------------------------------------------------------------------- */

/* Series semanales por músculo. Los "grandes" aguantan y necesitan más
   volumen que los pequeños, que además reciben trabajo indirecto de todos los
   compuestos. */
/* Grupos que aguantan más volumen, y músculos (regiones) en los que el
   ejercicio principal es compuesto. Son listas distintas a propósito: "hombro"
   es un grupo pequeño, pero dentro de él ninguna cabeza se entrena con
   compuestos. */
const GRUPOS_GRANDES = ["pecho", "espalda", "cuadriceps", "isquios", "gluteo"];
const MUSCULOS_GRANDES = ["pecho", "pecho-superior", "dorsal", "espalda-alta", "cuadriceps", "isquios", "gluteo"];
/* Tope de ejercicios por sesión. Más de ocho y la sesión se va de hora y
   cuarto, que es justo lo que nadie sostiene. */
const MAX_EJERCICIOS_DIA = 8;
/* Y un mínimo: un día de 4 ejercicios y 12 series se queda corto. Pasaba con
   5 días, donde cada grupo aparece dos o tres veces y su volumen semanal se
   reparte tan fino que tocaba a un ejercicio por grupo. */
const MIN_EJERCICIOS_DIA = 6;
const VOLUMEN = {
  principiante: { grande: 10, pequeno: 6 },
  intermedio: { grande: 14, pequeno: 9 },
  avanzado: { grande: 18, pequeno: 11 },
};

/* Qué músculos toca cada día según los días disponibles. No es una fórmula:
   son repartos estándar (empuje/tirón/pierna, torso/pierna) escritos a mano
   porque lo que importa es que cada músculo caiga 1-2 veces por semana y que
   no se junten dos días seguidos del mismo sitio. */
/* Un grupo se reparte entre sus REGIONES. Pedir "pecho" no es pedir tres
   presses planos: es pecho superior y pecho medio/bajo. Pedir "hombro" no es
   tres elevaciones laterales: son las tres cabezas del deltoides.

   El generador rota por las regiones de cada grupo, así que el primer
   ejercicio va a la primera, el segundo a la segunda y así. Lo pidió el
   usuario el 13/12/2026 viendo que un día de pecho le salía con press de banca
   y press convergente, y el de hombro con tres elevaciones laterales. */
const REGIONES = {
  pecho: ["pecho", "pecho-superior"],
  espalda: ["dorsal", "espalda-alta"],
  hombro: ["hombro-lateral", "hombro-posterior", "hombro-frontal"],
  biceps: ["biceps"],
  triceps: ["triceps"],
  cuadriceps: ["cuadriceps"],
  isquios: ["isquios"],
  gluteo: ["gluteo"],
  gemelo: ["gemelo"],
  core: ["core"],
};

const PLANTILLAS_DIAS = {
  2: [
    ["pecho", "espalda", "cuadriceps", "hombro", "biceps"],
    ["isquios", "gluteo", "espalda", "triceps", "gemelo"],
  ],
  3: [
    ["pecho", "hombro", "triceps"],
    ["espalda", "hombro", "biceps"],
    ["cuadriceps", "isquios", "gluteo", "gemelo"],
  ],
  4: [
    ["pecho", "hombro", "triceps"],
    ["cuadriceps", "gluteo", "gemelo"],
    ["espalda", "hombro", "biceps"],
    ["isquios", "gluteo", "core"],
  ],
  5: [
    ["pecho", "hombro", "biceps"],
    ["espalda", "hombro", "triceps"],
    ["cuadriceps", "gluteo", "gemelo"],
    ["pecho", "hombro", "biceps"],
    ["espalda", "triceps", "isquios", "gluteo"],
  ],
  6: [
    ["pecho", "hombro", "triceps"],
    ["espalda", "hombro", "biceps"],
    ["cuadriceps", "gluteo", "gemelo"],
    ["pecho", "hombro", "triceps"],
    ["espalda", "hombro", "biceps"],
    ["isquios", "gluteo", "core"],
  ],
};

/* En qué días de la semana caen. Índice 0 = lunes, igual que DEFAULT_WEEK.
   Se reparten dejando descanso entre bloques, no seguidos al principio. */
const PLANTILLAS_SEMANA = {
  2: [0, 3],
  3: [0, 2, 4],
  4: [0, 1, 3, 4],
  5: [0, 1, 2, 4, 5],
  6: [0, 1, 2, 3, 4, 5],
};

/* Nombre legible de cada músculo, para titular los días. */
const NOMBRE_MUSCULO = {
  pecho: "Pecho", "pecho-superior": "Pecho superior", dorsal: "Espalda",
  "espalda-alta": "Espalda alta", lumbar: "Lumbar", "hombro-lateral": "Hombro",
  "hombro-posterior": "Hombro posterior", "hombro-frontal": "Hombro frontal",
  biceps: "Bíceps", triceps: "Tríceps", antebrazo: "Antebrazo",
  cuadriceps: "Cuádriceps", isquios: "Isquios", gluteo: "Glúteo",
  aductor: "Aductor", gemelo: "Gemelo", core: "Core",
};

/* Series semanales por músculo, aplicando el énfasis.

   El énfasis SUMA al músculo elegido y RESTA a los grandes que no lo son. Si
   solo sumara, pedir énfasis en glúteo subiría el volumen total de la semana y
   la rutina acabaría siendo más larga en vez de estar mejor enfocada: el
   objetivo es redistribuir, no acumular. */
function volumenSemanal(nivel, enfasis) {
  const base = VOLUMEN[nivel] || VOLUMEN.intermedio;
  const out = {};
  for (const g of Object.keys(REGIONES)) {
    out[g] = GRUPOS_GRANDES.includes(g) ? base.grande : base.pequeno;
  }
  const foco = (enfasis || []).filter((g) => out[g] != null);
  for (const g of foco) out[g] = Math.round(out[g] * 1.5);
  if (foco.length) {
    for (const g of GRUPOS_GRANDES) {
      if (!foco.includes(g)) out[g] = Math.max(6, Math.round(out[g] * 0.75));
    }
  }
  return out;
}

/* Elige los ejercicios de un músculo para un día.

   `usados` lleva la cuenta de toda la semana: un mismo ejercicio no se repite
   más de dos veces, para que la rutina no sea el mismo movimiento cinco veces
   con otro nombre. El primero de cada músculo es compuesto siempre que haya
   uno disponible, porque es donde se puede cargar de verdad. */
function elegirEjercicios(musculo, seriesObjetivo, material, usados, customExercises, enEsteDia, soloAislamiento, patronesUsados) {
  const disponible = MATERIAL[material] || MATERIAL.completo;
  const todos = mergeExercises(customExercises);
  const candidatos = Object.keys(EX_TAGS)
    .filter((id) => todos[id])
    .map((id) => ({ id, ...tagsDe(id) }))
    .filter((x) => disponible.includes(x.equip))
    .filter((x) => x.target === musculo || x.target2 === musculo)
    .map((x) => ({ ...x, principal: x.target === musculo }))
    .sort((a, b) => {
      // Primero los que apuntan de lleno al músculo.
      if (a.principal !== b.principal) return a.principal ? -1 : 1;
      /* Los compuestos van primero solo en los músculos grandes. En hombro
         lateral, bíceps, tríceps, gemelo o core el ejercicio principal ES el
         aislamiento: poner compuestos delante hacía que el remo al mentón
         abriera todos los días de hombro por delante de las elevaciones
         laterales, que es al revés de como se entrena. */
      const prefiereCompuesto = MUSCULOS_GRANDES.includes(musculo);
      const ca = (a.kind === "compuesto") === prefiereCompuesto ? 0 : 1;
      const cb = (b.kind === "compuesto") === prefiereCompuesto ? 0 : 1;
      if (ca !== cb) return ca - cb;
      return (usados[a.id] || 0) - (usados[b.id] || 0);
    })
    .filter((x) => (usados[x.id] || 0) < 2)
    /* Nunca dos veces el mismo ejercicio en el mismo día. Pasaba de verdad:
       un músculo lo elegía como principal y otro del mismo día lo repescaba
       por su objetivo secundario. */
    .filter((x) => !(enEsteDia && enEsteDia.has(x.id)))
    .filter((x) => !soloAislamiento || x.kind === "aislamiento")
    /* Un patrón de movimiento, una vez por día. Press de banca y press plano
       convergente son los dos press horizontal: juntos no dan variedad,
       repiten. Igual que tres elevaciones laterales seguidas. */
    .filter((x) => !(patronesUsados && x.pattern && patronesUsados.has(x.pattern)));

  if (!candidatos.length) return [];
  // 3 series por ejercicio, como mucho 3 ejercicios por músculo y día.
  const cuantos = Math.max(1, Math.min(3, Math.round(seriesObjetivo / 3)));
  const elegidos = [];
  for (const c of candidatos) {
    if (elegidos.length >= cuantos) break;
    // Nada de dos ejercicios del mismo tipo y material: sería lo mismo repetido.
    if (elegidos.some((e) => e.kind === c.kind && e.equip === c.equip)) continue;
    elegidos.push(c);
  }
  // Si el filtro anterior dejó hueco, se rellena sin ser tan exigente.
  for (const c of candidatos) {
    if (elegidos.length >= cuantos) break;
    if (!elegidos.some((e) => e.id === c.id)) elegidos.push(c);
  }
  return elegidos;
}

/* Parámetros de un slot según el tipo de ejercicio. Mismo patrón que usa el
   usuario en su propia rutina. */
const paramsPara = (kind) =>
  kind === "compuesto"
    ? { sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 150, restLabel: "2,5 min" }
    : { sets: 3, repRange: [8, 12], rir: [1, 0, 0], rest: 105, restLabel: "1,5 min" };

/* Construye la rutina completa. Devuelve `{days, week}`, la forma que espera
   `K_ROUTINE`. */
function generarRutina({ dias = 4, nivel = "intermedio", enfasis = [], material = "completo" }, customExercises) {
  const nDias = Math.max(2, Math.min(6, dias));
  const plantilla = PLANTILLAS_DIAS[nDias];
  const volumen = volumenSemanal(nivel, enfasis);

  // Cuántas veces aparece cada músculo en la semana, para repartir sus series.
  const apariciones = {};
  plantilla.forEach((ms) => ms.forEach((m) => (apariciones[m] = (apariciones[m] || 0) + 1)));

  const usados = {};
  const days = plantilla.map((grupos, i) => {
    const slots = [];
    /* Series que le faltan a cada músculo EN ESTE DÍA. Se va descontando a
       medida que se eligen ejercicios, y un ejercicio descuenta también de su
       objetivo secundario (a mitad).

       Sin esto el volumen se dispara: tres remos ya dan trabajo de espalda
       alta, pero si no se descuenta, el generador añade encima tres ejercicios
       más de espalda alta. Así salían días de 36 series y semanas de 117,
       cuando la rutina del propio usuario tiene 98 en cinco días. */
    const pendiente = {};
    for (const g of grupos) pendiente[g] = volumen[g] / (apariciones[g] || 1);
    const porGrupo = {};
    const enEsteDia = new Set();
    const patronesUsados = new Set();
    /* Por qué región va el siguiente ejercicio de cada grupo. Rotando, el día
       de pecho sale con una región y luego la otra en vez de tres presses
       planos, y el de hombro toca las tres cabezas. */
    const turno = {};

    const compuestosDe = {};
    const anadir = (g, relajado) => {
      if ((porGrupo[g] || 0) >= 3 || slots.length >= MAX_EJERCICIOS_DIA) return false;
      const regiones = REGIONES[g] || [g];
      // Se intenta por la región que toca y, si no sale nada, por las demás.
      const orden = [];
      for (let k = 0; k < regiones.length; k++) orden.push(regiones[(turno[g] || 0 + k) % regiones.length]);
      for (let k = 1; k < regiones.length; k++) orden.push(regiones[((turno[g] || 0) + k) % regiones.length]);
      let m = null;
      let e = null;
      for (const r of [...new Set(orden)]) {
        const soloAisl = (compuestosDe[g] || 0) >= 2;
        const [cand] = elegirEjercicios(r, 3, material, usados, customExercises, enEsteDia, soloAisl, relajado ? null : patronesUsados);
        if (cand) { m = r; e = cand; break; }
      }
      if (!e) return false;
      turno[g] = ((turno[g] || 0) + 1) % regiones.length;
      usados[e.id] = (usados[e.id] || 0) + 1;
      enEsteDia.add(e.id);
      if (e.pattern) patronesUsados.add(e.pattern);
      porGrupo[g] = (porGrupo[g] || 0) + 1;
      if (e.kind === "compuesto") compuestosDe[g] = (compuestosDe[g] || 0) + 1;
      const par = paramsPara(e.kind);
      slots.push({ ex: e.id, ...par });
      pendiente[g] -= par.sets;
      return true;
    };

    /* DOS pasadas. La primera da un ejercicio a cada músculo del día; la
       segunda reparte lo que falte. Sin esto, el tope de ejercicios por sesión
       se comía siempre al último músculo de la lista: los días de espalda
       salían sin un solo curl de bíceps. */
    /* Primera pasada: un ejercicio a cada grupo. A los que tienen varias
       regiones se les dan DOS, para que el día toque al menos dos de ellas.
       Es lo que pidió el usuario: que el hombro no se quede en elevaciones
       laterales y nada más, sino que ataque también el posterior. */
    for (const g of grupos) {
      anadir(g);
      if ((REGIONES[g] || [g]).length > 1) anadir(g);
    }
    let sigue = true;
    while (sigue && slots.length < MAX_EJERCICIOS_DIA) {
      sigue = false;
      for (const g of grupos) {
        /* Se para en 2,5 y no en 0: pedir un ejercicio entero de 3 series para
           cubrir media serie que falta es lo que infla las rutinas. */
        if (pendiente[g] >= 2.5 && anadir(g)) sigue = true;
      }
    }
    /* Si el día se quedó corto, se rellena por los grupos con más volumen
       pendiente aunque ya estén servidos: mejor un ejercicio más de lo que
       toca ese día que una sesión de cuatro movimientos. */
    while (slots.length < MIN_EJERCICIOS_DIA) {
      const orden = [...grupos].sort((a, b) => (pendiente[b] || 0) - (pendiente[a] || 0));
      if (!orden.some((g) => anadir(g))) break;
    }

    /* Último recurso: SIN el filtro de patrones, y solo si el día sigue por
       debajo del mínimo. Hace falta porque un grupo con pocos ejercicios
       disponibles (en casa, o con material básico) se quedaría corto solo por
       no repetir patrón. Pero se limita al mínimo y no al máximo: cuando
       llegaba hasta MAX_EJERCICIOS_DIA, colaba peso muerto rumano con barra y
       con mancuernas en el mismo día, que es el mismo movimiento. */
    sigue = true;
    while (sigue && slots.length < MIN_EJERCICIOS_DIA) {
      sigue = false;
      for (const g of grupos) {
        if (anadir(g, true)) sigue = true;
      }
    }

    /* Reordenar para que el día no salte de músculo y vuelva: agrupa por el
       orden de la plantilla. El calentamiento se dispara en la primera
       aparición de cada grupo, así que intercalar saca tarjetas de más. */
    const grupoDe = (ex) => {
      const t = (tagsDe(ex) || {}).target;
      return grupos.findIndex((g) => (REGIONES[g] || [g]).includes(t));
    };
    slots.sort((a, b) => {
      const ia = grupoDe(a.ex);
      const ib = grupoDe(b.ex);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    });
    /* El título sale de los músculos que de verdad acabaron en el día, no de
       la plantilla: si el material disponible dejó alguno sin ejercicios, el
       nombre mentiría. */
    const NOMBRE_GRUPO = { pecho: "Pecho", espalda: "Espalda", hombro: "Hombro",
      biceps: "Bíceps", triceps: "Tríceps", cuadriceps: "Cuádriceps",
      isquios: "Isquios", gluteo: "Glúteo", gemelo: "Gemelo", core: "Core" };
    const presentes = [];
    for (const sl of slots) {
      const g = grupos[grupoDe(sl.ex)];
      const nm = NOMBRE_GRUPO[g];
      if (nm && !presentes.includes(nm)) presentes.push(nm);
    }
    return {
      id: `g${i + 1}`,
      label: `Día ${i + 1}`,
      title: presentes.slice(0, 3).join(" + ") || "Entrenamiento",
      slots,
    };
  }).filter((d) => d.slots.length);

  const week = [null, null, null, null, null, null, null];
  (PLANTILLAS_SEMANA[nDias] || []).forEach((dow, i) => {
    if (days[i]) week[dow] = days[i].id;
  });
  return { days, week };
}

/* --- LA RUTINA DEL PERFIL ---------------------------------------------------

   `DAYS` dejó de ser LA rutina: es la rutina POR DEFECTO. Cada perfil puede
   tener la suya en `K_ROUTINE`, y mientras no la tenga se usa `DAYS`.

   La rutina propia se guarda también en una variable de módulo porque `getDay`
   es una función suelta a la que llaman una docena de sitios sin pasar por
   React. El estado de React en `App` existe para que la interfaz se repinte al
   editarla; la variable es la que leen las funciones puras. Las dos se
   escriben juntas en `aplicarRutina`: **si alguna vez solo se actualiza una,
   la app pinta una rutina y calcula con la otra.**

   Al crear la rutina propia (`materializarRutina`) se absorben las
   sustituciones y el orden personalizado, que hasta ahora eran parches por
   POSICIÓN sobre una constante — la causa del fallo del Día 4 el 12/12. Una
   vez absorbidos se borran: dentro de una rutina propia, sustituir un
   ejercicio es editarla, no taparla. */
let RUTINA_PROPIA = (() => {
  try {
    const raw = JSON.parse(localStorage.getItem(K_ROUTINE) || "null");
    /* `days: []` es una rutina propia VACÍA, no la ausencia de rutina: el
       usuario la borró y no debe reaparecer la de por defecto. Por eso se
       comprueba que `days` sea un array y no que tenga elementos. */
    return raw && Array.isArray(raw.days) ? raw : null;
  } catch {
    return null;
  }
})();

const routineDays = () => (RUTINA_PROPIA ? RUTINA_PROPIA.days : DAYS);
const tieneRutinaPropia = () => !!RUTINA_PROPIA;
const sinRutina = () => !!RUTINA_PROPIA && !RUTINA_PROPIA.days.length;

/* El reparto semanal también va dentro de la rutina. Si no fuera así, una
   rutina de 3 días seguiría repartiéndose con `DEFAULT_WEEK`, que asigna d1..d5
   de lunes a sábado: el calendario pediría días que no existen y la pestaña
   Dieta calcularía mal qué día es de entreno. */
const routineWeek = () => {
  const w = RUTINA_PROPIA && RUTINA_PROPIA.week;
  if (!Array.isArray(w) || w.length !== 7) return DEFAULT_WEEK;
  const ids = new Set(routineDays().map((d) => d.id));
  // Un hueco que apunte a un día inexistente se trata como descanso.
  return w.map((id) => (id && ids.has(id) ? id : null));
};

function aplicarRutina(rutina) {
  RUTINA_PROPIA = rutina && Array.isArray(rutina.days) ? rutina : null;
}

/* Crea la rutina propia a partir de la de por defecto, absorbiendo las
   sustituciones y el orden personalizado. No pasa por `getEffectiveDay`
   justamente porque esa función cortocircuita cuando ya hay rutina propia. */
function materializarRutina(swaps, customExercises, order) {
  const all = mergeExercises(customExercises);
  const days = DAYS.map((day) => {
    let slots = day.slots.map((slot, i) => {
      const exId = swaps && swaps[swapKey(day.id, i)];
      return exId && exId !== slot.ex && all[exId] ? { ...slot, ex: exId } : { ...slot };
    });
    const perm = validOrder(order && order[day.id], slots.length);
    if (perm) slots = perm.map((oi) => slots[oi]);
    return { ...day, slots };
  });
  return { days, week: [...DEFAULT_WEEK] };
}

const getDay = (id) => routineDays().find((d) => d.id === id) || null;

/* --- SUSTITUCIONES DE EJERCICIO ---------------------------------------------
   DAYS no se toca. Las sustituciones viven aparte (hipertrofia:swaps:v1,
   clave `${dayId}:${index}` → exerciseId) y se aplican solo sobre el campo
   `ex` de cada slot al leerlo. Todo lo demás del slot (series, reps, RIR,
   descanso) sigue viniendo de DAYS tal cual. */
const swapKey = (dayId, index) => `${dayId}:${index}`;

/* El orden personalizado (hipertrofia:order:v1, dayId → permutación de los
   índices originales) se aplica DESPUÉS de las sustituciones, nunca antes:
   así cada slot se lleva su sustitución consigo al moverse. Si la permutación
   no cuadra con los slots que hay ahora (porque la rutina cambió de tamaño),
   se descarta entera en vez de mostrar algo a medias — el fallo que daban las
   sustituciones viejas cuando se reescribió la rutina. */
function validOrder(order, n) {
  if (!Array.isArray(order) || order.length !== n) return null;
  const visto = new Set();
  for (const i of order) {
    if (!Number.isInteger(i) || i < 0 || i >= n || visto.has(i)) return null;
    visto.add(i);
  }
  return order;
}

/* Cada slot devuelto lleva `oi`, su índice ORIGINAL en DAYS. Las
   sustituciones se guardan contra ese índice, no contra la posición en la
   que se muestra, así que reordenar no las descoloca. */
function getEffectiveDay(dayId, swaps, customExercises, order) {
  const day = getDay(dayId);
  if (!day) return day;
  /* Con rutina propia, las sustituciones y el orden ya están incorporados en
     ella: volver a aplicarlos encima los duplicaría. `oi` se mantiene porque
     media interfaz lo usa para identificar el slot. */
  if (tieneRutinaPropia()) return { ...day, slots: day.slots.map((sl, i) => ({ ...sl, oi: i })) };
  const all = mergeExercises(customExercises);
  let changed = false;

  let slots = day.slots.map((slot, i) => {
    const exId = swaps && swaps[swapKey(dayId, i)];
    if (exId && exId !== slot.ex && all[exId]) {
      changed = true;
      return { ...slot, ex: exId, oi: i };
    }
    return { ...slot, oi: i };
  });

  const perm = validOrder(order && order[dayId], slots.length);
  if (perm) {
    slots = perm.map((oi) => slots[oi]);
    changed = true;
  }
  return changed ? { ...day, slots } : { ...day, slots };
}

/* --- MINIATURA ------------------------------------------------------------- */
function thumbUrl(videos, exId) {
  const v = videos[exId]?.videoId;
  return v ? `https://img.youtube.com/vi/${v}/mqdefault.jpg` : null;
}

/* --- PROGRESO DE UNA FECHA -------------------------------------------------- */

/* Busca lo registrado de un ejercicio en una fecha. **Por fecha y ejercicio, NO
   por rango de repeticiones.** Antes la clave era `fecha:ejercicio:min-max` y
   los tres sitios que leen el historial filtraban por el rango del slot: al
   cambiar el rango de un ejercicio en `DAYS` (algo que pasa cada vez que el
   usuario reescribe la rutina), las cargas ya guardadas dejaban de encontrarse
   y la rutina las mostraba como "(-)". Los datos seguían en localStorage, solo
   se habían vuelto invisibles. El rango se sigue guardando dentro de la entrada
   porque `getProgression` lo usa; lo que no puede es formar parte de la clave.
   Si por el fallo quedaron dos entradas del mismo día y ejercicio con rangos
   distintos, devuelve la más completa en vez de la primera. */
function findDayEntry(list, dateISO) {
  const delDia = (list || []).filter((h) => h.date === dateISO);
  if (delDia.length < 2) return delDia[0];
  const utiles = (h) => (h.sets || []).filter((x) => x.reps > 0).length;
  return delDia.reduce((a, b) => (utiles(b) > utiles(a) ? b : a));
}

function slotProgress(log, slot, dateISO) {
  const list = log[slot.ex] || [];
  const rec = findDayEntry(list, dateISO);
  const done = rec ? rec.sets.filter((s) => s.reps > 0).length : 0;
  const weights = rec ? rec.sets.map((s) => s.weight) : [];
  return { done, total: slot.sets, complete: done >= slot.sets, weights };
}
function dayProgress(log, day, dateISO) {
  if (!day) return { done: 0, total: 0, pct: 0 };
  let done = 0,
    total = 0;
  day.slots.forEach((s) => {
    const p = slotProgress(log, s, dateISO);
    done += Math.min(p.done, p.total);
    total += p.total;
  });
  return { done, total, pct: total ? Math.round((done / total) * 100) : 0 };
}

/* ============================================================================
   7. COMPONENTES BASE
   ========================================================================== */
const Label = ({ children, style }) => (
  <div
    className="uppercase"
    style={{ fontSize: 10, letterSpacing: "0.14em", color: C.dim, fontWeight: 600, ...style }}
  >
    {children}
  </div>
);

function Panel({ children, style, onClick }) {
  return (
    <div
      onClick={onClick}
      style={{
        background: C.panel,
        border: `1px solid ${C.line}`,
        borderRadius: 18,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

function Btn({ children, onClick, variant = "solid", disabled, style }) {
  const base = {
    width: "100%",
    borderRadius: 14,
    padding: "15px 18px",
    fontSize: 14,
    fontWeight: 700,
    letterSpacing: "0.06em",
    textTransform: "uppercase",
    border: "1px solid transparent",
    cursor: disabled ? "not-allowed" : "pointer",
    opacity: disabled ? 0.4 : 1,
    transition: "transform .12s ease, background .15s ease",
    fontFamily: FONT,
  };
  const variants = {
    solid: { background: C.chalk, color: C.ink },
    signal: { background: C.signal, color: C.onAccent },
    brand: { background: C.brand, color: C.onAccent },
    diet: { background: C.dietAccent, color: C.onAccent },
    ghost: { background: "transparent", color: C.chalk, border: `1px solid ${C.line2}` },
    quiet: { background: C.panel2, color: C.muted, border: `1px solid ${C.line}` },
    danger: { background: C.muscle, color: C.onAccent },
  };
  return (
    <button
      onClick={disabled ? undefined : onClick}
      disabled={disabled}
      style={{ ...base, ...variants[variant], ...style }}
      onMouseDown={(e) => (e.currentTarget.style.transform = "scale(0.985)")}
      onMouseUp={(e) => (e.currentTarget.style.transform = "scale(1)")}
      onMouseLeave={(e) => (e.currentTarget.style.transform = "scale(1)")}
    >
      {children}
    </button>
  );
}

function Stepper({ value, onChange, step = 1, decimals = 0, compact = false }) {
  const dec = () => onChange(Math.max(0, +(Number(value || 0) - step).toFixed(decimals)));
  const inc = () => onChange(+(Number(value || 0) + step).toFixed(decimals));
  const bw = compact ? 40 : 46;
  const btn = {
    width: bw,
    height: 48,
    flexShrink: 0,
    background: C.panel2,
    border: `1px solid ${C.line}`,
    color: C.chalk,
    fontSize: 21,
    fontWeight: 400,
    lineHeight: 1,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: 0,
    boxSizing: "border-box",
    fontFamily: FONT,
  };
  return (
    <div style={{ display: "flex", alignItems: "stretch", width: "100%", minWidth: 0 }}>
      <button onClick={dec} style={{ ...btn, borderRadius: "12px 0 0 12px" }} aria-label="restar">
        −
      </button>
      <input
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value.replace(",", "."))}
        inputMode="decimal"
        placeholder="0"
        style={{
          flex: "1 1 0",
          width: "100%",
          minWidth: 0,
          textAlign: "center",
          background: C.panel2,
          border: `1px solid ${C.line}`,
          borderLeft: "none",
          borderRight: "none",
          color: C.chalk,
          fontSize: 18,
          fontWeight: 700,
          fontVariantNumeric: "tabular-nums",
          outline: "none",
          padding: "0 2px",
          boxSizing: "border-box",
          fontFamily: FONT,
        }}
      />
      <button onClick={inc} style={{ ...btn, borderRadius: "0 12px 12px 0" }} aria-label="sumar">
        +
      </button>
    </div>
  );
}

/* ============================================================================
   8. VÍDEO
   ========================================================================== */
function VideoBlock({ exerciseId, videos, onSetVideo }) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const cfg = videos[exerciseId] || {};
  const id = cfg.videoId;

  if (id && open) {
    return (
      <div>
        <div
          style={{
            position: "relative",
            paddingTop: "56.25%",
            borderRadius: 14,
            overflow: "hidden",
            background: "#000", // letterbox del vídeo: negro en ambos temas
            border: `1px solid ${C.line}`,
          }}
        >
          <iframe
            title="Vídeo del ejercicio"
            src={`https://www.youtube.com/embed/${id}`}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: 0 }}
          />
        </div>
        <button
          onClick={() => setOpen(false)}
          style={{ marginTop: 8, background: "none", border: "none", color: C.muted, fontSize: 12, cursor: "pointer", fontFamily: FONT }}
        >
          Ocultar vídeo
        </button>
      </div>
    );
  }

  if (id) {
    return (
      <Btn variant="ghost" onClick={() => setOpen(true)}>
        ▶ Ver vídeo
      </Btn>
    );
  }

  return (
    <div style={{ background: C.panel2, border: `1px dashed ${C.line2}`, borderRadius: 14, padding: 16 }}>
      {!editing ? (
        <>
          <Label>Vídeo no configurado</Label>
          <p style={{ color: C.muted, fontSize: 13, margin: "8px 0 12px", lineHeight: 1.5 }}>
            No se han inventado enlaces. Pega el enlace de YouTube que quieras usar y quedará guardado para
            este ejercicio.
          </p>
          <Btn variant="quiet" onClick={() => setEditing(true)}>
            Añadir vídeo
          </Btn>
        </>
      ) : (
        <>
          <Label>Enlace o ID de YouTube</Label>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="https://youtube.com/watch?v=..."
            style={{
              width: "100%",
              marginTop: 8,
              marginBottom: 10,
              background: C.ink,
              border: `1px solid ${C.line}`,
              borderRadius: 10,
              padding: "12px 14px",
              color: C.chalk,
              fontSize: 14,
              outline: "none",
              fontFamily: FONT,
            }}
          />
          <div className="flex gap-2">
            <Btn
              onClick={() => {
                const vid = parseVideoId(draft);
                if (vid) onSetVideo(exerciseId, vid);
                setEditing(false);
                setDraft("");
              }}
            >
              Guardar
            </Btn>
            <Btn variant="quiet" onClick={() => setEditing(false)}>
              Cancelar
            </Btn>
          </div>
        </>
      )}
    </div>
  );
}

/* ============================================================================
   8b. ILUSTRACIÓN DEL EJERCICIO (animación, dos poses o miniatura)
   ========================================================================== */
function ExerciseMedia({ exerciseId, videos, media, size = 62, radius = 12, contain = false, hideIfEmpty = false }) {
  const candidates = useMemo(() => mediaCandidates(exerciseId, videos, media), [exerciseId, videos, media]);
  const [i, setI] = useState(0);
  const [pose, setPose] = useState(0);
  const cur = candidates[i];

  useEffect(() => setI(0), [exerciseId, media]);

  const reduced =
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (!cur || cur.type !== "poses" || reduced) return;
    const t = setInterval(() => setPose((p) => 1 - p), POSE_INTERVAL);
    return () => clearInterval(t);
  }, [cur, reduced]);

  const pct = typeof size === "string";
  const box = {
    width: size,
    height: pct ? "auto" : size,
    aspectRatio: pct ? "4 / 3" : undefined,
    flexShrink: 0,
    borderRadius: radius,
    overflow: "hidden",
    background: C.panel2,
    border: `1px solid ${C.line}`,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  };

  if (!cur) {
    if (hideIfEmpty) return null;
    return (
      <div style={box}>
        <svg width={pct ? 34 : size * 0.4} height={pct ? 34 : size * 0.4} viewBox="0 0 24 24" fill="none">
          <path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10" stroke={C.dim} strokeWidth="2" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  /* Las poses vienen ya recortadas al dibujo y con fondo transparente, así
     que NUNCA se recortan más: con "cover" en una caja que no sea cuadrada
     (la ficha del ejercicio es 4/3) el muñeco perdía cabeza y pies. Las
     animaciones y las miniaturas de YouTube sí siguen con "cover". */
  const ajuste = cur.type === "poses" ? "contain" : contain ? "contain" : "cover";
  const fit = { width: "100%", height: "100%", objectFit: ajuste, display: "block" };
  const next = () => setI((n) => n + 1);

  if (cur.type === "poses") {
    return (
      <div style={box}>
        {cur.src.map((src, k) => (
          <img
            key={src}
            src={src}
            alt=""
            onError={k === 0 ? next : undefined}
            style={{
              ...fit,
              position: "absolute",
              inset: 0,
              opacity: reduced ? (k === 1 ? 1 : 0) : pose === k ? 1 : 0,
              transition: "opacity .28s ease",
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <div style={box}>
      <img src={cur.src} alt="" onError={next} style={fit} />
    </div>
  );
}

/* ============================================================================
   9. FICHA TÉCNICA DEL EJERCICIO
   ========================================================================== */
function ExerciseSheet({ slot, videos, media, onSetVideo, history, onClose, initialTab = "tecnica", customExercises }) {
  const ex = getExercise(slot.ex, customExercises);
  const [tab, setTab] = useState(initialTab);
  const prog = getProgression(history, slot.repRange);
  useSwipeBack(onClose);

  const Section = ({ title, children }) => (
    <div style={{ marginBottom: 22 }}>
      <Label style={{ marginBottom: 10 }}>{title}</Label>
      {children}
    </div>
  );
  const List = ({ items, marker = "—" }) => (
    <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
      {items.map((t, i) => (
        <li key={i} className="flex gap-3" style={{ marginBottom: 8, alignItems: "baseline" }}>
          <span style={{ color: C.dim, fontSize: 11, flexShrink: 0 }}>{marker}</span>
          <span style={{ color: C.chalk, fontSize: 14, lineHeight: 1.55, opacity: 0.9 }}>{t}</span>
        </li>
      ))}
    </ul>
  );

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: C.scrim,
        zIndex: 60,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 520,
          maxHeight: "92vh",
          overflowY: "auto",
          background: C.ink,
          borderTop: `1px solid ${C.line2}`,
          borderRadius: "22px 22px 0 0",
          padding: "10px 20px 40px",
          paddingBottom: "calc(40px + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div
          style={{ width: 40, height: 4, background: C.line2, borderRadius: 4, margin: "6px auto 18px" }}
        />
        <Label>{ex.muscleGroup}</Label>
        <h2 style={{ fontSize: 24, fontWeight: 800, color: C.chalk, margin: "6px 0 4px", letterSpacing: "-0.02em", lineHeight: 1.15 }}>
          {ex.name}
        </h2>
        {ex.howTo && (
          <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.55, margin: "0 0 18px" }}>{ex.howTo}</p>
        )}

        <div style={{ marginBottom: 14 }}>
          <ExerciseMedia
            exerciseId={ex.id}
            videos={videos}
            media={media}
            size="100%"
            radius={16}
            contain
            hideIfEmpty
          />
        </div>

        <div style={{ marginBottom: 20 }}>
          <VideoBlock exerciseId={ex.id} videos={videos} onSetVideo={onSetVideo} />
        </div>

        <div className="flex gap-2" style={{ marginBottom: 22 }}>
          {[
            ["tecnica", "Técnica"],
            ["errores", "Errores"],
            ["historial", "Historial"],
          ].map(([k, l]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              style={{
                flex: 1,
                padding: "10px 0",
                borderRadius: 10,
                fontSize: 12,
                fontWeight: 700,
                letterSpacing: "0.05em",
                textTransform: "uppercase",
                cursor: "pointer",
                background: tab === k ? C.chalk : "transparent",
                color: tab === k ? C.ink : C.muted,
                border: `1px solid ${tab === k ? C.chalk : C.line}`,
                fontFamily: FONT,
              }}
            >
              {l}
            </button>
          ))}
        </div>

        {tab === "tecnica" && (
          <>
            {(ex.primary.length > 0 || ex.secondary.length > 0) && (
              <Section title="Músculos principales">
                <List items={ex.primary} marker="●" />
                {ex.secondary.length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    <Label style={{ marginBottom: 8 }}>Secundarios</Label>
                    <List items={ex.secondary} marker="○" />
                  </div>
                )}
              </Section>
            )}
            {ex.setup.length > 0 && (
              <Section title="Posición inicial">
                <List items={ex.setup} />
              </Section>
            )}
            {ex.execution.length > 0 && (
              <Section title="Ejecución">
                <ol style={{ margin: 0, paddingLeft: 0, listStyle: "none" }}>
                  {ex.execution.map((t, i) => (
                    <li key={i} className="flex gap-3" style={{ marginBottom: 10 }}>
                      <span
                        style={{
                          color: C.dim,
                          fontSize: 11,
                          fontWeight: 700,
                          fontVariantNumeric: "tabular-nums",
                          paddingTop: 3,
                        }}
                      >
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span style={{ color: C.chalk, fontSize: 14, lineHeight: 1.55, opacity: 0.9 }}>{t}</span>
                    </li>
                  ))}
                </ol>
              </Section>
            )}
            {ex.cues.length > 0 && (
              <Section title="Cues">
                <div className="flex flex-wrap gap-2">
                  {ex.cues.map((c, i) => (
                    <span
                      key={i}
                      style={{
                        background: C.panel2,
                        border: `1px solid ${C.line}`,
                        borderRadius: 999,
                        padding: "8px 14px",
                        fontSize: 13,
                        color: C.chalk,
                        opacity: 0.9,
                      }}
                    >
                      {c}
                    </span>
                  ))}
                </div>
              </Section>
            )}
            {ex.alternatives.length > 0 && (
              <Section title="Si no puedes hacerlo">
                <List items={ex.alternatives} marker="↳" />
              </Section>
            )}
            {!ex.primary.length &&
              !ex.setup.length &&
              !ex.execution.length &&
              !ex.cues.length &&
              !ex.alternatives.length && (
                <div style={{ color: C.muted, fontSize: 13, lineHeight: 1.6 }}>
                  Ejercicio propio sin ficha técnica detallada.
                </div>
              )}
          </>
        )}

        {tab === "errores" && (
          <Section title="Errores frecuentes">
            {ex.mistakes.length > 0 ? (
              ex.mistakes.map((m, i) => (
                <div
                  key={i}
                  className="flex gap-3"
                  style={{
                    background: C.panel,
                    border: `1px solid ${C.line}`,
                    borderRadius: 12,
                    padding: "13px 15px",
                    marginBottom: 9,
                  }}
                >
                  <span style={{ color: C.signal, fontSize: 13, fontWeight: 700 }}>✕</span>
                  <span style={{ color: C.chalk, fontSize: 14, lineHeight: 1.5, opacity: 0.9 }}>{m}</span>
                </div>
              ))
            ) : (
              <div style={{ color: C.muted, fontSize: 13, lineHeight: 1.6 }}>Sin errores frecuentes registrados.</div>
            )}
          </Section>
        )}

        {tab === "historial" && (
          <div>
            <ProgressionCard prog={prog} />
            <div style={{ height: 18 }} />
            <HistoryBody history={history} />
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   10. TARJETA DE PROGRESIÓN
   ========================================================================== */
function ProgressionCard({ prog, compact }) {
  const isUp = prog.code === "up";
  return (
    <div
      style={{
        background: isUp ? C.signalDim : C.panel2,
        border: `1px solid ${isUp ? C.signal : C.line}`,
        borderRadius: 14,
        padding: compact ? "12px 14px" : "16px 18px",
      }}
    >
      <div
        style={{
          color: isUp ? C.signal : C.chalk,
          fontSize: compact ? 12 : 13,
          fontWeight: 800,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          lineHeight: 1.3,
        }}
      >
        {prog.title}
      </div>
      <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.5, margin: "6px 0 0" }}>{prog.detail}</p>
    </div>
  );
}

/* ============================================================================
   11. HISTORIAL + GRÁFICA
   ========================================================================== */
function Chart({ data, metric, color = C.signal }) {
  if (data.length < 2) return null;
  const W = 320,
    H = 110,
    P = 10;
  const vals = data.map((d) => d[metric]);
  const min = Math.min(...vals),
    max = Math.max(...vals);
  const span = max - min || 1;
  const pts = data.map((d, i) => {
    const x = P + (i * (W - 2 * P)) / (data.length - 1);
    const y = H - P - ((d[metric] - min) / span) * (H - 2 * P);
    return [x, y];
  });
  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(" ");
  const area = `${path} L${pts[pts.length - 1][0].toFixed(1)},${H} L${pts[0][0].toFixed(1)},${H} Z`;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: 110, display: "block" }}>
      <path d={area} fill={color} opacity="0.08" />
      <path d={path} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((p, i) => (
        <circle key={i} cx={p[0]} cy={p[1]} r="3" fill={C.ink} stroke={color} strokeWidth="2" />
      ))}
    </svg>
  );
}

function HistoryBody({ history }) {
  const [metric, setMetric] = useState("weight");
  const chartData = useMemo(
    () =>
      [...history]
        .reverse()
        .slice(-10)
        .map((h) => {
          const sets = h.sets.filter((s) => Number(s.reps) > 0);
          const weight = Math.max(0, ...h.sets.map((s) => Number(s.weight) || 0));
          const reps = sets.reduce((a, s) => a + Number(s.reps), 0);
          const volume = sets.reduce((a, s) => a + Number(s.weight || 0) * Number(s.reps || 0), 0);
          return { date: h.date, weight, reps, volume };
        }),
    [history]
  );

  if (!history.length)
    return (
      <div style={{ color: C.muted, fontSize: 14, padding: "24px 0", textAlign: "center" }}>
        Sin sesiones registradas. Guarda tu primera serie y aparecerá aquí.
      </div>
    );

  return (
    <div>
      <div className="flex gap-2" style={{ marginBottom: 12 }}>
        {[
          ["weight", "Peso"],
          ["reps", "Reps"],
          ["volume", "Volumen"],
        ].map(([k, l]) => (
          <button
            key={k}
            onClick={() => setMetric(k)}
            style={{
              padding: "6px 12px",
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 700,
              letterSpacing: "0.06em",
              textTransform: "uppercase",
              cursor: "pointer",
              background: metric === k ? C.panel2 : "transparent",
              color: metric === k ? C.chalk : C.dim,
              border: `1px solid ${metric === k ? C.line2 : C.line}`,
              fontFamily: FONT,
            }}
          >
            {l}
          </button>
        ))}
      </div>
      <div style={{ background: C.panel, border: `1px solid ${C.line}`, borderRadius: 14, padding: "14px 6px 6px" }}>
        <Chart data={chartData} metric={metric} />
      </div>
      <div style={{ marginTop: 14 }}>
        {history.slice(0, 12).map((h) => {
          const weight = Math.max(0, ...h.sets.map((s) => Number(s.weight) || 0));
          return (
            <div
              key={h.id}
              className="flex items-center justify-between"
              style={{ padding: "13px 2px", borderBottom: `1px solid ${C.line}` }}
            >
              <div className="flex items-baseline gap-3">
                <span style={{ color: C.dim, fontSize: 12, fontVariantNumeric: "tabular-nums", width: 42 }}>
                  {fmtDate(h.date)}
                </span>
                <span style={{ color: C.chalk, fontSize: 15, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                  {weight ? `${weight} kg` : "—"}
                </span>
              </div>
              <span style={{ color: C.muted, fontSize: 14, fontVariantNumeric: "tabular-nums" }}>
                {h.sets.map((s) => s.reps || "–").join(" / ")}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ============================================================================
   12. TEMPORIZADOR DE DESCANSO
   ========================================================================== */
function RestTimer({ seconds, onClose }) {
  const [left, setLeft] = useState(seconds);
  const [total, setTotal] = useState(seconds);
  const [done, setDone] = useState(false);
  const ref = useRef(null);

  const endRef = useRef(Date.now() + seconds * 1000);

  useEffect(() => {
    ref.current = setInterval(() => {
      setLeft(() => {
        const l = Math.round((endRef.current - Date.now()) / 1000);
        if (l <= 0) {
          clearInterval(ref.current);
          setDone(true);
          try {
            const ctx = new (window.AudioContext || window.webkitAudioContext)();
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.connect(g);
            g.connect(ctx.destination);
            o.frequency.value = 660;
            g.gain.setValueAtTime(0.0001, ctx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.6);
            o.start();
            o.stop(ctx.currentTime + 0.65);
          } catch {}
          return 0;
        }
        return l;
      });
    }, 500);
    return () => clearInterval(ref.current);
  }, []);

  useEffect(() => {
    let lock;
    (async () => {
      try {
        lock = await navigator.wakeLock.request("screen");
      } catch {}
    })();
    return () => {
      try {
        lock && lock.release();
      } catch {}
    };
  }, []);

  const adjust = (d) => {
    endRef.current += d * 1000;
    setLeft((l) => Math.max(0, l + d));
    setTotal((t) => Math.max(1, t + d));
    if (done && d > 0) setDone(false);
  };
  const pct = done ? 0 : Math.max(0, Math.min(1, left / total));

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: C.scrim,
        zIndex: 70,
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
        padding: 24,
      }}
    >
      <Label style={{ color: done ? C.signal : C.dim }}>{done ? "Descanso terminado" : "Descanso"}</Label>
      <div
        style={{
          fontSize: 78,
          fontWeight: 200,
          color: done ? C.signal : C.chalk,
          fontVariantNumeric: "tabular-nums",
          letterSpacing: "-0.03em",
          margin: "10px 0 6px",
          lineHeight: 1,
        }}
      >
        {mmss(left)}
      </div>
      <div style={{ width: 220, height: 2, background: C.line, borderRadius: 2, marginBottom: 34 }}>
        <div
          style={{
            width: `${pct * 100}%`,
            height: "100%",
            background: C.signal,
            borderRadius: 2,
            transition: "width 1s linear",
          }}
        />
      </div>
      <div className="flex gap-3" style={{ width: "100%", maxWidth: 300, marginBottom: 12 }}>
        <Btn variant="ghost" onClick={() => adjust(-30)}>
          −30 s
        </Btn>
        <Btn variant="ghost" onClick={() => adjust(30)}>
          +30 s
        </Btn>
      </div>
      <div style={{ width: "100%", maxWidth: 300 }}>
        <Btn onClick={onClose}>{done ? "Continuar" : "Omitir"}</Btn>
      </div>
    </div>
  );
}

/* ============================================================================
   13. CALENTAMIENTO
   ========================================================================== */
function WarmupCard({ group, state, onChange }) {
  const [open, setOpen] = useState(false);
  const rows = state?.rows || [{ weight: "", reps: "" }];
  const set = (i, k, v) => {
    const next = rows.map((r, j) => (i === j ? { ...r, [k]: v } : r));
    onChange({ ...state, rows: next });
  };
  return (
    <Panel style={{ marginBottom: 14, background: C.panel, borderStyle: "dashed" }}>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center justify-between w-full"
        style={{ background: "none", border: "none", padding: "15px 17px", cursor: "pointer", fontFamily: FONT }}
      >
        <div className="flex items-center gap-3">
          <span style={{ fontSize: 15 }}>◐</span>
          <div style={{ textAlign: "left" }}>
            <Label>Calentamiento · {group}</Label>
            <div style={{ color: C.muted, fontSize: 12, marginTop: 3 }}>No cuenta como serie efectiva</div>
          </div>
        </div>
        <span style={{ color: C.dim, fontSize: 12 }}>{open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div style={{ padding: "0 17px 17px" }}>
          <ul style={{ margin: "0 0 14px", padding: 0, listStyle: "none" }}>
            {(WARMUP[group] || []).map((t, i) => (
              <li key={i} className="flex gap-2" style={{ marginBottom: 6 }}>
                <span style={{ color: C.dim, fontSize: 11 }}>—</span>
                <span style={{ color: C.chalk, opacity: 0.85, fontSize: 13, lineHeight: 1.5 }}>{t}</span>
              </li>
            ))}
          </ul>
          <Label style={{ marginBottom: 8 }}>Series de aproximación</Label>
          {rows.map((r, i) => (
            <div key={i} style={{ display: "flex", gap: 10, marginBottom: 8 }}>
              <div style={{ flex: "1 1 0", minWidth: 0 }}>
                <Label style={{ marginBottom: 5 }}>Peso kg</Label>
                <Stepper value={r.weight} onChange={(v) => set(i, "weight", v)} step={2.5} decimals={1} compact />
              </div>
              <div style={{ flex: "1 1 0", minWidth: 0 }}>
                <Label style={{ marginBottom: 5 }}>Reps</Label>
                <Stepper value={r.reps} onChange={(v) => set(i, "reps", v)} step={1} compact />
              </div>
            </div>
          ))}
          <button
            onClick={() => onChange({ ...state, rows: [...rows, { weight: "", reps: "" }] })}
            style={{ background: "none", border: "none", color: C.muted, fontSize: 12, cursor: "pointer", fontFamily: FONT, padding: 0 }}
          >
            + Añadir serie de aproximación
          </button>
        </div>
      )}
    </Panel>
  );
}

/* --- Gesto: deslizar desde el borde izquierdo para volver atrás --------------- */
function useSwipeBack(onBack) {
  useEffect(() => {
    let x0 = null,
      y0 = null,
      t0 = 0;
    const start = (e) => {
      const t = e.touches[0];
      if (t.clientX > 44) {
        x0 = null;
        return;
      }
      x0 = t.clientX;
      y0 = t.clientY;
      t0 = Date.now();
    };
    const end = (e) => {
      if (x0 === null) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - x0;
      const dy = Math.abs(t.clientY - y0);
      if (dx > 70 && dy < 60 && Date.now() - t0 < 700) onBack();
      x0 = null;
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchend", end, { passive: true });
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchend", end);
    };
  }, [onBack]);
}

/* ============================================================================
   14. PANTALLA DE ENTRENAMIENTO
   ========================================================================== */
function WorkoutScreen({ day, session, setSession, log, saveSet, videos, media, onSetVideo, onExit, openSheet, customExercises }) {
  const [idx, setIdx] = useState(session.currentIndex || 0);
  useEffect(() => {
    if (typeof session.jumpTo === "number") {
      setIdx(session.jumpTo);
      setSession((s) => ({ ...s, jumpTo: null }));
      window.scrollTo({ top: 0 });
    }
  }, [session.jumpTo]);
  const [rest, setRest] = useState(null);
  const slot = day.slots[idx];
  const ex = getExercise(slot.ex, customExercises);
  const key = `${idx}:${slot.ex}`;
  const entry = session.entries[key] || { sets: [], warmup: null };
  const history = log[slot.ex] || [];
  const prog = getProgression(history, slot.repRange);

  /* El calentamiento sale la PRIMERA vez que aparece ese grupo en el día, no
     cada vez que cambia: con el orden personalizado se puede volver a un
     grupo ya calentado (pecho → hombro → pecho) y no tiene sentido repetirlo. */
  const startsGroup =
    day.slots.findIndex((sl) => getExercise(sl.ex, customExercises).muscleGroup === ex.muscleGroup) === idx;

  useEffect(() => {
    setSession((s) => ({ ...s, currentIndex: idx }));
  }, [idx]);

  const goBack = useCallback(() => {
    if (rest !== null) return;
    if (idx > 0) {
      setIdx(idx - 1);
      window.scrollTo({ top: 0 });
    } else {
      onExit();
    }
  }, [idx, rest, onExit]);
  useSwipeBack(goBack);

  /* Las series que se VEN. La sesión en curso (`entry.sets`) puede estar vacía
     aunque haya datos: al volver a un ejercicio ya entrenado en otro momento
     —otro día, o después de que la app se recargara— la sesión no los tiene y
     se rellenan desde el historial. */
  const sets = useMemo(() => {
    const arr = [...(entry.sets || [])];
    if (!arr.length) {
      const rec = findDayEntry(log[slot.ex], session.date);
      if (rec)
        rec.sets.forEach((r) =>
          arr.push({ weight: r.weight || "", reps: r.reps || "", rir: r.rir ?? "", saved: true })
        );
    }
    while (arr.length < slot.sets) arr.push({ weight: "", reps: "", rir: "", saved: false });
    return arr.slice(0, slot.sets);
  }, [entry.sets, slot.sets, slot.ex, session.date, log]);

  /* Parte de `sets` (lo que se ve), NO de `s.entries[key]` en crudo.

     Si no, al tocar cualquier campo de un ejercicio cuyas series venían del
     historial, la sesión no tenía entrada, se construía un array de series
     VACÍAS y solo se escribía la tocada: las otras se borraban de la pantalla
     y la editada se quedaba sin repeticiones, con "Guardar serie" bloqueado.
     Pulsar "Editar" en una serie guardada vaciaba las tres. Detectado con el
     navegador, pulsando los botones; leyendo el código no saltaba a la vista. */
  const updateSet = (i, field, value) => {
    setSession((s) => {
      const e = s.entries[key] || { sets: [] };
      const base = e.sets && e.sets.length ? e.sets : sets;
      const next = [...base];
      while (next.length < slot.sets) next.push({ weight: "", reps: "", rir: "", saved: false });
      next[i] = { ...next[i], [field]: value };
      return { ...s, entries: { ...s.entries, [key]: { ...e, sets: next } } };
    });
  };

  const savedCount = sets.filter((s) => s.saved).length;

  const onSaveSet = (i) => {
    const s = sets[i];
    if (!s.reps) return;
    const nextSets = sets.map((x, j) => (j === i ? { ...x, saved: true } : x));
    setSession((prev) => ({
      ...prev,
      entries: { ...prev.entries, [key]: { ...entry, sets: nextSets } },
    }));
    saveSet(slot, nextSets, session.date);
    setRest(slot.rest);
  };

  const isLast = idx === day.slots.length - 1;

  return (
    <div style={{ paddingBottom: 40 }}>
      {rest !== null && <RestTimer seconds={rest} onClose={() => setRest(null)} />}

      <div
        style={{
          position: "sticky",
          top: 0,
          zIndex: 20,
          background: C.ink,
          borderBottom: `1px solid ${C.line}`,
          padding: "12px 18px",
          paddingTop: "calc(12px + env(safe-area-inset-top, 0px))",
        }}
      >
        <div className="flex items-center justify-between" style={{ marginBottom: 10 }}>
          <button
            onClick={onExit}
            style={{
              background: "none",
              border: "none",
              color: C.signal,
              fontSize: 14,
              fontWeight: 600,
              cursor: "pointer",
              padding: "4px 8px 4px 0",
              flexShrink: 0,
              fontFamily: FONT,
            }}
          >
            ← Salir
          </button>
          <Label
            style={{
              flex: "1 1 0",
              minWidth: 0,
              textAlign: "center",
              padding: "0 10px",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {day.title}
          </Label>
          <span
            style={{
              color: C.chalk,
              fontSize: 13,
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
              flexShrink: 0,
            }}
          >
            {idx + 1}/{day.slots.length}
          </span>
        </div>
        <div className="flex gap-1">
          {day.slots.map((_, i) => (
            <div
              key={i}
              onClick={() => setIdx(i)}
              style={{
                flex: 1,
                height: 3,
                borderRadius: 2,
                cursor: "pointer",
                background: i < idx ? C.muted : i === idx ? C.signal : C.line,
              }}
            />
          ))}
        </div>
      </div>

      <div style={{ padding: "20px 18px 0" }}>
        {startsGroup && (
          <WarmupCard
            group={ex.muscleGroup}
            state={entry.warmup}
            onChange={(w) =>
              setSession((s) => ({
                ...s,
                entries: { ...s.entries, [key]: { ...(s.entries[key] || { sets: [] }), warmup: w } },
              }))
            }
          />
        )}

        <Label>{ex.muscleGroup}</Label>
        <h1
          style={{
            fontSize: 27,
            fontWeight: 800,
            color: C.chalk,
            margin: "6px 0 14px",
            letterSpacing: "-0.025em",
            lineHeight: 1.1,
          }}
        >
          {ex.name}
        </h1>

        <div className="flex gap-2" style={{ marginBottom: 16 }}>
          {[
            [`${slot.repRange[0]}-${slot.repRange[1]}`, "reps"],
            [slot.rir.join(" / "), "rir"],
            [slot.restLabel, "descanso"],
          ].map(([v, l]) => (
            <div
              key={l}
              style={{
                flex: 1,
                background: C.panel,
                border: `1px solid ${C.line}`,
                borderRadius: 12,
                padding: "11px 8px",
                textAlign: "center",
              }}
            >
              <div style={{ color: C.chalk, fontSize: 15, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{v}</div>
              <Label style={{ marginTop: 3 }}>{l}</Label>
            </div>
          ))}
        </div>

        <div className="flex gap-2" style={{ marginBottom: 16 }}>
          <Btn variant="quiet" onClick={() => openSheet(slot)}>
            Ficha técnica
          </Btn>
        </div>

        <div style={{ marginBottom: 14 }}>
          <ExerciseMedia exerciseId={ex.id} videos={videos} media={media} size="100%" radius={16} contain hideIfEmpty />
        </div>

        <div style={{ marginBottom: 18 }}>
          <VideoBlock exerciseId={ex.id} videos={videos} onSetVideo={onSetVideo} />
        </div>

        <div style={{ marginBottom: 18 }}>
          <ProgressionCard prog={prog} compact />
        </div>

        {sets.map((s, i) => (
          <Panel
            key={i}
            style={{
              marginBottom: 12,
              padding: "15px 16px",
              borderColor: s.saved ? C.line2 : C.line,
              opacity: s.saved ? 0.72 : 1,
            }}
          >
            <div className="flex items-center justify-between" style={{ marginBottom: 12 }}>
              <div className="flex items-center gap-3">
                <Label style={{ color: s.saved ? C.ok : C.dim }}>Serie {i + 1}</Label>
                <span
                  style={{
                    fontSize: 10,
                    fontWeight: 700,
                    letterSpacing: "0.1em",
                    color: slot.rir[i] === 0 ? C.signal : C.dim,
                    border: `1px solid ${slot.rir[i] === 0 ? C.signal : C.line2}`,
                    borderRadius: 999,
                    padding: "3px 9px",
                  }}
                >
                  RIR {slot.rir[i]}
                </span>
              </div>
              {s.saved && <span style={{ color: C.ok, fontSize: 13 }}>✓</span>}
            </div>

            <div style={{ marginBottom: 10 }}>
              <Label style={{ marginBottom: 6 }}>Peso kg</Label>
              <Stepper value={s.weight} onChange={(v) => updateSet(i, "weight", v)} step={2.5} decimals={1} />
            </div>
            <div style={{ display: "flex", gap: 10, marginBottom: 14 }}>
              <div style={{ flex: "1 1 0", minWidth: 0 }}>
                <Label style={{ marginBottom: 6 }}>Reps</Label>
                <Stepper value={s.reps} onChange={(v) => updateSet(i, "reps", v)} step={1} compact />
              </div>
              <div style={{ flex: "1 1 0", minWidth: 0 }}>
                <Label style={{ marginBottom: 6 }}>RIR real</Label>
                <Stepper value={s.rir} onChange={(v) => updateSet(i, "rir", v)} step={1} compact />
              </div>
            </div>

            {!s.saved ? (
              <Btn onClick={() => onSaveSet(i)} disabled={!s.reps}>
                Guardar serie
              </Btn>
            ) : (
              <div className="flex gap-2">
                <Btn variant="quiet" onClick={() => setRest(slot.rest)}>
                  Iniciar descanso
                </Btn>
                <Btn variant="quiet" onClick={() => updateSet(i, "saved", false)}>
                  Editar
                </Btn>
              </div>
            )}
          </Panel>
        ))}

        <div style={{ marginTop: 22 }}>
          {isLast ? (
            <Btn variant="signal" onClick={onExit}>
              Terminar entrenamiento
            </Btn>
          ) : (
            <Btn
              variant={savedCount === slot.sets ? "signal" : "ghost"}
              onClick={() => {
                setIdx(idx + 1);
                window.scrollTo({ top: 0 });
              }}
            >
              Siguiente ejercicio →
            </Btn>
          )}
        </div>
        {idx > 0 && (
          <button
            onClick={() => {
              setIdx(idx - 1);
              window.scrollTo({ top: 0 });
            }}
            style={{
              width: "100%",
              background: "none",
              border: "none",
              color: C.dim,
              fontSize: 13,
              padding: "16px 0",
              cursor: "pointer",
              fontFamily: FONT,
            }}
          >
            ← Ejercicio anterior
          </button>
        )}
      </div>
    </div>
  );
}

/* ============================================================================
   15. INICIO
   ========================================================================== */
function HomeView({ log, schedule, swaps, order, customExercises, onGo, onStart }) {
  const today = todayISO();
  const week = weekOf(today);
  const dayId = dayIdFor(today, schedule);
  const day = getEffectiveDay(dayId, swaps, customExercises, order);
  const p = dayProgress(log, day, today);
  const st = day ? dayStats(day) : null;
  const totalSets = Object.values(log).reduce(
    (a, h) => a + h.reduce((b, e) => b + e.sets.length, 0),
    0
  );
  const trained = new Set(
    Object.values(log).flatMap((h) => h.map((e) => e.date))
  );
  const weekTrained = week.filter((d) => trained.has(d)).length;

  return (
    <div style={{ padding: "28px 18px 30px", paddingTop: "calc(28px + env(safe-area-inset-top, 0px))" }}>
      <Label>
        {fromISO(today).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}
      </Label>
      <h1 style={{ fontSize: 30, fontWeight: 800, color: C.chalk, margin: "8px 0 22px", letterSpacing: "-0.03em" }}>
        Hoy
      </h1>

      <Panel style={{ padding: 22, marginBottom: 16 }}>
        {day ? (
          <>
            <Label>{day.label}</Label>
            <h2
              style={{
                fontSize: 25,
                fontWeight: 800,
                color: C.chalk,
                margin: "8px 0 18px",
                letterSpacing: "-0.025em",
                lineHeight: 1.1,
              }}
            >
              {day.title}
            </h2>
            <div className="flex" style={{ marginBottom: 20 }}>
              {[
                [st.exercises, "ejercicios"],
                [st.sets, "series"],
                [`${st.minutes}′`, "estimado"],
              ].map(([v, l], i) => (
                <div key={l} style={{ flex: 1, borderLeft: i ? `1px solid ${C.line}` : "none", paddingLeft: i ? 14 : 0 }}>
                  <div style={{ color: C.chalk, fontSize: 21, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{v}</div>
                  <Label style={{ marginTop: 3 }}>{l}</Label>
                </div>
              ))}
            </div>
            {p.done > 0 && (
              <div style={{ marginBottom: 18 }}>
                <div className="flex justify-between" style={{ marginBottom: 7 }}>
                  <Label>Progreso</Label>
                  <span style={{ color: C.signal, fontSize: 11, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                    {p.done}/{p.total}
                  </span>
                </div>
                <div style={{ height: 4, background: C.line, borderRadius: 2 }}>
                  <div style={{ width: `${p.pct}%`, height: "100%", background: C.signal, borderRadius: 2 }} />
                </div>
              </div>
            )}
            {day.note && <div style={{ color: C.dim, fontSize: 12, marginBottom: 16 }}>· {day.note}</div>}
            <Btn variant="brand" onClick={() => onStart(day.id, today)}>
              {p.done > 0 ? "Continuar entrenamiento" : "Empezar entrenamiento"}
            </Btn>
          </>
        ) : (
          <>
            {/* Sin rutina, mandar al calendario es un callejón sin salida: no
                hay ningún día que asignar. */}
            <Label>{sinRutina() ? "Sin rutina" : "Sin entrenamiento"}</Label>
            <h2 style={{ fontSize: 25, fontWeight: 800, color: C.chalk, margin: "8px 0 12px", letterSpacing: "-0.025em" }}>
              {sinRutina() ? "No tienes rutina" : "Día de descanso"}
            </h2>
            <p style={{ color: C.muted, fontSize: 14, margin: "0 0 18px", lineHeight: 1.5 }}>
              {sinRutina()
                ? "Móntala desde Perfil: contestas cuatro cosas y la app la arma, o recuperas la que tenías."
                : "Puedes asignar un entrenamiento a hoy desde el calendario."}
            </p>
            {!sinRutina() && (
              <Btn variant="quiet" onClick={() => onGo(today)}>
                Ir al calendario
              </Btn>
            )}
          </>
        )}
      </Panel>

      <div className="flex" style={{ gap: 10 }}>
        <Panel style={{ flex: 1, padding: 18 }}>
          <div style={{ color: C.chalk, fontSize: 24, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>
            {weekTrained}
          </div>
          <Label style={{ marginTop: 4 }}>días esta semana</Label>
        </Panel>
        <Panel style={{ flex: 1, padding: 18 }}>
          <div style={{ color: C.chalk, fontSize: 24, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>
            {totalSets}
          </div>
          <Label style={{ marginTop: 4 }}>series registradas</Label>
        </Panel>
      </div>
    </div>
  );
}

/* ============================================================================
   16. VISTA RUTINA — CALENDARIO + LISTA DE EJERCICIOS
   ========================================================================== */
function WeekStrip({ selected, onSelect, log, schedule, swaps, order, customExercises }) {
  const week = useMemo(() => weekOf(selected), [selected]);
  const d0 = fromISO(week[0]);
  const d6 = fromISO(week[6]);
  const monthLabel =
    d0.getMonth() === d6.getMonth()
      ? `${MONTHS[d0.getMonth()]} ${d0.getFullYear()}`
      : `${MONTHS[d0.getMonth()].slice(0, 3)} – ${MONTHS[d6.getMonth()].slice(0, 3)} ${d6.getFullYear()}`;

  const Arrow = ({ dir }) => (
    <button
      onClick={() => onSelect(addDays(selected, dir * 7))}
      style={{ background: "none", border: "none", cursor: "pointer", padding: "6px 10px", lineHeight: 0 }}
      aria-label={dir < 0 ? "Semana anterior" : "Semana siguiente"}
    >
      <svg width="13" height="21" viewBox="0 0 13 21" fill="none">
        <path
          d={dir < 0 ? "M11 2L3 10.5L11 19" : "M2 2L10 10.5L2 19"}
          stroke={C.signal}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );

  return (
    <div style={{ padding: "8px 8px 14px", paddingTop: "calc(10px + env(safe-area-inset-top, 0px))" }}>
      <div className="flex items-center justify-between" style={{ marginBottom: 12 }}>
        <Arrow dir={-1} />
        <div style={{ color: C.chalk, fontSize: 17, fontWeight: 700, letterSpacing: "-0.01em" }}>
          {monthLabel}
        </div>
        <Arrow dir={1} />
      </div>
      <div className="flex" style={{ gap: 6 }}>
        {week.map((dt, i) => {
          const dayId = dayIdFor(dt, schedule);
          const day = getEffectiveDay(dayId, swaps, customExercises, order);
          const p = dayProgress(log, day, dt);
          const isSel = dt === selected;
          const isToday = dt === todayISO();
          const done = day && p.total > 0 && p.done >= p.total;
          const ring = !day ? C.line : done ? C.ok : C.signal;
          return (
            <button
              key={dt}
              onClick={() => onSelect(dt)}
              style={{
                flex: 1,
                minWidth: 0,
                aspectRatio: "1 / 1",
                borderRadius: "50%",
                border: `2.5px solid ${isSel ? C.signal : ring}`,
                background: isSel ? C.signal : "transparent",
                boxShadow: isSel ? `0 0 14px ${C.signalSoft}` : "none",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                fontFamily: FONT,
                padding: 0,
              }}
            >
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 600,
                  color: isSel ? C.onAccent : day ? C.muted : C.dim,
                  lineHeight: 1.3,
                }}
              >
                {WD[i]}
              </span>
              <span
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  color: isSel ? C.onAccent : day ? C.chalk : C.dim,
                  fontVariantNumeric: "tabular-nums",
                  lineHeight: 1.15,
                  textDecoration: isToday && !isSel ? "underline" : "none",
                  textUnderlineOffset: 2,
                }}
              >
                {fromISO(dt).getDate()}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ExerciseRow({ slot, index, videos, media, log, dateISO, isSwapped, onOpen, onToggle, onSwap, customExercises, reordering, onMove, isFirst, isLast, onEditParams, onRemove }) {
  const ex = getExercise(slot.ex, customExercises);
  const p = slotProgress(log, slot, dateISO);
  const scheme = Array.from({ length: slot.sets }, (_, i) => {
    const w = p.weights[i];
    return `${w ? w : "(-)"} x (${slot.repRange[0]}-${slot.repRange[1]})`;
  }).join(" - ");

  return (
    <div
      className="flex items-center"
      style={{ gap: 14, padding: "12px 4px", borderBottom: `1px solid ${C.line}` }}
    >
      <button
        onClick={() => !reordering && onOpen(index)}
        className="flex items-center"
        style={{
          flex: 1,
          minWidth: 0,
          gap: 14,
          background: "none",
          border: "none",
          padding: 0,
          cursor: "pointer",
          textAlign: "left",
          fontFamily: FONT,
        }}
      >
        <ExerciseMedia exerciseId={slot.ex} videos={videos} media={media} size={62} radius={12} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div
            className="uppercase"
            style={{
              color: C.chalk,
              fontSize: 15,
              fontWeight: 700,
              lineHeight: 1.2,
              letterSpacing: "-0.01em",
            }}
          >
            {ex.name}
          </div>
          <div
            style={{
              color: C.dim,
              fontSize: 12,
              marginTop: 5,
              fontVariantNumeric: "tabular-nums",
              lineHeight: 1.35,
            }}
          >
            {scheme}
          </div>
        </div>
      </button>
      {reordering ? (
        <div className="flex" style={{ gap: 5, flexShrink: 0 }}>
          {[["▲", -1, isFirst], ["▼", 1, isLast]].map(([txt, dir, off]) => (
            <button
              key={txt}
              onClick={() => !off && onMove(index, dir)}
              disabled={off}
              aria-label={dir < 0 ? "Subir ejercicio" : "Bajar ejercicio"}
              style={{
                width: 34,
                height: 38,
                borderRadius: 10,
                border: `1px solid ${off ? C.line : C.line2}`,
                background: off ? "transparent" : C.panel2,
                color: off ? C.line2 : C.chalk,
                fontSize: 13,
                cursor: off ? "default" : "pointer",
                padding: 0,
                fontFamily: FONT,
              }}
            >
              {txt}
            </button>
          ))}
          <button
            onClick={() => onEditParams && onEditParams(index)}
            aria-label="Editar series, repeticiones, RIR y descanso"
            style={{ width: 34, height: 38, borderRadius: 10, border: `1px solid ${C.line2}`, background: C.panel2, color: C.chalk, fontSize: 14, cursor: "pointer", padding: 0, fontFamily: FONT }}
          >
            ⚙
          </button>
          <button
            onClick={() => onRemove && onRemove(index)}
            aria-label="Quitar ejercicio de la rutina"
            style={{ width: 34, height: 38, borderRadius: 10, border: `1px solid ${C.line2}`, background: C.panel2, color: C.muscle, fontSize: 18, cursor: "pointer", padding: 0, fontFamily: FONT, lineHeight: 1 }}
          >
            −
          </button>
        </div>
      ) : (
      <button
        onClick={() => onSwap(index)}
        aria-label={isSwapped ? "Ejercicio sustituido. Cambiar de nuevo" : "Sustituir ejercicio"}
        style={{
          width: 34,
          height: 34,
          flexShrink: 0,
          background: "none",
          border: "none",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 0,
        }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
          <path
            d="M4 8h13M17 8l-4-4M17 8l-4 4M20 16H7M7 16l4-4M7 16l4 4"
            stroke={isSwapped ? C.signal : C.dim}
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      )}
      <button
        onClick={() => onToggle(index)}
        aria-label={p.complete ? "Marcar como pendiente" : "Marcar como completado"}
        style={{
          width: 30,
          height: 30,
          flexShrink: 0,
          borderRadius: "50%",
          border: `2px solid ${p.complete ? C.ok : p.done > 0 ? C.signal : C.line2}`,
          background: p.complete ? C.ok : "transparent",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 0,
        }}
      >
        {p.complete ? (
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
            <path d="M5 12.5L10 17.5L19 7" stroke={C.onAccent} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        ) : p.done > 0 ? (
          <span style={{ color: C.signal, fontSize: 10, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>
            {p.done}
          </span>
        ) : null}
      </button>
    </div>
  );
}

/* --- SELECTOR DE SUSTITUCIÓN DE EJERCICIO ----------------------------------- */
function ExerciseForm({ initial, onCancel, onSave }) {
  const [name, setName] = useState(initial?.name || "");
  const [muscleGroup, setMuscleGroup] = useState(initial?.muscleGroup || MUSCLE_GROUPS[0]);
  const [howTo, setHowTo] = useState(initial?.howTo || "");
  const valid = name.trim().length > 0 && muscleGroup;

  const inputStyle = {
    width: "100%",
    background: C.panel2,
    border: `1px solid ${C.line}`,
    borderRadius: 11,
    padding: "12px 14px",
    color: C.chalk,
    fontSize: 16,
    outline: "none",
    boxSizing: "border-box",
    fontFamily: FONT,
  };

  return (
    <div style={{ padding: "4px 18px 18px" }}>
      <Label style={{ marginBottom: 6 }}>Nombre *</Label>
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Ej. Curl 21 con barra"
        style={{ ...inputStyle, marginBottom: 14 }}
      />

      <Label style={{ marginBottom: 6 }}>Grupo muscular *</Label>
      <select
        value={muscleGroup}
        onChange={(e) => setMuscleGroup(e.target.value)}
        style={{ ...inputStyle, marginBottom: 14, appearance: "none" }}
      >
        {MUSCLE_GROUPS.map((g) => (
          <option key={g} value={g}>
            {g}
          </option>
        ))}
      </select>

      <Label style={{ marginBottom: 6 }}>Descripción (opcional)</Label>
      <textarea
        value={howTo}
        onChange={(e) => setHowTo(e.target.value)}
        placeholder="Cómo se hace, en pocas palabras…"
        rows={3}
        style={{ ...inputStyle, marginBottom: 16, resize: "vertical", fontFamily: FONT }}
      />

      <div className="flex gap-2">
        <Btn variant="quiet" onClick={onCancel} style={{ flex: 1 }}>
          Cancelar
        </Btn>
        <Btn
          variant="signal"
          disabled={!valid}
          onClick={() => onSave({ name: name.trim(), muscleGroup, howTo })}
          style={{ flex: 1 }}
        >
          Guardar
        </Btn>
      </div>
    </div>
  );
}

/* --- SILUETAS DE FILTRO POR GRUPO MUSCULAR -----------------------------------
   SVG propio, sin dependencias. Cuerpo simplificado a bloques (cabeza + torso +
   2 brazos + 2 piernas): a 44×64 no aporta nada intentar más detalle, solo hay
   que reconocer de un vistazo qué zona es. Espalda/Isquiotibiales/Glúteo usan
   la vista trasera (línea de columna); el resto, la delantera. Bíceps/Tríceps
   comparten brazo delantero: como una silueta plana no puede distinguir delante
   de detrás del mismo brazo, se separan por la mitad interior/exterior del
   brazo en vez de por vista — no es anatómicamente exacto, pero junto con la
   etiqueta debajo basta para identificar la zona. */
const BODY_GROUPS = [
  "Pecho",
  "Espalda",
  "Hombro",
  "Bíceps",
  "Tríceps",
  "Cuádriceps",
  "Isquiotibiales",
  "Glúteo",
  "Gemelo",
  "Core",
];
const BODY_GROUP_BACK = { Espalda: true, Isquiotibiales: true, Glúteo: true };
const BODY_HIGHLIGHTS = {
  Pecho: [{ x: 14, y: 14, w: 16, h: 9, rx: 4 }],
  Core: [{ x: 15, y: 24, w: 14, h: 8, rx: 3 }],
  Hombro: [
    { cx: 8, cy: 15, r: 4.5 },
    { cx: 36, cy: 15, r: 4.5 },
  ],
  /* Bíceps no usa este mapa: se dibuja con el brazo flexionado (ver
     BodySilhouette), la pose clásica de "bíceps" que se reconoce sin
     necesidad de comparar posiciones sutiles dentro del brazo. */
  Tríceps: [
    { x: 4, y: 15, w: 7, h: 11, rx: 3 },
    { x: 33, y: 15, w: 7, h: 11, rx: 3 },
  ],
  Cuádriceps: [
    { x: 13, y: 35, w: 8, h: 13, rx: 3 },
    { x: 23, y: 35, w: 8, h: 13, rx: 3 },
  ],
  Gemelo: [
    { x: 13, y: 49, w: 8, h: 12, rx: 3 },
    { x: 23, y: 49, w: 8, h: 12, rx: 3 },
  ],
  Espalda: [{ x: 13, y: 14, w: 18, h: 18, rx: 5 }],
  Isquiotibiales: [
    { x: 13, y: 35, w: 8, h: 13, rx: 3 },
    { x: 23, y: 35, w: 8, h: 13, rx: 3 },
  ],
  Glúteo: [{ x: 13, y: 31, w: 18, h: 7, rx: 3 }],
};

function BodySilhouette({ group, active, onClick }) {
  const back = !!BODY_GROUP_BACK[group];
  const flexed = group === "Bíceps";
  const shapes = flexed ? [] : BODY_HIGHLIGHTS[group] || [];
  return (
    <button
      onClick={onClick}
      aria-pressed={active}
      aria-label={`Filtrar por ${group}`}
      style={{
        flexShrink: 0,
        width: 50,
        background: "none",
        border: `1.5px solid ${active ? C.signal : "transparent"}`,
        borderRadius: 12,
        padding: "4px 3px 5px",
        cursor: "pointer",
        fontFamily: FONT,
      }}
    >
      <svg width="40" height="58" viewBox="0 0 44 64">
        <circle cx="22" cy="7" r="5" fill={C.line2} />
        <rect x="13" y="13" width="18" height="20" rx="6" fill={C.line2} />
        {back && <line x1="22" y1="15" x2="22" y2="31" stroke={C.ink} strokeWidth="0.6" opacity="0.5" />}
        {flexed ? (
          <>
            {/* brazo flexionado: bíceps (tramo hombro-codo) en rojo, antebrazo doblado hacia el hombro en gris */}
            <line x1="9" y1="15" x2="4" y2="27" stroke={C.muscle} strokeWidth="6" strokeLinecap="round" />
            <line x1="4" y1="27" x2="10" y2="17" stroke={C.line2} strokeWidth="5" strokeLinecap="round" />
            <line x1="35" y1="15" x2="40" y2="27" stroke={C.muscle} strokeWidth="6" strokeLinecap="round" />
            <line x1="40" y1="27" x2="34" y2="17" stroke={C.line2} strokeWidth="5" strokeLinecap="round" />
          </>
        ) : (
          <>
            <rect x="4" y="14" width="7" height="22" rx="3.5" fill={C.line2} />
            <rect x="33" y="14" width="7" height="22" rx="3.5" fill={C.line2} />
          </>
        )}
        <rect x="13" y="34" width="8" height="28" rx="3.5" fill={C.line2} />
        <rect x="23" y="34" width="8" height="28" rx="3.5" fill={C.line2} />
        {shapes.map((s, i) =>
          s.r != null ? (
            <circle key={i} cx={s.cx} cy={s.cy} r={s.r} fill={C.muscle} />
          ) : (
            <rect key={i} x={s.x} y={s.y} width={s.w} height={s.h} rx={s.rx} fill={C.muscle} />
          )
        )}
      </svg>
      <div
        style={{
          fontSize: 9,
          fontWeight: 600,
          color: active ? C.chalk : C.dim,
          marginTop: 3,
          whiteSpace: "nowrap",
          textAlign: "center",
        }}
      >
        {group}
      </div>
    </button>
  );
}

function ExerciseSwapSheet({
  currentExId,
  originalExId,
  log,
  customExercises,
  onPick,
  onRestore,
  onClose,
  onCreateExercise,
  onUpdateExercise,
  onDeleteExercise,
}) {
  const [q, setQ] = useState("");
  const [activeGroup, setActiveGroup] = useState(null);
  const [mode, setMode] = useState("list"); // "list" | "create" | "edit"
  const [editingId, setEditingId] = useState(null);
  const [deleteId, setDeleteId] = useState(null);

  const query = q.trim().toLowerCase();
  const allGroups = buildExerciseGroups(customExercises);
  const groups = allGroups
    .map((g) => ({
      ...g,
      items: g.items.filter(
        (e) =>
          (!activeGroup || e.muscleGroup === activeGroup) &&
          (!query || e.name.toLowerCase().includes(query) || e.muscleGroup.toLowerCase().includes(query))
      ),
    }))
    .filter((g) => g.items.length);

  const deleteTarget = deleteId ? getExercise(deleteId, customExercises) : null;
  const deleteHistoryCount = deleteId ? (log?.[deleteId] || []).length : 0;

  const title =
    mode === "create" ? "Nuevo ejercicio" : mode === "edit" ? "Editar ejercicio" : "Sustituir ejercicio";

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: C.scrim,
        zIndex: 60,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 520,
          maxHeight: "85vh",
          display: "flex",
          flexDirection: "column",
          background: C.ink,
          borderRadius: "22px 22px 0 0",
          borderTop: `1px solid ${C.line2}`,
          paddingBottom: "calc(18px + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div style={{ width: 40, height: 4, background: C.line2, borderRadius: 4, margin: "10px auto 4px", flexShrink: 0 }} />

        <div className="flex items-center justify-between" style={{ padding: "8px 18px 10px", flexShrink: 0 }}>
          <Label>{title}</Label>
          {mode !== "list" && (
            <button
              onClick={() => setMode("list")}
              style={{
                background: "none",
                border: "none",
                color: C.signal,
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
                padding: 0,
                fontFamily: FONT,
              }}
            >
              ← Volver
            </button>
          )}
        </div>

        {mode === "create" && (
          <ExerciseForm onCancel={() => setMode("list")} onSave={(data) => onCreateExercise(data)} />
        )}

        {mode === "edit" && editingId && (
          <ExerciseForm
            initial={getExercise(editingId, customExercises)}
            onCancel={() => setMode("list")}
            onSave={(data) => {
              onUpdateExercise(editingId, data);
              setMode("list");
            }}
          />
        )}

        {mode === "list" && (
          <>
            <div
              className="flex"
              style={{
                gap: 10,
                padding: "0 18px 14px",
                overflowX: "auto",
                flexShrink: 0,
                WebkitOverflowScrolling: "touch",
              }}
            >
              {BODY_GROUPS.filter((g) =>
                Object.values(mergeExercises(customExercises)).some((e) => e.muscleGroup === g)
              ).map((g) => (
                <BodySilhouette
                  key={g}
                  group={g}
                  active={activeGroup === g}
                  onClick={() => setActiveGroup((prev) => (prev === g ? null : g))}
                />
              ))}
            </div>

            <div style={{ padding: "0 18px 14px", flexShrink: 0 }}>
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar ejercicio…"
                style={{
                  width: "100%",
                  background: C.panel2,
                  border: `1px solid ${C.line}`,
                  borderRadius: 11,
                  padding: "12px 14px",
                  color: C.chalk,
                  fontSize: 16,
                  outline: "none",
                  boxSizing: "border-box",
                  fontFamily: FONT,
                  marginBottom: 10,
                }}
              />
              <div className="flex gap-2">
                {originalExId && currentExId !== originalExId && (
                  <button
                    onClick={onRestore}
                    className="flex items-center justify-center"
                    style={{
                      flex: 1,
                      background: "transparent",
                      border: `1px solid ${C.line}`,
                      borderRadius: 11,
                      padding: "11px 14px",
                      color: C.signal,
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                      fontFamily: FONT,
                      textAlign: "center",
                    }}
                  >
                    ↺ Restaurar {getExercise(originalExId, customExercises).short}
                  </button>
                )}
                <button
                  onClick={() => setMode("create")}
                  className="flex items-center justify-center"
                  style={{
                    flex: 1,
                    background: "transparent",
                    border: `1px dashed ${C.line2}`,
                    borderRadius: 11,
                    padding: "11px 14px",
                    color: C.chalk,
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                    fontFamily: FONT,
                    textAlign: "center",
                  }}
                >
                  + Crear ejercicio
                </button>
              </div>
            </div>

            <div style={{ overflowY: "auto", padding: "0 18px 8px" }}>
              {!groups.some((g) => g.items.length) && (
                <div style={{ color: C.muted, fontSize: 13, textAlign: "center", padding: "24px 0" }}>
                  Sin resultados para "{q}"
                </div>
              )}
              {groups.map(
                (g) =>
                  g.items.length > 0 && (
                    <div key={g.group} style={{ marginBottom: 14 }}>
                      <Label style={{ marginBottom: 6 }}>{g.group}</Label>
                      {g.items.map((e) => {
                        const active = e.id === currentExId;
                        return (
                          <div key={e.id} className="flex items-center" style={{ gap: 6, marginBottom: 7 }}>
                            <button
                              onClick={() => onPick(e.id)}
                              className="flex items-center justify-between w-full"
                              style={{
                                flex: 1,
                                minWidth: 0,
                                background: active ? C.panel2 : "transparent",
                                border: `1px solid ${active ? C.signal : C.line}`,
                                borderRadius: 12,
                                padding: "13px 14px",
                                cursor: "pointer",
                                fontFamily: FONT,
                                textAlign: "left",
                              }}
                            >
                              <span
                                style={{
                                  color: C.chalk,
                                  fontSize: 14,
                                  fontWeight: 600,
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                {e.name}
                              </span>
                              {active && <span style={{ color: C.signal, fontSize: 13, flexShrink: 0 }}>●</span>}
                            </button>
                            {e.custom && (
                              <>
                                <button
                                  aria-label={`Editar ${e.name}`}
                                  onClick={() => {
                                    setEditingId(e.id);
                                    setMode("edit");
                                  }}
                                  style={{
                                    width: 34,
                                    height: 34,
                                    flexShrink: 0,
                                    background: "none",
                                    border: "none",
                                    color: C.dim,
                                    cursor: "pointer",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    padding: 0,
                                  }}
                                >
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                                    <path
                                      d="M4 20h4L19.5 8.5a2 2 0 0 0 0-2.8l-1.2-1.2a2 2 0 0 0-2.8 0L4 16v4Z"
                                      stroke="currentColor"
                                      strokeWidth="1.8"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                  </svg>
                                </button>
                                <button
                                  aria-label={`Borrar ${e.name}`}
                                  onClick={() => setDeleteId(e.id)}
                                  style={{
                                    width: 34,
                                    height: 34,
                                    flexShrink: 0,
                                    background: "none",
                                    border: "none",
                                    color: C.dim,
                                    cursor: "pointer",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    padding: 0,
                                  }}
                                >
                                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                                    <path
                                      d="M5 7h14M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-8 0 1 13h8l1-13"
                                      stroke="currentColor"
                                      strokeWidth="1.8"
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                    />
                                  </svg>
                                </button>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )
              )}
            </div>
          </>
        )}

        {deleteId && deleteTarget && (
          <div
            onClick={() => setDeleteId(null)}
            style={{
              position: "fixed",
              inset: 0,
              background: C.scrim,
              zIndex: 70,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: 24,
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: "100%",
                maxWidth: 380,
                background: C.panel,
                border: `1px solid ${C.line2}`,
                borderRadius: 16,
                padding: 20,
              }}
            >
              <div style={{ color: C.chalk, fontSize: 16, fontWeight: 700, marginBottom: 8 }}>
                ¿Borrar "{deleteTarget.name}"?
              </div>
              <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.55, margin: "0 0 18px" }}>
                {deleteHistoryCount > 0
                  ? `Tiene ${deleteHistoryCount} sesión${deleteHistoryCount === 1 ? "" : "es"} guardada${
                      deleteHistoryCount === 1 ? "" : "s"
                    } en el historial. El historial se conserva, pero el ejercicio dejará de estar disponible para elegirlo.`
                  : "No tiene historial guardado."}
              </p>
              <div className="flex gap-2">
                <Btn variant="quiet" onClick={() => setDeleteId(null)} style={{ flex: 1 }}>
                  Cancelar
                </Btn>
                <Btn
                  variant="signal"
                  style={{ flex: 1 }}
                  onClick={() => {
                    onDeleteExercise(deleteId);
                    setDeleteId(null);
                  }}
                >
                  Borrar
                </Btn>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* Editor de los parámetros de un ejercicio dentro de la rutina: series, rango
   de repeticiones, RIR y descanso. El RIR se guarda como un valor por serie,
   así que al cambiar el número de series hay que recortar o rellenar la lista
   —si no, la pantalla de entrenamiento se queda sin RIR para la serie nueva. */
function SlotEditor({ slot, onSave, onClose }) {
  const [sets, setSets] = useState(slot.sets);
  const [rmin, setRmin] = useState(slot.repRange[0]);
  const [rmax, setRmax] = useState(slot.repRange[1]);
  const [rest, setRest] = useState(slot.rest);
  const [rir, setRir] = useState(slot.rir || []);

  const cambiarSets = (n) => {
    const v = Math.max(1, Math.min(8, n));
    setSets(v);
    setRir((prev) => {
      const next = [...(prev || [])].slice(0, v);
      while (next.length < v) next.push(next.length ? next[next.length - 1] : 1);
      return next;
    });
  };

  const guardar = () => {
    const lo = Math.max(1, Math.min(50, Number(rmin) || 1));
    const hi = Math.max(lo, Math.min(50, Number(rmax) || lo));
    const seg = Math.max(15, Math.min(600, Number(rest) || 60));
    onSave({
      sets,
      repRange: [lo, hi],
      rir: rir.slice(0, sets),
      rest: seg,
      /* La etiqueta es lo que se lee en el cronómetro, así que se regenera
         desde los segundos en vez de arrastrar la del slot original. */
      restLabel: seg % 60 === 0 ? `${seg / 60} min` : `${(seg / 60).toFixed(1).replace(".", ",")} min`,
    });
    onClose();
  };

  const paso = (valor, set, min, max, step = 1) => (
    <div className="flex" style={{ gap: 8, alignItems: "center" }}>
      <button onClick={() => set(Math.max(min, valor - step))} style={estiloPaso}>−</button>
      <div style={{ color: C.chalk, fontSize: 18, fontWeight: 800, minWidth: 54, textAlign: "center", fontVariantNumeric: "tabular-nums" }}>
        {valor}
      </div>
      <button onClick={() => set(Math.min(max, valor + step))} style={estiloPaso}>+</button>
    </div>
  );

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: C.scrim, zIndex: 70, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: 520, maxHeight: "88vh", overflowY: "auto", background: C.ink, borderRadius: "22px 22px 0 0", borderTop: `1px solid ${C.line2}`, padding: 18, paddingBottom: "calc(18px + env(safe-area-inset-bottom, 0px))" }}
      >
        <div style={{ color: C.chalk, fontSize: 19, fontWeight: 800, marginBottom: 16 }}>Parámetros</div>

        <div className="flex items-center justify-between" style={{ marginBottom: 16 }}>
          <Label>Series</Label>
          {paso(sets, cambiarSets, 1, 8)}
        </div>

        <Label style={{ marginBottom: 8 }}>Repeticiones</Label>
        <div className="flex" style={{ gap: 10, marginBottom: 18, alignItems: "center" }}>
          {paso(Number(rmin), (v) => setRmin(v), 1, 50)}
          <span style={{ color: C.muted, fontSize: 15 }}>a</span>
          {paso(Number(rmax), (v) => setRmax(v), 1, 50)}
        </div>

        <Label style={{ marginBottom: 8 }}>RIR por serie</Label>
        <div className="flex" style={{ gap: 8, marginBottom: 18, flexWrap: "wrap" }}>
          {rir.map((v, i) => (
            <button
              key={i}
              onClick={() => setRir((prev) => prev.map((x, j) => (j === i ? (x + 1) % 5 : x)))}
              style={{ background: C.panel2, border: `1px solid ${C.line2}`, borderRadius: 11, padding: "10px 14px", color: C.chalk, fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: FONT }}
            >
              {i + 1}ª: {v}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between" style={{ marginBottom: 22 }}>
          <Label>Descanso (s)</Label>
          {paso(Number(rest), (v) => setRest(v), 15, 600, 15)}
        </div>

        <div className="flex gap-2">
          <Btn variant="quiet" onClick={onClose}>Cancelar</Btn>
          <Btn variant="signal" onClick={guardar}>Guardar</Btn>
        </div>
      </div>
    </div>
  );
}

const estiloPaso = {
  width: 42,
  height: 42,
  borderRadius: 12,
  background: C.panel2,
  border: `1px solid ${C.line2}`,
  color: C.chalk,
  fontSize: 20,
  fontWeight: 700,
  cursor: "pointer",
  fontFamily: FONT,
  flexShrink: 0,
};

function RoutineView({
  selected,
  setSelected,
  log,
  videos,
  media,
  schedule,
  setDayForDate,
  onOpenExercise,
  swaps,
  onSetExerciseSwap,
  customExercises,
  onCreateExercise,
  onUpdateExercise,
  onDeleteExercise,
  order,
  onSetOrder,
  routine,
  onMoverSlot,
  onQuitarSlot,
  onAnadirSlot,
  onEditarSlot,
  onRestaurarRutina,
}) {
  const [picking, setPicking] = useState(false);
  const [swapIndex, setSwapIndex] = useState(null);
  const [reordering, setReordering] = useState(false);
  const [editandoSlot, setEditandoSlot] = useState(null);
  const [anadiendo, setAnadiendo] = useState(false);
  const [quitando, setQuitando] = useState(null);
  const dayId = dayIdFor(selected, schedule);
  const rawDay = getDay(dayId);
  const day = getEffectiveDay(dayId, swaps, customExercises, order);
  const p = dayProgress(log, day, selected);
  const d = fromISO(selected);
  const dateLabel = `${WD[(d.getDay() + 6) % 7]}. ${String(d.getDate()).padStart(2, "0")}/${String(
    d.getMonth() + 1
  ).padStart(2, "0")}`;

  return (
    <div>
      <div style={{ position: "sticky", top: 0, zIndex: 20, background: C.ink }}>
        <WeekStrip
          selected={selected}
          onSelect={setSelected}
          log={log}
          schedule={schedule}
          swaps={swaps}
          order={order}
          customExercises={customExercises}
        />
      </div>

      <div
        style={{
          background: C.panel,
          borderTop: `1px solid ${C.line}`,
          borderRadius: "22px 22px 0 0",
          minHeight: "60vh",
          padding: "22px 18px 24px",
        }}
      >
        <div className="flex items-center" style={{ gap: 11, marginBottom: 18 }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" style={{ flexShrink: 0 }}>
            <path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10" stroke={C.chalk} strokeWidth="2.2" strokeLinecap="round" />
          </svg>
          <h1 style={{ color: C.chalk, fontSize: 21, fontWeight: 800, margin: 0, letterSpacing: "-0.02em" }}>
            Rutina {dateLabel}
          </h1>
        </div>

        {!day ? (
          <div style={{ textAlign: "center", padding: "40px 0" }}>
            <div style={{ color: C.chalk, fontSize: 17, fontWeight: 700, marginBottom: 6 }}>
              {sinRutina() ? "No tienes rutina" : "Día de descanso"}
            </div>
            <p style={{ color: C.muted, fontSize: 14, margin: "0 0 20px", lineHeight: 1.5 }}>
              {sinRutina()
                ? "Móntala desde Perfil: contestas cuatro cosas y la app la arma, o recuperas la que tenías."
                : "No hay entrenamiento asignado a esta fecha."}
            </p>
            {!sinRutina() && (
              <Btn variant="quiet" onClick={() => setPicking(true)}>
                Asignar un día
              </Btn>
            )}
          </div>
        ) : (
          <>
            <div
              style={{
                background: C.signalDim,
                borderRadius: 12,
                height: 42,
                marginBottom: 18,
                position: "relative",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${p.pct}%`,
                  height: "100%",
                  background: C.signal,
                  transition: "width .35s ease",
                }}
              />
              <div
                className="flex items-center justify-center"
                style={{ position: "absolute", inset: 0, color: C.onAccent, fontSize: 16, fontWeight: 700 }}
              >
                {p.pct}%
              </div>
            </div>

            <button
              onClick={() => setPicking(true)}
              className="flex items-center justify-between w-full"
              style={{
                background: "none",
                border: "none",
                padding: "0 4px 10px",
                cursor: "pointer",
                fontFamily: FONT,
              }}
            >
              <Label>
                {day.label} · {day.title}
              </Label>
              <span style={{ color: C.signal, fontSize: 12, fontWeight: 600 }}>Cambiar</span>
            </button>

            <div className="flex items-center justify-between" style={{ padding: "0 4px 6px" }}>
              <button
                onClick={() => setReordering((r) => !r)}
                style={{
                  background: reordering ? C.signalTint : "transparent",
                  border: `1px solid ${reordering ? C.signal : C.line}`,
                  borderRadius: 999,
                  padding: "7px 13px",
                  color: reordering ? C.signal : C.muted,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: FONT,
                }}
              >
                {reordering ? "Listo" : "↕ Editar rutina"}
              </button>
              {routine && (
                <button
                  onClick={() => onRestaurarRutina()}
                  style={{
                    background: "none",
                    border: "none",
                    color: C.muted,
                    fontSize: 12,
                    cursor: "pointer",
                    fontFamily: FONT,
                    padding: "7px 4px",
                  }}
                >
                  Rutina original
                </button>
              )}
            </div>

            {day.slots.map((slot, i) => (
              <ExerciseRow
                key={i}
                slot={slot}
                index={i}
                videos={videos}
                media={media}
                log={log}
                dateISO={selected}
                isSwapped={slot.ex !== rawDay.slots[slot.oi].ex}
                onOpen={(idx) => onOpenExercise(day.id, idx, selected)}
                onToggle={(idx) => onOpenExercise(day.id, idx, selected)}
                onSwap={setSwapIndex}
                customExercises={customExercises}
                reordering={reordering}
                isFirst={i === 0}
                isLast={i === day.slots.length - 1}
                /* Mover escribe en la RUTINA, no en la capa de orden: en cuanto
                   hay rutina propia esa capa deja de aplicarse. `onMoverSlot`
                   la materializa si hace falta. */
                onMove={(from, dir) => onMoverSlot(day.id, from, dir)}
                onEditParams={() => setEditandoSlot(i)}
                onRemove={() => setQuitando(i)}
              />
            ))}

            {reordering && (
              <div style={{ marginTop: 14 }}>
                <Btn variant="quiet" onClick={() => setAnadiendo(true)}>+ Añadir ejercicio</Btn>
                <p style={{ color: C.dim, fontSize: 12, lineHeight: 1.5, margin: "10px 2px 0" }}>
                  Los cambios son de este perfil. El historial no se toca: va por
                  ejercicio, no por rutina.
                </p>
              </div>
            )}

            <div style={{ marginTop: 22 }}>
              <Btn variant="signal" onClick={() => onOpenExercise(day.id, 0, selected)}>
                {p.done > 0 ? "Continuar entrenamiento" : "Empezar entrenamiento"}
              </Btn>
            </div>

            {editandoSlot !== null && day.slots[editandoSlot] && (
              <SlotEditor
                slot={day.slots[editandoSlot]}
                onSave={(cambios) => onEditarSlot(day.id, editandoSlot, cambios)}
                onClose={() => setEditandoSlot(null)}
              />
            )}

            {anadiendo && (
              <ExerciseSwapSheet
                currentExId={null}
                originalExId={null}
                log={log}
                customExercises={customExercises}
                onPick={(exId) => {
                  onAnadirSlot(day.id, exId);
                  setAnadiendo(false);
                }}
                onRestore={null}
                onClose={() => setAnadiendo(false)}
                onCreateExercise={onCreateExercise}
                onUpdateExercise={onUpdateExercise}
                onDeleteExercise={onDeleteExercise}
              />
            )}

            {quitando !== null && day.slots[quitando] && (
              <div
                onClick={() => setQuitando(null)}
                style={{ position: "fixed", inset: 0, background: C.scrim, zIndex: 70, display: "flex", alignItems: "center", justifyContent: "center", padding: 22 }}
              >
                <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 380, background: C.panel, borderRadius: 18, border: `1px solid ${C.line2}`, padding: 20 }}>
                  <div style={{ color: C.chalk, fontSize: 17, fontWeight: 800, marginBottom: 8 }}>
                    Quitar de la rutina
                  </div>
                  <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.55, margin: "0 0 18px" }}>
                    Se quita <b>{getExercise(day.slots[quitando].ex, customExercises).name}</b> de{" "}
                    {day.label}. Lo que ya tengas registrado de este ejercicio se conserva.
                  </p>
                  <div className="flex gap-2">
                    <Btn variant="quiet" onClick={() => setQuitando(null)}>Cancelar</Btn>
                    <Btn variant="danger" onClick={() => { onQuitarSlot(day.id, quitando); setQuitando(null); }}>
                      Quitar
                    </Btn>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {picking && (
        <div
          onClick={() => setPicking(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: C.scrim,
            zIndex: 60,
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "center",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 520,
              background: C.ink,
              borderRadius: "22px 22px 0 0",
              borderTop: `1px solid ${C.line2}`,
              padding: "10px 18px 34px",
            }}
          >
            <div style={{ width: 40, height: 4, background: C.line2, borderRadius: 4, margin: "6px auto 18px" }} />
            <Label style={{ marginBottom: 12 }}>Entrenamiento del {dateLabel}</Label>
            {routineDays().map((dd) => (
              <button
                key={dd.id}
                onClick={() => {
                  setDayForDate(selected, dd.id);
                  setPicking(false);
                }}
                className="flex items-center justify-between w-full"
                style={{
                  background: dd.id === dayId ? C.panel2 : "transparent",
                  border: `1px solid ${dd.id === dayId ? C.signal : C.line}`,
                  borderRadius: 13,
                  padding: "14px 16px",
                  marginBottom: 8,
                  cursor: "pointer",
                  fontFamily: FONT,
                  textAlign: "left",
                }}
              >
                <div>
                  <div style={{ color: C.chalk, fontSize: 14, fontWeight: 700 }}>{dd.title}</div>
                  <div style={{ color: C.dim, fontSize: 12, marginTop: 2 }}>
                    {dd.label} · {dd.slots.length} ejercicios · {dayStats(dd).sets} series
                  </div>
                </div>
                {dd.id === dayId && <span style={{ color: C.signal, fontSize: 13 }}>●</span>}
              </button>
            ))}
            <button
              onClick={() => {
                setDayForDate(selected, null);
                setPicking(false);
              }}
              style={{
                width: "100%",
                background: "transparent",
                border: `1px solid ${C.line}`,
                borderRadius: 13,
                padding: "14px 16px",
                color: C.muted,
                fontSize: 14,
                fontWeight: 600,
                cursor: "pointer",
                fontFamily: FONT,
              }}
            >
              Marcar como descanso
            </button>
          </div>
        </div>
      )}

      {swapIndex !== null && day && (
        <ExerciseSwapSheet
          currentExId={day.slots[swapIndex].ex}
          originalExId={rawDay.slots[day.slots[swapIndex].oi].ex}
          log={log}
          customExercises={customExercises}
          onPick={(exId) => {
            onSetExerciseSwap(dayId, day.slots[swapIndex].oi, exId);
            setSwapIndex(null);
          }}
          onRestore={() => {
            onSetExerciseSwap(dayId, day.slots[swapIndex].oi, null);
            setSwapIndex(null);
          }}
          onCreateExercise={(data) => {
            const id = onCreateExercise(data);
            onSetExerciseSwap(dayId, day.slots[swapIndex].oi, id);
            setSwapIndex(null);
          }}
          onUpdateExercise={onUpdateExercise}
          onDeleteExercise={onDeleteExercise}
          onClose={() => setSwapIndex(null)}
        />
      )}
    </div>
  );
}

/* ============================================================================
   17. HISTORIAL GLOBAL
   ========================================================================== */
function HistoryView({ log, openSheet, swaps, order, customExercises }) {
  // Recorre las claves del log, no el catálogo: un ejercicio propio ya
  // borrado no está en el catálogo pero su historial debe seguir viéndose.
  const entries = Object.keys(log)
    .map((id) => ({ id, history: log[id] || [] }))
    .filter((e) => e.history.length)
    .sort((a, b) => (a.history[0].date < b.history[0].date ? 1 : -1));

  // Busca en los días YA con sus sustituciones aplicadas: un ejercicio
  // propio o del catálogo ampliado no aparece nunca en DAYS en crudo.
  const slotFor = (exId) => {
    for (const d of routineDays()) {
      const eff = getEffectiveDay(d.id, swaps, customExercises, order);
      const s = eff.slots.find((x) => x.ex === exId);
      if (s) return s;
    }
    return null;
  };

  /* Agrupado por músculo. El orden lo marcan los grupos de la rutina
     (MUSCLE_GROUPS = las claves de WARMUP); detrás van los finos del catálogo
     ampliado (Cuádriceps, Glúteo, Core…) y los de ejercicios propios, en
     alfabético, y del todo al final los huérfanos: ejercicios borrados cuyo
     historial se conserva y que getExercise devuelve con grupo "—". */
  const grupos = useMemo(() => {
    const porGrupo = new Map();
    entries.forEach((e) => {
      const g = getExercise(e.id, customExercises).muscleGroup || "—";
      if (!porGrupo.has(g)) porGrupo.set(g, []);
      porGrupo.get(g).push(e);
    });
    /* Orden propio, no el de MUSCLE_GROUPS: ese sale de las claves de WARMUP,
       que quedaron en el orden de la rutina antigua (bíceps primero). Aquí
       interesa leer de grande a pequeño. */
    const ORDEN = ["Pecho", "Espalda", "Hombro", "Bíceps", "Tríceps", "Pierna"];
    const presentes = [...porGrupo.keys()];
    const deRutina = ORDEN.filter((g) => porGrupo.has(g));
    const resto = presentes
      .filter((g) => !ORDEN.includes(g) && g !== "—")
      .sort((a, b) => a.localeCompare(b, "es"));
    const huerfanos = porGrupo.has("—") ? ["—"] : [];
    return [...deRutina, ...resto, ...huerfanos].map((g) => ({
      group: g === "—" ? "Sin grupo" : g,
      items: porGrupo.get(g),
    }));
  }, [entries, customExercises]);

  return (
    <div style={{ padding: "26px 18px 30px", paddingTop: "calc(26px + env(safe-area-inset-top, 0px))" }}>
      <Label>Historial</Label>
      <h1 style={{ fontSize: 28, fontWeight: 800, color: C.chalk, margin: "6px 0 22px", letterSpacing: "-0.03em" }}>
        Progresión
      </h1>
      {!entries.length && (
        <div style={{ color: C.muted, fontSize: 14, lineHeight: 1.6 }}>
          Aún no hay series guardadas. Empieza un entrenamiento y aparecerán aquí, con gráfica y
          recomendación de peso para cada ejercicio.
        </div>
      )}
      {grupos.map(({ group, items }) => (
        <div key={group} style={{ marginBottom: 22 }}>
          <div
            className="flex items-baseline justify-between"
            style={{ marginBottom: 9, padding: "0 2px" }}
          >
            <Label>{group}</Label>
            <span style={{ color: C.dim, fontSize: 11, fontVariantNumeric: "tabular-nums" }}>
              {items.length}
            </span>
          </div>
          {items.map(({ id, history }) => {

        const last = history[0];
        const slot = slotFor(id) || { ex: id, repRange: [last.repMin, last.repMax] };
        const prog = getProgression(history, slot.repRange);
        const w = Math.max(0, ...last.sets.map((s) => Number(s.weight) || 0));
        return (
          <button
            key={id}
            onClick={() => openSheet(slot, "historial")}
            className="w-full"
            style={{
              display: "block",
              textAlign: "left",
              background: C.panel,
              border: `1px solid ${C.line}`,
              borderRadius: 14,
              padding: "15px 17px",
              marginBottom: 9,
              cursor: "pointer",
              fontFamily: FONT,
            }}
          >
            <div className="flex items-start justify-between" style={{ marginBottom: 8 }}>
              <div>
                <div style={{ color: C.chalk, fontSize: 14, fontWeight: 700 }}>{getExercise(id, customExercises).name}</div>
                <div style={{ color: C.dim, fontSize: 11, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>
                  {fmtDate(last.date)} · {w ? `${w} kg` : "—"} · {last.sets.map((s) => s.reps || "–").join("/")}
                </div>
              </div>
              <span style={{ color: C.dim, fontSize: 12 }}>›</span>
            </div>
            <div
              style={{
                fontSize: 10,
                fontWeight: 800,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: prog.code === "up" ? C.signal : C.muted,
              }}
            >
              {prog.title}
            </div>
          </button>
        );
          })}
        </div>
      ))}
    </div>
  );
}

/* ============================================================================
   18. AJUSTES
   ========================================================================== */
/* Cuestionario del generador. La vista previa se recalcula con cada cambio:
   el motor es determinista y tarda milisegundos, así que no hay razón para
   hacer esperar a nadie a un botón de "generar". */
function RoutineWizard({ customExercises, onUse, onClose, tieneRutina }) {
  const [dias, setDias] = useState(4);
  const [nivel, setNivel] = useState("intermedio");
  const [material, setMaterial] = useState("completo");
  const [enfasis, setEnfasis] = useState([]);
  const [confirmando, setConfirmando] = useState(false);

  const rutina = useMemo(
    () => generarRutina({ dias, nivel, enfasis, material }, customExercises),
    [dias, nivel, enfasis, material, customExercises]
  );
  const totalSeries = rutina.days.reduce((a, d) => a + d.slots.reduce((x, sl) => x + sl.sets, 0), 0);

  const ENFASIS = [
    ["pecho", "Pecho"], ["dorsal", "Espalda"], ["hombro-lateral", "Hombro"],
    ["biceps", "Bíceps"], ["triceps", "Tríceps"],
    ["cuadriceps", "Cuádriceps"], ["isquios", "Isquios"], ["gluteo", "Glúteo"],
  ];
  const toggleEnfasis = (m) =>
    setEnfasis((prev) =>
      prev.includes(m) ? prev.filter((x) => x !== m) : prev.length >= 2 ? [prev[1], m] : [...prev, m]
    );

  const chip = (activo, label, onClick, key) => (
    <button
      key={key ?? label}
      onClick={onClick}
      style={{
        background: activo ? C.brandTint : "transparent",
        border: `1px solid ${activo ? C.brand : C.line}`,
        borderRadius: 999,
        padding: "9px 14px",
        color: activo ? C.brand : C.muted,
        fontSize: 13,
        fontWeight: 600,
        cursor: "pointer",
        fontFamily: FONT,
      }}
    >
      {label}
    </button>
  );

  return (
    <div style={{ position: "fixed", inset: 0, background: C.ink, zIndex: 90, overflowY: "auto" }}>
      <div style={{ maxWidth: 520, margin: "0 auto", padding: "calc(16px + env(safe-area-inset-top, 0px)) 18px calc(24px + env(safe-area-inset-bottom, 0px))" }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 18 }}>
          <div style={{ color: C.chalk, fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em" }}>
            Montar rutina
          </div>
          <button onClick={onClose} style={{ background: "none", border: "none", color: C.muted, fontSize: 15, cursor: "pointer", padding: 6, fontFamily: FONT }}>
            Cancelar
          </button>
        </div>

        <Panel style={{ padding: 16, marginBottom: 12 }}>
          <Label style={{ marginBottom: 9 }}>Días por semana</Label>
          <div className="flex" style={{ gap: 7, flexWrap: "wrap" }}>
            {[2, 3, 4, 5, 6].map((n) => chip(dias === n, String(n), () => setDias(n), n))}
          </div>
        </Panel>

        <Panel style={{ padding: 16, marginBottom: 12 }}>
          <Label style={{ marginBottom: 9 }}>Experiencia</Label>
          <div className="flex" style={{ gap: 7, flexWrap: "wrap" }}>
            {[["principiante", "Empiezo"], ["intermedio", "Llevo tiempo"], ["avanzado", "Años"]].map(([v, l]) =>
              chip(nivel === v, l, () => setNivel(v), v)
            )}
          </div>
          <p style={{ color: C.dim, fontSize: 11.5, margin: "9px 0 0", lineHeight: 1.45 }}>
            Decide el volumen: cuántas series a la semana aguanta cada músculo.
          </p>
        </Panel>

        <Panel style={{ padding: 16, marginBottom: 12 }}>
          <Label style={{ marginBottom: 9 }}>Dónde entrena</Label>
          <div className="flex" style={{ gap: 7, flexWrap: "wrap" }}>
            {[["completo", "Gimnasio completo"], ["basico", "Gimnasio básico"], ["casa", "En casa"]].map(([v, l]) =>
              chip(material === v, l, () => setMaterial(v), v)
            )}
          </div>
          <p style={{ color: C.dim, fontSize: 11.5, margin: "9px 0 0", lineHeight: 1.45 }}>
            {material === "completo"
              ? "Barras, mancuernas, máquinas y poleas."
              : material === "basico"
              ? "Barras, mancuernas y peso corporal. Sin máquinas ni poleas."
              : "Mancuernas, bandas y peso corporal."}
          </p>
        </Panel>

        <Panel style={{ padding: 16, marginBottom: 12 }}>
          <Label style={{ marginBottom: 9 }}>Qué quiere priorizar</Label>
          <div className="flex" style={{ gap: 7, flexWrap: "wrap" }}>
            {ENFASIS.map(([v, l]) => chip(enfasis.includes(v), l, () => toggleEnfasis(v), v))}
          </div>
          <p style={{ color: C.dim, fontSize: 11.5, margin: "9px 0 0", lineHeight: 1.45 }}>
            Hasta dos. Suben de volumen y los demás bajan, así la rutina se enfoca
            sin alargarse. Sin elegir nada sale equilibrada.
          </p>
        </Panel>

        <Label style={{ margin: "22px 0 4px" }}>
          Así queda · {rutina.days.length} {rutina.days.length === 1 ? "día" : "días"} · {totalSeries} series
          semanales
        </Label>

        {rutina.days.map((d) => (
          <Panel key={d.id} style={{ padding: 15, marginBottom: 10 }}>
            <div style={{ color: C.chalk, fontSize: 15, fontWeight: 700 }}>
              {d.label} · {d.title}
            </div>
            {d.slots.map((sl, i) => (
              <div key={i} className="flex items-center justify-between" style={{ marginTop: 9, gap: 10 }}>
                <div style={{ color: C.muted, fontSize: 13, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {getExercise(sl.ex, customExercises).name}
                </div>
                <div style={{ color: C.dim, fontSize: 12, flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
                  {sl.sets}×{sl.repRange[0]}-{sl.repRange[1]}
                </div>
              </div>
            ))}
          </Panel>
        ))}

        <div style={{ marginTop: 20 }}>
          {confirmando ? (
            <Panel style={{ padding: 16 }}>
              <p style={{ color: C.chalk, fontSize: 14, lineHeight: 1.55, margin: "0 0 14px" }}>
                Esto sustituye la rutina de este perfil. <b>El historial no se toca</b>: va por
                ejercicio, así que las cargas siguen ahí para los que se repitan.
              </p>
              <div className="flex gap-2">
                <Btn variant="quiet" onClick={() => setConfirmando(false)}>Atrás</Btn>
                <Btn variant="brand" onClick={() => onUse(rutina, { dias, nivel, enfasis, material })}>
                  Usar esta rutina
                </Btn>
              </div>
            </Panel>
          ) : (
            <Btn variant="brand" onClick={() => (tieneRutina ? setConfirmando(true) : onUse(rutina, { dias, nivel, enfasis, material }))}>
              Usar esta rutina
            </Btn>
          )}
        </div>
      </div>
    </div>
  );
}

/* Selector de perfiles. Cambiar de perfil recarga la página: las constantes
   K_* se construyen con el perfil activo al cargar el módulo, así que no hay
   forma de cambiarlas en caliente (ni hace falta). */
function ProfilePanel() {
  const [reg, setReg] = useState(() => leerPerfiles());
  const [abierto, setAbierto] = useState(false);
  const [editando, setEditando] = useState(null);
  const [nombre, setNombre] = useState("");
  const [borrando, setBorrando] = useState(null);

  const activo = reg.lista.find((x) => x.id === reg.activo) || reg.lista[0];

  const persistir = (next) => {
    setReg(next);
    guardarPerfiles(next);
  };

  const cambiarA = (id) => {
    if (id === reg.activo) return setAbierto(false);
    guardarPerfiles({ ...reg, activo: id });
    window.location.reload();
  };

  const crear = () => {
    const n = (nombre || "").trim();
    if (!n) return;
    /* El id lleva la marca de tiempo para que no pueda chocar con uno borrado
       cuyas claves siguieran por ahí. */
    const id = "p" + Date.now().toString(36);
    persistir({ activo: reg.activo, lista: [...reg.lista, { id, nombre: n }] });
    setNombre("");
    setEditando(null);
  };

  const renombrar = (id) => {
    const n = (nombre || "").trim();
    if (!n) return;
    persistir({ ...reg, lista: reg.lista.map((x) => (x.id === id ? { ...x, nombre: n } : x)) });
    setNombre("");
    setEditando(null);
  };

  const borrar = (id) => {
    /* El perfil base no se puede borrar: sus datos son los de las claves
       históricas, sin prefijo, y borrarlas sería borrar el historial original
       de la app. La interfaz tampoco ofrece el botón. */
    if (id === PERFIL_BASE || id === reg.activo) return;
    Object.keys(localStorage)
      .filter((kk) => kk.startsWith(`hipertrofia:${id}:`))
      .forEach((kk) => localStorage.removeItem(kk));
    persistir({ ...reg, lista: reg.lista.filter((x) => x.id !== id) });
    setBorrando(null);
  };

  const cuentaDe = (id) => {
    try {
      const clave = id === PERFIL_BASE ? "hipertrofia:log:v1" : `hipertrofia:${id}:log:v1`;
      const log = JSON.parse(localStorage.getItem(clave) || "{}");
      return Object.values(log).reduce((a, l) => a + (l ? l.length : 0), 0);
    } catch {
      return 0;
    }
  };

  return (
    <>
      <Panel style={{ padding: 17, marginBottom: 18 }}>
        <Label>Perfil</Label>
        <div className="flex" style={{ alignItems: "center", justifyContent: "space-between", marginTop: 6 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ color: C.chalk, fontSize: 22, fontWeight: 800, letterSpacing: "-0.02em" }}>
              {activo ? activo.nombre : "Yo"}
            </div>
            <div style={{ color: C.muted, fontSize: 13, marginTop: 2 }}>
              {reg.lista.length === 1
                ? "Solo tú. Crea otro para que alguien use la app sin tocar tus datos."
                : `${reg.lista.length} perfiles en este móvil`}
            </div>
          </div>
          <Btn variant="quiet" onClick={() => setAbierto(true)}>Cambiar</Btn>
        </div>
      </Panel>

      {abierto && (
        <div
          onClick={() => setAbierto(false)}
          style={{ position: "fixed", inset: 0, background: C.scrim, zIndex: 60, display: "flex", alignItems: "flex-end", justifyContent: "center" }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%", maxWidth: 520, maxHeight: "85vh", overflowY: "auto",
              background: C.ink, borderRadius: "22px 22px 0 0", borderTop: `1px solid ${C.line2}`,
              padding: 18, paddingBottom: "calc(18px + env(safe-area-inset-bottom, 0px))",
            }}
          >
            <div style={{ color: C.chalk, fontSize: 19, fontWeight: 800, marginBottom: 4 }}>Perfiles</div>
            <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.5, margin: "0 0 16px" }}>
              Cada perfil tiene su propio historial, su dieta y sus ajustes. Nada se comparte.
            </p>

            {reg.lista.map((pr) => {
              const esActivo = pr.id === reg.activo;
              return (
                <div key={pr.id} style={{ borderBottom: `1px solid ${C.line}`, padding: "12px 0" }}>
                  {editando === pr.id ? (
                    <div className="flex gap-2" style={{ alignItems: "center" }}>
                      <input
                        value={nombre}
                        onChange={(e) => setNombre(e.target.value)}
                        placeholder="Nombre"
                        style={{ flex: 1, minWidth: 0, fontSize: 16, padding: "10px 12px", borderRadius: 10, border: `1px solid ${C.line2}`, background: C.panel2, color: C.chalk, fontFamily: FONT }}
                      />
                      <Btn variant="brand" onClick={() => renombrar(pr.id)}>Guardar</Btn>
                    </div>
                  ) : (
                    <div className="flex" style={{ alignItems: "center", justifyContent: "space-between", gap: 10 }}>
                      <button
                        onClick={() => cambiarA(pr.id)}
                        style={{ flex: 1, minWidth: 0, textAlign: "left", background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: FONT }}
                      >
                        <div style={{ color: esActivo ? C.brand : C.chalk, fontSize: 16, fontWeight: 700 }}>
                          {pr.nombre} {esActivo && "·  en uso"}
                        </div>
                        <div style={{ color: C.dim, fontSize: 12, marginTop: 2 }}>
                          {cuentaDe(pr.id)} {cuentaDe(pr.id) === 1 ? "sesión" : "sesiones"}
                        </div>
                      </button>
                      <button
                        onClick={() => { setEditando(pr.id); setNombre(pr.nombre); }}
                        style={{ background: "none", border: `1px solid ${C.line2}`, borderRadius: 9, color: C.muted, fontSize: 12, padding: "7px 10px", cursor: "pointer", fontFamily: FONT }}
                      >
                        Renombrar
                      </button>
                      {pr.id !== PERFIL_BASE && !esActivo && (
                        <button
                          onClick={() => setBorrando(pr.id)}
                          style={{ background: "none", border: `1px solid ${C.line2}`, borderRadius: 9, color: C.muscle, fontSize: 12, padding: "7px 10px", cursor: "pointer", fontFamily: FONT }}
                        >
                          Borrar
                        </button>
                      )}
                    </div>
                  )}
                  {borrando === pr.id && (
                    <div style={{ marginTop: 10, padding: 12, borderRadius: 12, background: C.panel2 }}>
                      <p style={{ color: C.chalk, fontSize: 13, lineHeight: 1.5, margin: "0 0 10px" }}>
                        Se borra el historial, la dieta y los ajustes de <b>{pr.nombre}</b>. No se puede deshacer.
                      </p>
                      <div className="flex gap-2">
                        <Btn variant="quiet" onClick={() => setBorrando(null)}>Cancelar</Btn>
                        <Btn variant="danger" onClick={() => borrar(pr.id)}>Borrar perfil</Btn>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}

            {editando === "nuevo" ? (
              <div className="flex gap-2" style={{ alignItems: "center", marginTop: 16 }}>
                <input
                  value={nombre}
                  onChange={(e) => setNombre(e.target.value)}
                  placeholder="Nombre del perfil"
                  style={{ flex: 1, minWidth: 0, fontSize: 16, padding: "10px 12px", borderRadius: 10, border: `1px solid ${C.line2}`, background: C.panel2, color: C.chalk, fontFamily: FONT }}
                />
                <Btn variant="brand" onClick={crear}>Crear</Btn>
              </div>
            ) : (
              <div style={{ marginTop: 16 }}>
                <Btn variant="brand" onClick={() => { setEditando("nuevo"); setNombre(""); }}>
                  Nuevo perfil
                </Btn>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

/* Copia de seguridad. Deliberadamente arriba del todo en Perfil y con el aviso
   explícito: los datos de esta app viven solo en el móvil y desaparecen si se
   borra el icono de la pantalla de inicio. */
function BackupPanel() {
  const fileRef = useRef(null);
  const [aviso, setAviso] = useState(null);
  const { ejercicios, sesiones } = resumenCopia();

  const exportar = async () => {
    setAviso(null);
    try {
      const r = await exportarCopia();
      if (r === "cancelada") return;
      setAviso({ ok: true, txt: "Copia creada. Guárdala en Archivos o mándatela por donde quieras." });
    } catch (e) {
      setAviso({ ok: false, txt: "No se pudo crear la copia: " + (e?.message || "error desconocido") });
    }
  };

  const importar = async (ev) => {
    const f = ev.target.files && ev.target.files[0];
    ev.target.value = ""; // permite volver a elegir el mismo archivo
    if (!f) return;
    setAviso(null);
    try {
      const n = restoreAll(JSON.parse(await f.text()));
      setAviso({ ok: true, txt: `Restauradas ${n} claves. Recargando…` });
      /* Recarga en vez de repoblar el estado a mano: hay una docena de estados
         derivados de localStorage y un arranque limpio no puede dejar ninguno
         desincronizado. */
      setTimeout(() => window.location.reload(), 700);
    } catch (e) {
      setAviso({ ok: false, txt: e?.message || "No se pudo leer el archivo." });
    }
  };

  return (
    <Panel style={{ padding: 17, marginBottom: 18 }}>
      <Label>Copia de seguridad</Label>
      <div style={{ color: C.chalk, fontSize: 26, fontWeight: 800, margin: "6px 0 6px", fontVariantNumeric: "tabular-nums" }}>
        {sesiones} {sesiones === 1 ? "sesión" : "sesiones"}
      </div>
      <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.55, margin: "0 0 14px" }}>
        De {ejercicios} {ejercicios === 1 ? "ejercicio" : "ejercicios"}. Todo vive solo en este móvil:
        si borras el icono de la pantalla de inicio, iOS borra los datos con él. Exporta de vez en cuando.
      </p>
      <div className="flex gap-2">
        <Btn variant="brand" onClick={exportar}>Exportar</Btn>
        <Btn variant="quiet" onClick={() => fileRef.current && fileRef.current.click()}>Importar</Btn>
      </div>
      <input
        ref={fileRef}
        type="file"
        /* SIN restringir la extensión, y a propósito. Al pasar el archivo por
           WhatsApp o guardarlo desde el móvil, iOS lo renombra a .txt y con un
           `accept` de .json el selector no dejaba ni elegirlo. Lo que vale es
           el CONTENIDO, y eso ya se valida al leerlo. */
        accept=""
        data-importador="json"
        onChange={importar}
        style={{ display: "none" }}
      />
      {aviso && (
        <p style={{ color: aviso.ok ? C.dietAccent : C.muscle, fontSize: 13, lineHeight: 1.5, margin: "12px 0 0" }}>
          {aviso.txt}
        </p>
      )}
    </Panel>
  );
}

function SettingsView({ videos, media, onSetVideo, onSetMedia, onReset, customExercises, swaps, onClearSwaps, theme, onSetTheme, routine, onUsarRutinaGenerada, onRestaurarRutina, onBorrarRutina }) {
  const [generando, setGenerando] = useState(false);
  const [borrandoRutina, setBorrandoRutina] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [confirmSwaps, setConfirmSwaps] = useState(false);
  const swapCount = Object.keys(swaps || {}).length;
  const allExercises = mergeExercises(customExercises);
  const exerciseCount = Object.keys(allExercises).length;
  const missing = Object.keys(allExercises).filter((id) => !(videos[id] && videos[id].videoId)).length;
  const mediaKB = Math.round(
    Object.values(media).reduce((a, v) => a + (v ? v.length : 0), 0) / 1024
  );

  return (
    <div style={{ padding: "26px 18px 30px", paddingTop: "calc(26px + env(safe-area-inset-top, 0px))" }}>
      <Label>Ajustes</Label>
      <h1 style={{ fontSize: 28, fontWeight: 800, color: C.chalk, margin: "6px 0 22px", letterSpacing: "-0.03em" }}>
        Apariencia y datos
      </h1>

      <Panel style={{ padding: 17, marginBottom: 18 }}>
        <Label style={{ marginBottom: 10 }}>Apariencia</Label>
        <div className="flex" style={{ gap: 7 }}>
          {THEMES.map((t) => {
            const on = theme === t.id;
            return (
              <button
                key={t.id}
                onClick={() => onSetTheme(t.id)}
                style={{
                  flex: "1 1 0",
                  minWidth: 0,
                  background: on ? C.brandTint : "transparent",
                  border: `1px solid ${on ? C.brand : C.line}`,
                  borderRadius: 12,
                  padding: "11px 6px",
                  color: on ? C.brand : C.muted,
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: FONT,
                  transition: "background .15s ease, border-color .15s ease, color .15s ease",
                }}
              >
                {t.label}
              </button>
            );
          })}
        </div>
        <p style={{ color: C.muted, fontSize: 12, lineHeight: 1.5, margin: "10px 0 0" }}>
          {theme === "auto"
            ? "Sigue la configuración del sistema y cambia solo cuando lo haga el móvil."
            : "Se mantiene al cerrar y volver a abrir la app."}
        </p>
      </Panel>

      <ProfilePanel />

      <Panel style={{ padding: 17, marginBottom: 18 }}>
        <Label>Rutina</Label>
        <div style={{ color: C.chalk, fontSize: 15, fontWeight: 700, margin: "6px 0 4px" }}>
          {!routine
            ? "La de tu entrenador"
            : !routine.days.length
            ? "Sin rutina"
            : routine.generada
            ? `Generada · ${routine.days.length} días`
            : `Editada por ti · ${routine.days.length} días`}
        </div>
        <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.5, margin: "0 0 14px" }}>
          {routine && !routine.days.length
            ? "La semana está en blanco. Monta una nueva o recupera la de siempre."
            : "Contesta cuatro cosas y la app monta la rutina: reparte el volumen por músculo, pone los básicos primero y usa solo el material que haya."}
        </p>
        <div className="flex gap-2" style={{ flexWrap: "wrap" }}>
          <Btn variant="brand" onClick={() => setGenerando(true)}>Montar rutina</Btn>
          {routine && <Btn variant="quiet" onClick={onRestaurarRutina}>Volver a la original</Btn>}
        </div>
        {(!routine || routine.days.length > 0) && (
          <button
            onClick={() => setBorrandoRutina(true)}
            style={{ background: "none", border: "none", color: C.dim, fontSize: 12, cursor: "pointer", fontFamily: FONT, padding: "12px 0 0" }}
          >
            Borrar la rutina
          </button>
        )}
        {borrandoRutina && (
          <div style={{ marginTop: 12, padding: 13, borderRadius: 12, background: C.panel2 }}>
            <p style={{ color: C.chalk, fontSize: 13, lineHeight: 1.55, margin: "0 0 12px" }}>
              La semana se queda en blanco. <b>El historial no se toca</b>: las cargas van por
              ejercicio y siguen ahí. Puedes recuperar la original cuando quieras.
            </p>
            <div className="flex gap-2">
              <Btn variant="quiet" onClick={() => setBorrandoRutina(false)}>Cancelar</Btn>
              <Btn variant="danger" onClick={() => { onBorrarRutina(); setBorrandoRutina(false); }}>
                Borrar
              </Btn>
            </div>
          </div>
        )}
      </Panel>

      <BackupPanel />

      <Panel style={{ padding: 17, marginBottom: 18 }}>
        <Label>Ejercicios con imagen</Label>
        <div style={{ color: C.chalk, fontSize: 26, fontWeight: 800, margin: "6px 0 6px", fontVariantNumeric: "tabular-nums" }}>
          {Object.keys(media).length} / {exerciseCount}
        </div>
        <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.55, margin: "0 0 4px" }}>
          Guarda un GIF o imagen para cada ejercicio desde el carrete del móvil. Ocupado: {mediaKB} KB
          de unos 4.500 disponibles.
        </p>
      </Panel>

      <Panel style={{ padding: 17, marginBottom: 18 }}>
        <Label>Vídeos pendientes</Label>
        <div style={{ color: C.chalk, fontSize: 26, fontWeight: 800, margin: "6px 0 6px", fontVariantNumeric: "tabular-nums" }}>
          {missing} / {exerciseCount}
        </div>
        <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.55, margin: 0 }}>
          Pega el enlace de YouTube de cada ejercicio. Se guarda en el dispositivo y sustituye al valor del
          archivo de configuración.
        </p>
      </Panel>

      {Object.values(allExercises).map((ex) => {
        const vid = videos[ex.id]?.videoId;
        const img = media[ex.id];
        return (
          <div
            key={ex.id}
            style={{
              background: C.panel,
              border: `1px solid ${C.line}`,
              borderRadius: 12,
              padding: "12px 14px",
              marginBottom: 8,
            }}
          >
            <div className="flex items-center" style={{ gap: 12, marginBottom: 10 }}>
              <ExerciseMedia exerciseId={ex.id} videos={videos} media={media} size={46} radius={9} />
              <div style={{ color: C.chalk, fontSize: 13, fontWeight: 600, flex: 1, minWidth: 0 }}>
                {ex.name}
              </div>
            </div>

            <Label style={{ marginBottom: 5 }}>Imagen o GIF</Label>
            <div className="flex" style={{ gap: 8, marginBottom: 9 }}>
              <label
                style={{
                  flex: 1,
                  textAlign: "center",
                  background: C.panel2,
                  border: `1px solid ${C.line}`,
                  borderRadius: 9,
                  padding: "10px 8px",
                  color: img ? C.ok : C.muted,
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {img ? "✓ Cambiar archivo" : "Subir archivo"}
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onSetMedia(ex.id, f);
                    e.target.value = "";
                  }}
                />
              </label>
              {img && (
                <button
                  onClick={() => onSetMedia(ex.id, null)}
                  style={{
                    background: "transparent",
                    border: `1px solid ${C.line}`,
                    borderRadius: 9,
                    padding: "10px 14px",
                    color: C.muted,
                    fontSize: 12,
                    cursor: "pointer",
                    fontFamily: FONT,
                  }}
                >
                  Quitar
                </button>
              )}
            </div>

            <Label style={{ marginBottom: 5 }}>Vídeo de YouTube</Label>
            <input
              defaultValue={vid || ""}
              placeholder="Enlace o ID"
              onBlur={(e) => {
                const v = parseVideoId(e.target.value);
                if (v !== (vid || "")) onSetVideo(ex.id, v);
              }}
              style={{
                width: "100%",
                background: C.ink,
                border: `1px solid ${C.line}`,
                borderRadius: 9,
                padding: "10px 12px",
                color: C.chalk,
                fontSize: 13,
                outline: "none",
                boxSizing: "border-box",
                fontFamily: FONT,
              }}
            />
          </div>
        );
      })}

      {/* Las sustituciones del botón ⇄ se guardan por POSICIÓN (día:índice), así
          que si la rutina cambia, una sustitución vieja cae sobre un ejercicio
          distinto. Sin esto no hay manera de verlas ni de quitarlas en bloque. */}
      <div style={{ marginTop: 26 }}>
        <Label style={{ marginBottom: 8 }}>Sustituciones de ejercicio</Label>
        <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.55, margin: "0 0 12px" }}>
          {swapCount === 0
            ? "No tienes ninguna. Los cinco días muestran la rutina tal cual."
            : `Tienes ${swapCount} ${swapCount === 1 ? "ejercicio sustituido" : "ejercicios sustituidos"} con el botón ⇄. Se guardan por posición, así que si la rutina ha cambiado desde que la hiciste, puede estar tapando el ejercicio que toca.`}
        </p>
        {swapCount > 0 &&
          (!confirmSwaps ? (
            <Btn variant="quiet" onClick={() => setConfirmSwaps(true)}>
              Deshacer todas las sustituciones
            </Btn>
          ) : (
            <Panel style={{ padding: 16, borderColor: C.signal }}>
              <p style={{ color: C.chalk, fontSize: 14, margin: "0 0 14px", lineHeight: 1.5 }}>
                Los cinco días vuelven a los ejercicios de la rutina. Tu historial no se toca.
              </p>
              <div className="flex gap-2">
                <Btn
                  variant="signal"
                  onClick={() => {
                    onClearSwaps();
                    setConfirmSwaps(false);
                  }}
                >
                  Deshacer
                </Btn>
                <Btn variant="quiet" onClick={() => setConfirmSwaps(false)}>
                  Cancelar
                </Btn>
              </div>
            </Panel>
          ))}
      </div>

      <div style={{ marginTop: 26 }}>
        {!confirm ? (
          <Btn variant="quiet" onClick={() => setConfirm(true)}>
            Borrar todo el historial
          </Btn>
        ) : (
          <Panel style={{ padding: 16, borderColor: C.signal }}>
            <p style={{ color: C.chalk, fontSize: 14, margin: "0 0 14px", lineHeight: 1.5 }}>
              Se borran todas las series guardadas. No se puede deshacer.
            </p>
            <div className="flex gap-2">
              <Btn variant="signal" onClick={() => { onReset(); setConfirm(false); }}>
                Borrar
              </Btn>
              <Btn variant="quiet" onClick={() => setConfirm(false)}>
                Cancelar
              </Btn>
            </div>
          </Panel>
        )}
        {/* Atribución OBLIGATORIA por la licencia de RepDB, de donde salen las
            ilustraciones de los ejercicios. No la quites mientras estén las
            imágenes: la licencia exige un enlace visible en la pantalla de
            créditos, el README o el pie. */}
        <p style={{ color: C.dim, fontSize: 11.5, lineHeight: 1.5, margin: "26px 2px 0", textAlign: "center" }}>
          Ilustraciones de los ejercicios:{" "}
          <a
            href="https://repdb.co"
            target="_blank"
            rel="noreferrer"
            style={{ color: C.muted, textDecoration: "underline" }}
          >
            Exercise data by RepDB (repdb.co)
          </a>
        </p>
      </div>

      {generando && (
        <RoutineWizard
          customExercises={customExercises}
          tieneRutina={!!routine}
          onUse={(r, cfg) => {
            onUsarRutinaGenerada(r, cfg);
            setGenerando(false);
          }}
          onClose={() => setGenerando(false)}
        />
      )}
    </div>
  );
}

/* ============================================================================
   18b. DIETA
   ========================================================================== */
function NutritionForm({ initial, onCancel, onSave }) {
  const [sex, setSex] = useState(initial?.sex || "m");
  const [age, setAge] = useState(initial?.age ? String(initial.age) : "");
  const [heightCm, setHeightCm] = useState(initial?.heightCm ? String(initial.heightCm) : "");
  const [weightKg, setWeightKg] = useState(initial?.weightKg ?? "");
  const [activity, setActivity] = useState(initial?.activity || "moderate");
  const [goal, setGoal] = useState(initial?.goal || "recomp");

  const ageNum = Number(age);
  const heightNum = Number(heightCm);
  const weightNum = Number(weightKg);
  const valid = ageNum > 0 && ageNum < 100 && heightNum > 0 && heightNum < 250 && weightNum > 0 && weightNum < 300;

  const inputStyle = {
    width: "100%",
    background: C.panel2,
    border: `1px solid ${C.line}`,
    borderRadius: 11,
    padding: "12px 14px",
    color: C.chalk,
    fontSize: 16,
    outline: "none",
    boxSizing: "border-box",
    fontFamily: FONT,
  };

  const Pill = ({ active, onClick, children }) => (
    <button
      onClick={onClick}
      className="flex items-center justify-center"
      style={{
        flex: 1,
        padding: "11px 6px",
        borderRadius: 11,
        fontSize: 13,
        fontWeight: 600,
        cursor: "pointer",
        background: active ? C.panel2 : "transparent",
        color: active ? C.chalk : C.dim,
        border: `1px solid ${active ? C.dietAccent : C.line}`,
        fontFamily: FONT,
      }}
    >
      {children}
    </button>
  );

  return (
    <div>
      <Label style={{ marginBottom: 6 }}>Sexo</Label>
      <div className="flex gap-2" style={{ marginBottom: 14 }}>
        <Pill active={sex === "m"} onClick={() => setSex("m")}>
          Hombre
        </Pill>
        <Pill active={sex === "f"} onClick={() => setSex("f")}>
          Mujer
        </Pill>
      </div>

      <div className="flex gap-2" style={{ marginBottom: 14 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Label style={{ marginBottom: 6 }}>Edad</Label>
          <input
            value={age}
            onChange={(e) => setAge(e.target.value.replace(/[^\d]/g, ""))}
            inputMode="numeric"
            placeholder="30"
            style={inputStyle}
          />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <Label style={{ marginBottom: 6 }}>Altura (cm)</Label>
          <input
            value={heightCm}
            onChange={(e) => setHeightCm(e.target.value.replace(/[^\d]/g, ""))}
            inputMode="numeric"
            placeholder="175"
            style={inputStyle}
          />
        </div>
      </div>

      <Label style={{ marginBottom: 6 }}>Peso (kg)</Label>
      <div style={{ marginBottom: 14 }}>
        <Stepper value={weightKg} onChange={setWeightKg} step={0.5} decimals={1} />
      </div>

      <Label style={{ marginBottom: 6 }}>Nivel de actividad</Label>
      <select
        value={activity}
        onChange={(e) => setActivity(e.target.value)}
        style={{ ...inputStyle, marginBottom: 14, appearance: "none" }}
      >
        {Object.keys(ACTIVITY_FACTORS).map((a) => (
          <option key={a} value={a}>
            {ACTIVITY_LABELS[a]} — {ACTIVITY_DESCRIPTIONS[a]}
          </option>
        ))}
      </select>

      <Label style={{ marginBottom: 6 }}>Objetivo</Label>
      <div className="flex gap-2" style={{ marginBottom: 20 }}>
        {Object.keys(GOAL_LABELS).map((g) => (
          <Pill key={g} active={goal === g} onClick={() => setGoal(g)}>
            {GOAL_LABELS[g]}
          </Pill>
        ))}
      </div>

      <div className="flex gap-2">
        <Btn variant="quiet" onClick={onCancel} style={{ flex: 1 }}>
          Cancelar
        </Btn>
        <Btn
          variant="diet"
          disabled={!valid}
          onClick={() =>
            onSave({ sex, age: ageNum, heightCm: heightNum, weightKg: weightNum, activity, goal })
          }
          style={{ flex: 1 }}
        >
          Guardar
        </Btn>
      </div>
    </div>
  );
}

function NutritionResultCard({ targets, isTrainingToday }) {
  const Macro = ({ label, value }) => (
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ color: C.chalk, fontSize: 16, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>
        {value}g
      </div>
      <Label
        style={{
          marginTop: 2,
          letterSpacing: "0.03em",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {label}
      </Label>
    </div>
  );
  const DayCard = ({ title, day, active }) => (
    <div
      style={{
        flex: 1,
        minWidth: 0,
        background: active ? C.dietAccentDim : C.panel2,
        border: `1px solid ${active ? C.dietAccent : C.line}`,
        borderRadius: 14,
        padding: 14,
      }}
    >
      <div className="flex items-center justify-between" style={{ marginBottom: 10 }}>
        <Label>{title}</Label>
        {active && <span style={{ color: C.dietAccent, fontSize: 10, fontWeight: 800 }}>HOY</span>}
      </div>
      <div
        style={{
          color: C.chalk,
          fontSize: 22,
          fontWeight: 800,
          marginBottom: 10,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        {day.calories} <span style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>kcal</span>
      </div>
      <div className="flex" style={{ gap: 8 }}>
        <Macro label="Prot" value={day.protein} />
        <Macro label="Grasa" value={day.fat} />
        <Macro label="Carbs" value={day.carbs} />
      </div>
    </div>
  );
  return (
    <Panel style={{ padding: 18, marginBottom: 16 }}>
      <div className="flex" style={{ gap: 10, marginBottom: 16 }}>
        <div style={{ flex: 1 }}>
          <Label>Metabolismo basal</Label>
          <div style={{ color: C.chalk, fontSize: 19, fontWeight: 800, marginTop: 4 }}>{targets.bmr} kcal</div>
        </div>
        <div style={{ flex: 1 }}>
          <Label>Gasto total</Label>
          <div style={{ color: C.chalk, fontSize: 19, fontWeight: 800, marginTop: 4 }}>{targets.tdee} kcal</div>
        </div>
      </div>
      <div className="flex gap-2">
        <DayCard title="Entreno" day={targets.training} active={isTrainingToday} />
        <DayCard title="Descanso" day={targets.rest} active={!isTrainingToday} />
      </div>
    </Panel>
  );
}

function SafetyLimitNotice({ targets }) {
  if (!targets.anyLimited) return null;
  return (
    <Panel style={{ padding: 16, marginBottom: 16, border: `1px solid ${C.dietAccent}`, background: C.dietAccentDim }}>
      <div className="flex gap-2" style={{ alignItems: "flex-start" }}>
        <span style={{ color: C.dietAccent, fontSize: 15, lineHeight: 1.4, flexShrink: 0 }}>⚠</span>
        <p style={{ color: C.chalk, fontSize: 13, lineHeight: 1.55, margin: 0 }}>
          Ajustado al mínimo seguro: no se baja del metabolismo basal ({targets.bmr} kcal) ni de un déficit del
          25% sobre el gasto total ({targets.tdee} kcal).
        </p>
      </div>
    </Panel>
  );
}

function AdjustmentSuggestionCard({ suggestion, onApply }) {
  if (suggestion.code !== "increase" && suggestion.code !== "decrease") return null;
  const up = suggestion.code === "increase";
  return (
    <Panel style={{ padding: 16, marginBottom: 16, border: `1px solid ${C.dietAccent}` }}>
      <Label style={{ marginBottom: 8 }}>Ajuste sugerido</Label>
      <div style={{ color: C.dietAccent, fontSize: 15, fontWeight: 800, marginBottom: 6 }}>
        {up ? "Sube" : "Baja"} {Math.abs(suggestion.deltaKcal)} kcal/día
      </div>
      <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.55, margin: "0 0 14px" }}>
        En las últimas {suggestion.weeks} semanas tu peso cambió a un ritmo de {suggestion.actualWeeklyKg} kg/semana
        (esperado: {suggestion.expectedWeeklyKg} kg/semana). Es solo una sugerencia: se aplica cuando tú quieras.
      </p>
      <Btn variant="diet" onClick={() => onApply(suggestion.deltaKcal)}>
        Aplicar ajuste
      </Btn>
    </Panel>
  );
}

function WeightLogForm({ onLogWeight }) {
  const [date, setDate] = useState(todayISO());
  const [weight, setWeight] = useState("");
  const valid = Number(weight) > 0;
  return (
    <div style={{ marginBottom: 14 }}>
      <input
        type="date"
        value={date}
        max={todayISO()}
        onChange={(e) => setDate(e.target.value)}
        style={{
          width: "100%",
          background: C.panel2,
          border: `1px solid ${C.line}`,
          borderRadius: 11,
          padding: "12px 14px",
          color: C.chalk,
          fontSize: 16,
          outline: "none",
          boxSizing: "border-box",
          fontFamily: FONT,
          marginBottom: 10,
        }}
      />
      <div className="flex gap-2">
        <div style={{ flex: 1, minWidth: 0 }}>
          <Stepper value={weight} onChange={setWeight} step={0.1} decimals={1} />
        </div>
        <Btn
          variant="diet"
          disabled={!valid}
          onClick={() => {
            onLogWeight(Number(weight), date);
            setWeight("");
          }}
          style={{ width: 96, flexShrink: 0, padding: "0 4px" }}
        >
          Guardar
        </Btn>
      </div>
    </div>
  );
}

function WeightHistorySection({ weights, onDeleteWeight }) {
  const avgData = useMemo(() => movingAverage7(weights).slice(-30), [weights]);
  return (
    <div>
      <div
        style={{
          background: C.panel,
          border: `1px solid ${C.line}`,
          borderRadius: 14,
          padding: "14px 6px 6px",
          marginBottom: 14,
        }}
      >
        {avgData.length >= 2 ? (
          <Chart data={avgData} metric="weight" color={C.dietAccent} />
        ) : (
          <div style={{ color: C.muted, fontSize: 13, textAlign: "center", padding: "24px 6px" }}>
            Registra un par de días más para ver la gráfica (media móvil de 7 días).
          </div>
        )}
      </div>
      {!weights.length && (
        <div style={{ color: C.muted, fontSize: 14, textAlign: "center", padding: "10px 0" }}>
          Aún no hay pesos registrados.
        </div>
      )}
      {weights.slice(0, 10).map((w) => (
        <div
          key={w.date}
          className="flex items-center justify-between"
          style={{ padding: "11px 2px", borderBottom: `1px solid ${C.line}` }}
        >
          <span style={{ color: C.dim, fontSize: 12, fontVariantNumeric: "tabular-nums" }}>{fmtDate(w.date)}</span>
          <span style={{ color: C.chalk, fontSize: 15, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
            {w.weight} kg
          </span>
          <button
            onClick={() => onDeleteWeight(w.date)}
            aria-label={`Borrar peso del ${fmtDate(w.date)}`}
            style={{ background: "none", border: "none", color: C.dim, cursor: "pointer", padding: 4, fontSize: 13 }}
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

function MealSplitCard({ targets, isTrainingToday, mealCount, onSetMealCount }) {
  const [dayType, setDayType] = useState(isTrainingToday ? "training" : "rest");
  const day = targets[dayType];
  const meals = useMemo(() => splitIntoMeals(day, mealCount), [day, mealCount]);

  const Pill = ({ active, onClick, children }) => (
    <button
      onClick={onClick}
      style={{
        flex: 1,
        padding: "9px 6px",
        borderRadius: 10,
        fontSize: 12,
        fontWeight: 700,
        cursor: "pointer",
        background: active ? C.panel2 : "transparent",
        color: active ? C.chalk : C.dim,
        border: `1px solid ${active ? C.line2 : C.line}`,
        fontFamily: FONT,
      }}
    >
      {children}
    </button>
  );

  return (
    <Panel style={{ padding: 16, marginBottom: 16 }}>
      <Label style={{ marginBottom: 10 }}>Reparto por comidas</Label>

      <div className="flex gap-2" style={{ marginBottom: 12 }}>
        <Pill active={dayType === "training"} onClick={() => setDayType("training")}>
          Día de entreno
        </Pill>
        <Pill active={dayType === "rest"} onClick={() => setDayType("rest")}>
          Día de descanso
        </Pill>
      </div>

      <div className="flex items-center justify-between" style={{ marginBottom: 14 }}>
        <Label style={{ marginBottom: 0 }}>Nº de comidas</Label>
        <div className="flex gap-2">
          {[3, 4, 5, 6].map((n) => (
            <button
              key={n}
              onClick={() => onSetMealCount(n)}
              style={{
                width: 34,
                height: 34,
                borderRadius: "50%",
                fontSize: 13,
                fontWeight: 700,
                cursor: "pointer",
                background: mealCount === n ? C.dietAccent : "transparent",
                color: mealCount === n ? C.onAccent : C.dim,
                border: `1px solid ${mealCount === n ? C.dietAccent : C.line}`,
                fontFamily: FONT,
              }}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      {meals.map((m, i) => (
        <div
          key={i}
          className="flex items-center justify-between"
          style={{ padding: "11px 2px", borderBottom: i < meals.length - 1 ? `1px solid ${C.line}` : "none" }}
        >
          <span style={{ color: C.chalk, fontSize: 13, fontWeight: 700, width: 66, flexShrink: 0 }}>
            Comida {i + 1}
          </span>
          <span style={{ color: C.chalk, fontSize: 13, fontVariantNumeric: "tabular-nums" }}>{m.calories} kcal</span>
          <span style={{ color: C.dim, fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
            {m.protein}g · {m.fat}g · {m.carbs}g
          </span>
        </div>
      ))}
    </Panel>
  );
}

/* Cabecera plegable de la calculadora. Cerrada enseña el objetivo de HOY, que
   es el único número de todo ese bloque que se consulta a diario; el resto
   (basal, gasto total, el día que no toca, el aviso del mínimo seguro) solo
   importa cuando se revisan los datos. */
function CalcToggle({ abierta, hayPerfil, targets, isTrainingToday, onToggle }) {
  const hoy = hayPerfil && targets ? (isTrainingToday ? targets.training : targets.rest) : null;
  return (
    <button
      onClick={onToggle}
      aria-expanded={abierta}
      style={{
        width: "100%", textAlign: "left", background: C.panel,
        border: `1px solid ${C.line}`, borderRadius: 16, padding: "14px 16px",
        marginBottom: 16, cursor: "pointer", fontFamily: FONT, display: "block",
      }}
    >
      <div className="flex items-center justify-between" style={{ gap: 10 }}>
        <div style={{ minWidth: 0 }}>
          <Label>{hoy ? `Objetivo de hoy \u00b7 ${isTrainingToday ? "entreno" : "descanso"}` : "Calculadora de calor\u00edas"}</Label>
          <div style={{ color: C.chalk, fontSize: 15, fontWeight: 700, marginTop: 4,
            fontVariantNumeric: "tabular-nums" }}>
            {hoy
              ? <>{hoy.calories} <span style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>kcal</span>
                  <span style={{ fontSize: 12.5, fontWeight: 600, color: C.muted, marginLeft: 8 }}>
                    {hoy.protein}P {hoy.carbs}C {hoy.fat}G
                  </span></>
              : <span style={{ fontSize: 13.5, fontWeight: 600, color: C.muted }}>Sin rellenar</span>}
          </div>
        </div>
        <span aria-hidden="true" style={{ color: C.dim, fontSize: 17, flexShrink: 0,
          transform: abierta ? "rotate(90deg)" : "none", transition: "transform .15s" }}>›</span>
      </div>
    </button>
  );
}

/* --- REGISTRO DE COMIDAS --------------------------------------------------- */
function FoodResultRow({ food, onClick }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center w-full"
      style={{
        gap: 12,
        background: "transparent",
        border: `1px solid ${C.line}`,
        borderRadius: 12,
        padding: "10px 12px",
        marginBottom: 7,
        cursor: "pointer",
        fontFamily: FONT,
        textAlign: "left",
      }}
    >
      <span style={{ fontSize: 22, flexShrink: 0 }}>{food.emoji}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            color: C.chalk,
            fontSize: 13,
            fontWeight: 600,
            overflow: "hidden",
            textOverflow: "ellipsis",
            whiteSpace: "nowrap",
          }}
        >
          {food.name}
        </div>
        <div style={{ color: C.dim, fontSize: 11, marginTop: 2 }}>
          {food.brand ? `${food.brand} · ` : ""}
          {food.kcal100} kcal /100g
        </div>
      </div>
    </button>
  );
}

function FoodQuantityPicker({ food, onCancel, onConfirm }) {
  const [mode, setMode] = useState("grams"); // "grams" | "units"
  const [grams, setGrams] = useState(100);
  const [units, setUnits] = useState(1);
  const [gramsPerUnit, setGramsPerUnit] = useState(100);

  const totalGrams = mode === "grams" ? Number(grams) || 0 : (Number(units) || 0) * (Number(gramsPerUnit) || 0);
  const computed = computeFoodQuantity(food, totalGrams);

  const inputStyle = {
    background: C.panel2,
    border: `1px solid ${C.line}`,
    borderRadius: 11,
    padding: "10px 12px",
    color: C.chalk,
    fontSize: 16,
    outline: "none",
    boxSizing: "border-box",
    fontFamily: FONT,
  };

  return (
    <div style={{ padding: "4px 18px 18px" }}>
      <div className="flex items-center gap-2" style={{ marginBottom: 16 }}>
        <span style={{ fontSize: 26 }}>{food.emoji}</span>
        <div style={{ color: C.chalk, fontSize: 15, fontWeight: 700 }}>{food.name}</div>
      </div>

      <div className="flex gap-2" style={{ marginBottom: 14 }}>
        {[
          ["grams", "Gramos"],
          ["units", "Unidades"],
        ].map(([k, l]) => (
          <button
            key={k}
            onClick={() => setMode(k)}
            style={{
              flex: 1,
              padding: "10px 6px",
              borderRadius: 11,
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              background: mode === k ? C.panel2 : "transparent",
              color: mode === k ? C.chalk : C.dim,
              border: `1px solid ${mode === k ? C.dietAccent : C.line}`,
              fontFamily: FONT,
            }}
          >
            {l}
          </button>
        ))}
      </div>

      {mode === "grams" ? (
        <>
          <Label style={{ marginBottom: 6 }}>Cantidad (g)</Label>
          <Stepper value={grams} onChange={setGrams} step={10} />
        </>
      ) : (
        <div className="flex gap-2">
          <div style={{ flex: 1 }}>
            <Label style={{ marginBottom: 6 }}>Unidades</Label>
            <Stepper value={units} onChange={setUnits} step={1} compact />
          </div>
          <div style={{ flex: 1 }}>
            <Label style={{ marginBottom: 6 }}>g por unidad</Label>
            <input
              value={gramsPerUnit}
              onChange={(e) => setGramsPerUnit(e.target.value.replace(/[^\d]/g, ""))}
              inputMode="numeric"
              style={{ ...inputStyle, width: "100%", height: 48 }}
            />
          </div>
        </div>
      )}

      <div
        style={{
          background: C.panel2,
          border: `1px solid ${C.line}`,
          borderRadius: 12,
          padding: "14px 16px",
          margin: "16px 0",
        }}
      >
        <div style={{ color: C.chalk, fontSize: 20, fontWeight: 800, marginBottom: 6 }}>
          {computed.kcal} <span style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>kcal</span>
        </div>
        <div style={{ color: C.dim, fontSize: 12 }}>
          {computed.protein}g proteína · {computed.carbs}g hidratos · {computed.fat}g grasa · {computed.grams}g total
        </div>
      </div>

      <div className="flex gap-2">
        <Btn variant="quiet" onClick={onCancel} style={{ flex: 1 }}>
          Cancelar
        </Btn>
        <Btn
          variant="diet"
          disabled={totalGrams <= 0}
          onClick={() => onConfirm({ ...computed, foodId: food.id, name: food.name, emoji: food.emoji })}
          style={{ flex: 1 }}
        >
          Añadir
        </Btn>
      </div>
    </div>
  );
}

function CustomFoodForm({ onCancel, onSave }) {
  const [name, setName] = useState("");
  const [kcal100, setKcal100] = useState("");
  const [protein100, setProtein100] = useState("");
  const [carbs100, setCarbs100] = useState("");
  const [fat100, setFat100] = useState("");

  const valid =
    name.trim().length > 0 &&
    [kcal100, protein100, carbs100, fat100].every((v) => v !== "" && Number(v) >= 0 && Number.isFinite(Number(v)));

  const inputStyle = {
    width: "100%",
    background: C.panel2,
    border: `1px solid ${C.line}`,
    borderRadius: 11,
    padding: "12px 14px",
    color: C.chalk,
    fontSize: 16,
    outline: "none",
    boxSizing: "border-box",
    fontFamily: FONT,
  };

  return (
    <div style={{ padding: "4px 18px 18px" }}>
      <Label style={{ marginBottom: 6 }}>Nombre *</Label>
      <input
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="Ej. Tortilla de la abuela"
        style={{ ...inputStyle, marginBottom: 14 }}
      />
      <Label style={{ marginBottom: 6 }}>Por cada 100 g</Label>
      <div className="flex gap-2" style={{ marginBottom: 16 }}>
        {[
          ["kcal", kcal100, setKcal100],
          ["Prot g", protein100, setProtein100],
          ["Carbs g", carbs100, setCarbs100],
          ["Grasa g", fat100, setFat100],
        ].map(([ph, val, set]) => (
          <input
            key={ph}
            value={val}
            onChange={(e) => set(e.target.value.replace(/[^\d.]/g, ""))}
            inputMode="decimal"
            placeholder={ph}
            style={{ ...inputStyle, textAlign: "center", padding: "10px 4px" }}
          />
        ))}
      </div>
      <div className="flex gap-2">
        <Btn variant="quiet" onClick={onCancel} style={{ flex: 1 }}>
          Cancelar
        </Btn>
        <Btn
          variant="diet"
          disabled={!valid}
          onClick={() =>
            onSave({
              id: uid("food-custom"),
              source: "custom",
              name: name.trim(),
              brand: "",
              emoji: emojiForFood([], name),
              kcal100: Number(kcal100),
              protein100: Number(protein100),
              carbs100: Number(carbs100),
              fat100: Number(fat100),
            })
          }
          style={{ flex: 1 }}
        >
          Guardar
        </Btn>
      </div>
    </div>
  );
}

const hasCamera = () =>
  typeof navigator !== "undefined" && !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

/* Cámara + lectura de código de barras con @zxing/browser, cargado con
   import() dinámico para no meter la librería en el bundle principal (solo
   hace falta si el usuario llega a abrir el escáner). facingMode:
   "environment" (no exact) para pedir la cámara trasera en el móvil sin
   reventar en portátiles que solo tienen webcam frontal. */
function BarcodeScanner({ onDetect, onCancel }) {
  const videoRef = useRef(null);
  const [status, setStatus] = useState("starting"); // starting | scanning | denied | error

  useEffect(() => {
    let controls = null;
    let done = false;
    (async () => {
      try {
        const [{ BrowserMultiFormatReader }, { DecodeHintType, BarcodeFormat }] = await Promise.all([
          import("@zxing/browser"),
          import("@zxing/library"),
        ]);
        // Restringir a formatos de código de barras de producto: evita que
        // el lector pierda tiempo cada frame probando QR/DataMatrix/Aztec/
        // PDF417 (que nunca van a matchear un código de barras de comida) y
        // así decodifica más frames por segundo en un móvil real. TRY_HARDER
        // activa el modo de detección más agresivo de zxing (más CPU, pero
        // aquí es un escaneo puntual, no continuo en segundo plano).
        const hints = new Map();
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.ITF,
        ]);
        hints.set(DecodeHintType.TRY_HARDER, true);
        const reader = new BrowserMultiFormatReader(hints);
        // El callback recibe sus propios `controls` (3er argumento) porque
        // puede dispararse antes de que esta promesa resuelva y asigne la
        // variable de fuera — usar esa closure en vez del `c` externo evita
        // un ReferenceError (TDZ) que abortaba onDetect en silencio cuando
        // la detección era casi instantánea.
        const c = await reader.decodeFromConstraints(
          { video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 } } },
          videoRef.current,
          (result, _err, ctl) => {
            if (result && !done) {
              done = true;
              ctl.stop();
              onDetect(result.getText());
            }
          }
        );
        if (done) {
          c.stop();
          return;
        }
        controls = c;
        setStatus("scanning");
      } catch (e) {
        if (!done) setStatus(e && e.name === "NotAllowedError" ? "denied" : "error");
      }
    })();
    return () => {
      done = true;
      controls?.stop();
    };
  }, [onDetect]);

  return (
    <div style={{ padding: "4px 18px 18px" }}>
      <div
        style={{
          position: "relative",
          borderRadius: 16,
          overflow: "hidden",
          background: C.panel2,
          aspectRatio: "3 / 4",
          marginBottom: 14,
        }}
      >
        <video
          ref={videoRef}
          muted
          playsInline
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
        {status === "scanning" && (
          <div
            style={{
              position: "absolute",
              inset: "18% 10%",
              border: `2px solid ${C.dietAccent}`,
              borderRadius: 14,
              boxShadow: `0 0 0 999px ${C.spot}`,
            }}
          />
        )}
        {(status === "starting" || status === "denied" || status === "error") && (
          <div
            className="flex items-center justify-center"
            style={{ position: "absolute", inset: 0, padding: 20, textAlign: "center" }}
          >
            <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.6, margin: 0 }}>
              {status === "starting" && "Abriendo la cámara…"}
              {status === "denied" &&
                "Permiso de cámara denegado. Puedes activarlo en Ajustes del teléfono, o escribir el código a mano."}
              {status === "error" && "No se pudo acceder a la cámara. Puedes escribir el código a mano."}
            </p>
          </div>
        )}
      </div>
      <p style={{ color: C.muted, fontSize: 13, textAlign: "center", margin: "0 0 16px" }}>
        Apunta al código de barras del producto.
      </p>
      <Btn variant="quiet" onClick={onCancel}>
        Cancelar
      </Btn>
    </div>
  );
}

/* `onPickFood` lo usa la calculadora de equivalencias: ahí no se quiere
   registrar nada, solo coger el alimento con sus valores por 100 g. Con ese
   prop el selector devuelve el alimento y se cierra, sin pasar por la pantalla
   de cantidad. Reutilizarlo entero sale gratis y trae el buscador de Open Food
   Facts, el escáner y los recientes, que es justo lo que hace falta para un
   alimento que no está en ningún plan. */
/* Un alimento del catálogo (que viene como {kcal, p, c, g}) con la forma que
   espera el selector y el resto del diario ({kcal100, protein100, ...}). */
function catalogoAEntrada(id, f) {
  return {
    id: `base-${id}`,
    source: f.source || "estandar",
    name: f.name,
    brand: "",
    emoji: f.emoji,
    kcal100: f.kcal,
    protein100: f.p,
    carbs100: f.c,
    fat100: f.g,
    /* Se guarda para que la calculadora sepa el rol sin volver al catálogo. */
    role: f.role,
  };
}

/* Busca en el catálogo local por nombre, sin tildes y sin distinguir
   mayúsculas: "brocoli" tiene que encontrar "Brócoli". */
function buscarEnCatalogo(q) {
  const limpia = (t) =>
    String(t || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const query = limpia(q);
  if (query.length < 2) return [];
  const cat = catalogoPlan();
  const hits = [];
  for (const [id, f] of Object.entries(cat)) {
    const nombre = limpia(f.name);
    if (!nombre.includes(query)) continue;
    /* Los que EMPIEZAN por lo buscado van antes: con "pan" interesa más el
       pan que el panga. */
    hits.push({ empieza: nombre.startsWith(query) ? 0 : 1, entrada: catalogoAEntrada(id, f) });
  }
  /* Un plan importado puede traer un alimento que ya está en la tabla base
     con el mismo nombre, y ver dos filas idénticas no ayuda a nadie: se deja
     la primera, que por el orden de `catalogoPlan` es la del plan. */
  const vistos = new Set();
  return hits
    .sort((a, b) => a.empieza - b.empieza || a.entrada.name.localeCompare(b.entrada.name))
    .filter((h) => {
      const clave = limpia(h.entrada.name);
      if (vistos.has(clave)) return false;
      vistos.add(clave);
      return true;
    })
    .slice(0, 12)
    .map((h) => h.entrada);
}

function FoodPickerSheet({ meal, recentFoods, onAdd, onSaveRecent, onClose, onPickFood }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState([]);
  const [locales, setLocales] = useState([]); // del catálogo de la app
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null); // "offline" | "error" | null
  const [selectedFood, setSelectedFood] = useState(null);
  const [creating, setCreating] = useState(false);
  const [scanning, setScanning] = useState(false);

  useEffect(() => {
    const query = q.trim();
    if (!query) {
      setResults([]);
      setLocales([]);
      setError(null);
      setLoading(false);
      return;
    }
    /* El catálogo local responde en el mismo render, sin esperar al debounce
       ni a la red: es lo que hace que escribir "brócoli" enseñe algo al
       instante en vez de los 450 ms + viaje a Open Food Facts, que además
       para un genérico no devuelve nada aprovechable. */
    setLocales(looksLikeBarcode(query) ? [] : buscarEnCatalogo(query));
    setLoading(true);
    setError(null);
    const t = setTimeout(async () => {
      try {
        const items = looksLikeBarcode(query) ? await lookupOffBarcode(query).then((p) => (p ? [p] : [])) : await searchOffFoods(query);
        setResults(items);
      } catch (e) {
        setError(e?.message === "offline" ? "offline" : "error");
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 450);
    return () => clearTimeout(t);
  }, [q]);

  const recentList = Object.values(recentFoods || {}).sort((a, b) =>
    (b.lastUsed || "").localeCompare(a.lastUsed || "")
  );

  const title = creating
    ? "Alimento propio"
    : selectedFood
    ? "Cantidad"
    : scanning
    ? "Escanear código de barras"
    : onPickFood
    ? meal
    : `Añadir a ${meal}`;

  const handlePick = (food) => {
    if (onPickFood) {
      onSaveRecent(food);
      onPickFood(food);
      return;
    }
    setSelectedFood(food);
  };
  const handleConfirmQuantity = (entry) => {
    onSaveRecent(selectedFood);
    onAdd(entry);
  };
  const handleBarcodeDetected = useCallback((code) => {
    setScanning(false);
    setQ(code);
  }, []);

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: C.scrim,
        zIndex: 60,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 520,
          maxHeight: "88vh",
          display: "flex",
          flexDirection: "column",
          background: C.ink,
          borderRadius: "22px 22px 0 0",
          borderTop: `1px solid ${C.line2}`,
          paddingBottom: "calc(18px + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div style={{ width: 40, height: 4, background: C.line2, borderRadius: 4, margin: "10px auto 4px", flexShrink: 0 }} />

        <div className="flex items-center justify-between" style={{ padding: "8px 18px 10px", flexShrink: 0 }}>
          <Label>{title}</Label>
          {(selectedFood || creating || scanning) && (
            <button
              onClick={() => {
                setSelectedFood(null);
                setCreating(false);
                setScanning(false);
              }}
              style={{
                background: "none",
                border: "none",
                color: C.dietAccent,
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
                padding: 0,
                fontFamily: FONT,
              }}
            >
              ← Volver
            </button>
          )}
        </div>

        {selectedFood ? (
          <FoodQuantityPicker food={selectedFood} onCancel={() => setSelectedFood(null)} onConfirm={handleConfirmQuantity} />
        ) : creating ? (
          <CustomFoodForm
            onCancel={() => setCreating(false)}
            onSave={(f) => {
              setCreating(false);
              handlePick(f);
            }}
          />
        ) : scanning ? (
          <BarcodeScanner onDetect={handleBarcodeDetected} onCancel={() => setScanning(false)} />
        ) : (
          <>
            <div style={{ padding: "0 18px 12px", flexShrink: 0 }}>
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar alimento o pegar código de barras…"
                style={{
                  width: "100%",
                  background: C.panel2,
                  border: `1px solid ${C.line}`,
                  borderRadius: 11,
                  padding: "12px 14px",
                  color: C.chalk,
                  fontSize: 16,
                  outline: "none",
                  boxSizing: "border-box",
                  fontFamily: FONT,
                  marginBottom: 10,
                }}
              />
              <div className="flex gap-2" style={{ width: "100%" }}>
                {hasCamera() && (
                  <button
                    onClick={() => setScanning(true)}
                    className="flex items-center justify-center"
                    style={{
                      flex: 1,
                      background: "transparent",
                      border: `1px dashed ${C.line2}`,
                      borderRadius: 11,
                      padding: "11px 14px",
                      color: C.chalk,
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                      fontFamily: FONT,
                    }}
                  >
                    📷 Escanear
                  </button>
                )}
                <button
                  onClick={() => setCreating(true)}
                  className="flex items-center justify-center"
                  style={{
                    flex: 1,
                    background: "transparent",
                    border: `1px dashed ${C.line2}`,
                    borderRadius: 11,
                    padding: "11px 14px",
                    color: C.chalk,
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                    fontFamily: FONT,
                  }}
                >
                  + Crear alimento propio
                </button>
              </div>
            </div>

            <div style={{ overflowY: "auto", padding: "0 18px 8px" }}>
              {!q.trim() && (
                <>
                  <Label style={{ marginBottom: 6 }}>Recientes</Label>
                  {recentList.length === 0 && (
                    <div style={{ color: C.muted, fontSize: 13, padding: "10px 0 20px" }}>
                      Aún no tienes alimentos recientes. Búscalos por nombre o código de barras.
                    </div>
                  )}
                  {recentList.map((f) => (
                    <FoodResultRow key={f.id} food={f} onClick={() => handlePick(f)} />
                  ))}
                </>
              )}

              {/* Primero el catálogo de la app: sale al instante y es donde
                  están los genéricos (brócoli, clara de huevo, garbanzos
                  cocidos) que en Open Food Facts no existen de forma usable,
                  porque allí lo que hay son productos de marca. */}
              {q.trim() && locales.length > 0 && (
                <>
                  <Label style={{ marginBottom: 6 }}>En la app</Label>
                  {locales.map((f) => (
                    <FoodResultRow key={f.id} food={f} onClick={() => handlePick(f)} />
                  ))}
                  <Label style={{ margin: "14px 0 6px" }}>Productos con marca</Label>
                </>
              )}

              {q.trim() && loading && (
                <div style={{ color: C.muted, fontSize: 13, textAlign: "center", padding: "20px 0" }}>Buscando…</div>
              )}
              {/* Sin conexión o con la búsqueda caída, lo de la app SIGUE
                  estando: es local. Por eso el aviso cambia según haya salido
                  algo o no; decir "sin resultados" con diez alimentos en
                  pantalla sería absurdo. */}
              {q.trim() && !loading && error === "offline" && (
                <div style={{ color: C.muted, fontSize: 13, lineHeight: 1.6, padding: "12px 0" }}>
                  {locales.length
                    ? "Sin conexión: solo se ve lo que hay en la app."
                    : "Sin conexión: no se puede buscar en Open Food Facts ahora mismo. Prueba con un alimento reciente (abajo, si borras la búsqueda) o crea uno propio."}
                </div>
              )}
              {q.trim() && !loading && error === "error" && (
                <div style={{ color: C.muted, fontSize: 13, lineHeight: 1.6, padding: "12px 0" }}>
                  {locales.length
                    ? "No se pudo buscar entre los productos con marca."
                    : "No se pudo completar la búsqueda. Inténtalo de nuevo en unos segundos."}
                </div>
              )}
              {q.trim() && !loading && !error && results.length === 0 && locales.length === 0 && (
                <div style={{ color: C.muted, fontSize: 13, textAlign: "center", padding: "20px 0" }}>
                  Sin resultados para "{q}"
                </div>
              )}
              {q.trim() && !loading && !error && results.length === 0 && locales.length > 0 && (
                <div style={{ color: C.dim, fontSize: 12.5, padding: "4px 0 14px" }}>
                  Ningún producto con marca para "{q}".
                </div>
              )}
              {q.trim() &&
                !loading &&
                results.map((f) => <FoodResultRow key={f.id} food={f} onClick={() => handlePick(f)} />)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function FoodWeekStrip({ selected, onSelect, food }) {
  const week = useMemo(() => weekOf(selected), [selected]);
  const d0 = fromISO(week[0]);
  const d6 = fromISO(week[6]);
  const monthLabel =
    d0.getMonth() === d6.getMonth()
      ? `${MONTHS[d0.getMonth()]} ${d0.getFullYear()}`
      : `${MONTHS[d0.getMonth()].slice(0, 3)} – ${MONTHS[d6.getMonth()].slice(0, 3)} ${d6.getFullYear()}`;

  const Arrow = ({ dir }) => (
    <button
      onClick={() => onSelect(addDays(selected, dir * 7))}
      style={{ background: "none", border: "none", cursor: "pointer", padding: "6px 10px", lineHeight: 0 }}
      aria-label={dir < 0 ? "Semana anterior" : "Semana siguiente"}
    >
      <svg width="13" height="21" viewBox="0 0 13 21" fill="none">
        <path
          d={dir < 0 ? "M11 2L3 10.5L11 19" : "M2 2L10 10.5L2 19"}
          stroke={C.dietAccent}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </button>
  );

  return (
    <div style={{ padding: "0 0 14px" }}>
      <div className="flex items-center justify-between" style={{ marginBottom: 12 }}>
        <Arrow dir={-1} />
        <div style={{ color: C.chalk, fontSize: 17, fontWeight: 700, letterSpacing: "-0.01em" }}>{monthLabel}</div>
        <Arrow dir={1} />
      </div>
      <div className="flex" style={{ gap: 6 }}>
        {week.map((dt, i) => {
          const hasFood = MEALS.some((m) => (food[dt]?.[m] || []).length > 0);
          const isSel = dt === selected;
          const isToday = dt === todayISO();
          return (
            <button
              key={dt}
              onClick={() => onSelect(dt)}
              style={{
                flex: 1,
                minWidth: 0,
                aspectRatio: "1 / 1",
                borderRadius: "50%",
                border: `2.5px solid ${isSel ? C.dietAccent : hasFood ? C.dietAccent : C.line}`,
                background: isSel ? C.dietAccent : "transparent",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                cursor: "pointer",
                fontFamily: FONT,
                padding: 0,
              }}
            >
              <span style={{ fontSize: 10, fontWeight: 600, color: isSel ? C.onAccent : C.muted, lineHeight: 1.3 }}>
                {WD[i]}
              </span>
              <span
                style={{
                  fontSize: 16,
                  fontWeight: 700,
                  color: isSel ? C.onAccent : C.chalk,
                  fontVariantNumeric: "tabular-nums",
                  lineHeight: 1.15,
                  textDecoration: isToday && !isSel ? "underline" : "none",
                  textUnderlineOffset: 2,
                }}
              >
                {fromISO(dt).getDate()}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function DailyFoodSummary({ consumed, target }) {
  const Bar = ({ label, value, goal }) => {
    const pct = goal > 0 ? Math.min(100, Math.round((value / goal) * 100)) : 0;
    return (
      <div style={{ marginBottom: 10 }}>
        <div className="flex items-center justify-between" style={{ marginBottom: 5 }}>
          <Label style={{ marginBottom: 0 }}>{label}</Label>
          <span style={{ color: C.chalk, fontSize: 12, fontVariantNumeric: "tabular-nums" }}>
            {value}g / {goal}g
          </span>
        </div>
        <div style={{ height: 6, background: C.line, borderRadius: 3 }}>
          <div style={{ width: `${pct}%`, height: "100%", background: C.dietAccent, borderRadius: 3 }} />
        </div>
      </div>
    );
  };
  return (
    <Panel style={{ padding: 16, marginBottom: 16 }}>
      <div className="flex items-end justify-between" style={{ marginBottom: 14 }}>
        <Label>Consumido</Label>
        <div style={{ color: C.chalk, fontSize: 20, fontWeight: 800, fontVariantNumeric: "tabular-nums" }}>
          {consumed.kcal}
          <span style={{ fontSize: 12, fontWeight: 600, color: C.muted }}>
            {" "}
            / {target ? target.calories : "—"} kcal
          </span>
        </div>
      </div>
      {target ? (
        <>
          <Bar label="Proteína" value={consumed.protein} goal={target.protein} />
          <Bar label="Hidratos" value={consumed.carbs} goal={target.carbs} />
          <Bar label="Grasa" value={consumed.fat} goal={target.fat} />
        </>
      ) : (
        <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.5, margin: 0 }}>
          Completa la calculadora de arriba para ver tu objetivo diario junto al consumo.
        </p>
      )}
    </Panel>
  );
}

/* Una línea del plan: casilla + alimento + cantidad. Marcarla la registra en
   el diario; desmarcarla la quita. Las ya comidas se ven atenuadas. */
/* Alternativas a una línea del plan, con la cantidad ya ajustada para cuadrar
   el macro que aporta. Muestra el macro que de verdad se consigue y el desvío
   cuando el redondeo no permite clavarlo (típico de lo que va por unidades). */
function SwapFoodSheet({ entry, mealEntries = [], planFoods, onPick, onRestore, onClose }) {
  const base = planFoods[entry.foodId];
  const alts = useMemo(
    () => (base ? equivalenciasPara(entry.foodId, entry.qty, planFoods) : []),
    [entry.foodId, entry.qty, planFoods]
  );
  const ETIQ = { p: "proteína", c: "hidratos", g: "grasa", kcal: "kcal" };
  const macroEtiq = alts.length ? ETIQ[alts[0].macro] || "aportación" : "aportación";

  /* Dos bloques: las que cuadran solas y las que necesitan compensar su exceso
     con otro alimento de la comida. La compensación se calcula ANTES de
     mostrarla, para que el usuario vea el ajuste completo y no acepte a
     ciegas. */
  const { directas, conAjuste } = useMemo(() => {
    const directas = [];
    const conAjuste = [];
    for (const a of alts) {
      if (a.cuadra) {
        directas.push(a);
        continue;
      }
      if (Math.abs(a.desvio) > MARGEN_MACRO) continue; // no iguala el macro: no sirve
      const comp = compensarKcal(a.deltaKcal, mealEntries, planFoods, entry.planKey);
      /* Sin nada que ajustar, o con un residuo que sigue fuera de margen, la
         alternativa no cuadra ni compensando: fuera. Mejor no ofrecerla que
         ofrecerla descuadrada. */
      if (!comp.ajustes.length || Math.abs(comp.residuo) > MARGEN_KCAL) continue;
      conAjuste.push({ ...a, comp });
    }
    return { directas, conAjuste };
  }, [alts, mealEntries, planFoods, entry.planKey]);

  const fila = (a, ajuste) => (
    <button
      key={a.id}
      onClick={() =>
        onPick([
          { planKey: entry.planKey, sub: { food: a.id, qty: a.qty } },
          ...(ajuste ? ajuste.ajustes.map((x) => ({ planKey: x.planKey, sub: { food: x.food, qty: x.a } })) : []),
        ])
      }
      className="flex items-center"
      style={{ width: "100%", gap: 11, padding: "12px 2px", borderTop: `1px solid ${C.line}`, background: "none", border: "none", borderTopStyle: "solid", cursor: "pointer", textAlign: "left", fontFamily: FONT }}
    >
      <span style={{ fontSize: 19, flexShrink: 0 }}>{a.emoji}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: C.chalk, fontSize: 14, fontWeight: 600 }}>{a.name}</div>
        <div style={{ color: C.dim, fontSize: 11.5, marginTop: 2, fontVariantNumeric: "tabular-nums" }}>
          {a.kcal} kcal · {a.logrado} {a.macro === "kcal" ? "kcal" : `g de ${ETIQ[a.macro]}`}
        </div>
        {ajuste && (
          <div style={{ color: C.progAccent, fontSize: 11.5, marginTop: 3, lineHeight: 1.45 }}>
            {ajuste.ajustes
              .map((x) => `${x.name.toLowerCase()} ${x.de} → ${x.a}${x.unit === "ud" ? " ud" : " g"}`)
              .join(" · ")}
          </div>
        )}
      </div>
      <div style={{ color: C.dietAccent, fontSize: 16, fontWeight: 800, flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
        {a.qtyLabel}
      </div>
    </button>
  );

  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, background: C.scrim, zIndex: 80, display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxWidth: 520, maxHeight: "86vh", overflowY: "auto", background: C.ink, borderRadius: "22px 22px 0 0", borderTop: `1px solid ${C.line2}`, padding: 18, paddingBottom: "calc(18px + env(safe-area-inset-bottom, 0px))" }}
      >
        <div style={{ color: C.chalk, fontSize: 19, fontWeight: 800, marginBottom: 4 }}>
          Cambiar {entry.name.toLowerCase()}
        </div>
        <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.5, margin: "0 0 4px" }}>
          {entry.qtyLabel} · {entry.kcal} kcal · {entry.protein} g de proteína
        </p>
        <p style={{ color: C.dim, fontSize: 12, lineHeight: 1.5, margin: "0 0 16px" }}>
          Cantidades ajustadas para darte la misma {macroEtiq} sin pasarte de{" "}
          {MARGEN_KCAL} kcal. Solo para hoy.
        </p>

        {entry.sustituido && (
          <div style={{ marginBottom: 14 }}>
            <Btn variant="quiet" onClick={onRestore}>Volver al alimento del plan</Btn>
          </div>
        )}

        {!directas.length && !conAjuste.length ? (
          <p style={{ color: C.muted, fontSize: 14, lineHeight: 1.5 }}>
            No hay ninguna alternativa que cuadre la {macroEtiq} y las calorías de este
            alimento.
          </p>
        ) : (
          <>
            {directas.length > 0 && (
              <>
                <Label style={{ marginBottom: 2 }}>Cuadran solas</Label>
                {directas.map((a) => fila(a, null))}
              </>
            )}
            {conAjuste.length > 0 && (
              <>
                <Label style={{ margin: "22px 0 2px" }}>Cuadran ajustando la comida</Label>
                <p style={{ color: C.dim, fontSize: 11.5, lineHeight: 1.45, margin: "0 0 2px" }}>
                  Traen calorías de más, así que se recorta otro alimento de esta comida.
                  El ajuste va indicado en cada una.
                </p>
                {conAjuste.map((a) => fila(a, a.comp))}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* Recuadro de la izquierda de cada línea del plan. Usa la foto del alimento
   si la tiene y, si no, el emoji a buen tamaño. Lo importante es que el hueco
   mida SIEMPRE lo mismo: si la fila encogiera cuando falta la foto, la lista
   quedaría con los nombres bailando de un renglón a otro. */
function FoodThumb({ entry, size = 52 }) {
  const [falla, setFalla] = useState(false);
  const foto = entry.foto && !falla ? entry.foto : null;
  return (
    <div
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: 12,
        background: C.panel2,
        border: `1px solid ${C.line}`,
        overflow: "hidden",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {foto ? (
        <img
          src={foto}
          alt=""
          loading="lazy"
          onError={() => setFalla(true)}
          style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
        />
      ) : (
        <span style={{ fontSize: Math.round(size * 0.52), lineHeight: 1 }}>{entry.emoji}</span>
      )}
    </div>
  );
}

function PlanRow({ entry, checked, onToggle, onEditFood, onSwapFood, soloLectura }) {
  const [abierto, setAbierto] = useState(false);
  /* Un plato trae sus ingredientes dentro; un alimento suelto, no. */
  const esPlato = !!(entry.ingredientes && entry.ingredientes.length);
  /* La fila entera se abre: dentro están la receta (si es un plato) y las
     acciones. Antes ⇄ y ✎ vivían en la propia fila y, con la miniatura
     delante, no cabía nada sin apretujarlo. */
  const hayDetalle = esPlato || !soloLectura;

  return (
    <div style={{ borderTop: `1px solid ${C.line}`, opacity: checked ? 0.6 : 1 }}>
    <div className="flex items-center" style={{ gap: 11, padding: "10px 0" }}>
      {!soloLectura && (
        <button
          onClick={onToggle}
          aria-label={`${checked ? "Desmarcar" : "Marcar"} ${entry.name}`}
          style={{
            width: 26, height: 26, flexShrink: 0, borderRadius: "50%",
            border: `2px solid ${checked ? C.dietAccent : C.line2}`,
            background: checked ? C.dietAccent : "transparent",
            cursor: "pointer", display: "flex", alignItems: "center",
            justifyContent: "center", padding: 0,
          }}
        >
          {checked && (
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
              <path d="M5 12.5L10 17.5L19 7" stroke={C.onAccent} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          )}
        </button>
      )}
      <FoodThumb entry={entry} />
      <div
        style={{ flex: 1, minWidth: 0, cursor: hayDetalle ? "pointer" : "default" }}
        onClick={() => hayDetalle && setAbierto((x) => !x)}
      >
        <div
          style={{
            color: C.chalk, fontSize: 14.5, fontWeight: 600, lineHeight: 1.3,
            textDecoration: checked ? "line-through" : "none",
          }}
        >
          {entry.name}
        </div>
        <div style={{ color: C.dim, fontSize: 12, marginTop: 2, fontVariantNumeric: "tabular-nums" }}>
          {entry.racion || `${entry.kcal} kcal`}
          {entry.sustituido && <span style={{ color: C.dietAccent }}> · cambiado</span>}
        </div>
      </div>
      <div className="flex items-center" style={{ gap: 7, flexShrink: 0 }}>
        {!esPlato && (
          <span style={{ color: C.chalk, fontSize: 14, fontWeight: 600, fontVariantNumeric: "tabular-nums" }}>
            {entry.qtyLabel}
          </span>
        )}
        {hayDetalle && (
          <span
            aria-hidden="true"
            style={{
              color: C.dim, fontSize: 15, lineHeight: 1, display: "inline-block",
              transform: abierto ? "rotate(90deg)" : "none", transition: "transform .15s",
            }}
          >
            ›
          </span>
        )}
      </div>
    </div>

    {abierto && (
      <div style={{ padding: "2px 0 12px", paddingLeft: soloLectura ? 63 : 37 }}>
        {esPlato &&
          entry.ingredientes.map((ing, i) => (
            <div key={i} className="flex items-center justify-between" style={{ gap: 10, padding: "3px 0" }}>
              <span style={{ color: C.muted, fontSize: 12.5, minWidth: 0 }}>{ing.name}</span>
              <span style={{ color: C.dim, fontSize: 12, flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
                {ing.qty}
              </span>
            </div>
          ))}
        {esPlato && entry.receta && (
          <p style={{ color: C.dim, fontSize: 12, lineHeight: 1.55, margin: "9px 0 0", whiteSpace: "pre-line" }}>
            {entry.receta}
          </p>
        )}
        {!soloLectura && (
          <div className="flex items-center" style={{ gap: 8, marginTop: esPlato ? 12 : 2, flexWrap: "wrap" }}>
            <span style={{ color: C.dim, fontSize: 11.5, fontVariantNumeric: "tabular-nums" }}>
              {entry.kcal} kcal · {entry.protein}P {entry.carbs}C {entry.fat}G
              {entry.source !== "etiqueta" && " · sin etiqueta"}
            </span>
            <span style={{ flex: 1 }} />
            {onSwapFood && !esPlato && (
              <button
                onClick={onSwapFood}
                style={{ background: "none", border: `1px solid ${entry.sustituido ? C.dietAccent : C.line2}`, borderRadius: 9, color: entry.sustituido ? C.dietAccent : C.muted, cursor: "pointer", padding: "6px 10px", fontSize: 11.5, fontWeight: 600, fontFamily: FONT }}
              >
                ⇄ Cambiar
              </button>
            )}
            <button
              onClick={onEditFood}
              style={{ background: "none", border: `1px solid ${C.line2}`, borderRadius: 9, color: C.muted, cursor: "pointer", padding: "6px 10px", fontSize: 11.5, fontWeight: 600, fontFamily: FONT }}
            >
              ✎ Valores
            </button>
          </div>
        )}
      </div>
    )}
    </div>
  );
}

const SUPPS_DEFAULT = { lista: [], tomado: {} };

/* Sugerencias de un toque para no obligar a teclear el primero. Son solo eso,
   sugerencias: la dosis se puede editar después. La creatina va primero y con
   5 g porque es la dosis de mantenimiento estándar. */
const SUPPS_SUGERIDOS = [
  { nombre: "Creatina", dosis: "5 g", emoji: "⚡" },
  { nombre: "Proteína en polvo", dosis: "30 g", emoji: "🥛" },
  { nombre: "Vitamina D", dosis: "1 cápsula", emoji: "☀️" },
  { nombre: "Omega 3", dosis: "1 cápsula", emoji: "🐟" },
  { nombre: "Magnesio", dosis: "1 cápsula", emoji: "💊" },
];

/* Días seguidos tomando TODO lo de la lista, contando hacia atrás desde hoy.
   Hoy sin terminar no rompe la racha: a las 9 de la mañana casi nadie se ha
   tomado ya los suplementos del día, y ver "0 días" ahí sería desmoralizante
   y falso. Por eso, si hoy está incompleto, se cuenta desde ayer. */
function rachaSupps(supps, hoyISO) {
  const lista = supps.lista || [];
  if (!lista.length) return 0;
  const completo = (iso) => {
    const hechos = (supps.tomado || {})[iso] || [];
    return lista.every((x) => hechos.includes(x.id));
  };
  const d = new Date(hoyISO + "T12:00:00");
  if (!completo(hoyISO)) d.setDate(d.getDate() - 1);
  let n = 0;
  while (completo(d.toISOString().slice(0, 10)) && n < 3650) {
    n += 1;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/* Un registro por día crece para siempre y localStorage tiene ~5 MB para
   TODA la app, con los GIFs de los ejercicios compitiendo por el mismo
   hueco. Se guardan 400 días: más que de sobra para la racha y para mirar
   atrás, y acotado. */
function podarTomado(tomado, hoyISO) {
  const limite = new Date(hoyISO + "T12:00:00");
  limite.setDate(limite.getDate() - 400);
  const corte = limite.toISOString().slice(0, 10);
  const out = {};
  for (const [iso, ids] of Object.entries(tomado || {})) {
    if (iso >= corte && ids && ids.length) out[iso] = ids;
  }
  return out;
}

/* ── Calculadora de equivalencias ──────────────────────────────────────
   "Tengo que ponerme 30 g de queso de untar pero tengo mozzarella." El botón
   ⇄ del plan ya hacía esto, pero solo entre alimentos del catálogo y solo
   sobre una línea del plan; aquí los dos alimentos pueden ser cualquiera,
   incluidos los que no están en ningún plan, porque se cogen del buscador de
   Open Food Facts. */

/* Los alimentos vienen en DOS formas distintas según de dónde salgan: los del
   plan traen {kcal, p, c, g} y los de Open Food Facts {kcal100, protein100,
   carbs100, fat100}. Esto los deja a todos iguales para poder calcular. */
function normalizarAlimento(f) {
  if (!f) return null;
  const esPlan = f.kcal !== undefined && f.p !== undefined;
  return {
    nombre: f.name || f.nombre || "",
    emoji: f.emoji || "\U0001f37d️",
    /* Los del plan pueden ir por unidades (1 huevo); los de Open Food Facts
       siempre vienen por 100 g. */
    unidad: esPlan && f.unit === "ud" ? "ud" : "g",
    por: esPlan
      ? { kcal: f.kcal, p: f.p, c: f.c, g: f.g }
      : { kcal: f.kcal100, p: f.protein100, c: f.carbs100, g: f.fat100 },
  };
}

/* Qué macro tiene sentido igualar, mirando de dónde vienen las calorías del
   alimento que se quita. Un queso de untar es grasa, el pollo es proteína y
   el arroz hidratos; cuando ninguno manda con claridad (un plato mezclado),
   lo honesto es igualar las calorías. */
function macroDominante(por) {
  if (!por || !por.kcal) return "kcal";
  const reparto = { p: por.p * 4, c: por.c * 4, g: por.g * 9 };
  const total = reparto.p + reparto.c + reparto.g;
  if (!total) return "kcal";
  const [clave, valor] = Object.entries(reparto).sort((a, b) => b[1] - a[1])[0];
  return valor / total >= 0.45 ? clave : "kcal";
}

/* Paso de redondeo según el tamaño: a 5 g como en el resto de la app, pero a
   1 g por debajo de 50. En un queso o un aceite la respuesta cae en 15 g, y
   ahí redondear de cinco en cinco es un error del 30%. */
function redondearCantidad(x, unidad) {
  if (unidad === "ud") return Math.max(1, Math.round(x));
  if (x < 50) return Math.max(1, Math.round(x));
  return Math.round(x / 5) * 5;
}

function EquivalenciaSheet({ recentFoods, planFoods, onSaveRecent, onClose }) {
  const [quito, setQuito] = useState(null);
  const [pongo, setPongo] = useState(null);
  const [cantidad, setCantidad] = useState("");
  const [macro, setMacro] = useState(null); // null = el que decida el alimento
  const [eligiendo, setEligiendo] = useState(null); // "quito" | "pongo"

  const a = useMemo(() => normalizarAlimento(quito), [quito]);
  const b = useMemo(() => normalizarAlimento(pongo), [pongo]);
  const macroUsado = macro || (a ? macroDominante(a.por) : "kcal");

  const calculo = useMemo(() => {
    const qty = parseFloat(String(cantidad).replace(",", "."));
    if (!a || !b || !qty || qty <= 0) return null;
    const factorA = a.unidad === "ud" ? qty : qty / 100;
    const objetivo = {
      kcal: a.por.kcal * factorA,
      p: a.por.p * factorA,
      c: a.por.c * factorA,
      g: a.por.g * factorA,
    };
    const porB = b.por[macroUsado];
    /* Sin ese macro en el alimento nuevo no hay nada que igualar: 0 g de
       grasa no pueden dar los 3 g de grasa que se quitan, por mucho que se
       suba la cantidad. */
    if (!porB) return { imposible: true, objetivo };
    const bruto = (objetivo[macroUsado] / porB) * (b.unidad === "ud" ? 1 : 100);
    const cant = redondearCantidad(bruto, b.unidad);
    const factorB = b.unidad === "ud" ? cant : cant / 100;
    const logrado = {
      kcal: b.por.kcal * factorB,
      p: b.por.p * factorB,
      c: b.por.c * factorB,
      g: b.por.g * factorB,
    };
    return { cant, objetivo, logrado };
  }, [a, b, cantidad, macroUsado]);

  const ranura = (quien, valor, etiqueta) => (
    <button
      onClick={() => setEligiendo(quien)}
      style={{
        width: "100%", textAlign: "left", background: C.panel2,
        border: `1px solid ${C.line2}`, borderRadius: 12, padding: "13px 14px",
        cursor: "pointer", fontFamily: FONT, display: "flex",
        alignItems: "center", gap: 11,
      }}
    >
      <span style={{ fontSize: 22, flexShrink: 0 }}>{valor ? valor.emoji : "＋"}</span>
      <span style={{ minWidth: 0, flex: 1 }}>
        <span style={{ display: "block", color: C.dim, fontSize: 11, fontWeight: 700, letterSpacing: 0.5 }}>
          {etiqueta}
        </span>
        <span style={{ display: "block", color: valor ? C.chalk : C.muted, fontSize: 14.5, fontWeight: 600, marginTop: 2 }}>
          {valor ? valor.nombre : "Elegir alimento"}
        </span>
      </span>
    </button>
  );

  const MACROS = [
    ["kcal", "Calorías"],
    ["p", "Proteína"],
    ["c", "Hidratos"],
    ["g", "Grasa"],
  ];
  const unidades = (x, u) => (u === "ud" ? `${x} ud` : `${x} g`);
  const fila = (nombre, clave, dec) => {
    if (!calculo || calculo.imposible) return null;
    const o = calculo.objetivo[clave];
    const l = calculo.logrado[clave];
    const r = (v) => (dec ? Math.round(v * 10) / 10 : Math.round(v));
    const dif = r(l) - r(o);
    const esElIgualado = clave === macroUsado;
    return (
      <div key={clave} className="flex items-center justify-between" style={{ padding: "7px 0", gap: 10 }}>
        <span style={{ color: esElIgualado ? C.chalk : C.muted, fontSize: 13, fontWeight: esElIgualado ? 600 : 400 }}>
          {nombre}
        </span>
        <span style={{ color: C.dim, fontSize: 13, fontVariantNumeric: "tabular-nums" }}>
          {r(o)} <span style={{ opacity: 0.5 }}>→</span>{" "}
          <span style={{ color: C.chalk, fontWeight: 600 }}>{r(l)}</span>
          {dif !== 0 && (
            <span style={{ color: Math.abs(dif) > (clave === "kcal" ? MARGEN_KCAL : 3) ? C.progAccent : C.dim, marginLeft: 6 }}>
              {dif > 0 ? "+" : ""}{r(dif)}
            </span>
          )}
        </span>
      </div>
    );
  };

  if (eligiendo) {
    return (
      <FoodPickerSheet
        meal={eligiendo === "quito" ? "Lo que toca" : "Lo que tengo"}
        recentFoods={recentFoods}
        onSaveRecent={onSaveRecent}
        onClose={() => setEligiendo(null)}
        onPickFood={(f) => {
          if (eligiendo === "quito") {
            setQuito(f);
            /* El macro vuelve a decidirlo el alimento: el que estaba elegido
               era para el anterior y puede no tener sentido para este. */
            setMacro(null);
          } else setPongo(f);
          setEligiendo(null);
        }}
      />
    );
  }

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed", inset: 0, background: C.scrim, zIndex: 60,
        display: "flex", alignItems: "flex-end",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%", maxHeight: "92vh", overflowY: "auto",
          background: C.panel, borderRadius: "20px 20px 0 0",
          padding: `18px 18px calc(18px + env(safe-area-inset-bottom))`,
        }}
      >
        <div className="flex items-center justify-between" style={{ marginBottom: 15 }}>
          <div style={{ color: C.chalk, fontSize: 17, fontWeight: 700 }}>Equivalencia</div>
          <button
            onClick={onClose}
            style={{ background: "none", border: "none", color: C.muted, fontSize: 22, cursor: "pointer", padding: 0, lineHeight: 1 }}
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>

        {ranura("quito", a, "LO QUE TOCA")}

        <div className="flex items-center" style={{ gap: 10, margin: "11px 0" }}>
          <input
            inputMode="decimal"
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
            placeholder="Cantidad"
            style={{
              flex: 1, background: C.panel2, border: `1px solid ${C.line2}`,
              borderRadius: 12, padding: "13px 14px", color: C.chalk,
              fontSize: 16, fontFamily: FONT, outline: "none",
              fontVariantNumeric: "tabular-nums",
            }}
          />
          <span style={{ color: C.muted, fontSize: 14, flexShrink: 0, width: 26 }}>
            {a ? (a.unidad === "ud" ? "ud" : "g") : "g"}
          </span>
        </div>

        {ranura("pongo", b, "LO QUE TENGO")}

        <div style={{ marginTop: 16 }}>
          <div style={{ color: C.dim, fontSize: 11, fontWeight: 700, letterSpacing: 0.5, marginBottom: 8 }}>
            IGUALAR
          </div>
          <div className="flex" style={{ gap: 7, flexWrap: "wrap" }}>
            {MACROS.map(([clave, nombre]) => {
              const activo = clave === macroUsado;
              return (
                <button
                  key={clave}
                  onClick={() => setMacro(clave)}
                  style={{
                    borderRadius: 999, padding: "8px 14px",
                    border: `1px solid ${activo ? "transparent" : C.line2}`,
                    background: activo ? C.dietAccent : "transparent",
                    color: activo ? C.onAccent : C.muted,
                    fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: FONT,
                  }}
                >
                  {nombre}
                </button>
              );
            })}
          </div>
          {a && !macro && (
            <div style={{ color: C.dim, fontSize: 11.5, marginTop: 8, lineHeight: 1.45 }}>
              Elegido automáticamente: de ahí vienen casi todas las calorías de{" "}
              {a.nombre.toLowerCase()}. Tócalo para cambiarlo.
            </div>
          )}
        </div>

        {calculo && calculo.imposible && (
          <div style={{ color: C.muted, fontSize: 13, lineHeight: 1.5, marginTop: 18, padding: 13, background: C.panel2, borderRadius: 12 }}>
            {b.nombre} no tiene {MACROS.find(([k]) => k === macroUsado)[1].toLowerCase()}, así que por ahí
            no hay equivalencia posible. Prueba a igualar las calorías.
          </div>
        )}

        {calculo && !calculo.imposible && (
          <div style={{ marginTop: 18, padding: 15, background: C.panel2, borderRadius: 14 }}>
            <div style={{ color: C.dietAccent, fontSize: 25, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
              {unidades(calculo.cant, b.unidad)}
            </div>
            <div style={{ color: C.muted, fontSize: 13.5, marginTop: 3 }}>
              de {b.nombre}
            </div>
            <div style={{ borderTop: `1px solid ${C.line}`, marginTop: 13, paddingTop: 5 }}>
              {fila("Calorías", "kcal", false)}
              {fila("Proteína", "p", true)}
              {fila("Hidratos", "c", true)}
              {fila("Grasa", "g", true)}
            </div>
          </div>
        )}

        {!calculo && (
          <div style={{ color: C.dim, fontSize: 12.5, lineHeight: 1.5, marginTop: 18 }}>
            Elige los dos alimentos y la cantidad que te toca. Si el que tienes
            no está en tu plan, búscalo por nombre o escanea el código de barras.
          </div>
        )}
      </div>
    </div>
  );
}

/* Bloque de suplementos del día. Va ARRIBA, justo bajo el contador, y no al
   final de la pestaña: existe para que no se olviden, y abajo del todo no lo
   vería nadie. Para que quepa ahí sin estorbar, cuando está todo tomado se
   recoge a una sola línea. */
function SupplementsCard({ supps, fecha, onToggle, onAdd, onRemove, soloLectura }) {
  const [abierto, setAbierto] = useState(false);
  const [nuevo, setNuevo] = useState(null); // {nombre, dosis} mientras se escribe
  const lista = supps.lista || [];
  const hechos = (supps.tomado || {})[fecha] || [];
  const pendientes = lista.filter((x) => !hechos.includes(x.id));
  const racha = useMemo(() => rachaSupps(supps, fecha), [supps, fecha]);
  const todoHecho = lista.length > 0 && !pendientes.length;
  /* Recogido cuando no queda nada que hacer, salvo que lo abran a mano. */
  const recogido = todoHecho && !abierto;

  const campo = (valor, set, ph, ancho) => (
    <input
      value={valor}
      onChange={(e) => set(e.target.value)}
      placeholder={ph}
      style={{
        flex: ancho, minWidth: 0, background: C.panel2, border: `1px solid ${C.line2}`,
        borderRadius: 10, padding: "10px 11px", color: C.chalk,
        fontSize: 16, fontFamily: FONT, outline: "none",
      }}
    />
  );

  return (
    <Panel style={{ padding: recogido ? "12px 14px" : 14, marginBottom: 12 }}>
      <div
        className="flex items-center justify-between"
        style={{ gap: 10, cursor: todoHecho ? "pointer" : "default" }}
        onClick={() => todoHecho && setAbierto((x) => !x)}
      >
        <div className="flex items-center" style={{ gap: 8, minWidth: 0 }}>
          <span style={{ color: C.dim, fontSize: 11, fontWeight: 700, letterSpacing: 0.6 }}>
            SUPLEMENTOS
          </span>
          {todoHecho && (
            <span style={{ color: C.dietAccent, fontSize: 12.5, fontWeight: 600 }}>
              ✓ todo tomado
            </span>
          )}
          {!todoHecho && lista.length > 0 && (
            <span style={{ color: C.muted, fontSize: 12.5 }}>
              {pendientes.length} pendiente{pendientes.length === 1 ? "" : "s"}
            </span>
          )}
        </div>
        {racha > 1 && (
          <span style={{ color: C.dim, fontSize: 12, flexShrink: 0, fontVariantNumeric: "tabular-nums" }}>
            {racha} días seguidos
          </span>
        )}
      </div>

      {!recogido && (
        <>
          {lista.map((sup) => {
            const hecho = hechos.includes(sup.id);
            return (
              <div
                key={sup.id}
                className="flex items-center"
                style={{ gap: 11, padding: "11px 0 0", opacity: hecho ? 0.6 : 1 }}
              >
                {!soloLectura && (
                  <button
                    onClick={() => onToggle(sup.id)}
                    aria-label={`${hecho ? "Desmarcar" : "Marcar"} ${sup.nombre}`}
                    style={{
                      width: 26, height: 26, flexShrink: 0, borderRadius: "50%",
                      border: `2px solid ${hecho ? C.dietAccent : C.line2}`,
                      background: hecho ? C.dietAccent : "transparent",
                      cursor: "pointer", display: "flex", alignItems: "center",
                      justifyContent: "center", padding: 0,
                    }}
                  >
                    {hecho && (
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                        <path d="M5 12.5L10 17.5L19 7" stroke={C.onAccent} strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </button>
                )}
                <span style={{ fontSize: 19, flexShrink: 0 }}>{sup.emoji || "💊"}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      color: C.chalk, fontSize: 14.5, fontWeight: 600,
                      textDecoration: hecho ? "line-through" : "none",
                    }}
                  >
                    {sup.nombre}
                  </div>
                  {sup.dosis && <div style={{ color: C.dim, fontSize: 12, marginTop: 1 }}>{sup.dosis}</div>}
                </div>
                {!soloLectura && (
                  <button
                    onClick={() => onRemove(sup.id)}
                    aria-label={`Quitar ${sup.nombre}`}
                    style={{ background: "none", border: "none", color: C.dim, cursor: "pointer", fontSize: 19, padding: "4px 6px", lineHeight: 1 }}
                  >
                    −
                  </button>
                )}
              </div>
            );
          })}

          {!soloLectura && !nuevo && (
            <div className="flex" style={{ gap: 7, flexWrap: "wrap", marginTop: lista.length ? 13 : 11 }}>
              {SUPPS_SUGERIDOS.filter((x) => !lista.some((y) => y.nombre === x.nombre)).map((x) => (
                <button
                  key={x.nombre}
                  onClick={() => onAdd(x)}
                  style={{ background: "transparent", border: `1px dashed ${C.line2}`, borderRadius: 999, padding: "7px 12px", color: C.muted, fontSize: 12.5, cursor: "pointer", fontFamily: FONT }}
                >
                  + {x.emoji} {x.nombre}
                </button>
              ))}
              <button
                onClick={() => setNuevo({ nombre: "", dosis: "" })}
                style={{ background: "transparent", border: `1px dashed ${C.line2}`, borderRadius: 999, padding: "7px 12px", color: C.muted, fontSize: 12.5, cursor: "pointer", fontFamily: FONT }}
              >
                + Otro
              </button>
            </div>
          )}

          {nuevo && (
            <div style={{ marginTop: 13 }}>
              <div className="flex" style={{ gap: 8 }}>
                {campo(nuevo.nombre, (v) => setNuevo((n) => ({ ...n, nombre: v })), "Nombre", 2)}
                {campo(nuevo.dosis, (v) => setNuevo((n) => ({ ...n, dosis: v })), "Dosis", 1)}
              </div>
              <div className="flex" style={{ gap: 8, marginTop: 9 }}>
                <Btn
                  variant="diet"
                  onClick={() => {
                    if (!nuevo.nombre.trim()) return;
                    onAdd({ nombre: nuevo.nombre.trim(), dosis: nuevo.dosis.trim() });
                    setNuevo(null);
                  }}
                >
                  Añadir
                </Btn>
                <button
                  onClick={() => setNuevo(null)}
                  style={{ background: "transparent", border: `1px solid ${C.line2}`, borderRadius: 12, padding: "0 16px", color: C.muted, fontSize: 13.5, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}
                >
                  Cancelar
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </Panel>
  );
}

/* ── Recetario ──────────────────────────────────────────────────────────
   La gracia no es la lista de platos: es que cada receta se AJUSTA a los
   macros de tu comida. Los ingredientes marcados `ajusta` se reescalan hasta
   cuadrar con lo que te toca comer, y los fijos (la verdura, las especias)
   se quedan donde están porque cambiarlos no arregla ningún macro y sí
   estropea el plato.

   Cada ingrediente apunta a una clave del catálogo, así que los macros salen
   de la misma tabla que usa el resto de la app: si se corrige un alimento,
   se corrigen todas las recetas que lo usan. */
const RECETAS = [
  { id: "pollo-arroz", nombre: "Pollo al horno con arroz y verduras", emoji: "🍗",
    comidas: ["Comida", "Cena"], minutos: 35,
    ing: [
      { food: "pollo", ajusta: "p", qty: 160 },
      { food: "arroz", ajusta: "c", qty: 70 },
      { food: "aceite", ajusta: "g", qty: 10 },
      { food: "verduras", qty: 200 },
    ],
    pasos: ["Horno a 200°. Salpimienta el pollo y hazlo 20-25 min con las verduras alrededor.",
            "Mientras, el arroz en agua hirviendo con sal, 15 min.",
            "El aceite se añade al final, en crudo, para que cuente lo que pone."] },

  { id: "merluza-patata", nombre: "Merluza al horno con patata", emoji: "🐟",
    comidas: ["Comida", "Cena"], minutos: 30,
    ing: [
      { food: "merluza", ajusta: "p", qty: 200 },
      { food: "patata", ajusta: "c", qty: 220 },
      { food: "aceite", ajusta: "g", qty: 10 },
      { food: "verduras", qty: 150 },
    ],
    pasos: ["Patata en rodajas finas, 15 min al horno a 200° antes de meter el pescado.",
            "Añade la merluza encima y 12 min más.",
            "Ajo, perejil y el aceite en crudo al sacarlo."] },

  { id: "ternera-boniato", nombre: "Ternera salteada con boniato", emoji: "🥩",
    comidas: ["Comida", "Cena"], minutos: 25,
    ing: [
      { food: "ternera", ajusta: "p", qty: 150 },
      { food: "boniato", ajusta: "c", qty: 200 },
      { food: "aceite", ajusta: "g", qty: 8 },
      { food: "pimiento", qty: 120 },
      { food: "cebolla", qty: 60 },
    ],
    pasos: ["Boniato en dados al horno, 25 min a 200°.",
            "Saltea la ternera a fuego fuerte con el pimiento y la cebolla, 6-8 min.",
            "Junta todo fuera del fuego."] },

  { id: "lentejas", nombre: "Lentejas con verduras", emoji: "🫘",
    comidas: ["Comida"], minutos: 40,
    ing: [
      { food: "lentejasCoc", ajusta: "c", qty: 250 },
      { food: "pavoPechuga", ajusta: "p", qty: 90 },
      { food: "aceite", ajusta: "g", qty: 10 },
      { food: "zanahoria", qty: 80 },
      { food: "cebolla", qty: 60 },
    ],
    pasos: ["Sofríe cebolla y zanahoria con parte del aceite.",
            "Añade las lentejas ya cocidas y el pavo en dados, cubre con caldo y 15 min.",
            "Pimentón al final, fuera del fuego, para que no amargue."] },

  { id: "salmon-quinoa", nombre: "Salmón con quinoa", emoji: "🐟",
    comidas: ["Comida", "Cena"], minutos: 25,
    ing: [
      { food: "salmon", ajusta: "p", qty: 140 },
      { food: "quinoa", ajusta: "c", qty: 60 },
      { food: "espinacas", qty: 120 },
    ],
    pasos: ["Quinoa 15 min en el doble de agua.",
            "Salmón a la plancha 3-4 min por lado, piel abajo primero.",
            "Espinacas salteadas 2 min. Aquí no suele hacer falta aceite: el salmón ya trae la grasa."] },

  { id: "tortilla-patata", nombre: "Tortilla de patata al microondas", emoji: "🍳",
    comidas: ["Cena", "Comida"], minutos: 15,
    ing: [
      { food: "huevo", ajusta: "p", qty: 3, unidades: true },
      { food: "patata", ajusta: "c", qty: 180 },
      { food: "aceite", ajusta: "g", qty: 8 },
      { food: "cebolla", qty: 50 },
    ],
    pasos: ["Patata y cebolla en rodajas, 8 min al microondas tapadas.",
            "Mezcla con el huevo batido y el aceite, y 3-4 min más a media potencia.",
            "Déjala reposar un par de minutos antes de desmoldar."] },

  { id: "pechuga-pasta", nombre: "Pasta con pollo y tomate", emoji: "🍝",
    comidas: ["Comida", "Cena"], minutos: 20,
    ing: [
      { food: "pollo", ajusta: "p", qty: 150 },
      { food: "pasta", ajusta: "c", qty: 70 },
      { food: "aceite", ajusta: "g", qty: 10 },
      { food: "tomate", qty: 150 },
      { food: "cebolla", qty: 50 },
    ],
    pasos: ["Pasta al dente, el tiempo que diga el paquete menos un minuto.",
            "Pollo en tiras a fuego fuerte, luego cebolla y tomate 10 min.",
            "Junta con un poco del agua de la pasta para que ligue."] },

  { id: "revuelto-gambas", nombre: "Revuelto de gambas y espárragos", emoji: "🦐",
    comidas: ["Cena"], minutos: 15,
    ing: [
      { food: "claras", ajusta: "p", qty: 200 },
      { food: "gambas", qty: 100 },
      { food: "panIntegral", ajusta: "c", qty: 60 },
      { food: "aceite", ajusta: "g", qty: 8 },
      { food: "esparragos", qty: 150 },
    ],
    pasos: ["Saltea los espárragos troceados 4 min.",
            "Añade las gambas, 2 min, y después las claras a fuego bajo removiendo.",
            "Fuera del fuego cuando aún esté cremoso. Con el pan tostado."] },

  { id: "atun-garbanzos", nombre: "Ensalada de garbanzos y atún", emoji: "🥗",
    comidas: ["Comida", "Cena"], minutos: 10,
    ing: [
      { food: "garbanzosCoc", ajusta: "c", qty: 200 },
      { food: "atunNatural", ajusta: "p", qty: 120 },
      { food: "aceite", ajusta: "g", qty: 10 },
      { food: "tomate", qty: 120 },
      { food: "cebolla", qty: 40 },
    ],
    pasos: ["Todo en frío, mezclado.",
            "Vinagre o limón, orégano, y el aceite medido al final.",
            "Gana si la dejas 20 min en la nevera antes."] },

  { id: "pavo-wrap", nombre: "Wrap de pavo", emoji: "🌯",
    comidas: ["Comida", "Cena", "Almuerzo"], minutos: 10,
    ing: [
      { food: "pavoPechuga", ajusta: "p", qty: 130 },
      { food: "wrapTrigo", ajusta: "c", qty: 60 },
      { food: "aguacate", ajusta: "g", qty: 50 },
      { food: "lechuga", qty: 60 },
      { food: "tomate", qty: 80 },
    ],
    pasos: ["Pavo a la plancha en tiras.",
            "Calienta el wrap 30 segundos por lado en la sartén seca.",
            "Monta y enrolla apretando."] },

  { id: "avena-proteica", nombre: "Avena con yogur y fruta", emoji: "🥣",
    comidas: ["Desayuno", "Merienda"], minutos: 5,
    ing: [
      { food: "avena", ajusta: "c", qty: 60 },
      { food: "yogurProte", ajusta: "p", qty: 150 },
      { food: "cacahuete", ajusta: "g", qty: 15 },
      { food: "fruta", qty: 120 },
    ],
    pasos: ["Mezcla la avena con el yogur y deja reposar 5 minutos.",
            "La fruta troceada y la crema de cacahuete por encima.",
            "De la noche anterior queda mejor: la avena se hidrata."] },

  { id: "tostadas-huevo", nombre: "Tostadas con huevo y aguacate", emoji: "🥑",
    comidas: ["Desayuno"], minutos: 10,
    ing: [
      { food: "huevo", ajusta: "p", qty: 2, unidades: true },
      { food: "panIntegral", ajusta: "c", qty: 80 },
      { food: "aguacate", ajusta: "g", qty: 60 },
      { food: "tomate", qty: 60 },
    ],
    pasos: ["Tuesta el pan.",
            "Huevos a la plancha o revueltos, sin aceite si la sartén es buena.",
            "Aguacate aplastado con sal y el tomate rallado por debajo."] },

  { id: "requeson-tostada", nombre: "Tostadas con requesón y pavo", emoji: "🧀",
    comidas: ["Desayuno", "Merienda", "Almuerzo"], minutos: 5,
    ing: [
      { food: "requeson", ajusta: "p", qty: 150 },
      { food: "panIntegral", ajusta: "c", qty: 70 },
      { food: "nueces", ajusta: "g", qty: 12 },
      { food: "fiambrePavo", qty: 40 },
    ],
    pasos: ["Pan tostado, requesón encima y el pavo por capas.",
            "Las nueces troceadas y un poco de pimienta.",
            "Si lo quieres dulce, cambia el pavo por fruta."] },

  { id: "batido-recu", nombre: "Batido de recuperación", emoji: "🥤",
    comidas: ["Merienda", "Almuerzo", "Desayuno"], minutos: 3,
    ing: [
      { food: "proteinaPolvo", ajusta: "p", qty: 30 },
      { food: "avena", ajusta: "c", qty: 50 },
      { food: "cacahuete", ajusta: "g", qty: 12 },
      { food: "fruta", qty: 120 },
    ],
    pasos: ["Todo a la batidora con agua o leche desnatada.",
            "Si lo quieres más espeso, menos líquido y un par de hielos.",
            "La avena cruda se bate bien; no hace falta cocerla."] },

  { id: "skyr-frutos", nombre: "Skyr con frutos rojos y nueces", emoji: "🫐",
    comidas: ["Merienda", "Desayuno", "Almuerzo"], minutos: 3,
    ing: [
      { food: "skyr", ajusta: "p", qty: 200 },
      { food: "avena", ajusta: "c", qty: 35 },
      { food: "nueces", ajusta: "g", qty: 12 },
      { food: "arandanos", qty: 80 },
    ],
    pasos: ["Capas de skyr, avena y fruta.",
            "Nueces troceadas por encima.",
            "Canela en vez de azúcar."] },

  { id: "tofu-salteado", nombre: "Tofu salteado con arroz", emoji: "🧊",
    comidas: ["Comida", "Cena"], minutos: 20,
    ing: [
      { food: "tofu", ajusta: "p", qty: 200 },
      { food: "arroz", ajusta: "c", qty: 65 },
      { food: "aceite", ajusta: "g", qty: 10 },
      { food: "brocoli", qty: 150 },
      { food: "zanahoria", qty: 60 },
    ],
    pasos: ["Escurre bien el tofu y dóralo en dados a fuego fuerte sin tocarlo mucho.",
            "Saca el tofu, saltea las verduras 5 min y júntalo.",
            "Salsa de soja al final; cuenta poco pero sala, así que no añadas más."] },

  { id: "hamburguesa-casera", nombre: "Hamburguesa casera con patata", emoji: "🍔",
    comidas: ["Comida", "Cena"], minutos: 25,
    ing: [
      { food: "carnePicada5", ajusta: "p", qty: 160 },
      { food: "patata", ajusta: "c", qty: 250 },
      { food: "aceite", ajusta: "g", qty: 8 },
      { food: "lechuga", qty: 40 },
      { food: "tomate", qty: 60 },
    ],
    pasos: ["Patata en gajos al horno, 25 min a 210°.",
            "Forma la hamburguesa sin apretarla y a la plancha muy caliente, 3 min por lado.",
            "Sin pan sale mejor de macros; con pan, descuéntalo de la patata."] },

  { id: "pulpo-patata", nombre: "Pulpo con patata", emoji: "🐙",
    comidas: ["Comida", "Cena"], minutos: 15,
    ing: [
      { food: "pulpo", ajusta: "p", qty: 200 },
      { food: "patata", ajusta: "c", qty: 250 },
      { food: "aceite", ajusta: "g", qty: 10 },
    ],
    pasos: ["Patata cocida en rodajas gruesas.",
            "Pulpo ya cocido, cortado y templado por encima.",
            "Pimentón, sal gorda y el aceite medido."] },
];

/* Escala una receta para que cuadre con los macros de UNA comida concreta.
   No es una regla de tres sobre el total: eso mantendría el reparto de la
   receta original y lo que hace falta es al revés, respetar el reparto de TU
   comida. Se resuelve por iteración — ajustar la proteína cambia los hidratos
   que aporta ese alimento, y al revés — pero converge en tres o cuatro
   vueltas porque cada ingrediente domina claramente un macro. */
/* Margen por macro de una receta ajustada, en gramos. 5 g es lo que cabe en
   el redondeo a 5 g de las cantidades sin que signifique nada; por encima,
   el reparto ya no es el de tu comida. */
const MARGEN_MACRO_G = 5;

function ajustarReceta(receta, objetivo, cat) {
  const base = receta.ing.map((x) => ({ ...x, f: cat[x.food] })).filter((x) => x.f);
  if (base.length !== receta.ing.length) return null;   // falta algún alimento

  /* Lo que aportan los ingredientes que NO se tocan. */
  const fijos = { kcal: 0, p: 0, c: 0, g: 0 };
  for (const x of base) {
    if (x.ajusta) continue;
    const k = x.unidades ? x.qty : x.qty / 100;
    for (const m of ["kcal", "p", "c", "g"]) fijos[m] += x.f[m] * k;
  }

  const cant = {};
  for (const x of base) if (x.ajusta) cant[x.food] = x.qty;

  for (let vuelta = 0; vuelta < 6; vuelta++) {
    for (const macro of ["p", "c", "g"]) {
      const mio = base.find((x) => x.ajusta === macro);
      if (!mio) continue;
      /* Cuánto de ese macro ya ponen los demás (fijos + los otros ajustables). */
      let otros = fijos[macro];
      for (const x of base) {
        if (!x.ajusta || x.food === mio.food) continue;
        otros += x.f[macro] * (x.unidades ? cant[x.food] : cant[x.food] / 100);
      }
      const falta = objetivo[macro] - otros;
      const porUnidad = mio.unidades ? mio.f[macro] : mio.f[macro] / 100;
      if (porUnidad <= 0) continue;
      /* Nunca por debajo de un tercio ni por encima del triple de la receta
         original: fuera de ahí ya no es ese plato, es otra cosa. */
      const bruto = falta / porUnidad;
      cant[mio.food] = Math.min(mio.qty * 3, Math.max(mio.qty / 3, bruto));
    }
  }

  /* Redondeo al final, y los macros se recalculan CON lo redondeado: si no,
     los números de la ficha no cuadrarían con lo que pesas de verdad. */
  const ing = base.map((x) => {
    if (!x.ajusta) return { ...x, qtyFinal: x.qty };
    let q = cant[x.food];
    q = x.unidades ? Math.max(1, Math.round(q)) : q < 50 ? Math.round(q) : Math.round(q / 5) * 5;
    return { ...x, qtyFinal: q };
  });

  const total = { kcal: 0, p: 0, c: 0, g: 0 };
  for (const x of ing) {
    const k = x.unidades ? x.qtyFinal : x.qtyFinal / 100;
    for (const m of ["kcal", "p", "c", "g"]) total[m] += x.f[m] * k;
  }
  const desvio = {
    kcal: total.kcal - objetivo.kcal, p: total.p - objetivo.p,
    c: total.c - objetivo.c, g: total.g - objetivo.g,
  };
  /* Nota de ajuste: cuanto más lejos, peor encaja esta receta en esta comida. */
  const err = Math.abs(desvio.kcal) / Math.max(objetivo.kcal, 1) * 100
            + Math.abs(desvio.p) * 1.6 + Math.abs(desvio.c) * 0.5 + Math.abs(desvio.g) * 0.9;
  return { ing, total, desvio, err };
}

/* Las recetas que encajan en una comida, ya ajustadas y ordenadas de mejor a
   peor encaje. Se filtran por el nombre de la comida porque un salmón al horno
   no es un desayuno por mucho que los macros cuadren. */
function recetasPara(meal, objetivo, cat) {
  if (!objetivo || !objetivo.kcal) return [];
  return RECETAS
    .filter((r) => r.comidas.includes(meal))
    .map((r) => {
      const aj = ajustarReceta(r, objetivo, cat);
      return aj ? { receta: r, ...aj } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.err - b.err);
}

/* Hoja de recetas para una comida. Lo que se enseña NO son las cantidades de
   la receta original: son las tuyas, ya recalculadas para los macros de esa
   comida de tu plan. */
function RecetasSheet({ meal, objetivo, onClose }) {
  const [abierta, setAbierta] = useState(null);
  const lista = useMemo(() => recetasPara(meal, objetivo, catalogoPlan()), [meal, objetivo]);

  const fila = (nombre, valor, obj, dec) => {
    const r = (v) => (dec ? Math.round(v * 10) / 10 : Math.round(v));
    const d = r(valor) - r(obj);
    const fuera = Math.abs(d) > (nombre === "Calorías" ? MARGEN_KCAL : MARGEN_MACRO_G);
    return (
      <div key={nombre} className="flex items-center justify-between" style={{ padding: "5px 0" }}>
        <span style={{ color: C.muted, fontSize: 12.5 }}>{nombre}</span>
        <span style={{ color: C.dim, fontSize: 12.5, fontVariantNumeric: "tabular-nums" }}>
          {r(obj)} <span style={{ opacity: .45 }}>→</span>{" "}
          <span style={{ color: C.chalk, fontWeight: 600 }}>{r(valor)}</span>
          {d !== 0 && (
            <span style={{ color: fuera ? C.progAccent : C.dim, marginLeft: 6 }}>
              {d > 0 ? "+" : ""}{r(d)}
            </span>
          )}
        </span>
      </div>
    );
  };

  return (
    <div
      onClick={onClose}
      style={{ position: "fixed", inset: 0, background: C.scrim, zIndex: 60,
        display: "flex", alignItems: "flex-end" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ width: "100%", maxHeight: "92vh", overflowY: "auto", background: C.panel,
          borderRadius: "20px 20px 0 0",
          padding: `18px 18px calc(18px + env(safe-area-inset-bottom))` }}
      >
        <div className="flex items-center justify-between" style={{ marginBottom: 6 }}>
          <div style={{ color: C.chalk, fontSize: 17, fontWeight: 700 }}>Recetas para {meal.toLowerCase()}</div>
          <button onClick={onClose} aria-label="Cerrar"
            style={{ background: "none", border: "none", color: C.muted, fontSize: 22,
              cursor: "pointer", padding: 0, lineHeight: 1 }}>×</button>
        </div>
        <p style={{ color: C.dim, fontSize: 12.5, lineHeight: 1.55, margin: "0 0 16px" }}>
          Las cantidades ya vienen ajustadas a los{" "}
          <b style={{ color: C.muted }}>{Math.round(objetivo.kcal)} kcal · {Math.round(objetivo.p)}P{" "}
          {Math.round(objetivo.c)}C {Math.round(objetivo.g)}G</b> de tu {meal.toLowerCase()}.
        </p>

        {!lista.length && (
          <p style={{ color: C.muted, fontSize: 13.5, lineHeight: 1.6 }}>
            No hay recetas guardadas para esta comida todavía.
          </p>
        )}

        {lista.map((x) => {
          const ab = abierta === x.receta.id;
          /* "Cuadra" tiene que significar que cuadra TODO. Con el filtro solo
             en calorías, un batido con +10 g de hidratos se presentaba como
             perfecto: las calorías salen porque el exceso de hidratos se
             compensa con menos grasa, y el reparto queda descuadrado sin que
             se vea. Se enseña el desvío que más se pasa. */
          const peor = ["p", "c", "g"]
            .map((m) => ({ m, d: x.desvio[m] }))
            .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
          const kcalFuera = Math.abs(x.desvio.kcal) > MARGEN_KCAL;
          const macroFuera = Math.abs(peor.d) > MARGEN_MACRO_G;
          const fuera = kcalFuera || macroFuera;
          const etiqueta = !fuera
            ? "cuadra"
            : kcalFuera
            ? `${x.desvio.kcal > 0 ? "+" : ""}${Math.round(x.desvio.kcal)}`
            : `${peor.d > 0 ? "+" : ""}${Math.round(peor.d)}${peor.m.toUpperCase()}`;
          return (
            <div key={x.receta.id}
              style={{ borderTop: `1px solid ${C.line}`, padding: "13px 0" }}>
              <div className="flex items-center" style={{ gap: 12, cursor: "pointer" }}
                onClick={() => setAbierta(ab ? null : x.receta.id)}>
                <span style={{ fontSize: 26, flexShrink: 0 }}>{x.receta.emoji}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ color: C.chalk, fontSize: 14.5, fontWeight: 600, lineHeight: 1.3 }}>
                    {x.receta.nombre}
                  </div>
                  <div style={{ color: C.dim, fontSize: 12, marginTop: 2, fontVariantNumeric: "tabular-nums" }}>
                    {Math.round(x.total.kcal)} kcal · {Math.round(x.total.p)}P {Math.round(x.total.c)}C{" "}
                    {Math.round(x.total.g)}G · {x.receta.minutos} min
                  </div>
                </div>
                <span style={{ flexShrink: 0, fontSize: 11, fontWeight: 700, padding: "4px 9px",
                  borderRadius: 999, color: fuera ? C.progAccent : C.dietAccent,
                  background: `color-mix(in srgb, ${fuera ? C.progAccent : C.dietAccent} 14%, transparent)` }}>
                  {etiqueta}
                </span>
                <span aria-hidden="true" style={{ color: C.dim, fontSize: 15,
                  transform: ab ? "rotate(90deg)" : "none", transition: "transform .15s" }}>›</span>
              </div>

              {ab && (
                <div style={{ paddingTop: 12 }}>
                  {x.ing.map((ig, i) => (
                    <div key={i} className="flex items-center justify-between"
                      style={{ gap: 10, padding: "5px 0" }}>
                      <span style={{ color: C.chalk, fontSize: 13.5 }}>
                        {ig.f.name}
                        {!ig.ajusta && <span style={{ color: C.dim, fontSize: 11.5 }}> · fijo</span>}
                      </span>
                      <span style={{ color: C.chalk, fontSize: 13.5, fontWeight: 600,
                        fontVariantNumeric: "tabular-nums", flexShrink: 0 }}>
                        {ig.qtyFinal}{ig.unidades ? " ud" : " g"}
                      </span>
                    </div>
                  ))}
                  <div style={{ borderTop: `1px solid ${C.line}`, margin: "11px 0 6px", paddingTop: 8 }}>
                    {fila("Calorías", x.total.kcal, objetivo.kcal, false)}
                    {fila("Proteína", x.total.p, objetivo.p, true)}
                    {fila("Hidratos", x.total.c, objetivo.c, true)}
                    {fila("Grasa", x.total.g, objetivo.g, true)}
                  </div>
                  <ol style={{ color: C.muted, fontSize: 12.5, lineHeight: 1.6, margin: "12px 0 0",
                    paddingLeft: 18 }}>
                    {x.receta.pasos.map((p, i) => <li key={i} style={{ marginBottom: 5 }}>{p}</li>)}
                  </ol>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* Tira de días del plan. Sirve para DOS cosas a la vez, y es la razón de que
   exista: consultar qué toca cualquier otro día sin tocar lo de hoy, y fijar
   qué día del plan toca hoy (lo que antes hacía el botón "Cambiar", que solo
   sabía alternar entreno/descanso y se quedaba corto con un plan de 7 días).
   Por eso el día de hoy va marcado con un punto: sin él, al volver de mirar
   otro día no hay forma de saber cuál era el tuyo. */
function PlanDayStrip({ dias, visto, hoy, onSelect }) {
  const ref = useRef(null);
  /* Traer el día elegido a la vista: con 7 días no caben en pantalla y el
     seleccionado puede quedarse fuera al entrar. */
  useEffect(() => {
    const el = ref.current && ref.current.querySelector('[data-activo="1"]');
    if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest", inline: "center" });
  }, [visto]);

  if (dias.length < 2) return null;
  return (
    <div
      ref={ref}
      className="flex"
      style={{ gap: 8, overflowX: "auto", padding: "0 0 10px", scrollbarWidth: "none" }}
    >
      {dias.map((d) => {
        const activo = d.id === visto;
        const esHoy = d.id === hoy;
        return (
          <button
            key={d.id}
            data-activo={activo ? "1" : "0"}
            onClick={() => onSelect(d.id)}
            style={{
              flexShrink: 0,
              borderRadius: 999,
              padding: "9px 16px",
              border: `1px solid ${activo ? "transparent" : C.line2}`,
              background: activo ? C.dietAccent : "transparent",
              color: activo ? C.onAccent : C.muted,
              fontSize: 13,
              fontWeight: 600,
              fontFamily: FONT,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 6,
            }}
          >
            {d.corto}
            {esHoy && (
              <span
                aria-label="es el día de hoy"
                style={{
                  width: 6, height: 6, borderRadius: "50%",
                  background: activo ? C.onAccent : C.dietAccent,
                  display: "inline-block", flexShrink: 0,
                }}
              />
            )}
          </button>
        );
      })}
    </div>
  );
}

/* Selector de opción para un grupo `choose` (Proteína / Hidrato). */
function PlanChoice({ group, planFoods, onPick }) {
  return (
    <div style={{ padding: "10px 0 2px", borderTop: `1px solid ${C.line}` }}>
      <Label style={{ marginBottom: 7 }}>{group.group} — elige 1</Label>
      <div className="flex flex-wrap" style={{ gap: 6 }}>
        {group.options.map((o, i) => {
          const f = planFoods[o.food];
          if (!f) return null;
          const on = i === group.index;
          return (
            <button
              key={o.food + i}
              onClick={() => onPick(i)}
              style={{
                background: on ? C.dietTint : "transparent",
                border: `1px solid ${on ? C.dietAccent : C.line}`,
                borderRadius: 999,
                padding: "7px 12px",
                color: on ? C.dietAccent : C.muted,
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
                fontFamily: FONT,
              }}
            >
              {f.emoji} {f.name.replace(/\s*\(.*\)$/, "")} {o.qty}
              {f.unit === "ud" ? "" : " g"}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* Editor de los valores nutricionales de un alimento del plan, para sustituir
   la tabla genérica por los datos reales de la etiqueta. */
function PlanFoodEditor({ foodId, planFoods, onSave, onReset, onClose }) {
  const f = planFoods[foodId];
  const base = PLAN_FOODS[foodId];
  const [v, setV] = useState({ kcal: f.kcal, p: f.p, c: f.c, g: f.g });
  const perLabel = f.unit === "ud" ? "por unidad" : "por 100 g";

  /* OJO: campos con una función normal, NO con un componente declarado aquí
     dentro. Un componente definido en el cuerpo es un tipo nuevo en cada
     render: React desmonta y remonta el input en cada pulsación y se pierde
     el foco tras escribir un carácter. */
  const field = (k, label) => (
    <div key={k} style={{ flex: "1 1 0", minWidth: 0 }}>
      <Label style={{ marginBottom: 5 }}>{label}</Label>
      <input
        value={v[k] ?? ""}
        inputMode="decimal"
        aria-label={label}
        onChange={(e) => setV((prev) => ({ ...prev, [k]: e.target.value.replace(",", ".") }))}
        style={{
          width: "100%",
          background: C.panel2,
          border: `1px solid ${C.line}`,
          borderRadius: 10,
          padding: "11px 10px",
          color: C.chalk,
          fontSize: 16,
          fontWeight: 700,
          textAlign: "center",
          fontVariantNumeric: "tabular-nums",
          outline: "none",
          boxSizing: "border-box",
          fontFamily: FONT,
        }}
      />
    </div>
  );

  return (
    <div
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        background: C.scrim,
        zIndex: 70,
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 520,
          background: C.ink,
          borderTop: `1px solid ${C.line2}`,
          borderRadius: "22px 22px 0 0",
          padding: "10px 18px 34px",
          paddingBottom: "calc(34px + env(safe-area-inset-bottom, 0px))",
        }}
      >
        <div style={{ width: 40, height: 4, background: C.line2, borderRadius: 4, margin: "6px auto 18px" }} />
        <Label>Valores {perLabel}</Label>
        <h2 style={{ color: C.chalk, fontSize: 20, fontWeight: 800, margin: "6px 0 4px", letterSpacing: "-0.02em" }}>
          {f.emoji} {f.name}
        </h2>
        <p style={{ color: C.muted, fontSize: 13, lineHeight: 1.5, margin: "0 0 16px" }}>
          {f.source === "etiqueta"
            ? "Verificado con la etiqueta del producto."
            : "Valores de tabla genérica. Cópialos de la etiqueta para que las cuentas sean exactas."}
        </p>
        <div className="flex" style={{ gap: 8, marginBottom: 10 }}>
          {field("kcal", "kcal")}
          {field("p", "Proteína")}
        </div>
        <div className="flex" style={{ gap: 8, marginBottom: 18 }}>
          {field("c", "Hidratos")}
          {field("g", "Grasa")}
        </div>
        <div className="flex" style={{ gap: 8 }}>
          <Btn
            variant="diet"
            onClick={() => {
              const clean = {};
              for (const k of ["kcal", "p", "c", "g"]) {
                const n = Number(v[k]);
                clean[k] = Number.isFinite(n) && n >= 0 ? n : base[k];
              }
              onSave(foodId, { ...clean, source: "etiqueta" });
              onClose();
            }}
          >
            Guardar
          </Btn>
          <Btn variant="quiet" onClick={onClose}>
            Cancelar
          </Btn>
        </div>
        {f.source === "etiqueta" && (
          <button
            onClick={() => {
              onReset(foodId);
              onClose();
            }}
            style={{
              width: "100%",
              marginTop: 12,
              background: "none",
              border: "none",
              color: C.muted,
              fontSize: 13,
              cursor: "pointer",
              fontFamily: FONT,
              padding: 8,
            }}
          >
            Volver a los valores genéricos
          </button>
        )}
      </div>
    </div>
  );
}

function MealCard({
  meal,
  items,
  onAdd,
  onDeleteItem,
  planEntries = [],
  planGroups = [],
  planFoods,
  onTogglePlan,
  onPickChoice,
  onEditPlanFood,
  onSwapFood,
  soloLectura,
  hora,
}) {
  const [swapping, setSwapping] = useState(null);
  const [verRecetas, setVerRecetas] = useState(false);
  const extras = items.filter((it) => !it.planKey);
  const checkedKeys = new Set(items.filter((it) => it.planKey).map((it) => it.planKey));
  const planTotal = planEntries.reduce((a, e) => a + e.kcal, 0);
  const totals = items.reduce(
    (a, it) => ({
      kcal: a.kcal + it.kcal,
      protein: a.protein + it.protein,
      carbs: a.carbs + it.carbs,
      fat: a.fat + it.fat,
    }),
    { kcal: 0, protein: 0, carbs: 0, fat: 0 }
  );
  return (
    <Panel style={{ padding: 16, marginBottom: 12 }}>
      <div
        className="flex items-center justify-between"
        style={{ marginBottom: items.length || planEntries.length ? 10 : 0 }}
      >
        <div style={{ minWidth: 0 }}>
          <div className="flex items-center" style={{ gap: 8 }}>
            <div style={{ color: C.chalk, fontSize: 15, fontWeight: 700 }}>{meal}</div>
            {hora && (
              <span
                style={{
                  color: C.dietAccent, fontSize: 11.5, fontWeight: 600,
                  background: "color-mix(in srgb, " + C.dietAccent + " 14%, transparent)",
                  borderRadius: 999, padding: "3px 9px", flexShrink: 0,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {hora}
              </span>
            )}
          </div>
          <div style={{ color: C.dim, fontSize: 12, marginTop: 2, fontVariantNumeric: "tabular-nums" }}>
            {soloLectura ? (
              `${planTotal} kcal`
            ) : (
              <>
                {Math.round(totals.kcal)} kcal · {Math.round(totals.protein)}P {Math.round(totals.carbs)}C{" "}
                {Math.round(totals.fat)}G
                {planEntries.length > 0 && <span style={{ opacity: 0.75 }}> · plan {planTotal} kcal</span>}
              </>
            )}
          </div>
        </div>
        {/* Las recetas solo tienen sentido si esta comida tiene un objetivo
            escrito: sin plan no hay macros que cuadrar. */}
        {!soloLectura && planEntries.length > 0 && (
          <button
            onClick={() => setVerRecetas(true)}
            aria-label={`Recetas para ${meal}`}
            style={{ background: "transparent", border: `1px solid ${C.line2}`,
              borderRadius: 999, padding: "7px 11px", color: C.muted, fontSize: 12,
              fontWeight: 600, cursor: "pointer", fontFamily: FONT, flexShrink: 0 }}
          >
            🍳 Recetas
          </button>
        )}
        {!soloLectura && (
        <button
          onClick={onAdd}
          aria-label={`Añadir a ${meal}`}
          style={{
            width: 32,
            height: 32,
            flexShrink: 0,
            borderRadius: "50%",
            background: C.dietAccent,
            color: C.onAccent,
            border: "none",
            fontSize: 18,
            lineHeight: 1,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          +
        </button>
        )}
      </div>
      {planGroups.map((grp) => (
        <PlanChoice key={grp.key} group={grp} planFoods={planFoods} onPick={(i) => onPickChoice(grp.key, i)} />
      ))}
      {planEntries.map((e) => (
        <PlanRow
          key={e.planKey}
          entry={e}
          checked={checkedKeys.has(e.planKey)}
          onToggle={() => onTogglePlan(meal, e, checkedKeys.has(e.planKey))}
          onEditFood={() => onEditPlanFood(e.foodId)}
          onSwapFood={onSwapFood ? () => setSwapping(e) : null}
          soloLectura={soloLectura}
        />
      ))}
      {extras.length > 0 && planEntries.length > 0 && (
        <div style={{ paddingTop: 10, borderTop: `1px solid ${C.line}` }}>
          <Label>Fuera del plan</Label>
        </div>
      )}
      {extras.map((it) => (
        <div
          key={it.id}
          className="flex items-center"
          style={{ gap: 10, padding: "9px 0", borderTop: `1px solid ${C.line}` }}
        >
          <span style={{ fontSize: 18, flexShrink: 0 }}>{it.emoji}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                color: C.chalk,
                fontSize: 13,
                fontWeight: 600,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {it.name}
            </div>
            <div style={{ color: C.dim, fontSize: 11, marginTop: 1 }}>
              {it.qtyLabel || `${it.grams}g`} · {it.kcal} kcal
            </div>
          </div>
          <button
            onClick={() => onDeleteItem(it.id)}
            aria-label={`Quitar ${it.name}`}
            style={{ background: "none", border: "none", color: C.dim, cursor: "pointer", padding: 4, fontSize: 13 }}
          >
            ✕
          </button>
        </div>
      ))}

      {verRecetas && (
        <RecetasSheet
          meal={meal}
          objetivo={planEntries.reduce(
            (a, e) => ({ kcal: a.kcal + e.kcal, p: a.p + e.protein,
                         c: a.c + e.carbs, g: a.g + e.fat }),
            { kcal: 0, p: 0, c: 0, g: 0 }
          )}
          onClose={() => setVerRecetas(false)}
        />
      )}

      {swapping && (
        <SwapFoodSheet
          entry={swapping}
          mealEntries={planEntries}
          planFoods={planFoods}
          onPick={(cambios) => {
            onSwapFood(cambios);
            setSwapping(null);
          }}
          onRestore={() => {
            /* Deshacer quita la sustitución Y los ajustes que la compensaban:
               si se dejaran, el aceite y el arroz se quedarían recortados por
               un cambio que ya no existe. */
            onSwapFood([
              { planKey: swapping.planKey, sub: null },
              ...planEntries.filter((e) => e.planKey !== swapping.planKey && e.sustituido).map((e) => ({ planKey: e.planKey, sub: null })),
            ]);
            setSwapping(null);
          }}
          onClose={() => setSwapping(null)}
        />
      )}
    </Panel>
  );
}

function FoodDiary({
  food,
  foods,
  schedule,
  nutrition,
  plan,
  planFoodOverrides,
  onLogFood,
  onDeleteFoodItem,
  onSaveRecentFood,
  onPickChoice,
  onSetPlanSub,
  onSetPlanActivo,
  onImportarDieta,
  onQuitarDieta,
  dietaPropia,
  perfilNombre,
  onSetTemplate,
  onEditPlanFood,
  supps,
  onToggleSupp,
  onAddSupp,
  onRemoveSupp,
}) {
  const [selected, setSelected] = useState(todayISO());
  const [addingMeal, setAddingMeal] = useState(null);
  const [editingFood, setEditingFood] = useState(null);

  const dayLog = food[selected] || {};
  const consumed = sumDayMacros(dayLog);
  const dayId = dayIdFor(selected, schedule);
  const targets = nutrition.profile ? computeNutritionTargets(nutrition.profile, nutrition.adjustment) : null;
  const dayTarget = targets ? (dayId ? targets.training : targets.rest) : null;

  /* `dietaPropia` TIENE que estar en las dependencias: `mergePlanFoods` lee el
     catálogo del perfil, y sin ella el memo se quedaba con el catálogo
     anterior justo después de importar un plan. Solo resolvía los alimentos
     cuyo id coincidía por casualidad entre los dos planes, y el día entero
     sumaba las calorías de uno. */
  const planFoods = useMemo(() => mergePlanFoods(planFoodOverrides), [planFoodOverrides, dietaPropia]);
  /* Con el plan apagado no hay plantilla: las comidas salen vacías y se llenan
     con el buscador, igual que lo que hoy es "fuera del plan". */
  const planRef = useRef(null);
  const [avisoPlan, setAvisoPlan] = useState(null);
  const [pegando, setPegando] = useState(false);
  const [planesDisponibles, setPlanesDisponibles] = useState([]);
  useEffect(() => {
    /* Sin conexión simplemente no hay lista: no es un error, el resto de la
       pestaña funciona igual. */
    fetch("./planes/index.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((l) => setPlanesDisponibles(Array.isArray(l) ? l : []))
      .catch(() => {});
  }, []);
  const [textoPlan, setTextoPlan] = useState("");
  const planActivo = plan.activo !== false;
  /* El día que de verdad toca en la fecha elegida. */
  const templateIdHoy = planTemplateIdFor(selected, schedule, plan.overrides);
  /* El día que se está MIRANDO. Son dos cosas distintas a propósito: se puede
     consultar el jueves un lunes sin que eso cambie nada de lo de hoy. Null =
     se mira el de hoy. Se borra al cambiar de fecha: si no, al pasar al día
     siguiente seguirías viendo el día del plan que estabas consultando. */
  const [diaVisto, setDiaVisto] = useState(null);
  const [equivalencia, setEquivalencia] = useState(false);
  useEffect(() => setDiaVisto(null), [selected]);
  const templateId = diaVisto && dietTemplates()[diaVisto] ? diaVisto : templateIdHoy;
  /* Mirando otro día, la pantalla es de SOLO LECTURA: sin casillas ni botón de
     añadir. Marcar una comida del jueves estando a lunes la registraría en el
     lunes, que no es lo que nadie espera. */
  const soloLectura = templateId !== templateIdHoy;
  const diasPlan = useMemo(() => (planActivo ? diasDelPlan() : []), [planActivo, dietaPropia]);
  /* Después de `planActivo` y `templateId`, que es de lo que depende. */
  const comidas = useMemo(
    () => (planActivo ? mealsDelPlan(templateId) : MEALS),
    [planActivo, templateId, dietaPropia]
  );
  const template = planActivo ? dietTemplates()[templateId] : null;
  const choices = plan.choices?.[selected] || plan.lastChoices || {};
  /* Las sustituciones son SIEMPRE del día concreto: no se arrastran como las
     elecciones, porque cambiar el pollo por ternera un martes no significa
     quererlo el resto de la semana. */
  const subs = plan.subs?.[selected] || {};
  /* DOS totales, y la diferencia importa:

     - `planTotals` es lo que el plan pide HOY, con las sustituciones aplicadas.
       Es lo que se va a comer, así que es lo que se muestra en "Plan del día".
     - `planTotalsBase` es el plan SIN sustituir nada, y es el que hace de
       objetivo. Si el objetivo subiera con la sustitución, cambiar el pollo por
       salmón se autoaprobaría solo: el contador volvería a cuadrar y el usuario
       no vería que ese cambio le mete 150 kcal de más. Las sustituciones
       igualan el MACRO, no las calorías, así que la desviación hay que
       mostrarla, no absorberla. */
  const planTotals = useMemo(
    () => (planActivo ? planDayTotals(templateId, choices, planFoods, subs) : VACIO_MACROS),
    [templateId, choices, planFoods, subs, planActivo]
  );
  const planTotalsBase = useMemo(
    () => (planActivo ? planDayTotals(templateId, choices, planFoods, null) : VACIO_MACROS),
    [templateId, choices, planFoods, planActivo]
  );
  const desvioSubs = planTotals.kcal - planTotalsBase.kcal;

  /* Sin perfil en la calculadora, el objetivo del día es el del propio plan:
     el usuario ya tiene uno escrito y no debería rellenar nada para verlo. */
  const effectiveTarget =
    dayTarget || {
      calories: planTotalsBase.kcal,
      protein: Math.round(planTotalsBase.protein),
      carbs: Math.round(planTotalsBase.carbs),
      fat: Math.round(planTotalsBase.fat),
    };

  /* Si se cambia una elección o la plantilla DESPUÉS de haber marcado algo,
     lo registrado se quedaría con los valores viejos bajo una fila marcada
     con los nuevos (las opciones de un grupo comparten `planKey`). Esto
     resincroniza el diario con el plan que queda vigente. */
  const resyncLoggedPlan = (nextChoices, nextTemplateId, nextSubs = subs) => {
    comidas.forEach((meal) => {
      const { entries } = planActivo
        ? planMealPlan(nextTemplateId, meal, nextChoices, planFoods, nextSubs)
        : { entries: [] };
      (dayLog[meal] || [])
        .filter((it) => it.planKey)
        .forEach((it) => {
          const match = entries.find((e) => e.planKey === it.planKey);
          if (!match) {
            onDeleteFoodItem(selected, meal, it.id);
          } else if (match.kcal !== it.kcal || match.name !== it.name || match.qtyLabel !== it.qtyLabel) {
            onDeleteFoodItem(selected, meal, it.id);
            onLogFood(selected, meal, match);
          }
        });
    });
  };

  const pickChoice = (key, index) => {
    onPickChoice(selected, key, index);
    resyncLoggedPlan({ ...choices, [key]: index }, templateId);
  };

  /* Sustituir una línea. Hay que resincronizar por lo mismo que `pickChoice`:
     si ya estaba marcada, el diario conserva los valores del alimento viejo
     bajo una fila que ya muestra el nuevo. */
  const aplicarSub = (cambios) => {
    onSetPlanSub(selected, cambios);
    const next = { ...subs };
    for (const { planKey, sub } of cambios) {
      if (sub) next[planKey] = sub;
      else delete next[planKey];
    }
    resyncLoggedPlan(choices, templateId, next);
  };


  /* Marcar una línea la registra en el diario; desmarcarla la quita. */
  const togglePlanItem = (meal, entry, isChecked) => {
    if (isChecked) {
      const existing = (dayLog[meal] || []).find((it) => it.planKey === entry.planKey);
      if (existing) onDeleteFoodItem(selected, meal, existing.id);
    } else {
      onLogFood(selected, meal, entry);
    }
  };

  return (
    <div>
      <FoodWeekStrip selected={selected} onSelect={setSelected} food={food} />

      {planActivo && (
        <PlanDayStrip
          dias={diasPlan}
          visto={templateId}
          hoy={templateIdHoy}
          onSelect={(id) => setDiaVisto(id === templateIdHoy ? null : id)}
        />
      )}

      {planActivo && soloLectura && (
        <Panel style={{ padding: 13, marginBottom: 12 }}>
          <div className="flex items-center justify-between" style={{ gap: 10 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ color: C.chalk, fontSize: 13.5, fontWeight: 600 }}>
                Estás viendo {template ? template.label : "otro día"}
              </div>
              <div style={{ color: C.dim, fontSize: 12, marginTop: 2 }}>
                Solo para mirar: lo de hoy no se toca.
              </div>
            </div>
            <div className="flex" style={{ gap: 7, flexShrink: 0 }}>
              <button
                onClick={() => {
                  onSetTemplate(selected, templateId);
                  resyncLoggedPlan(choices, templateId);
                  setDiaVisto(null);
                }}
                style={{ background: C.dietAccent, border: "none", borderRadius: 999, padding: "9px 14px", color: C.onAccent, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}
              >
                Es el de hoy
              </button>
              <button
                onClick={() => setDiaVisto(null)}
                style={{ background: "transparent", border: `1px solid ${C.line2}`, borderRadius: 999, padding: "9px 14px", color: C.muted, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}
              >
                Volver
              </button>
            </div>
          </div>
        </Panel>
      )}

      {planActivo ? (
        <Panel style={{ padding: 14, marginBottom: 12 }}>
          <div className="flex items-center justify-between">
            <div style={{ minWidth: 0 }}>
              <Label>Plan del día</Label>
              <div style={{ color: C.chalk, fontSize: 14, fontWeight: 700, marginTop: 4 }}>{template.label}</div>
              <div style={{ color: C.dim, fontSize: 12, marginTop: 2, fontVariantNumeric: "tabular-nums" }}>
                {planTotals.kcal} kcal · {Math.round(planTotals.protein)}P {Math.round(planTotals.carbs)}C{" "}
                {Math.round(planTotals.fat)}G
              </div>
              {Math.abs(desvioSubs) >= 15 && (
                <div style={{ color: C.progAccent, fontSize: 11.5, marginTop: 3, fontVariantNumeric: "tabular-nums" }}>
                  {desvioSubs > 0 ? "+" : ""}{desvioSubs} kcal por tus cambios
                </div>
              )}
            </div>
            {/* El botón "Cambiar" de antes alternaba entreno/descanso y se
                quedaba corto con un plan de siete días. Ahora el día se elige
                en la tira de arriba y se fija con "Es el de hoy". */}
          </div>
          <div className="flex" style={{ gap: 14, marginTop: 10, flexWrap: "wrap" }}>
            {/* Importar tiene que estar AQUÍ también. Estaba solo en el bloque
                "sin plan", así que quien ya tenía uno activo no encontraba cómo
                cambiarlo y acababa pulsando "Exportar", que hace lo contrario. */}
            <button
              onClick={() => planRef.current && planRef.current.click()}
              style={{ background: "none", border: "none", color: C.dietAccent, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: FONT, padding: 0 }}
            >
              Importar otro plan
            </button>
            <button
              onClick={() => onSetPlanActivo(false)}
              style={{ background: "none", border: "none", color: C.dim, fontSize: 12, cursor: "pointer", fontFamily: FONT, padding: 0 }}
            >
              Quitar este plan
            </button>
            <button
              onClick={() => setPegando(true)}
              style={{ background: "none", border: "none", color: C.dim, fontSize: 12, cursor: "pointer", fontFamily: FONT, padding: 0 }}
            >
              O pegarlo
            </button>
            <button
              onClick={() => exportarPlan()}
              style={{ background: "none", border: "none", color: C.dim, fontSize: 12, cursor: "pointer", fontFamily: FONT, padding: 0 }}
            >
              Guardar una copia
            </button>
            {dietaPropia && (
              <button
                onClick={onQuitarDieta}
                style={{ background: "none", border: "none", color: C.dim, fontSize: 12, cursor: "pointer", fontFamily: FONT, padding: 0 }}
              >
                Volver al plan de siempre
              </button>
            )}
          </div>
        </Panel>
      ) : (
        <Panel style={{ padding: 14, marginBottom: 12 }}>
          <Label>Sin plan</Label>
          <p style={{ color: C.muted, fontSize: 12.5, lineHeight: 1.5, margin: "5px 0 12px" }}>
            Apunta lo que comas y la app lleva la cuenta. El objetivo sale de la
            calculadora, en Progreso.
          </p>
          <div className="flex gap-2">
            <Btn variant="diet" onClick={() => planRef.current && planRef.current.click()}>
              Importar un plan
            </Btn>
            {!dietaPropia && (
              <Btn variant="quiet" onClick={() => onSetPlanActivo(true)}>Usar el de siempre</Btn>
            )}
          </div>
          <p style={{ color: C.dim, fontSize: 11.5, lineHeight: 1.45, margin: "10px 0 0" }}>
            Se instala en <b>{perfilNombre}</b> y no toca el de los demás perfiles.{" "}
            <button
              onClick={() => setPegando(true)}
              style={{ background: "none", border: "none", color: C.dietAccent, fontSize: 11.5, cursor: "pointer", fontFamily: FONT, padding: 0, textDecoration: "underline" }}
            >
              O pégalo
            </button>
          </p>
        </Panel>
      )}

      <input
        ref={planRef}
        type="file"
        /* SIN restringir la extensión, y a propósito. Al pasar el archivo por
           WhatsApp o guardarlo desde el móvil, iOS lo renombra a .txt y con un
           `accept` de .json el selector no dejaba ni elegirlo. Lo que vale es
           el CONTENIDO, y eso ya se valida al leerlo. */
        accept=""
        data-importador="json"
        onChange={async (ev) => {
          const f = ev.target.files && ev.target.files[0];
          ev.target.value = "";
          if (!f) return;
          setAvisoPlan(null);
          try {
            onImportarDieta(parsearPlan(await f.text()));
            setAvisoPlan({ ok: true, txt: "Plan instalado." });
          } catch (e) {
            setAvisoPlan({ ok: false, txt: e?.message || "No se pudo leer el archivo." });
          }
        }}
        style={{ display: "none" }}
      />
      {avisoPlan && (
        <p style={{ color: avisoPlan.ok ? C.dietAccent : C.muscle, fontSize: 12.5, lineHeight: 1.5, margin: "-4px 2px 12px" }}>
          {avisoPlan.txt}
        </p>
      )}

      {/* Vía principal: los planes que vienen DENTRO de la app.

          Mover un archivo de 30.000 caracteres hasta el móvil resultó ser el
          cuello de botella: la mensajería lo renombra a .txt y pegarlo a mano
          en un textarea del móvil se trunca. Como estos planes se sirven desde
          el propio origen de la app, no hay archivo que mover ni CORS que
          sortear: se instalan de un toque. */}
      {!!planesDisponibles.length && (
        <Panel style={{ padding: 14, marginBottom: 12 }}>
          <Label style={{ marginBottom: 8 }}>Planes disponibles</Label>
          {planesDisponibles.map((pl) => (
            <button
              key={pl.id}
              onClick={async () => {
                setAvisoPlan(null);
                try {
                  const res = await fetch(`./planes/${pl.archivo}?v=${Date.now()}`, { cache: "no-store" });
                  if (!res.ok) throw new Error("No se pudo descargar el plan.");
                  onImportarDieta(await res.json());
                  setAvisoPlan({ ok: true, txt: `"${pl.nombre}" instalado.` });
                } catch (e) {
                  setAvisoPlan({ ok: false, txt: e?.message || "No se pudo instalar." });
                }
              }}
              className="flex items-center"
              style={{ width: "100%", gap: 10, padding: "11px 2px", borderTop: `1px solid ${C.line}`, background: "none", border: "none", borderTopStyle: "solid", cursor: "pointer", textAlign: "left", fontFamily: FONT }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: C.chalk, fontSize: 14, fontWeight: 600 }}>{pl.nombre}</div>
                {pl.descripcion && (
                  <div style={{ color: C.dim, fontSize: 11.5, marginTop: 2, lineHeight: 1.4 }}>{pl.descripcion}</div>
                )}
              </div>
              <span style={{ color: C.dietAccent, fontSize: 13, fontWeight: 700, flexShrink: 0 }}>Usar</span>
            </button>
          ))}
        </Panel>
      )}

      {/* Segunda vía: pegar el plan. El móvil renombra y reempaqueta los
          archivos que pasan por mensajería, así que elegirlos no siempre sale
          a la primera; pegar el texto no depende de nada de eso. */}
      {pegando && (
        <Panel style={{ padding: 14, marginBottom: 12 }}>
          <Label style={{ marginBottom: 8 }}>Pegar el plan</Label>
          <textarea
            value={textoPlan}
            onChange={(e) => setTextoPlan(e.target.value)}
            placeholder="Pega aquí el contenido del archivo"
            rows={5}
            style={{ width: "100%", fontSize: 16, padding: 11, borderRadius: 11, border: `1px solid ${C.line2}`, background: C.panel2, color: C.chalk, fontFamily: FONT, resize: "vertical" }}
          />
          <div className="flex gap-2" style={{ marginTop: 10 }}>
            <Btn variant="quiet" onClick={() => { setPegando(false); setTextoPlan(""); }}>Cancelar</Btn>
            <Btn
              variant="diet"
              onClick={() => {
                setAvisoPlan(null);
                try {
                  onImportarDieta(parsearPlan(textoPlan));
                  setAvisoPlan({ ok: true, txt: "Plan instalado." });
                  setPegando(false);
                  setTextoPlan("");
                } catch (e) {
                  setAvisoPlan({ ok: false, txt: e?.message || "Eso no parece un plan." });
                }
              }}
            >
              Instalar
            </Btn>
          </div>
        </Panel>
      )}

      {/* Mirando otro día no se enseña: cruzaría el objetivo del día que se
          mira con lo comido HOY, y el contador diría cualquier cosa. */}
      {!soloLectura && <DailyFoodSummary consumed={consumed} target={effectiveTarget} />}

      {equivalencia && (
        <EquivalenciaSheet
          recentFoods={foods}
          planFoods={planFoods}
          onSaveRecent={onSaveRecentFood}
          onClose={() => setEquivalencia(false)}
        />
      )}

      <SupplementsCard
        supps={supps || SUPPS_DEFAULT}
        fecha={selected}
        soloLectura={soloLectura}
        onToggle={(id) => onToggleSupp(selected, id)}
        onAdd={onAddSupp}
        onRemove={onRemoveSupp}
      />

      {/* Siempre disponible, con plan o sin él: la pregunta "me toca X pero
          tengo Y" no depende de que haya un plan escrito. */}
      {!soloLectura && (
        <button
          onClick={() => setEquivalencia(true)}
          style={{
            width: "100%", background: "transparent", border: `1px dashed ${C.line2}`,
            borderRadius: 14, padding: "13px 14px", marginBottom: 12,
            color: C.muted, fontSize: 13.5, fontWeight: 600,
            cursor: "pointer", fontFamily: FONT,
          }}
        >
          ⇄ Me toca un alimento y tengo otro
        </button>
      )}
      {comidas.map((meal) => {
        const { entries, groups } = planActivo
          ? planMealPlan(templateId, meal, choices, planFoods, subs)
          : { entries: [], groups: [] };
        return (
          <MealCard
            key={meal}
            meal={meal}
            items={dayLog[meal] || []}
            planEntries={entries}
            planGroups={groups}
            planFoods={planFoods}
            onTogglePlan={togglePlanItem}
            onPickChoice={pickChoice}
            onSwapFood={aplicarSub}
            subs={subs}
            onEditPlanFood={setEditingFood}
            onAdd={() => setAddingMeal(meal)}
            onDeleteItem={(itemId) => onDeleteFoodItem(selected, meal, itemId)}
            soloLectura={soloLectura}
            hora={planActivo ? horaDeComida(meal, templateId, plan.horas) : null}
          />
        );
      })}
      {addingMeal && (
        <FoodPickerSheet
          meal={addingMeal}
          recentFoods={foods}
          onSaveRecent={onSaveRecentFood}
          onAdd={(entry) => {
            onLogFood(selected, addingMeal, entry);
            setAddingMeal(null);
          }}
          onClose={() => setAddingMeal(null)}
        />
      )}
      {editingFood && (
        <PlanFoodEditor
          foodId={editingFood}
          planFoods={planFoods}
          onSave={onEditPlanFood}
          onReset={(id) => onEditPlanFood(id, null)}
          onClose={() => setEditingFood(null)}
        />
      )}
    </div>
  );
}

function DietaView({
  nutrition,
  schedule,
  onSaveProfile,
  onLogWeight,
  onDeleteWeight,
  onApplyAdjustment,
  onSetMealCount,
  food,
  foods,
  onLogFood,
  onDeleteFoodItem,
  onSaveRecentFood,
  plan,
  planFoodOverrides,
  onPickChoice,
  onSetPlanSub,
  onSetPlanActivo,
  onImportarDieta,
  onQuitarDieta,
  dietaPropia,
  perfilNombre,
  onSetTemplate,
  onEditPlanFood,
  supps,
  onToggleSupp,
  onAddSupp,
  onRemoveSupp,
}) {
  const [editing, setEditing] = useState(false);
  /* La calculadora se consulta de uvas a peras: se rellena una vez y se mira
     cuando cambia el peso. Lo que se usa a diario es el registro de comidas,
     que antes quedaba debajo de media pantalla de números fijos. Por eso va
     plegada, con el objetivo de hoy a la vista en la propia cabecera: cerrarla
     no puede costarte el único dato que miras. */
  const [calcAbierta, setCalcAbierta] = useState(false);
  const { profile, weights, adjustment, mealCount } = nutrition;
  const targets = profile ? computeNutritionTargets(profile, adjustment) : null;
  const isTrainingToday = !!dayIdFor(todayISO(), schedule);
  const suggestion = profile ? getCalorieAdjustmentSuggestion(profile, weights, adjustment) : null;

  return (
    <div style={{ padding: "26px 18px 30px", paddingTop: "calc(26px + env(safe-area-inset-top, 0px))" }}>
      <Label>Dieta</Label>
      <h1 style={{ fontSize: 28, fontWeight: 800, color: C.chalk, margin: "6px 0 22px", letterSpacing: "-0.03em" }}>
        Calorías y peso
      </h1>

      <CalcToggle
        abierta={calcAbierta || !profile || editing}
        hayPerfil={!!profile}
        targets={targets}
        isTrainingToday={isTrainingToday}
        onToggle={() => setCalcAbierta((v) => !v)}
      />

      {(calcAbierta || !profile || editing) && (
      <>
      {!profile || editing ? (
        <Panel style={{ padding: 18, marginBottom: 16 }}>
          <Label style={{ marginBottom: 12 }}>{profile ? "Editar datos" : "Tus datos"}</Label>
          <NutritionForm
            initial={profile}
            onCancel={() => setEditing(false)}
            onSave={(data) => {
              onSaveProfile(data);
              setEditing(false);
            }}
          />
        </Panel>
      ) : (
        <>
          <Panel style={{ padding: 16, marginBottom: 16 }}>
            <div className="flex items-center justify-between">
              <div style={{ minWidth: 0 }}>
                <Label>
                  {ACTIVITY_LABELS[profile.activity]} · {GOAL_LABELS[profile.goal]}
                </Label>
                <div style={{ color: C.chalk, fontSize: 14, fontWeight: 600, marginTop: 4 }}>
                  {profile.sex === "m" ? "Hombre" : "Mujer"} · {profile.age} años · {profile.heightCm} cm ·{" "}
                  {profile.weightKg} kg
                </div>
              </div>
              <button
                onClick={() => setEditing(true)}
                style={{
                  background: "none",
                  border: "none",
                  color: C.dietAccent,
                  fontSize: 13,
                  fontWeight: 600,
                  cursor: "pointer",
                  fontFamily: FONT,
                  flexShrink: 0,
                }}
              >
                Editar
              </button>
            </div>
          </Panel>

          <NutritionResultCard targets={targets} isTrainingToday={isTrainingToday} />
          <SafetyLimitNotice targets={targets} />
        </>
      )}
      </>
      )}

      <Label style={{ marginBottom: 12 }}>Registro de comidas</Label>
      <FoodDiary
        food={food}
        foods={foods}
        schedule={schedule}
        nutrition={nutrition}
        onLogFood={onLogFood}
        onDeleteFoodItem={onDeleteFoodItem}
        onSaveRecentFood={onSaveRecentFood}
        plan={plan}
        planFoodOverrides={planFoodOverrides}
        onPickChoice={onPickChoice}
        onSetPlanSub={onSetPlanSub}
        onSetPlanActivo={onSetPlanActivo}
        onImportarDieta={onImportarDieta}
        onQuitarDieta={onQuitarDieta}
        dietaPropia={dietaPropia}
        perfilNombre={perfilNombre}
        onSetTemplate={onSetTemplate}
        onEditPlanFood={onEditPlanFood}
        supps={supps}
        onToggleSupp={onToggleSupp}
        onAddSupp={onAddSupp}
        onRemoveSupp={onRemoveSupp}
      />

      {profile && !editing && (
        <>
          <MealSplitCard
            targets={targets}
            isTrainingToday={isTrainingToday}
            mealCount={mealCount || 4}
            onSetMealCount={onSetMealCount}
          />
          {suggestion && <AdjustmentSuggestionCard suggestion={suggestion} onApply={onApplyAdjustment} />}
        </>
      )}

      <Label style={{ marginBottom: 12 }}>Seguimiento de peso</Label>
      <WeightLogForm onLogWeight={onLogWeight} />
      <WeightHistorySection weights={weights} onDeleteWeight={onDeleteWeight} />
    </div>
  );
}

/* ============================================================================
   19. APP
   ========================================================================== */
export default function App() {
  const [ready, setReady] = useState(false);
  const [view, setView] = useState("rutina");
  const [selected, setSelected] = useState(todayISO());
  const [log, setLog] = useState({});
  const [videos, setVideos] = useState(EXERCISE_VIDEOS);
  const [media, setMedia] = useState({});
  const [schedule, setSchedule] = useState({});
  const [session, setSession] = useState(null);
  const [training, setTraining] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [swaps, setSwaps] = useState({});
  const [customExercises, setCustomExercises] = useState({});
  const [nutrition, setNutrition] = useState(NUTRITION_DEFAULT);
  const [food, setFood] = useState({});
  const [foods, setFoods] = useState({});
  /* El tema se aplica al <html>, no al árbol de React: el estado solo sirve
     para que el selector se pinte marcado y para persistirlo. El valor
     inicial lo dejó puesto el script inline de index.html. */
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem(K_THEME) || "dark";
    } catch {
      return "dark";
    }
  });
  const [order, setOrder] = useState({});
  /* La rutina propia del perfil, o null si usa la de por defecto. El valor
     inicial sale de la variable de módulo, que se lee de localStorage de forma
     sincrónica al cargar: `loadKey` es asíncrona y `getDay` necesita la rutina
     desde el primer render. */
  const [routine, setRoutine] = useState(() => RUTINA_PROPIA);
  /* Igual que la rutina: el valor inicial sale de la variable de módulo, que
     se lee de localStorage de forma sincrónica al cargar. */
  const [dietaPropia, setDietaPropia] = useState(() => DIETA_PROPIA);
  const [plan, setPlan] = useState(PLAN_DEFAULT);
  const [planFoodOverrides, setPlanFoodOverrides] = useState({});
  const [supps, setSupps] = useState(SUPPS_DEFAULT);

  useEffect(() => {
    (async () => {
      const [l, cfg, ses, md, sw, ord, cex, nut, fd, fds, pl, pfo, sup] = await Promise.all([
        loadKey(K_LOG, {}),
        loadKey(K_CFG, {}),
        loadKey(K_SESSION, null),
        loadKey(K_MEDIA, {}),
        loadKey(K_SWAPS, {}),
        loadKey(K_ORDER, {}),
        loadKey(K_EXERCISES, {}),
        loadKey(K_NUTRITION, NUTRITION_DEFAULT),
        loadKey(K_FOOD, {}),
        loadKey(K_FOODS, {}),
        loadKey(K_PLAN, PLAN_DEFAULT),
        loadKey(K_PLAN_FOODS, {}),
        loadKey(K_SUPPS, SUPPS_DEFAULT),
      ]);
      setLog(l || {});
      setMedia(md || {});
      if (cfg?.videos) {
        const merged = { ...EXERCISE_VIDEOS };
        Object.entries(cfg.videos).forEach(([k, v]) => {
          merged[k] = { provider: "youtube", videoId: v };
        });
        setVideos(merged);
      }
      if (cfg?.schedule) setSchedule(cfg.schedule);
      if (ses) setSession(ses);
      setSwaps(sw || {});
      setOrder(ord || {});
      setCustomExercises(cex || {});
      setNutrition(nut || NUTRITION_DEFAULT);
      setFood(fd || {});
      setFoods(fds || {});
      setPlan({ ...PLAN_DEFAULT, ...(pl || {}) });
      setPlanFoodOverrides(pfo || {});
      setSupps({ ...SUPPS_DEFAULT, ...(sup || {}) });
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    if (ready && session) saveKey(K_SESSION, session);
  }, [session, ready]);

  /* Las tres escriben con el mismo patrón del resto de la app: estado nuevo
     calculado y `saveKey` con ese mismo objeto, no con el estado viejo. */
  const guardarSupps = useCallback((siguiente) => {
    setSupps(siguiente);
    saveKey(K_SUPPS, siguiente);
  }, []);

  const toggleSupp = useCallback(
    (fecha, id) => {
      setSupps((prev) => {
        const hechos = (prev.tomado || {})[fecha] || [];
        const nuevos = hechos.includes(id) ? hechos.filter((x) => x !== id) : [...hechos, id];
        /* Se poda al escribir, no al leer: así el recorte llega de verdad a
           localStorage en vez de recalcularse en cada render. */
        const tomado = podarTomado({ ...(prev.tomado || {}), [fecha]: nuevos }, fecha);
        const sig = { ...prev, tomado };
        saveKey(K_SUPPS, sig);
        return sig;
      });
    },
    []
  );

  const addSupp = useCallback((sup) => {
    setSupps((prev) => {
      const id = "s" + Date.now().toString(36);
      const sig = { ...prev, lista: [...(prev.lista || []), { id, ...sup }] };
      saveKey(K_SUPPS, sig);
      return sig;
    });
  }, []);

  const removeSupp = useCallback((id) => {
    setSupps((prev) => {
      /* Se limpia también de los días ya marcados: si no, un suplemento
         borrado dejaría su id dentro de `tomado` para siempre, y la racha
         contaría días por algo que ya no existe. */
      const tomado = {};
      for (const [iso, ids] of Object.entries(prev.tomado || {})) {
        const quedan = ids.filter((x) => x !== id);
        if (quedan.length) tomado[iso] = quedan;
      }
      const sig = { lista: (prev.lista || []).filter((x) => x.id !== id), tomado };
      saveKey(K_SUPPS, sig);
      return sig;
    });
  }, []);

  const setVideo = useCallback(async (exId, videoId) => {
    setVideos((v) => ({ ...v, [exId]: { provider: "youtube", videoId } }));
    const cfg = await loadKey(K_CFG, {});
    saveKey(K_CFG, { ...cfg, videos: { ...(cfg.videos || {}), [exId]: videoId } });
  }, []);

  const setMediaFor = useCallback(async (exId, file) => {
    if (!file) {
      setMedia((m) => {
        const next = { ...m };
        delete next[exId];
        saveKey(K_MEDIA, next);
        return next;
      });
      return;
    }
    const dataUrl = await new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = rej;
      r.readAsDataURL(file);
    });
    setMedia((m) => {
      const next = { ...m, [exId]: dataUrl };
      saveKey(K_MEDIA, next);
      return next;
    });
  }, []);

  const setDayForDate = useCallback(async (dateISO, dayId) => {
    setSchedule((sc) => {
      const next = { ...sc, [dateISO]: dayId };
      loadKey(K_CFG, {}).then((cfg) => saveKey(K_CFG, { ...cfg, schedule: next }));
      return next;
    });
  }, []);

  /* --- EDICIÓN DE LA RUTINA -------------------------------------------------

     Punto único por donde se cambia la rutina. Recibe un mutador que recibe la
     rutina y devuelve la nueva.

     La primera edición MATERIALIZA la rutina: la copia desde `DAYS` con las
     sustituciones y el orden ya aplicados, y los borra. Desde ese momento
     sustituir un ejercicio o moverlo es editar la rutina, no taparla con un
     parche por posición — que es lo que daba el fallo del Día 4.

     Lo que el usuario ve no cambia al materializar: `materializarRutina`
     produce exactamente la rutina que ya estaba viendo. */
  const editarRutina = useCallback(
    (mutador) => {
      setRoutine((prev) => {
        const base = prev || materializarRutina(swaps, customExercises, order);
        const next = mutador({ days: base.days.map((d) => ({ ...d, slots: d.slots.map((sl) => ({ ...sl })) })), week: [...base.week] });
        if (!next || !Array.isArray(next.days) || !next.days.length) return prev;
        /* La variable de módulo y el estado se escriben juntos: `getDay` lee la
           variable, la interfaz se repinta por el estado. */
        aplicarRutina(next);
        saveKey(K_ROUTINE, next);
        if (!prev) {
          // Ya están dentro de la rutina: dejarlos duplicaría el efecto.
          setSwaps({});
          saveKey(K_SWAPS, {});
          setOrder({});
          saveKey(K_ORDER, {});
        }
        return next;
      });
    },
    [swaps, order, customExercises]
  );

  /* Sustituir el ejercicio de un slot. Antes escribía en `swaps`; ahora edita
     la rutina. Se mantiene la firma (dayId, index, exId) porque la usan
     RoutineView y la pantalla de entrenamiento. */
  const setExerciseSwap = useCallback(
    (dayId, index, exId) => {
      if (!exId) return;
      editarRutina((r) => ({
        ...r,
        days: r.days.map((d) =>
          d.id !== dayId ? d : { ...d, slots: d.slots.map((sl, i) => (i === index ? { ...sl, ex: exId } : sl)) }
        ),
      }));
    },
    [editarRutina]
  );

  const moverSlot = useCallback(
    (dayId, from, dir) => {
      editarRutina((r) => ({
        ...r,
        days: r.days.map((d) => {
          if (d.id !== dayId) return d;
          const to = from + dir;
          if (to < 0 || to >= d.slots.length) return d;
          const slots = [...d.slots];
          [slots[from], slots[to]] = [slots[to], slots[from]];
          return { ...d, slots };
        }),
      }));
    },
    [editarRutina]
  );

  const quitarSlot = useCallback(
    (dayId, index) => {
      editarRutina((r) => ({
        ...r,
        days: r.days.map((d) =>
          d.id !== dayId ? d : { ...d, slots: d.slots.filter((_, i) => i !== index) }
        ),
      }));
    },
    [editarRutina]
  );

  const anadirSlot = useCallback(
    (dayId, exId) => {
      const ex = getExercise(exId, customExercises);
      /* Parámetros de partida siguiendo el patrón del propio usuario: grupos
         grandes 3×6-10 RIR 1/0/0 con 2,5 min, el resto 3×8-12 con 1,5-2 min.
         Se derivan de `muscleGroup` porque es el único campo que distingue algo
         hoy; el catálogo no marca compuesto vs aislamiento (lo hará cuando
         entre el generador). Son un punto de partida: se editan después. */
      const GRANDES = ["Pecho", "Espalda", "Pierna", "Cuádriceps", "Isquiotibiales", "Glúteo"];
      const grande = ex && GRANDES.includes(ex.muscleGroup);
      const nuevo = grande
        ? { ex: exId, sets: 3, repRange: [6, 10], rir: [1, 0, 0], rest: 150, restLabel: "2-3 min" }
        : { ex: exId, sets: 3, repRange: [8, 12], rir: [1, 0, 0], rest: 105, restLabel: "1,5-2 min" };
      editarRutina((r) => ({
        ...r,
        days: r.days.map((d) => (d.id !== dayId ? d : { ...d, slots: [...d.slots, nuevo] })),
      }));
    },
    [editarRutina, customExercises]
  );

  const editarSlot = useCallback(
    (dayId, index, cambios) => {
      editarRutina((r) => ({
        ...r,
        days: r.days.map((d) =>
          d.id !== dayId ? d : { ...d, slots: d.slots.map((sl, i) => (i === index ? { ...sl, ...cambios } : sl)) }
        ),
      }));
    },
    [editarRutina]
  );

  /* Vuelve a la rutina por defecto. No toca el historial: va por id de
     ejercicio y sobrevive a cualquier cambio de rutina. */
  /* Instala una rutina generada. No pasa por `editarRutina` porque esa
     materializa desde `DAYS`, y aquí la rutina viene entera del generador.

     Limpia también el calendario (`schedule`): sus asignaciones apuntan a ids
     de la rutina anterior (d1..d5) que en la nueva no existen, y `getDay`
     devolvería null — el usuario vería días de descanso donde debería tocarle
     entrenar, sin entender por qué. */
  const usarRutinaGenerada = useCallback((rutina, config) => {
    const conConfig = { ...rutina, generada: config };
    setRoutine(conConfig);
    aplicarRutina(conConfig);
    saveKey(K_ROUTINE, conConfig);
    setSwaps({});
    saveKey(K_SWAPS, {});
    setOrder({});
    saveKey(K_ORDER, {});
    setSchedule({});
    loadKey(K_CFG, {}).then((cfg) => saveKey(K_CFG, { ...cfg, schedule: {} }));
  }, []);

  /* Dejar el perfil SIN rutina. No es lo mismo que restaurar: restaurar
     devuelve la del entrenador, y borrar deja la semana en blanco para montar
     otra desde cero. El historial no se toca, va por ejercicio. */
  const borrarRutina = useCallback(() => {
    const vacia = { days: [], week: [null, null, null, null, null, null, null] };
    setRoutine(vacia);
    aplicarRutina(vacia);
    saveKey(K_ROUTINE, vacia);
    setSwaps({});
    saveKey(K_SWAPS, {});
    setOrder({});
    saveKey(K_ORDER, {});
    setSchedule({});
    loadKey(K_CFG, {}).then((cfg) => saveKey(K_CFG, { ...cfg, schedule: {} }));
  }, []);

  const restaurarRutina = useCallback(() => {
    setRoutine(null);
    aplicarRutina(null);
    saveKey(K_ROUTINE, null);
  }, []);

  /* Guarda el orden de un día como permutación de los índices originales.
     Pasar null lo devuelve al orden de la rutina. */
  const cambiarTema = useCallback((pref) => {
    setTheme(pref);
    applyTheme(pref);
    /* En crudo, NO con saveKey: esta clave la lee el script inline de
       index.html antes de que cargue ningún módulo, y saveKey la guardaría
       como JSON ('"dark"' con comillas), que no casaría con la comparación
       de allí y dejaría el tema claro sin aplicarse. */
    try {
      localStorage.setItem(K_THEME, pref);
    } catch {}
  }, []);

  /* En "automático" hay que reaccionar a que el sistema cambie de tema
     mientras la app está abierta (al anochecer, por ejemplo). */
  useEffect(() => {
    if (theme !== "auto") return;
    const mq = window.matchMedia("(prefers-color-scheme: light)");
    const alCambiar = () => applyTheme("auto");
    mq.addEventListener("change", alCambiar);
    return () => mq.removeEventListener("change", alCambiar);
  }, [theme]);

  const setDayOrder = useCallback((dayId, perm) => {
    setOrder((prev) => {
      const next = { ...prev };
      if (perm) next[dayId] = perm;
      else delete next[dayId];
      saveKey(K_ORDER, next);
      return next;
    });
  }, []);

  /* Borra todas las sustituciones de golpe. Hace falta porque van por posición
     (día:índice): cuando la rutina cambia, una sustitución vieja pasa a tapar
     un ejercicio distinto del que se sustituyó, y una a una no hay forma de
     saber cuáles hay. El historial no se toca: va por id de ejercicio. */
  const clearSwaps = useCallback(() => {
    setSwaps({});
    saveKey(K_SWAPS, {});
  }, []);

  const createExercise = useCallback((data) => {
    const id = `custom-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const ex = normalizeExercise({
      id,
      custom: true,
      name: data.name.trim(),
      short: data.name.trim(),
      muscleGroup: data.muscleGroup,
      howTo: (data.howTo || "").trim(),
    });
    setCustomExercises((prev) => {
      const next = { ...prev, [id]: ex };
      saveKey(K_EXERCISES, next);
      return next;
    });
    return id;
  }, []);

  const updateExercise = useCallback((id, data) => {
    setCustomExercises((prev) => {
      if (!prev[id]) return prev;
      const next = {
        ...prev,
        [id]: {
          ...prev[id],
          name: data.name.trim(),
          short: data.name.trim(),
          muscleGroup: data.muscleGroup,
          howTo: (data.howTo || "").trim(),
        },
      };
      saveKey(K_EXERCISES, next);
      return next;
    });
  }, []);

  const deleteExercise = useCallback((id) => {
    setCustomExercises((prev) => {
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      saveKey(K_EXERCISES, next);
      return next;
    });
    setSwaps((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const k of Object.keys(next)) {
        if (next[k] === id) {
          delete next[k];
          changed = true;
        }
      }
      if (changed) saveKey(K_SWAPS, next);
      return changed ? next : prev;
    });
  }, []);

  const logWeight = useCallback((weight, dateISO) => {
    setNutrition((prev) => {
      const next = { ...prev, weights: upsertWeightEntry(prev.weights, dateISO, weight) };
      saveKey(K_NUTRITION, next);
      return next;
    });
  }, []);

  const deleteWeight = useCallback((dateISO) => {
    setNutrition((prev) => {
      const next = { ...prev, weights: prev.weights.filter((w) => w.date !== dateISO) };
      saveKey(K_NUTRITION, next);
      return next;
    });
  }, []);

  const saveNutritionProfile = useCallback((data) => {
    setNutrition((prev) => {
      const goalChanged = prev.profile && prev.profile.goal !== data.goal;
      const profile = { ...data, updatedAt: todayISO() };
      const next = {
        ...prev,
        profile,
        weights: upsertWeightEntry(prev.weights, todayISO(), data.weightKg),
        adjustment: goalChanged ? null : prev.adjustment,
      };
      saveKey(K_NUTRITION, next);
      return next;
    });
  }, []);

  const applyNutritionAdjustment = useCallback((deltaKcal) => {
    setNutrition((prev) => {
      const next = {
        ...prev,
        adjustment: { amount: (prev.adjustment?.amount || 0) + deltaKcal, appliedAt: todayISO() },
      };
      saveKey(K_NUTRITION, next);
      return next;
    });
  }, []);

  const setMealCount = useCallback((mealCount) => {
    setNutrition((prev) => {
      const next = { ...prev, mealCount };
      saveKey(K_NUTRITION, next);
      return next;
    });
  }, []);

  const logFood = useCallback((dateISO, meal, entry) => {
    setFood((prev) => {
      const day = prev[dateISO] || {};
      const items = day[meal] || [];
      const next = {
        ...prev,
        [dateISO]: { ...day, [meal]: [...items, { ...entry, id: uid("fooditem") }] },
      };
      saveKey(K_FOOD, next);
      return next;
    });
  }, []);

  /* Elegir una opción de un grupo `choose`. Se guarda para esa fecha y
     también como predeterminada para los días siguientes. */
  const pickPlanChoice = useCallback((dateISO, key, index) => {
    setPlan((prev) => {
      const dayChoices = { ...(prev.choices[dateISO] || prev.lastChoices || {}), [key]: index };
      const next = {
        ...prev,
        choices: { ...prev.choices, [dateISO]: dayChoices },
        lastChoices: { ...prev.lastChoices, [key]: index },
      };
      saveKey(K_PLAN, next);
      return next;
    });
  }, []);

  /* Sustituir un alimento del plan por otro equivalente, en una fecha. Se
     guarda por fecha porque lo normal es puntual ("hoy no tengo pollo"), igual
     que las elecciones de los grupos. Pasar null deshace la sustitución. */
  /* Recibe una LISTA de cambios porque una sustitución puede tocar varias
     líneas a la vez: el alimento nuevo más los que compensan sus calorías. Si
     se aplicaran de uno en uno, cada llamada partiría del estado anterior y
     solo sobreviviría el último. */
  const setPlanSub = useCallback((dateISO, cambios) => {
    setPlan((prev) => {
      const delDia = { ...((prev.subs || {})[dateISO] || {}) };
      for (const { planKey, sub } of cambios) {
        if (sub) delDia[planKey] = sub;
        else delete delDia[planKey];
      }
      const next = { ...prev, subs: { ...(prev.subs || {}), [dateISO]: delDia } };
      saveKey(K_PLAN, next);
      return next;
    });
  }, []);

  /* Instala un plan de comidas en ESTE perfil. `K_DIET` lleva el prefijo del
     perfil activo, así que importar en uno no toca el de nadie más, y las
     constantes `DIET_TEMPLATES`/`PLAN_FOODS` no se modifican nunca: son el
     respaldo de quien no tenga plan propio. */
  const importarDieta = useCallback((datos) => {
    const limpio = validarDieta(datos);
    aplicarDieta(limpio);
    saveKey(K_DIET, limpio);
    setPlan((prev) => {
      /* Se limpian elecciones y sustituciones: apuntan a grupos y alimentos
         del plan anterior y no significan nada en el nuevo. */
      const next = { ...prev, activo: true, choices: {}, lastChoices: {}, subs: {} };
      saveKey(K_PLAN, next);
      return next;
    });
    setDietaPropia(limpio);
  }, []);

  const quitarDietaPropia = useCallback(() => {
    aplicarDieta(null);
    saveKey(K_DIET, null);
    setDietaPropia(null);
    setPlan((prev) => {
      const next = { ...prev, choices: {}, lastChoices: {}, subs: {} };
      saveKey(K_PLAN, next);
      return next;
    });
  }, []);

  /* Encender o apagar el plan escrito para este perfil. */
  const setPlanActivo = useCallback((activo) => {
    setPlan((prev) => {
      const next = { ...prev, activo };
      saveKey(K_PLAN, next);
      return next;
    });
  }, []);

  /* Forzar plantilla (entreno/descanso) para una fecha concreta. */
  const setPlanTemplate = useCallback((dateISO, templateId) => {
    setPlan((prev) => {
      const next = { ...prev, overrides: { ...prev.overrides, [dateISO]: templateId } };
      saveKey(K_PLAN, next);
      return next;
    });
  }, []);

  /* Corregir los valores de un alimento del plan con los de su etiqueta.
     Pasar null como valores lo devuelve a la tabla genérica. */
  const editPlanFood = useCallback((foodId, values) => {
    setPlanFoodOverrides((prev) => {
      const next = { ...prev };
      if (values) next[foodId] = values;
      else delete next[foodId];
      saveKey(K_PLAN_FOODS, next);
      return next;
    });
  }, []);

  const deleteFoodItem = useCallback((dateISO, meal, itemId) => {
    setFood((prev) => {
      const day = prev[dateISO];
      if (!day || !day[meal]) return prev;
      const next = {
        ...prev,
        [dateISO]: { ...day, [meal]: day[meal].filter((it) => it.id !== itemId) },
      };
      saveKey(K_FOOD, next);
      return next;
    });
  }, []);

  const saveRecentFood = useCallback((foodItem) => {
    setFoods((prev) => {
      const next = { ...prev, [foodItem.id]: { ...foodItem, lastUsed: todayISO() } };
      saveKey(K_FOODS, next);
      return next;
    });
  }, []);

  const saveSet = useCallback((slot, sets, dateISO) => {
    const date = dateISO || todayISO();
    const clean = sets
      .filter((s) => s.saved && s.reps)
      .map((s) => ({
        weight: Number(s.weight) || 0,
        reps: Number(s.reps) || 0,
        rir: s.rir === "" ? null : Number(s.rir),
      }));
    setLog((prev) => {
      const list = prev[slot.ex] ? [...prev[slot.ex]] : [];
      /* Se busca la entrada de ESTE día y ejercicio, sea cual sea su id: así se
         actualiza la que ya hubiera (incluidas las del formato antiguo, con el
         rango dentro del id) en vez de crear una segunda entrada del mismo día.
         Las antiguas conservan su id; no hace falta migrarlas. */
      const existente = findDayEntry(list, date);
      const i = existente ? list.indexOf(existente) : -1;
      const record = {
        id: existente ? existente.id : `${date}:${slot.ex}`,
        date,
        exerciseId: slot.ex,
        repMin: slot.repRange[0],
        repMax: slot.repRange[1],
        sets: clean,
      };
      if (i >= 0) list[i] = record;
      else list.unshift(record);
      list.sort((a, b) => (a.date < b.date ? 1 : -1));
      const next = { ...prev, [slot.ex]: list };
      saveKey(K_LOG, next);
      return next;
    });
  }, []);

  const openExercise = useCallback((dayId, index, dateISO) => {
    setSession((s) => {
      if (s && s.dayId === dayId && s.date === dateISO)
        return { ...s, currentIndex: index, jumpTo: index };
      return { dayId, date: dateISO, entries: {}, currentIndex: index, jumpTo: index };
    });
    setTraining(true);
  }, []);

  const resetAll = async () => {
    setLog({});
    setSession(null);
    await saveKey(K_LOG, {});
    await saveKey(K_SESSION, null);
  };

  const openSheet = (slot, tab = "tecnica") => setSheet({ slot, tab });

  if (!ready)
    return (
      <div
        style={{
          minHeight: "100vh",
          background: C.ink,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: FONT,
        }}
      >
        <div style={{ color: C.dim, fontSize: 12, letterSpacing: "0.14em", textTransform: "uppercase" }}>
          Cargando
        </div>
      </div>
    );

  const ICONS = {
    inicio: (a) => (
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none">
        <path d="M3 10.5L12 3l9 7.5" stroke={a} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5.5 9.5V20h13V9.5" stroke={a} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
    rutina: (a) => (
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none">
        <path d="M4 9v6M7 6.5v11M17 6.5v11M20 9v6M7 12h10" stroke={a} strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    ),
    dieta: (a) => (
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none">
        <path
          d="M6 2.5v6M8.5 2.5v6M6 8.5c0 1.5 1 2.3 2.5 2.3s2.5-.8 2.5-2.3M8.5 10.8V21.5"
          stroke={a}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M16.5 2.5c-1.4 0-2.3 1.8-2.3 4.3 0 2 .8 3.6 2.3 4v10.7"
          stroke={a}
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
    progreso: (a) => (
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none">
        <path d="M4 20V14M9.3 20V9M14.7 20V11.5M20 20V4" stroke={a} strokeWidth="2.4" strokeLinecap="round" />
      </svg>
    ),
    perfil: (a) => (
      <svg width="23" height="23" viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="8" r="3.6" stroke={a} strokeWidth="2" />
        <path d="M4.5 20c1.4-3.6 4.2-5.4 7.5-5.4s6.1 1.8 7.5 5.4" stroke={a} strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  };
  /* Cada área tiene su acento: entrenamiento azul, nutrición verde, progreso
     ámbar, y violeta de marca para Inicio y Perfil. */
  const nav = [
    ["inicio", "Inicio", C.brand],
    ["rutina", "Rutina", C.signal],
    ["dieta", "Dieta", C.dietAccent],
    ["progreso", "Progreso", C.progAccent],
    ["perfil", "Perfil", C.brand],
  ];

  const sessionDay = session ? getEffectiveDay(session.dayId, swaps, customExercises, order) : null;

  return (
    <div
      style={{
        minHeight: "100vh",
        background: C.ink,
        fontFamily: FONT,
        WebkitFontSmoothing: "antialiased",
      }}
    >
      <div style={{ maxWidth: 520, margin: "0 auto", paddingBottom: training ? 0 : 92 }}>
        {training && session && sessionDay ? (
          <WorkoutScreen
            day={sessionDay}
            session={session}
            setSession={setSession}
            log={log}
            saveSet={saveSet}
            videos={videos}
            media={media}
            onSetVideo={setVideo}
            onExit={() => setTraining(false)}
            openSheet={openSheet}
            customExercises={customExercises}
          />
        ) : (
          <>
            {view === "inicio" && (
              <HomeView
                log={log}
                schedule={schedule}
                swaps={swaps}
                order={order}
                customExercises={customExercises}
                onGo={(dateISO) => {
                  setSelected(dateISO);
                  setView("rutina");
                }}
                onStart={(dayId, dateISO) => openExercise(dayId, 0, dateISO)}
              />
            )}
            {view === "rutina" && (
              <RoutineView
                selected={selected}
                setSelected={setSelected}
                log={log}
                videos={videos}
                media={media}
                schedule={schedule}
                setDayForDate={setDayForDate}
                onOpenExercise={openExercise}
                swaps={swaps}
                order={order}
                onSetOrder={setDayOrder}
                routine={routine}
                onMoverSlot={moverSlot}
                onQuitarSlot={quitarSlot}
                onAnadirSlot={anadirSlot}
                onEditarSlot={editarSlot}
                onRestaurarRutina={restaurarRutina}
                onSetExerciseSwap={setExerciseSwap}
                customExercises={customExercises}
                onCreateExercise={createExercise}
                onUpdateExercise={updateExercise}
                onDeleteExercise={deleteExercise}
              />
            )}
            {view === "dieta" && (
              <DietaView
                nutrition={nutrition}
                schedule={schedule}
                onSaveProfile={saveNutritionProfile}
                onLogWeight={logWeight}
                onDeleteWeight={deleteWeight}
                onApplyAdjustment={applyNutritionAdjustment}
                onSetMealCount={setMealCount}
                food={food}
                foods={foods}
                onLogFood={logFood}
                onDeleteFoodItem={deleteFoodItem}
                onSaveRecentFood={saveRecentFood}
                plan={plan}
                planFoodOverrides={planFoodOverrides}
                onPickChoice={pickPlanChoice}
                onSetPlanSub={setPlanSub}
                onSetPlanActivo={setPlanActivo}
                onImportarDieta={importarDieta}
                onQuitarDieta={quitarDietaPropia}
                dietaPropia={dietaPropia}
                perfilNombre={(leerPerfiles().lista.find((x) => x.id === PERFIL_ACTIVO) || {}).nombre || "este perfil"}
                onSetTemplate={setPlanTemplate}
                onEditPlanFood={editPlanFood}
                supps={supps}
                onToggleSupp={toggleSupp}
                onAddSupp={addSupp}
                onRemoveSupp={removeSupp}
              />
            )}
            {view === "progreso" && (
              <HistoryView log={log} openSheet={openSheet} swaps={swaps} order={order} customExercises={customExercises} />
            )}
            {view === "perfil" && (
              <SettingsView
                videos={videos}
                media={media}
                onSetVideo={setVideo}
                onSetMedia={setMediaFor}
                onReset={resetAll}
                customExercises={customExercises}
                swaps={swaps}
                onClearSwaps={clearSwaps}
                theme={theme}
                onSetTheme={cambiarTema}
                routine={routine}
                onUsarRutinaGenerada={usarRutinaGenerada}
                onRestaurarRutina={restaurarRutina}
                onBorrarRutina={borrarRutina}
              />
            )}
          </>
        )}
      </div>

      {!training && (
        <nav
          style={{
            position: "fixed",
            bottom: 0,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
            zIndex: 30,
            padding: "0 12px 22px",
            paddingBottom: "calc(14px + env(safe-area-inset-bottom, 0px))",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              display: "flex",
              width: "100%",
              maxWidth: 460,
              background: C.navBg,
              backdropFilter: "blur(18px)",
              border: `1px solid ${C.line}`,
              borderRadius: 999,
              padding: "8px 6px",
              pointerEvents: "auto",
            }}
          >
            {nav.map(([k, l, acento]) => {
              const active = view === k;
              const col = active ? acento : C.muted;
              return (
                <button
                  key={k}
                  onClick={() => setView(k)}
                  style={{
                    flex: 1,
                    background: active
                      ? `color-mix(in srgb, ${acento} 14%, transparent)`
                      : "none",
                    border: "none",
                    borderRadius: 999,
                    padding: "7px 0 5px",
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 3,
                    fontFamily: FONT,
                  }}
                >
                  {ICONS[k](col)}
                  <span style={{ color: col, fontSize: 10.5, fontWeight: 600 }}>{l}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {sheet && (
        <ExerciseSheet
          slot={sheet.slot}
          initialTab={sheet.tab}
          videos={videos}
          media={media}
          onSetVideo={setVideo}
          history={log[sheet.slot.ex] || []}
          onClose={() => setSheet(null)}
          customExercises={customExercises}
        />
      )}
    </div>
  );
}
