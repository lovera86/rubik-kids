# Rubik Kids: MVP

App web (PWA) para que un niño de 3 a 8 años resuelva su cubo 3×3 con un solo movimiento por pantalla y sin notación.

## Cómo ejecutarla

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 56 pruebas automáticas
npm run build      # versión de producción en dist/ (instalable como PWA)
npm run preview    # sirve dist/
```

La cámara del navegador solo funciona en `https://` o en `localhost`. Para probarla en un móvil, publica `dist/` en un hosting con HTTPS o usa un túnel HTTPS.

## Qué hace (flujo completo conectado)

1. **Inicio**: botón EMPEZAR y "Seguir donde lo dejé". No pide cuenta.
2. **Escaneo por vídeo**: la cámara mira continuamente. El niño enseña las 6 caras **en cualquier orden y girándolas como quiera**; el niño enseña una cara y se queda quieto ~1,5 s (barra verde); se guarda sola (mediana de varios fotogramas) y aparece su miniatura. Las caras repetidas se ignoran comparando las 9 casillas en los 4 giros. Las casillas dudosas salen con «?» y cualquier casilla se corrige tocándola en ese momento; la app avisa si sobra o falta algún color y si las 6 caras no forman un cubo posible. Los colores se comparan con los centros ya capturados (la luz real), y el negro se distingue del azul oscuro por la saturación, no por la claridad (se puede quitar con ✕). Con las 6, `src/vision/videoScan.ts` reconstruye el cubo: el centro dice qué cara es (esquema estándar), se reparten 9 casillas por color, se prueban los 4⁶ giros posibles de las caras y se elige el único que forma un cubo válido. Sin cámara: se pintan los colores a mano, cara a cara, con guía 3D.
   - **Cubos con negro en lugar de blanco**: se elige "⬜ Blanco / ⬛ Negro" al empezar (o en ⚙️). Cambia el reconocimiento, los nombres y el 3D (el cuerpo del cubo se aclara para que se vea el negro).
   - **Rojo y naranja**: sus centros nunca se cruzan (su posición la fija el esquema del cubo) y las casillas se comparan por tono.
3. **Validación** (`src/core/validator.ts`): 54 casillas, 6 centros distintos, 9 de cada color, piezas que existen, sin duplicados, orientación de esquinas y aristas, y paridad. Las casillas sospechosas parpadean y el cubo no se da por válido si falla algo.
4. **Confirmación**: cubo 3D que se gira con el dedo, más el desarrollo plano editable.
5. **Solver**: Kociemba de dos fases (librería `cubejs`) en un Web Worker. La solución **se verifica con nuestro propio motor** antes de enseñarla. Si el estado es imposible o no se puede verificar, pide revisar las fotos y no inventa pasos.
6. **Cómo sujetar el cubo**: "centro X hacia ti, centro Y arriba". El cubo no se vuelve a girar entero; todas las capas se ven desde esa posición.
7. **Un cuarto de vuelta por pantalla**: capa resaltada (el resto atenuado), flecha curva, mano que gira con la capa, animación lenta en bucle con pausa, frase corta con voz, y los botones VER OTRA VEZ, YA LO HE HECHO y NECESITO AYUDA. Las medias vueltas se parten en dos pasos ("¡Otra vez igual!"). Los pasos se agrupan en misiones de 5, que se muestran como estrellas.
8. **Niveles** (se eligen en la pantalla de inicio o en ⚙️):
   - **Nivel 1**: se comprueba cada giro ("¿Se ve así?").
   - **Nivel 2**: no se pregunta nada; "Ya lo he hecho" pasa directamente al siguiente giro ("Necesito ayuda" sigue disponible).
   - **Nivel 3**: aprender la notación. Cada giro muestra su letra (R, L, U, D, F, B; con ′ "prima" = al revés) y su nombre ("derecha", "arriba al revés"...). Hay una tarjeta "🔤 Las letras". Cuando el niño ha hecho un giro 3 veces sin pedir pista, ese giro sale solo con la letra y la animación queda detrás del botón "👀 Pista" (`src/core/notation.ts`). En ⚙️ se puede volver a empezar.
   - **Nivel 4**: cronómetro (`src/ui/Timer.tsx`). El niño mezcla el cubo (si quiere, siguiendo una mezcla en letras), pulsa ¡YA! y lo resuelve solo; toca la pantalla al terminar. Se guardan todos los tiempos en el dispositivo, con el mejor tiempo (🏆 nuevo récord), la media de los 5 últimos y la lista de partidas. Un tiempo se puede anular ("no lo he terminado") y se pueden borrar todos.
9. **Comprobación tras "Ya lo he hecho"** (nivel 1):
   - comprobación guiada: "¿Se ve así la cara delantera?" con los 9 colores esperados. Para la capa de atrás se mira la cara de arriba, porque la de delante no cambia;
   - comprobación real opcional con la cámara: compara la cara fotografiada con lo esperado y diagnostica si el giro estaba bien, si no se hizo o qué otro giro se hizo (`src/core/recovery.ts`).
9. **Recuperación sin empezar de cero**:
   - si giró al revés u otra capa, se insertan los giros que lo deshacen y se sigue;
   - si giró el cubo entero sin querer, vuelve a la pantalla de cómo sujetarlo;
   - si no se sabe qué pasó, se escanea otra vez y se calcula un camino nuevo desde el estado real.
10. **Final**: confeti, mensaje, cubo resuelto girable y opción de volver a jugar.
11. **Progreso local** en `localStorage`. Nunca se guardan ni se envían fotos: de cada foto solo quedan 9 colores medios.

## Además

- **📘 ¿Cómo funciona el cubo?** (desde el inicio, `src/ui/Learn.tsx`, textos en `src/ui/lessons.ts`): 10 lecciones cortas con cubo 3D y voz: quién lo inventó, los centros no se mueven, colores opuestos, aristas, esquinas, cómo giran las capas, todo giro se deshace, las más de 43 trillones de mezclas, el número 20 y cómo se resuelve.
- **Cubo de juguete en la portada** (`src/render/PlayCube.tsx`): se gira entero arrastrando fuera de él y se mueven sus capas arrastrando una pegatina en la dirección deseada (`src/core/drag.ts`, con pruebas). Botones Mezclar y Ordenar; al resolverlo tras mezclarlo hay confeti y felicitación.
- **Iconos propios** (`src/ui/icons.tsx`): línea redondeada con brillo, en lugar de emojis.
- **Navegación**: arriba a la izquierda, ⬅️ vuelve a la pantalla anterior y 🏠 al inicio; la partida queda guardada para "Seguir donde lo dejé".

## Arquitectura (módulos del ticket)

| Módulo | Archivo |
|---|---|
| Convención de orientación (única, documentada) | `src/core/geometry.ts` |
| CubeState / motor de giros | `src/core/moves.ts`, `src/core/colors.ts` |
| CubeValidator | `src/core/validator.ts` |
| Solver (+ worker) | `src/core/solver.ts`, `src/core/solver.worker.ts` |
| MoveTranslator | `src/core/translator.ts` |
| Verificación / recuperación | `src/core/recovery.ts` |
| ColorRecognition | `src/vision/color.ts` |
| CaptureFlow (cámara) | `src/ui/Camera.tsx`, pasos en `src/ui/session.ts` |
| CubeRenderer | `src/render/CubeView.tsx` (Three.js) |
| ProgressManager | `src/ui/session.ts` |
| InstructionLayer (texto, voz, flechas) | `src/App.tsx`, `src/ui/speech.ts` |

El motor, el 3D y el escaneo usan la misma geometría. Las permutaciones de giro se *calculan* rotando las posiciones 3D, no se escriben a mano. Las frases ("hacia arriba", "hacia la izquierda"...) también se derivan del motor.

## Dependencias añadidas

- `react`, `react-dom`: interfaz
- `three`: cubo 3D
- `cubejs`: solver Kociemba, MIT
- Desarrollo: `vite`, `@vitejs/plugin-react`, `typescript`, `vitest` y los tipos

## Pruebas automáticas (56, todas pasan)

- **Motor de giros**: 4 cuartos de vuelta devuelven el estado inicial. Además se compara con `cubejs` en 200 secuencias aleatorias, lo que detecta espejos e inversiones. También se prueba giro + inverso y una pegatina concreta.
- **Conversión de caras y colores**: ida y vuelta, y rechazo de centros repetidos.
- **Validador**: cubo resuelto y mezclado, casillas vacías, color de más, centros incoherentes, esquina girada, arista volteada, paridad ilegal y pieza imposible.
- **Solver**: cubo resuelto; 10 mezclas de 1 a 40 giros, todas verificadas y de 22 movimientos o menos; un cubo imposible se rechaza.
- **Traductor**: dirección en pantalla de los 12 cuartos de vuelta, partición de medias vueltas, ninguna notación en las frases, y seguir todas las instrucciones resuelve el cubo.
- **Recuperación**: giro correcto, omitido, al revés, capa equivocada, capa de atrás comprobada por arriba, y estado irreconocible.
- **Vídeo**: caras en cualquier orden y giro con luz cálida, cubo negro, sin falsos avisos de ambigüedad; centros rojo/naranja que no se cruzan; reparto 9 por color.
- **Color**: clasificación con sombra y brillo, calibración con luz cálida, nombres distintos para los 6 centros y orden del muestreo 3×3.

**Comprobado a mano en el navegador** (vista móvil): un cubo mezclado introducido como estado guardado pasó por confirmación, solver en worker, sujeción, cada paso con su animación y su comprobación, "Lo giré al revés" y celebración final; el estado final quedó resuelto. También se comprobaron el aviso de cámara no disponible y el modo de pintar a mano.

## Limitaciones reales (qué está automatizado y qué no)

- **Escaneo por vídeo probado con una cámara simulada** (cubo dibujado en un canvas, caras en orden y giro aleatorios, cubo blanco y negro): reconoce las 54 casillas. Falta probarlo con un cubo y una cámara reales.
- **Un fondo liso y quieto que se parezca a un color del cubo podría capturarse como cara**; por eso se ven las miniaturas y se pueden quitar.
- **No hay detección automática de la cuadrícula ni corrección de perspectiva.** Una guía 3×3 fija indica dónde poner la cara y se mide el centro de cada casilla. Si la cara está inclinada o mal encuadrada, se puede leer mal una casilla; para eso están la vista previa, la corrección manual y el validador. No se usa OpenCV.js (unos 8 MB) en este MVP.
- **La clasificación de color** se calibra con los 6 centros fotografiados (CIELAB). Rojo/naranja y blanco/amarillo con mala luz son los fallos más probables.
- **La cámara no se ha probado con un cubo real.** El panel de pruebas bloquea la cámara. Las pruebas de color usan colores sintéticos, así que falta probarla en móvil y tableta con reflejos, sombras y luz de interior y exterior (sección 9 del ticket).
- **Orden didáctico**: la app enseña la solución óptima de Kociemba (unos 20 giros, 25 pasos tras partir medias vueltas), agrupada en "misiones". **No** sigue el método por capas (cruz, primera capa...). Se eligió así porque la solución es corta y verificable. Las misiones no corresponden a cruz, capas, etc.
- **La comprobación con cámara** mira una sola cara. Si dos giros posibles dejan esa cara igual, se pide repetir la foto o volver a escanear. Si la cara esperada coincide con la de antes del giro, no se puede distinguir.
- **La comprobación guiada** ("¿Se ve así?") se fía de la respuesta del niño. La verificación real es la opción con cámara.
- **Voz**: todas las frases (200) están **grabadas con una voz de IA** (Piper, local y de código abierto, voz `es_ES-sharvard-medium`, mujer; datos con licencia CC BY 3.0, Universidad de Edimburgo) en `public/voz/` (3,7 MB). Hay una sola voz; solo si faltara algún audio se usaría la síntesis del navegador como respaldo. Para volver a grabarlas tras cambiar frases: `npx vite-node scripts/list-phrases.ts` y `python -X utf8 scripts/gen-voice.py <modelo.onnx> [voz]`. Una prueba automática avisa si alguna frase no tiene audio.
- **PWA**: el service worker guarda en caché los archivos de la app tras la primera visita. El icono (cubo en el espacio) está en PNG para Android e iPhone, con versión "maskable"; se genera con `python scripts/make-icon.py`.
- **No hay mano 3D modelada**: es un emoji 👆 que gira con la capa.
