<script setup>
import {computed, onUnmounted, ref, watch} from "vue";
import {useI18n} from "vue-i18n";
import {MapApi} from "../../infrastructure/map-api.js";

// recibe el centro, los marcadores, el zoom y el alto del mapa
const props = defineProps({
  center:  { type: Object, required: true },
  markers: { type: Array, default: () => [] },
  zoom:    { type: Number, default: 15 },
  height:  { type: String, default: '500px' }
});

const { t } = useI18n();
const mapApi = new MapApi();
// cada imagen del mapa mide 256x256 y usamos una grilla de 5x4
const TILE_SIZE = 256;
const COLUMNS = 5;
const ROWS = 4;

// zoom propio del mapa, empieza con el que llega por props
const currentZoom = ref(props.zoom);
// Map images (tiles) currently shown in the grid.
const tiles = ref([]);
// Marker whose popup is open; null when no popup is shown.
const selectedMarker = ref(null);

// convierte latitud y longitud a pixeles
function toPixel(latitude, longitude) {
  // tamaño del mundo en pixeles, se duplica en cada nivel de zoom
  const worldSize = TILE_SIZE * Math.pow(2, currentZoom.value);
  const latitudeRad = latitude * Math.PI / 180;
  return {
    // la longitud se reparte igual en todo el ancho
    x: (longitude + 180) / 360 * worldSize,
    // fórmula de la proyección de Mercator (la que usa OpenStreetMap)
    y: (1 - Math.log(Math.tan(latitudeRad) + 1 / Math.cos(latitudeRad)) / Math.PI) / 2 * worldSize
  };
}

// el centro del mapa en pixeles
const centerPixel = computed(() => toPixel(props.center.latitude, props.center.longitude));

// esquina de arriba a la izquierda de la grilla
// se calcula para que el centro quede en la imagen del medio
const origin = computed(() => ({
  x: (Math.floor(centerPixel.value.x / TILE_SIZE) - Math.floor(COLUMNS / 2)) * TILE_SIZE,
  y: (Math.floor(centerPixel.value.y / TILE_SIZE) - Math.floor(ROWS / 2)) * TILE_SIZE
}));

// mueve la grilla para que el centro quede justo en medio del contenedor
const gridStyle = computed(() => ({
  width: `${COLUMNS * TILE_SIZE}px`,
  height: `${ROWS * TILE_SIZE}px`,
  left: `calc(50% - ${centerPixel.value.x - origin.value.x}px)`,
  top: `calc(50% - ${centerPixel.value.y - origin.value.y}px)`
}));

// posición de cada marcador en el mapa
function markerStyle(marker) {
  const pixel = toPixel(marker.latitude, marker.longitude);
  return { left: `${pixel.x - origin.value.x}px`, top: `${pixel.y - origin.value.y}px` };
}

// Frees the memory used by the downloaded images (blob URLs).
function releaseTiles() {
  tiles.value.forEach(tile => tile.url && URL.revokeObjectURL(tile.url));
}

// descarga todas las imágenes del mapa
function loadTiles() {
  releaseTiles();
  // número de la primera imagen (columna y fila) en el servidor de mapas
  const firstColumn = origin.value.x / TILE_SIZE;
  const firstRow = origin.value.y / TILE_SIZE;
  // armamos la grilla vacía, la url se llena cuando llega cada imagen
  const list = [];
  for (let row = 0; row < ROWS; row++) {
    for (let column = 0; column < COLUMNS; column++) {
      list.push({ x: firstColumn + column, y: firstRow + row, left: column * TILE_SIZE, top: row * TILE_SIZE, url: null });
    }
  }
  tiles.value = list;
  // se piden todas a la vez, cada una aparece cuando termina de bajar
  tiles.value.forEach(tile => {
    mapApi.getTile(currentZoom.value, tile.x, tile.y).then(response => {
      // el blob se convierte en una url que puede usar el <img>
      tile.url = URL.createObjectURL(response.data);
    }).catch(error => console.error('Map tile error', error));
  });
}

// botones de zoom
// The zoom is limited between levels 11 and 18.
function zoomIn()  { if (currentZoom.value < 18) currentZoom.value++; }
function zoomOut() { if (currentZoom.value > 11) currentZoom.value--; }

// si cambia el centro o el zoom se vuelve a cargar el mapa
watch(() => [props.center.latitude, props.center.longitude, currentZoom.value], loadTiles, { immediate: true });
// si el padre cambia el zoom, lo usamos
watch(() => props.zoom, zoom => currentZoom.value = zoom);
// al salir de la vista se libera la memoria de las imágenes
onUnmounted(releaseTiles);
</script>

<template>
  <!-- al hacer clic en el mapa se cierra el popup -->
  <div class="fleet-map" :style="{ height: height }" @click="selectedMarker = null">
    <div class="fleet-map-grid" :style="gridStyle">
      <!-- imágenes del mapa, se ocultan hasta que terminan de cargar -->
      <img v-for="tile in tiles" :key="`${tile.x}-${tile.y}`" v-show="tile.url" :src="tile.url" alt=""
           class="fleet-map-tile" :style="{ left: `${tile.left}px`, top: `${tile.top}px` }"/>

      <!-- marcadores de buses y alertas -->
      <div v-for="marker in markers" :key="marker.id" class="fleet-map-marker" :style="markerStyle(marker)"
           @click.stop="selectedMarker = marker">
        <!-- las alertas llevan un ícono de advertencia, los buses un emoji -->
        <span :class="['fleet-map-pin', { 'fleet-map-pin-danger': marker.danger }]">
          <i v-if="marker.danger" class="pi pi-exclamation-triangle"/>
          <template v-else>🚌</template>
        </span>
        <span v-if="marker.label" class="fleet-map-label">{{ marker.label }}</span>
      </div>

      <!-- popup con la info del marcador -->
      <div v-if="selectedMarker" class="fleet-map-popup" :style="markerStyle(selectedMarker)" @click.stop>
        <pv-tag v-if="selectedMarker.danger" severity="danger" :value="t('map.critical-alert')" class="mb-2"/>
        <div class="font-semibold">{{ selectedMarker.title }}</div>
        <div class="text-sm sb-muted">{{ selectedMarker.description }}</div>
        <!-- solo los marcadores con link llevan a otra vista -->
        <router-link v-if="selectedMarker.link" :to="selectedMarker.link" class="block mt-2 text-sm sb-accent">
          {{ t('map.view-details') }}
        </router-link>
      </div>
    </div>

    <!-- botones de zoom, con .stop para no cerrar el popup -->
    <div class="fleet-map-zoom">
      <pv-button icon="pi pi-plus" size="small" severity="secondary" @click.stop="zoomIn"/>
      <pv-button icon="pi pi-minus" size="small" severity="secondary" @click.stop="zoomOut"/>
    </div>
    <!-- OpenStreetMap pide mostrar los créditos -->
    <div class="fleet-map-attribution">© OpenStreetMap contributors</div>
  </div>
</template>

<style scoped>
.fleet-map {
  position: relative;
  overflow: hidden;
  width: 100%;
  background: #e8e4dc;
  border: 1px solid var(--sb-border);
}

.fleet-map-grid {
  position: absolute;
}

.fleet-map-tile {
  position: absolute;
  width: 256px;
  height: 256px;
  user-select: none;
}

/* el translate centra el marcador sobre su coordenada */
.fleet-map-marker {
  position: absolute;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  cursor: pointer;
  z-index: 1;
}

.fleet-map-pin {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  font-size: 1.2rem;
  background: #ffffff;
  border: 2px solid #111;
  border-radius: 50%;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
}

/* marcador rojo para las alertas */
.fleet-map-pin-danger {
  background: var(--sb-danger);
  border-color: #fff;
  color: #fff;
  animation: pulse 1.2s infinite;
}

.fleet-map-label {
  margin-top: 2px;
  padding: 0 4px;
  font-size: 0.65rem;
  font-weight: 700;
  background: #111;
  color: var(--sb-accent);
}

/* el popup sale arriba del marcador */
.fleet-map-popup {
  position: absolute;
  transform: translate(-50%, calc(-100% - 28px));
  width: 220px;
  padding: 0.75rem;
  background: #111;
  border: 1px solid var(--sb-border);
  color: var(--sb-text);
  z-index: 2;
}

.fleet-map-zoom {
  position: absolute;
  top: 10px;
  right: 10px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.fleet-map-attribution {
  position: absolute;
  bottom: 0;
  right: 0;
  padding: 0 4px;
  font-size: 0.6rem;
  background: rgba(255, 255, 255, 0.7);
  color: #333;
}

/* anillo rojo que se expande y desaparece */
@keyframes pulse {
  0%   { box-shadow: 0 0 0 0 rgba(255, 59, 48, 0.7); }
  100% { box-shadow: 0 0 0 14px rgba(255, 59, 48, 0); }
}
</style>
