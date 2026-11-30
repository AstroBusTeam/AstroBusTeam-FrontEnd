<script setup>
import {computed, onMounted, onUnmounted, ref} from "vue";
import {useI18n} from "vue-i18n";
import useOperationsStore from "../../application/operations.store.js";
import useAlertsStore from "../../../alerts/application/alerts.store.js";
import useIamStore from "../../../iam/application/iam.store.js";
import FleetMap from "../../../shared/presentation/components/fleet-map.vue";
import {SPEED_LIMIT_KMH} from "../../domain/model/speed-policy.js";

const { t } = useI18n();
const operationsStore = useOperationsStore();
const alertsStore = useAlertsStore();
const iamStore = useIamStore();

// hora actual, sirve para mostrar el tiempo del turno
const now = ref(new Date());
let clock = null;

// bus del conductor que inició sesión
const vehicle = computed(() => iamStore.currentVehicle);
// turno activo, o el último que terminó
const shift = computed(() => operationsStore.getCurrentShift(iamStore.currentDriver.id));
// datos de velocidad del turno, en 0 si todavía no hay turno
const currentSpeed = computed(() => Math.round(shift.value?.speedKmh ?? 0));
const maxSpeed = computed(() => Math.round(shift.value?.maxSpeedKmh ?? 0));
const overspeedEvents = computed(() => shift.value?.overspeedEvents ?? 0);

// mi bus y mis alertas sin confirmar (el backend solo le devuelve al conductor las suyas)
const markers = computed(() => [
  {
    id: `vehicle-${vehicle.value.id}`, latitude: vehicle.value.latitude, longitude: vehicle.value.longitude,
    label: vehicle.value.code, title: `Unidad ${vehicle.value.code}`,
    description: `Placa ${vehicle.value.plate} · ${currentSpeed.value} km/h · Tu unidad`
  },
  // las alertas se marcan en rojo
  ...alertsStore.unconfirmedAlerts.map(alert => ({
    id: `alert-${alert.id}`, latitude: alert.latitude, longitude: alert.longitude, danger: true,
    title: `${alert.code} - SOS`, description: `${alert.type} · ${alert.time}`
  }))
]);

// Initializes shift and alert data while starting the dashboard clock.
onMounted(() => {
  if (!operationsStore.shiftsLoaded) operationsStore.fetchShifts();
  // al recargar la página se vuelven a pedir al backend
  if (!alertsStore.alertsLoaded) alertsStore.fetchAlerts();
  clock = setInterval(() => now.value = new Date(), 1000);
});

// Stops the dashboard clock when the service map component is unmounted.
onUnmounted(() => clearInterval(clock));
</script>

<template>
  <div class="mb-3">
    <h1 class="sb-title">{{ t('service-map.title') }}</h1>
    <p class="sb-subtitle">{{ t('service-map.subtitle') }}</p>
  </div>

  <div class="grid">
    <!-- mapa centrado en el bus -->
    <div class="col-12 lg:col-9">
      <fleet-map :center="vehicle" :markers="markers" :zoom="15" height="620px"/>
    </div>
    <!-- datos del turno al costado del mapa -->
    <div class="col-12 lg:col-3 flex flex-column gap-4">
      <div>
        <div class="sb-label">{{ t('speed.current') }}</div>
        <!-- en rojo si pasa el límite -->
        <div class="sb-value" :class="{ 'sb-danger': shift?.speedStatus === 'overspeed' }">{{ currentSpeed }} KM/H</div>
        <div class="text-xs sb-muted">{{ t('speed.limit') }}: {{ SPEED_LIMIT_KMH }} km/h</div>
      </div>
      <div>
        <div class="sb-label">{{ t('speed.max') }}</div>
        <div class="sb-value">{{ maxSpeed }} KM/H</div>
      </div>
      <div>
        <div class="sb-label">{{ t('speed.overspeed') }}</div>
        <div class="sb-value" :class="overspeedEvents ? 'sb-danger' : 'sb-accent'">{{ overspeedEvents }}</div>
      </div>
      <div>
        <div class="sb-label">{{ t('common.total-time') }}</div>
        <div class="sb-value">{{ shift ? shift.getDuration(now) : '--:--:--' }}</div>
      </div>
      <div>
        <div class="sb-label">{{ t('common.distance')}}</div>
        <div class="sb-value">{{ shift ? shift.distanceKm.toFixed(2) : 0 }} KM</div>
      </div>
      <div>
        <div class="sb-label">{{ t('service-map.active-alerts') }}</div>
        <div class="sb-value sb-danger">{{ alertsStore.unconfirmedAlerts.length }}</div>
      </div>
      <p class="text-xs sb-muted m-0">{{ t('service-map.marker-hint') }}</p>
    </div>
  </div>
</template>
