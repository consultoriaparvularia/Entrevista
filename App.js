// App.js
import React, { useMemo, useRef, useState, useEffect } from "react";
import {
  SafeAreaView,
  View,
  Text,
  StyleSheet,
  Pressable,
  Image,
  Animated,
  Easing,
  StatusBar,
  Dimensions,
  Platform,
} from "react-native";
import * as ScreenOrientation from "expo-screen-orientation";
import { Audio } from "expo-av";

/* ====== IMÁGENES ====== */
import cubo1 from "./assets/cubos/cubo1.png";
import cubo2 from "./assets/cubos/cubo2.png";
import cubo3 from "./assets/cubos/cubo3.png";
import cubo4 from "./assets/cubos/cubo4.png";
import cubo5 from "./assets/cubos/cubo5.png";
import cubo6 from "./assets/cubos/cubo6.png";
/* ====================== */

/* ====== SONIDOS (p1..p6) ======
   Coloca tus archivos en: ./assets/sounds/
   Nombres: p1.mp3, p2.mp3, p3.mp3, p4.mp3, p5.mp3, p6.mp3
*/
const SOUND_FILES = [
  require("./assets/sounds/p1.mp3"),
  require("./assets/sounds/p2.mp3"),
  require("./assets/sounds/p3.mp3"),
  require("./assets/sounds/p4.mp3"),
  require("./assets/sounds/p5.mp3"),
  require("./assets/sounds/p6.mp3"),
];
/* ============================== */

const PALETTE = ["#FFD166", "#95E1D3", "#F6A6FF", "#FF9AA2", "#A0E7E5", "#B5E48C"];
const BOTTOM_SAFE = Platform.select({ ios: 28, android: 36, default: 28 });

// Espacio debajo del header (título + botón)
const HEADER_OFFSET = 20;

export default function App() {
  const [dims, setDims] = useState(Dimensions.get("window"));
  const [open, setOpen] = useState([false, false, false, false, false, false]);
  const anims = useRef(Array.from({ length: 6 }, () => new Animated.Value(0))).current;

  // Estado y animación del overlay de zoom
  const [fullscreen, setFullscreen] = useState({ open: false, idx: null });
  const fsAnim = useRef(new Animated.Value(0)).current;

  // Refs de sonidos pre-cargados (uno por cubo)
  const soundRefs = useRef(Array(6).fill(null));

  // Bloquear orientación a LANDSCAPE (izquierda y derecha) y precargar sonidos
  useEffect(() => {
    (async () => {
      try {
        await ScreenOrientation.lockAsync(
          ScreenOrientation.OrientationLock.LANDSCAPE
        );
      } catch {}

      // Modo de audio (opcional pero recomendado)
      try {
        await Audio.setAudioModeAsync({
          allowsRecordingIOS: false,
          staysActiveInBackground: false,
          playsInSilentModeIOS: true,
          shouldDuckAndroid: true,
        });
      } catch {}

      // Precargar sonidos p1..p6
      try {
        const loaded = [];
        for (let i = 0; i < SOUND_FILES.length; i++) {
          const { sound } = await Audio.Sound.createAsync(SOUND_FILES[i], {
            volume: 1.0,
            shouldPlay: false,
          });
          loaded[i] = sound;
        }
        soundRefs.current = loaded;
      } catch (e) {
        console.warn("Error cargando sonidos:", e);
      }
    })();

    const subDims = Dimensions.addEventListener("change", ({ window }) =>
      setDims(window)
    );

    // Limpieza: descargar sonidos
    return () => {
      subDims?.remove?.();
      soundRefs.current.forEach(async (s) => {
        try {
          await s?.unloadAsync?.();
        } catch {}
      });
    };
  }, []);

  const cubes = useMemo(
    () => [
      { id: 0, label: "cubo1", color: PALETTE[0], src: cubo1 },
      { id: 1, label: "cubo2", color: PALETTE[1], src: cubo2 },
      { id: 2, label: "cubo3", color: PALETTE[2], src: cubo3 },
      { id: 3, label: "cubo4", color: PALETTE[3], src: cubo4 },
      { id: 4, label: "cubo5", color: PALETTE[4], src: cubo5 },
      { id: 5, label: "cubo6", color: PALETTE[5], src: cubo6 },
    ],
    []
  );

  // Reproduce el sonido correspondiente al índice i (p1..p6)
  const playSound = async (i) => {
    try {
      const snd = soundRefs.current[i];
      if (!snd) return;
      await snd.stopAsync();   // por si estaba sonando
      await snd.setPositionAsync(0);
      await snd.playAsync();
    } catch (e) {
      // en Android antiguos puede fallar si muy seguido, lo ignoramos
    }
  };

  // Abre overlay con animación
  const openFullscreen = (idx) => {
    setFullscreen({ open: true, idx });
    fsAnim.setValue(0);
    Animated.timing(fsAnim, {
      toValue: 1,
      duration: 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  };

  // Cierra overlay y, si corresponde, ejecuta un callback (por ejemplo girar de vuelta)
  const closeFullscreen = (afterClose) => {
    Animated.timing(fsAnim, {
      toValue: 0,
      duration: 180,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) {
        setFullscreen({ open: false, idx: null });
        if (afterClose) afterClose();
      }
    });
  };

  // Grid responsivo + centrado (tu lógica original)
  const landscape = dims.width > dims.height;
  const cols = landscape ? 3 : 2;
  const rows = landscape ? 2 : 3;

  const gap = 16;
  const paddingH = 16;
  const paddingTop = 48;
  const paddingBottom = 16 + BOTTOM_SAFE;

  const gridW = dims.width - paddingH * 2;
  const gridH = dims.height - paddingTop - paddingBottom;

  const cellW = (gridW - gap * (cols - 1)) / cols;
  const cellH = (gridH - gap * (rows - 1)) / rows;

  const CARD_W = Math.min(cellW, cellH * 1.2);
  const CARD_H = Math.min(cellH, CARD_W * 0.9);

  // Animaciones overlay
  const fsOpacity = fsAnim;
  const fsScale = fsAnim.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] });

  // Tap en tarjeta:
  // - Si está cerrada: reproduce sonido, gira a "abierta" y al terminar abre zoom.
  // - Si está abierta: cierra zoom (si está) y luego reproduce sonido + gira a "cerrada".
  const handleCardPress = (idx) => {
    const isOpen = open[idx];

    if (!isOpen) {
      playSound(idx); // sonido al iniciar el giro de apertura
      const next = [...open];
      next[idx] = true;
      setOpen(next);

      Animated.timing(anims[idx], {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(({ finished }) => {
        if (finished) openFullscreen(idx); // abrir zoom después del giro
      });
    } else {
      const flipBack = () => {
        playSound(idx); // sonido al iniciar el giro de cierre
        const next = [...open];
        next[idx] = false;
        setOpen(next);

        Animated.timing(anims[idx], {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start();
      };

      if (fullscreen.open) {
        closeFullscreen(flipBack);
      } else {
        flipBack();
      }
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar hidden />
      <View
        style={[
          styles.container,
          { paddingHorizontal: paddingH, paddingTop, paddingBottom },
        ]}
      >
        {/* Header */}
        <View style={[styles.headerRow, { marginBottom: HEADER_OFFSET }]}>
          <Text style={styles.title}>ENTREVISTA</Text>
          <Pressable
            style={styles.restoreBtn}
            onPress={() => {
              const doReset = () => {
                anims.forEach((a) => a.setValue(0));
                setOpen([false, false, false, false, false, false]);
              };
              if (fullscreen.open) closeFullscreen(doReset);
              else doReset();
            }}
          >
            <Text style={styles.restoreText}>Restaurar</Text>
          </Pressable>
        </View>

        {/* GRID centrado */}
        <View
          style={[
            styles.grid,
            {
              justifyContent: "center",
              alignContent: "center",
              gap,
              rowGap: gap,
              columnGap: gap,
            },
          ]}
          removeClippedSubviews={false}
        >
          {cubes.map((c, i) => {
            // Caras animadas
            const frontStyle = {
              transform: [
                { perspective: 1200 },
                {
                  rotateY: anims[i].interpolate({
                    inputRange: [0, 1],
                    outputRange: ["0deg", "180deg"],
                  }),
                },
              ],
            };

            const backStyle = {
              transform: [
                { perspective: 1200 },
                {
                  rotateY: anims[i].interpolate({
                    inputRange: [0, 1],
                    outputRange: ["180deg", "360deg"],
                  }),
                },
              ],
            };

            return (
              <View key={c.id} style={{ width: CARD_W, height: CARD_H }}>
                <Pressable
                  onPress={() => handleCardPress(i)}
                  android_ripple={{ color: "#00000010" }}
                  style={[
                    styles.card,
                    {
                      backgroundColor: c.color,
                      borderColor: "#2f2f2f20",
                      shadowOpacity: open[i] ? 0.14 : 0.08,
                      elevation: open[i] ? 6 : 3,
                    },
                  ]}
                >
                  {/* Frente: NÚMERO */}
                  <Animated.View
                    renderToHardwareTextureAndroid
                    needsOffscreenAlphaCompositing
                    style={[
                      styles.face,
                      styles.front,
                      frontStyle,
                      { backgroundColor: c.color, borderColor: "#30363D20" },
                    ]}
                  >
                    <Text style={styles.cardNumber}>{c.id + 1}</Text>
                  </Animated.View>

                  {/* Dorso: IMAGEN */}
                  <Animated.View
                    renderToHardwareTextureAndroid
                    needsOffscreenAlphaCompositing
                    style={[
                      styles.face,
                      styles.back,
                      backStyle,
                      { backgroundColor: c.color },
                    ]}
                  >
                    <Image source={c.src} resizeMode="contain" style={styles.bigImage} />
                  </Animated.View>
                </Pressable>
              </View>
            );
          })}
        </View>

        {/* Overlay FULLSCREEN (encima de todo) */}
        {fullscreen.open && (
          <Animated.View
            pointerEvents="auto"
            style={[
              styles.overlay,
              { opacity: fsOpacity, transform: [{ scale: fsScale }] },
            ]}
          >
            <Pressable style={styles.overlayTouch} onPress={() => closeFullscreen()}>
              <Image
                source={cubes[fullscreen.idx].src}
                resizeMode="contain"
                style={styles.fullImage}
              />
            </Pressable>
          </Animated.View>
        )}

        {/* Espacio inferior para no topar con la barra */}
        <View style={{ height: BOTTOM_SAFE }} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#ffffffff" },
  container: { flex: 1 },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontSize: 20, fontWeight: "800", color: "#4A5568" },
  restoreBtn: {
    backgroundColor: "#60A5FA",
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 14,
  },
  restoreText: { color: "#fff", fontSize: 16, fontWeight: "800" },

  grid: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    overflow: "visible",
  },

  card: {
    flex: 1,
    borderRadius: 24,
    borderWidth: 4,
    shadowColor: "#000",
    shadowRadius: 12,
    padding: 8,
  },

  face: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backfaceVisibility: "hidden",
    borderRadius: 18,
    overflow: "hidden",
  },
  front: {
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  back: {
    alignItems: "center",
    justifyContent: "center",
  },

  bigImage: { width: "100%", height: "100%" },
  cardNumber: { fontSize: 42, fontWeight: "900", color: "#000000ff" },

  // Overlay de pantalla completa
  overlay: {
    position: "absolute",
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(0,0,0,0.8)",
    zIndex: 9999,     // iOS
    elevation: 9999,  // Android
  },
  overlayTouch: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  fullImage: {
    width: "100%",
    height: "100%",
  },
});
