<script setup>
import {computed, onMounted, onUnmounted, ref, watch} from "vue";
import {useI18n} from "vue-i18n";
import {useRouter} from "vue-router";
import {useConfirm, useToast} from "primevue";
import useOperationsStore from "../../application/operations.store.js";
import useIamStore from "../../../iam/application/iam.store.js";
import FleetMap from "../../../shared/presentation/components/fleet-map.vue";
import {SPEED_LIMIT_KMH} from "../../domain/model/speed-policy.js";

const { t } = useI18n();
const router = useRouter();
const confirm = useConfirm();
const toast = useToast();
const operationsStore = useOperationsStore();
const iamStore = useIamStore();

// hora actual, sirve para mostrar el tiempo del turno
const now = ref(new Date());
let clock = null;
// diálogo que aparece al terminar el servicio
const finishedDialogVisible = ref(false);
// puntos del protocolo de cierre
const checklist = ref([
  { labelKey: 'dashboard.checklist.parked', done: false },
  { labelKey: 'dashboard.checklist.interior', done: false },
  { labelKey: 'dashboard.checklist.passengers', done: false }
]);

// bus del conductor que inició sesión
const vehicle = computed(() => iamStore.currentVehicle);
// turno que se muestra en el dashboard
const shift = computed(() => operationsStore.getCurrentShift(iamStore.currentDriver.id));
// Checks whether all required service closure tasks have been completed.
const isProtocolComplete = computed(() => checklist.value.every(item => item.done));

// velocidad del turno actual
const currentSpeed = computed(() => Math.round(shift.value?.speedKmh ?? 0));
const maxSpeed = computed(() => Math.round(shift.value?.maxSpeedKmh ?? 0));
const overspeedEvents = computed(() => shift.value?.overspeedEvents ?? 0);
// 'normal', 'warning' u 'overspeed'
const speedState = computed(() => shift.value?.speedStatus ?? 'normal');
// texto y color de la etiqueta según el estado de la velocidad
const speedLabels = { normal: 'speed.normal', warning: 'speed.warning', overspeed: 'speed.overspeed-status' };
const speedSeverities = { normal: 'success', warning: 'warn', overspeed: 'danger' };
// el panel cambia de color en advertencia o exceso
const speedPanelClass = computed(() => ({
  'speed-panel-warning': speedState.value === 'warning',
  'speed-panel-overspeed': speedState.value === 'overspeed'
}));
// Builds reactive map markers using the current vehicle location and speed.
const vehicleMarkers = computed(() => [{
  id: vehicle.value.id, latitude: vehicle.value.latitude, longitude: vehicle.value.longitude,
  label: vehicle.value.code, title: vehicle.value.code,
  description: t('dashboard.vehicle-description', { plate: vehicle.value.plate, speed: currentSpeed.value })
}]);

onMounted(() => {
  if (!operationsStore.shiftsLoaded) operationsStore.fetchShifts();
  // el reloj se actualiza cada segundo
  clock = setInterval(() => now.value = new Date(), 1000);
});

// Clears the clock interval when the dashboard component is unmounted.
onUnmounted(() => clearInterval(clock));

// si el servicio está activo empieza la simulación
watch(() => shift.value?.isActive, isActive => {
  if (isActive) operationsStore.startTracking(iamStore.currentDriver.id);
}, { immediate: true });

// finalizar servicio
const confirmFinish = () => {
  // primero hay que marcar el protocolo de cierre
  if (!isProtocolComplete.value) {
    toast.add({ severity: 'warn', summary: t('dashboard.protocol-incomplete-title'),
      detail: t('dashboard.protocol-incomplete-detail'), life: 3500 });
    return;
  }
  confirm.require({
    header: t('dashboard.finish-header'),
    message: t('dashboard.finish-message'),
    icon: 'pi pi-power-off',
    acceptLabel: t('dashboard.finish-accept'),
    rejectLabel: t('common.cancel'),
    accept: () => {
      operationsStore.finishShift(shift.value).then(() => {
        // se limpia el checklist para el próximo servicio
        checklist.value.forEach(item => item.done = false);
        finishedDialogVisible.value = true;
      });
    }
  });
};

// iniciar otro servicio en la misma ruta
const startNewService = () => {
  operationsStore.startShift({
    driverId: iamStore.currentDriver.id,
    vehicleId: vehicle.value.id,
    // si no hay turno anterior se usa una ruta por defecto
    routeCode: shift.value?.routeCode ?? 'R-01',
    routeName: shift.value?.routeName ?? 'Ruta asignada'
  });
};

// salir: primero cambiamos de página y después borramos la sesión
const signOut = () => {
  operationsStore.stopTracking();
  router.push({ name: 'iam-identity-verification' }).then(() => iamStore.signOut());
};
</script>

<template>
  <div class="grid">
    <div class="col-12 lg:col-8 flex flex-column gap-3">
      <!-- datos del servicio -->
      <section class="sb-panel">
        <template v-if="shift">
          <h2 class="sb-section-title">{{ shift.isActive ? t('dashboard.service-title') : t('dashboard.summary-title') }}</h2>
          <div class="grid">
            <div class="col-6 xl:col-3">
              <div class="sb-label">{{ t('common.distance') }}</div>
              <div class="sb-value">{{ shift.distanceKm.toFixed(2) }} KM</div>
            </div>
            <div class="col-6 xl:col-3">
              <div class="sb-label">{{ t('common.total-time') }}</div>
              <div class="sb-value">{{ shift.getDuration(now) }}</div>
            </div>
            <div class="col-6 xl:col-3">
              <div class="sb-label">{{ t('common.passengers') }}</div>
              <div class="sb-value">{{ shift.passengers }}</div>
            </div>
            <div class="col-6 xl:col-3">
              <div class="sb-label">{{ t('common.revenue') }}</div>
              <div class="sb-value">S/ {{ shift.revenue.toFixed(2) }}</div>
            </div>
          </div>

          <!-- ruta -->
          <h3 class="sb-section-title mt-4">{{ t('dashboard.route-title') }}</h3>
          <div class="route-box">
            <span class="route-code">{{ shift.routeCode }}</span>
            <div class="flex-1">
              <div class="font-semibold">{{ shift.routeName }}</div>
              <div class="text-xs sb-muted">{{ t('dashboard.unit-plate', { unit: vehicle.code, plate: vehicle.plate }) }}</div>
            </div>
            <!-- con el servicio activo se ve el mapa, si terminó se puede empezar otro -->
            <pv-button v-if="shift.isActive" :label="t('dashboard.view-map')" icon="pi pi-map" @click="router.push('/operations/map')"/>
            <pv-button v-else :label="t('dashboard.start-new-service')" icon="pi pi-play" @click="startNewService"/>
          </div>
        </template>

        <!-- el conductor todavía no tiene ningún turno -->
        <template v-else>
          <h2 class="sb-section-title">{{ t('dashboard.no-service-title') }}</h2>
          <p class="sb-subtitle mb-3">{{ t('dashboard.no-service-subtitle') }}</p>
          <pv-button :label="t('dashboard.start-service')" icon="pi pi-play" @click="startNewService"/>
        </template>
      </section>

      <!-- protocolo de cierre -->
      <section class="sb-panel">
        <h2 class="sb-section-title">{{ t('dashboard.protocol-title') }}</h2>
        <div class="flex flex-column gap-2">
          <!-- solo se puede marcar con el servicio activo -->
          <label v-for="(item, index) in checklist" :key="index" class="check-row">
            <pv-checkbox v-model="item.done" binary :disabled="!shift?.isActive"/>
            <span>{{ t(item.labelKey) }}</span>
          </label>
        </div>
      </section>
    </div>

    <div class="col-12 lg:col-4 flex flex-column gap-3">
      <!-- botón de finalizar -->
      <section class="sb-panel text-center">
        <i class="pi pi-power-off text-5xl sb-accent"/>
        <h2 class="sb-section-title mt-3 sb-muted">{{ t('dashboard.confirmation-title') }}</h2>
        <pv-button :label="t('dashboard.finish-service')" class="w-full py-3 font-bold" :disabled="!shift?.isActive"
                   @click="confirmFinish"/>
        <div class="text-xs mt-2" :class="shift?.isActive ? 'sb-accent' : 'sb-muted'">
          <template v-if="shift?.isActive"><span class="sb-dot mr-1"/>{{ t('dashboard.running') }}</template>
          <template v-else>{{ t('dashboard.stopped') }}</template>
        </div>
      </section>

      <!-- velocidad actual, el panel cambia de color según el estado -->
      <section class="sb-panel speed-panel" :class="speedPanelClass">
        <h2 class="sb-section-title">{{ t('speed.current') }}</h2>
        <div class="speed-value">{{ currentSpeed }}<span class="speed-unit"> KM/H</span></div>
        <pv-tag :value="t(speedLabels[speedState]).toUpperCase()" :severity="speedSeverities[speedState]" class="mt-2"/>
        <div class="text-xs sb-muted mt-2">{{ t('speed.limit') }}: {{ SPEED_LIMIT_KMH }} km/h</div>
        <div class="flex justify-content-between text-sm mt-3">
          <span class="sb-muted">{{ t('speed.max') }}</span>
          <span class="sb-accent">{{ maxSpeed }} km/h</span>
        </div>
        <div class="flex justify-content-between text-sm">
          <span class="sb-muted">{{ t('speed.overspeed') }}</span>
          <span :class="overspeedEvents ? 'sb-danger' : 'sb-accent'">{{ overspeedEvents }}</span>
        </div>
      </section>

      <!-- estado del sistema, son textos fijos -->
      <section class="sb-panel">
        <h2 class="sb-section-title">{{ t('dashboard.system-title') }}</h2>
        <div class="flex justify-content-between text-sm mb-2"><span class="sb-muted">{{ t('dashboard.gps') }}</span><span class="sb-accent">{{ t('dashboard.gps-stable') }}</span></div>
        <div class="flex justify-content-between text-sm mb-2"><span class="sb-muted">{{ t('dashboard.telemetry') }}</span><span class="sb-accent">{{ t('dashboard.telemetry-synced') }}</span></div>
        <div class="flex justify-content-between text-sm"><span class="sb-muted">{{ t('dashboard.cloud') }}</span><span class="sb-accent">{{ t('dashboard.cloud-active') }}</span></div>
      </section>

      <!-- mapa pequeño con el bus -->
      <fleet-map :center="vehicle" :markers="vehicleMarkers" :zoom="14" height="240px"/>
    </div>
  </div>

  <!-- diálogo cuando termina el servicio -->
  <pv-dialog v-model:visible="finishedDialogVisible" modal :closable="false" :style="{ width: '420px' }">
    <div class="text-center">
      <i class="pi pi-check-square text-6xl sb-accent"/>
      <h2 class="text-xl uppercase mt-3 mb-2">{{ t('dashboard.finished-title') }}</h2>
      <p class="sb-subtitle mb-4">{{ t('dashboard.finished-subtitle') }}</p>
      <div class="flex gap-2">
        <!-- ver reporte cierra el diálogo y deja el resumen del turno en pantalla -->
        <pv-button :label="t('dashboard.view-report')" severity="secondary" class="flex-1" @click="finishedDialogVisible = false"/>
        <pv-button :label="t('dashboard.exit')" class="flex-1" @click="signOut"/>
      </div>
    </div>
  </pv-dialog>
</template>

<style scoped>
.route-box {
  display: flex;
  align-items: center;
  gap: 1rem;
  padding: 0.75rem;
  background: var(--sb-panel-light);
}

.route-code {
  padding: 0.5rem 0.75rem;
  font-weight: 700;
  background: var(--sb-accent);
  color: #000;
}

.check-row {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem;
  background: var(--sb-panel-light);
  cursor: pointer;
}

.speed-panel {
  text-align: center;
  transition: border-color 0.2s, background 0.2s;
}

.speed-panel-warning {
  border-color: var(--sb-warning);
}

.speed-panel-overspeed {
  border-color: var(--sb-danger);
  background: var(--sb-danger-dark);
}

.speed-value {
  font-size: 3rem;
  font-weight: 700;
  line-height: 1;
  color: var(--sb-accent);
}

.speed-panel-warning .speed-value {
  color: var(--sb-warning);
}

.speed-panel-overspeed .speed-value {
  color: var(--sb-danger);
}

.speed-unit {
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--sb-muted);
}
</style>
