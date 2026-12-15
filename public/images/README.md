# Ilustraciones y animaciones

La app busca los archivos por el identificador del ejercicio, en este orden,
y usa el primero que encuentre:

    animations/<id>.webp        Animación en bucle (WebP animado, fondo transparente)
    poses/<id>-start.webp
    poses/<id>-peak.webp        Dos poses: la app las alterna cada 900 ms

Si no hay ninguno, cae en la miniatura del vídeo de YouTube configurado.

## Identificadores

incline-dumbbell-curl        Curl inclinado con mancuernas
preacher-curl                Curl predicador
incline-dumbbell-press       Press inclinado con mancuernas
machine-chest-press          Press plano en máquina
cable-fly                    Aperturas en polea
lateral-raise                Elevaciones laterales
reverse-pec-deck             Reverse pec deck
overhead-triceps-extension   Extensión de tríceps por encima de la cabeza
triceps-pressdown            Pressdown en polea
unilateral-triceps-extension Extensión unilateral de tríceps
lat-pulldown                 Jalón al pecho
chest-supported-row          Remo con pecho apoyado
unilateral-cable-row         Remo unilateral en polea
cable-pullover               Pullover en polea
pullup-neutral-pulldown      Dominadas o jalón neutro
machine-row                  Remo en máquina
hip-abduction                Abducción en máquina
lying-leg-curl               Curl femoral tumbado
leg-extension                Extensión de cuádriceps
hack-squat                   Hack squat
romanian-deadlift            Peso muerto rumano
calf-raise                   Gemelos

## Si usas el tier gratuito de RepDB

Es obligatorio mostrar una atribución visible: "Exercise data by RepDB
(repdb.co)". Ponla en la pantalla de Perfil de la app o en el pie de la web.
El tier gratuito trae ilustraciones planas (poses de inicio y pico), no
animaciones en bucle: usa la carpeta `poses/` y la app las animará alternándolas.

## De dónde salen las que hay ahora (15/12/2026)

Las 196 imágenes de `poses/` (98 ejercicios × 2) vienen del tier gratuito de
**RepDB** (`github.com/sergei-argutin/exercise-dataset`), que las publica en
512×512 WebP ya separadas en pose de inicio y de pico.

Procesado aplicado, en `/tmp/proc.py` del día que se montó:

1. **Fondo a transparente** con relleno desde las cuatro esquinas. Se hace por
   relleno y no por umbral de color porque el fondo (un azul muy claro) se
   parece a la camiseta del muñeco: el relleno solo se come el fondo conectado
   al borde y no toca el interior del dibujo.
2. **Recorte con el encuadre COMÚN de las dos poses.** Recortarlas por
   separado las dejaría a escalas distintas y la animación daría un salto en
   cada cambio. Se calcula el bbox de las dos juntas y se recorta cuadrado.
3. Reescalado a 384×384 y WebP de calidad 88. Salen ~18 KB por imagen, 3,5 MB
   en total.

**La licencia obliga a una atribución visible** y está puesta al final de
Perfil: "Exercise data by RepDB (repdb.co)". No la quites mientras estén estas
imágenes. La licencia permite redimensionar, recortar y recolorear para uso en
la app, pero no republicar el conjunto como dataset.

## Dos cosas que hay que recordar

- **Las rutas son relativas a la base de la app** (`import.meta.env.BASE_URL`),
  nunca `/images/...`: la app vive en `dapuga1999.github.io/Hipertrofia-/` y
  una ruta absoluta apunta a la raíz del dominio. Servida desde la raíz
  funciona igual, así que **para probar esto hay que servir el build bajo un
  subdirectorio**, no con `vite preview` a secas.
- De la carpeta `animations/` solo se prueba `<id>.webp` a ciegas. Un gif, png
  o jpg suelto hay que declararlo en `MEDIA_OVERRIDES`; antes se probaban las
  cuatro extensiones y eran cuatro descargas fallidas por ejercicio.
