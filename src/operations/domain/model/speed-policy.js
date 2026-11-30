// por encima de 60 km/h se considera exceso de velocidad y por encima de 48 km/h, advertencia
export const SPEED_LIMIT_KMH = 60;

export const SPEED_WARNING_KMH = 48;

// devuelve 'overspeed', 'warning' o 'normal' según la velocidad
export function speedStatus(speedKmh) {
    if (speedKmh > SPEED_LIMIT_KMH) return 'overspeed';
    if (speedKmh > SPEED_WARNING_KMH) return 'warning';
    return 'normal';
}

// evalúa al conductor con su calificación y el historial de turnos
export function assessDriver({ rating = 0, shifts = [] } = {}) {
    // suma de excesos, incidentes y la velocidad máxima registrada
    const overspeedEvents = shifts.reduce((total, shift) => total + (shift.overspeedEvents ?? 0), 0);
    const incidents = shifts.reduce((total, shift) => total + (shift.incidents ?? 0), 0);
    const maxSpeedKmh = shifts.reduce((max, shift) => Math.max(max, shift.maxSpeedKmh ?? 0), 0);

    // sirve tanto para entidades Shift como para objetos simples
    const averageOf = (shift) => shift.averageSpeed ?? shift.averageSpeedKmh ?? 0;
    const speeds = shifts.map(averageOf).filter(speed => speed > 0);
    // promedio de las velocidades medias, con un decimal
    const averageSpeedKmh = speeds.length
        ? Math.round(speeds.reduce((total, speed) => total + speed, 0) / speeds.length * 10) / 10
        : null;

    const hasData = shifts.length > 0 || rating > 0;
    // puntaje de 0 a 100: parte de la calificación (x20, o 80 si no hay) y resta 3 por cada exceso
    // de velocidad y 5 por cada incidente; 85 o más es bueno, 60 o más regular y menos de 60 riesgo
    const base = rating > 0 ? rating * 20 : 80;

    const score = Math.max(0, Math.min(100, Math.round(base - overspeedEvents * 3 - incidents * 5)));
    const level = !hasData ? 'unknown' : score >= 85 ? 'good' : score >= 60 ? 'regular' : 'risk';

    return {
        score, level, averageSpeedKmh, maxSpeedKmh, overspeedEvents, incidents,
        shiftsCount: shifts.length, hasData
    };
}
