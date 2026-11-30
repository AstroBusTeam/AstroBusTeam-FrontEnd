import {computed, reactive, ref} from "vue";
import {AlertsApi} from "../infrastructure/alerts-api.js";
import {AlertAssembler} from "../infrastructure/alert.assembler.js";
import {RecipientAssembler} from "../infrastructure/recipient.assembler.js";
import {DeliveryAssembler} from "../infrastructure/delivery.assembler.js";
import {MAX_ATTEMPTS} from "../domain/model/alert.entity.js";

const alertsApi = new AlertsApi();

// fecha y hora actual como texto (yyyy-mm-ddThh:mm:ss, hora local y sin zona horaria)
// toISOString() devuelve la hora en UTC, por eso primero se resta la diferencia horaria
// del navegador (getTimezoneOffset da minutos; en Lima es +300, o sea UTC-5).
// Es el mismo formato que usa LocalClock.Now() en el backend.
// Nota: esta función está repetida en operations.store.js y backend-adapter.js;
// si se cambia el formato hay que cambiarlo en los tres archivos.
function nowAsText() {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 19);
}

function createAlertsStore() {
    // datos del store
    const alerts = ref([]);
    const recipients = ref([]);
    const deliveries = ref([]);
    // errores de las llamadas a la api
    const errors = ref([]);
    // indican si cada lista ya se cargó
    const alertsLoaded = ref(false);
    const recipientsLoaded = ref(false);
    const deliveriesLoaded = ref(false);

    // alertas sin confirmar
    const unconfirmedAlerts = computed(() => alerts.value.filter(alert => !alert.isConfirmed));

    // alertas que llegaron al máximo de intentos
    const criticalAlerts = computed(() => alerts.value.filter(alert => alert.isCritical));

    // traer los datos de la api
    function fetchAlerts() {
        alertsApi.getAlerts().then(response => {
            // las más recientes primero
            alerts.value = AlertAssembler.toEntitiesFromResponse(response)
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            alertsLoaded.value = true;
        }).catch(error => errors.value.push(error));
    }

    function fetchRecipients() {
        alertsApi.getRecipients().then(response => {
            recipients.value = RecipientAssembler.toEntitiesFromResponse(response);
            recipientsLoaded.value = true;
        }).catch(error => errors.value.push(error));
    }

    function fetchDeliveries() {
        alertsApi.getDeliveries().then(response => {
            // las últimas entregas arriba
            deliveries.value = DeliveryAssembler.toEntitiesFromResponse(response).reverse();
            deliveriesLoaded.value = true;
        }).catch(error => errors.value.push(error));
    }

    // el id llega como texto desde la url
    function getAlertById(id) {
        return alerts.value.find(alert => alert.id === parseInt(id));
    }

    // guarda la alerta y actualiza la lista
    function saveAlert(alert) {
        return alertsApi.updateAlert(alert).then(response => {
            const updated = AlertAssembler.toEntityFromResource(response.data);
            alerts.value = alerts.value.map(a => a.id === updated.id ? updated : a);
        }).catch(error => errors.value.push(error));
    }

    // crea la alerta del botón de pánico con la ubicación del bus
    function sendPanicAlert(vehicle) {
        const alert = {
            // código aleatorio de 4 dígitos
            // RIESGO: solo hay 9000 códigos posibles (AL-1000 a AL-9999) y el backend exige que
            // el código sea único. Si sale uno que ya existe, el backend responde 409 (Conflict)
            // y la alerta de pánico NO se crea; el conductor solo ve un mensaje de error.
            // Cuantas más alertas haya en la base, más probable es que choque.
            // Opciones: reintentar con otro código al recibir 409, usar más dígitos (el backend
            // acepta hasta 20 caracteres) o dejar que el backend lo genere con AlertCode.Generate().
            code: `AL-${Math.floor(1000 + Math.random() * 9000)}`,
            vehicleId: vehicle.id,
            // type y receiver son nombres, no ids: backend-adapter.js los busca en el catálogo.
            // Si 'Botón de pánico' no coincide con el nombre de un tipo de alerta del backend,
            // el adaptador crea un tipo nuevo (ver resolveAlertTypeId).
            type: 'Botón de pánico',
            // debe coincidir con el nombre de un destinatario del backend; si no existe,
            // el adaptador usa el primer destinatario activo (ver resolveReceiverId)
            receiver: 'CENTRAL_OPERACIONES',
            attempts: 1,
            status: 'pending',
            // cuando la crea un conductor, el backend ignora este valor y pone su propia hora
            // (LocalClock.Now()), que es la que cuenta para la ventana de cancelación
            createdAt: nowAsText(),
            latitude: vehicle.latitude,
            longitude: vehicle.longitude
        };
        // sin catch: el botón de pánico muestra el error al conductor
        return alertsApi.createAlert(alert).then(response => {
            const created = AlertAssembler.toEntityFromResource(response.data);
            alerts.value = [created, ...alerts.value];
            return created;
        });
    }

    // reenviar, al tercer intento pasa a crítica
    function resendAlert(alert) {
        // las confirmadas o críticas ya no se reenvían
        if (alert.isConfirmed || alert.isCritical) return;
        const attempts = alert.attempts + 1;
        const status = attempts >= MAX_ATTEMPTS ? 'critical' : 'pending';
        return saveAlert({...alert, attempts, status});
    }

    // la central confirma la alerta
    function confirmAlert(alert) {
        return saveAlert({...alert, status: 'confirmed'});
    }

    // también se usa para cancelar una alerta de pánico
    function deleteAlert(alert) {
        return alertsApi.deleteAlert(alert.id).then(() => {
            alerts.value = alerts.value.filter(a => a.id !== alert.id);
        }).catch(error => errors.value.push(error));
    }

    // activar o desactivar un destinatario
    function toggleRecipient(recipient) {
        alertsApi.updateRecipient({...recipient, active: !recipient.active}).then(response => {
            const updated = RecipientAssembler.toEntityFromResource(response.data);
            recipients.value = recipients.value.map(r => r.id === updated.id ? updated : r);
        }).catch(error => errors.value.push(error));
    }

    // manda una notificación a cada destinatario activo
    function sendSimulation(alertType, priority) {
        const activeRecipients = recipients.value.filter(recipient => recipient.active);
        const requests = activeRecipients.map(recipient => alertsApi.createDelivery({
            recipientName: recipient.name,
            channel: recipient.channel,
            alertType,
            priority,
            status: 'sent',
            sentAt: nowAsText()
        }).then(response => {
            deliveries.value = [DeliveryAssembler.toEntityFromResource(response.data), ...deliveries.value];
        }));
        // devuelve cuántos destinatarios fueron notificados
        return Promise.all(requests).then(() => activeRecipients.length)
            .catch(error => errors.value.push(error));
    }

    // lo que pueden usar los componentes
    return reactive({
        alerts, recipients, deliveries, errors,
        alertsLoaded, recipientsLoaded, deliveriesLoaded,
        unconfirmedAlerts, criticalAlerts,
        fetchAlerts, fetchRecipients, fetchDeliveries, getAlertById,
        sendPanicAlert, resendAlert, confirmAlert, deleteAlert,
        toggleRecipient, sendSimulation
    });
}

// el store se crea una sola vez y todos los componentes lo comparten
let alertsStore = null;

const useAlertsStore = () => {
    if (alertsStore === null) alertsStore = createAlertsStore();
    return alertsStore;
};

export default useAlertsStore;
