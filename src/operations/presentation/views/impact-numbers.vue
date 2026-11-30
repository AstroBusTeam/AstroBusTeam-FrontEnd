<script setup>
import {computed, onMounted} from "vue";
import {useI18n} from "vue-i18n";
import useOperationsStore from "../../application/operations.store.js";
import useFleetStore from "../../../fleet/application/fleet.store.js";
import useAlertsStore from "../../../alerts/application/alerts.store.js";
import {SPEED_LIMIT_KMH} from "../../domain/model/speed-policy.js";

const { t } = useI18n();
const operationsStore = useOperationsStore();
const fleetStore = useFleetStore();
const alertsStore = useAlertsStore();

// Loads the operational data required for impact metrics when it is not already available.
onMounted(() => {
  if (!operationsStore.shiftsLoaded) operationsStore.fetchShifts();
  if (!fleetStore.driversLoaded) fleetStore.fetchDrivers();
  if (!fleetStore.vehiclesLoaded) fleetStore.fetchVehicles();
  if (!alertsStore.alertsLoaded) alertsStore.fetchAlerts();
});

// total de pasajeros de todos los turnos
const totalPassengers = computed(() => operationsStore.shifts.reduce((sum, shift) => sum + shift.passengers, 0));

// métricas de velocidad de toda la operación
const totalOverspeedEvents = computed(() =>
    operationsStore.shifts.reduce((sum, shift) => sum + (shift.overspeedEvents ?? 0), 0));
const maxFleetSpeed = computed(() =>
    operationsStore.shifts.reduce((max, shift) => Math.max(max, shift.maxSpeedKmh ?? 0), 0));
const shiftsWithOverspeed = computed(() =>
    operationsStore.shifts.filter(shift => (shift.overspeedEvents ?? 0) > 0).length);

// tarjetas con los números
const cards = computed(() => [
  { label: t('impact.verified-drivers'), icon: 'pi pi-shield', value: fleetStore.drivers.filter(d => d.isActive).length,
    detail: t('impact.registered', { count: fleetStore.drivers.length }) },
  { label: t('impact.managed-alerts'), icon: 'pi pi-bell', value: alertsStore.alerts.length,
    detail: t('impact.confirmed', { count: alertsStore.alerts.filter(a => a.isConfirmed).length }) },
  { label: t('impact.transported'), icon: 'pi pi-users', value: totalPassengers.value.toLocaleString(),
    detail: t('impact.shifts', { count: operationsStore.shifts.length }) },
  { label: t('impact.units-in-service'), icon: 'pi pi-car', value: fleetStore.vehicles.filter(v => v.status === 'in-service').length,
    detail: t('impact.fleet-buses', { count: fleetStore.vehicles.length }) },
  { label: t('speed.overspeed'), icon: 'pi pi-exclamation-triangle', value: totalOverspeedEvents.value,
    detail: `${shiftsWithOverspeed.value} ${t('speed.affected-shifts')}` },
  { label: t('speed.max-recorded'), icon: 'pi pi-gauge', value: `${maxFleetSpeed.value} km/h`,
    detail: `${t('speed.limit')}: ${SPEED_LIMIT_KMH} km/h` }
]);

// barras del gráfico (hechas con css)
const passengerBars = computed(() => {
  // los últimos 8 turnos, del más antiguo al más nuevo
  const list = [...operationsStore.shifts].sort((a, b) => a.startTime.localeCompare(b.startTime)).slice(-8);
  // mínimo 1 para no dividir entre 0
  const max = Math.max(1, ...list.map(shift => shift.passengers));
  // la altura es el porcentaje respecto al turno con más pasajeros, la etiqueta es mm-dd
  return list.map(shift => ({ label: shift.date.slice(5), value: shift.passengers, height: shift.passengers / max * 100 }));
});

// alertas por estado
const alertBars = computed(() => {
  const statuses = [
    { key: 'pending', label: t('impact.bars.pending') }, { key: 'timeout', label: t('impact.bars.timeout') },
    { key: 'critical', label: t('impact.bars.critical') }, { key: 'confirmed', label: t('impact.bars.confirmed') }
  ];
  // cuántas alertas hay en cada estado
  const counts = statuses.map(status => alertsStore.alerts.filter(a => a.status === status.key).length);
  const max = Math.max(1, ...counts);
  // las críticas se pintan en rojo
  return statuses.map((status, index) => ({ label: status.label, value: counts[index], height: counts[index] / max * 100,
    danger: status.key === 'critical' }));
});

// velocidad máxima de los últimos turnos con datos
const speedBars = computed(() => {
  const list = [...operationsStore.shifts]
      .filter(shift => shift.hasSpeedData)
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .slice(-8);
  // la escala llega por lo menos al límite, así se nota quién lo pasó
  const max = Math.max(SPEED_LIMIT_KMH, ...list.map(shift => shift.maxSpeedKmh));
  return list.map(shift => ({
    label: shift.date.slice(5), value: shift.maxSpeedKmh, height: shift.maxSpeedKmh / max * 100,
    // en rojo si el turno pasó el límite
    danger: shift.maxSpeedKmh > SPEED_LIMIT_KMH
  }));
});
</script>
<!-- Displays the impact dashboard heading with localized title and description. -->
<template>
  <div class="mb-4">
    <div class="sb-label sb-accent mb-1">{{ t('impact.kicker') }}</div>
    <h1 class="sb-title">{{ t('impact.title') }}</h1>
    <p class="sb-subtitle">{{ t('impact.subtitle') }}</p>
  </div>

  <!-- tarjetas de métricas, dos por fila -->
  <div class="grid mb-3">
    <div v-for="card in cards" :key="card.label" class="col-12 md:col-6">
      <div class="sb-panel impact-card">
        <div class="flex justify-content-between">
          <div class="sb-label">{{ card.label }}</div>
          <i :class="card.icon" class="impact-icon"/>
        </div>
        <div class="text-6xl my-2">{{ card.value }}</div>
        <div class="text-xs sb-muted">{{ card.detail }}</div>
      </div>
    </div>
  </div>

  <div class="grid">
    <div class="col-12 lg:col-7">
      <div class="sb-panel">
        <h2 class="sb-section-title">{{ t('impact.passengers-chart-title') }}</h2>
        <!-- gráfico de barras -->
        <div class="chart">
          <div v-for="bar in passengerBars" :key="bar.label" class="chart-column">
            <span class="text-xs">{{ bar.value }}</span>
            <div class="chart-track"><div class="chart-bar" :style="{ height: `${bar.height}%` }"/></div>
            <span class="text-xs sb-muted">{{ bar.label }}</span>
          </div>
        </div>
      </div>
    </div>
    <div class="col-12 lg:col-5">
      <div class="sb-panel">
        <h2 class="sb-section-title">{{ t('impact.alerts-chart-title') }}</h2>
        <!-- alertas por estado -->
        <div class="chart">
          <div v-for="bar in alertBars" :key="bar.label" class="chart-column">
            <span class="text-xs">{{ bar.value }}</span>
            <div class="chart-track">
              <div class="chart-bar" :class="{ 'chart-bar-danger': bar.danger }" :style="{ height: `${bar.height}%` }"/>
            </div>
            <span class="text-xs sb-muted">{{ bar.label }}</span>
          </div>
        </div>
      </div>
    </div>
    <div class="col-12">
      <div class="sb-panel">
        <h2 class="sb-section-title">{{ t('speed.chart-title') }}</h2>
        <!-- velocidad máxima por turno -->
        <div class="chart">
          <div v-for="bar in speedBars" :key="bar.label" class="chart-column">
            <span class="text-xs">{{ bar.value }}</span>
            <div class="chart-track">
              <div class="chart-bar" :class="{ 'chart-bar-danger': bar.danger }" :style="{ height: `${bar.height}%` }"/>
            </div>
            <span class="text-xs sb-muted">{{ bar.label }}</span>
          </div>
        </div>
        <!-- mensaje si ningún turno tiene datos de velocidad -->
        <p v-if="!speedBars.length" class="sb-muted text-sm m-0">{{ t('impact.no-speed-data') }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.impact-card {
  border-color: var(--sb-accent);
}

.impact-icon {
  padding: 0.6rem;
  background: var(--sb-panel-light);
  border: 1px solid var(--sb-border);
}

.chart {
  display: flex;
  align-items: flex-end;
  gap: 0.75rem;
  height: 240px;
}

.chart-column {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 0.25rem;
  flex: 1;
  height: 100%;
}

.chart-track {
  display: flex;
  align-items: flex-end;
  flex: 1;
  width: 100%;
}

/* min-height para que se vea la barra aunque el valor sea 0 */
.chart-bar {
  width: 100%;
  min-height: 2px;
  background: var(--sb-accent);
}

.chart-bar-danger {
  background: #ffb4a8;
}
</style>
